import test from 'node:test';
import assert from 'node:assert/strict';
import {planOutput,readOutput,evidence} from './shared/output.js';
import {structuredAnalysisSchema} from './server/src/schemas/agent.schema.js';

const table={kind:'table',title:'Scores',columns:['Name','Score'],rows:[['Alice','8'],['Bob','12']]};
const chart={kind:'chart',title:'Scores',type:'bar',x:'Name',unit:'Points',labels:['Alice','Bob'],series:[{name:'Scores',values:[8,12]}]};
const question='Compare Alice 8 and Bob 12';
test('explicit scope overrides extra blocks and depth',()=>{
  for(const q of ['What is Java?','Show me only the battery specifications of this phone.','Which processor does this laptop have?']){
    const result=planOutput(q,{depth:'detailed',blocks:[table]});
    assert.equal(result.depth,'quick');
    assert.deepEqual(result.blocks,[]);
  }
});
test('intent fallback preserves complex tasks without model hints',()=>{
  for(const [q,kind] of [
    ['Explain the difference between RAM and ROM.','comparison'],['Compare two laptops.','comparison'],
    ['Solve a quadratic equation.','math'],['Explain CPU scheduling.','explanation'],
    ['Generate an interactive CGPA calculator.','math'],['Explain the architecture of an operating system.','explanation'],
    ['Analyze this shopping receipt.','data'],['Identify this plant.','recognition'],
    ['Explain this programming error.','troubleshooting'],['Create a probability simulation.','simulation']
  ]){
    const result=planOutput(q);
    assert.equal(result.intent,kind,q);
    assert.equal(result.depth,'standard',q);
  }
});
test('invalid blocks, sizes, actions and versions fail closed',()=>{
  const blocks=[{...table,rows:[['wrong']]},{kind:'script'},table,{kind:'facts',title:'Link',items:[['Try','javascript:alert()']]},{...chart,callback:'eval'}];
  assert.deepEqual(planOutput(question,{blocks}).blocks,[table]);
  assert.deepEqual(planOutput(question,{blocks:[...blocks,table]}).blocks,[]);
  assert.equal(readOutput({version:2},question),null);
  assert.equal(readOutput({version:1,actions:['Install software']},question),null);
  assert.deepEqual(planOutput(question,{blocks:[{kind:'diagram',title:'Bad index',nodes:['A','B'],edges:[[0,2]]}]}).blocks,[]);
});
test('chart values have to be supplied, only one plot per answer',()=>{
  for(const q of ['Compare 8 and 13','Compare 12 and 9']){
    assert.deepEqual(planOutput(q,{blocks:[chart]}).blocks,[]);
  }
  assert.deepEqual(planOutput(question,{blocks:[chart,chart]}).blocks,[chart]);
  assert.deepEqual(planOutput(question,{blocks:[{...chart,series:[{name:'scores',values:[8,8]}]}]}).blocks,[]);
});
test('only attached images and valid coordinates can produce annotations',()=>{
  const regions={kind:'regions',title:'Objects',objects:[{label:'A',box:[0,0,20,20],description:'Left'},{label:'B',box:[50,80,100,120],description:'Right'}]};
  const output=planOutput('Identify this',{blocks:[regions]},{photo:true});
  assert.deepEqual(output.blocks,[regions]);
  assert.deepEqual(readOutput(output,'Identify this').blocks,[]);
  output.blocks[0].objects[0].box=[50,100,0,1001];
  assert.deepEqual(readOutput(output,'Identify this',true).blocks,[]);
});
test('final scan schema retains layouts and source evidence; unknown origins are not retrieved',()=>{
  const output=planOutput(question,{blocks:[table,chart]});
  const source={title:'Example',url:'https://example.org/',support:['Test passage'],origin:'retrieved'};
  const scan=structuredAnalysisSchema.parse({success:true,scanId:'one',title:'Scores',summary:'Example',category:'general',agentsUsed:[],details:[],confidence:null,suggestedQuestions:[],output,sources:[source,{title:'Model',url:source.url}]});
  assert.deepEqual(readOutput(scan.output,question),output);
  assert.deepEqual(evidence([...scan.sources,{...source,url:'javascript:alert()'},{...source,url:'https://user:pass@example.org'}]),[source]);
});

test('chat agent accepts supported blocks but keeps research without evidence out of the UI',async()=>{
  const {ChatAgent}=await import('./server/src/agents/chatAgent.js');
  const agent=new ChatAgent();
  const provider={generate:async()=>({parsedJson:{reply:'Bob scored more.',output:{blocks:[chart]}}})};
  const result=await agent.execute({message:question},provider);
  assert.deepEqual(result.data.output.blocks,[chart]);
  const research=await agent.execute({message:question,strategy:{level:'research'}},provider);
  assert.deepEqual(research.data.output.blocks,[]);
  assert.match(research.data.reply,/could not verify/);
  const prices={kind:'facts',title:'Offer',items:[['Price','₹5999']]};
  assert.deepEqual(planOutput(question,{blocks:[prices]}).blocks,[]);
});
