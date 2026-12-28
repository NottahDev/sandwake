// Riders: a 15-joint figure posed with IK while riding, or handed to a ragdoll when thrown.
// Cloak, scarf and pennant are Verlet cloth driven by the wind and the worm's own speed.
import * as THREE from 'three';
import { WIND } from '../sim/config.js';
import { U, material, rgb } from './shared.js';
import { Inst, propMaterial } from './props.js';

export const J = { P: 0, N: 1, H: 2, SL: 3, SR: 4, EL: 5, ER: 6, WL: 7, WR: 8, HL: 9, HR: 10, KL: 11, KR: 12, FL: 13, FR: 14 };
const NJ = 15, S0 = 1.42; // riders are drawn a little larger than life so they read against the worm
const v = () => new THREE.Vector3(), A = v(), B = v(), C = v(), X = v(), Y = v(), Z = v(), M4 = new THREE.Matrix4();

// ---------------- cloth ----------------
class Sheet {
  constructor(w, h, rest, opt) { // rest(i,j) -> [x,y,z] in metres; row 0 (or column 0) is pinned
    this.w = w; this.h = h; const n = w * h; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.rest = new Float32Array(n * 3); this.opt = opt; this.pin = opt.pin; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.rest.set(rest(i, j), (j * w + i) * 3); this.p.set(this.rest); this.q.set(this.rest);
    const c = []; const add = (a, b, k) => { const R = this.rest; c.push(a, b, Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]), k); }; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (j + 1 < h) add(o, o + w, 1); if (i + 1 < w) add(o, o + 1, 1); if (i + 1 < w && j + 1 < h) { add(o, o + w + 1, .5); add(o + 1, o + w, .5); } if (j + 2 < h) add(o, o + 2 * w, opt.bend); if (i + 2 < w) add(o, o + 2, opt.bend); } this.c = new Float32Array(c); this.fresh = true;
  }
  step(dt, pins, wx, wy, wz, collide, seed) {
    const { p, q, w, h, c, opt } = this, n = w * h, t = U.uTime.value; const pinned = this.pin; const setPins = () => { for (let k = 0; k < pinned.length; k++) { const o = pinned[k] * 3; p[o] = q[o] = pins[k * 3]; p[o + 1] = q[o + 1] = pins[k * 3 + 1]; p[o + 2] = q[o + 2] = pins[k * 3 + 2]; } };
    if (this.fresh) { const l = Math.hypot(wx, wy, wz) || 1; for (let i = 0; i < n; i++) { const j = opt.byCol ? i % w : (i / w) | 0, k = opt.byCol ? ((i / w) | 0) : i % w, d = j * opt.cell; p[i * 3] = q[i * 3] = pins[k * 3] + wx / l * d; p[i * 3 + 1] = q[i * 3 + 1] = pins[k * 3 + 1] + wy / l * d - d * .3; p[i * 3 + 2] = q[i * 3 + 2] = pins[k * 3 + 2] + wz / l * d; } this.fresh = false; }
    const damp = Math.exp(-dt * opt.damp), g = -9.8 * dt * dt * 1.15; setPins();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 3; const l = (j * w + Math.max(0, i - 1)) * 3, r = (j * w + Math.min(w - 1, i + 1)) * 3, u = (Math.max(0, j - 1) * w + i) * 3, d = (Math.min(h - 1, j + 1) * w + i) * 3; const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
      const vx = (p[o] - q[o]) / dt, vy = (p[o + 1] - q[o + 1]) / dt, vz = (p[o + 2] - q[o + 2]) / dt; const f = i * .55 + j * .8 + seed, gu = 1 + .45 * Math.sin(t * 7.3 + f) + .3 * Math.sin(t * 13.7 - f * 1.7), rx = wx * gu - vx + Math.sin(t * 9.1 + j * .9 + seed) * 2.6 * opt.flap, ry = wy * gu - vy + Math.sin(t * 11.3 + i * 1.3 + j * .6) * 3.4 * opt.flap, rz = wz * gu - vz + Math.cos(t * 8.3 + j * .7 + seed) * 2.6 * opt.flap; const dn = rx * nx + ry * ny + rz * nz, k = opt.drag * dt * dt;
      const x = p[o], y = p[o + 1], z = p[o + 2]; p[o] += (x - q[o]) * damp + (nx * dn + rx * .10) * k; p[o + 1] += (y - q[o + 1]) * damp + (ny * dn + ry * .10) * k + g; p[o + 2] += (z - q[o + 2]) * damp + (nz * dn + rz * .10) * k; q[o] = x; q[o + 1] = y; q[o + 2] = z; }
    const N = c.length; for (let it = 0; it < opt.iter; it++) { for (let k = 0; k < N; k += 4) { const a = c[k] * 3, b = c[k + 1] * 3, L = c[k + 2], s = c[k + 3]; const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6; if (s < .2 && d > L) continue; const e = (d - L) / d * .5 * s; p[a] += dx * e; p[a + 1] += dy * e; p[a + 2] += dz * e; p[b] -= dx * e; p[b + 1] -= dy * e; p[b + 2] -= dz * e; } setPins(); if (collide) for (let i = 0; i < n; i++) collide(p, i * 3); }
  }
}
const CVS = `in vec2 aUv;in float aPart;uniform vec3 uOff;out vec3 vP;out vec3 vN;out vec2 vUv;flat out float vK;
#ifdef SHADOW
uniform mat4 uSh;
#endif
void main(){vec3 p=position+uOff;
#ifdef SHADOW
gl_Position=uSh*vec4(p,1.);gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
vP=p;vN=normal;vUv=aUv;vK=aPart;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
#endif
}`;
const CFS = `uniform sampler2DArray tDetail;uniform vec3 uTint;uniform vec3 uGlowC;in vec3 vP;in vec3 vN;in vec2 vUv;flat in float vK;out vec4 o;
void main(){vec3 V=uCam-vP;float dist=length(V);V/=dist;vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;vec2 u=vUv*vec2(1.,1.3);vec3 d=texture(tDetail,vec3(u*4.6,3.)).rgb,d2=texture(tDetail,vec3(u*1.1+.2,3.)).rgb;float n=texture(tNoise,vUv*.35).a;
 vec3 T=normalize(cross(N,vec3(0.,1.,.01))),B=cross(N,T);N=normalize(N-(T*(d.r-.5+d2.r-.5)+B*(d.g-.5+d2.g-.5))*.55);vec3 alb=uTint*(.62+.55*d.b)*(.75+.5*n);
 if(vK<.5){float e=min(vUv.x,1.-vUv.x);float hem=1.-vUv.y;float band=smoothstep(.085,.08,abs(hem-.13))+smoothstep(.045,.04,e);float mot=step(.5,fract(vUv.x*14.+step(.5,fract(hem*22.))*.5));band*=mix(.5,1.,mot);alb=mix(alb,vec3(.80,.68,.47)*(.6+.5*d.b),clamp(band,0.,1.)*.75);if(hem<.02+.045*n&&n>.35)discard;alb=mix(alb,vec3(.68,.44,.27),smoothstep(.4,0.,hem)*.45*(.5+n));}
 else if(vK>1.5){float s=step(abs(vUv.y-.5),.5*(1.-smoothstep(.55,1.,vUv.x)*step(.5,1.)*abs(2.*fract(vUv.y)-1.)*.0));alb=mix(alb,vec3(.86,.78,.60),step(.70,1.-abs(vUv.x-.32)*2.4-abs(vUv.y-.5)*1.4));}
 float vis=sunVis(vP,N,HS(vP.xz).y);vec3 s=vec3(1.05,.78,.52)*.9;float back=max(-dot(N,SUN),0.);vec3 c=lit(alb,.92,vec3(.03),.85,vec3(.12),vP,N,N,V,vis)+alb*s*back*.3183*SUNC*vis*.62;o=vec4(c,1.);}`;

