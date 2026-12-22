import fs from 'node:fs';import http from 'node:http';import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';import {config} from './state.mjs';import {nextSlot,readStatus,statusHealth} from './runtime.mjs';
// An independent worker. Stop GitHub monitoring before enabling this worker.
config(process.env.FX_RADAR_CONFIG);
const origin='https://rnkg56ksvm-code.github.io',file='.runtime/status.json',interval=300000;
fs.mkdirSync('.runtime',{recursive:true,mode:0o700});
let stopping=false,child=null,lastSuccess=0,startedAt=Date.now(),lastError=false;
const controller=new AbortController();
const server=http.createServer((req,res)=>{
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':origin,'Vary':'Origin'};
 const send=(code,obj)=>{res.writeHead(code,headers);res.end(JSON.stringify(obj))};
 if(req.method!=='GET')return send(405,{error:'method'});
 const route=(req.url||'').split('?')[0];
 const d=readStatus(file);if(route==='/healthz'){const healthy=!lastError&&lastSuccess>0&&statusHealth(d);return send(healthy?200:503,{healthy,lastSuccess:lastSuccess||null})}
 if(route==='/status.json')return d?send(200,d):send(503,{error:'no scan'});
 return send(404,{error:'not found'});
});
server.requestTimeout=10000;server.headersTimeout=5000;server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('FX monitor service started'));
const env={...process.env,FX_TEST:'false',GITHUB_REPOSITORY:'rnkg56ksvm-code/fx-radar-pro',FX_WORKER_MODE:'continuous'};
function run(file,timeout){return new Promise(resolve=>{
 if(stopping)return resolve(false);let finished=false;
 const p=spawn(process.execPath,[file],{env,stdio:'inherit',shell:false});child=p;
 let killTimer;const timer=setTimeout(()=>{p.kill('SIGTERM');killTimer=setTimeout(()=>p.kill('SIGKILL'),3000);killTimer.unref()},timeout);
 const done=ok=>{if(finished)return;finished=true;clearTimeout(timer);clearTimeout(killTimer);child=null;resolve(ok)};
 p.once('error',()=>done(false));p.once('close',(code,signal)=>done(code===0&&!signal));
})}
async function scan(){
 // Never resend a prior outbox after a failed scan or restart.
 fs.rmSync('.runtime/outbox.enc',{force:true});
 const ok=await run('monitor.mjs',180000);if(!ok){lastError=true;console.error('Scan failed: no delivery');return}
 const sent=await run('deliver.mjs',95000);lastError=!sent;if(sent){lastSuccess=Date.now();fs.rmSync('.runtime/outbox.enc',{force:true})}
}
function stop(){if(stopping)return;stopping=true;controller.abort();if(child){child.kill('SIGTERM');const p=child;setTimeout(()=>p.kill('SIGKILL'),3000).unref()}server.close()}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
while(!stopping){try{await scan()}catch{lastError=true;console.error('Scan cycle failed')};if(stopping)break;const target=nextSlot(Date.now(),interval);try{await sleep(Math.max(0,target-Date.now()),undefined,{signal:controller.signal})}catch{if(stopping)break;throw Error('scheduler sleep failed')}}
