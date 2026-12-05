// Saf hesap fonksiyonları (arayüzden bağımsız)
const nul = n => Array(n).fill(null);
// Pencerede boş değer varsa sonuç da boştur
const roll = (a,n,f) => a.map((_,i)=>{ if(i<n-1) return null; const w=a.slice(i-n+1,i+1); return w.includes(null)?null:f(w); });
const sum = w => w.reduce((x,y)=>x+y,0);
const sma = (a,n) => roll(a,n,w=>sum(w)/n);
const wma = (a,n) => roll(a,n,w=>w.reduce((s,x,i)=>s+x*(i+1),0)/(n*(n+1)/2));
const hi = (a,n) => roll(a,n,w=>Math.max(...w));
const lo = (a,n) => roll(a,n,w=>Math.min(...w));
// İlk değer SMA ile başlar; k = yumuşatma katsayısı
function smooth(a,n,k){ const out=nul(a.length); let prev=null, seed=[];
  a.forEach((x,i)=>{ if(x===null) return;
    if(prev===null){ seed.push(x); if(seed.length===n) prev=sum(seed)/n; } else prev+=k*(x-prev);
    out[i]=prev; });
  return out; }
const ema = (a,n) => smooth(a,n,2/(n+1));
const rma = (a,n) => smooth(a,n,1/n);
const zip = (a,b,f) => a.map((x,i)=>x===null||b[i]===null?null:f(x,b[i],i));
const diff = a => a.map((x,i)=>i?x-a[i-1]:null);
function rsi(c,n){ const d=diff(c), up=rma(d.map(x=>x===null?null:Math.max(x,0)),n), dn=rma(d.map(x=>x===null?null:Math.max(-x,0)),n);
  return zip(up,dn,(u,w)=>w===0?(u===0?50:100):100-100/(1+u/w)); }
const tr = D => D.c.map((_,i)=>i?Math.max(D.h[i]-D.l[i],Math.abs(D.h[i]-D.c[i-1]),Math.abs(D.l[i]-D.c[i-1])):D.h[i]-D.l[i]);
const atr = (D,n) => rma(tr(D),n);
const typical = D => D.c.map((c,i)=>(D.h[i]+D.l[i]+c)/3);
function supertrend(D,n,m){ const a=atr(D,n), out=nul(D.c.length); let up=null, dn=null, dir=1;
  D.c.forEach((c,i)=>{ if(a[i]===null) return; const mid=(D.h[i]+D.l[i])/2; let u=mid+m*a[i], d=mid-m*a[i];
    if(up!==null){ if(!(u<up||D.c[i-1]>up)) u=up; if(!(d>dn||D.c[i-1]<dn)) d=dn; if(c>up) dir=1; else if(c<dn) dir=-1; }
    up=u; dn=d; out[i]=dir===1?d:u; });
  return out; }
function psar(D,step,max){ const out=nul(D.c.length); if(D.c.length<2) return out;
  let long=D.c[1]>=D.c[0], sar=long?D.l[0]:D.h[0], ep=long?D.h[0]:D.l[0], af=step;
  for(let i=1;i<D.c.length;i++){ sar+=af*(ep-sar);
    const p=Math.max(i-2,0);
    sar=long?Math.min(sar,D.l[i-1],D.l[p]):Math.max(sar,D.h[i-1],D.h[p]);
    if(long?D.l[i]<sar:D.h[i]>sar){ long=!long; sar=ep; ep=long?D.h[i]:D.l[i]; af=step; }
    else if(long?D.h[i]>ep:D.l[i]<ep){ ep=long?D.h[i]:D.l[i]; af=Math.min(af+step,max); }
    out[i]=sar; }
  return out; }
function adx(D,n){ const up=diff(D.h), dn=diff(D.l).map(x=>x===null?null:-x);
  const plus=up.map((u,i)=>u===null?null:(u>dn[i]&&u>0?u:0)), minus=dn.map((d,i)=>d===null?null:(d>up[i]&&d>0?d:0));
  const t=rma(tr(D).map((x,i)=>i?x:null),n);
  const p=zip(rma(plus,n),t,(a,b)=>b?100*a/b:0), m=zip(rma(minus,n),t,(a,b)=>b?100*a/b:0);
  return [rma(zip(p,m,(a,b)=>a+b?100*Math.abs(a-b)/(a+b):0),n),p,m]; }
