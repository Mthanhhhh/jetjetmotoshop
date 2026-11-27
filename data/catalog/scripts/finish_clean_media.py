import json,concurrent.futures,urllib.parse
import crawl as c
import official_model_photos
from PIL import Image,ImageDraw,ImageFont
D=c.OUT
def read(name):return json.loads((D/name).read_text(encoding='utf-8'))
def save(name,value):(D/name).write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
def download(j):
 local=c.save_image(j['imageUrl'],j['sku'],'clean-final-manufacturer')
 return {**j,'localPath':local}
if __name__=='__main__':
 jobs=read('clean-vinfast-final-urls.json')
 with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:rows=list(pool.map(download,jobs))
 # Exact Vietnam Jupiter FI manufacturer photos, not Indonesian Jupiter Z1.
 page='https://yamaha-motor.com.vn/tin-tuc/jupiter-fi-thay-ao-moi-voi-sac-mau-bac-den-day-cuon-hut/'
 html=c.soup(page)
 for img in html.select('img'):
  u=img.get('data-src')or img.get('src')or'';alt=img.get('alt')or''
  if 'jupiter' in (u+' '+alt).lower() and '/uploads/'in u:
   local=c.save_image(u,'CAT-MLM-285','clean-final-manufacturer')
   if local:rows.append({'sku':'CAT-MLM-285','page':page,'label':alt,'imageUrl':u,'localPath':local})
 save('clean-final-downloaded.json',rows)
 save('clean-final-manufacturer-image-manifest.json',c.image_report)
 review=[x for x in rows if x['localPath']]
 for pool in read('clean-final-maker-pools.json')+read('clean-official-model-pools.json'):
  if pool['sku'] not in ['CAT-MLM-10743','CAT-MLM-7531','CAT-MLM-7526','CAT-MLM-3480','CAT-MLM-1482']:continue
  review.extend({**x,'sku':pool['sku'],'label':pool['name']}for x in pool['photos'])
 font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',14)
 for start in range(0,len(review),32):
  group=review[start:start+32];canvas=Image.new('RGB',(1600,250*((len(group)+3)//4)),'#eee');d=ImageDraw.Draw(canvas)
  for index,r in enumerate(group):
   im=Image.open(c.ASSETS/r['localPath'].removeprefix('/catalog/')).convert('RGBA');base=Image.new('RGBA',im.size,'white');base.alpha_composite(im);im=base.convert('RGB');im.thumbnail((390,205));x=index%4*400;y=index//4*250;canvas.paste(im,(x,y));d.text((x,y+207),str(start+index)+' '+r['sku'],font=font,fill='black');d.text((x,y+226),r['label'][:43],font=font,fill='black')
  canvas.save(c.ROOT/'.runtime'/f'clean-final-factory-{start}.jpg')
 save('clean-final-factory-review.json',review)
 print('Downloaded',len(rows),'review',len(review),flush=True)
