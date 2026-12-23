use super::*;
use chrono::{Duration, Local};
use serde_json::{json,Value};

fn https(link: &str) -> bool {
    reqwest::Url::parse(link).is_ok_and(|u| u.scheme()=="https" && u.host().is_some() && u.username().is_empty() && u.password().is_none())
}

fn invitation_link(text:&str)->Option<&str>{
    text.split(|c:char| c.is_whitespace() || "<>\"'".contains(c))
        .map(|s|s.trim_end_matches(&['.',',',')',']',';'][..]))
        .find(|s|{
            if !s.starts_with("https://") || !https(s){return false}
            let Ok(url)=reqwest::Url::parse(s) else{return false};
            let host=url.host_str().unwrap_or_default();
            ["meet.google.com","teams.microsoft.com","teams.live.com","teams.cloud.microsoft","zoom.us","zoom.com","webex.com"]
             .iter().any(|domain|host==*domain || host.ends_with(&format!(".{domain}")))
             && url.path().len()>1
        })
}

#[tauri::command]
fn visit(url:String)->Result<(),String>{
    if !https(&url) && url!="mailto:work@pranjalsuthar.com" {return Err("Unsupported link".into())}
    open::that(url).map_err(|e|e.to_string())
}

fn people_for(event:&google::RawEvent, account:&str)->(Vec<Value>,bool) {
    let mut missing=event.incomplete;
    let mut people=vec![];
    for guest in event.attendees.iter().filter(|a|!a.is_me) {
        let email=guest.email.as_deref().unwrap_or("").trim().to_lowercase();
        if !email.contains('@'){missing=true;continue}
        if email==account.to_lowercase(){continue}
        let label=guest.display_name.as_deref().filter(|s|!s.trim().is_empty()).unwrap_or(&email);
        people.push(json!({"id":email,"label":label}));
    }
    (people,missing)
}
#[tauri::command]
async fn calendar_snapshot()->Result<Vec<Value>,String>{
    let now=Local::now();
    let from=(now-Duration::minutes(60)).to_rfc3339();
    let to=(now+Duration::days(2)).to_rfc3339();
    let mut rows=vec![];
    let mut seen=std::collections::HashSet::new();
    for account in store::load().accounts {
        for calendar in account.calendars {
            let events=google::list_events(&account.email,&calendar,&from,&to).await.map_err(|e|e.message())?;
            for raw in events {
                let Some(m)=meetings::to_meeting(&raw) else {continue};
                if !seen.insert(m.key.clone()) {continue}
                let (people,incomplete)=people_for(&raw,&account.email);
                let video=raw.conference.as_ref()
                    .and_then(|c| c["entryPoints"].as_array())
                    .and_then(|points|points.iter().find(|p|p["entryPointType"]=="video"))
                    .and_then(|p|p["uri"].as_str());
                let location=raw.location.as_deref().unwrap_or("").trim();
                let link=[raw.meet.as_deref(),video,invitation_link(location),invitation_link(raw.description.as_deref().unwrap_or("")),Some(location)].into_iter().flatten()
                    .find(|s|https(s)).unwrap_or("");
                let place=if https(location){""}else{location};
                rows.push(json!({"people":people,"incomplete":incomplete,"gid":m.key,"start":m.start.timestamp_millis(),"end":m.end.timestamp_millis(),
                    "name":if m.name.is_empty(){"Untitled call"}else{&m.name},"url":link,"place":place}));
            }
        }
    }
    Ok(rows)
}

#[tauri::command]
fn show_book(app:AppHandle) {
    if let Some(w)=app.get_webview_window("main"){
        let _=w.unminimize();let _=w.show();let _=w.set_focus();
    }
}

#[tauri::command]
fn show_bud(app:AppHandle,visible:bool){
    if let Some(w)=app.get_webview_window("bud"){
        if visible {move_to_corner(&w);let _=w.show();}else{let _=w.hide();}
    }
}

// ---------------------------------------------------------------- one copy at a time
// The first copy owns a named Windows event. A second copy rings it and leaves,
// and the first copy opens its notebook.
#[cfg(windows)]
mod single {
    use std::ffi::c_void;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreateEventW(security: *const c_void, manual: i32, state: i32, name: *const u16) -> *mut c_void;
        fn SetEvent(event: *mut c_void) -> i32;
        fn WaitForSingleObject(handle: *mut c_void, millis: u32) -> u32;
    }
    #[link(name = "user32")]
    unsafe extern "system" {
        fn AllowSetForegroundWindow(process: u32) -> i32;
    }
    const ALREADY_EXISTS: i32 = 183;

    /// The event as a number (so it can move to a thread), or None if another copy is running.
    pub fn claim() -> Option<usize> {
        let name: Vec<u16> = "Local\\PeaceOut.OpenNotebook\0".encode_utf16().collect();
        unsafe {
            let event = CreateEventW(std::ptr::null(), 0, 0, name.as_ptr());
            let taken = std::io::Error::last_os_error().raw_os_error() == Some(ALREADY_EXISTS);
            if !event.is_null() && taken {
                AllowSetForegroundWindow(u32::MAX);
                SetEvent(event);
                return None;
            }
            Some(event as usize)
        }
    }

    pub fn listen(event: usize, open: impl Fn() + Send + 'static) {
        if event == 0 { return }
        std::thread::spawn(move || {
            while unsafe { WaitForSingleObject(event as *mut c_void, u32::MAX) } == 0 { open() }
        });
    }
}

