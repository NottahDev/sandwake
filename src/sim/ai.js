// Rival riders. Each has its own skill, greed and temper, sees threats imperfectly, and makes mistakes.
import { GATES, SPINE, GATE_HALF, RIVALS } from './config.js';
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const FAN = [0, .22, -.22, .48, -.48, .85, -.85, 1.3, -1.3], AHEAD = [10, 22, 38, 58, 80];

export function think(W, w, dt) {
  const b = w.bot || w.auto, inp = w.input; b.t -= dt;
  if (b.t <= 0) { b.t = .09 + .09 * (1 - b.skill) + .03 * W.random(); decide(W, w, b); }
  const e = wrap(b.want - w.yaw); inp.steer = Math.max(-1, Math.min(1, e * 2.6)); inp.boost = b.boost; inp.use = b.use && !w.held; b.use = false;
}

function decide(W, w, b) {
  const [tx, tz] = goal(W, w, b), toGoal = Math.atan2(tx - w.x, tz - w.z), k = Math.max(.8, w.speed / 38); let best = -1e9, ang = 0, danger0 = 0;
  // on the course nobody cuts across a nose: where will that head be by the time I get there? The hot-headed only bother for people
  const noses = W.course && !w.eats ? W.worms.filter(o => o !== w && o.id !== b.mad && o.state === 'ride' && !o.done && !(o.bot && b.rage > .55)) : [];
  const mouth = W.course && !w.done ? W.track.gates[w.gate] : null, along = (x, z) => (x - mouth.x) * mouth.dx + (z - mouth.z) * mouth.dz, beside = (x, z) => Math.abs((z - mouth.z) * mouth.dx - (x - mouth.x) * mouth.dz); // a gate is ridden through, not round
  for (const f of FAN) {
    let cost = 0; let x = w.x, z = w.z, a = w.yaw, pd = 0, was = mouth ? along(x, z) : 0;
    for (const d0 of AHEAD) { const d = d0 * k; const q = Math.min(1, d / (26 * k)); a = w.yaw + f * q; x += Math.sin(a) * (d - pd); z += Math.cos(a) * (d - pd); pd = d; const near = 1 - d / (95 * k);
      if (w.eats) continue; // nothing out there is a problem for this one
      if (mouth) { const al = along(x, z); if (was < 0 && al >= 0 && beside(x, z) > GATE_HALF - w.r) cost += 4 * near; was = al; }
      let hit = 0; W.near(x, z, w.r + 13 + (W.tallest - 8.2), w.id, (o, i, dd) => { if (o.id === b.mad) return; const c = w.r + o.r + 2.2; if (dd < c) { const under = o.py[i] - w.y > o.r + w.r; if (!under) hit = Math.max(hit, 1 + (1 - dd / c)); } else if (dd < c + 5) hit = Math.max(hit, .25); });
      for (const o of noses) { const t = d / Math.max(20, w.speed) * o.speed; if (Math.hypot(o.x + Math.sin(o.yaw) * t - x, o.z + Math.cos(o.yaw) * t - z) < w.r + o.r + 8) hit = Math.max(hit, .7); }
      if (hit && W.random() < .72 + .28 * b.skill) cost += hit * near * near * (W.safe ? 3 : 9);
      for (const p of W.pillars) { const c = p.r + w.r + 3; const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < c * c) cost += near * (p.stone.up < .6 ? 0 : p.stone.s > 15 ? 2.6 : 1.2); }
      const O = W.wall, R = Math.hypot(x - O.x, z - O.z); if (R > O.r - 25) cost += near * (R - O.r + 30) * .12; }
    if (f === 0) danger0 = cost; if (W.course && b.way !== undefined) cost += 8 * Math.max(0, Math.abs(wrap(w.yaw + f - b.way)) - 1.05); /* boxed in is no reason to face the other way: sit it out beside them */ const s = Math.cos(wrap(w.yaw + f - toGoal)) * 1.9 - cost - Math.abs(f) * .12 + (W.random() - .5) * .5 * (1 - b.skill); if (s > best) { best = s; ang = f; }
  }
  b.want = w.yaw + ang; if (ang === 0 && danger0 < .4) { const e = wrap(toGoal - w.yaw); b.want = w.yaw + Math.max(-.7, Math.min(.7, e)); }
  const lined = Math.abs(wrap(toGoal - w.yaw)) < .3, race = W.course;
  const spare = race ? 50 * (1 - b.skill) : 0; // the slower ones never use the last of it
  b.boost = danger0 < .5 && lined && (b.boost ? w.energy > 8 + spare : w.energy > (race ? 38 - 20 * b.skill + spare * 1.1 : 70 - 40 * b.rage)) && (race || b.hunt || W.random() < .1);
  if (w.item && !w.rolling && W.random() < .3) {
    const i = w.item; let near = 0, behind = 0; for (const o of W.worms) if (o !== w && o.state === 'ride') { const dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz); if (d < 85) near++; if (d < 170 && dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw) < 0) behind++; }
    const hunted = W.falls.some(f => f.target === w.id && f.T - f.t < 1.5) || W.pikes.some(p => p.target === w.id && p.d < 70);
    b.use = i === 'gale' || i === 'gale3' ? lined && danger0 < .4 && !w.gale : i === 'burrow' ? hunted && W.random() < b.skill || danger0 > 3 || W.random() < .015 : i === 'iron' ? hunted || near > 1 || W.random() < .05 : i === 'glass' ? behind > 0 && W.random() < .4 || W.random() < .03 : i === 'pike' ? w.place > 1 && W.random() < .4 : i === 'ringfall' || i === 'quake' ? w.place > 2 && W.random() < .2 : W.random() < .3;
  }
  W.rules?.drive?.(W, w, b);
}

