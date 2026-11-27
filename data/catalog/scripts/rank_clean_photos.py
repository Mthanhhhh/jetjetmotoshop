"""Find matching, high-resolution original photos; screen dealer marks without editing assets."""
import concurrent.futures,hashlib,json,os,re,sys,threading,time,urllib.request,urllib.parse
os.environ.setdefault('OMP_NUM_THREADS','1')
import cv2,numpy as np
from rapidocr_onnxruntime import RapidOCR
import rapidocr_onnxruntime.utils as ocr_utils
import crawl as c
cv2.setNumThreads(1)
original_session_options=ocr_utils.SessionOptions
def limited_session_options():
 options=original_session_options();options.intra_op_num_threads=1;options.inter_op_num_threads=1
 return options
ocr_utils.SessionOptions=limited_session_options
ocr=RapidOCR(intra_op_num_threads=1,inter_op_num_threads=1)
def fast_fetch(url,binary=False):
 key=hashlib.sha256(url.encode()).hexdigest();file=c.CACHE/(key+('.bin'if binary else'.html'))
 if file.exists():return file.read_bytes()
 with c.lock:
  delay=max(0,c.next_request-time.monotonic());c.next_request=max(c.next_request,time.monotonic())+.4
 if delay:time.sleep(delay)
 request=urllib.request.Request(urllib.parse.quote(url,safe=":/?#[]@!$&'()*+,;=%"),headers={'User-Agent':'Mozilla/5.0 (compatible; MotoShopAcademicCatalog/1.0)'})
 with urllib.request.urlopen(request,timeout=8)as response:raw=response.read(18000000)
 temp=file.with_name(file.name+'.'+str(os.getpid())+'.tmp');temp.write_bytes(raw);temp.replace(file)
 return raw
c.fetch=fast_fetch
shard=int(sys.argv[1])if len(sys.argv)>1 else 0;shards=int(sys.argv[2])if len(sys.argv)>2 else 1
P={p['sku']:p for p in json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))}
def read(local):
 raw=np.fromfile(c.ASSETS/local.removeprefix('/catalog/'),np.uint8);im=cv2.imdecode(raw,cv2.IMREAD_UNCHANGED)
 if im is None:raise ValueError('Unreadable photo')
 if len(im.shape)==2:im=cv2.cvtColor(im,cv2.COLOR_GRAY2BGR)
 if im.shape[2]==4:
  alpha=im[:,:,3:4].astype(float)/255;im=(im[:,:,:3]*alpha+255*(1-alpha)).astype(np.uint8)
 return im
def feature(local,target=False):
 im=read(local)
 if target:im=im[int(im.shape[0]*.16):]
 mask=(np.min(im,axis=2)<235).astype('uint8');n,labels,stats,_=cv2.connectedComponentsWithStats(mask)
 if n>1:
  largest=1+np.argmax(stats[1:,cv2.CC_STAT_AREA]);x,y,w,h,_=stats[largest];pad=4
  im=im[max(0,y-pad):min(im.shape[0],y+h+pad),max(0,x-pad):min(im.shape[1],x+w+pad)]
 canvas=np.full((256,256,3),255,np.uint8);scale=min(246/im.shape[1],246/im.shape[0]);res=cv2.resize(im,None,fx=scale,fy=scale);y=(256-res.shape[0])//2;x=(256-res.shape[1])//2;canvas[y:y+res.shape[0],x:x+res.shape[1]]=res
 gray=cv2.cvtColor(canvas,cv2.COLOR_BGR2GRAY);orb=cv2.ORB_create(nfeatures=800);kp,des=orb.detectAndCompute(gray,None)
 hsv=cv2.cvtColor(canvas,cv2.COLOR_BGR2HSV);colored=((hsv[:,:,1]>65)&(hsv[:,:,2]>45)).astype('uint8');hist=cv2.calcHist([hsv],[0],colored,[18],[0,180]).flatten();hist/=max(hist.sum(),1)
 tiny=cv2.resize(gray,(32,32)).astype(float);dct=cv2.dct(tiny.astype(np.float32))[:8,:8].flatten()[1:];phash=dct>np.median(dct)
 return {'des':des,'points':len(kp),'hist':hist,'chroma':float(colored.mean()),'phash':phash}
def similarity(a,b):
 good=0
 if a['des']is not None and b['des']is not None:
  matches=cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(a['des'],b['des'],k=2)
  good=sum(len(m)==2 and m[0].distance<.76*m[1].distance for m in matches)
 orb=min(1,good/max(12,min(a['points'],b['points'])*.25))
 phash=1-float(np.mean(a['phash']!=b['phash']))
 color=float(np.minimum(a['hist'],b['hist']).sum())if min(a['chroma'],b['chroma'])>.015 else 1-min(1,abs(a['chroma']-b['chroma'])*5)
 return round(.55*orb+.25*phash+.2*color,4),good
