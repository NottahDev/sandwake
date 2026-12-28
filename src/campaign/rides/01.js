// 1. Last place. The race, taught in under a minute, until something bigger joins in.
import { sink, leap, leapPlan, IT } from '../../sim/titan.js';
import { saltLine, Trail, clamp, gap, wrap, RING } from '../kit.js';
const G0 = 5, OVER = 8; // the grid stands before gate 5; it crosses the course on the way to gate 8, in front of the planet

export default {
  id: 'last', title: 'Last place', at: [-318, 0],
  before: ['The worm is borrowed. So is the coat.', 'Twelve start. You are twelfth.'],
  after: ['Everyone who falls gets eaten. That is how it has always worked.', 'It came up. It had a look at you. It went back down.'],
  fail: ['Too early', 'You fell off before the good part.'],
  done: 'It had a look at you', dark: true, objective: 'Catch the pack', worm: { shell: '#5a3230', hide: '#8f949c', glow: '#ff5a6e' }, course: true, count: true, odds: { quake: [0, 0, 0], ringfall: [0, 0, 0], burrow: [0, 0, 0], pike: [0, 0, 0], glass: [0, 0, 0] },
  cast: ['Veshka', 'Brack', 'Tamsin Ro', 'Quillon', 'Ijo the Loud', 'Morrow', 'Calder Finch', 'Ossa', 'Dray', 'Ulla Kesh', 'Saffy Lund'].map((name, i) => ({ name, livery: 1 + i % 6, brain: { skill: .72 + .28 * ((i * 7) % 11) / 11, rage: 0, greed: .3 } })).concat([{ name: 'It', livery: 0, look: IT, empty: true, girth: 1.62, mass: 900, wait: true }]),

  setup(W, S) {
    const g = W.track.gates[G0], yaw = Math.atan2(g.dx, g.dz), put = (w, back, o) => { w.spawn(W, g.x - g.dx * back - g.dz * o, g.z - g.dz * back + g.dx * o, yaw, w === S.me ? 14 : 14 + 40 * W.random()); w.speed = 0; w.grace = 6; w.gate = G0 + 1; w.side = undefined; };
    const B = W.worms.filter(w => w.bot && w.name !== 'It'); B.forEach((w, i) => { const row = i / 6 | 0, slot = [3, 2, 4, 1, 5, 0][i % 6]; put(w, 16 + row * 80, (slot - 2.5) * 12); }); put(S.me, 128, -30);
    const n = W.track.pts.length, at = G0 * 40, leg = new Trail(Array.from({ length: 21 }, (_, i) => W.track.pts[(at - 12 + i * 4) % n])); saltLine(W, leg, 120, leg.length, { step: 6.5, wave: 10, len: 120, off: -8 });
    S.st.phase = 0; S.st.coat = 3; S.it = S.who('It'); S.me.grace = 9;
  },
  // by the metres still to go: everybody is on the same lap, so this is simply who is in front
  sort(S, a, b) { const G = S.W.track.gates, far = w => w.name === 'It' ? 1e9 : w.lap * -4000 - w.gate * 420 + Math.hypot(G[w.gate].x - w.x, G[w.gate].z - w.z) + (w.state === 'ride' ? 0 : 1e6); return far(a) - far(b); },
  // keep the field together, and just ahead
  drive(W, S, w, b) { const d = (w.progress - S.me.progress) * 340; w.pace = S.st.phase ? 1 : d > 150 ? .74 : d > 90 ? .86 : d < -40 ? 1.05 : .93; if (d > 60) b.boost = false; },

  step(W, S, dt) {
    const me = S.me, st = S.st, it = S.it; if (st.phase < 2) for (const w of W.worms) if (w.bot && w !== it && gap(w, me) > 52) w.grace = Math.max(w.grace, .25); // they only fall where somebody is there to see it
    if (S.once('steer', S.t > .6)) S.hint('{steer}', '{surge}', 4600);
    if (S.once('gates', S.t > 5.6)) S.hint('Ride between the lights', 'The next gate is always the one on fire', 3000);
    if (S.once('pocket', S.t > 9)) { if (!me.item) { me.item = 'gale3'; me.charges = 3; me.rolling = 1; } S.at(.2, () => S.hint('There is something in the coat pocket', '{use} to use it', 3800)); }
    if (S.once('salt', S.t > 13.6)) S.hint('Whatever glows is salt', 'Ride over it and you grow. Longer is faster, and harder to push around', 3800);
    // it waits until you are riding straight, so that you are looking the right way: at gate 8 if it can, otherwise wherever the planet is in view
    st.straight = me.state === 'ride' && Math.abs(me.yawRate) < .3 && me.speed > 32 && !me.stun ? (st.straight || 0) + dt : 0; const off = Math.abs(wrap(me.yaw - RING)), here_ = me.gate === OVER && off < .75;
    if (st.phase === 0 && st.straight > .22 && (here_ || S.t > 34 && off < .6 || S.t > 50 && st.straight > .5) || st.phase === 0 && S.t > 60 && me.state === 'ride') { // over the top, right to left, with the planet behind it
      const g = W.track.gates[OVER], aim = here_ ? me.yaw + clamp(wrap(Math.atan2(g.x - me.x, g.z - me.z) - me.yaw), -.25, .25) : me.yaw, a = me, ux = Math.sin(aim), uz = Math.cos(aim), D = clamp(me.speed, 38, me.gale > 1 ? 76 : 60) * 2.43 + 88, across = Math.atan2(ux, uz) + 1.45;
      it.out = false; const top = 37, lx = a.x + ux * D + Math.sin(across) * 78, lz = a.z + uz * D + Math.cos(across) * 78; it.speed = 43; const p = leapPlan(W, it, lx, lz, across, top); sink(W, it, p.x, p.z, across, 30); it.speed = 43; it.state = 'ride'; leap(W, it, top); st.phase = 1; st.t = 0; st.T = p; st.place = me.place; W.emit('omen', { x: a.x + ux * D, z: a.z + uz * D, t: p.t });
      // two of them are standing in the wrong place
      const V = W.worms.filter(w => w.bot && w !== it && w.state === 'ride').map(w => ({ w, d: Math.abs(gap(w, { x: lx, z: lz }) - 43 * p.t) })).sort((a, b) => a.d - b.d).slice(0, 2); V.forEach(({ w }, i) => { w.bot.goal = () => [lx + (i * 26 - 13), lz]; w.bot.greed = 0; st.chosen = V.map(v => v.w); }); st.land = { x: lx, z: lz };
    }
    if (st.phase === 1) { st.t += dt; const left = st.T.t - st.t; for (const w of st.chosen || []) if (w.state === 'ride' && left > .2) w.pace = clamp(gap(w, st.land) / left / 40, .5, 1.7); if (left < .1) for (const w of st.chosen || []) { if (w.state === 'ride' && gap(w, it) < 46) W.kill(w, it, 'eaten'); }
      if (st.t > st.T.t + 1.2) { st.phase = 2; st.t = 0; } }
    if (st.phase === 2) { st.t += dt; const k = clamp((st.t - 1.2) / 6.2); W.stalk = k > 0 ? { x: me.px[4], z: me.pz[4], k } : null; if (st.t > 3) { it.state = it.state === 'ride' && gap(it, me) > 200 ? 'gone' : it.state; it.out = true; }
      if (st.t > 8.4 && me.state === 'ride') this.take(W, S); }
  },
  take(W, S) { const me = S.me, i = 13; W.stalk = null; S.st.phase = 3; for (const w of W.worms) if (w !== me) S.vanish(w); /* the camera cuts here, so nobody sees them go */ W.emit('breach', { x: me.px[i], y: W.terrain.height(me.px[i], me.pz[i]), z: me.pz[i], r: 10.5, yaw: me.yaw + 2.2 }); W.kill(me, null, 'eaten', 'spared'); S.win('spared'); },
  event(W, S, e) { if (e.type !== 'bump' || e.id !== S.me.id || S.st.phase || e.cost === 0) return; // the first time it happens is when it means something
    if (e.hard) { if (S.once('nose')) S.hint('That cost you three', 'Never put your face into somebody\u2019s side. They only grow back slowly', 4200); } else if (S.once('buckle')) S.hint('That cost you a buckle', 'Six of them hold you on. They grow back, if you let them', 4200); },
  // once it is up, falling off is the point
  fell(W, S, e) { if (S.st.phase < 1) { if (S.st.coat-- <= 0) return false; S.save(e); S.hint(['The coat would like you to stop', 'The coat took that one too', 'The coat took that one'][S.st.coat], 'You had no buckles left. It has given you three', 3400); return true; } e.cine = 'spared'; W.stalk = null; S.st.phase = 3; const me = S.me; W.emit('breach', { x: me.px[13], y: W.terrain.height(me.px[13], me.pz[13]), z: me.pz[13], r: 10.5, yaw: me.yaw + 2.2 }); S.win('spared'); return true; },
  // ---------- how it looks and sounds ----------
  see(st, e) { const it = st.S.it, q = st.S.st; if (e.type === 'omen') { st.snd.under(1); st.eye = () => { const t = q.t, i = 9; if (q.phase !== 1 || t > q.T.t + .5) return null; return { x: it.x * .55 + it.px[i] * .45, y: Math.max(it.y * .55 + it.py[i] * .45, 2), z: it.z * .55 + it.pz[i] * .45, k: t < q.T.out ? .22 : t < q.T.t ? .74 : .4 }; }; }
    if (e.type === 'breach') st.snd.out(1); return false; },
  frame(st) { const q = st.S.st; if (q.phase === 1) { const t = q.t - q.T.apex; if (t > -.62 && t < .34) st.slowmo(.27, .12); st.clean(t > -1.1 && q.t < q.T.t + .9); st.snd.hush(t > -.8 && q.t < q.T.t - .5 ? .92 : 0); } if (q.phase === 2) { st.clean(false); } if (q.phase === 2) st.snd.hush(clamp((q.t - 2.4) / 4.5) * .82); if (q.phase === 3) st.snd.hush(Math.max(.7, st.snd.want)); },
  hud(W, S, me) { return { big: undefined, rows: null, line: S.st.phase > 1 ? '' : 'Catch the pack', clock: S.st.phase > 1 ? '' : `${W.worms.filter(w => w.state === 'ride' && w.name !== 'It').length} riding` }; },
  medals: [['Be there for it', S => S.won], ['Top six when it comes', S => S.st.place <= 6], ['Unseat someone first', S => S.unseated > 0]],
};
