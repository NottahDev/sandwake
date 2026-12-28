// Test riders who steer like people, not like the rivals. A person sees the world a third of a second late, aims a bit
// wrong, taps keys instead of turning a dial, looks where they are going and mostly not at what is right beside them.
// They only use what is on the screen, and they roll their own dice, so the same person rides the same way whatever we
// do to the rules or to the rivals. That is the point: when a number changes, it was not the rider who changed.
const TAU = Math.PI * 2, wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; }, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** lag: seconds from eye to hand. look: seconds between looks. aim: degrees they are off by. ahead: how many seconds of road they read. notice: chance of
 *  seeing a worm in front on any one look. side: the same for one alongside. room: metres they like to leave. brake: chance of letting go of surge when
 *  something is in the way. foresee: how well they judge a turn they have already started. tank: how full before they surge again. salt: how easily led astray */
export const KINDS = {
  first: { name: 'first-timer', lag: .42, look: .17, aim: 9, ahead: .8, notice: .62, side: .2, room: 1, brake: .25, foresee: .45, tank: 30, salt: .5 },
  average: { name: 'average rider', lag: .32, look: .12, aim: 5.5, ahead: 1.1, notice: .8, side: .4, room: 2.2, brake: .5, foresee: .75, tank: 36, salt: .35 },
  good: { name: 'practised rider', lag: .23, look: .08, aim: 2.5, ahead: 1.5, notice: .95, side: .7, room: 3, brake: .75, foresee: .95, tank: 30, salt: .25 },
};
const FAN = [0, .22, -.22, .5, -.5, .95, -.95];