// ---------------------------------------------------------------- start with Windows
const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_NAME: &str = "Peace Out"; // the uninstaller removes the value with this name

#[tauri::command]
fn autostart() -> bool {
    winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .open_subkey(RUN_KEY)
        .and_then(|k| k.get_value::<String, _>(RUN_NAME))
        .is_ok()
}

#[tauri::command]
fn set_autostart(on: bool) -> Result<(), String> {
    let (key, _) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .create_subkey(RUN_KEY)
        .map_err(|e| e.to_string())?;
    if on {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        key.set_value(RUN_NAME, &format!("\"{}\" --hidden", exe.display())).map_err(|e| e.to_string())
    } else if autostart() {
        key.delete_value(RUN_NAME).map_err(|e| e.to_string())
    } else {
        Ok(())
    }
}

// ---------------------------------------------------------------- a copy of the notes
#[tauri::command]
fn save_backup(app: AppHandle, text: String) -> Result<String, String> {
    let folder = app.path().document_dir().map_err(|e| e.to_string())?.join("Peace Out");
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = folder.join(format!("peace-out-notes-{}.json", Local::now().format("%Y-%m-%d-%H%M%S")));
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

// A process-level check for the packaged WebViews, without accessing calendars.
fn smoke() -> bool { std::env::args().any(|a|a=="--smoke") }
#[tauri::command]
fn ready(window:WebviewWindow, app:AppHandle, bud:bool)->bool {
    if !smoke(){return false}
    if bud != (window.label()=="bud"){app.exit(11);return true}
    static COUNT: std::sync::atomic::AtomicUsize=std::sync::atomic::AtomicUsize::new(0);
    if COUNT.fetch_add(1,Ordering::SeqCst)==1 {
        let Some(w)=app.get_webview_window("bud") else {app.exit(12);return true};
        show_bud(app.clone(),true);
        let visible=w.is_visible().unwrap_or(false);
        show_bud(app.clone(),false);
        app.exit(if visible && !w.is_visible().unwrap_or(true){0}else{13});
    }
    true
}
#[tauri::command]
fn wants_calendar() -> bool {
    std::env::args().any(|s| s=="--connect-google")
}

pub fn run_notebook(){
 if std::env::args().any(|s| s=="--check-calendar") {
    if !store::load().accounts.iter().any(|a|!a.calendars.is_empty()){std::process::exit(20)}
    let code=match tauri::async_runtime::block_on(calendar_snapshot()){
        Ok(v) if v.is_empty()=>21,
        Ok(_)=>0,
        Err(_)=>22
    };
    std::process::exit(code)
 }
 let hidden=std::env::args().any(|s| s=="--hidden");
 let event=if smoke(){0}else{match single::claim(){Some(e)=>e,None=>return}};
 tauri::Builder::default()
 .invoke_handler(tauri::generate_handler![wants_calendar,ready,get_accounts,connect_google,remove_account,list_calendars,save_calendars,calendar_snapshot,show_bud,show_book,visit,save_card,save_backup,autostart,set_autostart])
 .setup(move |app|{
    if smoke(){
        let handle=app.handle().clone();
        std::thread::spawn(move||{std::thread::sleep(std::time::Duration::from_secs(20));handle.exit(14);});
    }
    if !hidden && let Some(w)=app.get_webview_window("main"){let _=w.show();}
    let handle=app.handle().clone();
    single::listen(event,move||show_book(handle.clone()));
    let book=MenuItem::with_id(app,"open","Open Peace Out",true,None::<&str>)?;
    let quit=MenuItem::with_id(app,"quit","Quit Peace Out",true,None::<&str>)?;
    let menu=Menu::with_items(app,&[&book,&quit])?;
    TrayIconBuilder::new().icon(app.default_window_icon().unwrap().clone()).tooltip("Peace Out").menu(&menu)
    .on_menu_event(|app,event|if event.id().as_ref()=="quit"{app.exit(0)}else{show_book(app.clone())})
    .on_tray_icon_event(|tray,event|if matches!(event,tauri::tray::TrayIconEvent::DoubleClick{..}){show_book(tray.app_handle().clone())})
    .build(app)?;
    Ok(())
 })
 .on_window_event(|window,event|if let tauri::WindowEvent::CloseRequested{api,..}=event{
    api.prevent_close();let _=window.hide();
 })
 .run(tauri::generate_context!()).expect("Could not start Peace Out")
}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn join_in_description(){
    assert_eq!(invitation_link("Please join <a href=\"https://us02.zoom.us/j/12\">here</a>"),Some("https://us02.zoom.us/j/12"));
    assert_eq!(invitation_link("https://example.org/zoom.us/j/123"),None);
    assert_eq!(invitation_link("https://zoom.us.example.org/j/123"),None);
 }
 #[test]fn guest_identity(){
    let e:google::RawEvent=serde_json::from_value(json!({"id":"test","attendees":[{"self":true,"email":"mine@example.com"},{"email":"MINA@example.com","displayName":"Mina"},{"displayName":"Hidden"}]})).unwrap();
    let (people,incomplete)=people_for(&e,"mine@example.com");
    assert_eq!(people.len(),1);assert_eq!(people[0]["id"],"mina@example.com");assert!(incomplete);
 }
 #[test]fn links(){assert!(https("https://meet.google.com/test"));assert!(!https("file:///c:/test"));assert!(!https("https://name@example.org"));}
}