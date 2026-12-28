// 2. The spare. Old Harrow ploughs, you eat what comes up. Teaches the two things that matter most: salt, and riding close.
import { Trail, follow, hide, alongside, clearStones, clamp, gap } from '../kit.js';
const LOOP = new Trail([[-600, -80], [-450, -390], [-90, -440], [250, -330], [500, -60], [400, 270], [60, 350], [-300, 260]], true), GOAL = 160;

export default {
  id: 'spare', title: 'The spare', done: 'Long enough', at: [-600, -80], objective: 'Reach 160 metres',
  before: ['Old Harrow has a spare worm. It is small. He says that is the point.', 'Ride close to him. Do not touch him.'],
  after: ['Harrow says the coat suits you.', 'He does not sound pleased about it.'],
  fail: ['Left behind', 'He did not notice.'], fails: { flank: ['Thrown', 'Alongside. Not into.'], bump: ['Thrown', 'Close is good. That was closer than that.'] },
  salt: 260, odds: { quake: [0, 0, 0], ringfall: [0, 0, 0], pike: [0, 0, 0], glass: [0, 0, 0] }, shot: { turn: 2.2, side: 5 },
  start: (() => { const p = LOOP.side(150, 26); return [p.x, p.z, p.yaw, 12]; })(),
  cast: [{ name: 'Old Harrow', livery: 1, mass: 780, tag: true, at: (() => { const p = LOOP.at(262); return [p.x, p.z, p.yaw]; })() }, ...['Quillon', 'Morrow'].map((name, i) => ({ name, livery: 3 + i * 2, mass: 46, wait: true, brain: { skill: .8, greed: 1, rage: 0 } }))],

  map(W, S) { clearStones(W, LOOP, 40, true); },
  setup(W, S) { const H = S.H = S.who('Old Harrow'), d0 = 262; H.f = { d: d0 }; W.powers = []; S.st.lost = 0; S.st.side = 0; S.me.speed = 38; H.speed = 40; const n = H.segs; for (let i = 0; i < W.MAXM; i++) if (W.mv[i] && LOOP.near(W.mx[i], W.mz[i]).off < 60) W.mv[i] = 0;
    // his body lies along the loop from the start, not in a straight line behind him
    for (let i = 0; i < H.px.length; i++) { const p = LOOP.at((d0 - i * 1.5 + LOOP.length) % LOOP.length); H.px[i] = p.x; H.pz[i] = p.z; H.py[i] = W.terrain.height(p.x, p.z) + H.ride(); }
    H.pilot = (W, w) => { const p = LOOP.near(w.x, w.z, w.f.d, 200); if (p.d > LOOP.length - 30) p.d = 0; w.f.d = p.d; const q = LOOP.at((p.d + 34) % LOOP.length), e = Math.atan2(q.x - w.x, q.z - w.z) - w.yaw; w.input.steer = clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 2.4, -1, 1); w.input.boost = false; w.energy = 60; w.grace = 0; w.grip = w.full; w.pace = .93 + .10 * clamp(S.t / 60) - .015 * S.ease; }; },
  goal(W, S, w, b) { if (w === S.me) return null; const p = alongside(S.H, w, { lead: 30, off: 5, from: .3, to: .9 }); return [p.x, p.z]; },
  step(W, S, dt) { const st = S.st, me = S.me, H = S.H, h = hide(H, me.x, me.z, .06, .98), d = h.d - me.r; st.gap = d; if (d < 7) st.side += dt;
    // what he turns up: a steady run of salt along both flanks, most of it near the middle of him
    st.dig = (st.dig || 0) + dt * (8.6 + S.ease + 2 * clamp(S.t / 40)); while (st.dig > 1) { st.dig--; const i = 26 + W.random() * Math.min(H.segs - 40, 210) | 0, s = W.random() < .5 ? 1 : -1, tx = H.px[i - 2] - H.px[i + 2], tz = H.pz[i - 2] - H.pz[i + 2], l = Math.hypot(tx, tz) || 1, o = H.r + 5 + 8 * W.random(); W.drop(H.px[i] - tz / l * s * o, H.pz[i] + tx / l * s * o, 1.5); }
    if (S.once('how', S.t > .5)) S.hint('Stay in his dust', 'Salt comes up where he has been. It makes you longer.', 4600); if (S.once('skim', S.t > 6.5)) S.hint('Ride close alongside', 'Close, without touching, fills your surge', 4200); if (S.once('closer', S.t > 13 && d > 12)) S.say('Harrow', 'Closer. It does not bite. Mine does, but not that end.'); if (S.once('coat', me.len > 118)) S.say('Harrow', 'Where did you get that coat?'); if (S.once('last', me.len > 141)) S.say('Harrow', 'The last spare got to about here.');
    if (S.once('others', me.len > 104 || S.t > 46)) for (const [i, n] of ['Quillon', 'Morrow'].entries()) { const w = S.who(n), k = Math.min(H.segs - 6, 250 + i * 30), a = Math.atan2(H.px[k - 3] - H.px[k], H.pz[k - 3] - H.pz[k]), o = (i ? 1 : -1) * 30; S.enter(w, H.px[k] + Math.cos(a) * o, H.pz[k] - Math.sin(a) * o, a, 46); if (!i) S.hint('You are not the only one who is hungry', '', 2600); }
    st.lost = d > 120 ? st.lost + dt : 0; W.mark = d > 45 ? { x: H.px[h.i], z: H.pz[h.i], y: H.py[h.i] + H.r * 2 + 6, name: 'Harrow' } : null; if (st.lost > 6) { S.fail('lost'); return; } if (me.len >= GOAL) S.win('long'); },
  // his worm has carried beginners before: drive into it and it leans you off. One buckle, not three
  event(W, S, e) { const me = S.me, st = S.st; if (e.type !== 'bump' || e.id !== me.id || e.by !== S.H.id) return; if (e.cost > 1) { me.grip = Math.min(me.full, me.grip + e.cost - 1); e.cost = 1; e.left = me.grip; } st.touched = (st.touched || 0) + 1; if (S.once('small')) S.hint('The small one pays', 'When two worms touch, only the smaller one loses a buckle', 3800); const L = ['That was me.', 'Also me.', 'You will want those later.', '', 'I am going to stop counting.'][st.touched - 1]; if (L) S.say('Harrow', L); },
  auto(W, S, me) { const p = alongside(S.H, me, { lead: 24, off: 2.8, from: .2, to: .85 }); return [p.x, p.z]; },
  drive(W, S, w, b) { if (w === S.me) b.boost = w.energy > 12 && S.st.gap < 60 || S.st.gap > 14 && w.energy > 6; },
  hud(W, S) { const st = S.st; return { big: Math.max(0, Math.ceil(GOAL - S.me.len)), sup: 'm', line: 'to grow', clock: st.gap < 7 ? 'Alongside' : `${Math.round(Math.max(0, st.gap ?? 0))} m from Harrow`, alert: st.lost > 1.5 ? { text: 'You are losing him', small: `${Math.ceil(6 - st.lost)}`, c: '#ffc04a' } : null }; },
  medals: [['Reach 160 metres', S => S.won], ['Never touch him', S => !S.st.touched], ['20 seconds alongside', S => S.st.side >= 20]],
};
