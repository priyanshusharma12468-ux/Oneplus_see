import {z} from 'zod';

const field=z.string().trim().max(180);
const term=field.min(1);
const terms=z.array(term).max(12).default([]);
const money=z.number().finite().positive().max(1e9).multipleOf(.01);
export const requirements=z.object({
  category:field.default(''), min:money.nullish(), max:money.nullish(),
  brands:terms, exclude:terms, retailers:terms, must:terms, optional:terms,
  specs:z.array(z.object({name:term,value:field})).max(14).default([]),
  purpose:field.default(''), performance:field.default(''), years:z.number().int().min(1).max(50).nullish(),
  notes:z.string().trim().max(600).default(''), flexible:z.boolean().default(false),
  priority:z.enum(['Balanced','Value','Performance','Durability','Reviews']).default('Balanced'),
  region:z.enum(['IN','US','GB','AU','CA','DE']).default('IN'),
}).refine(r=>!r.max||!r.min||r.min<=r.max);
export const currencies={IN:'INR',US:'USD',GB:'GBP',AU:'AUD',CA:'CAD',DE:'EUR'};
const symbols={IN:'₹|INR|Rs\\.?',US:'US\\$|USD|\\$',AU:'AU?\\$|AUD',CA:'CA?\\$|CAD',GB:'£|GBP',DE:'€|EUR'};
export function amounts(text,region) {
  const re=new RegExp('(?<![a-z])(?:'+symbols[region]+')\\s*(\\d[\\d,.]*)(?![\\d,.]|\\s*(?:k\\b|lakh|/\\s*mo))','gi');
  return [...text.matchAll(re)].flatMap(m=>{
    const value=m[1].replace(/[.,]$/,'');
    if(!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(value))return [];
    const price=Number(value.replaceAll(',',''));
    return money.safeParse(price).success?[price]:[];
  });
}
export function secureUrl(value) {
  try {
    const u=new URL(value);
    if (u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^[\w.-]+\.[a-z]{2,}$/i.test(u.hostname)
      && !/\.local$|\.internal$/.test(u.hostname) && u.href.length<=3000) return u.href;
  } catch { /* discard malformed provider links */ }
}
const id=z.number().int().nonnegative().max(99);
const fact=z.object({name:term,value:term,source:id});
const advice=z.string().trim().max(380).refine(s=>!/(?:https?:|www\.|₹|[$€£]|\b(?:INR|USD|GBP)\s*\d)/i.test(s));
export const candidate=z.object({
  brand:term,model:term,offers:z.array(z.object({source:id,price:money,store:term})).min(1).max(10),
  specs:z.array(fact).min(1).max(18),reviews:z.array(fact).max(5).default([]),
  fit:z.array(z.enum(['Performance','Build','Reliability','Longevity','Reviews'])).max(5).default([]),
  why:advice,avoid:advice,tradeoff:advice,benefit:advice,worth:advice
});
const norm=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
const compact=s=>norm(s).replaceAll(' ','');
const contains=(s,v)=>norm(v)&&(' '+norm(s)+' ').includes(' '+norm(v)+' ');
const joined=s=>s.replace(/(\d)\s+(?=(?:[kmgt]b|mhz|ghz|hz|mah|kg|inch|mm|cm|mp|w)\b)/gi,'$1');
const matches=(text,value)=>contains(joined(text),joined(value));
const relevant={Performance:/performance|processor|speed|gpu|cpu|power|throughput|latency|battery|ram/i,
  Build:/build|material|construction|protection|frame|fabric/i,
  Reliability:/reliab|warranty|durability|failure/i,Longevity:/support|update|lifespan|warranty|repair/i};
export function verify(raw,records,r,reasons) {
  const parsed=candidate.safeParse(raw);
  if(!parsed.success) return;
  const p=parsed.data;
  const reject=key=>{reasons.add(key);return undefined};
  if(!norm(p.brand)||!norm(p.model)||!contains(p.model,p.brand)||compact(p.model).length<4||r.exclude.some(v=>contains(p.model,v))) return reject('Brand exclusions or unclear variant');
  const belongs=i=>{
    if(!records[i]||!matches(records[i].text,p.model))return false;
    const tail=norm(joined(records[i].text)).split(norm(joined(p.model)))[1]?.trim()||'';
    return !/^(?:pro|plus|max|ultra|lite|mini|se|fe|[0-9]+(?:gb|tb))\b/.test(tail);
  };
  const sellers=new Map();
  for(const {source,price,store} of p.offers){
    const rec=records[source];
    if(!belongs(source)||!secureUrl(rec.url)||!contains(rec.text,store)) continue;
    if(rec.store && (norm(rec.store)!==norm(store)||rec.price!==price)) continue;
    if(!rec.store){
      const seller=compact(store.replace(/\.(com|in|co\.uk|de|ca)$/i,''));
      if(!rec.host||seller.length<3||!rec.host.split('.').some(part=>compact(part)===seller))continue;
    }
    const prices=amounts(rec.text,r.region);
    if(prices.length!==1||prices[0]!==price||/out of stock|unavailable|refurbished|\bused\b|\bemi\b|exchange|coupon|per month|starting at|up to|installment/i.test(rec.text))continue;
    if(price<(r.min||0)){reasons.add('Below minimum budget');continue}
    if(r.max&&price>r.max&&!r.flexible){reasons.add('Above maximum budget');continue}
    const key=norm(store);
    if(!sellers.has(key)||sellers.get(key).price>price)
      sellers.set(key,{store,price,url:rec.url,direct:!!rec.store,details:rec.details||[],images:rec.images||[],checked:rec.checked});
  }
  if(!sellers.size)return reject('No matching seller and price evidence in range');
  const supported=({source,value})=>belongs(source)&&matches(records[source].text,value)
    && !/https?:|www\./i.test(value);
  const attach=f=>({...f,url:records[f.source].url});
  const specs=p.specs.filter(f=>supported(f)
    && (!/^(ram|storage)$/i.test(f.name)||contains(records[f.source].text,f.name))&&!/(?:without|lacks?|not|no|unsupported)\b/i.test(records[f.source].text)).map(attach);
  const reviews=p.reviews.filter(f=>supported(f)&&/review|customer|owner|buyer|critic|user/i.test(records[f.source].text)).map(attach);
  if(!specs.length)return reject('Missing specification evidence');
  const facts=[p.model,...specs.map(f=>f.value)];
  const has=word=>facts.some(v=>matches(v,word));
  for(const feature of r.must)if(!has(feature)) return reject('Unconfirmed requirement · '+feature);
  for(const f of r.specs)if(f.value&&!specs.some(s=>norm(s.name)===norm(f.name)&&matches(s.value,f.value)))
    return reject('Unconfirmed '+f.name+' · '+f.value);
  return {...p,specs,reviews,offers:[...sellers.values()],key:compact(p.model)};
}

