import {BAR,DAY,dayStart,dayLabel} from '../../assets/trading/engine.mjs';
import {bitbankCandles} from '../../assets/trading/market.mjs';
const HOST='feature-trading-preview.asset-simulator-87y.pages.dev';
export function chartPoints(raw,start,now){
 const stop=Math.min(start+DAY,Math.floor((now-15000)/BAR)*BAR), records=new Map(), ambiguous=new Set();
 for(const row of raw){
  if(!Array.isArray(row)||row.length<6)continue;
  const ts=Number(row[5]),close=Number(row[3]);
  if(!Number.isSafeInteger(ts)||ts<start||ts>=stop||ts% BAR||!Number.isFinite(close)||close<=0)continue;
  if(records.has(ts)&&records.get(ts)!==close)ambiguous.add(ts);
  records.set(ts,close);
 }
 return [...records].filter(([ts])=>!ambiguous.has(ts)).sort(([a],[b])=>a-b);
}
export async function onRequest({request}){
 const url=new URL(request.url);
 if(url.hostname!==HOST)return new Response('Not found',{status:404});
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 const day=url.searchParams.get('day')??'0';
 if(!/^(0|[1-7])$/.test(day))return Response.json({error:'日付の範囲外'},{status:400});
 const now=Date.now(),start=dayStart(now)-Number(day)*DAY;
 try{
  const points=now<start+BAR+15000?[]:chartPoints(await bitbankCandles(start),start,now);
  return Response.json({date:dayLabel(start),points},{headers:{'Cache-Control':day==='0'?'public, max-age=30':'public, max-age=120'}});
 }catch{return Response.json({error:'bitbankの公開相場を取得できません'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
