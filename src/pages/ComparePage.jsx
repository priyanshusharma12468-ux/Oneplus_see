import {useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowLeft,Camera,ShoppingBag} from 'lucide-react';
import {Action,Feedback,Panel} from '../components/Controls.jsx';
import {Motion} from '../components/Motion.jsx';
import {currentOwner} from '../utils/identity.js';
import {loadShelf,markets,comparisonScan} from '../shopping/service.js';
import {useResume,useActivity} from '../personal/useActivity.js';

function valid(p){
 return p&&typeof p.key==='string'&&typeof p.model==='string'&&Number.isFinite(p.price)&&p.price>0&&
   Array.isArray(p.specs)&&p.specs.every(x=>typeof x?.name==='string'&&typeof x.value==='string')&&p.offers?.[0]?.store;
}
export default function ComparePage(){
 const location=useLocation(),navigate=useNavigate();
 const row=useResume('pair');
 const [shelf]=useState(loadShelf);
 const source=location.state?.owner===currentOwner()&&Object.hasOwn(markets,location.state?.region)?location.state:null;
 const items=Array.isArray(source?.products)?source.products.filter(valid):[];
 const saved=shelf.watch.map(w=>({product:w.product,region:w.region})).concat(
   shelf.saved.flatMap(s=>[...s.report.main,...(s.report.stretch||[])].map(product=>({product,region:s.filters.region})))
 ).filter(w=>valid(w.product)&&Object.hasOwn(markets,w.region));
 const [region,setRegion]=useState(row?.data.region||source?.region||saved[0]?.region||'IN');
 const options=new Map([
   ...saved.filter(w=>w.region===region).map(w=>[w.product.key,w.product]),
   ...(source?.region===region?items.map(p=>[p.key,p]):[])
 ]);
 const [keys,setKeys]=useState(()=>row?.data.keys||items.slice(0,2).map(p=>p.key));
 const [priority,setPriority]=useState(row?.data.priority||'Listed price');
 const a=options.get(keys[0]),b=options.get(keys[1]);
 const money=new Intl.NumberFormat(undefined,{style:'currency',currency:markets[region]});
 const scan=a&&b&&a.key!==b.key?comparisonScan(a,b,money.format,'preview'):null;
 const metrics=scan?.comparison.metrics||[];
 const focus=metrics.some(m=>m.feature===priority)?priority:'Listed price';
 const restorable=scan&&keys.every(k=>saved.some(w=>w.region===region&&w.product.key===k));
 useActivity('pair',restorable?{kind:'pair',keys,region,priority}:null,scan?.title||'Compare','.compare-page',row);
 function select(i,key){const next=[...keys];next[i]=key;setKeys(next)}
 const metric=m=><div className="pair-row" key={m.feature}><strong>{m.feature}</strong><span>{m.itemA}</span><span>{m.itemB}</span></div>;
 return <div className="osee-app-stage"><Motion as="main" effect="page" className="osee-app-frame compare-page">
   <header><Action variant="icon" label="Back" icon={ArrowLeft} onClick={()=>window.history.state?.idx?navigate(-1):navigate('/home')}/><h1>Compare</h1></header>
   <div className="pair-row"><Link className="ui-action" to="/scan?mode=compare"><Camera size={16}/>Use photos</Link>
   <Link className="ui-action" to="/shopping"><ShoppingBag size={16}/>Smart Buy</Link></div>
   {!options.size&&<Feedback>Compare two photos or choose products from Smart Buy. Saved products will appear here.</Feedback>}
   {!!options.size&&<Panel title="Choose two products">
    <label>Market<select value={region} onChange={e=>{setRegion(e.target.value);setKeys([])}}>
      {[...new Set([region,...saved.map(w=>w.region),...(source?.region?[source.region]:[])])].map(r=><option key={r}>{r}</option>)}
    </select></label>
    {[0,1].map(i=><label key={i}>Product {i+1}<select value={keys[i]||''} onChange={e=>select(i,e.target.value)}>
     <option value="">Select a product</option>{[...options.values()].map(p=><option key={p.key} value={p.key} disabled={keys[1-i]===p.key}>{p.model}</option>)}
    </select></label>)}
   </Panel>}
   {scan&&<Panel title={scan.title}>
    <p>{scan.summary} Prices reflect the saved listings. Check current availability before buying.</p>
    <label>Focus on<select value={focus} onChange={e=>setPriority(e.target.value)}>{metrics.map(m=><option key={m.feature}>{m.feature}</option>)}</select></label>
    <div className="pair-row"><b>{a.model}</b><b>{b.model}</b></div>
    {metrics.filter(m=>m.feature===focus).map(metric)}
    <div className="pair-row">{[a,b].map(p=><div key={p.key}><p>{p.benefit}</p><small>{p.tradeoff}</small></div>)}</div>
    <details><summary>All specifications</summary>{metrics.filter(m=>m.feature!==focus).map(metric)}</details>
    <Action label="Full comparison and sources" onClick={()=>navigate('/results',{state:{owner:currentOwner(),scan:comparisonScan(a,b,money.format)}})}/>
   </Panel>}
 </Motion></div>;
}
