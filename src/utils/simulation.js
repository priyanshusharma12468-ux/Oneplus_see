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

function trace(ctx, points, source=ctx.canvas) {
  ctx.beginPath();
  points.forEach(([x,y],i)=>{
    const px=x*source.width/1000, py=y*source.height/1000;
    if (!i) ctx.moveTo(px,py);
    else ctx.lineTo(px,py);
  });
  ctx.closePath();
}

// Keep the lossless image + mask + optional reference within the upload budget.
export function editSource(source) {
  const scale=Math.min(1,Math.sqrt(720000/(source.width*source.height)));
  if (scale===1) return source;
  const resized=canvas(Math.max(1,Math.floor(source.width*scale)),Math.max(1,Math.floor(source.height*scale)));
  resized.getContext('2d').drawImage(source,0,0,resized.width,resized.height);
  return resized;
}

export function selectionMask(source, points, transparent=false) {
  const mask = canvas(source.width,source.height);
  const ctx = mask.getContext('2d');
  ctx.fillStyle='black';
  ctx.fillRect(0,0,mask.width,mask.height);
  trace(ctx,points);
  if(transparent) ctx.globalCompositeOperation='destination-out';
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

const swatches = {
  red:'#cf3239', orange:'#ef812d', yellow:'#f2cc38', green:'#35905a', teal:'#138984',
  blue:'#3264d4', navy:'#193564', purple:'#7941bb', violet:'#824acd', pink:'#ef83ac',
  white:'#ededeb', black:'#222329', grey:'#88898c', gray:'#88898c', brown:'#855435',
  beige:'#dfceb2', cream:'#f6edd7', gold:'#ce9f31', silver:'#b9bfc8', cyan:'#28c2d1',
};

export function requestedColour(text) {
  const words = text.toLowerCase().match(/#[a-f0-9]{6}\b|[a-z]+/g) || [];
  for (const word of words.reverse()) {
    if (word.startsWith('#')) return word;
    if (Object.hasOwn(swatches,word)) return swatches[word];
  }
  return '';
}

// Map the average lightness to the chosen paint, keeping texture and highlights.
export function tintPixels(data, hex) {
  const rgb = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  let sum=0, weight=0;
  for (let i=0;i<data.length;i+=4) {
    const light = .2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    sum += light*data[i+3];
    weight += data[i+3];
    data[i] = light;
  }
  const average = sum/(weight || 1);
  for (let i=0;i<data.length;i+=4) {
    const delta = data[i]-average;
    for(let channel=0;channel<3;channel++) {
      const base = rgb[channel];
      const range = delta<0 ? base/(average+1) : (255-base)/(256-average);
      data[i+channel] = base + delta*(.38 + .62*Math.min(1.6,range));
    }
  }
}

export function localPreview(source, points, hex, reference) {
  const result=canvas(source.width,source.height);
  const ctx=result.getContext('2d');
  ctx.drawImage(source,0,0);
  const {left,right,top,bottom}=bounds(points);
  const x=Math.floor(left*source.width/1000), y=Math.floor(top*source.height/1000);
  const w=Math.ceil(right*source.width/1000)-x, h=Math.ceil(bottom*source.height/1000)-y;
  const layer=canvas(w,h);
  const brush=layer.getContext('2d');
  brush.save();
  brush.translate(-x,-y);
  trace(brush,points,source);
  brush.clip('evenodd');
  brush.resetTransform();
  if (reference) {
    const scale=Math.max(w/reference.width,h/reference.height);
    const rw=reference.width*scale, rh=reference.height*scale;
    brush.drawImage(reference,(w-rw)/2,(h-rh)/2,rw,rh);
  } else {
    brush.drawImage(source,-x,-y);
    const pixels=brush.getImageData(0,0,w,h);
    tintPixels(pixels.data,hex);
    brush.putImageData(pixels,0,0);
  }
  brush.restore();
  ctx.drawImage(layer,x,y);
  return result;
}
