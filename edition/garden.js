const $=s=>document.getElementById(s), c=document.querySelector('canvas'), g=c.getContext('2d')
g.imageSmoothingEnabled=false
const images=flowers.map(src=>{let i=new Image;i.src=src;return i})
const ink='#1b2140',blue='#2b59c3',pink='#f4b6c8',paper='#f6f1e7'
const quiet=matchMedia("(prefers-reduced-motion: reduce)")
function makePainter(g){
function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(Math.round(x),Math.round(y),w,h)}
function line(x,y,X,Y,col,w=1){
 let n=Math.max(Math.abs(x-X),Math.abs(y-Y),1)
 for(let i=0;i<=n;i++)rect(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,col)
}
function bloom(x,y,size,stage){
 const img=images[stage]
 if(img.naturalWidth)g.drawImage(img,Math.round(x-size/2),Math.round(y-size/2),size,size)
}
function paintSky(stage,arr){
 rect(0,0,320,160,blue)
 for(let x=0;x<320;x+=6)rect(x,0,1,160,'#ffffff12')
 for(let y=0;y<160;y+=6)rect(0,y,320,1,'#ffffff12')
 const b=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
 for(let x=0;x<320;x++){
 let edge=93+29*Math.sin(x/71)+8*Math.sin(x/19)+5*Math.cos(x/9)+4*Math.sin(x/6)
 for(let y=0;y<143;y++)if((y-edge)*.45>b[x%4+(y%4)*4])rect(x,y,1,1,paper)
 }
 for(const [x,y] of [[24,35],[54,61],[84,23],[241,31],[301,18],[213,70],[39,81]]){
 const radius=quiet.matches||arr?3:[2,3,4,3,2,1][(Math.floor(Date.now()/500)+x)%6]
 line(x-radius,y,x+radius,y,paper);line(x,y-radius,x,y+radius,paper);rect(x-1,y-1,3,3,paper)
 }
 rect(0,142,320,18,pink);rect(0,142,320,1,ink)
 for(let x=0;x<320;x+=8){line(x,148,x+3,151,paper);line(x+3,148,x,151,paper)}
 let stems=arr||[{x:161,y:63}]
 stems.forEach(({x,y},i)=>{
 let a=156+(i%5)*2
 line(a,136,x,y,ink,4);line(a+1,136,x+1,y,'#4f8b4c',2)
 let sign=i%2?1:-1
 for(let j=0;j<27;j++)line(a+sign*j,125-j,a+sign*j,125-j-Math.round(9*Math.sin(j/26*Math.PI)),'#4f8b4c')
 const drift=arr||quiet.matches?0:Math.round(2*Math.sin(Date.now()/1400))
 bloom(x+drift,y,arr?60:120,arr?5:stage)
 })
 for(let j=0;j<16;j++){let w=57-Math.floor(j*j/10);rect(160-w,131+j,2*w,1,ink);if(j&&j<14)rect(162-w,131+j,2*w-4,1,j<4?pink:blue)}
 for(let x=118;x<204;x+=7){line(x,137,x+3,140,paper);line(x+3,137,x,140,paper)}
}
return {scene:paintSky,bloom}
}
const {scene,bloom}=makePainter(g)
const native=!!window.__TAURI_INTERNALS__
const invoke=(...args)=>window.__TAURI_INTERNALS__.invoke(...args)
const widget=native&&location.hash==='#bud'
let busy=false, syncText='', lastBud='', dismissed=''
let previewUntil=0
function previewBud(){
 localStorage.setItem('previewBud',String(now()+7500))
}
function updateBud(){
 const soon=sorted().find(a=>!a.done&&a.end>now()&&a.start>now()-60000&&a.start<=now()+600000)
 const ended=sorted().reverse().find(a=>!a.done&&a.end<=now()&&a.end>now()-300000)
 const practice=!soon&&!ended&&previewUntil>now()
 const e=soon||ended||(practice?{start:previewUntil,end:previewUntil}:null)
 const calm=!e&&calmMoment()
 const id=practice?'preview'+previewUntil:e?e.start+'/'+phase(e):calm?'calm'+affirmationUntil:''
 if(id!==lastBud){
   lastBud=id
   invoke('show_bud',{visible:!!id&&id!==dismissed})
   if(id&&!practice&&!calm)playPeace()
 }
 document.body.classList.toggle('calm',calm)
 if(calm){g.clearRect(0,0,320,160);bloom(160,80,156,5);$('label').textContent=affirmationText;return}
 if(!e)return
 const mins=Math.ceil((e.start-now())/60000)
 g.clearRect(0,0,320,160)
 bloom(160,80,156,practice?Math.min(5,Math.floor((7500-previewUntil+now())/1200)):Math.min(5,Math.max(0,Math.floor(5-(e.start-now())/120000))))
 $('label').textContent=practice?'Practice flower':phase(e)==='note'?'Leave a note?':mins>0?'Starts in '+mins+' min':'Starting now'
}
function revealBook(){
 localStorage.setItem('showKenzan',String(Date.now()))
 invoke('show_book');dismissBud()
}
function dismissBud(){dismissed=lastBud;invoke('show_bud',{visible:false})}
function initBud(){
 document.body.className='bud'
 document.body.replaceChildren(c)
 document.body.insertAdjacentHTML('beforeend','<button class=go id=label onclick="revealBook()">Open Peace Out</button> <button aria-label="Dismiss" onclick="dismissBud()">×</button>')
 c.onclick=revealBook
 window.addEventListener('storage',ev=>{if(ev.key==='peaceout.preview'){const preview=JSON.parse(ev.newValue||'{}');affirmationText=preview.text||'';affirmationUntil=preview.until||0;dismissed='';updateBud()}
 if(ev.key==='previewBud'){dismissed='';previewUntil=Number(ev.newValue);updateBud()}if(ev.key==='kenzan.day.v1'){db=JSON.parse(ev.newValue||'[]');updateBud()}})
 setInterval(updateBud,1000);updateBud()
}
function reconcile(rows){
 const seen=new Set(rows.map(a=>a.gid))
 db=db.filter(a=>a.hidden?a.end>now():!a.gid||a.done||a.end<=now()||seen.has(a.gid))
 for(const row of rows){
   let a=db.find(e=>e.gid===row.gid)
   if(a){if(!a.done&&!(a===active&&$('note')))Object.assign(a,row)}
   else if(row.end>now()&&!db.some(e=>e.name===row.name&&e.start===row.start&&contextKey(e)===contextKey(row)&&!e.gid))db.push(row)
 }
 save()
}
function syncLabel(s){syncText=s;if($('sync'))$('sync').textContent=s}
async function refresh(){
 if(busy)return
 busy=true
 try{
   if(!localStorage.getItem('syncGoogle')){syncLabel('Calendar sync is off.');return}
   syncLabel('Checking calendars…')
   let rows=await calendarCall('calendar_snapshot')
   if(!localStorage.getItem('syncGoogle'))return
   reconcile(rows)
   if(tab==='Today'&&!demo&&!editing&&!$('note')&&!document.querySelector('details[open]'))render()
   syncLabel(native?'Last checked '+time(now())+' / next 48 hours':webSynced())
 }catch(e){syncLabel('Sync paused. '+said(e))}
 finally{busy=false}
}
let calendarRun=0
async function calendars(){
 let panel=$('calendars');if(!panel)return
 panel.innerHTML='<p>Loading…</p>'
 try{
 const run=++calendarRun
 let accounts=await calendarCall('get_accounts')
 if(run!==calendarRun)return
 panel.innerHTML=''
 for(let a of accounts){
  let div=document.createElement('section')
  panel.append(div)
  div.innerHTML='<strong>'+esc(a.email)+'</strong>'
  let remove=document.createElement('button');remove.textContent='Disconnect'
  remove.onclick=async()=>{if(confirm('Disconnect this Google account? Your saved notes stay.')){await calendarCall('remove_account',{email:a.email});await refresh();if(!native)showToday(true);calendars()}}
  div.append(remove)
  try{
   let list=await calendarCall('list_calendars',{email:a.email})
   if(run!==calendarRun)return
   for(let item of list){
    let label=document.createElement('label'),box=document.createElement('input')
    box.type='checkbox';box.checked=item.selected;box.value=item.id
    label.append(box,document.createTextNode(item.name));div.append(label)
   }
   let button=document.createElement('button');button.textContent='Save calendars'
   button.onclick=async()=>{await calendarCall('save_calendars',{email:a.email,ids:[...div.querySelectorAll('input:checked')].map(el=>el.value)});localStorage.setItem('syncGoogle','yes');await refresh();showToday()}
   div.append(button)
  }catch(err){div.append(document.createTextNode(' '+said(err)))}
 }
 if(!accounts.length)panel.textContent='Connect an account to get started.'
 }catch(err){panel.textContent=said(err)}
}
async function connect(){
 try{syncLabel(native?'Complete sign-in in your browser…':'Finish in the Google window…');await calendarCall('connect_google');localStorage.setItem('syncGoogle','yes');await refresh();showToday(true)}catch(err){syncLabel(said(err))}
}
async function syncNow(){
 try{
  if(webGoogle()){
   if(!googleAccounts().length)return connect()
   const stale=staleAccounts()[0]
   if(stale){syncLabel('Asking Google…');await askGoogle(stale.email)}
  }
  localStorage.setItem('syncGoogle','yes');await refresh();showToday()
 }catch(err){syncLabel(said(err))}
}
const said=err=>err?.message||String(err)
// Redraw Today without closing the calendar panel or losing a note.
function showToday(open){
 if(tab!=='Today'||editing||$('note'))return
 const keep=open||$('calendars')?.closest('details').open
 render()
 const panel=$('calendars')?.closest('details')
 if(keep&&panel)panel.open=true
}
function stopSync(){
 localStorage.removeItem('syncGoogle')
 db=db.filter(a=>!a.gid||a.done);save();syncLabel('Calendar sync is off.');go('Today')
}
function googlePanel(){
 return '<details ontoggle="if(this.open){calendars();if(webGoogle())loadGoogle().catch(()=>{})}"><summary>Google Calendar</summary><p>'+(native?'Read-only. Your meetings, links and guests stay on this PC.':'Read-only. Your next '+webDays+' days come straight from Google to this browser and stay here. Work and personal? Add each account and they become one list. Come back and tap Sync now for the latest, once per account.')+' No recording, no AI.</p><div class=row>'+btn(!native&&googleAccounts().length?'Add another account':'Connect Google','connect()')+btn('Sync now','syncNow()')+btn('Stop sync','stopSync()')+'</div><div id=calendars></div></details><small id=sync>'+esc(syncText)+'</small>'
}
function startDesktop(){
 window.addEventListener('storage',ev=>{if(ev.key==='showKenzan'&&!$('guide')&&!editing&&!$('note'))go('Today')})
 document.addEventListener('click',ev=>{
  let a=ev.target.closest('a')
  if(!a)return
  ev.preventDefault()
  if(a.protocol==='https:'&&a.closest('article')&&!confirm('Open '+a.hostname+' in your browser?'))return
  invoke('visit',{url:a.href}).catch(e=>alert(String(e)))
 })
 refresh();setInterval(refresh,180000)
}

