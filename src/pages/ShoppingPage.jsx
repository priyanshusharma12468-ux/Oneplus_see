import {takeEditor} from '../services/guestAccess.js';
import {Selection} from '../components/Selection.jsx';
import {loadLocalScans} from '../utils/localScans.js';
import {Hint} from '../guide/Offer.jsx';
import {dismiss} from '../personal/activity.js';
import {useActivity,useResume} from '../personal/useActivity.js';
import {url as safeUrl} from '../../shared/interfaces.js';
import {fields,rank,refine,localRequest,budgetFrom} from '../../shared/shopping.js';
import {useEffect,useEffectEvent,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowLeft,Bookmark,MessageCircle,Send,ShoppingBag,X} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {currentOwner} from '../utils/identity.js';
import {readMind} from '../services/intelligence.js';
import {useNotifications} from '../hooks/useNotifications.js';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {Presence} from '../components/Motion.jsx';
import {blank,markets,retailerLinks,research,loadShelf,storeShelf,shoppingMemory,recordChoice,forgetShopping,track} from '../shopping/service.js';
import Filters from '../shopping/Filters.jsx';
import Product from '../shopping/Product.jsx';
import '../styles/shopping.css';

const timestamp=()=>Date.now();
const empty={main:[],stretch:[],reasons:[]};
function money(region,price){
  return new Intl.NumberFormat(region==='IN'?'en-IN':region==='DE'?'de-DE':'en',{style:'currency',currency:markets[region]}).format(price);
}
export default function ShoppingPage(){
  useAuth();
  return <Session key={currentOwner()} owner={currentOwner()}/>;
}

