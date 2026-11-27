"""Source every published model and color from SYM, KYMCO and YADEA product pages."""
import concurrent.futures, hashlib, json, re, socket, sys, urllib.parse
import crawl as c
from expand_catalog import short_code,finish
sys.stdout.reconfigure(encoding='utf-8')
ERRORS=[];COVERAGE=[]

def make(brand,url,page):
    heading=page.select_one('h1')
    if heading is None:raise ValueError('No product heading')
    name=c.clean(heading.get_text(' ',strip=True))
    if brand.lower() not in name.lower():name=brand+' '+name
    category='Xe điện' if brand=='YADEA' else 'Xe số' if any(x in url for x in ['galaxy','elegant','angela','angel','visar']) else 'Xe côn tay' if 'kpipe'in url else 'Xe tay ga'
    sku='CAT-'+brand+'-'+hashlib.sha256(url.encode()).hexdigest()[:12].upper()
    p=c.base(sku,name,brand,category,url,0);p['productType']='MOTORBIKE';p['priceKind']='Giá niêm yết trên trang chính thức của hãng'
    p['description']=f'{name}. Phiên bản, màu, ảnh sản phẩm và thông số được đối chiếu từ trang chính thức {brand}. Giá là giá tại nguồn, chưa bao gồm chi phí đăng ký; tồn kho là dữ liệu nội bộ chạy thử.'
    p['specLabels']={}
    for row in page.select('table tr'):
        cols=row.select('td,th')
        if len(cols)!=2:continue
        label,value=(c.clean(x.get_text(' ',strip=True))for x in cols)
        if not label or not value or label.lower()in ['hạng mục','thông số kỹ thuật']:continue
        key=c.spec_key(label);p['specs'][key]=value[:500];p['specLabels'][key]=label
    return p

def color(p,name,images,price,hexvalue=None):
    code=short_code(name)
    if any(v['colorCode']==code for v in p['variants']):return
    pics=[]
    for src in c.unique(images)[:3]:
        local=c.save_image(src,p['sku'],'color:'+code)
        if local and local not in pics:pics.append(local)
        if len(pics)>=2:break
    if not pics:raise ValueError('No original image >=600px for color '+name)
    if price and price<1000000:raise ValueError('Invalid source motorcycle price')
    p['colors'].append({'name':name,'code':code,'hex':hexvalue,'image':pics[0],'gallery':pics})
    p['variants'].append({'sku':p['sku']+'-'+hashlib.sha256(code.encode()).hexdigest()[:8].upper(),'name':name,'colorCode':code,'colorName':name,'size':None,'price':price,'stockTarget':2 if price else 0,'warrantyMonths':0})
    p['images'].extend(pics)

def sym(url):
    page=c.soup(url);p=make('SYM',url,page);nodes=page.select('.color-box-product-detail');seen=set()
    for node in nodes:
        a=node.select_one('a[data-desc]')
        if a is None:continue
        label=c.clean(a.get('data-desc'));target=node.get('data-href')or a.get('href')
        if target in seen:continue
        seen.add(target);panel=page.select_one(target)
        if panel is None:raise ValueError('Missing color panel '+label)
        imgs=[urllib.parse.urljoin(url,x['href'])for x in panel.select('a[href]')if re.search(r'\.(png|jpg|jpeg|webp)',x['href'],re.I)]
        # A representative 3/4 view plus the adjacent original frame.
        if len(imgs)>8:imgs=imgs[2:4]+imgs[:2]
        h=re.search(r'#[a-fA-F0-9]{6}',str(a))
        color(p,label,imgs,c.number(a.get('data-price')),h.group()if h else None)
    if not p['variants']:raise ValueError('No source color variants')
    return finish(p),len(seen)

def kymco(url):
    page=c.soup(url);p=make('KYMCO',url,page);text=str(page)
    dirs=re.findall(r'img_dir\.push\("([^"]+)"\)',text)
    nodes=page.select('.select-color .color');prices=page.select('.price-box .price')
    names={'mau-bac':'Bạc','mau-trang':'Trắng','den-nham':'Đen nhám','xanh-nham':'Xanh nhám','den':'Đen','do':'Đỏ','xanh':'Xanh','trang':'Trắng','xam':'Xám','vang':'Vàng','xanh-duong':'Xanh dương','xanh-den':'Xanh đen','xanh-reu':'Xanh rêu','do-den':'Đỏ đen','xam-den':'Xám đen','bac-den':'Bạc đen'}
    for i,node in enumerate(nodes):
        idx=int(node.get('data-id',i));directory=dirs[idx]if idx<len(dirs)else None
        if not directory:raise ValueError('No original image directory')
        key=urllib.parse.unquote(directory.rstrip('/').rsplit('/',1)[-1]);label=names.get(key,key.replace('-',' ').capitalize())
        # Keep the exact original color identifier as traceable source metadata.
        h=re.search(r'#[a-fA-F0-9]{6}',node.get('style',''))
        price=c.number(prices[idx].get_text())if idx<len(prices)else c.number(prices[0].get_text())
        color(p,label,[directory+'2.png',directory+'3.png',directory+'1.png'],price,h.group()if h else None)
    if not p['variants']:raise ValueError('No priced KYMCO colors')
    return finish(p),len(nodes)

