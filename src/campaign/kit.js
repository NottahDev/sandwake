// Small things rides share: directions, distances, laying salt and bones, and a few ways of riding.
import { wrap } from '../sim/world.js';
import { SPINE } from '../sim/config.js';
export { wrap };
export const RING = .86; // the yaw that faces the ringed planet; the sun is behind you
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const ahead = (w, d, o = 0) => ({ x: w.x + Math.sin(w.yaw) * d + Math.cos(w.yaw) * o, z: w.z + Math.cos(w.yaw) * d - Math.sin(w.yaw) * o });
export const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** the nearest point on a worm's body: how far from its hide, and where along it */
export function hide(o, x, z, from = 0, to = 1) { const n = o.segs; let bd = 1e9, b = 0; for (let i = Math.round(n * from); i < n * to; i += 2) { const d = Math.hypot(o.px[i] - x, o.pz[i] - z); if (d < bd) { bd = d; b = i; } } const tail = Math.min(1, .25 + (n - b) * SPINE / (o.r * 4.5)); return { d: bd - o.r * tail, i: b, at: b / n }; }

/** a smooth path through points: at(d) gives position and heading d metres along */
export class Trail {
  constructor(P, closed = false) { this.P = P; this.pts = []; const n = P.length, at = i => closed ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]; for (let i = 0; i < (closed ? n : n - 1); i++) for (let s = 0; s < 24; s++) { const t = s / 24, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); this.pts.push([f(0), f(1)]); } if (!closed) this.pts.push([...P[n - 1]]); this.D = [0]; for (let i = 1; i < this.pts.length; i++) this.D.push(this.D[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1])); this.length = this.D[this.D.length - 1]; }
  at(d) { const D = this.D; d = clamp(d, 0, this.length - .01); let a = 0, b = D.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= d) a = m; else b = m; } const p = this.pts[a], q = this.pts[b], t = (d - D[a]) / (D[b] - D[a] || 1), yaw = Math.atan2(q[0] - p[0], q[1] - p[1]); return { x: mix(p[0], q[0], t), z: mix(p[1], q[1], t), yaw }; }
  side(d, o) { const p = this.at(d); return { x: p.x + Math.cos(p.yaw) * o, z: p.z - Math.sin(p.yaw) * o, yaw: p.yaw }; } // o > 0 is to the right hand of travel... seen from above with x to the right
  /** how far along the path is the point nearest to (x, z); hint keeps it from jumping between laps */
  near(x, z, hint = null, span = 260) { let bd = 1e9, b = 0; for (let i = 0; i < this.pts.length; i++) { if (hint !== null && Math.abs(this.D[i] - hint) > span) continue; const p = this.pts[i], d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = i; } } const p = this.at(this.D[b]), al = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw); return { d: clamp(this.D[b] + al, 0, this.length), off: bd }; }
}

// ---------- the ground ----------
/** clear salt, all of it or inside a circle */
export function sweep(W, x = 0, z = 0, r = 1e9) { for (let i = 0; i < W.MAXM; i++) if (W.mv[i] && Math.hypot(W.mx[i] - x, W.mz[i] - z) < r) W.mv[i] = 0; }
/** salt in a line along a trail. The rows are used like the shed salt: old ones are overwritten last */
export function saltLine(W, trail, d0, d1, { step = 6, v = 1, wave = 0, len = 90, off = 0 } = {}) { for (let d = d0; d < d1; d += step) { const p = trail.side(d, off + wave * Math.sin(d / len * 6.283)); W.drop(p.x, p.z, v); } }
/** a ribcage you can ride through: n arches along a trail */
export function ribs(W, trail, d0, n, { s = 17, pitch = .74, swell = .35 } = {}) { let d = d0; const out = []; for (let i = 0; i < n; i++) { const u = i / Math.max(1, n - 1), k = s * (1 - swell + swell * Math.sin(Math.PI * clamp(u * .85 + .12))), p = trail.at(d); const q = { x: p.x, z: p.z, s: k, kind: 'rib', yaw: p.yaw + .05 * Math.sin(i * 1.9), roll: .05 * Math.sin(i * 1.3), y: W.terrain.height(p.x, p.z) + k * 1.74, up: 1, down: 0 }; W.rocks.push(q); out.push(q); d += k * pitch; } return { from: d0, to: d, stones: out }; }
export function stone(W, x, z, s, kind = 0, yaw = 0) { const q = { x, z, s, kind, yaw, y: W.terrain.height(x, z) - s * .1, up: 1, down: 0 }; W.rocks.push(q); return q; }
/** take away the desert's own stones near a trail, and its race gates if they are not wanted */
export function clearStones(W, trail, wide = 40, pylons = true) { W.rocks = W.rocks.filter(q => q.kind === 'pylon' ? !pylons : !trail || trail.near(q.x, q.z).off > wide + q.s); if (trail) W.bones = W.bones.filter(b => trail.near(b.x, b.z).off > wide + 60); }

