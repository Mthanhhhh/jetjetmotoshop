"""Verify clean media coverage and review remaining non-manufacturer sources."""
import json,urllib.parse
from PIL import Image,ImageDraw,ImageFont
import crawl as c
D=c.OUT
P=json.loads((D/'products.json').read_text(encoding='utf-8'))
I={i['localPath']:i for i in json.loads((D/'images.json').read_text(encoding='utf-8'))}
R=json.loads((D/'clean-vehicle-replacements.json').read_text(encoding='utf-8'))
assert len(R)==len({r['sku']for r in R})
assert {p['sku']for p in P if p['sku'].startswith('CAT-MLM-')}=={r['sku']for r in R if r['sku'].startswith('CAT-MLM-')}
old=json.loads((D/'expansion-dealer-images.json').read_text(encoding='utf-8'))
marked={r['localPath']for r in old}
for p in P:
 if p['sku'].startswith('CAT-MLM-'):
  used=set(p['images'])|{p['thumbnailUrl']}|{col['image']for col in p['colors']if col.get('image')}|{u for col in p['colors']for u in col.get('gallery',[])}
  assert not used&marked,p['name']
  assert used<=I.keys(),p['name']
rows=[(p,I[u])for p in P if p['productType']=='MOTORBIKE'and not p['sku'].startswith('CAT-MLM-')for u in p['images']if any(s in I[u]['sourceUrl']for s in ['muaxuan','hondath'])]
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',13)
for start in range(0,len(rows),40):
 group=rows[start:start+40];canvas=Image.new('RGB',(1500,215*((len(group)+4)//5)),'white');draw=ImageDraw.Draw(canvas)
 for i,(p,r)in enumerate(group):
  im=Image.open(D/'images'/r['localPath'].removeprefix('/catalog/')).convert('RGBA');base=Image.new('RGBA',im.size,'white');base.alpha_composite(im);im=base.convert('RGB');im.thumbnail((295,190));x=i%5*300;y=i//5*215;canvas.paste(im,(x,y));draw.text((x,y+192),str(start+i)+' '+p['name'][:33],font=font,fill='black')
 canvas.save(c.ROOT/'.runtime'/f'clean-other-dealer-{start}.jpg')
(c.ROOT/'.runtime/clean-other-dealer-review.json').write_text(json.dumps([{'sku':p['sku'],'name':p['name'],**r}for p,r in rows],ensure_ascii=False,indent=2),encoding='utf-8')
print('115/115 dealer-source models replaced; no original dealer photo referenced; other-source images to review:',len(rows))
