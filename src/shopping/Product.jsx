import {Bookmark,ExternalLink,Columns2,ThumbsDown} from 'lucide-react';
import {Motion} from '../components/Motion.jsx';

function Sources({facts}) {
  return facts.map(({name,value,url},i)=><a className="shop-source" key={i} href={url} target="_blank" rel="noopener noreferrer">
    <b>{name}</b><span>{value} <ExternalLink size={12}/></span></a>);
}

export default function Product({product:p,format,save,saved,select,selected,reject,partial}){
  const images=[...new Set(p.offers.flatMap(o=>o.images))].slice(0,5);
  return <Motion as="article" className="shop-glass shop-product">
    <div className="shop-row"><small>{partial?'Evaluating':p.badges.join(' · ')||'Also worth considering'}</small>
      <button aria-label={'Save '+p.model} aria-pressed={saved} onClick={save}><Bookmark size={17} fill={saved?'currentColor':'none'}/></button>
    </div>
    {!!images.length&&<div className="shop-images">{images.map(src=><img alt={p.model} key={src} src={src} loading="lazy" decoding="async" referrerPolicy="no-referrer"/>)}</div>}
    <div className="shop-row"><h2>{p.model}</h2><div className="shop-score" style={{'--score':p.score+'%'}}><b>{p.score}</b><small>Match</small></div></div>
    <strong className="shop-price">{format(p.price)}</strong> <small>· {p.offers[0].store}</small>
    <p>{p.why}</p>
    <details><summary>Why this score?</summary>
      <small>Weighted fit for your filters, not confidence. Missing evidence earns no bonus. AI interprets the source-backed advantages.</small>
      {p.parts.map(c=><div className="shop-factor" key={c.name}><b>{c.name}</b> {+c.points.toFixed(1)} / {c.weight}<small>{c.reason}</small></div>)}
    </details>
    <details><summary>Specs and sources</summary><Sources facts={p.specs}/></details>
    <details><summary>Buying verdict</summary>
      {[['Strength',p.benefit],['Who should skip it',p.avoid],['Trade-off',p.tradeoff],['Value',p.worth]].map(([k,v])=>
        <p key={k}><b>{k}</b> · {v}</p>)}
    </details>
    <details><summary>Review themes · opinions</summary>
      {p.reviews.length?<Sources facts={p.reviews}/>:<p>No attributable review excerpts found.</p>}
    </details>
    <details open><summary>Seller offers · {p.offers.length}</summary>
      {p.offers.map(o=><div className="shop-offer" key={o.store}>
        <div className="shop-row"><strong>{o.store}</strong><b>{format(o.price)}</b></div>
        <small>{o.details.join(' · ')||'Stock, shipping and terms unconfirmed'}</small>
        <small>Checked {new Date(o.checked).toLocaleString()}</small>
        <a target="_blank" rel="noopener noreferrer" href={o.url}>{o.direct?'Buy now':'Check cited listing'} <ExternalLink size={14}/></a>
      </div>)}
      <small>Confirm variant, final total and stock with the seller.</small>
    </details>
    <div className="shop-row">
      <button aria-pressed={selected} onClick={select}><Columns2 size={15}/>{selected?'Selected':'Add to Compare'}</button>
      <button onClick={reject} aria-label={'Hide '+p.model}><ThumbsDown size={16}/> Hide</button>
    </div>
  </Motion>;
}
