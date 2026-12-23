function startTour(){
 if(widget||$('guide'))return
 const dialog=document.createElement('dialog')
 dialog.id='guide'
 dialog.setAttribute('aria-labelledby','lesson')
 document.body.append(dialog)
 let timer,note='',x=148,y=39
 const pages=[
 [say('tour1Title'),say('tour1Text'),say('tour1Button')],
 [say('tour2Title'),say(native?'tour2TextWindows':'tour2Text'),say('tour2Button')],
 [say('tour3Title'),say('tour3Text'),say('pressFlower')],
 [say('tour4Title'),say('tour4Text'),say('tour4Button')],
 [say('tour5Title'),say('tour5Text'),say('tour5Button')]
 ]
 let when='3:00 pm'
 function show(i){
  clearInterval(timer)
  const [title,help,action]=pages[i]
  dialog.innerHTML='<div class="row spread"><strong>'+say('tourStep',{step:i+1})+'</strong><button id=leave>'+say('tourSkip')+'</button></div>'+
  '<canvas width=320 height=160 aria-label="Practice flower"></canvas><h2 id=lesson tabindex=-1>'+title+'</h2><p>'+help+'</p><aside id=example></aside>'+
  '<div class=row>'+(i?'<button id=prev>'+say('tourBack')+'</button>':'')+'<button class=go id=forward>'+action+'</button></div>'
  const art=dialog.querySelector('canvas'),ctx=art.getContext('2d'),box=$('example')
  ctx.imageSmoothingEnabled=false
  const painter=makePainter(ctx)
  const draw=stage=>painter.scene(stage,i===3?[{x:78,y:82},{x:221,y:71},{x,y}]:null)
  const initial=i<2?0:5
  draw(initial)
  if(!images[initial].naturalWidth)images[initial].addEventListener('load',()=>{if(art.isConnected)draw(initial)},{once:true})
  if(i===0){
   box.innerHTML='<b>'+say('tour1Call')+'</b><div class=row><button>3:00 pm</button><button>4:30 pm</button></div>'
   function choose(t){when=t;for(const b of box.querySelectorAll('button')){b.setAttribute('aria-pressed',b.textContent===t);b.className=b.textContent===t?'go':''}}
   for(const b of box.querySelectorAll('button'))b.onclick=()=>choose(b.textContent)
   choose(when)
  }
  if(i===1){
   let frame=0
   box.innerHTML=say('tour2When',{time:when})+' / <span id=count>'+say('tour2Minutes',{min:10})+'</span><br><small>'+say('tour2Help')+'</small>'
   timer=setInterval(()=>{draw(++frame);$('count').textContent=frame===5?say('tour2Now'):say('tour2Minutes',{min:10-frame*2});if(frame===5)clearInterval(timer)},1000)
   if(native)previewBud()
  }
  if(i===2){
   box.innerHTML='<textarea aria-label="Practice note" id=practice rows=2 maxlength=300 placeholder="'+say('tour3Box')+'"></textarea><button id=fill>'+say('tour3UseExample')+'</button>'
   $('practice').value=note
   $('practice').oninput=e=>{note=e.target.value}
   $('fill').onclick=()=>{note=$('practice').value=say('tour3Example')}
  }
  if(i===3){
   box.textContent=say('tour4Help')
   art.tabIndex=0;art.style.cursor='crosshair'
   function move(a,b){
    x=Math.max(28,Math.min(292,a));y=Math.max(28,Math.min(106,b))
    draw(5);box.textContent=say('tour4Moved')
   }
   art.onclick=e=>{const r=art.getBoundingClientRect();move(Math.round((e.clientX-r.left)*320/r.width),Math.round((e.clientY-r.top)*160/r.height))}
   art.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    move(x+6*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),y+6*((e.key==='ArrowDown')-(e.key==='ArrowUp')))
   }
  }
  if(i===4){
   let frame=0;draw(0);timer=setInterval(()=>{draw(++frame);if(frame===5)clearInterval(timer)},350)
   box.innerHTML='<b>'+say('tour5Call')+'</b><p></p>'
   box.querySelector('p').textContent=note.trim()?say('tour5Note',{note:note.trim()}):say('tour5NoNote')
   box.insertAdjacentHTML('afterend','<p>'+say(native?'tourEndWindows':webGoogle()?'tourEndGoogle':'tourEnd')+'</p>')
  }
  $('leave').onclick=()=>dialog.close()
  if(i)$('prev').onclick=()=>show(i-1)
  $('forward').onclick=()=>i===4?dialog.close():show(i+1)
  if(!dialog.open)dialog.showModal()
  $('lesson').focus({preventScroll:true})
  dialog.scrollTop=0
 }
 dialog.onclose=()=>{clearInterval(timer);dialog.remove();try{localStorage.setItem('kenzan.tour.v2','seen')}catch{}}
 show(0)
}
function firstVisit(){
 try{if(localStorage.getItem('kenzan.tour.v2'))return}catch{}
 if(!editing&&!$('note'))startTour()
}