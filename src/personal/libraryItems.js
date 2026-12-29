import {readList} from './catalog.js';
import {readTools} from '../interfaces/store.js';
import {loadShelf} from '../shopping/service.js';
import {readMind} from '../services/intelligence.js';
import {personalStorage,scoped} from '../utils/identity.js';

export function libraryItems(scans,chats){
  const items=[];
  for(const scan of scans){
    const id=scan.id||scan.scanId;
    const type=scan.comparison?'Comparison':scan.autoTranslation?'Translation':/ocr|extract text/i.test([scan.intent,scan.prompt,scan.category].join(' '))?'OCR':'Camera';
    items.push({kind:'scan',key:'scan:'+id,id,type,title:scan.title||type,image:scan.imageUrl,detail:[scan.category,scan.summary,scan.prompt,scan.directAnswer].join(' '),time:Date.parse(scan.createdAt),data:scan});
  }
  for(const c of chats)items.push({kind:'chat',key:'chat:'+c.id,id:c.id,type:'Conversation',title:c.title||'Conversation',time:Date.parse(c.updated_at),data:c});
  for(const s of readMind().solutions||[])items.push({kind:'answer',key:'answer:'+s.time,type:'AI answer',title:s.question,detail:s.answer,collection:s.collection,time:s.time,saved:s.saved!==false,liked:s.liked,data:s});
  let dates={};
  try{dates=JSON.parse(personalStorage().getItem(scoped('luminous.toolDates'))||'{}')||{}}catch{/* Legacy tool */}
  for(const t of readTools())items.push({kind:'tool',key:'tool:'+t.spec.id,id:t.spec.id,type:'Interactive tool',title:t.spec.plan.title,detail:t.spec.plan.tool,time:dates[t.spec.id],saved:true});
  for(const t of readList('lumio.translations.v1')){
    if(typeof t?.original!=='string')continue;
    items.push({kind:'translation',key:'translation:'+(t.savedAt||JSON.stringify([t.original,t.target,t.style])),type:'Translation',title:t.original.slice(0,80),detail:t.original+' '+t.translated,time:t.savedAt,saved:true,data:t});
  }
  const shelf=loadShelf();
  for(const r of shelf.saved)items.push({kind:'research',key:'research:'+r.at,type:'Product research',title:r.filters.category,detail:r.report.main.map(p=>p.model).join(' '),time:r.at,saved:true,data:r});
  for(const w of shelf.watch)items.push({kind:'product',key:'product:'+w.key,type:'Smart Buy',title:w.product.model,time:Date.parse(w.prices?.at(-1)?.at),collection:w.collection,saved:w.bookmark??true,liked:w.liked,data:w});
  return items;
}
