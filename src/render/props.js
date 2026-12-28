// Solid props that share one shader: rider parts, saddles, rocks, race pylons, bones.
import * as THREE from 'three';
import { U, material, rgb } from './shared.js';
import { SUN } from '../sim/config.js';

const VS = `in vec2 mat;out vec3 vP;out vec3 vN;out vec3 vL;out vec3 vLN;out float vAo;flat out float vM;flat out vec3 vC;flat out float vS;
#ifdef SHADOW
uniform mat4 uSh;
#endif
void main(){mat4 m=modelMatrix*instanceMatrix;vec4 w=m*vec4(position,1.);
#ifdef SHADOW
 gl_Position=uSh*w;gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
 vP=w.xyz;vN=normalize(mat3(m)*normal);vS=length(m[0].xyz);vL=position;vLN=normal;vAo=mat.y;vM=mat.x;
#ifdef USE_INSTANCING_COLOR
 vC=instanceColor;
#else
 vC=vec3(1.);
#endif
 gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
const FS = `uniform sampler2DArray tDetail;uniform float uDet;uniform float uGlowK;uniform float uLoc;in vec3 vP;in vec3 vN;in vec3 vL;in vec3 vLN;in float vAo;flat in float vM;flat in vec3 vC;flat in float vS;out vec4 o;
vec3 tri(vec3 p,vec3 n,float layer,inout vec3 dn){vec3 b=pow(abs(n),vec3(5.));b/=b.x+b.y+b.z;vec3 x=texture(tDetail,vec3(p.zy,layer)).rgb,y=texture(tDetail,vec3(p.xz,layer)).rgb,z=texture(tDetail,vec3(p.xy,layer)).rgb;
 dn+=vec3(0.,x.g-.5,x.r-.5)*b.x+vec3(y.r-.5,0.,y.g-.5)*b.y+vec3(z.r-.5,z.g-.5,0.)*b.z;return vec3(x.b*b.x+y.b*b.y+z.b*b.z);}
