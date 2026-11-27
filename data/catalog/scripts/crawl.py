"""Collect factual catalog data and original product images from public source pages."""
from __future__ import annotations
import concurrent.futures, hashlib, io, json, re, sys, threading, time, unicodedata, urllib.parse, urllib.request, socket
from datetime import datetime
from pathlib import Path
from bs4 import BeautifulSoup
from PIL import Image
_socket_getaddrinfo = socket.getaddrinfo
def _ipv4_source_lookup(host, port, family=0, type=0, proto=0, flags=0):
 return _socket_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
socket.getaddrinfo = _ipv4_source_lookup
sys.stdout.reconfigure(encoding="utf-8")
ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/"data/catalog"; CACHE=ROOT/".runtime/catalog-cache"; ASSETS=OUT/"images"
CACHE.mkdir(parents=True,exist_ok=True);ASSETS.mkdir(parents=True,exist_ok=True)
NOW=datetime.now().astimezone().isoformat()
lock=threading.Lock();next_request=0.0
image_report=[];errors=[]
def slug(s):
 s=unicodedata.normalize("NFKD",s.replace("đ","d").replace("Đ","D")).encode("ascii","ignore").decode().lower()
 return re.sub(r"[^a-z0-9]+","-",s).strip("-")
def clean(s):return re.sub(r"\s+"," ",s or "").strip()
def fetch(url,binary=False):
 global next_request
 key=hashlib.sha256(url.encode()).hexdigest()
 file=CACHE/(key+(".bin" if binary else ".html"))
 if file.exists():return file.read_bytes()
 with lock:
  delay=max(0,next_request-time.monotonic());next_request=max(next_request,time.monotonic())+.4
 if delay:time.sleep(delay)
 request=urllib.request.Request(urllib.parse.quote(url,safe=":/?#[]@!$&'()*+,;=%"),headers={"User-Agent":"Mozilla/5.0 (compatible; MotoShopAcademicCatalog/1.0)","Accept":"image/avif,image/webp,image/*,*/*;q=0.8" if binary else "text/html,application/xhtml+xml"})
 with urllib.request.urlopen(request,timeout=30)as response:raw=response.read()
 file.write_bytes(raw);return raw
def soup(url):return BeautifulSoup(fetch(url),"html.parser")
def number(s):
 value=re.sub(r"\D","",str(s or ""))
 return int(value) if value else 0
def original(url):
 url=urllib.parse.urljoin("https://shop2banh.vn",url)
 if "shop2banh.vn/images/thumbs/" in url:return url.replace("/images/thumbs/","/images/")
 if "/wp-content/uploads/" in url:return re.sub(r"-\d{2,4}x\d{2,4}(?=\.[a-zA-Z]+(?:\?|$))","",url)
 if "yamaha-motor.com.vn" in url:return re.sub(r"-\d{2,4}x\d{2,4}(?=\.[a-zA-Z]+(?:\?|$))","",url)
 return url
def save_image(url,sku,role):
 candidates=list(dict.fromkeys([original(url),url]))
 for candidate in candidates:
  try:
   raw=fetch(candidate,True)
   with Image.open(io.BytesIO(raw))as image:w,h=image.size;fmt=image.format
   if max(w,h)<600:raise ValueError(f"Image too small: {w}x{h}")
   ext={"JPEG":"jpg","PNG":"png","WEBP":"webp","AVIF":"avif"}.get(fmt,"jpg")
   digest=hashlib.sha256(raw).hexdigest()
   filename=digest[:18]+"."+ext
   folder=ASSETS/sku.lower();folder.mkdir(exist_ok=True)
   path=folder/filename
   if not path.exists():path.write_bytes(raw)
   local=f"/catalog/{sku.lower()}/{filename}"
   with lock:image_report.append({"productSku":sku,"role":role,"sourceUrl":candidate,"localPath":local,"width":w,"height":h,"bytes":len(raw),"sha256":digest})
   return local
  except Exception:pass
 return None