export class Person {
  constructor(kind, n = 1) { const r = dice(n * 9973 + kind.length * 131 + 7); this.K = KINDS[kind]; this.kind = kind; this.r = r; this.q = []; this.t = 0; this.keys = n % 2 === 1; this.lane = r() * 1.4 - .7; this.steer = 0; this.key = 0; this.boost = false; this.err = 0; this.errT = 0; this.back = false; this.hold = 1 + 3 * r(); this.press = 0; }
  /** a person who has just been put back on a worm starts afresh */
  reset() { this.q.length = 0; this.t = 0; this.key = 0; this.steer = 0; this.back = false; this.snack = null; }
  /** one tick: what their hands are doing now, which is about what they saw a moment ago */
  input(W, w, dt = 1 / 60) {
    const K = this.K; if ((this.t -= dt) <= 0) { this.t = K.look * (.7 + .6 * this.r()); this.q.push([W.time + K.lag * (.8 + .4 * this.r()), this.look(W, w)]); }
    while (this.q.length && this.q[0][0] <= W.time) { const d = this.q.shift()[1]; this.key = d.key; this.boost = d.boost; }
    this.steer += (this.key - this.steer) * (1 - Math.exp(-dt * (this.keys ? 7 : 16))); // the same smoothing the real keys and mouse get
    let use = false; if (w.item && !w.rolling) { if ((this.hold -= dt) <= 0) { this.press = 5; this.hold = .6 + 4 * this.r(); } } if (this.press > 0) { this.press--; use = true; }
    return { steer: this.steer, boost: this.boost, use };
  }
  look(W, w) {
    const K = this.K, r = this.r, yaw = w.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), v = Math.max(22, w.speed), far = v * K.ahead + 12;
    let [tx, tz] = this.where(W, w); const to = Math.atan2(tx - w.x, tz - w.z); if (W.time > this.errT) { this.errT = W.time + .5 + .7 * r(); this.err = (r() + r() + r() - 1.5) * 1.15 * K.aim * Math.PI / 180; }
    // what is in the way, as far as they noticed. Bodies are circles every few metres; a head is judged by where it is going, roughly
    const cost = FAN.map(() => 0); let side = 0;
    for (const o of W.worms) { if (o === w || o.state !== 'ride' || o.burrow > .5 || o.id === W.rules?.orb?.id) continue; /* the one with the orb is not in the way, it is where you are going */ const see = r(); const ox = Math.sin(o.yaw), oz = Math.cos(o.yaw);
      for (let i = 0; i < o.segs; i += 3) { let dx = o.px[i] - w.x, dz = o.pz[i] - w.z; const d = Math.hypot(dx, dz); if (d > far + 20) { i += 6; continue; } const f0 = dx * fx + dz * fz; if (i < 5) { const t = Math.max(0, f0) / v * .6; dx += ox * o.speed * t; dz += oz * o.speed * t; } const f = dx * fx + dz * fz, s = dx * fz - dz * fx, need = w.r + o.r + K.room; // s > 0: on the side a growing yaw turns to
        if (Math.abs(s) < need + 2 && f > -12 && f < 7) { if (see < K.side) side -= Math.sign(s) * (1 - Math.max(0, Math.abs(s) - w.r - o.r) / (K.room + 2)); continue; }
        if (f < 3 || see > K.notice || Math.abs(s) > f * 1.5 + 14) continue; for (let k = 0; k < FAN.length; k++) { const a = FAN[k], ca = Math.cos(a), sa = Math.sin(a), F = f * ca + s * sa, S = s * ca - f * sa; if (F > 0 && F < far && Math.abs(S) < need) cost[k] = Math.max(cost[k], (1.25 - F / far) * (.5 + .5 * (1 - Math.abs(S) / need))); } } }
    for (const p of W.pillars) { if (p.stone.up < .6) continue; const dx = p.x - w.x, dz = p.z - w.z, f = dx * fx + dz * fz, s = dx * fz - dz * fx, need = p.r + w.r + K.room; if (f < 2 || f > far || r() > .93) continue; for (let k = 0; k < FAN.length; k++) { const a = FAN[k], F = f * Math.cos(a) + s * Math.sin(a), S = s * Math.cos(a) - f * Math.sin(a); if (F > 0 && Math.abs(S) < need) cost[k] = Math.max(cost[k], .7 * (1.2 - F / far)); } }
    let best = -1e9, pick = 0; for (let k = 0; k < FAN.length; k++) { const s = Math.cos(wrap(yaw + FAN[k] - to)) * .9 - cost[k] * 1.5 - Math.abs(FAN[k]) * .06 + (r() - .5) * .05; if (s > best) { best = s; pick = k; } }
    let want = pick ? yaw + FAN[pick] : yaw + clamp(wrap(to - yaw), -.8, .8); want += this.err + clamp(side, -1, 1) * .16; const danger = cost[0];
    // hands: they allow for the turn they are already in, more or less
    const e = wrap(want - (yaw + w.yawRate * K.lag * K.foresee)), key = this.keys ? Math.abs(e) < .07 ? 0 : Math.sign(e) : clamp(e * 2.1, -1, 1);
    if (this.boost ? w.energy < 2 : w.energy < K.tank) this.wind = false; else if (!this.boost) this.wind = true; const go = this.wind && Math.abs(wrap(to - yaw)) < .55 && !(danger > .35 && r() < K.brake); return { key, boost: go };
  }
  /** where they are trying to get to: through the lit gate, a bit to the side they like, with the odd detour for salt */
  where(W, w) {
    const K = this.K, r = this.r, G = W.track.gates; if (W.rules?.orb) return this.ball(W, w); if (!W.course) return this.roam(W, w);
    const g = G[w.gate], half = mouth(W, w.gate).half, al = (w.x - g.x) * g.dx + (w.z - g.z) * g.dz, sd = (w.x - g.x) * -g.dz + (w.z - g.z) * g.dx, d = Math.hypot(al, sd);
    if (al > 5) this.back = true; else if (al < -52 || al < 0 && Math.abs(sd) < -al * .9) this.back = false; if (this.back) { const o = Math.sign(sd || 1) * 30; return [g.x - g.dx * 85 - g.dz * o * .4, g.z - g.dz * 85 + g.dx * o * .4]; } // missed it: go back far enough to line up again
    if (d > 85) { if (this.snack && (W.time > this.snack[2] || Math.hypot(this.snack[0] - w.x, this.snack[1] - w.z) < 7)) this.snack = null; if (!this.snack && r() < K.salt * .25) this.snack = this.salt(W, w, 48, .92); if (this.snack) return this.snack; } else this.snack = null;
    const o = this.lane * Math.min(half * .55, 20), on = d < 34 ? 26 : 0; return [g.x - g.dz * o + g.dx * on, g.z + g.dx * o + g.dz * on];
  }
  salt(W, w, range, cone) { let b = null, bs = 0; const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), r = this.r; for (let k = 0; k < 160; k++) { const i = r() * W.MAXM | 0; if (!W.mv[i]) continue; const dx = W.mx[i] - w.x, dz = W.mz[i] - w.z, d = Math.hypot(dx, dz); if (d > range || d < 8) continue; const c = (dx * fx + dz * fz) / d; if (c < cone) continue; const s = W.mv[i] * c / (d + 15); if (s > bs) { bs = s; b = [W.mx[i], W.mz[i], W.time + 1.4]; } } return b; }
  /** the orb. Somebody else has it: ride at it, a newcomer at where it is, somebody with practice at where it is going. You have it: away from whoever is near, and not into the storm */
  ball(W, w) {
    const o = W.rules.orb, O = W.wall, M = W.worms; if (o.id !== w.id) { const t = Math.min(1.5, Math.hypot(o.x - w.x, o.z - w.z) / 50) * { first: .35, average: .75, good: 1 }[this.kind]; return [o.x + o.vx * t, o.z + o.vz * t]; }
    let x = Math.sin(w.yaw) * .012, z = Math.cos(w.yaw) * .012; for (const q of M) if (q !== w && q.state === 'ride') { const dx = w.x - q.x, dz = w.z - q.z, d = Math.hypot(dx, dz) || 1; if (d < 140) { x += dx / d / d; z += dz / d / d; } } const dx = w.x - O.x, dz = w.z - O.z, R = Math.hypot(dx, dz) || 1, near = Math.max(0, (R - O.r + 130) / 130); x -= dx / R * near * near * .09; z -= dz / R * near * near * .09; const l = Math.hypot(x, z) || 1; return [w.x + x / l * 80, w.z + z / l * 80];
  }
  /** open desert: from salt to salt, and home when the storm is near */
  roam(W, w) { const O = W.wall; if (this.snack && (W.time > this.snack[2] || Math.hypot(this.snack[0] - w.x, this.snack[1] - w.z) < 7)) this.snack = null; if (Math.hypot(w.x - O.x, w.z - O.z) > O.r - 60) return [O.x, O.z]; this.snack ||= this.salt(W, w, 110, .1); if (this.snack) return this.snack; if (!this.home || Math.hypot(this.home[0] - w.x, this.home[1] - w.z) < 40) { const a = this.r() * TAU, d = Math.sqrt(this.r()) * O.r * .8; this.home = [O.x + Math.cos(a) * d, O.z + Math.sin(a) * d]; } return this.home; }
}
/** the opening of a gate as it stands in the desert: read off the posts themselves, so it follows if somebody moves them */
export function mouth(W, k) { const M = W.__mouth || (W.__mouth = []); if (M[k]) return M[k]; const g = W.track.gates[k], P = W.pillars.filter(p => p.stone.kind === 'pylon' && p.stone.gate === k); let half = 34, post = 2.2; if (P.length) { half = Math.min(...P.map(p => Math.abs((p.x - g.x) * -g.dz + (p.z - g.z) * g.dx) - p.r)); post = P[0].r; } return M[k] = { half, post }; }
