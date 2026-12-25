import {z} from 'zod';

// A field's position is never its binding. Stable names preserve edits across revisions.
const number=(label,value,min=0,max=1e9,step='any',kind='number')=>({label,value,min,max,step,kind});
const slide=(label,value,min,max,step=1)=>number(label,value,min,max,step,'range');
const pick=(label,options,kind='select')=>({label,options,kind,value:options[0]});
const text=(label,value,kind='text')=>({label,value,kind});
const rate=slide('Annual rate (%)',8,0,100,0.1);
const years=number('Years',5,1,100,1);
const principal=number('Principal',10000);
const gravity=number('Gravity (m/s²)',9.81,0.1,100);
const series=text('Values, separated by commas','5, 2, 8, 1, 4');
const seed=number('Random seed',42,1,1000000,1);
const probability=slide('Chance (%)',50,0,100);
const course=['Course','Credits','Grade points'];
const define=(fields,formula,columns,rows,simulation=false)=>({fields,formula,columns,rows,simulation});
const animate=(fields,formula,columns,rows)=>define(fields,formula,columns,rows,true);
const finance={principal,rate,years};
const ratings={metric:pick('Chart metric',['Weighted score','Quality','Battery','Value','Price']),quality:slide('Quality weight',5,0,10),battery:slide('Battery weight',3,0,10),value:slide('Value weight',2,0,10)};
const units=['m → km','km → m','km/h → m/s','m/s → km/h','°C → °F','°F → °C','kg → lb','lb → kg'];
export const registry={
  cgpa:define({scale:pick('Grade scale',['10','4','5'],'radio')},'Σ(credits × grade points) / Σ credits. Enter points on the selected scale.',course,[['Course 1',3,0],['Course 2',3,0]]),
  percentage:define({marks:number('Earned',75),total:number('Possible',100,0.001)},'100 × earned / possible'),
  grading:define({pass:slide('Pass mark (%)',50,0,100)},'Weighted mean of scores in percent.', ['Assessment','Weight','Score (%)'],[['Exam',70,80],['Coursework',30,90]]),
  compound:define({...finance,monthly:number('Monthly deposit',0),frequency:pick('Compounding',['Annual','Monthly','Quarterly'])},'Monthly equivalent i = (1 + r/n)^(n/12) − 1. Each month balance becomes balance × (1+i) + deposit. Deposits at month end.'),
  simple:define(finance,'Final balance = principal × (1 + annual rate × years).'),
  emi:define({principal,rate,months:number('Term (months)',60,1,600,1)},'Monthly payment = P × i / (1 − (1+i)⁻ⁿ). Monthly interest, no fees.'),
  budget:define({income:number('Monthly income',0),savings:slide('Savings target (%)',20,0,100)},'Available = income − spending. Enter amounts in one currency.', ['Category','Monthly cost'],[['Housing',0],['Food',0],['Travel',0]]),
  distance:define({speed:number('Speed (km/h)',60),time:number('Time (h)',2)},'Distance = constant speed × time.'),
  probability:define({favorable:number('Favourable outcomes',1,0,1e6,1),total:number('Equally likely outcomes',6,1,1e6,1)},'P = favourable / total for equally likely outcomes.'),
  statistics:define({series},'Population variance = mean squared deviation from the mean.'),
  conversion:define({amount:number('Value',1,-1e9),unit:pick('Conversion',units)},'Standard length, speed, mass and temperature conversions.'),
  force:define({mass:number('Mass (kg)',2),acceleration:number('Acceleration (m/s²)',5,-1e6,1e6)},'Net force = mass × acceleration.'),
  circuit:animate({voltage:slide('DC voltage (V)',12,0,48,0.1),resistance:number('Resistance (Ω)',100,0.01),closed:text('Switch closed',true,'switch')},'Ideal DC resistor. I = V/R and P = VI. Animation traces the voltage sweep, not elapsed time.'),
  projectile:animate({velocity:slide('Launch speed (m/s)',25,1,200),angle:slide('Angle (°)',45,1,90),gravity},'x = v cos(θ)t, y = v sin(θ)t − gt²/2. Level ground and no drag.'),
  pendulum:animate({length:slide('Length (m)',1,0.1,10,0.1),angle:slide('Amplitude (°)',10,1,15),gravity},'Small-angle model. T = 2π√(L/g), no damping.'),
  experiment:animate({probability,seed,trials:slide('Trials',50,1,120)},'Seeded independent Bernoulli trials. Each step updates the fraction of successes.'),
  sampling:animate({series,seed,count:slide('Sample size',30,1,100)},'Uniform sampling with replacement, using a repeatable seed. Shows the running average.'),
  distribution:define({probability,n:slide('Trials',10,1,60)},'Binomial distribution for independent trials with constant probability.'),
  sorting:animate({series},'Bubble sort compares adjacent values. Each step shows one comparison.'),
  binary:animate({series:text('Values, separated by commas','1, 3, 5, 7, 9, 11, 13'),target:number('Find',11,-1e9)},'Binary search sorts the input first and halves the active interval each step. Indices start at zero.'),
  linear:animate({series,target:number('Find',5,-1e9)},'Linear search visits values in input order. Indices start at zero.'),
  fcfs:animate({},'Non-preemptive first come, first served. Arrival ties use table order. No switching overhead.', ['Process','Arrival','Burst'],[['P1',0,4],['P2',1,3],['P3',2,2]]),
  pages:animate({series:text('Page requests','1, 2, 3, 1, 4, 2'),frames:slide('Frames',3,1,8),policy:pick('Replacement',['FIFO','LRU'],'radio')},'On a miss, evict the oldest loaded page (FIFO) or the least recently used page (LRU).'),
  structure:animate({series,mode:pick('Structure',['Stack','Queue','Binary search tree','Recursion'])},'Stack removes the most recent entry. Queue removes the oldest. Tree inserts left for smaller values. Recursion traces a sum.'),
  compare:define(ratings,'Weighted mean of your ratings from 0 to 10. Blank ratings are unknown. Prices are user supplied and excluded from the score.', ['Option','Quality','Battery','Value','Price'],[['Option A',null,null,null,null],['Option B',null,null,null,null]]),
  plan:define({start:text('Start date','','date'),weekends:text('Include weekends',false,'checkbox')},'One topic per study day. Mark completed topics in the table.', ['Topic','Minutes','Done'],[['Review',30,0],['Practice',30,0]]),
  data:define({low:slide('First row',1,1,30),high:slide('Last row',30,1,30)},'Select a range of rows to explore. Values are editable.', ['Label','Value'],[['A',0],['B',0]]),
  graph:define({expression:text('Function of x and optional a','a*x^2')},'Use x, a, pi, e, + − * / ^ and sin, cos, tan, log, exp, sqrt or abs.'),
  diagram:define({},'Select a node to explore connections.'),
  quiz:define({},'Choose an answer to see feedback.'),
  cards:define({},'Reveal each answer, then mark what you know.')
};

