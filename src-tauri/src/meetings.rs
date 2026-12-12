// meetings.rs: which calendar events count as meetings, and when to bloom.
//
// A bud appears 10 minutes before a meeting, grows, and opens when it starts. When a meeting ends,
// the note box opens (see notes.rs). The title and guest names are kept only in the notes file on
// this computer.

use crate::{
    google::{self, CalendarInfo, GoogleError, RawEvent},
    notes, store,
};
use chrono::{DateTime, Duration, Local, Timelike};
use std::{
    collections::{HashMap, HashSet},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration as StdDuration, Instant},
};
use tauri::{AppHandle, Emitter};

const LEAD_MINUTES: i64 = 10; //        the bud appears this long before a meeting
const LOOK_AHEAD_HOURS: i64 = 24; //    how far ahead we read (the rest of today, to know the last meeting)
const LOOK_BACK_MINUTES: i64 = 60; //   meetings that ended this recently still get their note box
const REFETCH_SECONDS: u64 = 300; //    how often we read the calendar again
const CHECK_SECONDS: u64 = 15; //       how often we ask "is a meeting coming up?"

pub struct Meeting {
    /// The same meeting on two calendars gets the same key, so it blooms only once.
    pub key: String,
    pub start: DateTime<Local>,
    pub end: DateTime<Local>,
    /// The meeting's title ("" if it has none) and who else is invited. For the note box.
    pub name: String,
    pub people: Vec<String>,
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

    // no end time given: assume half an hour
    let end = event
        .end
        .as_ref()
        .and_then(|e| e.date_time.as_ref())
        .and_then(|t| DateTime::parse_from_rfc3339(t).ok())
        .map(|t| t.with_timezone(&Local))
        .filter(|e| *e > start)
        .unwrap_or(start + Duration::minutes(30));

    // the other people invited, by name (or the part of their email before the @)
    let people = event
        .attendees
        .iter()
        .filter(|a| !a.is_me)
        .filter_map(|a| {
            a.display_name
                .clone()
                .filter(|n| !n.trim().is_empty())
                .or_else(|| a.email.as_ref().map(|e| e.split('@').next().unwrap_or(e).to_string()))
        })
        .collect();

    let uid = event.ical_uid.clone().unwrap_or_else(|| event.id.clone());
    Some(Meeting {
        key: format!("{uid}|{}", start.timestamp()),
        start,
        end,
        name: event.summary.clone().unwrap_or_default(),
        people,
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
    let mut already_ended: HashSet<String> = HashSet::new();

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
                    "people": first.people,
                    "count": due.len()
                }),
            );
            for m in &due {
                already_bloomed.insert(m.key.clone());
            }
        }

        // Has a meeting just ended? Then its note box opens ("What's in your head?").
        for m in just_ended(&found, now, &already_ended) {
            let last = is_last_of_day(&found, m);
            notes::meeting_ended(&app, m, last);
            already_ended.insert(m.key.clone());
        }

        tokio::time::sleep(StdDuration::from_secs(CHECK_SECONDS)).await;
    }
}

/// Meetings that ended within the last hour and have not had their note box yet, oldest first.
/// The same meeting on two calendars is listed once.
pub fn just_ended<'a>(
    found: &'a HashMap<String, Vec<Meeting>>,
    now: DateTime<Local>,
    already: &HashSet<String>,
) -> Vec<&'a Meeting> {
    let mut seen = HashSet::new();
    let mut ended: Vec<&Meeting> = found
        .values()
        .flatten()
        .filter(|m| m.end <= now && now - m.end <= Duration::minutes(LOOK_BACK_MINUTES))
        .filter(|m| !already.contains(&m.key))
        .filter(|m| seen.insert(m.key.clone()))
        .collect();
    ended.sort_by_key(|m| m.end);
    ended
}

/// Is this the last meeting of its day? (No other meeting that day ends later.)
pub fn is_last_of_day(found: &HashMap<String, Vec<Meeting>>, m: &Meeting) -> bool {
    !found.values().flatten().any(|o| {
        o.key != m.key && o.end > m.end && o.start.date_naive() == m.start.date_naive()
    })
}

async fn read_calendars(
    app: &AppHandle,
    found: &mut HashMap<String, Vec<Meeting>>,
    already_told: &mut HashSet<String>,
) {
    let settings = store::load();
    let now = Local::now();
    let from = now - Duration::minutes(LOOK_BACK_MINUTES);
    let to = now + Duration::hours(LOOK_AHEAD_HOURS);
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

    fn at(hhmm: &str) -> DateTime<Local> {
        DateTime::parse_from_rfc3339(&format!("2026-12-14T{hhmm}:00+05:30")).unwrap().with_timezone(&Local)
    }

    fn plan(key: &str, from: &str, to: &str) -> Meeting {
        Meeting { key: key.into(), start: at(from), end: at(to), name: key.into(), people: vec![], time_zone: None }
    }

    #[test]
    fn the_title_end_time_and_guests_are_kept_but_not_me() {
        let e = event(json!({
            "summary": "Design review",
            "end": { "dateTime": "2026-12-14T11:30:00+05:30" },
            "attendees": [
                { "self": true, "responseStatus": "accepted", "email": "me@gmail.com" },
                { "self": false, "displayName": "Lena Fischer", "email": "lena@studio.de" },
                { "self": false, "email": "arjun@work.in" } ] }));
        let m = to_meeting(&e).unwrap();
        assert_eq!(m.name, "Design review");
        assert_eq!(m.people, vec!["Lena Fischer".to_string(), "arjun".to_string()]);
        assert_eq!((m.end - m.start).num_minutes(), 60);
    }

    #[test]
    fn a_meeting_with_no_end_time_lasts_half_an_hour() {
        let m = to_meeting(&event(json!({}))).unwrap();
        assert_eq!((m.end - m.start).num_minutes(), 30);
    }

    #[test]
    fn only_recently_ended_meetings_get_a_box_and_only_once() {
        let mut found = HashMap::new();
        found.insert(
            "cal".to_string(),
            vec![plan("old", "07:00", "08:00"), plan("just", "09:00", "10:00"), plan("later", "11:00", "12:00")],
        );
        let now = at("10:05");
        let mut done = HashSet::new();
        let ended: Vec<String> = just_ended(&found, now, &done).iter().map(|m| m.key.clone()).collect();
        assert_eq!(ended, vec!["just".to_string()]); // "old" ended over an hour ago, "later" has not ended
        done.insert("just".to_string());
        assert!(just_ended(&found, now, &done).is_empty());
    }

    #[test]
    fn the_same_meeting_on_two_calendars_gets_one_box() {
        let mut found = HashMap::new();
        found.insert("work".to_string(), vec![plan("same", "09:00", "10:00")]);
        found.insert("home".to_string(), vec![plan("same", "09:00", "10:00")]);
        assert_eq!(just_ended(&found, at("10:05"), &HashSet::new()).len(), 1);
    }

    #[test]
    fn the_last_meeting_of_the_day_is_noticed() {
        let mut found = HashMap::new();
        found.insert("cal".to_string(), vec![plan("a", "09:00", "10:00"), plan("b", "14:00", "15:00")]);
        let all = &found["cal"];
        assert!(!is_last_of_day(&found, &all[0]));
        assert!(is_last_of_day(&found, &all[1]));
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