def marked(local):
 im=read(local);scale=min(1,800/max(im.shape[:2]));im=cv2.resize(im,None,fx=scale,fy=scale)
 result,_=ocr(im);text=' '.join(x[1]for x in result or[]);normalized=c.slug(text)
 banned=['minh-long','minhlong','long-motor','motorrock','shop2banh','shop-2-banh','mua-xuan','muaxuan','hondath','honda-th','motosaigon','hoang-viet','thuong-moto','xedienvietnhat','phuc-tien-phat','phuctienphat','vhbike','ragnar','paysabuy','laksana']
 phone=bool(re.search(r'(?<!\d)(?:0[0-9 .()-]{8,16}\d|(?:1800|1900)[ .-]*\d[0-9 .-]{3,10})(?!\d)',text))
 return any(x in normalized for x in banned)or phone,text
def fetch(item,sku):
 url=item['imageUrl']
 if any(s in (url+' '+(item.get('sourceUrl')or'')).lower()for s in ['minhlong','facebook.com','fbcdn','pinterest','youtube','ytimg','logo.','/logo','avatar']):return None
 try:
  local=c.save_image(url,sku,'clean-source-candidate')
  if not local:return None
  return {**item,'localPath':local}
 except Exception:return None
all_results=[];job_index=0
for file in sorted(c.OUT.glob('clean-search-v2-*.json')):
 for job in json.loads(file.read_text(encoding='utf-8')):
  job_index+=1
  if (job_index-1)%shards!=shard:continue
  output=c.OUT/'clean-candidates'/f"{job['sku']}.json"
  if output.exists():
   if not job.get('targeted'):continue
   old=json.loads(output.read_text(encoding='utf-8'))
   if old.get('targetedQuery')==job.get('query'):continue
   backup=c.ROOT/'.runtime/clean-candidate-backup'/output.name;backup.parent.mkdir(exist_ok=True)
   if not backup.exists():backup.write_text(output.read_text(encoding='utf-8'),encoding='utf-8')
  p=P[job['sku']]
  with concurrent.futures.ThreadPoolExecutor(max_workers=6)as pool:candidates=[x for x in pool.map(lambda i:fetch(i,p['sku']),job.get('images',[])[:12])if x]
  clean=[]
  for cand in candidates:
   try:
    host=urllib.parse.urlsplit(cand['imageUrl']).netloc.lower()
    trusted=any(host==h or host.endswith('.'+h)for h in ['dat.bike','honda.com.vn','honda.co.jp','yamaha-motor.com.vn','yamaha-motor.co.id','zontes.vn','zontes.com','zontesmotos.es','tvsmotor.com','vinfastauto.com','dibao.com.vn','xedienpowelldd.com'])
    reject,text=(False,'Verified manufacturer domain')if trusted else marked(cand['localPath']);cand['detectedText']=text;cand['dealerMarkDetected']=reject
    if not reject:cand['_feature']=feature(cand['localPath']);clean.append(cand)
   except Exception as e:cand['inspectionError']=type(e).__name__
  matches=[]
  for color in p['colors']:
   target=feature(color['image'],True);rank=[]
   for cand in clean:
    score,points=similarity(target,cand['_feature']);rank.append({**{k:v for k,v in cand.items()if k!='_feature'},'score':score,'matchingFeatures':points})
   matches.append({'code':color['code'],'name':color['name'],'oldImage':color['image'],'candidates':sorted(rank,key=lambda i:i['score'],reverse=True)[:6]})
  output.parent.mkdir(exist_ok=True);output.write_text(json.dumps({'sku':p['sku'],'name':p['name'],'targetedQuery':job.get('query'),'colors':matches,'rejected':[x for x in candidates if x.get('dealerMarkDetected')],'allCandidates':[{k:v for k,v in x.items()if k!='_feature'}for x in clean]},ensure_ascii=False,indent=2),encoding='utf-8')
  manifest=c.OUT/('clean-search-image-manifest-'+str(shard)+'.json');existing=json.loads(manifest.read_text(encoding='utf-8'))if manifest.exists()else[];by={x['localPath']:x for x in existing+c.image_report};manifest.write_text(json.dumps(list(by.values()),ensure_ascii=False,indent=2),encoding='utf-8');c.image_report.clear()
  print('RANKED',p['name'],len(clean),'clean candidates',len(p['colors']),'source colors',flush=True)