def yadea(url):
    page=c.soup(url);p=make('YADEA',url,page)
    price_node=page.select_one('.product__variation-price .amount')or page.select_one('.price .amount')or page.select_one('.amount')
    price=c.number(price_node.get_text())if price_node else 0
    nodes=page.select('.vii-product-color-dots__item[data-dot-index]')
    for node in nodes:
        idx=node.get('data-dot-index');name=c.clean(node.get('aria-label')or node.get_text(' ',strip=True))
        imgs=page.select(f'.vii-product-gallery-color__image-item[data-color-index="{idx}"] img')
        urls=[x.get('data-src')or x.get('src')for x in imgs]
        h=re.search(r'#[a-fA-F0-9]{6}',node.get('style',''))
        color(p,name,urls,price,h.group()if h else None)
    for node in page.select('.vii-product-h-specs > div'):
        name=node.select_one('.name');value=node.select_one('.value')
        if name and value:
            label=c.clean(name.get_text());key=c.spec_key(label);p['specs'][key]=c.clean(value.get_text());p['specLabels'][key]=label
    if not p['variants']:raise ValueError('Need source-specific YADEA gallery parser')
    return finish(p),len(nodes)

def discover():
    tasks=[]
    sources=[('SYM','https://www.sym.com.vn/san-pham'),('KYMCO','https://kymco.com.vn/san-pham'),('YADEA','https://www.yadea.com.vn/')]
    for brand,url in sources:
        page=c.soup(url)
        links=c.unique(urllib.parse.urljoin(url,a['href']).replace('https://www.kymco.com.vn','https://kymco.com.vn')for a in page.select('a[href]')if re.search(r'/san-pham/[^/?#]+\.html',a['href'])or brand=='YADEA'and re.search(r'/san-pham/[^/?#]+/?$',a['href']))
        if brand=='YADEA':
            listings=c.unique(urllib.parse.urljoin(url,a['href'])for a in page.select('a[href]')if '/danh-muc-san-pham/'in a['href'])
            done=set()
            while listings:
                listing=listings.pop(0)
                if listing in done:continue
                done.add(listing)
                try:
                    lp=c.soup(listing)
                    links+=c.unique(urllib.parse.urljoin(url,a['href'])for a in lp.select('a[href]')if re.search(r'/san-pham/[^/?#]+/?$',a['href']))
                    for a in lp.select('.page-numbers[href]'):
                        u=urllib.parse.urljoin(listing,a['href'])
                        if u not in done and u not in listings:listings.append(u)
                except Exception as e:ERRORS.append({'brand':brand,'url':listing,'error':str(e)})
        tasks.extend((brand,u)for u in c.unique(links))
    return tasks

def run(task):
    brand,url=task
    try:
        p,expected={'SYM':sym,'KYMCO':kymco,'YADEA':yadea}[brand](url)
        COVERAGE.append({'brand':brand,'url':url,'sourceColors':expected,'importedColors':len(p['colors'])})
        print('CRAWLED',brand,p['name'],len(p['colors']),'colors',flush=True);return p
    except Exception as e:ERRORS.append({'brand':brand,'url':url,'error':str(e)});print('RETRY NEEDED',brand,url,str(e)[:100],flush=True)

if __name__=='__main__':
    tasks=discover();print('DISCOVERED',len(tasks),'other official model pages',flush=True)
    (c.OUT/'other-discovered.json').write_text(json.dumps(tasks,ensure_ascii=False,indent=2),encoding='utf-8')
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:products=[p for p in pool.map(run,tasks)if p]
    for name,data in [('expansion-other-products.json',products),('expansion-other-images.json',c.image_report),('expansion-other-coverage.json',{'sourcePages':len(tasks),'completedPages':len(products),'coverage':COVERAGE,'errors':ERRORS})]:
        (c.OUT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'models;',sum(len(p['variants'])for p in products),'colors',flush=True)
