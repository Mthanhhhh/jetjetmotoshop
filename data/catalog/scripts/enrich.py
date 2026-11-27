import csv,json,sys,subprocess
from pathlib import Path
import crawl as c
c.sys.stdout.reconfigure(encoding="utf-8")
root=c.ROOT;products=json.loads((c.OUT/"products.json").read_text(encoding="utf-8"));mapping={p["sku"]:p for p in json.loads((c.OUT/"imported-products.json").read_text(encoding="utf-8"))}
updates=[]
for p in products:
 page=c.soup(p["sourceUrl"])
 labels={}
 if p["brand"]=="Honda":
  rows=page.select(".row.spec-item")
  for row in rows:
   label=row.select_one(".spec-item-label")
   if label:labels[c.spec_key(label.get_text(" ",strip=True))]=c.clean(label.get_text(" ",strip=True))
 elif p["brand"]=="Yamaha":
  for row in page.select(".prod-specifications .list > li"):
   label=row.select_one(".lttl")
   if label:labels[c.spec_key(label.get_text(" ",strip=True))]=c.clean(label.get_text(" ",strip=True))
 labels.update({"api":"Tiêu chuẩn API","jaso":"Tiêu chuẩn JASO","viscosity":"Độ nhớt","volume":"Dung tích"})
 labels={k:v for k,v in labels.items()if k in p["specs"]}
 p["specLabels"]=labels
 source={"name":"Honda Việt Nam"if p["brand"]=="Honda"else"Yamaha Motor Việt Nam"if p["brand"]=="Yamaha"else"Shop2Banh","url":p["sourceUrl"],"retrievedAt":p["retrievedAt"],"priceKind":p["priceKind"],"stockKind":p["stockKind"],"warrantySourceUrl":p.get("warrantySourceUrl"),"warrantyNote":p.get("warrantyNote")}
 updates.append({"id":mapping[p["sku"]]["id"],"source":source,"specLabels":labels})
(c.OUT/"products.json").write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding="utf-8")
(root/".runtime/catalog-mongo-updates.json").write_text(json.dumps(updates,ensure_ascii=False),encoding="utf-8")
js="const updates=JSON.parse(require('fs').readFileSync("+json.dumps(str(root/".runtime/catalog-mongo-updates.json"))+",'utf8'));let changed=0;for(const p of updates){changed+=db.product_details.updateOne({productId:Long(p.id)},{$set:{source:p.source,specLabels:p.specLabels}}).matchedCount;}print(JSON.stringify({enriched:changed}));"
file=root/".runtime/enrich-catalog.js";file.write_text(js,encoding="utf-8")
subprocess.run(["mongosh","mongodb://127.0.0.1:27017/motoshop","--quiet","--file",str(file)],check=True)
with(c.OUT/"SOURCES.csv").open("w",encoding="utf-8-sig",newline="")as f:
 writer=csv.DictWriter(f,fieldnames=["sku","name","brand","price","priceKind","sourceUrl","retrievedAt"]);writer.writeheader()
 for p in products:writer.writerow({k:p[k]for k in writer.fieldnames})
print("Source metadata and original Vietnamese specification labels attached.",flush=True)

