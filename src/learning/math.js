import {parse} from 'mathjs';
const operations={'+':(a,b)=>b===undefined?a:a+b,'-':(a,b)=>b===undefined?-a:a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'^':(a,b)=>a**b};
const names=['cos','sin','tan','log','exp','abs','sqrt'];
export function expression(source){
  if(!/^[a-z0-9 +*/().^-]{1,160}$/i.test(source))throw Error('Unsupported expression');
  let variable=false;
  function visit(node){
    if(node.isParenthesisNode)return visit(node.content);
    if(node.isConstantNode&&Number.isFinite(node.value))return ()=>node.value;
    if(node.isSymbolNode){
      if(node.name==='pi')return ()=>Math.PI;
      if(node.name==='e')return ()=>Math.E;
      if(node.name==='x'||node.name==='a'){
        variable=true;
        return node.name==='x'?x=>x:(_,a)=>a;
      }
    }
    if(node.isOperatorNode&&Object.hasOwn(operations,node.op)){
      const [left,right]=node.args.map(visit);
      return (x,a)=>operations[node.op](left(x,a),right?.(x,a));
    }
    if(node.isFunctionNode&&node.fn.isSymbolNode&&names.includes(node.name)&&node.args.length===1){
      const arg=visit(node.args[0]);
      return (x,a)=>Math[node.name](arg(x,a));
    }
    throw Error('Unsupported expression');
  }
  const fn=visit(parse(source));
  return {fn,variable};
}
export function arithmetic(raw){
  const input=raw.trim().replace(/^(?:what is|evaluate|calculate|solve)\s+/i,'').replace(/[?=]$/,'').trim();
  if(!/^[\d .()+*/^-]{1,120}$/.test(input)||!/[+*/^-]/.test(input))return null;
  const value=expression(input).fn();
  if(!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)return null;
  return {input,value};
}
export function same(a,b){
  const left=expression(a),right=expression(b);
  if(left.variable||right.variable)return null;
  const x=left.fn(),y=right.fn();
  return Number.isFinite(x)&&Number.isFinite(y)?Math.abs(x-y)<=1e-12*Math.max(Math.abs(x),Math.abs(y)):null;
}
export function sample(functions,a,min,max,overlay='curve'){
  const fns=functions.map(s=>expression(s.replace(/^y\s*=\s*/,'')).fn);
  const points=[];
  const series=fns.map((fn,i)=>{
    const data=[];
    for(let k=0;k<=600;k++){
      const x=min+(max-min)*k/600,y=fn(x,a);
      data.push([x,Number.isFinite(y)&&Math.abs(y)<1e7?y:null]);
      if(!k||points.length>=32)continue;
      for(let j=-1;j<i;j++){
        const diff=t=>fn(t,a)-(j<0?0:fns[j](t,a));
        let lo=data[k-1][0],hi=x;
        if(diff(lo)===0||!(diff(lo)*diff(hi)<=0))continue;
        for(let n=0;n<36;n++){
          const mid=(lo+hi)/2;
          if(diff(lo)*diff(mid)<=0)hi=mid;else lo=mid;
        }
        if(Math.abs(diff(hi))<1e-6)points.push({name:j<0?'Root':'Intersection',value:[hi,fn(hi,a)]});
      }
    }
    return {name:functions[i],type:'line',showSymbol:false,data};
  });
  if(overlay!=='curve'){
    const fn=fns[0],dx=(max-min)/600;
    const values=series[0].data.map(([x,y])=>{
      const slope=(fn(x+.00001,a)-fn(x-.00001,a))/.00002;
      return [x,overlay==='slope'?(y!==null&&Number.isFinite(slope)?slope:null):null];
    });
    if(overlay==='area'){
      const zero=values.findIndex(([x])=>x===0);
      if(zero>=0){
        values[zero][1]=0;
        for(const direction of [-1,1]){
          for(let i=zero+direction;values[i];i+=direction){
            const j=i-direction,u=series[0].data[i][1],v=series[0].data[j][1];
            if(u===null||v===null||Math.abs(u-v)>1e4)break;
            values[i][1]=values[j][1]+direction*dx*(u+v)/2;
          }
        }
      }
    }
    series.push({type:'line',name:overlay==='area'?'Approx. integral':'Approx. slope',showSymbol:false,data:values});
  }
  return [...series,{type:'scatter',name:'Approx. roots & intersections',data:points}];
}
