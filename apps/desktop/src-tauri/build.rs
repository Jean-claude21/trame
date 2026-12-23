fn main() {
    // The address the application opens, fixed when it is built.
    println!("cargo:rerun-if-env-changed=TRAME_URL");
    let manifest = tauri_build::AppManifest::new().commands(&["fit", "drag", "open_trame"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("the build of the window failed");
}
