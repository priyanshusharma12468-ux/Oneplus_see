import {Selection} from '../components/Selection.jsx';
import {useEffect,useMemo,useRef,useState} from 'react';
import {motion,useMotionValue,useReducedMotion,useTransform} from 'framer-motion';
import {Bookmark,Heart,Clock,LayoutGrid,List,ListFilter,Star,Folder,MoreHorizontal,Scan,MessageCircle,ShoppingBag,Languages,Layers,Search,Box,ArrowLeft,Plus,Pin,Trash2,Check,X} from 'lucide-react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {useNotifications} from '../hooks/useNotifications.js';
import {Modal} from '../components/Modal.jsx';
import {Motion} from '../components/Motion.jsx';
import {folderIcons} from '../personal/folderIcons.js';
import FolderSheet from '../components/FolderSheet.jsx';
import {useScans} from '../hooks/useScans.js';
import {useActivity,useResume} from '../personal/useActivity.js';
import {currentOwner} from '../utils/identity.js';
import {loadScanCollections} from '../utils/scanCollections.js';
import {libraryItems} from '../personal/libraryItems.js';
import {folders,storeFolders,matches,expireLabel,readList,saveOrder} from '../personal/catalog.js';
import {chatService} from '../services/chatService.js';
import {animateFlag,useLibraryFlags} from '../hooks/useLibraryFlags.js';
import {updateMind} from '../services/intelligence.js';
import {loadShelf,storeShelf} from '../shopping/service.js';
import {AdaptiveAnswer} from '../interfaces/AdaptiveAnswer.jsx';
import {cached} from '../performance/cache.js';
import '../styles/account.css';
import '../styles/discover.css';

export function HistoryCard({ children, style, onClick, ...props }) {
  const Card = onClick ? motion.button : motion.div;
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const scaleX = useTransform(x, [-20, 0, 20], [1.025, 1, 1.025]);
  const dragged = useRef(false);

  return (
    <Card
      {...props}
      onClick={onClick}
      className={onClick ? 'collection-card' : 'card history-card'}
      style={{ ...style, x, scaleX }}
      drag={reduced ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.09}
      dragMomentum={false}
      dragTransition={{ bounceStiffness: 520, bounceDamping: 29 }}
      onPointerDownCapture={() => { dragged.current = false; }}
      onDragStart={() => { dragged.current = true; }}
      onClickCapture={(event) => {
        // A swipe starting on an action must never open or delete a scan.
        if (dragged.current && event.detail) event.stopPropagation();
      }}
    >
      {children}
    </Card>
  );
}



