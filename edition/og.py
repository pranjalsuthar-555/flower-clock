"""Draws the link preview (og.png) from the app's own scene and fonts. Run after build.py; needs Playwright."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
os.chdir(Path(__file__).parent)
with sync_playwright() as w:
 b=w.chromium.launch();p=b.new_page(viewport={'width':1200,'height':630})
 p.add_init_script("localStorage.setItem('peaceout.intro.v2','seen');localStorage.setItem('kenzan.tour.v2','seen')")
 p.goto(Path('Peace-Out.html').resolve().as_uri());p.wait_for_timeout(500)
 p.evaluate("""()=>{scene(5);const art=c.toDataURL()
 document.body.innerHTML='<div style="position:absolute;inset:26px 34px 34px 26px;background:#f4b6c8;border:4px solid #1b2140;border-radius:26px;padding:16px;box-shadow:8px 8px #1b2140;display:flex;gap:14px"><div style="width:400px;background:#f6f1e7;border:4px solid #1b2140;border-radius:12px;padding:30px;display:flex;flex-direction:column;justify-content:center;gap:26px"><span style="font:92px/.85 Title;letter-spacing:-5px;color:#2b59c3">peace<br>out.</span><span style="font:33px/1.25 Book">A flower blooms before your meeting, and brings back what you promised last time.</span></div><div style="flex:1;border:4px solid #1b2140;border-radius:12px;background:url('+art+') center/auto 100%;image-rendering:pixelated"></div></div>'}""")
 p.wait_for_timeout(300);p.screenshot(path='og.png');b.close()