let db=[],memory=false
try{db=JSON.parse(localStorage.getItem('kenzan.day.v1')||'[]')}catch{memory=true}
function save(){try{localStorage.setItem('kenzan.day.v1',JSON.stringify(db));schedulePhone()}catch{memory=true;alert('Storage unavailable. This session only.')}}
const now=()=>Date.now(),day=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}),time=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let tab='Today',demo=null,selected=0,view='',chosen='',sample=[],active,editing=false
function sorted(){return db.filter(e=>!e.hidden).sort((a,b)=>a.start-b.start)}
// A call asks for a note for two hours. After that its flower is pressed quietly,
// with whatever was typed, so old calls never stand in front of the next one.
const noteTime=7200000
function pending(){return sorted().reverse().find(e=>!e.done&&e.end<=now()&&e.end>now()-noteTime)}
function settle(){
 let changed=false
 for(const e of db){
  if(e.done||e.hidden||e.end>now()-noteTime||e===active&&$('note'))continue
  e.note=(e.draft||'').trim();e.done=true;delete e.draft;changed=true
 }
 if(changed)save()
}
function draft(el){active.draft=el.value;save()}
function next(){
 const events=sorted().filter(e=>!e.done&&e.end>now())
 return events.find(e=>e.start>now()&&e.start-now()<120000)||events.filter(e=>e.start<=now()).at(-1)||events[0]
}
function btn(label,act,cls=''){return '<button class="'+cls+'" onclick="'+act+'">'+label+'</button>'}
function go(t){tab=t;editing=false;chosen='';selected=0;demo=null;sample=[];render()}
function finish(skip){
 let e=active
 if(!db.includes(e))db.push(e)
 if(!skip)playPeace('press');e.note=skip?'':$('note').value.trim();e.done=true;delete e.draft
 if(demo){sample=[{x:103,y:44},{x:214,y:83},e];demo=null}
 else{chosen=day(e.start);save()}
 tab='Arrange';selected=0;render()
}
function listDay(){return sample.length?sample:sorted().filter(a=>a.done&&day(a.start)==(chosen||day(now())))}
// Where new stems stand until they are moved: spread out, so every meeting is seen.
const spots=[[149,35],[93,72],[208,84],[56,55],[259,49],[148,104],[286,104],[34,104],[202,32],[106,32],[244,104],[172,68],[73,104],[130,68]]
function stand(list){return list.map((a,i)=>{const [x,y]=spots[i%spots.length],lap=Math.floor(i/spots.length);return {x:a.x??Math.min(292,x+lap*9),y:a.y??Math.max(28,y-lap*6)}})}
function points(){return stand(listDay())}
function latestDay(){
 const done=sorted().filter(a=>a.done),last=done.at(-1)
 return last?{date:day(last.start),stems:stand(done.filter(a=>day(a.start)===day(last.start)))}:null
}
function mark(s){g.fillStyle=pink;g.fillRect(s.x-4,s.y-28,9,3);g.fillRect(s.x-1,s.y-31,3,9)}
function place(x,y){let e=listDay()[selected];if(!e)return;e.x=Math.max(28,Math.min(292,x));e.y=Math.max(28,Math.min(106,y));if(!sample.length)save();paint();playPeace('place')}
c.onclick=ev=>{
 if(tab==='Herbarium'&&shelf==='person'&&personId){
  const r=c.getBoundingClientRect()
  const x=(ev.clientX-r.left)*320/r.width,y=(ev.clientY-r.top)*160/r.height
  const hit=memoryStems().find(s=>Math.hypot(x-s.x,y-s.y)<29)
  if(hit)showMemory(db.indexOf(hit.entry))
  return
 }
 if(tab!='Arrange')return;let r=c.getBoundingClientRect();place(Math.round((ev.clientX-r.left)*320/r.width),Math.round((ev.clientY-r.top)*160/r.height))}
