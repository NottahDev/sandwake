// 3. Manners. A bullfight. They come at you in straight lines, and the only thing you need to be is in the way.
import { bull, gap, clamp, hide } from '../kit.js';
const FRIENDS = ['Dray', 'Ossa', 'Saffy Lund'], C = [-60, -120];

export default {
  id: 'manners', title: 'Manners', done: 'Manners', at: [-60, -120], objective: 'Let them hit you in the side',
  before: ['The worm it ate belonged to Brack. Brack would like to talk about that.', 'He has brought friends.'],
  after: ['Brack has a long walk home. It is a short story.'],
  fail: ['Outmannered', 'Brack accepts your apology.'], fails: { flank: ['Outmannered', 'You rode into the side of somebody. That is their job.'], head: ['Outmannered', 'Nose to nose, the heavier worm wins. That was not you.'] },
  start: [C[0], C[1], .86, 70], salt: 1500, odds: { quake: [0, 0, 0], ringfall: [0, 0, 0], pike: [0, 0, 0] }, gift: 'New colours on the title screen: Harrow.',
  cast: [...FRIENDS.map((name, i) => ({ name, livery: [3, 5, 6][i], mass: 88 + i * 22, tag: true, at: [C[0] + [120, 190, 60][i], C[1] + [190, 60, 260][i], -2.3 - i * .3] })), { name: 'Brack', livery: 4, mass: 520, wait: true, tag: true }],

  setup(W, S) { const st = S.st; st.down = 0; st.phase = 0; st.cracks = 0; S.brack = S.who('Brack'); FRIENDS.forEach((n, i) => { const w = S.who(n); w.pilot = bull(() => S.me, { first: .2 + i * 3.4, far: 135, wait: 3.2 + i * .6, turn: .12, paw: .6, front: i > 0 }); w.grace = .5; }); S.me.speed = 36; S.me.grace = 1.5; },
  step(W, S, dt) { const st = S.st, me = S.me, B = S.brack, left = FRIENDS.map(n => S.who(n)).filter(w => w.state === 'ride'); for (const w of W.worms) if (w !== me && w.state === 'ride' && gap(w, me) > 62) w.grace = Math.max(w.grace, .2); // they fall to you, not to each other
    if (S.once('how', S.t > .4)) S.hint('Be in the way', 'Turn side on. Whoever drives into your flank is finished.', 4600);
    if (!st.phase && (left.length <= 1 && S.t > 9 || S.t > 34)) { st.phase = 1; st.first = left.length; const a = me.yaw + .5; S.enter(B, me.x + Math.sin(a) * 270, me.z + Math.cos(a) * 270, a + Math.PI, 520); this.angry(W, S); B.iron = 99; S.say('Brack', 'That was my worm.'); S.at(1.4, () => S.hint('Brack takes three', 'Each one makes him worse', 3600)); W.emit('beat', { name: 'brack' }); }
    if (st.phase && B.state === 'ride') { st.open = Math.max(0, (st.open || 0) - dt); if (st.cracks < 2) B.iron = 99; else B.iron = 0; W.mark = { x: B.x, z: B.z, y: B.y + B.r * 2 + 8, name: 'Brack', sub: B.iron ? 'Ironhide' : 'No Ironhide left' }; } else if (!st.phase) { const n = left.sort((a, b) => gap(a, me) - gap(b, me))[0]; W.mark = n ? { x: n.x, z: n.z, y: n.y + n.r * 2 + 6, name: n.name } : null; } },
  angry(W, S) { const k = S.st.cracks; S.brack.pilot = bull(() => S.me, { first: 1.8, far: 146 - 16 * k, wait: 2.2 - .6 * k, blow: 3.0, turn: .14 + .05 * k, paw: .85 - .2 * k, front: true }); },
  event(W, S, e) { const st = S.st; if (e.type === 'clang' && e.id === S.brack.id && S.t - (st.last ?? -9) > 2) { st.last = S.t; st.cracks++; S.hint(st.cracks === 1 ? 'Cracked' : 'That is the last of it', st.cracks === 1 ? 'Now he is annoyed' : 'Once more and he walks', 2600); S.at(4.2, () => { if (S.brack.state === 'ride') S.say('Brack', ['Hold still.', 'I liked that helmet.'][st.cracks - 1] || 'Hold still.'); }); this.angry(W, S); } if (e.type === 'death' && e.id === S.brack.id) { st.friends = FRIENDS.filter(n => S.who(n).state !== 'ride').length; W.mark = null; S.win('brack'); } },
  // the test rider: ride across whatever is pointing at you
  auto(W, S, me) { let t = null, bd = 1e9; for (const w of W.worms) if (w !== me && w.state === 'ride') { const d = gap(w, me) - (w.charging ? 90 : 0); if (d < bd) { bd = d; t = w; } } if (!t) return null; const a = Math.atan2(t.x - me.x, t.z - me.z), s = Math.sin(me.yaw - a) >= 0 ? 1 : -1, y = a + s * 1.45; return [me.x + Math.sin(y) * 60, me.z + Math.cos(y) * 60]; },
  hud(W, S) { const st = S.st, n = FRIENDS.filter(n => S.who(n).state === 'ride').length; return st.phase ? { big: 3 - st.cracks, sup: '', line: st.cracks < 2 ? 'hits to go' : 'hit to go', clock: n ? `${n} friend${n > 1 ? 's' : ''} left` : 'No friends left' } : { big: n, sup: '', line: 'friends', clock: 'Let them hit you in the side' }; },
  see(st, e) { const v = st.x.view; if (e.type === 'bull') { const w = st.W.worms[e.id], big = w.mass > 300, near = clamp(1.1 - gap(w, st.S.me) / 330); if (e.on) { v.burst(w.x, w.y, w.z, big ? 40 : 20, 20, w.r, 1, 2); st.x.audio.roar((big ? .95 : .5) * near, big ? 48 : 74, big ? 1.7 : 1.1); if (big) v.shake = Math.max(v.shake, .7 * near); } else st.x.audio.thud(.5 * near, 60); return true; } if (e.type === 'death' && e.id !== st.S.me.id && e.by === st.S.me.id) st.slowmo(.38, .5); if (e.type === 'clang' && e.id === st.S.brack.id) { st.slowmo(.3, .55); v.shake = 1.4; } return false; },
  beats: { brack(st) { st.x.audio.roar(1.1, 44, 2.4); } },
  medals: [['Unseat Brack', S => S.won], ['Unseat all four yourself', S => S.unseated >= 4], ['Lose no buckles', S => S.bumps === 0]],
};