def unique(values):return list(dict.fromkeys(v for v in values if v))
def spec_key(label):
 parts=slug(label).split("-");key=parts[0]+"".join(p.title() for p in parts[1:])
 return key[:45] or "spec"
def base(sku,name,brand,category,source,price):
 return {"sku":sku,"name":clean(name)[:200],"slug":slug(name),"brand":brand,"brandSlug":slug(brand),"category":category,"categorySlug":slug(category),"productType":"ACCESSORY","price":price,"sourceUrl":source,"sourceName":urllib.parse.urlparse(source).netloc,"retrievedAt":NOW,"priceKind":"Giá niêm yết tại nguồn","stockKind":"Tồn chạy thử nội bộ, không phải tồn kho của nguồn","specs":{},"description":"","features":[],"colors":[],"variants":[],"images":[]}
def product_schema(page):
 for script in page.select('script[type="application/ld+json"]'):
  try:
   text=script.get_text().strip()
   try:obj=json.loads(text)
   except json.JSONDecodeError:obj=json.loads(text,strict=False)
   for item in obj if isinstance(obj,list) else [obj]:
    if item.get("@type")=="Product":return item
  except Exception:continue
 raise ValueError("No product schema")
def shop_product(url,category):
 page=soup(url);schema=product_schema(page);offer=schema.get("offers",{})
 if isinstance(offer,list):offer=offer[0]
 price=number(offer.get("price"))
 if not price:raise ValueError("No listed price")
 ident=str(schema.get("sku")or re.search(r"-(\d+)\.html",url).group(1))
 brand=schema.get("brand",{});brand=brand.get("name","") if isinstance(brand,dict)else str(brand)
 if not brand or brand.lower()in ["shop2banh","shop2banh.vn"]:raise ValueError("No manufacturer brand")
 p=base("CAT-S2B-"+ident,schema["name"],brand,category,url,price)
 description=BeautifulSoup(schema.get("description",""),"html.parser").get_text(" ",strip=True)
 # Factual values are extracted; marketing descriptions/reviews are not copied.
 facts={}
 for pattern,key in [(r"\b(?:API\s+[A-Z]{1,3})\b","api"),(r"\bJASO\s+[A-Z0-9]+\b","jaso"),(r"\b\d{1,2}W[- ]?\d{2}\b","viscosity"),(r"\b(?:0[.,]\d+|1[.,]2|1|4|5)\s*(?:lít|lit|L)\b","volume")]:
  found=re.search(pattern,p["name"]+" "+description,re.I)
  if found:facts[key]=clean(found.group())
 p["specs"]=facts
 p["description"]=f'{p["name"]} thuộc nhóm {category.lower()}, thương hiệu {brand}. Giá và thông tin sản phẩm được đối chiếu từ trang bán hàng của Shop2Banh.'
 gallery=[i.get("data-src")or i.get("src") for i in page.select("img.s2b-big-img")]
 if not gallery:
  gallery=[schema.get("image")] if isinstance(schema.get("image"),str) else schema.get("image",[])
 gallery=unique(gallery+[schema.get("image") if isinstance(schema.get("image"),str)else None])
 for i,image in enumerate(gallery[:3]):
  local=save_image(image,p["sku"],"primary" if not p["images"] else "gallery")
  if local and local not in p["images"]:p["images"].append(local)
  if len(p["images"])>=2:break
 if not p["images"]:raise ValueError("No product image >=600px")
 p["thumbnailUrl"]=p["images"][0]
 p["variants"]=[{"sku":p["sku"]+"-STD","name":"Đúng mã sản phẩm","colorCode":None,"colorName":None,"size":None,"price":price,"stockTarget":20,"warrantyMonths":0}]
 p["stockQuantity"]=20
 return p
