import {useState} from 'react';
import {Bookmark} from 'lucide-react';
import {Action,Choice,Feedback,Panel,Range,Toggle} from './Controls.jsx';
export default function DesignPreview(){
 const [on,set]=useState(false);
 return <main className="ui-preview"><h1>Design preview</h1>
 {['light','dark'].map(theme=><div key={theme} className="ui-panel" data-theme={theme} style={{background:'var(--bg-page)',color:'var(--text-primary)'}}>
 <Panel title={theme}><Action label="Save" variant="primary" onClick={()=>set(true)}/><Action icon={Bookmark} variant="icon" label="Bookmark" onClick={()=>set(!on)}/>
 <Choice label="Selected" active={on} onClick={()=>set(!on)}/><Toggle label="Enabled" checked={on} onChange={set}/><Range label="Level"/>
 <Feedback busy>Loading</Feedback><Feedback error retry={()=>set(false)}>Unavailable</Feedback>{on&&<Feedback>Saved</Feedback>}</Panel></div>)}</main>;
}
