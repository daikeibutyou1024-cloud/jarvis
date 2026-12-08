import {BAR,DAY,dayStart,dayLabel,report,VERSION} from '../../assets/trading/engine.mjs';
import {bitbankCandles} from '../../assets/trading/market.mjs';
const HOST='feature-trading-preview.asset-simulator-87y.pages.dev';
const SCHEDULED='https://jarvis-paper-trading-preview.daikeibutyou1024.workers.dev/scheduled-report';
export function isCurrentSnapshot(data,start,now){
 const stop=Math.min(start+DAY,Math.floor((now-15000)/BAR)*BAR);
 const expected=Math.max(0,(stop-start)/BAR);
 return data?.version===VERSION&&data.date===dayLabel(start)&&
   data.state===(stop===start+DAY?'closed':'open')&&
   data.count===expected&&expected>0&&data.asOf===stop&&
   Number.isSafeInteger(data.scheduledAt)&&data.scheduledAt>=stop&&data.scheduledAt<=now&&
   Array.isArray(data.strategies)&&data.strategies.length===3;
}
async function getScheduled(offset,start,now){
 try{
  const res=await fetch(SCHEDULED+'?day='+offset,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(1600)});
  if(!res.ok)return null;
  const json=await res.json();
  return isCurrentSnapshot(json,start,now)?json:null;
 }catch{return null;}
}
export async function onRequest({request,env}){
 const url=new URL(request.url);
 if(url.hostname!==HOST&&!(env.PAPER_LOCAL_TEST==='1'&&['localhost','127.0.0.1'].includes(url.hostname)))return new Response('Not found',{status:404});
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 const offset=url.searchParams.get('day')??'0';
 if(!/^(0|[1-7])$/.test(offset))return Response.json({error:'日付の範囲外'},{status:400});
 const now=Date.now(),start=dayStart(now)-Number(offset)*DAY;
 try{
  if(start===dayStart(now)&&now<start+BAR+15000)return Response.json(report([],start,now));
  const stored=url.hostname===HOST?await getScheduled(offset,start,now):null;
  const data=stored??report(await bitbankCandles(start),start,now);
  return Response.json(data,{headers:{'Cache-Control':'no-store','X-Paper-Version':VERSION}});
 }catch(e){
  const raw=String(e?.message??'');
  const code=/^bitbank HTTP \d{3}$/.test(raw)?raw:raw==='bitbank response'?'invalid_response':e?.name==='TimeoutError'?'timeout':'connection_error';
  return Response.json({error:'bitbankの公開相場を取得できません。仮約定は作成していません。',version:VERSION,code},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
