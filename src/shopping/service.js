import {guestFetch} from '../services/guestAccess.js';
export {fields} from '../../shared/shopping.js';
import {storeSearches} from '../utils/smartBuy.js';
import {getApiBaseUrl,identityHeaders} from '../services/apiClient.js';
import {currentOwner,personalStorage,scoped} from '../utils/identity.js';
import {readMind,updateMind,remember} from '../services/intelligence.js';

export const markets={IN:'INR',US:'USD',GB:'GBP',CA:'CAD',AU:'AUD',DE:'EUR'};
export const blank={category:'',onlyBrand:'',without:[],min:null,max:null,must:[],optional:[],brands:[],exclude:[],retailers:[],
  priority:'Balanced',purpose:'',notes:'',performance:'',specs:[],years:null,region:'IN',flexible:false};
export function retailerLinks(filters){
  const {category,brands,must,specs,min,max,region}=filters;
  const query=[category,filters.onlyBrand||brands[0]||'',...must,...specs.map(s=>s.value)].map(s=>s.trim()).filter(Boolean).join(' ').slice(0,480);
  if(!query||!Object.hasOwn(markets,region))return [];
  const budget=[min&&'from '+markets[region]+' '+min,max&&'up to '+markets[region]+' '+max].filter(Boolean).join(' ');
  if(region==='IN'&&!min)return storeSearches(query,max);
  const domain={IN:'in',GB:'co.uk',US:'com',DE:'de',CA:'ca',AU:'com.au'}[region];
  const amz=new URL('https://www.amazon.'+domain+'/s');
  amz.searchParams.set('k',query);
  if(min)amz.searchParams.set('low-price',min);
  if(max)amz.searchParams.set('high-price',max);
  const terms=encodeURIComponent([query,budget].filter(Boolean).join(' '));
  return [{store:'Amazon',url:amz.href},...(region==='IN'?[{store:'Flipkart',url:'https://www.flipkart.com/search?q='+terms}]:[]),
    {store:'Google Shopping',url:'https://www.google.com/search?tbm=shop&gl='+region+'&q='+terms}];
}

export async function research(payload,signal,receive,file) {
  const owner=currentOwner();
  const headers=await identityHeaders();
  let body=JSON.stringify(payload);
  if(file){
    const {validateImageFile,optimizeImageForUpload}=await import('../utils/imageOptimizer.js');
    const valid=validateImageFile(file);
    if(!valid.valid)throw Error(valid.error);
    const photo=await optimizeImageForUpload(file,{signal});
    signal.throwIfAborted();
    if(!photo)throw Error('Could not read the product label.');
    const form=new FormData();
    form.append('payload',body);
    form.append('image',photo,'product');
    body=form;
  }
  const res=await guestFetch(getApiBaseUrl(),'/api/smart-buy/research',{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(58000)]),
    headers:file?headers:{...headers,'Content-Type':'application/json'},body});
  if(!res.ok){
    const error=await res.json().catch(()=>null);
    throw Error(res.status===429?'Research limit reached. Please try again later.':error?.error?.message||'Shopping research is unavailable.');
  }
  let buffer='',done=false;
  const decoder=new TextDecoder();
  if(!res.body?.getReader)throw Error('Live shopping needs a browser with streaming support.');
  const reader=res.body.getReader();
  try {
    for(;;){
      const chunk=await reader.read();
      if(owner!==currentOwner()||signal.aborted)throw new DOMException('Cancelled','AbortError');
      buffer+=decoder.decode(chunk.value,{stream:!chunk.done});
      const lines=buffer.split('\n');
      buffer=lines.pop();
      if(chunk.done&&buffer.trim())lines.push(buffer);
      for(const line of lines){
        if(!line.trim())continue;
        const part=JSON.parse(line);
        if(part.error)throw Error(part.error);
        if(typeof part.answer==='string'||part.main&&!part.partial)done=true;
        receive(part);
      }
      if(chunk.done)break;
    }
    if(!done)throw Error('Search interrupted. Retry for a complete ranking.');
  }finally{await reader.cancel().catch(()=>{})}
}

const key=()=>scoped('luminous.shopping.v1');
export function loadShelf(){
  const empty={watch:[],saved:[],history:[],rejected:[],enabled:false,alerts:false};
  try{
    const stored=JSON.parse(personalStorage().getItem(key()));
    const shelf={...empty,...stored};
    for(const list of ['saved','watch','history','rejected']){
      if(!Array.isArray(shelf[list]))shelf[list]=[];
    }
    shelf.history=shelf.history.filter(h=>Number.isFinite(h.at)&&h.at>Date.now()-7*86400000);
    if(!readMind().enabled){shelf.enabled=false;shelf.history=[];shelf.rejected=[]}
    if(shelf.history.length!==(stored?.history?.length||0)){
      try{storeShelf(shelf,currentOwner())}catch{/* Read-only storage still permits reopening saved items. */}
    }
    return shelf;
  }catch{return empty}
}
export function storeShelf(shelf,owner){
  if(owner!==currentOwner())return;
  personalStorage().setItem(key(),JSON.stringify(shelf));
}
export function shoppingMemory(shelf){
  const mind=readMind();
  if(!shelf.enabled||!mind.enabled)return [];
  return [...mind.items.filter(i=>i.kind==='shopping').slice(0,5).map(i=>i.text),
    ...shelf.watch.slice(0,4).map(i=>(i.liked?'Liked: ':'Saved: ')+i.product.model)];
}
export function recordChoice(title,text){
  if(readMind().enabled)updateMind(state=>remember(state,'shopping',title,text));
}
export function forgetShopping(){
  updateMind(state=>{state.items=state.items.filter(i=>i.kind!=='shopping')});
}

export function track(watch,products,region){
  const alerts=[];
  const next=watch.map(row=>{
    const product=products.find(p=>row.region===region&&p.key===row.product.key);
    if(!product||row.product.offers[0].checked===product.offers[0].checked)return row;
    const price=product.price;
    if(price<row.product.price&&(!row.target||price<=row.target))alerts.push(product.model);
    return {...row,product,prices:[...row.prices,{price,at:product.offers[0].checked}].slice(-30)};
  });
  return {watch:next,alerts};
}

export function comparisonScan(a,b,format,id='shopping-'+crypto.randomUUID()){
  const labels=new Map([...a.specs,...b.specs].map(s=>[s.name.toLowerCase(),s.name]));
  const value=(p,key)=>p.specs.find(s=>s.name.toLowerCase()===key)?.value||'Unknown';
  const item=p=>({name:p.model,subtitle:p.offers[0].store,pros:[p.benefit],cons:[p.tradeoff]});
  const verdict=a.price===b.price?'Same listed price.':(a.price<b.price?a.model:b.model)+' costs '+format(Math.abs(a.price-b.price))+' less.';
  const sources=[a,b].flatMap(p=>[...p.offers,...p.specs].filter(x=>x.url).map(x=>({url:x.url,title:p.model+' · '+(x.store||x.name),origin:'retrieved'})));
  return {id,scanId:id,sources,shoppingProducts:[a,b],title:a.model+' vs '+b.model,category:'product',qrChecked:true,
    imageUrl:a.offers[0].images?.[0],secondImageUrl:b.offers[0].images?.[0],summary:verdict,
    comparison:{itemA:item(a),itemB:item(b),winnerSide:'tie',comparisonType:'Shopping shortlist',verdict,
      metrics:[{feature:'Listed price',itemA:format(a.price),itemB:format(b.price)},
        ...[...labels].map(([key,feature])=>({feature,itemA:value(a,key),itemB:value(b,key)}))]}};
}
