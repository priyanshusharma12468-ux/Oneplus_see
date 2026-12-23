import { ShaderMaterial, DoubleSide } from 'three';

const vertexShader = `
uniform float phase, ripple;
uniform vec4 shape;
uniform vec4 lightState;
varying vec3 surface, world;
varying float arc;

// One-dimensional simplex gradient noise sampled on a periodic domain.
float gradient(float x) { return fract(sin(x*127.1+17.0)*43758.5453)*2.-1.; }
float simplex(float x) {
  float i=floor(x), u=x-i;
  vec2 d=vec2(u,u-1.);
  vec2 k=max(1.-d*d,0.);
  k*=k;
  return 3.*dot(k*k*d,vec2(gradient(i),gradient(i+1.)));
}
vec3 curve(float a) {
  float t=phase;
  vec2 dir=vec2(cos(a),sin(a));
  float noise=simplex(t*.71+dir.x*1.8+dir.y*.9);
  float loop=shape.z;
  loop*=mix(.5+.48*sin(t*.83),1.,smoothstep(.55,1.,loop));
  float roundness=shape.x*(.73+.27*cos(t*.81));
  float r=mix(.625-.172*cos(4.*a),.67,roundness);
  r+=.023*noise+.047*lightState.y*(.5+.5*sin(t*2.));
  r+=shape.w*.12*sin(3.*a+t*2.1)+ripple*.085*cos(a*3.-t*5.);
  vec3 p=vec3(dir*r,.055*sin(a*2.+t));
  p.z+=shape.y*.36*sin(3.*a-t*1.62+noise*.28);
  p.y+=shape.w*.125*sin(2.*a-t*2.4);
  p.x+=shape.y*.09*cos(2.*a+t);
  vec3 infinityPath=vec3(.76*cos(a),.39*sin(2.*a),.26*sin(a));
  p=mix(p,infinityPath,loop);
  float bend=shape.y*.74*sin(t*.91);
  p.xz=mat2(cos(bend),sin(bend),-sin(bend),cos(bend))*p.xz;
  return p;
}
void main() {
  arc=position.x;
  float a=arc*6.2831853;
  vec3 point=curve(a);
  vec3 tangent=normalize(curve(a+.012)-curve(a-.012));
  vec3 side=normalize(cross(tangent,vec3(0.,0.,1.)));
  surface=side*position.y+cross(side,tangent)*position.z;
  float radius=.092+.014*sin(a*3.+phase)+.009*lightState.w;
  world=point+radius*surface;
  #ifdef MOTES
    float apart=smoothstep(.42,.8,shape.y)*pow(.5+.5*cos(a*4.+phase*2.),2.);
    world.xy+=vec2(cos(a),sin(a))*.24*apart;
    gl_PointSize=apart*2.6;
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
}`;

const fragmentShader = `
uniform float phase,ripple;
uniform vec4 lightState;
varying vec3 surface,world;
varying float arc;
vec3 spectrum(float p) {
  return .53+.47*cos(6.2831853*(p+vec3(.5,.16,-.16)));
}
void main() {
  #ifdef MOTES
    if (distance(gl_PointCoord,vec2(.5))>.5) discard;
  #endif
  vec3 n=normalize(surface);
  vec3 view=normalize(vec3(0.,0.,3.)-world);
  float facing=abs(dot(n,view));
  float fresnel=pow(1.-facing,2.4);
  float p=arc+phase*.082+.03*sin(phase+world.y*4.);
  vec3 ray=refract(-view,n,.72);
  vec3 base=spectrum(p+.075*ray.x);
  vec3 light=normalize(vec3(cos(phase*.61),.8,.9));
  vec3 reflected=reflect(-view,n);
  float gloss=pow(max(0.,dot(reflected,light)),16.);
  #ifdef ULTRA
    base.r=spectrum(p+.12*ray.x).r;
    base.b=spectrum(p+.04*ray.x).b;
    gloss+=.54*pow(max(0.,dot(reflected,normalize(vec3(-.8,-.3,1.)))),28.);
    base=mix(base,spectrum(p+reflected.y*.25),.22*fresnel);
  #endif
  base=pow(base,vec3(2.15));
  base=mix(base,vec3(1.,.21+.14*cos(phase),.045),lightState.z);
  float sweep=lightState.y*smoothstep(.74,1.,1.-abs(world.y-sin(phase*2.)));
  vec3 color=base*(.82+.22*world.z+.24*facing)+vec3(.48,.79,1.)*fresnel*.45;
  color+=vec3(.95,1.,1.)*(gloss*.76+sweep*.32+ripple*.26+lightState.w*.23);
  gl_FragColor=vec4(color,.87+.13*fresnel);
  #include <colorspace_fragment>
}`;

export function liquidGlass(ultra) {
  return new ShaderMaterial({
    vertexShader,fragmentShader,transparent:true,side:DoubleSide,forceSinglePass:true,
    defines:ultra?{ULTRA:1}:{},
    uniforms:{phase:{value:0},ripple:{value:0},shape:{value:new Float32Array(4)},lightState:{value:new Float32Array(4)}},
  });
}
