"""Crawl the authorized retailer's full model/color listings and group real color SKUs by edition."""
import concurrent.futures, hashlib, html, json, re, sys, urllib.parse
import crawl as c
from expand_catalog import short_code,finish
from expand_dealer import walk
sys.stdout.reconfigure(encoding='utf-8')
BASE='https://muaxuan.com.vn';ERRORS=[];COVERAGE=[]
FAMILIES=r'(?:vespa-|piaggio-)?(?:primavera|sprint|liberty|medley|beverly|mp3|gts|gtv|sei-giorni|946)'

def discover():
    root=c.soup(BASE+'/');queue=c.unique(urllib.parse.urljoin(BASE,a['href'])for a in root.select('a[href]')if '/product-category/'in a['href']);seen=set();products=[]
    while queue:
        url=queue.pop(0).split('#')[0]
        if url in seen:continue
        seen.add(url)
        page=c.soup(url)
        for a in page.select('a[href]'):
            link=urllib.parse.urljoin(BASE,a['href']).split('#')[0]
            path=urllib.parse.urlsplit(link).path
            if re.match('/product/'+FAMILIES,path):products.append(link)
        for a in page.select('.page-numbers[href]'):
            link=urllib.parse.urljoin(url,a['href'])
            if link not in seen and link not in queue:queue.append(link)
    return c.unique(products)

def parse(url):
    page=c.soup(url);name=c.clean(page.select_one('h1').get_text())
    product=None
    for script in page.select('script[type="application/ld+json"]'):
        try:data=json.loads(script.get_text())
        except Exception:continue
        for x in walk(data):
            if x.get('@type')=='Product'and x.get('offers'):product=x
    if product is None:raise ValueError('No product price schema')
    offer=product['offers'];offer=offer[0]if isinstance(offer,list)else offer
    price=c.number(offer.get('price')or offer.get('lowPrice'))
    brand='Piaggio'if any(t in name.lower()for t in ['liberty','medley','beverly','mp3'])else'Vespa'
    match=re.match(r'^(.*?\b(?:125|150|180|200|300|310|350|400|500|530)\b(?:\s*(?:ABS|HPE|Euro[45]))?)(?:\s+(.+))?$',name,re.I)
    edition=c.clean(match.group(1))if match else name
    label=c.clean(match.group(2))if match and match.group(2)else name
    sku='CAT-'+brand.upper()+'-'+hashlib.sha256(c.slug(edition).encode()).hexdigest()[:11].upper()
    pics=[]
    sources=[a['href']for a in page.select('.woocommerce-product-gallery__image a[href]')]
    if not sources:
        images=product.get('image',[]);images=[images]if isinstance(images,(str,dict))else images
        sources=[i.get('url')if isinstance(i,dict)else i for i in images]
    for src in c.unique(sources)[:3]:
        local=c.save_image(src,sku,'color:'+short_code(label))
        if local:pics.append(local)
        if len(pics)>=2:break
    if not pics:raise ValueError('No original retailer photo >=600px')
    facts={};labels={}
    for row in page.select('table tr'):
        cols=row.select('td,th')
        if len(cols)!=2:continue
        k,v=(c.clean(x.get_text(' ',strip=True))for x in cols)
        if k and v and len(k)<140:
            key=c.spec_key(k);facts[key]=v[:500];labels[key]=k
    return {'sku':sku,'brand':brand,'edition':edition,'color':label,'price':price,'images':pics,'url':url,'specs':facts,'specLabels':labels}

def run(url):
    try:
        p=parse(url);COVERAGE.append({'brand':p['brand'],'url':url,'color':p['color'],'price':p['price']});print('CRAWLED',p['brand'],p['edition'],p['color'],flush=True);return p
    except Exception as e:ERRORS.append({'url':url,'error':str(e)});print('RETRY NEEDED Vespa/Piaggio',url,str(e)[:100],flush=True)

if __name__=='__main__':
    tasks=discover();print('DISCOVERED',len(tasks),'retailer color/edition pages',flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:items=[p for p in pool.map(run,tasks)if p]
    grouped={}
    for item in items:
        if item['sku']not in grouped:
            name=item['edition']
            if item['brand'].lower()not in name.lower():name=item['brand']+' '+name
            p=c.base(item['sku'],name,item['brand'],'Xe tay ga',item['url'],item['price']);p['productType']='MOTORBIKE';p['priceKind']='Giá niêm yết tại đại lý Piaggio/Vespa Mùa Xuân';p['specs']=item['specs'];p['specLabels']=item['specLabels'];p['description']=f'{name}. Phiên bản, màu, giá và ảnh gốc từ đại lý Piaggio/Vespa Mùa Xuân. Giá từng màu được đối chiếu riêng; tồn và số xe là dữ liệu nội bộ chạy thử.';p['variantSources']=[];grouped[item['sku']]=p
        p=grouped[item['sku']];code=short_code(item['color'])
        if any(v['colorCode']==code for v in p['variants']):code=short_code(item['color']+'-'+hashlib.sha256(item['url'].encode()).hexdigest()[:5])
        p['colors'].append({'name':item['color'][:80],'code':code,'hex':None,'image':item['images'][0],'gallery':item['images']})
        p['variants'].append({'sku':item['sku']+'-'+hashlib.sha256(item['url'].encode()).hexdigest()[:8].upper(),'name':item['edition']+' · '+item['color'],'colorCode':code,'colorName':item['color'][:80],'size':None,'price':item['price'],'stockTarget':2 if item['price']else 0,'warrantyMonths':0})
        p['images']+=item['images'];p['variantSources'].append({'colorCode':code,'url':item['url']})
    products=[finish(p)for p in grouped.values()]
    for file,data in [('expansion-vespa-products.json',products),('expansion-vespa-images.json',c.image_report),('expansion-vespa-coverage.json',{'sourcePages':len(tasks),'completedPages':len(items),'groupedModels':len(products),'coverage':COVERAGE,'errors':ERRORS})]:
        (c.OUT/file).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'editions;',len(items),'source color pages',flush=True)
