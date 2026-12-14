import { Box3, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

import {quality} from '../performance/engine.js';
const defaultSegments=64;
const palette=[0x76d5ef,0xffae6b,0x978cff,0x51dec0,0xee87ab,0x88abff];

// Intersect radial rays with eight support planes per slice, then stitch the rings.
export function surface(rows,height,radius,samples=defaultSegments){
  const positions=[], indices=[];
  for(let j=0;j<rows;j++){
    for(let i=0;i<samples;i++){
      const a=i*2*Math.PI/samples;
      const [x,z]=radius(j,a);
      positions.push(x,height*(j/(rows-1)-.5),z);
      if(j){
        const k=j*samples+i, next=j*samples+(i+1)%samples;
        indices.push(k-samples,k,next, k-samples,next,next-samples);
      }
    }
  }
  const last=(rows-1)*samples;
  for(let i=1;i<samples-1;i++) indices.push(0,i,i+1,last,last+i+1,last+i);
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function hull(model,segments=64){
  return surface(model.profiles.length,model.ratio,(j,a)=>{
    const r=Math.min(...model.profiles[j].map((v,k)=>{
      const dot=Math.cos(a-k*Math.PI/4);
      return dot>0 ? Math.min(v,model.top[k])/dot : Infinity;
    }));
    return [Math.cos(a)*r,Math.sin(a)*r];
  },segments);
}

export function addPart(group,geometry,data){
  const color=palette[group.children.length%palette.length];
  const mesh=new Mesh(geometry,new MeshStandardMaterial({color,side:DoubleSide,roughness:.48,metalness:.18}));
  mesh.userData=data;
  mesh.name=data.name;
  group.add(mesh);
  return mesh;
}

// Export the complete assembled object independently of the current viewer controls.
export async function exportAssembly(root){
  const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');
  const copy=root.clone();
  copy.children.forEach(m=>{
    m.position.set(0,0,0);
    m.visible=true;
    m.material=m.material.clone();
    m.material.opacity=1;
    m.material.transparent=false;
    m.material.emissive.set(0);
    m.material.clippingPlanes=[];
  });
  try {
    const data=await new GLTFExporter().parseAsync(copy,{binary:true});
    return new Blob([data],{type:'model/gltf-binary'});
  } finally {
    copy.children.forEach(m=>m.material.dispose());
  }
}

export function buildScan(model){
  const root=new Group();
  const segments=quality().fps===30?24:quality().fps===60?40:64;
  const shell=hull(model,segments);
  addPart(root,shell,{name:model.name,group:'Exterior',material:model.material,purpose:model.evidence,source:'outline'});
  const box=new Box3().setFromObject(root);
  const dims=box.getSize(new Vector3());
  const mid=box.getCenter(new Vector3());
  for(const p of model.parts){
    const [w,h,d]=p.size.map((v,i)=>v*dims.getComponent(i));
    const power=.1+.9*p.roundness;
    const curve=v=>Math.sign(v)*Math.pow(Math.abs(v),power);
    const g=surface(3,h,(j,a)=>[w*curve(Math.cos(a))*p.taper[j]/2,d*curve(Math.sin(a))*p.taper[j]/2],segments);
    g.translate(...new Vector3(...p.centre).multiply(dims).add(mid).toArray());
    addPart(root,g,p);
  }
  return root;
}
