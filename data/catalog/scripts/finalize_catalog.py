"""Merge verified public catalogs; keep original images and explicit unpublished prices."""
import collections,csv,hashlib,json,re,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
import crawl as c
D=c.OUT
read=lambda f:json.loads((D/f).read_text(encoding='utf-8'))
products=[p for p in read('products.json')if not p['sku'].startswith('CAT-MLM-')]
for name in ['other','kawasaki','bmw','triumph','vespa']:
 products+=read('expansion-'+name+'-products.json')
official=list(products)
def key(p):
 s=c.slug(p['name']).replace(c.slug(p['brand'])+'-','',1)
 s=re.sub(r'-(phien-ban|hoan-toan|mau-moi|202[0-9]).*','',s)
 return s
excluded=[]
for p in read('expansion-dealer-products.json'):
 k=key(p); duplicate=None
 for x in official:
  if x['brand']!=p['brand']:continue
  a=key(x)
  aliases={'sh125i':'sh-160i125i','sh-160i':'sh-160i125i','sh-mode':'sh-mode-125','lead-125':'lead-abs','wave-blade-110':'blade','r3':'yzf-r3','lexi-155':'lexi-155-vva-abs','wr155':'wr155r','exciter-155':'exciter-155-vva','tpbw-125':'tpbw-125','shark-50-fi':'shark-efi-50'}
  k2=aliases.get(k,k)
  if a==k2 or (a.startswith(k2+'-') and len(k2)>=5):duplicate=x;break
 if duplicate:excluded.append({'sku':p['sku'],'sourceUrl':p['sourceUrl'],'coveredBySku':duplicate['sku']})
 else:products.append(p)
products=list({p['sku']:p for p in products}.values())
slugs=set()
for p in products:
 p['name']=p['name'][:200];p['slug']=p['slug'][:200].strip('-')
 if p['slug']in slugs:p['slug']+='-'+p['sku'].lower()
 slugs.add(p['slug'])
 if p['brand']=='YADEA'and'Đạp'in p['name']:p['category']='Xe đạp điện';p['categorySlug']='xe-dap-dien'
 p['price']=min((v['price']for v in p['variants']if v['price']>0),default=0)
 for v in p['variants']:
  v['name']=v['name'][:150];v['colorName']=(v.get('colorName')or'')[:80]or None
  if not v['price']:v['stockTarget']=0
 for color in p['colors']:color['name']=color['name'][:80];color['gallery']=color.get('gallery',[])[:20]
 seen_codes=set()
 for index,color in enumerate(p['colors']):
  old=color['code']
  if old in seen_codes:
   color['code']=old[:30]+'-'+hashlib.sha256(color['image'].encode()).hexdigest()[:8]
   if len(p['variants'])==len(p['colors']):p['variants'][index]['colorCode']=color['code']
  seen_codes.add(color['code'])
 labels=p.get('specLabels',{});specs={};newlabels={}
 for k,v in p['specs'].items():
  if not str(v).strip():continue
  valid=k if re.fullmatch(r'[a-zA-Z][a-zA-Z0-9]{0,49}',k)else'spec'+hashlib.sha256(k.encode()).hexdigest()[:12]
  specs[valid]=str(v)[:500]
  if k in labels:newlabels[valid]=labels[k]
 p['specs']=specs;p['specLabels']=newlabels
 assert len(p['specs'])<=50,p['name']
 assert len(p['colors'])<=100 and len(p['images'])<=100,p['name']
 assert len({v['sku']for v in p['variants']})==len(p['variants']),p['name']
products.sort(key=lambda p:(p['productType'],p['brand'],p['name']))
images={}
for f in [D/'images.json',*D.glob('expansion-*-images.json')]:
 for i in json.loads(f.read_text(encoding='utf-8')):images[i['localPath']]=i
used={url for p in products for url in p['images']}
for p in products:
 for color in p['colors']:used.update(color.get('gallery',[]));used.add(color['image'])
missing=used-images.keys();assert not missing,missing
images={k:images[k]for k in sorted(used)}
for path,meta in images.items():
 f=D/'images'/path.removeprefix('/catalog/')
 assert f.exists()and hashlib.sha256(f.read_bytes()).hexdigest()==meta['sha256'],path
report={'products':len(products),'motorbikes':sum(p['productType']=='MOTORBIKE'for p in products),'accessories':sum(p['productType']=='ACCESSORY'for p in products),'variants':sum(len(p['variants'])for p in products),'brands':dict(sorted(collections.Counter(p['brand']for p in products).items())),'images':len(images),'nativeImagesBelow600px':[i for i in images.values()if max(i['width'],i['height'])<600],'unpublishedPriceVariants':sum(v['price']==0 for p in products for v in p['variants']),'excludedDealerDuplicates':excluded,'scope':'All discovered product/color pages in the recorded sources; not every historical model worldwide.'}
for f,value in [('products.json',products),('images.json',list(images.values())),('expansion-final-report.json',report)]:
 (D/f).write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
with(D/'SOURCES.csv').open('w',encoding='utf-8-sig',newline='')as f:
 fields=['sku','name','brand','price','priceKind','sourceUrl','retrievedAt'];w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
 for p in products:w.writerow({k:p.get(k)for k in fields})
print({k:v for k,v in report.items()if k not in ['nativeImagesBelow600px','excludedDealerDuplicates']})
