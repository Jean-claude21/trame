// A small window that stays beside the person's work (spec 052). Everything it shows comes from Trame;
// this program only gives it a place on the desk: size, shortcut, icon beside the clock, start with Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{path::PathBuf, sync::Mutex, time::Duration};

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, LogicalSize, Manager, Monitor, PhysicalPosition, Url, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_opener::OpenerExt;

const HOME: &str = env!("TRAME_URL");
const WINDOW: &str = "companion";
/// Its side at rest: the mascot alone.
const REST: f64 = 56.0;
/// The space left between the window and the edges of the screen, in screen pixels at 100 %. Windows
/// already leaves some around what is seen, where its shadow falls.
const EDGE: f64 = 0.0;

fn is_home(url: &Url) -> bool {
    Url::parse(HOME).is_ok_and(|home| home.origin() == url.origin())
}

/// Where the person put it: the corner that stays while the window grows and shrinks, in screen pixels.
#[derive(Clone, Copy)]
struct Place {
    /// Against the left edge of the screen; otherwise the right one.
    left: bool,
    x: i32,
    bottom: i32,
}
struct Kept(Mutex<Option<Place>>);

fn place_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join("place"))
}
fn read_place(app: &AppHandle) -> Option<Place> {
    let text = std::fs::read_to_string(place_file(app)?).ok()?;
    let mut parts = text.split_whitespace();
    let left = parts.next()? == "left";
    Some(Place {
        left,
        x: parts.next()?.parse().ok()?,
        bottom: parts.next()?.parse().ok()?,
    })
}
fn write_place(app: &AppHandle, place: Place) {
    let Some(file) = place_file(app) else { return };
    let side = if place.left { "left" } else { "right" };
    // Not kept, it only starts again in its first corner.
    let _ = file.parent().map(std::fs::create_dir_all);
    let _ = std::fs::write(file, format!("{side} {} {}", place.x, place.bottom));
}

/// The edges a window may take on a screen: left, top, right, bottom.
fn edges(screen: &Monitor) -> (i32, i32, i32, i32) {
    let area = screen.work_area();
    let edge = (EDGE * screen.scale_factor()) as i32;
    (
        area.position.x + edge,
        area.position.y + edge,
        area.position.x + area.size.width as i32 - edge,
        area.position.y + area.size.height as i32 - edge,
    )
}
/// The screen a point is on; one that was unplugged leaves the main one.
fn screen_at(window: &WebviewWindow, x: i32, y: i32) -> tauri::Result<Option<Monitor>> {
    let found = window.available_monitors()?.into_iter().find(|m| {
        let (at, size) = (m.position(), m.size());
        (at.x..=at.x + size.width as i32).contains(&x) && (at.y..=at.y + size.height as i32).contains(&y)
    });
    match found {
        Some(screen) => Ok(Some(screen)),
        None => window.primary_monitor(),
    }
}

/// Its place, brought back inside a screen that is there.
fn placed(window: &WebviewWindow) -> tauri::Result<Option<(Place, Monitor)>> {
    let kept = *window.state::<Kept>().0.lock().unwrap();
    let screen = match kept {
        Some(p) => screen_at(window, p.x, p.bottom)?,
        None => window.primary_monitor()?,
    };
    Ok(screen.map(|screen| {
        let (left, top, right, bottom) = edges(&screen);
        let on_left = kept.is_some_and(|p| p.left);
        let place = Place {
            left: on_left,
            x: if on_left { left } else { right },
            bottom: kept.map_or(bottom, |p| p.bottom.clamp(top, bottom)),
        };
        (place, screen)
    }))
}

/// The window takes the size of what it shows. The corner the person chose stays where it is, and the
/// window never leaves the screen. Answers the side it is on, for the page to open the other way.
#[tauri::command]
fn fit(window: WebviewWindow, width: f64, height: f64) -> Result<&'static str, String> {
    let run = || -> tauri::Result<&'static str> {
        let Some((place, screen)) = placed(&window)? else {
            return Ok("right");
        };
        let size = LogicalSize::new(width.clamp(40.0, 900.0), height.clamp(40.0, 1200.0))
            .to_physical::<i32>(screen.scale_factor());
        let (_, top, ..) = edges(&screen);
        // Around what is shown, Windows counts a frame that is not seen.
        let (outer, inner) = (window.outer_size()?, window.inner_size()?);
        let width = size.width + outer.width.saturating_sub(inner.width) as i32;
        let height = size.height + outer.height.saturating_sub(inner.height) as i32;
        let x = if place.left { place.x } else { place.x - width };
        let y = (place.bottom - height).max(top);
        window.set_size(tauri::PhysicalSize::new(size.width as u32, size.height as u32))?;
        window.set_position(PhysicalPosition::new(x, y))?;
        Ok(if place.left { "left" } else { "right" })
    };
    run().map_err(|e| e.to_string())
}

/// Moves the window with the mouse; let go, it joins the nearest side and that place is kept.
#[tauri::command]
fn drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())?;
    std::thread::spawn(move || {
        while held() {
            std::thread::sleep(Duration::from_millis(30));
        }
        let _ = settle(&window);
    });
    Ok(())
}

fn settle(window: &WebviewWindow) -> tauri::Result<()> {
    let (at, size) = (window.outer_position()?, window.outer_size()?);
    let (w, h) = (size.width as i32, size.height as i32);
    let Some(screen) = screen_at(window, at.x + w / 2, at.y + h / 2)? else {
        return Ok(());
    };
    let (left, top, right, bottom) = edges(&screen);
    let on_left = at.x + w / 2 < (left + right) / 2;
    let place = Place {
        left: on_left,
        x: if on_left { left } else { right },
        bottom: (at.y + h).clamp((top + h).min(bottom), bottom),
    };
    *window.state::<Kept>().0.lock().unwrap() = Some(place);
    write_place(window.app_handle(), place);
    let to = (if on_left { left } else { right - w }, place.bottom - h);
    // Seen to go there, in about a sixth of a second.
    for step in 1..=10 {
        let rest = (1.0 - step as f64 / 10.0).powi(3);
        window.set_position(PhysicalPosition::new(
            to.0 + ((at.x - to.0) as f64 * rest) as i32,
            to.1 + ((at.y - to.1) as f64 * rest) as i32,
        ))?;
        std::thread::sleep(Duration::from_millis(16));
    }
    let side = if on_left { "left" } else { "right" };
    window.eval(format!(
        "window.dispatchEvent(new CustomEvent('trame-side',{{detail:'{side}'}}))"
    ))
}

/// Whether a mouse button is held, whichever hand uses it.
#[cfg(windows)]
fn held() -> bool {
    #[link(name = "user32")]
    extern "system" {
        fn GetAsyncKeyState(key: i32) -> i16;
    }
    // 1 and 2 are the left and right buttons; the sign says « held now ».
    unsafe { GetAsyncKeyState(1) < 0 || GetAsyncKeyState(2) < 0 }
}
#[cfg(not(windows))]
fn held() -> bool {
    false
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
            app.manage(Kept(Mutex::new(read_place(app.handle()))));
            // The first page is ours: it waits for Trame to answer, then goes there.
            let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("index.html".into()))
                .title("Trame")
                .initialization_script(format!("window.__TRAME_HOME__='{HOME}';"))
                .inner_size(REST, REST)
                // Windows would not let it be this small.
                .min_inner_size(REST, REST)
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
            fit(window, REST, REST)?;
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
