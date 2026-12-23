// Preferences are independent of meeting storage and shared by both desktop windows.
const peaceKey='peaceout.preferences.v1'
let peacePrefs={sounds:false,affirmations:false}
function readPeacePrefs(){
 try{return {...peacePrefs,...JSON.parse(localStorage.getItem(peaceKey)||'{}')}}catch{return peacePrefs}
}
peacePrefs=readPeacePrefs()
const affirmations=[
 'Unclench your jaw, bestie.', 'You can move at your own pace.', 'Currently peacemaxxing.',
 'Your inbox can wait a minute.', 'A little space goes a long way.', 'Shoulders down, homie.',
 'Make room for the good stuff.', 'Soft heart. Strong boundaries.', 'One thing at a time.',
 'You can pause between things.', 'No need to rush your bloom.', 'Even flowers need downtime.',
 'A deep breath is free.', 'Keep your peace. Keep your word.', 'Less doomscrolling, more blooming.',
 'Clock out when it is time.', 'You are allowed to be a beginner.', 'Past you came through.',
 'Drink some water, homie.', 'Let the small win count.', 'Make space for a little joy.',
 'Your calendar is not your personality.', 'You deserve a moment of quiet.', 'Easy does it.',
 'Take a look at the sky.', 'A pause is part of the day.', 'Rest looks good on you.',
 'You can do one thing well.', 'Be kind to future you.', 'Leave room for the unexpected.',
 'New conversation, fresh start.', 'A little grace for yourself.', 'Keep it gentle today.',
 'Your best changes day to day.', 'Let go of the tiny stuff.', 'Find your feet. Then go.',
 'A calm minute, on the house.', 'Peace is a practice, homie.', 'Presence over perfection.',
 'Let the day take its shape.', ...freshAffirmations
]
affirmations.splice(0,affirmations.length,...new Set(affirmations))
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
 modal.innerHTML='<div class="row spread"><h2 id="peace-title">Make it yours</h2><button id="close-peace">Done</button></div><p>Choose how your little flower keeps you company.</p><label class="peace-option"><input id="peace-sounds" type="checkbox"> Flower sounds</label><small>A soft chime when a flower opens or you save a thought.</small>'+(native?'<label class="peace-option"><input id="peace-affirmations" type="checkbox"> Desktop affirmations</label><small>Over 200 messages, shuffled without repetition. 9 am–6 pm, every 30–90 minutes when free.</small><button id="preview-affirm">Preview affirmation</button>':'<p><small>Desktop affirmations are available in the Windows app.</small></p>')
 document.body.append(modal)
 $('peace-sounds').checked=peacePrefs.sounds
 $('peace-sounds').onchange=ev=>changePeace('sounds',ev.target.checked)
 if(native){
  $('peace-affirmations').checked=peacePrefs.affirmations
  $('peace-affirmations').onchange=ev=>changePeace('affirmations',ev.target.checked)
  $('preview-affirm').onclick=()=>{try{localStorage.setItem('peaceout.preview',JSON.stringify({text:pickAffirmation(),until:now()+12000}))}catch{}}
 }
 $('close-peace').onclick=()=>modal.close()
 modal.onclose=()=>modal.remove()
 modal.showModal()
}
function peaceIntro(){
 if($('peace-intro'))return
 try{if(localStorage.getItem('peaceout.intro.v2')){firstVisit();return}}catch{}
 const modal=document.createElement('section')
 const book=document.querySelector('main')
 book.classList.add('intro-active')
 modal.setAttribute('role','region')
 modal.id='peace-intro';modal.setAttribute('aria-label','Welcome to Peace Out')
 modal.innerHTML='<div class="intro-stage"><button id="intro-mute" hidden type="button" aria-label="Mute theme" title="Mute theme">🔊</button></div><div class="row" id="intro-controls"><button id="intro-start" class="go">Start Peace Out ♫</button></div>'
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
  $('intro-controls').hidden=true;$('intro-mute').hidden=false
  video.onended=finishIntro
  timer=setTimeout(finishIntro,Math.max(fullLength,Number.isFinite(video.duration)?video.duration*1000:0)+800)
 }
 $('intro-start').onclick=startIntro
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
