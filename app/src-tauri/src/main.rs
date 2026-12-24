#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// A window around the game. The page gets no access to files or anything else on the computer.
fn main() {
    tauri::Builder::default().run(tauri::generate_context!()).expect("Meridian could not open its window");
}
