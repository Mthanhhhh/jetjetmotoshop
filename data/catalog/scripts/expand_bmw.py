import concurrent.futures, hashlib, json, re, sys, urllib.parse
import crawl as c
from expand_catalog import short_code,finish
sys.stdout.reconfigure(encoding='utf-8')
BASE='https://www.bmw-motorcycles.vn';ERRORS=[];COVERAGE=[]

def parse(url):
    page=c.soup(url);title=page.select_one('.cm-product-stage__product-name')
    name=c.clean(title.get_text())if title else c.clean(page.title.get_text()).split('|')[0]
    price_node=page.select_one('.cm-product-stage__price-value')
    price=c.number(price_node.get_text())if price_node else 0
    sku='CAT-BMW-'+hashlib.sha256(url.encode()).hexdigest()[:10].upper()
    p=c.base(sku,'BMW '+name,'BMW Motorrad','Xe tay ga'if'urban_mobility'in url else'Xe phân khối lớn',url,price);p['productType']='MOTORBIKE'
    p['priceKind']='Giá khởi điểm BMW Motorrad Việt Nam; màu/gói tùy chọn chưa công bố phụ thu cần liên hệ báo giá'
    p['description']=f'{p["name"]}. Mẫu xe, màu và ảnh gốc từ BMW Motorrad Việt Nam. Giá khởi điểm được áp dụng cho cấu hình cơ bản; các cấu hình chưa có giá riêng cần quản lý xác nhận báo giá. Tồn và số xe là dữ liệu nội bộ chạy thử.'
    expected=0
    for root in page.select('.softconfiguratoritems'):
        previews=root.select('.softconfiguratoritem_preview_image_loader .image-loader');images=root.select('.softconfiguratoritem_product_image_loader .image-loader')
        if len(previews)!=len(images):raise ValueError('Color/media mapping does not match')
        expected+=len(previews)
        for i,(preview,image)in enumerate(zip(previews,images)):
            label=c.clean(preview.get('data-alt')or preview.select_one('.preview-caption').get_text());code=short_code(label)
            if any(v['colorCode']==code for v in p['variants']):continue
            src=urllib.parse.urljoin(BASE,image['data-src']);local=c.save_image(src,sku,'color:'+code)
            if not local:raise ValueError('No high resolution image '+label)
            p['colors'].append({'name':label[:80],'code':code,'hex':None,'image':local,'gallery':[local]})
            vprice=price if i==0 else 0
            p['variants'].append({'sku':sku+'-'+hashlib.sha256(code.encode()).hexdigest()[:8].upper(),'name':label[:150],'colorCode':code,'colorName':label[:80],'size':None,'price':vprice,'stockTarget':2 if vprice else 0,'warrantyMonths':0});p['images'].append(local)
    if not p['variants']:raise ValueError('No exact color configurator')
    p['specLabels']={}
    href=page.select_one('[data-href*="technicaldata"]')
    specs=c.soup(urllib.parse.urljoin(BASE,href['data-href']))if href else page
    for row in specs.select('table tr'):
        cols=row.select('td,th')
        if len(cols)!=2:continue
        label,value=(c.clean(x.get_text(' ',strip=True))for x in cols)
        if label and value:
            key=c.spec_key(label);p['specs'][key]=value[:500];p['specLabels'][key]=label
    p=finish(p);p['price']=min((v['price']for v in p['variants']if v['price']>0),default=0)
    return p,expected

def run(url):
    try:
        p,count=parse(url);COVERAGE.append({'brand':'BMW Motorrad','url':url,'sourceColors':count,'importedColors':len(p['colors'])});print('CRAWLED BMW',p['name'],len(p['colors']),'colors',flush=True);return p
    except Exception as e:ERRORS.append({'brand':'BMW Motorrad','url':url,'error':str(e)});print('RETRY NEEDED BMW',url,str(e)[:100],flush=True)

if __name__=='__main__':
    page=c.soup(BASE+'/vi/models/modeloverview.html')
    links=c.unique(urllib.parse.urljoin(BASE,a['href'])for a in page.select('a[href]')if re.search(r'/vi/models/[^/]+/[^/]+\.html$',a['href']))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:products=[p for p in pool.map(run,links)if p]
    for file,data in [('expansion-bmw-products.json',products),('expansion-bmw-images.json',c.image_report),('expansion-bmw-coverage.json',{'sourcePages':len(links),'completedPages':len(products),'coverage':COVERAGE,'errors':ERRORS})]:
        (c.OUT/file).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'BMW models',flush=True)
