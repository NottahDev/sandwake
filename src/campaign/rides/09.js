// 9. Ribs. Four kilometres, three dead ones, and the live one behind you. It eats from the tail up: your length is your lead.
import { IT } from '../../sim/titan.js';
import { Trail, saltLine, ribs, stone, clearStones, follow, clamp, mix, ease, gap, wrap, RING } from '../kit.js';
const P = [[483, 561], [406, 64], [461, -124], [546, -461], [381, -617], [-45, -564], [-215, -565], [-368, -500], [-510, -190], [-693, -19], [-734, 260], [-552, 519], [-231, 545], [87, 783]];
const PATH = new Trail(P), END = PATH.length - 230, CAGES = [[560, 26, 17], [1640, 28, 18], [2960, 34, 20]], SLOTS = [[1060, 1520], [2230, 2820]];
const HERE = [16, -368]; // where it lets you see: flat, sunlit, the planet straight ahead
const massOf = len => Math.pow(Math.max(1, (len - 44) / 3.3), 1 / .72), U = [Math.sin(RING), Math.cos(RING)];

export default {
  id: 'ribs', title: 'Ribs', done: 'There is a saddle on it', dark: true, at: [-510, -190], objective: 'Get out the other side', ring: .22,
  before: ['The map ends where the last one died. Go in one side. Come out the other.', 'Do not stop. It has been behind you since the first day.'],
  after: ['There is nobody in it.', '\u201cIt was never looking for you,\u201d says Harrow. \u201cThat is my coat.\u201d'],
  fail: ['Eaten', 'It was faster.'], strap: false, salt: 420, odds: {}, shot: { turn: 2.7, dist: 12, up: 2.4 },
  start: [...(p => [p.x, p.z, p.yaw])(PATH.at(190)), 130],
  cast: [{ name: 'It', look: IT, girth: 1.7, mass: 900, empty: true, wait: true }],

  map(W, S) { clearStones(W, PATH, 44, true); W.bones = W.bones.filter(b => PATH.near(b.x, b.z).off > 90); W.rocks = W.rocks.filter(q => { const dx = q.x - HERE[0], dz = q.z - HERE[1], al = dx * U[0] + dz * U[1], la = dx * U[1] - dz * U[0]; return al < -90 || al > 46 || Math.abs(la) > 430; }); S.cages = CAGES.map(([d, n, s]) => ribs(W, PATH, d, n, { s, pitch: .72 })); S.bones = S.cages.flatMap(c => c.stones); let i = 0;
    for (const [a, b] of SLOTS) for (let d = a; d < b; d += 36, i++) for (const k of [-1, 1]) { const w = 21 + 5 * Math.sin(d * .021 + k), p = PATH.side(d + (k > 0 ? 17 : 0), k * w), s = 10 + 6 * Math.abs(Math.sin(i * 2.3 + k)); if (W.rocks.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 12)) continue; stone(W, p.x, p.z, s, (i + (k > 0)) % 3 ? 0 : 1, i * 1.7 + k); } },
  setup(W, S) { const st = S.st; W.powers = []; saltLine(W, PATH, 206, END - 60, { step: 6.2, v: 1.6, wave: 5, len: 190 }); S.it = S.who('It'); st.d = 190; st.phase = 'run'; st.bites = 0; st.speed = 0; S.me.energy = 100; S.me.speed = 46; st.bone = 0; },

  step(W, S, dt) { const st = S.st, me = S.me, it = S.it; if (me.state !== 'ride') return; const n = PATH.near(me.x, me.z, st.d, 200); st.d = n.d; st.off = n.off; me.grip = me.full;
    if (st.phase === 'run') this.chase(W, S, dt);
    if (st.phase === 'open') { st.t += dt; const t = st.t; if (S.once('dark', t > 2.3)) W.emit('beat', { name: 'dark' }); if (S.once('there', t > 3.2)) this.lie(W, S); if (t > 3.2) { this.lift(W, S, 1 - ease(clamp((t - 5.8) / 4.2))); me.speed = 0; } if (S.once('rise', t > 5.7)) W.emit('beat', { name: 'rise' }); if (S.once('close', t > 11.2)) W.emit('beat', { name: 'saddle' }); if (t > 16.8) S.win('out'); } },
  chase(W, S, dt) { const st = S.st, me = S.me, it = S.it, T = W.terrain;
    if (S.once('warn', S.t > .5)) S.hint('Do not look back', '{hold}. The salt is the way through.', 3000);
    if (S.once('up', S.t > 2.7)) { const p = PATH.at(Math.max(0, st.d - me.len - 74)); S.enter(it, p.x, p.z, p.yaw, 900); it.grace = 99; it.hang = .45; it.speed = 54; it.cd = null; W.emit('surface', { id: it.id, x: p.x, y: T.height(p.x, p.z), z: p.z, r: 14, up: true }); W.emit('beat', { name: 'behind' }); it.follow = {}; }
    if (it.state !== 'ride') return; it.grace = 99; it.energy = 100;
    it.pilot = (W, w) => { follow(w, PATH, w.follow, 34); w.input.boost = false; };
    // it hangs back and it lunges. After a mouthful it needs a second. Leave the trail and it stops being polite
    const lead = st.d - (it.follow.d ?? 0), g = st.gap ?? 60; st.next = (st.next ?? 7) - dt; if (st.next <= 0) { st.next = 11 + 4 * W.random(); st.lunge = 3.1; W.emit('beat', { name: 'lunge' }); } st.lunge = Math.max(0, (st.lunge || 0) - dt); st.full = Math.max(0, (st.full || 0) - dt);
    const want = st.full ? 36 : clamp(me.speed + (g - 46) * .42, 45, g > 130 ? 78 : 60) - 1.6 * S.ease + (st.lunge ? 8 : 0) + (st.off > 46 ? 12 : 0); st.speed += (want - st.speed) * (1 - Math.exp(-dt * 2.4)); it.pace = st.speed / 42;
    // whatever is in its way, is not
    const fx = Math.sin(it.yaw), fz = Math.cos(it.yaw); for (const q of W.rocks) if (q.up > .6 && Math.abs(q.x - it.x) < 40 && Math.abs(q.z - it.z) < 40) { const dx = q.x - it.x - fx * 6, dz = q.z - it.z - fz * 6; if (Math.hypot(dx, dz) < 27) W.smash(q, it, fx, fz, 52); }
    // the tail
    const tail = Math.min(me.segs, 316), gapT = (me.px[tail] - it.x) * fx + (me.pz[tail] - it.z) * fz - it.r * .9, near = Math.hypot(me.px[tail] - it.x, me.pz[tail] - it.z); st.gap = gapT; st.cool = Math.max(0, (st.cool || 0) - dt);
    if (gapT < 0 && lead < me.len + 40 && !st.cool) { const cut = clamp(-gapT + 24, 22, 44), left = me.len - cut; st.bites++; st.cool = 1; st.full = 1.15; st.lunge = 0; W.emit('chomp', { x: me.px[tail], y: me.py[tail], z: me.pz[tail], n: st.bites, cut }); if (left < 66 || lead < 46) { W.kill(me, it, 'eaten', 'eaten'); return; } me.len = left; me.mass = massOf(left); me.energy = Math.min(100, me.energy + 26); }
    st.bone = S.bones.filter(q => q.hitBy === me.id).length;
    if (st.d > END) { st.phase = 'open'; st.t = 0; st.time = S.t; it.pilot = null; S.vanish(it); W.stalk = null; W.emit('beat', { name: 'silence' }); W.emit('breach_gone', {}); } },
  // it comes up across your path, side on, and slowly
  lie(W, S) { const it = S.it, me = S.me, T = W.terrain, cx = HERE[0], cz = HERE[1], yaw = RING - Math.PI / 2, back = it.girth * 8.2 * 3.15; me.spawn(W, HERE[0] - U[0] * 62, HERE[1] - U[1] * 62, RING, massOf(Math.max(90, Math.min(240, me.len)))); me.pace = 0; me.speed = 0; me.grace = 99; me.item = null; for (let i = 0; i < W.MAXM; i++) if (W.mv[i] && Math.hypot(W.mx[i] - cx, W.mz[i] - cz) < 130) W.mv[i] = 0; it.out = false; it.pilot = (W, w) => { w.input = { steer: 0, boost: false, use: false }; w.speed = 0; }; it.pace = 0; it.spawn(W, cx + Math.sin(yaw) * back, cz + Math.cos(yaw) * back, yaw, 900); it.r = it.girth * 8.2; it.speed = 0; it.grace = 99; it.swim = true; it.g0 = Array.from(it.px, (x, i) => { let s = 0; for (let k = -2; k <= 2; k++) s += T.height(it.px[clamp(i + k * 5, 0, 319)], it.pz[clamp(i + k * 5, 0, 319)]); return s / 5; }); W.emit('beat', { name: 'there' }); },
  lift(W, S, k) { const it = S.it, r = it.r, up = r * .36 - k * r * 2.9; for (let i = 0; i < it.px.length; i++) it.py[i] = it.g0[i] + up; it.y = it.g0[0] + up; it.vy = 0; it.swim = true; it.speed = 0; },
  event(W, S, e) { if (e.type === 'break' && e.id === S.me.id) { const q = W.rocks[e.i]; if (q.kind === 'rib') q.hitBy = S.me.id; } },
  fell(W, S, e) { return false; },
  auto(W, S, me) { const p = PATH.side((S.st.d || 0) + 46, 0); return [p.x, p.z]; },
  drive(W, S, w, b) { if (w === S.me) b.boost = w.energy > 6; },
  hud(W, S) { const st = S.st, left = Math.max(0, END - (st.d || 0)); if (st.phase !== 'run') return { big: '', line: '', clock: '' }; const g = st.gap === undefined ? 1 : clamp(st.gap / 120); return { big: (left / 1000).toFixed(1), sup: 'km', line: 'Get out the other side', clock: st.bites ? `Bitten ${st.bites === 1 ? 'once' : st.bites === 2 ? 'twice' : st.bites + ' times'}` : '', bar: S.it.state === 'ride' ? { k: g, text: st.gap > 0 ? `${Math.round(st.gap)} m behind your tail` : 'It has your tail', hot: g < .3 } : null }; },

  // ---------- how it looks and sounds ----------
  input(st, inp) { const q = st.S.st; if (q.phase === 'open') return { steer: q.t < 3.2 ? clamp(wrap(RING - st.S.me.yaw) * .8, -.4, .4) : 0, boost: false, use: false, look: false }; if (st.back) return { ...inp, look: true }; return inp; },
  see(st, e) { const v = st.x.view, s = st.snd; if (e.type === 'chomp') { v.burst(e.x, e.y + 2, e.z, 34, 20, 5, 1.1, 3); v.shake = Math.max(v.shake, 1.25); s.gulp(); st.x.audio.crumble(.7); st.x.audio.alarm(); st.bite = 1; return true; } if (e.type === 'break' && e.id === st.S.it.id) { const d = v.near(e.x, e.z); if (d < 260) v.shake = Math.max(v.shake, .75 - d / 420); } return e.type === 'breach_gone'; },
  beats: {
    behind(st) { st.back = true; st.slowmo(.42, 1.25); st.snd.out(.9); st.after(1.5, () => { st.back = false; }); },
    lunge(st) { st.x.audio.roar(.62, 52, 1.5); },
    silence(st) { st.snd.hush(1); st.clean(true); },
    dark(st) { st.veil(1, .55); },
    there(st) { const v = st.x.view, me = st.S.me, it = st.S.it, T = v.terrain, f = {}, t0 = st.t; v.desert.cleared = false; v.debris.clear(); v.riders.r[it.id].hi = true; v.refresh(it.id); v.riders.r[it.id].hidden = true; v.st.forEach(s => { s.pow = 0; s.hold = 0; }); st.veil(0, 1.5); // wide, from behind you: nothing there, and then there is
      v.free = () => { v.worms.frame(me.id, me.r * 3.15, f); const k = ease((st.t - t0) / 9), a = mix(-13, -19, k), b = mix(-6, -8, k), px = f.x + U[0] * a + U[1] * b, pz = f.z + U[1] * a - U[0] * b; return { p: [px, Math.max(T.height(px, pz) + 2, f.y + mix(4.4, 6.2, k)), pz], l: [f.x + U[0] * 40, f.y + mix(3.5, 9.5, k), f.z + U[1] * 40], fov: mix(48, 54, k), shake: .10 }; }; },
    rise(st) { st.snd.rise(); st.after(2.2, () => st.snd.rise()); },
    saddle(st) { const v = st.x.view, it = st.S.it, f = {}, t0 = st.t; st.snd.leave(); v.free = () => { v.worms.frame(it.id, it.r * 3.15, f); const k = ease((st.t - t0) / 6.2), a = mix(-19, -10.5, k), b = mix(6.5, 3.4, k), top = f.y + it.r * 1.06; return { p: [f.x + U[0] * a + U[1] * b, top + mix(2.2, 1.5, k), f.z + U[1] * a - U[0] * b], l: [f.x, top + mix(3.0, 2.3, k), f.z], fov: mix(50, 42, k), shake: .03 }; }; st.after(4.7, () => st.veil(1, .8)); },
  },
  draw(st, v, dt) { const it = st.S.it, q = st.S.st; if (q.phase === 'open' && q.t > 5.9 && q.t < 11.6 && dt > 0) { v.shake = Math.max(v.shake, .5); for (let n = 0; n < 5; n++) { const i = Math.random() * 90 | 0, x = it.px[i], z = it.pz[i], s = Math.random() < .5 ? -1 : 1, o = it.r * (.5 + .6 * Math.random()), y = it.py[i] + it.r * (.9 - .8 * Math.random()); if (y < v.terrain.height(x, z)) continue; for (let g = 0; g < 7; g++) v.air.grains.add(x + U[0] * o * s + Math.random() * 3, y, z + U[1] * o * s + Math.random() * 3, U[0] * s * 3, -2 - 5 * Math.random(), U[1] * s * 3, 1.3, .06, .03, .9); if (n < 2) v.air.puffs.add(x - U[0] * it.r, v.terrain.height(x, z) + 1, z - U[1] * it.r, -U[0] * 6, 3, -U[1] * 6, 2, 2, 7, .34); } } st.bite = Math.max(0, (st.bite || 0) - dt * 3); if (it.state === 'ride' && v.worms.info[it.id].on) v.worms.info[it.id].jaw = q.phase === 'run' ? Math.max(.35, 1.1 * clamp(1.3 - (q.gap ?? 99) / 46)) * (st.bite > .5 ? .25 : 1) : .06; },
  frame(st, dt) { const q = st.S.st; if (q.phase === 'run' && st.S.it.state === 'ride') { st.rm = (st.rm || 0) - dt; if (st.rm <= 0) { const k = clamp(1.2 - (q.gap ?? 99) / 130); st.rm = .5 - .2 * k; st.snd.under(.3 + .7 * k); } st.heat(.92); } },
  medals: [['Out the other side', S => S.won], ['Touch no bone', S => S.st.bone === 0], ['Under 1:03', S => S.st.time < 63]],
};
