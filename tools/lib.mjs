// Shared by the mode and campaign tests: test riders, a stand-in for what main.js does around the sim, and a few sums.
import { World, wrap } from '../src/sim/world.js'; import { Terrain } from '../src/sim/terrain.js'; import { RIDE } from '../src/sim/config.js'; import { think } from '../src/sim/ai.js';
import { Person, KINDS } from './person.mjs';
export { World, Terrain, wrap };
export const T = new Terrain(11);
export const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; }, mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, sum = a => a.reduce((x, y) => x + y, 0);
export const table = rows => { const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i] ?? '').length))); for (const r of rows) console.log('  ' + r.map((c, i) => i ? String(c ?? '').padStart(w[i]) : String(c ?? '').padEnd(w[i])).join('  ')); };
export const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true; };

/** The same decision maker the rivals use, sat on a person's worm */
export const brain = (skill = .7, o = {}) => ({ skill, greed: .5, rage: .3, nerve: .5, lane: 0, t: 0, want: 0, boost: false, ...o });
/** Kinds of people. drive(W, w) runs before each step and may set input itself; goal is where the brain steers */
export const PEOPLE = {
  bot: (skill, n = 0) => ({ kind: `skill ${skill}`, brain: brain(skill, { lane: [.35, -.35, .7, -.7, 0][n % 5] }) }), // everybody has a side they like
  idle: () => ({ kind: 'hands off', input: () => ({ steer: 0, boost: false, use: false }) }),
  hands: (kind, n = 1) => { const P = new Person(kind, n + 1); return { kind: KINDS[kind].name, input: (W, w) => P.input(W, w) }; }, // hands that are late and a bit off, see person.mjs
  circle: () => ({ kind: 'holds left', input: () => ({ steer: 1, boost: false, use: false }) }),
  mash: () => ({ kind: 'mashes keys', input: (W, w) => { const k = W.tick / 23 | 0; return { steer: [1, -1, 0, 1, 0, -1, -1][k % 7], boost: k % 3 > 0, use: k % 2 > 0 }; } }),
};
/** main.js in one function: a thrown person gets a cut-scene (`watch` seconds of it), then comes back if the rules say so */
export const SKIP = 1, WATCH = 7;
export function seat(W, w, p) { w.person = p; p.gone = 0; w.bot = null; w.auto = p.brain ? { ...p.brain, ...(p.goal && { goal: p.goal }) } : null; if (p.tame) w.pilot = (W, w, dt) => { think(W, w, dt); p.tame(W, w); }; }
export function people(W, dt = 1 / 60) {
  for (const w of W.worms) { const p = w.person; if (!p) continue; if (w.state !== 'ride') { p.gone += dt; if (p.gone >= (p.watch ?? SKIP) && W.rules?.respawns && !w.out && !W.ended) { W.respawn(w); p.gone = 0; p.falls = (p.falls || 0) + 1; } continue; } p.gone = 0; if (p.input) w.input = p.input(W, w); }
}
/** a rider who keeps well clear of everybody and everything */
export const shy = (W, w, far = 120) => { let x = 0, z = 0; for (const o of W.worms) if (o !== w && o.state === 'ride') for (let i = 0; i < o.segs; i += 14) { const dx = w.x - o.px[i], dz = w.z - o.pz[i], d = Math.hypot(dx, dz) || 1; if (d < far) { const k = (far - d) / far / d; x += dx * k; z += dz * k; } } const O = W.wall, dx = w.x - O.x, dz = w.z - O.z, d = Math.hypot(dx, dz) || 1, edge = d - (O.r - 110); if (edge > 0) { x -= dx / d * edge * .05; z -= dz / d * edge * .05; } const l = Math.hypot(x, z); if (l < .02) { const a = (W.time / 11 | 0) * 2.4 + w.id; return [O.x + Math.cos(a) * O.r * .55, O.z + Math.sin(a) * O.r * .55]; } /* nobody to run from: go for a wander */ return [w.x + x / l * 80, w.z + z / l * 80]; };

