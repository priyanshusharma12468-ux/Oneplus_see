import {useEffect,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowLeft,Bookmark,MessageCircle,Send,ShoppingBag,X} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {currentOwner} from '../utils/identity.js';
import {readMind} from '../services/intelligence.js';
import {useNotifications} from '../hooks/useNotifications.js';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {Presence} from '../components/Motion.jsx';
import {blank,markets,retailerLinks,research,comparisonScan,loadShelf,storeShelf,shoppingMemory,recordChoice,forgetShopping,track} from '../shopping/service.js';
import Filters from '../shopping/Filters.jsx';
import Product from '../shopping/Product.jsx';
import '../styles/shopping.css';

const timestamp=()=>Date.now();
const empty={main:[],stretch:[],reasons:[]};
function money(region,price){
  return new Intl.NumberFormat(region==='IN'?'en-IN':'en',{style:'currency',currency:markets[region]}).format(price);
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
  const seed=prior?.r||(location.state?.owner===owner?location.state.filters:null);
  const {notify}=useNotifications();
  const [shelf,setShelf]=useState(loadShelf);
  const [r,setR]=useState(()=>({...blank,...seed}));
  const [query,setQuery]=useState('');
  const [report,setReport]=useState(prior?.report||empty);
  const [status,setStatus]=useState('');
  const [searched,setSearched]=useState(false);
  const [error,setError]=useState('');
  const [panel,setPanel]=useState('Search');
  const [chat,setChat]=useState(false);
  const [log,setLog]=useState(prior?.log||[]);
  const [question,setQuestion]=useState('');
  const [selected,setSelected]=useState([]);
  const [hidden,setHidden]=useState(prior?.hidden||[]);
  const [collection,setCollection]=useState('');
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
    setSearched(false);setR(filters);setReport(empty);setSelected([]);setError('');setHidden([]);setFeedback(false);
  }
  function open(filters){
    reset(filters);setPanel('Search');setChat(false);setLog([]);setQuery('');
  }
  function consent(on){
    if(!on)forgetShopping();
    update({...shelf,enabled:on,...(!on&&{history:[],rejected:[]})});
    cache.current=null;
  }
  function toggleSaved(p){
    const key=watchKey(p);
    const saved=shelf.watch.some(row=>row.key===key);
    if(!saved&&shelf.watch.length>=30){setError('Remove a saved product to make room.');return}
    const item={key,product:p,region:r.region,collection:'Favorites',target:'',filters:r,
      prices:[{price:p.price,at:p.offers[0].checked}]};
    update({...shelf,watch:saved?shelf.watch.filter(row=>row.key!==key):[item,...shelf.watch]});
  }
  function editWatch(key,patch){
    update({...shelf,watch:shelf.watch.map(row=>row.key===key?{...row,...patch}:row)});
  }
  function finish(data,filters){
    const {watch,alerts}=track(shelf.watch,[...data.main,...data.stretch],filters.region);
    if(alerts.length&&shelf.alerts)notify({title:'Price dropped',message:alerts.join(', '),type:'success'});
    const next={...shelf,watch};
    if(enabled&&readMind().enabled){
      next.history=[filters,...shelf.history.filter(h=>JSON.stringify(h)!==JSON.stringify(filters))].slice(0,10);
      recordChoice('Shopping · '+filters.category,[filters.category,filters.region,filters.min,filters.max,filters.priority,
        ...filters.brands,...filters.retailers,...filters.must,...filters.specs.map(s=>s.value)].filter(Boolean).join(' · '));
      setFeedback(mind.surveys&&next.history.length%3===1&&data.main.length>0&&timestamp()-(shelf.asked||0)>86400000);
      if(mind.surveys&&next.history.length%3===1&&data.main.length>0)next.asked=timestamp();
    }
    update(next);
  }

  async function run(task='research',message='',filters=r,refresh=false){
    if(request.current)return;
    const search=task==='research';
    const ctrl=new AbortController();
    const key=JSON.stringify([filters,shelf.rejected]);
    setError('');setPanel('Search');
    if(search){
      reset(filters);setSearched(true);setChat(false);
      requestAnimationFrame(()=>results.current?.scrollIntoView({block:'start'}));
      if(!refresh&&cache.current?.key===key&&timestamp()-cache.current.at<60000){
        setReport(cache.current.data);return;
      }
    }
    request.current=ctrl;
    setStatus('Connecting to research');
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
        if(part.answer){
          setLog(old=>[...old,message,part.answer].slice(-12));
          setQuestion('');
          if(part.filters){
            reset(part.filters);setQuery('');setChat(false);
            setReport({...empty,notice:part.answer+' Review the filters before searching.'});
            requestAnimationFrame(()=>results.current?.parentElement?.scrollTo(0,0));
          }
          return;
        }
        data={...data,...part};
        setReport(data);
      });
      if(search&&owner===currentOwner()&&!ctrl.signal.aborted){
        if(data.incomplete)return;
        if(data.main.length||data.stretch.length)cache.current={key,at:timestamp(),data};
        finish(data,filters);
      }
    }catch(e){
      if(task==='parse'&&!ctrl.signal.aborted&&!filters.category.trim()&&message.trim().length<=180){
        setR({...filters,category:message.trim()});
        setError('Automatic filters unavailable. Check the product and budget below, then search directly.');
        return;
      }
      if(!ctrl.signal.aborted)setError(e.name==='TimeoutError'?'The price check timed out. Try again or search a store directly.':e.message||'Could not complete research.');
    }finally{
      if(request.current===ctrl){request.current=null;setStatus('')}
    }
  }
  function compare(){
    const [a,b]=pair.map(key=>products.find(p=>p.key===key));
    if(a&&b){
      rememberReturn({owner,key:location.key,r,report,log,hidden,until:timestamp()+300000});
      navigate('/results',{state:{owner,scan:comparisonScan(a,b,format)}});
    }
  }
  function card(p){
    if(hidden.includes(p.key))return null;
    return <Product key={p.key} product={p} format={format} partial={report.partial}
      saved={shelf.watch.some(i=>i.key===watchKey(p))} save={()=>toggleSaved(p)}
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
      {panel==='Search'&&<>
        {report.notice&&!searched&&<p role="status">{report.notice}</p>}
        <Filters r={r} change={patch=>reset({...r,...patch})} query={query} setQuery={setQuery}
          busy={!!status} run={()=>run()} parse={text=>run('parse',text)}/>
        <div ref={results} className="shop-results" aria-live="polite">
          {status&&<div className="shop-progress shop-glass"><div className="shop-row">
            <LuminousMark size={32} state={status.startsWith('Searching')?'scanning':'thinking'}/><strong>{status}</strong>
            <button onClick={()=>{request.current?.abort();setError('Research canceled. Any early matches are provisional.')}} aria-label="Cancel research"><X size={17}/></button>
          </div>{!products.length&&<div className="shop-skeleton"/>}</div>}
          {error&&<p role="alert">{error}</p>}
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
            <div className="shop-rail">{report.main.map(card)}</div></>}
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
        <h2>Saved products</h2>
        <label className="shop-check"><input type="checkbox" checked={shelf.alerts} onChange={e=>update({...shelf,alerts:e.target.checked})}/>Notify me of drops when I recheck</label>
        <small>Prices are recorded only on successful searches. No background checks. Targets apply to the same variant in the same market.</small>
        {!shelf.watch.length?<p>Bookmark a recommendation to track it here.</p>:<select aria-label="Filter collection" value={collection} onChange={e=>setCollection(e.target.value)}>
          <option value="">All collections</option>{[...new Set(shelf.watch.map(row=>row.collection))].filter(Boolean).map(c=><option key={c}>{c}</option>)}
        </select>}
        {shelf.watch.filter(row=>!collection||row.collection===collection).map(({key,product:p,collection:name,target,region,prices,filters})=>
          <article key={key} className="shop-glass shop-form"><div className="shop-row"><h2>{p.model}</h2>
            <button aria-label="Remove bookmark" onClick={()=>{setCollection('');update({...shelf,watch:shelf.watch.filter(i=>i.key!==key)})}}><X size={16}/></button></div>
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
        <p>With permission, recent filters, saved choices and feedback help tailor research. Turning this off clears shopping history and feedback. Explicit bookmarks stay on this device.</p>
        {shelf.history.map((f,i)=><button key={i} className="shop-glass shop-row" onClick={()=>open(f)}>{f.category}<small>{f.max?money(f.region,f.max):f.region} · Reopen</small></button>)}
        <button onClick={()=>{forgetShopping();update({...shelf,history:[],rejected:[]});setLog([]);setQuestion('');setQuery('');reset(blank);cache.current=null}}>Delete history and feedback</button>
      </>}
    </div>
    {panel==='Search'&&<div className="shop-actions">
      {pair.length>0&&<button disabled={pair.length!==2||!!status} onClick={compare}>Compare {pair.length}/2</button>}
      <button className="shop-primary" onClick={()=>setChat(!chat)}><MessageCircle size={17}/>Ask Luminous</button>
    </div>}
    <Presence show={chat&&panel==='Search'} className="shop-chat shop-glass">
      {()=><><div className="shop-row"><strong>Shopping assistant</strong><button aria-label="Close assistant" onClick={()=>setChat(false)}><X size={16}/></button></div>
        <div ref={conversation}>{!log.length&&<p>Ask about a trade-off or refine your filters.</p>}{log.map((v,i)=><p key={i}>{v}</p>)}
          {status&&<small>{status}</small>}{error&&<p role="alert">{error}</p>}</div>
        <form onSubmit={e=>{e.preventDefault();run('ask',question)}}><input placeholder="Which one will last longer?" aria-label="Shopping follow-up" maxLength={1200} value={question} onChange={e=>setQuestion(e.target.value)}/>
          <button disabled={!question.trim()||!!status} aria-label="Send"><Send size={18}/></button></form></>}
    </Presence>
  </main></div>;
}
