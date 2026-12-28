// What a rival does about the orb: carry it and dodge, chase it, or cut it off in front. Plain functions, no drawing, nothing kept but a few numbers on the rider's own brain.
// orb: { x, y, z, vx, vz, r, id, t }. id: whose mouth it is in, -1 when it is loose. t: seconds since it last changed mouths.
//   carry, chase, cut (W, w, b, orb) each give back [x, z], where to ride. feet (W, w, b, orb) goes in the mode's drive(): ai.js decides about surge after it has asked where to go, so it would forget ours.
//   roles (W, orb, most) says who is after it just now, call it a couple of times a second. aim (W, w, b, orb) picks among the three, or gives back null for a rider who has something better to do.
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; }, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const WAYS = [0, .35, -.35, .75, -.75, 1.2, -1.2, 1.7, -1.7, 2.4, -2.4];

/** You have it. Look down eleven ways out, ride each of them for two seconds in your head, and take the one where the nearest nose stays furthest from your mouth. The storm, a dead end and above all a stone count against it: a stone knocks it out of your teeth */
export function carry(W, w, b, orb) {
  const go = () => [w.x + Math.sin(b.way) * 60, w.z + Math.cos(b.way) * 60]; b.hunt = true; if (b.look > W.time && b.way !== undefined) return go(); b.look = W.time + .2 + .4 * (1 - b.skill);
  const O = W.wall, v = Math.max(24, w.speed), turn = 1.6 * Math.pow(3.2 / w.r, .38) * .45, foes = W.worms.filter(q => q !== w && q.state === 'ride' && !(q.burrow > .5) && Math.hypot(q.x - w.x, q.z - w.z) < 170); let best = -1e9, way = w.yaw; b.near = 1e9; for (const q of foes) b.near = Math.min(b.near, Math.hypot(q.x - orb.x, q.z - orb.z) - q.r - orb.r);
  for (const f of WAYS) { let x = w.x, z = w.z, yaw = w.yaw, s = 0, worst = 170; const to = w.yaw + f; for (let t = .35; t <= 2.15; t += .45) { yaw += clamp(wrap(to - yaw), -turn, turn); x += Math.sin(yaw) * v * .45; z += Math.cos(yaw) * v * .45;
      for (const q of foes) { const d = Math.hypot(q.x - x, q.z - z) || 1, c = ((x - q.x) * Math.sin(q.yaw) + (z - q.z) * Math.cos(q.yaw)) / d; worst = Math.min(worst, d - Math.max(20, q.speed) * t * (.55 + .45 * Math.max(0, c)) + 12 * t); }
      const R = Math.hypot(x - O.x, z - O.z); if (R > O.r - 45) s -= (R - O.r + 45) * .9; for (const p of W.pillars) if (p.stone.up > .6 && Math.hypot(p.x - x, p.z - z) < p.r + w.r + 7) s -= 40; for (let i = 24; i < w.segs; i += 5) if (Math.hypot(w.px[i] - x, w.pz[i] - z) < w.r * 1.5) { s -= 6; break; } }
    s += clamp(worst, -60, 90) - Math.abs(f) * 5 + (W.random() - .5) * 40 * (1 - b.skill); if (s > best) { best = s; way = to; } }
  b.way = way; return go();
}
/** where it will be by the time I can be there, if it goes on as it is */
function meet(w, orb, v) { let t = 0; for (let k = 0; k < 4; k++) t = Math.min(2.4, Math.hypot(orb.x + orb.vx * t - w.x, orb.z + orb.vz * t - w.z) / v); return [orb.x + orb.vx * t, orb.z + orb.vz * t]; }
/** can I turn onto it from here, or is it inside my turning circle? Three rivals once went round a ball lying still in open sand for a minute */
function inside(w, x, z) { const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), dx = x - w.x, dz = z - w.z, side = dx * fz - dz * fx > 0 ? 1 : -1, R = Math.max(24, w.speed) / (1.5 * Math.pow(3.2 / w.r, .38)); return Math.hypot(dx - side * fz * R, dz + side * fx * R) < R - w.r * 1.2; }
/** A loose orb leans to the nearest mouth, so it can come trotting along behind you like a dog. Then riding on takes it with you for ever: turn round and pick it up. That is `tame` */
/** Somebody else has it, or nobody. Ride at where it is going to be. The dull ones misjudge that, a little differently every couple of seconds */
export function chase(W, w, b, orb) {
  b.hunt = true; if (!(b.guess > W.time)) { b.guess = W.time + 1.2 + 1.6 * W.random(); b.slip = (W.random() - .5) * 40 * (1.1 - b.skill); } const [x, z] = meet(w, orb, 42 + 14 * b.skill), v = Math.hypot(orb.vx, orb.vz) || 1, d = Math.hypot(orb.x - w.x, orb.z - w.z), k = b.slip * clamp((d - 25) / 40, 0, 1), X = x + orb.vz / v * k, Z = z - orb.vx / v * k; const tame = orb.id < 0 && orb.vx * Math.sin(w.yaw) + orb.vz * Math.cos(w.yaw) > .6 * w.speed; if (inside(w, X, Z) && !tame) { b.wide = true; return [w.x + Math.sin(w.yaw) * 60, w.z + Math.cos(w.yaw) * 60]; } /* ride on until it is not, then come again */ b.wide = false; return [X, Z];
}
/** Get out in front of it, turn round, and let it come to you */
export function cut(W, w, b, orb) {
  const v = Math.hypot(orb.vx, orb.vz); if (orb.id < 0 || v < 12) return chase(W, w, b, orb); b.hunt = true; const fx = orb.vx / v, fz = orb.vz / v, X = w.x - orb.x, Z = w.z - orb.z, ahead = X * fx + Z * fz, lead = 75 + 40 * (b.nerve ?? .5); if (ahead > lead * .6 || Math.hypot(X, Z) < 45) return chase(W, w, b, orb);
  const side = Math.sign(X * fz - Z * fx) || 1; return [orb.x + fx * (lead + 25) + fz * side * 28, orb.z + fz * (lead + 25) - fx * side * 28];
}
/** The nearest few go for it, every second one of them out in front. Whoever is already after it has a head start, so nobody changes their mind twice a second */
export function roles(W, orb, most = 3) { const L = W.worms.filter(w => (w.bot || w.auto) && w.id !== orb.id && w.state === 'ride').map(w => [Math.hypot(w.x - orb.x, w.z - orb.z) - ((w.bot || w.auto).role > 0 ? 25 : 0), w]).sort((p, q) => p[0] - q[0] || p[1].id - q[1].id); L.forEach(([, w], i) => { (w.bot || w.auto).role = i < most ? i % 2 ? 2 : 1 : 0; }); }
export function aim(W, w, b, orb) {
  if (orb.id === w.id) { b.mad = -1; return carry(W, w, b, orb); } b.way = undefined; const d = Math.hypot(orb.x - w.x, orb.z - w.z); b.mad = orb.id >= 0 && b.role && d < 70 ? orb.id : -1; // this near, stop being careful round that one worm: you are riding at its mouth
  if (orb.id < 0 && d < 220) return chase(W, w, b, orb); return b.role === 2 ? cut(W, w, b, orb) : b.role ? chase(W, w, b, orb) : null;
}
export function feet(W, w, b, orb) {
  const d = Math.hypot(orb.x - w.x, orb.z - w.z); if (orb.id === w.id) { b.boost = w.energy > 2 && (b.near ?? 99) < (b.boost ? 40 : 26) + 14 * b.skill; if (w.item && !w.rolling) b.use = b.near < 30; return; } // it does not grow back while you carry: spend it when somebody is close, not before
  if (orb.id >= 0 && !b.role) return; const off = Math.abs(wrap(Math.atan2(orb.x - w.x, orb.z - w.z) - w.yaw)); b.boost = w.energy > (b.boost ? 3 : 30) && off < (d < 60 ? .35 : 1) && d < 220 && !b.wide; if ((w.item === 'gale' || w.item === 'gale3') && !w.rolling) b.use = off < .5 && d > 30 && d < 160;
}
