import {useEffect,useState} from 'react';
import {PanelsTopLeft,History,ShieldCheck,SlidersHorizontal,FileX,RotateCcw,CircleCheck,Circle} from 'lucide-react';
import {choices,personalDefaults} from '../../shared/personal.js';
import {useAuth} from '../context/authContextValue.js';
import {saveUserPreferences} from '../utils/preferences.js';
import {clearActivities,clearDrafts} from './activity.js';
import {Editor} from './Home.jsx';

const groups=[
 ['Appearance',['theme','accent']],['Typography',['typeScale']],['Motion and glass',['motion','glass']],
 ['Touch and sound',['hapticsEnabled','shutterFeedback','buttonFeedback','successFeedback','soundEffectsEnabled']],
 ['AI answers',['answerLanguage','responseDetailLevel','explanationStyle','visuals','practice','examples','videos','related','followups']],
 ['Performance',['performance']]
];
const labels={theme:'Theme',accent:'Accent',typeScale:'Text size',motion:'Animations',glass:'Liquid Glass',
 hapticsEnabled:'Haptics',shutterFeedback:'Shutter feedback',buttonFeedback:'Button feedback',successFeedback:'Success feedback',soundEffectsEnabled:'Interface sounds',
 landing:'Landing page',startup:'On launch',restoreActivity:'Continue recent activities',restoreDrafts:'Restore unfinished drafts',
 suggestShortcuts:'Suggest frequent shortcuts',privateSession:'Private session',answerLanguage:'Answer language',responseDetailLevel:'Length',
 explanationStyle:'Explanation style',visuals:'Visuals',practice:'Practice questions',examples:'Interactive examples',videos:'YouTube recommendations',
 related:'Related topics',followups:'Follow-up suggestions',performance:'Profile'};
const names={auto:'Automatic',simple:'Beginner',professional:'Standard',saver:'Performance · save battery',high:'Ultra'};
const destinations=['Home','Library','Tools'];
const launchHints={
  'Offer to continue':'Offer to resume your previous activity when available.',
  'Resume last':'Reopen the latest activity when available.',
  'Show home':'Always open Home, regardless of your landing page.',
  'Fresh session':'Start without reopening a recent activity.'
};
export default function Personalization({prefs,setPrefs,toggle}){
  const {user}=useAuth();
  const [editing,edit]=useState(false);
  const [message,tell]=useState('');
  const [sync,status]=useState('');
  useEffect(()=>{
    const show=e=>status(e.detail);
    window.addEventListener('luminous-sync-status',show);
    return ()=>window.removeEventListener('luminous-sync-status',show);
  },[]);
  function change(patch){
    setPrefs(saveUserPreferences(patch));
    tell('Preferences saved');
  }
  return <div className="personal-panel">
    <header className="personal-heading"><strong>Personalization</strong>
      <p>Manage how Luminous starts and remembers your work.</p>
    </header>
    <section><h2><PanelsTopLeft/>Startup</h2>
      <div className="account-glass launch-box">
        <div role="group" aria-label="Landing page">Landing page
          <div className="launch-options">{destinations.map(page=>{
            const selected=prefs.landing===page;
            const Indicator=selected?CircleCheck:Circle;
            return <button className="account-row" key={page} aria-pressed={selected} onClick={()=>change({landing:page})}>
              <span className={'launch-mini '+page} aria-hidden="true"><i/><i/><i/><i/></span>
              {page}<Indicator size={14}/>
            </button>;
          })}</div>
          <details open={!destinations.includes(prefs.landing)}><summary>Other landing pages</summary>
            <select aria-label="Landing page" value={prefs.landing} onChange={e=>change({landing:e.target.value})}>
              {choices.landing.map(page=><option key={page}>{page}</option>)}
            </select>
          </details>
        </div>
        <label>On launch<select value={prefs.startup} onChange={e=>change({startup:e.target.value})}>
          {choices.startup.map(option=><option key={option}>{option}</option>)}
        </select></label>
        <p>{prefs.privateSession?'Private sessions start on Home.':launchHints[prefs.startup]}</p>
      </div>
    </section>
    <section><h2><History/>Continuity</h2><div className="account-glass">
      {toggle('restoreActivity',labels.restoreActivity,'Resume your previous discoveries.')}
      {toggle('restoreDrafts',labels.restoreDrafts,'Recover work you haven’t completed.')}
    </div></section>
    <section><h2><ShieldCheck/>Session privacy</h2><div className="account-glass">
      {toggle('privateSession',labels.privateSession,prefs.privateSession?'Enabled':'Disabled')}
      <p className="privacy-note">Pause recent activity tracking, continuity suggestions and synchronization on this device.</p>
    </div></section>
    <section><h2><SlidersHorizontal/>Manage</h2><div className="account-glass">
      <button className="account-row" onClick={()=>{if(confirm('Clear unfinished drafts?')){clearDrafts();tell('Unfinished drafts cleared')}}}><FileX/>Clear unfinished drafts</button>
      <button className="account-row" onClick={()=>{if(confirm('Clear recent activities?')){clearActivities();tell('Continue list cleared')}}}><History/>Clear recent activities</button>
      <button className="account-row" onClick={()=>{if(confirm('Reset personalization and shortcuts? Saved content and accounts will stay intact.'))change(personalDefaults)}}><RotateCcw/>Reset personalization</button>
    </div></section>
    <small role="status">{message}</small>
    <details className="account-glass extra-prefs"><summary>Shortcuts and more preferences</summary>
    <div className="personal-panel">
    {toggle('suggestShortcuts',labels.suggestShortcuts)}
    <section key={prefs.motion} className="personal-preview">
      <strong>Make Luminous yours</strong><p>See how your choices look as you adjust them.</p>
      <button className="personal-primary" onClick={()=>edit(true)}>Edit shortcuts</button>
      <button onClick={()=>change({shortcuts:personalDefaults.shortcuts})}>Reset shortcuts</button>
    </section>
    {editing&&<Editor ids={prefs.shortcuts} close={()=>edit(false)} save={shortcuts=>{change({shortcuts});edit(false)}}/>}
    {groups.map(([title,keys])=><section key={title}>
      <div className="personal-row"><h2>{title}</h2><button aria-label={'Reset '+title}
        onClick={()=>change(Object.fromEntries(keys.map(k=>[k,personalDefaults[k]])))}>Reset</button></div>
      <div className="account-glass">
        {keys.map(k=>choices[k]?<label className="personal-row" key={k}>{labels[k]}
          {k==='accent'&&<span className="accent-dot"/>}
          <select aria-label={labels[k]} value={prefs[k]} onChange={e=>change({[k]:e.target.value})}>
            {choices[k].map(v=><option value={v} key={v}>{names[v]||v[0].toUpperCase()+v.slice(1)}</option>)}
          </select></label>:<div key={k}>{toggle(k,labels[k])}</div>)}
      </div>
      {title==='Performance'&&<p>Battery saving reduces camera resolution and analysis frequency. Ultra uses more power.</p>}
    </section>)}
    {user&&!user.isLocal?<><div className="account-glass">{toggle('cloudSync','Sync across signed-in devices','Sync preferences, shortcuts, shopping drafts and collection names and references where available. Enable on each device. Newer cloud revisions win conflicts.')}</div>
        {prefs.cloudSync&&<><p role="status">{sync||'Enable sync on your other devices too.'}</p>
        <button onClick={()=>window.dispatchEvent(new Event('luminous-retry'))}>Retry sync</button></>}</>:<p>This session uses local storage. Cloud sync requires a cloud account.</p>}
    </div></details>
  </div>;
}
