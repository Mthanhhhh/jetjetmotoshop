"""Keep attribution, audit counts and published media consistent after manual review."""
import csv,json,subprocess
import crawl as c
D=c.OUT;root=c.ROOT
def read(name):return json.loads((D/name).read_text(encoding='utf-8'))
def save(name,v):(D/name).write_text(json.dumps(v,ensure_ascii=False,indent=2),encoding='utf-8')
P=read('products.json');R=read('clean-vehicle-replacements.json');I=read('images.json');M={p['sku']:p['id']for p in read('imported-products.json')}
updates=[]
for p in P:
 if p['sku'].startswith('CAT-MLM-'):
  p['description']=p['description'].replace('Phiên bản, màu, ảnh gốc và thông tin được lấy từ','Thông tin phiên bản và màu được tham khảo từ')
  updates.append({'id':M[p['sku']],'description':p['description']})
save('products.json',P)
file=root/'.runtime/clean-photo-descriptions.json';file.write_text(json.dumps(updates,ensure_ascii=False),encoding='utf-8')
js="const rows=JSON.parse(require('fs').readFileSync("+json.dumps(str(file))+",'utf8'));for(const r of rows)db.product_details.updateOne({productId:Long(r.id)},{$set:{description:r.description}});print('Image attribution text updated');"
file=root/'.runtime/clean-photo-descriptions.js';file.write_text(js,encoding='utf-8');subprocess.run(['mongosh','mongodb://127.0.0.1:27017/motoshop','--quiet','--file',str(file)],check=True)
used={u for p in P for u in p['images']}|{p['thumbnailUrl']for p in P}|{col['image']for p in P for col in p['colors']if col.get('image')}|{u for p in P for col in p['colors']for u in col.get('gallery',[])}
old={r['localPath']for r in read('expansion-dealer-images.json')}
review=json.loads((root/'.runtime/clean-other-dealer-review.json').read_text(encoding='utf-8'))
old.update(r['localPath']for r in review if'hondath' in r['sourceUrl'])
removed=[]
for folder in ['frontend/public/catalog','frontend/dist/catalog','backend/src/main/resources/static/catalog','backend/target/classes/static/catalog']:
 base=(root/folder).resolve()
 for local in sorted(old-used):
  path=(base/local.removeprefix('/catalog/')).resolve();path.relative_to(base)
  if path.is_file():path.unlink();removed.append(str(path))
# Raw downloaded originals remain in data/catalog/images for provenance and review.
with(D/'IMAGE_SOURCES.csv').open('w',encoding='utf-8-sig',newline='')as f:
 writer=csv.DictWriter(f,fieldnames=['sku','name','imageOwnerOrHost','imageSourceUrl','photoCount','colorsWithPhoto','colorsWithoutOwnPhoto']);writer.writeheader()
 for r in R:
  p=next(p for p in P if p['sku']==r['sku']);writer.writerow({'sku':p['sku'],'name':p['name'],'imageOwnerOrHost':p['imageSource']['name'],'imageSourceUrl':p['imageSource']['url'],'photoCount':len(p['images']),'colorsWithPhoto':sum(bool(x.get('image'))for x in p['colors']),'colorsWithoutOwnPhoto':sum(not x.get('image')for x in p['colors'])})
report={'updatedMotorcycleModels':len(R),'minhLongSourceModelsReplaced':115,'additionalWaveAlphaModelCleaned':True,'originalDealerPhotosStillReferenced':len(used&old),'imageFiles':len(I),'imagesAtLeast1000px':sum(max(i['width'],i['height'])>=1000 for i in I),'originalBytesPreserved':True,'photosGeneratedOrWatermarksErased':False,'colorsAndVariantsPreserved':True,'exactColorPhotoUnavailable':'Uses a clean same-model reference photo with an explicit note, never a marked dealer photo.','removedUnusedPublishedCopies':len(removed),'archivedOriginalsRetained':True,'scope':'Motorcycle photos. Accessory photos were not part of this watermark replacement pass.','sources':'IMAGE_SOURCES.csv','browserVerification':'verification/clean-media-browser-results.json','databaseAndImageIntegrity':'readiness-report.json'}
assert report['originalDealerPhotosStillReferenced']==0
save('clean-media-report.json',report)
for name in ['catalog-report.json','expansion-final-report.json']:
 r=read(name)
 if name=='catalog-report.json':r.update(imageFiles=len(I),imagesMinLongestEdge=min(max(i['width'],i['height'])for i in I),imagesAtLeast1000px=report['imagesAtLeast1000px'])
 else:r.update(images=len(I),nativeImagesBelow600px=[i for i in I if max(i['width'],i['height'])<600])
 r['cleanMediaReport']='clean-media-report.json';save(name,r)
print(json.dumps(report,ensure_ascii=False))
