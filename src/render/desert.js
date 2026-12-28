// Dune terrain: quadtree LOD patches, wind ripples, blowing sand, and a persistent deformation
// field that worms plough into. The same pass feeds a drifting dust-density map for the volumetrics.
import * as THREE from 'three';
import { SIZE, GRID } from '../sim/config.js';
import { U, material, Pass } from './shared.js';

const VS = `
in vec4 iNode; // x,z,size,morphEnd
uniform vec3 uEye;out vec3 vP;out float vPlane;
void main(){vec2 g=position.xy;float sz=iNode.z;vec2 w=iNode.xy+g*sz;float d=distance(vec3(w.x,HS(w).x,w.y),uEye);
 float k=smoothstep(iNode.w*.72,iNode.w*.97,d);vec2 fr=fract(g*16.)*2./32.;g-=fr*k;w=iNode.xy+g*sz;
 vec2 h=HS(w);vec4 de=texture(tDeform,dUV(w));vec3 p=vec3(w.x,h.x+dentY(de)+waveY(w),w.y);vP=p;vPlane=h.y;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const FS = `
precision highp sampler2DArray;uniform sampler2DArray tDetail;in vec3 vP;in float vPlane;out vec4 o;
// slope of one ripple family; fades out before it can alias
vec2 rip(vec2 p,float lam,float amp,float foot,float sc){vec4 n=texture(tNoise,p/(lam*sc));float w=(n.r-.5)*3.2;vec2 gw=(n.gb-.5)*.55*vec2(1.);float ph=(dot(p,WIND)/lam+w)*6.2831;float s=sin(ph),c=cos(ph);
 float dh=c*(1.+.55*s)-.28*c*c;return amp*dh*(WIND+gw*1.2)*(1.-smoothstep(.16,.5,foot/lam));}
