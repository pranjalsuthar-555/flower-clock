from pathlib import Path
from base64 import b64encode
import json,os,re
from words import read_words,check_words
os.chdir(Path(__file__).parent)
def uri(f,t):
 return 'data:'+t+';base64,'+b64encode(Path(f).read_bytes()).decode()
s=Path('source.html').read_text(encoding='utf-8-sig')
for key,f in [('book','limkin/TMT-LimkinPixel-Medium'),('title','monobiletik/Mono_Biletik-Regular_1_0')]:
 s=s.replace('@'+key+'@',uri('../fonts/'+f+'.woff2','font/woff2'))
s=s.replace('@flowers@',json.dumps([uri('../src/assets/flowers/lily-%d-120x3.png'%n,'image/png') for n in range(1,7)]))
s=s.replace('@introVideo@',uri('intro-user-cut.mp4','video/mp4')).replace('@introPoster@',uri('intro-user-poster.jpg','image/jpeg'))
words,affirmations=read_words()
parts=['words','people','phone','peace','google_web','ics','garden','tour']
app='\n'.join(Path(p+'.js').read_text(encoding='utf-8-sig') for p in parts)
# The Google client ID for the web edition. Public by design; empty until one is made (see README).
client=Path('web-client-id.txt')
app=app.replace('@webClientId@',client.read_text(encoding='utf8').strip() if client.is_file() else '')
check_words(words,app+s)
s=re.sub(r'\{(\w+)\}(?=[<" ])',lambda m:words.get(m[1],m[0]),s)
app=app.replace('@words@',json.dumps(words,ensure_ascii=False)).replace('@affirmations@',json.dumps(affirmations,ensure_ascii=False))
s=s.replace('@app@',app)
s+='\n<!--'+Path('../fonts/limkin/license.txt').read_text(encoding='utf8',errors='replace').replace('--','—')+'-->'
Path('Kenzan.html').write_text(s,encoding='utf8')
Path('Peace-Out.html').write_text(s,encoding='utf8')
