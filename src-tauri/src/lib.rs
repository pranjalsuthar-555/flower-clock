// lib.rs: the "outside" part of Flower Clock.
//
// It does these jobs:
//   1. puts the small see-through window in the bottom-right corner of the main screen
//   2. shows and hides that window when the flower asks (without stealing focus)
//   3. adds the tray icon: "Bloom now", "Settings" and "Quit"
//   4. opens the Setup window, where you connect Google accounts and pick calendars
//   5. runs the meeting clock in the background (see meetings.rs)
//   6. saves the day settings and answers as small files on this computer (see store.rs)

mod google;
mod meetings;
mod store;

use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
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

// The evening card is bigger than the flower, so the page asks for a different size.
// The window grows and shrinks from the bottom-right corner, so it never jumps.
#[tauri::command]
fn resize_flower(window: WebviewWindow, width: f64, height: f64) {
    let _ = window.set_size(tauri::LogicalSize::new(width, height));
    move_to_corner(&window);
}

// The flower window never takes the keyboard (so it can't interrupt your typing elsewhere).
// The one exception: when you click into a text box on the evening card, it may take typing
// until you are done.
#[tauri::command]
fn set_typing(window: WebviewWindow, on: bool) {
    let _ = window.set_focusable(on);
    if on {
        let _ = window.set_focus();
    }
}

// While the flower just sits on the screen all day, clicks pass straight through it to
// whatever is underneath, so it never gets in the way. It only catches clicks when it
// has something to click (a bloom you can fold, or the evening card).
#[tauri::command]
fn set_clickthrough(window: WebviewWindow, on: bool) {
    let _ = window.set_ignore_cursor_events(on);
}

// Read or write one of the three day files (profile, day, feedback). See store.rs.
#[tauri::command]
fn read_store(name: String) -> Result<String, String> {
    store::read_named(&name)
}

#[tauri::command]
fn write_store(app: AppHandle, name: String, text: String) -> Result<(), String> {
    store::write_named(&name, &text)?;
    // the flower window listens, so a change in Settings shows up at once
    if name == "profile" {
        let _ = app.emit("profile-changed", ());
    }
    Ok(())
}

// ---------------------------------------------------------------- the Setup window
// A normal window (not the little flower one) for connecting Google and picking calendars.
fn open_setup(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("setup") {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "setup", WebviewUrl::App("index.html".into()))
        .title("Flower Clock")
        .inner_size(480.0, 700.0)
        .resizable(false)
        .center()
        .build();
}

// The flower window calls this when you click "Please sign in again".
#[tauri::command]
async fn open_settings(app: AppHandle) {
    open_setup(&app);
}

// ---------------------------------------------------------------- what the Setup window asks for
#[derive(Serialize)]
struct CalendarRow {
    id: String,
    name: String,
    primary: bool,
    selected: bool,
}

#[tauri::command]
fn get_accounts() -> Vec<store::Account> {
    store::load().accounts
}

// All calendars of one account, with the ones that count ticked.
#[tauri::command]
async fn list_calendars(email: String) -> Result<Vec<CalendarRow>, String> {
    let all = match google::list_calendars(&email).await {
        Ok(all) => all,
        Err(google::GoogleError::NeedsSignIn) => {
            let who = email.clone();
            store::update(|s| {
                if let Some(a) = s.accounts.iter_mut().find(|a| a.email == who) {
                    a.needs_signin = true;
                }
            });
            return Err("Please sign in again.".into());
        }
        Err(e) => return Err(e.message()),
    };
    let saved = store::load()
        .accounts
        .into_iter()
        .find(|a| a.email == email)
        .map(|a| a.calendars)
        .unwrap_or_default();
    Ok(all
        .into_iter()
        .map(|c| CalendarRow {
            selected: saved.contains(&c.id),
            name: c.summary_override.filter(|n| !n.is_empty()).unwrap_or(c.summary),
            primary: c.primary,
            id: c.id,
        })
        .collect())
}

// Open the browser, let the person pick a Google account, and remember it.
#[tauri::command]
async fn connect_google() -> Result<String, String> {
    let signed_in = google::sign_in().await.map_err(|e| e.message())?;
    let email = signed_in.email;
    let all = google::list_calendars(&email).await.map_err(|e| e.message())?;
    let defaults = meetings::default_calendars(&all);
    let who = email.clone();
    store::update(|s| match s.accounts.iter_mut().find(|a| a.email == who) {
        // an account we already knew: it just signed in again
        Some(account) => account.needs_signin = false,
        // a new account: start with the sensible calendars ticked
        None => s.accounts.push(store::Account {
            email: who,
            calendars: defaults,
            needs_signin: false,
        }),
    });
    meetings::request_refresh();
    Ok(email)
}

#[tauri::command]
fn save_calendars(email: String, ids: Vec<String>) {
    store::update(|s| {
        if let Some(account) = s.accounts.iter_mut().find(|a| a.email == email) {
            account.calendars = ids;
        }
    });
    meetings::request_refresh();
}

#[tauri::command]
fn remove_account(email: String) {
    google::forget_account(&email);
    store::update(|s| s.accounts.retain(|a| a.email != email));
    meetings::request_refresh();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            show_flower,
            hide_flower,
            resize_flower,
            set_typing,
            set_clickthrough,
            read_store,
            write_store,
            open_settings,
            get_accounts,
            list_calendars,
            connect_google,
            save_calendars,
            remove_account
        ])
        .setup(|app| {
            // The tray menu is drawn by Windows itself, so we only give it the words.
            let bloom = MenuItem::with_id(app, "bloom", "Bloom now", true, None::<&str>)?;
            let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&bloom, &settings, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Flower Clock")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    // "Bloom now": tell the page to play the animation.
                    "bloom" => {
                        let _ = app.emit("bloom", ());
                    }
                    // "Settings": open the Setup window.
                    "settings" => open_setup(app),
                    // "Quit": close the app cleanly (this also removes the tray icon).
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            // Put the window in its corner right away.
            if let Some(window) = app.get_webview_window("main") {
                move_to_corner(&window);
            }

            // First time: nothing is saved yet (no Google account and no day settings),
            // so open the Setup window.
            let no_profile = store::read_named("profile").unwrap_or_default().is_empty();
            if store::load().accounts.is_empty() || no_profile {
                open_setup(app.handle());
            }

            // The meeting clock runs quietly in the background.
            tauri::async_runtime::spawn(meetings::run(app.handle().clone()));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Flower Clock");
}