export const tools=Object.keys(registry);
export const layouts=['column','grid','tabs','carousel','split','dashboard'];
export const parts=['controls','table','result','formula','plot','steps','notes','ranking','exercise','playback','map'];
export const charts=['bar','line','area','pie','scatter','radar','histogram','heatmap','timeline','gantt','network','flowchart'];
export const actions=['edit','reset','undo','save','duplicate','share','export','expand','revise','play','pause','step','answer'];
const short=z.string().trim().min(1).max(120);
const body=z.string().trim().min(1).max(500);
const scalar=z.union([z.number().finite().min(-1e9).max(1e9),z.boolean(),short]);
const row=z.tuple([short]).rest(z.number().finite().min(-1e9).max(1e9).nullable());
const item=z.object({question:body,answer:body,options:z.array(short).max(5),hint:body,explanation:body}).strict();
export const planSchema=z.object({
  compact:z.boolean().default(false),tool:z.enum(tools),title:short,description:body,layout:z.enum(layouts),
  blocks:z.array(z.enum(parts)).min(1).max(11),chart:z.enum(charts),
  inputs:z.array(z.object({key:short,value:scalar}).strict()).max(10).default([]),
  rows:z.array(row).max(30).default([]),items:z.array(item).max(15).default([]),
  notes:z.array(body).max(6).default([]),suggestions:z.array(short).max(3).default([])
}).strict();

