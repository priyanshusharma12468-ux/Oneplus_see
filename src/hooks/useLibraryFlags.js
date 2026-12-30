import {useRef,useState} from 'react';
import {changeFlag} from '../services/libraryFlags.js';
import {currentOwner} from '../utils/identity.js';
import {play} from '../performance/animation.js';

export function animateFlag(button,active){
  const icon=button.querySelector('svg');
  play(icon,active
    ? [{transform:'scale(.8)'},{transform:'scale(1.24) rotate(-7deg)'},{transform:'scale(1)'}]
    : [{transform:'scale(1)'},{transform:'scale(.78)'},{transform:'scale(1)'}],
    {duration:active?230:160});
}

// Show feedback immediately. Writes to one record share its revision and must
// finish in order, while independent records can update in parallel.
export function useLibraryFlags(){
  const queues=useRef(new Map());
  const [pending,setPending]=useState({});
  async function write(kind,row,bucket,value){
    const owner=currentOwner();
    const key=kind+':'+(row.scanId||row.id);
    const previous=queues.current.get(key);
    setPending(old=>({...old,[key]:{...old[key],[bucket]:value}}));
    const request=Promise.resolve(previous).catch(()=>null).then(last=>{
      if(owner!==currentOwner())throw Error('Account changed');
      const input=last?{...row,flags:{...row.flags,...last.flags},revision:last.revision??row.revision}:row;
      return changeFlag(kind,input,bucket,value).then(result=>({
        ...result,flags:{...input.flags,...result.flags,[bucket]:value}
      }));
    });
    queues.current.set(key,request);
    try{return await request}
    finally{
      if(queues.current.get(key)===request)queues.current.delete(key);
      setPending(old=>{
        const next={...old,[key]:{...old[key]}};
        delete next[key][bucket];
        if(!Object.keys(next[key]).length)delete next[key];
        return next;
      });
    }
  }
  return {pending,write};
}
