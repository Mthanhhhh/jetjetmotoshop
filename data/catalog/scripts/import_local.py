import json,os,subprocess,sys,urllib.request,urllib.error
from pathlib import Path
root=Path(__file__).resolve().parents[3]
sys.stdout.reconfigure(encoding="utf-8")
products=json.loads((root/"data/catalog/products.json").read_text(encoding="utf-8"))
credentials=json.loads((root/".runtime/credentials.json").read_text(encoding="utf-8"))
pgbin=root/".runtime/postgres/Library/bin"
env=os.environ.copy();env["PATH"]=str(pgbin)+";"+env["PATH"];env["PGPASSWORD"]=credentials["databasePassword"]
def sql(text):
 result=subprocess.run([str(pgbin/"psql.exe"),"-h","127.0.0.1","-U",credentials["databaseUsername"],"-d","motoshop","-v","ON_ERROR_STOP=1","-At"],input=text,text=True,encoding="utf-8",env=env,capture_output=True)
 if result.returncode:raise RuntimeError(result.stderr)
 return result.stdout.strip()
def quote(x):return "'"+str(x).replace("'","''")+"'"
def api(method,path,body=None,token=None):
 headers={"Content-Type":"application/json"}
 if token:headers["Authorization"]="Bearer "+token
 request=urllib.request.Request("http://127.0.0.1:8080/api"+path,data=None if body is None else json.dumps(body,ensure_ascii=False).encode("utf-8"),method=method,headers=headers)
 try:
  with urllib.request.urlopen(request,timeout=35)as response:
   raw=response.read();return json.loads(raw)if raw else None
 except urllib.error.HTTPError as e:raise RuntimeError(method+" "+path+" "+str(e.code)+" "+e.read().decode("utf-8"))from None
session=api("POST","/auth/login",{"username":credentials["sellerUsername"],"password":credentials["sellerPassword"]})
token=session["accessToken"]
for kind,table in [("brand","brand"),("category","category")]:
 for name,slug in sorted({(p[kind],p[kind+"Slug"])for p in products}):
  sql("INSERT INTO "+table+"(name,slug) VALUES("+quote(name)+","+quote(slug)+") ON CONFLICT(slug) DO NOTHING;")
brands={x["slug"]:x["id"]for x in api("GET","/brands?size=100")["content"]}
categories={x["slug"]:x["id"]for x in api("GET","/categories?size=100")["content"]}
mapping=json.loads((root/"data/catalog/imported-products.json").read_text(encoding="utf-8"))if"--resume"in sys.argv else []
completed={p['sku']for p in mapping}
for p in products:
 if p['sku']in completed:continue
 for local in p["images"]:
  relative=local.removeprefix("/catalog/");source=root/"data/catalog/images"/relative
  for destination in [root/"frontend/public/catalog"/relative,root/"frontend/dist/catalog"/relative,root/"backend/src/main/resources/static/catalog"/relative,root/"backend/target/classes/static/catalog"/relative]:
   destination.parent.mkdir(parents=True,exist_ok=True)
   if not destination.exists():
    try:os.link(source,destination)
    except OSError:destination.write_bytes(source.read_bytes())
 pid=sql("SELECT id FROM product WHERE sku="+quote(p["sku"])+";")
 existing=api("GET","/admin/products/"+pid,token=token)if pid else None
 body={"sku":p["sku"],"name":p["name"],"slug":p["slug"],"type":p["productType"],"brandId":brands[p["brandSlug"]],"categoryId":categories[p["categorySlug"]],"price":p["price"],"stockQuantity":existing["stockQuantity"]if existing else 0,"thumbnailUrl":p["thumbnailUrl"],"version":existing.get("version")if existing else None,"description":p["description"],"specs":p["specs"],"features":p["features"],"gallery":p["images"],"colors":p["colors"],"compatibleModels":existing.get("compatibleModels",[])if existing else [],"tags":["public-source-catalog","local-test-inventory"],"seoTitle":p["name"],"seoDescription":p["description"][:500]}
 product=api("PUT"if existing else"POST","/admin/products"+("/"+pid if existing else""),body,token);pid=str(product["id"])
 variants=api("GET","/admin/products/"+pid+"/variants",token=token);actual=[]
 for index,v in enumerate(p["variants"]):
  current=next((x for x in variants if x["sku"]==v["sku"]),None)
  if current is None and index==0:current=next((x for x in variants if x["sku"]==p["sku"]+"-DEFAULT"),None)
  body={k:v.get(k)for k in ["sku","name","colorCode","colorName","size","price","warrantyMonths"]}
  body["name"]=body["name"][:150];body["stockQuantity"]=current["stockQuantity"]if current else 0;body["active"]=True
  path="/admin/products/"+pid+"/variants"+("/"+str(current["id"])if current else "")
  current=api("PUT"if current else"POST",path,body,token);vid=current["id"]
  if p["productType"]=="MOTORBIKE":
   for i in range(1,v["stockTarget"]+1):
    chassis="LOCALTEST-"+v["sku"]+"-"+str(i)
    exists=sql("SELECT id FROM vehicle_unit WHERE chassis_number="+quote(chassis)+";")
    if not exists:api("POST","/admin/vehicle-units",{"variantId":vid,"chassisNumber":chassis,"engineNumber":"LOCALTEST-ENG-"+str(vid)+"-"+str(i),"addStock":True},token)
  elif not sql("SELECT id FROM stock_movement WHERE variant_id="+str(vid)+" AND reason='LOCALTEST_INITIAL_CATALOG_STOCK';"):
   delta=v["stockTarget"]-current["stockQuantity"]
   if delta:api("POST","/admin/variants/"+str(vid)+"/stock",{"quantity":delta,"reason":"LOCALTEST_INITIAL_CATALOG_STOCK"},token)
  actual.append({"id":vid,"sku":v["sku"]})
 mapping.append({"id":int(pid),"sku":p["sku"],"slug":p["slug"],"type":p["productType"],"variants":actual})
 (root/"data/catalog/imported-products.json").write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding="utf-8")
 print("IMPORTED",pid,p["name"],len(actual),"variants",flush=True)
print("DONE",len(mapping),"products imported through real backend APIs.",flush=True)