// ad: [varsayılan parametreler, ayrı panel mi, hesap]
const IND = {
 "Bollinger":["20,2",0,(D,n,k)=>{const m=sma(D.c,n), s=roll(D.c,n,w=>{const a=sum(w)/n;return Math.sqrt(sum(w.map(x=>(x-a)**2))/n)});
   return [m,zip(m,s,(a,b)=>a+k*b),zip(m,s,(a,b)=>a-k*b)];}],
 "VWAP":["",0,D=>{let pv=0,v=0,day=null;return [typical(D).map((p,i)=>{const d=Math.floor(D.t[i]/86400);
   if(D.intraday&&d!==day){pv=0;v=0;day=d;} pv+=p*D.v[i];v+=D.v[i];return v?pv/v:null;})];}],
 "SuperTrend":["10,3",0,(D,n,m)=>[supertrend(D,n,m)]],
 "Parabolic SAR":["0.02,0.2",0,(D,s,m)=>[psar(D,s,m)]],
 "Donchian":["20",0,(D,n)=>[hi(D.h,n),lo(D.l,n)]],
 "Keltner":["20,2",0,(D,n,k)=>{const m=ema(D.c,n),a=atr(D,n);return [m,zip(m,a,(x,y)=>x+k*y),zip(m,a,(x,y)=>x-k*y)];}],
 // Ichimoku: öncü çizgiler yalnızca mevcut mumlar üzerinde gösterilir
 "Ichimoku":["9,26,52",0,(D,a,b,c)=>{const mid=n=>zip(hi(D.h,n),lo(D.l,n),(x,y)=>(x+y)/2), t=mid(a),k=mid(b);
   const shift=s=>s.map((_,i)=>i>=b?s[i-b]:null); return [t,k,shift(zip(t,k,(x,y)=>(x+y)/2)),shift(mid(c))];}],
 "RSI":["14",1,(D,n)=>[rsi(D.c,n)]],
 "Stochastic":["14,3,3",1,(D,n,k,d)=>{const h=hi(D.h,n),l=lo(D.l,n);
   const raw=D.c.map((c,i)=>h[i]===null?null:h[i]===l[i]?50:100*(c-l[i])/(h[i]-l[i])), K=sma(raw,k);return [K,sma(K,d)];}],
 "ATR":["14",1,(D,n)=>[atr(D,n)]],
 "ADX / DMI":["14",1,(D,n)=>adx(D,n)],
 "CCI":["20",1,(D,n)=>{const p=typical(D);return [roll(p,n,w=>{const a=sum(w)/n, md=sum(w.map(x=>Math.abs(x-a)))/n;
   return md?(w[n-1]-a)/(0.015*md):0;})];}],
 "OBV":["",1,D=>{let s=0;return [D.c.map((c,i)=>s+=i?Math.sign(c-D.c[i-1])*D.v[i]:0)];}],
 "MFI":["14",1,(D,n)=>{const p=typical(D);
   const pos=p.map((x,i)=>i?(x>p[i-1]?x*D.v[i]:0):null), neg=p.map((x,i)=>i?(x<p[i-1]?x*D.v[i]:0):null);
   return [zip(roll(pos,n,sum),roll(neg,n,sum),(a,b)=>b?100-100/(1+a/b):(a?100:50))];}],
 "Williams %R":["14",1,(D,n)=>{const h=hi(D.h,n),l=lo(D.l,n);return [D.c.map((c,i)=>h[i]===null||h[i]===l[i]?null:-100*(h[i]-c)/(h[i]-l[i]))];}],
 "ROC":["12",1,(D,n)=>[D.c.map((c,i)=>i>=n?100*(c/D.c[i-n]-1):null)]],
};

const MA = { EMA: ema, SMA: sma, WMA: wma };
const SOURCES = {
  close: ["Kapanış", D => D.c], open: ["Açılış", D => D.o], high: ["Yüksek", D => D.h], low: ["Düşük", D => D.l],
  hl2: ["(Y+D)/2", D => D.h.map((h, i) => (h + D.l[i]) / 2)],
  hlc3: ["(Y+D+K)/3", typical],
  ohlc4: ["(A+Y+D+K)/4", D => D.o.map((o, i) => (o + D.h[i] + D.l[i] + D.c[i]) / 4)],
};
function macd(values, fast, slow, signal) {
  const line = zip(ema(values, fast), ema(values, slow), (a, b) => a - b), sig = ema(line, signal);
  return { line, signal: sig, hist: zip(line, sig, (a, b) => a - b) };
}
// HaP MACD: DEMA destekli sinyal noktaları (LuxAlgo "HaP MACD" tanımına göre)
const dema = (a, n) => { const e = ema(a, n); return zip(e.map(x => x === null ? null : 2 * x), ema(e, n), (x, y) => x - y); };
function hap(values, fast, slow, signal) {
  const { line, signal: sig } = macd(values, fast, slow, signal);
  const dm = zip(dema(values, fast), dema(values, slow), (a, b) => a - b);
  const bull = i => dm[i] !== null && sig[i] !== null && dm[i] > sig[i];
  const dots = line.map((v, i) => {
    if (v === null || dm[i] === null || sig[i] === null) return null;
    const was = i > 0 && bull(i - 1);
    if (bull(i)) return !was ? "blue" : (line[i - 1] === null || v > line[i - 1]) ? "green" : "orange";
    return was ? "red" : null;   // mavi: giriş, yeşil: güçlü, turuncu: zayıflıyor, kırmızı: çıkış
  });
  return { line, signal: sig, dots };
}
export { IND, MA, SOURCES, macd, hap, sma, ema, wma, rsi };
