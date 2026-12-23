"""Redraws the README pictures from the real app. Run after edition/build.py. Needs Playwright and Pillow."""
from pathlib import Path
from base64 import b64decode
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright
here=Path(__file__).parent;out=here/'images'
app=(here.parent/'edition'/'Peace-Out.html').resolve().as_uri()
SEEN="localStorage.setItem('peaceout.intro.v2','seen');localStorage.setItem('kenzan.tour.v2','seen')"
DAY="""()=>{const at=(d,h,m=0)=>{const t=new Date();t.setDate(t.getDate()+d);t.setHours(h,m,0,0);return +t},mina={id:'name:mina',label:'Mina'},sam={id:'name:sam',label:'Sam'};db=[];
const add=(name,d,h,note,people)=>db.push({name,start:at(d,h),end:at(d,h,30),done:true,note,people});
add('Book cover review',-1,10,'Send the pink cover on Friday',[mina]);add('Studio catch-up',-1,12,'Ask how the move went',[sam]);add('Launch ideas',-1,15,'',[mina,sam]);add('Portfolio chat',-1,16,'Share the lily sketches',[sam]);
db.push({name:'Launch planning',start:Date.now()+4*6e4,end:Date.now()+34*6e4,people:[mina],url:'https://meet.google.com/abc-defg-hij'});save();go('Today')}"""
with sync_playwright() as w:
    b=w.chromium.launch();p=b.new_page(viewport={'width':760,'height':900},device_scale_factor=1.5);p.add_init_script(SEEN);p.goto(app);p.wait_for_timeout(400)
    # the bloom, frame by frame
    frames=[]
    for stage in range(6):
        data=p.evaluate("n=>{scene(n,null);return c.toDataURL()}",stage)
        frames.append(Image.open(BytesIO(b64decode(data.split(',')[1]))).convert('RGB').resize((960,480),Image.NEAREST))
    frames=[f.quantize(32,dither=Image.Dither.NONE) for f in frames]
    frames[0].save(out/'bloom.gif',save_all=True,append_images=frames[1:],duration=[900,450,450,450,450,2600],loop=0)
    p.evaluate(DAY)
    def shot(name):
        p.wait_for_timeout(700);p.locator('main').screenshot(path=out/(name+'.png'))
        Image.open(out/(name+'.png')).convert('RGB').quantize(64,dither=Image.Dither.NONE).save(out/(name+'.png'),optimize=True)
    # hide what is below the fold of each picture, so the four match
    p.add_style_tag(content='body{padding:0 40px 40px}main{margin-top:24px!important}#page{height:368px;overflow:hidden}')
    shot('remember')
    p.evaluate("db.at(-1).start-=36e5;db.at(-1).end=Date.now()-1e3;save();go('Today');$('note').value='Book the photographer'");shot('note')
    p.evaluate(DAY);p.evaluate("openDay(0)");shot('arrange')
    p.evaluate("go('Herbarium');mode('person');historyFor('name:mina')");shot('herbarium')
    b.close()
for f in sorted(out.iterdir()):print(f.name,Image.open(f).size,f.stat().st_size//1024,'KB')
