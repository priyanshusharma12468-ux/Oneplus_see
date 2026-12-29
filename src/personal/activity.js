import {shortcuts} from '../../shared/personal.js';
import {z} from 'zod';
import {requirements} from '../../shared/filters.js';
import {currentOwner,personalStorage,scoped} from '../utils/identity.js';
import {loadUserPreferences} from '../utils/preferences.js';
import {loadScanCollections} from '../utils/scanCollections.js';
import {loadLocalScans} from '../utils/localScans.js';

const key=()=>scoped('luminous.continue.v1');
const id=z.string().regex(/^[\w-]{1,128}$/);
const text=z.string().max(4000).default('');
const schema=z.object({id:z.string().max(180),title:z.string().max(180),at:z.number(),created:z.number(),
 scroll:z.number().min(0).max(1e7).default(0),opened:z.array(z.number().int().nonnegative()).max(40).default([]),
 data:z.discriminatedUnion('kind',[
  z.object({kind:z.literal('chat'),conversation:id.optional(),scan:id.optional(),draft:text}),
  z.object({kind:z.literal('history'),tab:z.enum(['all','inside','compare','saved','translate','liked','important','folders','tools']),query:text}),
  z.object({kind:z.literal('results'),scan:id,expanded:z.boolean()}),
  z.object({kind:z.literal('tools'),tool:id,saved:z.boolean(),values:z.unknown().optional()}),
  z.object({kind:z.literal('shopping'),filters:requirements,query:z.string().max(1200),question:z.string().max(1200),
    panel:z.enum(['Search','Watchlist','History']),collection:z.string().max(40),selected:z.array(text).max(2),
    reportAt:z.number().optional(),chat:z.boolean().default(false)}),
  z.object({kind:z.literal('pair'),keys:z.array(text).length(2),region:z.enum(['US','GB','DE','AU','CA','IN']),priority:text}),
  z.object({kind:z.literal('compare'),mode:z.enum(['single','two','dual','separate']),draft:text})
 ])});
