import concurrent.futures,hashlib,json,re,sys,urllib.parse
import crawl as c
from expand_catalog import short_code,finish
sys.stdout.reconfigure(encoding='utf-8')
BASE='https://www.triumph-motorcycles.com.vn';ERRORS=[];COVERAGE=[]

def discover():
    queue=[BASE+'/mo-to'];seen=set();links=[]
    while queue:
        url=queue.pop(0)
        if url in seen:continue
        seen.add(url);page=c.soup(url)
        for a in page.select('a[href]'):
            href=a['href']
            if re.fullmatch(r'/?[a-z0-9-]+',href)and a.find('img'):links.append(urllib.parse.urljoin(BASE+'/',href))
            if 'page='in href and 'mo-to'in href:
                qs=urllib.parse.parse_qs(urllib.parse.urlsplit(href).query)
                if qs.get('page'):
                    nexturl=BASE+'/mo-to?page='+qs['page'][0]
                    if nexturl not in seen and nexturl not in queue:queue.append(nexturl)
    return c.unique(links)

def parse(url):
    page=c.soup(url);nodes=page.select('.color_item[data-colordesc][data-imglg]')
    if not nodes:raise ValueError('Not a motorcycle color page')
    name=c.clean(page.select_one('h1').get_text());sku='CAT-TRIUMPH-'+hashlib.sha256(url.encode()).hexdigest()[:10].upper()
    p=c.base(sku,'Triumph '+name,'Triumph','Xe phân khối lớn',url,0);p['productType']='MOTORBIKE';p['priceKind']='Giá niêm yết theo từng màu tại Triumph Motorcycles Việt Nam';p['description']=f'{p["name"]}. Màu, giá từng cấu hình, thông số và ảnh sản phẩm được lấy từ Triumph Motorcycles Việt Nam. Tồn và số xe là dữ liệu nội bộ chạy thử.';p['specLabels']={}
    for node in nodes:
        name=c.clean(node['data-colordesc']);code=short_code(name)
        if any(v['colorCode']==code for v in p['variants']):continue
        src=urllib.parse.urljoin(BASE,node['data-imglg']);local=c.save_image(src,sku,'color:'+code)
        if not local:raise ValueError('No original source image >=600px for '+name)
        price=c.number(node.get('data-price'));hexv=re.search(r'#[a-fA-F0-9]{6}',str(node))
        p['colors'].append({'name':name[:80],'code':code,'hex':hexv.group()if hexv else None,'image':local,'gallery':[local]})
        p['variants'].append({'sku':sku+'-'+hashlib.sha256(code.encode()).hexdigest()[:8].upper(),'name':name[:150],'colorCode':code,'colorName':name[:80],'size':None,'price':price,'stockTarget':2 if price else 0,'warrantyMonths':0});p['images'].append(local)
    for row in page.select('table tr'):
        cols=row.select('td,th')
        if len(cols)!=2:continue
        key,value=(c.clean(x.get_text(' ',strip=True))for x in cols)
        if key and value:
            sk=c.spec_key(key);p['specs'][sk]=value[:500];p['specLabels'][sk]=key
    return finish(p),len({x['data-colordesc']for x in nodes})

def run(url):
    try:
        p,count=parse(url);COVERAGE.append({'brand':'Triumph','url':url,'sourceColors':count,'importedColors':len(p['colors'])});print('CRAWLED Triumph',p['name'],len(p['colors']),'colors',flush=True);return p
    except Exception as e:ERRORS.append({'url':url,'error':str(e)});print('RETRY NEEDED Triumph',url,str(e)[:100],flush=True)

if __name__=='__main__':
    tasks=discover();print('DISCOVERED',len(tasks),'Triumph model links',flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:products=[p for p in pool.map(run,tasks)if p]
    for name,data in [('expansion-triumph-products.json',products),('expansion-triumph-images.json',c.image_report),('expansion-triumph-coverage.json',{'sourcePages':len(tasks),'completedPages':len(products),'coverage':COVERAGE,'errors':ERRORS})]:(c.OUT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'Triumph models',flush=True)
