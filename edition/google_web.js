// Google Calendar in the browser edition. Read-only, and it talks only to Google.
// The one-hour access pass stays in memory: it is never saved and never sent to us.
// The client ID is public by design (it is not a key). It comes from web-client-id.txt.
const webClientId='@webClientId@'
const googleScopes=['https://www.googleapis.com/auth/calendar.calendarlist.readonly','https://www.googleapis.com/auth/calendar.events.readonly']
const googleKey='peaceout.google.v1'
const webDays=7
let googlePass=null,googleScript=null
function webGoogle(){return !native&&!phone&&webClientId.endsWith('.apps.googleusercontent.com')&&location.protocol.startsWith('http')}
function googleAccount(){try{return JSON.parse(localStorage.getItem(googleKey)||'null')}catch{return null}}
function hasPass(){return !!googlePass&&googlePass.until>now()}
function loadGoogle(){
 if(window.google?.accounts?.oauth2)return Promise.resolve()
 return googleScript||=new Promise((ok,no)=>{
  const tag=document.createElement('script')
  tag.src='https://accounts.google.com/gsi/client'
  tag.onload=ok
  tag.onerror=()=>{googleScript=null;tag.remove();no(Error('Could not reach Google. Check your connection or ad blocker, then try again.'))}
  document.head.append(tag)
 })
}
async function askGoogle(fresh){
 await loadGoogle()
 return new Promise((ok,no)=>{
  const oauth=google.accounts.oauth2
  oauth.initTokenClient({
   client_id:webClientId,scope:googleScopes.join(' '),login_hint:fresh?undefined:googleAccount()?.email,
   callback:r=>{
    if(r.error)return no(Error(r.error==='access_denied'?'No calendar access given. You can still add meetings yourself.':'Google said: '+r.error))
    if(!oauth.hasGrantedAllScopes(r,...googleScopes))return no(Error('Tick both calendar boxes in the Google window so your flower can see your meetings.'))
    googlePass={value:r.access_token,until:now()+(Number(r.expires_in)-60)*1000}
    ok()
   },
   error_callback:e=>no(Error(e.type==='popup_closed'?'Google window closed. Try again anytime.':'Your browser blocked the Google window. Allow pop-ups here and try again.'))
  }).requestAccessToken({prompt:fresh?'select_account':''})
 })
}
async function googleGet(path,query){
 if(!hasPass())throw Error('Tap Sync now to refresh your calendar.')
 const r=await fetch('https://www.googleapis.com/calendar/v3/'+path+'?'+new URLSearchParams(query),{headers:{Authorization:'Bearer '+googlePass.value}})
 if(r.status===401){googlePass=null;throw Error('Tap Sync now to refresh your calendar.')}
 if(!r.ok)throw Error('Google would not show this calendar right now. Try again in a minute.')
 return r.json()
}
async function googleCalendars(){
 const all=(await googleGet('users/me/calendarList',{minAccessRole:'reader',maxResults:250,fields:'items(id,summary,summaryOverride,primary,accessRole,selected)'})).items||[]
 return all
}
// The same rules as the Windows app (meetings.rs and notebook.rs).
function googleMeeting(raw,account){
 if(raw.status==='cancelled'||!['default','fromGmail',undefined].includes(raw.eventType)||!raw.start?.dateTime)return null
 const guests=raw.attendees||[]
 if(guests.some(a=>a.self&&a.responseStatus==='declined'))return null
 const start=Date.parse(raw.start.dateTime)
 let end=Date.parse(raw.end?.dateTime)
 if(!isFinite(start))return null
 if(!(end>start))end=start+1800000
 let incomplete=!!raw.attendeesOmitted
 const people=new Map()
 for(const a of guests.filter(a=>!a.self)){
  const id=norm(a.email)
  if(!id.includes('@')){incomplete=true;continue}
  if(id!==norm(account))people.set(id,{id,label:a.displayName?.trim()||id})
 }
 const place=(raw.location||'').trim()
 const call=text=>(String(text||'').match(/https:\/\/[^\s<>"']+/gi)||[]).map(s=>s.replace(/[.,)\];]+$/,'')).find(s=>valid(s)&&meetingService(s)!==new URL(s).hostname&&new URL(s).pathname.length>1)
 const video=raw.conferenceData?.entryPoints?.find(p=>p.entryPointType==='video')?.uri
 const url=[raw.hangoutLink,video,call(place),call(raw.description),place].find(s=>s&&valid(s))||''
 return {people:[...people.values()],incomplete,gid:(raw.iCalUID||raw.id)+'|'+start/1000,start,end,name:(raw.summary||'Untitled call').slice(0,150),url,place:valid(place)?'':place}
}
async function webCalendar(command,args={}){
 const account=googleAccount()
 if(command==='get_accounts')return account?[{email:account.email}]:[]
 if(command==='connect_google'){
  await askGoogle(true)
  const all=await googleCalendars(),main=all.find(c=>c.primary)
  if(!main)throw Error('Could not tell which Google account this is.')
  const mine=all.filter(c=>['owner','writer'].includes(c.accessRole)&&!/#holiday@|addressbook#contacts/.test(c.id)&&(c.primary||c.selected)).map(c=>c.id)
  localStorage.setItem(googleKey,JSON.stringify({email:main.id,ids:account?.email===main.id?account.ids:mine}))
  return main.id
 }
 if(command==='list_calendars')return (await googleCalendars()).map(c=>({id:c.id,name:c.summaryOverride||c.summary||c.id,selected:!!account?.ids.includes(c.id)}))
 if(command==='save_calendars'){localStorage.setItem(googleKey,JSON.stringify({email:account.email,ids:args.ids}));return}
 if(command==='remove_account'){
  if(hasPass())window.google?.accounts?.oauth2.revoke(googlePass.value,()=>{})
  googlePass=null;localStorage.removeItem(googleKey);localStorage.removeItem('peaceout.sync.v1');return
 }
 if(command==='calendar_snapshot'){
  if(!account)return []
  const query={singleEvents:true,orderBy:'startTime',timeMin:new Date(now()-3600000).toISOString(),timeMax:new Date(now()+webDays*86400000).toISOString(),maxResults:250,
   fields:'items(id,iCalUID,status,eventType,summary,description,hangoutLink,conferenceData(entryPoints(entryPointType,uri)),location,start,end,attendeesOmitted,attendees(self,responseStatus,displayName,email))'}
  const lists=await Promise.all(account.ids.map(id=>googleGet('calendars/'+encodeURIComponent(id)+'/events',query)))
  const rows=new Map()
  for(const raw of lists.flatMap(l=>l.items||[])){const m=googleMeeting(raw,account.email);if(m&&!rows.has(m.gid))rows.set(m.gid,m)}
  localStorage.setItem('peaceout.sync.v1',String(now()))
  return [...rows.values()]
 }
}
function calendarCall(command,args){return native?invoke(command,args):webCalendar(command,args)}
function lastSync(){
 const t=Number(localStorage.getItem('peaceout.sync.v1'))
 return t?'Last checked '+day(t)+' '+time(t)+'. Tap Sync now for the latest.':'Tap Sync now to bring in your meetings.'
}
function startWeb(){
 if(!webGoogle())return
 if(googleAccount()&&localStorage.getItem('syncGoogle'))syncLabel(lastSync())
 setInterval(()=>{if(hasPass())refresh()},180000)
}
