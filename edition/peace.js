// Preferences are independent of meeting storage and shared by both desktop windows.
const peaceKey='peaceout.preferences.v1'
let peacePrefs={sounds:false,affirmations:false}
function readPeacePrefs(){
 try{return {...peacePrefs,...JSON.parse(localStorage.getItem(peaceKey)||'{}')}}catch{return peacePrefs}
}
peacePrefs=readPeacePrefs()
// One vibe a day, the same all day. 97 steps through the list, so neighbours never follow each other.
function dailyVibe(){
 if(!affirmations.length)return ''
 const today=Math.floor((now()-new Date(now()).getTimezoneOffset()*60000)/86400000)
 return '<aside id=vibe><small>'+say('dailyTitle')+'</small><br>'+esc(affirmations[today*97%affirmations.length])+'</aside>'
}
let affirmationUntil=0,affirmationText='',nextAffirmation=Date.now()+randomGap()
function randomGap(){return (30+Math.random()*60)*60000}
const deckKey='peaceout.affirmationDeck.v2'
let deckMemory={remaining:[],last:null}
function shuffled(items){
 const copy=items.slice()
 for(let i=copy.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[copy[i],copy[j]]=[copy[j],copy[i]]
 }
 return copy
}
function pickAffirmation(){
 let deck=deckMemory
 try{
  const stored=JSON.parse(localStorage.getItem(deckKey)||'null')
  if(stored&&Array.isArray(stored.remaining))deck=stored
 }catch{}
 const allowed=new Set(affirmations)
 let remaining=[...new Set(deck.remaining.filter(line=>allowed.has(line)))]
 if(!remaining.length){
  remaining=shuffled(affirmations)
  if(remaining.length>1&&remaining[0]===deck.last)[remaining[0],remaining[1]]=[remaining[1],remaining[0]]
 }
 const text=remaining.shift()
 deckMemory={remaining,last:text}
 try{localStorage.setItem(deckKey,JSON.stringify(deckMemory))}catch{}
 return text
}
function canAffirm(){
 const hour=new Date().getHours(),t=now()
 return peacePrefs.affirmations&&hour>=9&&hour<18&&!sorted().some(e=>!e.done&&e.start<=t+900000&&e.end>t-300000)
}
function calmMoment(){
 if(now()>=nextAffirmation){
  nextAffirmation=now()+randomGap()
  if(canAffirm()){affirmationText=pickAffirmation();affirmationUntil=now()+12000}
 }
 return affirmationUntil>now()
}
let audioCtx
function unlockSound(){
 if(!peacePrefs.sounds)return
 try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume().catch(()=>{})}catch{}
}
function playPeace(kind='bloom'){
 if(!peacePrefs.sounds)return
 try{
  audioCtx ||= new (window.AudioContext||window.webkitAudioContext)()
  audioCtx.resume().catch(()=>{})
  const notes=kind==='press'?[659,880]:kind==='place'?[523]:[392,523,659]
  for(let i=0;i<notes.length;i++){
   const oscillator=audioCtx.createOscillator(),gain=audioCtx.createGain(),start=audioCtx.currentTime+i*.12
   oscillator.type='sine';oscillator.frequency.value=notes[i]
   gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.055,start+.045);gain.gain.exponentialRampToValueAtTime(.0001,start+.42)
   oscillator.connect(gain).connect(audioCtx.destination);oscillator.start(start);oscillator.stop(start+.44)
  }
 }catch{}
}
function changePeace(key,value){
 peacePrefs={...readPeacePrefs(),[key]:value}
 try{localStorage.setItem(peaceKey,JSON.stringify(peacePrefs))}catch{}
 if(key==='sounds'&&value){unlockSound();playPeace()}
}
window.addEventListener('storage',ev=>{
 if(ev.key===peaceKey){peacePrefs=readPeacePrefs();if(!peacePrefs.affirmations)affirmationUntil=0}
})
function peaceSettings(){
 if(document.getElementById('peace-settings'))return
 const modal=document.createElement('dialog')
 modal.id='peace-settings';modal.setAttribute('aria-labelledby','peace-title')
 modal.innerHTML='<div class="row spread"><h2 id="peace-title">'+say('settingsTitle')+'</h2><button id="close-peace">'+say('done')+'</button></div><p>'+say('settingsText')+'</p><label class="peace-option"><input id="peace-sounds" type="checkbox"> '+say('sounds')+'</label><small>'+say('soundsHelp')+'</small>'+(native?'<label class="peace-option"><input id="peace-affirmations" type="checkbox"> '+say('vibes')+'</label><small>'+say('vibesHelp')+'</small><button id="preview-affirm">'+say('vibesPreview')+'</button>':'<p><small>'+say('vibesWeb')+'</small></p>')+(native?'<label class="peace-option"><input id="peace-autostart" type="checkbox"> '+say('autostart')+'</label><small>'+say('autostartHelp')+'</small>':'')+'<h3>'+say('notesTitle')+'</h3><small>'+say(native?'notesHelpWindows':'notesHelp')+'</small><div class=row><button id="backup">'+say('copySave')+'</button><button id="restore">'+say('copyRestore')+'</button><input id="restore-file" type="file" accept=".json" aria-label="Notes copy" hidden></div><small id="backup-said" role="status"></small>'
 document.body.append(modal)
 $('peace-sounds').checked=peacePrefs.sounds
 $('peace-sounds').onchange=ev=>changePeace('sounds',ev.target.checked)
 if(native){
  $('peace-affirmations').checked=peacePrefs.affirmations
  $('peace-affirmations').onchange=ev=>changePeace('affirmations',ev.target.checked)
  $('preview-affirm').onclick=()=>{try{localStorage.setItem('peaceout.preview',JSON.stringify({text:pickAffirmation(),until:now()+12000}))}catch{}}
 }
 if(native){
  const auto=$('peace-autostart')
  invoke('autostart').then(on=>{auto.checked=!!on}).catch(()=>{})
  auto.onchange=()=>invoke('set_autostart',{on:auto.checked}).catch(e=>{auto.checked=!auto.checked;alert(said(e))})
 }
 $('backup').onclick=()=>saveBackup().then(s=>{$('backup-said').textContent=s},e=>{$('backup-said').textContent=say('copyProblem',{why:said(e)})})
 $('restore').onclick=()=>$('restore-file').click()
 $('restore-file').onchange=ev=>restoreBackup(ev.target.files[0]).then(s=>{$('backup-said').textContent=s},e=>{$('backup-said').textContent=said(e)})
 $('close-peace').onclick=()=>modal.close()
 modal.onclose=()=>modal.remove()
 modal.showModal()
}
async function saveBackup(){
 const text=JSON.stringify({app:'peace-out',version:1,saved:new Date().toISOString(),meetings:db.filter(e=>!e.hidden)},null,1)
 if(native)return say('copySavedTo',{path:await invoke('save_backup',{text})})
 await sendFile(new Blob([text],{type:'application/json'}),'peace-out-notes-'+new Date().toISOString().slice(0,10)+'.json')
 return say('copySaved')
}
// Adds what is missing and never overwrites a note that is already here.
async function restoreBackup(file){
 if(!file)return ''
 let copy
 try{copy=JSON.parse(await file.text())}catch{}
 if(copy?.app!=='peace-out'||!Array.isArray(copy.meetings))throw Error(say('copyWrong'))
 const text=(v,n)=>typeof v==='string'?v.slice(0,n):'',spot=v=>Number.isFinite(v)?v:undefined
 let added=0
 for(const m of copy.meetings){
  if(!m||!Number.isFinite(m.start)||!Number.isFinite(m.end)||typeof m.name!=='string')continue
  if(db.some(e=>!e.hidden&&e.start===m.start&&e.name===m.name))continue
  const people=(Array.isArray(m.people)?m.people:[]).filter(p=>typeof p?.id==='string'&&typeof p.label==='string').map(p=>({id:p.id.slice(0,300),label:p.label.slice(0,300)}))
  const e={name:text(m.name,150),url:text(m.url,2000),place:text(m.place,180),people,start:m.start,end:m.end,x:spot(m.x),y:spot(m.y)}
  if(m.incomplete===true)e.incomplete=true
  if(typeof m.gid==='string')e.gid=m.gid
  if(m.done===true){e.done=true;e.note=text(m.note,2000)}
  if(m.draft)e.draft=text(m.draft,2000)
  db.push(e);added++
 }
 save();if(!$('note'))render()
 return say(added>1?'copyBack':added?'copyBackOne':'copyNothing',{count:added})
}
// release_vercel.py turns this on: the public website has its own privacy page.
const website=false
function peaceIntro(){
 if($('peace-intro'))return
 try{if(localStorage.getItem('peaceout.intro.v2')){firstVisit();return}}catch{}
 const modal=document.createElement('section')
 const book=document.querySelector('main')
 book.classList.add('intro-active')
 modal.setAttribute('role','region')
 modal.id='peace-intro';modal.setAttribute('aria-label','Welcome to Peace Out')
 modal.innerHTML='<div class="intro-stage"><button id="intro-mute" hidden type="button" aria-label="Mute theme" title="Mute theme">🔊</button><button id="intro-skip" hidden type="button">'+say('introSkip')+'</button></div><div id="intro-controls"><p>'+say('tagline')+'</p>'+(website?'<p><small>'+say('introCalendar')+' <a href="./privacy.html">'+say('introPrivacy')+'</a></small></p>':'')+'<div class="row"><button id="intro-start" class="go">'+say('introStart')+'</button><button id="intro-pass" type="button">'+say('introPass')+'</button></div></div>'
 book.append(modal)
 const media=$('intro-media').content.cloneNode(true)
 modal.querySelector('.intro-stage').prepend(media)
 const video=modal.querySelector('video')
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
 let timer,started=false,finished=false
 const fullLength=12051
 if(reducedMotion)modal.querySelector('.intro-stage').classList.add('reduced-motion')
 function finishIntro(){
  if(finished)return
  finished=true;clearTimeout(timer)
  video.pause()
  try{localStorage.setItem('peaceout.intro.v2','seen');localStorage.setItem('peaceout.intro.v1','seen')}catch{}
  modal.remove();book.classList.remove('intro-active')
  firstVisit()
 }
 async function startIntro(){
  if(started)return
  const button=$('intro-start')
  button.disabled=true
  try{
   video.currentTime=0
   video.loop=false
   await video.play()
  }catch(err){
   if(err.name==='NotAllowedError'&&!video.error){button.disabled=false;return}
   // If the device cannot decode the video, retain the still for the normal duration.
  }
  started=true;modal.classList.add("intro-playing")
  $('intro-controls').hidden=true;$('intro-mute').hidden=$('intro-skip').hidden=false
  video.onended=finishIntro
  timer=setTimeout(finishIntro,Math.max(fullLength,Number.isFinite(video.duration)?video.duration*1000:0)+800)
 }
 $('intro-start').onclick=startIntro
 $('intro-skip').onclick=$('intro-pass').onclick=finishIntro
 $('intro-mute').onclick=()=>{
  video.muted=!video.muted
  const mute=$('intro-mute')
  mute.textContent=video.muted?'🔇':'🔊'
  mute.setAttribute('aria-label',video.muted?'Unmute theme':'Mute theme')
  mute.title=video.muted?'Unmute theme':'Mute theme'
 }
 if(native||phone)startIntro()
}
document.addEventListener('pointerdown',unlockSound)
document.addEventListener('keydown',unlockSound)
