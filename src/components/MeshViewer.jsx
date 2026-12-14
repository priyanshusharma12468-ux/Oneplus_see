import { Canvas, useThree } from '@react-three/fiber';
import { Component, useEffect, useRef, useState } from 'react';
import { Box3, Group, LoadingManager, Plane, Raycaster, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {quality,subscribeQuality,metrics} from '../performance/engine.js';
import { addPart, buildScan, exportAssembly } from '../utils/scanMesh.js';

const labels={colmap:'COLMAP · reconstructed surface',outline:'Multi-view estimate',visible:'Visible · estimated shape',inferred:'Inferred · unverified',generated:'Generated · unverified'};
const exterior=p=>p.source==='outline'||p.source==='colmap';
const defaults={focus:0,hidden:[],alone:false,spread:0,cut:100,xray:35};
async function generated(blob){
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const bytes=await blob.arrayBuffer();
  const header=new DataView(bytes);
  if(header.getUint32(0,true)!==0x46546c67)throw new Error('Expected GLB');
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,header.getUint32(12,true))));
  if(meta.buffers?.length!==1 || meta.buffers[0].uri || meta.images?.length || meta.extensionsRequired?.length ||
    meta.accessors?.some(a=>a.count>1000000) || meta.nodes?.length>100) throw new Error('Unsupported mesh');
  const manager=new LoadingManager().setURLModifier(()=>{throw new Error('External resources disabled');});
  const {scene}=await new GLTFLoader(manager).parseAsync(bytes,'');
  const root=new Group();
  scene.updateMatrixWorld();
  scene.traverse(obj=>{
    if(!obj.isMesh) return;
    const info=obj.userData;
    const saved=Object.hasOwn(labels,info.source) && ['name','group','purpose'].every(k=>typeof info[k]==='string');
    addPart(root,obj.geometry.clone().applyMatrix4(obj.matrixWorld),saved?{
      name:info.name,group:info.group,source:info.source,purpose:info.purpose,
      material:typeof info.material==='string'?info.material:''
    }:obj.name==='COLMAP_Exterior'?{
      name:'Outer surface',source:'colmap',group:'Exterior',
      purpose:'Reconstructed from matching features across photos. Gaps, background fragments and scale errors are possible.'
    }:{
      name:'Part '+(root.children.length+1),group:'Generated geometry',source:'generated',
      purpose:'Estimated from the front photo. Part identity and material are unverified.'
    });
    obj.geometry.dispose();
    obj.material.dispose();
  });
  if(!root.children.length) throw new Error('Empty mesh');
  return root;
}

function setup({gl:renderer,camera,scene,invalidate,setDpr},root,choose){
  const canvas=renderer.domElement;
  renderer.localClippingEnabled=true;
  root.position.set(0,0,0);
  root.scale.setScalar(1);
  const box=new Box3().setFromObject(root);
  const size=box.getSize(new Vector3()).length();
  const centre=box.getCenter(new Vector3());
  const directions=root.children.map((m,i)=>{
    const v=new Box3().setFromObject(m).getCenter(new Vector3()).sub(centre);
    if(v.length()<size*.06) v.set(Math.cos(i*2.4),Math.sin(i*2.4),0);
    return v.normalize();
  });
  root.scale.setScalar(2/size);
  root.position.copy(centre).multiplyScalar(-2/size);
  camera.position.set(1.25,.7,3.2);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;
  controls.minDistance=.5;
  controls.maxDistance=10;
  controls.update();
  controls.saveState();
  let raf=0,last=0;
  function render(now){
    raf=0;
    if(document.hidden)return;
    if(now-last<1000/quality().fps-1){draw();return;}
    last=now;
    invalidate();
  }
  function draw(){if(!raf&&!document.hidden)raf=requestAnimationFrame(render);}
  const off=subscribeQuality(p=>{setDpr(Math.min(devicePixelRatio,p.dpr));draw();});
  document.addEventListener('visibilitychange',draw);
  controls.addEventListener('change',draw);
  scene.onAfterRender=()=>{
    const {render:stats,memory}=renderer.info;
    Object.assign(metrics,{calls:stats.calls,triangles:stats.triangles,textures:memory.textures});
  };
  const plane=new Plane(new Vector3(-1,0,0),1);
  let start;
  canvas.onpointerdown=e=>{start=e;};
  canvas.onpointerup=e=>{
    if(!start || Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>6)return;
    const r=canvas.getBoundingClientRect(), ray=new Raycaster();
    ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera);
    const hits=ray.intersectObjects(root.children.filter(m=>m.visible && m.material.opacity>.05))
      .filter(h=>!h.object.material.clippingPlanes.length || plane.distanceToPoint(h.point)>=0);
    const hit=hits.find(h=>h.object.material.opacity>.75) || hits[0];
    if(hit)choose(root.children.indexOf(hit.object));
  };
  return {
    update({focus,hidden,alone,spread,cut,xray}){
      plane.constant=cut/50-1;
      root.children.forEach((m,i)=>{
        m.visible=alone ? focus===i : !hidden.includes(i);
        m.position.copy(directions[i]).multiplyScalar(alone?0:size*spread/180);
        const mat=m.material;
        mat.opacity=alone?1:exterior(m.userData)||m.userData.source==='visible'?1-xray/100:1;
        mat.transparent=mat.opacity<1;
        mat.depthWrite=!mat.transparent;
        mat.emissive.set(i===focus?0x164068:0);
        mat.clippingPlanes=cut===100?[]:[plane];
      });
      draw();
    },
    reset(){controls.reset();draw();},
    dispose(){
      canvas.onpointerdown=canvas.onpointerup=null;
      document.removeEventListener('visibilitychange',draw);
      off();cancelAnimationFrame(raf);
      Object.assign(metrics,{calls:0,triangles:0,textures:0});
      scene.onAfterRender=()=>{};controls.dispose();
    }
  };
}