class Cloths { // one rider's sheets in one mesh
  constructor(hi, tint, glow, scene, sh, shU) {
    const cw = hi ? 17 : 9, ch = hi ? 20 : 10, L = 1.34 * S0, k = S0; const cloak = new Sheet(cw, ch, (i, j) => { const u = i / (cw - 1) * 2 - 1, y = j / (ch - 1), a = u * (1.25 + .15 * y); const W = (.27 + .46 * y) * k; return [Math.sin(a) * W * (1 + .25 * y), -y * L, -Math.cos(a) * W * .8]; }, { pin: Array.from({ length: cw }, (_, i) => i), bend: .10, damp: 1.5, drag: 1.5, iter: hi ? 9 : 5, flap: 1, cell: L / (ch - 1) });
    const sn = hi ? 16 : 9, scarf = new Sheet(3, sn, (i, j) => [(i - 1) * .075 * k, -j / (sn - 1) * 1.25 * k, 0], { pin: [0, 1, 2], bend: .06, damp: 1, drag: 2.1, iter: hi ? 7 : 4, flap: 1.7, cell: 1.25 * k / (sn - 1) });
    const pw = hi ? 14 : 8, ph = hi ? 7 : 5, pen = new Sheet(pw, ph, (i, j) => { const u = i / (pw - 1); return [u * 1.5 * k, -(j / (ph - 1) - .5) * (1 - .72 * u) * .62 * k - .31 * k, 0]; }, { pin: Array.from({ length: ph }, (_, j) => j * pw), byCol: true, bend: .08, damp: .8, drag: 2.0, iter: hi ? 7 : 4, flap: 1.3, cell: 1.5 * k / (pw - 1) });
    this.s = [cloak, scarf, pen]; const n = this.s.reduce((a, s) => a + s.w * s.h, 0), uv = new Float32Array(n * 2), part = new Float32Array(n), ix = []; let o = 0; this.s.forEach((s, q) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const a = o + j * s.w + i; uv[a * 2] = i / (s.w - 1); uv[a * 2 + 1] = j / (s.h - 1); part[a] = q; if (i + 1 < s.w && j + 1 < s.h) ix.push(a, a + s.w, a + 1, a + 1, a + s.w, a + s.w + 1); } s.o = o; o += s.w * s.h; });
    const g = this.g = new THREE.BufferGeometry(); this.P = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.N = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); g.setIndex(ix);
    this.off = { value: new THREE.Vector3() }; this.mesh = new THREE.Mesh(g, material({ vs: CVS, fs: CFS, lit: true, side: THREE.DoubleSide, uniforms: { uTint: { value: rgb(tint) }, uGlowC: { value: rgb(glow) }, uOff: this.off } })); this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.sh = sh.map((sc, i) => { const m = new THREE.Mesh(g, material({ vs: '#define SHADOW\n' + CVS, fs: 'void main(){}', side: THREE.DoubleSide, colorWrite: false, uniforms: { uSh: shU[i], uOff: this.off } })); m.frustumCulled = false; sc.add(m); return m; });
  }
  show(b) { this.mesh.visible = b; for (const m of this.sh) m.visible = b; }
  upload() { const P = this.P.array, N = this.N.array; for (const s of this.s) { P.set(s.p, s.o * 3); const { p, w, h } = s; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const l = (j * w + Math.max(0, i - 1)) * 3, r = (j * w + Math.min(w - 1, i + 1)) * 3, u = (Math.max(0, j - 1) * w + i) * 3, d = (Math.min(h - 1, j + 1) * w + i) * 3; const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = Math.hypot(x, y, z) || 1, o = (s.o + j * w + i) * 3; N[o] = x / m; N[o + 1] = y / m; N[o + 2] = z / m; } } this.P.needsUpdate = this.N.needsUpdate = true; }
}

