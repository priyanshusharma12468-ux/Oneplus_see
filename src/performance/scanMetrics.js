import {scanOutcome} from '../updates/health.js';
const samples=[];
const prepared=new WeakMap();
export function markPrepared(file,ms){
  if(file)prepared.set(file,ms);
}
export function measureScan(file){
  const start=performance.now();
  const row={preprocess:prepared.get(file),retries:0,hit:false};
  const elapsed=()=>performance.now()-start;
  return {
    row,
    first(){row.first??=elapsed()+(row.preprocess||0);},
    finish(status){
      row.total=elapsed()+(row.preprocess||0);
      row.status=status;
      scanOutcome(status,row.total);
      samples.push(row);
      if(samples.length>500)samples.shift();
    }
  };
}
export function summarize(rows=samples){
  const done=rows.filter(r=>r.status!=='cancelled');
  const ratio=fn=>done.length?done.filter(fn).length/done.length:null;
  const stats={count:done.length,successRate:ratio(r=>r.status==='ok'),failureRate:ratio(r=>r.status==='error'),
    cacheHitRate:ratio(r=>r.hit),retryRate:ratio(r=>r.retries>0)};
  for(const key of ['total','preprocess','uploadToHeaders','ai','first','analysis','database']){
    const a=done.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b);
    const n=a.length;
    if(n)stats[key]={n,mean:a.reduce((s,x)=>s+x,0)/n,median:(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2,p95:a[Math.ceil(.95*n)-1]};
  }
  return stats;
}