void main(){vec3 V=uCam-vP;float dist=length(V);V/=dist;vec2 p=vP.xz;float foot=max(length(dFdx(p)),length(dFdy(p)));
 vec4 tn=texture(tNormal,(p+SIZE*.5)/SIZE);vec2 sl=tn.rg;vec2 e=vec2(.95,0.);
 vec2 du=dUV(p);vec4 de=texture(tDeform,du);
 float dl=dentY(texture(tDeform,du-e.xy/2048.)),dr=dentY(texture(tDeform,du+e.xy/2048.)),dn=dentY(texture(tDeform,du-e.yx/2048.)),df=dentY(texture(tDeform,du+e.yx/2048.));
 vec2 ds=vec2(dl-dr,dn-df)/1.9;float wv=waveY(p);ds+=vec2(waveY(p-e.xy)-waveY(p+e.xy),waveY(p-e.yx)-waveY(p+e.yx))/1.9;float churn=clamp(abs(wv)*.5+de.b+min(1.,length(ds))*.6,0.,1.);
 float lee=smoothstep(.34,.56,dot(sl,WIND)),steep=length(sl); // slip faces are smooth
 vec4 nA=texture(tNoise,p/310.),nB=texture(tNoise,p/47.);
 float calm=(1.-lee)*(1.-churn)*smoothstep(.12,.55,nB.r+.35*nA.r);
 vec2 r=rip(p,.42,.30,foot,21.)*calm*(.35+.65*nB.a);r+=rip(p+7.,2.1,.16,foot,17.)*calm*nA.a*1.3;r+=rip(p*mat2(.96,-.28,.28,.96),9.5,.075,foot,13.)*(1.-lee)*(1.-churn);
 vec3 g1=texture(tDetail,vec3(p/1.7,4.)).rgb,g2=texture(tDetail,vec3(p/9.3+.3,4.)).rgb;float gf=1.-smoothstep(.01,.09,foot);
 r-=(g1.rg-.5)*(.28+churn*.45)*gf;r-=(g2.rg-.5)*(.15+churn*1.0+lee*.15)*(1.-smoothstep(.05,.5,foot));
 if(churn>.01){vec4 c1=texture(tNoise,p/6.5+de.b*.05);r+=(c1.gb-.5)*churn*1.6*(1.-smoothstep(.1,.9,foot));}
 vec3 N=normalize(vec3(sl+ds*1.1+r,1.)).xzy;vec3 GN=normalize(vec3(sl+ds,1.)).xzy;
 // colour: warm quartz with darker mineral drifts, paler wind-polished crests
 float mineral=smoothstep(.46,.74,nA.a*.55+nB.r*.45+.10*(g2.b-.5));
 vec3 alb=mix(vec3(.665,.405,.232),vec3(.735,.485,.300),nA.r);alb=mix(alb,vec3(.50,.265,.155),mineral*.42);
 alb*=.90+.20*g2.b;alb*=mix(1.,.82+.36*g1.b,gf);alb=mix(alb,vec3(.55,.31,.18),churn*.35);alb*=1.-.10*lee;
 // sheets of sand skating over the surface downwind
 vec2 wp=vec2(dot(p,WIND),dot(p,vec2(-WIND.y,WIND.x)));float s1=texture(tNoise,vec2(wp.x/64.-uTime*.21,wp.y/7.5+.2*nB.r)).r,s2=texture(tNoise,vec2(wp.x/27.-uTime*.37,wp.y/3.1+.3)).a;
 float sheet=smoothstep(.55,.92,s1*.62+s2*.46)*(1.-lee)*(1.-.8*churn)*smoothstep(-.35,.35,nA.r-.3+steep);
 alb=mix(alb,vec3(.82,.60,.41),sheet*.55);N=normalize(mix(N,GN,sheet*.6));
 float ao=(1.-.72*de.a)*(1.-.35*smoothstep(0.,1.2,de.r)*(1.-de.g))*mix(1.,.8+.4*g2.b,.6);
 float vis=sunVis(vP,GN,vPlane);
 float nl=dot(N,SUN),nv=max(dot(N,V),0.);
 // rough grains: flattened diffuse with forward glow at grazing angles
 float dif=max(nl,0.)*mix(1.,.8,nv)+.05*smoothstep(-.3,.3,nl);float fwd=pow(max(dot(-V,SUN),0.),4.);float rim=pow(max(1.-nv,0.),3.);
 vec3 c=alb*(dif*.3183+rim*(.05+.34*fwd)*smoothstep(-.1,.25,nl))*SUNC*vis+alb*ambient(N)*ao*.66;
 c+=(alb*.9+.05)*texture(tGlow,du).rgb*(.55+.45*N.y)*(.75+.5*g2.b);
 // individual grains flash as the camera moves
 if(dist<70.){vec2 cell=floor(p*mix(34.,13.,smoothstep(6.,40.,dist)));vec3 h=hash3(cell);vec3 gn=normalize(N+(h-.5)*1.5);float q=pow(max(dot(gn,normalize(SUN+V)),0.),240.);c+=SUNC*vec3(1.,.93,.8)*q*vis*1.5*step(.90,h.z)*(1.-smoothstep(30.,70.,dist));}
 o=vec4(c,1.);}`;

export class Desert {
  constructor(scene, quality) {
    this.max = 900; const g = this.geo = new THREE.InstancedBufferGeometry(), n = 32, v = [], ix = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i / n, j / n, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.node = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.node);
    this.mat = material({ vs: VS, fs: FS, lit: true, uniforms: { uEye: { value: new THREE.Vector3() } } }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.box = new THREE.Box3(); this.root = 4800; this.levels = quality.terrainLevels; this.base = quality.terrainBase;
    // deformation + dust fields
    const D = quality.deform, rt = (s, wrap) => new THREE.WebGLRenderTarget(s, s, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.def = rt(D); U.tDeform.value = this.def.texture; this.dA = rt(quality.dust); this.dB = rt(quality.dust); U.tDust.value = this.dA.texture; this.glow = rt(1024); U.tGlow.value = this.glow.texture;
    const q = this.stampGeo = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); this.stampMax = 4200; this.sA = new THREE.InstancedBufferAttribute(new Float32Array(this.stampMax * 4), 4).setUsage(THREE.DynamicDrawUsage); this.sB = new THREE.InstancedBufferAttribute(new Float32Array(this.stampMax * 4), 4).setUsage(THREE.DynamicDrawUsage); q.setAttribute('iA', this.sA); q.setAttribute('iB', this.sB);
    // iA: x,z,radius,depth  iB: berm,churn,contact,dust
    const vs = (k) => `in vec4 iA;in vec4 iB;out vec2 q;flat out vec4 A;flat out vec4 B;out vec2 w;void main(){q=position.xy*${k};A=iA;B=iB;w=iA.xy+q*iA.z;gl_Position=vec4(w/1024.,0.,1.);}`;
    const sm = (k, fs, o) => { const m = new THREE.Mesh(q, material({ vs: vs(k), fs, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, ...o })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s; };
    this.defScene = sm('2.1', `in vec2 q;in vec2 w;flat in vec4 A;flat in vec4 B;out vec4 o;void main(){float n=texture(tNoise,w/9.).r-.5,m=texture(tNoise,w/3.3).a-.5;float d=length(q)*(1.+n*.28+m*.14);
      float tr=1.-smoothstep(.55,1.12,d),be=exp(-pow((d-1.32-n*.15)/.30,2.));o=vec4(tr*A.w,be*B.x*(1.+n*1.3+m*.9),(1.-smoothstep(1.,1.85,d))*B.y,(1.-smoothstep(.75,1.45,d))*B.z);}`, { blendEquation: THREE.MaxEquation });
    this.dustScene = sm('2.6', `in vec2 q;in vec2 w;flat in vec4 A;flat in vec4 B;out vec4 o;void main(){float n=texture(tNoise,w/23.+uTime*.13).r;float d=dot(q,q)*.16;o=vec4(B.w*exp(-d*3.)*(.25+1.5*n*n),B.w*exp(-d*4.),0.,0.);}`, { blendEquation: THREE.AddEquation });
    this.cam = new THREE.Camera();
    // coloured light: soft discs summed into a map that sand, dust and bodies all sample
    const l = this.lightGeo = new THREE.InstancedBufferGeometry(); l.setAttribute('position', q.attributes.position); l.setIndex(q.index); this.lightMax = 1400; this.lA = new THREE.InstancedBufferAttribute(new Float32Array(this.lightMax * 4), 4).setUsage(THREE.DynamicDrawUsage); this.lB = new THREE.InstancedBufferAttribute(new Float32Array(this.lightMax * 4), 4).setUsage(THREE.DynamicDrawUsage); l.setAttribute('iA', this.lA); l.setAttribute('iB', this.lB); this.ln = 0;
    const lm = new THREE.Mesh(l, material({ vs: `in vec4 iA;in vec4 iB;out vec2 q;flat out vec3 c;void main(){q=position.xy;c=iB.rgb;gl_Position=vec4((iA.xy+q*iA.z)/1024.,0.,1.);}`, fs: `in vec2 q;flat in vec3 c;out vec4 o;void main(){float d=max(1.-dot(q,q),0.);o=vec4(c*d*d,1.);}`, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); lm.frustumCulled = false; this.lightScene = new THREE.Scene(); this.lightScene.add(lm);
    this.fade = new Pass('out vec4 o;uniform vec4 uK;void main(){o=uK;}', { uK: { value: new THREE.Vector4(1, 1, 1, 1) } }, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor });
    this.drift = new Pass(`uniform sampler2D tPrev;uniform float uDt;out vec4 o;void main(){vec2 x=(vUv-.5)*2048.;vec2 n=texture(tNoise,x/140.+uTime*.01).gb-.5;vec2 b=WIND*7.5*uDt+n*5.*uDt;vec2 u=vUv-b/2048.;vec2 t=1./vec2(textureSize(tPrev,0));
      vec4 c=texture(tPrev,u),a=(texture(tPrev,u+vec2(t.x,0.))+texture(tPrev,u-vec2(t.x,0.))+texture(tPrev,u+vec2(0.,t.y))+texture(tPrev,u-vec2(0.,t.y)))*.25;c=mix(c,a,min(1.,uDt*4.5));o=vec4(c.r*exp(-uDt*.30),c.g*exp(-uDt*1.3),0.,1.);o.r=min(o.r,2.2);}`, { tPrev: { value: null }, uDt: { value: 0 } });
    this.acc = 0; this.cleared = false; this.n = 0;
  }
  begin() { this.n = 0; this.ln = 0; }
  light(x, z, rad, c, k) { if (this.ln >= this.lightMax || k <= 0) return; const i = this.ln++ * 4, a = this.lA.array, b = this.lB.array; a[i] = x; a[i + 1] = z; a[i + 2] = rad; b[i] = c.x * k; b[i + 1] = c.y * k; b[i + 2] = c.z * k; }
  stamp(x, z, rad, depth, berm, churn, contact, dust) { if (this.n >= this.stampMax) return; const i = this.n++ * 4, a = this.sA.array, b = this.sB.array; a[i] = x; a[i + 1] = z; a[i + 2] = rad; a[i + 3] = depth; b[i] = berm; b[i + 1] = churn; b[i + 2] = contact; b[i + 3] = dust; }
  /** dt of sand and dust. lamps: the coloured light on the ground too, unless each half of a split screen wants its own */
  fields(r, dt, lamps = true) {
    const ac = r.autoClear; r.autoClear = false; if (!this.cleared) { const c = r.getClearAlpha(); r.setClearColor(0, 0); for (const t of [this.def, this.dA, this.dB]) { r.setRenderTarget(t); r.clear(); } r.setClearColor(0, c); this.cleared = true; }
    this.stampGeo.instanceCount = this.n; this.sA.clearUpdateRanges(); this.sB.clearUpdateRanges(); this.sA.addUpdateRange(0, this.n * 4); this.sB.addUpdateRange(0, this.n * 4); this.sA.needsUpdate = this.sB.needsUpdate = true;
    this.fade.u.uK.value.set(Math.exp(-dt * .055), Math.exp(-dt * .05), Math.exp(-dt * .11), Math.exp(-dt * 7)); this.fade.render(r, this.def); r.setRenderTarget(this.def); if (this.n) r.render(this.defScene, this.cam);
    if (lamps) this.lamps(r);
    this.acc += dt; if (this.acc > 1 / 45 || dt === 0) { this.drift.u.tPrev.value = this.dA.texture; this.drift.u.uDt.value = Math.min(.08, this.acc); this.drift.render(r, this.dB); for (let i = 0; i < this.n; i++) this.sB.array[i * 4 + 3] *= this.acc; this.sB.addUpdateRange(0, this.n * 4); this.sB.needsUpdate = true; r.setRenderTarget(this.dB); if (this.n) r.render(this.dustScene, this.cam);[this.dA, this.dB] = [this.dB, this.dA]; U.tDust.value = this.dA.texture; this.acc = 0; }
    r.autoClear = ac;
  }
  lamps(r) { this.lightGeo.instanceCount = this.ln; for (const a of [this.lA, this.lB]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.ln * 4); a.needsUpdate = true; } r.setRenderTarget(this.glow); { const k = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(); r.setClearColor(0, k); } if (this.ln) r.render(this.lightScene, this.cam); }
  update(cam) {
    this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m); const e = cam.position; this.mat.uniforms.uEye.value.copy(e); let n = 0; const A = this.node.array, L = this.levels, R = l => this.base * 2 ** l; // l=0 is the finest
    const dist = (x, z, s) => { const dx = Math.max(x - e.x, 0, e.x - x - s), dz = Math.max(z - e.z, 0, e.z - z - s), dy = Math.max(0, e.y - 46); return Math.sqrt(dx * dx + dz * dz + dy * dy); };
    const go = (x, z, s, l) => { this.box.min.set(x, -14, z); this.box.max.set(x + s, 96, z + s); if (!this.fr.intersectsBox(this.box)) return; if (l > 0 && dist(x, z, s) < R(l - 1)) { const h = s / 2; go(x, z, h, l - 1); go(x + h, z, h, l - 1); go(x, z + h, h, l - 1); go(x + h, z + h, h, l - 1); } else if (n < this.max) { const i = n++ * 4; A[i] = x; A[i + 1] = z; A[i + 2] = s; A[i + 3] = l === L ? 1e6 : R(l); } };
    go(-this.root / 2, -this.root / 2, this.root, L); this.geo.instanceCount = n; this.node.clearUpdateRanges(); this.node.addUpdateRange(0, n * 4); this.node.needsUpdate = true;
  }
}
