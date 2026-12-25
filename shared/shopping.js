export const norm=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
export const compact=s=>norm(s).replaceAll(' ','');
export const contains=(s,v)=>norm(v)&&(' '+norm(s)+' ').includes(' '+norm(v)+' ');
export const joined=s=>s.replace(/(\d)\s+(?=(?:[kmgt]b|mhz|ghz|hz|mah|kg|inch|mm|cm|mp|w)\b)/gi,'$1');
export const matches=(text,value)=>contains(joined(text),joined(value));
const relevant={Battery:/battery|endurance|playback/i,Performance:/performance|processor|speed|gpu|cpu|power|throughput|latency|battery|ram/i,
  Build:/build|material|construction|protection|frame|fabric/i,
  Reliability:/reliab|warranty|durability|failure/i,Longevity:/support|update|lifespan|warranty|repair/i};
export function rank(list,r) {
  const unique=new Map();
  for(const item of list) {
    const eligible=item.offers.filter(o=>Number.isFinite(o.price)&&o.price>0&&o.price>=(r.min||0)&&(r.flexible||!r.max||o.price<=r.max));
    if(!eligible.length)continue;
    const old=unique.get(item.key);
    let offers=[...eligible,...(old?.offers||[])].sort((a,b)=>a.price-b.price)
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
    if(r.must.length||r.specs.some(f=>f.value))add('Specifications',25,1,'All required filters supported');
    const documented=p.offers.some(o=>o.direct);
    add('Listing evidence',15,documented?1:0.5,documented?'Structured seller offer':'Cited price only');
    const available=p.offers.some(o=>o.details?.some(s=>/\bin stock\b/i.test(s)));
    if(available)add('Stock',5,1,'Seller reports in stock');
    add('Budget',15,r.max?Math.min(1,r.max/p.price):1,r.max&&p.price>r.max?'Optional stretch':'Within limits');
    add('Value',r.priority==='Value'?35:12,floor/p.price,'Lowest qualifying price ÷ this price');
    if(prefs.length)add('Preferences',20,prefs.filter(a=>a[1]).length/prefs.length,prefs.map(([v,hit])=>(hit?'✓ ':'– ')+v).join(', '));
    for(const name of [...Object.keys(relevant),'Reviews']){
      const proof=name==='Reviews'?p.reviews[0]:p.specs.find(f=>relevant[name].test(f.name+' '+f.value));
      const focus=r.priority===name||(r.priority==='Durability'&&['Build','Reliability','Longevity'].includes(name));
      const weight=focus?25:name==='Longevity'&&r.years?18:name==='Performance'&&(r.performance||/computer|laptop|phone|gaming/i.test(r.category))?16:
        name==='Build'&&/chair|furniture|clothing|sofa/i.test(r.category)?16:6;
      const hit=proof&&p.fit?.includes(name);
      add(name,proof?weight:0,hit?1:0,hit?proof.value:proof?'No confirmed advantage':'Unknown · excluded');
    }
    p.score=Math.round(1000*parts.reduce((a,b)=>a+b.points,0)/parts.reduce((a,b)=>a+b.weight,0))/10;
    p.parts=parts;
  }
  const sorted=all.sort((a,b)=>b.score-a.score||a.price-b.price);
  const main=sorted.filter(p=>!r.max||p.price<=r.max).slice(0,10);
  const stretch=sorted.filter(p=>r.flexible&&r.max&&p.price>r.max).slice(0,3);
  for(const p of [...main,...stretch]) p.badges=[];
  if(main.length){
    main[0].badges.push(main.length>1?'Highest match':'Meets filters');
    if(main.length>1){
      const choose=fn=>main.reduce((a,b)=>fn(b)>fn(a)?b:a);
      choose(p=>-p.price).badges.push('Budget pick');

      for(const [key,label] of [['Battery','Battery pick'],['Performance','Performance pick'],['Longevity','Long-term pick']]){
        const points=p=>p.parts.find(c=>c.name===key).points;
        const best=choose(points);
        if(points(best)&&main.some(p=>points(p)<points(best)))best.badges.push(label);
      }

    }
  }
  return {main,stretch};
}

export const presets=[
  [/headphones?|earbuds?|headset|earphone|airpods/i,'Noise cancellation,Battery life,Sound quality,Connectivity,Microphone,Audio codecs,Comfort'],
  [/laptop|computer|desktop|macbook|notebook/i,'Processor,RAM,GPU,Storage,Display,Battery life,Weight,Refresh rate,Build quality,Upgradeability,Warranty'],
  [/smartphone|mobile|iphone|\bphones?\b/i,'Processor,RAM,Storage,Camera,Battery,Charging,Display,Software support,Network compatibility'],
  [/clothes|clothing|apparel|jeans|shirt|dress|trousers|jacket/i,'Size,Material,Colour,Fit,Style,Occasion'],
  [/shoes?|sneakers?|boots?/i,'Size,Material,Colour,Fit,Activity,Sole'],
  [/television|\btv\b|monitor/i,'Display,Size,Resolution,Refresh rate,Ports,Warranty']
];
export function fields(category,existing=[]){
  const names=presets.find(([re])=>re.test(category))?.[1].split(',')||[];
  const filled=existing.filter(f=>!names.length||f.value||names.some(n=>norm(n)===norm(f.name)));
  return [...filled,...names.filter(name=>!filled.some(f=>norm(f.name)===norm(name))).map(name=>({name,value:''}))].slice(0,14);
}

