import {useEffect,useRef} from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
export default function MathText({value,display=false}){
  const ref=useRef(null);
  useEffect(()=>{
    katex.render(value.slice(0,1200),ref.current,{displayMode:display,trust:false,throwOnError:false,maxExpand:200,maxSize:8});
  },[value,display]);
  return <span className={display?'learn-math math-row':'learn-math'} ref={ref}/>;
}
