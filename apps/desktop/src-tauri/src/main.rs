// A small window that stays beside the person's work (spec 052). Everything it shows comes from Trame;
// this program only gives it a place on the desk: size, shortcut, icon beside the clock, start with Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, LogicalSize, Manager, PhysicalPosition, Url, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_opener::OpenerExt;

const HOME: &str = env!("TRAME_URL");
const WINDOW: &str = "companion";
/// The space left between the window and the edges of the screen, in screen pixels at 100 %.
const EDGE: f64 = 16.0;

fn is_home(url: &Url) -> bool {
    Url::parse(HOME).is_ok_and(|home| home.origin() == url.origin())
}

/// The window takes the size of what it shows. Its bottom right corner stays where the person put it,
/// and it never leaves the screen.
#[tauri::command]
fn fit(window: WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    let run = || -> tauri::Result<()> {
        let scale = window.scale_factor()?;
        let size = LogicalSize::new(width.clamp(120.0, 900.0), height.clamp(40.0, 1200.0))
            .to_physical::<i32>(scale);
        let (at, now) = (window.outer_position()?, window.outer_size()?);
        let (mut x, mut y) = (
            at.x + now.width as i32 - size.width,
            at.y + now.height as i32 - size.height,
        );
        if let Some(screen) = window.current_monitor()? {
            let area = screen.work_area();
            let edge = (EDGE * scale) as i32;
            let right = area.position.x + area.size.width as i32 - size.width - edge;
            let bottom = area.position.y + area.size.height as i32 - size.height - edge;
            x = x.min(right).max(area.position.x);
            y = y.min(bottom).max(area.position.y);
        }
        window.set_size(tauri::PhysicalSize::new(size.width as u32, size.height as u32))?;
        window.set_position(PhysicalPosition::new(x, y))
    };
    run().map_err(|e| e.to_string())
}

#[tauri::command]
fn drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

/// A page of Trame in the person's browser; nothing else can be opened from the screen.
#[tauri::command]
fn open_trame(app: AppHandle, url: String) -> Result<(), String> {
    let url = Url::parse(&url).map_err(|e| e.to_string())?;
    if !is_home(&url) {
        return Err("only Trame opens from here".into());
    }
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Brings the window forward, and tells its screen what was asked: `talk` or `write`.
fn ask(app: &AppHandle, what: &str) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.eval(format!(
            "window.dispatchEvent(new CustomEvent('trame',{{detail:'{what}'}}))"
        ));
    }
}

fn say(fr: &'static str, en: &'static str) -> &'static str {
    // The language of the session, which Windows gives to every program it starts.
    if in_french() {
        fr
    } else {
        en
    }
}

#[cfg(windows)]
fn in_french() -> bool {
    extern "system" {
        fn GetUserDefaultUILanguage() -> u16;
    }
    // The low ten bits name the language; 0x0c is French.
    unsafe { GetUserDefaultUILanguage() & 0x3ff == 0x0c }
}
#[cfg(not(windows))]
fn in_french() -> bool {
    std::env::var("LANG").is_ok_and(|l| l.starts_with("fr"))
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let starts = app.autolaunch().is_enabled().unwrap_or(false);
    let talk = MenuItem::with_id(app, "talk", say("Parler", "Talk"), true, Some("Ctrl+Shift+Space"))?;
    let write = MenuItem::with_id(app, "write", say("Écrire", "Write"), true, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", say("Ouvrir Trame", "Open Trame"), true, None::<&str>)?;
    let hide = MenuItem::with_id(app, "hide", say("Cacher la fenêtre", "Hide the window"), true, None::<&str>)?;
    let start = CheckMenuItem::with_id(
        app,
        "start",
        say("Démarrer avec Windows", "Start with Windows"),
        true,
        starts,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", say("Quitter", "Quit"), true, None::<&str>)?;
    let line = PredefinedMenuItem::separator(app)?;
    let line2 = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[&talk, &write, &open, &line, &hide, &start, &line2, &quit],
    )?;
    let mut icon = TrayIconBuilder::with_id("trame")
        .tooltip(app.package_info().name.clone())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "talk" => ask(app, "talk"),
            "write" => ask(app, "write"),
            "open" => {
                let _ = app.opener().open_url(HOME, None::<&str>);
            }
            "hide" => {
                if let Some(w) = app.get_webview_window(WINDOW) {
                    let _ = w.hide();
                }
            }
            "start" => {
                let auto = app.autolaunch();
                let on = auto.is_enabled().unwrap_or(false);
                let _ = if on { auto.disable() } else { auto.enable() };
                let _ = start.set_checked(auto.is_enabled().unwrap_or(false));
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                ask(tray.app_handle(), "write");
            }
        });
    if let Some(image) = app.default_window_icon() {
        icon = icon.icon(image.clone());
    }
    icon.build(app)?;
    Ok(())
}

fn main() {
    let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
    tauri::Builder::default()
        // Started again, it only comes forward.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| ask(app, "write")))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, pressed, event| {
                    if pressed == &shortcut && event.state() == ShortcutState::Pressed {
                        ask(app, "talk");
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![fit, drag, open_trame])
        .setup(move |app| {
            // The first page is ours: it waits for Trame to answer, then goes there.
            let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("index.html".into()))
                .title("Trame")
                .initialization_script(format!("window.__TRAME_HOME__='{HOME}';"))
                .inner_size(268.0, 56.0)
                .decorations(false)
                .shadow(true)
                .resizable(false)
                .maximizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                // Files are dropped on the page itself, as in a browser.
                .disable_drag_drop_handler()
                // What is sounded starts on a shortcut, which the page does not count as a click.
                .additional_browser_args(
                    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required",
                )
                .on_navigation(|url| {
                    is_home(url) || url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost")
                })
                .build()?;
            if let Some(screen) = window.primary_monitor()? {
                let (area, scale) = (screen.work_area(), screen.scale_factor());
                let size = window.outer_size()?;
                let edge = (EDGE * scale) as i32;
                window.set_position(PhysicalPosition::new(
                    area.position.x + area.size.width as i32 - size.width as i32 - edge,
                    area.position.y + area.size.height as i32 - size.height as i32 - edge,
                ))?;
            }
            // Taken by another program, the shortcut is only missing: the icon does the same.
            let _ = app.global_shortcut().register(shortcut);
            tray(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing puts it away; « Quitter » ends it.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("Trame could not start");
}
