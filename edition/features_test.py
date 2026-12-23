"""The beta fixes: old calls, drafts, every stem, calendar files, copies of notes, skipping the film, Google on the web."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import datetime as D,re
HTML=Path('Peace-Out.html').read_text(encoding='utf8')
SEEN="localStorage.setItem('peaceout.intro.v2','seen');localStorage.setItem('kenzan.tour.v2','seen')"
with sync_playwright() as w:
 b=w.chromium.launch();errors=[]
 def open_page(url,seen=True,setup=None):
  c=b.new_context(viewport={'width':390,'height':844},timezone_id='Asia/Kolkata');p=c.new_page();p.set_default_timeout(4000)
  p.on('pageerror',lambda e:errors.append(str(e)))
  if seen:p.add_init_script(SEEN)
  if setup:setup(c)
  p.goto(url);return p
 here=Path('Peace-Out.html').resolve().as_uri()
 # film can be skipped, and the first screen says what this is
 for button in ['#intro-pass','#intro-skip']:
  p=open_page(here,False)
  assert 'brings back what you promised' in p.inner_text('#intro-controls')
  if button=='#intro-skip':p.click('#intro-start')
  p.click(button);p.wait_for_selector('#guide')
 # old calls never hide the next one, and their flowers are kept
 p=open_page(here)
 p.evaluate("""()=>{const n=Date.now();for(let i=1;i<7;i++)db.push({name:'Old '+i,start:n-i*864e5,end:n-i*864e5+18e5,...(i==1?{draft:'typed before'}:{})})
 db.push({name:'Next up',start:n+27e5,end:n+45e5,url:'https://zoom.us/j/1'});save();go('Today')}""")
 assert 'Next up' in p.inner_text('#page h2') and not p.locator('#note').count()
 assert p.evaluate("db.filter(e=>e.done).length")==6 and p.evaluate("db[0].note")=='typed before'
 # a call that just ended asks for a note, shows the next one, and a half-written note survives a reload
 p.evaluate("db.push({name:'Just now',start:Date.now()-3e6,end:Date.now()-1e4});save();go('Today')")
 p.fill('#note','half a <thought>');p.wait_for_selector('#duringNote:has-text("Next up")')
 p.reload();assert p.input_value('#note')=='half a <thought>'
 p.click('text=Press flower');assert p.evaluate("db.at(-1).note+('draft' in db.at(-1))")=='half a <thought>false'
 # nine meetings in a day: nine separate stems
 p.evaluate("""()=>{db=[];const n=Date.now();for(let i=0;i<9;i++)db.push({name:'M'+i,done:true,note:'',start:n-9000+i,end:n-8000+i});save();go('Arrange')}""")
 pts=p.evaluate('points()');gap=min(((a['x']-c['x'])**2+(a['y']-c['y'])**2)**.5 for i,a in enumerate(pts) for c in pts[:i])
 assert len(pts)==9 and gap>35,gap
 p.screenshot(path='nine-stems.png')
 with p.expect_download() as d:p.click('text=Save flower print')
 assert d.value.suggested_filename=='peace-out.png'
 p.get_by_role('button',name='Herbarium',exact=True).click();assert 'Pressed / ' in p.inner_text('#hint')
 # copy of the notes: out, wiped, and back, without doubles
 p.evaluate("db[0].note='keep me';db[0].people=[{id:'name:lena',label:'Lena'}];save()")
 p.get_by_role('button',name='Settings',exact=True).click()
 with p.expect_download() as d:p.click('#backup')
 copy=Path(d.value.path()).read_bytes();p.evaluate('db=[];save()')
 def restore(data):
  p.set_input_files('#restore-file',{'name':'a.json','mimeType':'application/json','buffer':data});p.wait_for_timeout(200);return p.inner_text('#backup-said')
 assert '9 meetings returned' in restore(copy) and p.evaluate('db[0].note+db[0].people[0].label')=='keep meLena'
 assert 'already here' in restore(copy) and 'not a Peace Out copy' in restore(b'{}')
 # calendar files, with the clock held at Mon 4 Jan 2027 09:00 in India
 p=open_page(here);p.clock.set_fixed_time('2027-01-04T03:30:00Z')
 def ics(*events,head=''):return 'BEGIN:VCALENDAR\r\n'+head+''.join('BEGIN:VEVENT\r\n'+'\r\n'.join(e)+'\r\nEND:VEVENT\r\n' for e in events)+'END:VCALENDAR'
 def read(*e,**k):
  r=p.evaluate('t=>{const r=readCalendar(t);return {skipped:r.skipped,found:r.found.map(m=>({...m,at:new Date(m.start).toISOString().slice(0,16),mins:(m.end-m.start)/6e4}))}}',ics(*e,**k));return r
 at=lambda r:[m['at'] for m in r['found']]
 r=read(['SUMMARY;LANGUAGE=en-us:Outlook\\, one','DTSTART;TZID=India Standard Time:20270110T100000','DTEND;TZID=India Standard Time:20270110T104500'])
 assert at(r)==['2027-01-10T04:30'] and r['found'][0]['name']=='Outlook, one' and r['found'][0]['mins']==45,r
 weekly=['UID:w','SUMMARY:Weekly','DTSTART;TZID=America/New_York:20261207T090000','DTEND;TZID=America/New_York:20261207T093000','RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270121T000000Z','EXDATE;TZID=America/New_York:20270106T090000']
 moved=['UID:w','SUMMARY:Weekly moved','RECURRENCE-ID;TZID=America/New_York:20270111T090000','DTSTART;TZID=America/New_York:20270111T110000','DTEND;TZID=America/New_York:20270111T113000']
 assert at(read(weekly,moved))==['2027-01-04T14:00','2027-01-13T14:00','2027-01-18T14:00','2027-01-20T14:00','2027-01-11T16:00'],at(read(weekly,moved))
 assert at(read(['DTSTART:20261221T100000Z','RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3']))==['2027-01-04T10:00','2027-01-18T10:00']
 assert at(read(['DTSTART:20261013T100000Z','DURATION:PT1H','RRULE:FREQ=MONTHLY;BYDAY=2TU']))==['2027-01-12T10:00']
 assert at(read(['DTSTART:20261231T100000Z','RRULE:FREQ=MONTHLY']))==['2027-01-31T10:00']
 # clocks change in New York on 14 March 2027: 9:00 stays 9:00 there
 p.clock.set_fixed_time('2027-03-10T00:00:00Z')
 assert at(read(['DTSTART;TZID=America/New_York:20270310T090000','RRULE:FREQ=WEEKLY;COUNT=2']))==['2027-03-10T14:00','2027-03-17T13:00']
 p.clock.set_fixed_time('2027-01-04T03:30:00Z')
 fixed='BEGIN:VTIMEZONE\r\nTZID:My Zone\r\nBEGIN:STANDARD\r\nTZOFFSETTO:+0530\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\n'
 assert at(read(['DTSTART;TZID=My Zone:20270110T100000'],head=fixed))==['2027-01-10T04:30']
 r=read(['DTSTART;TZID=Nowhere:20270110T100000'],['DTSTART;VALUE=DATE:20270110'],['DTSTART:20270110T100000Z','STATUS:CANCELLED'],['DTSTART:20270110T100000Z','RRULE:FREQ=YEARLY'])
 assert r=={'skipped':4,'found':[]},r
 # Google Calendar on the web, with Google played by this test
 page_html=re.sub(r"const webClientId='[^']*'","const webClientId='1-test.apps.googleusercontent.com'",HTML)
 seen={'pass':0,'auth':set()}
 GSI="""window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>!window.refuse,revoke:()=>{window.revoked=true},initTokenClient:o=>({requestAccessToken:a=>{(window.asks||=[]).push([o.scope,o.login_hint,a.prompt]);setTimeout(()=>window.closed_?o.error_callback({type:'popup_closed'}):o.callback({access_token:window.pick||'T',expires_in:3599}),20)}})}}}"""
 cancelled=[];began=D.datetime.now(D.timezone.utc).replace(microsecond=0,second=0);moved=[0]
 def google(c):
  def events(route):
   seen['auth'].add(route.request.headers.get('authorization'))
   t=lambda m:(began+D.timedelta(minutes=m)).isoformat()
   ev=lambda i,m,**k:{'id':i,'iCalUID':i,'summary':i,'start':{'dateTime':t(m)},'end':{'dateTime':t(m+30)},**k}
   rows=[ev('Lena call',30+moved[0],hangoutLink='https://meet.google.com/abc',attendees=[{'self':True,'email':'me@x.com'},{'email':'LENA@x.com','displayName':'Lena'}]),ev('Declined',60,attendees=[{'self':True,'responseStatus':'declined'}]),ev('Focus',90,eventType='focusTime'),{'id':'day','start':{'date':'2027-01-01'}},ev('Zoom in text',120,description='Join <a href="https://us02.zoom.us/j/12">here</a>.')]
   if route.request.headers.get('authorization')=='Bearer W':
    if 'work down' in cancelled:return route.fulfill(status=500,headers={'access-control-allow-origin':'*'})
    rows=[ev('Lena call',30,attendees=[{'self':True,'email':'me@work.com'},{'email':'me@x.com'},{'email':'lena@x.com','displayName':'Lena'}]),ev('Work review',200)]
   route.fulfill(json={'items':[r for r in rows if r['id'] not in cancelled]},headers={'access-control-allow-origin':'*'})
  c.route('https://peaceout.test/**',lambda r:r.fulfill(body=page_html,content_type='text/html') if r.request.url.endswith('.test/') else r.fulfill(status=404))
  c.route('https://accounts.google.com/gsi/client',lambda r:r.fulfill(body=GSI,content_type='text/javascript'))
  c.route('https://www.googleapis.com/calendar/v3/users/me/calendarList**',lambda r:r.fulfill(json={'items':[{'id':'me@work.com','summary':'Work','primary':True,'accessRole':'owner','selected':True}] if r.request.headers.get('authorization')=='Bearer W' else [{'id':'me@x.com','summary':'Me','primary':True,'accessRole':'owner','selected':True},{'id':'en#holiday@g','summary':'Holidays','accessRole':'reader','selected':True}]},headers={'access-control-allow-origin':'*'}))
  c.route('https://www.googleapis.com/calendar/v3/calendars/**',events)
 p=open_page('https://peaceout.test/',setup=google)
 assert not p.evaluate("!!window.google"),'Google loads only when asked'
 p.evaluate("window.closed_=true");p.click('text=Connect Google Calendar');p.wait_for_selector('text=Google window closed')
 p.evaluate("window.closed_=false;window.refuse=true");p.click('text=Connect Google Calendar');p.wait_for_selector('text=Tick both calendar boxes')
 assert p.evaluate('googleAccounts()')==[]
 p.evaluate("window.refuse=false");p.click('text=Connect Google Calendar');p.wait_for_selector('text=Join Google Meet')
 p.wait_for_selector('#calendars input');assert p.locator('#calendars input:checked').count()==1 and p.locator('#calendars input').count()==2
 text=p.inner_text('#page');assert 'With Lena' in text and 'Zoom in text' in text and 'Declined' not in text and 'Focus' not in text,text
 assert p.evaluate("db[0].people[0].id")=='lena@x.com' and seen['auth']=={'Bearer T'}
 assert 'Bearer' not in p.evaluate('JSON.stringify(localStorage)') and '"T"' not in p.evaluate('JSON.stringify(localStorage)')
 assert p.evaluate('document.documentElement.scrollWidth')<=390
 p.screenshot(path='web-google.png',full_page=True)
 # back tomorrow: meetings are still here, one tap brings changes
 cancelled.append('Zoom in text');p.reload();assert 'Lena call' in p.inner_text('#page') and 'Tap Sync now' in p.inner_text('#sync')
 p.click('text=Sync now');p.wait_for_function("!db.some(e=>e.name==='Zoom in text')");assert p.evaluate('asks.at(-1).slice(1)')==['me@x.com','']
 # a second account joins the first: one list, shared meetings once, own addresses are not guests
 names=lambda:p.evaluate("db.filter(e=>!e.done).map(e=>e.name).sort()")
 p.evaluate("document.querySelector('#calendars').closest('details').open=true;window.pick='W'");p.click('text=Add another account')
 p.wait_for_function("db.some(e=>e.name==='Work review')");assert names()==['Lena call','Work review'],names()
 lena=p.evaluate("db.find(e=>e.name==='Lena call')");assert lena['from']==['me@x.com','me@work.com'] and [x['id'] for x in lena['people']]==['lena@x.com'],lena
 p.wait_for_function("document.querySelectorAll('#calendars section').length===2&&document.querySelectorAll('#calendars input').length===3")
 assert p.evaluate('document.documentElement.scrollWidth')<=390;p.screenshot(path='web-two.png',full_page=True)
 # trouble in one account keeps its meetings and still updates the other
 cancelled+=['work down','Lena call'];p.evaluate('refresh()');p.wait_for_function("syncText.startsWith('me@work.com: ')");assert names()==['Work review'],names()
 cancelled.remove('work down');p.evaluate('refresh()');p.wait_for_function("!db.some(e=>e.name==='Lena call')");cancelled.remove('Lena call')
 # after a reload each account takes one tap, and nothing disappears while waiting
 p.evaluate('refresh()');p.wait_for_function('db.length===2');p.reload();assert names()==['Lena call','Work review']
 p.click('text=Sync now');p.wait_for_function("syncText==='Got it. Tap Sync now for me@work.com.'");assert names()==['Lena call','Work review'],names()
 # a shared meeting that moves shows once, at its new time, before the second account is synced
 moved[0]=15;p.evaluate('refresh()');p.wait_for_function("db.filter(e=>e.name==='Lena call').length===1&&db.find(e=>e.name==='Lena call').start==="+str(int(began.timestamp()*1000)+45*60000));assert names()==['Lena call','Work review'],names();moved[0]=0;p.evaluate('refresh()')
 p.click('text=Sync now');p.wait_for_function("syncText.startsWith('That was me@x.com')")
 p.evaluate("window.pick='W'");p.click('text=Sync now');p.wait_for_function("syncText.startsWith('Last checked')");assert p.evaluate('asks.length')==3
 p.on('dialog',lambda d:d.accept());p.evaluate("document.querySelector('#calendars').closest('details').open=true")
 p.locator('#calendars section',has_text='me@work.com').get_by_text('Disconnect').click();p.wait_for_function("!db.some(e=>e.name==='Work review')")
 assert names()==['Lena call'] and p.evaluate('googleAccounts().map(a=>a.email)')==['me@x.com']
 # a browser that connected before this version keeps working
 p.evaluate("localStorage.setItem('peaceout.google.v1',JSON.stringify(googleAccounts()[0]));db.forEach(e=>delete e.from);save()");p.reload()
 assert p.evaluate('googleAccounts().length')==1 and names()==['Lena call'];p.click('text=Sync now');p.wait_for_function("db[0].from?.[0]==='me@x.com'")
 p.evaluate("document.querySelector('#calendars').closest('details').open=true");p.click('text=Disconnect')
 p.wait_for_function("db.length===0&&window.revoked&&!localStorage.getItem('peaceout.google.v1')")
 # one vibe a day: same all day, new tomorrow, gone when a meeting is near, and no unfilled words anywhere
 p=open_page(here);first=p.inner_text('#vibe');p.reload();assert p.inner_text('#vibe')==first and p.evaluate("affirmations.some(a=>document.querySelector('#vibe').innerText.includes(a))")
 p.clock.set_fixed_time(D.datetime.now()+D.timedelta(days=1));p.evaluate("render()");assert p.inner_text('#vibe')!=first
 p=open_page(here)
 for step in ["go('Arrange')","go('Herbarium')","go('Herbarium');mode('person')","go('Today');editing=true;render()","db.push({name:'Near',start:Date.now()+6e5,end:Date.now()+12e5,place:'Room 1',people:[{id:'name:mina',label:'Mina'}],url:'https://zoom.us/j/1'});save();go('Today')","db[0].end=Date.now()-1;db[0].start-=9e6;save();go('Today')","finish(true)","go('Herbarium');mode('person');historyFor('name:mina')","peaceSettings()"]:
  p.evaluate('()=>{'+step+'}');page=p.inner_text('body');assert 'undefined' not in page and not re.search(r'\{\w+\}',page),(step,page)
  assert not p.locator('#vibe').count()
 # without a client ID there is no dead button
 assert open_page(here).locator('text=Connect Google Calendar').count()==0
 assert not errors,errors
 print('PASS: film skip, old calls, drafts, nine stems, copies, calendar files, Google on the web')
 b.close()
