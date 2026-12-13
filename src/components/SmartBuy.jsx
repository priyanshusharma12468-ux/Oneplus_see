import { useEffect, useRef, useState } from 'react';
import { ShoppingBag, ExternalLink } from 'lucide-react';
import { apiFetch } from '../services/apiClient.js';
import '../styles/smartBuy.css';

const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
function CompareQuotes({budget}) {
  const [a,setA]=useState('');
  const [b,setB]=useState('');
  const low=Math.min(Number(a),Number(b));
  return <details><summary>Compare your own prices</summary>
    <small>Enter final prices for the same variant, including delivery.</small>
    <div className="buy-quotes">
      <input type="number" aria-label="First price" min="1" placeholder="Store A ₹" value={a} onChange={e=>setA(e.target.value)}/>
      <input type="number" aria-label="Second price" min="1" placeholder="Store B ₹" value={b} onChange={e=>setB(e.target.value)}/>
    </div>
    {low>0 && <p role="status">{Number(a)===Number(b)?'Same total':(low===Number(a)?'Store A':'Store B')+' saves '+money.format(Math.abs(a-b))}
      {budget>0 && (low>budget?' · Both exceed your budget':' · Within budget')}</p>}
  </details>;
}
export default function SmartBuy({product}){
  const [model,setModel]=useState(String(product || '').slice(0,160));
  const [guide,setGuide]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [budget,setBudget]=useState('');
  const [priority,setPriority]=useState('');
  const controller=useRef(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function research(e){
    e.preventDefault();
    if(busy) return;
    controller.current=new AbortController();
    setBusy(true);setError('');setGuide(null);
    try {
      const result=await apiFetch('/api/smart-buy',{
        method:'POST',signal:controller.current.signal,
        body:JSON.stringify({product:model,priority,budget:budget?Number(budget):undefined}),
      });
      setGuide(result.guide);
    } catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }
  return <div className="smart-buy">
    <h3><ShoppingBag size={18}/>Smart Buy</h3>
    <form onSubmit={research} onChange={()=>{setGuide(null);setError('');}}>
      <input aria-label="Product and model" maxLength={160} value={model} required disabled={busy}
        onChange={e=>setModel(e.target.value)} placeholder="Product and exact model"/>
      <div>
        <input aria-label="Maximum budget in rupees" type="number" min="1" max="1000000000" placeholder="Budget ₹"
          value={budget} disabled={busy} onChange={e=>setBudget(e.target.value)}/>
        <input aria-label="What matters most" maxLength={150} value={priority} placeholder="e.g. battery life" disabled={busy}
          onChange={e=>setPriority(e.target.value)}/>
      </div>
      <button disabled={busy||model.trim().length<2}>{busy?'Checking sources…':'Should I buy it?'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {guide && <div className="buy-report">
      {!guide.researched && <small>General AI guidance · Live research unavailable. Verify specifications and alternatives before buying.</small>}
      <div className="buy-verdict" role="status">
        <strong>{guide.verdict} · {guide.exact?guide.model:model}</strong>
        <p>{guide.reason}</p>
        <p>{guide.check}</p>
      </div>
      {guide.exact && <>
        <h4>Price comparison · India</h4>
        {!guide.prices.length && <p>No matching prices from sources. Check the model and final price in store.</p>}
        {guide.prices.map(({store,url,price})=><a key={store} href={url} target="_blank" rel="noopener noreferrer">
          {store} <strong>{money.format(price)}</strong> <ExternalLink size={14}/>
        </a>)}
        {!!guide.prices.length && <small>Search results can change. Check shipping, warranty and final checkout price.</small>}
        {[[guide.specs,'Specifications'],[guide.pros,'Pros'],[guide.cons,'Cons']].map(([items,label])=>
          items.length>0 && <section key={label}><h4>{label}</h4><ul>{items.map((s,i)=><li key={i}>{s}</li>)}</ul></section>)}
        {guide.alternatives.length>0 && <h4>Also consider</h4>}
        {guide.alternatives.map(({name,reason})=><a key={name} href={'https://www.google.co.in/search?tbm=shop&q='+encodeURIComponent(name)}
          target="_blank" rel="noopener noreferrer"><span><strong>{name}</strong><br/>{reason}</span><ExternalLink size={15}/></a>)}
      </>}
      {!!guide.sources.length && <details><summary>Research sources</summary>
        {guide.sources.map(({title,url})=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{title}<ExternalLink size={14}/></a>)}
      </details>}
    </div>}
    <CompareQuotes key={model} budget={budget}/>
  </div>;
}
