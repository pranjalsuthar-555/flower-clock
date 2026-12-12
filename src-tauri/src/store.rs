// store.rs: what the app remembers between runs, in one small file on this computer:
//   %APPDATA%\FlowerClock\settings.json
//
// It holds which Google accounts are connected and which of their calendars count.
// It never holds a password, a sign-in token or a meeting title.
// (Sign-in tokens live in the Windows Credential Manager, see google.rs.)

use crate::google::data_dir;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Settings {
    #[serde(default)]
    pub accounts: Vec<Account>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub email: String,
    /// The ids of the calendars the person ticked.
    #[serde(default)]
    pub calendars: Vec<String>,
    /// True when Google says this account must sign in again.
    #[serde(default)]
    pub needs_signin: bool,
}

// Only one place writes the file at a time.
static FILE_LOCK: Mutex<()> = Mutex::new(());

fn path() -> std::path::PathBuf {
    data_dir().join("settings.json")
}

pub fn load() -> Settings {
    let _guard = FILE_LOCK.lock().unwrap();
    std::fs::read_to_string(path())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

// ---------------------------------------------------------------- the day files
// Step 3 keeps three more small files next to settings.json. The page decides what is
// inside them (see src/storage.ts); here we only read and write the text.
//   profile.json   the person's start/end time, name, what relaxes them, city
//   day.json       the answers of each evening, one entry per date
//   feedback.json  "More like this" / "Not for me" taps
//   vase.json      where each day's stems were placed on the kenzan
//   world.json     the people and places you work with, and your home currency
//   rates.json     the last exchange rates that were fetched (so they work offline)
// Only these six names are allowed, so the page can never write anywhere else.
const DAY_FILES: [&str; 6] = ["profile", "day", "feedback", "vase", "world", "rates"];

pub fn read_named(name: &str) -> Result<String, String> {
    if !DAY_FILES.contains(&name) {
        return Err("unknown file".into());
    }
    let _guard = FILE_LOCK.lock().unwrap();
    // A missing file is fine: it just means nothing was saved yet.
    Ok(std::fs::read_to_string(data_dir().join(format!("{name}.json"))).unwrap_or_default())
}

pub fn write_named(name: &str, text: &str) -> Result<(), String> {
    if !DAY_FILES.contains(&name) {
        return Err("unknown file".into());
    }
    // refuse anything that is not valid JSON, so a bug can't corrupt the file
    serde_json::from_str::<serde_json::Value>(text).map_err(|_| "not valid JSON".to_string())?;
    let _guard = FILE_LOCK.lock().unwrap();
    std::fs::create_dir_all(data_dir()).map_err(|e| e.to_string())?;
    std::fs::write(data_dir().join(format!("{name}.json")), text).map_err(|e| e.to_string())
}

/// Change the settings and save them.
pub fn update(change: impl FnOnce(&mut Settings)) {
    let _guard = FILE_LOCK.lock().unwrap();
    let mut settings: Settings = std::fs::read_to_string(path())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    change(&mut settings);
    let _ = std::fs::create_dir_all(data_dir());
    if let Ok(text) = serde_json::to_string_pretty(&settings) {
        let _ = std::fs::write(path(), text);
    }
}
