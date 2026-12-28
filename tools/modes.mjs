// Plays the new modes over and over with nobody watching: how long they last, who wins and how, whether a clever coward
// beats an honest rider, whether anything gets stuck, and how often something happens to you.
//   node tools/modes.mjs                 every mode, a few matches of the questions that matter (npm test runs this)
//   node tools/modes.mjs it --n 16       one mode, every question, 16 matches of each. Slow: several minutes
import { MODES } from '../src/sim/modes.js'; import { World, T, PEOPLE, SKIP, WATCH, seat, people, brain, shy, Beats, Watch, words, finger, pct, mean, sum, table, arg } from './lib.mjs';
const FULL = process.argv.includes('--n'), N = +arg('n', 6), ONLY = process.argv[2] && MODES[process.argv[2]] ? [process.argv[2]] : Object.keys(MODES), QUIET = !!arg('quiet', false); let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; }, soft = (c, m) => console.log(c ? 'ok  ' : 'look', m), f1 = x => Number.isFinite(x) ? x.toFixed(1) : '-', pc = x => `${Math.round(x * 100)}%`;

/** one whole match. `who` is a list of people for the first seats; everyone else is a rival */
export function match(id, n, who = [], { cap = 420, each } = {}) {
  const m = MODES[id], rules = m.make(), W = new World({ mode: id, rules, bots: m.riders - who.length, players: who.map((p, i) => ({ name: i ? `Friend ${i}` : 'You', livery: i })), terrain: T, match: n }); who.forEach((p, i) => seat(W, W.worms[i], p));
  const w8 = new Watch(W), beats = W.worms.map(w => new Beats(W, w)), say = new Set(), tally = {}, how = {}, R = { id, n, W, rules, say, w8, tally, how, beats, was: new Map(), extra: {} }; let sec = 0; const err = (k, f) => { try { return f(); } catch (e) { say.add(`${k} threw: ${String(e.stack).split('\n').slice(0, 2).join(' ')}`); } };
  const step = () => { people(W); W.step(); w8.see(); for (const b of beats) b.see(W); for (const e of W.events) { tally[e.type] = (tally[e.type] || 0) + 1; if (e.type === 'death') how[e.how] = (how[e.how] || 0) + 1; words({ ...e }, `event ${e.type}`, say); } each?.(W, R); W.events.length = 0; };
  while (!W.ended && W.time < cap) { step(); if (W.time - sec >= 1) { sec = W.time; for (const w of who.length ? W.worms.slice(0, who.length) : W.worms) words(err('hud', () => rules.hud?.(W, w)), 'hud', say); } }
  R.ended = !!W.ended; R.t = W.time - (W.runT || 0); R.f = finger(W); R.win = W.ended?.id ?? -1; R.res = (who.length ? W.worms.slice(0, who.length) : W.worms).map(w => err('result', () => rules.result?.(W, w))); R.res.forEach(r => words(r, 'result', say)); const hold = (W.ended?.hold || 0) + .5; for (let i = 0; i < hold * 60; i++) step();
  R.place = W.worms.map(w => w.place); for (const b of beats) b.end(W); return R;
}
const run = (id, n, who, o) => Array.from({ length: n }, (_, i) => match(id, i + 1, who?.(i), { each: TRUTH[id], ...o }));
// the promise each mode makes, checked on every match: whoever it says it takes is who it takes
const lap = (W, w) => { const G = W.track.gates, n = G.length, g = G[w.gate], q = G[(w.gate + n - 1) % n]; return w.lap * n + (w.gate + n - 1) % n + Math.max(0, 1 - Math.hypot(w.x - g.x, w.z - g.z) / Math.hypot(g.x - q.x, g.z - q.z)); };
const TRUTH = {
  stragglers: (W, R) => { for (const e of W.events) if (e.type === 'out') { const w = W.worms[e.id], fell = W.events.some(q => q.type === 'death' && q.id === w.id && q.how !== 'eaten'), x = R.was.get(w.id) === 'ride' && !fell ? lap(W, w) : -1; for (const o of W.worms) if (o !== w && !o.out && o.state === 'ride' && lap(W, o) < x - .02) R.say.add(`match ${R.n}, gate ${e.gate}: ${w.name} was eaten but ${o.name} was further back (${lap(W, o).toFixed(2)} against ${x.toFixed(2)} gates)`); } R.was = new Map(W.worms.map(w => [w.id, w.state])); },
};

// what each mode should feel like, in numbers. Lengths in seconds; `quiet` is the longest a rider should wait for something to happen
const WANT = { stragglers: { len: [60, 135], quiet: 16 }, runnerup: { len: [150, 205], quiet: 16 }, runner: { len: [150, 205], quiet: 16 }, it: { len: [60, 330], quiet: 18 } };
const COWARD = { stragglers: () => ({ kind: 'coward: never surges', brain: brain(.7, { rage: 0, greed: 0 }), tame: (W, w) => { w.input.boost = false; } }), runnerup: () => ({ kind: 'coward: hides from all', brain: brain(.7, { rage: 0, greed: 0 }), goal: (W, w) => shy(W, w) }), it: () => ({ kind: 'coward: runs from it', brain: brain(.7, { rage: 0 }), goal: (W, w) => shy(W, w, 200) }) }; COWARD.runner = COWARD.runnerup;
/** other ways somebody might try to beat the rules */
const TRICKS = {
  runnerup: { greedy: () => ({ kind: 'greedy: never lets go', brain: brain(.9, { rage: 0, greed: 1 }) }), stay: () => ({ kind: 'sits at 120 m', brain: brain(.9, { rage: 0, greed: .6 }), tame: (W, w) => { if (w.len > 120) w.auto.greed = .05; } }), wait: () => ({ kind: 'waits for the last strike', brain: brain(.9, { rage: 0, greed: .3 }), goal: (W, w) => W.rules.round < 6 ? shy(W, w) : null }) },
};