// Extract explicit caps even when the language service cannot respond.
export function budgetFrom(text,region){
  const match=text.match(/\b(under|below|less than|up to|maximum|max|budget(?: of)?|within|at most)\s*:?\s*(₹|inr|rs\.?|usd|cad|aud|gbp|eur|[$£€])?\s*([\d,.]+)\s*(k\b|lakhs?\b|lacs?\b)?/i);
  if(!match)return {};
  const [,word,currency,raw,scale]=match;
  const market={'₹':'IN',inr:'IN',rs:'IN','rs.':'IN','£':'GB',gbp:'GB','€':'DE',eur:'DE',cad:'CA',aud:'AU',usd:'US'};
  if(currency&&(currency==='$'?!['US','CA','AU'].includes(region):market[currency.toLowerCase()]!==region))
    return {error:'Choose the matching market before applying this budget.'};
  if(!scale&&/^\s*(?:gb|tb|mah|hours?|years?|kg|inch|hz|mp|watts?)\b/i.test(text.slice(match.index+match[0].length)))return {};
  const number=raw.replace(/[.,]$/,'');
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(number))
    return {error:'Check the price grouping and decimals.'};
  const value=Number(number.replaceAll(',',''))*(scale?(/^k$/i.test(scale)?1000:100000):1);
  const max=(Math.round(value*100)-(/^(under|below|less than)$/i.test(word)?1:0))/100;
  return max>=1&&max<=1e9?{max,phrase:match[0]}:{error:'Enter a valid positive budget.'};
}

export function localRequest(text,r){
  const cap=budgetFrom(text,r.region);
  if(cap.error)return cap;
  const max=cap.max?Math.min(cap.max,r.max||Infinity):r.max;
  if(max&&r.min>max)return {error:'Maximum must be at least the minimum.'};
  const [name,purpose]=text.replace(cap.phrase||'','').replace(/^(?:find(?: me)?|recommend|show me|suggest)\s+(?:a |an )?/i,'').split(/\s+for\s+/i);
  const category=name.trim().slice(0,180)||r.category;
  return {...r,category,max,purpose:purpose?.trim().slice(0,180)||r.purpose,specs:fields(category,r.specs)};
}

// Narrow only the current shortlist. Never infer an unknown feature or broaden a cap.
export function refine(text,filters,products){
  const q=text.trim().replace(/[?.!]$/,'');
  const cap=budgetFrom(q,filters.region);
  const brand=q.match(/^only (?:show )?([\w-]+)(?: laptops?| phones?| smartphones?| headphones?)?$/i)?.[1];
  const ram=q.match(/\bram\b.*?\b(\d{1,3})\s*gb\b/i)?.[1];
  const omit=q.match(/^(?:remove|exclude) (?:products with )?([\w-]+)(?: displays?)?$/i)?.[1];
  const cheaper=/^(?:show me |find )?cheaper (?:alternatives|options)$/i.test(q);
  const next={...filters};
  if(brand&&!/^(?:laptops?|phones?|smartphones?|headphones?)$/i.test(brand))next.onlyBrand=brand;
  else if(ram){
    next.specs=[{name:'RAM',value:ram+' GB'},...filters.specs.filter(f=>norm(f.name)!=='ram')].slice(0,14);
    next.must=filters.must.filter(v=>!/^\d+\s*gb\s+ram$/i.test(v));
  }else if(omit)next.without=[...new Set([...(filters.without||[]),omit])];
  else if(cheaper&&products.length)next.max=Math.min(filters.max||Infinity,Math.round(products[0].price*100-1)/100);
  else if(cap.max&&/^(?:show (?:me )?(?:products )?|find )?(?:under|below|less than|up to|within|maximum|max|budget)/i.test(q)&&q.endsWith(cap.phrase))next.max=Math.min(filters.max||Infinity,cap.max);
  else return null;
  if((next.max!=null&&next.max<(next.min||1))||next.without?.length>12)return null;
  const eligible=products.filter(p=>(!brand||norm(p.brand)===norm(brand))&&
    (!ram||p.specs.some(f=>norm(f.name)==='ram'&&matches(f.value,ram+' GB')))&&
    (!omit||![p.model,...p.specs.map(f=>f.value)].some(v=>matches(v,omit))));
  return {next,...rank(eligible,next)};
}
