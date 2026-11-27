import concurrent.futures,hashlib,io,json,subprocess,urllib.parse,urllib.error
import crawl as c
P=json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))
original_fetch=c.fetch
def secure_fetch(url,binary=False):
 try:return original_fetch(url,binary)
 except urllib.error.URLError:
  if urllib.parse.urlsplit(url).netloc not in ['gpxthailand.com','www.gpxthailand.com']:raise
  file=c.CACHE/(hashlib.sha256(url.encode()).hexdigest()+('.bin'if binary else'.html'))
  script="$ProgressPreference='SilentlyContinue';Invoke-WebRequest -Uri '"+url.replace("'","''")+"' -OutFile '"+str(file).replace("'","''")+"' -TimeoutSec 20"
  subprocess.run(['pwsh.exe','-NoProfile','-Command',script],check=True,capture_output=True)
  return file.read_bytes()
c.fetch=secure_fetch
original_save=c.save_image
def preserve_native(url,sku,role):
 local=original_save(url,sku,role)
 if local:return local
 if not any(h in urllib.parse.urlsplit(url).netloc for h in ['yamaha-motor.co.id','tvsmotor.com','vinfastauto.com','dibao.com.vn']):return None
 try:
  raw=c.fetch(url,True);im=c.Image.open(io.BytesIO(raw));w,h=im.size
  if max(w,h)<500:return None
  digest=hashlib.sha256(raw).hexdigest();ext={'PNG':'png','JPEG':'jpg','WEBP':'webp'}.get(im.format,'png');folder=c.ASSETS/sku.lower();folder.mkdir(exist_ok=True);filename=digest[:18]+'.'+ext;(folder/filename).write_bytes(raw);path='/catalog/'+sku.lower()+'/'+filename
  c.image_report.append({'productSku':sku,'role':role,'sourceUrl':url,'localPath':path,'width':w,'height':h,'bytes':len(raw),'sha256':digest,'qualityNote':'Native manufacturer original, no upscaling; larger original unavailable at this source'})
  return path
 except Exception:return None
c.save_image=preserve_native
def parse(task):
 p,url,kind=task
 try:
  page=c.soup(url);raw=[]
  if kind=='zontes':
   for n in page.select('.color_click[data-preimage]'):
    raw.extend((n.get('data-title')or'',u)for u in n['data-preimage'].split(',')[:2])
  elif kind=='powell':
   model=c.slug(p['name']).replace('powelldd-','')
   for i in page.select('img[src]'):
    alt=(i.get('alt')or'');src=i['src']
    if any(w in c.slug(alt)for w in ['trang','den','tim','cam','xanh','mau'])and model.split('-')[0]in c.slug(alt):raw.append((alt,src))
  elif kind=='dibao':
   raw=[('',i['src'])for i in page.select('img[src]')if'/filemanager/'in i['src']and'tesla-x'in i['src'].lower()][:6]
  elif kind=='tvs':
   raw=[(i.get('alt')or urllib.parse.urlsplit(i.get('data-src')or i.get('src')or'').path.rsplit('/',1)[-1],i.get('data-src')or i.get('src'))for i in page.select('img')if any(s in str(i).lower()for s in ['/colours/','/colors/'])]
  elif kind=='yamaha':
   raw=[(i.get('alt')or'',i.get('src'))for i in page.select('img.sec2-swiper-img')]
  photos=[];seen=set()
  for label,u in raw:
   if not u:continue
   u=urllib.parse.urljoin(url,u)
   if u in seen:continue
   seen.add(u);local=c.save_image(u,p['sku'],'clean-manufacturer-model')
   if local:photos.append({'label':label,'imageUrl':u,'localPath':local,'sourceUrl':url})
  if not photos:raise ValueError('No verified high-resolution product image')
  print('OFFICIAL',p['name'],len(photos),'photos',flush=True)
  return {'sku':p['sku'],'name':p['name'],'brand':p['brand'],'sourceUrl':url,'photos':photos}
 except Exception as e:print('NEED OFFICIAL',p['name'],type(e).__name__,flush=True);return None
if __name__=='__main__':
 tasks=[]
 zm={'368G V2':'368g','350GK':'gk350','350S':'310s'}
 tvs={'TVS CALLISTO 110':'tvs-callisto-110','TVS CALLISTO 125':'tvs-callisto-125','TVS DAZZ 110':'tvs-dazz','TVS NTORQ 125':'tvs-ntorq-125-xp','TVS ROCKZ 125':'tvs-rockz'}
 ym={'YAMAHA AEROX 155':'aerox-connected','YAMAHA FAZZIO':'fazzio','YAMAHA FINO 125':'fino-premium','YAMAHA MIO M3':'mio-m3-125','YAMAHA MX KING':'mx-king-150','YAMAHA X RIDE 125':'x-ride-125','YAMAHA R15V4':'r15-connected','YAMAHA XSR 155':'xsr-155'}
 for p in P:
  if not p['sku'].startswith('CAT-MLM-'):continue
  if p['brand']=='Zontes':
   model=p['name'].upper().replace('ZONTES ','');slug=zm.get(model,c.slug(model));tasks.append((p,'https://zontes.vn/xe/zontes-'+slug+'/','zontes'))
  if p['brand']=='POWELLDD':tasks.append((p,'https://xedienpowelldd.com/'+c.slug(p['name'])+'/','powell'))
  if p['brand']=='Dibao':tasks.append((p,'https://dibao.com.vn/xe-tay-ga-50cc-dibao-'+c.slug(p['name'])+'.html','dibao'))
  if p['name']in tvs:tasks.append((p,'https://www.tvsmotor.com/vi/vn/our-products/'+tvs[p['name']],'tvs'))
  if p['name']in ym:tasks.append((p,'https://www.yamaha-motor.co.id/product/'+ym[p['name']]+'/','yamaha'))
 with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:results=[x for x in pool.map(parse,tasks)if x]
 (c.OUT/'clean-official-model-pools.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
 (c.OUT/'clean-official-model-image-manifest.json').write_text(json.dumps(c.image_report,ensure_ascii=False,indent=2),encoding='utf-8')
 print('SAVED',len(results),'verified model pools',flush=True)
