import {unique} from '../../shared/recommendations.js';
import {createPortal} from 'react-dom';
import {BottomSheet} from '../components/BottomSheet.jsx';
import {useState} from 'react';
import {AdaptiveAnswer} from '../interfaces/AdaptiveAnswer.jsx';
import {url} from '../../shared/interfaces.js';
import {Heart,Bookmark,ExternalLink,Columns2,ThumbsDown} from 'lucide-react';
import {Motion} from '../components/Motion.jsx';

function Sources({facts}) {
  return facts.filter(f=>url.safeParse(f.url).success).map(({name,value,url},i)=><a className="shop-source" key={i} href={url} target="_blank" rel="noopener noreferrer">
    <b>{name}</b><span>{value} <ExternalLink size={12}/></span></a>);
}

export default function Product({demo,product:p,format,save,saved,select,selected,reject,partial,max,liked,like,disabled}){
  const [showOffers,setShowOffers]=useState(false);
  const offers=unique(p.offers).filter(o=>url.safeParse(o.url).success);
  const [failed,setFailed]=useState([]);
  const images=[...new Set(p.offers.flatMap(o=>o.images||[]).filter(src=>url.safeParse(src).success&&/^encrypted-tbn\d+\.gstatic\.com$/.test(new URL(src).hostname)))].filter(src=>!failed.includes(src)).slice(0,5);
  return <Motion as="article" className="shop-glass shop-product">
    <div className="shop-row"><small>{partial?'Evaluating':p.badges.join(' · ')||'Also worth considering'}</small>
      <button disabled={disabled} aria-pressed={liked} aria-label={'Like '+p.model} onClick={like}><Heart size={17} fill={liked?'currentColor':'none'}/></button>
      <button disabled={disabled} aria-label={'Save '+p.model} aria-pressed={saved} onClick={save}><Bookmark size={17} fill={saved?'currentColor':'none'}/></button>
    </div>
    {!!images.length&&<div className="shop-images">{images.map(src=><img alt={p.model} key={src} src={src} loading="lazy" width="320" height="155" onError={()=>setFailed(old=>[...old,src])} decoding="async" referrerPolicy="no-referrer"/>)}</div>}
    <div className="shop-row"><h2>{p.model}</h2>{p.parts.some(part=>part.weight>0)&&Number.isFinite(p.score)&&<div className="shop-score" style={{'--score':p.score+'%'}}><b>{p.score}</b><small>Fit</small></div>}</div>
    <strong className="shop-price">{format(p.price)}</strong> <small>· {p.offers[0].store}</small>
    {demo?<details><summary>Example retailer listing</summary><p>{p.offers[0].store} · {p.model} · {format(p.price)}. Illustrative only. No purchase will be made.</p></details>:<>
    {!images.length&&<small>No confirmed product photo</small>}
    <small>{max?(p.price>max?format(p.price-max)+' above budget':max===p.price?'At budget limit':format(max-p.price)+' under limit'):'Listed price'} · {p.offers[0].direct?'Seller record':'Cited price'}</small>
    <h3>Buying insights</h3><p>{p.why}</p>
    <div className="shop-specs">{p.specs.slice(0,3).map((f,i)=><span key={i}>{f.name} · {f.value}</span>)}</div>
    <small>Trade-off · {p.tradeoff}</small>
    <details><summary>How it matches</summary>
      <small>Weighted fit for your filters, not confidence. Unknown factors are excluded. AI interprets the source-backed advantages.</small>
      {p.parts.map(c=><div className="shop-factor" key={c.name}><b>{c.name}</b> {c.weight?+c.points.toFixed(1)+' / '+c.weight:'—'}<small>{c.reason}</small></div>)}
    </details>
    <details><summary>Specs and sources</summary><Sources facts={p.specs}/></details>
    <details><summary>Buying verdict · AI interpretation</summary>
      <AdaptiveAnswer answer="" question="Compare buying options" output={{version:1,intent:'comparison',depth:'standard',
        blocks:[{kind:'prosCons',title:'Fit for your needs',items:[['Strength',p.benefit],['Who should skip it',p.avoid],['Value',p.worth]].filter(([,v])=>v)}]}}/>
    </details>
    <details><summary>Review themes · opinions</summary>
      {p.reviews.length?<Sources facts={p.reviews}/>:<p>No attributable review excerpts found.</p>}
    </details>
    <button className="shop-primary shop-buy" onClick={()=>setShowOffers(true)}>Where to buy <ExternalLink size={16}/></button>
    {createPortal(<BottomSheet open={showOffers} title="Where to buy" onClose={()=>setShowOffers(false)}>
      <div className="shop-sellers">
      <strong>{p.model}</strong>
      {!offers.length&&<p>No confirmed retailer link for this variant.</p>}
      {offers.map(o=><div className="shop-offer" key={o.store+o.url}>
        <div className="shop-row"><strong>{o.store}</strong><b>{format(o.price)}</b></div>
        <small>{o.details?.join(' · ')||'Stock, shipping and terms unconfirmed'}</small>
        <small>{Number.isFinite(Date.parse(o.checked))?'Checked '+new Date(o.checked).toLocaleString():'Check date unavailable'}</small>
        <a target="_blank" rel="noopener noreferrer" href={o.url}>{o.direct?'View product':'Check cited listing'} <ExternalLink size={14}/></a>
      </div>)}
      <small>Prices exclude unknown delivery and taxes. Confirm the variant, final total and stock with the seller.</small>
      </div>
    </BottomSheet>,document.body)}
    <div className="shop-row">
      <button aria-pressed={selected} onClick={select}><Columns2 size={15}/>{selected?'Selected':'Add to Compare'}</button>
      <button disabled={disabled} onClick={reject} aria-label={'Hide '+p.model}><ThumbsDown size={16}/> Hide</button>
    </div>
  </>}
    {demo&&<p>{p.why}</p>}
  </Motion>;
}
