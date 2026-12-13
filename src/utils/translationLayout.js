const clamp = (n, limit) => Math.max(0, Math.min(n, limit));
const overlaps = (a,b) => a.x < b.x+b.w+5 && b.x < a.x+a.w+5 &&
  a.y < b.y+b.h+5 && b.y < a.y+a.h+5;

// The uploaded image is the visible crop. Its origin can be outside the inset overlay.
export function placeTranslations(regions, frame, area, sizes, controls=[]) {
  const sources = regions.map(({box_2d:[top,left,bottom,right]}) => ({
    x:frame.left-area.left + left*frame.width/1000,
    y:frame.top-area.top + top*frame.height/1000,
    w:(right-left)*frame.width/1000, h:(bottom-top)*frame.height/1000,
  }));
  const taken=[...controls];
  return sources.map((box,index)=>{
    const {w,h}=sizes[index];
    if (!w || !h || w>area.width || h>area.height) return null;
    const cx=box.x+box.w/2, cy=box.y+box.h/2;
    const candidates=[];
    for (const side of [-1,1]) {
      const anchorX=cx+side*box.w/2;
      const idealX=anchorX+(side<0 ? -w-20 : 20);
      // Prefer a short horizontal connector, then fan out vertically in dense views.
      for(let offset=0;offset<area.height;offset+=12) {
        for(const shift of offset ? [-offset,offset] : [0]) {
          const x=clamp(idealX,area.width-w), y=clamp(cy-h/2+shift,area.height-h);
          const label={x,y,w,h};
          if(taken.some(other=>overlaps(label,other))) continue;
          const inside=overlaps(label,box);
          const endX=inside ? cx : anchorX;
          const endY=cy;
          const startX=x+clamp(endX-x,w), startY=y+clamp(endY-y,h);
          const length=Math.hypot(startX-endX,startY-endY);
          if(length<7) continue;
          const score=length+Math.abs(startY-endY)*0.65+
            sources.filter(other=>overlaps(label,other)).length*500;
          candidates.push({...label,startX,startY,endX,endY,score});
        }
      }
    }
    const best=candidates.sort((a,b)=>a.score-b.score)[0];
    if(!best) return null;
    taken.push(best);
    return best;
  });
}
