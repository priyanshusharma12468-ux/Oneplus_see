import {Selection} from '../components/Selection.jsx';
import {createPortal} from 'react-dom';
import {useState} from 'react';
import {BottomSheet} from './BottomSheet.jsx';
import {currentOwner} from '../utils/identity.js';
import {folders,membership,storeFolders} from '../personal/catalog.js';
import {Folder,Check} from 'lucide-react';
import '../styles/folders.css';

import {folderIcons} from '../personal/folderIcons.js';
const tones=['blue','green','purple','pink','gold'];
export default function FolderSheet({item,edit,close,onSaved,beforeSave,covers=[]}){
  const [owner]=useState(currentOwner);
  const [list,setList]=useState(folders);
  const [ids,setIds]=useState(()=>list.filter(f=>f.items.includes(item)).map(f=>f.id));
  const [query,search]=useState('');
  const [draft,setDraft]=useState(edit||{name:'',description:'',tone:'blue',icon:0,items:[]});
  const [creating,create]=useState(!item);
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  async function submit(e){
    e.preventDefault();
    if(owner!==currentOwner()||busy)return;
    try{
      if(creating){
        const next={...draft,name:draft.name.trim(),id:draft.id||crypto.randomUUID()};
        if(!next.name||list.some(f=>f.id!==next.id&&f.name.toLowerCase()===next.name.toLowerCase()))throw Error('Choose a unique collection name.');
        const all=edit?list.map(f=>f.id===next.id?next:f):[...list,next];
        if(item){
          setList(all);setIds([...ids,next.id]);create(false);search('');fail('');
          setDraft({name:'',description:'',tone:'blue',icon:0,items:[]});return;
        }
        storeFolders(all,owner);
      }else{
        wait(true);
        if(ids.length)await beforeSave?.();
        storeFolders(membership(list,item,ids),owner);
      }
      onSaved?.();close();
    }catch(err){wait(false);fail(err.message)}
  }
  return createPortal(<BottomSheet open onClose={()=>{if(!busy)close()}} title={creating?edit?'Edit collection':'New collection':'Change collection'}>
    <form className="folder-form" onSubmit={submit}>
      {creating?<><input aria-label="Name" placeholder="Collection name" maxLength={48} required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
        <input aria-label="Description" placeholder="Description (optional)" maxLength={160} value={draft.description||''} onChange={e=>setDraft({...draft,description:e.target.value})}/>
        <div>{folderIcons.map((Icon,i)=><button type="button" key={i} aria-label={['Folder','Star','Heart','Book','Briefcase','Camera'][i]} aria-pressed={draft.icon===i} onClick={()=>setDraft({...draft,icon:i})}><Icon size={18}/></button>)}</div>
        <div>{tones.map(t=><button key={t} type="button" aria-label={t} aria-pressed={draft.tone===t} onClick={()=>setDraft({...draft,tone:t})}><Folder className="feature-icon" data-tone={t}/></button>)}</div>
        {!!covers.length&&<div className="choice-field">Cover<Selection label={'Cover'} value={draft.cover||''} onChange={nextValue=>setDraft({...draft,cover:nextValue})} variant={'search'}
          options={[{value:'',label:'Use icon'},...covers.map(c=>({value:c.key,label:c.title}))]}/></div>}
      </>:<>
        <input type="search" placeholder="Search collections" aria-label="Search collections" value={query} onChange={e=>search(e.target.value)}/>
        {list.filter(f=>f.name.toLowerCase().includes(query.toLowerCase())).map(f=><button key={f.id} type="button" aria-pressed={ids.includes(f.id)} onClick={()=>setIds(ids.includes(f.id)?ids.filter(id=>id!==f.id):[...ids,f.id])}><Folder className="feature-icon" data-tone={f.tone}/>{f.name}{ids.includes(f.id)&&<Check size={16}/>}</button>)}
        <button type="button" onClick={()=>create(true)}>+ New collection</button>
      </>}
      {error&&<small role="alert">{error}</small>}
      <button className="btn btn-primary" disabled={busy}>{creating?'Save collection':'Done'}</button>
    </form>
  </BottomSheet>,document.body)
}