void main(){vec3 V=uCam-vP;float dist=length(V);V/=dist;vec3 GN=normalize(vN);if(!gl_FrontFacing)GN=-GN;float m=vM;float ao=vAo*vAo;vec3 dn=vec3(0.);
 float layer=m<.5?0.:m<3.5?3.:m<4.5?1.:m<6.5?0.:2.;bool rock=m>6.5&&m<7.5;bool wsp=(rock||uDet>50.)&&uLoc<.5;vec3 wp=uLoc>.5?vL*vS*1.3+vC*31.:vP;vec3 lp=rock||uDet>50.?wp*.085:vL*uDet;float h=tri(lp,wsp?GN:normalize(vLN),layer,dn).x;
 vec3 alb;float rough=.8;vec3 f0=vec3(.04),sss=vec3(0.),em=vec3(0.);float k=.9;float n=texture(tNoise,vL.xy*.9+vL.z*.7).a;
 if(m<.5){alb=vec3(.30,.215,.165)*mix(.6,1.4,h);rough=.42;f0=vec3(.055);}
 else if(m<2.5){alb=vC*.2;em=vC*(1.6+.6*sin(uTime*2.2+vP.x))*uGlowK;}
 else if(m<3.5){alb=mix(vec3(.52,.43,.32),vC,.0)*mix(.62,1.12,h)*(.8+.4*n);rough=.95;sss=vec3(.22,.16,.10);k=.6;}
 else if(m<4.5){alb=vec3(.20,.105,.058)*mix(.55,1.5,h);rough=.55;f0=vec3(.045);k=.7;}
 else if(m<5.5){alb=vec3(.30,.22,.13);rough=mix(.30,.55,h);f0=vec3(.62,.46,.27);k=.35;}
 else if(m<6.5){alb=vec3(.02);rough=.08;f0=vec3(.09);em=vC*.55;k=.02;}
 else if(m<7.5){float y=wp.y*.21+2.2*(texture(tNoise,wp.xz*.006).r-.5);float b=texture(tNoise,vec2(y*.23,.37)).a,b2=texture(tNoise,vec2(y*1.1,.7)).r;alb=mix(vec3(.50,.235,.135),vec3(.70,.43,.27),smoothstep(.35,.7,b));alb=mix(alb,vec3(.33,.145,.10),smoothstep(.58,.75,b2)*.6);
  vec3 d2=vec3(0.);float h2=tri(wp*.021,wsp?GN:normalize(vLN),2.,d2).x;dn+=d2*1.3;alb*=mix(.62,1.25,h)*mix(.8,1.2,h2);rough=.92;k=1.9;}
 else{alb=mix(vec3(.40,.31,.21),vec3(.84,.77,.63),smoothstep(.2,.7,h));rough=.62;sss=vec3(.10,.07,.04);}
 vec3 N;{vec3 a=normalize(vLN);if(wsp)N=normalize(GN-dn*k);else{vec3 T=normalize(cross(GN,vec3(.13,.97,.21))),B=cross(GN,T),lT=normalize(cross(a,vec3(.13,.97,.21))),lB=cross(a,lT);N=normalize(GN-(T*dot(dn,lT)+B*dot(dn,lB))*k);}}
 float gnd=HS(vP.xz).x,g=vP.y-gnd-dentY(texture(tDeform,dUV(vP.xz)));float ns=texture(tNoise,vP.xz*.09+vP.y*.07).a;float dust=smoothstep(.55,.95,N.y+.3*(ns-.5))*(rock?.75:.28)+(rock?smoothstep(3.2,0.,g+ns*3.-1.)*.85:0.);dust=clamp(dust,0.,.95)*(m>5.5&&m<6.5||m<2.5&&m>1.5?.1:1.);
 alb=mix(alb,vec3(.69,.44,.265)*(.88+.24*ns),dust);rough=mix(rough,.94,dust);f0=mix(f0,vec3(.02),dust);if(rock)ao*=mix(.45,1.,smoothstep(-.5,5.,g));
 float vis=sunVis(vP,GN,HS(vP.xz).y);o=vec4(lit(alb,rough,f0,ao,sss,vP,N,GN,V,vis)+em+alb*texture(tGlow,dUV(vP.xz)).rgb*exp(-max(g,0.)*.10)*.8,1.);}`;

export function propMaterial(det, glow = 1, local = 0) { return material({ vs: VS, fs: FS, lit: true, side: THREE.DoubleSide, uniforms: { uDet: { value: det }, uGlowK: { value: glow }, uLoc: { value: local } } }); }
export class Inst { // instanced prop with optional shadow twins
  constructor(geo, mat, max, scene, sh = [], shU = [], dyn = true) {
    this.m = new THREE.InstancedMesh(geo, mat, max); this.m.frustumCulled = false; this.m.instanceMatrix.setUsage(dyn ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage); this.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); scene.add(this.m); this.n = 0; this.max = max;
    this.s = sh.map((sc, i) => { const q = new THREE.InstancedMesh(geo, material({ vs: '#define SHADOW\n' + VS, fs: 'void main(){}', uniforms: { uSh: shU[i] }, side: THREE.DoubleSide, colorWrite: false }), 1); q.instanceMatrix = this.m.instanceMatrix; q.frustumCulled = false; sc.add(q); return q; });
  }
  put(mat, c) { if (this.n >= this.max) return; this.m.setMatrixAt(this.n, mat); if (c) { const a = this.m.instanceColor.array, i = this.n * 3; a[i] = c.x; a[i + 1] = c.y; a[i + 2] = c.z; } this.n++; }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; for (const q of this.s) { q.count = this.n; q.visible = this.n > 0; } this.n = 0; }
}

// ---- static scenery ----
export class Scenery {
  constructor(M, world, scene, sh, shU) {
    const mat = propMaterial(99), T = world.terrain, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(); this.sets = [];
    const place = (inst, x, y, z, yaw, sc, tilt = 0, roll = 0) => { inst.put(m.compose(p.set(x, y, z), q.setFromEuler(e.set(tilt, yaw, roll, 'YXZ')), Array.isArray(sc) ? s.set(...sc) : s.setScalar(sc))); };
    for (let k = 0; k < 3; k++) this.sets.push({ near: new Inst(M['spire' + k][0], mat, 40, scene, sh, shU), far: new Inst(M['spire' + k][1], mat, 60, scene), items: [] });
    this.sets.push({ near: new Inst(M.rib[0], mat, 90, scene, sh, shU), far: new Inst(M.rib[1], mat, 110, scene), items: [] });
    // distant mesas inside the storm give the horizon some scale
    const mesas = this.mesas = []; for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + Math.sin(i * 7) * .15, d = 1090 + 90 * Math.sin(i * 3.7), x = Math.cos(a) * d, z = Math.sin(a) * d, sc = 52 + 34 * Math.abs(Math.sin(i * 5.1)); mesas.push({ x, y: T.height(x, z) - 8, z, yaw: i * 2.4, s: sc, r: sc * 2 }); } this.layout(world);
    this.pylon = new Inst(M.pylon[0], propMaterial(99, 1), 24, scene, sh, shU); this.pylonFar = new Inst(M.pylon[1], propMaterial(99, 1), 24, scene); this.place = place; this.world = world; this.sph = new THREE.Sphere();
  }
  /** put this world's stones and bones in place; the desert's own mesas never move */
  layout(world) { const T = world.terrain; this.custom = !!world.rules?.map; this.sets.forEach((S, k) => { S.items = world.rocks.filter(r => k < 3 ? r.kind === k : r.kind === 'rib').map(r => ({ stone: r.i, x: r.x, y: r.y, z: r.z, yaw: r.yaw, s: r.s, r: r.s * 2, roll: r.roll || 0 })); }); this.sets[1].items.push(...this.mesas.filter((_, i) => i % 3)); this.sets[0].items.push(...this.mesas.filter((_, i) => !(i % 3))); const bones = this.sets[3].items;
    for (const b of world.bones) for (let i = 0; i < b.n; i++) { const u = i / (b.n - 1), sc = b.s * (.45 + .75 * Math.sin(Math.PI * Math.min(1, u * .8 + .16))), d = (i - b.n / 2) * b.s * .62, bend = Math.sin(u * 2.4) * b.s * 1.2, x = b.x + Math.sin(b.yaw) * d + Math.cos(b.yaw) * bend, z = b.z + Math.cos(b.yaw) * d - Math.sin(b.yaw) * bend; bones.push({ x, y: T.height(x, z) + sc * (.95 + .25 * Math.sin(i * 1.7) - .5 * u), z, yaw: b.yaw + Math.sin(i * 2.2) * .07 + u * .3, s: sc, r: sc * 2, roll: Math.sin(i * 1.3) * .10 + .12 }); } }
  update(cam, fr, gateColor) {
    const e = cam.position; for (const S of this.sets) { for (const i of S.items) { this.sph.center.set(i.x, i.y + i.s * .6, i.z); this.sph.radius = i.r; const d = this.sph.center.distanceTo(e); const near = d < i.s * 7 + 60; if (d > 260 && !fr.intersectsSphere(this.sph)) continue; const up = i.stone === undefined ? 1 : this.world.rocks[i.stone].up; if (up <= 0) continue; this.place(near ? S.near : S.far, i.x, i.y - (1 - up) * (1 - up) * i.s * 2.1, i.z, i.yaw, i.s, 0, i.roll || 0); } S.near.flush(); S.far.flush(); }
if (gateColor) for (const q of this.world.rocks) { if (q.kind !== 'pylon' || q.up <= 0) continue; const I = Math.hypot(q.x - e.x, q.z - e.z) < 220 ? this.pylon : this.pylonFar; if (I.n < I.max) I.put(this.mat(q.x, q.y - (1 - q.up) * (1 - q.up) * q.s * 3.2, q.z, q.yaw, q.s), gateColor(q.gate)); }
    this.pylon.flush(); this.pylonFar.flush();
  }
  mat(x, y, z, yaw, s) { return this._m = (this._m || new THREE.Matrix4()).compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)); }
}

// ---- rubble: simple tumbling bodies, enough of them that a pillar really comes apart ----
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
export class Debris {
  constructor(M, scene, sh, shU, terrain, max = 520) { this.T = terrain; this.max = max; this.b = []; const near = propMaterial(99, 1, 1), far = propMaterial(99, 1, 1); this.near = [0, 1, 2].map(k => new Inst(M['chunk' + k][0], near, 260, scene, sh, shU)); this.far = [0, 1, 2].map(k => new Inst(M['chunk' + k][1], far, 260, scene));
    this.bone = [0, 1, 2].map(k => { const g = M['chunk' + k][1].clone(), m = g.attributes.mat.clone(); for (let i = 0; i < m.count; i++) m.setX(i, 8); g.setAttribute('mat', m); return new Inst(g, near, 200, scene, sh, shU); }); }
  clear() { this.b.length = 0; }
  /** break stone q; (dx,dz) is the way the blow was travelling, v its speed */
  shatter(q, dx, dz, v, k = 1) {
    const s = q.s, R = Math.random, n = Math.round(Math.min(q.kind === 'rib' ? 34 : 88, 26 + s * 2.3) * k), rib = q.kind === 'rib', H = rib ? 1.8 : q.kind === 'pylon' ? 2.8 : q.kind === 0 ? 1.85 : q.kind === 1 ? .95 : 1; const cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
    for (let i = 0; i < n; i++) {
      let lx, ly, lz; const a = R() * 6.283; if (rib) { const t = (i + R()) / n * Math.PI; lx = Math.cos(t) * 1.12; ly = Math.sin(t) * 1.75 - 1.75; lz = (R() - .5) * .3; } else if (q.kind === 2) { const t = (i + R()) / n * Math.PI, r = .85 + (R() - .5) * .34; lx = Math.cos(t) * r; ly = Math.sin(t) * r * 1.05 + .1; lz = (R() - .5) * .4; } else { ly = Math.pow(R(), 1.25) * H; const w = q.kind === 'pylon' ? .30 - .05 * ly : q.kind === 0 ? .40 - .14 * ly : .62 - .15 * ly, r = Math.sqrt(R()) * w; lx = Math.cos(a) * r; lz = Math.sin(a) * r; }
      const wx = (lx * cy + lz * sy) * s, wz = (-lx * sy + lz * cy) * s, h = rib ? 1 + ly / H : ly / H, big = rib ? .085 : q.kind === 'pylon' ? .15 : .165, rad = s * big * (.45 + .85 * R() * R() + .25 * R()), push = v * (.62 - .42 * h) * (.35 + .8 * R()), out = 3 + 6 * R();
      if (this.b.length >= this.max) this.b.shift(); const l = Math.hypot(wx, wz) || 1; this.b.push({ k: i % 3, bone: rib, r: rad, x: q.x + wx, y: q.y + ly * s, z: q.z + wz, vx: dx * push + wx / l * out, vy: (1 - h) * (4 + 11 * R()) + 2 * R(), vz: dz * push + wz / l * out, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), wx: (R() - .5) * 7 + dz * 3, wy: (R() - .5) * 4, wz: (R() - .5) * 7 - dx * 3, t: 0, life: 11 + 12 * R(), rest: false, c: new THREE.Vector3(R(), R(), R()), hit: 0, sq: .75 + .5 * R() });
    }
  }
  step(dt, thump) {
    if (!dt) return; const T = this.T; let keep = 0; for (const b of this.b) { b.t += dt; if (b.t > b.life + 2.5) continue; this.b[keep++] = b; if (b.rest) continue; b.vy -= 21 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const w = Math.hypot(b.wx, b.wy, b.wz); if (w > .01) { _q.setFromAxisAngle(_v.set(b.wx / w, b.wy / w, b.wz / w), w * dt); b.q.premultiply(_q); } const g = T.height(b.x, b.z) + b.r * .52;
      if (b.y < g) { const n = T.normal(b.x, b.z), vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2]; b.y = g; if (vn < 0) { const e = 1.22; b.vx -= n[0] * vn * e; b.vy -= n[1] * vn * e; b.vz -= n[2] * vn * e; if (vn < -5 && b.hit++ < 3) thump(b, -vn); } const f = Math.exp(-dt * 3.2); b.vx *= f; b.vz *= f; b.vy *= f; const k = 1 - Math.exp(-dt * 9), wx = b.vz / b.r, wz = -b.vx / b.r; b.wx += (wx - b.wx) * k; b.wz += (wz - b.wz) * k; b.wy *= f; if (b.t > 1 && Math.hypot(b.vx, b.vy, b.vz) < .8) b.rest = true; } } this.b.length = keep;
  }
  draw(cam) { const e = cam.position; for (const b of this.b) { const d = Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z), I = (b.bone ? this.bone : d < 34 + b.r * 26 ? this.near : this.far)[b.k]; const sink = Math.max(0, b.t - b.life) / 2.5; I.put(_m.compose(_v.set(b.x, b.y - sink * b.r * 2.2, b.z), b.q, _s.set(b.r, b.r * b.sq, b.r)), b.c); } for (const i of [...this.near, ...this.far, ...this.bone]) i.flush(); }
}
