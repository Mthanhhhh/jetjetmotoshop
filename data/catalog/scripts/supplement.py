import sys,json,concurrent.futures,re
from pathlib import Path
import crawl as c
c.sys.stdout.reconfigure(encoding="utf-8")
existing=json.loads((c.OUT/"products.json").read_text(encoding="utf-8"))
old_images=json.loads((c.OUT/"images.json").read_text(encoding="utf-8"))
source=c.soup("https://shop2banh.vn/nhot-motul-7100-10w40-1l-2346.html")
# Do not turn a listing that combines tyre sizes into an invented single-size variant.
removed=[p for p in existing if p["category"]=="Lốp"and re.search(r"\([^)]*\s-\s[^)]*\)",p["name"])]
existing=[p for p in existing if p not in removed]
taken={p["sourceUrl"].strip()for p in existing}
tasks=[]
for label,category,limit in [("Liqui Moly","Nhớt",6),("Shell Advance","Nhớt",5),("Castrol","Nhớt",5),("Repsol","Nhớt",5)]:
 link=next((a["href"]for a in source.select("a[href]")if c.clean(a.get_text(" ",strip=True))==label),None)
 if not link:continue
 page=c.soup(link);count=0
 for a in page.select("a[href]"):
  u=c.urllib.parse.urljoin(link,a["href"])
  if re.search(r"-\d+\.html$",u)and a.find("img")and u not in taken:
   taken.add(u);tasks.append((u,category));count+=1
   if count>=limit:break
 print("More sources",label,count,flush=True)
def process(task):
 try:
  p=c.shop_product(*task);print("OK",p["name"],flush=True);return p
 except Exception as e:print("SKIP",task[0],str(e),flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=3)as pool:
 existing.extend(p for p in pool.map(process,tasks)if p)
# Add one ordinary Honda model from the actual manufacturer's catalog, not a guessed slug.
page=c.soup("https://www.honda.com.vn/xe-may/san-pham")
links=c.unique(c.urllib.parse.urljoin("https://www.honda.com.vn",a["href"].strip())for a in page.select("a[href]")if re.search(r"/xe-may/san-pham/[^/?#]+",a["href"]))
for u in links:
 if any(k in u for k in ["wave-alpha","wave-rsx","winner","blade?"]):
  try:
   p=c.honda_product(u);existing.append(p);print("OK",p["name"],flush=True);break
  except Exception as e:print("SKIP",u,str(e),flush=True)
names={"adv350":"ADV350","sh350i":"SH350i","vario-125":"Vario 125","air-blade-160125":"Air Blade 160/125","vision":"Vision","lead-abs":"LEAD ABS","sh-160i125i":"SH160i/125i","sh-mode-125":"SH Mode 125","future-125-fi":"Future 125 FI","wave-alpha-110":"Wave Alpha 110","wave-alpha":"Wave Alpha","blade":"Blade"}
for p in existing:
 p["sourceUrl"]=p["sourceUrl"].strip()
 if p["brand"]=="Honda":
  ident=c.urllib.parse.urlparse(p["sourceUrl"]).path.rsplit("/",1)[-1]
  if ident in names:p["name"]="Honda "+names[ident];p["slug"]=c.slug(p["name"])
  if any(k in ident for k in ["wave","future","blade"])and "air-blade"not in ident:p["category"]="Xe số";p["categorySlug"]="xe-so"
  p["description"]=f'{p["name"]}, mẫu {p["category"].lower()} của Honda. Màu xe, giá bán lẻ đề xuất và thông số được lấy từ Honda Việt Nam; giá chưa bao gồm chi phí đăng ký xe.'
 if p["productType"]=="MOTORBIKE":
  policy="https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/loai-xe-va-thoi-gian-bao-hanh"if p["brand"]=="Honda"else"https://yamaha-motor.com.vn/dich-vu/bao-hanh-san-pham/"
  p["warrantySourceUrl"]=policy
  p["warrantyNote"]="Theo điều kiện của hãng, gồm giới hạn số km, bảo dưỡng và các trường hợp loại trừ; cần đối chiếu sổ bảo hành."
  if p["brand"]=="Yamaha":
   warranty=next((v for k,v in p["specs"].items()if"baohanh"in k.lower()),"")
   years=re.search(r"(\d+)\s*năm",warranty,re.I)
   months=int(years.group(1))*12 if years else 0
   for variant in p["variants"]:variant["warrantyMonths"]=months
  for color in p["colors"]:
   if len(color["code"])>39:
    old=color["code"];new=old[:30]+"-"+c.hashlib.sha256(old.encode()).hexdigest()[:8]
    color["code"]=new
    for v in p["variants"]:
     if v["colorCode"]==old:v["colorCode"]=new
 # Sources remain separate metadata; product specifications remain factual specs only.
 p["features"]=[]
existing.sort(key=lambda p:(p["productType"],p["brand"],p["name"]))
(c.OUT/"products.json").write_text(json.dumps(existing,ensure_ascii=False,indent=2),encoding="utf-8")
images=old_images+c.image_report
keep={p["sku"]for p in existing};images=[i for i in images if i["productSku"]in keep]
(c.OUT/"images.json").write_text(json.dumps(images,ensure_ascii=False,indent=2),encoding="utf-8")
report={"retrievedAt":c.NOW,"products":len(existing),"bikes":sum(p["productType"]=="MOTORBIKE"for p in existing),"accessories":sum(p["productType"]=="ACCESSORY"for p in existing),"imageFiles":len({i["localPath"]for i in images}),"imagesMinLongestEdge":min(max(i["width"],i["height"])for i in images),"imagesAtLeast1000px":sum(max(i["width"],i["height"])>=1000 for i in images),"removedAmbiguousTyreListings":[p["sourceUrl"]for p in removed],"stockKind":"Local test inventory; vehicle serials are synthetic and labelled LOCALTEST."}
(c.OUT/"catalog-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(report,ensure_ascii=False),flush=True)

