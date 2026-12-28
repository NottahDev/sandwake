// The worms: one plated segment instanced along each spine and bent on the GPU, plus a jawed
// skull and a barbed tail. Bodies pulse, row with their paddles, and gather sand as they go.
import * as THREE from 'three';
import { SPINE, PATH_CAP, LIVERIES } from '../sim/config.js';
import { SPINE_GLSL } from './glsl.js';
import { U, material, rgb } from './shared.js';

export const ROWS = 16, CINE = 15, SLOTS = 320, SEG = 0.92, HEAD_BASE = 2.1;
// mandible sockets: angle round the mouth, size
const JAWS = [[52, 1], [-52, 1], [128, .78], [-128, .78]].map(([d, s]) => { const a = d * Math.PI / 180, o = [Math.sin(a), Math.cos(a)]; return { a, s, o, p: [o[0] * .54, o[1] * .46 - .10, 1.42] }; });
const gv = v => `vec3(${v.map(x => x.toFixed(4)).join()})`;
const VS = `${SPINE_GLSL}
in vec2 mat;in vec4 iSeg;
#ifdef HEAD
in float jaw;uniform float uJaw[${ROWS}];
const vec3 JP[4]=vec3[4](${JAWS.map(j => gv(j.p)).join()});const vec3 JO[4]=vec3[4](${JAWS.map(j => gv([j.o[0], j.o[1], 0])).join()});
vec3 rot(vec3 v,vec3 k,float a){float c=cos(a);return v*c+cross(k,v)*sin(a)+k*dot(k,v)*(1.-c);}
#endif
#ifdef SHADOW
uniform mat4 uSh;
#else
out vec3 vP;out vec3 vN;out vec3 vL;out vec3 vLN;out float vAo;flat out float vM;flat out vec4 vI;out float vGlow;
#endif
void main(){int row=int(iSeg.x+.5);vec3 p=position,n=normal;
#ifdef HEAD
 if(jaw>.5){int j=int(jaw-.5);vec3 ax=normalize(cross(vec3(0.,0.,1.),JO[j]));float a=.34-uJaw[row]*(j<2?1.15:1.);p=rot(p-JP[j],ax,-a)+JP[j];n=rot(n,ax,-a);}
#endif
 float s=iSeg.y-p.z*iSeg.z;
#ifndef HEAD
 // paddles row in a wave that runs down the body
 float pw=smoothstep(.93,1.35,abs(p.x))*step(p.y,-.15);float ph=uTime*9.-iSeg.y*.55/iSeg.z;p.z+=pw*.24*sin(ph);p.y+=pw*.16*cos(ph);
 float rho=length(p.xy);if(iSeg.w<0.){float c=min(rho,1.075);if(p.y>0.)p.xy*=c/max(rho,.01);}
#endif
 Fr f=spine(s,row);
#ifdef HEAD
 float R=iSeg.z;
#else
 float R=f.rad;
#endif
 vec3 w=f.p+(f.r*p.x+f.u*p.y)*R;
#ifdef SHADOW
 gl_Position=uSh*vec4(w,1.);gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
 vP=w;vN=f.r*n.x+f.u*n.y+f.t*n.z;vL=p;vLN=n;vAo=mat.y;vM=mat.x;vI=iSeg;vGlow=f.glow;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
#endif
}`;
const FS = `uniform sampler2DArray tDetail;uniform vec3 uShell[${ROWS}];uniform vec3 uHide[${ROWS}];uniform vec3 uGlow[${ROWS}];uniform vec4 uPow[${ROWS}];uniform float uPowT[${ROWS}];uniform vec4 uState[${ROWS}]; // flash, iron, energy, dissolve
in vec3 vP;in vec3 vN;in vec3 vL;in vec3 vLN;in float vAo;flat in float vM;flat in vec4 vI;in float vGlow;out vec4 o;
vec3 tri(vec3 p,vec3 n,float layer,float k,inout vec3 dn){vec3 b=pow(abs(n),vec3(5.));b/=b.x+b.y+b.z;p*=k;vec3 x=texture(tDetail,vec3(p.zy,layer)).rgb,y=texture(tDetail,vec3(p.xz,layer)).rgb,z=texture(tDetail,vec3(p.yx,layer)).rgb;
 dn+=vec3(0.,x.g-.5,x.r-.5)*b.x*sign(n.x)+vec3(y.r-.5,0.,y.g-.5)*b.y*sign(n.y)+vec3(z.g-.5,z.r-.5,0.)*b.z*sign(n.z);return vec3(x.b*b.x+y.b*b.y+z.b*b.z);}
void main(){int row=int(vI.x+.5);vec3 V=uCam-vP;float dist=length(V);V/=dist;vec3 GN=normalize(vN);if(!gl_FrontFacing)GN=-GN;
 float seed=fract(abs(vI.w)*7.31);vec3 off=vec3(0.,seed*3.,seed*5.);vec3 dn=vec3(0.);float m=vM;
 // glow pits are masked analytically so they stay round at every LOD
 float pit=9.;vec3 ap=vec3(abs(vL.x),vL.yz);
#ifdef HEAD
 for(int i=0;i<4;i++){float f=float(i);pit=min(pit,distance(ap.yz,vec2(.07-.03*f+.02*float(i&1),.30+f*.35))/(.070-.006*f)+step(ap.x,.45)*9.);}
#else
 pit=distance(ap.yz,vec2(.069,.34))/.080+step(ap.x,.8)*9.;
#endif
 float pg=smoothstep(1.,.72,pit);if(m>1.5&&m<2.5)m=0.;if(pit<1.&&m<2.)m=2.;
 bool hide=(m>.5&&m<1.5)||m>8.5;
 float layer=hide?1.:(m>7.5?2.:0.);vec3 lp=vL+off;float h=tri(lp,normalize(vLN),layer,hide?.95:.62,dn).x;float h2=0.;
 if(dist<150.){vec3 d2=vec3(0.);h2=tri(lp+3.,normalize(vLN),layer,hide?3.1:2.6,d2).x-.5;dn+=d2*.7*(1.-smoothstep(70.,150.,dist));}
 vec3 ln=normalize(vLN);vec3 N;{vec3 T=normalize(cross(GN,vec3(.13,.97,.21)));vec3 B=cross(GN,T);vec3 lT=normalize(cross(ln,vec3(.13,.97,.21)));vec3 lB=cross(ln,lT);float k=hide?1.5:1.15;N=normalize(GN-(T*dot(dn,lT)+B*dot(dn,lB))*k);}
 vec3 shell=uShell[row],skin=uHide[row];float ao=vAo*vAo;float cav=clamp(h+h2*.6,0.,1.);
 vec3 alb;float rough;vec3 f0=vec3(.04);vec3 sss=vec3(0.);vec3 em=vec3(0.);
 if(m<.5){ // plate: dark grown shell, paler worn edges, iron-stained grooves
  float n=texture(tNoise,lp.xy*.21+lp.z*.13).a;alb=shell*mix(.62,1.32,n);alb=mix(alb,alb*vec3(.55,.42,.36),smoothstep(.46,.22,cav));float wear=smoothstep(.54,.82,cav)*smoothstep(.5,1.,vAo);alb=mix(alb,shell*1.5+vec3(.13,.10,.07),wear*.55);
  alb=mix(alb,alb*1.35+.03,smoothstep(.28,.0,vL.z)*.5);rough=mix(.40,.74,cav)+.1*n;f0=vec3(.052);}
 else if(m<1.5){alb=mix(skin*.42,skin*1.15,smoothstep(.25,.7,cav));alb*=mix(vec3(.8,.62,.6),vec3(1.),vAo);rough=mix(.72,.48,cav);sss=skin*.30;
#ifndef HEAD
 ao=mix(ao,1.,.30);
#endif
 }
 else if(m<2.5){float pulse=.55+.45*sin(vI.y*.42-uTime*5.);vec3 g=uGlow[row];alb=g*.3;rough=.25;float nv=max(dot(GN,V),0.);em=g*(.35+1.7*pulse*uState[row].z)*(.4+nv*1.5)*2.2*pg;alb=mix(vec3(.05,.03,.025),alb,pg);}
 else if(m<8.5){alb=mix(vec3(.34,.24,.16),vec3(.80,.70,.54),smoothstep(.2,.72,cav));alb=mix(alb,shell*1.1,smoothstep(.9,.2,length(vL.xy))*.25);rough=mix(.68,.38,cav);sss=vec3(.18,.11,.06);f0=vec3(.045);}
 else{alb=mix(vec3(.16,.02,.03),vec3(.55,.13,.13),smoothstep(.2,.8,cav));rough=.28;sss=vec3(.6,.1,.08);ao*=mix(1.,.25,smoothstep(1.9,.9,vL.z));}
 // sand: settles on upward faces and in grooves, cakes near the ground
 float g=vP.y-HS(vP.xz).x-dentY(texture(tDeform,dUV(vP.xz)));float ns=texture(tNoise,vP.xz*.11+vP.y*.09).a;
 float dust=smoothstep(.45,1.,N.y+.35*(ns-.5))*.42*(1.-.5*cav)+smoothstep(vI.z*.75,0.,g+ns*vI.z*.5-.3)*.85+(1.-vAo)*.35;dust=clamp(dust,0.,.94)*(hide&&m<2.?.55:1.)*(m>1.5&&m<2.5?.25:1.)*(m>8.5?.1:1.);
 vec3 sand=vec3(.69,.44,.265)*(.86+.28*ns);alb=mix(alb,sand,dust);rough=mix(rough,.93,dust);f0=mix(f0,vec3(.02),dust);sss*=1.-dust;N=normalize(mix(N,GN,dust*.4));
 ao*=mix(.35,1.,smoothstep(-.2,vI.z*.9,g));
 // powers burn between the plates, racing from the skull to the tail
 vec4 pw=uPow[row];if(pw.a>.004){float s=vI.y,fr0=uPowT[row]*210.;float on=smoothstep(fr0,fr0-16.,s)*(1.+2.2*exp(-abs(s-fr0+8.)*.09));float wave=.66+.34*sin(s*.5-uTime*12.);float seam=0.;
 if(hide)seam=.55+1.5*pow(1.-cav,2.);else if(m<.5)seam=pow(max(1.-vAo,0.),1.6)*1.3;
#ifdef HEAD
 seam*=hide?pow(1.-cav,2.)*.9:.8;if(m>8.5)seam=.8;
#else
 if(m<.5)seam+=smoothstep(.70,.93,vL.z)*.85+smoothstep(.03,-.03,vL.z)*.10;
#endif
 em+=pw.rgb*pw.a*on*wave*seam*2.1;sss*=1.-pw.a*.5;}
 float vis=sunVis(vP,GN,HS(vP.xz).y);vec3 c=lit(alb,rough,f0,ao,sss,vP,N,GN,V,vis)+em+alb*texture(tGlow,dUV(vP.xz)).rgb*exp(-max(g,0.)*.22)*(.6-.35*N.y);
 float fr=pow(max(1.-max(dot(N,V),0.),0.),2.5);c+=vec3(1.,.72,.38)*uState[row].y*(fr*1.1+.22*smoothstep(.93,1.,sin(vI.y*.5+vL.z*2.-uTime*7.)));c+=uGlow[row]*uState[row].x*(.03+fr*.8);
 o=vec4(c,1.);}`;

