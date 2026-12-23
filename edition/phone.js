const phone=window.Capacitor?.isNativePlatform?.()===true
const notifyPlugin=phone?window.Capacitor.Plugins.LocalNotifications:null
let notificationQueue=Promise.resolve()
function schedulePhone(){
 if(!phone)return
 notificationQueue=notificationQueue.then(async()=>{
  if((await notifyPlugin.checkPermissions()).display!=='granted')return
  const pending=await notifyPlugin.getPending()
  const ours=pending.notifications.filter(n=>n.id>=12001&&n.id<=12060)
  if(ours.length)await notifyPlugin.cancel({notifications:ours.map(n=>({id:n.id}))})
  const upcoming=sorted().filter(e=>!e.done&&e.start>Date.now()+2000)
  const notices=upcoming.flatMap(e=>[
   [e.start-600000,'Ten minutes, homie. Your lily is opening.'],
   [e.start,'Your meeting starts now.'],
   [e.end,'Anything you want to remember?']
  ]).filter(([at])=>at>Date.now()+1500).sort((a,b)=>a[0]-b[0]).slice(0,60)
  if(notices.length)await notifyPlugin.schedule({notifications:notices.map(([at,body],i)=>({id:12001+i,title:'Peace Out',body,schedule:{at:new Date(at)}}))})
 }).catch(()=>{if($('alerts'))$('alerts').textContent='Check notification permissions in Settings.'})
 return notificationQueue
}
async function phoneAlerts(){
 const perm=await notifyPlugin.requestPermissions()
 if($('alerts'))$('alerts').textContent=perm.display==='granted'?'Alerts allowed on this phone.':'Enable notifications in Settings.'
 await schedulePhone()
}
async function sendFile(blob,name){
 if(phone){
  const data=await new Promise((resolve,reject)=>{let f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.onerror=reject;f.readAsDataURL(blob)})
  const plugins=window.Capacitor.Plugins
  const {uri}=await plugins.Filesystem.writeFile({path:name,directory:'CACHE',data})
  await plugins.Share.share({files:[uri]})
  return
 }
 const file=new File([blob],name,{type:blob.type})
 if(matchMedia('(pointer: coarse)').matches&&navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
 }
 let link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function calendarFile(e){
 const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const clean=v=>String(v).replaceAll('\\','\\\\').replace(/[\r\n]+/g,' ').replace(/[,;]/g,ch=>'\\'+ch)
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Peace Out//Meeting//EN','BEGIN:VEVENT','UID:'+e.start+'-'+encodeURIComponent(clean(e.name))+'@kenzan.local','DTSTAMP:'+stamp(Date.now()),'SUMMARY:'+clean(e.name),'DTSTART:'+stamp(e.start),'DTEND:'+stamp(e.end)]
 if(e.place)lines.push('LOCATION:'+clean(e.place))
 if(valid(e.url))lines.push('URL:'+clean(e.url))
 lines.push('BEGIN:VALARM','TRIGGER:-PT10M','ACTION:DISPLAY','DESCRIPTION:Meeting in 10 minutes','END:VALARM','END:VEVENT','END:VCALENDAR','')
 return new Blob([lines.join('\r\n')],{type:'text/calendar'})
}
function exportMeeting(){sendFile(calendarFile(active),'meeting.ics').catch(()=>alert('Unable to share this file.'))}
function restorePhone(){
 if(phone){
  notifyPlugin.addListener('localNotificationActionPerformed',()=>{if(!editing&&!$('note'))go('Today')})
  schedulePhone()
 }else if(!native&&location.protocol==='https:'&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{})
 }
}