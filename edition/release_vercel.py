"""Assemble the public static web release. Only intended public assets are copied."""
from pathlib import Path
from hashlib import sha256
import json, shutil
from html import escape

base=Path(__file__).resolve().parent
dist=base/'kenzan-site'/'dist'
out=base/'peace-out-release'
out.mkdir(exist_ok=True)
files=['index.html','flower-192.png','flower-512.png','flower-180.png','manifest.webmanifest','sw.js']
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
s=p.read_text(encoding='utf8').replace('<footer>Free to keep.','<footer><a class="btn" href="./download.html">Get Peace Out for Windows</a><br>Free to keep.',1)
p.write_text(s,encoding='utf8')
# Preserve service-worker update behavior with a unique cache for this final web release.
p=out/'sw.js'
s=p.read_text(encoding='utf8')
s=s.replace(s.splitlines()[0],f"const cache='kenzan-{sha256((out/'index.html').read_bytes()).hexdigest()[:12]}'")
p.write_text(s,encoding='utf8')
# Let Vercel serve static files directly without a framework build.
(out/'vercel.json').write_text(json.dumps({"framework":None,"cleanUrls":True,"headers":[{"source":"/Peace-Out-Setup.exe","headers":[{"key":"Content-Disposition","value":"attachment; filename=Peace-Out-Setup.exe"}]}]},indent=2),encoding='utf8')
intro_image=(out/'flower-192.png').name
html=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Download Peace Out for Windows</title>
<style>
:root{{--ink:#1b2140;--sky:#2b59c3;--pink:#f4b6c8;--paper:#f6f1e7}}*{{box-sizing:border-box}}
body{{margin:0;font:16px/1.55 Arial,sans-serif;color:var(--ink);background-color:var(--sky);background-image:linear-gradient(#fff2 1px,transparent 1px),linear-gradient(90deg,#fff2 1px,transparent 1px);background-size:12px 12px}}
main{{max-width:700px;margin:6vh auto;padding:12px;background:var(--pink);border:2px solid var(--ink);border-radius:16px;box-shadow:5px 5px var(--ink);width:92%}}
article{{background:var(--paper);border:2px solid var(--ink);border-radius:8px;padding:26px}}
h1{{font-size:40px;line-height:1;margin:8px 0 15px;letter-spacing:-2px;color:var(--sky)}}h2{{font-size:22px;margin-top:28px}}a{{color:var(--sky)}}.button{{display:inline-block;padding:13px 17px;background:var(--sky);color:white;text-decoration:none;font-weight:bold;border:2px solid var(--ink);border-radius:6px;box-shadow:2px 2px var(--ink)}}
.hero{{display:flex;gap:18px;align-items:center}}.hero img{{width:96px;height:96px;image-rendering:pixelated;border:2px solid var(--ink);border-radius:10px}}.notice{{background:#fce5ed;padding:12px;border-left:4px solid var(--ink)}}small{{font-size:14px}}code{{background:white;padding:3px 5px;border-radius:3px;overflow-wrap:anywhere}}footer{{text-align:center; margin:20px;color:white}}footer a{{color:white}}
@media(max-width:420px){{article{{padding:18px}}.hero img{{width:70px;height:70px}}h1{{font-size:32px}}}}
</style>
<main><article><a href="./">Back to the web app</a><div class="hero"><img src="{intro_image}" alt="Peace Out flower"><div><h1>peace out.</h1><p>Windows desktop beta / Free</p></div></div>
<a class="button" href="./Peace-Out-Setup.exe" download>Download for Windows x64</a><p><small>Version 0.1.0 • {size} • unsigned beta</small></p>
<p class="notice">Windows may show an unknown-publisher warning. The setup is not yet code-signed. Only run software you trust and can verify. You can use the <a href="./">web edition</a> without installing anything.</p>
<h2>Get started</h2><ol><li>Download and open the installer on Windows 10 or 11 (64-bit). It uses Microsoft Edge WebView2, which the installer can obtain if needed.</li><li>Open Peace Out. The opening film and tutorial play on the first visit.</li><li>Add a practice meeting using today’s time and the name of someone you know. The flower appears ten minutes before the next meeting, above the taskbar.</li><li>Closing the notebook keeps it in your system tray. Double-click its icon to open it again. Choose Quit Peace Out from the tray menu to stop reminders.</li></ol>
<h2>Google Calendar (optional)</h2><p>Manual meetings and imported calendar files work immediately. Google sync needs a separate Google OAuth desktop client so this beta can access your chosen calendars read-only.</p>
<ol><li>Follow Google’s <a href="https://developers.google.com/workspace/calendar/api/quickstart/python" target="_blank" rel="noopener">Calendar API desktop setup guide</a> to create a Cloud project, enable Calendar API and configure the OAuth consent screen.</li><li>Create a Desktop app OAuth client and add your account as a test user when the project is in testing mode. Download that client's JSON file.</li><li>On your PC, create the folder <code>%APPDATA%\\FlowerClock</code> if necessary. Save the downloaded client file locally as <code>google_client.json</code> in that folder. Keep it private.</li><li>In Peace Out, open Google Calendar, choose Connect Google, and select your calendar. The app only requests read access to calendar lists and events. No calendar edits are required.</li></ol>
<h2>Your data</h2><p>Meeting notes and affirmation preferences are saved locally on your device. The web preview does not connect directly to Google Calendar. There is no account or payment for the web app.</p>
<h2>Verify your download</h2><small>SHA-256</small><p><code>{checksum}</code></p><p><small>Compare with the result of <code>Get-FileHash -Algorithm SHA256 .\\Peace-Out-Setup.exe</code>.</small></p>
<p>Feedback? <a href="mailto:work@pranjalsuthar.com">work@pranjalsuthar.com</a></p>
</article></main><footer>Made in India by <a href="https://www.linkedin.com/in/sutharpranjal/" target="_blank" rel="noopener">Pranjal Suthar</a></footer></html>'''
(out/'download.html').write_text(html,encoding='utf8')
print(f'Prepared {out}: installer {size}, SHA256 {checksum}')
