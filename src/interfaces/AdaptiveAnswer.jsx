import {unique} from '../../shared/recommendations.js';
import {createPortal} from 'react-dom';
import {Component,lazy,memo,Suspense,useEffect,useRef,useState} from 'react';
import {evidence,readOutput} from '../../shared/output.js';
import {MarkdownText} from '../components/MarkdownText.jsx';
import {Modal} from '../components/Modal.jsx';
import {readMind,updateMind} from '../services/intelligence.js';
import {currentOwner} from '../utils/identity.js';
import './output.css';

const Chart=lazy(()=>import('../learning/Chart.jsx'));
class Guard extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<small>Visual unavailable</small>:this.props.children;}
}

export function Sources({sources}){
  const links=unique(evidence(sources));
  if(!links.length)return null;
  return <details className="response-sources">
    <summary>Sources ({links.length})</summary>
    {links.map((s,i)=><article key={i}>
      <a target="_blank" rel="noopener noreferrer" href={s.url}>[{i+1}] {s.title}</a>
      <small>{new URL(s.url).hostname}</small>
      {s.support.map((claim,j)=><p key={j}>Supported answer passage — {claim}</p>)}
    </article>)}
  </details>;
}

function Table({columns,rows,title}){
  const [sort,setSort]=useState(null);
  const ordered=sort?[...rows].sort((a,b)=>sort.dir*a[sort.i].localeCompare(b[sort.i],undefined,{numeric:true})):rows;
  return <div className="response-table" tabIndex={0} role="region" aria-label={title}>
    <table><thead><tr>{columns.map((name,i)=><th key={i} scope="col"
      aria-sort={sort?.i===i?(sort.dir===1?'ascending':'descending'):'none'}>
      <button onClick={()=>setSort({i,dir:sort?.i===i?-sort.dir:1})}>{name} {sort?.i===i?(sort.dir===1?'↑':'↓'):'↕'}</button>
    </th>)}</tr></thead>
    <tbody>{ordered.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>
  </div>;
}

function Preview({open,children,...props}){
  return open?createPortal(<Modal open {...props}>{children}</Modal>,document.body):null;
}

function Plot({data,stateKey}){
  const host=useRef(null);
  const [visible,show]=useState(()=>!globalThis.IntersectionObserver);
  const [large,expand]=useState(false);
  useEffect(()=>{
    if(!globalThis.IntersectionObserver)return;
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting),{rootMargin:'180px'});
    observer.observe(host.current);
    return ()=>observer.disconnect();
  },[]);
  const {kind,labels,series,nodes,edges}=data;
  const chart=<Suspense fallback={<p role="status">Preparing visual…</p>}><Chart visual={data} stateKey={stateKey}/></Suspense>;
  return <div ref={host} className="learning response-plot">
    <button onClick={()=>expand(true)}>Expand visual</button>
    <div className="plot-slot">{visible&&!large&&chart}</div>
    <Preview open={large} title={data.title} onClose={()=>expand(false)}><div className="learning">{large&&chart}</div></Preview>
    <details><summary>{kind==='chart'?'View data':'Text description'}</summary>
      {kind==='chart'?<Table title={data.title} columns={[data.x,...series.map(s=>s.name)]}
        rows={Array.from({length:Math.max(...series.map(s=>s.values.length))},(_,i)=>[labels[i]||String(i+1),...series.map(s=>String(s.values[i]??'—'))])}/>:
        kind==='diagram'?<><p>{nodes.join(' · ')}</p>{edges.map(([a,b],i)=><p key={i}>{nodes[a]} → {nodes[b]}</p>)}</>:data.functions.join(', ')}
    </details>
  </div>;
}

function Checklist({items,stateKey}){
  const [owner]=useState(currentOwner);
  const [checked,set]=useState(()=>readMind().checks?.find(c=>c.id===stateKey)?.values||[]);
  const done=items.filter((_,i)=>checked.includes(i)).length;
  return <><small aria-live="polite">{done} of {items.length} completed</small>
    <progress aria-label="Checklist progress" value={done} max={items.length} style={{width:'100%',accentColor:'var(--accent-lens)'}}/>
    {items.map(([label,description],i)=><label key={i}>
    <input type="checkbox" checked={checked.includes(i)} onChange={e=>{
      const values=e.target.checked?[...checked,i]:checked.filter(n=>n!==i);
      set(values);
      if(!stateKey||owner!==currentOwner())return;
      try{updateMind(s=>{s.checks=[{id:stateKey,values,time:Date.now()},...(s.checks||[]).filter(c=>c.id!==stateKey)].slice(0,40);});}
      catch{/* Keep controls functional in private browsing. */}
    }}/><span><b>{label}</b> {description}</span>
  </label>)}</>;
}

