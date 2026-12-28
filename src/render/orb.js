// The orb: a piece of the ring that came down whole. Too big to swallow and too good to put down, so it sits in somebody's jaws and every
// other worm in the desert wants it. The rules say where it is and whose it is (rules.orb); everything here is only how that looks.
//   rules.orb = { x, y, z, r, id: whoever has it or -1, t: seconds since it last changed mouths }
import * as THREE from 'three';
import { U, material, rgb } from './shared.js';
import { ORB } from '../sim/config.js';
const V = () => new THREE.Vector3(), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

/** how it ends. For thirty seconds it is too big to swallow. Then it goes down: a toss, a snap of the jaws, and a lump the size of a house that travels the length of the worm.
 *  won: seconds since the round was. Gives back where the lump is (s metres behind the snout), how wide (R), over what length (W) and how much of it is left (k) */
const [SNAP, DOWN] = ORB.gulp || [.7, 2.6];
export function gulp(won, r, len) { if (won === undefined) return null; const q = clamp((won - SNAP) / (DOWN - SNAP)); return { up: won < SNAP ? won / SNAP : -1, s: r * 1.7 + (len - r * 5) * (q * .6 + ease(q) * .4), R: 6.1 - .9 * q, W: 4.1, k: clamp((won - SNAP) / .14) * (1 - ease((won - DOWN + .1) / .8)), rest: won > DOWN }; }

