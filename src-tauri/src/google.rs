// google.rs: everything that talks to Google.
//
//   - sign_in():       opens your browser so you can pick a Google account and say yes.
//                      We only ask to READ your calendar list and your events.
//   - access_token():  turns the saved sign-in into a short-lived pass for one account.
//   - list_calendars() / list_events(): read from Google Calendar.
//
// Where secrets live:
//   - the Google key file is NOT in this project. It is read from
//     %APPDATA%\FlowerClock\google_client.json
//   - each account's long-lived sign-in (a "refresh token") is kept in the
//     Windows Credential Manager, never in a file and never in git.

use base64::{
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
    Engine,
};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
};

// Read-only: we can see the list of calendars and the events, and change nothing.
const SCOPES: &str = "https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly";
// The name people see. The storage names below stay the same, so earlier sign-ins keep working.
const APP_NAME: &str = if cfg!(feature = "notebook") { "Peace Out" } else { "Flower Clock" };
const CREDENTIAL_SERVICE: &str = "FlowerClock";
const CALENDAR_API: &str = "https://www.googleapis.com/calendar/v3";

// ---------------------------------------------------------------- errors
#[derive(Debug)]
pub enum GoogleError {
    /// Google says this account's sign-in has run out: the person must sign in again.
    NeedsSignIn,
    /// Anything else (no internet, a Google hiccup...), in plain words.
    Other(String),
}

impl From<reqwest::Error> for GoogleError {
    fn from(e: reqwest::Error) -> Self {
        GoogleError::Other(format!("Could not reach Google ({e})"))
    }
}

impl GoogleError {
    pub fn message(&self) -> String {
        match self {
            GoogleError::NeedsSignIn => "Please sign in again.".to_string(),
            GoogleError::Other(m) => m.clone(),
        }
    }
}

// ---------------------------------------------------------------- the key file
#[derive(Deserialize)]
struct ClientFile {
    installed: Client,
}

#[derive(Deserialize, Clone)]
struct Client {
    client_id: String,
    client_secret: String,
    auth_uri: String,
    token_uri: String,
}

/// The folder where Flower Clock keeps its settings and the Google key file.
pub fn data_dir() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
    PathBuf::from(base).join("FlowerClock")
}

fn load_client() -> Result<Client, GoogleError> {
    let path = data_dir().join("google_client.json");
    let text = std::fs::read_to_string(&path).map_err(|_| {
        GoogleError::Other(format!("The Google key file was not found. Put it at {}", path.display()))
    })?;
    let file: ClientFile = serde_json::from_str(&text)
        .map_err(|_| GoogleError::Other("The Google key file could not be read. Is it a Desktop app key?".into()))?;
    Ok(file.installed)
}

// ---------------------------------------------------------------- saved sign-ins
fn credential(email: &str) -> Result<keyring::Entry, GoogleError> {
    keyring::Entry::new(CREDENTIAL_SERVICE, email)
        .map_err(|e| GoogleError::Other(format!("Could not open the Windows Credential Manager ({e})")))
}

fn save_refresh_token(email: &str, token: &str) -> Result<(), GoogleError> {
    credential(email)?
        .set_password(token)
        .map_err(|e| GoogleError::Other(format!("Could not save your sign-in safely ({e})")))
}

/// Forget an account's sign-in completely.
pub fn forget_account(email: &str) {
    if let Ok(entry) = credential(email) {
        let _ = entry.delete_credential();
    }
    token_cache().lock().unwrap().remove(email);
}

// Short-lived passes, kept only in memory.
fn token_cache() -> &'static Mutex<HashMap<String, (String, Instant)>> {
    static CACHE: OnceLock<Mutex<HashMap<String, (String, Instant)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    expires_in: u64,
    refresh_token: Option<String>,
}

#[derive(Deserialize)]
struct TokenError {
    error: Option<String>,
}

