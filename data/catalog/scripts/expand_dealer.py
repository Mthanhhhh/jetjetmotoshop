"""Crawl the entire public retailer catalog, including every real variation and original image."""
import concurrent.futures, hashlib, html, json, re, sys, urllib.parse
import crawl as c
from expand_catalog import short_code,finish
sys.stdout.reconfigure(encoding='utf-8')
ITEMS=json.loads((c.OUT/'dealer-source-products.json').read_text(encoding='utf-8'))
OFFICIAL=json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))
ERRORS=[];COVERAGE=[]
BRANDS={'Honda','Yamaha','Suzuki','Kawasaki','Vinfast','Zontes','SYM','KYMCO','GPX','TVS','Dat Bike','Powelldd','Dibao','Halim','Benelli','Royal Enfield','Vespa','Piaggio','BMW','Ducati','KTM'}

def walk(value):
    if isinstance(value,dict):
        yield value
        for v in value.values():yield from walk(v)
    elif isinstance(value,list):
        for v in value:yield from walk(v)

def parse(item):
    url=item['permalink'];page=c.soup(url)
    brands=[g['name']for g in item['categories']if g['name']in BRANDS]
    if not brands:
        prefix=urllib.parse.urlsplit(url).path.strip('/').split('/')[0]
        brands=[b for b in BRANDS if c.slug(b)==prefix]
    if not brands:raise ValueError('Unrecognized motorcycle brand')
    brand={'Vinfast':'VinFast','Powelldd':'POWELLDD'}.get(brands[0],brands[0])
    name=html.unescape(item['name']);sku='CAT-MLM-'+str(item['id'])
    attrs={a['name']:a for a in item.get('attributes',[])}
    facts={a['name']:c.clean(', '.join(t['name']for t in a.get('terms',[])))for a in item.get('attributes',[])if not a.get('has_variations')}
    vehicle=facts.get('Loại xe','')
    category='Xe đạp điện'if'đạp điện'in vehicle.lower()else'Xe điện'if'điện'in vehicle.lower()else'Xe số'if'xe số'in vehicle.lower()else'Xe tay ga'if'ga'in vehicle.lower()else'Xe côn tay'
    p=c.base(sku,name,brand,category,url,0);p['productType']='MOTORBIKE';p['priceKind']='Giá niêm yết tại Minh Long Motor; đối chiếu điều kiện pin/phiên bản tại nguồn'
    p['description']=f'{name}. Phiên bản, màu, ảnh gốc và thông tin được lấy từ trang sản phẩm của Minh Long Motor. Giá tại nguồn có thể khác giá đề xuất của hãng; tồn và số xe trong dự án là dữ liệu nội bộ chạy thử.'
    p['specLabels']={}
    for label,value in facts.items():
        if not value:continue
        key=c.spec_key(label);p['specs'][key]=value[:500];p['specLabels'][key]=label
    warranty=re.search(r'(\d+)\s*tháng',facts.get('Chính sách',''),re.I)
    months=int(warranty.group(1))if warranty else 0
    labelmap={}
    for a in item.get('attributes',[]):
        for term in a.get('terms',[]):labelmap[(a['name'],term['slug'])]=html.unescape(term['name'])
    priced={};schema_images={}
    for script in page.select('script[type="application/ld+json"]'):
        try:data=json.loads(script.get_text())
        except Exception:continue
        for node in walk(data):
            if node.get('@type')!='Product' or 'offers'not in node:continue
            offer=node['offers'];offer=offer[0]if isinstance(offer,list)and offer else offer
            if not isinstance(offer,dict):continue
            key=tuple(sorted(urllib.parse.parse_qsl(urllib.parse.urlsplit(offer.get('url','')).query)))
            if key:
                priced[key]=c.number(offer.get('price'));schema_images[key]=node.get('image')
    expected=len(item.get('variations',[]))
    variations=item.get('variations',[]) or [{'id':item['id'],'attributes':[]}]
    for v in variations:
        values=v.get('attributes',[])
        labels=[labelmap.get((a['name'],a['value']),(a['value']or'Phiên bản tại nguồn').replace('-',' '))for a in values]
        label=c.clean(' · '.join(labels))or'Phiên bản tại nguồn'
        code=short_code(label)
        query={}
        for a in values:
            taxonomy=attrs.get(a['name'],{}).get('taxonomy')
            if taxonomy:query['attribute_'+taxonomy]=a['value']
        key=tuple(sorted(query.items()))
        price=priced.get(key,c.number(item['prices']['price']))
        images=[a['href']for a in page.select(f'a.variation-image[data-variation="{v["id"]}"][href]')]
        if not images and schema_images.get(key):images=[schema_images[key]]
        if not images and len(variations)==1:images=[i['src']for i in item['images']]
        if not images:raise ValueError('Missing exact source variation image '+label)
        pics=[]
        for image in c.unique(images)[:3]:
            local=c.save_image(image,sku,'variation:'+str(v['id']))
            if local:pics.append(local)
            if len(pics)>=2:break
        if not pics:raise ValueError('No original image >=600px for '+label)
        p['colors'].append({'name':label[:80],'code':code,'hex':None,'image':pics[0],'gallery':pics})
        p['variants'].append({'sku':sku+'-V'+str(v['id']),'name':label[:150],'colorCode':code,'colorName':label[:80],'size':None,'price':price,'stockTarget':2 if price>0 else 0,'warrantyMonths':months})
        p['images'].extend(pics)
    if not p['variants']:raise ValueError('No usable source variations')
    p=finish(p)
    if p['price']==0:p['priceKind']='Có phiên bản chưa công bố giá: liên hệ cửa hàng, không đặt mua giá 0'
    return p,expected

def duplicate_official(item):
    brands=[g['name']for g in item['categories']]
    if not any(b in brands for b in ['Honda','Yamaha','SYM']):return False
    text=c.slug(html.unescape(item['name'])).replace('-','')
    for p in OFFICIAL:
        if p['brand']not in brands:continue
        # The official model link provides the family, independent of marketing edition words.
        raw=urllib.parse.urlsplit(p['sourceUrl']).path.rstrip('/').rsplit('/',1)[-1]
        raw=re.sub(r'(?:-phien-ban|-mau-moi|-hoan-toan-moi|\d{4}).*','',raw)
        for prefix in [p['brand'].lower()+'-','xe-']:raw=raw.removeprefix(prefix)
        family=raw.replace('-','')
        if len(family)>3 and family in text:return True
    return False

def run(item):
    try:
        p,count=parse(item);COVERAGE.append({'brand':p['brand'],'url':p['sourceUrl'],'sourceVariations':count,'importedVariations':len(p['variants'])})
        print('CRAWLED RETAIL',p['brand'],p['name'],len(p['variants']),'variants',flush=True);return p
    except Exception as e:ERRORS.append({'url':item['permalink'],'id':item['id'],'error':str(e)});print('RETRY NEEDED RETAIL',item['name'],str(e)[:120],flush=True)

if __name__=='__main__':
    tasks=[p for p in ITEMS if not duplicate_official(p)]
    print('Retail catalog',len(ITEMS),'models;',len(tasks),'additional models; official duplicates retained at official source',flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:products=[p for p in pool.map(run,tasks)if p]
    for name,data in [('expansion-dealer-products.json',products),('expansion-dealer-images.json',c.image_report),('expansion-dealer-coverage.json',{'sourcePages':len(tasks),'officialDuplicates':len(ITEMS)-len(tasks),'completedPages':len(products),'coverage':COVERAGE,'errors':ERRORS})]:
        (c.OUT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'retailer models',flush=True)