for (const id of ONLY) {
  const m = MODES[id], want = WANT[id] || { len: [40, 400], quiet: 20 }, t0 = performance.now(); console.log(`\n${m.name}: ${m.line}`); const A = run(id, N), all = m.riders;
  const len = A.map(r => r.t), ends = A.filter(r => r.ended).length; ok(ends === N, `every match ends by itself (${ends} of ${N})`); ok(pct(len, 0) >= want.len[0] && pct(len, .999) <= want.len[1], `length ${f1(pct(len, 0))} to ${f1(pct(len, .999))} s, half under ${f1(pct(len, .5))} (wanted ${want.len.join(' to ')})`);
  const say = new Set(), stuck = new Map(); for (const r of A) { for (const s of r.say) say.add(s); for (const [k, v] of r.w8.bad) if (!stuck.has(k)) stuck.set(k, `match ${r.n}, ${v}`); }
  const how = {}; for (const r of A) for (const k in r.how) how[k] = (how[k] || 0) + r.how[k] / N; console.log('     falls per match:', Object.entries(how).map(([k, v]) => `${k} ${f1(v)}`).join(', '), '| relics', f1(mean(A.map(r => r.tally.use || 0))));
  // seats: does where you start decide where you finish?
  const seatPlace = Array.from({ length: all }, (_, s) => mean(A.map(r => r.place[s]))), wins = Array.from({ length: all }, (_, s) => A.filter(r => r.win === s).length); if (!QUIET) console.log('     average place by seat:', seatPlace.map(f1).join(' '), '| wins', wins.join(' ')); const half = [mean(seatPlace.slice(0, all / 2)), mean(seatPlace.slice(all / 2))], se = Math.sqrt((all * all - 1) / 12 * 4 / (all * N)); ok(Math.abs(half[0] - half[1]) < Math.max(1.6, se * 3.3), `front seats finish ${f1(half[0])} on average, back seats ${f1(half[1])}`);
  // skill: it should help, and it should not be everything
  const rows = A.flatMap(r => r.W.worms.filter(w => w.bot && w.bot.skill).map(w => [w.bot.skill, r.place[w.id], r.win === w.id])).sort((a, b) => a[0] - b[0]), third = rows.length / 3 | 0, lo = rows.slice(0, third), hi = rows.slice(-third); soft(mean(hi.map(r => r[1])) < mean(lo.map(r => r[1])) + .2, `quick bots do no worse: best third finish ${f1(mean(hi.map(r => r[1])))} and take ${pc(sum(hi.map(r => +r[2])) / N)} of wins, worst third ${f1(mean(lo.map(r => r[1])))} and ${pc(sum(lo.map(r => +r[2])) / N)}`);
  // people
  const cast = [['idle', PEOPLE.idle], ...(FULL ? [['circle', PEOPLE.circle], ['mash', PEOPLE.mash], ['s4', i => PEOPLE.bot(.4, i)]] : []), ['s7', i => PEOPLE.bot(.7, i)], ...(FULL ? [['s7w', i => ({ ...PEOPLE.bot(.7, i), kind: 'skill 0.7, watches every fall', watch: WATCH })], ['s10', i => PEOPLE.bot(1, i)]] : []), ['coward', COWARD[id] || COWARD.it], ...Object.entries(FULL ? TRICKS[id] || {} : {})], out = {}, tab = [['you are', 'wins', 'avg place', 'falls', 'beats/min', 'quiet s', 'worst']];
  for (const [k, who] of cast) { const B = run(id, k === 's7' ? N : Math.ceil(N * (FULL ? 1 : .5)), i => [who(i)]); for (const r of B) { for (const s of r.say) say.add(s); for (const [q, v] of r.w8.bad) if (!stuck.has(q)) stuck.set(q, `match ${r.n} (${k}), ${v}`); } const q = B.map(r => r.beats[0].quiet); out[k] = { win: B.filter(r => r.win === 0).length / N, place: mean(B.map(r => r.place[0])), quiet: pct(q, .5), B }; tab.push([who().kind, pc(out[k].win), f1(out[k].place), f1(mean(B.map(r => r.W.worms[0].person.falls || 0))), f1(mean(B.map(r => r.beats[0].n / (r.beats[0].last / 60)))), f1(pct(q, .5)), f1(pct(q, 1))]); }
  table(tab); ok(!out.idle.win && !out.circle?.win, 'nobody wins without riding'); if (FULL) ok(out.mash.win <= .1, `mashing keys does not win (${pc(out.mash.win)})`); soft(out.s7.win > 0 || N < 12, `a decent rider can win (${pc(out.s7.win)}, a fair share is ${pc(1 / all)})`); ok(out.coward.win <= Math.max(FULL ? .12 : .34, out.s7.win * 1.25), `hiding does not pay (${pc(out.coward.win)} against ${pc(out.s7.win)} for riding)`); ok(out.s7.quiet <= want.quiet, `something happens to you at least every ${f1(out.s7.quiet)} s in a typical match`);
  ok(!stuck.size, 'nobody gets stuck, lost or broken'); for (const v of [...stuck.values()].slice(0, 6)) console.log('      ', v); ok(!say.size, 'every word on the screen is a word'); for (const v of [...say].slice(0, 6)) console.log('      ', v);
  const a = match(id, 77, [PEOPLE.bot(.7)]), b = match(id, 77, [PEOPLE.bot(.7)]); ok(a.f === b.f, `the same match twice is the same match (${a.f})`); console.log(`     ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
console.log(bad ? `\n${bad} mode check(s) FAILED` : '\nmodes: all good'); process.exit(bad ? 1 : 0);