def honda_product(url):
 page=soup(url)
 og=page.select_one('meta[property="og:title"]')
 title=clean(og.get("content","")) if og else clean(page.title.get_text()) if page.title else ""
 if not title or title.lower().startswith("honda |"):title=urllib.parse.urlparse(url).path.rsplit("/",1)[-1].replace("-"," ").title()
 title=re.sub(r"(?i)^Honda\s*[|–-]\s*Xe máy\s*[|–-]\s*","",title)
 if "honda"not in title.lower():title="Honda "+title
 ident=slug(urllib.parse.urlparse(url).path.rsplit("/",1)[-1])
 p=base("CAT-HONDA-"+ident.upper()[:45],title,"Honda","Xe tay ga",url,0)
 p["productType"]="MOTORBIKE";p["priceKind"]="Giá bán lẻ đề xuất của hãng"
 text=ident.lower()
 if any(x in text for x in ["wave","future","blade"]) and "air-blade"not in text:p["category"]="Xe số"
 if any(x in text for x in ["winner","cbr","cb150","cb350","cb500","rebel"]):p["category"]="Xe côn tay"
 p["categorySlug"]=slug(p["category"])
 for row in page.select(".row.spec-item"):
  k=row.select_one(".spec-item-label");v=row.select_one(".spec-item-value")
  if k and v:p["specs"][spec_key(k.get_text(" ",strip=True))]=clean(v.get_text(" ",strip=True))[:500]
 desktop=page.select_one("#motor-section-price-color .price_color_for_pc")or page.select_one("#motor-section-price-color")
 if not desktop:raise ValueError("No Honda price/color block")
 colors=desktop.select(".version-color")
 canvases=desktop.select(".canvas-image-360")
 prices=desktop.select(".proposal-price")
 seen=set()
 for i,color in enumerate(colors):
  index=color.get("data-index",str(i))
  if index in seen:continue
  seen.add(index)
  label=clean(color.select_one(".color-text").get_text(" ",strip=True)) if color.select_one(".color-text")else""
  version=clean(color.get("data-label_model",""))
  canvas=next((a for a in canvases if a.find_parent(class_="motor-360-container").get("data-index")==index),None)
  if canvas:
   frames=json.loads(canvas.get("data-image","[]"))
  else:
   container=next((a for a in desktop.select(".motor-360-container")if a.get("data-index")==index),None)
   img=container.select_one(".motor-360-img img")if container else None
   frames=[img.get("src")]if img else []
  if not frames:continue
  pr=prices[min(i,len(prices)-1)] if prices else None
  price=number(pr.get_text(" ",strip=True)) if pr else 0
  if not price:continue
  code=slug(version+" "+label)[:70]
  local=save_image(frames[0],p["sku"],"color:"+code)
  if not local:continue
  more=save_image(frames[min(2,len(frames)-1)],p["sku"],"angle:"+code)
  hexmatch=re.search(r"#[0-9a-fA-F]{6}",str(color))
  pics=unique([local,more])
  p["colors"].append({"name":label,"code":code,"hex":hexmatch.group()if hexmatch else None,"image":local,"gallery":pics})
  p["variants"].append({"sku":p["sku"]+"-C"+str(len(p["variants"])+1),"name":clean(version+" · "+label),"colorCode":code,"colorName":label,"size":None,"price":price,"stockTarget":2,"warrantyMonths":36})
  p["images"]+=pics
  # Collect every source color; no sampling cap.
 if not p["variants"]:raise ValueError("No usable priced Honda variant")
 p["price"]=min(v["price"]for v in p["variants"]);p["stockQuantity"]=sum(v["stockTarget"]for v in p["variants"])
 p["images"]=unique(p["images"]);p["thumbnailUrl"]=p["images"][0]
 p["description"]=f'{p["name"]}, mẫu {p["category"].lower()} của Honda. Màu xe, giá bán lẻ đề xuất và thông số được lấy từ trang Honda Việt Nam; giá chưa bao gồm chi phí đăng ký xe.'
 return p
