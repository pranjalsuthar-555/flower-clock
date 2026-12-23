"""Assemble the public static web release. Only intended public assets are copied."""
from pathlib import Path
from hashlib import sha256
from base64 import b64encode
import json, shutil

base=Path(__file__).resolve().parent
dist=base/'kenzan-site'/'dist'
out=base/'peace-out-release'
out.mkdir(exist_ok=True)
files=['index.html','flower-192.png','flower-512.png','flower-180.png','manifest.webmanifest','sw.js','intro.mp4','og.png']
for name in files:
    shutil.copyfile(dist/name,out/name)
installer=base/'windows'/'Peace-Out-Setup.exe'
if not installer.is_file():
    raise FileNotFoundError(installer)
asset=out/'Peace-Out-Setup.exe'
shutil.copyfile(installer,asset)
checksum=sha256(asset.read_bytes()).hexdigest()
size=f'{asset.stat().st_size/1048576:.1f} MB'
p=out/'index.html'
s=p.read_text(encoding='utf8').replace('<footer>Free to keep.','<footer><a class="btn" href="./download.html">Get Peace Out for Windows</a><br><a href="./privacy.html">Privacy</a> / Free to keep.',1)
# The first screen says what the calendar is for and links to Privacy, as Google asks of a home page.
line='what you promised last time.</p><div class="row"><button id="intro-start"'
assert s.count(line)==1,'the first screen changed'
s=s.replace(line,line.replace('</p>','</p><p><small>Add meetings yourself or connect Google Calendar, read-only. <a href="./privacy.html">Privacy</a></small></p>'),1)
p.write_text(s,encoding='utf8')
# Preserve service-worker update behavior with a unique cache for this final web release.
p=out/'sw.js'
s=p.read_text(encoding='utf8')
s=s.replace(s.splitlines()[0],f"const cache='kenzan-{sha256((out/'index.html').read_bytes()).hexdigest()[:12]}'")
p.write_text(s,encoding='utf8')
# Let Vercel serve static files directly without a framework build.
(out/'vercel.json').write_text(json.dumps({"framework":None,"cleanUrls":True,"headers":[{"source":"/Peace-Out-Setup.exe","headers":[{"key":"Content-Disposition","value":"attachment; filename=Peace-Out-Setup.exe"}]}]},indent=2),encoding='utf8')
font=lambda f:'data:font/woff2;base64,'+b64encode((base.parent/'fonts'/f).read_bytes()).decode()
client=base/'web-client-id.txt'
web_google=client.is_file() and bool(client.read_text(encoding='utf8').strip())
style="""<style>
@font-face{font-family:Book;src:url(BOOK)}@font-face{font-family:Title;src:url(TITLE)}
:root{--ink:#1b2140;--sky:#2b59c3;--pink:#f4b6c8;--paper:#f6f1e7}*{box-sizing:border-box}
body{margin:0;font:18px/1.45 Book;color:var(--ink);background-color:var(--sky);background-image:linear-gradient(#ffffff14 1px,transparent 1px),linear-gradient(90deg,#ffffff14 1px,transparent 1px);background-size:12px 12px}
main{max-width:700px;margin:5vh auto 20px;padding:12px;background:var(--pink);border:2px solid var(--ink);border-radius:20px;box-shadow:5px 6px var(--ink);width:92%}
article{background:var(--paper);border:2px solid var(--ink);border-radius:10px;padding:26px;overflow-wrap:anywhere}
h1,h2,.button,summary{font-family:Title;font-weight:normal}h1{font-size:46px;line-height:1;margin:8px 0 12px;letter-spacing:-2px;color:var(--sky)}h2{font-size:26px;line-height:1.1;margin:30px 0 8px}p{margin:8px 0}li{margin:6px 0}a{color:var(--sky)}
.button{display:inline-block;margin:16px 0 4px;padding:12px 17px;background:var(--sky);color:white;text-decoration:none;font-size:20px;border:2px solid var(--ink);border-radius:6px;box-shadow:2px 2px var(--ink)}.button:hover{background:var(--pink);color:var(--ink)}
.hero{display:flex;gap:18px;align-items:center;margin-top:14px}.hero img{width:96px;height:96px;image-rendering:pixelated;border:2px solid var(--ink);border-radius:10px}aside{border-left:5px solid var(--pink);padding-left:12px;margin:14px 0}small{font-size:15px}code{font:16px Book;background:white;padding:2px 5px;border-radius:3px}summary{cursor:pointer;color:var(--sky);font-size:20px;margin-top:22px}footer{text-align:center;margin:20px;color:white;font-size:15px}footer a{color:white}
@media(max-width:420px){article{padding:18px 14px}.hero img{width:70px;height:70px}h1{font-size:36px}}
</style>""".replace('BOOK',font('limkin/TMT-LimkinPixel-Medium.woff2')).replace('TITLE',font('monobiletik/Mono_Biletik-Regular_1_0.woff2'))
def page(title,about,body):
    return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title><meta name="description" content="{about}"><meta property="og:title" content="{title}"><meta property="og:description" content="{about}"><meta property="og:image" content="https://peaceout.pranjalsuthar.com/og.png"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="./flower-192.png">{style}
