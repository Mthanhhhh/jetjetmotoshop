"""Collect unchanged manufacturer product photos to replace dealer-watermarked images."""
import concurrent.futures,hashlib,json,re,sys,urllib.parse
import crawl as c
D=c.OUT
PRODUCTS=json.loads((D/'products.json').read_text(encoding='utf-8'))
RESULTS=[];ERRORS=[]
def tokens(text):
 return set(c.slug(text).split('-'))&set('den trang xam bac xanh vang nau cam do hong tim'.split())
def select(label,candidates):
 wanted=tokens(label)
 ranked=sorted(candidates,key=lambda x:(len(tokens(x['name'])&wanted)*3-len(tokens(x['name'])-wanted)*2-len(wanted-tokens(x['name'])),len(x['name'])),reverse=True)
 if not ranked:return None
 return ranked[0]if tokens(ranked[0]['name'])&wanted else None
def zontes(p):
 model=c.slug(p['name']).replace('zontes-','');urls=['https://zontes.vn/xe/zontes-'+model+'/']
 if model=='368g-v2':urls.insert(0,'https://zontes.vn/xe/zontes-368g-v2/')
 if model=='703f':urls.insert(0,'https://zontes.vn/xe/zontes-703f-v2/')
 candidates=[];source=None
 for url in urls:
  try:
   page=c.soup(url)
   for node in page.select('.color_click[data-preimage]'):
    name=node.get('data-title')or node.get_text(' ',strip=True);images=[]
    for u in node['data-preimage'].split(',')[:2]:
     local=c.save_image(u,p['sku'],'clean-manufacturer:'+name)
     if local:images.append(local)
    if images:candidates.append({'name':name,'images':images,'sourceUrl':url})
   if candidates:source=url;break
  except Exception:continue
 if not candidates:raise ValueError('Need another manufacturer model page')
 mapped=[]
 for color in p['colors']:
  candidate=select(color['name'],candidates)
  if not candidate:raise ValueError('No verified source color match: '+color['name'])
  mapped.append({'code':color['code'],'sourceColor':candidate['name'],'images':candidate['images'],'sourceUrl':source})
 return {'sku':p['sku'],'name':p['name'],'colors':mapped,'manufacturer':'Zontes'}
def run(p):
 try:
  result=zontes(p);RESULTS.append(result);print('CLEAN',p['name'],len(result['colors']),'colors',flush=True)
 except Exception as e:ERRORS.append({'sku':p['sku'],'name':p['name'],'error':str(e)});print('NEED SOURCE',p['name'],str(e),flush=True)
if __name__=='__main__':
 tasks=[p for p in PRODUCTS if p['brand']=='Zontes']
 with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:list(pool.map(run,tasks))
 for f,data in [('clean-vehicle-replacements.json',RESULTS),('clean-vehicle-new-images.json',c.image_report),('clean-vehicle-pending.json',ERRORS)]:
  (D/f).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