export const enabled=(p=loadUserPreferences())=>p.restoreActivity&&!p.privateSession;
export const activityId=d=>d.kind+':'+(d.conversation||d.tool||d.scan||d.tab||'current');
function read(k,fallback){
  try{return JSON.parse(personalStorage().getItem(k))??fallback}catch{return fallback}
}
function all(){
  const rows=read(key(),[]);
  return Array.isArray(rows)?rows.slice(0,20).flatMap(v=>{
    const row=schema.safeParse(v);
    return row.success&&activityId(row.data.data)===row.data.id?[row.data]:[];
  }):[];
}
function write(rows,notify=true){
  try{
    personalStorage().setItem(key(),JSON.stringify(rows.slice(0,20)));
    if(notify)globalThis.window?.dispatchEvent?.(new CustomEvent('luminous-activity',{detail:notify}));
  }catch{/* Storage unavailable */}
}
export function dismiss(id){write(all().filter(r=>r.id!==id),id==='shopping:current')}
export function clearActivities(){write([])}
function strip(d){
  if(['shopping','compare','pair'].includes(d.kind)||(d.kind==='chat'&&!d.conversation)||(d.kind==='tools'&&!d.saved))return null;
  return {...d,draft:'',query:'',values:undefined};
}
export function clearDrafts(){
  write(all().map(r=>({...r,data:strip(r.data)})).filter(r=>r.data));
}
export function rememberActivity(data,title,ui={},owner=currentOwner()){
  const p=loadUserPreferences();
  if(owner!==currentOwner()||!enabled(p))return;
  const value=p.restoreDrafts?data:strip(data);
  if(!value)return;
  const id=activityId(value),rows=all(),at=Date.now();
  const next=schema.safeParse({id,title:String(title).slice(0,180),at,created:rows.find(x=>x.id===id)?.created||at,data:value,...ui});
  if(next.success)write([next.data,...rows.filter(x=>x.id!==id)],data.kind==='shopping');
}
export function recent(){
  const p=loadUserPreferences();
  if(!enabled(p))return [];
  const rows=all(),cutoff=Date.now()-7*86400000,scans=loadLocalScans();
  const protectedIds=new Set(Object.values(loadScanCollections()).flat());
  const deleted=read(scoped('osee_deleted_scan_ids_v1'),[]);
  const tools=read(scoped('luminous.tools.v1'),[]);
  const kept=rows.filter(({data:d,created})=>{
    if(!p.restoreDrafts&&!strip(d))return false;
    if(d.kind==='pair'){
      const shelf=read(scoped('luminous.shopping.v1'),{});
      const keys=new Set();
      for(const w of Array.isArray(shelf?.watch)?shelf.watch:[])if(w?.region===d.region)keys.add(w.product?.key);
      for(const s of Array.isArray(shelf?.saved)?shelf.saved:[]){
        if(s?.filters?.region!==d.region)continue;
        for(const list of [s.report?.main,s.report?.stretch])if(Array.isArray(list))for(const p of list)keys.add(p?.key);
      }
      if(!d.keys.every(k=>keys.has(k)))return false;
    }
    if(d.scan){
      const scan=scans.find(s=>s.id===d.scan&&!s.metadataOnly);
      if(deleted.includes?.(d.scan)||!scan||(!protectedIds.has(d.scan)&&!(Date.parse(scan.createdAt)>cutoff)))return false;
    }
    if(d.kind==='tools'&&d.saved&&!tools.some?.(t=>t.spec?.id===d.tool))return false;
    return created>cutoff;
  });
  if(kept.length!==rows.length)write(kept,false);
  return p.restoreDrafts?kept:kept.map(r=>({...r,data:strip(r.data)}));
}
export function cloudShopping(){
  const row=recent().find(x=>x.data.kind==='shopping');
  return row?{...row,scroll:0,opened:[],data:{...row.data,selected:[],reportAt:undefined,collection:'',panel:'Search',chat:false}}:null;
}
export function restoreShopping(raw){
  const other=all().filter(x=>x.data.kind!=='shopping');
  const row=schema.safeParse(raw);
  if(raw===null)write(other,false);
  else if(row.success&&row.data.id==='shopping:current'&&row.data.data.kind==='shopping'&&row.data.created>Date.now()-604800000)
    write([row.data,...other].sort((a,b)=>b.at-a.at),false);
}
export function resume(id){return id?recent().find(r=>r.id===id):undefined}
export function destination(row){
  const d=row.data;
  const path={pair:'/compare',chat:'/chat'+(d.conversation?'/'+d.conversation:''),shopping:'/shopping',tools:'/chat',history:'/history',results:'/results/'+d.scan,compare:'/scan'}[d.kind];
  const params=new URLSearchParams({resume:row.id});
  if(d.kind==='tools')params.set('library','1');
  if(d.kind==='history')params.set('tab',d.tab);
  if(d.kind==='compare'){params.set('mode','compare');params.set('idle','1')}
  if(d.kind==='chat'&&d.scan)params.set('scanId',d.scan);
  return path+'?'+params;
}
export function usage(kind){
  const p=loadUserPreferences();
  if(!enabled(p)||!p.suggestShortcuts)return;
  try{
    if(kind==='auto')kind='camera';
    if(!Object.hasOwn(shortcuts,kind))return;
    const k=scoped('luminous.usage'),counts=read(k,{});
    counts[kind]=(counts[kind]||0)+1;
    personalStorage().setItem(k,JSON.stringify(counts));
  }catch{/* Optional */}
}
export function suggested(ids){
  const counts=read(scoped('luminous.usage'),{})||{};
  return Object.keys(counts).filter(k=>Object.hasOwn(shortcuts,k)&&counts[k]>=3&&!ids.includes(k)).sort((a,b)=>counts[b]-counts[a])[0];
}