/// A valid short-lived pass for this account. Refreshes it when it is old.
pub async fn access_token(email: &str) -> Result<String, GoogleError> {
    if let Some((token, until)) = token_cache().lock().unwrap().get(email) {
        if Instant::now() < *until {
            return Ok(token.clone());
        }
    }
    let client = load_client()?;
    let refresh = credential(email)?
        .get_password()
        .map_err(|_| GoogleError::NeedsSignIn)?;

    let reply = reqwest::Client::new()
        .post(&client.token_uri)
        .form(&[
            ("client_id", client.client_id.as_str()),
            ("client_secret", client.client_secret.as_str()),
            ("refresh_token", refresh.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await?;

    if !reply.status().is_success() {
        let body: TokenError = reply.json().await.unwrap_or(TokenError { error: None });
        // "invalid_grant" is Google saying the sign-in expired or was taken back.
        return Err(if body.error.as_deref() == Some("invalid_grant") {
            GoogleError::NeedsSignIn
        } else {
            GoogleError::Other("Google would not renew the sign-in. Try again in a moment.".into())
        });
    }
    let token: TokenResponse = reply.json().await?;
    let until = Instant::now() + Duration::from_secs(token.expires_in.saturating_sub(60));
    token_cache()
        .lock()
        .unwrap()
        .insert(email.to_string(), (token.access_token.clone(), until));
    Ok(token.access_token)
}

// ---------------------------------------------------------------- signing in
fn random_text(bytes: usize) -> String {
    let mut data = vec![0u8; bytes];
    for b in data.iter_mut() {
        *b = rand::random::<u8>();
    }
    URL_SAFE_NO_PAD.encode(data)
}

/// The little page the browser shows after signing in. It carries its own font,
/// the same Limkin Pixel as the app, so even this page uses only our fonts.
fn done_page(message: &str) -> String {
    let font = STANDARD.encode(include_bytes!("../../fonts/limkin/TMT-LimkinPixel-Book.woff2"));
    format!(
        "<!doctype html><meta charset=utf-8><title>{APP_NAME}</title>\
<style>@font-face{{font-family:L;src:url(data:font/woff2;base64,{font})}}\
body{{margin:0;height:100vh;display:grid;place-items:center;background:#f8ecc6;color:#1f2f5c;font:24px L}}\
p{{border:4px solid #1f2f5c;background:#fbe3ea;padding:24px 32px}}</style>\
<p>{message}</p>"
    )
}

pub struct SignedIn {
    pub email: String,
}

/// Open the browser, let the person pick a Google account, and save the result.
pub async fn sign_in() -> Result<SignedIn, GoogleError> {
    let client = load_client()?;

    // We listen on our own computer only (127.0.0.1) for Google to send the person back.
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| GoogleError::Other(format!("Could not start the sign-in ({e})")))?;
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(0);
    let redirect = format!("http://127.0.0.1:{port}");

    // PKCE: a one-time secret that proves the answer comes back to the same app.
    let verifier = random_text(48);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let state = random_text(16);

    let mut url = Url::parse(&client.auth_uri).map_err(|_| GoogleError::Other("Bad Google address.".into()))?;
    url.query_pairs_mut()
        .append_pair("client_id", &client.client_id)
        .append_pair("redirect_uri", &redirect)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state)
        .append_pair("access_type", "offline")
        // "select_account" lets the person choose between all their Google accounts.
        .append_pair("prompt", "select_account consent");
    open::that(url.as_str()).map_err(|_| GoogleError::Other("Could not open your browser.".into()))?;

    // Wait up to 4 minutes for the browser to come back to us.
    let (mut stream, _) = tokio::time::timeout(Duration::from_secs(240), listener.accept())
        .await
        .map_err(|_| GoogleError::Other("The sign-in took too long. Please try again.".into()))?
        .map_err(|e| GoogleError::Other(format!("Sign-in failed ({e})")))?;
    let mut buffer = vec![0u8; 8192];
    let read = stream.read(&mut buffer).await.unwrap_or(0);
    let request = String::from_utf8_lossy(&buffer[..read]).to_string();
    let path = request.split_whitespace().nth(1).unwrap_or("/");
    let answer = Url::parse(&format!("http://127.0.0.1{path}")).ok();

    let param = |name: &str| -> Option<String> {
        answer
            .as_ref()?
            .query_pairs()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.to_string())
    };
    let code = param("code");
    let fine = code.is_some() && param("state").as_deref() == Some(state.as_str());

    let page = done_page(&if fine {
        format!("All done. You can close this tab and go back to {APP_NAME}.")
    } else {
        "The sign-in was cancelled. You can close this tab.".to_string()
    });
    let reply = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        page.len(),
        page
    );
    let _ = stream.write_all(reply.as_bytes()).await;
    let _ = stream.shutdown().await;
    let code = match (fine, code) {
        (true, Some(code)) => code,
        _ => return Err(GoogleError::Other("The sign-in was cancelled.".into())),
    };

    // Trade the one-time code for the real sign-in.
    let reply = reqwest::Client::new()
        .post(&client.token_uri)
        .form(&[
            ("client_id", client.client_id.as_str()),
            ("client_secret", client.client_secret.as_str()),
            ("code", code.as_str()),
            ("code_verifier", verifier.as_str()),
            ("redirect_uri", redirect.as_str()),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await?;
    if !reply.status().is_success() {
        return Err(GoogleError::Other("Google did not accept the sign-in. Please try again.".into()));
    }
    let token: TokenResponse = reply.json().await?;
    let refresh = token
        .refresh_token
        .ok_or_else(|| GoogleError::Other("Google did not give a lasting sign-in. Please try again.".into()))?;

    // Which account is this? Its main calendar is named after its email address.
    let calendars = fetch_calendars(&token.access_token).await?;
    let email = calendars
        .iter()
        .find(|c| c.primary)
        .map(|c| c.id.clone())
        .ok_or_else(|| GoogleError::Other("Could not tell which Google account this is.".into()))?;

    save_refresh_token(&email, &refresh)?;
    let until = Instant::now() + Duration::from_secs(token.expires_in.saturating_sub(60));
    token_cache().lock().unwrap().insert(email.clone(), (token.access_token, until));
    Ok(SignedIn { email })
}

// ---------------------------------------------------------------- calendars
#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CalendarInfo {
    pub id: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub summary_override: Option<String>,
    #[serde(default)]
    pub primary: bool,
    #[serde(default)]
    pub access_role: String,
    /// "Shown in the Google Calendar sidebar" (Google's own tick box).
    #[serde(default)]
    pub selected: bool,
}

