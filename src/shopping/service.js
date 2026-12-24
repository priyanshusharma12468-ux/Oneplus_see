import {storeSearches} from '../utils/smartBuy.js';
import {getApiBaseUrl,identityHeaders} from '../services/apiClient.js';
import {currentOwner,personalStorage,scoped} from '../utils/identity.js';
import {readMind,updateMind,remember} from '../services/intelligence.js';

export const markets={IN:'INR',US:'USD',GB:'GBP',CA:'CAD',AU:'AUD',DE:'EUR'};
export const blank={category:'',min:null,max:null,must:[],optional:[],brands:[],exclude:[],retailers:[],
  priority:'Balanced',purpose:'',notes:'',performance:'',specs:[],years:null,region:'IN',flexible:false};
export function fields(category) {
  const names=/laptop|computer|desktop/i.test(category)?'Processor,RAM,GPU,Storage,Display,Battery life,Weight,Refresh rate':
    /smartphone|mobile|iphone|^phone/i.test(category)?'Processor,RAM,Storage,Camera,Battery,Charging,Display,Software support':
    /headphone|earbud|headset|earphone/i.test(category)?'Noise cancellation,Battery life,Sound,Connectivity,Microphone,Audio codecs':'';
  return names?names.split(',').map(name=>({name,value:''})):[];
}

export function retailerLinks(filters){
  const {category,brands,must,specs,min,max,region}=filters;
  const query=[category,...brands.slice(0,1),...must,...specs.map(s=>s.value)].map(s=>s.trim()).filter(Boolean).join(' ').slice(0,480);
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

export async function research(payload,signal,receive) {
  const owner=currentOwner();
  const headers=await identityHeaders();
  const res=await fetch(getApiBaseUrl()+'/api/smart-buy/research',{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(58000)]),
    headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!res.ok){
    const error=await res.json().catch(()=>null);
    throw Error(error?.error?.message||'Shopping research is unavailable.');
  }
  let buffer='',done=false;
  const decoder=new TextDecoder();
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
        if(part.answer||part.main&&!part.partial)done=true;
        receive(part);
      }
      if(chunk.done)break;
    }
    if(!done)throw Error('Search interrupted. Retry for a complete ranking.');
  }finally{await reader.cancel().catch(()=>{})}
}

const key=()=>scoped('luminous.shopping.v1');
export function loadShelf(){
  const empty={watch:[],history:[],rejected:[],enabled:false,alerts:false};
  try{
    const shelf={...empty,...JSON.parse(personalStorage().getItem(key()))};
    if(!readMind().enabled){shelf.enabled=false;shelf.history=[];shelf.rejected=[]}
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
    ...shelf.watch.slice(0,4).map(i=>'Saved: '+i.product.model)];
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

export function comparisonScan(a,b,format){
  const labels=[...new Set([...a.specs,...b.specs].map(s=>s.name.toLowerCase()))];
  const value=(p,key)=>p.specs.find(s=>s.name.toLowerCase()===key)?.value||'Unknown';
  const item=p=>({name:p.model,subtitle:p.offers[0].store,pros:[p.benefit],cons:[p.tradeoff]});
  const verdict=a.price===b.price?'Same listed price.':(a.price<b.price?a.model:b.model)+' costs '+format(Math.abs(a.price-b.price))+' less.';
  return {id:'shopping-'+crypto.randomUUID(),title:a.model+' vs '+b.model,category:'product',qrChecked:true,
    imageUrl:a.offers[0].images[0],secondImageUrl:b.offers[0].images[0],summary:verdict,
    comparison:{itemA:item(a),itemB:item(b),winnerSide:'tie',comparisonType:'Shopping shortlist',verdict,
      metrics:[{feature:'Listed price',itemA:format(a.price),itemB:format(b.price)},
        ...labels.map(key=>({feature:key,itemA:value(a,key),itemB:value(b,key)}))]}};
}
