import {Selection} from '../components/Selection.jsx';
import {budgetFrom} from '../../shared/shopping.js';
import {useState} from 'react';
import {Plus, X, SlidersHorizontal, Sparkles, Search} from 'lucide-react';
import {markets,fields} from './service.js';

function Chips({label,values,onChange}) {
  const [draft,set]=useState('');
  function commit(){
    const next=draft.split(/[,;\n]/).map(v=>v.trim()).filter(Boolean);
    if(next.length)onChange([...new Set([...values,...next])].slice(0,12));
    set('');
  }
  return <div className="shop-chips">
    <label>{label}<input value={draft} maxLength={180} disabled={values.length>=12} placeholder="Type and press Enter"
      onChange={e=>set(e.target.value)} onBlur={commit}
      onKeyDown={e=>{if(e.key==='Enter'||e.key===','){e.preventDefault();commit()}}}/></label>
    {values.map((v,i)=><button key={v+i} type="button" onClick={()=>onChange(values.filter((_,n)=>i!==n))} aria-label={'Remove '+v}>{v}<X size={12}/></button>)}
  </div>;
}

export default function Filters({r,change,parse,run,busy,query,setQuery}){
  const lists={without:'Exclude features',must:'Must have · exact terms',optional:'Nice to have',brands:'Preferred brands',exclude:'Exclude brands',retailers:'Preferred stores'};
  const text=(key,label,placeholder)=><label>{label}<input value={r[key]} maxLength={180} placeholder={placeholder} onChange={e=>change({[key]:e.target.value})}/></label>;
  const number=(key,label)=><label>{label}<input type="number" inputMode="decimal" min="1" max={key==='years'?50:1e9}
    onPaste={e=>{
      if(key==='years')return;
      const raw=e.clipboardData.getData('text').trim();
      const parsed=budgetFrom('max '+raw,r.region);
      e.preventDefault();
      if(parsed.max&&parsed.phrase==='max '+raw){
        e.target.setCustomValidity('');
        change({[key]:parsed.max});
      }else{
        e.target.setCustomValidity(parsed.error||'Enter a valid amount in the selected currency.');
        e.target.reportValidity();
      }
    }} onInput={e=>e.target.setCustomValidity('')} step={key==='years'?1:.01} value={r[key]??''} placeholder="Any" onChange={e=>change({[key]:e.target.value===''?null:Number(e.target.value)})}/></label>;
  const chips=key=><Chips key={key} label={lists[key]} values={r[key]} onChange={v=>change({[key]:v})}/>;
  const ceiling=Math.min(1e9,Math.max(r.region==='IN'?200000:3000,r.max||0,(r.min||0)*2));
  const updateSpec=(i,data)=>change({specs:r.specs.map((s,n)=>n===i?{...s,...data}:s)});
  return <form className="shop-glass shop-form" onSubmit={e=>{e.preventDefault();run()}}>
    <fieldset disabled={busy}>
      <div className="shop-row">
        <strong>Product information</strong>
        <Selection label="Shopping market" value={r.region} onChange={nextValue=>change({region:nextValue,min:null,max:null})} variant={'search'}
          options={Object.entries(markets).map(([value,currency])=>({value,label:value+' · '+currency}))}/>
      </div>
      <textarea value={query} onChange={e=>setQuery(e.target.value)} maxLength={1200} rows={3} aria-label="Describe your shopping needs"
        placeholder="A laptop for programming under ₹1 lakh with OLED and at least 16 GB RAM…"/>
      <button type="button" className="shop-ai" disabled={!query.trim()} onClick={e=>{if(e.currentTarget.form.reportValidity())parse(query)}}><Sparkles size={16}/>Turn request into filters</button>
      <label className="shop-photo">Identify from a photo
        <input type="file" accept="image/*" onChange={e=>{
          const file=e.target.files?.[0];e.target.value='';
          if(file&&e.currentTarget.form.reportValidity())parse(query.trim()||'Identify the product from this photo',file);
        }}/>
        <small>Send a clear product label to Gemini. Review the model before searching.</small>
      </label>

      <label>Product or category<input value={r.category} maxLength={180} placeholder="Try any product"
        onChange={e=>change({category:e.target.value,specs:fields(e.target.value,fields(r.category)[0]?.name===fields(e.target.value)[0]?.name?r.specs:[])})}/></label>
      <div className="shop-divider">Budget and price</div>
      <div className="shop-grid">{number('min','Minimum · '+markets[r.region])}{number('max','Maximum · '+markets[r.region])}</div>
      {r.max!=null&&<output>Maximum {new Intl.NumberFormat(undefined,{style:'currency',currency:markets[r.region]}).format(r.max)}</output>}
      {r.min&&r.max&&r.min>r.max?<small role="alert">Maximum must be at least the minimum.</small>:null}
      <input type="range" aria-label="Adjust maximum budget" min={r.min||1} step="0.01" max={ceiling} value={r.max||ceiling}
        onChange={e=>change({max:Number(e.target.value)})}/>
      <label className="shop-check"><input type="checkbox" checked={r.flexible} onChange={e=>change({flexible:e.target.checked})}/>Show over-budget options separately</label>
      <div className="shop-divider">Your preferences</div>
      {text('purpose','Primary use','Work, travel, daily use…')}
      {chips('must')}
      <details>
        <summary><SlidersHorizontal size={15}/>Specifications · {r.specs.filter(s=>s.value).length} required</summary>
        <small>Filled fields are required. Use exact terms such as 16 GB. Leave others blank.</small>
        <div className="shop-grid">{r.specs.map((spec,i)=><label key={i}>{spec.name}
          <input maxLength={180} placeholder="Any" value={spec.value} onChange={e=>updateSpec(i,{value:e.target.value})}/></label>)}</div>
        <button type="button" disabled={!r.category.trim()} onClick={()=>parse('Suggest suitable specification fields for '+r.category+'. Preserve my requirements.')}><Plus size={15}/>Suggest filters for this category</button>
      </details>
      <details><summary>Brands, stores and priorities</summary>
        {text('onlyBrand','Required brand','Only this brand')}
        {['brands','exclude','without','optional','retailers'].map(chips)}
        {text('performance','Performance expectations','Speed, comfort, efficiency…')}
        <div className="shop-grid">{number('years','Years of use')}
          <div className="choice-field">Prioritize<Selection label={'Prioritize'} value={r.priority} onChange={nextValue=>change({priority:nextValue})}
            options={['Balanced','Value','Performance','Durability','Reviews','Battery']}/></div></div>
        <label>Other requirements<textarea maxLength={600} value={r.notes} onChange={e=>change({notes:e.target.value})}/></label>
      </details>
      {r.max&&r.min>r.max?<p role="alert">Maximum must be at least the minimum.</p>:null}
      <button className="shop-primary" disabled={(!query.trim()&&!r.category.trim())||Boolean(r.max&&r.min>r.max)}><Search size={17}/>{query.trim()?'Review request':'Research these filters'}</button>
    </fieldset>
  </form>;
}