function Assembly({root,viewRef,settings,set}){
  const get=useThree(state=>state.get);
  useEffect(()=>{
    const instance=setup(get(),root,i=>set(prev=>({...prev,focus:i})));
    viewRef.current=instance;
    return ()=>{instance.dispose();viewRef.current=null;};
  },[get,root,viewRef,set]);
  useEffect(()=>{viewRef.current?.update(settings);},[viewRef,settings,root]);
  return <>
    <ambientLight color={0xe2ecff} intensity={1.6}/>
    <directionalLight position={[3,5,4]} intensity={3}/>
    <primitive object={root} dispose={null}/>
  </>;
}

class GraphicsBoundary extends Component{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<p role="alert">WebGL unavailable. You can still download the model.</p>:this.props.children;}
}

export default function MeshViewer({model,blob,onlineSave}){
  const viewRef=useRef();
  const [root,setRoot]=useState(null);
  const [settings,set]=useState(defaults);
  const [error,fail]=useState('');
  const {focus,hidden,alone}=settings;
  const patch=change=>set(prev=>({...prev,...change}));
  useEffect(()=>{
    let closed=false,group;
    const release=g=>g.children.forEach(m=>{m.geometry.dispose();m.material.dispose();});
    (blob?generated(blob):Promise.resolve(buildScan(model))).then(g=>{
      if(closed) return release(g);
      group=g;
      setRoot(g);

    }).catch(()=>{if(!closed)fail('Could not display this model. Check WebGL support.');});
    return ()=>{closed=true;if(group)release(group);};
  },[model,blob]);

  const [exporting,setExporting]=useState(false);
  async function save(online=false){
    if(exporting)return;
    setExporting(true);
    fail('');
    try{
      const file=online && blob ? blob.slice(0,blob.size,'model/gltf-binary') : await exportAssembly(root);
      if(online){
        if(file.size>4000000)return fail('Online saves support files up to 4 MB. Download this model instead.');
        await onlineSave(file);
        return;
      }
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download='Luminous-'+(parts.some(exterior)?'360':'parts')+'.glb';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch{fail('Could not export the model.');}
    finally{setExporting(false);}
  }
  const parts=root?.children.map(m=>m.userData);
  const part=parts?.[focus];
  return <>
    <div className="mesh-stage">
      {root && <GraphicsBoundary><Canvas frameloop="demand" camera={{fov:40,near:.01,far:100}}
        dpr={Math.min(devicePixelRatio,quality().dpr)} gl={{antialias:true,alpha:true}}
        aria-label="3D model. Drag to rotate, pinch to zoom or tap a part.">
        <Assembly root={root} viewRef={viewRef} settings={settings} set={set}/>
      </Canvas></GraphicsBoundary>}
    </div>
    {parts && onlineSave && <button disabled={exporting} onClick={()=>save(true)}>Save privately to my account</button>}
    {parts && blob && <p>{parts.some(p=>p.source==='colmap')?
      (parts.length>1?'COLMAP exterior · AI parts fitted approximately':'COLMAP exterior only · No generated parts'):
      parts.some(p=>p.source==='outline')?'Multi-view estimate · Hidden parts are hypothetical.':'No COLMAP exterior in this model.'}</p>}
    {error && <p role="alert">{error}</p>}
    {part && <>
      <div className="mesh-row">
        <button onClick={()=>{set(defaults);viewRef.current?.reset();}}>Reset</button>
        <button disabled={exporting} onClick={()=>save()}>Save 3D model · GLB</button>
      </div>
      <div className="mesh-card">
        <small>{labels[part.source]}</small>
        <h3>{part.name}</h3><p>{part.purpose}</p>
        {part.material && <p>Estimated material · {part.material}</p>}
        <div className="mesh-row">
          <button aria-pressed={alone} onClick={()=>patch({alone:!alone})}>{alone?'Show assembly':'Isolate part'}</button>
          <button disabled={alone} onClick={()=>patch({hidden:hidden.includes(focus)?hidden.filter(i=>i!==focus):[...hidden,focus]})}>{hidden.includes(focus)?'Show':'Hide'}</button>
        </div>
      </div>
      {Object.entries({spread:'Explode',cut:'Cross-section',...(parts.some(exterior) && {xray:'X-ray'})}).map(([key,title])=>
        <label key={key} className="mesh-slider">{title}<input type="range" disabled={alone && key!=='cut'} value={settings[key]} onChange={e=>patch({[key]:+e.target.value})}/></label>)}
      <details open><summary>Architecture · {parts.length} parts</summary>
        {[...new Set(parts.map(p=>p.group))].map(group=><section key={group}>
          <h4>{group}</h4>
          {parts.map((p,i)=>p.group===group && <button key={i} aria-pressed={i===focus} onClick={()=>patch({focus:i})}>
            {p.name} · {hidden.includes(i)?'Hidden':labels[p.source]}</button>)}
        </section>)}
      </details>
    </>}
  </>;
}
