import json,sys,time,uuid,urllib.request,urllib.error
from pathlib import Path
from datetime import datetime,timedelta,timezone
root=Path(__file__).resolve().parents[3]
sys.stdout.reconfigure(encoding="utf-8")
c=json.loads((root/".runtime/credentials.json").read_text(encoding="utf-8"))
catalog=json.loads((root/"data/catalog/imported-products.json").read_text(encoding="utf-8"))
def api(method,path,body=None,token=None):
 headers={"Content-Type":"application/json"}
 if token:headers["Authorization"]="Bearer "+token
 request=urllib.request.Request("http://127.0.0.1:8080/api"+path,data=None if body is None else json.dumps(body).encode(),headers=headers,method=method)
 try:
  with urllib.request.urlopen(request,timeout=30)as r:
   raw=r.read();return json.loads(raw)if raw else None
 except urllib.error.HTTPError as e:raise RuntimeError(method+" "+path+" "+str(e.code)+" "+e.read().decode())from None
seller=api("POST","/auth/login",{"username":c["sellerUsername"],"password":c["sellerPassword"]})["accessToken"]
customer=api("POST","/auth/login",{"username":c["customerUsername"],"password":c["customerPassword"]})["accessToken"]
addresses=api("GET","/me/addresses",token=customer)
if not addresses:
 api("POST","/me/addresses",{"receiverName":"Khách chạy thử","receiverPhone":"0900000001","fullAddress":"Địa chỉ kiểm thử nội bộ MotoShop","defaultAddress":True},customer)
 addresses=api("GET","/me/addresses",token=customer)
address=addresses[0]
for line in api("GET","/cart",token=customer)["items"]:
 query=urllib.parse.urlencode({k:v for k,v in {"variantId":line.get("variantId"),"colorCode":line.get("colorCode")}.items()if v is not None})
 api("DELETE","/cart/items/"+str(line["productId"])+"?"+query,token=customer)
results=[]
def wait_cart_empty():
 for _ in range(20):
  if not api("GET","/cart",token=customer)["items"]:return
  time.sleep(.5)
 raise AssertionError("Purchased cart was not cleared by SQL→Mongo outbox")
for kind in ["ACCESSORY","MOTORBIKE"]:
 wait_cart_empty()
 p=next(x for x in catalog if x["type"]==kind and(kind!="MOTORBIKE"or"VISION"in x["sku"]))
 variant=p["variants"][0]
 api("POST","/cart/items",{"productId":p["id"],"variantId":variant["id"],"quantity":1},customer)
 body={"requestId":str(uuid.uuid4()),"orderType":"RETAIL","paymentMethod":"COD","customerName":"Khách chạy thử","phone":"0900000001","address":"Địa chỉ kiểm thử nội bộ MotoShop","addressId":address["id"],"fulfillmentMethod":"DELIVERY","note":"LOCALTEST: kiểm thử trên danh mục lấy từ nguồn công khai; không phải giao dịch với khách thật."}
 order=api("POST","/orders",body,customer);oid=order["id"]
 assert api("POST","/orders",body,customer)["id"]==oid
 api("PATCH",f"/admin/orders/{oid}/status",{"status":"CONFIRMED"},seller)
 unit=None
 if kind=="MOTORBIKE":
  for page in range(4):
   units=api("GET",f"/admin/vehicle-units?page={page}&variantId={variant['id']}&statuses=AVAILABLE",token=seller)
   unit=next((u for u in units if u["variantId"]==variant["id"]and u["status"]=="AVAILABLE"),None)
   if unit:break
  assert unit
  api("PUT",f"/admin/vehicle-units/{unit['id']}/assignment/{order['items'][0]['id']}",token=seller)
 api("PATCH",f"/admin/orders/{oid}/status",{"status":"SHIPPING"},seller)
 receipt={"amount":order["totalAmount"],"receiptKey":"LOCALTEST-RECEIPT-"+str(oid)}
 first=api("POST",f"/admin/orders/{oid}/cash-receipts",receipt,seller)
 assert api("POST",f"/admin/orders/{oid}/cash-receipts",receipt,seller)==first
 completed=api("PATCH",f"/admin/orders/{oid}/status",{"status":"DONE"},seller)
 assert completed["status"]=="DONE"
 detail={"kind":kind,"orderId":oid,"totalAmount":order["totalAmount"],"status":"DONE","duplicateCheckoutPrevented":True,"duplicateReceiptPrevented":True}
 if kind=="ACCESSORY":
  request=api("POST",f"/order-items/{order['items'][0]['id']}/returns",{"quantity":1,"reason":"LOCALTEST: kiểm tra luồng trả và hoàn tiền mặt","vehicleUnitIds":[]},customer)
  api("PUT",f"/admin/returns/{request}",{"approved":True,"restock":True,"giftsReturned":True,"receiptKey":"LOCALTEST-RETURN-"+str(request)},seller)
  detail["returnId"]=request
 else:
  claim=api("POST",f"/order-items/{order['items'][0]['id']}/warranty",{"vehicleUnitId":unit["id"],"issue":"LOCALTEST: kiểm tra các bước xử lý bảo hành, không phải lỗi xe thực tế"},customer)
  for status in ["RECEIVED","IN_REPAIR","WAITING_PARTS","IN_REPAIR","REPAIRED","RETURNED"]:
   api("POST",f"/admin/warranty/{claim}/transitions",{"status":status,"reason":"LOCALTEST: xác nhận bước "+status},seller)
  history=api("GET",f"/me/warranty/{claim}/history",token=customer)
  assert len(history)==7
  detail.update({"vehicleUnitId":unit["id"],"warrantyClaimId":claim,"warrantyHistoryEntries":len(history)})
 ledger=api("GET",f"/orders/{oid}/cash-ledger",token=customer)
 detail["ledgerEntries"]=len(ledger)
 results.append(detail)
 print("PASS",kind,"order",oid,"cash ledger",len(ledger),flush=True)
wait_cart_empty()
(root/"data/catalog/live-smoke-results.json").write_text(json.dumps({"passed":True,"usesMockedApis":False,"database":"Persistent local PostgreSQL + MongoDB","ordersAreTestTransactions":True,"scenarios":results},ensure_ascii=False,indent=2),encoding="utf-8")
print("Live business smoke passed.",flush=True)