let returnState;
function rememberReturn(snapshot){returnState=snapshot}
function Session({owner}){
  const navigate=useNavigate();
  const location=useLocation();
  const [prior]=useState(()=>returnState?.owner===owner&&returnState.key===location.key&&returnState.until>timestamp()?returnState:null);
  useEffect(()=>{returnState=null},[]);
  const resumeRow=useResume('shopping');
  const restored=prior?null:resumeRow?.data;
  const seed=restored?.filters||prior?.r||(location.state?.owner===owner?location.state.filters:null);
  const {notify}=useNotifications();
  const [original]=useState(()=>location.state?.owner===owner&&location.state?.scanId?loadLocalScans().find(s=>s.id===location.state.scanId):null);
  const [shelf,setShelf]=useState(loadShelf);
  const [r,setR]=useState(()=>({...blank,...seed,specs:fields(seed?.category||'',seed?.specs)}));
  const [query,setQuery]=useState(prior?.query||restored?.query||'');
  const [snapshot]=useState(()=>{
    if(!prior&&location.state?.owner===owner&&location.state?.libraryReport)return location.state.libraryReport;
    if(!restored)return null;
    const saved=shelf.saved.find(s=>s.at===restored.reportAt);
    if(saved)return saved;
    const main=shelf.watch.filter(item=>item.region===r.region&&restored.selected.includes(item.product.key)).map(item=>item.product);
    return main.length?{report:{main}}:null;
  });
  const [reportAt,setReportAt]=useState(prior?.reportAt||snapshot?.at);
  const [report,setReport]=useState(snapshot?{...empty,...snapshot.report,notice:'Saved prices · refresh to check current offers.'}:prior?.report||empty);
  const [status,setStatus]=useState('');
  const [taskType,setTaskType]=useState('');
  const [searched,setSearched]=useState(Boolean(prior||snapshot));
  const [error,setError]=useState('');
  const [panel,setPanel]=useState(prior?'Search':restored?.panel||(location.search==='?saved=1'?'Watchlist':'Search'));
  const [limit,setLimit]=useState(prior?.limit||3);
  const [chat,setChat]=useState(restored?.chat||false);
  const [log,setLog]=useState(prior?.log||[]);
  const [question,setQuestion]=useState(restored?.question||'');
  const [selected,setSelected]=useState(()=>prior?.selected||restored?.selected.filter(key=>[...report.main,...report.stretch].some(p=>p.key===key))||[]);
  const [hidden,setHidden]=useState(prior?.hidden||[]);
  const [collection,setCollection]=useState(restored?.collection||'');
  const hasWork=Boolean(query||question||panel!=='Search'||Object.entries(blank).some(([k,v])=>Array.isArray(v)?r[k]?.length:r[k]!==v));
  const hadWork=useRef(Boolean(restored));
  useEffect(()=>{
    if(!hasWork&&hadWork.current&&owner===currentOwner())dismiss('shopping:current');
    hadWork.current=hasWork;
  },[hasWork,owner]);
  useActivity('shopping',hasWork?{
    kind:'shopping',filters:r,query,question,panel,collection,selected,reportAt,chat
  }:null,r.category||'Shopping '+panel,'.shopping-scroll',prior?null:resumeRow);
  const [feedback,setFeedback]=useState(false);
  const request=useRef(null);
  const results=useRef(null);
  const conversation=useRef(null);
  const cache=useRef(null);
  const [mind]=useState(readMind);
  const enabled=mind.enabled&&shelf.enabled;
  const format=n=>money(r.region,n);
  const products=[...report.main,...report.stretch];
  const watchKey=p=>r.region+':'+p.key;
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{if(chat)conversation.current?.scrollTo(0,conversation.current.scrollHeight)},[chat,log]);
  function update(next){
    if(owner!==currentOwner())return;
    setShelf(next);
    try{storeShelf(next,owner)}catch{setError('Device storage full. Changes are only available until you leave.')}
  }
  function reset(filters){
    setReportAt(undefined);setLimit(3);setSearched(false);setR({...blank,...filters});setReport(empty);setSelected([]);setError('');setHidden([]);setFeedback(false);
  }
  function open(filters){
    reset(filters);setPanel('Search');setChat(false);setLog([]);setQuery('');
  }
  function consent(on){
    if(!on)forgetShopping();
    update({...shelf,enabled:on,...(!on&&{history:[],rejected:[]})});
    cache.current=null;
  }
  function toggleSaved(p,flag='bookmark'){
    const key=watchKey(p);
    const row=shelf.watch.find(item=>item.key===key);
    if(!row&&shelf.watch.length>=30){setError('Remove a saved product to make room.');return}
    const item=row?{...row,bookmark:row.bookmark??true}:{key,product:p,region:r.region,collection:'Favorites',target:'',filters:r,
      prices:[{price:p.price,at:p.offers[0].checked}]};
    item[flag]=!item[flag];
    const rest=shelf.watch.filter(item=>item.key!==key);
    update({...shelf,watch:item.liked||item.bookmark?[item,...rest]:rest});
  }
  function saveReport(){
    const snapshot={filters:r,at:timestamp(),report:{main:report.main.filter(p=>!hidden.includes(p.key)),stretch:report.stretch.filter(p=>!hidden.includes(p.key)),reasons:[],summary:hidden.length?'':report.summary}};
    if(shelf.saved.some(item=>JSON.stringify([item.filters,item.report])===JSON.stringify([snapshot.filters,snapshot.report]))){setError('This research is already saved.');return}
    if(shelf.saved.length>=10){setError('Remove a saved report before saving another.');return}
    update({...shelf,saved:[snapshot,...shelf.saved]});setReportAt(snapshot.at);
    setCollection('');setPanel('Watchlist');
  }
  function reopen(filters,data,at){
    open(filters);
    if(typeof at==="number")setReportAt(at);
    setSearched(true);
    setReport({...empty,...data,notice:'Saved prices from '+new Date(at).toLocaleString()+'. Refresh to check current offers.'});
  }
  function reorder(priority){
    const next={...r,priority};
    setR(next);
    setReport({...report,...rank(products,next),summary:'',notice:report.notice||'Reordered locally using the existing evidence.'});
  }
  function editWatch(key,patch){
    update({...shelf,watch:shelf.watch.map(row=>row.key===key?{...row,...patch}:row)});
  }
  function finish(data,filters){
    const {watch,alerts}=track(shelf.watch,[...data.main,...data.stretch],filters.region);
    if(alerts.length&&shelf.alerts)notify({title:'Price dropped',message:alerts.join(', '),type:'success'});
    const next={...shelf,watch};
    if(enabled&&readMind().enabled){
      next.history=[{...filters,at:timestamp()},...shelf.history.filter(h=>h.category!==filters.category)].slice(0,10);
      recordChoice('Shopping · '+filters.category,[filters.category,filters.region,filters.min,filters.max,filters.priority,filters.purpose,
        ...filters.brands,...filters.retailers,...filters.must,...filters.specs.map(s=>s.value)].filter(Boolean).join(' · '));
      setFeedback(mind.surveys&&next.history.length%3===1&&data.main.length>0&&timestamp()-(shelf.asked||0)>86400000);
      if(mind.surveys&&next.history.length%3===1&&data.main.length>0)next.asked=timestamp();
    }
    update(next);
  }

  async function run(task='research',message='',filters=r,refresh=false,file=null){
    if(request.current)return;
    const search=task==='research';
    const cap=budgetFrom(search?filters.category:message,filters.region);
    if(cap.error){setError(cap.error);return}
    if(cap.max)filters={...filters,max:Math.min(cap.max,filters.max||Infinity)};
    if(filters.min&&filters.max&&filters.min>filters.max){setError('Maximum must be at least the minimum.');return}
    if(task==='ask'&&products.length){
      const priority=/^(?:prioriti[sz]e|prefer|focus on) (battery|value|performance|durability|reviews)\b/i.exec(message.trim())?.[1];
      const narrowed=refine(message,r,products.filter(p=>!hidden.includes(p.key)));
      if(narrowed){
        reset(narrowed.next);
        setSearched(true);setChat(false);setQuestion('');
        setReport({...empty,main:narrowed.main,stretch:narrowed.stretch,notice:'Filtered your existing shortlist. Search again to check more stores.'});
        setLog(old=>[...old,message,'Filtered existing results.'].slice(-12));
        return;
      }
      if(priority){reorder(priority[0].toUpperCase()+priority.slice(1).toLowerCase());setChat(false);setQuestion('');return}
    }
    const ctrl=new AbortController();
    const key=JSON.stringify([filters,shelf.rejected,enabled]);
    setError('');setPanel('Search');
    if(task==='parse')results.current?.parentElement?.scrollTo(0,0);
    if(search){
      reset(filters);setSearched(true);setChat(false);
      requestAnimationFrame(()=>results.current?.scrollIntoView({block:'start'}));
      if(refresh)cache.current=null;
      if(!refresh&&cache.current?.key===key&&timestamp()-cache.current.at<60000){
        setReport({...cache.current.data,notice:'Recent search · refresh prices for a new check.'});return;
      }
    }
    request.current=ctrl;
    setTaskType(task);setStatus('Connecting to research');
    let data=empty;
    try{
      const context=task==='ask'?products.filter(p=>!hidden.includes(p.key)).slice(0,10).map(p=>({
        model:p.model,price:p.price,specs:p.specs.map(f=>(f.name+' '+f.value).slice(0,180)),why:p.why
      })):[];
      const payload={task,message,filters,context,preferences:shoppingMemory(shelf),
        rejected:enabled?shelf.rejected:[],history:task==='ask'?log.slice(-6):[]};
      await research(payload,ctrl.signal,part=>{
        if(ctrl.signal.aborted)return;
        if(part.stage){setStatus(part.stage);return}
        if(typeof part.answer==='string'){
          setLog(old=>[...old,message,part.answer].slice(-12));
          setQuestion('');
          if(part.filters){
            reset(part.filters);setQuery('');setChat(false);
            setReport({...empty,notice:part.answer+' Review the filters before searching.'});
            requestAnimationFrame(()=>results.current?.parentElement?.scrollTo(0,0));
          }
          if(!part.filters&&task==='parse')setError(part.answer||'Add a clearer label or product name.');
          return;
        }
        data={...data,...part};
        setReport(data);
      },file);
      if(search&&owner===currentOwner()&&!ctrl.signal.aborted){
        if(data.incomplete){cache.current=null;return;}
        if(data.main.length||data.stretch.length)cache.current={key,at:timestamp(),data};
        finish(data,filters);
      }
    }catch(e){
      if(task==='parse'&&!file&&!ctrl.signal.aborted&&!message.startsWith('Suggest suitable')){
        const fallback=localRequest(message,filters);
        if(fallback.error){setError(fallback.error);return}
        reset({...fallback,notes:[fallback.notes,message].filter(Boolean).join(' ').slice(0,600)});setQuery('');
        setReport({...empty,notice:'AI filters unavailable. Review these locally extracted requirements before searching.'});
        return;
      }
      if(!ctrl.signal.aborted)setError(e instanceof TypeError?'Live search unavailable. Check your connection and retry.':e.name==='TimeoutError'?'The price check timed out. Try again or search a store directly.':e.message||'Could not complete research.');
    }finally{
      if(request.current===ctrl){request.current=null;setStatus('')}
    }
  }
  const resumeResearch=useEffectEvent(()=>{
    const body=takeEditor('/api/smart-buy/research');
    if(!body)return;
    const file=body instanceof FormData?body.get('image'):null;
    const payload=JSON.parse(file?body.get('payload'):body);
    setR(payload.filters);
    setChat(payload.task==='ask');
    run(payload.task,payload.message,payload.filters,false,file);
  });
  useEffect(()=>{
    const timer=setTimeout(()=>resumeResearch(),0);
    return ()=>clearTimeout(timer);
  },[]);
  useEffect(()=>{
    if(!prior)return;
    const host=document.querySelector('.shopping-scroll');
    host?.querySelectorAll('details').forEach((el,i)=>{el.open=prior.expanded.includes(i)});
    host?.querySelectorAll('.shop-rail').forEach((el,i)=>{el.scrollLeft=prior.offsets[i]||0});
    host?.scrollTo(0,prior.scroll||0);
  },[prior]);
  function compare(){
    const [a,b]=pair.map(key=>products.find(p=>p.key===key));
    if(a&&b){
      const host=document.querySelector('.shopping-scroll');
      const offsets=Array.from(host?.querySelectorAll('.shop-rail')||[],el=>el.scrollLeft);
      const expanded=Array.from(host?.querySelectorAll('details')||[]).flatMap((el,i)=>el.open?[i]:[]);
      rememberReturn({owner,key:location.key,r,report,log,hidden,query,limit,selected,reportAt,
        offsets,expanded,scroll:host?.scrollTop,until:timestamp()+300000});
      navigate('/compare',{state:{owner,products:[a,b],region:r.region}});
    }
  }
  function card(p){
    if(hidden.includes(p.key))return null;
    return <Product key={p.key} product={p} format={format} partial={report.partial}
      max={r.max} disabled={!!status} liked={shelf.watch.some(i=>i.key===watchKey(p)&&i.liked)} like={()=>toggleSaved(p,'liked')}
      saved={shelf.watch.some(i=>i.key===watchKey(p)&&i.bookmark!==false)} save={()=>toggleSaved(p)}
      selected={selected.includes(p.key)} select={()=>setSelected(old=>old.includes(p.key)?old.filter(k=>k!==p.key):[...old.slice(-1),p.key])}
      reject={()=>{
        setHidden([...hidden,p.key]);setSelected(selected.filter(k=>k!==p.key));cache.current=null;
        if(enabled)update({...shelf,rejected:[p.model,...shelf.rejected].slice(0,24)});
      }}/>;
  }
  const visible=products.filter(p=>!hidden.includes(p.key));
  const pair=selected.filter(k=>visible.some(p=>p.key===k));
  return <div className="osee-app-stage"><main className="osee-app-frame shopping">
    <header className="shop-row">
      <button aria-label="Back" onClick={()=>location.key==='default'?navigate('/'):navigate(-1)}><ArrowLeft size={19}/></button>
      <h1><ShoppingBag className="feature-icon" data-tone="green"/>Smart Buying</h1>
      <button aria-label="Watchlist" onClick={()=>setPanel('Watchlist')} disabled={!!status}><Bookmark size={17}/>{shelf.watch.length}</button>
    </header>
    <nav>{['Search','Watchlist','History'].map(v=><button key={v} aria-pressed={panel===v} disabled={!!status} onClick={()=>setPanel(v)}>{v}</button>)}</nav>
    <div className="shopping-scroll" key={panel}>
      {!status&&panel==='Search'&&!searched&&<Hint id="budget">Set a maximum budget before researching. <Link to="/guide/buy/buy">Try a sample</Link></Hint>}
      {panel==='Search'&&<>
        {error&&!searched&&<p role="alert">{error}</p>}
        {status&&taskType!=='research'&&!chat&&<div className="shop-row" role="status"><LuminousMark size={24} state="thinking"/>{status}<button onClick={()=>request.current?.abort()}>Cancel</button></div>}
        {report.notice&&!searched&&<p role="status">{report.notice}</p>}
        {original&&<div className="shop-glass original-product">{original.imageUrl&&<img src={original.imageUrl} alt="Original scan"/>}<div><small>From your scan / {original.category}</small><strong>{original.title}</strong></div></div>}
        <Filters r={r} change={patch=>reset({...r,...patch})} query={query} setQuery={setQuery}
          busy={!!status} run={()=>query.trim()?run('parse',query):run()} parse={(text,file)=>run('parse',text,r,false,file)}/>
        <div ref={results} className="shop-results" aria-live="polite">
          {status&&taskType==='research'&&<div className="shop-progress shop-glass"><div className="shop-row">
            <LuminousMark size={32} state={status.startsWith('Searching')?'scanning':'thinking'}/><strong>{status}</strong>
            <button onClick={()=>{request.current?.abort();setError('Research canceled. Any early matches are provisional.')}} aria-label="Cancel research"><X size={17}/></button>
          </div>{!products.length&&<div className="shop-skeleton"/>}</div>}
          {error&&searched&&<p role="alert">{error}</p>}
          {!products.length&&report.previews?.length>0&&<section className="shop-glass shop-direct">
            <h2>Seller listings</h2>
            <small>Unranked results. Confirm the exact variant and terms with the store.</small>
            {report.previews.filter(o=>safeUrl.safeParse(o.url).success&&Number.isFinite(o.price)&&o.price>0&&(!r.min||o.price>=r.min)&&(!r.max||o.price<=r.max)).map((o,i)=>
              <a key={i} href={o.url} target="_blank" rel="noopener noreferrer">{o.title} · {o.store} · {format(o.price)} · {new Date(o.checked).toLocaleString()} ↗</a>)}
          </section>}
          {searched&&<section className="shop-glass shop-direct">
            <div className="shop-row"><strong>Search stores</strong>
              {!status&&!report.main.length&&<button onClick={()=>run('research','',r,true)}>Retry live search</button>}
            </div>
            <p>{r.category}{r.max?' · Up to '+format(r.max):''}</p>
            <div>{retailerLinks(r).map(({store,url})=><a href={url} target="_blank" rel="noreferrer" key={store}>{store} ↗</a>)}</div>
            <small>These links open store searches. Confirm the model and final price on the listing.</small>
          </section>}
          {report.notice&&searched&&<p role="status">{report.notice}</p>}
          {report.searchEntry&&<iframe sandbox="allow-popups allow-popups-to-escape-sandbox" title="Google Search suggestions" referrerPolicy="no-referrer" srcDoc={report.searchEntry}/>}
          {!status&&report.main.length>0&&<small>Source checks use retailer records and Google citations. AI advice can be wrong. Confirm prices before purchase.</small>}
          {report.summary&&<div className="shop-glass shop-summary"><b>Budget insight</b><p>{report.summary}</p></div>}
          {!!report.main.length&&<><div className="shop-row"><h2>{report.partial?'Early matches':'Your shortlist'}</h2>
            {!status&&<button onClick={()=>run('research','',r,true)}>Refresh prices</button>}</div>
            {!status&&<div className="shop-row"><div className="choice-field">Rank locally<Selection label={'Rank locally'} value={r.priority} onChange={nextValue=>reorder(nextValue)}
              options={['Balanced','Value','Performance','Battery','Durability','Reviews']}/></div><button disabled={!visible.length} onClick={saveReport}>Save research</button></div>}
            <div className="shop-rail">{report.main.filter(p=>!hidden.includes(p.key)).slice(0,limit).map(card)}</div>
            {report.main.filter(p=>!hidden.includes(p.key)).length>limit&&<button onClick={()=>setLimit(limit+3)}>More matches</button>}</>}
          {!report.main.length&&!!report.reasons.length&&<div className="shop-glass shop-summary"><h2>No confirmed match</h2>
            {report.reasons.map(line=><p key={line}>{line}</p>)}<small>Try removing one nonessential filter or changing stores. Your price limit stays in place.</small></div>}
          {r.flexible&&!!report.stretch.length&&<details className="shop-extra"><summary>Over budget · optional</summary><div className="shop-rail">{report.stretch.map(card)}</div></details>}
          {!!hidden.length&&<button onClick={()=>{setHidden([]);update({...shelf,rejected:shelf.rejected.filter(m=>!products.some(p=>p.model===m))})}}>Restore hidden matches</button>}
          {feedback&&<div className="shop-glass shop-summary">For your next search, prioritize
            {['Value','Performance'].map(v=><button key={v} onClick={()=>{recordChoice('Shopping priority',v);setFeedback(false)}}>{v}</button>)}
            <button onClick={()=>setFeedback(false)}>Skip</button></div>}
        </div>
      </>}
      {panel==='Watchlist'&&<>
        {error&&<p role="alert">{error}</p>}
        {shelf.saved.length>0&&<h2>Saved research</h2>}
        {shelf.saved.map(({filters,report:data,at})=><div className="shop-row" key={at}>
          <button onClick={()=>reopen(filters,data,at)}>{filters.category} · {new Date(at).toLocaleDateString()}</button>
          <button aria-label="Remove saved research" onClick={()=>update({...shelf,saved:shelf.saved.filter(s=>s.at!==at)})}><X size={15}/></button>
        </div>)}
        <h2>Saved products</h2>
        <label className="shop-check"><input type="checkbox" checked={shelf.alerts} onChange={e=>update({...shelf,alerts:e.target.checked})}/>Notify me of drops when I recheck</label>
        <small>Prices are recorded only on successful searches. No background checks. Targets apply to the same variant in the same market.</small>
        {!shelf.watch.length?<p>Bookmark a recommendation to track it here.</p>:<Selection label="Filter collection" value={collection} onChange={nextValue=>setCollection(nextValue)}
          options={[{value:'',label:'All collections'},...[...new Set(shelf.watch.map(row=>row.collection))].filter(Boolean)]}/>}
        {shelf.watch.filter(row=>!collection||row.collection===collection).map(({key,product:p,collection:name,target,region,prices,filters,liked})=>
          <article key={key} className="shop-glass shop-form"><div className="shop-row"><h2>{p.model}</h2>
            <button aria-label="Remove from saved and liked" onClick={()=>{setCollection('');update({...shelf,watch:shelf.watch.filter(i=>i.key!==key)})}}><X size={16}/></button></div>
            <button onClick={()=>reopen(filters,{main:filters.max&&p.price>filters.max?[]:[p],stretch:filters.max&&p.price>filters.max?[p]:[]},prices.at(-1).at)}>{liked?'♥ Liked · ':''}View saved product</button>
            <strong>{money(region,p.price)} {Number(target)>=p.price?'· Target reached':''}</strong>
            <div className="shop-grid"><label>Collection<input value={name} maxLength={40} onChange={e=>{setCollection('');editWatch(key,{collection:e.target.value})}}/></label>
              <label>Target · {markets[region]}<input type="number" min="1" value={target} onChange={e=>editWatch(key,{target:e.target.value})}/></label></div>
            <details><summary>Price checks · {prices.length}</summary>
              {prices.map(d=><p key={d.at}>{new Date(d.at).toLocaleString()} · {money(region,d.price)}</p>)}</details>
            <button className="shop-primary" onClick={()=>run('research','',{...filters,category:p.model},true)}>Recheck this variant</button>
            <button onClick={()=>open(filters)}>Reopen requirements</button>
          </article>)}
      </>}
      {panel==='History'&&<>
        <h2>Shopping memory</h2>
        {mind.enabled?<label className="shop-check"><input type="checkbox" checked={enabled} onChange={e=>consent(e.target.checked)}/>Personalize future searches</label>:
          <Link to="/profile/intelligence">Enable memory in Intelligence Center first →</Link>}
        <p>With permission, filters from the past seven days, saved choices and feedback help tailor research. Turning this off clears shopping history and feedback. Explicit bookmarks stay on this device.</p>
        {shelf.history.map((f,i)=><button key={i} className="shop-glass shop-row" onClick={()=>{const filters={...f};delete filters.at;open(filters)}}>{f.category}<small>{f.max?money(f.region,f.max):f.region} · Reopen</small></button>)}
        <button onClick={()=>{forgetShopping();dismiss('shopping:current');update({...shelf,history:[],rejected:[]});setLog([]);setQuestion('');setQuery('');reset(blank);cache.current=null}}>Delete history and feedback</button>
      </>}
    </div>
    {panel==='Search'&&pair.length>0&&<Presence show={true} className="shop-pair">
      {pair.map(key=>{
        const p=visible.find(item=>item.key===key);
        const image=p.offers.flatMap(o=>o.images||[]).find(src=>safeUrl.safeParse(src).success&&/^encrypted-tbn\d+\.gstatic\.com$/.test(new URL(src).hostname));
        return <button key={key} aria-label={'Remove '+p.model+' from comparison'} onClick={()=>setSelected(pair.filter(k=>k!==key))}>
          {image&&<img src={image} width="32" height="32" alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true}}/>}
          <span>{p.model}</span><X size={16}/>
        </button>
      })}
    </Presence>}
    {panel==='Search'&&<div className="shop-actions">
      {pair.length>0&&<button disabled={pair.length!==2||!!status} onClick={compare}>Compare {pair.length}/2</button>}
      <button className="shop-primary" onClick={()=>setChat(!chat)}><MessageCircle size={17}/>Ask Luminous</button>
    </div>}
    <Presence show={chat&&panel==='Search'} className="shop-chat shop-glass">
      {()=><><div className="shop-row"><strong>Shopping assistant</strong><button aria-label="Close assistant" onClick={()=>setChat(false)}><X size={16}/></button></div>
        <div ref={conversation}>{!log.length&&<p>Ask about a trade-off or refine your filters.</p>}{log.map((v,i)=><p key={i}>{v}</p>)}
          {status&&<button onClick={()=>request.current?.abort()}>{status} · Cancel</button>}{error&&<p role="alert">{error}</p>}</div>
        <form onSubmit={e=>{e.preventDefault();run('ask',question)}}><input placeholder="Which one will last longer?" aria-label="Shopping follow-up" maxLength={1200} value={question} onChange={e=>setQuestion(e.target.value)}/>
          <button disabled={!question.trim()||!!status} aria-label="Send"><Send size={18}/></button></form></>}
    </Presence>
  </main></div>;
}
