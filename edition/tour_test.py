from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch()
 for width in [375,930]:
  p=b.new_page(viewport={'width':width,'height':780},reduced_motion='reduce' if width==375 else 'no-preference')
  p.set_default_timeout(2500)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.add_init_script("localStorage.setItem('peaceout.intro.v2','seen')")
  p.goto(Path('Kenzan.html').resolve().as_uri())
  p.wait_for_selector('#guide')
  for _ in range(2):p.click('#forward')
  p.fill('#practice','Keep the ink blue')
  p.click('#forward')
  p.locator('#guide canvas').click()
  p.keyboard.press('ArrowRight')
  p.click('#forward')
  assert 'Keep the ink blue' in p.inner_text('#guide')
  p.click('#prev')
  p.click('#forward')
  p.click('#forward')
  assert p.evaluate('db.length')==0
  p.get_by_text('How it works').click()
  p.keyboard.press('Escape')
  p.wait_for_selector('#guide',state='detached')
  assert not errors,errors
  print(width,'PASS')
 b.close()