import {DAY} from './engine.mjs';
export async function bitbankCandles(start, fetcher=fetch){
 const end=start+DAY;
 const days=[...new Set([start,end-1].map(ms=>new Date(ms).toISOString().slice(0,10).replaceAll('-','')))];
 const parts=await Promise.all(days.map(async day=>{
  const res=await fetcher('https://public.bitbank.cc/btc_jpy/candlestick/5min/'+day,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(8000),cf:{cacheTtl:30}});
  if(!res.ok)throw new Error('bitbank HTTP '+res.status);
  const json=await res.json();
  const part=json?.data?.candlestick?.find(x=>x.type==='5min')?.ohlcv;
  if(json?.success!==1||!Array.isArray(part)||part.length>288)throw new Error('bitbank response');
  return part;
 }));
 return parts.flat();
}
