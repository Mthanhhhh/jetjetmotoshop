import concurrent.futures,hashlib,json,os,subprocess,sys,urllib.request
from pathlib import Path
root=Path(__file__).resolve().parents[3];sys.stdout.reconfigure(encoding="utf-8")
credentials=json.loads((root/".runtime/credentials.json").read_text(encoding="utf-8"));pgbin=root/".runtime/postgres/Library/bin"
env=os.environ.copy();env["PATH"]=str(pgbin)+";"+env["PATH"];env["PGPASSWORD"]=credentials["databasePassword"]
query="""select json_build_object(
 'products',(select count(*)from product),
 'motorbikes',(select count(*)from product where product_type='MOTORBIKE'),
 'accessories',(select count(*)from product where product_type='ACCESSORY'),
 'demoProducts',(select count(*)from product where sku like 'DEMO-%'),
 'variants',(select count(*)from product_variant),
 'vehicleUnits',(select count(*)from vehicle_unit),
 'deliveredVehicles',(select count(*)from vehicle_unit where status='DELIVERED'),
 'brands',(select count(*)from brand),
 'categories',(select count(*)from category),
 'stockDrifts',(select count(*)from product p where p.stock_quantity<>(select coalesce(sum(v.stock_quantity),0)from product_variant v where v.product_id=p.id)),
 'priceDrifts',(select count(*)from product p where p.price<>(select coalesce(min(v.price)filter(where v.price>0),0)from product_variant v where v.product_id=p.id and v.active)),
 'orders',(select count(*)from orders),
 'cashReceipts',(select count(*)from payment),
 'cashRefunds',(select count(*)from refund),
 'warranties',(select count(*)from warranty_claim),
 'warrantyHistory',(select count(*)from warranty_history),
 'outboxErrors',(select count(*)from outbox_event where status in ('DEAD','RETRY')),
 'schemaVersion',(select version from flyway_schema_history where success order by installed_rank desc limit 1),
 'indexedProducts',(select count(*)from vector_store where metadata->>'type'='PRODUCT'),
 'indexedPolicySources',(select count(distinct metadata->>'sourceId')from vector_store where metadata->>'type' in ('POLICY','FAQ','ARTICLE'))
);"""
r=subprocess.run([str(pgbin/"psql.exe"),"-h","127.0.0.1","-U",credentials["databaseUsername"],"-d","motoshop","-At","-c",query],env=env,text=True,encoding="utf-8",capture_output=True,check=True)
report={"postgres":json.loads(r.stdout)}
expected=len(json.loads((root/"data/catalog/products.json").read_text(encoding="utf-8")))
assert report["postgres"]["products"]==expected
assert report["postgres"]["demoProducts"]==0
assert report["postgres"]["stockDrifts"]==0
assert report["postgres"]["priceDrifts"]==0
assert report["postgres"]["outboxErrors"]==0
assert report["postgres"]["indexedProducts"]==expected
mongo="print(JSON.stringify({productDetails:db.product_details.countDocuments({}),withSource:db.product_details.countDocuments({'source.url':{$exists:true}}),confirmedFitments:db.product_details.aggregate([{$project:{n:{$size:{$ifNull:['$compatibleModels',[]]}}}},{$group:{_id:null,n:{$sum:'$n'}}}]).toArray()[0]?.n,usersTrackingEvents:db.user_events.countDocuments({})}));"
r=subprocess.run(["mongosh","mongodb://127.0.0.1:27017/motoshop","--quiet","--eval",mongo],text=True,encoding="utf-8",capture_output=True,check=True)
report["mongodb"]=json.loads(r.stdout)
assert report["mongodb"]["productDetails"]==expected and report["mongodb"]["withSource"]==expected
images={i["localPath"]:i for i in json.loads((root/"data/catalog/images.json").read_text(encoding="utf-8"))}
def check(item):
 local,meta=item
 request=urllib.request.Request("http://127.0.0.1:5173"+local)
 with urllib.request.urlopen(request,timeout=20)as response:
  assert response.headers.get_content_type().startswith("image/"),local
  content=response.read()
 assert hashlib.sha256(content).hexdigest()==meta["sha256"],local
 return len(content)
with concurrent.futures.ThreadPoolExecutor(max_workers=4)as pool: sizes=list(pool.map(check,images.items()))
report["images"]={"verified":len(sizes),"bytes":sum(sizes),"minLongestEdge":min(max(i["width"],i["height"])for i in images.values()),"atLeast1000px":sum(max(i["width"],i["height"])>=1000 for i in images.values()),"matchesOriginalSha256":True}
report["applicationHealth"]=json.load(urllib.request.urlopen("http://127.0.0.1:8080/actuator/health"))["status"]
assert report["applicationHealth"]=="UP"
(root/"data/catalog/readiness-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(report,ensure_ascii=False),flush=True)

