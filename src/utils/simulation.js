// Use the same normalized coordinates for the overlay, provider mask and final composite.
export const clamp = (n, low = 0, high = 1000) => Math.max(low, Math.min(high, n));

export function bounds(points) {
  const x = points.map(p => p[0]), y = points.map(p => p[1]);
  return { left: Math.min(...x), top: Math.min(...y), right: Math.max(...x), bottom: Math.max(...y) };
}

export function hasArea(points) {
  if (!points || points.length < 3) return false;
  const area = points.reduce((sum, [x,y], i) => {
    const [a,b] = points[(i+1)%points.length];
    return sum + x*b - y*a;
  },0);
  return Math.abs(area) >= 800;
}

export function transformSelection(start, [x,y]) {
  const { action, origin: [ox,oy], points } = start;
  if (action === 'Box') return [[ox,oy],[x,oy],[x,y],[ox,y]];
  if (action === 'Outline') {
    const [a,b] = points.at(-1);
    if (Math.hypot(x-a,y-b) > 4) points.push([x,y]);
    return [...points];
  }
  const { left, top, right, bottom } = bounds(points);
  if (action === 'resize') {
    const sx = clamp(right+x-ox-left, Math.min(20,1000-left), 1000-left)/(right-left);
    const sy = clamp(bottom+y-oy-top, Math.min(20,1000-top), 1000-top)/(bottom-top);
    return points.map(([a,b])=>[left+(a-left)*sx,top+(b-top)*sy]);
  }
  const dx=clamp(x-ox,-left,1000-right), dy=clamp(y-oy,-top,1000-bottom);
  return points.map(([a,b])=>[a+dx,b+dy]);
}

function canvas(width, height) {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return el;
}

export async function loadCanvas(url, max = 1440) {
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { throw new Error('Could not open the photo. Try a JPEG or PNG.'); }
  const scale = Math.min(1, max / Math.max(image.naturalWidth,image.naturalHeight));
  const result = canvas(Math.max(1,Math.round(image.naturalWidth*scale)), Math.max(1,Math.round(image.naturalHeight*scale)));
  result.getContext('2d').drawImage(image,0,0,result.width,result.height);
  return result;
}

export function encode(source, format='image/jpeg', quality=0.9) {
  return new Promise((resolve,reject)=>source.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('Could not prepare the image.')),
    format,quality
  ));
}

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach(([x,y],i)=>{
    const px=x*ctx.canvas.width/1000, py=y*ctx.canvas.height/1000;
    if (!i) ctx.moveTo(px,py);
    else ctx.lineTo(px,py);
  });
  ctx.closePath();
}

export function selectionMask(source, points) {
  const mask = canvas(source.width,source.height);
  const ctx = mask.getContext('2d');
  ctx.fillStyle='black';
  ctx.fillRect(0,0,mask.width,mask.height);
  trace(ctx,points);
  ctx.fillStyle='white';
  ctx.fill('evenodd');
  return encode(mask,'image/png');
}

export async function applyEdit(source, blob, points) {
  if (!blob?.type?.startsWith('image/')) throw new Error('No edited image was returned.');
  const url = URL.createObjectURL(blob);
  try {
    const edited = await loadCanvas(url,2048);
    const result = canvas(source.width,source.height);
    const ctx = result.getContext('2d');
    ctx.drawImage(source,0,0);
    ctx.save();
    trace(ctx,points);
    ctx.clip('evenodd');
    ctx.drawImage(edited,0,0,result.width,result.height);
    ctx.restore();
    return result;
  } finally { URL.revokeObjectURL(url); }
}
