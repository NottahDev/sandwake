// 8. Nine Knots. One rider, one small round room, three unseatings. They never say anything.
import { bull, gap, clamp, wrap, hide } from '../kit.js';
import { GRIP } from '../../sim/config.js';
const C = { x: 300, z: -60, r: 250 }, AIM = 9;

export default {
  id: 'knots', title: 'Nine Knots', done: 'Untied', gift: 'New colours on the title screen: Ring.', at: [C.x, C.z], objective: 'Unseat Nine Knots', ring: .18,
  before: ['Nine Knots ties one for every rider they put in the ground.', 'Veshka has paid for one more.'],
  after: ['You count the rope twice. There are ten knots in it.', 'They tied yours first.'],
  fail: ['Ten', 'There was rope left.'], start: [C.x - 60, C.z - 130, .4, 110], salt: 520, odds: { ringfall: [0, 0, 0], quake: [0, 0, 0], pike: [0, 0, 0] },
  cast: [{ name: 'Nine Knots', livery: 5, mass: 90, tag: true, brain: { skill: 1, greed: 0, rage: 0 }, at: [C.x + 60, C.z + 150, 1.2] }],

  setup(W, S) { Object.assign(W.wall, C); const st = S.st, K = S.K = S.who('Nine Knots'); st.lives = 3; st.mode = 'tricks'; st.t = 0; st.n = 0; st.trick = 1.6; W.powers = W.powers.filter(p => Math.hypot(p.x - C.x, p.z - C.z) < C.r - 40); S.me.grace = 2; S.me.full = S.me.grip = 3 + (S.ease > 0) + (S.ease > 2); this.tricks(W, S); }, // the old danger, on purpose: three buckles and no more. They have been at your saddle,
  tricks(W, S) { const K = S.K, st = S.st; st.mode = 'tricks'; st.left = 9 + 2 * (3 - st.lives); K.pilot = null; K.iron = 0; K.bot.goal = (W, w) => { const me = S.me, a = Math.atan2(w.x - me.x, w.z - me.z), side = st.lives % 2 ? 1 : -1, y = a + side * .55, d = 135; let x = me.x + Math.sin(y) * d, z = me.z + Math.cos(y) * d; const o = Math.hypot(x - C.x, z - C.z), m = C.r - 46; if (o > m) { x = C.x + (x - C.x) / o * m; z = C.z + (z - C.z) / o * m; } return [x, z]; }; },
  come(W, S) { const K = S.K, st = S.st; st.mode = 'come'; st.left = 8; K.bot.goal = null; // they aim past your nose, not at it: ride straight on and it is you that hits them. Turn, and they find your side
    const A = {}, nose = () => Object.assign(A, { x: S.me.x + Math.sin(S.me.yaw) * AIM, z: S.me.z + Math.cos(S.me.yaw) * AIM, yaw: S.me.yaw, speed: S.me.speed, state: S.me.state }); K.pilot = bull(nose, { first: .3, far: 110, wait: 1.2, blow: 2.7, turn: .16 + .03 * (3 - st.lives), paw: .6, pace: 1.2 }); W.emit('beat', { name: 'come' }); },
  step(W, S, dt) { const st = S.st, me = S.me, K = S.K, T = W.terrain; if (S.once('cut', S.t > .5)) S.hint(`${['Three', 'Two', 'One'][S.me.full - 3]} of your buckles ${S.me.full > 4 ? 'is' : 'are'} gone`, 'Nine Knots was at your saddle in the night. What is left will not grow back', 4200); if (S.once('how', S.t > 5.4)) S.hint('When they come for you, be side on', 'Until then, mind what they leave behind', 4400);
    if (K.state !== 'ride') { st.back = (st.back ?? 2.6) - dt; if (st.back <= 0 && st.lives > 0) { st.back = undefined; const a = Math.atan2(C.x - me.x, C.z - me.z) + .3, d = 140; let x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d; S.enter(K, x, z, a + Math.PI / 2, 90 + 50 * (3 - st.lives)); K.bot.goal = null; W.emit('surface', { id: K.id, x, y: T.height(x, z), z, r: 7, up: true }); this.tricks(W, S); } return; }
    me.gripT = GRIP.recover; /* and nothing grows back in here */ K.energy = Math.max(K.energy, 40); K.grip = K.full; st.left -= dt; W.mark = { x: K.x, z: K.z, y: K.y + K.r * 2 + 7, name: 'Nine Knots', sub: st.mode === 'come' ? 'Coming for you' : '' };
    if (st.mode === 'tricks') { K.pace = 1.12; st.trick -= dt; if (st.trick <= 0 && !K.burrow) { const p = 3 - st.lives, k = st.n++ % (p + 1); st.trick = [2.5, 2.9, 3.0][p];
        if (k === 1) { const f = K.yaw; W.pikes.push({ n: ++W.serial, by: K.id, target: me.id, x: K.x + Math.sin(f) * 10, z: K.z + Math.cos(f) * 10, yaw: f, t: 0, d: 999 }); W.emit('hunt', { id: me.id, by: K.id, kind: 'pike' }); W.emit('use', { id: K.id, kind: 'pike', x: K.x, y: K.y, z: K.z }); }
        else if (k === 2) { K.burrow = 3.4; W.emit('use', { id: K.id, kind: 'burrow', x: K.x, y: K.y, z: K.z }); }
        else { // a fence of glass, thrown across where you are going
          const y = me.yaw + (W.random() - .5) * .5, d = 78 + me.speed * .7, x = me.x + Math.sin(y) * d, z = me.z + Math.cos(y) * d; for (const o of [-2, -1, 0, 1, 2]) { const gx = x + Math.cos(y) * o * 8.5, gz = z - Math.sin(y) * o * 8.5; W.glass.push({ n: ++W.serial, by: K.id, x: gx, z: gz, y: T.height(gx, gz), t: 20 }); } while (W.glass.length > 46) W.glass.shift(); W.emit('use', { id: K.id, kind: 'glass', x: K.x, y: K.y, z: K.z }); W.emit('fence', { x, z }); } }
      if (st.left <= 0) this.come(W, S); }
    else if (st.left <= 0) this.tricks(W, S); },
  event(W, S, e) { const st = S.st; if (e.type === 'hit' && e.id === S.me.id && e.kind === 'glass') st.cut = true; if (e.type === 'death' && e.id === S.K.id) { st.lives--; W.mark = null; W.glass.forEach(g => { g.t = Math.max(g.t, 47); }); W.pikes.length = 0; if (st.lives <= 0) { S.win('untied'); return; } W.emit('note', { big: st.lives === 2 ? 'Two left' : 'One left' }); } },
  auto(W, S, me) { const K = S.K; if (K.state !== 'ride') return null; const a = Math.atan2(K.x - me.x, K.z - me.z), s = Math.sin(me.yaw - a) >= 0 ? 1 : -1, o = Math.hypot(me.x - C.x, me.z - C.z), y = a + s * (S.st.mode === 'come' ? 1.45 : 1.1); let x = me.x + Math.sin(y) * 60, z = me.z + Math.cos(y) * 60; if (o > C.r - 60) { x = x * .5 + C.x * .5; z = z * .5 + C.z * .5; } return [x, z]; },
  hud(W, S) { const st = S.st; return { big: st.lives, sup: '', line: st.lives === 1 ? 'knot to cut' : 'knots to cut', clock: st.mode === 'come' ? 'Be side on' : S.dodged ? `${S.dodged} pike${S.dodged > 1 ? 's' : ''} jumped` : '' }; },
  see(st, e) { const v = st.x.view; if (e.type === 'bull') { if (e.on) { const w = st.W.worms[e.id]; v.burst(w.x, w.y, w.z, 26, 20, w.r, 1, 2); st.x.audio.roar(.7, 62, 1.3); } else st.x.audio.thud(.5, 60); return true; } if (e.type === 'fence') { v.burst(e.x, v.terrain.height(e.x, e.z), e.z, 14, 12, 4, 1, 2); st.x.audio.glass(.5); return true; } if (e.type === 'death' && e.id === st.S.K.id) st.slowmo(.3, .7); return false; },
  beats: { come(st) { st.snd.a.tone(220, .5, .08, 'triangle'); st.snd.a.tone(165, .8, .08, 'triangle', .2); } },
  medals: [['Cut the rope', S => S.won], ['Ride through no glass', S => !S.st.cut], ['Lose no buckles', S => S.bumps === 0]],
};
