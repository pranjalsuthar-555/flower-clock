from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser=w.chromium.launch()
    ctx=browser.new_context()
    ctx.add_init_script("""window.calls=[]
    window.__TAURI_INTERNALS__={invoke:async (cmd,args)=>{
        calls.push([cmd,args])
        if(cmd==='ready')return false
        if(cmd==='get_accounts')return [{email:'test@example.org'}]
        if(cmd==='list_calendars')return [{id:'main',name:'Studio',selected:true}]
        if(cmd==='calendar_snapshot')return window.fixture||[]
    }}""")
    url=Path('Kenzan.html').resolve().as_uri()
    page=ctx.new_page()
    page.set_default_timeout(3000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.add_init_script("localStorage.setItem('peaceout.intro.v2','seen')")
    page.goto(url)
    def click(s):page.get_by_text(s,exact=True).first.click()
    click('Skip tour')
    click('Google Calendar')
    page.locator('input[type=checkbox]').wait_for()
    page.evaluate("""window.fixture=[{gid:'A',start:Date.now()+300000,end:Date.now()+600000,name:'Cover',url:'https://meet.google.com/test'}]""")
    click('Save calendars')
    page.get_by_text('Join Google Meet',exact=True).wait_for()
    page.evaluate('refresh()')
    assert page.evaluate('db.length')==1
    bud=ctx.new_page()
    bud.on('pageerror',lambda err:errors.append(str(err)))
    bud.goto(url+'#bud')
    bud.wait_for_function("calls.some(([k,v])=>k==='show_bud'&&v.visible)",timeout=3000)
    bud.click('#label')
    assert bud.evaluate("calls.some(([k])=>k==='show_book')")
    page.evaluate('active.start=Date.now()-5000;render()')
    click('End meeting')
    page.fill('textarea','Keep the blue')
    page.evaluate('refresh()')
    assert page.input_value('textarea')=='Keep the blue'
    click('Press flower')
    click('Back to today')
    page.evaluate("fixture=[];refresh()")
    assert page.evaluate("db[0].note")=='Keep the blue'
    page.evaluate("""fixture=[{gid:'B',name:'Cover',start:Date.now()+120000,end:Date.now()+180000}];refresh()""")
    assert 'Keep the blue' in page.inner_text('body')
    page.evaluate("fixture=[];refresh()")
    assert page.evaluate('db.length')==1
    assert not errors,errors
    print('PASS: simulated desktop sync, cancellation, reminder, draft, recall')
    browser.close()