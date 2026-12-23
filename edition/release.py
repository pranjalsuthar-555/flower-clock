from pathlib import Path
import json,shutil,hashlib
from PIL import Image
import build
web=Path('kenzan-site/dist')
web.mkdir(exist_ok=True,parents=True)
art=Image.open('../src/assets/flowers/lily-6-120x6.png').convert('RGBA')
for size in [180,192,512]:
 icon=Image.new('RGB',(size,size),'#2B59C3')
 n=int(size*.78)
 sprite=art.resize((n,n),Image.Resampling.NEAREST)
 icon.paste(sprite,((size-n)//2,(size-n)//2),sprite)
 icon.save(web/f'flower-{size}.png')
html=Path('Kenzan.html').read_text(encoding='utf8')
# On the web the film is its own file, so the page itself opens quickly.
film=build.uri('intro-user-cut.mp4','video/mp4')
assert html.count(film)==1
html=html.replace(film,'./intro.mp4')
shutil.copyfile('intro-user-cut.mp4',web/'intro.mp4')
shutil.copyfile('og.png',web/'og.png')
(web/'index.html').write_text(html.replace('<title>', '<link rel="manifest" href="./manifest.webmanifest"><link rel="icon" href="./flower-192.png"><title>'),encoding='utf8')
(web/'manifest.webmanifest').write_text(json.dumps(dict(name='Peace Out',short_name='Peace Out',start_url='./',scope='./',display='standalone',background_color='#2B59C3',theme_color='#2B59C3',icons=[dict(src=f'./flower-{n}.png',sizes=f'{n}x{n}',type='image/png') for n in [192,512]])))
(web/'sw.js').write_text("""const cache='kenzan-"""+hashlib.sha256(html.encode()).hexdigest()[:12]+"""'
const files=['./','./index.html','./flower-180.png','./flower-192.png','./flower-512.png','./manifest.webmanifest']
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kenzan-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET'&&files.some(f=>new URL(f,self.registration.scope).href===e.request.url))e.respondWith(caches.open(cache).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}
""")