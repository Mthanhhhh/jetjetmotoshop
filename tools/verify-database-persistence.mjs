import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const clean=JSON.parse(fs.readFileSync(path.join(root,'.runtime/clean-install-latest.json'),'utf8'));
assert(clean.passed);const stage=clean.stage;
assert(stage.startsWith(path.join(root,'.runtime')+path.sep));
const values=Object.fromEntries(fs.readFileSync(path.join(stage,'.env'),'utf8').split(/\r?\n/).filter(x=>/^[A-Z_]+=/.test(x)).map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)]));
const ps=process.env.SystemRoot+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function run(command,args){let output='';const child=spawn(command,args,{cwd:stage,windowsHide:true,env:process.env});child.stdout.on('data',b=>output+=b);child.stderr.on('data',()=>{});const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});if(code!==0)throw new Error(command+' failed during persistence verification');return output;}
const shell=script=>run(ps,['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(stage,script)]);
async function snapshot(){
 const sql="select json_build_object('products',(select count(*) from product),'variants',(select count(*) from product_variant),'users',(select count(*) from users),'orders',(select count(*) from orders),'cancelledOrders',(select count(*) from orders where status='CANCELLED'),'stockDrifts',(select count(*) from product p where p.stock_quantity<>(select coalesce(sum(v.stock_quantity),0) from product_variant v where v.product_id=p.id)));";
 const postgres=JSON.parse(await run('docker',['compose','exec','-T','postgres','psql','-U','motoshop','-d','motoshop','-At','-c',sql]));
 const js='const d=db.getSiblingDB("motoshop");print(JSON.stringify({details:d.product_details.countDocuments({}),articles:d.articles.countDocuments({}),seedStatus:d.setup_state.findOne({_id:"starter-catalog-v1"}).status}));';
 const mongodb=JSON.parse(await run('docker',['compose','exec','-T','mongo','sh','-c',`mongosh --quiet --username root --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval '${js}'`]));
 return {postgres,mongodb};
}
let backend;
try{
 const before=await snapshot();await shell('Stop-Backend.ps1');await shell('Stop-Database.ps1');await shell('Start-Database.ps1');
 const after=await snapshot();assert.deepEqual(after,before);assert.equal(after.postgres.stockDrifts,0);
 const log=fs.openSync(path.join(stage,'.runtime/persistence-backend.log'),'a');const readyAfter=Date.now();
 backend=spawn(ps,['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(stage,'Start-Backend.ps1')],{cwd:stage,windowsHide:true,detached:true,env:{...process.env,MAVEN_OPTS:'-Xmx768m'},stdio:['ignore',log,log]});fs.closeSync(log);
 for(let n=0;n<180;n++){if(backend.exitCode!==null)throw new Error('Backend did not restart');const file=path.join(stage,'.runtime/starter-ready.json');if(fs.existsSync(file)&&fs.statSync(file).mtimeMs>=readyAfter)break;if(n===179)throw new Error('Readiness timeout after restart');await pause(3000);}
 assert.deepEqual(await snapshot(),before);
 const c=JSON.parse(fs.readFileSync(path.join(stage,'.runtime/credentials.json'),'utf8'));
 const login=await fetch(`http://127.0.0.1:${values.SERVER_PORT}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'MotoShop'},body:JSON.stringify({username:c.sellerUsername,password:c.sellerPassword})});assert(login.ok,'Generated credentials must survive restart');
 const result={passed:true,checks:['Removed and recreated only the two owned database containers without deleting volumes','SQL business records and MongoDB documents remained unchanged','Restarted backend skipped completed seed and preserved generated credentials'],before,after};
 fs.writeFileSync(path.join(root,'.runtime/database-persistence-verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(e){console.error(e.message);process.exitCode=1;}finally{backend?.unref();}
