import {Search} from 'lucide-react';
import {Motion} from './Motion.jsx';

export function Action({icon:Icon,label,variant='secondary',...props}){
 return <button type="button" className={'ui-action '+variant} aria-label={label} {...props}>
   {Icon&&<Icon size={20} aria-hidden/>}{variant!=='icon'&&label}
 </button>;
}
export function FieldSearch({label,value,onChange,placeholder=label,submit,children}){
 return <form role="search" className="home-find" onSubmit={e=>{e.preventDefault();submit?.()}}>
   <label><Search aria-hidden/><input type="search" enterKeyHint="search" aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/></label>
   {children}
 </form>;
}
export function Feedback({children,retry,busy=false,error=false}){
 return <div className="ui-feedback" role={error?'alert':'status'}>
   {busy&&<progress aria-label="Working"/>}{children}
   {retry&&<Action label="Retry" onClick={retry}/>}
 </div>;
}
export function Panel({title,children}){
 return <Motion as="section" effect="reveal" className="ui-panel"><h2>{title}</h2>{children}</Motion>;
}
export function Choice({label,active,onClick}){
 return <Action label={label} aria-pressed={active} onClick={onClick}/>;
}
export function Range({label,...props}){
 return <label className="ui-range">{label}<input type="range" {...props}/></label>;
}
export function Toggle({label,checked,onChange}){
 return <button type="button" className="ui-action" role="switch" aria-checked={checked} onClick={()=>onChange(!checked)}>{label} · {checked?'On':'Off'}</button>;
}
