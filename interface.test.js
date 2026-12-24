import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {registry,compile,snapshot} from './shared/interfaces.js';
import {requestedTool} from './shared/interfaceIntent.js';
import {compute} from './src/interfaces/compute.js';
import {starter,initialState,mergePlan,readTools,saveTool} from './src/interfaces/store.js';
import {plan} from './server/src/learning/interfaces.js';
import {setOwner} from './src/utils/identity.js';

const spec=(tool,patch={})=>({id:randomUUID(),version:1,sources:[],plan:{tool,title:'Test',description:'Description',blocks:['result'],layout:'column',chart:'bar',...patch}});
function run(tool,fields={},rows){
  const initial=initialState(spec(tool));
  return compute(tool,{...initial.values,...fields},rows||initial.rows);
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' != '+b);
test('short facts do not request a tool',()=>{
  assert.equal(requestedTool('What is the capital of France?'),false);
  assert.equal(requestedTool('Create a compound interest calculator with a graph'),true);
});
test('schema and binding limits reject untrusted executable options, bad URLs and unknown versions',()=>{
  for(const bad of [spec('constructor'),spec('cgpa',{blocks:['script']}),spec('emi',{inputs:[{key:'__proto__',value:4}]}),spec('data',{rows:Array(31).fill(['X',1])}),spec('cards'),spec('quiz',{items:[{question:'x',options:['a','b'],answer:'c',hint:'a',explanation:'x'}]}),
    {...spec('graph'),version:2},{...spec('data'),sources:['javascript:alert(1)']},{...spec('data'),sources:['https://user:password@example.org']},spec('budget',{onClick:'alert(1)'})])assert.throws(()=>compile(bad));
  assert.throws(()=>snapshot.parse({...initialState(spec('binary')),step:10000}));
});
test('all registered calculators and simulations are bounded at defaults',()=>{
  for(const tool of Object.keys(registry)){
    if(['diagram','quiz','cards'].includes(tool))continue;
    const out=run(tool);
    assert.ok(out.points.length<=120&&out.steps.length<=500,tool);
    if(registry[tool].simulation)assert.ok(out.steps.length>0);
  }
});
test('weighted grades, expense totals and priority changes',()=>{
  near(run('cgpa',{},[['A',3,9],['B',1,7]]).stats.CGPA,8.5);
  assert.throws(()=>run('cgpa',{scale:'4'},[['A',3,9]]));
  near(run('budget',{income:1200},[['Rent',900]]).stats.Available,300);
  const rows=[['A',10,2,5,null],['B',1,9,5,900]];
  assert.equal(run('compare',{battery:0},rows).ranking[0].name,'A');
  assert.equal(run('compare',{quality:0},rows).ranking[0].name,'B');
  assert.equal(run('compare').ranking.length,0);
});
test('interest, annuity, zero-rate and plot updates',()=>{
  near(run('compound',{principal:100,rate:10,years:2}).points.at(-1)[1],121);
  near(run('compound',{principal:100,rate:0,years:1,monthly:50}).stats.Balance,700);
  near(run('simple',{principal:100,rate:10,years:2}).stats.Balance,120);
  near(run('emi',{principal:1200,rate:0,months:12}).stats['Monthly payment'],100);
  near(run('emi',{principal:1200,rate:12,months:12}).stats['Monthly payment'],106.6185464);
});
test('physics and seeded experiments',()=>{
  const flight=run('projectile',{velocity:10,gravity:10,angle:45});
  near(flight.points.at(-1)[0],10);near(flight.points[40][1],2.5);
  near(run('pendulum',{length:1,gravity:10}).stats['Period (s)'],2*Math.PI/Math.sqrt(10));
  near(run('circuit',{closed:false}).stats['Current (A)'],0);
  near(run('distribution').points.reduce((s,p)=>s+p[1],0),1);
  assert.deepEqual(run('sampling'),run('sampling'));
  near(run('experiment',{probability:100}).stats['Final mean'],1);
});
test('search, sort, FIFO and FCFS with idle gaps',()=>{
  assert.equal(run('binary',{series:'7,1,2',target:2}).stats.Index,1);
  assert.equal(run('binary',{target:-1}).stats.Index,'Not found');
  assert.deepEqual(run('sorting',{series:'8,3,2'}).steps.at(-1).cells,[2,3,8]);
  assert.equal(run('pages',{series:'1,2,1,3,1',frames:2}).stats.Faults,4);
  near(run('fcfs',{},[['A',1,4],['B',2,3],['C',10,1]]).stats['Average wait'],1);
  assert.throws(()=>run('binary',{series:'Infinity'}));
});
test('saved state is isolated and revisions retain edited values',()=>{
  const m=new Map();
  globalThis.window={localStorage:{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
  setOwner('alice');
  try{
    const before=initialState(spec('compound'));
    before.values.principal=1234;
    const after=mergePlan(before,{...before.spec,plan:{...before.spec.plan,chart:'line'}});
    assert.equal(after.values.principal,1234);
    saveTool('alice',after.spec.id,after);
    assert.equal(readTools()[0].values.principal,1234);
    setOwner('bob');assert.deepEqual(readTools(),[]);
    assert.throws(()=>saveTool('alice',before.spec.id,before));
  }finally{setOwner('');delete globalThis.window;}
});
test('planner repairs only once and rejects unsupported tools and invented product ratings',async()=>{
  let calls=0;
  const input={question:'compare these',answer:''};
  const mock={generate:async()=>{calls++;return {parsedJson:{tool:'script'}};}};
  assert.equal(await plan(input,undefined,mock),null);
  assert.equal(calls,2);
  const result=await plan(input,undefined,{generate:async()=>({parsedJson:spec('compare',{rows:[['A','10','10','10','500']]}).plan})});
  assert.deepEqual(result.plan.rows,[['A',null,null,null,null]]);
});

test('shared links resolve only approved tools with fresh defaults',()=>{
  assert.equal(starter('__proto__'),null);
  assert.equal(starter('cards'),null);
  const first=starter('budget');
  first.values.income=500;
  assert.equal(starter('budget').values.income,0);
});
test('chart and compact revisions use the previous specification without calling Gemini',async()=>{
  const previous=initialState(spec('compare')).spec;
  const provider={generate:()=>assert.fail('unexpected generation')};
  const next=await plan({previous,question:'Add a battery comparison chart',answer:''},undefined,provider);
  assert.equal(compile(next).initial.metric,'Battery');
  assert.equal(next.id,previous.id);
  assert.ok(next.plan.blocks.includes('plot'));
  assert.ok((await plan({previous,question:'Show only the final result',answer:''},undefined,provider)).plan.compact);
});
