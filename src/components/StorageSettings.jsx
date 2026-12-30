import {Selection} from '../components/Selection.jsx';
import {cacheBytes} from '../performance/cache.js';
import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ChevronRight,Download,Trash2} from 'lucide-react';
import {cleanScanCache,loadLocalScans} from '../utils/localScans.js';
import {downloadRecognition,installed,modelCache} from '../utils/offline.js';
import {languages} from '../utils/translation.js';
import {clearTranslationCache,getTranslationCacheStats} from '../translation/cache.js';
import {clearOcrAssetsCache,getOcrAssetsCacheStatus,preloadOcrAssets} from '../translation/ocrEngine.js';
import {downloadLanguagePair,getOfflinePackInventory} from '../translation/translatorEngine.js';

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
  const [packProgress,setPackProgress]=useState(null);
  const [packInventory,setPackInventory]=useState([]);
  const [ocrStatus,setOcrStatus]=useState({ready:false,cached:0,total:7,bytes:0});
  const [ocrProgress,setOcrProgress]=useState(null);
  const [trCacheStats,setTrCacheStats]=useState({bytes:0,count:0});
  const refresh=useCallback(async()=>{
    setBytes(await cacheBytes(!prefs.cacheExplanations));
    setReady(await installed().catch(()=>false));
    setSpace(await navigator.storage?.estimate?.().catch(()=>null));
    setScans(loadLocalScans());
    setOcrStatus(await getOcrAssetsCacheStatus().catch(()=>({ready:false,cached:0,total:7,bytes:0})));
    setTrCacheStats(await getTranslationCacheStats().catch(()=>({bytes:0,count:0})));
    const inv=await getOfflinePackInventory(['hi','es','fr','de','ja','zh']).catch(()=>({packs:[]}));
    setPackInventory(inv.packs || []);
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
        setPackProgress(0);
        await downloadLanguagePair(from,to,(pct)=>setPackProgress(pct));
        setPack('available');setPackProgress(null);setMessage('Language pair ready for offline translation.');
      }else if(action==='ocr'){
        setOcrProgress(0);
        await preloadOcrAssets((pct)=>setOcrProgress(pct));
        setOcrProgress(null);setMessage('InstantTranslate on-device OCR models ready offline.');
      }else if(action==='remove-ocr'){
        await clearOcrAssetsCache();setMessage('InstantTranslate OCR model cache cleared.');
      }else if(action==='clear-tr-cache'){
        await clearTranslationCache();setMessage('Translation phrase cache cleared.');
      }else if(action==='images'){
        cleanScanCache(true);setConfirm(false);setMessage('Local previews cleared. Online history may reload them.');
      }else if(action==='remove'){
        await caches.delete(modelCache);setMessage('Offline files removed.');
      }else{
        await downloadRecognition();setMessage('Auto detect is ready offline on this device.');
      }
      await refresh();
    }catch(err){setPackProgress(null);setOcrProgress(null);setMessage(err.message || 'Download failed. Try again.');}
    finally{setBusy(false);}
  }
  return <>
    <section className="account-glass">
      <div className="account-row">{!!space?.quota&&<div className="pref-usage" aria-hidden="true" style={{'--used':(100*space.usage/space.quota)+'%'}}><strong>{mb(space.usage)}</strong></div>}<span className="account-copy"><strong>Browser storage</strong>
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
      <button disabled={busy} className="account-row" onClick={()=>run('ocr')}><Download/>
        <span className="account-copy">
          {ocrProgress!==null?`Preparing InstantTranslate OCR (${ocrProgress}%)…`:ocrStatus.ready?'InstantTranslate OCR ready offline':'Preload InstantTranslate OCR models'}
          <small>PP-OCRv4 mobile ONNX + runtime ({ocrStatus.bytes?mb(ocrStatus.bytes):'~43 MB'}) · {ocrStatus.cached}/{ocrStatus.total} assets cached</small>
        </span>
      </button>
      {ocrStatus.cached>0 && <button className="account-row danger" disabled={busy} onClick={()=>run('remove-ocr')}>Remove InstantTranslate OCR cache</button>}
    </div></section>
    <section><h2>Offline Languages</h2><div className="account-glass">
      {window.Translator ? <>
        {[['From',from,setFrom],['To',to,setTo]].map(([label,value,set])=>
          <div className="choice-field account-row" key={label}><span className="account-copy">{label}</span>
            <Selection label={label+' language'} disabled={busy} value={value} onChange={nextValue=>{set(nextValue);setPack('');setMessage('');}} variant={'search'}
              options={Object.entries(languages).map(([value,label])=>({value,label}))}/>
          </div>)}
        <button className="account-row" disabled={busy || from===to || pack!=='downloadable'} onClick={()=>run('language')}>
          <Download/>
          <span className="account-copy">
            {packProgress!==null ? `Downloading language pack (${packProgress}%)…` : from===to?'Choose different languages':({available:'Installed for offline translation',downloadable:'Download pair (~30–60 MB)',downloading:'Downloading…',unavailable:'Pair requires online fallback'}[pack] || 'Checking…')}
            <small>{from.toUpperCase()} → {to.toUpperCase()} · Managed locally by your browser</small>
          </span>
        </button>
        {packInventory.length>0 && <div className="account-row">
          <span className="account-copy">
            <strong>Quick status (from English)</strong>
            <small>
              {packInventory.map(p=>`${languages[p.code]||p.code}: ${p.status==='available'?'Offline ready':p.status==='downloadable'?'Downloadable':'Online only'}`).join(' · ')}
            </small>
          </span>
        </div>}
        <p className="settings-note">Downloaded packs translate live camera text and typed text directly on-device without internet.</p>
      </> : <p className="settings-note">This browser does not expose Chrome on-device Translator packs. Cached phrases and offline travel glosses work offline; new phrases use online translation.</p>}
      <button className="account-row" disabled={busy || !trCacheStats.count} onClick={()=>run('clear-tr-cache')}><Trash2/>
        <span className="account-copy">Clear translation phrase cache<small>{trCacheStats.count} cached phrases · {(trCacheStats.bytes/1024).toFixed(1)} KB</small></span>
      </button>
    </div></section>
    {message && <p className="settings-help" role="status">{message}</p>}
    <section><h2>Local cache</h2><div className="account-glass">
      {toggle('cacheExplanations','Cache AI explanations','Keep recent scan details on this device. Turning off removes unsaved explanations from the local cache.')}
      {toggle('autoCleanup','Automatic cleanup','Remove cached image previews older than 30 days, except bookmarked scans.')}
    </div></section>
  </>;
}
