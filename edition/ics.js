// Reads calendar files (.ics) from Google, Outlook and Apple: named time zones, and repeating
// meetings for the next 30 days. Anything it cannot place with certainty is skipped and counted.
const outlookZones={'India Standard Time':'Asia/Kolkata','Tokyo Standard Time':'Asia/Tokyo','Korea Standard Time':'Asia/Seoul','China Standard Time':'Asia/Shanghai','Taipei Standard Time':'Asia/Taipei','Singapore Standard Time':'Asia/Singapore','SE Asia Standard Time':'Asia/Bangkok','Nepal Standard Time':'Asia/Kathmandu','Sri Lanka Standard Time':'Asia/Colombo','Bangladesh Standard Time':'Asia/Dhaka','Pakistan Standard Time':'Asia/Karachi','Arabian Standard Time':'Asia/Dubai','Arab Standard Time':'Asia/Riyadh','Israel Standard Time':'Asia/Jerusalem','Turkey Standard Time':'Europe/Istanbul','Russian Standard Time':'Europe/Moscow','GMT Standard Time':'Europe/London','Greenwich Standard Time':'Atlantic/Reykjavik','W. Europe Standard Time':'Europe/Berlin','Romance Standard Time':'Europe/Paris','Central Europe Standard Time':'Europe/Budapest','Central European Standard Time':'Europe/Warsaw','E. Europe Standard Time':'Europe/Chisinau','FLE Standard Time':'Europe/Kiev','GTB Standard Time':'Europe/Bucharest','South Africa Standard Time':'Africa/Johannesburg','Egypt Standard Time':'Africa/Cairo','W. Central Africa Standard Time':'Africa/Lagos','E. Africa Standard Time':'Africa/Nairobi','Eastern Standard Time':'America/New_York','Central Standard Time':'America/Chicago','Mountain Standard Time':'America/Denver','US Mountain Standard Time':'America/Phoenix','Pacific Standard Time':'America/Los_Angeles','Alaskan Standard Time':'America/Anchorage','Hawaiian Standard Time':'Pacific/Honolulu','Atlantic Standard Time':'America/Halifax','E. South America Standard Time':'America/Sao_Paulo','Argentina Standard Time':'America/Buenos_Aires','SA Pacific Standard Time':'America/Bogota','AUS Eastern Standard Time':'Australia/Sydney','E. Australia Standard Time':'Australia/Brisbane','Cen. Australia Standard Time':'Australia/Adelaide','W. Australia Standard Time':'Australia/Perth','New Zealand Standard Time':'Pacific/Auckland','UTC':'UTC'}
function zoneClock(name){
 const tail=name.match(/[A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_]+)?$/)?.[0]
 for(const id of [outlookZones[name],name,tail]){
  if(!id)continue
  try{return new Intl.DateTimeFormat('en-US',{timeZone:id,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'})}catch{}
 }
 return null
}
// Turns a clock time in a zone into a moment. wall = that clock time read as if it were UTC.
function wallToTime(wall,zone){
 if(zone==='utc')return wall
 if(zone==='local'){const d=new Date(wall);return +new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())}
 if(typeof zone==='number')return wall-zone
 const offset=t=>{const p=Object.fromEntries(zone.formatToParts(t).map(x=>[x.type,Number(x.value)]));return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-t}
 const first=wall-offset(wall)
 return wall-offset(first)
}
function icsReader(text){
 const lines=text.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)
 // A zone we do not know by name still works when the file gives it one fixed offset.
 const fixed=new Map(),clocks=new Map()
 for(const block of lines.join('\n').split('BEGIN:VTIMEZONE').slice(1)){
  const zone=block.split('END:VTIMEZONE')[0],id=zone.match(/^TZID:(.+)$/m)?.[1],offsets=[...new Set([...zone.matchAll(/^TZOFFSETTO:([+-])(\d\d)(\d\d)/gm)].map(m=>(m[1]==='-'?-1:1)*(m[2]*60+Number(m[3]))*60000))]
  if(id&&offsets.length===1)fixed.set(id.trim(),offsets[0])
 }
 function zoneFor(id){
  if(!clocks.has(id))clocks.set(id,zoneClock(id)||(fixed.has(id)?fixed.get(id):null))
  return clocks.get(id)
 }
 // Every value of one property, as {wall, zone, time}. All-day and unknown zones give null.
 function dates(rows,key){
  return rows.filter(r=>new RegExp('^'+key+'[;:]').test(r)).flatMap(row=>{
   const at=row.search(/:[\dT Z,]+$/),id=row.match(/;TZID="?([^":;]+(?:[^":;]*))"?/)?.[1]
   return at<0?[null]:row.slice(at+1).split(',').map(v=>{
    const m=/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/.exec(v.trim())
    if(!m)return null
    const wall=Date.UTC(m[1],m[2]-1,m[3],m[4],m[5],m[6]),zone=m[7]?'utc':id?zoneFor(id):'local'
    return zone===null?null:{wall,zone,time:wallToTime(wall,zone)}
   })
  })
 }
 const events=lines.join('\n').split('BEGIN:VEVENT').slice(1).map(b=>b.split('END:VEVENT')[0].replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g,'').split('\n'))
 return {events,dates}
}
const dayMs=86400000,weekdays=['SU','MO','TU','WE','TH','FR','SA']
// The moments a repeating meeting happens between from and to, or null when the pattern is not supported.
function repeats(rule,start,from,to){
 const r=Object.fromEntries(rule.split(';').map(p=>p.split('=')))
 const allowed=['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','BYMONTHDAY','WKST']
 if(Object.keys(r).some(k=>!allowed.includes(k))||!['DAILY','WEEKLY','MONTHLY'].includes(r.FREQ))return null
 const every=Number(r.INTERVAL||1),first=Math.floor(start.wall/dayMs),clock=start.wall-first*dayMs
 const s=new Date(start.wall),byDay=r.BYDAY?.split(','),byDate=r.BYMONTHDAY?.split(',').map(Number)
 let until=Infinity
 if(r.UNTIL){
  const m=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d))?/.exec(r.UNTIL)
  if(!m||!(every>0))return null
  until=m[4]?Date.UTC(m[1],m[2]-1,m[3],m[4],m[5],m[6]):wallToTime(Date.UTC(m[1],m[2]-1,m[3],23,59,59),start.zone)
 }
 const weekStart=weekdays.indexOf(r.WKST||'MO'),week=n=>Math.floor((n+4-weekStart)/7)
 const out=[];let count=0
 for(let n=first;n<=to/dayMs+2;n++){
  const d=new Date(n*dayMs),name=weekdays[d.getUTCDay()],date=d.getUTCDate()
  let hit
  if(r.FREQ==='DAILY')hit=(n-first)%every===0&&(!byDay||byDay.includes(name))&&(!byDate||byDate.includes(date))
  else if(r.FREQ==='WEEKLY')hit=(week(n)-week(first))%every===0&&(byDay||[weekdays[s.getUTCDay()]]).includes(name)
  else{
   const months=(d.getUTCFullYear()-s.getUTCFullYear())*12+d.getUTCMonth()-s.getUTCMonth(),last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
   const nth=Math.ceil(date/7),fromEnd=-Math.ceil((last-date+1)/7)
   hit=months%every===0&&(byDay?byDay.some(v=>v===name||v===nth+name||v==='+'+nth+name||v===fromEnd+name):(byDate||[s.getUTCDate()]).some(v=>v===date||v<0&&last+v+1===date))
   if(byDay&&byDate)hit=hit&&byDate.includes(date)
  }
  if(!hit)continue
  if(r.COUNT&&++count>Number(r.COUNT))break
  const t=wallToTime(n*dayMs+clock,start.zone)
  if(t>until)break
  if(t>from&&t<=to)out.push(t)
 }
 return out
}
function readCalendar(text){
 const {events,dates}=icsReader(text),found=[],moved=new Map()
 let skipped=0
 const value=(rows,k)=>rows.find(r=>new RegExp('^'+k+'[;:]').test(r))?.replace(/^[^:;]+(?:;[^:=]+=(?:"[^"]*"|[^:;"]*))*:/,'')||''
 for(const rows of events){
  const id=dates(rows,'RECURRENCE-ID')[0],uid=value(rows,'UID')
  if(id)moved.set(uid,(moved.get(uid)||new Set()).add(id.time))
 }
 for(const rows of events){
  const start=dates(rows,'DTSTART')[0]
  if(!start||value(rows,'STATUS')==='CANCELLED'){skipped++;continue}
  const end=dates(rows,'DTEND')[0],long=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(value(rows,'DURATION'))
  let length=end?end.time-start.time:long?((long[1]||0)*1440+(long[2]||0)*60+Number(long[3]||0))*60000:1800000
  if(!(length>0))length=1800000
  const rule=value(rows,'RRULE')
  let times=start.time>now()?[start.time]:[]
  if(rule){
   const except=new Set(dates(rows,'EXDATE').filter(Boolean).map(d=>d.time)),changed=moved.get(value(rows,'UID'))
   times=(repeats(rule,start,now(),now()+30*dayMs)||[]).filter(t=>!except.has(t)&&!changed?.has(t))
  }
  if(!times.length){skipped++;continue}
  const clean=s=>s.replace(/\\n/gi,' ').replace(/\\([,;\\])/g,'$1').trim()
  const place=clean(value(rows,'LOCATION'))
  const links=clean(value(rows,'DESCRIPTION')).match(/https:\/\/[^\s<>"\\]+/gi)||[]
  const url=[value(rows,'X-GOOGLE-CONFERENCE'),value(rows,'X-MICROSOFT-SKYPETEAMSMEETINGURL'),place,...links.filter(v=>valid(v)&&meetingService(v)!==new URL(v).hostname),value(rows,'URL')].find(valid)||''
  const base={...invitees(rows),name:clean(value(rows,'SUMMARY')).slice(0,150)||'Call',url,place:valid(place)?'':place.slice(0,180)}
  for(const t of times)found.push({...base,start:t,end:t+length})
 }
 return {found,skipped}
}
async function importCalendar(file){
 if(!file)return
 if(file.size>5000000)return alert('Please choose a calendar under 5 MB.')
 const {found,skipped}=readCalendar(await file.text())
 let added=0
 for(const m of found){
  if(db.some(e=>e.name===m.name&&e.start===m.start&&contextKey(e)===contextKey(m)))continue
  db.push(m);added++
 }
 save();go('Today')
 alert('Added '+added+(added===1?' meeting.':' meetings.')+(skipped?' Left out '+skipped+' that were past, all-day, cancelled or in a pattern I can’t read yet.':'')+' Repeating meetings cover the next 30 days. Check the times and links before joining.')
}
