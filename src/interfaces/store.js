import {compile,snapshot,registry} from '../../shared/interfaces.js';
import {currentOwner,personalStorage,scoped} from '../utils/identity.js';

// Shared links carry a registry name only, never chat text, IDs or saved values.
export function starter(tool){
  if(!Object.hasOwn(registry,tool)||['quiz','cards','diagram'].includes(tool))return null;
  const title=({cgpa:'CGPA calculator',emi:'EMI calculator',fcfs:'FCFS scheduling',compound:'Compound interest',binary:'Binary search',simple:'Simple interest',plan:'Study plan',compare:'Priority comparison'})[tool]||tool[0].toUpperCase()+tool.slice(1);
  const chart=tool==='plan'?'timeline':tool==='fcfs'?'gantt':['projectile','pendulum','circuit','compound','experiment','sampling'].includes(tool)?'line':'bar';
  const def=registry[tool];
  const blocks=['controls','table','playback','result','ranking','formula'];
  if(!['binary','linear','pages','sorting','structure','conversion','force','distance'].includes(tool))blocks.splice(5,0,'plot');
  return initialState({version:1,id:crypto.randomUUID(),sources:[],plan:{tool,title,description:def.formula,layout:'column',blocks,chart}});
}
export function initialState(spec){
  const {initial,rows,spec:checked}=compile(spec);
  return {spec:checked,values:initial,rows,step:0,answers:[]};
}
export function mergePlan(current,spec){
  const next=initialState(spec);
  if(!current||current.spec.id!==spec.id)return next;
  if(current.spec.plan.tool!==spec.plan.tool)throw Error('Tool mismatch');
  const previous=initialState(current.spec);
  for(const key of Object.keys(next.values)){
    if(previous.values[key]===next.values[key])next.values[key]=current.values[key];
  }
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(equal(previous.rows,next.rows))next.rows=current.rows;
  else {
    next.rows=next.rows.map(r=>{
      const index=previous.rows.findIndex(old=>equal(old,r));
      return index>=0&&current.rows[index]?current.rows[index]:r;
    });
  }
  if(equal(current.spec.plan.items,spec.plan.items)){
    next.answers=current.answers;
    next.step=current.step;
  }
  return snapshot.parse(next);
}
export const storageKey=()=>scoped('luminous.tools.v1');
export function readTools(){
  try{
    const raw=JSON.parse(personalStorage().getItem(storageKey())||'[]');
    if(!Array.isArray(raw))return [];
    return raw.slice(0,20).flatMap(entry=>{
      try{return [snapshot.parse(entry)];}catch{return [];}
    });
  }catch{return [];}
}
export function saveTool(owner,id,entry){
  if(owner!==currentOwner())throw Error('Account changed');
  const tools=readTools().filter(t=>t.spec.id!==id);
  if(entry)tools.unshift(snapshot.parse(entry));
  if(tools.length>20)throw Error('Remove a saved tool first.');
  personalStorage().setItem(storageKey(),JSON.stringify(tools));
  try{
    const key=scoped('luminous.toolDates');
    const dates=JSON.parse(personalStorage().getItem(key)||'{}');
    if(entry)dates[id]=Date.now();else delete dates[id];
    personalStorage().setItem(key,JSON.stringify(dates));
  }catch{/* A missing timestamp must not invalidate a saved tool. */}
  return tools;
}
export function exportFile(text,name){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=name;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
