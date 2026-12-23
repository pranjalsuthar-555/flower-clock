from pathlib import Path
from base64 import b64encode
import json,os
os.chdir(Path(__file__).parent)
def uri(f,t):
 return 'data:'+t+';base64,'+b64encode(Path(f).read_bytes()).decode()
s=Path('source.html').read_text(encoding='utf-8-sig')
for key,f in [('book','limkin/TMT-LimkinPixel-Medium'),('title','monobiletik/Mono_Biletik-Regular_1_0')]:
 s=s.replace('@'+key+'@',uri('../fonts/'+f+'.woff2','font/woff2'))
s=s.replace('@flowers@',json.dumps([uri('../src/assets/flowers/lily-%d-120x3.png'%n,'image/png') for n in range(1,7)]))
s=s.replace('@introVideo@',uri('intro-user-cut.mp4','video/mp4')).replace('@introPoster@',uri('intro-user-poster.jpg','image/jpeg'))
s=s.replace('@app@',Path('people.js').read_text(encoding='utf8')+'\n'+Path('phone.js').read_text(encoding='utf8')+'\n'+Path('affirmations.js').read_text(encoding='utf8')+'\n'+Path('peace.js').read_text(encoding='utf8')+'\n'+Path('garden.js').read_text(encoding='utf-8-sig')+'\n'+Path('tour.js').read_text(encoding='utf8'))
s+='\n<!--'+Path('../fonts/limkin/license.txt').read_text(encoding='utf8',errors='replace').replace('--','—')+'-->'
Path('Kenzan.html').write_text(s,encoding='utf8')
Path('Peace-Out.html').write_text(s,encoding='utf8')
