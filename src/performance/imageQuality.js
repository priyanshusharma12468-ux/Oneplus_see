export function inspectPixels(data,width){
  let light=0,edges=0;
  const size=data.length/4;
  for(let i=0;i<size;i++){
    const green=data[i*4+1];
    light+=green;
    if(i>=width&&i%width)edges+=Math.abs(green-data[(i-1)*4+1])+Math.abs(green-data[(i-width)*4+1]);
  }
  if(light/size<32)return 'Low light. Try a brighter spot for more detail.';
  if(light/size>244)return 'Very bright image. Try reducing glare.';
  if(edges/size<7)return 'Few sharp edges. Check the focus before scanning.';
  return '';
}
export async function inspectImage(file,signal){
  if(!globalThis.createImageBitmap)return '';
  const bitmap=await createImageBitmap(file,{resizeWidth:128,resizeHeight:128});
  try{
    if(signal.aborted)return '';
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(bitmap,0,0,128,128);
    return inspectPixels(ctx.getImageData(0,0,128,128).data,128);
  }finally{bitmap.close()}
}