def yamaha_product(url):
 page=soup(url);heading=page.select_one("h1")
 if not heading:raise ValueError("No Yamaha product title")
 title=clean(heading.get_text(" ",strip=True))
 p=base("CAT-YAMAHA-"+hashlib.sha256(url.encode()).hexdigest()[:10].upper(),"Yamaha "+title,"Yamaha","Xe tay ga",url,0)
 p["productType"]="MOTORBIKE";p["priceKind"]="Giá bán lẻ đề xuất của hãng"
 lower=(url+" "+title).lower()
 if any(x in lower for x in ["sirius","jupiter"]):p["category"]="Xe số"
 if any(x in lower for x in ["exciter","pg-1","mt-","wr155","r15","xs155","r3"]):p["category"]="Xe côn tay"
 if "neo" in lower:p["category"]="Xe điện"
 p["categorySlug"]=slug(p["category"])
 price_node=page.select_one(".prod-infos .prodprice")or page.select_one(".prodprice")
 price=number(price_node.get_text(" ",strip=True))if price_node else 0
 if not price:raise ValueError("No Yamaha exact edition price")
 for li in page.select(".prod-specifications .list > li"):
  k=li.select_one(".lttl");v=li.select_one(".text")
  if k and v:p["specs"][spec_key(k.get_text(" ",strip=True))]=clean(v.get_text(" ",strip=True))[:500]
 for i,color in enumerate(page.select(".colors.is-current a[data-colorname]")):
  codeinput=color.select_one("input");idx=codeinput.get("value")if codeinput else"color"+str(i)
  image=page.select_one('.image_wrap[data-color="'+idx+'"] .reelPC')
  if not image:continue
  frames=[clean(x)for x in image.get("data-images",image.get("data-src","")).split(",")if x.strip()]
  if not frames:continue
  name=clean(color.get("data-colorname"));code=slug(name)
  local=save_image(frames[0],p["sku"],"color:"+code)
  if not local:continue
  more=save_image(frames[min(2,len(frames)-1)],p["sku"],"angle:"+code)
  hexmatch=re.search(r"#[0-9a-fA-F]{6}",str(color));pics=unique([local,more])
  p["colors"].append({"name":name,"code":code,"hex":hexmatch.group()if hexmatch else None,"image":local,"gallery":pics})
  p["variants"].append({"sku":p["sku"]+"-C"+str(i+1),"name":name,"colorCode":code,"colorName":name,"size":None,"price":price,"stockTarget":2,"warrantyMonths":36})
  p["images"]+=pics
  # Collect every source color; no sampling cap.
 if not p["variants"]:
  image=page.select_one(".reelPC")
  if not image:raise ValueError("No Yamaha image")
  local=save_image(image.get("data-src"),p["sku"],"primary")
  if not local:raise ValueError("No original Yamaha image >=600px")
  p["images"]=[local];p["variants"]=[{"sku":p["sku"]+"-STD","name":title,"colorCode":None,"colorName":None,"size":None,"price":price,"stockTarget":2,"warrantyMonths":36}]
 p["price"]=price;p["stockQuantity"]=sum(v["stockTarget"]for v in p["variants"]);p["images"]=unique(p["images"]);p["thumbnailUrl"]=p["images"][0]
 p["description"]=f'{p["name"]}, thuộc nhóm {p["category"].lower()}. Giá bán lẻ đề xuất, ảnh và thông số được đối chiếu từ Yamaha Motor Việt Nam; giá chưa bao gồm chi phí đăng ký xe.'
 return p