export function validateState(tool,values,rows){
  const def=registry[tool];
  if(!def||!Object.hasOwn(registry,tool))throw Error('Unknown tool');
  if(Object.keys(values).length!==Object.keys(def.fields).length)throw Error('Invalid inputs');
  for(const [key,f] of Object.entries(def.fields)){
    const v=values[key];
    if(typeof v!==typeof f.value||f.options&&!f.options.includes(v))throw Error('Check '+f.label);
    if(typeof v==='number'&&(!Number.isFinite(v)||v<f.min||v>f.max||f.step===1&&!Number.isInteger(v)))throw Error('Check '+f.label);
    if(typeof v==='string'&&(v.length>120||f.kind==='date'&&v&&!/^\d{4}-\d\d-\d\d$/.test(v)))throw Error('Check '+f.label);
  }
  if(tool==='graph'&&!/^[a-z0-9 +*/().^-]{1,120}$/i.test(values.expression))throw Error('Use a supported mathematical expression.');
  if(Boolean(def.columns)!==Boolean(rows.length)||rows.length>30)throw Error('Invalid table');
  for(const r of rows){
    if(r.length!==def.columns.length||!row.safeParse(r).success)throw Error('Check your table');
    if(tool!=='compare'&&r.slice(1).some(n=>n===null||tool!=='data'&&n<0))throw Error('Enter non-negative values');
    if(tool==='compare'&&r.slice(1).some((n,i)=>n!==null&&(n<0||i<3&&n>10)))throw Error('Ratings must be between 0 and 10');
    if(tool==='plan'&&![0,1].includes(r[2]))throw Error('Check completion');
  }
}
export const url=z.string().max(2048).url().refine(s=>{
  try {const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
});
export const specSchema=z.object({version:z.literal(1),id:z.string().uuid(),plan:planSchema,sources:z.array(url).max(4)}).strict();
export function compile(raw){
  const spec=specSchema.parse(raw);
  const p=spec.plan,def=registry[p.tool];
  const initial=Object.fromEntries(Object.entries(def.fields).map(([k,f])=>[k,f.value]));
  for(const {key,value} of p.inputs){
    if(!Object.hasOwn(initial,key))throw Error('Unknown binding');
    initial[key]=value;
  }
  const rows=p.rows.length?p.rows:def.rows||[];
  validateState(p.tool,initial,rows);
  const exercise=['quiz','cards'].includes(p.tool);
  if(exercise&&(!p.items.length||p.tool==='quiz'&&p.items.some(i=>i.options.length<2||new Set(i.options).size!==i.options.length||!i.options.includes(i.answer))))throw Error('Invalid exercise');
  if(p.tool==='diagram'&&p.notes.length<2)throw Error('Missing nodes');
  const required=exercise?['exercise']:p.tool==='diagram'?['map']:p.tool==='graph'?['controls','plot']:
    [...(def.columns?['table']:[]),...(Object.keys(initial).length?['controls']:[]),...(def.simulation?['playback']:[]),p.tool==='compare'?'ranking':'result'];
  if(!exercise&&p.tool!=='diagram'&&!required.includes('formula'))required.push('formula');
  const allowed=[...required,'formula',...(p.notes.length?['notes','steps']:[]),...(!exercise&&p.tool!=='diagram'?['plot']:[])];
  p.blocks=[...new Set([...p.blocks.filter(k=>allowed.includes(k)),...required])];
  return {spec,initial,rows,definition:def,bindings:p.blocks.map(type=>({type,bind:p.tool})),actions:actions.filter(a=>!['play','pause','step'].includes(a)||def.simulation).filter(a=>a!=='answer'||exercise)};
}
export const snapshot=z.object({spec:specSchema,values:z.record(scalar.or(z.literal(''))),rows:z.array(row).max(30),step:z.number().int().min(0).max(500),answers:z.array(z.number().int().min(-1).max(4)).max(15)}).strict().transform(s=>{
  compile(s.spec);
  validateState(s.spec.plan.tool,s.values,s.rows);
  return s;
});
