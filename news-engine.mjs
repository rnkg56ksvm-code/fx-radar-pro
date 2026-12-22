export const FEEDS={USD:'https://www.federalreserve.gov/feeds/press_monetary.xml',EUR:'https://www.ecb.europa.eu/rss/press.html',JPY:'https://www.boj.or.jp/en/rss/whatsnew.xml'};
export const currencies=['USD','EUR','JPY','GBP','AUD','CHF','CAD'];
const names={USD:/\b(?:federal reserve|fed|fomc|u\.?s\.? dollar|usd)\b/i,EUR:/\b(?:ecb|european central bank|eurozone|euro area|eur)\b/i,JPY:/\b(?:bank of japan|boj|japanese yen|jpy|yen)\b/i,GBP:/\b(?:bank of england|boe|sterling|gbp)\b/i,AUD:/\b(?:reserve bank of australia|rba|australian dollar|aud)\b/i,CHF:/\b(?:swiss national bank|snb|swiss franc|chf)\b/i,CAD:/\b(?:bank of canada|boc|canadian dollar|cad)\b/i};
const bank=/\b(?:federal reserve|fed|fomc|ecb|european central bank|bank of japan|boj|bank of england|boe|reserve bank of australia|rba|swiss national bank|snb|bank of canada|boc)\b/i;
export const TOPICS=['金融政策発表','利上げ関連','利下げ関連','政策金利据え置き関連','政策観測・発言','経済指標関連','為替介入関連','地政学・緊急リスク','その他'];
const urgency=/\b(?:currency intervention|fx intervention|foreign exchange intervention|intervenes in (?:the )?(?:fx|currency) market|emergency rate|unscheduled rate|capital controls|war escalation|missile strike|central bank emergency)\b/i;
const uncertain=/\b(?:may|might|could|would|expects?|expected|forecast|forecasts|bets?|odds|speculation|rumou?r|signals?|hints?|considers?|calls? for|warns?|denies|not|no|unlikely|whether|if|preview|outlook|ahead of)\b|\?/i;
const up=/\b(?:rais(?:es|ed) (?:its |the )?(?:policy |interest |benchmark )?rates?|hikes? (?:its |the )?(?:policy |interest |benchmark )?rates?|rate hike|rate increase)\b/i;
const down=/\b(?:cuts? (?:its |the )?(?:policy |interest |benchmark )?rates?|lower(?:s|ed) (?:its |the )?(?:policy |interest |benchmark )?rates?|rate cut|rate reduction)\b/i;
const hold=/\b(?:holds? (?:its |the )?(?:policy |interest |benchmark )?rates? (?:steady|unchanged)|keeps? (?:its |the )?(?:policy |interest |benchmark )?rates? unchanged)\b/i;
export function classify(item,now=Date.now()){
 const title=typeof item?.title==='string'?item.title.trim().slice(0,1000):'',at=Date.parse(item?.published);if(!title||!Number.isFinite(at)||at>now||now-at>24*3600000)return null;
 const official=item.official===true&&Object.hasOwn(FEEDS,item.currency);const related=official?[item.currency]:currencies.filter(c=>names[c].test(title));const ambiguous=uncertain.test(title)||related.length!==1;
 let topic='その他',risk=false,stance='方向不明';
 if(urgency.test(title)){topic=/intervention|intervenes/i.test(title)?'為替介入関連':'地政学・緊急リスク';risk=now-at<=3600000;}
 else if(bank.test(title)||official){if(up.test(title)&&down.test(title))topic='政策観測・発言';else if(up.test(title))topic='利上げ関連';else if(down.test(title))topic='利下げ関連';else if(hold.test(title))topic='政策金利据え置き関連';else if(/\b(?:monetary policy decisions?|fomc statement|policy statement|guideline for money market operations|monetary policy release)\b/i.test(title))topic='金融政策発表';else if(/\b(?:speech|remarks|interview|policy|rates?|inflation|minutes|press conference)\b/i.test(title))topic='政策観測・発言';if(ambiguous&&['利上げ関連','利下げ関連','政策金利据え置き関連'].includes(topic))topic='政策観測・発言';if(official&&topic==='金融政策発表'&&now-at<=3600000)risk=true;}
 if(topic==='その他'&&/\b(?:inflation|cpi|gdp|unemployment|payrolls|pmi|retail sales)\b/i.test(title))topic='経済指標関連';
 return {related,topic,risk,official,stance,at,key:title.toLowerCase().replace(/[^a-z0-9\u0080-\uffff]+/g,' ').trim()};
}
function entity(s){return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(?:amp|lt|gt|quot|apos);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"}[x])).replace(/<[^>]*>/g,'').trim()}
function tag(s,k){return entity(new RegExp('<'+k+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+k+'>','i').exec(s)?.[1]||'')}
export function parseRSS(text,currency){
 if(!Object.hasOwn(FEEDS,currency)||typeof text!=='string'||text.length>2000000||!/<(?:rss|rdf:RDF)\b/i.test(text))throw Error('RSS schema');
 const items=[...text.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,150);if(!items.length)throw Error('RSS empty');
 const rows=[];for(const [,s] of items){const title=tag(s,'title'),published=tag(s,'pubDate')||tag(s,'dc:date');if(!title||!/(\d{2}:\d{2})/.test(published)||!/(?:[+-]\d{2}:?\d{2}|Z|GMT|UTC|UT)$/i.test(published)||!Number.isFinite(Date.parse(published)))continue;rows.push({title,published,official:true,currency})}if(!rows.length)throw Error('RSS missing precise date');return rows;
}
export async function officialNews(get){
 const status={},items=[];await Promise.all(Object.entries(FEEDS).map(async([currency,url])=>{try{const r=await get(url);const rows=parseRSS(await r.text(),currency);status[currency]=true;items.push(...rows)}catch{status[currency]=false}}));return {status,items};
}
export function summarizeNews(market,official,now=Date.now()){
 const seen=new Set(),classified=[];for(const raw of [...(official?.items||[]),...(Array.isArray(market)?market:[])]){const c=classify(raw,now);if(!c||seen.has(c.key))continue;seen.add(c.key);classified.push(c)}
 const globalRisk=classified.some(c=>c.risk&&(!c.related.length||c.topic==='地政学・緊急リスク'||c.topic==='為替介入関連'));
 const byCurrency={};for(const currency of currencies){const related=classified.filter(c=>c.related.includes(currency)&&c.topic!=='その他');const topics=TOPICS.filter(t=>t!=='その他'&&related.some(c=>c.topic===t));byCurrency[currency]={count:related.length,officialCount:related.filter(c=>c.official).length,topics, risk:globalRisk||related.some(c=>c.risk)};}
 return {byCurrency,officialStatus:Object.fromEntries(Object.keys(FEEDS).map(c=>[c,official?.status?.[c]===true])),marketAvailable:Array.isArray(market)&&market.length>0,globalRisk};
}
export function pairNews(pair,summary){const [a,b]=pair.split('/');const base=summary.byCurrency[a],quote=summary.byCurrency[b];return {base,quote,risk:summary.globalRisk||base?.risk===true||quote?.risk===true};}
