import {registry,validateState} from '../../shared/interfaces.js';

const numberFormat=new Intl.NumberFormat(undefined,{maximumFractionDigits:8});
export const fmt=v=>typeof v==='number'?numberFormat.format(Number(v.toPrecision(9))):v;
const sum=a=>a.reduce((s,n)=>s+n,0);
const mean=a=>sum(a)/a.length;
function requireValue(condition,msg){if(!condition)throw Error(msg);}
function sequence(input){
  const a=input.trim().split(/[,;\s]+/).map(Number);
  requireValue(input.trim()&&!/^[,;]|[,;]$|[,;]\s*[,;]/.test(input.trim())&&a.length<=30&&a.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e9),'Enter up to 30 numbers.');
  return a;
}
function random(seed){
  let x=seed;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}
export function compute(tool,v,rows){
  validateState(tool,v,rows);
  const points=[],steps=[],ranking=[],schedule=[];
  const point=(x,y)=>points.push([x,y]);
  const step=(label,cells=[],focus=[])=>steps.push({label,cells:[...cells],focus});
  const weights=rows.map(r=>r[1]);
  const {principal:P,rate,years,months,gravity:g,angle,seed}=v;
  const i=rate/1200,theta=angle*Math.PI/180;
  const stats={};
  switch(tool){
    case 'grading':case 'cgpa':{
      const max=tool==='cgpa'?Number(v.scale):100;
      requireValue(sum(weights)>0&&rows.every(r=>r[2]<=max),'Enter positive total weights and scores up to '+max);
      const avg=sum(rows.map(r=>r[1]*r[2]))/sum(weights);
      if(tool==='cgpa')Object.assign(stats,{CGPA:avg,Credits:sum(weights)});
      else Object.assign(stats,{'Grade (%)':avg,Result:avg>=v.pass?'Pass':'Below target'});
      rows.forEach(r=>point(r[0],r[2]));break;
    }
    case 'percentage':case 'probability':{
      const part=v.marks??v.favorable;
      requireValue(part<=v.total,'Part exceeds the total.');
      stats['Percent (%)']=100*part/v.total;
      if(tool==='probability')stats.Probability=part/v.total;
      point('Selected',part);point('Remaining',v.total-part);break;
    }
    case 'simple':case 'compound':{
      const n={Annual:1,Quarterly:4,Monthly:12}[v.frequency]||1;
      const factor=(1+rate/(100*n))**(n/12);
      let balance=P;
      point(0,P);
      for(let m=1;m<=years*12;m++){
        balance=tool==='simple'?P*(1+i*m):balance*factor+v.monthly;
        if(m%12===0)point(m/12,balance);
      }
      const deposits=P+(v.monthly||0)*years*12;
      Object.assign(stats,{Balance:balance,Deposits:deposits,Interest:balance-deposits});break;
    }
    case 'emi':{
      const payment=i?P*i/-Math.expm1(-months*Math.log1p(i)):P/months;
      Object.assign(stats,{'Monthly payment':payment,Interest:payment*months-P,Total:payment*months});
      for(let m=0;m<months;m+=Math.ceil(months/100))point(m,i?payment*(-Math.expm1(-(months-m)*Math.log1p(i)))/i:payment*(months-m));
      point(months,0);break;
    }
    case 'budget':{
      const cost=sum(weights);
      Object.assign(stats,{Available:v.income-cost,Expenses:cost,'After savings target':v.income*(1-v.savings/100)-cost});
      rows.forEach(r=>point(...r));break;
    }
    case 'distance':stats['Distance (km)']=v.speed*v.time;break;
    case 'force':stats['Force (N)']=v.mass*v.acceleration;break;
    case 'conversion':{
      const a=v.amount;
      const idx=registry.conversion.fields.unit.options.indexOf(v.unit);
      stats[v.unit.split(' → ')[1]]=[a/1000,a*1000,a/3.6,a*3.6,a*1.8+32,(a-32)/1.8,a/0.45359237,a*0.45359237][idx];break;
    }
    case 'statistics':case 'data':{
      if(tool==='statistics')sequence(v.series).forEach((x,i)=>point(i+1,x));
      else rows.slice(v.low-1,v.high).forEach(r=>point(...r));
      requireValue(points.length,'Choose a range containing at least one row.');
      const a=points.map(p=>p[1]).sort((a,b)=>a-b),avg=mean(a);
      Object.assign(stats,{Mean:avg,Median:(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2,Variance:mean(a.map(n=>(n-avg)**2)),Total:sum(a)});break;
    }
    case 'circuit':case 'projectile':case 'pendulum':{
      const vx=angle===90?0:v.velocity*Math.cos(theta),vy=v.velocity*Math.sin(theta);
      const period=2*Math.PI*Math.sqrt(v.length/g),duration=2*vy/g;
      for(let k=0;k<=80;k++){
        const t=k/80;
        if(tool==='projectile'){
          const time=t*duration,x=vx*time,y=Math.max(0,vy*time-g*time*time/2);
          point(x,y);step(fmt(time)+' s · height '+fmt(y)+' m');
        }else if(tool==='pendulum'){
          const a=angle*Math.cos(2*Math.PI*t);
          point(period*t,a);step(fmt(t*period)+' s · '+fmt(a)+'°');
        }else{
          const V=t*v.voltage,I=v.closed?V/v.resistance:0;
          point(V,I);step(fmt(V)+' V · '+fmt(I)+' A');
        }
      }
      if(tool==='projectile')Object.assign(stats,{'Range (m)':vx*duration,'Peak (m)':vy**2/(2*g),'Flight (s)':duration});
      if(tool==='pendulum')stats['Period (s)']=period;
      if(tool==='circuit')Object.assign(stats,{'Current (A)':points.at(-1)[1],'Power (W)':v.voltage*points.at(-1)[1]});
      break;
    }
    case 'distribution':{
      const p=v.probability/100;
      let c=1;
      for(let k=0;k<=v.n;k++){point(k,c*p**k*(1-p)**(v.n-k));c*= (v.n-k)/(k+1);}
      stats['Expected successes']=v.n*p;break;
    }
    case 'sampling':case 'experiment':{
      const rand=random(seed),a=v.series?sequence(v.series):null;
      let total=0;
      for(let k=1;k<=(v.count||v.trials);k++){
        const x=a?a[Math.floor(rand()*a.length)]:Number(rand()<v.probability/100);
        total+=x;point(k,total/k);step('Draw '+k+' · '+x+' · average '+fmt(total/k));
      }
      stats['Final mean']=points.at(-1)[1];stats.Expected=a?mean(a):v.probability/100;break;
    }
    case 'fcfs':{
      let clock=0;
      for(const [name,arrival,burst] of [...rows].sort((a,b)=>a[1]-b[1])){
        requireValue(burst>0,'Burst time must be positive.');
        const start=Math.max(clock,arrival);
        clock=start+burst;
        schedule.push({name,start,end:clock,wait:start-arrival,turnaround:clock-arrival});
        point(name,start-arrival);step(name+' runs from '+fmt(start)+' to '+fmt(clock),schedule.map(s=>s.name),[schedule.length-1]);
      }
      stats['Average wait']=mean(schedule.map(s=>s.wait));stats['Average turnaround']=mean(schedule.map(s=>s.turnaround));break;
    }
    case 'binary':case 'linear':case 'sorting':case 'pages':case 'structure':{
      const a=sequence(v.series);
      if(tool==='sorting'){
        step('Initial order',a);
        for(let n=a.length;n>1;n--)for(let j=1;j<n;j++){
          const swap=a[j-1]>a[j];
          if(swap)[a[j],a[j-1]]=[a[j-1],a[j]];
          step(swap?'Swap':'Keep order',a,[j-1,j]);
        }
        stats.Comparisons=steps.length-1;
      }else if(tool==='pages'){
        const frames=[];let misses=0;
        for(const x of a){
          const hit=frames.includes(x);
          if(!hit){misses++;if(frames.length===v.frames)frames.shift();frames.push(x);}
          else if(v.policy==='LRU'){frames.splice(frames.indexOf(x),1);frames.push(x);}
          step('Page '+x+(hit?' · hit':' · fault'),frames,[frames.indexOf(x)]);
        }
        stats.Faults=misses;stats.Hits=a.length-misses;
      }else if(tool==='structure'){
        const list=[],tree={};
        for(const x of a){
          let path='root';
          if(v.mode==='Binary search tree'){
            while(Object.hasOwn(tree,path))path+=x<tree[path]?'L':'R';
            tree[path]=x;
          }
          list.push(x);
          step(v.mode==='Binary search tree'?'Insert '+x+' at '+path:'Add '+x,list,[list.length-1]);
        }
        let total=0;
        if(v.mode!=='Binary search tree')while(list.length){
          const x=v.mode==='Queue'?list.shift():list.pop();
          total+=x;step(v.mode==='Recursion'?'Return '+total:'Remove '+x,list);
        }
        stats.Entries=a.length;
      }else{
        if(tool==='binary')a.sort((x,y)=>x-y);
        let lo=0,hi=a.length-1,index=-1;
        while(lo<=hi){
          const mid=tool==='binary'?Math.floor((lo+hi)/2):lo;
          step('Check index '+mid+' · '+a[mid]+(a[mid]===v.target?' matches':' ≠ '+v.target),a,[mid]);
          if(a[mid]===v.target){index=mid;break;}
          if(tool==='binary'&&a[mid]>v.target)hi=mid-1;else lo=mid+1;
        }
        stats.Index=index===-1?'Not found':index;stats.Checks=steps.length;
      }
      a.forEach((x,i)=>point(i,x));break;
    }
    case 'compare':{
      const w=[v.quality,v.battery,v.value];
      requireValue(sum(w)>0,'Set at least one priority.');
      for(const [name,...scores] of rows){
        if(w.some((weight,i)=>weight&&scores[i]===null))continue;
        ranking.push({name,score:sum(w.map((weight,i)=>weight*scores[i]))/sum(w),price:scores[3]});
      }
      ranking.sort((a,b)=>b.score-a.score);
      const metric=registry.compare.fields.metric.options.indexOf(v.metric);
      if(metric===0)ranking.forEach(r=>point(r.name,r.score));
      else for(const row of rows)if(row[metric]!==null)point(row[0],row[metric]);
      break;
    }
    case 'plan':{
      let date=v.start?new Date(v.start+'T00:00:00Z'):new Date();
      requireValue(!isNaN(date.getTime()),'Enter a valid start date.');
      for(const [name,minutes] of rows){
        if(!v.weekends)while([0,6].includes(date.getUTCDay()))date.setUTCDate(date.getUTCDate()+1);
        point(date.toISOString().slice(0,10)+' · '+name,minutes);
        date.setUTCDate(date.getUTCDate()+1);
      }
      stats.Minutes=sum(weights);stats.Completed=sum(rows.map(r=>r[2]))+' / '+rows.length;break;
    }
  }
  if(!points.length&&Object.keys(stats).length)points.push(...Object.entries(stats).filter(([,n])=>typeof n==='number'));
  requireValue(points.every(([,n])=>Number.isFinite(n)),'Result outside the supported range.');
  return {stats,points,steps,ranking,schedule};
}