def discover():
 tasks=[]
 shop=soup("https://shop2banh.vn/nhot-motul-7100-10w40-1l-2346.html")
 selections=[("Motul","Nhớt",6),("Vỏ xe Michelin","Lốp",6),("Bugi xe máy","Bugi",5),("Bố thắng (Má phanh)","Má phanh",5),("Phuộc xe máy","Phuộc xe",5),("Kính chiếu hậu + Ốc kiểng","Gương",4),("Nhông sên dĩa","Nhông sên dĩa",5),("Bình ắc quy xe máy","Ắc quy",4),("Bảo dưỡng xe máy","Dung dịch bảo dưỡng",5),("Lọc gió xe máy","Lọc gió",5)]
 used=set()
 for label,category,limit in selections:
  link=next((a["href"]for a in shop.select("a[href]")if clean(a.get_text(" ",strip=True))==label),None)
  if not link:continue
  page=soup(link)
  # Listing cards only: avoid navigation, review and recommendation links.
  links=[]
  for a in page.select('a[href]'):
   href=a["href"]
   if re.search(r"-\d+\.html$",href)and a.find("img"):
    href=urllib.parse.urljoin(link,href)
    if href not in used:links.append(href);used.add(href)
   if len(links)>=limit:break
  for u in links:tasks.append(("shop",u,category))
  print("Discovered",category,len(links),flush=True)
 h=soup("https://www.honda.com.vn/xe-may/san-pham")
 links=unique(urllib.parse.urljoin("https://www.honda.com.vn",a.get("href"))for a in h.select("a[href]")if re.search(r"/xe-may/san-pham/[^/?#]+",a["href"]))
 if not links:
  links=["https://www.honda.com.vn/xe-may/san-pham/"+name for name in ["vision","lead-abs","air-blade-160125","sh-mode-125","sh160i125i","vario-160","wave-alpha-110","future-125-fi","winner-r","blade","super-cub-c125","scoopy"]]
 for u in links[:12]:tasks.append(("honda",u,None))
 y=soup("https://yamaha-motor.com.vn/xe/janus-phien-ban-gioi-han-hoan-toan-moi-bj7s/")
 links=[]
 for a in y.select(".submenu-product a[href]"):
  href=a["href"]
  if "/xe/"in href and a.find(class_="submenu-item__price"):links.append(href)
 if not links:
  links=[a["href"]for a in y.select("a[href]")if"/xe/"in a["href"]and"Giá"in a.get_text()]
 # Select different model families rather than many editions of the same model.
 seen=set()
 for u in unique(links):
  ident=urllib.parse.urlparse(u).path.split("/")[2]
  family=ident.split("-")[0]
  if family in seen:continue
  seen.add(family);tasks.append(("yamaha",u,None))
  if len(seen)>=10:break
 return tasks
def main():
 tasks=discover();(OUT/"sources-to-fetch.json").write_text(json.dumps(tasks,ensure_ascii=False,indent=2),encoding="utf-8")
 products=[]
 def run(task):
  kind,url,category=task
  try:
   p=shop_product(url,category)if kind=="shop"else honda_product(url)if kind=="honda"else yamaha_product(url)
   print("OK",p["sku"],p["name"],p["price"],len(p["images"]),flush=True);return p
  except Exception as e:
   with lock:errors.append({"sourceUrl":url,"error":str(e)})
   print("SKIP",url,str(e),flush=True);return None
 with concurrent.futures.ThreadPoolExecutor(max_workers=3)as pool:
  for p in pool.map(run,tasks):
   if p:products.append(p)
 products.sort(key=lambda p:(p["productType"],p["brand"],p["name"]))
 names=set()
 for p in products:
  if p["slug"]in names:p["slug"]+="-"+p["sku"].lower()
  names.add(p["slug"])
 (OUT/"products.json").write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding="utf-8")
 (OUT/"images.json").write_text(json.dumps(image_report,ensure_ascii=False,indent=2),encoding="utf-8")
 (OUT/"crawl-report.json").write_text(json.dumps({"retrievedAt":NOW,"products":len(products),"bikes":sum(p["productType"]=="MOTORBIKE"for p in products),"accessories":sum(p["productType"]=="ACCESSORY"for p in products),"imageFiles":len({r["localPath"]for r in image_report}),"imagesMinLongestEdge":min((max(r["width"],r["height"])for r in image_report),default=0),"errors":errors,"stockKind":"Local test inventory; vehicle serials are synthetic and labelled LOCALTEST."},ensure_ascii=False,indent=2),encoding="utf-8")
 print("DONE",len(products),"products",len(image_report),"images",len(errors),"skips",flush=True)
if __name__=="__main__":main()

