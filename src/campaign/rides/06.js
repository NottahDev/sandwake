// 6. Stay small. Everything the game has taught you to want is now what gets you killed.
import { gap, clamp } from '../kit.js';
const C = { x: -70, z: 60, r: 430 }, WHO = [['Sister Vale', 330], ['Quillon', 250], ['Tamsin Ro', 180], ['Bent Marrow', 150], ['Morrow', 120], ['Ijo the Loud', 200], ['Calder Finch', 90]], BEAT = 14, HUNGRY = 17;

/** the nearest stone still standing that does not need a U-turn */
const stoneFor = (W, w) => { let b = null, bs = 1e9; for (const q of W.rocks) { if (q.up < .9 || q.kind === 'pylon') continue; const dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz) || 1, c = (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)) / d, s = d * (1.7 - c) - (q.s > 15 ? 26 : 0); if (d > q.s && s < bs && Math.hypot(q.x - C.x, q.z - C.z) < C.r + 20) { bs = s; b = q; } } return b; };

export default {
  id: 'small', title: 'Stay small', done: 'Last one riding', at: [C.x, C.z + 40], objective: 'Be the last one riding', ring: .12,
  before: ['Sister Vale asks the sky a question. The sky answers with the longest worm.', 'If you cannot stay small, hit something.'],
  after: ['Vale says the ring used to be wider.', 'She says it like it was you.'],
  fail: ['Too long', 'You were doing so well.'], fails: { flank: ['Thrown', 'Small, but not small enough to miss that.'], bump: ['Thrown', 'Small is safe from the sky. It is not safe from anybody else.'], head: ['Thrown', 'Nose to nose, small loses.'], near: ['Too close', 'That one was not even for you.'] },
  start: [C.x - 40, C.z - 330, .1, 262], salt: 900, diet: 4, odds: { ringfall: [0, 0, 0], lode: [2, 2, 2], quake: [0, 0, .5] },
  cast: WHO.map(([name, mass], i) => ({ name, mass, livery: i, tag: i === 0, brain: { skill: .75, greed: .7, rage: .1 }, at: [C.x + Math.cos(i * .52 + .05) * 250, C.z + Math.sin(i * .52 + .05) * 250 + 40, -i * .52 - .05 - Math.PI] })), // spread along the far side, riding round, so nobody starts in your face

  setup(W, S) { Object.assign(W.wall, C); const st = S.st; st.next = 13; st.round = 0; st.from = S.me.len; st.topped = false; S.me.grace = 6; for (const w of W.worms) if (w.bot) w.bot.nerve = .3 + .7 * W.random(); W.powers = W.powers.filter(p => Math.hypot(p.x - C.x, p.z - C.z) < C.r - 40); },
  // everybody else is greedy until the sky is looking at them
  goal(W, S, w, b) { const st = S.st, top = st.top === w; if (!top || st.next > 3 + 5 * (1 - (b.nerve ?? .5))) return null; let t = null, bd = 230; for (const q of W.rocks) if (q.up > .9 && q.kind !== 'pylon') { const d = Math.hypot(q.x - w.x, q.z - w.z); if (d < bd) { bd = d; t = q; } } return t ? [t.x, t.z] : null; },
  step(W, S, dt) { const st = S.st, me = S.me, live = W.worms.filter(w => w.state === 'ride' && !w.out); st.next -= dt; st.top = W.longest(); st.live = live.length; if (live.length === 1 && me.state === 'ride') { W.falls.length = 0; S.win('small'); return; }
    if (S.once('how', S.t > .5)) S.hint('Every fourteen seconds, the longest', 'Salt makes you longer. Stones make you shorter.', 5200); if (S.once('vale', S.t > 6)) S.say('Sister Vale', 'It is not a punishment. It only wants to see you better.');
    // a worm that has not hit anything for a while digs for its dinner, and it does not ask: doing nothing is a way of getting longer
    st.calm = (st.calm || 0) + dt; for (const q of W.rocks) if (q.down > 24) q.down = 24; /* and there is always another stone */ if (st.calm > HUNGRY + 3 * S.ease) { st.calm = HUNGRY - 8; st.hungers = (st.hungers || 0) + 1; st.row = (st.row || 0) + 1; /* and hungrier every time you do nothing about it */ me.lode = 2.6; for (let i = 0; i < 13 + 9 * st.row; i++) { const a = W.random() * 6.283, d = 12 + 26 * W.random(); W.drop(me.x + Math.sin(me.yaw) * 26 + Math.cos(a) * d, me.z + Math.cos(me.yaw) * 26 + Math.sin(a) * d, 1.7); } W.emit('use', { id: me.id, kind: 'lode', x: me.x, y: me.y, z: me.z }); W.emit('beat', { name: 'hungry' }); if (S.once('hungry')) S.hint('Your worm is hungry', 'It is digging up its own salt. Break a stone and it forgets about food', 4200); }
    if (st.next <= 3.6 && !st.fall) { st.fall = W.shard(st.top.x, st.top.z, { T: 3.6, tall: true, lethal: true, salt: 0 }); W.emit('beat', { name: 'look' }); }
    if (st.fall && st.fall.target === me.id) st.picked = true;
    if (st.fall && st.fall.T - st.fall.t < .56 && !st.fall.said) { st.fall.said = true; if (st.fall.target === me.id) st.topped = true; }
    if (st.fall && st.fall.dead || st.next <= -.1) { st.fall = null; st.next = BEAT - (st.round > 3 ? 1.5 : 0); st.round++; }
    for (const w of live) if (w !== me) { w.grip = w.full; if (gap(w, me) > 58) w.grace = Math.max(w.grace, .2); } // they fall to the sky or to you, not to each other
    const near = live.filter(w => w !== me).sort((a, b) => b.len - a.len)[0], risk = near && me.state === 'ride' && me.len > near.len - 6 && st.next < 8.5, q = risk || me.state === 'ride' && st.calm > 8 && !(me.lode > 0) ? stoneFor(W, me) : null; W.mark = q ? { x: q.x, z: q.z, y: q.y + q.s * 2.2, name: 'Hit this', sub: !risk ? 'It is getting hungry' : me.len < near.len ? 'Too close to call' : `${Math.max(1, Math.round(me.len - near.len))} m too long` } : null; st.goal = q;
  },
  event(W, S, e) { if (e.type === 'break' && e.id === S.me.id) S.st.calm = S.st.row = 0; if (e.type === 'death' && e.id !== S.me.id) W.worms[e.id].out = true; },
  fell(W, S, e) { if (e.how !== 'sky' || S.st.topped) return false; S.fail('near'); return true; }, // standing next to whoever it was for
  auto(W, S, me) { const st = S.st; if (st.goal) return [st.goal.x, st.goal.z, { ram: true }]; if (st.way && W.tick % 8) return st.way; let bs = -1e9, best = null; for (let k = 0; k < 16; k++) { const a = me.yaw + (k - 7.5) * .28, x = me.x + Math.sin(a) * 55, z = me.z + Math.cos(a) * 55; let s = -Math.abs(k - 7.5) * .25 - Math.max(0, Math.hypot(x - C.x, z - C.z) - C.r + 50) * .3; for (let i = 0; i < W.MAXM; i += 1) if (W.mv[i]) { const d = Math.hypot(W.mx[i] - x, W.mz[i] - z); if (d < 24) s -= .5 * W.mv[i]; } if (st.top === me || me.len > (st.second || 0)) for (const q of W.rocks) if (q.up > .9 && q.kind !== 'pylon' && Math.hypot(q.x - x, q.z - z) < q.s + 14) s += 9; if (s > bs) { bs = s; best = [x, z]; } } return st.way = best; },
  hud(W, S, me) { const st = S.st, L = W.worms.filter(w => w.state === 'ride' && !w.out).sort((a, b) => b.len - a.len), top = L[0] === me; return { big: Math.max(0, Math.ceil(st.next)), sup: 's', line: top ? 'You are the longest' : `${L[0]?.name} is the longest`, clock: `${L.length} riding`, rows: L.slice(0, 7).map((w, i) => ({ n: i + 1, name: w === me ? 'You' : w.name, val: `${Math.round(w.len)} m`, me: w === me, hot: i === 0 })), alert: top && st.next < 6.5 ? { text: 'You are the longest', small: 'Break a stone. Ride into the storm. Anything.', c: '#ff3a2a' } : null }; },
  beats: { hungry(st) { st.x.audio.roar(.42, 52, 1.3); }, look(st) { st.x.audio.tone(392, .5, .07, 'sine'); st.x.audio.tone(294, .9, .06, 'sine', .22); } },
  medals: [['Last one riding', S => S.won], ['Never let it go hungry', S => !S.st.hungers], ['Unseat somebody as well', S => S.unseated > 0]],
};
