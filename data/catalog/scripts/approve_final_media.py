import json
import crawl as c
import official_model_photos
D=c.OUT
def read(name):return json.loads((D/name).read_text(encoding='utf-8'))
def save(name,v):(D/name).write_text(json.dumps(v,ensure_ascii=False,indent=2),encoding='utf-8')
P=read('products.json');existing=read('clean-vehicle-replacements.json');approved=[]
def add(sku,owner,url,heroes,colors=None):
 p=next(p for p in P if p['sku']==sku)
 if not heroes or not all(heroes):raise ValueError(sku)
 row={'sku':sku,'name':p['name'],'manufacturer':owner,'sourceUrl':url,'heroImages':heroes,'colors':colors or [],'reviewed':True}
 old=next((i for i,x in enumerate(existing)if x['sku']==sku),None)
 if old is None:existing.append(row)
 else:existing[old]=row
 approved.append(sku)
def color(code,photo,label=None):return {'code':code,'sourceColor':label or code,'images':[photo['localPath']],'sourceUrl':photo.get('sourceUrl')or photo.get('page')}
rows=read('clean-final-factory-review.json')
for sku in dict.fromkeys(r['sku']for r in rows):
 photos=[r for r in rows if r['sku']==sku];colors=[]
 if sku.startswith('CAT-MLM-')and sku in ['CAT-MLM-7681','CAT-MLM-7671','CAT-MLM-9064','CAT-MLM-9168','CAT-MLM-8035','CAT-MLM-8433','CAT-MLM-9143']:
  codes={
   'CAT-MLM-7681':['lavender-sua','trang-ngoc-trai','den-nham'],
   'CAT-MLM-7671':['do','xanh-oliu','trang','den'],
   'CAT-MLM-9064':['do-tuoi','xanh-oliu','trang-ngoc-trai','den-bong'],
   'CAT-MLM-9168':['do-den','xanh-oliu','trang','den'],
   'CAT-MLM-8035':['2027-trang-ngoc-trai','2027-xam-xi-mang','2027-xanh-cam-thach','2027-den-bong'],
   'CAT-MLM-8433':['do-tuoi','xanh-reu','trang-ngoc-trai','den-bong'],
   'CAT-MLM-9143':['do-den','xam-xi-mang','trang','den']}[sku]
  colors=[color(code,photo,photo['label'])for code,photo in zip(codes,photos)]
  add(sku,'VinFast',photos[0]['page'],[r['localPath']for r in photos],colors)
 elif sku=='CAT-MLM-285':
  photos=[r for r in photos if 'với sắc màu' in r['label']]
  add(sku,'Yamaha Motor Việt Nam',photos[0]['page'],[r['localPath']for r in photos])
 elif sku in ['CAT-MLM-3480','CAT-MLM-1482','CAT-MLM-7526','CAT-MLM-7531','CAT-MLM-10743']:
  pool=next(r for r in read('clean-final-maker-pools.json')+read('clean-official-model-pools.json')if r['sku']==sku)
  if sku=='CAT-MLM-3480':colors=[color(code,photo)for code,photo in zip(['vang-den','trang-den','xam-den','nau-den'],photos)]
  if sku=='CAT-MLM-1482':colors=[color(code,photo)for code,photo in zip(['xp-den','xp-cam'],photos)]
  if sku=='CAT-MLM-7526':colors=[color('do',photos[0]),color('xanh-tim-than',photos[1])]
  if sku=='CAT-MLM-7531':colors=[color('xam-den',photos[0])]
  if sku=='CAT-MLM-10743':colors=[color('den-nham',photos[0]),color('trang',photos[1])]
  add(sku,pool.get('manufacturer')or pool.get('brand')or'TVS',pool['sourceUrl'],[r['localPath']for r in photos],colors)
# Clean same-model renders inspected side by side with the former marked photos.
pending=json.loads((c.ROOT/'.runtime/clean-model-pending-0.json').read_text(encoding='utf-8'))
owners={2:'Radar Tegal',3:'Yamaha factory render (Shopee source)',5:'Honda PCX 160 source',6:'Honda Scoopy Thailand source',8:'Honda Winner X source',13:'VinFast Evo Neo source',14:'VinFast Vento Neo source',17:'Suzuki Burgman source',21:'VinFast Feliz Lite source'}
for i,owner in owners.items():
 r=pending[i];a=r['candidate'];add(r['sku'],owner,a.get('sourceUrl')or a['imageUrl'],[a['localPath']])
honda=json.loads((c.ROOT/'.runtime/clean-honda-final-choices.json').read_text(encoding='utf-8'))
r=honda[7];add(r['sku'],'Zigwheels Philippines',r.get('sourceUrl')or r['imageUrl'],[r['localPath']])
p=next(p for p in P if p['sku']=='CAT-YAMAHA-A2BF5E136F')
add('CAT-MLM-400','Yamaha Motor Việt Nam',p.get('source',{}).get('url')or'https://yamaha-motor.com.vn/xe/yzf-r15-hoan-toan-moi/',p['images'][:3])
save('clean-vehicle-replacements.json',existing);save('clean-approved-final.json',approved)
print('Approved',len(approved),'total',len(existing))
