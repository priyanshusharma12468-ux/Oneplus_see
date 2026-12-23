import { Mesh, OrthographicCamera, Points, Scene, WebGLRenderer } from 'three';
import { tubeGeometry } from './LogoGeometryEngine.js';
import { liquidGlass } from './LiquidGlassMaterial.js';
import { createMorph } from './MorphingController.js';
import { frameGuard } from './PerformanceManager.js';

export function startStage(canvas, size, quality, control, ready, fallback) {
  const ultra = quality==='ultra';
  const renderer = new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,ultra ? 2 : 1.5));
  renderer.setSize(size,size,false);
  renderer.debug.onShaderError = fallback;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,.1,6);
  camera.position.z=3;
  const material=liquidGlass(ultra);
  const tube=new Mesh(tubeGeometry(ultra),material);
  tube.frustumCulled=false;
  scene.add(tube);
  let motes;
  if (ultra) {
    const shader=liquidGlass(true);
    shader.defines.MOTES=1;
    shader.uniforms=material.uniforms;
    motes=new Points(tubeGeometry(false,9,1),shader);
    motes.geometry.setIndex(null);
    motes.frustumCulled=false;
    scene.add(motes);
  }
  const uniforms=material.uniforms;
  const morph=createMorph();
  const guard=frameGuard();
  let last=0, id, lastTap, cost=0, stopped=false, rotation=0;
  function frame(now) {
    if (stopped) return;
    if (guard(now,cost)) { fallback(); return; }
    cost=0;
    const {state,tap,amplitude}=control.current;
    const fps=state==='idle' ? 18 : ultra ? 40 : 30;
    if (!last || now-last>=1000/fps-1) {
      const first=!last;
      const dt=first?0:(now-last)/1000;
      last=now;
      const start=performance.now();
      if (tap!==lastTap && tap) morph.tap();
      lastTap=tap;
      morph.advance(state,dt,amplitude);
      uniforms.phase.value=morph.phase;
      uniforms.ripple.value=morph.ripple;
      for (let i=0;i<4;i++) {
        uniforms.shape.value[i]=morph.values[i];
        uniforms.lightState.value[i]=morph.values[i+4];
      }
      rotation+=((state==='generating'?Math.sin(morph.phase)*.82:0)-rotation)*Math.min(1,dt*6);
      tube.rotation.y=rotation;
      if (motes) {
        motes.rotation.y=rotation;
        motes.visible=morph.values[1]>.42;
      }
      try { renderer.render(scene,camera); } catch { fallback(); return; }
      cost=performance.now()-start;
      if (first) ready();
    }
    id=requestAnimationFrame(frame);
  }
  function lost(event) { event.preventDefault(); fallback(); }
  canvas.addEventListener('webglcontextlost',lost);
  id=requestAnimationFrame(frame);
  return ()=>{
    stopped=true;
    cancelAnimationFrame(id);
    canvas.removeEventListener('webglcontextlost',lost);
    for (const object of scene.children) {
      object.geometry.dispose();
      object.material.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
