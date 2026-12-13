// A small orthographic renderer shared by the app and the single-file offline viewer.
// Coordinates are in model space, with positive Z facing the viewer.
export function createScene(canvas, onSelect) {
  const ctx = canvas.getContext('2d');
  const tau = Math.PI * 2;
  const { sin, cos } = Math;
  const colours = ['#309aac', '#f9af54', '#a598ff', '#6ee4f6', '#96dfff'];
  let state, yaw, tilt, zoom, animation, time = 0, last = 0, hit = [], gesture;
  let spread = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Map();
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  function reset() {
    yaw = Number.isFinite(state.yaw) ? state.yaw * Math.PI/180 : -0.35;
    tilt = Number.isFinite(state.tilt) ? state.tilt * Math.PI/180 : 0.24;
    zoom = 1;
  }
  function draw(now = 0) {
    cancelAnimationFrame(animation);
    if (!state || document.hidden) return;
    if(now && last && now-last < 1000/(Number(document.documentElement.dataset.renderFps)||60)-1){
      animation=requestAnimationFrame(draw);return;
    }
    const { id, parts, focus, reveal, cut, hidden, play, flow, step, paused } = state;
    if (now && last && !paused) time += clamp((now - last) / 1000, 0, 0.08);
    last = now;
    const delta = state.spread - spread;
    spread = reduce.matches || Math.abs(delta) < 0.002 ? state.spread : spread + delta * 0.18;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, Number(document.documentElement.dataset.renderDpr)||2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const scale = Math.min(w / 6.45, h / (state.labelAll ? 7.6 : 5.85)) * zoom / (1 + spread * 0.48);
    const faces = [], centres = [], paths = [];
    const angle = play ? time * 2.8 : 0;
    function project([x, y, z]) {
      const a = x * cos(yaw) + z * sin(yaw);
      const b = z * cos(yaw) - x * sin(yaw);
      return [w / 2 + a * scale, h / 2 - (y * cos(tilt) - b * sin(tilt)) * scale,
        y * sin(tilt) + b * cos(tilt)];
    }
    const centresAtRest = {
      camera: [[0,0,-0.45],[1.45,0,-0.22],[0,0,0.62],[0,0,1.52]],
      laptop: [[0,0.7,0],[0,-0.9,0],[-0.65,0.92,0],[1.44,0.88,0]],
      engine: [[0,0.48,0],[0,-1.46,0],[0,-0.4,0],[0,0.6,0]],
      phone: [[0,1.24,0],[0,-0.94,0],[0,1.48,0],[0,0,0.44]],
      flower: [[0,-1.22,0],[0,0.86,0],[0,0.72,0],[0,0.6,0]],
    }[id] ?? parts.map(p => p.centre);
    const targets = [[-2.25,1.85,-0.55],[2.25,1.85,-0.55],[-2.25,-1.75,0.55],[2.25,-1.75,0.55]];
    function transform(i, [x, y, z]) {
      if (i === 4 || !spread) return [x,y,z];
      return [x,y,z].map((v,k) => v + spread * (targets[i][k] - centresAtRest[i][k]));
    }
    function face(i, vertices, alpha, colour) {
      if (cut < 1) {
        const limit = (cut * 2 - 1) * 2.85;
        const clipped = [];
        vertices.forEach((a, k) => {
          const b = vertices[(k + 1) % vertices.length];
          if (a[0] <= limit) clipped.push(a);
          if ((a[0] <= limit) !== (b[0] <= limit)) {
            const f = (limit - a[0]) / (b[0] - a[0]);
            clipped.push(a.map((v, j) => v + (b[j] - v) * f));
          }
        });
        if (clipped.length < 3) return;
        vertices = clipped;
      }
      const points = vertices.map(project);
      const depth = points.reduce((sum, p) => sum + p[2], 0) / points.length;
      faces.push({ i, points, depth, alpha, colour });
    }
    // Extrude a polygon along its local axis. All clipping happens before projection.
    function solid(i, centre, ring, length, axis = 'z', alpha = 0.86, colour = colours[i], spin = 0) {
      if (hidden.includes(i) || i > step || alpha < 0.01) return;
      const c = transform(i, centre);
      if (!centres[i]) centres[i] = c;
      const layer = sign => ring.map(([a, b]) => {
        const d = sign * length / 2;
        const [u, v, z] = axis === 'y' ? [a, d, b] : axis === 'x' ? [d, a, b] : [a, b, d];
        return [c[0] + u * cos(spin) - v * sin(spin), c[1] + u * sin(spin) + v * cos(spin), c[2] + z];
      });
      const front = layer(1), back = layer(-1);
      face(i, back, alpha * 0.62, colour);
      front.forEach((p, k) => {
        const n = (k + 1) % ring.length;
        face(i, [p, front[n], back[n], back[k]], alpha * 0.8, colour);
      });
      face(i, front, alpha, colour);
    }
    function box(i, c, x, y, z, a, colour, spin) {
      solid(i, c, [[-x/2,-y/2],[x/2,-y/2],[x/2,y/2],[-x/2,y/2]], z, 'z', a, colour, spin);
    }
    function disc(i, c, r, length, axis, a, colour, n = 24) {
      solid(i, c, Array.from({ length: n }, (_, j) => [r*cos(j*tau/n), r*sin(j*tau/n)]), length, axis, a, colour);
    }
    const shell = spread > 0.01 ? 0 : (1 - reveal) * 0.96;
    if (id === 'custom') {
      function primitive(i, {shape, size, centre = [0,0,0], motion}, alpha) {
        const [width,height,depth] = size;
        const [x,y,z] = centre;
        const position = [x,y + (motion === 'slide' ? 0.22*sin(angle) : 0),z];
        const spin = motion === 'rotate' ? angle : 0;
        if (shape === 'box') {
          box(i,position,width,height,depth,alpha,undefined,spin);
          return;
        }
        const tube = shape === 'tube', gear = shape === 'gear';
        const count = gear ? 48 : 24;
        const ring = Array.from({length:count},(_,k)=>{
          const a = k*tau/count, r = gear && k%4>=2 ? 0.39 : 0.5;
          return [r*width*cos(a), r*(tube ? depth : height)*sin(a)];
        });
        solid(i,position,ring,tube ? height : depth,tube ? 'y' : 'z',alpha,undefined,spin);
        if (motion === 'rotate') {
          box(i,[x,y,z+depth/2+0.01],width*0.82,0.06,0.05,1,'#ecfeff',spin);
        }
      }
      parts.forEach((part,i)=>primitive(i,part,0.87));
      primitive(4,state.shell,shell);
      paths.push(parts.map(p=>p.centre));
    } else if (id === 'camera') {
      box(0, [0,0,-0.45], 1.58,1.12,0.14,0.94,'#53dbc0');
      for (let k=-3;k<=3;k++) box(0,[k*0.2,0,-0.37],0.025,1.03,0.012,0.7);
      box(1,[1.45,0,-0.22],0.95,1.72,0.26);
      for (let k=-2;k<=2;k++) box(1,[1.45,k*0.28,-0.06],0.7,0.16,0.07,1,'#234653');
      disc(2,[0,0,0.57],1.1,0.18,'z',0.45);
      for(let j=0;j<9;j++) {
        const t = j*tau/9, r = 0.64 + 0.14*cos(angle);
        box(2,[r*cos(t),r*sin(t),0.71],0.7,0.34,0.04,0.95,'#918ad7',t + 1.1);
      }
      for(let j=0;j<4;j++) disc(3,[0,0,1.02+j*0.34],0.9+j*0.055,0.14,'z',0.15);
      box(4,[0,0,-0.16],4.36,2.62,1.34,shell);
      box(4,[0,1.48,-0.2],1.42,0.46,0.86,shell);
      disc(4,[1.52,1.38,-0.18],0.35,0.28,'y',shell);
      disc(4,[0,0,1.36],1.18,1.85,'z',shell*0.54);
      for(let j=0;j<3;j++) disc(3,[0,0,2.13+j*0.015],0.87-j*0.2,0.015,'z',0.23,j===1?'#9790ff':'#66eeff');
      paths.push([[0,0,3],[0,0,0.7],[0,0,-0.38]]);
    } else if (id === 'laptop' || id === 'phone') {
      const phone = id === 'phone';
      const width = phone ? 2.45 : 5, height = phone ? 4.7 : 3.4;
      box(0,[0,phone ? 1.24 : 0.7,-0.16],width-0.25,1.78,0.18);
      for(let j=0;j<7;j++) box(0,[-width/2+0.32+j*(width-0.64)/6,phone ? 0.7 : 0.22,-0.02],0.18,0.38,0.08,1,'#20384a');
      box(1,[0,phone ? -0.94 : -0.9,-0.1],width-0.38,phone ? 2.48 : 1.26,0.24);
      for(let j=-1;j<=1;j++) box(1,[j*(width-0.38)/3,phone ? -0.94 : -0.9,0.04],(width-0.58)/3,phone ? 2.32 : 1.12,0.04,0.86,'#96562b');
      if (phone) {
        for(let j=0;j<2;j++) disc(2,[-0.54+j*0.92,1.48,0.18],0.4,0.28,'z');
        box(3,[0,0,0.44],2.32,4.54,0.09,0.21);
      } else {
        box(2,[-0.65,0.92,0.08],1.1,0.94,0.22);
        box(2,[0.36,0.92,0.2],1.62,0.18,0.08,1,'#e58b53');
        disc(3,[1.44,0.88,0.12],0.7,0.18,'z',0.68,'#123049');
        for(let j=0;j<11;j++) {
          const t = j*tau/11 + angle*1.8;
          box(3,[1.44+0.38*cos(t),0.88+0.38*sin(t),0.24],0.49,0.14,0.05,0.91,undefined,t+0.42);
        }
        disc(3,[1.44,0.88,0.28],0.18,0.1,'z');
      }
      box(4,[0,0,0.04],width,height,phone ? 0.94 : 0.68,shell);
      if (!phone) for (let j=0;j<5;j++) for(let k=0;k<12;k++)
        box(4,[-2.12+k*0.385,1.31-j*0.33,0.42],0.32,0.25,0.06,shell,'#204360');
      paths.push([[0,-0.9,0.36],[-0.6,0.1,0.38],[-0.6,1,0.45],phone ? [0,1.5,0.5] : [1.5,0.9,0.46]]);
    } else if (id === 'engine') {
      box(0,[0,0.48,0],4.65,2.95,1.62,0.12);
      disc(1,[0,-1.46,0],0.2,4.92,'x');
      // A timing gear pair on the end of the crankshaft.
      for (const [radius,teeth,cy,rotation] of [[0.36,12,-1.46,angle],[0.72,24,-0.38,-angle/2+tau/48]]) {
        const rim=Array.from({length:teeth*4},(_,k)=>{
          const t=rotation+k*tau/(teeth*4), r=radius+(k%4<2?0.045:-0.045);
          return [r*cos(t),r*sin(t)];
        });
        solid(1,[2.45,cy,0],rim,0.18,'x',0.9,'#eda550');
      }
      for(let j=-1;j<=1;j++){
        const x=j*1.48, t=angle+j*tau/3;
        const pinY=-1.46+0.5*cos(t), pinX=x+0.5*sin(t);
        const y=pinY+Math.sqrt(2.05**2-(pinX-x)**2);
        disc(1,[pinX,pinY,0],0.23,0.36,'z');
        box(1,[(x+pinX)/2,(pinY-1.46)/2,0],0.22,0.52,0.23,1,undefined,-t);
        box(2,[(x+pinX)/2,(pinY+y)/2,0],0.21,2.05,0.18,1,undefined,Math.asin((pinX-x)/2.05));
        disc(3,[x,y,0],0.57,0.78,'y');
        disc(3,[x,y+0.23,0],0.59,0.09,'y',1,'#243d54');
        paths.push([[x,1.94,0],[x,y,0],[pinX,pinY,0]]);
      }
      box(4,[0,0.24,0],4.86,3.99,2.02,shell);
    } else {
      disc(0,[0,-1.22,0],0.18,2.6,'y',0.91,'#53bb91');
      disc(1,[0,0.86,0],0.13,2,'y');
      disc(1,[0,1.88,0],0.32,0.16,'y');
      disc(1,[0,0.1,0],0.44,0.58,'y',0.62);
      for(let j=0;j<8;j++){
        const t=j*tau/8;
        const x=0.78*cos(t), z=0.78*sin(t);
        disc(2,[x,0.72,z],0.045,1.56,'y',0.94,'#a3cc7e',8);
        disc(2,[x,1.54,z],0.18,0.33,'y',1,'#ffb447',10);
        const petal=Array.from({length:18},(_,k)=>{
          const r=1.23+1.16*cos(k*tau/18), d=0.67*sin(k*tau/18);
          return [r*cos(t)-d*sin(t),0.22*r*r+0.16*d*d,r*sin(t)+d*cos(t)];
        });
        face(4,petal,0.24*shell,'#fba3c8');
        if (!hidden.includes(3) && step>=3) {
          centres[3]=transform(3,[1.7,0.83,0]);
          face(3,petal.map(p=>transform(3,p)),0.25+shell*0.65,'#ff9dc1');
        }
      }
      paths.push([[0,-2.48,0],[0,0,0],[0.8,1.54,0],[0,1.89,0]]);
    }

    // Fit the same detected region at every reveal level, even when the shell is clipped.
    const photo = state.image;
    if (photo?.naturalWidth && state.box) {
      const [top,left,bottom,right] = state.box;
      const [pw,ph] = [photo.naturalWidth,photo.naturalHeight];
      const centreX = pw*(left+right)/2000, centreY = ph*(top+bottom)/2000;
      const sizes = {camera:[4.36,3,3],phone:[2.45,4.7,0.94],laptop:[5,3.4,0.68],engine:[4.86,4,2],flower:[4.8,4.5,4.8]};
      const [sx,sy,sz] = sizes[id] ?? state.shell.size;
      const a = state.yaw*Math.PI/180, b = state.tilt*Math.PI/180;
      const projectedWidth = sx*Math.abs(cos(a)) + sz*Math.abs(sin(a));
      const projectedHeight = sy*Math.abs(cos(b)) + Math.abs(sin(b))*(sx*Math.abs(sin(a))+sz*Math.abs(cos(a)));
      const fit = scale * Math.min(projectedWidth/(pw*(right-left)/1000), projectedHeight/(ph*(bottom-top)/1000));
      ctx.globalAlpha = state.labelAll ? 0.7 : Math.max(0.06, 1 - reveal*0.96);
      ctx.drawImage(photo,w/2-centreX*fit,h/2-centreY*fit,pw*fit,ph*fit);
      ctx.globalAlpha = 1;
    }
    hit = [];
    faces.sort((a,b)=>a.depth-b.depth);
    for(const {i,points,alpha,colour} of faces) {
      ctx.beginPath();
      points.forEach(([x,y],n)=>n ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath();
      const light = ctx.createLinearGradient(0,h*0.15,0,h*0.88);
      light.addColorStop(0,colour);
      light.addColorStop(1,'#13283d');
      ctx.globalAlpha = i === 4 ? alpha : alpha * Math.min(1, reveal * 2.5) * (state.labelAll && photo ? 0.54 : 1);
      ctx.fillStyle = light;
      ctx.fill();
      if (state.labelAll) ctx.globalAlpha = Math.min(1, alpha + 0.1);
      ctx.strokeStyle = i===focus ? '#ecfeff' : colour;
      ctx.lineWidth = i===focus ? 1.05 : 0.62;
      ctx.stroke();
      if(i<4) hit.push({points,i});
    }
    ctx.globalAlpha=1;
    if(flow || (play && ['flower','phone'].includes(id))) for(const path of paths) {
      const p = path.map(project);
      ctx.beginPath();
      p.forEach(([x,y],k)=>k ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.strokeStyle='#fff4a7';
      ctx.lineWidth=1.5;
      ctx.stroke();
      for(let j=0;j<5;j++) {
        const f=((time*0.52+j/5)%1)*(p.length-1), k=Math.floor(f);
        const [x,y]=p[k].map((v,n)=>v+(p[k+1][n]-v)*(f-k));
        ctx.fillStyle='#fff7b6';
        ctx.beginPath();ctx.arc(x,y,3,0,tau);ctx.fill();
      }
    }
    if (state.labelAll) {
      const ordered = centres.map((centre,i) => ({i, point:project(centre)}))
        .filter(p=>p.i<4).sort((a,b)=>a.point[1]-b.point[1]);
      // Divide callouts between the top and bottom edges to avoid crossing the drawing.
      for (const [row, pair] of [ordered.slice(0,2), ordered.slice(2)].entries()) {
        pair.sort((a,b)=>a.point[0]-b.point[0]).forEach(({i,point:[x,y]},column)=>{
          const lx = column ? w-10 : 10;
          const ly = row ? h-66 : 12;
          const max = (w-32)/2;
          const label = (i+1) + '  ' + parts[i].name;
          ctx.font = '600 11px system-ui';
          const width = Math.min(max,ctx.measureText(label).width+20);
          const left = column ? lx-width : lx;
          const end = left+width/2;
          ctx.strokeStyle = colours[i];
          ctx.lineWidth = 1.3;
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(end,ly+13);ctx.stroke();
          ctx.fillStyle = colours[i];
          ctx.beginPath();ctx.arc(x,y,4,0,tau);ctx.fill();
          ctx.fillStyle = i===focus ? '#125778' : '#071a2aef';
          ctx.beginPath();ctx.roundRect(left,ly,width,26,11);ctx.fill();ctx.stroke();
          ctx.fillStyle='#fff';ctx.fillText(label,left+10,ly+17,width-20);
          hit.push({i,points:[[left,ly],[left+width,ly],[left+width,ly+26],[left,ly+26]]});
        });
      }
    } else if (focus >= 0 && reveal > 0.1 && centres[focus] && hit.some(f=>f.i===focus)) {
      const [x,y]=project(centres[focus]);
      ctx.font='600 12px system-ui';
      const label=parts[focus].name;
      const width=ctx.measureText(label).width+24;
      const lx=x>w/2 ? 10 : w-width-10, ly=12;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(lx+width/2,ly+14);
      ctx.strokeStyle='#bffbff';ctx.lineWidth=1;ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,4,0,tau);ctx.fillStyle='#bffbff';ctx.fill();
      ctx.beginPath();ctx.roundRect(lx,ly,width,28,12);ctx.fillStyle='#0b2336e6';ctx.fill();ctx.stroke();
      ctx.fillStyle='white';ctx.fillText(label,lx+12,ly+18);
    }
    if((!paused && (play || flow)) || state.spread !== spread) animation=requestAnimationFrame(draw);
  }

  const distance=()=>Math.hypot(...['clientX','clientY'].map(k=>[...pointers.values()][0][k]-[...pointers.values()][1][k]));
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    gesture={x:e.clientX,y:e.clientY,yaw,tilt,zoom,d:pointers.size===2 ? distance() : 0};
  };
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId)||!gesture) return;
    pointers.set(e.pointerId,e);
    if(gesture.d && pointers.size===2) zoom=clamp(gesture.zoom*distance()/gesture.d,0.55,3);
    else {
      yaw=gesture.yaw+(e.clientX-gesture.x)*0.012;
      tilt=clamp(gesture.tilt+(e.clientY-gesture.y)*0.012,-1.52,1.52);
    }
    draw();
  };
  canvas.onpointerup=e=>{
    if(gesture && !gesture.d && Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<6){
      const x=e.offsetX,y=e.offsetY;
      const found=hit.findLast(({points})=>{
        let inside=false;
        points.forEach(([ax,ay],k)=>{
          const [bx,by]=points[(k+1)%points.length];
          if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
        });
        return inside;
      });
      if(found) onSelect(found.i);
    }
    pointers.delete(e.pointerId);
    gesture=null;
  };
  canvas.onpointercancel=()=>{pointers.clear();gesture=null;};
  canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*0.001),0.55,3);draw();};
  const resume=()=>draw();
  document.addEventListener('visibilitychange',resume);
  const observer=new ResizeObserver(()=>draw());
  observer.observe(canvas);
  return {
    update(next){const changed=state?.id!==next.id;state=next;if(changed)reset();draw();},
    reset(){reset();draw();},
    zoom(factor){zoom=clamp(zoom*factor,0.55,3);draw();},
    dispose(){
      document.removeEventListener('visibilitychange',resume);
      observer.disconnect();cancelAnimationFrame(animation);
      canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onwheel=null;
    },
  };
}
