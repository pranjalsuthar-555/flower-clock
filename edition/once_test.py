from pathlib import Path
from playwright.sync_api import sync_playwright
from time import monotonic
with sync_playwright() as w:
 b=w.chromium.launch()
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('Peace-Out.html').resolve().as_uri())
 p.wait_for_selector('#intro-start')
 start=monotonic()
 p.click('#intro-start')
 p.wait_for_function("!document.querySelector('#peace-intro video').paused")
 assert p.evaluate("document.querySelector('#peace-intro video').duration")>12
 p.wait_for_function("document.querySelector('#peace-intro video').duration >= 12")
 assert not p.evaluate("document.querySelector('#peace-intro video').loop")
 p.keyboard.press('Escape')
 assert p.locator('#peace-intro').count()==1
 p.click('#intro-mute')
 assert p.evaluate("document.querySelector('#peace-intro video').muted")
 p.click('#intro-mute')
 p.wait_for_selector('#guide',timeout=18000)
 assert monotonic()-start>11.8
 p.click('#leave')
 p.wait_for_selector('#guide',state='detached')
 p.reload()
 assert not p.locator('#peace-intro').count()
 p.get_by_role('button',name='Settings',exact=True).click()
 assert not p.locator('#play-intro').count()
 count=p.evaluate('affirmations.length')
 p.evaluate("localStorage.removeItem(deckKey);deckMemory={remaining:[],last:null}")
 a=p.evaluate('Array.from({length:100},()=>pickAffirmation())')
 p.reload()
 bvals=p.evaluate('Array.from({length:affirmations.length-100},()=>pickAffirmation())')
 assert len(set(a+bvals))==count==232
 assert not errors,errors
 print('PASS: full-length first-open montage, mute, no replay, persistence, 232 unique messages')
 b.close()
