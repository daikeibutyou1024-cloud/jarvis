export const BAR=300000, DAY=86400000, JST=32400000, CAP=100000;
export const FEE=.001, SLIP=.0005;
export const VERSION='paper-v2.0.0';
export const dayStart=ms=>Math.floor((ms+JST)/DAY)*DAY-JST;
export const dayLabel=ms=>new Date(ms+JST).toISOString().slice(0,10);
export const strategies=[
 {name:'トレンド追随',enter:(p,a,b)=>a>b*1.001&&p>a,exit:(p,a,b)=>a<b},
 {name:'押し目反発',enter:(p,a,b,h)=>h.at(-2)<b*.995&&p>h.at(-2),exit:(p,a,b)=>p>=b},
 {name:'高値抜け',enter:(p,a,b,h)=>p>Math.max(...h.slice(-13,-1))*1.001,exit:(p,a)=>p<a},
];
export function report(rows,start,now){
 const end=start+DAY, target=Math.min(end,Math.floor((now-15000)/BAR)*BAR);
 const expected=Math.max(0,(target-start)/BAR);
 const map=new Map(rows.filter(x=>x.length===6&&Number.isSafeInteger(x[5])&&[0,3].every(i=>Number.isFinite(+x[i])&&+x[i]>0)).map(x=>[x[5],x]));
 const bots=strategies.map(s=>({name:s.name,cash:CAP,qty:0,entry:0,fees:0,trades:0,wins:0,peak:CAP,drawdown:0,events:[],next:null}));
 const h=[];let count=0,close=null,last=null,gap=null;
 const avg=n=>h.slice(-n).reduce((a,b)=>a+b,0)/n;
 function transact(b,side,price,ts,reason){
  const px=price*(1+(side==='buy'?SLIP:-SLIP));
  if(side==='buy'){
   const budget=b.cash*.25; if(budget<1000)return;
   b.qty=Math.floor(budget/(px*(1+FEE))*1e4)/1e4;if(!b.qty)return;
   const gross=b.qty*px,fee=gross*FEE;b.entry=gross+fee;b.fees+=fee;b.cash-=b.entry;
   b.events.push({side,ts,price:px,fee,reason});return;
  }
  if(!b.qty)return;
  const gross=px*b.qty,fee=gross*FEE,net=gross-fee,pnl=net-b.entry;
  b.fees+=fee;b.cash+=net;b.qty=0;b.entry=0;b.trades++;if(pnl>0)b.wins++;
  b.events.push({side,ts,price:px,fee,pnl,reason});
 }
 for(let t=start;t<target;t+=BAR){
  const row=map.get(t);
  if(!row){gap=t;break;}
  count++;last=t+BAR;close=+row[3];h.push(close);
  for(let i=0;i<bots.length;i++){
   const b=bots[i], s=strategies[i];
   if(b.next){transact(b,b.next.side,+row[0],t,b.next.reason);b.next=null;}
   if(t+BAR===end&&b.qty)transact(b,'sell',close,end,'日次終了');
   if(t+BAR<end&&h.length>=20){
    const a=avg(5), slow=avg(20);
    if(b.qty){
     const ratio=b.qty*close*(1-SLIP)*(1-FEE)/b.entry;
     if(ratio<=.99||ratio>=1.02||s.exit(close,a,slow,h))b.next={side:'sell',reason:ratio<=.99?'損切り':ratio>=1.02?'利確':'戦略条件'};
    }else if(s.enter(close,a,slow,h)&&t+2*BAR<end)b.next={side:'buy',reason:'戦略条件'};
   }
   const mark=b.cash+b.qty*close*(1-SLIP)*(1-FEE);
   b.peak=Math.max(b.peak,mark);b.drawdown=Math.max(b.drawdown,1-mark/b.peak);
  }
 }
 const results=bots.map(b=>{
  const equity=b.cash+b.qty*(close??0)*(1-SLIP)*(1-FEE);
  return {name:b.name,pnl:equity-CAP,equity,fees:b.fees,trades:b.trades,wins:b.wins,drawdown:b.drawdown,holding:b.qty>0,events:b.events};
 });
 const ranked=[...results].sort((a,b)=>b.pnl-a.pnl), worst=ranked.at(-1);
 let notes=[];
 if(gap!==null)notes=['相場データに欠損があるため、以降は約定を作らずに停止。データが揃うまで評価を保留。'];
 else if(results.every(b=>b.trades===0))notes=['決済のサンプルがまだありません。設定を変えずデータを蓄積。'];
 else {
  notes.push(ranked[0].pnl>0? ranked[0].name+'は今回の手数料後成績が首位。別の日にも同じ条件で再検証。':'プラスの戦略がありません。見送り（取引なし）を基準に、相場の傾向を切り分ける。');
  if(worst.fees>Math.abs(worst.pnl)&&worst.trades>=2)notes.push(worst.name+'は手数料の影響が大きめ。売買条件を厳しくした別案を、未使用データで比較。');
 }
 return {version:VERSION,date:dayLabel(start),state:gap!==null?'gap':target===end?'closed':'open',count,expected,asOf:last,price:close,feeRate:FEE,slippage:SLIP,capital:CAP,strategies:results,notes};
}
