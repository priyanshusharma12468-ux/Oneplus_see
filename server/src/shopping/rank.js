import {joined,compact,norm,matches,contains} from '../../../shared/shopping.js';
export {rank} from '../../../shared/shopping.js';
import {z} from 'zod';

const field=z.string().trim().max(180).refine(s=>!/(?:https?:\/\/|www\.|javascript:)/i.test(s));
const term=field.refine(s=>s.length>0);
const terms=z.array(term).max(12).default([]);
const money=z.number().finite().min(1).max(1e9).multipleOf(.01);
export const requirements=z.object({
  category:field.default(''), min:money.nullish(), max:money.nullish(),
  onlyBrand:field.default(""),without:terms,brands:terms, exclude:terms, retailers:terms, must:terms, optional:terms,
  specs:z.array(z.object({name:term,value:field})).max(14).default([]),
  purpose:field.default(''), performance:field.default(''), years:z.number().int().min(1).max(50).nullish(),
  notes:z.string().trim().max(600).default(''), flexible:z.boolean().default(false),
  priority:z.enum(['Balanced','Value','Performance','Durability','Reviews','Battery']).default('Balanced'),
  region:z.enum(['IN','US','GB','AU','CA','DE']).default('IN'),
}).refine(r=>!r.max||!r.min||r.min<=r.max);
export const currencies={IN:'INR',US:'USD',GB:'GBP',AU:'AUD',CA:'CAD',DE:'EUR'};
const symbols={IN:'₹|INR|Rs\\.?',US:'US\\$|USD|\\$',AU:'AU?\\$|AUD',CA:'CA?\\$|CAD',GB:'£|GBP',DE:'€|EUR'};
export function amounts(text,region) {
  if(region==='DE'){
    const prices=[...text.matchAll(/(?:€|EUR)\s*([\d.,]+)|([\d.,]+)\s*(?:€|EUR)/gi)];
    return prices.flatMap(m=>{
      const amount=(m[1]||m[2]).replace(/[.,]$/,'');
      if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(amount))return [];
      const price=Number(amount.replaceAll('.','').replace(',','.'));
      return money.safeParse(price).success?[price]:[];
    });
  }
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
export function directPath(url){
  const u=new URL(url);
  return u.pathname!=='/'&&!/(?:^|\/)(?:s|search|results|stores?|redirect|url|collections?|category)(?:\/|$)/i.test(u.pathname)
    &&!['redirect','redirect_uri','url','destination'].some(k=>u.searchParams.has(k));
}
const id=z.number().int().nonnegative().max(99);
const fact=z.object({name:term,value:term,source:id});
const advice=z.string().trim().max(380).refine(s=>!/(?:https?:|www\.|₹|[$€£]|\b(?:INR|USD|GBP)\s*\d)/i.test(s));
export const candidate=z.object({
  brand:term,model:term,offers:z.array(z.object({source:id,price:money,store:term})).min(1).max(10),
  specs:z.array(fact).min(1).max(18),reviews:z.array(fact).max(5).default([]),
  fit:z.array(z.enum(['Performance','Build','Reliability','Longevity','Reviews','Battery'])).max(5).default([]),
  why:advice,avoid:advice,tradeoff:advice,benefit:advice,worth:advice
});
function capacityMatches(text,f){
  const tokens=norm(joined(text));
  const label=norm(f.name);
  const value=norm(joined(f.value));
  return contains(tokens,label+' '+value)||contains(tokens,value+' '+label)||
    (contains(tokens,label)&&contains(value,label));
}
export function verify(raw,records,r,reasons) {
  const parsed=candidate.safeParse(raw);
  if(!parsed.success) return;
  const p=parsed.data;
  const reject=key=>{reasons.add(key);return undefined};
  if(r.onlyBrand&&norm(p.brand)!==norm(r.onlyBrand))return reject('Required brand not confirmed');
  if(!norm(p.brand)||!norm(p.model)||!contains(p.model,p.brand)||compact(p.model).length<4||r.exclude.some(v=>contains(p.model,v))) return reject('Brand exclusions or unclear variant');
  const belongs=i=>{
    if(!records[i]||!matches(records[i].text,p.model))return false;
    const tail=norm(joined(records[i].text)).split(norm(joined(p.model)))[1]?.trim()||'';
    return !/^(?:pro|plus|max|ultra|lite|mini|se|fe|black|white|blue|green|red|silver|gold|grey|gray|[0-9]+(?:gb|tb))\b/.test(tail);
  };
  const sellers=new Map();
  // A general model mention cannot tie a different capacity or colour to the offer.
  const identifiers=text=>[...joined(text).matchAll(/\b(?:\d+(?:gb|tb)|black|silver|white|blue|red|green|gold|grey|gray)\b/gi)].map(m=>m[0].toLowerCase());
  const identity=new Set(identifiers(p.model));
  for(const {source,price,store} of p.offers){
    const rec=records[source];
    if(!belongs(source)||!secureUrl(rec.url)||!contains(rec.text,store)||!directPath(rec.url)) continue;
    if(identifiers(rec.text.split(' · ')[0]).some(id=>!identity.has(id)))continue;
    if(rec.store && (norm(rec.store)!==norm(store)||rec.price!==price)) continue;
    if(!rec.store){
      const seller=compact(store.replace(/\.(com|in|co\.uk|de|ca)$/i,''));
      if(!rec.host||seller.length<3||!rec.host.split('.').some(part=>compact(part)===seller))continue;
    }
    const prices=rec.store?[rec.price]:amounts(rec.text,r.region);
    if(prices.length!==1||prices[0]!==price||/sold out|not available|out of stock|unavailable|refurbished|\bused\b|\bemi\b|exchange|coupon|per month|starting at|up to|installment/i.test(rec.text))continue;
    if(price<(r.min||0)){reasons.add('Below minimum budget');continue}
    if(r.max&&price>r.max&&!r.flexible){reasons.add('Above maximum budget');continue}
    const key=norm(store);
    if(!sellers.has(key)||sellers.get(key).price>price)
      sellers.set(key,{store,price,url:rec.url,direct:!!rec.store,details:rec.details||[],images:rec.images||[],checked:rec.checked});
  }
  if(!sellers.size)return reject('No matching seller and price evidence in range');
  const supported=({source,value})=>belongs(source)&&identifiers(records[source].text).every(id=>!identity.size||identity.has(id))&&secureUrl(records[source].url)&&matches(records[source].text,value)
    && !/https?:|www\./i.test(value);
  const attach=f=>({...f,url:records[f.source].url});
  const specs=p.specs.filter(f=>supported(f)
    && (!/^(ram|storage)$/i.test(f.name)||capacityMatches(records[f.source].text,f))&&!/(?:without|lacks?|not|no|unsupported)\b/i.test(records[f.source].text)).map(attach);
  const reviews=p.reviews.filter(f=>supported(f)&&/review|customer|owner|buyer|critic|user/i.test(records[f.source].text)).map(attach);
  if(!specs.length)return reject('Missing specification evidence');
  if(r.without?.some(term=>[p.model,...specs.map(s=>s.value),...p.offers.map(o=>records[o.source]?.text||'')].some(text=>matches(text,term))))return reject('Excluded feature');
  for(const name of ['RAM','Storage','Colour','Color','Size']){
    const values=new Set(specs.filter(f=>norm(f.name)===norm(name)).map(f=>compact(f.value)));
    if(values.size>1)return reject('Conflicting variant details');
  }
  const facts=[p.model,...specs.map(f=>f.value)];
  const has=word=>facts.some(v=>matches(v,word));
  for(const feature of r.must)if(!has(feature)) return reject('Unconfirmed requirement · '+feature);
  for(const f of r.specs)if(f.value&&!specs.some(s=>norm(s.name)===norm(f.name)&&matches(s.value,f.value)))
    return reject('Unconfirmed '+f.name+' · '+f.value);
  return {...p,specs,reviews,offers:[...sellers.values()],key:[compact(p.model),...specs.filter(f=>/^(ram|storage|colour|color|size|model number|gpu|processor)$/i.test(f.name)).map(f=>norm(f.name)+':'+compact(f.value)).sort()].join('|')};
}
