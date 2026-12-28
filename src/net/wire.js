// Turns a World into small messages and back. Pure data: tested headless in tools/netsim.mjs.
import { POWER_KEYS, TICK, SPINE, PATH_CAP } from '../sim/config.js';
import { wrap } from '../sim/world.js';
const STATES = ['ride', 'loose', 'gone'], TIMERS = ['gale', 'iron', 'lode', 'burrow', 'stun', 'grace', 'rolling', 'gripT'], r = (v, k) => Math.round(v * k);

/** ack(id) tells each guest which of its own ticks this state corresponds to */
export function pack(W, ack = () => 0) {
  return {
    k: W.tick, p: W.phase === 'count' ? r(W.count, 100) : 0, tm: r(W.time, 100), rt: r(W.runT || 0, 100),
    w: W.worms.map(w => { let mask = 0; const t = []; TIMERS.forEach((n, i) => { if (w[n] > 0) { mask |= 1 << i; t.push(r(w[n], 20)); } }); return [STATES.indexOf(w.state), r(w.x, 20), r(w.y, 20), r(w.z, 20), r(w.yaw, 1000), r(w.vy, 10), r(w.mass, 10), r(w.speed, 10), r(w.energy, 1), (w.boosting ? 1 : 0) | (w.grounded ? 2 : 0) | (w.skim > .5 ? 4 : 0) | (w.input.boost ? 8 : 0), r(w.input.steer || 0, 50), r(w.depth, 100), w.item ? POWER_KEYS.indexOf(w.item) + 1 : 0, w.charges, w.grip, w.lap, w.gate, w.done, w.place || 0, w.kills, ack(w.id), mask, ...t]; }),
    f: W.falls.map(f => [f.n, f.target, r(f.x, 10), r(f.z, 10), r(f.t, 100), f.by]), i: W.pikes.map(p => [p.n, p.target, r(p.x, 10), r(p.z, 10), r(p.yaw, 100), r(p.t, 50), p.by]), g: W.glass.map(g => [g.n, r(g.x, 10), r(g.z, 10), r(g.t, 20), g.by]), d: W.rocks.filter(q => q.up < 1 && q.down > 0).map(q => q.i), ...(W.rules?.pack && { x: W.rules.pack(W) }),
  };
}
/** opts.self: this guest's worm id. opts.lag: one-way delay, seconds. opts.hist: ring buffer of own past states */
export function apply(W, s, { self, lag, hist }) {
  if (s.k <= (W.lastK || 0)) return false; W.lastK = s.k; W.phase = s.p ? 'count' : 'run'; if (s.p) W.count = s.p / 100; W.time = s.tm / 100 + lag; W.runT = s.rt / 100;
  s.w.forEach((d, id) => {
    const w = W.worms[id], st = STATES[d[0]]; let [, x, y, z, yaw, vy, mass, speed] = d; x /= 20; y /= 20; z /= 20; yaw /= 1000; vy /= 10; speed /= 10; w.mass = mass / 10; w.skim = d[9] & 4 ? 1 : 0; w.grip = d[14]; w.lap = d[15]; w.gate = d[16]; w.done = d[17]; w.place = d[18]; w.kills = d[19]; w.item = d[12] ? POWER_KEYS[d[12] - 1] : null; w.charges = d[13]; if (w.mass > w.best) w.best = w.mass;
    let q = 22; TIMERS.forEach((n, i) => { w[n] = d[21] & (1 << i) ? d[q++] / 20 : 0; });
    if (st === 'ride' && w.state !== 'ride') { w.spawn(W, x, z, yaw, w.mass); w.grace = .1; w.corr = null; w.bled = null; return; } if (st !== 'ride') { if (w.state === 'ride' && st === 'loose') { w.state = 'loose'; w.stateT = 0; w.lastMass = w.mass; } if (st === 'gone') w.state = 'gone'; return; }
    w.energy = d[8]; let ex, ey, ez, ea; w.bled = w.bled || [0, 0, 0, 0];
    if (id === self) { // compare with where I was at the tick the host is talking about
      const h = hist[((d[20] % 256) + 256) % 256]; if (!h || h.k !== d[20]) return; ex = x - h.x - (w.bled[0] - h.b[0]); ey = y - h.y - (w.bled[1] - h.b[1]); ez = z - h.z - (w.bled[2] - h.b[2]); ea = wrap(yaw - h.yaw - (w.bled[3] - h.b[3]));
    } else { w.input = { steer: d[10] / 50, boost: !!(d[9] & 8), use: false }; const tr = w.yawRate * lag, a = yaw + tr * .5; ex = x + Math.sin(a) * speed * lag - w.x; ez = z + Math.cos(a) * speed * lag - w.z; ey = y + (d[9] & 2 ? 0 : vy * lag) - w.y; ea = wrap(yaw + tr - w.yaw); w.speed += (speed - w.speed) * .4; if (!(d[9] & 2)) w.vy += (vy - 23 * lag - w.vy) * .5; }
    if (Math.hypot(ex, ez) > 34) { for (let i = 0; i < PATH_CAP; i++) { w.px[i] += ex; w.py[i] += ey; w.pz[i] += ez; } w.x += ex; w.y += ey; w.z += ez; w.yaw = wrap(w.yaw + ea); w.bled[0] += ex; w.bled[1] += ey; w.bled[2] += ez; w.bled[3] += ea; w.corr = null; } else w.corr = [ex, Math.abs(ey) > .25 ? ey : 0, ez, ea];
  });
  W.order = [...W.worms].sort((a, b) => a.place - b.place);
  const keep = (list, rows, make, fix) => rows.map(d => { const o = list.find(q => q.n === d[0]); if (o) { fix?.(o, d); return o; } return make(d); }); const by = d => d[d.length - 1];
  W.falls = keep(W.falls, s.f, d => ({ n: d[0], target: d[1], x: d[2] / 10, z: d[3] / 10, t: d[4] / 100 + lag, T: 3.6, by: by(d) }), (o, d) => { o.target = d[1]; }); W.pikes = keep(W.pikes, s.i, d => ({ n: d[0], target: d[1], x: d[2] / 10, z: d[3] / 10, yaw: d[4] / 100, t: d[5] / 50, d: 99, by: by(d) }), (o, d) => { const a = d[4] / 100, x = d[2] / 10 + Math.sin(a) * 82 * lag, z = d[3] / 10 + Math.cos(a) * 82 * lag; o.target = d[1]; o.x += (x - o.x) * .35; o.z += (z - o.z) * .35; }); W.glass = keep(W.glass, s.g, d => ({ n: d[0], x: d[1] / 10, z: d[2] / 10, y: W.terrain.height(d[1] / 10, d[2] / 10), t: d[3] / 20, by: by(d) })); W.stones = new Set(s.d); if (s.x) W.rules?.unpack?.(W, s.x, lag);
  return true;
}
export const saltRow = (W, i) => [i, r(W.mx[i], 10), r(W.mz[i], 10), r(W.mv[i], 10)];
export function applySalt(W, rows, fresh) { for (const [i, x, z, v] of rows) { if (!(i >= 0 && i < W.MAXM)) continue; W.ghost.delete(i); const was = W.mv[i]; W.mx[i] = x / 10; W.mz[i] = z / 10; W.my[i] = W.terrain.height(W.mx[i], W.mz[i]); W.mv[i] = v / 10; W.mt[i] = v && !was && !fresh ? .8 : 0; } }
// state changes that arrive as events because they happen at an instant
export function applyEvent(W, e) {
  const w = W.worms[e.id]; if (e.type === 'death') { if (w.state === 'ride') { w.state = 'loose'; w.stateT = 0; w.lastMass = w.mass; } }
  else if (e.type === 'spawn') { w.spawn(W, e.x, e.z, e.yaw, e.mass); w.corr = null; w.bled = null; }
  else if (e.type === 'break') { const q = W.rocks[e.i]; q.up = 0; W.stones.add(e.i); }
  else if (e.type === 'power') { const p = W.powers[e.pad]; if (p) p.t = 5; }
}
