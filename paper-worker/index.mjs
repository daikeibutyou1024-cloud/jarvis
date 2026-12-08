import {DAY, BAR, VERSION, dayStart, dayLabel, report} from '../assets/trading/engine.mjs';
import {bitbankCandles} from '../assets/trading/market.mjs';

const key=(start)=>VERSION+'/'+dayLabel(start);
export async function runScheduled(env, scheduledTime, fetcher=fetch){
 if(!env.PAPER_REPORTS)throw new Error('PAPER_REPORTS binding required');
 const today=dayStart(scheduledTime), yesterday=today-DAY;
 const days=scheduledTime-today<30*60000?[yesterday,today]:[today];
 for(const start of days){
  if(start===today&&scheduledTime-start<BAR+15000)continue;
  const previous=await env.PAPER_REPORTS.get(key(start),'json');
  if(previous?.state==='closed')continue;
  const next=report(await bitbankCandles(start,fetcher),start,scheduledTime);
  if(next.state==='gap'||next.count===0||next.count<=(previous?.count??0))continue;
  await env.PAPER_REPORTS.put(key(start),JSON.stringify({...next,scheduledAt:scheduledTime}),{expirationTtl:31*86400});
 }
}

export default {
 async scheduled(event,env){await runScheduled(env,event.scheduledTime);},
 async fetch(request,env){
  const url=new URL(request.url);
  if(request.method!=='GET'||url.pathname!=='/scheduled-report')return new Response('Not found',{status:404});
  const offset=url.searchParams.get('day')??'0';
  if(!/^(0|[1-7])$/.test(offset))return new Response('Invalid day',{status:400});
  const value=await env.PAPER_REPORTS?.get(key(dayStart(Date.now())-Number(offset)*DAY),'json');
  if(!value)return Response.json({state:'waiting'},{status:404,headers:{'Cache-Control':'no-store'}});
  return Response.json(value,{headers:{'Cache-Control':'no-store'}});
 }
};
