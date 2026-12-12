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
