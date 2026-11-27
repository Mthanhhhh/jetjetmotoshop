import csv,json,os,sys,subprocess,urllib.request
from pathlib import Path
import crawl as c
c.sys.stdout.reconfigure(encoding="utf-8")
root=c.ROOT;products=json.loads((c.OUT/"products.json").read_text(encoding="utf-8"));mapping={p["sku"]:p for p in json.loads((c.OUT/"imported-products.json").read_text(encoding="utf-8"))}
credentials=json.loads((root/".runtime/credentials.json").read_text(encoding="utf-8"))
def api(method,path,body=None,token=None):
 headers={"Content-Type":"application/json"}
 if token:headers["Authorization"]="Bearer "+token
 request=urllib.request.Request("http://127.0.0.1:8080/api"+path,data=None if body is None else json.dumps(body).encode(),method=method,headers=headers)
 with urllib.request.urlopen(request,timeout=30)as response:
  b=response.read();return json.loads(b)if b else None
token=api("POST","/auth/login",{"username":credentials["sellerUsername"],"password":credentials["sellerPassword"]})["accessToken"]
updates=[];fitment_count=0
model_names={
 "Vision":"CAT-HONDA-VISION","Lead":"CAT-HONDA-LEAD-ABS","SH Mode":"CAT-HONDA-SH-MODE-125","SH350i":"CAT-HONDA-SH350I","SH 160i":"CAT-HONDA-SH-160I125I","Air Blade 160":"CAT-HONDA-AIR-BLADE-160125","Vario 125":"CAT-HONDA-VARIO-125",
}
for p in products:
 if p["brand"]=="Yamaha":
  for token_name in ["Exciter 155","Janus","Grande","NVX","Freego","Lexi","Latte","NMAX","XMAX","GEAR"]:
   if token_name.lower()in p["name"].lower():model_names[token_name]=p["sku"]
for p in products:
 if p["brand"]=="Honda":
  # A side/three-quarter source shot is clearer in a catalog than the narrow head-on frame.
  for color in p["colors"]:
   if len(color["gallery"])>1:
    color["gallery"]=list(reversed(color["gallery"]));color["image"]=color["gallery"][0]
  p["images"]=c.unique(x for color in p["colors"]for x in color["gallery"])
  p["thumbnailUrl"]=p["images"][0]
  if "wave-alpha" in p["sourceUrl"]:
   p["name"]="Honda Wave Alpha – Phiên bản cổ điển"
   p["description"]="Honda Wave Alpha phiên bản cổ điển, thuộc nhóm xe số. Giá đề xuất, màu xe và thông số được đối chiếu từ Honda Việt Nam."
  dto=api("GET","/admin/products/"+str(mapping[p["sku"]]["id"]),token=token)
  body={"sku":p["sku"],"name":p["name"],"slug":p["slug"],"type":p["productType"],"brandId":dto["brand"]["id"],"categoryId":dto["category"]["id"],"price":dto["price"],"stockQuantity":dto["stockQuantity"],"thumbnailUrl":p["thumbnailUrl"],"version":dto["version"],"description":p["description"],"specs":p["specs"],"features":p["features"],"gallery":p["images"],"colors":p["colors"],"compatibleModels":dto["compatibleModels"],"tags":dto["tags"],"seoTitle":p["name"],"seoDescription":p["description"]}
  api("PUT","/admin/products/"+str(dto["id"]),body,token)
 labels=p.get("specLabels",{})
 priorities=["dungTichXyLanh","dungTichXyLanhCc","loaiDongCo","loai","mucTieuThuNhienLieu","mucTieuThuNhienLieuL100Km","congSuatToiDa","viscosity","volume","api","jaso"]
 features=[]
 for key in priorities:
  if key in p["specs"]:features.append(labels.get(key,key)+": "+p["specs"][key])
  if len(features)>=3:break
 p["features"]=features
 compatible=[]
 if p["productType"]=="ACCESSORY":
  page=c.soup(p["sourceUrl"])
  evidence=c.unique(c.clean(a.get("title")or a.get_text(" ",strip=True))for a in page.select(".s2b-pdp-bikes a.s2b-pdp-chip"))
  p["compatibilityEvidence"]=evidence
  for name in evidence:
   sku=next((v for k,v in model_names.items()if c.slug(k)==c.slug(name)),None)
   if sku in mapping:compatible.append(mapping[sku]["id"])
 compatible=c.unique(compatible)
 fitment_count+=len(compatible)
 updates.append({"id":mapping[p["sku"]]["id"],"features":features,"compatibleModels":compatible})
(c.OUT/"products.json").write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding="utf-8")
(root/".runtime/catalog-quality-updates.json").write_text(json.dumps(updates,ensure_ascii=False),encoding="utf-8")
js="const rows=JSON.parse(require('fs').readFileSync("+json.dumps(str(root/".runtime/catalog-quality-updates.json"))+",'utf8'));for(const p of rows){db.product_details.updateOne({productId:Long(p.id)},{$set:{features:p.features,compatibleModels:p.compatibleModels.map(v=>Long(v)),fitments:p.compatibleModels.map(v=>({vehicleId:Long(v),modelYear:null,variantId:null}))}});}print(JSON.stringify({products:rows.length,sourceConfirmedFitments:"+str(fitment_count)+"}));"
file=root/".runtime/quality-catalog.js";file.write_text(js,encoding="utf-8")
subprocess.run(["mongosh","mongodb://127.0.0.1:27017/motoshop","--quiet","--file",str(file)],check=True)
with(c.OUT/"SOURCES.csv").open("w",encoding="utf-8-sig",newline="")as file:
 writer=csv.DictWriter(file,fieldnames=["sku","name","brand","price","priceKind","sourceUrl","retrievedAt"]);writer.writeheader()
 for p in products:writer.writerow({k:p[k]for k in writer.fieldnames})
print("Original image picks, factual highlights and source-confirmed model compatibility updated.",flush=True)

