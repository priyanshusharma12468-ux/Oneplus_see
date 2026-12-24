import {useEffect,useRef} from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
export default function MathText({value}){
  const ref=useRef(null);
  useEffect(()=>{
    katex.render(value.slice(0,1200),ref.current,{trust:false,throwOnError:false,maxExpand:200,maxSize:8});
  },[value]);
  return <span className="learn-math" ref={ref}/>;
}
