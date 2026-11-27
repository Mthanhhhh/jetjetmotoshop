import concurrent.futures,json
import crawl as c
import official_model_photos
P=json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))
jobs=json.loads((c.OUT/'clean-vinfast-official-urls.json').read_text(encoding='utf-8'))
def one(j):
 p=next(p for p in P if c.slug(p['name'])==c.slug(j['model']))
 local=c.save_image(j['imageUrl'],p['sku'],'clean-manufacturer-color:'+j['label'])
 return {**j,'sku':p['sku'],'localPath':local}
with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:images=list(pool.map(one,jobs))
results=[]
for sku in dict.fromkeys(i['sku']for i in images):
 p=next(p for p in P if p['sku']==sku);available=[i for i in images if i['sku']==sku and i['localPath']];colors=[]
 if not available:raise ValueError('No full-size source photo for '+p['name'])
 for color in p['colors']:
  name=c.slug(color['name']);alias={'do':'do-tuoi','trang':'trang-ngoc-trai'}.get(name,name)
  candidate=next((i for i in available if c.slug(i['label'])in [name,alias]),None)
  if candidate:colors.append({'code':color['code'],'sourceColor':candidate['label'],'images':[candidate['localPath']],'sourceUrl':candidate['page']})
 results.append({'sku':sku,'name':p['name'],'manufacturer':'VinFast','sourceUrl':available[0]['page'],'heroImages':[available[0]['localPath']],'colors':colors,'reviewed':True})
(c.OUT/'clean-vinfast-official-replacements.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
(c.OUT/'clean-vinfast-official-image-manifest.json').write_text(json.dumps(c.image_report,ensure_ascii=False,indent=2),encoding='utf-8')
print([(r['name'],len(r['colors']))for r in results])
