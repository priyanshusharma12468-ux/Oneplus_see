import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {choices,personalDefaults} from '../../shared/personal.js';
import {useAuth} from '../context/authContextValue.js';
import {saveUserPreferences} from '../utils/preferences.js';
import {clearActivities,clearDrafts} from './activity.js';
import {Editor} from './Home.jsx';

const groups=[
 ['Appearance',['theme','accent']],['Typography',['typeScale']],['Motion and glass',['motion','glass']],
 ['Touch and sound',['hapticsEnabled','shutterFeedback','buttonFeedback','successFeedback','soundEffectsEnabled']],
 ['Startup',['landing','startup']],['Continuity',['restoreActivity','restoreDrafts','suggestShortcuts','privateSession']],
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
    <Link to="/home">Open home and recent activities →</Link>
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
      {title==='Startup'&&<p>Show home overrides the landing page. Camera waits for a tap on startup.</p>}
      {title==='Continuity'&&<>
        <p>Private sessions pause Continue, shortcut usage tracking and synchronization on this device.</p>
        <button onClick={()=>{clearDrafts();tell('Unfinished drafts cleared')}}>Clear drafts</button>
        <button onClick={()=>{clearActivities();tell('Continue list cleared')}}>Clear recent activities</button>
        {user&&!user.isLocal?<><div className="account-glass">{toggle('cloudSync','Sync across signed-in devices','Sync preferences, shortcuts, shopping drafts and collection names and references where available. Enable on each device. Newer cloud revisions win conflicts.')}</div>
        {prefs.cloudSync&&<><p role="status">{sync||'Enable sync on your other devices too.'}</p>
        <button onClick={()=>window.dispatchEvent(new Event('luminous-retry'))}>Retry sync</button></>}</>:<p>This session uses local storage. Cloud sync requires a cloud account.</p>}
      </>}
    </section>)}
    <button onClick={()=>{if(confirm('Reset personalization and shortcuts? Saved content and accounts will stay intact.'))change(personalDefaults)}}>Reset all personalization</button>
    <small role="status">{message}</small>
  </div>;
}
