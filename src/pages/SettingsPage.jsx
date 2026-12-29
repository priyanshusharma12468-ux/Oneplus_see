import {BookOpen,User} from 'lucide-react';
import Personalization from '../personal/Personalization.jsx';
import { useAnimation } from '../hooks/useAnimation.js';
import {StorageSettings} from '../components/StorageSettings.jsx';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  BrainCircuit, Sparkles, BatteryCharging, HardDrive, ArrowLeft, Camera, Check, ChevronRight, Download, Languages, Monitor, Moon,
  Palette, RotateCcw, ShieldCheck, Sun, Trash2, Vibrate,
} from 'lucide-react';
import { useTheme } from '../context/themeContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { Modal } from '../components/Modal.jsx';
import { apiFetch } from '../services/apiClient.js';
import { playFeedbackSound, triggerHaptic } from '../utils/feedback.js';
import { profiles, loadUserPreferences, resetUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { LENS_MODE_OPTIONS } from '../utils/oseeOptions.js';
import { languages } from '../utils/translation.js';
import '../styles/account.css';

const topics=['Technology','Education','Shopping','Travel','Food','Science','Fashion','Nature','Engineering'];
const categories=[
  ['custom','Personalization',Palette,'violet','Shortcuts, continuity, appearance and answers'],
  ['personal','Personal Intelligence',Sparkles,'violet','Your interests and explanation style'],
  ['performance','Performance & battery',BatteryCharging,'green','Camera quality, analysis and motion'],
  ['storage','Storage & offline',HardDrive,'blue','Downloads, saved images and cache'],
  ['camera','Camera',Camera,'blue','Startup mode, capture and cropping'],
  ['intelligence','AI & translation',Languages,'purple','Answer detail and translation language'],
  ['appearance','Visual effects',Palette,'violet','Glance intensity and scan glow'],
  ['feedback','Sound & touch',Vibrate,'pink','Camera sounds and haptics'],
  ['data','Privacy & data',ShieldCheck,'green','AI status, backups and reset'],
];

function Choices({label,value,options,onChange}){
  return <div role="group" aria-label={label} className="settings-choices">
    {options.map(([id,title,Icon])=><button key={id} aria-pressed={id===value} onClick={()=>onChange(id)}>
      {Icon && <Icon size={17}/>}{title}
    </button>)}
  </div>;
}

function DataSettings({name,onReset}){
  const {notify}=useNotifications();
  const {scans,loading,clearAllScans,savedScanIdSet,likedScanIdSet,importantScanIdSet}=useScans();
  const [action,setAction]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('Checking…');
  useEffect(()=>{
    const controller=new AbortController();
    apiFetch('/api/health',{signal:controller.signal})
      .then(data=>setStatus(data?.status==='ok'?'Online':'Unavailable'))
      .catch(()=>{if(!controller.signal.aborted)setStatus('Unavailable');});
    return ()=>controller.abort();
  },[]);

  function backup(){
    const data={profileName:name,exportedAt:new Date().toISOString(),totalScans:scans.length,
      scans:scans.map(scan=>{
        const id=scan.id||scan.scanId;
        return {id,title:scan.title,category:scan.category,summary:scan.summary,details:scan.details||[],
          createdAt:scan.createdAt,prompt:scan.prompt,directAnswer:scan.directAnswer,
          tags:{saved:savedScanIdSet.has(id),liked:likedScanIdSet.has(id),important:importantScanIdSet.has(id)}};
      })};
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    link.href=url;
    link.download='luminous-history-'+data.exportedAt.slice(0,10)+'.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }

  async function confirm(){
    if(busy) return;
    setBusy(true);
    try {
      if(action==='reset') onReset();
      else await clearAllScans();
      notify({title:action==='reset'?'Settings reset':'Scan history cleared',type:'success'});
      setAction('');
    } catch(err){notify({title:'Could not clear history',message:err.message,type:'error'});}
    finally {setBusy(false);}
  }
  return <>
    <section className="account-glass">
      <div className="account-row"><ShieldCheck/><strong className="account-copy">Luminous server</strong>{status}</div>
      <p className="settings-note">Online scans send images to AI services for analysis. Saved translations stay in this browser and can be deleted in Translate.</p>
    </section>
    <section>
      <h2>Scan history</h2>
      <div className="account-glass">
        <button className="account-row" disabled={loading||!scans.length} onClick={backup}>
          <Download/><span className="account-copy">Export history<small>JSON with scan details and tags, excluding photos</small></span>
        </button>
        <button className="account-row danger" disabled={loading||!scans.length} onClick={()=>setAction('clear')}>
          <Trash2/>Clear scan history</button>
      </div>
    </section>
    <button className="account-row account-glass" onClick={()=>setAction('reset')}><RotateCcw/>Reset settings</button>
    <Modal open={Boolean(action)} onClose={()=>!busy&&setAction('')} title={action==='reset'?'Reset settings?':'Clear scan history?'}
      footer={<><button className="btn btn-ghost" disabled={busy} onClick={()=>setAction('')}>Cancel</button>
        <button className="btn btn-danger" disabled={busy} onClick={confirm}>{busy?'Working…':action==='reset'?'Reset':'Clear history'}</button></>}>
      <p>{action==='reset'?'Restore the default theme and preferences. Your name, scans and translations will stay saved.':
        'Delete the scans in your history and their collection tags. This cannot be undone. Saved translations are separate.'}</p>
    </Modal>
  </>;
}

export default function SettingsPage(){
  const {section}=useParams();
  const panel = useAnimation('settings', section);
  const {key}=useLocation();
  const navigate=useNavigate();
  const {theme,setTheme}=useTheme();
  const [prefs,setPrefs]=useState(loadUserPreferences);
  const [cadence,setCadence]=useState(null);
  useEffect(()=>{
    if(section!=='performance')return;
    let raf, start, frames=0;
    function measure(now){
      if(!start || document.hidden){ start=now; frames=0; }
      else frames++;
      if(now-start>=1000){
        setCadence(Math.round(frames*1000/(now-start)));
        frames=0;
        start=now;
      }
      raf=requestAnimationFrame(measure);
    }
    raf=requestAnimationFrame(measure);
    return ()=>cancelAnimationFrame(raf);
  },[section]);
  useEffect(()=>{const update=e=>setPrefs(e.detail);window.addEventListener('osee-prefs-changed',update);return ()=>window.removeEventListener('osee-prefs-changed',update)},[]);
  const profile=profiles[prefs.performance] || profiles.balanced;
  const category=categories.find(([id])=>id===section);
  if(section && !category) return <Navigate replace to="/settings"/>;

  function change(field,value){
    setPrefs(saveUserPreferences({[field]:value}));
    if(value && field==='hapticsEnabled') triggerHaptic('toggle',true);
    if(value && field==='soundEffectsEnabled') playFeedbackSound('toggle',true);
  }
  function toggle(field,title,hint){
    const enabled=Boolean(prefs[field]);
    return <button role="switch" aria-label={title} aria-checked={enabled} className="account-row"
      data-feedback={['hapticsEnabled','soundEffectsEnabled'].includes(field)?'custom':undefined}
      onClick={()=>change(field,!enabled)}>
      <span className="account-copy">{title}<small>{hint}</small></span>
      <span className={'osee-switch'+(enabled?' on':'')}><span className="osee-switch-thumb"/></span>
    </button>;
  }
  return <div ref={panel} data-reveal="settings" className="account-page prism-settings">
    <header className="account-header">
      <button className="account-icon" aria-label="Back" onClick={()=>key==='default'?navigate(section?'/settings':'/'):navigate(-1)}><ArrowLeft/></button>
      <h1>{category?.[1]||'Settings'}</h1>
    </header>
    {!section && <>
      <section><h2>Theme</h2>
        <Choices label="Theme" value={theme} options={[['light','Light',Sun],['dark','Dark',Moon],['system','System',Monitor]]} onChange={setTheme}/>
      </section>
      {[
        ['Account',['data']],
        ['Personalization',['custom','appearance','feedback']],
        ['AI and scanner',['camera','intelligence','personal','performance','storage']],
        ['Support',[]],
      ].map(([heading,ids])=>
        <section key={heading}>
          <h2>{heading}</h2>
          <div className="account-glass">
            {heading==='Account'&&<Link className="account-row" to="/profile"><span className="account-badge"><User/></span><span className="account-copy"><strong>Profile</strong><small>Account information and sign-in</small></span><ChevronRight/></Link>}
            {ids.map(id=>{
              const [,title,Icon,tone,hint]=categories.find(row=>row[0]===id);
              return <Link key={id} className="account-row" data-tone={tone} to={'/settings/'+id}>
                <span className="account-badge"><Icon/></span>
                <span className="account-copy"><strong>{title}</strong><small>{hint}</small></span>
                <ChevronRight/>
              </Link>;
            })}
            {heading==='Support'&&<Link className="account-row" data-tone="blue" to="/guide">
              <span className="account-badge"><BookOpen/></span><span className="account-copy"><strong>Help &amp; tutorials</strong><small>Learn Luminous with interactive samples</small></span><ChevronRight/>
            </Link>}
            {ids.includes('personal')&&<Link className="account-row" data-tone="pink" to="/profile/intelligence">
              <span className="account-badge"><BrainCircuit/></span>
              <span className="account-copy"><strong>Intelligence Center</strong><small>Memory, reasoning and feedback</small></span>
              <ChevronRight/>
            </Link>}
          </div>
        </section>)}
    </>}
    {section==='custom'&&<Personalization prefs={prefs} setPrefs={setPrefs} toggle={toggle}/>}
    {section==='personal' && <>
      <section><h2>What interests you?</h2>
        <p className="settings-help">Choose any topics. Luminous will prioritize them when they fit your scan.</p>
        <div className="interest-grid">{topics.map(topic=>{
          const selected=prefs.interests.includes(topic);
          return <button key={topic} aria-pressed={selected} onClick={()=>change('interests',selected?
            prefs.interests.filter(t=>t!==topic):[...prefs.interests,topic])}>{topic}{selected && <Check size={15}/>}</button>;
        })}</div>
      </section>
      <section><h2>Explanation style</h2><div className="account-glass">
        {[['auto','Adapt to the object'],['simple','Simple and beginner-friendly'],['professional','Professional and informative'],['technical','Technical and detailed'],['academic','Academic']].map(([id,label])=>
          <button className="account-row" key={id} aria-pressed={prefs.explanationStyle===id} onClick={()=>change('explanationStyle',id)}>
            <span className="account-copy">{label}</span>{prefs.explanationStyle===id && <Check/>}
          </button>)}</div>
      </section>
      <p className="settings-help">Your selected topics and style are sent with scans. Your question always comes first.</p>
    </>}
    {section==='performance' && <>
      <section><h2>Performance profile</h2><div className="account-glass">
        {Object.entries(profiles).map(([id,item])=><button key={id} className="account-row" aria-pressed={id===prefs.performance} onClick={()=>change('performance',id)}>
          <span className="account-copy"><strong>{item.name}</strong><small>{item.height ? item.frequency+' · '+item.height+'p · '+item.fps+' FPS target' : 'Adapts to device, network and frame time'}</small></span>
          {id===prefs.performance && <Check/>}
        </button>)}
      </div></section>
      <section className="account-glass">
        {[['Browser refresh',cadence?cadence+' fps':'Measuring…'],['Live text tracking',profile.fps?'Up to '+profile.fps/2+' fps':'Adaptive'],['Preferred camera resolution',profile.height?profile.height+'p':'Adaptive'],['Analysis frequency',profile.frequency],['Visual effects',profile.effects],['Estimated battery use',profile.battery]].map(([label,value])=>
          <div key={label} className="account-row"><span className="account-copy">{label}</span><strong>{value}</strong></div>)}
        <p className="settings-note">Browser refresh measures animation frames here. Your phone controls display refresh and camera limits. Auto adjusts gradually as workload changes.</p>
      </section>
    </>}
    {section==='storage' && <StorageSettings prefs={prefs} toggle={toggle}/>}
    {section==='camera' && <>
      <section><h2>Open camera in</h2>
        <div role="group" aria-label="Default mode" className="account-glass">
          {LENS_MODE_OPTIONS.map(({id,label,icon:Icon,badgeBg})=>
            <button key={id} aria-pressed={prefs.defaultMode===id} className="account-row" onClick={()=>change('defaultMode',id)}>
              <span className="account-badge" style={{background:badgeBg}}><Icon/></span>
              <span className="account-copy">{label}</span>{prefs.defaultMode===id && <Check/>}
            </button>)}
        </div>
      </section>
      <section><h2>Capture</h2><div className="account-glass">
        {toggle('autoStartCamera','Start camera automatically','Open the live view when you enter Scan.')}
        {toggle('autoScanUpload','Scan immediately','Analyze photos without waiting for a tap on AI.')}
        {toggle('defaultCropBeforeScan','Crop before scanning','Choose an area first, even when immediate scanning is on.')}
      </div></section>
    </>}
    {section==='intelligence' && <>
      <section><h2>Answer detail</h2>
        <Choices label="Answer detail" value={prefs.responseDetailLevel} options={[['adaptive','Adaptive'],['concise','Concise'],['balanced','Balanced'],['detailed','Detailed']]}
          onChange={v=>change('responseDetailLevel',v)}/>
      </section>
      <section><h2>Translation</h2>
        <label className="account-glass account-row"><span className="account-copy">Translate into</span>
          <select value={prefs.defaultTranslateLanguage} onChange={e=>change('defaultTranslateLanguage',e.target.value)}>
            {Object.values(languages).map(l=><option key={l}>{l}</option>)}
          </select>
        </label>
      </section>
      <section><h2>Auto detect</h2><div className="account-glass">
        {toggle('liveProductNames','Recognize product names','Send occasional camera frames to Gemini to read product labels in Auto detect.')}
      </div></section>
    </>}
    {section==='appearance' && <div className="account-glass">
      {toggle('glanceEffectEnabled','Glance effect','Translucent surfaces and light reflections.')}
      {prefs.glanceEffectEnabled && <Choices label="Glance intensity" value={prefs.glanceLevel}
        options={[['soft','Soft'],['ultra','Ultra']]} onChange={v=>change('glanceLevel',v)}/>}
      {toggle('edgeGlowEnabled','Edge glow','Light up the camera border during analysis.')}
    </div>}
    {section==='feedback' && <div className="account-glass">
      {toggle('hapticsEnabled','Haptic feedback','Feel taps and shutter presses on supported devices.')}
      {toggle('soundEffectsEnabled','Sound effects','Play subtle sounds for taps, zoom and capture.')}
    </div>}
    {section==='data' && <DataSettings name={prefs.displayName} onReset={()=>{setPrefs(resetUserPreferences());setTheme('light');}}/>}
  </div>;
}