/** Riding along somebody's side, the way a person does it: run parallel, close the gap, and pull away when it gets too tight. The rivals' own
 *  brain keeps clear of every worm, so it makes a poor pickpocket. `at` is where along the body to be, 0 at the head and 1 at the tail */
export function hug(W, w, o, { want = 3, at = .5, side: wantSide = 0 } = {}) {
  const h = w.hug || (w.hug = { t: 0, off: 0, d: want }); h.t -= 1 / 60; let bd = 1e9, b = 4; const n = o.segs; for (let i = 4; i < n - 3; i += 2) { const d = Math.hypot(o.px[i] - w.x, o.pz[i] - w.z); if (d < bd) { bd = d; b = i; } }
  const tx = o.px[b - 3] - o.px[b + 3], tz = o.pz[b - 3] - o.pz[b + 3], yaw = Math.atan2(tx, tz), taper = Math.min(1, .25 + (n - b) * 1.5 / (o.r * 4.5)), gap = bd - o.r * taper - w.r, side = (w.x - o.px[b]) * tz - (w.z - o.pz[b]) * tx > 0 ? 1 : -1; // 1 is their left
  if (wantSide && side !== wantSide) { const i = Math.min(n - 1, o.px.length - 4), l = Math.hypot(tx, tz) || 1, x = o.px[i] - tx / l * 30 + tz / l * 26 * wantSide, z = o.pz[i] - tz / l * 30 - tx / l * 26 * wantSide; w.input.steer = Math.max(-1, Math.min(1, wrap(Math.atan2(x - w.x, z - w.z) - w.yaw) * 2)); w.input.boost = false; w.input.use = false; return gap; } // round the tail
  const dull = 1 - (w.auto?.skill ?? .7); if (h.t <= 0) { h.t = .14 + dull * .5 + .1 * W.random(); h.off = (W.random() - .5) * (1.5 + dull * 16); h.d = gap; } // people see late, and a little wrong
  const miss = h.d - want + h.off, lean = Math.max(-.32, Math.min(.75, miss * .045)); w.input.steer = Math.max(-1, Math.min(1, wrap(yaw - side * lean - w.yaw) * 3)); w.input.boost = w.energy > 5 && (b / n > at + .06 || gap > 30); w.input.use = false; return gap;
}

