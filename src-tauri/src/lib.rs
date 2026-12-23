// lib.rs: the "outside" part of Flower Clock.
//
// It does these jobs:
//   1. puts the small see-through window in the bottom-right corner of the main screen
//   2. shows and hides that window when the flower asks (without stealing focus)
//   3. adds the tray icon: "Bloom now", "Settings" and "Quit"
//   4. opens the Setup window, where you connect Google accounts and pick calendars
//   5. runs the meeting clock in the background (see meetings.rs)
//   6. opens the note box after each meeting and keeps the notes (see notes.rs)
//   7. saves the day settings and answers as small files on this computer (see store.rs)
//   8. opens the vase window (from the tray "Arrange", or by clicking the flower)
//   9. opens the herbarium window (from the tray, or by clicking the "last time" note on a bud)

mod google;
mod meetings;
mod notes;
mod sorter;
mod store;

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

// The gap between the window and the screen edge, in real screen pixels.
const EDGE_GAP: i32 = 12;

// The folder inside Pictures where saved images go.
const PICTURES: &str = if cfg!(feature = "notebook") { "Peace Out" } else { "Flower Clock" };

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
    PAGE_WANTS_CLICKTHROUGH.store(on, Ordering::Relaxed);
    HOVER_CATCHING.store(false, Ordering::Relaxed); // the page has just set things its own way
    let _ = window.set_ignore_cursor_events(on);
}

// ---------------------------------------------------------------- clicking the flower
// While the flower sits there, clicks pass through it. To let a click on the flower itself open
// the vase, a small watcher looks at where the mouse is: only while the mouse is over the middle
// of the resting flower does the window catch clicks, and the moment it leaves, clicks pass through again.
static PAGE_WANTS_CLICKTHROUGH: AtomicBool = AtomicBool::new(true);
static HOVER_CATCHING: AtomicBool = AtomicBool::new(false);

/// The flower window is square at rest: Small 280, Medium 360 or Large 440 (screen points).
const FLOWER_SIZES: [f64; 3] = [280.0, 360.0, 440.0];

/// The part of the resting flower (from the window's top-left) that opens the vase: the middle 80 percent.
fn flower_hit(side: f64) -> (f64, f64, f64, f64) {
    (side * 0.1, side * 0.1, side * 0.9, side * 0.9)
}

/// Something else on the flower window that can be clicked (the "last time" note on a bud): left, top, right, bottom.
static HIT_RECT: Mutex<Option<(f64, f64, f64, f64)>> = Mutex::new(None);

#[tauri::command]
fn set_hit_rect(x: f64, y: f64, width: f64, height: f64) {
    *HIT_RECT.lock().unwrap() = Some((x, y, x + width, y + height));
}

#[tauri::command]
fn clear_hit_rect() {
    *HIT_RECT.lock().unwrap() = None;
}

fn watch_the_mouse(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_millis(80));
        let Some(window) = app.get_webview_window("main") else { continue };
        if !PAGE_WANTS_CLICKTHROUGH.load(Ordering::Relaxed) || !window.is_visible().unwrap_or(false) {
            continue;
        }
        let scale = window.scale_factor().unwrap_or(1.0);
        let (Ok(pos), Ok(size), Ok(mouse)) = (window.outer_position(), window.outer_size(), window.cursor_position()) else {
            continue;
        };
        // only the plain flower size (not while a label, card or box has made the window bigger)
        let (w, h) = (size.width as f64 / scale, size.height as f64 / scale);
        let resting = (w - h).abs() < 1.5 && FLOWER_SIZES.iter().any(|s| (w - s).abs() < 1.5);
        let (x, y) = ((mouse.x - pos.x as f64) / scale, (mouse.y - pos.y as f64) / scale);
        let custom = *HIT_RECT.lock().unwrap();
        let (rect, allowed) = match custom {
            Some(r) => (r, true),
            None => (flower_hit(w), resting),
        };
        let over = allowed && x >= rect.0 && x <= rect.2 && y >= rect.1 && y <= rect.3;
        if over != HOVER_CATCHING.load(Ordering::Relaxed) {
            HOVER_CATCHING.store(over, Ordering::Relaxed);
            let _ = window.set_ignore_cursor_events(!over);
        }
    });
}

// ---------------------------------------------------------------- the herbarium window
// A normal window, like Settings. A search can be handed to it (the "last time" note does that).
static PENDING_SEARCH: Mutex<Option<String>> = Mutex::new(None);

fn open_herbarium_window(app: &AppHandle, query: Option<String>) {
    if let Some(window) = app.get_webview_window("herbarium") {
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit("herbarium-search", query); // an open window hears it at once
        return;
    }
    *PENDING_SEARCH.lock().unwrap() = query; // a new window asks for it when it starts
    let _ = WebviewWindowBuilder::new(app, "herbarium", WebviewUrl::App("index.html".into()))
        .title("Herbarium")
        .inner_size(600.0, 760.0)
        .min_inner_size(420.0, 400.0)
        .center()
        .build();
}

// (async on purpose, like open_vase: a window made inside a plain command freezes the app on Windows.)
#[tauri::command]
async fn open_herbarium(app: AppHandle, query: Option<String>) {
    open_herbarium_window(&app, query);
}

/// The new herbarium window asks once for the search it was opened with.
#[tauri::command]
fn herbarium_take_search() -> Option<String> {
    PENDING_SEARCH.lock().unwrap().take()
}

// ---------------------------------------------------------------- the flower clock and the converter
// Two more normal windows, opened from the tray (see src/FlowerClock.tsx and src/Convert.tsx).
fn open_plain_window(app: &AppHandle, label: &str, title: &str, width: f64, height: f64) {
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(width, height)
        .min_inner_size(width.min(360.0), 360.0)
        .center()
        .build();
}

