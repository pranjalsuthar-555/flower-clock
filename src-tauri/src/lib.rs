// lib.rs: the "outside" part of Flower Clock.
//
// It does three jobs:
//   1. puts the small see-through window in the bottom-right corner of the main screen
//   2. shows and hides that window when the flower asks (without stealing focus)
//   3. adds the tray icon with two items: "Bloom now" and "Quit"

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager, WebviewWindow,
};

// The gap between the window and the screen edge, in real screen pixels.
const EDGE_GAP: i32 = 12;

// Move the window to the bottom-right corner of the main screen.
// We use the "work area", which leaves out the taskbar, so the flower sits above it.
fn move_to_corner(window: &WebviewWindow) {
    if let (Ok(Some(monitor)), Ok(size)) = (window.primary_monitor(), window.outer_size()) {
        let area = monitor.work_area();
        let x = area.position.x + area.size.width as i32 - size.width as i32 - EDGE_GAP;
        let y = area.position.y + area.size.height as i32 - size.height as i32 - EDGE_GAP;
        let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

// Called by the page when a bloom starts. The window is set up as "not focusable"
// (see tauri.conf.json), so showing it never takes over the keyboard.
#[tauri::command]
fn show_flower(window: WebviewWindow) {
    move_to_corner(&window);
    let _ = window.show();
}

// Called by the page when the bloom is over, so the empty window can't block clicks.
#[tauri::command]
fn hide_flower(window: WebviewWindow) {
    let _ = window.hide();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![show_flower, hide_flower])
        .setup(|app| {
            // The tray menu is drawn by Windows itself, so we only give it the words.
            let bloom = MenuItem::with_id(app, "bloom", "Bloom now", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&bloom, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Flower Clock")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    // "Bloom now": tell the page to play the animation.
                    "bloom" => {
                        let _ = app.emit("bloom", ());
                    }
                    // "Quit": close the app cleanly (this also removes the tray icon).
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            // Put the window in its corner right away.
            if let Some(window) = app.get_webview_window("main") {
                move_to_corner(&window);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Flower Clock");
}
