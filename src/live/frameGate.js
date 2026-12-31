// Compare against the last *sent* thumbnail, so slow movement accumulates.
export function sceneChanged(previous, current, elapsed) {
  if(!previous || previous.length!==current.length || elapsed>=8000)return true;
  let changed=0,total=0;
  for(let i=0;i<current.length;i+=4){
    const delta=(Math.abs(current[i]-previous[i])+Math.abs(current[i+1]-previous[i+1])+
      Math.abs(current[i+2]-previous[i+2]))/3;
    if(delta>=22)changed++;
    total+=delta;
  }
  const pixels=current.length/4;
  return changed>=pixels*.05 || total>=pixels*10;
}
