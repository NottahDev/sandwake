// Rival riders. Each has its own skill, greed and temper, sees threats imperfectly, and makes mistakes.
import { WORLD_R, GATES, SPINE } from './config.js';
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const FAN = [0, .22, -.22, .48, -.48, .85, -.85, 1.3, -1.3], AHEAD = [10, 22, 38, 58, 80];

export function think(W, w, dt) {
  const b = w.bot || w.auto, inp = w.input; b.t -= dt;
  if (b.t <= 0) { b.t = .09 + .09 * (1 - b.skill) + .03 * W.random(); decide(W, w, b); }
  const e = wrap(b.want - w.yaw); inp.steer = Math.max(-1, Math.min(1, e * 2.6)); inp.boost = b.boost; inp.use = b.use && !w.held; b.use = false;
}

function decide(W, w, b) {
  const [tx, tz] = goal(W, w, b), toGoal = Math.atan2(tx - w.x, tz - w.z), k = Math.max(.8, w.speed / 38); let best = -1e9, ang = 0, danger0 = 0;
  for (const f of FAN) {
    let cost = 0; let x = w.x, z = w.z, a = w.yaw, pd = 0;
    for (const d0 of AHEAD) { const d = d0 * k; const q = Math.min(1, d / (26 * k)); a = w.yaw + f * q; x += Math.sin(a) * (d - pd); z += Math.cos(a) * (d - pd); pd = d; const near = 1 - d / (95 * k);
      let hit = 0; W.near(x, z, w.r + 13, w.id, (o, i, dd) => { const c = w.r + o.r + 2.2; if (dd < c) { const under = o.py[i] - w.y > o.r + w.r; if (!under) hit = Math.max(hit, 1 + (1 - dd / c)); } else if (dd < c + 5) hit = Math.max(hit, .25); });
      if (hit && W.random() < .72 + .28 * b.skill) cost += hit * near * near * 9;
      for (const p of W.pillars) { const c = p.r + w.r + 3; const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < c * c) cost += near * (p.stone.up < .6 ? 0 : p.stone.s > 15 ? 2.6 : 1.2); }
      const R = Math.hypot(x, z); if (R > WORLD_R - 25) cost += near * (R - WORLD_R + 30) * .12; }
    if (f === 0) danger0 = cost; const s = Math.cos(wrap(w.yaw + f - toGoal)) * 1.9 - cost - Math.abs(f) * .12 + (W.random() - .5) * .5 * (1 - b.skill); if (s > best) { best = s; ang = f; }
  }
  b.want = w.yaw + ang; if (ang === 0 && danger0 < .4) { const e = wrap(toGoal - w.yaw); b.want = w.yaw + Math.max(-.7, Math.min(.7, e)); }
  const lined = Math.abs(wrap(toGoal - w.yaw)) < .3, race = W.mode === 'race';
  b.boost = danger0 < .5 && lined && (b.boost ? w.energy > 8 : w.energy > (race ? 38 - 20 * b.skill : 70 - 40 * b.rage)) && (race || b.hunt || W.random() < .1);
  if (w.item && !w.rolling && W.random() < .3) {
    const i = w.item; let near = 0, behind = 0; for (const o of W.worms) if (o !== w && o.state === 'ride') { const dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz); if (d < 85) near++; if (d < 170 && dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw) < 0) behind++; }
    const hunted = W.falls.some(f => f.target === w.id && f.T - f.t < 1.5) || W.pikes.some(p => p.target === w.id && p.d < 70);
    b.use = i === 'gale' || i === 'gale3' ? lined && danger0 < .4 && !w.gale : i === 'burrow' ? hunted && W.random() < b.skill || danger0 > 3 || W.random() < .015 : i === 'iron' ? hunted || near > 1 || W.random() < .05 : i === 'glass' ? behind > 0 && W.random() < .4 || W.random() < .03 : i === 'pike' ? w.place > 1 && W.random() < .4 : i === 'ringfall' || i === 'quake' ? w.place > 2 && W.random() < .2 : W.random() < .3;
  }
}

function goal(W, w, b) {
  b.hunt = false;
  if (W.mode === 'race' && !w.done) { const g = W.track.gates[w.gate], n = W.track.gates[(w.gate + 1) % GATES], d = Math.hypot(g.x - w.x, g.z - w.z), o = b.lane * 20; let x = g.x - g.dz * o + g.dx * 12, z = g.z + g.dx * o + g.dz * 12; if (d < 60) { const t = (60 - d) / 110; x += (n.x - x) * t * .25; z += (n.z - z) * t * .25; } if (d > 90) { const s = snack(W, w, b, 55); if (s) return s; } return [x, z]; }
  if (b.rage > .45) { let t = null, bd = 150; for (const o of W.worms) if (o !== w && o.state === 'ride' && o.mass > 20) { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < bd) { bd = d; t = o; } } if (t && W.random() < b.rage) { b.hunt = true; const l = bd * .55 + 22; return [t.x + Math.sin(t.yaw) * l, t.z + Math.cos(t.yaw) * l]; } }
  if (!w.item && b.greed > .3) for (const p of W.powers) if (p.t <= 0 && Math.hypot(p.x - w.x, p.z - w.z) < 110) return [p.x, p.z];
  const s = snack(W, w, b, 130); if (s) { b.home = s; return s; }
  if (!b.home || Math.hypot(b.home[0] - w.x, b.home[1] - w.z) < 30) { const a = W.random() * 6.283, d = Math.sqrt(W.random()) * WORLD_R * .85; b.home = [Math.cos(a) * d, Math.sin(a) * d]; } return b.home;
}
// the most rewarding salt within reach that does not need a U-turn
function snack(W, w, b, range) {
  let bs = 0, bx = 0, bz = 0; const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
  for (let k = 0; k < 44; k++) { const i = W.random() * W.MAXM | 0; if (!W.mv[i]) continue; const dx = W.mx[i] - w.x, dz = W.mz[i] - w.z, d = Math.hypot(dx, dz); if (d > range || d < w.r) continue; const c = (dx * fx + dz * fz) / d; if (c < (W.mode === 'race' ? .86 : .1)) continue; const s = W.mv[i] * (c + .4) / (d + 12) * (.4 + b.greed); if (s > bs) { bs = s; bx = W.mx[i]; bz = W.mz[i]; } }
  return bs ? [bx, bz] : null;
}
