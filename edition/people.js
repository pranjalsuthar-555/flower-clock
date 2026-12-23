// IDs are explicit. Never infer an attendee from a title or a display name.
const norm=s=>String(s||'').trim().toLowerCase()
function contacts(){
 const out=new Map()
 for(const e of sorted())for(const person of e.people||[])out.set(person.id,person)
 return out
}
function guests(text){
 const list=new Map(),known=contacts()
 for(let token of text.split(/[,;\n]/)){
  token=token.trim()
  if(!token)continue
  const pair=token.match(/^(.+?)\s*<([^<>]+)>$/)
  const value=norm(pair?pair[2]:token)
  const email=/^[^\s<>@]+@[^\s<>@]+$/.test(value)
  if((pair||/[@<>]/.test(token))&&!email)throw Error('Check the email. Try Mina <mina@example.com> or just Mina.')
  const id=email?value:'name:'+value
  list.set(id,pair?{id,label:pair[1].trim()}:known.get(id)||{id,label:token})
 }
 return [...list.values()]
}
function guestInput(){
 return '<label class=wide>Who are you meeting? (optional)<input name=people id=people placeholder="Mina, Sam or an email" autocomplete=off><small>Separate people with commas. Use email for people with the same name.</small></label>'+
 (contacts().size?'<label class=wide>Or add someone you know<select id=known onchange="addKnown(this)"><option value="">Choose a person</option>'+[...contacts().values()].map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+(p.id.includes('@')&&p.id!==p.label?' / '+esc(p.id):'')+'</option>').join('')+'</select></label>':'')
}
function addKnown(el){
 const person=contacts().get(el.value)
 if(person)$('people').value=[$('people').value,person.id.startsWith('name:')?person.label:person.id].filter(Boolean).join(', ')
 el.value=''
}
function contextKey(e){
 if(e.incomplete)return null
 const ids=[...new Set((e.people||[]).map(p=>p.id))].sort()
 if(ids.length)return JSON.stringify(ids)
 return norm(e.name)&&norm(e.name)!=='untitled call'?'title:'+norm(e.name):null
}
function prior(e){
 const key=contextKey(e)
 if(!key)return
 return sorted().filter(a=>a.done&&a.end<=e.start&&a.note?.trim()&&key===contextKey(a)).sort((a,b)=>b.end-a.end)[0]
}
function names(e){return (e.people||[]).map(p=>p.label).join(', ')}
function remember(e){
 const previous=prior(e),who=names(e)
 let out=who?'<p class=leaf>With '+esc(who)+'</p>':''
 if(previous)out+='<aside><b>'+(who?'Last time with '+esc(who):'Last meeting with this title')+'</b><br><small>'+day(previous.start)+' / '+esc(previous.name)+'</small><p class=thought>'+esc(previous.note)+'</p></aside>'
 if(e.people?.length===1&&!e.incomplete)out+=btn('Our conversations','ourHistory()')
 return out
}
let shelf='day',personId='',picked=null
function ourHistory(){personId=active.people[0].id;shelf='person';picked=null;go('Herbarium')}
function mode(m){shelf=m;personId='';picked=null;render()}
function historyFor(id){personId=id;picked=null;render()}
function showMemory(i){
 const offset=document.querySelector('.strip')?.scrollLeft||0
 picked=db[i];render()
 const strip=document.querySelector('.strip')
 if(strip){
  strip.scrollLeft=offset
  const b=strip.querySelector('[aria-pressed=true]')
  if(b)strip.scrollLeft+=b.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-b.offsetWidth)/2
 }
 $('memory')?.focus({preventScroll:true})}
