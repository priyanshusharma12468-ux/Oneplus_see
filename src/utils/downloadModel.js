import renderer from './seeScene.js?raw';

// Keep generated lesson text inert in both the HTML and script contexts.
export function downloadModel(id, model) {
  const title = model.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const data = JSON.stringify(model).replaceAll('<', '\\u003c');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>SeeThrough — ${title}</title>
  <style>body{margin:auto;max-width:680px;background:#071623;color:#dff7ff;font:16px/1.55 system-ui;padding:16px}
  canvas{width:100%;height:48vh;touch-action:none;background:radial-gradient(#16415c,#091722);border-radius:24px}
  button{background:#163247;color:inherit;border:1px solid #447689;border-radius:15px;padding:10px;margin:3px}
  button[aria-pressed=true]{border-color:#67e8f9;background:#245074}
  button[aria-pressed=true]::before{content:'✓ '}
  #components{display:flex;flex-wrap:wrap;max-height:25vh;overflow:auto}#components button{overflow-wrap:anywhere;max-width:100%}
  label{display:block}input{accent-color:#67e8f9;vertical-align:middle}small{color:#85d9ed}</style>
  <small>Luminous · SEETHROUGH · OFFLINE</small><h2>${title} · Conceptual model</h2>
  <canvas aria-label="Rotate by dragging. Pinch to zoom."></canvas>
  <div id="components" role="group" aria-label="Component"></div><button id="reset">Reset</button>
  <button id="play">Play / pause</button><button id="flow">Flow</button>
  <label>X-ray <input type="range" min="0" max="100" value="80" id="reveal"></label>
  <label>Explode <input type="range" min="0" max="100" value="0" id="spread"></label>
  <label>Section <input type="range" min="0" max="100" value="100" id="cut"></label>
  <p></p><script type="module">
  ${renderer}
  const model=${data};
  const state={id:${JSON.stringify(id)},parts:model.parts,shell:model.shell,focus:0,hidden:[],reveal:.8,spread:0,cut:1,step:4};
  const components=document.getElementById('components');
  model.parts.forEach((part,i)=>{
    const button=document.createElement('button');
    button.textContent=part.name;
    button.onclick=()=>{state.focus=i;update()};
    components.append(button);
  });
  const view=createScene(document.querySelector('canvas'),i=>{state.focus=i;update()});
  function update(){
    Array.from(components.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===state.focus)));
    const p=model.parts[state.focus];
    document.querySelector('p').textContent=[p.purpose,p.connection,p.engineering,'Material · '+p.material,state.flow?model.flow:''].join(' ');
    view.update(state);
  }
  for(const k of ['cut','spread','reveal']) document.getElementById(k).oninput=e=>{state[k]=+e.target.value/100;update()};
  for(const k of ['play','flow']) document.getElementById(k).onclick=()=>{state[k]=!state[k];update()};
  document.getElementById('reset').onclick=()=>view.reset();
  update();
  </script></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'SeeThrough-' + id + '.html';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
