// Google Calendar in the browser edition. Read-only, and it talks only to Google.
// Each account has its own one-hour access pass. Passes stay in memory: never saved, never sent to us.
// The client ID is public by design (it is not a key). It comes from web-client-id.txt.
const webClientId='@webClientId@'
const googleScopes=['https://www.googleapis.com/auth/calendar.calendarlist.readonly','https://www.googleapis.com/auth/calendar.events.readonly']
const googleKey='peaceout.google.v1'
const webDays=7
const googlePasses=new Map()
let googleScript=null,googleTrouble=''
function webGoogle(){return !native&&!phone&&webClientId.endsWith('.apps.googleusercontent.com')&&location.protocol.startsWith('http')}
function googleAccounts(){
 try{const saved=JSON.parse(localStorage.getItem(googleKey)||'[]');return Array.isArray(saved)?saved:saved?[saved]:[]}catch{return []}
}
function keepAccounts(list){list.length?localStorage.setItem(googleKey,JSON.stringify(list)):localStorage.removeItem(googleKey)}
function hasPass(email){return googlePasses.get(email)?.until>now()}
function staleAccounts(){return googleAccounts().filter(a=>!hasPass(a.email))}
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
// Opens one Google window. With an email it renews that account, without one it lets you pick.
async function askGoogle(email){
 await loadGoogle()
 const pass=await new Promise((ok,no)=>{
  const oauth=google.accounts.oauth2
  oauth.initTokenClient({
   client_id:webClientId,scope:googleScopes.join(' '),login_hint:email,
   callback:r=>{
    if(r.error)return no(Error(r.error==='access_denied'?'No calendar access given. You can still add meetings yourself.':'Google said: '+r.error))
    if(!oauth.hasGrantedAllScopes(r,...googleScopes))return no(Error('Tick both calendar boxes in the Google window so your flower can see your meetings.'))
    ok({value:r.access_token,until:now()+(Number(r.expires_in)-60)*1000})
   },
   error_callback:e=>no(Error(e.type==='popup_closed'?'Google window closed. Try again anytime.':'Your browser blocked the Google window. Allow pop-ups here and try again.'))
  }).requestAccessToken({prompt:email?'':'select_account'})
 })
 const all=await googleCalendars(pass),main=all.find(c=>c.primary)
 if(!main)throw Error('Could not tell which Google account this is.')
 if(email&&main.id!==email)throw Error('That was '+main.id+'. Tap Sync now and pick '+email+'.')
 googlePasses.set(main.id,pass)
 return {email:main.id,all}
}
async function googleGet(pass,path,query){
 if(!(pass?.until>now()))throw Error('Tap Sync now to refresh this account.')
 const r=await fetch('https://www.googleapis.com/calendar/v3/'+path+'?'+new URLSearchParams(query),{headers:{Authorization:'Bearer '+pass.value}})
 if(r.status===401){pass.until=0;throw Error('Tap Sync now to refresh this account.')}
 if(!r.ok)throw Error('Google would not show this calendar right now. Try again in a minute.')
 return r.json()
}
async function googleCalendars(pass){
 return (await googleGet(pass,'users/me/calendarList',{minAccessRole:'reader',maxResults:250,fields:'items(id,summary,summaryOverride,primary,accessRole,selected)'})).items||[]
}
// The same rules as the Windows app (meetings.rs and notebook.rs).
// mine: every connected address, so your other account is not shown as a guest.
function googleMeeting(raw,mine){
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
  if(!mine.has(id))people.set(id,{id,label:a.displayName?.trim()||id})
 }
 const place=(raw.location||'').trim()
 const call=text=>(String(text||'').match(/https:\/\/[^\s<>"']+/gi)||[]).map(s=>s.replace(/[.,)\];]+$/,'')).find(s=>valid(s)&&meetingService(s)!==new URL(s).hostname&&new URL(s).pathname.length>1)
 const video=raw.conferenceData?.entryPoints?.find(p=>p.entryPointType==='video')?.uri
 const url=[raw.hangoutLink,video,call(place),call(raw.description),place].find(s=>s&&valid(s))||''
 return {people:[...people.values()],incomplete,gid:(raw.iCalUID||raw.id)+'|'+start/1000,start,end,name:(raw.summary||'Untitled call').slice(0,150),url,place:valid(place)?'':place}
}
async function accountMeetings(account,mine){
 const query={singleEvents:true,orderBy:'startTime',timeMin:new Date(now()-3600000).toISOString(),timeMax:new Date(now()+webDays*86400000).toISOString(),maxResults:250,
  fields:'items(id,iCalUID,status,eventType,summary,description,hangoutLink,conferenceData(entryPoints(entryPointType,uri)),location,start,end,attendeesOmitted,attendees(self,responseStatus,displayName,email))'}
 const pass=googlePasses.get(account.email)
 const lists=await Promise.all(account.ids.map(id=>googleGet(pass,'calendars/'+encodeURIComponent(id)+'/events',query)))
 return lists.flatMap(l=>l.items||[]).map(raw=>googleMeeting(raw,mine)).filter(Boolean)
}
// All accounts become one list. The same meeting in two accounts is one flower.
// An account that needs a tap, or has trouble, keeps the meetings it already brought in,
// unless an up-to-date account shared that meeting and says it moved or was cancelled.
async function allMeetings(){
 const accounts=googleAccounts(),mine=new Set(accounts.map(a=>norm(a.email))),rows=new Map(),kept=[]
 const saved=email=>db.filter(a=>a.gid&&!a.done&&(a.from||[accounts[0].email]).includes(email))
 const add=(m,email)=>{const have=rows.get(m.gid);if(have){if(!have.from.includes(email))have.from.push(email)}else rows.set(m.gid,{...m,from:[email]})}
 const results=await Promise.allSettled(accounts.map(a=>hasPass(a.email)?accountMeetings(a,mine):null))
 googleTrouble=''
 results.forEach((r,i)=>{
  const email=accounts[i].email
  if(r.status==='fulfilled'&&r.value)r.value.forEach(m=>add(m,email))
  else{kept.push(email);if(r.status==='rejected')googleTrouble=email+': '+said(r.reason)}
 })
 const gone=m=>!rows.has(m.gid)&&(m.from||[]).some(e=>!kept.includes(e)&&accounts.some(a=>a.email===e))
 const waiting=kept.map(email=>[email,saved(email).filter(m=>!gone(m))])
 for(const [email,list] of waiting)list.forEach(m=>add(m,email))
 if(kept.length<accounts.length)localStorage.setItem('peaceout.sync.v1',String(now()))
 return [...rows.values()]
}
async function webCalendar(command,args={}){
 const accounts=googleAccounts(),account=accounts.find(a=>a.email===args.email)
 if(command==='get_accounts')return accounts.map(a=>({email:a.email}))
 if(command==='connect_google'){
  const {email,all}=await askGoogle(),list=googleAccounts()
  if(!list.some(a=>a.email===email)){
   const ids=all.filter(c=>['owner','writer'].includes(c.accessRole)&&!/#holiday@|addressbook#contacts/.test(c.id)&&(c.primary||c.selected)).map(c=>c.id)
   keepAccounts([...list,{email,ids}])
  }
  return email
 }
 if(command==='list_calendars')return (await googleCalendars(googlePasses.get(args.email))).map(c=>({id:c.id,name:c.summaryOverride||c.summary||c.id,selected:!!account?.ids.includes(c.id)}))
 if(command==='save_calendars'){if(account){account.ids=args.ids;keepAccounts(accounts)}return}
 if(command==='remove_account'){
  if(hasPass(args.email))window.google?.accounts?.oauth2.revoke(googlePasses.get(args.email).value,()=>{})
  // Meetings saved before several accounts were possible belong to the first one.
  for(const a of db)if(a.gid&&!a.done&&!a.from)a.from=[accounts[0].email]
  googlePasses.delete(args.email);keepAccounts(accounts.filter(a=>a!==account))
  if(accounts.length<2)localStorage.removeItem('peaceout.sync.v1')
  return
 }
 if(command==='calendar_snapshot')return accounts.length?allMeetings():[]
}
function calendarCall(command,args){return native?invoke(command,args):webCalendar(command,args)}
function lastSync(){
 const t=Number(localStorage.getItem('peaceout.sync.v1'))
 return t?'Last checked '+day(t)+' '+time(t)+'. Tap Sync now for the latest.':'Tap Sync now to bring in your meetings.'
}
// Browsers allow one Google window per tap, so each account gets its own tap.
function webSynced(){
 const stale=staleAccounts()
 if(googleTrouble)return googleTrouble
 if(!googleAccounts().length)return 'No Google account connected.'
 if(stale.length)return (stale.length<googleAccounts().length?'Got it. ':'')+'Tap Sync now for '+stale[0].email+(stale.length>1?' ('+stale.length+' to go).':'.')
 return 'Last checked '+time(now())+' / next '+webDays+' days'
}
function startWeb(){
 if(!webGoogle())return
 if(googleAccounts().length&&localStorage.getItem('syncGoogle'))syncLabel(lastSync())
 setInterval(()=>{if(googleAccounts().some(a=>hasPass(a.email)))refresh()},180000)
}
