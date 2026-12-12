// meetings.rs: which calendar events count as meetings, and when to bloom.
//
// A bud appears 10 minutes before a meeting, grows, and opens when it starts. We keep only the start
// time of each meeting. The title is never requested, so it cannot be stored or shown.

use crate::{
    google::{self, CalendarInfo, GoogleError, RawEvent},
    store,
};
use chrono::{DateTime, Duration, Local, Timelike};
use std::{
    collections::{HashMap, HashSet},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration as StdDuration, Instant},
};
use tauri::{AppHandle, Emitter};

const LEAD_MINUTES: i64 = 10; //        the bud appears this long before a meeting
const LOOK_AHEAD_HOURS: i64 = 3; //     how far ahead we read the calendar
const REFETCH_SECONDS: u64 = 300; //    how often we read the calendar again
const CHECK_SECONDS: u64 = 15; //       how often we ask "is a meeting coming up?"

pub struct Meeting {
    /// The same meeting on two calendars gets the same key, so it blooms only once.
    pub key: String,
    pub start: DateTime<Local>,
    /// The time zone the meeting was made in ("Europe/Berlin"), if Google says.
    /// Shown under the bud when it is not yours.
    pub time_zone: Option<String>,
}

/// Is this event a real meeting? If yes, when does it start?
pub fn to_meeting(event: &RawEvent) -> Option<Meeting> {
    // cancelled events do not count
    if event.status.as_deref() == Some("cancelled") {
        return None;
    }
    // only normal events: no focus time, out-of-office, working location or birthdays
    match event.event_type.as_deref() {
        None | Some("default") | Some("fromGmail") => {}
        _ => return None,
    }
    // meetings I declined do not count
    if event
        .attendees
        .iter()
        .any(|a| a.is_me && a.response_status.as_deref() == Some("declined"))
    {
        return None;
    }
    // all-day events only have a date, no time: they do not count
    let event_start = event.start.as_ref()?;
    let text = event_start.date_time.as_ref()?;
    let start = DateTime::parse_from_rfc3339(text).ok()?.with_timezone(&Local);

    let uid = event.ical_uid.clone().unwrap_or_else(|| event.id.clone());
    Some(Meeting {
        key: format!("{uid}|{}", start.timestamp()),
        start,
        time_zone: event_start.time_zone.clone(),
    })
}

/// Which calendars to tick for a new account: the person's own calendars that Google
/// itself shows, and not holidays, birthdays or other people's calendars.
pub fn default_calendars(all: &[CalendarInfo]) -> Vec<String> {
    all.iter()
        .filter(|c| c.access_role == "owner" || c.access_role == "writer")
        .filter(|c| !c.id.contains("#holiday@") && !c.id.contains("addressbook#contacts"))
        .filter(|c| c.primary || c.selected)
        .map(|c| c.id.clone())
        .collect()
}

// ---------------------------------------------------------------- the clock
static REFRESH: AtomicBool = AtomicBool::new(true);

/// Ask the scheduler to read the calendars again as soon as it can.
pub fn request_refresh() {
    REFRESH.store(true, Ordering::SeqCst);
}

/// Runs for as long as the app runs. Reads the calendars every few minutes and
/// blooms the flower when a meeting is 10 minutes away.
pub async fn run(app: AppHandle) {
    // meetings found so far, per calendar, so one failing calendar does not erase the others
    let mut found: HashMap<String, Vec<Meeting>> = HashMap::new();
    let mut last_read: Option<Instant> = None;
    let mut already_bloomed: HashSet<String> = HashSet::new();
    let mut already_told: HashSet<String> = HashSet::new();

    // give the flower window a moment to start, so it hears our first messages
    tokio::time::sleep(StdDuration::from_secs(6)).await;

    loop {
        let time_to_read = last_read
            .map(|t| t.elapsed() >= StdDuration::from_secs(REFETCH_SECONDS))
            .unwrap_or(true);
        if time_to_read || REFRESH.swap(false, Ordering::SeqCst) {
            read_calendars(&app, &mut found, &mut already_told).await;
            last_read = Some(Instant::now());
        }

        // Is a meeting coming up in the next 10 minutes that we have not bloomed for yet?
        let now = Local::now();
        let mut due: Vec<&Meeting> = found
            .values()
            .flatten()
            .filter(|m| {
                let until = m.start - now;
                until > Duration::zero()
                    && until <= Duration::minutes(LEAD_MINUTES)
                    && !already_bloomed.contains(&m.key)
            })
            .collect();
        due.sort_by_key(|m| m.start);
        if let Some(first) = due.first() {
            // the page picks the flower from the hour (see flowers.ts)
            // "count" is how many meetings this bloom stands for (the evening card counts them)
            // The page grows the bud by the clock, so we only say when the meeting starts ("startMs")
            // and the time zone it was made in ("tz").
            let _ = app.emit(
                "bud",
                serde_json::json!({
                    "hour": first.start.hour(),
                    "startMs": first.start.timestamp_millis(),
                    "tz": first.time_zone,
                    "count": due.len()
                }),
            );
            for m in &due {
                already_bloomed.insert(m.key.clone());
            }
        }

        tokio::time::sleep(StdDuration::from_secs(CHECK_SECONDS)).await;
    }
}