/** counts the moments a rider would feel, and the longest stretch with none */
export class Beats {
  constructor(W, me) { this.me = me; this.n = 0; this.last = W.time; this.quiet = 0; this.by = {}; this.place = me.place; this.gaps = []; }
  hit(W, k) { this.n++; this.by[k] = (this.by[k] || 0) + 1; const g = W.time - this.last; if (g > this.quiet) { this.quiet = g; this.at = this.last; } this.last = W.time; }
  see(W) {
    const m = this.me, id = m.id; if (this.over) return; for (const e of W.events) {
      if (e.type === 'death') { if (e.id === id) this.hit(W, 'thrown'); else if (e.by === id) this.hit(W, 'unseated someone'); else if (Math.hypot(e.x - m.x, e.z - m.z) < 170) this.hit(W, 'someone falls close by'); }
      else if ((e.type === 'bump' || e.type === 'hit') && (e.id === id || e.by === id)) this.hit(W, e.type); else if (['dodge', 'clang', 'power', 'use'].includes(e.type) && e.id === id) this.hit(W, e.type); else if (e.type === 'impact' && Math.hypot(e.x - m.x, e.z - m.z) < 200) this.hit(W, 'ring lands close'); else if (e.type === 'land' && e.id === id && e.air > .9) this.hit(W, 'big air');
      else if (['take', 'drop'].includes(e.type)) this.hit(W, e.type === 'drop' ? 'dropped' : e.id === id ? 'bit it' : e.from === id ? 'lost it' : 'changed mouths'); else if (e.type === 'bonk' && (e.id === id || e.by === id)) this.hit(W, 'bonk');
      else if (['out', 'bank', 'breach', 'say', 'beat', 'surface', 'chomp', 'gulp', 'missed', 'gust', 'fence', 'snatch', 'finger'].includes(e.type) || e.type === 'bull' && e.on) this.hit(W, e.type); else if (e.type === 'note' && e.big && (e.id === undefined || e.id === id)) this.hit(W, 'big word'); }
    if (m.place !== this.place) { this.place = m.place; this.hit(W, 'place'); } const s = m.skim > .5; if (s && !this.sk) this.hit(W, 'skim'); this.sk = s; if (m.out && m.state !== 'ride') this.over = W.time;
  }
  end(W) { if (this.over) return this; const g = W.time - this.last; if (g > this.quiet) { this.quiet = g; this.at = this.last; } return this; }
}
/** nobody may be stuck, lost or broken */
export class Watch {
  constructor(W, allow = 9) { this.W = W; this.bad = new Map(); this.allow = allow; this.out = W.worms.map(() => 0); this.was = W.worms.map(w => [w.x, w.z, W.time, false, w.len]); }
  say(k, w) { if (!this.bad.has(k)) this.bad.set(k, `${k}: ${w.name} at ${this.W.time.toFixed(1)} s (${w.x?.toFixed(0)}, ${w.z?.toFixed(0)})`); }
  see() {
    const W = this.W; W.worms.forEach((w, i) => {
      if (![w.x, w.y, w.z, w.yaw, w.mass, w.len, w.r, w.speed, w.energy].every(Number.isFinite)) { this.say('not a number', w); return; }
      if (w.state !== 'ride') { this.was[i] = [w.x, w.z, W.time, false, w.len]; this.out[i] = 0; return; } if (w.mass < RIDE.startMass * .5) this.say('shrunk to nothing', w); if (!(w.grip >= 0 && w.grip <= w.full)) this.say('more buckles than the saddle has', w);
      const d = Math.hypot(w.x - W.wall.x, w.z - W.wall.z) - W.wall.r; this.out[i] = d > 30 ? this.out[i] + 1 / 60 : 0; if (this.out[i] > this.allow) this.say(`lost in the storm for ${this.allow} s`, w); if (Math.hypot(w.x, w.z) > 1190) this.say('off the edge of the map', w);
      if (!w.swim && !w.burrow && w.depth < .05 && w.y < W.terrain.height(w.x, w.z) - w.r * 1.2) this.say('under the sand', w); if (W.phase === 'count') this.was[i] = [w.x, w.z, W.time, false, w.len]; else if (W.time - this.was[i][2] > 6) { const idle = Math.hypot(w.x - this.was[i][0], w.z - this.was[i][1]) < 14 && w.len - this.was[i][4] < 5 && /* going round and round to eat is lunch, not stuck */ !w.person?.input && !(W.rules?.S && w.person); if (idle && this.was[i][3]) this.say('going nowhere for 12 s', w); this.was[i] = [w.x, w.z, W.time, idle, w.len]; } });
  }
}
/** words the player will read must be words */
export function words(o, where, out) { if (o === null || o === undefined || typeof o === 'boolean' || typeof o === 'function') return; if (typeof o === 'number') { if (!Number.isFinite(o)) out.add(`${where}: ${o}`); return; } if (typeof o === 'string') { if (/undefined|NaN|null|\[object|Infinity|  |-0\b|\bYou (is|was|has|takes|goes|rides)\b|\b1 (metres|riders|seconds|times)\b/.test(o)) out.add(`${where}: "${o}"`); return; } if (Array.isArray(o)) o.forEach((v, i) => words(v, `${where}[${i}]`, out)); else if (o.constructor === Object) for (const k in o) words(o[k], `${where}.${k}`, out); }
/** a number that changes if anything in the match does */
export function finger(W) { let h = 2166136261; const f = new Float64Array(1), b = new Uint8Array(f.buffer); const add = v => { f[0] = +v || 0; for (let i = 0; i < 8; i++) h = Math.imul(h ^ b[i], 16777619); }; add(W.tick); for (const w of W.worms) for (const k of ['x', 'y', 'z', 'yaw', 'mass', 'energy', 'kills', 'grip', 'speed']) add(w[k]); for (let i = 0; i < W.MAXM; i += 7) { add(W.mx[i]); add(W.mv[i]); } return (h >>> 0).toString(36); }
