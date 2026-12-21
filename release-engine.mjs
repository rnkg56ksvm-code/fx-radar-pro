import {pairs,validBars} from './engine.mjs';
export {pairs};
export const universe=[...pairs,'EUR/CHF','GBP/CHF','AUD/CHF','EUR/CAD','GBP/CAD','AUD/CAD','CAD/JPY','CHF/JPY'];
export const currencies=['USD','EUR','JPY','GBP','AUD','CHF','CAD'];
const MIN=60000, finite=Number.isFinite;
export function parseBars(j,p,n,now=Date.now()){
 if(j?.symbol!==p.replace('/','')||j.interval!==(n===60?'1h':n+'m')||!Array.isArray(j.bars))throw Error('OHLC schema');
 const rows=j.bars.filter(x=>x.isOpen===false).map(x=>({t:Date.parse(x.openTime),o:x.open,h:x.high,l:x.low,c:x.close,backfilled:x.backfilled===true})).sort((a,b)=>a.t-b.t);
 if(rows.some((x,i)=>![x.t,x.o,x.h,x.l,x.c].every(finite)||x.l<=0||x.h<Math.max(x.o,x.c)||x.l>Math.min(x.o,x.c)||x.t+n*MIN>now||(i&&x.t===rows[i-1].t)))throw Error('invalid OHLC');return rows;
}
export function parseTick(t,p,now=Date.now()){
 const at=Date.parse(t?.timestamp);if(t?.symbol!==p.replace('/','')||t.marketState!=='open'||t.stale!==false||![at,t.bid,t.ask].every(finite)||t.bid<=0||t.ask<t.bid||now-at<0||now-at>90e3)throw Error('quote unavailable/stale');return {at,bid:t.bid,ask:t.ask,mid:(t.bid+t.ask)/2,spread:t.ask-t.bid};
}
export function parseEvents(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.length>=500)throw Error('calendar missing/truncated');const ids=new Set();return rows.filter(e=>currencies.includes(e.currency)&&e.importance==='high'&&e.type!=='holiday').map(e=>{
 const at=Date.parse(e.time);if(typeof e.id!=='string'||ids.has(e.id)||!finite(at)||typeof e.name!=='string')throw Error('calendar invalid');ids.add(e.id);return {id:e.id,currency:e.currency,name:e.name,at,exact:e.timeMode==='exact',actual:finite(e.actual)?e.actual:null,forecast:finite(e.forecast)?e.forecast:null,unit:e.unit||'',multiplier:e.multiplier||'',revision:e.revision,sourceUrl:typeof e.sourceUrl==='string'&&e.sourceUrl.startsWith('https://')?e.sourceUrl:null};});
}
export function snapshotForecasts(events,old={},now=Date.now()){
 const out=Object.fromEntries(Object.entries(old).filter(([,v])=>now-v.at<7*864e5));for(const e of events){if(e.exact&&e.at>now&&e.at-now<=48*3600e3&&e.actual===null&&finite(e.forecast))out[e.id]={at:e.at,currency:e.currency,name:e.name,forecast:e.forecast,unit:e.unit,multiplier:e.multiplier,capturedAt:now};}return out;
}
export function surprise(e,s,now=Date.now()){
 if(!e.exact||now-e.at<0||now-e.at>120*MIN||!s||s.at!==e.at||s.name!==e.name||s.currency!==e.currency||s.unit!==e.unit||s.multiplier!==e.multiplier||s.capturedAt>=e.at||!finite(e.actual)||!finite(s.forecast)||e.revision>0)return null;
 let sign=0,minimum=Infinity;const name=e.name.trim();
 if(/^(manufacturing|services|composite) PMI(?: \([^)]*\))?$/i.test(name)){sign=1;minimum=1;if(!['','index','point'].includes(e.unit))return null;}
 else if(/^(unemployment rate)(?: \([^)]*\))?$/i.test(name)&&e.unit==='percent'){sign=-1;minimum=.2;}
 else if(/^(GDP(?: Growth Rate)?|Gross Domestic Product) (?:QoQ|YoY|q\/q|y\/y)(?: \([^)]*\))?$/i.test(name)&&e.unit==='percent'){sign=1;minimum=.2;}
 else return null;
 const delta=e.actual-s.forecast;if(Math.abs(delta)+1e-9<minimum)return null;return {...e,forecast:s.forecast,capturedAt:s.capturedAt,delta,direction:Math.sign(delta)*sign};
}
export function strength(pair,market,now){const [b,q]=pair.split('/');const by={};for(const [p,bars] of Object.entries(market)){if(p===pair||!validBars(bars,15,now))continue;const [x,y]=p.split('/'),a=bars.at(-1),z=bars.at(-5);const r=Math.log(a.c/z.c)*1e4;(by[x]??=[]).push(r);(by[y]??=[]).push(-r);}const avg=k=>by[k]?.length>=2?by[k].reduce((a,v)=>a+v,0)/by[k].length:null;return {base:avg(b),quote:avg(q),baseN:by[b]?.length||0,quoteN:by[q]?.length||0};}
export function analyze({pair,bars,tick,events,forecasts,calendarAt,coverage,market,macro,newsRisk=false,now=Date.now()}){
 const hold=reason=>({pair,side:'見送り',reason,at:now});const [base,quote]=pair.split('/');
 if(!finite(calendarAt)||now-calendarAt<0||now-calendarAt>10*MIN||![base,quote].every(c=>coverage?.includes(c)))return hold('経済指標データ不足');
 if(!bars||![5,15,60].every(n=>validBars(bars[n],n,now)))return hold('確定足不足・鮮度不足');
 if(!tick||now-tick.at>90e3||now-tick.at<0)return hold('気配値不足');
 const related=events.filter(e=>[base,quote].includes(e.currency));
 if(related.some(e=>!e.exact&&Math.abs(now-e.at)<36*3600e3))return hold('時刻未確定の重要イベント');
 if(related.some(e=>e.exact&&e.at>now&&e.at-now<=30*MIN))return hold('重要指標発表前');
 if(related.some(e=>e.exact&&now>=e.at&&now-e.at<15*MIN))return hold('発表直後の急変回避');
 if(newsRisk)return hold('突発ニュース・要人発言のリスク確認中');
 const recent=related.filter(e=>e.exact&&now-e.at>=15*MIN&&now-e.at<=120*MIN);
 const signals=recent.map(e=>surprise(e,forecasts[e.id],now)).filter(Boolean).map(e=>({...e,pairDirection:e.direction*(e.currency===base?1:-1)}));
 if(!signals.length)return hold('発表前予想を確認できる経済指標サプライズなし');
 if(recent.length!==signals.length)return hold('同時期の重要指標に未評価項目あり');
 const dir=signals[0].pairDirection;if(signals.some(e=>e.pairDirection!==dir))return hold('経済指標の方向が矛盾');
 if(macro?.ok&&finite(macro.observedAt)&&now-macro.observedAt>=0&&now-macro.observedAt<3600e3&&macro.direction===-dir)return hold('日次金利差の方向と矛盾');
 const st=strength(pair,market,now);if(st.base===null||st.quote===null||dir*(st.base-st.quote)<2)return hold('他通貨ペアによる相対強弱の裏付け不足');
 const a=bars[5],last=a.at(-1);if(last.t<Math.max(...signals.map(e=>e.at)))return hold('発表後の確定足待ち');
 const trend=n=>dir*(bars[n].at(-1).c-bars[n].at(-3).c)>0;
 if(![5,15,60].every(trend))return hold('時間足の方向不一致');
 const ranges=a.slice(-14).map((b,i)=>{const prev=a[a.length-15+i].c;return Math.max(b.h-b.l,Math.abs(b.h-prev),Math.abs(b.l-prev));});const atr=ranges.reduce((s,x)=>s+x,0)/14;
 if(!finite(atr)||atr<=0||tick.spread>atr*.15||Math.abs(tick.mid-last.c)>atr)return hold('スプレッド過大または価格急変');
 const entry=dir===1?tick.ask:tick.bid,risk=1.5*atr;
 if(entry-dir*risk<=0||entry+dir*risk*1.5<=0)return hold('価格異常');
 return {pair,side:dir===1?'上昇研究候補':'下落研究候補',direction:dir,mode:'research',bar:last.t,at:now,reference:entry,sl:entry-dir*risk,tp:entry+dir*risk*1.5,spread:tick.spread,score:'条件一致（勝率未推定）',strength:st,events:signals.map(({id,name,currency,actual,forecast,unit,delta,sourceUrl,capturedAt})=>({id,name,currency,actual,forecast,unit,delta,sourceUrl,capturedAt})),eventKey:signals.map(e=>e.id).sort().join(','),reason:signals.map(e=>e.currency+' '+e.name+': 実績 '+e.actual+' / 事前予想 '+e.forecast).join('、')+'・相対強弱と確定足が一致',macro:macro?.ok?macro.explanation:null};
}
export function observe(r,bars,now=Date.now()){
 if(r.outcome)return r;const target=r.at+60*MIN;const usable=(bars||[]).filter(b=>b.t>=r.at&&b.t+5*MIN<=Math.min(now,target)&&!b.backfilled).sort((a,b)=>a.t-b.t);const start=Math.ceil(r.at/(5*MIN))*5*MIN;let expected=start;
 for(const b of usable){if(b.t!==expected)return now>target+10*MIN?{...r,outcome:'欠測'}:r;expected+=5*MIN;const h=b.h-r.direction*r.spread/2,l=b.l-r.direction*r.spread/2;const sl=r.direction===1?l<=r.sl:h>=r.sl,tp=r.direction===1?h>=r.tp:l<=r.tp;if(sl||tp)return {...r,outcome:sl?'SL観測（同足両到達はSL扱い）':'TP観測',exit:sl?r.sl:r.tp,exitAt:b.t+5*MIN,paperR:r.direction*((sl?r.sl:r.tp)-r.reference)/Math.abs(r.reference-r.sl)};}
 if(now<target+5*MIN)return r;const last=usable.at(-1);if(!last||last.t+5*MIN<target-5*MIN)return {...r,outcome:'欠測'};const exit=last.c-r.direction*r.spread/2;return {...r,outcome:'時間終了観測',exit,exitAt:last.t+5*MIN,paperR:r.direction*(exit-r.reference)/Math.abs(r.reference-r.sl)};
}