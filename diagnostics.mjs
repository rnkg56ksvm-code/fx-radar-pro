import {pairs,validBars} from './engine.mjs';
export const reasons=['経済指標データ不足','確定足不足・鮮度不足','気配値不足','時刻未確定の重要イベント','重要指標発表前','発表直後の急変回避','突発ニュース・要人発言のリスク確認中','発表前予想を確認できる経済指標サプライズなし','同時期の重要指標に未評価項目あり','経済指標の方向が矛盾','日次金利差の方向と矛盾','他通貨ペアによる相対強弱の裏付け不足','発表後の確定足待ち','時間足の方向不一致','スプレッド過大または価格急変','価格異常','取得不可'];
export function pairHealth(pair,bars,tick,cal,news,macro,now){
 return {pair,frames:[5,15,60].map(n=>validBars(bars?.[n],n,now)),quote:!!tick&&Number.isFinite(tick.at)&&now-tick.at>=0&&now-tick.at<=90000,calendar:!!cal&&Number.isFinite(cal.calendarAt)&&now-cal.calendarAt>=0&&now-cal.calendarAt<=600000&&pair.split('/').every(c=>cal.coverage?.includes(c)),news:Array.isArray(news)&&news.length>0,macro:macro?.ok===true};
}
export function publicStatus({now,previous,results,health,calendar,news,forecasts,officialStatus,auditSummary,workerMode}){
 const rows=pairs.map(pair=>{
 const r=results.find(x=>x.pair===pair),h=health.find(x=>x.pair===pair);
 return {pair,result:r?.mode==='research'?'研究条件一致':r?'見送り':'未確認',reason:r?.mode==='research'?'研究条件一致（方向・価格は端末通知のみ）':reasons.includes(r?.reason)?r.reason:'取得不可',frames:[0,1,2].map(i=>h?.frames?.[i]===true),quote:h?.quote===true,calendar:h?.calendar===true,news:h?.news===true,macro:h?.macro===true,context:safeContext(h?.context),newsContext:safeNews(h?.newsContext)};
 });
 return {schema:1,workerMode:workerMode==='continuous'?'continuous':'github',checkedAt:now,intervalMs:Number.isFinite(previous)&&previous>0&&previous<=now?now-previous:null,calendar:!!calendar,news:Array.isArray(news)&&news.length>0,forecastCount:Object.keys(forecasts||{}).length,eventStudy:safeAudit(auditSummary),officialNews:Object.fromEntries(['USD','EUR','JPY'].map(c=>[c,officialStatus?.[c]===true])),rows};
}

function safeContext(x){const choose=(key,allowed)=>allowed.includes(x?.[key])?x[key]:'未確認';return {trend:choose('trend',['3時間足とも上昇','3時間足とも下落','方向混在']),relative:choose('relative',['基軸通貨優勢','決済通貨優勢','差が小さい']),policy:choose('policy',['基軸通貨の政策金利が高い','決済通貨の政策金利が高い','同水準']),policyDate:typeof x?.policyDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.policyDate)?x.policyDate:null,yieldContext:choose('yieldContext',['基軸側に拡大','決済側に拡大','変化小'])}}

function safeNews(n){const topics=['金融政策発表','利上げ関連','利下げ関連','政策金利据え置き関連','政策観測・発言','経済指標関連','為替介入関連','地政学・緊急リスク'];const count=x=>Number.isInteger(x)&&x>=0&&x<=1000?x:0;const side=x=>({count:count(x?.count),officialCount:count(x?.officialCount),topics:topics.filter(t=>Array.isArray(x?.topics)&&x.topics.includes(t))});return {base:side(n?.base),quote:side(n?.quote),risk:n?.risk===true}}

function safeAudit(a){return Object.fromEntries(['observations','captured','actual','eligible','aligned15','opposed15','flat15','aligned60','opposed60','flat60','unassessed60'].map(k=>[k,Number.isInteger(a?.[k])&&a[k]>=0&&a[k]<=1000?a[k]:0]))}
