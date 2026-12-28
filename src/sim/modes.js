// Ways to lose that are not a race. Each mode is a set of rules for World: world.js lists the hooks, this file is the rules.
// No DOM and no drawing in here either. A mode says things by emitting `note`, and main.js decides where they go.
import { GATES, RIDE, SPINE } from './config.js';
export const ord = n => ['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, some = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`, WORDS = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
/** a rider nobody has named is called You, and you are, you were */
const said = (w, a, b) => `${w.name} ${w.name === 'You' ? b : a}`, whom = w => w.name === 'You' ? 'you' : w.name;
/** a body this size does not fold over a dune crest: lay it along the sand the way it would lie if it had ridden there */
function drape(w) { const p = w.py.slice(), n = p.length; for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 14); k <= Math.min(n - 1, i + 14); k++) { s += p[k]; c++; } w.py[i] = s / c; } }
/** deal bot skill evenly between a and b, so every match has its aces and its stragglers */
function deal(W, a, b) { const B = W.worms.filter(w => w.bot), s = B.map((_, i) => a + (b - a) * (B.length > 1 ? i / (B.length - 1) : 1)); for (let i = s.length - 1; i > 0; i--) { const j = W.random() * (i + 1) | 0; [s[i], s[j]] = [s[j], s[i]]; } B.forEach((w, i) => { w.bot.skill = s[i]; }); }