function goal(W, w, b) {
  b.hunt = false; const to = b.goal?.(W, w, b) || W.rules?.goal?.(W, w, b); if (to) return to;
  if (W.course) return course(W, w, b);
  if (b.rage > .45) { let t = null, bd = 150; for (const o of W.worms) if (o !== w && o.state === 'ride' && o.mass > 20) { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < bd) { bd = d; t = o; } } if (t && W.random() < b.rage) { b.hunt = true; const l = bd * .55 + 22; return [t.x + Math.sin(t.yaw) * l, t.z + Math.cos(t.yaw) * l]; } }
  if (!w.item && b.greed > .3) for (const p of W.powers) if (p.t <= 0 && Math.hypot(p.x - w.x, p.z - w.z) < 110) return [p.x, p.z];
  const s = snack(W, w, b, 130); if (s) { b.home = s; return s; }
  if (!b.home || Math.hypot(b.home[0] - w.x, b.home[1] - w.z) < 30) { const a = W.random() * 6.283, O = W.wall, d = Math.sqrt(W.random()) * O.r * .85; b.home = [O.x + Math.cos(a) * d, O.z + Math.sin(a) * d]; } return b.home;
}
/** the way round: along the course in a lane of your own, through the gate and not round it. Nothing behind you is worth turning for, not even a gate */
function course(W, w, b) {
  const P = W.track.pts, n = P.length, S = n / GATES, home = !!w.done, end = home ? n : (w.gate || GATES) * S, g = W.track.gates[w.gate], dg = home ? 1e3 : Math.hypot(g.x - w.x, g.z - w.z), o = home ? (b.lane < 0 ? -1 : 1) * (GATE_HALF - 12) : b.lane * RIVALS.lanes / 2; // home already: keep to the edge and let them race
  let k = end, bd = 1e9; for (let i = home ? 0 : end - S; i <= end; i++) { const p = P[i % n], d = (p[0] - w.x) ** 2 + (p[1] - w.z) ** 2; if (d < bd) { bd = d; k = i; } }
  let far = 40 + w.speed * .7, j = k; const stop = home || dg < 42 ? j + S : end; while (far > 0 && j < stop) { const p = P[j % n], q = P[(j + 1) % n]; far -= Math.hypot(q[0] - p[0], q[1] - p[1]); j++; }
  const p = P[j % n], q = P[(j + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l, on = far > 0 ? 12 : 0, x = p[0] - dz * o + dx * on, z = p[1] + dx * o + dz * on; b.way = Math.atan2(dx, dz); if (home || dg < 90) return [x, z];
  // now and then a hot head loses its temper at a person and rides its nose into their side. It is the one in the saddle that comes off, and the longer you are the more side there is
  if (b.mad >= 0) { const v = W.worms[b.mad], i = b.till > W.time && v.state === 'ride' && !v.grace && !v.done ? side(w, v, dx, dz) : -1; if (i >= 0) return [v.px[i], v.pz[i]]; b.mad = -1; b.calm = W.time + RIVALS.calm; }
  else if (!W.rules && b.rage > .55 && !w.grace && !(b.calm > W.time) && W.random() < RIVALS.temper) for (const v of W.worms) if (!v.bot && v.state === 'ride' && !v.done && !v.grace && side(w, v, dx, dz) >= 0) { b.mad = v.id; b.till = W.time + 2.5; break; }
  // a hot head swerves across a rival now and then, two seconds at a time and always forwards. Never across a person
  if (b.rage > .55) { if (!(b.cut > W.time) && W.random() < .05) for (const v of W.worms) { if (v === w || !v.bot || v.state !== 'ride' || v.done || v.grace) continue; const X = v.x - w.x, Z = v.z - w.z, back = -(X * dx + Z * dz), side = Math.abs(X * dz - Z * dx); if (back > 2 && back < 40 && side > 9 && side < 36) { b.cut = W.time + 2; b.who = v.id; break; } }
    const v = b.cut > W.time && W.worms[b.who]; if (v && v.state === 'ride') { const over = 1.4 * ((v.z - w.z) * dx - (v.x - w.x) * dz); return [w.x + dx * 24 - dz * over, w.z + dz * 24 + dx * over]; } }
  // salt, if it is in front and a few metres off the line at most. Pick one and stay with it
  const gx = x - w.x, gz = z - w.z, L = Math.hypot(gx, gz) || 1, near = i => { if (!W.mv[i]) return 0; const mx = W.mx[i] - w.x, mz = W.mz[i] - w.z, al = (mx * gx + mz * gz) / L, off = Math.abs(mx * gz - mz * gx) / L; return al < 9 || al > 70 || off > 14 || off > al * .4 ? 0 : W.mv[i] / (al + 3 * off + 10); };
  if (!(b.salt >= 0 && near(b.salt))) { b.salt = -1; let bs = 0; for (let i = 0; i < 44; i++) { const m = W.random() * W.MAXM | 0, s = near(m); if (s > bs) { bs = s; b.salt = m; } } if (W.random() > b.greed * 1.4) b.salt = -1; } return b.salt < 0 ? [x, z] : [W.mx[b.salt], W.mz[b.salt]];
}
/** where along somebody's body a nose would land square, going forwards: well behind their saddle, and still there when it arrives. -1 if nowhere */
function side(w, v, dx, dz) { let at = -1, bs = .72; for (let i = 14; i < v.segs - 5; i += 3) { const X = v.px[i] - w.x, Z = v.pz[i] - w.z, D = Math.hypot(X, Z); if (D > 46 || D < 12 || X * dx + Z * dz < 5) continue; if ((v.segs - i) * SPINE < D * v.speed / Math.max(20, w.speed) + 6) continue; const tx = v.px[i - 2] - v.px[i + 2], tz = v.pz[i - 2] - v.pz[i + 2], q = Math.abs(X * tz - Z * tx) / (D * (Math.hypot(tx, tz) || 1)); if (q > bs) { bs = q; at = i; } } return at; }
// the most rewarding salt within reach that does not need a U-turn
function snack(W, w, b, range) {
  let bs = 0, bx = 0, bz = 0; const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
  for (let k = 0; k < 44; k++) { const i = W.random() * W.MAXM | 0; if (!W.mv[i]) continue; const dx = W.mx[i] - w.x, dz = W.mz[i] - w.z, d = Math.hypot(dx, dz); if (d > range || d < w.r) continue; const c = (dx * fx + dz * fz) / d; if (c < .1) continue; const s = W.mv[i] * (c + .4) / (d + 12) * (.4 + b.greed); if (s > bs) { bs = s; bx = W.mx[i]; bz = W.mz[i]; } }
  return bs ? [bx, bz] : null;
}
