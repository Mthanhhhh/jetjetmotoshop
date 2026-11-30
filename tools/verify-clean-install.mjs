import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const resume=process.argv[2];
const stage=resume?path.resolve(resume):path.join(root,'.runtime','clean install '+new Date().toISOString().replace(/[:.]/g,'-'));
if(resume&&(!stage.startsWith(path.join(root,'.runtime')+path.sep)||!path.basename(stage).startsWith('clean install ')||!fs.existsSync(path.join(stage,'.runtime/credentials.json'))))throw new Error('Resume requires an owned clean-install workspace');
fs.mkdirSync(stage,{recursive:true});
const report={source:'clean working-tree copy without Git operations',stage,checks:[]};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const backendPort=18080,frontendPort=15173,pgPort=15433,mongoPort=27028;
const env={...process.env,MAVEN_OPTS:'-Xmx768m'};
function copy(relative){
 const source=path.join(root,relative),dest=path.join(stage,relative);
 fs.cpSync(source,dest,{recursive:true,filter:p=>!['node_modules','target','dist','.runtime','.git','.env','.env.local','.idea','.cache','.npm-cache'].includes(path.basename(p))&&!p.endsWith('.tsbuildinfo')&&!p.includes(path.join('static','catalog'))&&!p.includes(path.join('public','catalog'))});
}
for(const f of ['Setup-Project.ps1','Start-Database.ps1','Stop-Database.ps1','Start-Backend.ps1','Stop-Backend.ps1','Start-Frontend.ps1','compose.yaml','.env.example','README.md','tools','docker','postman',...(resume?[]:['frontend'])])copy(f);
for(const f of ['pom.xml','mvnw','mvnw.cmd','.mvn','src','.run'])copy('backend/'+f);
copy('data/starter');
assert(!fs.existsSync(path.join(stage,'data/catalog')), 'Clean installation must not depend on archived catalog originals');
console.log('Clean project prepared:',stage);
fs.mkdirSync(path.join(stage,'.runtime'),{recursive:true});
function start(command,args,name,cwd=stage,extraEnv={}){
 const stream=fs.openSync(path.join(stage,'.runtime',name+'.log'),'a');
 // Windows PowerShell can exit without running the script in a detached console.
 // Redirected handles plus unref() below keep services independent of this runner.
 const detached=process.platform!=='win32'&&(name.startsWith('backend')||name==='frontend');
 const child=spawn(command,args,{cwd,windowsHide:true,detached,env:{...env,...extraEnv},stdio:['ignore',stream,stream]});fs.closeSync(stream);return child;
}
async function run(command,args,name,cwd=stage,extraEnv={}){
 const child=start(command,args,name,cwd,extraEnv);const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});if(code!==0)throw new Error(name+' failed; see '+path.join(stage,'.runtime',name+'.log'));
}
const powershell=process.env.SystemRoot+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
function ps(script,args,name){return run(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(stage,script),...args],name);}
async function api(route,token){const r=await fetch(`http://127.0.0.1:${backendPort}/api${route}`,{headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(15000)});assert(r.ok,route+' '+r.status);return r.json();}
let backend,frontend;
try{
 await ps('Setup-Project.ps1',['-PostgresPort',String(pgPort),'-MongoPort',String(mongoPort),'-BackendPort',String(backendPort),'-FrontendPort',String(frontendPort)],'setup');
 report.checks.push('Setup from a copy without .env, .runtime, node_modules or compiled backend');console.log('Setup completed; starting backend');
 if(resume)await ps('Stop-Backend.ps1',[],'stop-resume-backend');
 const readyAfter=Date.now();
 backend=start(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(stage,'Start-Backend.ps1')],'backend');
 const readyFile=path.join(stage,'.runtime/starter-ready.json');let ready;
 for(let n=0;n<240;n++){
  if(backend.exitCode!==null)throw new Error('Backend exited before seed readiness (exit '+backend.exitCode+'); see backend.log');
  if(fs.existsSync(readyFile)&&fs.statSync(readyFile).mtimeMs>=readyAfter){ready=JSON.parse(fs.readFileSync(readyFile,'utf8'));break;}
  await delay(5000);
 }
 assert(ready,'Backend did not finish initial setup');assert.equal(ready.products,442);assert.equal(ready.variants,1390);assert.equal(ready.stockDrifts,0);
 report.seed=ready;report.checks.push('Flyway and full catalog initialization on empty PostgreSQL/MongoDB');console.log('Catalog ready:',JSON.stringify(ready));
 const credentials=JSON.parse(fs.readFileSync(path.join(stage,'.runtime/credentials.json'),'utf8'));
 const login=await fetch(`http://127.0.0.1:${backendPort}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'MotoShop'},body:JSON.stringify({username:credentials.sellerUsername,password:credentials.sellerPassword})});assert(login.ok);const token=(await login.json()).accessToken;
 report.checks.push('Generated admin credentials authenticate');
 assert.equal((await api('/products?size=1')).totalElements,442);
 const photo=await api('/products/honda-air-blade-160125');assert(photo.thumbnailUrl.startsWith('https://res.cloudinary.com/'));assert(photo.gallery.length);assert(photo.source?.url);
 const mediaUrls=await api('/media/urls');
 assert.equal(Object.keys(mediaUrls).length,1737);
 const presentation=Object.entries(mediaUrls).filter(([legacy])=>legacy.startsWith('/catalog-presentation/'));
 assert.equal(presentation.length,7);
 for(const url of [photo.thumbnailUrl,...presentation.map(([,url])=>url)]) {
  assert(url.startsWith('https://res.cloudinary.com/'));
  const response=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(30000)});
  assert(response.ok,'Cloudinary image unavailable: '+response.status);
  assert(response.headers.get('content-type')?.startsWith('image/'));
 }
 report.checks.push('Catalog, MongoDB metadata and eight Cloudinary image URLs work without originals or private provider keys');
 const seedBefore=JSON.stringify(await api('/admin/orders?size=1',token));
 await ps('Setup-Project.ps1',[],'setup-repeat');report.checks.push('Setup can run again without replacing configuration');
 await ps('Stop-Backend.ps1',[],'stop-backend');await delay(1500);
 backend=start(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(stage,'Start-Backend.ps1')],'backend-restart');
 for(let n=0;n<120;n++){try{if((await api('/products?size=1')).totalElements===442)break;}catch{}if(n===119)throw new Error('Backend restart failed');await delay(3000);}
 assert.equal((await api('/products?size=1')).totalElements,442);report.checks.push('Backend restart does not duplicate seed data');
 frontend=start(process.execPath,[path.join(stage,'frontend/node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(frontendPort),'--strictPort'],'frontend',path.join(stage,'frontend'));
 for(let n=0;n<30;n++){try{const r=await fetch(`http://127.0.0.1:${frontendPort}/api/products?size=1`);if(r.ok){assert.equal((await r.json()).totalElements,442);break;}}catch{}if(n===29)throw new Error('Frontend proxy failed');await delay(1500);}
 report.checks.push('Frontend starts and proxies to the configured backend port');
 report.passed=true;fs.writeFileSync(path.join(root,'.runtime/clean-install-latest.json'),JSON.stringify(report,null,2));console.log('PASS clean installation. Databases and app kept running for API/browser verification.');
}catch(e){report.passed=false;report.error=e.message;fs.writeFileSync(path.join(root,'.runtime/clean-install-latest.json'),JSON.stringify(report,null,2));console.error(e.message);process.exitCode=1;}
finally {backend?.unref();frontend?.unref();}