// ---------- Stragglers: every gate the leader takes, whoever is last gets eaten ----------
class Stragglers {
  constructor() { this.id = 'stragglers'; this.course = true; this.laps = 1e9; this.respawns = true; this.wait = 2.2; this.cine = 'thrown'; this.reach = 100; this.n = 1; this.gone = []; this.side = 1; this.sort = (a, b) => (a.out ? a.rank : 0) - (b.out ? b.rank : 0) || this.at(b) - this.at(a); }
  setup(W) { this.gates = W.track.gates; deal(W, .5, 1); for (const w of W.worms) w.grace = 10; }
  /** gates and part gates since the start. Anyone lying in the sand is behind everyone who is not. (w.progress will not do: on the tick you pass a gate it still measures to the one behind you) */
  at(w) { const G = this.gates, g = G[w.gate], q = G[(w.gate + GATES - 1) % GATES]; return w.lap * GATES + (w.gate + GATES - 1) % GATES + clamp(1 - Math.hypot(w.x - g.x, w.z - g.z) / Math.hypot(g.x - q.x, g.z - q.z), 0, .999) - (w.state === 'ride' ? 0 : 1000); }
  live(W) { return W.worms.filter(w => !w.out).sort(this.sort); }
  /** you get back on where you fell off: a little behind, to one side, and never past the gate you still need */
  place(W, w) {
    const g = W.track.gates[w.gate], i = Math.min(w.segs - 1, 18), f = w.fall || { x: w.px[i], z: w.pz[i] }, al = (f.x - g.x) * g.dx + (f.z - g.z) * g.dz; let { x, z } = f; if (al > -50) { const u = al + 50; x = g.x + (x - g.x) * .5 - g.dx * u; z = g.z + (z - g.z) * .5 - g.dz * u; }
    const yaw = Math.atan2(g.x - x, g.z - z), cx = Math.cos(yaw), sx = Math.sin(yaw); let at = [x, z], bs = -1e9;
    for (const back of [0, 26, 52]) for (const o of [0, 13, -13, 23, -23, 34, -34]) { const X = x + cx * o - sx * back, Z = z - sx * o - cx * back; let c = 26 - Math.abs(o) * .3 - back * .2; for (const q of W.worms) if (q !== w && q.state === 'ride') for (let k = 0; k < q.segs; k += 4) c = Math.min(c, Math.hypot(q.px[k] - X, q.pz[k] - Z) - q.r); for (const p of W.pillars) c = Math.min(c, Math.hypot(p.x - X, p.z - Z) - p.r); if (c > bs) { bs = c; at = [X, Z]; } }
    w.side = undefined; return { x: at[0], z: at[1], yaw, mass: Math.max(RIDE.startMass, w.lastMass * .55), speed: RIDE.base };
  }
  /** a bot that misses a gate has to go back far enough to line up on it, or it circles there until something eats it */
  goal(W, w, b) { const g = W.track.gates[w.gate], al = (w.x - g.x) * g.dx + (w.z - g.z) * g.dz; if (al > 4) b.missed = true; else if (al < -48) b.missed = false; return b.missed ? [g.x - g.dx * 85, g.z - g.dz * 85] : null; }
  step(W, dt) {
    if (W.ended || W.phase === 'count') return; let L = this.live(W); for (const e of W.events) if (e.type === 'death') { const w = W.worms[e.id], i = Math.min(w.segs - 1, 18); w.fall = { x: w.px[i], z: w.pz[i] }; if (w.bot) w.bot.missed = false; } const passed = w => w.state === 'ride' ? w.lap * GATES + (w.gate + GATES - 1) % GATES : -1;
    while (L.length > 1 && L.some(w => passed(w) >= this.n)) { if (this.n > 1) { this.eat(W, L[L.length - 1], L.length); L = this.live(W); } else W.emit('note', { toast: 'That one was free', small: 'Whoever is last at gate 2 gets eaten.' }); this.n++; }
    if (L.length < 2) { this.win(W, L[0]); return; } this.herd(W, L, dt); this.stalk(W, L, dt);
  }
  eat(W, w, place) {
    w.out = true; w.rank = place; w.fell = this.n; this.gone.unshift(w); const { x, z, yaw } = w, left = place - 1; if (w.state === 'ride') W.kill(w, null, 'eaten', 'eaten');
    const up = this.live(W).pop(); if (up && !up.bot && this.scare === up.id) W.emit('note', { id: up.id, toast: 'Not you', small: `It took ${whom(w)} instead.`, sound: ['chime', 6], slow: .9 });
    if (w.bot) W.emit('breach', { x, y: W.terrain.height(x, z), z, r: 8.5, yaw }); W.emit('out', { id: w.id, place, how: 'gate', gate: this.n }); W.emit('note', { feed: `${said(w, 'was', 'were')} last at gate ${this.n}` }); if (left === 6 || left === 3 || left === 2) W.emit('note', { big: left === 2 ? 'Last two' : `${WORDS[left]} left` });
  }
  win(W, w) { W.stalk = null; W.ended = { hold: 3.2, id: w.id }; W.emit('note', { id: w.id, big: 'You live', slow: 1.4 }); W.emit('note', { feed: `${said(w, 'is', 'are')} the last one riding` }); }
  /** nobody gets away: the further behind the leader you are, the harder your worm runs. It knows what is under it */
  herd(W, L, dt) { const top = this.at(L[0]); for (const w of L) w.pace = w.state === 'ride' ? clamp(.9 + (top - this.at(w)) * 1.04, .9, 1.4) : 1; const l = L[L.length - 1]; if (this.n > 1 && l.state === 'ride') { l.energy = Math.min(100, l.energy + 16 * dt); if (!l.bot) { this.scare = l.id; this.scareT = W.time; } } if (W.time - (this.scareT || 0) > 6) this.scare = -1; }
  /** how near the leader is to the gate that eats, 0 to 1 */
  fuse(L) { return clamp(this.at(L[0]) - (this.n - 1), 0, 1); }
  /** it travels under the sand to whoever is last, and rises as the leader closes on the gate */
  stalk(W, L, dt) {
    if (this.n < 2) return; const w = L[L.length - 1], s = W.stalk || (W.stalk = { x: w.x, z: w.z, k: 0, id: w.id }), f = this.fuse(L), k = w.state === 'ride' ? .22 + .78 * f * f : .3, far = 21 - 9 * f, X = w.x + Math.sin(w.yaw) * 17 + Math.cos(w.yaw) * far * this.side, Z = w.z + Math.cos(w.yaw) * 17 - Math.sin(w.yaw) * far * this.side, d = Math.hypot(X - s.x, Z - s.z), go = Math.min(d, (d > 40 ? 170 : 78) * dt);
    if (d > .01) { s.x += (X - s.x) / d * go; s.z += (Z - s.z) / d * go; } if (s.id !== w.id) { s.id = w.id; this.side = -this.side; } s.k += ((d > 45 ? .35 : k) - s.k) * (1 - Math.exp(-dt * 3));
  }
  star(W) { return W.ended ? W.worms[W.ended.id] : this.live(W).filter(w => w.state === 'ride').pop(); }
  hud(W, me) {
    const L = this.live(W), p = L.indexOf(me) + 1, N = L.length, last = p === N && this.n > 1 && N > 1, f = this.fuse(L), G = W.track.gates[this.n % GATES], m = L[0] ? Math.round(Math.hypot(L[0].x - G.x, L[0].z - G.z) / 10) * 10 : 0, all = L.map((w, i) => ({ n: i + 1, name: w.name, me: w === me, hot: this.n > 1 && N > 1 && i === N - 1, val: w.state === 'ride' ? `${Math.round(w.len)} m` : 'thrown' })), top = p && p < 5 ? 4 : 3;
    return { gate: `Gate ${me.lap * GATES + (me.gate + GATES - 1) % GATES + 1}`, big: p || me.rank, sup: ord(p || me.rank), tone: last ? 'bad' : '', line: W.ended ? 'Nobody else is left' : this.n < 2 ? 'Gate 1 is free' : `Gate ${this.n} takes one`, clock: `${N} riding`, rows: N > 7 ? [...all.slice(0, top), ...all.slice(top).filter(r => r.me || r.n > N - 7 + top)].slice(0, 7) : all,
      bar: this.n > 1 && N > 1 ? { k: f, hot: last || f > .75, text: L[0] === me ? `You take gate ${this.n} in ${m} m` : `${L[0].name} takes gate ${this.n} in ${m} m` } : null, alert: last ? { text: 'You are last', small: `Pass ${L[N - 2].name} before gate ${this.n}`, c: '#ff5b2e' } : null,
      surge: last && me.energy < 99 ? 'Frightened: charging fast' : null, tags: this.n > 1 && N > 1 ? last ? [{ id: L[N - 2].id, text: `Pass ${L[N - 2].name}` }] : [{ id: L[N - 1].id, text: 'Last', hot: true }] : [] };
  }
  result(W, me) {
    const L = this.live(W), won = !me.out, p = won ? 1 : me.rank, all = [...L, ...this.gone], show = all.indexOf(me) < 8 ? all.slice(0, 8) : [...all.slice(0, 7), me];
    return { won, place: p, title: won ? 'Last one riding' : `${p}${ord(p)} place`, text: won ? `${WORDS[this.gone.length]} riders went under. You were not one of them.` : `You were last at gate ${me.fell}. It did not take long.${L.length > 1 ? ` ${WORDS[L.length]} are still out there.` : ''}`,
      rows: show.map(w => [w.out ? w.rank : L.indexOf(w) + 1, w.name, `${Math.round(w.len)} m`, w.out ? `gate ${w.fell}` : W.ended ? 'riding' : 'still riding', w === me]), best: ['stragglers', p, 'less', v => v + ord(v)] };
  }
}