<main><article><a href="./">Back to the web app</a>{body}</article></main><footer>Made in India by <a href="https://www.linkedin.com/in/sutharpranjal/" target="_blank" rel="noopener">Pranjal Suthar</a> / <a href="./privacy.html">Privacy</a></footer></html>"""

mac="On a Mac or phone? The <a href='./'>web edition</a> works in your browser"+(" and connects to Google Calendar." if web_google else ".")
(out/'download.html').write_text(page('Peace Out for Windows','A free Windows companion. A flower blooms above your taskbar before each meeting.',f"""
<div class="hero"><img src="flower-192.png" alt="Pixel water lily"><div><h1>peace out.</h1><p>For Windows. Free. Early beta.</p></div></div>
<a class="button" href="./Peace-Out-Setup.exe" download>Download for Windows</a><br><small>Version 0.1.1 / {size} / Windows 10 or 11, 64-bit</small>
<p>{mac}</p>
<aside><b>Windows will probably warn you.</b> This beta is not signed yet, so you may see "Windows protected your PC". If you trust it, choose More info, then Run anyway. If you would rather not, use the web edition.</aside>
<h2>Your first flower</h2><ol><li>Install and open Peace Out. A short film and a practice call show you around.</li><li>Add a meeting that starts in about ten minutes. The bud appears above the clock, bottom right.</li><li>Close the notebook and it waits in the tray. Double-click the flower icon to open it again.</li><li>Want it there every morning? Settings, then Start with Windows.</li></ol>
<details><summary>Connect Google Calendar (a bit technical, for now)</summary><p>Adding meetings yourself and importing calendar files work right away. Automatic sync on Windows still needs your own Google key file:</p>
<ol><li>Follow Google's <a href="https://developers.google.com/workspace/calendar/api/quickstart/python" target="_blank" rel="noopener">desktop setup guide</a> to create a project, turn on the Calendar API and set up the consent screen.</li><li>Create a Desktop app client, add yourself as a test user, and download its JSON file.</li><li>Save it as <code>google_client.json</code> in the folder <code>%APPDATA%\\FlowerClock</code>. Keep it private.</li><li>In Peace Out, open Google Calendar and choose Connect Google. Access is read-only.</li></ol></details>
<details><summary>Check your download</summary><p>SHA-256: <code>{checksum}</code></p><p><small>Compare it with <code>Get-FileHash .\\Peace-Out-Setup.exe</code> in PowerShell.</small></p></details>
<h2>Something off?</h2><p>Tell me: <a href="mailto:work@pranjalsuthar.com">work@pranjalsuthar.com</a></p>"""),encoding='utf8')

(out/'privacy.html').write_text(page('Privacy | Peace Out','What Peace Out keeps, where it keeps it, and how to remove it.',"""
<h1>Privacy</h1><p>Short version: your meetings and notes stay with you. I never see them.</p><p><small>Last updated 23 December 2026. Peace Out is made by Pranjal Suthar.</small></p>
<h2>What it keeps</h2><p>Meeting names, times, links, places, guests' names and emails, your notes, flower arrangements and settings. In the web edition they are saved in your browser. In the Windows app they are saved on your PC. There is no Peace Out account and no Peace Out database. No analytics, ads, recording or AI.</p>
<p>Anyone who can use your browser profile or PC account may be able to read your notes. A copy you save from Settings holds them too, so keep it private.</p>
<h2>Google Calendar</h2><p>Connecting is optional and read-only. You can connect more than one Google account. For each one, Peace Out asks to see your list of calendars and the events on the ones you choose. It uses them only to show your meetings, bloom before them, and bring back your notes for the same people.</p>
<ul><li><b>Web:</b> events travel straight from Google to your browser. The access pass lasts about an hour, stays in memory and is gone when you close the page.</li><li><b>Windows:</b> events travel straight from Google to your PC. Your sign-in is kept in Windows Credential Manager.</li><li>Calendar data is never sent to me, sold, used for ads, used to train AI or shared with anyone.</li></ul>
<p>Peace Out's use and transfer of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
<h2>Who else is involved</h2><p>Vercel hosts this website and, like any host, handles ordinary request details such as IP addresses. Google's sign-in script loads only when you open or use the calendar connection. Meeting links open on their own services.</p>
<h2>Remove everything</h2><ul><li><b>Google:</b> choose Disconnect in Peace Out, or remove it in your <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">Google account</a>.</li><li><b>One meeting:</b> choose Delete in the Herbarium.</li><li><b>Everything on the web:</b> clear this site's data in your browser.</li><li><b>Everything on Windows:</b> disconnect Google first, uninstall and choose to delete app data, then delete the folder <code>%APPDATA%\\FlowerClock</code> and any copies you saved.</li></ul>
<h2>Questions</h2><p><a href="mailto:work@pranjalsuthar.com">work@pranjalsuthar.com</a></p>"""),encoding='utf8')
print(f'Prepared {out}: installer {size}, SHA256 {checksum}, web Google sign-in {"on" if web_google else "off (no web-client-id.txt yet)"}')