fn open_flower_clock(app: &AppHandle) {
    open_plain_window(app, "flowers", "Flower clock", 520.0, 780.0);
}

fn open_convert(app: &AppHandle) {
    open_plain_window(app, "convert", "Convert", 380.0, 420.0);
}

// The same two windows by name, for the page and for testing (async on purpose, like open_vase).
#[tauri::command]
async fn open_tool_window(app: AppHandle, which: String) {
    match which.as_str() {
        "flowers" => open_flower_clock(&app),
        "convert" => open_convert(&app),
        _ => {}
    }
}

// ---------------------------------------------------------------- the vase window
// A normal window, like Settings, with the kenzan, the bowl and today's stems (see src/Vase.tsx).
fn open_vase_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("vase") {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "vase", WebviewUrl::App("index.html".into()))
        .title("Kenzan")
        .inner_size(464.0, 600.0)
        .resizable(false)
        .center()
        .build();
}

// The flower window calls this when you click the flower.
// (async on purpose: on Windows a window made inside a plain command freezes the app, same as open_settings.)
#[tauri::command]
async fn open_vase(app: AppHandle) {
    open_vase_window(&app);
}

// ---------------------------------------------------------------- the evening card image
// The page draws the card and sends the PNG bytes here. We save it in
// Pictures\Flower Clock\ and tell the page where it went.
// The file name comes in the "filename" header, for example flower-clock-2026-12-12.png.
#[tauri::command]
fn save_card(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no image received".into());
    };
    let name = request
        .headers()
        .get("filename")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("flower-clock-card.png");
    // keep only a plain file name, so nothing can be written anywhere else
    let name: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '.').collect();
    if !name.ends_with(".png") {
        return Err("not a png name".into());
    }
    let folder = app
        .path()
        .picture_dir()
        .map_err(|e| e.to_string())?
        .join(PICTURES);
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = folder.join(name);
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

// Put a saved card on the clipboard as a picture, so it can be pasted straight into a chat or post.
// Only files inside Pictures\Flower Clock can be copied.
#[tauri::command]
fn copy_card(app: AppHandle, path: String) -> Result<(), String> {
    let folder = app
        .path()
        .picture_dir()
        .map_err(|e| e.to_string())?
        .join(PICTURES);
    let file = std::path::PathBuf::from(&path);
    let inside = file.canonicalize().ok().zip(folder.canonicalize().ok()).is_some_and(|(f, d)| f.starts_with(d));
    if !inside {
        return Err("that file is not a Flower Clock card".into());
    }
    let picture = image::open(&file).map_err(|e| e.to_string())?.to_rgba8();
    let (width, height) = picture.dimensions();
    arboard::Clipboard::new()
        .and_then(|mut clipboard| {
            clipboard.set_image(arboard::ImageData {
                width: width as usize,
                height: height as usize,
                bytes: picture.into_raw().into(),
            })
        })
        .map_err(|e| e.to_string())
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
    // the flower clock, the converter and the notes hear when people or the home currency change
    if name == "world" {
        let _ = app.emit("world-changed", ());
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
            save_card,
            copy_card,
            read_store,
            write_store,
            open_settings,
            open_tool_window,
            open_vase,
            open_herbarium,
            herbarium_take_search,
            set_hit_rect,
            clear_hit_rect,
            get_accounts,
            list_calendars,
            connect_google,
            save_calendars,
            remove_account,
            notes::note_next_waiting,
            notes::note_save,
            notes::vase_stems,
            notes::herbarium_notes
        ])
        .setup(|app| {
            // The tray menu is drawn by Windows itself, so we only give it the words.
            let bloom = MenuItem::with_id(app, "bloom", "Bloom now", true, None::<&str>)?;
            let arrange = MenuItem::with_id(app, "arrange", "Arrange", true, None::<&str>)?;
            let herbarium = MenuItem::with_id(app, "herbarium", "Herbarium", true, None::<&str>)?;
            let flowers = MenuItem::with_id(app, "flowers", "Flower clock", true, None::<&str>)?;
            let convert = MenuItem::with_id(app, "convert", "Convert", true, None::<&str>)?;
            let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            // "N notes waiting": greyed out and worded "No notes waiting" until a box has been hidden or missed.
            let notes_item = MenuItem::with_id(app, "notes", "No notes waiting", false, None::<&str>)?;
            notes::set_tray_item(notes_item.clone());
            let menu = Menu::with_items(app, &[&bloom, &arrange, &herbarium, &flowers, &convert, &notes_item, &settings, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Flower Clock")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    // "Bloom now": tell the page to play the animation.
                    "bloom" => {
                        let _ = app.emit("bloom", ());
                    }
                    // "Arrange": open the vase.
                    "arrange" => open_vase_window(app),
                    // "Herbarium": open the pressed pages.
                    "herbarium" => open_herbarium_window(app, None),
                    // "Flower clock": the ring of hours with the people you work with.
                    "flowers" => open_flower_clock(app),
                    // "Convert": a quick sum from one currency into your home currency.
                    "convert" => open_convert(app),
                    // "N notes waiting": the page opens the oldest waiting box.
                    "notes" => {
                        let _ = app.emit("open-note", ());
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

            // The notes file: tidy up, show the tray count, sort old notes later.
            notes::start(app.handle());

            // A click on the resting flower opens the vase.
            watch_the_mouse(app.handle().clone());

            // The meeting clock runs quietly in the background.
            tauri::async_runtime::spawn(meetings::run(app.handle().clone()));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Flower Clock");
}

#[cfg(feature = "notebook")]
mod notebook;
#[cfg(feature = "notebook")]
pub use notebook::run_notebook;
