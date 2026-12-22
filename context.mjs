import {validBars} from './engine.mjs';
import {strength} from './release-engine.mjs';
import {csv} from './macro.mjs';
const areas={US:'USD',XM:'EUR',JP:'JPY',GB:'GBP',AU:'AUD',CH:'CHF',CA:'CAD'};
export function parsePolicy(text,now=Date.now()){
 const [head,...rows]=csv(text.replace(/^\uFEFF/,''));if(!head)throw Error('policy empty');const idx=k=>head.findIndex(x=>x.trim().split(':')[0]===k);const a=idx('REF_AREA'),d=idx('TIME_PERIOD'),v=idx('OBS_VALUE');if([a,d,v].some(i=>i<0))throw Error('policy schema');
 const out={};for(const row of rows){const currency=areas[row[a]?.split(':')[0].trim()],date=row[d],raw=row[v],value=Number(raw),t=Date.parse(date);if(!currency||!raw?.trim()||!Number.isFinite(value)||value< -10||value>30||!Number.isFinite(t)||t>now||now-t>14*86400000)continue;(out[currency]??={})[date]=value;}return out;
}
export async function policyRates(get,now=Date.now()){const start=new Date(now-14*86400000).toISOString().slice(0,10);const response=await get('https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.US+XM+JP+GB+AU+CH+CA?startPeriod='+start+'&format=csv',{headers:{Accept:'text/csv'}});return parsePolicy(await response.text(),now);}
export function describe(pair,bars,market,macro,policy,now){
 const [b,q]=pair.split('/');const days=Object.keys(policy?.[b]||{}).filter(d=>Object.hasOwn(policy?.[q]||{},d)&&Date.parse(d)<=now&&now-Date.parse(d)<=14*86400000).sort();const date=days.at(-1);const policyContext=date?(policy[b][date]>policy[q][date]?'基軸通貨の政策金利が高い':policy[b][date]<policy[q][date]?'決済通貨の政策金利が高い':'同水準'):'未確認';
 const price=[5,15,60].map(n=>validBars(bars?.[n],n,now)?Math.sign(bars[n].at(-1).c-bars[n].at(-3).c):null);
 const trend=price.includes(null)?'未確認':price.every(x=>x===1)?'3時間足とも上昇':price.every(x=>x===-1)?'3時間足とも下落':'方向混在';
 const s=strength(pair,market,now);const relative=s.base===null||s.quote===null?'未確認':s.base-s.quote>2?'基軸通貨優勢':s.base-s.quote< -2?'決済通貨優勢':'差が小さい';
 const m=macro?.ok&&now-macro.observedAt>=0&&now-macro.observedAt<=3600000?(macro.direction===1?'基軸側に拡大':macro.direction===-1?'決済側に拡大':'変化小'):'未確認';
 return {trend,relative,policy:policyContext,policyDate:date||null,yieldContext:m};
}
