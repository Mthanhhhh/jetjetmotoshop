import json,sys
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import crawl as c
items=[]
for f in sorted((c.OUT/'clean-candidates').glob('*.json')):
 p=json.loads(f.read_text(encoding='utf-8'))
 for color in p['colors']:
  if color['candidates']:items.append({'sku':p['sku'],'model':p['name'],**color})
start=int(sys.argv[1])if len(sys.argv)>1 else 0
rows=items[start:start+40]
canvas=Image.new('RGB',(1800,240*((len(rows)+3)//4)),'#eeeeee');draw=ImageDraw.Draw(canvas)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',13)
for index,row in enumerate(rows):
 x=(index%4)*450;y=(index//4)*240
 for j,url in enumerate([row['oldImage'],row['candidates'][0]['localPath']]):
  im=Image.open(c.ASSETS/url.removeprefix('/catalog/')).convert('RGBA');base=Image.new('RGBA',im.size,'white');base.alpha_composite(im);im=base.convert('RGB');im.thumbnail((220,185));canvas.paste(im,(x+j*225,y))
 draw.text((x,y+186),str(start+index)+' '+row['model'][:28],font=font,fill='black')
 draw.text((x,y+204),row['name'][:45]+' | '+str(row['candidates'][0]['score']),font=font,fill='black')
 draw.text((x,y+222),row['sku']+' / '+row['code'][:20],font=font,fill='black')
out=c.ROOT/'.runtime'/('clean-review-'+str(start)+'.jpg');canvas.save(out)
(c.ROOT/'.runtime'/('clean-review-'+str(start)+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
print('REVIEW',start,len(rows),'of',len(items),str(out))
