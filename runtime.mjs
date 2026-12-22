import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
export function atomicWrite(file,data){const temp=file+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(temp,data,{mode:0o600,flag:'wx'});fs.renameSync(temp,file)}finally{try{fs.unlinkSync(temp)}catch(e){if(e.code!=='ENOENT')throw e}}}
export function nextSlot(now,interval=300000){if(!Number.isFinite(now)||!Number.isInteger(interval)||interval<60000)throw Error('Invalid interval');return (Math.floor(now/interval)+1)*interval}
export function statusHealth(d,now=Date.now()){return !!d&&d.schema===1&&Number.isFinite(d.checkedAt)&&now-d.checkedAt>=0&&now-d.checkedAt<=600000&&Array.isArray(d.rows)&&d.rows.length===10}
export function readStatus(file){try{const raw=fs.readFileSync(file,'utf8');if(raw.length>24000)return null;const d=JSON.parse(raw);if(d.schema!==1||!Array.isArray(d.rows)||d.rows.length!==10||!Number.isFinite(d.checkedAt))return null;return d}catch{return null}}
