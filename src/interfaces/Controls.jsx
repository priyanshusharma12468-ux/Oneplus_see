import {Selection} from '../components/Selection.jsx';
import {lazy,Suspense,useState} from 'react';
import {fmt} from './compute.js';

const SmartBuy=lazy(()=>import('../components/SmartBuy.jsx'));
function Numeric({value,label,onChange,...props}){
  const [draft,set]=useState(null);
  return <input {...props} aria-label={label} type="number" value={draft??value??''}
    onBlur={()=>set(null)} onChange={e=>{
      const raw=e.target.value;
      set(raw);
      onChange(raw===''?null:Number(raw));
    }}/>;
}
export function Controls({definition,values,update}){
  return <div className="gi-fields">{Object.entries(definition.fields).map(([key,f])=>{
    const value=values[key];
    const change=v=>update({values:{...values,[key]:v}});
    const props={label:f.label,value,onChange:change,min:f.min,max:f.max,step:f.step};
    if(f.kind==='radio')return <fieldset key={key}><legend>{f.label}</legend>{f.options.map(o=><label key={o}>
      <input type="radio" checked={o===value} onChange={()=>change(o)}/>{o}</label>)}</fieldset>;
    return <div className="choice-field" key={key}>{f.label}
      {f.kind==='range'?<><output>{value}</output><input type="range" {...props} onChange={e=>change(Number(e.target.value))}/></>:
        f.kind==='select'?<Selection label={f.label} value={value} onChange={nextValue=>change(nextValue)}
          options={f.options}/>:
        ['switch','checkbox'].includes(f.kind)?<input type="checkbox" role={f.kind==='switch'?'switch':undefined} checked={value} onChange={e=>change(e.target.checked)}/>:
        f.kind==='number'?<Numeric {...props}/>:<input type={f.kind} maxLength={120} value={value} onChange={e=>change(e.target.value)}/>}
    </div>;
  })}</div>;
}

export function Table({definition,plan,rows,update}){
  const {columns}=definition;
  function edit(i,j,value){update({rows:rows.map((row,n)=>n!==i?row:row.map((x,k)=>j===k?value:x))});}
  return <><div className="gi-scroll"><table><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}<th/></tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((x,j)=>{
      const label=columns[j]+' '+(i+1);
      return <td key={j}>{j===0?<input aria-label={label} value={x} maxLength={80} onChange={e=>edit(i,j,e.target.value)}/>:
        plan.tool==='plan'&&j===2?<input type="checkbox" aria-label={label} checked={!!x} onChange={e=>edit(i,j,Number(e.target.checked))}/>:
        <Numeric value={x} label={label} step="any" placeholder="—" onChange={v=>edit(i,j,v)}/>}</td>;
    })}<td><button disabled={rows.length===1} aria-label={'Remove row '+(i+1)} onClick={()=>update({rows:rows.filter((_,k)=>i!==k)})}>×</button></td></tr>)}</tbody>
  </table></div><button disabled={rows.length>=30} onClick={()=>update({rows:[...rows,[columns[0]+' '+(rows.length+1),...columns.slice(1).map(()=>plan.tool==='compare'?null:0)]]})}>+ Add row</button></>;
}
export function Results({output}){
  return <div className="gi-grid" aria-live="polite">{Object.entries(output.stats).map(([k,value])=>
    <div key={k}><small>{k}</small><strong>{fmt(value)}</strong></div>)}</div>;
}
export function Ranking({output,rows}){
  const [research,choose]=useState('');
  return <><strong>Weighted scores</strong>{output.ranking.map(({name,score,price},i)=>
    <div key={i}>{name} · {fmt(score)} / 10 {price!==null&&' · Price '+fmt(price)}<progress value={score} max="10"/></div>)}
    {output.ranking.length<rows.length&&<small>Enter a score for each weighted priority to rank an option.</small>}
    <details><summary>Check prices and specifications</summary>
      <small>Choose an option to open Smart Buying. Confirm the model before using its prices.</small>
      {rows.map(([name],i)=><button key={i} onClick={()=>choose(name)}>{name}</button>)}
      {research&&<Suspense fallback={<small>Opening…</small>}><SmartBuy key={research} product={research}/></Suspense>}
    </details>
  </>;
}
export function Exercise({plan,step,answers,update}){
  const index=Math.min(step,plan.items.length-1),item=plan.items[index],choice=answers[index];
  const quiz=plan.tool==='quiz',done=choice>=0;
  const [hint,show]=useState(false);
  const correct=plan.items.filter((q,i)=>quiz?q.options[answers[i]]===q.answer:answers[i]===1).length;
  function answer(n){const next=plan.items.map((_,i)=>i===index?n:answers[i]??-1);update({answers:next,step:index});}
  function move(i){show(false);update({step:i});}
  return <div className="gi-exercise">
    <small>{index+1} / {plan.items.length} · {correct} {quiz?'correct':'known'}</small>
    <progress max={plan.items.length} value={answers.filter(x=>x>=0).length}/>
    <strong>{item.question}</strong>
    {!done&&<button onClick={()=>show(true)}>{hint?item.hint:'Hint'}</button>}
    {quiz?item.options.map((o,i)=><button key={i} aria-pressed={i===choice} disabled={done} onClick={()=>answer(i)}>{o}</button>):
      !done?<button onClick={()=>answer(0)}>Reveal answer</button>:<button onClick={()=>answer(choice?0:1)}>{choice?'Review later':'Mark as known'}</button>}
    {done&&<div role="status"><strong>{quiz&&(item.options[choice]===item.answer?'Correct · ':'Review · ')}{item.answer}</strong><p>{item.explanation}</p></div>}
    <div><button disabled={!index} onClick={()=>move(index-1)}>Previous</button>
      <button disabled={index===plan.items.length-1} onClick={()=>move(index+1)}>Next</button></div>
  </div>;
}
export function Playback({output,step,update,playing,toggle}){
  const last=output.steps.length-1,index=Math.min(step,last);
  const frame=output.steps[index];
  if(!frame)return null;
  return <div><strong>{frame.label}</strong>
    <div className="gi-cells">{frame.cells.map((n,i)=><span key={i} data-focus={frame.focus.includes(i)}>{n}</span>)}</div>
    <input aria-label="Simulation step" type="range" min={0} max={last} value={index} onChange={e=>update({step:Number(e.target.value)})}/>
    <div><button onClick={()=>{if(index>=last)update({step:0});toggle(!playing);}}>{playing?'Pause':index===last?'Replay':'Start'}</button>
      <button disabled={index>=last} onClick={()=>update({step:index+1})}>Step</button>
      <button onClick={()=>update({step:0})}>Restart</button></div>
  </div>;
}
