from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as w:
 b=w.chromium.launch()
 p=b.new_page(viewport={'width':375,'height':812},is_mobile=True,has_touch=True)
 p.set_default_timeout(3500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('peaceout.intro.v2','seen')")
 p.goto(Path('Kenzan.html').resolve().as_uri())
 def click(s):p.get_by_text(s,exact=True).first.click()
 click('Skip tour')
 def meeting(title,who):
  click('+ Add meeting')
  p.fill('[name=name]',title)
  if who:p.fill('#people',who)
  else:p.select_option('#known','mina@example.com')
  click('Save meeting')
 def finish(note):
  p.evaluate('active.start=Date.now()-5000;render()')
  click('End meeting')
  p.fill('#note',note)
  click('Press flower')
  click('Back to today')
 def body():return p.inner_text('body')
 meeting('Cover','Mina <Mina@example.com>')
 finish('Bring pink print')
 meeting('Budget',None)
 assert 'Bring pink print' in body()
 finish('Private fee')
 meeting('Budget','mina@example.com, sam@example.com')
 assert 'Private fee' not in body()
 finish('Group update')
 meeting('Proof','sam@example.com, mina@example.com')
 assert 'Group update' in body() and 'Private fee' not in body()
 finish('Print on Friday')
 meeting('New project',None)
 assert 'Private fee' in body() and 'Print on Friday' not in body()
 p.reload()
 click('Our conversations')
 assert p.locator('.petal').count()==4
 p.locator('.petal').last.click()
 assert 'Bring pink print' in body()
 assert p.evaluate('document.documentElement.scrollWidth')<=375
 p.screenshot(path='person.png',full_page=True)
 click('By person')
 assert p.locator('.person').count()==2
 click('By day')
 assert p.locator('.entry').count()==4
 assert p.evaluate("""!prior({name:'Budget',start:Date.now()+100000,people:guests('other@example.com')})&&!prior({name:'Budget',start:Date.now()+100000,people:guests('mina@example.com'),incomplete:true})&&!prior({name:'Budget',start:Date.now()+100000})""")
 assert not errors,errors
 print('PASS: person, group isolation, incomplete guests, reload, archive')
 b.close()