// ---------------- skeleton helpers ----------------
function ik(a, t, l1, l2, hint, mid) { // two-bone solve
  B.subVectors(t, a); let d = B.length(); const m = (l1 + l2) * .999; if (d > m) { B.multiplyScalar(m / d); t.copy(a).add(B); d = m; } B.normalize(); const c = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); C.copy(hint).addScaledVector(B, -hint.dot(B)).normalize(); mid.copy(a).addScaledVector(B, c).addScaledVector(C, h);
}
function basis(o, y, z, s, out) { Y.copy(y).normalize(); Z.copy(z).addScaledVector(Y, -z.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(Y, -Y.z); Z.normalize(); X.crossVectors(Y, Z); return out.set(X.x * s, Y.x * s, Z.x * s, o.x, X.y * s, Y.y * s, Z.y * s, o.y, X.z * s, Y.z * s, Z.z * s, o.z, 0, 0, 0, 1); }

const BONES = [[0, 1, .6], [1, 2, .3], [1, 3, .26], [1, 4, .26], [3, 4, .47], [0, 3, .56], [0, 4, .56], [3, 5, .30], [5, 7, .30], [4, 6, .30], [6, 8, .30], [0, 9, .12], [0, 10, .12], [9, 10, .22], [9, 11, .42], [11, 13, .5], [10, 12, .42], [12, 14, .5], [9, 3, .62], [10, 4, .62], [2, 3, .42], [2, 4, .42]];
export class Ragdoll {
  constructor(joints, vel, spin, terrain) { this.p = joints.map(q => q.clone()); this.q = joints.map((q, i) => q.clone().addScaledVector(vel, -1 / 60).addScaledVector(A.set(Math.sin(i * 7.1), Math.cos(i * 3.3), Math.sin(i * 5.7)), -spin / 60).add(B.crossVectors(C.set(.3, .2, 1), A.subVectors(q, joints[0])).multiplyScalar(-spin * .55 / 60))); this.T = terrain; this.hits = 0; this.sink = 0; }
  step(dt) { const g = -20 * dt * dt; let hit = 0; for (let i = 0; i < NJ; i++) { const p = this.p[i], q = this.q[i], x = p.x, y = p.y, z = p.z; p.x += (p.x - q.x) * .998; p.y += (p.y - q.y) * .998 + g; p.z += (p.z - q.z) * .998; q.set(x, y, z); }
    for (let k = 0; k < 7; k++) { for (const [a, b, l0] of BONES) { const p = this.p[a], q = this.p[b], l = l0 * S0; A.subVectors(q, p); const d = A.length() || 1, e = (d - l) / d * .5; p.addScaledVector(A, e); q.addScaledVector(A, -e); } A.subVectors(this.p[13], this.p[1]); const d = A.length(); if (d < .7 * S0) { this.p[13].addScaledVector(A, .02); }
      for (let i = 0; i < NJ; i++) { const p = this.p[i], h = this.T.height(p.x, p.z) + (i === 2 ? .16 : .10) * S0 - this.sink; if (p.y < h) { const q = this.q[i], sp = q.y - p.y; if (k === 0 && sp > .12) hit = Math.max(hit, sp * 60); p.y = h; q.x += (p.x - q.x) * .10; q.z += (p.z - q.z) * .10; q.y = p.y + (q.y > p.y ? -.0 : 0); } } } if (hit > 5) this.hits++; return hit; }
  speed() { return this.p[0].distanceTo(this.q[0]) * 60; }
}

export class Riders {
  constructor(M, scene, sh, shU, world, me) {
    const pm = propMaterial(2.4), sm = propMaterial(1.1), far = propMaterial(2.4); this.world = world; const mk = (n, m) => M[n].map((g, i) => new Inst(g, i ? far : m, 24, scene, i ? [] : sh, i ? [] : shU)); this.parts = {}; for (const n of ['torso', 'rhead', 'uarm', 'farm', 'thigh', 'shin']) this.parts[n] = mk(n, pm); this.parts.uarm = M.uarm.map((g, i) => new Inst(g, i ? far : pm, 48, scene, i ? [] : sh, i ? [] : shU)); for (const n of ['farm', 'thigh', 'shin']) this.parts[n] = M[n].map((g, i) => new Inst(g, i ? far : pm, 48, scene, i ? [] : sh, i ? [] : shU)); this.parts.saddle = mk('saddle', sm);
    this.r = world.worms.map(w => this.make(w, w === me)); this.fr = {};
    // reins: instanced sagging ribbons
    const g = this.rg = new THREE.InstancedBufferGeometry(), vv = [], ix = []; for (let i = 0; i <= 14; i++) { vv.push(i / 14, -1, 0, i / 14, 1, 0); if (i < 14) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(vv, 3)); g.setIndex(ix); this.ra = new THREE.InstancedBufferAttribute(new Float32Array(40 * 4), 4).setUsage(THREE.DynamicDrawUsage); this.rb = new THREE.InstancedBufferAttribute(new Float32Array(40 * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.ra); g.setAttribute('iB', this.rb);
    this.reins = new THREE.Mesh(g, material({ lit: true, side: THREE.DoubleSide, vs: `in vec4 iA;in vec4 iB;out vec3 vP;out float vT;void main(){float t=position.x;vec3 a=mix(iA.xyz,iB.xyz,t);float s=4.*t*(1.-t);a.y-=s*iA.w;a+=s*.05*vec3(sin(uTime*23.+t*9.),cos(uTime*31.+t*7.),0.);vec3 d=normalize(iB.xyz-iA.xyz-vec3(0.,(4.-8.*t)*iA.w,0.));vec3 e=normalize(uCam-a);vec3 w=normalize(cross(d,e));float px=length(uCam-a)*.0011;a+=w*position.y*max(iB.w,px);vP=a;vT=t;gl_Position=projectionMatrix*viewMatrix*vec4(a,1.);}`, fs: `in vec3 vP;in float vT;out vec4 o;void main(){vec3 V=normalize(uCam-vP);float vis=sunVis(vP,V,HS(vP.xz).y);o=vec4(vec3(.20,.12,.07)*(.6+.4*sin(vT*260.))*(ambient(V)*.8+SUNC*.16*vis),1.);}` })); this.reins.frustumCulled = false; scene.add(this.reins);
    this.scene = scene; this.sh = sh; this.shU = shU;
  }
  reset(world, me) { this.world = world; this.r = world.worms.map(w => this.make(w, w === me)); }
  /** new rider in this seat: fresh colours and cloth */
  remake(id) { const R = this.r[id]; if (R.cloth) { this.scene.remove(R.cloth.mesh); R.cloth.g.dispose(); R.cloth.sh.forEach((m, i) => this.sh[i].remove(m)); } this.r[id] = this.make(R.w, R.hi); }
  dispose() { for (const R of this.r) if (R.cloth) { this.scene.remove(R.cloth.mesh); R.cloth.g.dispose(); R.cloth.sh.forEach((m, i) => this.sh[i].remove(m)); R.cloth = null; } }
  make(w, hi) { const j = Array.from({ length: NJ }, v); return { w, j, face: v(), hi, cloth: null, col: rgb(w.livery.glow), lean: 0, leanV: 0, dip: 0, dipV: 0, arm: 0, loose: 0, off: 1, lastV: 0, org: v(), prev: v(), rag: null, hidden: false, seed: Math.random() * 9 }; }
  /** pose on the saddle from the worm's spine frame */
  pose(R, worms, row, dt, st) {
    const w = R.w, sR = worms.info[row].r, k = S0, sc = Math.pow(sR / 3.2, .25), f = worms.frame(row, sR * 3.15, this.fr), D = this.basis || (this.basis = { r: v(), u: v(), t: v(), o: v() }); D.r.set(f.rx, f.ry, f.rz); D.u.set(f.ux, f.uy, f.uz); D.t.set(f.tx, f.ty, f.tz); D.o.set(f.x, f.y, f.z).addScaledVector(D.u, f.rad * 1.055 + .10 * Math.min(sR, 8.2) + .03 * Math.max(0, sR - 8.2)); R.sadS = k * sc;
    // body english: lean into turns, absorb bumps
    const want = Math.max(-.6, Math.min(.6, st.yawRate * .42)); R.leanV += ((want - R.lean) * 60 - R.leanV * 11) * dt; R.lean += R.leanV * dt; const acc = Math.max(-60, Math.min(60, (st.vy - R.lastV) / Math.max(dt, .001))); R.lastV = st.vy; R.dipV += (-acc * .10 - R.dip * 130 - R.dipV * 13) * dt; R.dip = Math.max(-.30, Math.min(.16, R.dip + R.dipV * dt)); R.arm += ((st.boost ? 1 : 0) - R.arm) * (1 - Math.exp(-dt * 7));
    const L = (x, y, z, o) => o.copy(D.o).addScaledVector(D.r, x * k).addScaledVector(D.u, y * k).addScaledVector(D.t, z * k), j = R.j, hide = st.depth; const t = U.uTime.value + R.seed, bob = Math.sin(t * 6.1) * .012 + Math.sin(t * 9.7) * .008;
    // running out of grip: they sway, they sink, they slide off the side they were shoved towards, and at the very end one hand comes loose
    R.loose += ((st.loose || 0) - R.loose) * (1 - Math.exp(-dt * 5)); const q = R.loose * R.loose * R.loose, wild = Math.max(0, R.loose - .84) / .16, lean = R.lean + q * (.36 * Math.sin(t * 3.4) + .16 * Math.sin(t * 7.7) + .30 * R.off);
    const crouch = .10 * R.arm + hide * .40 + .20 * q; const py = .87 + R.dip + bob - crouch, pz = -.20 - crouch * .4, lx = lean * .30 + .20 * q * R.off; L(lx, py, pz, j[0]); const fl = .30 + .20 * R.arm + hide * .7; const ux = Math.sin(lean * .8), uz = Math.sin(fl), uy = Math.cos(fl) * Math.cos(lean * .8); L(lx + ux * .6, py + uy * .6, pz + uz * .6, j[1]); L(lx + ux * .86, py + uy * .88, pz + uz * .74 + .06, j[2]);
    const twist = .22 * lean; for (const s of [-1, 1]) { const o = s < 0 ? 0 : 1; L(lx + ux * .50 + s * .235, py + uy * .50, pz + uz * .50 + s * twist, j[3 + o]); L(lx * .8 + s * .11, py - .02, pz, j[9 + o]); L(s * .30, .60 - .0, .16, j[13 + o]); j[13 + o].addScaledVector(D.u, -.10 * k); }
    // feet planted, knees out; hands on the reins, whip hand back when boosting
    for (const s of [0, 1]) { const g = s ? 1 : -1; A.copy(D.t).addScaledVector(D.r, g * .55); X.copy(j[13 + s]); L(g * .31, .10, .17, j[13 + s]); ik(j[9 + s], j[13 + s], .42 * k, .5 * k, A.clone(), j[11 + s]); const up = s ? Math.max(R.arm, wild * (.75 + .35 * Math.sin(t * 9.3))) : 0; L(g * (.20 + .28 * up) + lx * .9 + lean * .1, 1.02 + .50 * up - crouch * .6 + bob * 2 + .05 * Math.sin(t * 5 + g), .36 - .62 * up, j[7 + s]); A.copy(D.r).multiplyScalar(g * .8).addScaledVector(D.u, -.7).addScaledVector(D.t, -.3); ik(j[3 + s], j[7 + s], .30 * k, .30 * k, A.clone(), j[5 + s]); }
    R.face.copy(D.t).addScaledVector(D.r, st.yawRate * .35).normalize(); R.up = (R.up || v()).copy(D.u); R.fwd = (R.fwd || v()).copy(D.t); R.side = (R.side || v()).copy(D.r); R.seat = (R.seat || v()).copy(D.o);
    // horn tips for the reins, in skull space
    R.horn = R.horn || [v(), v()]; const hf = worms.frame(row, sR * 2.72, {}); for (const s of [0, 1]) { const g = s ? 1 : -1; R.horn[s].set(hf.x + (hf.rx * g * 1.33 + hf.ux * 1.08) * sR, hf.y + (hf.ry * g * 1.33 + hf.uy * 1.08) * sR, hf.z + (hf.rz * g * 1.33 + hf.uz * 1.08) * sR); }
  }
  cloth(R, dt, vel, near) {
    if (!near) { if (R.cloth) R.cloth.show(false); return; } if (!(dt > 0)) { if (R.cloth) return; dt = 1 / 60; } /* paused: cloth divides by the time step, and never recovers from a zero. A cape first made in a paused picture gets a sixtieth of a second to hang in */ if (!R.cloth) { R.cloth = new Cloths(R.hi, R.w.livery.cloth, R.w.livery.glow, this.scene, this.sh, this.shU); } R.cloth.show(true); const cs = R.cloth.s, j = R.j, k = S0; const O = R.org.copy(j[1]); if (R.warp) { cs.forEach(s => s.fresh = true); R.warp = false; }
    // simulate in a frame that travels with the rider: speed becomes apparent wind
    const gust = 7 + 3 * Math.sin(U.uTime.value * .7 + R.seed); let wx = WIND.x * gust - vel.x, wy = -vel.y * .6 + 1.2, wz = WIND.z * gust - vel.z; const l = Math.hypot(wx, wy, wz), m = Math.min(l, 11 + l * .16) / (l || 1); wx *= m; wy *= m; wz *= m;
    const y = A.subVectors(j[1], j[0]).normalize().clone(), s = B.subVectors(j[4], j[3]).normalize().clone(), b = C.crossVectors(s, y).normalize().clone(); if (b.dot(R.face) > 0 && !R.rag) b.negate(); if (R.rag) b.negate(); // b points out of the back
    const cl = cs[0], pins = this.pins || (this.pins = new Float32Array(80 * 3)); for (let i = 0; i < cl.w; i++) { const u = i / (cl.w - 1) * 2 - 1, a = u * 1.45, X_ = Math.sin(a) * .275 * k, Z_ = (Math.cos(a) * .15 + .02) * k, Y_ = (-.035 - .05 * u * u) * k; pins[i * 3] = s.x * X_ + b.x * Z_ + y.x * Y_; pins[i * 3 + 1] = s.y * X_ + b.y * Z_ + y.y * Y_; pins[i * 3 + 2] = s.z * X_ + b.z * Z_ + y.z * Y_; }
    // collide with torso, hips, legs and the saddle deck
    const caps = []; const cap = (a, c, r) => caps.push([j[a].x - O.x, j[a].y - O.y, j[a].z - O.z, j[c].x - O.x, j[c].y - O.y, j[c].z - O.z, r * k]); cap(1, 0, .20); cap(9, 11, .13); cap(10, 12, .13); cap(11, 13, .10); cap(12, 14, .10); cap(1, 2, .17); const u = R.up, sx = R.seat ? R.seat.x - O.x : 0, sy = R.seat ? R.seat.y - O.y : 0, sz = R.seat ? R.seat.z - O.z : 0, rag = !!R.rag, T = this.world.terrain;
    const col = (p, o) => { for (const c of caps) { const ax = c[3] - c[0], ay = c[4] - c[1], az = c[5] - c[2], px = p[o] - c[0], py = p[o + 1] - c[1], pz = p[o + 2] - c[2], t = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az))), dx = px - ax * t, dy = py - ay * t, dz = pz - az * t, d = dx * dx + dy * dy + dz * dz; if (d < c[6] * c[6] && d > 1e-8) { const q = c[6] / Math.sqrt(d); p[o] = c[0] + ax * t + dx * q; p[o + 1] = c[1] + ay * t + dy * q; p[o + 2] = c[2] + az * t + dz * q; } } if (rag) { const h = T.height(p[o] + O.x, p[o + 2] + O.z) + .05 - O.y - R.rag.sink * 1.6; if (p[o + 1] < h) p[o + 1] = h; } else { const d = (p[o] - sx) * u.x + (p[o + 1] - sy) * u.y + (p[o + 2] - sz) * u.z - .16; if (d < 0) { p[o] -= u.x * d; p[o + 1] -= u.y * d; p[o + 2] -= u.z * d; } } };
    const n = R.hi ? 2 : 1, h = Math.min(dt, 1 / 30) / n; const sp = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 3; i++) { const q = (i - 1) * .06 * k; sp[i * 3] = b.x * .15 * k + s.x * (.06 * k + q) + y.x * .05; sp[i * 3 + 1] = b.y * .15 * k + s.y * (.06 * k + q) + y.y * .05; sp[i * 3 + 2] = b.z * .15 * k + s.z * (.06 * k + q) + y.z * .05; }
    const pe = cs[2], pp = this.pp || (this.pp = new Float32Array(30)); if (R.seat && !rag) { const a = R.sadS; for (let i = 0; i < pe.h; i++) { const e = 2.62 - i / (pe.h - 1) * .46, X_ = .52 + .08 * e / 2.65, Z_ = -.86 - .39 * e / 2.65; pp[i * 3] = R.seat.x - O.x + (R.side.x * X_ + u.x * e + R.fwd.x * Z_) * a; pp[i * 3 + 1] = R.seat.y - O.y + (R.side.y * X_ + u.y * e + R.fwd.y * Z_) * a; pp[i * 3 + 2] = R.seat.z - O.z + (R.side.z * X_ + u.z * e + R.fwd.z * Z_) * a; } }
    for (let i = 0; i < n; i++) { cl.step(h, pins, wx, wy, wz, col, R.seed); cs[1].step(h, sp, wx, wy, wz, null, R.seed + 3); if (!rag) pe.step(h, pp, wx, wy, wz, null, R.seed + 5); } if (rag) pe.p.fill(0); R.cloth.off.value.copy(O); R.cloth.upload();
  }
  draw(R, lod, saddle = true) { const P = this.parts, j = R.j, k = S0, c = R.col; const put = (n, m) => P[n][Math.min(lod, P[n].length - 1)].put(m, c); if (saddle && R.seat) put('saddle', basis(R.seat, R.up, R.fwd, R.sadS, M4)); if (R.hidden) return;
    const face = R.face; if (R.rag) { A.subVectors(j[4], j[3]); face.crossVectors(A, B.subVectors(j[1], j[0])).normalize(); } const f = Z.copy(face).clone(); if (!R.rag) { A.subVectors(j[4], j[3]); B.subVectors(j[1], j[0]); f.crossVectors(A, B).normalize(); if (f.dot(face) < 0) f.negate(); }
    put('torso', basis(j[0], A.subVectors(j[1], j[0]), f, k, M4)); put('rhead', basis(A.copy(j[1]).addScaledVector(B.subVectors(j[1], j[0]).normalize(), .02 * k), C.subVectors(j[2], j[1]), face, k, M4));
    const limb = (n, a, b, z) => put(n, basis(j[a], A.subVectors(j[a], j[b]), z, k, M4)); for (const s of [0, 1]) { limb('uarm', 3 + s, 5 + s, f); limb('farm', 5 + s, 7 + s, f); limb('thigh', 9 + s, 11 + s, f); limb('shin', 11 + s, 13 + s, f); } }
  flush() { for (const l of Object.values(this.parts)) for (const i of l) i.flush(); }
  ropes(list) { let n = 0; for (const R of list) for (const s of [0, 1]) { const a = this.ra.array, b = this.rb.array, i = n++ * 4, h = R.j[7 + s], e = R.horn[s]; a[i] = h.x; a[i + 1] = h.y; a[i + 2] = h.z; a[i + 3] = .28 + .1 * Math.sin(U.uTime.value * 5 + s); b[i] = e.x; b[i + 1] = e.y; b[i + 2] = e.z; b[i + 3] = .028; } this.rg.instanceCount = n; this.reins.visible = n > 0; this.ra.needsUpdate = this.rb.needsUpdate = true; }
}
export { S0 as RIDER_SCALE };