const tabs={all:'History',saved:'Saved',important:'Starred',folders:'Collections'};
function period(time,now){
 if(!time)return 'Undated';
 const d=new Date(now);d.setHours(0,0,0,0);
 if(time>=d)return 'Today';
 d.setDate(d.getDate()-1);
 if(time>=d)return 'Yesterday';
 d.setDate(d.getDate()-6);
 return time>=d?'Previous seven days':'Older';
}
const glyph={chat:MessageCircle,answer:MessageCircle,tool:Layers,translation:Languages,research:ShoppingBag,product:ShoppingBag,model:Box};
function ContentCard({inFlight,selecting,selected,pick,item:r,open,flag,manage,more,busy,remove,assign,pin,refresh}){
  const hold=useRef(null);
  const consumed=useRef(false);
  function stopHold(){clearTimeout(hold.current?.timer);hold.current=null}
  useEffect(()=>stopHold,[]);
  const selectable=r.kind==='scan';
  function startHold(e){
    consumed.current=false;
    if(!selectable||selecting||busy||!e.isPrimary||e.button!==0)return;
    const {clientX:x,clientY:y}=e;
    hold.current={x,y,timer:setTimeout(()=>{consumed.current=true;pick(r.id)},450)};
  }
  const Icon=glyph[r.kind]||Scan;
  const toggle=(name,Symbol,label)=><button className={'lib-flag flag-'+name} disabled={busy||inFlight?.[name]!==undefined} aria-pressed={inFlight?.[name]??!!r[name]} aria-label={label+' '+r.title}
    onClick={e=>{animateFlag(e.currentTarget,!r[name]);flag(r,name,!r[name])}}>
    <Symbol size={18} fill={(inFlight?.[name]??r[name])?'currentColor':'none'}/></button>;
  return <article className="lib-card" data-picking={selecting||undefined} data-selected={selected||undefined}>
    <div className="lib-row">
      <button className="lib-open" disabled={selecting&&!selectable} aria-pressed={selecting&&selectable?selected:undefined}
        onPointerDown={startHold} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold}
        onPointerMove={e=>{const p=hold.current;if(p&&Math.hypot(p.x-e.clientX,p.y-e.clientY)>10)stopHold()}}
        onContextMenu={e=>{if(selectable)e.preventDefault()}}
        onClick={e=>{if(consumed.current&&e.detail){consumed.current=false;return}if(selecting)pick(r.id);else open(r)}}>
        {selecting&&selectable&&<span className="lib-check" aria-hidden="true">{selected&&<Check size={16}/>}</span>}
        <span className="discovery-cover">{r.image?.startsWith('data:image/')?<img loading="lazy" alt="" src={r.image}/>:<Icon className="feature-icon" data-tone={r.kind==='tool'?'purple':'blue'}/>}</span>
        <span className="discovery-copy"><b>{r.title}</b><small>{r.time?new Date(r.time).toLocaleDateString(undefined,{month:'short',day:'numeric'}):r.type}{r.saved||r.fixed?' · Saved':''}</small>
          <em>{r.kind==='scan'&&r.data.category||r.type}</em>{r.expiry&&<small>{r.expiry}</small>}</span>
      </button>
      {!selecting&&<>
      {toggle('important',Star,'Star')}
      {r.fixed?<Bookmark size={16} aria-label="Saved" fill="currentColor"/>:toggle('saved',Bookmark,'Bookmark')}
      {toggle('liked',Heart,'Like')}
      <button className="lib-flag" aria-expanded={more} aria-label={'Options for '+r.title} onClick={manage}><MoreHorizontal size={18}/></button>
      </>}
    </div>
    {!selecting&&more&&<Motion effect="menu" className="lib-actions">
      <button disabled={busy} onClick={()=>assign(r)}>Change collection</button>
      {r.kind==='tool'&&<button onClick={()=>{saveOrder('luminous.toolPins',r.id,currentOwner());refresh()}}>{pin?'Remove shortcut':'Add to Quick Actions'}</button>}
      {r.kind==='scan'&&<>
        <button onClick={async()=>{const text=[r.title,r.data.summary].join('\n');try{if(navigator.share)await navigator.share({text});else await navigator.clipboard.writeText(text)}catch{/* cancelled */}}}>Share</button>
        <button onClick={()=>remove(r)}>Delete scan</button>
      </>}
    </Motion>}
  </article>
}

