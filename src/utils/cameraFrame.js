// Match object-fit: cover, with digital zoom centred on the visible frame.
export function cameraFrame(width, height, ratio, portrait, zoom = 1) {
  const [long,short] = ratio === '16:9' ? [16,9] : [4,3];
  const [x,y] = portrait ? [short,long] : [long,short];
  const unit = Math.max(1, Math.floor(Math.min(width/x, height/y)));
  const w = unit*x, h = unit*y;
  const sw = w/zoom, sh = h/zoom;
  return { w, h, sw, sh, sx:(width-sw)/2, sy:(height-sh)/2 };
}

// Use separate entry and exit thresholds to prevent flicker near the boundary.
export function brightScene(pixels, wasBright) {
  let total=0, highlights=0;
  const count=pixels.length/4;
  for(let i=0;i<pixels.length;i+=4) {
    const light=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
    total+=light;
    if (light>230) highlights++;
  }
  return total/count >= (wasBright ? 146 : 175) || highlights/count >= (wasBright ? .08 : .16);
}

// Single-frame tone mapping. Keep the same curve in the SVG preview and JPEG.
export const toneCurve = [0,.17,.30,.42,.53,.64,.75,.85,.96];
const toneTable = Uint8ClampedArray.from({length:256},(_,i)=>{
  const p=i/255*(toneCurve.length-1);
  const k=Math.min(Math.floor(p),toneCurve.length-2);
  return 255*(toneCurve[k]+(p-k)*(toneCurve[k+1]-toneCurve[k]));
});
export function toneMap(pixels) {
  for(let i=0;i<pixels.length;i+=4) {
    pixels[i]=toneTable[pixels[i]];
    pixels[i+1]=toneTable[pixels[i+1]];
    pixels[i+2]=toneTable[pixels[i+2]];
  }
}