async fn read_calendars(
    app: &AppHandle,
    found: &mut HashMap<String, Vec<Meeting>>,
    already_told: &mut HashSet<String>,
) {
    let settings = store::load();
    let from = Local::now();
    let to = from + Duration::hours(LOOK_AHEAD_HOURS);
    let (from, to) = (from.to_rfc3339(), to.to_rfc3339());

    // forget calendars the person has since switched off or removed
    let wanted: HashSet<String> = settings
        .accounts
        .iter()
        .flat_map(|a| a.calendars.iter().map(move |c| format!("{}|{c}", a.email)))
        .collect();
    found.retain(|k, _| wanted.contains(k));

    for account in &settings.accounts {
        if !account.needs_signin {
            already_told.remove(&account.email);
        }
        if account.needs_signin {
            tell_sign_in_again(app, already_told, &account.email);
            continue;
        }
        for calendar in &account.calendars {
            match google::list_events(&account.email, calendar, &from, &to).await {
                Ok(events) => {
                    let meetings = events.iter().filter_map(to_meeting).collect();
                    found.insert(format!("{}|{calendar}", account.email), meetings);
                }
                Err(GoogleError::NeedsSignIn) => {
                    let email = account.email.clone();
                    store::update(|s| {
                        if let Some(a) = s.accounts.iter_mut().find(|a| a.email == email) {
                            a.needs_signin = true;
                        }
                    });
                    tell_sign_in_again(app, already_told, &account.email);
                    break; // the other calendars of this account will fail the same way
                }
                // no internet or a Google hiccup: keep what we knew and try again later
                Err(GoogleError::Other(_)) => {}
            }
        }
    }
}

// Show the "Please sign in again" message, once per account until they sign in.
fn tell_sign_in_again(app: &AppHandle, already_told: &mut HashSet<String>, email: &str) {
    if already_told.insert(email.to_string()) {
        let _ = app.emit("needs-signin", serde_json::json!({ "email": email }));
    }
}

// ---------------------------------------------------------------- tests
// Run with: cargo test   (made-up events, no Google needed)
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn event(extra: serde_json::Value) -> RawEvent {
        let mut base = json!({
            "id": "abc",
            "iCalUID": "abc@google.com",
            "status": "confirmed",
            "start": { "dateTime": "2026-12-14T10:30:00+05:30" },
        });
        base.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        serde_json::from_value(base).unwrap()
    }

    fn calendar(id: &str, role: &str, primary: bool, selected: bool) -> CalendarInfo {
        serde_json::from_value(json!({
            "id": id, "summary": id, "accessRole": role, "primary": primary, "selected": selected
        }))
        .unwrap()
    }

    #[test]
    fn a_normal_meeting_counts() {
        assert!(to_meeting(&event(json!({}))).is_some());
    }

    #[test]
    fn the_meetings_time_zone_is_kept() {
        let with = event(json!({ "start": { "dateTime": "2026-12-14T10:30:00+05:30", "timeZone": "Europe/Berlin" } }));
        assert_eq!(to_meeting(&with).unwrap().time_zone.as_deref(), Some("Europe/Berlin"));
        assert_eq!(to_meeting(&event(json!({}))).unwrap().time_zone, None);
    }

    #[test]
    fn all_day_events_are_skipped() {
        let e = event(json!({ "start": { "date": "2026-12-14" } }));
        assert!(to_meeting(&e).is_none());
    }

    #[test]
    fn meetings_i_declined_are_skipped() {
        let e = event(json!({ "attendees": [
            { "self": false, "responseStatus": "accepted" },
            { "self": true, "responseStatus": "declined" } ] }));
        assert!(to_meeting(&e).is_none());
    }

    #[test]
    fn someone_else_declining_does_not_matter() {
        let e = event(json!({ "attendees": [
            { "self": false, "responseStatus": "declined" },
            { "self": true, "responseStatus": "accepted" } ] }));
        assert!(to_meeting(&e).is_some());
    }

    #[test]
    fn maybe_and_not_yet_answered_still_count() {
        for answer in ["tentative", "needsAction"] {
            let e = event(json!({ "attendees": [{ "self": true, "responseStatus": answer }] }));
            assert!(to_meeting(&e).is_some(), "{answer} should count");
        }
    }

    #[test]
    fn cancelled_events_are_skipped() {
        assert!(to_meeting(&event(json!({ "status": "cancelled" }))).is_none());
    }

    #[test]
    fn focus_time_out_of_office_and_birthdays_are_skipped() {
        for kind in ["focusTime", "outOfOffice", "workingLocation", "birthday"] {
            assert!(to_meeting(&event(json!({ "eventType": kind }))).is_none(), "{kind} should be skipped");
        }
    }

    #[test]
    fn the_same_meeting_on_two_calendars_has_the_same_key() {
        let on_work = event(json!({ "id": "w1" }));
        let on_home = event(json!({ "id": "h9" })); // different copy, same iCalUID and time
        assert_eq!(to_meeting(&on_work).unwrap().key, to_meeting(&on_home).unwrap().key);
    }

    #[test]
    fn two_runs_of_a_repeating_meeting_have_different_keys() {
        let monday = event(json!({}));
        let tuesday = event(json!({ "start": { "dateTime": "2026-12-15T10:30:00+05:30" } }));
        assert_ne!(to_meeting(&monday).unwrap().key, to_meeting(&tuesday).unwrap().key);
    }

    #[test]
    fn new_accounts_get_sensible_default_calendars() {
        let all = vec![
            calendar("me@gmail.com", "owner", true, true), //                       ticked: my main calendar
            calendar("work-team@group.calendar.google.com", "writer", false, true), // ticked: I edit it and show it
            calendar("hidden-one@group.calendar.google.com", "owner", false, false), // not shown in Google: skip
            calendar("en.indian#holiday@group.v.calendar.google.com", "reader", false, true), // holidays: skip
            calendar("someone-else@gmail.com", "reader", false, true), //           only viewing: skip
        ];
        assert_eq!(
            default_calendars(&all),
            vec!["me@gmail.com".to_string(), "work-team@group.calendar.google.com".to_string()]
        );
    }
}
