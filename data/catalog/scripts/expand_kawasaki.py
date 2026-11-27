import ast, concurrent.futures, hashlib, html, json, re, sys, urllib.parse
import crawl as c
from expand_catalog import short_code,finish
sys.stdout.reconfigure(encoding='utf-8')
BASE='https://kmv.kawasaki-global.com';ERRORS=[];COVERAGE=[]

def parse(url):
    page=c.soup(url)
    title=c.clean(page.title.get_text()).split('|')[0]
    title=re.sub(r'^Kawasaki\s+','',title,flags=re.I)
    sku='CAT-KAWASAKI-'+hashlib.sha256(url.encode()).hexdigest()[:10].upper()
    category='Xe tay ga'if'j125'in url else'Xe phân khối lớn'
    p=c.base(sku,'Kawasaki '+title,'Kawasaki',category,url,0);p['productType']='MOTORBIKE';p['priceKind']='Giá bán lẻ đề xuất tại Kawasaki Motors Việt Nam'
    p['description']=f'{p["name"]}. Mẫu xe, phiên bản, màu, giá đề xuất và thông số được lấy từ Kawasaki Motors Việt Nam. Ảnh gốc từ kho ảnh hãng; giá chưa bao gồm chi phí đăng ký. Tồn và số xe chỉ phục vụ chạy thử nội bộ.'
    links=c.unique(urllib.parse.urljoin(BASE,a['href'])for a in page.select('a[href]')if a['href'].startswith(urllib.parse.urlsplit(url).path+'/'))
    links=[u for u in links if re.search(r'/20\d{2}-[^/]+$',u)]
    if not links:links=[url]
    expected=0;p['specLabels']={}
    for edition in links:
        detail=c.soup(edition);text=str(detail)
        match=re.search(r'let vehicleColors\s*=\s*(\[.*?\])',text,re.S)
        root=re.search(r'spinner\.productFolder\s*=\s*"([^"]+)"',text)
        if match and root:
            colors=ast.literal_eval(match.group(1))
        else:
            colors=[]
            for selector in detail.select('.productColorSelector[data-photocolorid]'):
                ident=selector['data-photocolorid'];node=detail.select_one(f'.productColorPhoto[data-photocolorid="{ident}"] img')
                if node:colors.append({'colorName':selector.get('data-colorname')or node.get('alt'),'urls':[node.get('data-src')or node.get('src')]})
            if not colors:raise ValueError('No exact source color/photo data')
        expected+=len(colors)
        model=re.search(r"spinnerMetricsVN\s*=\s*'([^']+)'",text)
        edition_name=html.unescape(model.group(1))if model else title
        # The page's own main product price, independent of the navigation's other models.
        prices=[]
        for node in detail.select('li.list-inline-item .headThree'):
            if node.find_parent(['nav','header']):continue
            m=re.search(r'([\d.]+)\s*(?:₫|VNĐ|VND)',node.get_text(' ',strip=True))
            if m:prices.append(c.number(m.group(1)))
        price=prices[0]if prices else 0
        for col in colors:
            name=c.clean(html.unescape(col['colorName']));label=edition_name+' · '+name;code=short_code(label)
            pics=[]
            image_urls=col.get('urls')or[root.group(1)+'/'+col['colorFolder']+'/l_size/'+frame for frame in ['0_15.jpg','0_12.jpg']]
            for image_url in image_urls:
                local=c.save_image(image_url.split('?')[0],sku,'color:'+code)
                if local:pics.append(local)
            if not pics:raise ValueError('No high resolution source color '+name)
            p['colors'].append({'name':label[:80],'code':code,'hex':None,'image':pics[0],'gallery':pics})
            p['variants'].append({'sku':sku+'-'+hashlib.sha256(code.encode()).hexdigest()[:8].upper(),'name':label[:150],'colorCode':code,'colorName':label[:80],'size':None,'price':price,'stockTarget':2 if price else 0,'warrantyMonths':0})
            p['images'].extend(pics)
        if not p['specs']:
            for row in detail.select('table tr'):
                cols=row.select('td,th')
                if len(cols)!=2:continue
                key,value=(c.clean(x.get_text(' ',strip=True))for x in cols)
                if key and value:
                    sk=c.spec_key(key);p['specs'][sk]=value[:500];p['specLabels'][sk]=key
    return finish(p),expected,len(links)

def run(url):
    try:
        p,colors,editions=parse(url);COVERAGE.append({'brand':'Kawasaki','url':url,'sourceColors':colors,'importedColors':len(p['colors']),'editions':editions});print('CRAWLED Kawasaki',p['name'],len(p['colors']),'colors',flush=True);return p
    except Exception as e:ERRORS.append({'brand':'Kawasaki','url':url,'error':str(e)});print('RETRY NEEDED Kawasaki',url,str(e)[:100],flush=True)

if __name__=='__main__':
    page=c.soup(BASE+'/vi-vn/')
    links=c.unique(urllib.parse.urljoin(BASE,a['href'])for a in page.select('a[href]')if re.match(r'^/vi-vn/xe-mo-to/[^/]+/[^/]+/[^/]+$',a['href']))
    print('DISCOVERED',len(links),'Kawasaki model families',flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:products=[p for p in pool.map(run,links)if p]
    for file,data in [('expansion-kawasaki-products.json',products),('expansion-kawasaki-images.json',c.image_report),('expansion-kawasaki-coverage.json',{'sourcePages':len(links),'completedPages':len(products),'coverage':COVERAGE,'errors':ERRORS})]:
        (c.OUT/file).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SAVED',len(products),'Kawasaki models',flush=True)
