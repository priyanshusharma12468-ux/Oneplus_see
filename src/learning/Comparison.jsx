import {useState} from 'react';
const units={g:['g',1],kg:['g',1000],gb:['GB',1],tb:['GB',1000],mah:['mAh',1],ah:['mAh',1000],w:['W',1],kw:['W',1000],hz:['Hz',1],mm:['mm',1],cm:['mm',10],h:['min',60],min:['min',1]};
function number(raw){
  const m=/^(\d+(?:\.\d+)?)\s*(kg|g|tb|gb|mah|ah|kw|w|hz|cm|mm|min|h)$/i.exec(raw);
  if(!m)return null;
  const [unit,factor]=units[m[2].toLowerCase()];
  return {unit,value:Number(m[1])*factor};
}
export default function Comparison({metrics}){
  const [confirmed,set]=useState(false);
  const pairs=metrics.flatMap(row=>{
    const a=number(row.itemA),b=number(row.itemB);
    if(!a||!b||a.unit!==b.unit||!Number.isFinite(a.value+b.value)||a.value+b.value===0)return [];
    return [{name:row.feature,a:a.value,b:b.value,unit:a.unit}];
  });
  if(!pairs.length)return null;
  return <details className="learning"><summary>Compare measurements</summary>
    <label><input style={{width:'auto'}} type="checkbox" checked={confirmed} onChange={e=>set(e.target.checked)}/> I checked both values against the product labels.</label>
    {confirmed&&<><small>Scan values · bars scaled to the larger measurement per row</small>
      {pairs.map(({name,a,b,unit})=><figure key={name}><strong>{name} ({unit})</strong>
        {[a,b].map((n,i)=><div key={i}>{i?'B':'A'} · {n}<div style={{height:8,borderRadius:6,width:n/Math.max(a,b)*100+'%',background:i?'#159582':'#7660df'}}/></div>)}</figure>)}</>}
  </details>;
}
