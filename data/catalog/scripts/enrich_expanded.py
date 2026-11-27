"""Attach recorded source provenance without recrawling or inventing specifications."""
import hashlib,json,subprocess,urllib.parse
import crawl as c
from pathlib import Path
root=Path(__file__).resolve().parents[3];folder=root/'data/catalog'
products=json.loads((folder/'products.json').read_text(encoding='utf-8'))
mapping={p['sku']:p for p in json.loads((folder/'imported-products.json').read_text(encoding='utf-8'))}
updates=[]
names={'www.honda.com.vn':'Honda Việt Nam','yamaha-motor.com.vn':'Yamaha Motor Việt Nam','muaxe.minhlongmoto.com':'Minh Long Motor','muaxuan.com.vn':'Vespa / Piaggio Mùa Xuân','www.triumph-motorcycles.com.vn':'Triumph Motorcycles Việt Nam','www.sym.com.vn':'SYM Việt Nam','kymco.com.vn':'KYMCO Việt Nam','www.yadea.com.vn':'YADEA Việt Nam','kmv.kawasaki-global.com':'Kawasaki Motors Việt Nam','www.bmw-motorcycles.vn':'BMW Motorrad Việt Nam'}
for p in products:
 labels=dict(p.get('specLabels',{}))
 if p['brand']in ['Honda','Yamaha']and not p['sku'].startswith('CAT-MLM-'):
  try:
   cached=c.CACHE/(hashlib.sha256(p['sourceUrl'].encode()).hexdigest()+'.html')
   if not cached.exists():raise FileNotFoundError()
   page=c.BeautifulSoup(cached.read_bytes(),'html.parser')
  except Exception as error:
   print('Label source unavailable',p['sku'],type(error).__name__,flush=True);page=c.BeautifulSoup('','html.parser')
  for row in page.select('.row.spec-item'if p['brand']=='Honda'else'.prod-specifications .list > li'):
   node=row.select_one('.spec-item-label'if p['brand']=='Honda'else'.lttl')
   if node:
    label=c.clean(node.get_text(' ',strip=True));labels[c.spec_key(label)]=label
 labels.update({'api':'Tiêu chuẩn API','jaso':'Tiêu chuẩn JASO','viscosity':'Độ nhớt','volume':'Dung tích'})
 p['specLabels']={k:v for k,v in labels.items()if k in p['specs']}
 source={k:p.get(k)for k in ['retrievedAt','priceKind','stockKind','warrantySourceUrl','warrantyNote']}
 source.update(name=names.get(urllib.parse.urlsplit(p['sourceUrl']).netloc,p.get('sourceName')or p['brand']),url=p['sourceUrl'])
 updates.append({'id':mapping[p['sku']]['id'],'source':source,'specLabels':p['specLabels']})
(folder/'products.json').write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding='utf-8')
path=root/'.runtime/catalog-mongo-updates.json';path.write_text(json.dumps(updates,ensure_ascii=False),encoding='utf-8')
js="const updates=JSON.parse(require('fs').readFileSync("+json.dumps(str(path))+",'utf8'));let n=0;for(const p of updates)n+=db.product_details.updateOne({productId:Long(p.id)},{$set:{source:p.source,specLabels:p.specLabels}}).matchedCount;print(JSON.stringify({enriched:n}));"
file=root/'.runtime/enrich-expanded.js';file.write_text(js,encoding='utf-8')
subprocess.run(['mongosh','mongodb://127.0.0.1:27017/motoshop','--quiet','--file',str(file)],check=True)
