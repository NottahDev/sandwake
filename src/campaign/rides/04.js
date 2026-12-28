// 4. Weather. The storm is everywhere except one round hole, and the hole is going somewhere.
import { Trail, clamp, mix, ease, gap, saltLine, mmss, clearStones } from '../kit.js';
// how it was tuned: the crowd wears you down and the storm finishes it. Nobody but you rides dead centre. The coat only helps somebody who has already lost this one
const LANE = [-.82, -.46, .46, .82, 1], PATH = new Trail([[-520, 420], [-560, 120], [-330, -120], [-420, -420], [-60, -520], [170, -300], [60, -20], [330, 120], [560, -120], [640, 200], [360, 480], [40, 420]]), LAST = 105, WHO = ['Quillon', 'Ulla Kesh', 'Calder Finch', 'Bent Marrow', 'Tamsin Ro'];

export default {
  id: 'weather', title: 'Weather', done: 'Clear', at: [-60, -520], objective: 'Stay in the eye',
  before: ['The storm turns over once a year. There is an eye in it.', 'The eye moves. Live there.'],
  after: ['The dunes have moved.', 'There are ribs where there were no ribs.'],
  fail: ['Weathered', 'The storm has hands.'], fails: { flank: ['Weathered', 'There was plenty of storm. You picked a worm.'], bump: ['Weathered', 'Too many elbows in too small a room.'], head: ['Weathered', 'Nose to nose, in a room that size.'] },
  start: (() => { const p = PATH.at(26); return [p.x, p.z, p.yaw, 60]; })(), salt: 300, odds: { quake: [0, .3, .6], ringfall: [0, 0, 0] },
  cast: WHO.map((name, i) => ({ name, livery: i, mass: 30 + i * 11, brain: { skill: .8, greed: .5, rage: i % 3 === 0 ? .4 : .1 }, at: (() => { const p = PATH.side(20 + (i % 4) * 34, [-140, -80, 80, 140, 195][i]); return [p.x, p.z, p.yaw]; })() })),

  map(W, S) { clearStones(W, null, 0, true); },
  setup(W, S) { const st = S.st; st.d = 60; st.coat = Math.min(2, S.ease); st.out = 0; st.left = 0; st.ever = false; this.eye(W, S, 330); saltLine(W, PATH, 90, PATH.length - 40, { step: 9, wave: 42, len: 260 }); saltLine(W, PATH, 90, PATH.length - 40, { step: 13, wave: -58, len: 340, v: 1.5 }); W.powers = []; for (let d = 220; d < PATH.length - 100; d += 330) for (const o of [-22, 0, 22]) { const p = PATH.side(d, o + 30 * Math.sin(d)); W.powers.push(W.pad(p.x, p.z)); } st.next = 21; for (const w of W.worms) w.grace = 12; }, // nobody gets hurt while the wall is still coming in
  eye(W, S, r) { const p = PATH.at(S.st.d); W.wall.x = p.x; W.wall.z = p.z; W.wall.r = r; S.st.yaw = p.yaw; },
  goal(W, S, w, b) { if (w === S.me) return null; const q = PATH.at(S.st.d + 44), out = Math.hypot(w.x - W.wall.x, w.z - W.wall.z) > W.wall.r - 34; const L = LANE[(w.id - 1) % 5]; if (out || gap(w, S.me) < 95 || (b.n = (b.n || 0) + 1) % 11 < 8) return [q.x + Math.cos(q.yaw) * L * W.wall.r * .62, q.z - Math.sin(q.yaw) * L * W.wall.r * .62]; return null; },
  step(W, S, dt) { const st = S.st, me = S.me, t = S.t; if (st.clear) return; const v = t < 9 ? mix(14, 30, t / 9) : 31 + 7 * Math.sin((t - 9) * .19) + (t > 70 ? 3 : 0), r = t < 9 ? mix(330, 178, ease(t / 9)) : mix(180, 118, clamp((t - 9) / 92)); st.d = Math.min(PATH.length - 40, st.d + v * dt); this.eye(W, S, r); st.v = v;
    if (S.once('how', t > .6)) S.hint('The wall is closing', 'Out there it takes your length, and then your buckles', 4600); if (S.once('go', t > 9)) S.hint('It is moving', 'Keep up', 2400);
    // they fall to you or to the weather, not to each other, and every so often one of them cannot keep up
    const R = W.worms.filter(w => w !== me && w.state === 'ride'); for (const w of R) if (gap(w, me) > 58) w.grace = Math.max(w.grace, .2); if (t > st.next) { st.next += 15; const F = R.filter(w => !w.tired); if (F.length > 1) { const k = w => (W.wall.x - w.x) * Math.sin(st.yaw) + (W.wall.z - w.z) * Math.cos(st.yaw); F.sort((a, b) => k(b) - k(a))[0].tired = true; } }
    // the room never empties for long: whoever the storm threw out finds a way back in
    if (t > 26 && t < 86 && R.length < 3 && t > (st.inT || 0)) { const w = W.worms.find(w => w !== me && w.state === 'gone'); if (w) { st.inT = t + 7; st.sideIn = -(st.sideIn || 1); const o = st.sideIn * (r - 16), y = st.yaw - st.sideIn * .35; S.enter(w, W.wall.x + Math.cos(st.yaw) * o + Math.sin(st.yaw) * -40, W.wall.z - Math.sin(st.yaw) * o + Math.cos(st.yaw) * -40, y, 60 + 50 * W.random()); w.tired = false; w.wet = 0; w.bot.t = 0; W.emit('note', { feed: `${w.name} blew back in` }); } }
    for (const w of W.worms) if (w.state === 'ride') { const o = Math.hypot(w.x - W.wall.x, w.z - W.wall.z) - r; if (o > 3) { w.wet = (w.wet || 0) + dt; w.gripT = Math.max(w.gripT, 5); if (w === me && o > 6) st.ever = true; if (w.wet > (w === me ? 1.3 : 2)) { w.wet = .15; if (w.grip > 0) { w.grip--; if (w === me) W.emit('gust', { left: w.grip }); } else W.kill(w, null, 'storm', w === me ? 'eaten' : undefined); } } else w.wet = Math.max(0, (w.wet || 0) - dt * 2); }
    st.live = W.worms.filter(w => w.state === 'ride').length; const ax = W.wall.x + Math.sin(st.yaw) * r * .5, az = W.wall.z + Math.cos(st.yaw) * r * .5, off = Math.hypot(me.x - W.wall.x, me.z - W.wall.z) - r; st.edge = off; W.mark = off > -30 ? { x: ax, z: az, name: 'The eye', sub: off > 0 ? `${Math.round(off + 20)} m` : 'You are at the edge' } : null;
    if (t >= LAST) { st.clear = true; W.mark = null; S.win('clear'); } },
  fell(W, S, e) { if (S.st.coat-- <= 0) return false; S.save(e); S.hint('The coat took that one', S.st.coat ? 'It has one more in it' : 'It will not take another', 2600); return true; },
  after_(W, S, dt) { if (S.won) W.wall.r = Math.min(900, W.wall.r + 330 * dt); },
  auto(W, S, me) { const q = PATH.at(S.st.d + 50); return [q.x, q.z]; },
  drive(W, S, w, b) { const back = (W.wall.x - w.x) * Math.sin(S.st.yaw) + (W.wall.z - w.z) * Math.cos(S.st.yaw); if (back > 20) b.boost = w.energy > 6; else if (back < -60) b.boost = false; w.pace = w.tired ? .68 : w.bot ? clamp(1 + back / 260, .6, 1.25) : 1; if (w.tired) b.boost = false; },
  hud(W, S) { const st = S.st; return { big: mmss(Math.max(0, LAST - S.t)), sup: '', line: 'Stay in the eye', clock: `${st.live ?? 6} in it`, alert: st.edge > 3 ? { text: 'In the storm', small: S.me.grip > 0 ? 'It is taking your buckles' : 'Get out of it', c: '#ffc04a' } : null }; },
  see(st, e) { if (e.type === 'gust') { const v = st.x.view; v.shake = Math.max(v.shake, 1.1); v.grit = 1; st.x.audio.puff(.8, 900, .8); st.x.audio.scrape(.7); return true; } return false; },
  medals: [['See it out', S => S.won], ['Never leave the eye', S => !S.st.ever], ['Be the last one in it', S => S.st.live === 1]],
};
