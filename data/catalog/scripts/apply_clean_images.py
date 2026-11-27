"""Update only catalog media for approved replacements, preserving all business data."""
import json,os,subprocess,sys,urllib.request,urllib.error
from pathlib import Path
root=Path(__file__).resolve().parents[3];D=root/'data/catalog'
products=json.loads((D/'products.json').read_text(encoding='utf-8'))
mapping={p['sku']:p for p in json.loads((D/'imported-products.json').read_text(encoding='utf-8'))}
replacements=json.loads((D/'clean-vehicle-replacements.json').read_text(encoding='utf-8'))
approved=set(sys.argv[1:]);replacements=[x for x in replacements if x['sku']in approved]
c=json.loads((root/'.runtime/credentials.json').read_text(encoding='utf-8'))
def api(method,path,body=None,token=None):
 h={'Content-Type':'application/json'}
 if token:h['Authorization']='Bearer '+token
 req=urllib.request.Request('http://127.0.0.1:8080/api'+path,None if body is None else json.dumps(body,ensure_ascii=False).encode(),h,method=method)
 try:
  with urllib.request.urlopen(req,timeout=120)as r:return json.load(r)
 except urllib.error.HTTPError as e:raise RuntimeError(str(e.code)+' '+e.read().decode())from None
t=api('POST','/auth/login',{'username':c['sellerUsername'],'password':c['sellerPassword']})['accessToken']
sources=[]
for replacement in replacements:
 p=next(p for p in products if p['sku']==replacement['sku']);pid=mapping[p['sku']]['id']
 for color in p['colors']:
  clean=next((x for x in replacement['colors']if x['code']==color['code']),None)
  color.update(image=clean['images'][0]if clean and clean['images']else None,gallery=clean['images']if clean else[])
 p['images']=list(dict.fromkeys(replacement.get('heroImages',[])+[u for x in replacement['colors']for u in x['images']]));p['thumbnailUrl']=p['images'][0]
 p['imageSource']={'name':replacement['manufacturer'],'url':replacement.get('sourceUrl')or replacement['colors'][0]['sourceUrl']}
 for local in p['images']:
  rel=local.removeprefix('/catalog/');src=D/'images'/rel
  for folder in ['frontend/public/catalog','frontend/dist/catalog','backend/src/main/resources/static/catalog','backend/target/classes/static/catalog']:
   dst=root/folder/rel;dst.parent.mkdir(parents=True,exist_ok=True)
   if not dst.exists():
    try:os.link(src,dst)
    except OSError:dst.write_bytes(src.read_bytes())
 old=api('GET',f'/admin/products/{pid}',token=t)
 body={k:old.get(k)for k in ['sku','name','slug','type','price','stockQuantity','version','description','specs','features','compatibleModels','tags','seoTitle','seoDescription']}
 body.update(brandId=old['brand']['id'],categoryId=old['category']['id'],thumbnailUrl=p['thumbnailUrl'],gallery=p['images'],colors=p['colors'])
 api('PUT',f'/admin/products/{pid}',body,t)
 sources.append({'id':pid,'imageSource':p['imageSource']})
 print('REPLACED',p['name'],len(p['images']),'original manufacturer photos',flush=True)
(D/'products.json').write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding='utf-8')
metas={x['localPath']:x for x in json.loads((D/'images.json').read_text(encoding='utf-8'))}
for file in [D/'clean-vehicle-new-images.json',*D.glob('clean-*-image-manifest*.json')]:
 for x in json.loads(file.read_text(encoding='utf-8')):metas[x['localPath']]=x
used={u for p in products for u in p['images']}
(D/'images.json').write_text(json.dumps([v for k,v in metas.items()if k in used],ensure_ascii=False,indent=2),encoding='utf-8')
file=root/'.runtime/clean-photo-sources.json';file.write_text(json.dumps(sources,ensure_ascii=False),encoding='utf-8')
js="const updates=JSON.parse(require('fs').readFileSync("+json.dumps(str(file))+",'utf8'));for(const p of updates)db.product_details.updateOne({productId:Long(p.id)},{$set:{imageSource:p.imageSource}});print('Photo source metadata updated');"
file=root/'.runtime/clean-photo-sources.js';file.write_text(js,encoding='utf-8')
subprocess.run(['mongosh','mongodb://127.0.0.1:27017/motoshop','--quiet','--file',str(file)],check=True)
