import fs from 'node:fs/promises';
import path from 'node:path';
const directory=path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/,'$1');
const data=JSON.parse(await fs.readFile(path.join(directory,'uml-layout-data.json'),'utf8'));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const snap=n=>Math.ceil(n/20)*20;
const CW=480,GW=1240,GAP=180,LEFT=60,HEAD=70,ROWGAP=120;
function build(name,ref=false){
 if(name==='ReturnVehicleLink')return {name,title:'return_vehicle_unit',stereo:'«bảng nối SQL»',fields:[['Long [PK, FK]','return_request_id'],['Long [PK, FK]','vehicle_unit_id']],kind:'join',h:160,w:CW};
 if(name==='CartLine')return {name,title:'Cart.Line',stereo:'«embedded record»',fields:[['Long','productId'],['Long','variantId'],['String','colorCode'],['int','quantity']],kind:'MongoDB',embedded:true,h:200,w:CW};
 const m=data.model[name];
 const chosen=ref?['id','name','username']:(data.selected[name]??m.fields.map(f=>f[1]));
 const fields=m.fields.filter(f=>chosen.includes(f[1]));
 const h=snap(HEAD+fields.length*25+(ref?15:65));
 return {name,title:name,stereo:ref?'«tham chiếu SQL»':m.kind==='SQL'?'«entity»':'«document»',fields,kind:m.kind,ref,h,w:ref?300:CW};
}
function groupLayout(title,names,x,y){
 const nodes=names.map(n=>build(n));let offset=80;
 for(let i=0;i<nodes.length;i+=2){
  const row=nodes.slice(i,i+2),max=Math.max(...row.map(n=>n.h));
  row.forEach((n,j)=>Object.assign(n,{x:x+60+j*(CW+180),y:y+offset,group:title}));
  offset+=max+ROWGAP;
 }
 return {title,x,y,w:GW,h:snap(offset-ROWGAP+50),nodes};
}
class Heap{
 constructor(){this.a=[];}
 push(v){const a=this.a;a.push(v);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p].f<=v.f)break;a[i]=a[p];i=p;}a[i]=v;}
 pop(){const a=this.a;if(!a.length)return;const r=a[0],v=a.pop();if(a.length){let i=0;while(2*i+1<a.length){let j=2*i+1;if(j+1<a.length&&a[j+1].f<a[j].f)j++;if(a[j].f>=v.f)break;a[i]=a[j];i=j;}a[i]=v;}return r;}
}
function routeAll(nodes,groups,edges,width,height){
 const step=20,cols=Math.ceil(width/step)+1,rows=Math.ceil(height/step)+1,blocked=new Uint8Array(cols*rows),used=new Uint16Array(cols*rows);
 const block=(x1,y1,x2,y2)=>{for(let y=Math.ceil(y1/step);y<=Math.floor(y2/step);y++)for(let x=Math.ceil(x1/step);x<=Math.floor(x2/step);x++)if(x>=0&&y>=0&&x<cols&&y<rows)blocked[y*cols+x]=1;};
 block(0,0,width,125);
 for(const n of nodes)block(n.x-10,n.y-10,n.x+n.w+10,n.y+n.h+10);
 for(const g of groups)block(g.x,g.y-2,g.x+g.w,g.y+45);
 const byName=new Map(nodes.map(n=>[n.name,n])),ports=new Map;
 edges.forEach((e,i)=>{
  const a=byName.get(e.from),b=byName.get(e.to);if(!a||!b)throw Error('Missing relation node '+JSON.stringify(e));
  e.id=i;e.a=a;e.b=b;
  for(const [n,other,key] of [[a,b,'start'],[b,a,'end']]){
   const dx=other.x+other.w/2-n.x-n.w/2,dy=other.y+other.h/2-n.y-n.h/2;
   let side=Math.abs(dx)/(n.w/2)>Math.abs(dy)/(n.h/2)?(dx>=0?'R':'L'):(dy>=0?'B':'T');
   if(a===b)side=key==='start'?'R':'B';
   const id=n.name+side;
   if(!ports.has(id))ports.set(id,[]);
   ports.get(id).push({e,key,n,side,order:side==='R'||side==='L'?other.y+other.h/2:other.x+other.w/2});
  }
 });
 for(const n of nodes){
  const sides=['R','B','L','T'];
  const capacity=side=>Math.max(2,Math.floor(((side==='R'||side==='L'?n.h:n.w)-60)/(side==='R'||side==='L'?38:65)));
  for(const side of sides){
   const list=ports.get(n.name+side)||[];
   while(list.length>capacity(side)){
    const p=list.pop();
    const other=sides.filter(s=>s!==side).sort((a,b)=>(ports.get(n.name+a)?.length||0)/capacity(a)-(ports.get(n.name+b)?.length||0)/capacity(b))[0];
    p.side=other;
    if(!ports.has(n.name+other))ports.set(n.name+other,[]);
    ports.get(n.name+other).push(p);
   }
  }
 }
 for(const list of ports.values()){
  list.sort((a,b)=>a.order-b.order||a.e.id-b.e.id);
  list.forEach((p,i)=>{
   const {n,side}=p,len=side==='L'||side==='R'?n.h:n.w;
   const available=[];for(let v=40;v<=len-30;v+=20)available.push(v);
   const index=Math.min(available.length-1,Math.floor((i+.5)*available.length/list.length));
   const offset=available[index]??40;
   const x=side==='L'?n.x:side==='R'?n.x+n.w:n.x+offset;
   const y=side==='T'?n.y:side==='B'?n.y+n.h:n.y+offset;
   const vx=side==='L'?-1:side==='R'?1:0,vy=side==='T'?-1:side==='B'?1:0;
   p.e[p.key]={x,y,vx,vy,outer:{x:x+vx*20,y:y+vy*20}};
  });
 }
 function astar(s,t){
  const sx=Math.round(s.x/step),sy=Math.round(s.y/step),tx=Math.round(t.x/step),ty=Math.round(t.y/step),goal=ty*cols+tx;
  const h=(x,y)=>Math.abs(x-tx)+Math.abs(y-ty);
  const heap=new Heap(),cost=new Map(),parent=new Map();
  const sk=(sy*cols+sx)*3+2;cost.set(sk,0);heap.push({x:sx,y:sy,dir:2,key:sk,g:0,f:h(sx,sy)});
  let result;
  while(heap.a.length){
   const u=heap.pop();if(u.g!==cost.get(u.key))continue;
   if(u.y*cols+u.x===goal){result=u.key;break;}
   for(const [dx,dy,dir]of [[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]){
    const x=u.x+dx,y=u.y+dy,index=y*cols+x;if(x<2||y<2||x>=cols-2||y>=rows-2||blocked[index])continue;
    const key=index*3+dir,g=u.g+1+(u.dir!==2&&u.dir!==dir?2.2:0)+Math.min(30,used[index]*5);
    if(g<(cost.get(key)??Infinity)){cost.set(key,g);parent.set(key,u.key);heap.push({x,y,dir,key,g,f:g+h(x,y)});}
   }
  }
  if(result===undefined)throw Error('Could not route '+JSON.stringify({s,t}));
  const points=[];for(let k=result;k!==undefined;k=parent.get(k)){const index=Math.floor(k/3);points.push({x:index%cols*step,y:Math.floor(index/cols)*step});used[index]++;}
  points.reverse();return points;
 }
 // Place main associations before the lighter actor links.
 for(const e of [...edges].sort((a,b)=>Number(a.audit)-Number(b.audit))){
  const routed=astar(e.start.outer,e.end.outer),points=[{x:e.start.x,y:e.start.y},...routed,{x:e.end.x,y:e.end.y}];
  const simple=[];for(let i=0;i<points.length;i++){const prev=points[i-1],next=points[i+1],p=points[i];if(prev&&next&&(prev.x===p.x&&p.x===next.x||prev.y===p.y&&p.y===next.y))continue;simple.push(p);}
  e.points=simple;
 }
 return edges;
}
function classSvg(n){
 const header=n.ref?'#e2e8f0':n.kind==='join'?'#f6d995':n.kind==='SQL'?'#79cdef':'#b4dfd0';
 const fill=n.ref?'#fff':n.kind==='join'?'#fff9e8':n.kind==='SQL'?'#e6f6fc':'#eef9f4';
 let s='<g id="'+n.name+'" class="uml-class"><rect x="'+n.x+'" y="'+n.y+'" width="'+n.w+'" height="'+n.h+'" fill="'+fill+'" stroke="#243441" stroke-width="2"/>';
 s+='<rect x="'+n.x+'" y="'+n.y+'" width="'+n.w+'" height="'+HEAD+'" fill="'+header+'" stroke="#243441" stroke-width="2"/>';
 s+='<text x="'+(n.x+n.w/2)+'" y="'+(n.y+25)+'" text-anchor="middle" font-size="17">'+esc(n.stereo)+'</text>';
 s+='<text x="'+(n.x+n.w/2)+'" y="'+(n.y+53)+'" text-anchor="middle" font-size="23" font-weight="700">'+esc(n.title)+'</text>';
 n.fields.forEach(([t,f],i)=>s+='<text x="'+(n.x+14)+'" y="'+(n.y+HEAD+25+i*25)+'" font-size="'+(n.ref?'17':'18')+'">− '+esc(f+' : '+t.replace('java.util.',''))+'</text>');
 if(!n.ref&&!n.embedded&&n.kind!=='join'){
  const line=n.y+n.h-57,idType=n.fields.find(f=>f[1]==='id')?.[0]??'Long';
  s+='<path d="M'+n.x+' '+line+'H'+(n.x+n.w)+'" stroke="#243441" stroke-width="1.5"/>';
  s+='<text x="'+(n.x+14)+'" y="'+(line+23)+'" font-size="17">+ getId() : '+idType+'</text><text x="'+(n.x+14)+'" y="'+(line+46)+'" font-size="17">+ setId(id : '+idType+') : void</text>';
 }
 return s+'</g>';
}
function label(text,x,y,color='#263440',size=17){
 const w=text.length*size*.56+10;
 return '<g><rect x="'+(x-w/2)+'" y="'+(y-size+1)+'" width="'+w+'" height="'+(size+5)+'" rx="2" fill="white" fill-opacity=".96"/><text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+size+'" fill="'+color+'">'+esc(text)+'</text></g>';
}
function edgeSvg(e){
 const color=e.audit?'#8a98a6':e.dashed?'#237b62':'#253642';
 const d=e.points.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ');
 let s='<g class="uml-relation"><title>'+esc(e.from+'.'+e.field+' → '+e.to)+'</title><path d="'+d+'" stroke="white" stroke-width="6" fill="none" opacity=".9"/><path d="'+d+'" stroke="'+color+'" stroke-width="'+(e.audit?'1.4':'2')+'" fill="none"'+(e.dashed?' stroke-dasharray="10 6"':'')+'/>';
 if(e.composition){
  const {x,y,vx,vy}=e.start,px=-vy,py=vx;
  s+='<polygon points="'+[[x,y],[x+vx*12+px*7,y+vy*12+py*7],[x+vx*24,y+vy*24],[x+vx*12-px*7,y+vy*12-py*7]].map(p=>p.join(',')).join(' ')+'" fill="#253642"/>';
 }
 s+='</g>';return s;
}
function edgeLabels(e,nodes){
 let s='';
 for(const [p,text]of [[e.start,e.tail],[e.end,e.head]]){
  const along=e.composition&&p===e.start?33:23;
  const x=p.x+p.vx*along+(p.vy?18:0),y=p.y+p.vy*along+(p.vx?-10:0);
  s+=label(text,x,y,e.audit?'#667789':'#253642',17);
 }
 const shouldName=e.dashed||e.from==='CashAdjustment'||e.from==='OrderItem'&&e.to==='OrderItem'||e.from==='ReturnVehicleLink'||e.composition;
 if(shouldName){
  let best=0,segment;
  for(let i=1;i<e.points.length;i++){const a=e.points[i-1],b=e.points[i],len=Math.abs(b.x-a.x)+Math.abs(b.y-a.y);if(len>best){best=len;segment=[a,b];}}
  if(segment){
   const text=e.field,w=text.length*14*.56+10,candidates=[];
   for(let i=1;i<e.points.length;i++){
    const a=e.points[i-1],b=e.points[i];
    for(const t of [.5,.3,.7]){
     const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
     if(a.y===b.y&&Math.abs(b.x-a.x)>w+20)candidates.push({x,y:y-8},{x,y:y+23});
     if(a.x===b.x&&Math.abs(b.y-a.y)>50)candidates.push({x:x+w/2+10,y},{x:x-w/2-10,y});
    }
   }
   const at=candidates.find(p=>nodes.every(n=>p.x+w/2<n.x-5||p.x-w/2>n.x+n.w+5||p.y+6<n.y-5||p.y-15>n.y+n.h+5));
   if(at)s+=label(text,at.x,at.y,e.dashed?'#237b62':'#475569',14);
  }
 }
 return s;
}
async function draw(name,title,subtitle,groups,edges,width,height,notes){
 const nodes=groups.flatMap(g=>g.nodes);
 routeAll(nodes,groups,edges,width,height-250);
 let s='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" fill="#1d3040">';
 s+='<text x="60" y="55" font-size="38" font-weight="700">'+esc(title)+'</text><text x="60" y="95" font-size="23">'+esc(subtitle)+'</text>';
 for(const g of groups)s+='<rect x="'+g.x+'" y="'+g.y+'" width="'+g.w+'" height="'+g.h+'" rx="12" fill="'+(g.mongo?'#f9fcfa':'#fafcfe')+'" stroke="#c6d3de" stroke-width="2"/><text x="'+(g.x+24)+'" y="'+(g.y+34)+'" font-size="26" font-weight="700">'+esc(g.title)+'</text>';
 for(const e of edges)s+=edgeSvg(e);
 for(const n of nodes)s+=classSvg(n);
 for(const e of edges)s+=edgeLabels(e,nodes);
 const ny=height-205;
 s+='<rect x="60" y="'+ny+'" width="'+(width-120)+'" height="170" rx="8" fill="#fffbed" stroke="#c5aa61"/>';
 notes.forEach((t,i)=>s+='<text x="82" y="'+(ny+34+i*29)+'" font-size="20">'+esc(t)+'</text>');
 s+='</g></svg>';
 await fs.writeFile(path.join(directory,name+'.svg'),s);
 const minGap=nodes.every((a,i)=>nodes.slice(i+1).every(b=>a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y));
 if(!minGap)throw Error('Overlapping classes');
 let crossingClass=0;
 for(const e of edges)for(let i=1;i<e.points.length;i++){
  const a=e.points[i-1],b=e.points[i];
  for(const n of nodes){
   const horizontal=a.y===b.y&&a.y>n.y&&a.y<n.y+n.h&&Math.max(Math.min(a.x,b.x),n.x)<Math.min(Math.max(a.x,b.x),n.x+n.w);
   const vertical=a.x===b.x&&a.x>n.x&&a.x<n.x+n.w&&Math.max(Math.min(a.y,b.y),n.y)<Math.min(Math.max(a.y,b.y),n.y+n.h);
   if(horizontal||vertical)crossingClass++;
  }
 }
 if(crossingClass)throw Error('Relation passes through a class: '+crossingClass);
 console.log(name,{classes:nodes.length,relations:edges.length,width,height,noClassOverlap:minGap,relationsThroughClasses:crossingClass});
 return {nodes,edges,width,height};
}
const width=LEFT*2+GW*3+GAP*2;
const sqlGroups=[];let y=160;
for(let row=0;row<2;row++){
 const current=[];
 for(let col=0;col<3;col++){const [title,names]=data.groups[row*3+col];current.push(groupLayout(title,names,LEFT+col*(GW+GAP),y));}
 const h=Math.max(...current.map(g=>g.h));
 current.forEach(g=>g.h=h);sqlGroups.push(...current);y+=h+180;
}
await draw('class-diagram-uml','SƠ ĐỒ LỚP UML — NGHIỆP VỤ POSTGRESQL','28 entity + 1 bảng nối · Các lớp cùng nhóm đặt gần nhau · Bội số ghi tại hai đầu quan hệ',sqlGroups,data.relations,width,y+100,[
 '1 = đúng một · 0..1 = tùy chọn · 0..* = nhiều. Đường liền thể hiện association; đường xám liên kết người thực hiện thao tác.',
 'Các ô có tên lớp, thuộc tính chính và hai phương thức getter/setter đại diện do Lombok sinh.',
 'return_vehicle_unit là bảng nối có sẵn trong SQL, chưa có class Java riêng. OrderItem là class Chi tiết đơn hàng hiện tại.',
 'Đây là sơ đồ lớp lưu dữ liệu; các entity này không có quan hệ kế thừa nên không thêm mũi tên kế thừa.'
]);
const refs=['User','Product','ProductVariant','Brand','Category'].map((n,i)=>Object.assign(build(n,true),{x:800+i*520,y:220}));
const mgroups=[{title:'Tham chiếu tới các lớp PostgreSQL đã có trong ảnh thứ nhất',x:740,y:150,w:2720,h:300,nodes:refs}];
const docsGroups=data.mongoGroups.map(([title,names],i)=>({...groupLayout(title,names,LEFT+i*(GW+GAP),660),mongo:true}));
const h=Math.max(...docsGroups.map(g=>g.h));docsGroups.forEach(g=>g.h=h);mgroups.push(...docsGroups);
const mongoRelations=[
 ['ProductDetails','Product','productId','1','0..1'],['Cart','User','userId','1','0..1'],
 ['CartLine','Product','productId','1','0..*'],['CartLine','ProductVariant','variantId','0..1','0..*'],
 ['WishlistItem','User','userId','1','0..*'],['WishlistItem','Product','productId','1','0..*'],['WishlistItem','ProductVariant','variantId','0..1','0..*'],
 ['Review','User','userId','1','0..*'],['Review','Product','productId','1','0..*'],
 ['TrackingIdentity','User','userId','0..1','0..*'],['TrackingState','User','userId','0..1','0..*'],
 ['UserEvent','User','userId','0..1','0..*'],['UserEvent','Product','productId','0..1','0..*'],
 ['UserEvent','Brand','brandId','0..1','0..*'],['UserEvent','Category','categoryId','0..1','0..*'],
 ['UserProfile','User','userId','1','0..1'],['AiAuditLog','ChatConversation','conversationId','0..1','0..*'],
 ['ChatConversation','User','owner=user:id','0..1','0..*'],['ChatConversation','ChatGuest','owner=guest:id','0..1','0..*']
].map(([from,to,field,head,tail])=>({from,to,field,head,tail,dashed:true}));
mongoRelations.push({from:'Cart',to:'CartLine',field:'items',head:'0..*',tail:'1',composition:true});
await draw('class-diagram-mongodb-uml','SƠ ĐỒ LỚP UML — MONGODB VÀ THAM CHIẾU SQL','12 document + Cart.Line nhúng · Các ô trắng là tham chiếu tới lớp PostgreSQL, không phải lớp mới',mgroups,mongoRelations,width,660+h+310,[
 'Đường đứt: tham chiếu bằng ID/owner trong ứng dụng; không có khóa ngoại xuyên PostgreSQL và MongoDB.',
 'Hình thoi đặc: composition — Cart chứa các Cart.Line nhúng. Hai lựa chọn owner=user hoặc owner=guest loại trừ nhau.',
 'Article hiện là nội dung độc lập, chưa lưu tác giả hay liên kết sản phẩm; sơ đồ giữ đúng cấu trúc hiện tại.',
 'Các bội số của tham chiếu MongoDB mô tả quy tắc sử dụng trong ứng dụng; không phải tất cả đều do database cưỡng chế.'
]);

