import {cacheBytes} from '../performance/cache.js';
import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ChevronRight,Download,Trash2} from 'lucide-react';
import {cleanScanCache,loadLocalScans} from '../utils/localScans.js';
import {downloadRecognition,installed,modelCache} from '../utils/offline.js';
import {languages,localTranslate} from '../utils/translation.js';

const mb=value=>(value/1048576).toFixed(1)+' MB';
export function StorageSettings({prefs,toggle}){
  const [bytes,setBytes]=useState(null);
  const [space,setSpace]=useState(null);
  const [ready,setReady]=useState(false);
  const [from,setFrom]=useState('en');
  const [to,setTo]=useState('hi');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [scans,setScans]=useState(loadLocalScans);
  const [confirm,setConfirm]=useState(false);
  const [pack,setPack]=useState('');
  const refresh=useCallback(async()=>{
    setBytes(await cacheBytes(!prefs.cacheExplanations));
    setReady(await installed().catch(()=>false));
    setSpace(await navigator.storage?.estimate?.().catch(()=>null));
    setScans(loadLocalScans());
  },[prefs.cacheExplanations]);
  useEffect(()=>{
    const timer=setTimeout(()=>{cleanScanCache();refresh();},0);
    return ()=>clearTimeout(timer);
  },[refresh,prefs.autoCleanup]);
  useEffect(()=>{
    let active=true;
    if(window.Translator && from!==to) window.Translator.availability({sourceLanguage:from,targetLanguage:to})
      .then(value=>{if(active)setPack(value);}).catch(()=>{if(active)setPack('unavailable');});
    return ()=>{active=false;};
  },[from,to]);
  async function run(action){
    setBusy(true);setMessage('Working…');
    try{
      if(action==='language'){
        await localTranslate('',from,to);
        setPack('available');setMessage('Language pair ready for offline text translation.');
      }else if(action==='images'){
        cleanScanCache(true);setConfirm(false);setMessage('Local previews cleared. Online history may reload them.');
      }else if(action==='remove'){
        await caches.delete(modelCache);setMessage('Offline files removed.');
      }else{
        await downloadRecognition();setMessage('Auto detect is ready offline on this device.');
      }
      await refresh();
    }catch(err){setMessage(err.message || 'Download failed. Try again.');}
    finally{setBusy(false);}
  }
  return <>
    <section className="account-glass">
      <div className="account-row"><span className="account-copy"><strong>Browser storage</strong>
        <small>{space?.quota?mb(space.usage)+' used of '+mb(space.quota)+' for this site':'Site storage estimate unavailable'}</small>
        {!!space?.quota && <progress className="storage-meter" max={space.quota} value={space.usage}/>}
        <small>{scans.length} cached scans · {mb(new Blob([JSON.stringify(scans)]).size)} for this profile</small>
      </span></div>
      <Link to="/history" className="account-row"><span className="account-copy">Manage scans and images</span><ChevronRight/></Link>
      <button disabled={busy} onClick={()=>confirm?run('images'):setConfirm(true)} className="account-row danger">
        <Trash2/><span className="account-copy">{confirm?'Confirm clearing local image previews':'Clear cached images'}</span>
      </button>
      {confirm && <button className="account-row" onClick={()=>setConfirm(false)}>Cancel</button>}
    </section>
    <section className="account-glass">
      <button className="account-row" disabled={!bytes} onClick={async()=>setBytes(await cacheBytes(true))}><Trash2/>
        <span className="account-copy">Clear AI and model cache<small>{bytes===null?'Storage unavailable':mb(bytes)} · This account</small></span>
      </button>
      <p>Signed-in scans reuse matching translations and model estimates for 24 hours. Raw photos are excluded from this cache.</p>
    </section>
    <section><h2>Offline recognition</h2><div className="account-glass">
      {toggle('localRecognition','On-device recognition','Detect common objects in Auto detect. Product names and new AI explanations require internet.')}
      {toggle('wifiOnly','Wi-Fi-only model downloads','Pause downloads if the browser cannot confirm Wi-Fi.')}
      <button disabled={busy} className="account-row" onClick={()=>run('model')}><Download/>
        <span className="account-copy">{ready?'Update offline files':'Download offline files'}<small>Camera, object detector and app screens · Shared on this device</small></span>
      </button>
      {ready && <button className="account-row danger" disabled={busy} onClick={()=>run('remove')}>Remove offline files</button>}
    </div></section>
    <section><h2>Language packs</h2><div className="account-glass">
      {window.Translator ? <>
        {[['From',from,setFrom],['To',to,setTo]].map(([label,value,set])=>
          <label className="account-row" key={label}><span className="account-copy">{label}</span>
            <select disabled={busy} value={value} onChange={e=>{set(e.target.value);setPack('');setMessage('');}}>
              {Object.entries(languages).map(([code,name])=><option key={code} value={code}>{name}</option>)}
            </select>
          </label>)}
        <button className="account-row" disabled={busy || from===to || pack!=='downloadable'} onClick={()=>run('language')}>
          <Download/>{from===to?'Choose different languages':({available:'Installed',downloadable:'Download pair',downloading:'Downloading…',unavailable:'Pair unavailable'}[pack] || 'Checking…')}
        </button>
        <p className="settings-note">For typed or pasted text in Translate. Your browser manages these downloads.</p>
      </> : <p className="settings-note">This browser does not support on-device language packs. Online translation is still available.</p>}
    </div></section>
    {message && <p className="settings-help" role="status">{message}</p>}
    <section><h2>Local cache</h2><div className="account-glass">
      {toggle('cacheExplanations','Cache AI explanations','Keep recent scan details on this device. Turning off removes unsaved explanations from the local cache.')}
      {toggle('autoCleanup','Automatic cleanup','Remove cached image previews older than 30 days, except bookmarked scans.')}
    </div></section>
  </>;
}
