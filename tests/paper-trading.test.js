import test from 'node:test';
import assert from 'node:assert/strict';
import {BAR,DAY,FEE,SLIP,dayStart,report} from '../assets/trading/engine.mjs';
import {bitbankCandles} from '../assets/trading/market.mjs';
import {onRequest} from '../functions/api/paper-trading.js';
const start=Date.parse('2026-12-07T15:00:00Z');
const rows=Array.from({length:288},(_,i)=>{const p=8000000+i*18000;return [p,p+100,p,p+100,10,start+i*BAR]});
test('JST day and unconfirmed bar cutoffs',()=>{
 assert.equal(dayStart(start+BAR),start);assert.equal(dayStart(start-1),start-DAY);
 assert.equal(report(rows,start,start+BAR).count,0);
 assert.equal(report(rows,start,start+BAR+15000).count,1);
});
test('deterministic full day, next-open execution, fees and no overnight position',()=>{
 const r=report(rows,start,start+DAY+15000);
 assert.equal(r.state,'closed');assert.equal(r.count,288);
 assert.deepEqual(r,report(rows.slice().reverse(),start,start+DAY+60000));
 const b=r.strategies[0],buy=b.events.find(x=>x.side==='buy'),sell=b.events.find(x=>x.side==='sell');
 assert.equal(buy.ts,start+20*BAR);assert.equal(buy.price,rows[20][0]*(1+SLIP));
 assert.ok(buy.fee>0&&sell.fee>0);assert.ok(b.trades>0);
 assert.ok(Math.abs(b.fees-b.events.reduce((n,e)=>n+e.fee,0))<1e-8);
 assert.ok(Math.abs(b.pnl-b.events.reduce((n,e)=>n+(e.pnl??0),0))<1e-8);
 assert.ok(b.events.every(e=>e.fee>0));assert.ok(FEE>0);
 assert.ok(r.strategies.every(x=>!x.holding));
});
test('gaps never manufacture fills or final reports',()=>{
 const data=rows.filter((_,i)=>i!==20);
 const r=report(data,start,start+DAY+40000);
 assert.equal(r.state,'gap');assert.equal(r.count,20);
 assert.ok(r.strategies.every(b=>b.events.length===0));
});
test('public read only, page API rejects production and all writes',async()=>{
 const req=(host,method)=>({request:new Request('https://'+host+'/api/paper-trading',{method}),env:{}});
 assert.equal((await onRequest(req('asset-simulator-87y.pages.dev','GET'))).status,404);
 assert.equal((await onRequest(req('feature-trading-preview.asset-simulator-87y.pages.dev','POST'))).status,405);
 const calls=[];
 await bitbankCandles(start,async(url,opt)=>{calls.push([url,opt.method]);return Response.json({success:1,data:{candlestick:[{type:'5min',ohlcv:[]}]}})});
 assert.deepEqual(calls,[['https://public.bitbank.cc/btc_jpy/candlestick/5min/20261207','GET'],['https://public.bitbank.cc/btc_jpy/candlestick/5min/20261208','GET']]);
});
test('separate scheduled run writes one increasing snapshot; duplicate does not write',async()=>{
 const {runScheduled}=await import('../paper-worker/index.mjs');
 const mem=new Map();let writes=0;
 const kv={get:async k=>mem.get(k)??null,put:async(k,v)=>{writes++;mem.set(k,JSON.parse(v));}};
 const data=async url=>{const d=url.endsWith('20261207')?'2026-12-07':'2026-12-08';const part=rows.filter(x=>new Date(x[5]).toISOString().startsWith(d));return Response.json({success:1,data:{candlestick:[{type:'5min',ohlcv:part}]}})};
 const t=start+36*BAR+60000;
 await runScheduled({PAPER_REPORTS:kv},t,data);await runScheduled({PAPER_REPORTS:kv},t,data);
 assert.equal(writes,1);assert.equal([...mem.values()][0].count,36);assert.equal([...mem.values()][0].scheduledAt,t);
});

test('Pages only accepts a fresh and complete snapshot for the requested JST day',async()=>{
 const {isCurrentSnapshot}=await import('../functions/api/paper-trading.js');
 const stop=start+DAY,now=stop+60000;
 const data={...report(rows,start,now),scheduledAt:now};
 assert.equal(isCurrentSnapshot(data,start,now),true);
 assert.equal(isCurrentSnapshot({...data,count:287},start,now),false);
 assert.equal(isCurrentSnapshot(data,start-DAY,now),false);
 assert.equal(isCurrentSnapshot({...data,scheduledAt:now+1},start,now),false);
 assert.equal(isCurrentSnapshot({...data,version:'different'},start,now),false);
});
