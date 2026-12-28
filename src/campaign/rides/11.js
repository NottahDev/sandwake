// After the end: you, on it, and nothing you have to do.
import { IT, drape } from '../../sim/titan.js';
import { COAT } from '../script.js';
import { hide, gap, clamp, RING } from '../kit.js';
const WHO = ['Pim', 'Tamsin Ro', 'Quillon', 'Ijo the Loud', 'Morrow', 'Calder Finch', 'Ossa', 'Dray', 'Ulla Kesh', 'Saffy Lund', 'Bent Marrow'];

export default {
  id: 'out', free: true, title: 'Out there', at: [-120, 120], objective: 'Nothing. Ride', ring: .82,
  before: ['Some nights it comes up for you instead.', 'There is nothing you have to do.'], after: [''], fail: ['', ''], medals: null,
  salt: 1500, wait: 5, cast: [{ name: 'It', look: IT, girth: 1.75, mass: 900, eats: true, at: [-420, -380, RING] }, ...WHO.map((name, i) => ({ name, livery: i % 7, mass: 20 + 14 * i, brain: { greed: .8, rage: .2 } }))],
  setup(W, S) { const it = S.it = S.who('It'), old = S.me; it.bot = null; drape(it); it.livery = { ...it.livery, cloth: COAT }; it.empty = false; it.hang = .5; old.state = 'gone'; old.out = true; S.small = old; S.me = it; S.st.leaps = 0; for (const w of W.worms) if (w.bot) w.pace = .96; },
  opening(st) { this.hop(st); },
  hop(st) { const v = st.x.view, it = st.S.it; v.riders.r[it.id].hi = true; v.refresh(it.id); st.x.setMe(it); v.camYaw = it.yaw; v.snap = true; },
  step(W, S, dt) { const me = S.me, st = S.st; me.energy = Math.max(me.energy, 60); me.grip = me.full; me.iron = 0; me.mass = Math.max(900, me.mass); if (S.once('how', S.t > 1)) S.hint('Yours, for tonight', '{use} to jump. {leave}.', 5200);
    // it leaps when you ask
    if (me.swim) { st.air += dt; const h = me.y - W.terrain.height(me.x, me.z); if (st.air > .4 && me.vy < 0 && h < me.ride()) { me.swim = false; me.hang = .5; me.pace = 1; W.emit('surface', { id: me.id, x: me.x, y: me.y - h, z: me.z, r: me.r, up: false }); } }
    else if (me.input.use && !st.held) { st.leaps++; st.air = 0; me.swim = true; me.grounded = false; me.hang = .06; me.pace = 1.25; me.vy = 42; W.emit('surface', { id: me.id, x: me.x, y: me.y, z: me.z, r: me.r, up: true }); } st.held = me.input.use; },
  fell() { return true; },
  hud(W, S) { return { big: '', line: '', clock: '' }; },
  see(st, e) { if (e.type === 'death' && e.how === 'eaten') { st.snd.gulp(); st.gulp = 1; } return false; },
  draw(st, v, dt) { const me = st.S.me, i = v.worms.info[me.id]; if (!i?.on) return; let k = 0; for (const w of st.W.worms) if (w !== me && w.state === 'ride') k = Math.max(k, clamp(1.5 - gap(w, me) / 60)); i.jaw = Math.max(i.jaw, k); },
  frame(st) { const me = st.S.me; if (me.swim) { const t = me.vy; st.slowmo(Math.abs(t) < 16 ? .5 : 1, .1); } },
};