export default function LibraryPage(){return <Library key={currentOwner()}/>}
function Library(){
  const [owner]=useState(currentOwner);
  const navigate=useNavigate();
  const [params,setParams]=useSearchParams();
  const tab=params.get('tab')||'all';
  const folder=params.get('folder');
  const primary=tab==='important'?'important':['saved','liked','tools'].includes(tab)?'saved':tab==='folders'?'folders':'all';
  const row=useResume('history');
  const [term,search]=useState(row?.data.query||'');
  const [grid,setGrid]=useState(true);
  const [showFilters,setFilters]=useState(false);
  const [sort,order]=useState('Newest');
  const [filter,select]=useState(params.get('filter')||'All types');
  const [shown,limit]=useState(24);
  const [menu,toggle]=useState('');
  const [sheet,setSheet]=useState(null);
  const [detail,preview]=useState(null);
  const [notice,tell]=useState(null);
  const {notify}=useNotifications();
  const [selection,setSelection]=useState(null);
  function pick(id){
    toggle('');
    tell(null);
    setSelection(previous=>{
      const next=new Set(previous);
      if(next.has(id))next.delete(id);else next.add(id);
      return next;
    });
  }
  const [pending,confirm]=useState(null);
  const [deleting,wait]=useState(false);
  const {pending:updates,write}=useLibraryFlags();
  const busy=deleting||Object.keys(updates).length>0;
  const [version,bump]=useState(0);
  const [patches,patch]=useState({});
  const [chats,setChats]=useState([]);
  const [offline,setOffline]=useState(false);
  const [model,setModel]=useState(false);
  const {scans,loading,error,deleteScan,fetchScans}=useScans();
  const refresh=()=>bump(n=>n+1);
  useActivity('history',{kind:'history',tab,query:term},'Library','.osee-app-scroll',row,!loading);
  useEffect(()=>{
    let live=true;
    const update=()=>chatService.listConversations().then(r=>{if(live&&currentOwner()===owner){setChats(r.conversations||[]);setOffline(false)}}).catch(()=>{if(live)setOffline(true)});
    update();
    cached(['recent-glb'],()=>null).then(blob=>{if(live)setModel(Boolean(blob))}).catch(()=>{});
    const sync=()=>{if(!live||owner!==currentOwner())return;update();fetchScans();patch({});refresh()};
    window.addEventListener('luminous-folder-refresh',refresh);
    window.addEventListener('focus',sync);
    window.addEventListener('storage',sync);
    return ()=>{live=false;window.removeEventListener('luminous-folder-refresh',refresh);window.removeEventListener('focus',sync);window.removeEventListener('storage',sync)};
  },[owner,fetchScans]);
  const state=useMemo(()=>{
    const all=libraryItems(scans,chats);
    if(model)all.push({key:'model:recent',kind:'model',type:'3D model',title:'Latest cached SeeThrough model'});
    return {all,groups:folders(),pins:readList('luminous.toolPins'),stars:readList('luminous.libStars'),likes:readList('luminous.libLikes'),flags:loadScanCollections(),version};
  },[scans,chats,model,version]);
  const {groups,flags}=state;
  const group=groups.find(g=>g.id===folder);
  const [now]=useState(Date.now);
  const items=state.all.map(r=>{
    const data={...r.data,...patches[r.key]};
    const remote=['scan','chat'].includes(r.kind);
    const fixed=['tool','translation','research','model'].includes(r.kind);
    const filed=groups.some(g=>g.items.includes(r.key));
    const saved=remote?(data.flags?.saved??(r.kind==='scan'&&flags.saved.includes(r.id))):r.saved;
    const liked=remote?(data.flags?.liked??(r.kind==='scan'&&flags.liked.includes(r.id))):r.liked??state.likes.includes(r.key);
    const important=remote?(data.flags?.important??(r.kind==='scan'&&flags.important.includes(r.id))):state.stars.includes(r.key);
    const expiry=remote&&!saved&&!liked&&!important&&!filed?expireLabel(data.expiresAt,now):'';
    return {...r,data,liked,saved,important,expiry,filed,fixed};
  });
  const removable=items.filter(r=>r.kind==='scan'&&!r.saved&&!r.liked&&!r.important&&!r.filed);
  const scanCount=n=>n+(n===1?' scan':' scans');
  async function deletePending(){
    if(!pending||busy)return;
    wait(true);
    tell(null);
    toggle('');
    let deleted=0;
    try{
      if(pending.folder){
        storeFolders(groups.filter(g=>g.id!==pending.folder.id),owner);
        refresh();
        notify({title:'Collection deleted',message:'Your bookmarks are still in Saved.',type:'success'});
      }else{
        const targets=pending.batch?items.filter(r=>r.kind==='scan'&&pending.ids.has(r.id))
          :pending.clear?removable.filter(r=>pending.ids.has(r.id)):[pending];
        for(const scan of targets){
          if(owner!==currentOwner())throw Error('Account changed');
          await deleteScan(scan.id);
          deleted++;
        }
        if(pending.batch)setSelection(null);
        if(!deleted){notify({title:'No scans deleted',message:'The selected scans are no longer eligible.'});return}
        notify({title:pending.ids?scanCount(deleted)+' deleted':'Scan deleted',
          message:pending.clear?'Protected scans were kept.':'Removed from your history.',type:'success'});
      }
    }catch{
      notify({type:'error',duration:6500,
        title:deleted?scanCount(deleted)+' deleted':pending.folder?'Couldn’t delete collection':'Couldn’t delete scan',
        message:deleted?'Some scans remain. Please try again.':'Please try again in a moment.'});
    }finally{
      confirm(null);
      wait(false);
    }
  }
  const byKey=new Map(items.map(r=>[r.key,r]));
  const topics=[...new Set(items.filter(r=>r.kind==='scan').map(r=>r.data.category).filter(Boolean))];
  const matchesTab=r=>({saved:r.saved,liked:r.liked,folders:group?.items.includes(r.key),tools:r.kind==='tool',compare:r.type==='Comparison',important:r.important,inside:r.kind==='model',translate:r.type==='Translation',all:true})[tab];
  const results=items.filter(r=>matchesTab(r)&&matches(r,term,groups)&&(filter==='All types'||filter===r.type||filter==='Topic / '+r.data?.category||(filter==='Expiring soon'&&r.expiry)||(filter==='Starred'&&r.important)))
    .sort((a,b)=>sort==='Name'?a.title.localeCompare(b.title):((b.time||0)-(a.time||0))*(sort==='Oldest'?-1:1));
  const visibleScans=results.slice(0,shown).filter(r=>r.kind==='scan');
  const selectedScans=visibleScans.filter(r=>selection?.has(r.id));
  const allPicked=selectedScans.length===visibleScans.length;
  function go(id,folder){
    setSelection(null);
    setParams(folder?{tab:id,folder}:{tab:id},{replace:!folder});limit(24);toggle('');search('');select('All types');tell(null);
  }
  function open(r){
    const d=r.data;
    if(r.kind==='scan')navigate('/results/'+encodeURIComponent(r.id),{state:{owner,scan:d}});
    else if(r.kind==='chat')navigate('/chat/'+encodeURIComponent(r.id));
    else if(r.kind==='tool')navigate('/chat?library=1&savedTool='+encodeURIComponent(r.id));
    else if(r.kind==='model')navigate('/scan?mode=inside&saved=1');
    else if(r.kind==='product'||r.kind==='research'){
      const libraryReport=r.kind==='research'?d:{at:r.time,filters:d.filters,report:{main:[d.product],stretch:[],reasons:[]}};
      navigate('/shopping',{state:{owner,filters:d.filters,libraryReport}});
    }else preview(r);
  }
  async function flag(r,bucket,value,quiet=false){
    if(deleting||owner!==currentOwner())throw Error('Please retry.');
    if(bucket==='saved'&&!value&&r.filed){tell({text:'Remove this item from its collections before removing the bookmark.',item:r});return}
    let device=false;
    try{
      if(['scan','chat'].includes(r.kind)){
        const next=await write(r.kind,r.data,bucket,value);
        device=next.local;
        patch(old=>({...old,[r.key]:{...next,flags:{...r.data.flags,...old[r.key]?.flags,...next.flags,[bucket]:value}}}));
      }else if(bucket==='important')saveOrder('luminous.libStars',r.key,owner);
      else if(r.kind==='answer'){
        updateMind(s=>{const a=s.solutions.find(x=>x.time===r.time);a[bucket]=value});
      }else if(r.kind==='product'){
        const shelf=loadShelf(),w=shelf.watch.find(x=>x.key===r.data.key);
        w[bucket==='saved'?'bookmark':'liked']=value;
        if(!w.liked&&w.bookmark===false)shelf.watch=shelf.watch.filter(x=>x!==w);
        storeShelf(shelf,owner);
      }else saveOrder('luminous.libLikes',r.key,owner);
      refresh();
      if(!quiet)tell({text:(bucket==='saved'?'Bookmark':bucket==='liked'?'Like':'Star')+(value?' added':' removed')+(device?' on this device':''),item:bucket==='saved'&&value?r:null,undo:r.kind==='product'?null:{key:r.key,bucket,value:!value}});
    }catch(err){
      if(quiet)throw err;
      notify({type:'error',title:'Update failed',message:err.message||'Please try again.'});
    }
  }
  function changeGroups(list){try{storeFolders(list,owner);refresh()}catch(e){tell({text:e.message})}}
  function move(g,delta){
    const next=groups.slice(),i=next.indexOf(g);
    if(i+delta<0||i+delta>=groups.length)return;
    next.splice(i,1);next.splice(i+delta,0,g);changeGroups(next);
  }
  const assign=item=>setSheet({item:item.key});
  const browsing=tab==='folders'&&!group;
  const count=results.length;
  return <div className="archive discover-page">
    <header className="discover-title"><div><h1>Library</h1><p>Your discoveries, all in one place.</p></div>
      <button aria-label="Create collection" onClick={()=>setSheet({})}><Plus/></button>
    </header>
    <label className="discover-search"><Search size={19}/><input type="search" aria-label="Search library" placeholder="Search discoveries" value={term} onChange={e=>{setSelection(null);search(e.target.value);limit(24)}}/></label>
    <div className="discover-tabs">{Object.entries(tabs).map(([id,label])=><button key={id} aria-pressed={primary===id} onClick={()=>go(id)}>{label}</button>)}</div>
    {primary==='saved'&&<div className="archive-filters">
      {Object.entries({liked:'Liked',tools:'Saved tools'}).map(([id,label])=><button key={id} aria-pressed={tab===id} onClick={()=>go(tab===id?'saved':id)}>{label}</button>)}
    </div>}
    {notice&&<Motion effect="reveal" role="status" className="lib-status">{notice.text}
      {notice.item&&<button onClick={()=>assign(notice.item)}>Change collection</button>}
      {notice.undo&&byKey.has(notice.undo.key)&&<button disabled={busy} onClick={()=>{const u=notice.undo;tell(null);flag(byKey.get(u.key),u.bucket,u.value,true).catch(e=>tell({text:e.message}))}}>Undo</button>}
      <button onClick={()=>tell(null)}>Dismiss</button>
    </Motion>}
    {browsing?<div className="lib-groups">
      <button className="lib-next" onClick={()=>setSheet({})}><Plus size={16}/> New collection</button>
      {groups.filter(g=>(g.name+' '+g.description).toLowerCase().includes(term.toLowerCase())).sort((a,b)=>Number(!!b.pin)-Number(!!a.pin)).map(g=>{
        const Icon=folderIcons[g.icon]||Folder,cover=byKey.get(g.cover)?.image;
        return <Motion key={g.id} className="lib-card" effect="reveal">
          <div className="lib-row"><button className="lib-open" onClick={()=>go('folders',g.id)}>
            {cover?.startsWith('data:image/')?<img src={cover} alt=""/>:<Icon className="feature-icon" data-tone={g.tone}/>}
            <span><b>{g.name}</b><small>{g.items.filter(k=>byKey.has(k)).length} items {g.description}</small></span>
            {g.pin&&<Pin size={16}/>}</button>
            <button aria-label={'Manage '+g.name} onClick={()=>toggle(menu===g.id?'':g.id)}><MoreHorizontal/></button></div>
          {menu===g.id&&<div className="lib-actions">
            <button onClick={()=>setSheet({edit:g})}>Edit</button>
            <button onClick={()=>changeGroups(groups.map(x=>x===g?{...x,pin:!x.pin}:x))}>{g.pin?'Unpin':'Pin'}</button>
            <button onClick={()=>move(g,-1)}>Earlier</button><button onClick={()=>move(g,1)}>Later</button>
            <button onClick={()=>confirm({folder:g})}>Delete</button></div>}
        </Motion>
      })}
      {!!topics.length&&<><h2>Topics</h2>{topics.map(t=><button className="lib-next" key={t} onClick={()=>{go('all');select('Topic / '+t)}}>{t}</button>)}</>}
      {!groups.length&&<p className="lib-note">Create a collection, then choose Change collection on an item.</p>}
    </div>:<>
      {group&&<button className="lib-next" onClick={()=>go('folders')}><ArrowLeft size={16}/> {group.name}</button>}
      {selection?<div className="lib-batch" role="group" aria-label="Select scans">
        <button aria-label="Cancel selection" onClick={()=>setSelection(null)}><X size={19}/></button>
        <strong role="status">{selectedScans.length} selected</strong>
        <button onClick={()=>setSelection(new Set(allPicked?[]:visibleScans.map(r=>r.id)))}>{allPicked?'Deselect all':'Select all'}</button>
        <button aria-label="Delete selected scans" disabled={!selectedScans.length||busy} onClick={()=>confirm({batch:true,ids:new Set(selectedScans.map(r=>r.id)),protected:selectedScans.some(r=>r.saved||r.liked||r.important||r.filed)})}><Trash2 size={19}/></button>
      </div>:<div className="discovery-controls">
        {!!visibleScans.length&&<button className="lib-select" disabled={busy} onClick={()=>{setSelection(new Set());toggle('');tell(null)}}>Select</button>}
        <strong role="status">{loading?'Loading…':count+(count===1?' discovery':' discoveries')}</strong>
        <Selection label="Sort library" value={sort} onChange={nextValue=>order(nextValue)}
          options={[{value:'Newest',label:'Recent'},'Oldest','Name']}/>
        <button aria-label="Show filters" aria-expanded={showFilters} onClick={()=>setFilters(!showFilters)}><ListFilter size={18}/></button>
        <button aria-label={grid?'List view':'Grid view'} onClick={()=>setGrid(!grid)}>{grid?<List size={20}/>:<LayoutGrid size={18}/>}</button>
      </div>}
      {tab==='all'&&showFilters&&<small>Unsaved scans and chats may expire after seven days.</small>}
      {!selection&&(showFilters||filter!=='All types')&&<div className="lib-controls">
        <Selection label="Filter library" value={filter} onChange={nextValue=>{select(nextValue);limit(24)}}
          options={['All types','Expiring soon',...topics.map(t=>'Topic / '+t),...new Set(items.map(r=>r.type))]}/>
      </div>}
      {(error||offline)&&<small className="lib-note">Some history is unavailable. Showing available items.</small>}
      <Motion className={'lib-list '+(grid?'discovery-grid':'discovery-list')} key={tab+folder} effect="tab">
        {results.slice(0,shown).map((r,i)=><div key={r.key}>{!grid&&tab==='all'&&sort!=='Name'&&(!i||period(results[i-1].time,now)!==period(r.time,now))&&<h2 className="lib-date">{period(r.time,now)}</h2>}<ContentCard inFlight={updates[r.key]} selecting={!!selection} selected={!!selection?.has(r.id)&&r.kind==='scan'} pick={pick} item={r} open={open} flag={flag} more={menu===r.key} busy={deleting} assign={assign} manage={()=>toggle(menu===r.key?'':r.key)} remove={confirm} pin={state.pins.includes(r.id)} refresh={refresh}/></div>)}
        {!results.length&&<p>{loading?'Loading library...':term?'No matches':group?'This collection is empty.':'Nothing here yet.'}</p>}
        {results.length>shown&&<button className="lib-next" onClick={()=>limit(shown+24)}>Show more</button>}
        {!selection&&tab==='all'&&items.some(r=>r.expiry)&&<button className="lib-next" onClick={()=>{select(filter==='Expiring soon'?'All types':'Expiring soon');search('');limit(24);document.querySelector('.osee-app-scroll')?.scrollTo(0,0)}}><Clock size={16}/> {filter==='Expiring soon'?'Show all history':'Review expiring history'}</button>}
        {tab==='all'&&<button className="lib-next" onClick={()=>navigate('/scan')}>Open camera</button>}
        {tab==='tools'&&<button className="lib-next" onClick={()=>navigate('/chat?library=1')}>Manage saved tools</button>}
        {!selection&&tab==='all'&&removable.length>0&&<button className="archive-clear" onClick={()=>confirm({clear:true,ids:new Set(removable.map(r=>r.id))})}>Clear unprotected scans</button>}
      </Motion>
    </>}
    {sheet&&<FolderSheet {...sheet} covers={items.filter(i=>i.image&&sheet.edit?.items.includes(i.key))} close={()=>setSheet(null)} onSaved={()=>{refresh();tell({text:'Collections updated'})}} beforeSave={async()=>{const item=byKey.get(sheet.item);if(item&&!item.saved)await flag(item,'saved',true,true)}}/>}
    <Modal open={!!detail} onClose={()=>preview(null)} title={detail?.title}>
      {detail?.kind==='answer'?<AdaptiveAnswer id={detail.data.id} answer={detail.detail} question={detail.title} output={detail.data.output} sources={detail.data.sources}/>:<p dir="auto">{detail?.data.translated}</p>}
    </Modal>
    {pending&&<Modal open onClose={()=>{if(!busy)confirm(null)}}
      title={pending?.folder?'Delete collection?':pending?.ids?'Delete '+scanCount(pending.ids.size)+'?':'Delete scan?'}
      footer={<div className="history-delete-buttons">
        <button className="btn btn-secondary" disabled={deleting} onClick={()=>confirm(null)}>Cancel</button>
        <button className="btn btn-danger" disabled={busy} onClick={deletePending}>{deleting?'Deleting…':'Delete'}</button>
      </div>}>
      <div className="history-delete-copy">
        <Trash2 size={21} aria-hidden="true"/>
        <div>{!pending?.ids&&<strong dir="auto">{pending?.folder?.name||pending?.title}</strong>}
          <p>{pending?.folder?'Your bookmarks will stay in Saved.':pending?.batch?(pending.protected?'Your selection includes saved, liked, starred or collected scans. These will also be permanently deleted.':'These scans will be permanently removed from history.'):pending?.clear?'Saved, liked, starred and collected scans will stay. This can’t be undone.':'This permanently removes the scan from your history.'}</p>
        </div>
      </div>
    </Modal>}
  </div>
}