function headGeometry(M, lod) { // skull plus four mandibles, each tagged with its hinge
  const parts = [[M.skull[lod], null, 0]]; JAWS.forEach((j, i) => parts.push([M.mandible[lod], j, i + 1])); let nv = 0, ni = 0; for (const [g] of parts) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv * 2), J = new Float32Array(nv), I = new Uint32Array(ni); let v = 0, k = 0;
  for (const [g, j, id] of parts) { const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.position.count; for (let i = 0; i < c; i++) { let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], d = n[i * 3 + 2]; if (j) { const [ox, oy] = j.o; const X = x * oy + y * ox, Y = -x * ox + y * oy; x = X * j.s + j.p[0]; y = Y * j.s + j.p[1]; z = z * j.s + j.p[2]; const A_ = a * oy + b * ox, B_ = -a * ox + b * oy; a = A_; b = B_; } P.set([x, y, z], (v + i) * 3); N.set([a, b, d], (v + i) * 3); J[v + i] = id; } A.set(g.attributes.mat.array, v * 2); const q = g.index.array; for (let i = 0; i < q.length; i++) I[k++] = q[i] + v; v += c; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('mat', new THREE.BufferAttribute(A, 2)); g.setAttribute('jaw', new THREE.BufferAttribute(J, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
class Batch { // instanced draw with a growing list of vec4s
  constructor(geo, mat, max) { const g = this.g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iSeg', this.a); this.max = max; this.n = 0; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; }
  add(a, b, c, d) { if (this.n < this.max) { const i = this.n++ * 4, t = this.a.array; t[i] = a; t[i + 1] = b; t[i + 2] = c; t[i + 3] = d; } }
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.a.clearUpdateRanges(); this.a.addUpdateRange(0, this.n * 4); this.a.needsUpdate = true; this.n = 0; }
}

export class Worms {
  constructor(M, scene, shScenes, shU) {
    this.data = new Float32Array(SLOTS * ROWS * 2 * 4); this.tex = new THREE.DataTexture(this.data, SLOTS, ROWS * 2, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; U.tSpine.value = this.tex; U.uStep.value = SPINE;
    const v3 = () => Array.from({ length: ROWS }, () => new THREE.Vector3(.4, .3, .25)); this.u = { uShell: { value: v3() }, uHide: { value: v3() }, uGlow: { value: v3() }, uState: { value: Array.from({ length: ROWS }, () => new THREE.Vector4()) }, uPow: { value: Array.from({ length: ROWS }, () => new THREE.Vector4()) }, uPowT: { value: new Array(ROWS).fill(9) }, uJaw: { value: new Array(ROWS).fill(0) } };
    const mk = (head) => material({ vs: (head ? '#define HEAD\n' : '') + VS, fs: (head ? '#define HEAD\n' : '') + FS, lit: true, spine: true, uniforms: this.u, side: head ? THREE.DoubleSide : THREE.FrontSide }); const mB = mk(false), mH = mk(true);
    this.seg = M.segment.map((g, i) => new Batch(g, mB, i ? 2600 : 420)); this.tail = M.tail.map(g => new Batch(g, mB, ROWS)); this.headG = [0, 1, 2].map(i => headGeometry(M, i)); this.head = this.headG.map(g => new Batch(g, mH, ROWS)); for (const b of [...this.seg, ...this.tail, ...this.head]) scene.add(b.mesh);
    this.sh = shScenes.map((sc, k) => { const m = h => material({ vs: '#define SHADOW\n' + (h ? '#define HEAD\n' : '') + VS, fs: 'void main(){}', spine: true, uniforms: { ...this.u, uSh: shU[k] }, side: THREE.DoubleSide, colorWrite: false }); const o = { seg: new Batch(M.segment[1], m(false), 900), head: new Batch(this.headG[1], m(true), ROWS), tail: new Batch(M.tail[1], m(false), ROWS) }; for (const b of Object.values(o)) sc.add(b.mesh); return o; });
    this.info = Array.from({ length: ROWS }, () => ({ on: false })); this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.sp = new THREE.Sphere(); this.tmp = new Float32Array(SLOTS * 3); this.thin = new Float32Array(SLOTS * ROWS);
  }
  livery(row, L) { this.u.uShell.value[row].copy(rgb(L.shell)); this.u.uHide.value[row].copy(rgb(L.hide)); this.u.uGlow.value[row].copy(rgb(L.glow)); }
  /** Writes one spine. get(s,out) yields the raw centre line at arc length s behind the snout. */
  write(row, len, r, get, o = {}) {
    const n = Math.min(SLOTS, Math.ceil(len / SPINE) + 5), T = this.tmp, D = this.data, t = U.uTime.value, out = [0, 0, 0], live = o.live ?? 1, lift = o.lift ?? .55, L = o.lump || null; // lump { s, R, W, k }: something as wide as R on its way down, s metres behind the snout
    for (let i = 0; i < n; i++) { get(i * SPINE, out); T[i * 3] = out[0]; T[i * 3 + 1] = out[1]; T[i * 3 + 2] = out[2]; }
    for (let k = 0; k < 2; k++) { let a = T[0], b = T[1], c = T[2]; for (let i = 1; i < n - 1; i++) { const q = i * 3, x = T[q], y = T[q + 1], z = T[q + 2]; T[q] = x * .5 + (a + T[q + 3]) * .25; T[q + 1] = y * .5 + (b + T[q + 4]) * .25; T[q + 2] = z * .5 + (c + T[q + 5]) * .25; a = x; b = y; c = z; } }
    let ux = 0, uy = 1, uz = 0; const A = row * 2 * SLOTS * 4, B = A + SLOTS * 4;
    for (let i = 0; i < n; i++) {
      const s = i * SPINE, a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; let tx = T[a] - T[b], ty = T[a + 1] - T[b + 1], tz = T[a + 2] - T[b + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (o.transport) { if (i === 0) { const h = o.up || [0, 1, 0];[ux, uy, uz] = h; } } else { ux = 0; uy = 1; uz = 0; const a2 = Math.max(0, i - 5) * 3, b2 = Math.min(n - 1, i + 5) * 3, m = i * 3, d1x = T[a2] - T[m], d1z = T[a2 + 2] - T[m + 2], d2x = T[m] - T[b2], d2z = T[m + 2] - T[b2 + 2]; const cv = (d1x * d2z - d1z * d2x) / ((Math.hypot(d1x, d1z) * Math.hypot(d2x, d2z)) || 1); const bank = Math.max(-.5, Math.min(.5, cv * 1.5)) * live; ux = -tz * bank; uz = tx * bank; }
      let d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; const q = Math.hypot(ux, uy, uz) || 1; ux /= q; uy /= q; uz /= q;
      const rx = uy * tz - uz * ty, rz = ux * ty - uy * tx; // side vector (xz only; bodies sway on the sand plane)
      const ramp = Math.min(1, s / (r * 7)), sway = Math.sin(s / (r * 1.45) - t * 5.2) * r * .10 * ramp * live, up = lift * r * Math.exp(-((s / (r * 4.2)) ** 2)) + Math.sin(s / (r * .95) - t * 6.1) * r * .035 * ramp * live;
      const j = i * 4, fromTail = (len - s) / (r * 6.5), taper = s < r * 3 ? .93 + .07 * s / (r * 3) : fromTail < 1 ? Math.max(.10, .10 + .90 * Math.pow(Math.max(0, fromTail), .72)) : 1; const pulse = 1 + .045 * Math.sin(s / (r * .8) - t * 7) * ramp * live;
      let rad = r * taper * pulse, hump = 0; if (L) { const q = (s - L.s) / L.W; this.thin[row * SLOTS + i] = rad; if (q > -3 && q < 3) { hump = Math.max(0, L.R - rad) * L.k * Math.exp(-q * q); rad += hump; } }
      D[A + j] = T[i * 3] + rx * sway; D[A + j + 1] = T[i * 3 + 1] + up + hump * .6; D[A + j + 2] = T[i * 3 + 2] + rz * sway; D[A + j + 3] = rad; D[B + j] = ux; D[B + j + 1] = uy; D[B + j + 2] = uz; D[B + j + 3] = 1;
    }
    const e = (n - 1) * 4; for (let i = n; i < Math.min(SLOTS, n + 4); i++) for (let k = 0; k < 4; k++) { D[A + i * 4 + k] = D[A + e + k]; D[B + i * 4 + k] = D[B + e + k]; }
    Object.assign(this.info[row], { on: true, len, r, n, jaw: o.jaw ?? .1, flash: o.flash ?? 0, pow: o.pow ?? 0, powC: o.powC, powT: o.powT ?? 9, iron: o.iron ?? 0, energy: o.energy ?? .6, saddle: o.saddle ?? true, lump: L });
  }
  off(row) { this.info[row].on = false; }
  /** spine frame on the CPU, matching the shader closely enough to seat a rider */
  frame(row, s, f) { const x = Math.max(0, Math.min(SLOTS - 2, s / SPINE)), i = x | 0, t = x - i, A = row * 2 * SLOTS * 4 + i * 4, B = A + SLOTS * 4, D = this.data; const L = k => D[A + k] + (D[A + 4 + k] - D[A + k]) * t; f.x = L(0); f.y = L(1); f.z = L(2); f.rad = L(3); const i0 = Math.max(0, i - 1) * 4 + A - i * 4, i1 = A + 8; let tx = D[i0] - D[i1], ty = D[i0 + 1] - D[i1 + 1], tz = D[i0 + 2] - D[i1 + 2]; let l = Math.hypot(tx, ty, tz) || 1; f.tx = tx / l; f.ty = ty / l; f.tz = tz / l; let ux = D[B] * (1 - t) + D[B + 4] * t, uy = D[B + 1] * (1 - t) + D[B + 5] * t, uz = D[B + 2] * (1 - t) + D[B + 6] * t; const d = ux * f.tx + uy * f.ty + uz * f.tz; ux -= f.tx * d; uy -= f.ty * d; uz -= f.tz * d; l = Math.hypot(ux, uy, uz) || 1; f.ux = ux / l; f.uy = uy / l; f.uz = uz / l; f.rx = f.uy * f.tz - f.uz * f.ty; f.ry = f.uz * f.tx - f.ux * f.tz; f.rz = f.ux * f.ty - f.uy * f.tx; return f; }
  /** lays out segments, picks LODs, culls, and fills the shadow lists */
  update(cam, focus, shR, lodK = 1) {
    this.tex.needsUpdate = true; this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4); const e = cam.position, D = this.data, S = this.sp;
    for (let row = 0; row < ROWS; row++) { const w = this.info[row]; if (!w.on) continue; this.u.uJaw.value[row] = w.jaw; this.u.uState.value[row].set(w.flash, w.iron, w.energy, 0); const pc = w.powC; this.u.uPow.value[row].set(pc ? pc.x : 0, pc ? pc.y : 0, pc ? pc.z : 0, pc ? w.pow : 0); this.u.uPowT.value[row] = w.powT; const A = row * 2 * SLOTS * 4; const at = s => { const k = Math.min(w.n - 1, Math.max(0, Math.round(s / SPINE))), i = k * 4 + A; S.center.set(D[i], D[i + 1], D[i + 2]); return w.lump ? this.thin[row * SLOTS + k] : D[i + 3]; }, wide = w.lump ? 3 : 1.75; // plates keep their places while a lump goes by underneath
      const put = (batches, sh, s, r, seed, rad) => { S.radius = rad; const d = S.center.distanceTo(e) - rad; const f = S.center; for (let k = 0; k < 2; k++) if (Math.hypot(f.x - focus[k].x, f.z - focus[k].z) < shR[k] + rad) this.sh[k][sh].add(row, s, r, seed); if (!this.fr.intersectsSphere(S)) return; const l = d < 42 * lodK * Math.sqrt(r / 3.2) ? 0 : d < 190 * lodK * Math.sqrt(r / 3.2) ? 1 : 2; batches[Math.min(l, batches.length - 1)].add(row, s, r, seed); };
      at(w.r * 1.1); put(this.head, 'head', HEAD_BASE * w.r, w.r, 1, w.r * 2.3); let s = w.r * (HEAD_BASE - .12), i = 1; const end = w.len - w.r * .5; while (s < end && i < 260) { const mid = at(s + w.r * .4), step = SEG * Math.max(mid * .985, w.r * .22); const seat = w.saddle && s > w.r * 1.7 && s < w.r * 4.6; at(s + step * .5); put(this.seg, 'seg', s + step, step / SEG, seat ? -i : i, mid * wide); s += step; i++; }
      const tr = Math.max(w.r * .2, at(s)); put(this.tail, 'tail', s + tr * .3, tr, i, tr * 2.6); }
    for (const b of [...this.seg, ...this.tail, ...this.head]) b.flush(); for (const o of this.sh) for (const b of Object.values(o)) b.flush();
  }
}
/** reads a live worm's path, shifted back so frames between ticks stay smooth */
export function pathReader(w, back) { const c = Math.max(.001, w.carry); return (s, o) => { s += back; let i, t; if (s < c) { i = 0; t = s / c; } else { const q = (s - c) / SPINE + 1; i = Math.min(PATH_CAP - 2, q | 0); t = Math.min(1, q - i); } o[0] = w.px[i] + (w.px[i + 1] - w.px[i]) * t; o[1] = w.py[i] + (w.py[i + 1] - w.py[i]) * t; o[2] = w.pz[i] + (w.pz[i + 1] - w.pz[i]) * t; }; }
