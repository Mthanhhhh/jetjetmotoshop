"""Exhaustively follow the public model/edition links, preserving provenance and original images."""
import concurrent.futures, hashlib, json, re, socket, sys, threading, urllib.parse
from pathlib import Path
import crawl as c

# The local machine's IPv6 route stalls for some source CDNs.
_resolve = socket.getaddrinfo
socket.getaddrinfo = lambda host, port, family=0, type=0, proto=0, flags=0: _resolve(host, port, socket.AF_INET, type, proto, flags)
sys.stdout.reconfigure(encoding='utf-8')
LOCK = threading.Lock()
EXISTING = json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))
OLD = {p['sku']: p for p in EXISTING}
COVERAGE = []
ERRORS = []

def short_code(value):
    text=c.slug(value)
    return text if len(text)<=39 else text[:30]+'-'+hashlib.sha256(text.encode()).hexdigest()[:8]

def canonical(url):
    u=urllib.parse.urlsplit(url.strip())
    return urllib.parse.urlunsplit((u.scheme,u.netloc,u.path,'',''))

def finish(p):
    p['categorySlug']=c.slug(p['category'])
    p['images']=c.unique(p['images'])
    p['thumbnailUrl']=p['images'][0]
    p['price']=min(v['price'] for v in p['variants'])
    p['stockQuantity']=sum(v['stockTarget'] for v in p['variants'])
    p['features']=[]
    return p

def honda_all(url):
    page=c.soup(url)
    options=page.select('select[name="version"] option')
    versions=[]
    for option in options:
        item=(option.get('value'),c.clean(option.get_text()))
        if item not in versions:versions.append(item)
    if not versions:versions=[(None,'')]
    product=None;variants=[];colors=[];images=[];expected=0;seen=set()
    for vid,label in versions:
        edition=url+('?version='+vid if vid else '')
        part=c.honda_product(edition)
        if product is None:product=part.copy()
        html=c.soup(edition)
        block=html.select_one('#motor-section-price-color .price_color_for_pc') or html.select_one('#motor-section-price-color')
        expected+=len({x.get('data-index') for x in block.select('.version-color')})
        for color,variant in zip(part['colors'],part['variants']):
            code=short_code(color['code'])
            if code in seen:continue
            seen.add(code)
            color['code']=code;variant['colorCode']=code
            old=next((v for v in OLD.get(part['sku'],{}).get('variants',[]) if v.get('colorCode')==code),None)
            variant['sku']=old['sku'] if old else part['sku']+'-V'+str(vid or '0')+'-'+hashlib.sha256(code.encode()).hexdigest()[:7].upper()
            # Prefer the actual source's angled shot, preserving its original bytes.
            if len(color['gallery'])>1:color['gallery']=list(reversed(color['gallery']))
            color['image']=color['gallery'][0]
            colors.append(color);variants.append(variant);images.extend(color['gallery'])
    product.update(colors=colors,variants=variants,images=images)
    product['sourceUrl']=url
    product['warrantySourceUrl']='https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/loai-xe-va-thoi-gian-bao-hanh'
    product['warrantyNote']='Theo điều kiện hãng, giới hạn thời gian/km và sổ bảo hành; tồn kho nội bộ là dữ liệu chạy thử.'
    return finish(product),{'brand':'Honda','url':url,'editions':len(versions),'sourceColors':expected,'importedColors':len(colors)}

def yamaha_all(url):
    p=c.yamaha_product(url)
    for color in p['colors']:
        old=next((v for v in p['variants'] if v.get('colorCode')==color['code']),None)
        if old:
            code=short_code(color['code']);color['code']=code;old['colorCode']=code
    text=' '.join(p['specs'].values());years=re.search(r'(\d+)\s*năm',text,re.I)
    for v in p['variants']:v['warrantyMonths']=int(years.group(1))*12 if years else 0
    p['warrantySourceUrl']='https://yamaha-motor.com.vn/dich-vu/bao-hanh-san-pham/'
    expected=len(c.soup(url).select('.colors.is-current a[data-colorname]'))
    return finish(p),{'brand':'Yamaha','url':url,'sourceColors':expected,'importedColors':len(p['colors'])}

def discover_japan():
    h=c.soup('https://www.honda.com.vn/xe-may/san-pham')
    hondas=c.unique(canonical(urllib.parse.urljoin('https://www.honda.com.vn',a['href'])) for a in h.select('a[href]') if re.search(r'/xe-may/san-pham/[^/?#]+',a['href']))
    queue=['https://yamaha-motor.com.vn/xe/janus-phien-ban-gioi-han-hoan-toan-moi-bj7s/'];seen=set();yamaha=[]
    while queue:
        url=queue.pop(0)
        if url in seen:continue
        seen.add(url)
        try:
            page=c.soup(url)
            if page.select_one('.prodprice') and page.select_one('.prod-infos'):yamaha.append(url)
            for a in page.select('a[href]'):
                link=canonical(urllib.parse.urljoin(url,a['href']))
                if re.match(r'https://yamaha-motor\.com\.vn/xe/[^/]+/$',link) and link not in seen and link not in queue:queue.append(link)
        except Exception as e:ERRORS.append({'url':url,'stage':'discovery','error':str(e)})
        print('DISCOVER Yamaha',len(seen),'pages;',len(queue),'remaining',flush=True)
    return [('Honda',u)for u in hondas]+[('Yamaha',u)for u in c.unique(yamaha)]

def run(task):
    brand,url=task
    try:
        p,coverage=honda_all(url)if brand=='Honda'else yamaha_all(url)
        with LOCK:COVERAGE.append(coverage)
        print('CRAWLED',brand,p['name'],len(p['variants']),'variants',flush=True)
        return p
    except Exception as e:
        with LOCK:ERRORS.append({'url':url,'brand':brand,'stage':'product','error':str(e)})
        print('RETRY NEEDED',brand,url,str(e)[:120],flush=True)

def main():
    tasks=discover_japan()
    (c.OUT/'expansion-discovered.json').write_text(json.dumps(tasks,ensure_ascii=False,indent=2),encoding='utf-8')
    print('DISCOVERED',len(tasks),'official product/edition pages',flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:
        results=[p for p in pool.map(run,tasks)if p]
    merged={p['sku']:p for p in EXISTING}
    for p in results:merged[p['sku']]=p
    products=sorted(merged.values(),key=lambda p:(p['productType'],p['brand'],p['name']))
    slugs=set()
    for p in products:
        if p['slug']in slugs:p['slug']+='-'+p['sku'].lower()
        slugs.add(p['slug'])
    (c.OUT/'products.json').write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding='utf-8')
    old_images=json.loads((c.OUT/'images.json').read_text(encoding='utf-8'))
    (c.OUT/'images.json').write_text(json.dumps(old_images+c.image_report,ensure_ascii=False,indent=2),encoding='utf-8')
    (c.OUT/'expansion-coverage.json').write_text(json.dumps({'sourcePages':len(tasks),'completedPages':len(results),'coverage':COVERAGE,'errors':ERRORS},ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'products;',sum(len(p['variants'])for p in products),'variants',flush=True)

if __name__=='__main__':main()
