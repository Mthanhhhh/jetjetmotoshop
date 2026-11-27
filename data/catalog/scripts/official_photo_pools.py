import concurrent.futures,json,urllib.parse
import crawl as c
P=json.loads((c.OUT/'products.json').read_text(encoding='utf-8'))
def dat(p):
 slug=c.slug(p['name']);url='https://dat.bike/product/'+slug+'/'
 page=c.soup(url);urls=c.unique(a['href']for a in page.select('.woocommerce-product-gallery__wrapper a[href]'))
 images=[]
 for u in urls:
  local=c.save_image(u,p['sku'],'clean-manufacturer-product-gallery')
  if local:images.append({'imageUrl':u,'sourceUrl':url,'localPath':local})
 return {'sku':p['sku'],'name':p['name'],'manufacturer':'Dat Bike','sourceUrl':url,'images':images}
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool:results=list(pool.map(dat,[p for p in P if p['brand']=='Dat Bike']))
 (c.OUT/'clean-official-pools.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
 (c.OUT/'clean-official-image-manifest.json').write_text(json.dumps(c.image_report,ensure_ascii=False,indent=2),encoding='utf-8')
 print([(r['name'],len(r['images']))for r in results])
