import {BAR,DAY,dayStart,report,VERSION} from '../../assets/trading/engine.mjs';
import {bitbankCandles} from '../../assets/trading/market.mjs';
const HOST='feature-trading-preview.asset-simulator-87y.pages.dev';
export async function onRequest({request,env}){
 const url=new URL(request.url);
 if(url.hostname!==HOST&&!(env.PAPER_LOCAL_TEST==='1'&&['localhost','127.0.0.1'].includes(url.hostname)))return new Response('Not found',{status:404});
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 const offset=url.searchParams.get('day')??'0';
 if(!/^(0|[1-7])$/.test(offset))return Response.json({error:'日付の範囲外'},{status:400});
 const now=Date.now(),start=dayStart(now)-Number(offset)*DAY;
 try{
  if(start===dayStart(now)&&now<start+BAR+15000)return Response.json(report([],start,now));
  const data=report(await bitbankCandles(start),start,now);
  return Response.json(data,{headers:{'Cache-Control':'no-store','X-Paper-Version':VERSION}});
 }catch{
  return Response.json({error:'bitbankの公開相場を取得できません。仮約定は作成していません。',version:VERSION},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