/** a boulder of salt: a ball with the corners knocked off it, so it catches the sun in flat pieces */
function boulder() {
  const g = new THREE.IcosahedronGeometry(1, 14).toNonIndexed(), p = g.attributes.position, R = k => { const x = Math.sin(k * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); }, cuts = []; for (let i = 0; i < 44; i++) { const y = 1 - (i + .5) / 44 * 2, a = i * 2.39996 + .5 * R(i), q = Math.sqrt(1 - y * y); cuts.push([Math.cos(a) * q, y, Math.sin(a) * q, .895 + .085 * R(i + 91)]); }
  const d = V(), f = new Float32Array(p.count), id = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); let r = 1, b = 0, s = 9; cuts.forEach(([x, y, z, h], k) => { const c = d.x * x + d.y * y + d.z * z; if (c <= .1) return; const q = h / c; if (q < r) { s = r; r = q; b = k + 1; } else if (q < s) s = q; }); f[i] = s - r; id[i] = b; p.setXYZ(i, d.x * r, d.y * r, d.z * r); }
  g.computeVertexNormals(); g.setAttribute('edge', new THREE.BufferAttribute(f, 1)); g.setAttribute('face', new THREE.BufferAttribute(id, 1)); g.deleteAttribute('uv'); return g; // edge: how close this bit is to where two flat pieces meet
}
const VS = `in float edge;in float face;out vec3 vP;out vec3 vN;out vec3 vL;out float vE;flat out float vF;
#ifdef SHADOW
uniform mat4 uSh;
#endif
void main(){vec4 w=modelMatrix*vec4(position,1.);
#ifdef SHADOW
gl_Position=uSh*w;gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vL=position;vE=edge;vF=face;gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
const FS = `uniform float uHot;uniform vec3 uEye;in vec3 vP;in vec3 vN;in vec3 vL;in float vE;flat in float vF;out vec4 o;
void main(){vec3 Vw=normalize(uCam-vP),N=normalize(vN);float nv=max(dot(N,Vw),0.);vec3 v=normalize(uEye-vL);
 // look into it: two layers of cloud under the surface, drifting, brighter towards the middle
 vec3 a=vL-v*.30,b=vL-v*.72;float n1=texture(tNoise,a.xy*.55+a.z*.41+vec2(uTime*.018,0.)).r,n2=texture(tNoise,b.zy*.50+b.x*.37-vec2(0.,uTime*.026)).r,n3=texture(tNoise,vL.xz*2.3+vL.y*1.7).a;
 float deep=1.-length(b)/1.0,core=exp(-dot(b,b)*3.2);float vein=smoothstep(.10,.0,abs(n1-.52))*.55+smoothstep(.12,.0,abs(n2-.48))*.8;
 float beat=.86+.14*sin(uTime*2.1);vec3 teal=vec3(.045,.62,.66),pale=vec3(.62,1.30,1.22),gold=vec3(1.5,1.02,.52);
 vec3 c=teal*(.16+.62*n2*n2+.10*nv)+mix(teal,pale,.45)*vein*.72+pale*core*.52*beat+gold*core*core*.50;
 float tone=.62+.80*fract(sin(vF*12.9898)*43758.5453);c*=tone;                                   // every flat piece its own shade
 c+=pale*smoothstep(.016,.0,vE)*.42;                                                              // light in the cracks
 vec3 r=reflect(-Vw,N);float fr=.05+.95*pow(1.-nv,5.);c=mix(c,skyBase(vec3(r.x,abs(r.y),r.z)),fr*.7);c+=SUNC*pow(max(dot(r,SUN),0.),90.)*(.6+.8*n3)*.55*step(0.,r.y+.2);
 float frost=smoothstep(.55,.95,N.y+.45*(n3-.5));c=mix(c,vec3(.92,.88,.78)*(.35+.65*max(dot(N,SUN),0.))*1.5,frost*.30); // sand and dry salt on top of it
 c+=vec3(2.6,2.4,1.9)*uHot*(.35+.65*pow(1.-nv,2.));o=vec4(c,1.);}`;

export class Orb {
  constructor(scene, sh, shU, desert) {
    this.D = desert; const g = boulder(); this.u = { uHot: { value: 0 }, uEye: { value: V() } }; this.mesh = new THREE.Mesh(g, material({ vs: VS, fs: FS, lit: true, uniforms: this.u })); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.sh = sh.map((s, i) => { const m = new THREE.Mesh(g, material({ vs: '#define SHADOW\n' + VS, fs: 'void main(){}', uniforms: { uSh: shU[i] }, colorWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; s.add(m); return m; });
    this.salt = rgb('#38e6dc').multiplyScalar(1.25); this.white = new THREE.Vector3(1.6, 1.75, 1.6); this.p = V(); this.v = V(); this.from = V(); this.spin = new THREE.Quaternion(); this.q = new THREE.Quaternion(); this.ax = V(); this.last = V(); this.f = {}; this.id = undefined; this.fly = 9; this.hot = 0; this.on = false; this.inv = new THREE.Matrix4();
  }
  reset() { this.id = undefined; this.fly = 9; this.hot = 0; this.on = false; this.mesh.visible = false; for (const m of this.sh) m.visible = false; }
  /** once a frame, after the worms have been laid out. worms: their spines, so the ball sits exactly in the mouth you can see */
  update(W, worms, dt, view, back = 0) {
    const o = W.rules?.orb; if (!o) { if (this.on) this.reset(); return; } if (!this.on) { this.on = true; this.p.set(o.x, o.y, o.z); this.last.copy(this.p); }
    const w = o.id >= 0 ? W.worms[o.id] : null, to = this.to || (this.to = V()), G = w && worms.info[w.id].on ? gulp(o.won === undefined ? undefined : Math.max(0, o.won - back), w.r, w.len) : null; this.deep = G && G.up < 0 ? G.k : -1; if (G) { this.swallow(G, o, w, worms, dt, view); return; } if (w && worms.info[w.id].on) { const f = worms.frame(w.id, 0, this.f), d = ORB.held(w.r), up = w.r * .10; to.set(f.x + f.tx * d + f.ux * up, f.y + f.ty * d + f.uy * up, f.z + f.tz * d + f.uz * up); } else to.set(o.x, o.y, o.z).addScaledVector(this.v.set(o.vx || 0, o.vy || 0, o.vz || 0), -back);
    if (this.id !== undefined && this.id !== o.id) { this.from.copy(this.p); this.fly = 0; this.hot = 1; view?.burst(this.p.x, this.p.y - o.r * .4, this.p.z, 16, 15, o.r * .5, .9, 2.4); } this.id = o.id; this.fly += dt; this.hot = Math.max(0, this.hot - dt * 2.6);
    const k = ease(this.fly / .26); if (k < 1) this.p.lerpVectors(this.from, to, k).y += Math.sin(Math.PI * k) * o.r * .8; else this.p.copy(to); // it pops out of one mouth and into the next
    // it rolls with whoever is pushing it
    this.ax.set(this.p.z - this.last.z, 0, this.last.x - this.p.x); const roll = this.ax.length(); if (roll > 1e-4 && roll < 20) { this.q.setFromAxisAngle(this.ax.normalize(), roll / o.r * (w ? .05 : .6)); this.spin.premultiply(this.q); } this.last.copy(this.p);
    const s = o.r * (1 + .16 * Math.sin(Math.min(1, this.fly / .5) * Math.PI) * Math.exp(-this.fly * 5)); for (const m of [this.mesh, ...this.sh]) { m.visible = true; m.position.copy(this.p); m.quaternion.copy(this.spin); m.scale.setScalar(s); m.updateMatrixWorld(); } this.u.uHot.value = this.hot; this.r = o.r; this.held = w;
    const D = this.D, t = U.uTime.value, b = .9 + .1 * Math.sin(t * 2.1); D.light(this.p.x, this.p.z, o.r * 5.2, this.salt, 1.35 * b + 2 * this.hot); D.light(this.p.x, this.p.z, o.r * 2.3, this.white, .8 * b); // the sand round it is lit
  }
  /** up in the air, turning, and into an open throat. After that there is only a light, and it travels */
  swallow(G, o, w, worms, dt, view) {
    const D = this.D, p = this.p, b = .9 + .1 * Math.sin(U.uTime.value * 2.1), show = G.up >= 0; this.hot = Math.max(0, this.hot - dt * 2.6); this.held = w; for (const m of [this.mesh, ...this.sh]) m.visible = show;
    if (show) { const u = G.up, f = worms.frame(w.id, 0, this.f), d = ORB.held(w.r), up = w.r * .10, x = f.x + f.tx * d + f.ux * up, y = f.y + f.ty * d + f.uy * up, z = f.z + f.tz * d + f.uz * up, g = worms.frame(w.id, w.r * 1.5, this.f), t = Math.min(1, u / .8), v = clamp((u - .8) / .2), k = v * v; p.set(x + (g.x - x) * k, y + (g.y - y) * k + 30 * t * (1 - t), z + (g.z - z) * k); /* straight up, back into the jaws, and only then down the throat */ this.spin.premultiply(this.q.setFromAxisAngle(this.ax.set(g.rx, g.ry, g.rz).normalize(), dt * 9 * Math.min(1, u * 5)));
      const s = o.r * (1 - .6 * ease(v)); for (const m of [this.mesh, ...this.sh]) { m.position.copy(p); m.quaternion.copy(this.spin); m.scale.setScalar(s); m.updateMatrixWorld(); } this.u.uHot.value = this.hot; D.light(p.x, p.z, o.r * 5.2, this.salt, 1.35 * b); D.light(p.x, p.z, o.r * 2.3, this.white, .8 * b); this.gone = false; }
    else { if (!this.gone) { this.gone = true; this.hot = 1; view?.burst(p.x, p.y - 2, p.z, 14, 12, 3, .9, 2); } const f = worms.frame(w.id, G.s, this.f); p.set(f.x, f.y + f.rad * .35, f.z); D.light(p.x, p.z, 25, this.salt, 2.1 * b * G.k + this.hot); D.light(p.x, p.z, 12, this.white, 1.1 * b * G.k); }
  }
  /** the light in the air: once for every pair of eyes. P: the thing that draws beams and flares. mine: is it in the mouth these eyes are sitting on? */
  glow(P, cam, mine) {
    if (!this.on) return; if (this.deep >= 0) { P.flare(this.p.x, this.p.y, this.p.z, 17, this.salt, .20 * this.deep + .4 * this.hot); return; } const p = this.p, r = this.r, t = U.uTime.value, b = .92 + .08 * Math.sin(t * 2.1), d = p.distanceTo(cam.position); this.u.uEye.value.copy(cam.position).applyMatrix4(this.inv.copy(this.mesh.matrixWorld).invert());
    P.flare(p.x, p.y, p.z, r * 5.5, this.salt, (mine ? .06 : .15) * b + .5 * this.hot); if (!mine) { const far = clamp(d / 260); P.beam(p.x, p.y, p.z, 210, 2.6 + 4.5 * far, this.salt, .50 + .75 * far); } // you can find it from anywhere, and it does not shine in your own eyes
  }
}
