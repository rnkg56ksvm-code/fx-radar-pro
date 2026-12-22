import {surprise} from './release-engine.mjs';
const M=60000, W=5*M;
const finite=Number.isFinite;
const good=b=>b&&[b.t,b.c].every(finite)&&b.c>0&&b.backfilled!==true;
export function eventReaction(e,bars,now=Date.now()){
 if(!e?.exact||!finite(e.at)||e.at>now||!Array.isArray(bars))return {state:'未確認'};
 // Only use the last fully pre-release close and the first fully closed candle
 // ending at or after the horizon; all intervening bars must be present.
 const end=Math.floor(e.at/W)*W,base=bars.find(b=>b.t===end-W);
 if(!good(base))return {state:'発表前価格不足'};
 const by=new Map(bars.map(b=>[b.t,b]));const horizon=mins=>{const finish=Math.ceil((e.at+mins*M)/W)*W;if(now<finish)return {state:'観測待ち'};let last;for(let t=end;t<finish;t+=W){last=by.get(t);if(!good(last))return {state:'欠測'}}const bp=10000*Math.log(last.c/base.c);return {state:'観測済み',bp:Math.round(bp*100)/100,at:finish}};
 return {state:'基準価格確認',m15:horizon(15),m60:horizon(60)};
}
export function auditEvents({pair,bars,events,forecasts,now=Date.now()}){
 const [b,q]=pair.split('/');const relevant=(events||[]).filter(e=>[b,q].includes(e.currency)&&e.exact&&e.at<=now&&now-e.at<=180*M);
 return relevant.map(e=>{
 const s=forecasts?.[e.id],captured=!!s&&s.at===e.at&&s.capturedAt<e.at&&s.currency===e.currency&&s.name===e.name&&s.unit===e.unit&&s.multiplier===e.multiplier&&finite(s.forecast);
 const v=surprise(e,s,Math.min(now,e.at+120*M));
 const reaction=eventReaction(e,bars,now);const dir=v?v.direction*(e.currency===b?1:-1):null;
 const alignment=x=>x?.state==='観測済み'&&dir!==null?(Math.abs(x.bp)<2?'変化小':Math.sign(x.bp)===dir?'仮説と一致':'仮説と逆方向'):'未評価';
 return {id:pair+':'+e.id,pair,eventAt:e.at,captured,actualAvailable:finite(e.actual),supported:!!v,reaction,alignment15:alignment(reaction.m15),alignment60:alignment(reaction.m60)};
 });
}
export function mergeAudit(old,rows,now=Date.now()){
 const m=new Map((Array.isArray(old)?old:[]).filter(x=>finite(x.eventAt)&&now-x.eventAt<=30*86400000).map(x=>[x.id,x]));
 for(const r of rows){const prev=m.get(r.id);if(prev?.supported&&prev.reaction?.m60?.state==='観測済み')continue;
 // Freeze a completed 60-minute observation, and never turn a revised or
 // missing observation into a favorable outcome by silently replacing it.
 if(prev?.reaction?.m60?.state==='観測済み'&&prev.actualAvailable&&prev.captured&&!prev.supported)continue;
 // A missing actual is not a completed evaluation. Allow the first available actual during the observation window.
 m.set(r.id,r);}
 return [...m.values()].sort((a,b)=>a.eventAt-b.eventAt).slice(-1000);
}
export function summarizeAudit(rows){
 const arr=Array.isArray(rows)?rows:[];const stats={observations:arr.length,captured:arr.filter(x=>x.captured).length,actual:arr.filter(x=>x.actualAvailable).length,eligible:arr.filter(x=>x.supported).length,aligned15:0,opposed15:0,flat15:0,aligned60:0,opposed60:0,flat60:0,unassessed60:0};
 for(const r of arr){for(const n of [15,60]){const a=r['alignment'+n];if(a==='仮説と一致')stats['aligned'+n]++;else if(a==='仮説と逆方向')stats['opposed'+n]++;else if(a==='変化小')stats['flat'+n]++;else if(n===60)stats.unassessed60++;}}
 return stats;
}
