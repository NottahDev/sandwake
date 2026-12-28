// Ways to lose that are not a race. Each mode is a set of rules for World: world.js lists the hooks, this file is the rules.
// No DOM and no drawing in here either. A mode says things by emitting `note`, and main.js decides where they go.
import { GATES, RIDE, ORB, POWER_KEYS } from './config.js';
import { aim, feet, roles } from './mouths.js';
export const ord = n => ['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, some = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`, WORDS = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
/** a rider nobody has named is called You, and you are, you were */
const said = (w, a, b) => `${w.name} ${w.name === 'You' ? b : a}`, whom = w => w.name === 'You' ? 'you' : w.name;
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

// ---------- Gobstopper: one orb, too big to swallow and too good to put down. Hit it with your head and it is yours ----------
const HILLS = new WeakMap();
/** where to put it: the highest place that everybody waiting D metres away can see over the dunes */
function hill(T, D) {
  if (HILLS.has(T)) return HILLS.get(T); let best = null, bs = -1e9;
  for (let z = -320; z <= 320; z += 40) for (let x = -320; x <= 320; x += 40) { let see = 0, sum = 0; const top = T.height(x, z) + ORB.r + 2; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, X = x + Math.cos(a) * D, Z = z + Math.sin(a) * D, g = T.height(X, Z), eye = g + 6; sum += g; see++; for (let k = .06; k < .96; k += .04) if (T.height(X + (x - X) * k, Z + (z - Z) * k) > eye + (top - eye) * k) { see--; break; } } const s = see * 1.7 + top - sum / 12; if (s > bs) { bs = s; best = [x, z]; } }
  HILLS.set(T, best); return best;
}
class Gobstopper {
  constructor(n = MODES.orb.riders) {
    this.n = n; this.id = 'orb'; this.safe = this.count = this.respawns = true; this.strap = false; /* nothing to hold on for */ this.spin = .05; /* and nothing for the relic wheel to choose from */ this.wait = 3; this.salt = 620; this.R = 340; this.D = 130; this.need = ORB.need; this.sort = (a, b) => b.kept - a.kept || a.id - b.id;
    this.odds = Object.fromEntries(POWER_KEYS.map(k => [k, k === 'gale' ? [1, 1, 1] : [0, 0, 0]])); // relics hold one thing, a burst of speed. The orb is enough to think about
    this.orb = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: ORB.r, id: -1, last: -1, t: 0, pin: true, bot: 0 }; // id: whose mouth it is in, or nobody's. last: who had it before. t: seconds since that changed. pin: nobody has touched it yet. bot: 1 when it is a rival's mouth. won: seconds since the round was
  }
  /** where rider i of n starts: a ring, everybody looking at it */
  start(i, n) { const a = i / n * 6.283 + .3, [x, z] = this.at; return { x: x + Math.cos(a) * this.D, z: z + Math.sin(a) * this.D, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; }
  /** a small round desert with a hill in the middle, and stones to run into anywhere but on the way there */
  map(W) {
    const r = W.random, [X, Z] = this.at = hill(W.terrain, this.D); Object.assign(W.wall, { x: X, z: Z, r: this.R }); const off = (x, z) => Math.hypot(x - X, z - Z), clear = (x, z, s) => { if (off(x, z) < s + 42) return false; for (let i = 0; i < this.n; i++) { const a = i / this.n * 6.283 + .3, u = (x - X) * Math.cos(a) + (z - Z) * Math.sin(a), v = Math.abs((z - Z) * Math.cos(a) - (x - X) * Math.sin(a)); if (u > 0 && u < this.D + 90 && v < s + 18) return false; } return true; };
    W.rocks = W.rocks.filter(q => q.kind !== 'pylon' && off(q.x, q.z) < this.R - 30 && clear(q.x, q.z, q.s)); for (let g = 0; W.rocks.length < 17 && g < 3000; g++) { const a = r() * 6.283, d = Math.sqrt(r()) * (this.R - 40), x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d, big = r() < .35, s = big ? 16 + 6 * r() : 7 + 6 * r(); if (!clear(x, z, s) || W.rocks.some(q => Math.hypot(q.x - x, q.z - z) < q.s + s + 48)) continue; W.rocks.push({ x, z, s, kind: r() * 2 | 0, yaw: r() * 6.283, y: W.terrain.height(x, z) - s * .1 }); }
  }
  sow(W, r) { const a = r() * 6.283, d = Math.sqrt(r()) * (this.R - 30); return [this.at[0] + Math.cos(a) * d, this.at[1] + Math.sin(a) * d]; }
  setup(W) {
    const n = W.worms.length, P = W.worms.filter(w => !w.bot), B = W.worms.filter(w => w.bot), ring = []; P.forEach((w, i) => { ring[Math.round(i * n / P.length)] = w; }); for (let i = 0; i < n; i++) ring[i] = ring[i] || B.shift(); deal(W, .5, 1); // two people start opposite each other, with it in between
    ring.forEach((w, i) => { const q = this.start(i, n); w.spawn(W, q.x, q.z, q.yaw, ORB.mass); w.speed = 0; w.kept = w.run = w.long = w.took = w.without = 0; w.mouthful = w.told = false; });
    const o = this.orb; [o.x, o.z] = this.at; o.y = W.terrain.height(o.x, o.z) + o.r * .86; W.powers = Array.from({ length: 6 }, (_, i) => { const a = (i + .5) / 6 * 6.283 + .3; return W.pad(o.x + Math.cos(a) * 205, o.z + Math.sin(a) * 205); });
  }
  place(W, w) { const q = this.start(w.id, W.worms.length); return { ...q, mass: ORB.mass }; }
  /** metres of air between a head and the orb, less a little kindness */
  gap(w) { const o = this.orb, h = w.r * .8; return Math.hypot(w.x - Math.sin(w.yaw) * h - o.x, w.z - Math.cos(w.yaw) * h - o.z, (w.y - o.y) * .6) - o.r - w.r * 1.1 - ORB.kind[w.bot ? 1 : 0]; }
  /** who may bite: not whoever has it, nobody at all for a moment after it changes mouths, and whoever just lost it not for a moment longer */
  may(w) { const o = this.orb; return w.id !== o.id && w.state === 'ride' && !(o.id >= 0 && o.t < ORB.calm[o.bot]) && !(w.id === o.last && o.t < ORB.shut); }
  step(W, dt) {
    if (W.phase === 'count') return; const o = this.orb; o.t += dt; if (W.ended) { const a = o.won || 0, b = o.won = a + dt, [snap, down] = ORB.gulp; if (a < snap && b >= snap) W.emit('note', { sound: ['gulp', 1] }); if (a < down && b >= down) { W.emit('note', { id: W.ended.id, big: 'Good worm' }); W.emit('note', { sound: ['purr', .9] }); } } if ((this.call = (this.call || 0) - dt) <= 0) { this.call = .4; for (const w of W.worms) if (w.bot && w.bot.nerve === undefined) { w.bot.nerve = W.random(); w.bot.rage = 0; } roles(W, o, ORB.after); } let c = W.worms[o.id];
    if (c && !W.ended) { const hit = W.events.some(e => e.id === c.id && (e.type === 'break' || e.type === 'hit')); if (hit || c.storm > .25) { this.drop(W, c, !hit); c = null; } }
    if (c) this.hold(W, c); else if (!o.pin) this.roll(W, dt);
    if (!W.ended) { let b = null, bd = 0; for (const w of W.worms) if (this.may(w)) { const d = this.gap(w); if (d < bd) { bd = d; b = w; } } if (b) { this.take(W, b); c = b; } }
    this.pace(W); for (const w of W.worms) { w.mass = ORB.mass; w.without = w === c ? 0 : w.without + dt; } /* salt is surge here, and nothing else */ if (!c || W.ended) return;
    c.energy = this.fuel = Math.min(this.fuel, c.energy); c.kept += dt; c.run += dt; c.long = Math.max(c.long, c.run);
    const left = this.need - c.kept; if (left <= 0) { W.ended = { hold: 4.5, id: c.id }; W.emit('note', { id: c.id, slow: 1.4 }); for (const q of W.worms) if (!q.bot && q !== c) W.emit('note', { id: q.id, toast: `${said(c, 'keeps', 'keep')} it`, small: q.took ? `You had it for ${some(Math.max(1, Math.floor(q.kept)), 'second')}` : 'You never got a tooth in it', ms: 4200 }); return; }
    if (left < 5 && Math.ceil(left) !== this.said) { this.said = Math.ceil(left); W.emit('note', { big: this.said, sound: ['count', 1] }); }
  }
  /** how fast everybody goes: a kick for a new mouth, slower and slower with it full, dizzy for a moment when it has been knocked out of you. And whoever is losing gets hungrier the longer they go without */
  pace(W) {
    const o = this.orb, mix = (a, b, k) => a + (b - a) * clamp(k, 0, 1); let top = 0; for (const w of W.worms) top = Math.max(top, w.kept); for (const w of W.worms) { const i = w.bot ? 1 : 0; let k = 1;
      if (W.ended) k = 1; else if (w.id === o.id) k = o.t < ORB.calm[i] ? ORB.kick[i] : mix(ORB.slow[i], ORB.heavy[i], o.t / ORB.tire); else if (w.id === o.last && o.t < ORB.daze) k = ORB.dizzy; else k = 1 + ORB.hungry[i] * clamp((w.without - 5) / (ORB.starve - 5), 0, 1) * clamp((top - w.kept) / ORB.behind, 0, 1); w.pace = k * (i ? ORB.rival : 1); }
  }
  hold(W, w) { const o = this.orb, d = ORB.held(w.r), c = Math.cos(w.pitch) * d; o.x = w.x + Math.sin(w.yaw) * c; o.z = w.z + Math.cos(w.yaw) * c; o.y = Math.max(w.y + w.r * .4 + Math.sin(w.pitch) * d, W.terrain.height(o.x, o.z) + o.r * .7); o.vx = Math.sin(w.yaw) * w.speed; o.vz = Math.cos(w.yaw) * w.speed; o.vy = 0; }
  /** loose: it bounces, rolls downhill, and comes back off the storm */
  roll(W, dt) {
    const o = this.orb, T = W.terrain, O = W.wall, down = o.y - T.height(o.x, o.z) < o.r * .95;
    if (o.t > .8) { let b = null, bd = 60; for (const w of W.worms) if (this.may(w)) { const d = Math.hypot(w.x - o.x, w.z - o.z); if (d < bd) { bd = d; b = w; } } if (b) { const k = ORB.lean * (1 + Math.max(0, o.t - 2)) * dt * (1.2 - bd / 60) / (bd || 1); o.vx += (b.x + Math.sin(b.yaw) * 6 - o.x) * k; o.vz += (b.z + Math.cos(b.yaw) * 6 - o.z) * k; } } // nobody has it: it leans towards the nearest mouth, the way salt does, and harder after two seconds. Without this, three rivals can ride round it for a minute
    if (down) { const sx = (T.height(o.x + 3, o.z) - T.height(o.x - 3, o.z)) / 6, sz = (T.height(o.x, o.z + 3) - T.height(o.x, o.z - 3)) / 6, k = Math.exp(-dt * .7); o.vx = (o.vx - sx * 16 * dt) * k; o.vz = (o.vz - sz * 16 * dt) * k; }
    o.vy -= RIDE.gravity * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const g = T.height(o.x, o.z) + o.r * .86; if (o.y < g) { o.y = g; o.vy = o.vy < -4 ? o.vy * -.45 : 0; }
    const x = o.x - O.x, z = o.z - O.z, d = Math.hypot(x, z), out = (o.vx * x + o.vz * z) / (d || 1); if (d > O.r - 25 && out > 0) { o.vx -= 1.7 * out * x / d; o.vz -= 1.7 * out * z / d; }
  }
  take(W, w) {
    const o = this.orb, from = o.id, old = W.worms[from]; if (old) { old.mouthful = false; old.bumpT = Math.max(old.bumpT, .8); } Object.assign(o, { id: w.id, last: from, t: 0, pin: false, bot: w.bot ? 1 : 0 }); w.mouthful = true; w.took++; w.run = 0; w.bumpT = Math.max(w.bumpT, .8); w.energy = this.fuel = Math.max(w.energy, ORB.wind); this.said = 0;
    W.emit('take', { id: w.id, from, x: o.x, y: o.y, z: o.z }); W.emit('note', { id: w.id, big: 'Keep it', slow: .3 }); if (old) { W.emit('note', { id: from, big: 'Take it back' }); W.emit('note', { feed: `${w.name} took it off ${whom(old)}` }); }
    for (const q of W.worms) if (!q.bot && q !== w && !q.told) { q.told = true; W.emit('note', { id: q.id, toast: `${said(w, 'has', 'have')} it`, small: 'Hit the orb with your head', ms: 3600 }); }
  }
  /** knocked out of you by a stone, or by the storm, which throws it back in */
  drop(W, w, storm) { const o = this.orb, a = storm ? Math.atan2(W.wall.x - w.x, W.wall.z - w.z) : w.yaw; w.mouthful = false; Object.assign(o, { id: -1, last: w.id, t: 0, vx: Math.sin(a) * ORB.spit, vz: Math.cos(a) * ORB.spit, vy: 10 }); W.emit('drop', { id: w.id, x: o.x, y: o.y, z: o.z }); W.emit('note', { id: w.id, toast: 'You dropped it', small: storm ? 'The storm took it off you.' : 'Mind the stones.' }); }
  star(W) { return W.worms[this.orb.id] || W.worms[0]; }
  // ---------- in a room. The host does the counting and says so fifteen times a second; in between, a guest only keeps the orb where it belongs
  pack(W) { const o = this.orb, r = v => Math.round(v * 20); return [o.id, o.last, r(Math.min(o.t, 90)), o.pin ? 1 : 0, W.ended ? W.ended.id : -1, r(o.x), r(o.y), r(o.z), r(o.vx), r(o.vy), r(o.vz), ...W.worms.flatMap(w => [r(w.kept), w.took, r(w.long), Math.min(99, Math.round(w.without))])]; }
  unpack(W, d, lag) {
    const o = this.orb, [id, last, t, pin, won, ...n] = d; o.id = id; o.last = last; o.t = t / 20 + lag; o.pin = !!pin; W.ended = won < 0 ? null : W.ended || { hold: 4.5, id: won }; if (id < 0) { [o.x, o.y, o.z, o.vx, o.vy, o.vz] = n.slice(0, 6).map(v => v / 20); if (!pin) { o.x += o.vx * lag; o.z += o.vz * lag; } }
    W.worms.forEach((w, i) => { const [k, took, long, without] = n.slice(6 + i * 4, 10 + i * 4); w.kept = k / 20; w.took = took; w.long = long / 20; w.without = without; w.mouthful = i === id; }); if (id >= 0) o.bot = W.worms[id].bot ? 1 : 0;
  }
  mirror(W, dt) { if (W.phase === 'count') return; const o = this.orb, c = W.worms[o.id]; o.t += dt; if (W.ended) o.won = (o.won || 0) + dt; if (c) this.hold(W, c); else if (!o.pin) this.roll(W, dt); this.pace(W); }
  /** the nearest head that could have it off you */
  after(W, w) { let b = null, bd = 1e9; for (const q of W.worms) if (q !== w && q.state === 'ride') { const d = Math.hypot(q.x - this.orb.x, q.z - this.orb.z); if (d < bd) { bd = d; b = q; } } return [b, bd]; }
  dread(W, me) { return W.ended || this.orb.id !== me.id ? 0 : .85 * clamp(1.15 - this.after(W, me)[1] / 75, 0, 1); }
  /** what a rival does about it is in mouths.js: carry it and dodge, chase it, or cut it off in front */
  goal(W, w, b) { return aim(W, w, b, this.orb); }
  drive(W, w, b) { feet(W, w, b, this.orb); }
  hud(W, me) {
    const o = this.orb, c = W.worms[o.id], mine = c === me, T = [...W.worms].sort(this.sort), p = T.indexOf(me) + 1, sec = w => Math.floor(w.kept), left = c ? Math.ceil(this.need - c.kept) : 0, d = Math.round(Math.hypot(o.x - me.x, o.z - me.z));
    return { strap: false, len: false, over: !!W.ended, big: sec(me), sup: `/${this.need}`, tone: mine ? 'good' : '', line: W.ended ? mine ? 'It is yours' : `${c.name} has it for good` : mine ? 'Keep it' : 'Take it', clock: `${p}${ord(p)} of ${T.length}`, rows: T.map((w, i) => ({ n: i + 1, name: w.name, me: w === me, has: w === c, val: `${sec(w)} s` })),
      bar: W.ended || !c ? null : { k: c.kept / this.need, hot: left <= 8, text: mine ? `${some(left, 'more second')}` : `${c.name} needs ${some(left, 'more second')}` },
      mark: W.ended || mine ? null : { ...(c ? { id: c.id, up: o.r * 2 + 4 } : { x: o.x, y: o.y + o.r + 1, z: o.z }), over: true, name: 'Take it', sub: c ? `${c.name}, ${d} m` : `${d} m` } };
  }
  result(W, me) {
    const T = [...W.worms].sort(this.sort), p = T.indexOf(me) + 1, won = W.ended?.id === me.id, h = Math.floor(me.kept), top = Math.floor(me.long);
    return { won, place: p, title: won ? 'Good worm' : `${p}${ord(p)} place`, text: me.took ? `You had it in your mouth for ${some(h, 'second')}, ${some(top, 'second')} in one go. You bit it ${me.took === 1 ? 'once' : me.took === 2 ? 'twice' : `${me.took} times`}.` : `You never got your mouth round it. ${T[0].name} did.`,
      rows: T.map((w, i) => [i + 1, w.name, `${Math.floor(w.kept)} s`, w.took ? `${some(w.took, 'bite')}` : 'no bites', w === me]), best: top && ['orb', top, 'more', v => some(v, 'second')] };
  }
}

export const MODES = {
  stragglers: { name: 'Stragglers', line: 'Last at every gate gets eaten', best: v => v === 1 ? 'Won it' : `Best: ${v}${ord(v)}`, riders: 12, hint: ['Do not be last', 'Every gate the leader takes, the last rider gets eaten.'], make: () => new Stragglers() },
  runnerup: { name: 'Runner-up', line: 'The sky takes the longest worm', best: v => `Best: ${v} m`, riders: 10, hint: ['Be second', 'Every 20 seconds the ring takes the longest worm. Everyone else banks what they carry.'], make: () => new RunnerUp() },
  orb: { name: 'Gobstopper', line: 'One orb. Keep it in your mouth.', best: v => `Longest: ${v} s`, riders: 6, room: 8, hint: ['Bite the orb', 'Thirty seconds in your mouth and you win'], make: n => new Gobstopper(n) },
};