export function PhotoStrip({images}){
  const photos=images.filter(x=>typeof x==='string'&&/^(data:image\/(jpeg|jpg|webp|png);base64,|blob:)/i.test(x)).slice(0,4);
  const [index,select]=useState(null);
  const [zoom,setZoom]=useState(false);
  const start=useRef(null);
  const move=d=>select(i=>(i+d+photos.length)%photos.length);
  if(!photos.length)return null;
  return <div className="response-photos">
    {photos.map((url,i)=><button key={i} onClick={()=>{setZoom(false);select(i);}}><img loading="lazy" src={url} alt={'Your photo '+(i+1)}/></button>)}
    <Preview open={index!==null} onClose={()=>select(null)} title="Your photo">
      {index!==null&&<div className="response-photo-view" onTouchStart={e=>{start.current=e.touches.length===1?e.touches[0].clientX:null;}}
        onTouchEnd={e=>{if(zoom||start.current===null)return;const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>65)move(dx<0?1:-1);}}>
        <button aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>{zoom?'Fit photo':'Zoom in'}</button>
        <img style={zoom?{width:'200%',maxWidth:'none',maxHeight:'none'}:undefined} src={photos[index]} alt={'Your photo '+(index+1)}/>
        {photos.length>1&&<><button onClick={()=>move(-1)}>Previous</button><button onClick={()=>move(1)}>Next</button></>}
      </div>}
    </Preview>
  </div>;
}

function Regions({data,image,onFocusObject}){
  const [index,select]=useState(0);
  const item=data.objects[index] || data.objects[0];
  const [top,left,bottom,right]=item.box;
  if(!/^(data:image\/(jpeg|jpg|webp|png);base64,|blob:)/i.test(image))return null;
  return <section className="response-block response-regions">
    <h4>{data.title}</h4>
    <div className="region-image">
      <img src={image} loading="lazy" alt={data.objects.map(o=>o.label).join(', ')}/>
      <span style={{top:top/10+'%',left:left/10+'%',width:(right-left)/10+'%',height:(bottom-top)/10+'%'}}/>
    </div>
    <small>Estimated locations in your photo</small>
    {data.objects.map((o,i)=><button key={i} aria-pressed={index===i} onClick={()=>select(i)}>{o.label}</button>)}
    <p aria-live="polite">{item.description}</p>
    {onFocusObject&&<button type="button" className="ui-action" onClick={()=>onFocusObject(index)}>Ask about {item.label}</button>}
  </section>;
}

function Block({data,images,stateKey,onFocusObject}){
  const {kind,title,items,text}=data;
  if(['function','diagram','chart'].includes(kind))return <Plot data={data} stateKey={stateKey}/>;
  if(kind==="regions")return <Regions data={data} image={images[0]} onFocusObject={onFocusObject}/>;
  if(kind==='explanation')return <details><summary>{title}</summary><MarkdownText content={text}/></details>;
  return <section className={'response-block response-'+kind}>
    {['estimate','uncertain','recommendation'].includes(kind)&&<small>{kind}</small>}
    <h4>{title}</h4>
    {text&&<MarkdownText content={text}/>}
    {kind==='photo'?<PhotoStrip images={images}/>:kind==='table'?<Table {...data}/>:
      kind==='checklist'?<Checklist items={items} stateKey={stateKey}/>:
      kind==='flashcards'?items.map(([q,a],i)=><details key={i}><summary>{q}</summary>{a}</details>):
      items&&<ol>{items.map(([label,value],i)=><li key={i}><b>{label}</b><MarkdownText content={value}/></li>)}</ol>}
  </section>;
}

export const AdaptiveAnswer=memo(function AdaptiveAnswer({answer,question='',output,id,sources,images=[],highlight=false,onFocusObject}){
  const plan=readOutput(output,question,images.some(Boolean));
  const links=evidence(sources);
  const split=plan&&plan.depth!=='detailed'&&answer.length>650&&!answer.includes('```')?answer.indexOf('\n\n'):-1;
  const primary=split>0?answer.slice(0,split):answer;
  return <div className="adaptive-answer">
    {primary&&<div className={highlight?'answer-highlight':undefined} data-short={highlight&&primary.length<85} dir="auto">
      {highlight&&<strong>Answer</strong>}<MarkdownText content={primary}/>
      {links.map((s,i)=>s.support.some(t=>t.length>=12&&primary.includes(t))&&
        <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.title}>[{i+1}] </a>)}
    </div>}
    {split>0&&<details><summary>Read more</summary><MarkdownText content={answer.slice(split+2)}/></details>}
    {plan?.blocks.map((data,i)=><Guard key={id+':'+i}><Block data={data} images={images} onFocusObject={onFocusObject} stateKey={id?id+':'+i:null}/></Guard>)}
    <Sources sources={links}/>
  </div>;
});