c.onkeydown=ev=>{let p=points()[selected];if(!p||!ev.key.startsWith('Arrow'))return;ev.preventDefault();place(p.x+5*((ev.key=='ArrowRight')-(ev.key=='ArrowLeft')),p.y+5*((ev.key=='ArrowDown')-(ev.key=='ArrowUp')))}
function exportArt(){scene(5,points());let out=document.createElement('canvas');out.width=1280;out.height=640;let ctx=out.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,1280,640);paint();if(native){out.toBlob(async blob=>{try{let path=await invoke('save_card',new Uint8Array(await blob.arrayBuffer()),{headers:{filename:'peace-out-'+Date.now()+'.png'}});alert('Saved to '+path)}catch(e){alert(String(e))}});return}out.toBlob(blob=>sendFile(blob,'peace-out.png').catch(()=>alert('Could not share print.')))}
function erase(i){if(confirm('Remove this call and its note?')){if(db[i].gid&&!db[i].done){let a=db[i];db[i]={gid:a.gid,start:a.start,end:a.end,done:true,hidden:true,name:''}}else db.splice(i,1);save();render()}}
function openDay(i){go('Arrange');chosen=day(db[i].start);render()}
function change(i){selected=i;render();c.focus()}
function valid(s){try{let u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
function add(ev){
 ev.preventDefault();let f=new FormData(ev.target),name=f.get('name').trim(),url=f.get('url').trim(),start=+new Date(f.get('start'))
 if(!name||!isFinite(start)||start<=now()||url&&!valid(url))return alert('Choose a name, future start and optional https link.')
 let people;try{people=guests(f.get('people'))}catch(err){return alert(err.message)}
 db.push({name,url,people,place:f.get('place').trim(),start,end:start+60000*Number(f.get('minutes'))});save();go('Today')
}
function phase(e){return !e?'idle':e.end<=now()?'note':e.start<=now()?'live':'bud'}
function state(){
 const n=next()
 return n&&n.start-now()<120000?n:pending()||n
}
function nextWhileWriting(){
 const bar=$('duringNote')
 if(!bar)return
 const n=next()
 if(!n||n.start-now()>43200000){bar.hidden=true;return}
 bar.hidden=false
 const html='Next / '+esc(n.name)+' at '+time(n.start)+(valid(n.url)?' <a class="btn go" target=_blank rel=noreferrer href="'+esc(n.url)+'">Join '+esc(meetingService(n.url))+'</a>':'')
 if(bar.innerHTML!==html&&bar.dataset.content!==html){bar.innerHTML=html;bar.dataset.content=html}
}
function meetingService(url){
 const host=new URL(url).hostname
 for(const [domain,name] of [['meet.google.com','Google Meet'],['zoom.us','Zoom'],['zoom.com','Zoom'],['teams.microsoft.com','Teams'],['teams.live.com','Teams'],['teams.cloud.microsoft','Teams'],['webex.com','Webex']]){
  if(host===domain||host.endsWith('.'+domain))return name
 }
 return host
}
function updateNote(i){
 const a=db[i],text=prompt('What should come back before your next call?',a.note||'')
 if(text===null)return
 a.note=text.trim().slice(0,2000);save();render()
}
function render(){
 settle();active=state();let e=active,p=phase(e);view=p+':'+e?.start
 $('tabs').innerHTML=['Today','Arrange','Herbarium'].map(t=>'<button aria-current="'+(tab==t)+'" onclick="go(\''+t+'\')">'+t+'</button>').join('')
 c.tabIndex=tab=='Arrange'?0:-1;c.style.cursor=tab=='Arrange'?'crosshair':'default'
 let h='',D=listDay()
 if(tab=='Arrange'){
 h='<h2>'+(sample.length?'A sample day':chosen||day(now()))+'</h2>'
 h+=D.length?'<p>Shoulders down, homie. Pick a stem, then tap the sky or use the arrow keys. Your arrangement is '+(sample.length?'temporary.':'saved here.')+'</p><div class=row>'+D.map((_,i)=>btn('Stem '+(i+1),'change('+i+')',selected==i?'go':'')).join('')+'</div><section class=row>'+btn('Save flower print','exportArt()','go')+btn('Back to today',"go(\'Today\')")+'</section><small>Your flowers get the spotlight. Your notes stay private.</small>':'A stem appears after a meeting. '+btn('How it works','startTour()')
 }else if(tab=='Herbarium'){
 h=archive()
 }else if(editing){
 let t=new Date(now()+660000);t.setMinutes(t.getMinutes()-t.getTimezoneOffset())
 h='<h2>Add a meeting</h2><form onsubmit="add(event)"><label style="flex-basis:100%">Meeting or project name<input name=name required maxlength=100 placeholder="Book cover review"></label>'+guestInput()+'<label>Local start<input type=datetime-local name=start required value="'+t.toISOString().slice(0,16)+'"></label><label>Minutes<input name=minutes type=number min=1 max=1440 required value=30></label><label style="flex-basis:100%">Video link (optional)<input type=url name=url placeholder="https://"></label><label style="flex-basis:100%">Location or phone (optional)<input name=place maxlength=180 placeholder="Studio 2 or a phone number"></label><button class=go>Save meeting</button></form>'+btn('Cancel',"go(\'Today\')")
 }else if(p=='note'){
 h='<aside hidden id=duringNote></aside><h2>What’s worth keeping?</h2><p>'+esc(names(e)||e.name)+'</p><small>One line or none. Zero judgement.</small><textarea id=note aria-label="Your note" maxlength=2000 placeholder="One promise for next time…" rows=2 oninput="draft(this)">'+esc(e.draft||'')+'</textarea><div class=row>'+btn('Press flower','finish(false)','go')+btn('Skip','finish(true)')+btn('+ Add meeting','editing=true;render()')+'</div>'
 }else if(e){

 h='<h2>'+esc(e.name)+'</h2><p>'+(demo?'Sample call / ten minutes in ten seconds':day(e.start)+' / '+time(e.start)+' – '+time(e.end))+'</p>'
 h+=remember(e)
 if(!native&&p==='bud')h+='<p>'+btn('Save to calendar','exportMeeting()')+' <small>Import the file in your calendar and check its alert.</small></p>'
 if(e.place)h+='<p>Where: '+esc(e.place)+'</p>'
 h+='<div class=row>'+(valid(e.url)?'<a class="go btn" target=_blank rel=noreferrer href="'+esc(e.url)+'">Join '+esc(meetingService(e.url))+'</a>':'')+(p==='live'?btn('End meeting','active.end=now();save();render()'):btn('Remove reminder','erase('+db.indexOf(e)+')'))+'</div>'
 }else h='<h2>Calendar clear, homie.</h2><p>No upcoming meetings. Add a video call, phone call or in-person meeting. Your lily starts opening ten minutes before it begins.</p>'
 if(p!=='note'&&!demo&&next()&&next()!==e&&next().start-now()<600000){
 let n=next()
 h='<aside>Next / '+esc(n.name)+' at '+time(n.start)+' '+(valid(n.url)?'<a target=_blank rel=noreferrer href="'+esc(n.url)+'">Join call</a>':'')+'</aside>'+h
 }
 if(tab=='Today'&&!editing&&!demo&&p!='note'){
 if(pending()&&pending()!==e)h+='<p><small>After this meeting you can leave a note for '+esc(pending().name)+'.</small></p>'
 h+='<section class=row>'+(webGoogle()&&!googleAccounts().length?btn('Connect Google Calendar','connect()','go'):'')+btn('+ Add meeting','editing=true;render()',webGoogle()&&!googleAccounts().length?'':'go')+(webGoogle()&&googleAccounts().length?btn('Sync now','syncNow()'):'')+(native?btn('Preview flower','previewBud()'):'')+'</section>'
 h+='<small>'+(native?'The flower appears above the taskbar on the bottom right. Close this window to keep Peace Out in the tray.':phone?'Enable phone reminders below.':'Keep this page open for the bloom. Use your calendar for background alerts.')+'</small>'
 h+='<details><summary>Import a calendar file</summary><p>Choose an .ics file. Brings in upcoming meetings once, with 30 days of repeating ones. Works with files from Google, Outlook and Apple.</p><input aria-label="Calendar file" type=file accept=".ics" onchange="importCalendar(this.files[0])"></details>'
 h+=native?googlePanel():(webGoogle()?googlePanel():'')+(phone?'<p>'+btn('Enable phone reminders','phoneAlerts()')+' <small id=alerts></small></p>':'<p><button onclick="enableAlerts()">Allow browser alerts</button> <small id=alerts></small></p>')
 for(let a of sorted().filter(a=>!a.done&&a!==e&&a.end>now()))h+='<p class="row spread">'+(a!==e&&valid(a.url)?'<a target=_blank rel=noreferrer href="'+esc(a.url)+'">Join '+esc(a.name)+'</a>':esc(a.name))+' / '+day(a.start)+' '+time(a.start)+btn('Remove','erase('+db.indexOf(a)+')')+'</p>'
 h+='<details><summary>About this flower & privacy</summary><p>A kenzan holds stems in place in ikebana. Here, each meeting leaves a stem. You decide how much space to leave between them.</p><p>Calls, links and notes stay in this browser’s local storage. Anyone with this profile may see them. No recording or AI.'+(native||webGoogle()?' Google sync is optional and read-only.':'')+' Names and emails stay on this device. Notes return only for the same people. Without guests on either meeting, the title is used. Calendar files include all listed participants, which may include you. Practice meetings are temporary.</p></details>'
 }
 $('page').innerHTML=h+(memory?'<p>Temporary session. Storage unavailable.</p>':'');paint()
}
function filterNotes(q){document.querySelectorAll('article section').forEach(s=>s.hidden=!s.textContent.toLowerCase().includes(q.toLowerCase()));document.querySelectorAll('.dayGroup').forEach(group=>group.hidden=!group.querySelector('section:not([hidden])'))}
function paint(){
 nextWhileWriting()
 let e=active,delta=e?e.start-now():0,stage=e?Math.min(5,Math.max(0,Math.floor(5-5*delta/(demo?10000:600000)))):5
 let arr=tab=='Arrange'?points():tab==='Herbarium'&&shelf==='person'&&personId?memoryStems():tab==='Herbarium'?latestDay()?.stems||null:null
 scene(stage,arr)
 if(tab==='Herbarium'&&arr){
  c.style.cursor=arr[0].entry?'pointer':'default'
  const chosenStem=arr.find(s=>s.entry&&s.entry===picked)
  if(chosenStem)mark(chosenStem)
 }
 if(tab==='Arrange'&&arr.length>1&&arr[selected])mark(arr[selected])
 $('date').textContent=day(now())
 $('hint').textContent=arr&&tab==='Herbarium'?(shelf==='person'?'Your conversations':'Pressed / '+latestDay().date):arr?'Place a stem':demo?'Sample / no data saved':tab=='Herbarium'?'Pressed days':'Water lily / '+(stage+1)+' of 6'
 $('status').textContent=tab!='Today'?tab:e?(delta>0?'In '+Math.floor(delta/60000)+'m '+Math.floor(delta%60000/1000)+'s':phase(e)=='note'?'Call ended':'In bloom'):'Peacemaxxing'
 document.title=$('status').textContent+' | Peace Out'
}
if(widget){initBud();invoke("ready",{bud:true})}
else {
render()
if(!native){peaceIntro();restorePhone();startWeb()}
if(native)invoke('ready',{bud:false}).then(test=>{if(!test){
 startDesktop()
 invoke('wants_calendar').then(wants=>{
  if(!wants)peaceIntro()
  if(wants){
   const panel=$('calendars')?.closest('details')
   if(panel){panel.open=true;panel.scrollIntoView()}
   connect()
  }
 })
}})
setInterval(()=>{let e=state();if(tab=='Today'&&!editing&&!(view.startsWith('note')&&$('note'))&&view!=phase(e)+':'+e?.start)render();else paint()},500)
}

async function enableAlerts(){
 try {
 let perm=await Notification.requestPermission()
 $('alerts').textContent=perm=='granted'?'Alerts on while open.':'Browser blocked alerts.'
 }catch{$('alerts').textContent='Alerts unavailable here.'}
}
const announced=new Set()
setInterval(()=>{
 if(native||phone)return
 let n=next()
 if(!n||n.start-now()>600000)return
 let id=n.start+'-'+n.name+'-'+phase(n)
 if(announced.has(id))return
 if('Notification' in window&&Notification.permission==='granted'){
 announced.add(id)
 try{let alertBox=new Notification('Peace Out',{body:n.start>now()?'Ten minutes, homie. Your lily is opening.':'Your call has begun.'})
 alertBox.onclick=()=>{window.focus();alertBox.close()}}catch{}
 }
},2000)
