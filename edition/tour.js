function startTour(){
 if(widget||$('guide'))return
 const dialog=document.createElement('dialog')
 dialog.id='guide'
 dialog.setAttribute('aria-labelledby','lesson')
 document.body.append(dialog)
 let timer,note='',x=148,y=39
 const pages=[
 ['Hey, homie.','Pick a time for a practice call with Mina. Your real calendar can chill.','Save practice meeting'],
 ['Spot the flower',native?'Look above the clock at the bottom right of your main screen. Tap the flower to open Peace Out.':'Keep this tab open. The flower opens over the last ten minutes before a meeting. Here it takes five seconds.','Finish practice meeting'],
 ['What did you promise?','Write one line. It comes back when you meet Mina again, even if the meeting title changes.','Save note'],
 ['A little room to breathe','Tap anywhere in the sky to move the tall flower. You can also use the arrow keys.','Keep arrangement'],
 ['A new project with Mina','New title, same Mina. Past you came through. Open Herbarium and choose By person to revisit your conversations.','Done']
 ]
 let when='3:00 pm'
 function show(i){
  clearInterval(timer)
  const [title,help,action]=pages[i]
  dialog.innerHTML='<div class="row spread"><strong>Practice '+(i+1)+' / 5</strong><button id=leave>Skip tour</button></div>'+
  '<canvas width=320 height=160 aria-label="Practice flower"></canvas><h2 id=lesson tabindex=-1>'+title+'</h2><p>'+help+'</p><aside id=example></aside>'+
  '<div class=row>'+(i?'<button id=prev>Back</button>':'')+'<button class=go id=forward>'+action+'</button></div>'
  const art=dialog.querySelector('canvas'),ctx=art.getContext('2d'),box=$('example')
  ctx.imageSmoothingEnabled=false
  const painter=makePainter(ctx)
  const draw=stage=>painter.scene(stage,i===3?[{x:78,y:82},{x:221,y:71},{x,y}]:null)
  const initial=i<2?0:5
  draw(initial)
  if(!images[initial].naturalWidth)images[initial].addEventListener('load',()=>{if(art.isConnected)draw(initial)},{once:true})
  if(i===0){
   box.innerHTML='<b>Book cover with Mina</b><div class=row><button>3:00 pm</button><button>4:30 pm</button></div>'
   function choose(t){when=t;for(const b of box.querySelectorAll('button')){b.setAttribute('aria-pressed',b.textContent===t);b.className=b.textContent===t?'go':''}}
   for(const b of box.querySelectorAll('button'))b.onclick=()=>choose(b.textContent)
   choose(when)
  }
  if(i===1){
   let frame=0
   box.innerHTML='Mina at '+when+' / <span id=count>10 min</span><br><small>Real meetings with a link show a Join button.</small>'
   timer=setInterval(()=>{draw(++frame);$('count').textContent=frame===5?'Starting now':(10-frame*2)+' min';if(frame===5)clearInterval(timer)},1000)
   if(native)previewBud()
  }
  if(i===2){
   box.innerHTML='<textarea aria-label="Practice note" id=practice rows=2 maxlength=300 placeholder="Your promise to Mina"></textarea><button id=fill>Use example</button>'
   $('practice').value=note
   $('practice').oninput=e=>{note=e.target.value}
   $('fill').onclick=()=>{note=$('practice').value='Send the pink cover on Friday'}
   $('forward').textContent='Press flower'
  }
  if(i===3){
   box.textContent='Each meeting leaves a stem. No perfect way to arrange a day.'
   art.tabIndex=0;art.style.cursor='crosshair'
   function move(a,b){
    x=Math.max(28,Math.min(292,a));y=Math.max(28,Math.min(106,b))
    draw(5);box.textContent='Stem placed. Move it again or keep it.'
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
   box.innerHTML='<b>Launch planning with Mina</b><p></p>'
   box.querySelector('p').textContent=note.trim()?'From your book cover call: '+note.trim():'You skipped the note. Your arrangement still gets a flower.'
   box.insertAdjacentHTML('afterend','<p>'+(native?'Close the window to keep Peace Out running. Double-click its icon near the Windows clock to reopen it. In Settings it can start with Windows.':(webGoogle()?'Your turn: connect Google Calendar or add a meeting in Today.':'For your own meetings, add one in Today or import a calendar file.'))+'</p>')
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