from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime,timedelta,timezone
with sync_playwright() as w:
 b=w.chromium.launch()
 p=b.new_page(viewport={'width':360,'height':740})
 p.add_init_script("localStorage.setItem('peaceout.intro.v2','seen')")
 p.goto(Path('Kenzan.html').resolve().as_uri())
 p.wait_for_timeout(600)
 p.screenshot(path='practice.png')
 p.click('#leave')
 p.wait_for_selector('#guide',state='detached')
 p.reload()
 assert not p.locator('dialog').count()
 assert p.evaluate('document.documentElement.scrollWidth')<=360
 t=datetime.now(timezone.utc)+timedelta(seconds=5)
 stamp=lambda t:t.strftime('%Y%m%dT%H%M%SZ')
 raw=f'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:{stamp(t)}\nDTEND:{stamp(t+timedelta(seconds=4))}\nSUMMARY:Review\nLOCATION:Room 5\nURL:https://example.zoom.us/j/123\nEND:VEVENT\nEND:VCALENDAR'
 p.on('dialog',lambda d:d.accept())
 p.set_input_files('input[type=file]',{'name':'sample.ics','mimeType':'text/calendar','buffer':raw.encode()})
 p.wait_for_selector('text=Join Zoom',timeout=2500)
 assert 'Room 5' in p.inner_text('body')
 p.wait_for_selector('text=End meeting',timeout=7000)
 p.wait_for_selector('#note',timeout=6000)
 p.click('text=Skip')
 print('PASS: hybrid meeting, timing and note prompt')
 b.close()