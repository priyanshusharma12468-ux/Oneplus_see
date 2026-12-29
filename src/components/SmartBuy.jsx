import {unique} from '../../shared/recommendations.js';
import {Link} from 'react-router-dom';
import {currentOwner} from '../utils/identity.js';
import { LuminousMark } from './LuminousMark.jsx';
import { useEffect, useRef, useState } from 'react';
import { ShoppingBag, ExternalLink, ChevronRight } from 'lucide-react';
import { apiFetch } from '../services/apiClient.js';
import {parseBudget,storeSearches} from '../utils/smartBuy.js';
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
function Stores({links}){
  return (<div className="osee-buy-links-list">
    {unique(links).map((link) => (
      <a
        key={`${link.store}-${link.url}`}
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        className="osee-buy-link-btn"
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <ShoppingBag size={14} />
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {link.label}
          </span>
        </span>
        <ExternalLink size={14} style={{ flexShrink: 0 }} />
      </a>
    ))}
  </div>);
}

export default function SmartBuy({scanId,product,links,storesOnly,imageUrl,compact=false}){
  const [model,setModel]=useState(String(product || '').slice(0,160));
  const [guide,setGuide]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [budget,setBudget]=useState('');
  const [priority,setPriority]=useState('');
  const controller=useRef(null);
  const limit=parseBudget(budget);
  const name=model.trim();
  const valid=name.length>=2 && limit!==null;
  const matches=guide?.prices.filter(item=>limit===undefined || item.price<=limit) ?? [];
  const visualMatches=(guide?.visualMatches ?? []).filter(item=>limit===undefined || (item.isInr && item.price<=limit));
  const customSearch=limit!==undefined || name!==product;
  const stores=customSearch || !links?.length ? storeSearches(name,limit) : links;
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function research(e){
    e.preventDefault();
    if(busy) return;
    if(!valid){
      setError(name.length<2?'Enter the product name and model.':'Enter a budget from ₹1 to ₹1,00,00,00,000 with up to two decimal places.');
      return;
    }
    e.currentTarget.querySelector('input:focus')?.blur();
    controller.current=new AbortController();
    setBusy(true);setError('');setGuide(null);
    try {
      let body;
      const isHttpsUrl=typeof imageUrl==='string' && /^https:\/\//i.test(imageUrl);
      const isLocalUrl=typeof imageUrl==='string' && /^(blob:|data:image\/)/i.test(imageUrl);
      if(isLocalUrl){
        try {
          const blob=await (await fetch(imageUrl,{signal:controller.current.signal})).blob();
          const form=new FormData();
          form.append('product',name);
          if(priority.trim()) form.append('priority',priority.trim());
          if(limit!==undefined) form.append('budget',String(limit));
          form.append('image',blob,'scan.jpg');
          body=form;
        } catch {
          body=JSON.stringify({product:name,priority:priority.trim(),budget:limit});
        }
      } else {
        body=JSON.stringify({product:name,priority:priority.trim(),budget:limit,...(isHttpsUrl?{imageUrl}:{})});
      }
      const result=await apiFetch('/api/smart-buy',{
        method:'POST',signal:controller.current.signal,body,
      });
      if(!result?.guide) throw new Error('No buying guide returned. Try the store searches below.');
      setGuide(result.guide);
    } catch(err) {
      setError(err.status===429?'Search limit reached. Try the store searches below.':
        err.status>=500?'Live search is unavailable. Try the store searches below.':err.message);
    }
    finally {setBusy(false);}
  }
  if(storesOnly) return <Stores links={links||stores}/>;
  if(compact)return <>
    <Link className="buy-launch" to="/shopping" state={{owner:currentOwner(),scanId,filters:{category:name}}}>
      <ShoppingBag size={19}/>Smart Buy<ChevronRight size={18}/>
    </Link>
    <Stores links={stores}/>
  </>;
  return <>
  <div className="smart-buy">
    <h3><ShoppingBag size={18}/>Smart Buy</h3>
    <Link to="/shopping" state={{owner:currentOwner(),filters:{category:name,max:limit||null,purpose:priority}}}>
      Find alternatives with Smart Buying →
    </Link>
    <form noValidate onSubmit={research} onChange={()=>{setGuide(null);setError('');}}>
      <input aria-label="Product and model" maxLength={160} value={model} required disabled={busy}
        onChange={e=>setModel(e.target.value)} placeholder="Product and exact model"/>
      <div>
        <input aria-label="Maximum budget in rupees" type="text" inputMode="decimal" enterKeyHint="search" maxLength={24} placeholder="Budget ₹"
          aria-invalid={limit===null}
          value={budget} disabled={busy} onChange={e=>setBudget(e.target.value)}/>
        <input aria-label="What matters most" maxLength={150} value={priority} placeholder="e.g. battery life" disabled={busy}
          onChange={e=>setPriority(e.target.value)}/>
      </div>
      <button type="submit" disabled={busy}>{busy?<span className="luminous-thinking"><LuminousMark size={24} state="processing"/>Checking sources…</span>:limit?'Search up to '+money.format(limit):'Search prices & advice'}</button>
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
        {!matches.length && <p>{limit?'No verified offers up to '+money.format(limit)+'.':'No verified offers found.'} Check the store searches below.</p>}
        {matches.map(({store,url,price})=><a key={store} href={url} target="_blank" rel="noopener noreferrer">
          {store} <strong>{money.format(price)}</strong> <ExternalLink size={14}/>
        </a>)}
        {!!matches.length && <small>Search results can change. Check shipping, warranty and final checkout price.</small>}
        {[[guide.specs,'Specifications'],[guide.pros,'Pros'],[guide.cons,'Cons']].map(([items,label])=>
          items.length>0 && <section key={label}><h4>{label}</h4><ul>{items.map((s,i)=><li key={i}>{s}</li>)}</ul></section>)}
        {guide.alternatives.length>0 && <h4>Also consider</h4>}
        {guide.alternatives.map(({name,reason})=><a key={name} href={storeSearches(name,limit)[2].url}
          target="_blank" rel="noopener noreferrer"><span><strong>{name}</strong><br/>{reason}</span><ExternalLink size={15}/></a>)}
      </>}
      {!!visualMatches.length && <section className="buy-lens-matches">
        <h4>Google Lens visual matches</h4>
        {visualMatches.map((item)=><a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className="buy-lens-card">
          {item.thumbnail && <img src={item.thumbnail} alt="" className="buy-lens-thumb" loading="lazy"/>}
          <span className="buy-lens-meta">
            <strong>{item.title}</strong>
            <small>{item.store}{item.inStock===false?' · Out of stock':item.inStock===true?' · In stock':''}</small>
          </span>
          <span className="buy-lens-price">
            {item.isInr && item.price ? <strong>{money.format(item.price)}</strong> : item.formattedPrice ? <strong>{item.formattedPrice}</strong> : null}
            <ExternalLink size={14}/>
          </span>
        </a>)}
      </section>}
      {!!guide.sources.length && <details><summary>Research sources</summary>
        {guide.sources.map(({title,url})=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{title}<ExternalLink size={14}/></a>)}
      </details>}
    </div>}
    <CompareQuotes key={model} budget={limit}/>
  </div>
  {valid && <>
    {limit && <p className="buy-search-note">Store searches for {name} up to {money.format(limit)}. Check the final price on each site.</p>}
    <Stores links={stores}/>
  </>}
  </>;
}