// ---------- Runner-up: the sky takes the longest worm, everyone else banks ----------
class RunnerUp {
  constructor() { this.id = 'runnerup'; this.count = true; this.respawns = true; this.wait = 3; this.cine = 'thrown'; this.diet = 4; this.salt = 1300; this.odds = { ringfall: [0, 0, 0], quake: [0, .2, .8], iron: [.7, 1.4, 1.2], burrow: [.6, 1.2, 1.4] }; this.R = 520; this.round = 1; this.rounds = 8; this.next = 22; this.every = 20; this.shown = -9; this.sort = (a, b) => (b.state === 'ride' ? b.len : 0) - (a.state === 'ride' ? a.len : 0); }
  /** a smaller desert with a great deal more stone in it: you will want something to hit */
  map(W) { const r = W.random, clear = (x, z, s) => { for (let i = 0; i < 10; i++) { const q = this.start(i, 10); for (let d = 0; d < 130; d += 12) if (Math.hypot(q.x + Math.sin(q.yaw) * d - x, q.z + Math.cos(q.yaw) * d - z) < s + 16) return false; } return true; }; W.wall.r = this.R; W.rocks = W.rocks.filter(q => q.kind !== 'pylon' && Math.hypot(q.x, q.z) < this.R - 40 && clear(q.x, q.z, q.s)); for (let g = 0; W.rocks.length < 58 && g < 4000; g++) { const a = r() * 6.283, d = Math.sqrt(r()) * (this.R - 50), x = Math.cos(a) * d, z = Math.sin(a) * d, big = r() < .5, s = big ? 16 + 7 * r() : 7 + 6 * r(); if (!clear(x, z, s) || W.rocks.some(q => Math.hypot(q.x - x, q.z - z) < q.s + s + 34)) continue; W.rocks.push({ x, z, s, kind: r() * 2 | 0, yaw: r() * 6.283, y: W.terrain.height(x, z) - s * .1 }); } }
  setup(W) { const n = W.worms.length; W.worms.forEach((w, i) => { w.bank = 0; w.hits = 0; if (w.bot) { w.bot.nerve = W.random(); w.bot.greed = .4 + .6 * W.random(); w.bot.skill = .7 + .3 * W.random(); w.bot.rage *= .4; } const q = this.start(i, n); w.spawn(W, q.x, q.z, q.yaw, 34 + 62 * W.random()); w.speed = 0; w.grace = 7; }); }
  /** a crash costs you nearly half. The sky takes all of it */
  place(W, w) { W.place(w); return { x: w.x, z: w.z, yaw: w.yaw, mass: w.struck ? RIDE.startMass * 1.5 : Math.max(RIDE.startMass * 1.5, w.lastMass * .55) }; }
  /** salt lies thickest in the middle, where everybody else is */
  sow(W, r) { const a = r() * 6.283, d = r() * this.R * .86; return [Math.cos(a) * d, Math.sin(a) * d]; }
  left(W) { return this.next - (W.time - (W.runT ?? W.time)); }
  /** where rider i of n starts: a ring, everyone slanting across it */
  start(i, n) { const a = i / n * 6.283 + .3, d = this.R * .62; return { x: Math.cos(a) * d, z: Math.sin(a) * d, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) + .9 }; }
  live(W) { return W.worms.filter(w => w.state === 'ride').sort(this.sort); }
  table(W) { return [...W.worms].sort((a, b) => b.bank - a.bank || a.id - b.id); }
  step(W, dt) {
    if (W.ended || W.phase === 'count') return; const t = this.left(W); if (t <= 3.6 && !this.fall) { const w = W.longest(); this.fall = W.shard(w ? w.x : 0, w ? w.z : 0, { tall: true, lethal: true, target: w ? w.id : -1 }); this.held = this.fall.target; }
    if (this.fall && this.fall.target !== this.held) { this.held = this.fall.target; W.emit('note', { id: this.held, sound: ['alarm'] }); }
    if (this.fall && !W.worms[this.held]?.bot && (this.beep = (this.beep || 0) - dt) <= 0) { this.beep = .12 + .11 * Math.max(0, t); W.emit('note', { id: this.held, sound: ['tone', 330 + 90 * (3.6 - t), .07, .07, 'sawtooth'] }); } // faster and higher the nearer it is
    for (const q of W.rocks) if (q.down > 34) q.down = 34;
    if (this.fall?.dead) this.strike(W);
  }
  strike(W) {
    const last = this.round === this.rounds, hit = W.events.filter(e => e.type === 'death' && e.how === 'sky').map(e => e.id), k = last ? 2 : 1; for (const w of W.worms) if (w.state === 'ride') w.struck = false; for (const id of hit) { W.worms[id].hits++; W.worms[id].struck = true; } this.took = hit; this.shown = W.time;
    for (const w of W.worms) { w.got = 0; if (w.state !== 'ride') { if (hit.includes(w.id)) W.emit('note', { id: w.id, feed: 'You banked nothing' }); continue; } w.got = Math.round(w.len) * k; w.bank += w.got; W.emit('note', { id: w.id, big: `+${w.got}`, sound: ['chime', 9], slow: this.fall && Math.hypot(w.x - this.fall.x, w.z - this.fall.z) < 90 ? .9 : 0 }); }
    W.emit('bank', { round: this.round }); if (!hit.length) W.emit('note', { feed: 'The ring missed' }); this.fall = null; this.round++; this.next += this.every;
    if (last) { this.round = this.rounds; const w = this.table(W)[0]; W.ended = { hold: 4.5, id: w.id }; W.emit('note', { feed: `${w.name} banked the most` }); }
    else if (this.round === this.rounds) W.emit('note', { toast: 'Last strike', small: 'Everything you carry counts double.' });
  }
  star(W) { return this.table(W)[0]; }
  /** the nearest stone still standing that does not need a U-turn */
  stone(W, w) { let b = null, bs = 1e9; for (const q of W.rocks) { if (q.up < .9) continue; const dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz) || 1, c = (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)) / d, s = d * (1.7 - c) - (q.s > 15 ? 26 : 0); if (d > q.s && s < bs) { bs = s; b = q; } } return b; }
  /** bots eat until the sky starts looking, then lose their nerve at different moments */
  goal(W, w, b) {
    const t = this.left(W), L = this.live(W), i = L.indexOf(w), n = b.nerve, lead = i === 0 ? w.len - (L[1]?.len || 0) : 0; b.diet = false; if (t > 13) return null;
    if (i === 0 && t < 2.6 + 7 * (1 - n) * (1 - n) && lead > -2) { const q = this.stone(W, w); if (q) { b.diet = b.hunt = true; return [q.x, q.z]; } }
    if (i > 0 && i < 3 && t < 3.6 + 3 * (1 - n) && L[0].len - w.len < 16 * (1 - n) + 4) return [w.x + Math.sin(w.yaw) * 60, w.z + Math.cos(w.yaw) * 60];
    return null;
  }
  drive(W, w, b) { if (b.diet) b.boost = w.energy > 12; const f = this.fall; if (f && f.target === w.id && w.item && (w.item === 'burrow' || w.item === 'iron')) b.use = f.T - f.t < (w.item === 'burrow' ? 1.6 : 3); else if (w.item === 'burrow' && this.left(W) < 14 && b.nerve > .5) b.use = false; }
  hud(W, me) {
    const L = this.live(W), i = L.indexOf(me), t = Math.max(0, this.left(W)), T = this.table(W), p = T.indexOf(me) + 1, top = L[0], last = this.round === this.rounds, near = t < 9 && !W.ended, first = i === 0 && near, q = first ? this.stone(W, me) : null, gap = first ? Math.round(me.len - (L[1]?.len || 0)) : 0;
    const banked = W.time - this.shown < 4.6 || W.ended, list = banked ? T.map((w, k) => ({ n: k + 1, name: w.name, me: w === me, val: `${w.bank}`, hot: this.took?.includes(w.id) })) : L.map((w, k) => ({ n: k + 1, name: w.name, me: w === me, val: `${Math.round(w.len)} m`, hot: k === 0 })), at = list.findIndex(r => r.me);
    return { ...(W.ended && { big: p, sup: ord(p) }), tone: !near ? '' : i === 0 ? 'bad' : i === 1 ? 'good' : '', line: W.ended ? 'That was the last one' : last ? 'Last strike, counts double' : `Strike ${this.round} of ${this.rounds}`, clock: T[0].bank ? `${me.bank} banked, ${p}${ord(p)}` : 'Nothing banked yet', rows: at > 5 ? [...list.slice(0, 5), list[at]] : list.slice(0, 6),
      bar: W.ended ? null : { k: 1 - t / this.every, hot: first || t < 5, text: i === 0 ? `You are the longest. ${Math.ceil(t)} s` : top ? `${said(top, 'is', 'are')} the longest. ${Math.ceil(t)} s` : '' },
      alert: first ? { first: true, text: 'You are the longest', small: t < 3.7 ? `Lose ${some(Math.max(1, gap), 'metre')} or it lands on you` : 'Break a stone. Lose some length.', c: '#ff3a2a' } : null,
      mark: q ? { x: q.x, z: q.z, y: q.y + q.s * 2.2, name: 'Hit this' } : null, tags: top && i !== 0 && near ? [{ id: top.id, text: 'Longest', hot: true }] : [] };
  }
  result(W, me) {
    const T = this.table(W), p = T.indexOf(me) + 1, won = p === 1, show = p <= 8 ? T.slice(0, 8) : [...T.slice(0, 7), me];
    return { won, place: p, title: won ? 'Most banked' : `${p}${ord(p)} place`, text: `${me.bank} metres banked${won ? '' : `, ${T[0].bank - me.bank} short of ${T[0].name}`}. ${me.hits ? `The ring found you ${me.hits === 1 ? 'once' : me.hits === 2 ? 'twice' : `${me.hits} times`}.` : 'The ring never touched you.'}`,
      rows: show.map(w => [T.indexOf(w) + 1, w.name, `${w.bank} m`, w.hits ? `hit ${w.hits === 1 ? 'once' : w.hits === 2 ? 'twice' : w.hits + ' times'}` : 'never hit', w === me]), best: ['runnerup', me.bank, 'more', v => `${v} metres`] };
  }
}

