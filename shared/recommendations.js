function clean(s){
 return String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
export function destination(url){
 try{
   const u=new URL(url);
   if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return '';
   const host=u.hostname.replace(/^(www|m)\./,'');
   if(['youtube.com','youtu.be'].includes(host)){
     const id=host==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1];
     if(id)return 'video:'+id;
   }
   for(const key of [...u.searchParams.keys()])if(/^(utm_|gclid$|fbclid$)/i.test(key))u.searchParams.delete(key);
   u.searchParams.sort();
   return host+u.pathname.replace(/\/$/,'')+u.search+u.hash;
 }catch{return ''}
}
export function unique(items,{videos=false}={}){
 const keys=new Set();
 return (Array.isArray(items)?items:[]).filter(item=>{
   let key;
   if(typeof item==='string'){
     key=clean(item);
     const platform=key.match(/\b(youtube|amazon|flipkart|google)\b/)?.[0];
     if(platform&&/^(?:watch|search|explore|find|open|show|see|view|buy|go to|youtube|google|amazon|flipkart)\b/.test(key)){
       if(videos&&platform==='youtube')return false;
       key='action:'+platform;
     }
   }else if(item?.url||item?.href)key=destination(item.url||item.href);
   else key=item?.id||item?.key||clean(item?.title);
   if(!key||keys.has(key))return false;
   keys.add(key);return true;
 });
}
export function scanIntent(q){
 if(!q?.trim())return ['Identification','Identify visible evidence.'];
 for(const [pattern,label,instruction] of [
  [/\b(compare|versus|vs)\b/i,'Comparison','Compare only supported differences and report unknowns.'],
  [/\b(buy|purchase|price|worth|budget)\b/i,'Buying advice','Lead with fit for the stated budget. Never infer price or exact variant from appearance.'],
  [/\b(error|fix|broken|fails?|not working)\b/i,'Troubleshooting','Separate observations from possible causes. Start with safe reversible checks.'],
  [/\b(translate|language)\b/i,'Translation','Translate visible text and mark unreadable portions.'],
  [/\b(solve|calculate|equation|math)\b/i,'Solution','Give the result first and verify with concise steps.'],
  [/\b(good for|suitable|should i|recommend|for me)\b/i,'Personal advice','Give a conditional verdict for this use case. Identify missing specifications and one practical next step.'],
  [/\b(how (to|do i)|use|install)\b/i,'Instructions','Use numbered steps and state prerequisites.'],
  [/\b(technical|specs|engineering|coding)\b/i,'Technical explanation','Distinguish specifications on the label from assumptions.'],
  [/\b(explain|why|teach|learn)\b/i,'Explanation','Explain the key idea with one useful example.']
 ])if(pattern.test(q))return [label,instruction];
 return ['Visual answer','Answer the specific question before background details.'];
}