export function rank(list,r) {
  const unique=new Map();
  for(const item of list) {
    const old=unique.get(item.key);
    let offers=[...item.offers,...(old?.offers||[])].sort((a,b)=>a.price-b.price)
      .filter((a,i,all)=>all.findIndex(b=>norm(a.store)===norm(b.store))===i);
    if(r.max && offers[0].price<=r.max)offers=offers.filter(o=>o.price<=r.max);
    unique.set(item.key,{...item,offers,price:offers[0].price});
  }
  const all=[...unique.values()];
  const floor=Math.min(...all.map(p=>p.price));
  for(const p of all){
    const facts=[p.model,...p.specs.map(s=>s.value)];
    const prefs=[
      ...r.optional.map(v=>[v,facts.some(f=>matches(f,v))]),
      ...(r.brands.length?[['Preferred brand',r.brands.some(b=>contains(p.brand,b))]]:[]),
      ...(r.retailers.length?[['Preferred store',p.offers.some(o=>r.retailers.some(s=>contains(o.store,s)))]]:[])
    ];
    const parts=[];
    const add=(name,weight,ratio,reason)=>parts.push({name,weight,points:weight*ratio,reason});
    add('Specifications',25,1,'All required filters supported');
    add('Budget',15,r.max?Math.min(1,r.max/p.price):1,r.max&&p.price>r.max?'Optional stretch':'Within limits');
    add('Value',r.priority==='Value'?35:12,floor/p.price,'Lowest qualifying price ÷ this price');
    if(prefs.length)add('Preferences',20,prefs.filter(a=>a[1]).length/prefs.length,prefs.map(([v,hit])=>(hit?'✓ ':'– ')+v).join(', '));
    for(const name of [...Object.keys(relevant),'Reviews']){
      const proof=name==='Reviews'?p.reviews[0]:p.specs.find(f=>relevant[name].test(f.name+' '+f.value));
      const focus=r.priority===name||(r.priority==='Durability'&&['Build','Reliability','Longevity'].includes(name));
      const weight=focus?25:name==='Longevity'&&r.years?18:name==='Performance'&&(r.performance||/computer|laptop|phone|gaming/i.test(r.category))?16:
        name==='Build'&&/chair|furniture|clothing|sofa/i.test(r.category)?16:6;
      const hit=proof&&p.fit.includes(name);
      add(name,weight,hit?1:0,hit?proof.value:'No supported advantage');
    }
    p.score=Math.round(100*parts.reduce((a,b)=>a+b.points,0)/parts.reduce((a,b)=>a+b.weight,0));
    p.parts=parts;
  }
  const sorted=all.sort((a,b)=>b.score-a.score||a.price-b.price);
  const main=sorted.filter(p=>!r.max||p.price<=r.max).slice(0,10);
  const stretch=sorted.filter(p=>r.flexible&&r.max&&p.price>r.max).slice(0,3);
  for(const p of [...main,...stretch]) p.badges=[];
  if(main.length){
    main[0].badges.push('Best overall');
    if(main.length>1){
      const choose=fn=>main.reduce((a,b)=>fn(b)>fn(a)?b:a);
      choose(p=>-p.price).badges.push('Budget pick');
      choose(p=>p.score/p.price).badges.push('Best value');
      for(const [key,label] of [['Performance','Performance pick'],['Longevity','Long-term pick']]){
        const points=p=>p.parts.find(c=>c.name===key).points;
        const best=choose(points);
        if(points(best))best.badges.push(label);
      }
      const premium=choose(p=>p.price);
      if(premium.score>=main[0].score-5&&premium.price>floor)premium.badges.push('Premium pick');
      main[1].badges.push('Best alternative');
    }
  }
  return {main,stretch};
}
