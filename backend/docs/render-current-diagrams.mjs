import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const directory=path.dirname(fileURLToPath(import.meta.url));
const data=JSON.parse(await fs.readFile(path.join(directory,'current-diagram-model.json'),'utf8'));
// Reuse the obstacle-avoiding orthogonal router; it validates every relation path.
let base=await fs.readFile(path.join(directory,'render-uml.mjs'),'utf8');
base=base.slice(base.indexOf('class Heap'),base.indexOf('const width=LEFT'));
base=base.slice(0,base.indexOf('function classSvg'))+base.slice(base.indexOf('function label'));
base=base.replace("s+='</g>';return s;",`if(!e.composition){const p=e.end,px=-p.vy,py=p.vx;s+='<path d="M'+(p.x+p.vx*14+px*6)+','+(p.y+p.vy*14+py*6)+'L'+p.x+','+p.y+'L'+(p.x+p.vx*14-px*6)+','+(p.y+p.vy*14-py*6)+'" fill="none" stroke="'+color+'" stroke-width="2"/>';}s+='</g>';return s;`);
base=base.replace("const shouldName=e.dashed||e.from==='CashAdjustment'||e.from==='OrderItem'&&e.to==='OrderItem'||e.from==='ReturnVehicleLink'||e.composition;","const shouldName=true;");
base=base.replace("const {n,side}=p,len", "const {n,side}=p,len");
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const snap=n=>Math.ceil(n/20)*20,HEAD=78;
function classSvg(n){
 const color=n.kind==='MongoDB'?'#b5dfcf':n.kind==='embedded'?'#e3d2f2':n.kind==='technical'?'#dce1e8':'#7dcbec';
 let s=`<g class="diagram-node" data-name="${n.name}"><title>${esc(n.full)}</title><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" fill="white" stroke="#263e51" stroke-width="2"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${HEAD}" fill="${color}" stroke="#263e51" stroke-width="2"/><text x="${n.x+n.w/2}" y="${n.y+25}" text-anchor="middle" font-size="16">${esc(n.stereo)}</text><text x="${n.x+n.w/2}" y="${n.y+56}" text-anchor="middle" font-size="23" font-weight="700">${esc(n.title)}</text>`;
 n.fields.forEach((f,i)=>s+=`<text x="${n.x+13}" y="${n.y+HEAD+26+i*25}" font-size="17">${esc(f.length>47?f.slice(0,45)+'…':f)}</text>`);
 if(n.ops){const y=n.y+n.h-58;s+=`<path d="M${n.x} ${y}H${n.x+n.w}" stroke="#263e51"/><text x="${n.x+13}" y="${y+23}" font-size="16">+ getId() : ${n.idType}</text><text x="${n.x+13}" y="${y+46}" font-size="16">+ setId(id) : void  [Lombok]</text>`;}
 return s+'</g>';
}
const groups=[
 ['1 · TÀI KHOẢN / PHÂN QUYỀN',['User','Address','RefreshToken','PasswordReset']],
 ['2 · SẢN PHẨM / GIÁ / ƯU ĐÃI',['Brand','Category','Product','ProductVariant','PriceHistory','Promotion']],
 ['3 · KHO / XE VẬT LÝ',['VehicleUnit','VehicleAssignment','StockMovement','InventoryCheck','VehicleInspection']],
 ['4 · ĐƠN HÀNG / GIAO NHẬN',['Order','OrderItem','AppliedPromotion','OrderStatusHistory','FulfillmentEvent','ConsultationRequest']],
 ['5 · TIỀN MẶT / TRẢ / BẢO HÀNH',['Payment','Refund','CashAdjustment','ReturnRequest','OrderReturnInspection','WarrantyClaim','WarrantyHistory']],
 ['6 · AI ĐẶT HÀNG / ĐỒNG BỘ',['ChatOrderDraft','OutboxEvent','ChatConversation','ChatGuest','AiAuditLog']],
 ['7 · MONGO: MUA SẮM / NỘI DUNG',['ProductDetails','Cart','WishlistItem','Review','Article']],
 ['8 · MONGO: TRACKING / GỢI Ý',['TrackingIdentity','TrackingState','UserEvent','UserProfile']],
 ['9 · KIỂU NHÚNG / HẠ TẦNG',[]],
];
const embeds={
 CartLine:{title:'Cart.Line',fields:[['Long','productId'],['Long','variantId'],['String','colorCode'],['int','quantity']]},
 StoredMessage:{title:'ChatConversation.StoredMessage',fields:[['String','type'],['String','text'],['List<Call>','calls'],['List<Response>','responses']]},
 ProductColor:{title:'ProductColor',fields:[['String','code'],['String','name'],['String','hex'],['String','image'],['List<String>','gallery']]},
 Fitment:{title:'ProductDetails.Fitment',fields:[['Long','vehicleId'],['Integer','modelYear'],['Long','variantId']]},
};
const tableNameToClass=Object.fromEntries(Object.entries(data.models).map(([k,v])=>[v.table,k]));
const snake=s=>s.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const priority=['id','username','role','status','name','sku','price','stockQuantity','quantity','totalAmount','paymentMethod','orderType','fulfillmentMethod','amount','refundAmount','type','active','startAt','endAt','expiresAt','createdAt','owner','items','messages','description','source','imageSource','colors','fitments','rating','hidden','eventType','productId','userId','variantId','consent','dirty','categoryScores','brandScores','priceRange','recentProductIds','tools','outcome','orderId','linesJson','quoteJson'];
const edges=[];
function sqlRelations(db){
 const result=[];
 for(const [table,t]of Object.entries(data.tables))for(const fk of t.constraints.filter(c=>c.contype==='f')){
  const from=tableNameToClass[table]||(table==='return_vehicle_unit'?'ReturnVehicleLink':null),to=tableNameToClass[fk.target_table];if(!from||!to)continue;
  if(!db&&table==='return_vehicle_unit')continue;
  if(!db&&fk.columns.length>1)continue;
  const nullable=fk.columns.some(name=>t.columns.find(c=>c.column_name===name).is_nullable==='YES');
  const unique=t.constraints.some(c=>['p','u'].includes(c.contype)&&c.columns.length===fk.columns.length&&c.columns.every(x=>fk.columns.includes(x)));
  const model=data.models[from];let field=fk.columns.join('+');
  if(!db&&model){const f=model.fields.find(([type,name])=>type===to&&(snake(name)+'_id'===fk.columns[0]||snake(name)===fk.columns[0]));field=f?.[1]||fk.columns[0];}
  result.push({from,to,field,head:nullable?'0..1':'1',tail:unique?'0..1':'0..*',audit:to==='User'&&from!=='Address'&&from!=='Order',dashed:false});
 }
 if(!db)result.push({from:'ReturnRequest',to:'VehicleUnit',field:'vehicleUnits [return_vehicle_unit]',head:'0..*',tail:'0..*'});
 return result;
}
const mongo=[
 ['ProductDetails','Product','productId','1','0..1'],['Cart','User','userId','1','0..1'],
 ['WishlistItem','User','userId','1','0..*'],['WishlistItem','Product','productId','1','0..*'],['WishlistItem','ProductVariant','variantId','0..1','0..*'],
 ['Review','User','userId','1','0..*'],['Review','Product','productId','1','0..*'],['Review','User','moderatedBy','0..1','0..*'],
 ['TrackingIdentity','User','userId','0..1','0..*'],['TrackingState','User','userId','0..1','0..1'],
 ['UserEvent','User','userId','0..1','0..*'],['UserEvent','Product','productId','0..1','0..*'],['UserEvent','Brand','brandId','0..1','0..*'],['UserEvent','Category','categoryId','0..1','0..*'],
 ['UserProfile','User','userId','1','0..1'],['UserProfile','Product','recentProductIds[]','0..*','0..*'],
 ['AiAuditLog','ChatConversation','conversationId','0..1','0..*'],['ChatConversation','User','owner=user:id','0..1','0..*'],['ChatConversation','ChatGuest','owner=guest:id','0..1','0..*'],
 ['CartLine','Product','productId','1','0..*'],['CartLine','ProductVariant','variantId','0..1','0..*'],['Fitment','Product','vehicleId','1','0..*'],['Fitment','ProductVariant','variantId','0..1','0..*'],
 ['ProductDetails','ProductVariant','colors[].code = colorCode','0..*','0..1']
].map(([from,to,field,head,tail])=>({from,to,field,head,tail,dashed:true}));
const composition=[['Cart','CartLine','items'],['ChatConversation','StoredMessage','messages'],['ProductDetails','ProductColor','colors'],['ProductDetails','Fitment','fitments']].map(([from,to,field])=>({from,to,field,tail:'1',head:'0..*',composition:true}));
const namespaces=Object.keys(data.models);
function makeNode(name,db){
 const m=data.models[name]||embeds[name];
 if(embeds[name])return {name,title:m.title,kind:'embedded',stereo:db?'«embedded object · không phải collection»':'«record / value object»',fields:m.fields.map(([t,n])=>`${n} : ${t}`),full:JSON.stringify(m),w:480,h:220};
 if(name==='ReturnVehicleLink')return {name,title:'return_vehicle_unit',kind:'SQL',stereo:'«bảng nối · PK ghép»',fields:['return_request_id : bigint [PK, FK]','vehicle_unit_id : bigint [PK, FK]'],full:'Physical join table; no separate Java entity.',w:480,h:160};
 if(!m){const table=name;return{name,title:table,kind:'technical',stereo:'«PostgreSQL · hạ tầng»',fields:data.tables[table].columns.slice(0,6).map(c=>`${c.column_name} : ${c.udt_name}`),full:JSON.stringify(data.tables[table]),w:480,h:260};}
 if(!db||m.kind==='MongoDB'){
  const relations=m.fields.filter(([t])=>namespaces.includes(t)||/Id$/.test(t));
  const chosen=new Set([...relations.map(f=>f[1]),...m.fields.filter(f=>priority.includes(f[1])).map(f=>f[1])].slice(0,10));
  const fields=m.fields.filter(f=>chosen.has(f[1]));
  if(!fields.length)fields.push(...m.fields.slice(0,7));
  const title=db?m.table:name;const stereo=db?'«MongoDB collection»':m.kind==='SQL'?'«JPA entity»':'«MongoDB document»';
  const lines=fields.map(([t,n])=>`${db&&n==='id'?'_id':n} : ${t}`);
  const hidden=m.fields.length-fields.length;if(hidden)lines.push(`… ${hidden} thuộc tính khác (xem bản chi tiết)`);
  return{name,title,stereo,kind:m.kind,fields:lines,ops:!db,idType:m.fields.find(f=>f[1]==='id')?.[0]||'Long',full:JSON.stringify(m),w:480,h:snap(HEAD+lines.length*25+(!db?72:28))};
 }
 const t=data.tables[m.table],pk=new Set(t.constraints.filter(c=>c.contype==='p').flatMap(c=>c.columns)),fks=new Set(t.constraints.filter(c=>c.contype==='f').flatMap(c=>c.columns));
 const selected=t.columns.filter(c=>pk.has(c.column_name)||fks.has(c.column_name)||['status','price','sku','quantity','amount','total_amount','payment_method','stock_quantity','role','name','expires_at','created_at'].includes(c.column_name));
 const lines=selected.map(c=>`${c.column_name} : ${c.udt_name}${pk.has(c.column_name)?' [PK]':''}${fks.has(c.column_name)?' [FK]':''}${c.is_nullable==='NO'?' !':''}`);
 if(selected.length<t.columns.length)lines.push(`… ${t.columns.length-selected.length} cột khác (xem bản chi tiết)`);
 return{name,title:m.table,kind:'SQL',stereo:'«PostgreSQL table»',fields:lines,full:JSON.stringify(t),w:480,h:snap(HEAD+lines.length*25+28)};
}
// Evaluate only trusted repository drawing utilities, binding current node renderer.
const makeDraw=new Function('directory','fs','path','esc','classSvg',base+';return draw;');
const draw=makeDraw(directory,fs,path,esc,classSvg);
const layouts=[];
for(const db of [false,true]){
 const groupDefs=groups.map(([t,n])=>[t,[...n]]);
 groupDefs[8][1]=Object.keys(embeds);
 if(db){groupDefs[4][1].push('ReturnVehicleLink');groupDefs[8][1].push('vector_store','application_baseline','flyway_schema_history');}
 const actual=groupDefs.flatMap(g=>g[1]).filter(n=>data.models[n]);if(actual.length!==42||new Set(actual).size!==42)throw Error('Missing / duplicate domain class');
 let y=180;const layout=[];const GW=1240,GAP=240,LEFT=70;
 for(let row=0;row<3;row++){
  const current=[];
  for(let col=0;col<3;col++){
   const [title,names]=groupDefs[row*3+col],nodes=names.map(n=>makeNode(n,db));let oy=85;
   for(let i=0;i<nodes.length;i+=2){const pair=nodes.slice(i,i+2),h=Math.max(...pair.map(n=>n.h));pair.forEach((n,j)=>Object.assign(n,{x:LEFT+col*(GW+GAP)+50+j*660,y:y+oy}));oy+=h+150;}
   current.push({title,x:LEFT+col*(GW+GAP),y,w:GW,h:snap(oy-100),nodes,mongo:row===2});
  }
  const h=Math.max(...current.map(g=>g.h));current.forEach(g=>g.h=h);layout.push(...current);y+=h+240;
 }
 const edges=[...sqlRelations(db),...mongo,...composition];
 const name=db?'database-grouped-current':'class-grouped-current';
 const notes=db?[
  'Mũi tên liền: bảng con → bảng cha có FK thật. ! = NOT NULL. PK/FK hiển thị trên cột; 67 FK (gồm FK ghép) đều được vẽ.',
  'Mũi tên xanh đứt: tham chiếu ID / mã / owner do ứng dụng xử lý; KHÔNG có FK xuyên PostgreSQL–MongoDB.',
  'Hình thoi đặc: đối tượng nhúng. 34 bảng PostgreSQL + 12 collection; các record nhúng không phải bảng mới.',
  'Article độc lập; vector_store liên kết bằng metadata. Mở file HTML để phóng to, chọn nhóm và đọc toàn bộ cột.'
 ]:[
  'Mũi tên liền: lớp giữ tham chiếu → lớp được tham chiếu; số ở hai đầu là bội số. Xám: người thực hiện thao tác.',
  'Xanh đứt: tham chiếu ID / mã / owner. Hình thoi đặc: composition của các record nhúng trong MongoDB.',
  '30 entity + 12 document + 4 record chính. Getter/setter đại diện do Lombok sinh; không thêm kế thừa không có trong code.',
  'Sơ đồ miền dữ liệu nghiệp vụ; không liệt kê Controller/Service/Repository/DTO. Quan hệ N–N trả xe có bảng nối ở sơ đồ DB.'
 ];
 const result=await draw(name,db?'SƠ ĐỒ DATABASE — POSTGRESQL + MONGODB':'SƠ ĐỒ LỚP — HỆ THỐNG BÁN XE MÁY & PHỤ KIỆN',`Đối chiếu code + schema ngày 29/11/2026 · 9 nhóm nghiệp vụ · ${edges.length} quan hệ · 1 / 0..1 / 0..*`,layout,edges,LEFT*2+GW*3+GAP*2,y+100,notes);
 layouts.push({name,db,width:result.width,height:result.height,groups:layout.map(g=>({title:g.title,x:g.x,y:g.y,w:g.w,h:g.h})),nodes:result.nodes.map(n=>({name:n.name,title:n.title,x:n.x,y:n.y,w:n.w,h:n.h})),edges:edges.map(e=>({from:e.from,to:e.to,field:e.field,head:e.head,tail:e.tail}))});
}
await fs.writeFile(path.join(directory,'current-diagram-layouts.json'),JSON.stringify(layouts,null,2));