// ---------- It: one of you is enormous. Take it off them ----------
const RANGE = 13, PEEL = 9, MEAL = 14; // metres from its hide that count as holding on, what each rider pulls loose a second, and what a mouthful gives back
class It {
  constructor() { this.id = 'it'; this.count = true; this.respawns = true; this.wait = 3; this.cine = 'thrown'; this.salt = 1000; this.odds = { ringfall: [0, 0, 0], iron: [1, 1, 1], lode: [.4, .4, .4] }; this.R = 600; this.need = 45; this.it = null; this.hold = 100; this.reigns = 0; this.sort = (a, b) => b.kept - a.kept || b.pulled - a.pulled || a.id - b.id; }
  map(W) { W.wall.r = this.R; }
  setup(W) {
    const n = W.worms.length, P = W.worms.filter(w => !w.bot), first = P.length ? P[W.random() * P.length | 0] : W.worms[0]; W.worms.forEach(w => { w.kept = 0; w.peel = w.pulled = 0; w.fed = 0; if (w.bot) { w.bot.nerve = W.random(); w.bot.skill = .6 + .4 * W.random(); w.bot.rage = 0; } w.pace = 1.05; w.told = w !== first; }); // whoever is not It has just been told what to do about it
    let k = 0; for (const w of W.worms) { if (w === first) w.spawn(W, -120, 0, Math.PI / 2, 900); else { const a = k++ / (n - 1) * 6.283, d = 300 + 60 * (k % 3); w.spawn(W, Math.cos(a) * d + 60, Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)) + .5, 24 + 40 * W.random()); } w.speed = 0; w.grace = 5; } this.crown(W, first); first.spawn(W, -120, 0, Math.PI / 2, 900); drape(first); first.speed = 0; first.item = 'burrow'; this.hold = 70; W.events.length = 0; // whoever starts with it did nothing to deserve it
  }
  /** somebody new is It. It takes them three seconds to grow into it, and nobody nearby can be hurt while they do */
  crown(W, w) {
    const old = this.it; if (old) { old.girth = 1; old.eats = false; old.pace = 1.05; } w.pace = .86; this.it = w; this.hold = 100; this.calm = 3.2; this.dive = 0; this.reigns++; this.warned = false; w.girth = 1.85; w.eats = true; w.energy = 100; w.item = null; w.charges = 0; w.grace = 2.6; w.stun = w.burrow = 0;
    for (const q of W.worms) { q.peel = 0; if (q !== w && q.state === 'ride' && Math.hypot(q.x - w.x, q.z - w.z) < 110) { q.stun = Math.max(q.stun, 1.1); q.grace = Math.max(q.grace, 3); } } W.emit('it', { id: w.id, from: old ? old.id : -1, x: w.x, y: w.y, z: w.z });
    if (old) { W.emit('note', { id: w.id, big: "You're it", toast: 'Eat them', small: 'Everyone will want it back.', sound: ['roar', 1.1, 44, 2.4], slow: 1.1 }); W.emit('note', { feed: `${w.name} took it off ${whom(old)}` }); }
  }
  /** metres of air between a rider and its hide. The first fifth does not count: that is the end with the mouth */
  gap(it, q) { let g = 1e9; const n = it.segs; for (let i = Math.round(n * .2); i < n; i += 3) { const t = Math.min(1, .25 + (n - i) * SPINE / (it.r * 4.5)); const d = Math.hypot(it.px[i] - q.x, it.pz[i] - q.z) - it.r * t; if (d < g) { g = d; q.grab = i; } } return g - q.r; }
  step(W, dt) {
    if (W.ended || W.phase === 'count') return; if (this.it.state !== 'ride') { const b = this.next(W); if (b) this.crown(W, b); return; } const it = this.it; it.mass = 900; it.kept += dt; this.calm = Math.max(0, this.calm - dt); if (!it.item && !it.burrow && (this.dive -= dt) <= 0) { it.item = 'burrow'; it.rolling = 0; this.dive = 12; }
    for (const e of W.events) if (e.type === 'death' && e.by === it.id && e.how === 'eaten') { this.hold = Math.min(100, this.hold + MEAL); it.fed++; }
    for (const q of W.worms) if (!q.bot && q !== it && q.state === 'ride' && !q.told) { q.told = true; W.emit('note', { id: q.id, toast: 'Take it back', small: 'Ride close along its side to pull the rider off. Keep away from the mouth.', ms: 5200 }); }
    this.on = 0; for (const q of W.worms) { q.peeling = false; if (q === it || q.state !== 'ride' || this.calm || it.depth > .4 || q.depth > .4) continue; if (this.gap(it, q) < RANGE) { q.peeling = true; q.peel += PEEL * dt; q.pulled += PEEL * dt; this.hold -= PEEL * dt; q.mass += 2.4 * dt; this.on++; if (!q.bot && (q.tug = (q.tug || 0) - dt) <= 0) { q.tug = .26; W.emit('note', { id: q.id, sound: ['tone', 300 + 7 * q.peel, .09, .05, 'triangle'] }); } } }
    if (this.on && !it.bot && (it.tug = (it.tug || 0) - dt) <= 0) { it.tug = .3 + this.hold * .006; W.emit('note', { id: it.id, sound: ['thud', .5 - this.hold * .003, 52] }); }
    const left = this.need - it.kept; if (left < 10 && !this.calm && !this.warned) { this.warned = true; for (const q of W.worms) if (!q.bot) W.emit('note', q === it ? { id: q.id, toast: 'Ten more seconds', small: 'Do not let go.' } : { id: q.id, toast: `${it.name} needs ${Math.ceil(left)} more seconds`, small: 'Somebody had better do something.' }); }
    if (left < 5 && Math.ceil(left) !== this.said) { this.said = Math.ceil(left); if (left > 0) W.emit('note', { big: this.said, sound: ['count', 1] }); }
    if (left <= 0) { W.ended = { hold: 4, id: it.id }; W.emit('note', { id: it.id, big: 'You keep it', slow: 1.4 }); W.emit('note', { feed: `${said(it, 'is', 'are')} It for good` }); return; }
    if (this.hold <= 0) { const b = this.next(W); if (!b) { this.hold = 6; return; } W.kill(it, b, 'peeled', 'thrown'); this.crown(W, b); }
  }
  /** whoever has pulled the hardest this time round */
  next(W) { let b = null; for (const q of W.worms) if (q !== this.it && q.state === 'ride' && (!b || q.peel > b.peel)) b = q; return b; }
  star() { return this.it; }
  /** the nearest rider in front of you, for whoever is It */
  meal(W, w) { let t = null, bs = 1e9; for (const o of W.worms) if (o !== w && o.state === 'ride' && o.grace < .5) { const dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz) || 1, s = d * (1.6 - (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)) / d); if (s < bs) { bs = s; t = { id: o.id, up: o.r * 2 + 4, name: o.name, sub: `${Math.round(d)} m` }; } } return t; }
  place(W, w) { W.place(w); return { x: w.x, z: w.z, yaw: w.yaw, mass: 26 }; }
  /** is it coming for this one? 0 no, 1 the mouth is open and you are in front of it */
  threat(w) { const it = this.it; if (!it || it === w || it.state !== 'ride') return 0; const dx = w.x - it.x, dz = w.z - it.z, d = Math.hypot(dx, dz) || 1, c = (dx * Math.sin(it.yaw) + dz * Math.cos(it.yaw)) / d; return c < .55 ? 0 : clamp(1.25 - d / 170, 0, 1) * clamp((c - .55) * 3, 0, 1); }
  dread(W, me) { const it = this.it; if (!it || it === me || W.ended) return 0; return Math.max(this.threat(me), .4 * clamp(1 - Math.hypot(it.x - me.x, it.z - me.z) / 220, 0, 1)); }
  goal(W, w, b) {
    const it = this.it; if (!it || it.state !== 'ride') return null; const sx = Math.sin(w.yaw), sz = Math.cos(w.yaw);
    if (w === it) { let t = null, bs = 1e9; for (const o of W.worms) { if (o === w || o.state !== 'ride' || o.grace > .5) continue; const dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz) || 1, c = (dx * sx + dz * sz) / d, s = d * (1.7 - c) - (b.prey === o.id ? 40 : 0); if (s < bs) { bs = s; t = o; } } if (!t) return null; b.prey = t.id; const d = Math.hypot(t.x - w.x, t.z - w.z), q = Math.min(1.5, d / 70); b.hunt = true; b.far = d; return [t.x + Math.sin(t.yaw) * t.speed * q, t.z + Math.cos(t.yaw) * t.speed * q]; }
    const f = this.threat(w); if (f > .25) { const rx = Math.cos(it.yaw), rz = -Math.sin(it.yaw), side = (w.x - it.x) * rx + (w.z - it.z) * rz > 0 ? 1 : -1; b.hunt = true; b.flee = f; return [w.x + rx * side * 70 - Math.sin(it.yaw) * 45, w.z + rz * side * 70 - Math.cos(it.yaw) * 45]; } b.flee = 0;
    let k = -1, bd = 1e9; const n = it.segs; for (let i = Math.round(n * .24); i < n * .85; i += 5) { const q = Math.hypot(it.px[i] - w.x, it.pz[i] - w.z); if (q < bd) { bd = q; k = i; } } if (k < 0 || bd > 260 + 320 * b.nerve) return null;
    const i = Math.max(Math.round(n * .2), k - 24), tx = it.px[i - 2] - it.px[i + 2], tz = it.pz[i - 2] - it.pz[i + 2], l = Math.hypot(tx, tz) || 1, side = (w.x - it.px[k]) * -tz + (w.z - it.pz[k]) * tx > 0 ? 1 : -1, o = it.r + w.r + 3.5; b.hunt = true; return [it.px[i] - tz / l * side * o, it.pz[i] + tx / l * side * o];
  }
  drive(W, w, b) { const it = this.it; if (w === it) { b.use = w.item === 'burrow' && !w.rolling && (this.hold < 55 && this.on > 0 && W.random() < .25 || b.far > 90 && b.far < 170 && W.random() < .02); b.boost = w.energy > 14 && b.far < 200; } else if (b.flee > .2) b.boost = w.energy > 4; }
  hud(W, me) {
    const it = this.it, T = [...W.worms].sort(this.sort), p = T.indexOf(me) + 1, mine = it === me, sec = w => `${Math.floor(w.kept)} s`, d = Math.hypot(it.x - me.x, it.z - me.z), f = this.threat(me), by = mine ? W.worms.filter(q => q.peeling).sort((a, b) => b.peel - a.peel)[0] : null, best = W.worms.reduce((a, q) => q !== it && q.peel > (a?.peel || 0) ? q : a, null), at = T.indexOf(me);
    return { line: mine ? 'You are It' : `${it.name} is It`, clock: `${sec(me)} of ${this.need}`, rows: (at > 5 ? [...T.slice(0, 5), me] : T.slice(0, 6)).map(w => ({ n: T.indexOf(w) + 1, name: w.name, me: w === me, hot: w === it, val: sec(w) })),
      bar: W.ended ? null : { k: this.hold / 100, hot: this.hold < 35, text: mine ? by ? `${by.name} is pulling you off` : 'Your hold' : me.peeling ? !best || best === me ? 'It is coming loose. Stay close' : `${best.name} has pulled more than you` : this.calm ? `${it.name} is still growing` : `${it.name}'s hold` },
      alert: !mine && f > .45 ? { text: 'Behind you', small: 'It cannot turn like you can', c: '#ff5b2e' } : null, mark: W.ended ? null : mine ? this.meal(W, me) : it.state === 'ride' ? { id: it.id, up: it.r + 9, name: 'It', sub: `${Math.round(d)} m` } : null };
  }
  result(W, me) {
    const T = [...W.worms].sort(this.sort), p = T.indexOf(me) + 1, won = W.ended?.id === me.id, h = Math.floor(me.kept);
    return { won, place: p, title: won ? 'It is yours' : `${p}${ord(p)} place`, text: h ? `You were It for ${some(h, 'second')} and ate ${me.fed || 'nobody'}. ${won ? 'Nobody could shift you.' : `${T[0].name} kept it.`}` : `You were never It. ${T[0].name} made up for that.`,
      rows: (p <= 8 ? T.slice(0, 8) : [...T.slice(0, 7), me]).map(w => [T.indexOf(w) + 1, w.name, `${Math.floor(w.kept)} s`, w.fed ? `ate ${w.fed}` : w.pulled >= 1 ? `pulled ${Math.round(w.pulled)}` : '', w === me]), best: ['it', h, 'more', v => some(v, 'second')] };
  }
}

export const MODES = {
  stragglers: { name: 'Stragglers', line: 'Last at every gate gets eaten', best: v => v === 1 ? 'Won it' : `Best: ${v}${ord(v)}`, riders: 12, hint: ['Do not be last', 'Every gate the leader takes, the last rider gets eaten.'], make: () => new Stragglers() },
  runnerup: { name: 'Runner-up', line: 'The sky takes the longest worm', best: v => `Best: ${v} m`, riders: 10, hint: ['Be second', 'Every 20 seconds the ring takes the longest worm. Everyone else banks what they carry.'], make: () => new RunnerUp() },
  it: { name: 'It', line: 'One of you is It. Take it off them.', best: v => `Best: ${v} s`, riders: 10, hint: ['You are It', 'Eat them. They will ride along your side and pull you off.', ['Take it off them', 'Ride close along its side to pull the rider off. Keep away from the mouth.']], make: () => new It() },
};