function historyEntries(){return sorted().reverse().filter(a=>a.done&&a.people?.some(p=>p.id===personId))}
function petal(i,label,action,current=false){
 return '<button class="petal" aria-pressed="'+current+'" onclick="'+action+'"><img alt="" src="'+flowers[5]+'"><span>'+esc(label)+'</span></button>'
}
function noteCard(a){
 const i=db.indexOf(a)
 return '<section class=entry><strong>'+esc(a.name)+'</strong><br><small>'+day(a.start)+' / '+time(a.start)+(names(a)?' / '+esc(names(a)):'')+'</small><p class=thought>'+esc(a.note||'Just a flower today.')+'</p><div class=row>'+btn('See day','openDay('+i+')')+btn('Edit note','updateNote('+i+')')+(!a.gid?btn('Edit people','editPeople('+i+')'):'')+btn('Delete','erase('+i+')')+'</div></section>'
}
function editPeople(i){
 const a=db[i],text=prompt('People in this meeting, separated by commas. Use emails to distinguish names.',(a.people||[]).map(p=>p.id.startsWith('name:')?p.label:p.id).join(', '))
 if(text===null)return
 try{a.people=guests(text);a.incomplete=false;save();render()}catch(e){alert(e.message)}
}
function archive(){
 let h='<h2>Herbarium</h2><div class="row shelves">'+['day','person'].map(m=>btn('By '+m,"mode('"+m+"')",shelf===m?'go':'')).join('')+'</div>'
 const done=sorted().reverse().filter(a=>a.done)
 if(!done.length)return h+'<p>After your first meeting, keep a flower here with or without a note.</p>'
 const search='<input aria-label="Search" placeholder="Find a person, meeting or thought" oninput="filterNotes(this.value)">'
 if(shelf==='day'){
  h+=search
  for(const date of new Set(done.map(e=>day(e.start)))){
   const entries=done.filter(e=>day(e.start)===date)
   h+='<div class=dayGroup><h3>'+date+'</h3>'+entries.map(noteCard).join('')+'</div>'
  }
  return h
 }
 const people=[...contacts().values()].filter(p=>done.some(a=>a.people?.some(b=>b.id===p.id)))
 const current=people.find(p=>p.id===personId)
 if(!current){
  personId=''
  if(!people.length)return h+'<p>Open By day and use Edit people on a manual meeting to start a collection.</p>'
  return h+search+'<div class=collection>'+people.map(p=>{
   const count=done.filter(a=>a.people?.some(b=>b.id===p.id)).length
   return '<section><button class=person data-person="'+esc(p.id)+'" onclick="historyFor(this.dataset.person)"><img alt="" src="'+flowers[5]+'"><span>'+esc(p.label)+'<br><small>'+(p.id.includes('@')&&p.label!==p.id?esc(p.id)+'<br>':'')+count+(count===1?' conversation':' conversations')+'</small></span></button></section>'
  }).join('')+'</div>'
 }
 const entries=historyEntries()
 if(!entries.includes(picked))picked=entries[0]
 return h+'<h3>'+esc(current.label)+'</h3><p>One flower for every conversation. Choose one to revisit it.</p><div class=strip>'+entries.map((a,i)=>petal(i,day(a.start).slice(0,6)+' / '+time(a.start),'showMemory('+db.indexOf(a)+')',a===picked)).join('')+'</div><div id=memory tabindex=-1>'+noteCard(picked)+'</div>'
}
function invitees(rows){
 const raw=rows.filter(r=>/^(ATTENDEE|ORGANIZER)[:;]/i.test(r)&&!/^ATTENDEE;.*CUTYPE=RESOURCE/i.test(r))
 const people=new Map()
 for(const row of raw){
  const address=row.match(/:mailto:([^\s]+)$/i)?.[1]
  if(!address||!address.includes('@'))return {people:[],incomplete:true}
  const id=norm(address)
  people.set(id,{id,label:row.match(/;CN="?([^";:]+)/i)?.[1]||address})
 }
 return {people:[...people.values()]}
}
function memoryStems(){
 const entries=historyEntries(),position=Math.max(0,entries.indexOf(picked))
 const first=Math.max(0,Math.min(position-3,entries.length-7))
 return entries.slice(first,first+7).map((a,i)=>({entry:a,x:[148,83,225,35,278,201,120][i],y:[37,66,62,95,97,104,103][i]}))
}
