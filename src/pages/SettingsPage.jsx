import SoftwareUpdate from '../updates/SoftwareUpdate.jsx';
import {Selection} from '../components/Selection.jsx';
import {categories} from '../components/settingsCategories.js';
import {AccountHead,SettingLink,Intro,SyncSettings,HelpSettings} from '../components/SettingsViews.jsx';
import Personalization from '../personal/Personalization.jsx';
import { useAnimation } from '../hooks/useAnimation.js';
import {StorageSettings} from '../components/StorageSettings.jsx';
import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import {
  Check, Download, RotateCcw, ShieldCheck, Trash2,
} from 'lucide-react';
import { useTheme } from '../context/themeContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { Modal } from '../components/Modal.jsx';
import { apiFetch } from '../services/apiClient.js';
import { playFeedbackSound, triggerHaptic } from '../utils/feedback.js';
import { profiles, loadUserPreferences, resetUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { LENS_MODE_OPTIONS } from '../utils/oseeOptions.js';
import {choices} from '../../shared/personal.js';
import '../styles/account.css';

import {languages} from '../utils/translation.js';

function LanguageSettings({prefs,change}){
  return <section className="account-glass">
    <div className="choice-field account-row">AI response language
      <Selection label="AI response language" value={prefs.answerLanguage} onChange={v=>change('answerLanguage',v)}
        variant="search" options={choices.answerLanguage}/>
    </div>
    <div className="choice-field account-row">Translate into
      <Selection label="Translate into" value={prefs.defaultTranslateLanguage}
        onChange={v=>change('defaultTranslateLanguage',v)} variant="search"
        options={Object.entries(languages).map(([code,name])=>({value:name,label:name,keywords:code}))}/>
    </div>
  </section>;
}

const topics=['Technology','Education','Shopping','Travel','Food','Science','Fashion','Nature','Engineering'];
const textSizes=['Small','Default','Large','Extra large'];
function Choices({label,value,options,onChange}){
  return <Selection label={label} variant="segments" value={value} onChange={onChange}
    options={options.map(([value,label])=>({value,label}))}/>;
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
  if(!category) return <Navigate replace to="/settings"/>;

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
  return <div ref={panel} data-reveal="settings" className="account-page prism-settings pref-page">
      <AccountHead title={section==='custom'?'Settings':category[1]} to="/settings"/>
      <Intro section={section} profile={profile}/>
    {section==='updates'&&<SoftwareUpdate/>}
    {section==='sync'&&<SyncSettings prefs={prefs} toggle={toggle}/>}
    {section==='help'&&<HelpSettings/>}
    {section==='language'&&<LanguageSettings prefs={prefs} change={change}/>}
    {section==='appearance'&&<>
      <section><h2>Choose a theme</h2>
        <Selection label="Theme" variant="theme" value={theme} onChange={setTheme}
          options={choices.theme.map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))}/>
      </section>
      <section className="account-glass">
        <img src="/settings/glass.webp" className="pref-glass" width="644" height="200" alt=""/>
        {toggle('glanceEffectEnabled','Liquid Glass','Translucent navigation')}
      </section>
      <section className="account-glass pref-sizing">
        <h2>Text size</h2>
        <div className="pref-type"><strong>See more clearly.</strong></div>
        <input type="range" min="0" max={textSizes.length-1} aria-label="Text size" aria-valuetext={prefs.typeScale}
          value={textSizes.indexOf(prefs.typeScale)} onChange={e=>change('typeScale',textSizes[e.target.value])}/>
        <div className="pref-scale">{textSizes.map(size=><button key={size} aria-pressed={size===prefs.typeScale} onClick={()=>change('typeScale',size)}>{size}</button>)}</div>
      </section>
      <section className="account-glass">
        {['motion','glass','accent'].map((field,i)=><div className="choice-field account-row" key={field}><span className="account-copy">{['Animations','Glass intensity','Accent'][i]}</span>
          <Selection label={['Animations','Glass intensity','Accent'][i]} value={prefs[field]} onChange={nextValue=>change(field,nextValue)} variant={field==='accent'?'swatches':undefined}
            options={choices[field]}/></div>)}
      </section>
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
      <section><h2>Performance profiles</h2>
        <Selection label="Performance profile" variant="profiles" value={prefs.performance}
          onChange={v=>change('performance',v)}
          options={Object.entries(profiles).map(([value,item])=>({value,label:item.name,
            hint:item.height ? item.frequency+' · '+item.height+'p · '+item.fps+' FPS target' : 'Adapts to device, network and frame time'
          }))}/></section>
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
        <SettingLink id="feedback"/>
        {toggle('autoStartCamera','Start camera automatically','Open the live view when you enter Scan.')}
        {toggle('autoScanUpload','Scan immediately','Analyze photos without waiting for a tap on AI.')}
        {toggle('defaultCropBeforeScan','Crop before scanning','Choose an area first, even when immediate scanning is on.')}
      </div></section>
    </>}
    {section==='intelligence' && <>
      <section><h2>Response style</h2><div className="account-glass pref-response">
        <Choices label="Answer detail" value={prefs.responseDetailLevel} options={[['adaptive','Adaptive'],['concise','Concise'],['balanced','Balanced'],['detailed','Detailed']]}
          onChange={v=>change('responseDetailLevel',v)}/>
      <div className="pref-example"><strong>Example response</strong><p>{{
        concise:'Monstera. Give it indirect light.',
        balanced:'This is a Monstera. Give it bright, indirect light and let the topsoil dry between waterings.',
        detailed:'This Monstera thrives in bright, indirect light. Check the top few centimetres of soil before watering and let excess water drain away.',
        adaptive:'This looks like a Monstera. Its split leaves help identify it.'
      }[prefs.responseDetailLevel]}</p></div></div></section>
      <section><h2>Personalization</h2><div className="account-glass">
        <SettingLink id="/profile/intelligence"/><SettingLink id="personal"/><SettingLink id="language"/>
        {toggle('followups','Follow-up questions','Suggest related questions after an answer.')}
      </div></section>
      <section><h2>Auto detect</h2><div className="account-glass">
        {toggle('liveProductNames','Recognize product names','Send occasional camera frames to Gemini to read product labels in Auto detect.')}
      </div></section>
    </>}
    {section==='appearance' && <div className="account-glass">
      {prefs.glanceEffectEnabled && <Choices label="Glance intensity" value={prefs.glanceLevel}
        options={[['soft','Soft'],['ultra','Ultra']]} onChange={v=>change('glanceLevel',v)}/>}
      {toggle('edgeGlowEnabled','Edge glow','Light up the camera border during analysis.')}
    </div>}
    {section==='feedback' && <div className="account-glass">
      {toggle('hapticsEnabled','Haptic feedback','Feel taps and shutter presses on supported devices.')}
      {toggle('soundEffectsEnabled','Sound effects','Play subtle sounds for taps, zoom and capture.')}
    </div>}
    {section==='data'&&<section><h2>Device access</h2><div className="account-glass">
      <SettingLink id="camera"/><SettingLink item={['/privacy','Privacy policy',ShieldCheck,'green','How your information is used']}/>
      <p className="settings-note">Manage camera and microphone permissions in your browser or device settings.</p>
    </div></section>}
    {section==='data' && <DataSettings name={prefs.displayName} onReset={()=>{setPrefs(resetUserPreferences());setTheme('light');}}/>}
  </div>;
}
