import json,sys,re
from PIL import Image,ImageDraw,ImageFont
import crawl as c
rows=[]
pending='--pending'in sys.argv
replaced={x['sku']for x in json.loads((c.OUT/'clean-vehicle-replacements.json').read_text(encoding='utf-8'))}if pending else set()
for f in sorted((c.OUT/'clean-candidates').glob('*.json')):
 p=json.loads(f.read_text(encoding='utf-8'));choices=[]
 for col in p['colors']:
  for a in col['candidates']:
   text=c.slug(a.get('detectedText',''))
   if any(s in text for s in ['phuc-tien-phat','phuctienphat','vhbike','ragnar','paysabuy','laksana','jabodetabek'])or any(s in text.split('-')for s in ['dtp','lh']):continue
   if re.search(r'(?:1800|1900)[ .-]*\d[0-9 .-]{3,10}',a.get('detectedText','')):continue
   choices.append((a,col))
 if p['sku']in replaced:continue
 if not choices:continue
 best,col=max(choices,key=lambda pair:pair[0]['score'])
 rows.append({'sku':p['sku'],'name':p['name'],'referenceColor':col['name'],'referenceCode':col['code'],'oldImage':col['oldImage'],'candidate':best})
start=int(sys.argv[1])if len(sys.argv)>1 else 0;rows=rows[start:start+32]
canvas=Image.new('RGB',(1800,240*((len(rows)+3)//4)),'#eeeeee');draw=ImageDraw.Draw(canvas);font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',14)
for index,row in enumerate(rows):
 x=index%4*450;y=index//4*240
 for j,url in enumerate([row['oldImage'],row['candidate']['localPath']]):
  im=Image.open(c.ASSETS/url.removeprefix('/catalog/')).convert('RGBA');base=Image.new('RGBA',im.size,'white');base.alpha_composite(im);im=base.convert('RGB');im.thumbnail((220,185));canvas.paste(im,(x+j*225,y))
 draw.text((x,y+186),str(start+index)+' '+row['name'][:30],font=font,fill='black');draw.text((x,y+205),row['referenceColor'][:32]+' '+str(row['candidate']['score']),font=font,fill='black');draw.text((x,y+224),row['sku'],font=font,fill='black')
out=c.ROOT/'.runtime'/(('clean-model-pending-'if pending else'clean-model-review-')+str(start));canvas.save(str(out)+'.jpg');out.with_suffix('.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8');print(len(rows),'model comparisons')