#[derive(Deserialize)]
struct CalendarList {
    #[serde(default)]
    items: Vec<CalendarInfo>,
}

async fn fetch_calendars(access_token: &str) -> Result<Vec<CalendarInfo>, GoogleError> {
    let mut url = Url::parse(&format!("{CALENDAR_API}/users/me/calendarList")).unwrap();
    url.query_pairs_mut()
        .append_pair("minAccessRole", "reader")
        .append_pair("maxResults", "250")
        .append_pair("fields", "items(id,summary,summaryOverride,primary,accessRole,selected)");
    let reply = reqwest::Client::new().get(url).bearer_auth(access_token).send().await?;
    if reply.status() == reqwest::StatusCode::UNAUTHORIZED {
        return Err(GoogleError::NeedsSignIn);
    }
    if !reply.status().is_success() {
        return Err(GoogleError::Other("Google would not show the list of calendars.".into()));
    }
    let list: CalendarList = reply.json().await?;
    Ok(list.items)
}

pub async fn list_calendars(email: &str) -> Result<Vec<CalendarInfo>, GoogleError> {
    let token = access_token(email).await?;
    fetch_calendars(&token).await
}

// ---------------------------------------------------------------- events
#[derive(Deserialize, Debug)]
pub struct EventTime {
    #[serde(rename = "dateTime")]
    pub date_time: Option<String>, // set for meetings with a time
    #[allow(dead_code)]
    pub date: Option<String>, //      set for all-day events (we skip those)
    #[serde(rename = "timeZone")]
    pub time_zone: Option<String>, // the time zone the meeting was made in, like "Europe/Berlin"
}

#[derive(Deserialize, Debug)]
pub struct Attendee {
    #[serde(rename = "self", default)]
    pub is_me: bool,
    #[serde(rename = "responseStatus")]
    pub response_status: Option<String>,
    #[serde(rename = "displayName")]
    pub display_name: Option<String>,
    pub email: Option<String>,
}

/// Only what we need from an event. The title and guest names are used for the note box after
/// a meeting. They are kept only in the notes file on this computer, never sent anywhere.
#[derive(Deserialize, Debug)]
pub struct RawEvent {
    #[serde(default, rename="attendeesOmitted")]
    pub incomplete: bool,
    pub description: Option<String>,
    #[serde(rename = "conferenceData")]
    pub conference: Option<serde_json::Value>,
    #[serde(rename = "hangoutLink")]
    pub meet: Option<String>,
    pub location: Option<String>,
    pub id: String,
    #[serde(rename = "iCalUID")]
    pub ical_uid: Option<String>,
    pub status: Option<String>,
    #[serde(rename = "eventType")]
    pub event_type: Option<String>,
    pub start: Option<EventTime>,
    pub end: Option<EventTime>,
    pub summary: Option<String>,
    #[serde(default)]
    pub attendees: Vec<Attendee>,
}

#[derive(Deserialize)]
struct EventList {
    #[serde(default)]
    items: Vec<RawEvent>,
}

/// Events of one calendar that start between `from` and `to` (RFC 3339 times).
pub async fn list_events(
    email: &str,
    calendar_id: &str,
    from: &str,
    to: &str,
) -> Result<Vec<RawEvent>, GoogleError> {
    let token = access_token(email).await?;
    let mut url = Url::parse(&format!("{CALENDAR_API}/calendars/")).unwrap();
    // push() safely escapes the @ and # that calendar ids contain
    url.path_segments_mut().unwrap().pop_if_empty().push(calendar_id).push("events");
    url.query_pairs_mut()
        .append_pair("singleEvents", "true")
        .append_pair("orderBy", "startTime")
        .append_pair("timeMin", from)
        .append_pair("timeMax", to)
        .append_pair("maxResults", "250")
        // Scan descriptions for recognized video links. Do not store the description.
        .append_pair(
            "fields",
            "items(id,iCalUID,status,eventType,summary,description,hangoutLink,conferenceData(entryPoints(entryPointType,uri)),location,start,end,attendeesOmitted,attendees(self,responseStatus,displayName,email))",
        );
    let reply = reqwest::Client::new().get(url).bearer_auth(&token).send().await?;
    if reply.status() == reqwest::StatusCode::UNAUTHORIZED {
        token_cache().lock().unwrap().remove(email);
        return Err(GoogleError::NeedsSignIn);
    }
    if !reply.status().is_success() {
        return Err(GoogleError::Other("Google would not show the events.".into()));
    }
    let list: EventList = reply.json().await?;
    Ok(list.items)
}