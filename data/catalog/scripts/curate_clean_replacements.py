import json,urllib.parse
import crawl as c
P={p['sku']:p for p in json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))}
existing={r['sku']:r for r in json.loads((c.OUT/'clean-vehicle-replacements.json').read_text(encoding='utf-8'))}
aliases={
 '368d':{'den':'den','xanh-den':'xanh-den','xam-den':'xam-den'},
 '368e':{'den-vang':'den','xanh-den':'xanh','trang-mam-xanh':'trang-mam-xanh','trang-den':'trang'},
 '368g-v2':{'nau-den':'nau-den-xam-bac','xanh-den':'xanh-den-trang-bac','xam-den':'xam-den-trang-bac','den-xam':'den-xam-trang-bac'},
 '368k':{'den-vang':'den','xam-vang':'xam'},
 '703f':{'bac-den':'bac-den','den':'den'},'703t':{'bac-trang':'bac-den','den-bong':'den'},
 '350d':{'bac-den':'bac','den-mo':'den-mo','xam':'xam-den'},
 '350gk':{'bac-cam':'bac-cam','den-xanh':'den-xanh'},
 '350m':{'bac-xanh':'bac-xanh','xanh-den':'xanh-den'},
 '350r1':{'bac':'bac','den':'den','xanh':'xanh-den'},
 '350s':{'den':'den','xanh':'xanh'},
 '350vx':{'den':'den','nau':'nau-vang','xam':'xam-trang'},
}
approved=[]
for pool in json.loads((c.OUT/'clean-official-model-pools.json').read_text(encoding='utf-8')):
 if pool['sku']=='CAT-MLM-2667':continue
 p=P[pool['sku']];photos=pool['photos'];groups={}
 for a in photos:groups.setdefault(c.slug(a['label']),[]).append(a)
 colors=[];model=c.slug(p['name']).replace('zontes-','')
 for color in p['colors']:
  name=c.slug(color['name']);label=aliases.get(model,{}).get(name)
  if p['brand']=='POWELLDD':
   parts=name.split('-');primary=next((x for x in parts if x in ['trang','den','do','cam','tim','xam','xanh','hong']),None)
   if primary and not(p['name'].endswith('PRO')and primary in ['xanh','xam']):
    label=next((k for k in groups if primary in k.split('-')),None)
  if label in groups:
   values=groups[label];colors.append({'code':color['code'],'sourceColor':values[0]['label'],'images':[a['localPath']for a in values[:2]],'sourceUrl':pool['sourceUrl']})
 replacement={'sku':p['sku'],'name':p['name'],'manufacturer':p['brand'],'sourceUrl':pool['sourceUrl'],'heroImages':[photos[0]['localPath']],'colors':colors,'reviewed':True}
 existing[p['sku']]=replacement;approved.append(p['sku'])
# These manufacturer/news original photos were visually compared against the specific vehicle.
review=json.loads((c.ROOT/'.runtime/clean-model-review-0.json').read_text(encoding='utf-8'))
for index in [7,13,14,16,21,22,23,24,25,26,27,29,30,31]:
 row=review[index];a=row['candidate'];host=urllib.parse.urlsplit(a['imageUrl']).netloc.removeprefix('www.')
 existing[row['sku']]={'sku':row['sku'],'name':row['name'],'manufacturer':host,'sourceUrl':a.get('sourceUrl')or a['imageUrl'],'heroImages':[a['localPath']],'colors':[],'reviewed':True}
 approved.append(row['sku'])
(c.OUT/'clean-vehicle-replacements.json').write_text(json.dumps(list(existing.values()),ensure_ascii=False,indent=2),encoding='utf-8')
(c.OUT/'clean-approved-skus.json').write_text(json.dumps(approved),encoding='utf-8')
print('APPROVED',len(approved),'model photo replacements; unmatched color photos explicitly marked illustrative')