// ---------- ways of riding ----------
/** steer a worm along a trail at a given distance ahead of itself */
export function follow(w, trail, S, look = 26, off = 0) { const n = trail.near(w.x, w.z, S.d ?? null); S.d = n.d; const p = trail.side(n.d + look, off), e = wrap(Math.atan2(p.x - w.x, p.z - w.z) - w.yaw); w.input.steer = clamp(e * 2.4, -1, 1); return n; }
export function steerTo(w, x, z, k = 2.4) { const e = wrap(Math.atan2(x - w.x, z - w.z) - w.yaw); w.input.steer = clamp(e * k, -1, 1); return Math.abs(e); }
/** a point to aim at when you want to ride alongside o: near the nearest bit of its body, a little ahead, just off its hide */
export function alongside(o, w, { lead = 24, off = 2.6, from = .12, to = .85 } = {}) { const h = hide(o, w.x, w.z, from, to), i = Math.max(3, h.i - lead), tx = o.px[i - 2] - o.px[i + 2], tz = o.pz[i - 2] - o.pz[i + 2], l = Math.hypot(tx, tz) || 1, s = (w.x - o.px[h.i]) * -tz + (w.z - o.pz[h.i]) * tx > 0 ? 1 : -1, d = o.r + w.r + off; return { x: o.px[i] - tz / l * s * d, z: o.pz[i] + tx / l * s * d, d: h.d, i: h.i }; }
/** a bull: it lines up, it roars, it comes, and it cannot turn. Let it hit you in the side. o: { wait, far, blow }; front: it comes at you from ahead, so riding straight on is the one wrong answer */
export function bull(prey, o = {}) { let st = 'turn', t = o.first ?? 1.2, side = 1; const far = o.far ?? 150; return (W, w, dt) => { const me = prey(); w.energy = 60; w.input.boost = false; t -= dt; const d = gap(w, me), lead = clamp(d / 95, .3, 1.7), ax = me.x + Math.sin(me.yaw) * me.speed * lead * .92 - Math.sin(me.yaw) * 8, az = me.z + Math.cos(me.yaw) * me.speed * lead * .92 - Math.cos(me.yaw) * 8, e = wrap(Math.atan2(ax - w.x, az - w.z) - w.yaw); w.charging = st === 'charge';
    if (me.state !== 'ride') { w.input.steer = .3; return; }
    if (st === 'turn' && o.front) { // get round in front of you first, facing you
      const off = Math.abs(wrap(Math.atan2(w.x - me.x, w.z - me.z) - me.yaw)), gx = me.x + Math.sin(me.yaw + side * .3) * far * 1.25, gz = me.z + Math.cos(me.yaw + side * .3) * far * 1.25; if (off < .8 && d > far * .75 || t < -9) { w.input.steer = clamp(e * 2.8, -1, 1); w.pace = .8; if (Math.abs(e) < .14 && t <= 0 && d < far * 2.4) { st = 'paw'; t = o.paw ?? .55; W.emit('bull', { id: w.id, x: w.x, y: w.y, z: w.z, on: 0 }); } } else { const a = Math.atan2(gx - w.x, gz - w.z), cut = hide(me, w.x + Math.sin(w.yaw) * 34, w.z + Math.cos(w.yaw) * 34).d < 16 ? side * 1.1 : 0; w.input.steer = clamp(wrap(a + cut - w.yaw) * 2.2, -1, 1); w.pace = 1.75; } }
    else if (st === 'turn') { // swing wide, then square up
      if (d < far * .62) { const a = Math.atan2(w.x - me.x, w.z - me.z) + side * .5; w.input.steer = clamp(wrap(a - w.yaw) * 2, -1, 1); w.pace = o.pace ?? 1.12; } else { w.input.steer = clamp(e * 2.6, -1, 1); w.pace = 1; if (Math.abs(e) < .12 && t <= 0 && d < far * 2.1) { st = 'paw'; t = o.paw ?? .55; W.emit('bull', { id: w.id, x: w.x, y: w.y, z: w.z, on: 0 }); } } }
    else if (st === 'paw') { w.input.steer = clamp(e * 3, -1, 1); w.pace = .55; if (t <= 0) { st = 'charge'; t = o.blow ?? 2.7; w.gale = t * .92; W.emit('bull', { id: w.id, x: w.x, y: w.y, z: w.z, on: 1 }); } }
    else if (st === 'charge') { w.input.steer = clamp(e * 1.5, -(o.turn ?? .13), o.turn ?? .13); w.pace = 1; const ahead_ = (me.x - w.x) * Math.sin(w.yaw) + (me.z - w.z) * Math.cos(w.yaw); if (t <= 0 || ahead_ < -46) { st = 'turn'; t = o.wait ?? 1.6; side = -side; w.gale = 0; w.stun = Math.max(w.stun, .5); } } }; }
