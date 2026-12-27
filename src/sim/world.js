// Authoritative game simulation. No DOM, no rendering: runs the same in a browser tab or on a Node server.
import { TICK, WORLD_R, SIZE, SPINE, PATH_CAP, RIDE, GRIP, POWERS, POWER_KEYS, NAMES, LIVERIES, LAPS, GATES, GATE_HALF, lenOf, radOf } from './config.js';
import { Terrain, rng } from './terrain.js';
import { think } from './ai.js';

const CELL = 40, CN = Math.ceil(SIZE / CELL), HALF = SIZE / 2;
const cellOf = v => { const c = ((v + HALF) / CELL) | 0; return c < 0 ? 0 : c >= CN ? CN - 1 : c; };
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export { wrap };

export class Worm {
  constructor(id, name, livery, bot) { Object.assign(this, { id, name, livery, bot }); this.px = new Float32Array(PATH_CAP); this.py = new Float32Array(PATH_CAP); this.pz = new Float32Array(PATH_CAP); this.input = { steer: 0, boost: false, use: false }; this.kills = 0; this.best = 0; this.state = 'gone'; }
  spawn(w, x, z, yaw, mass) {
    const t = w.terrain; Object.assign(this, { x, z, yaw, yawRate: 0, pitch: 0, vy: 0, grounded: true, air: 0, mass, state: 'ride', stateT: 0, energy: 60, boosting: false, speed: RIDE.base * .6, item: null, gale: 0, iron: 0, lode: 0, burrow: 0, stun: 0, grace: 3.5, skim: 0, carry: 0, depth: 0, streak: 0, streakT: 0, held: false, charges: 0, rolling: 0, grip: GRIP.bumps, gripT: 0, bumpT: 0, sx: 0, sz: 0, hitBy: null });
    this.r = radOf(mass); this.len = lenOf(mass); this.y = t.height(x, z) + this.ride(); const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let i = 0; i < PATH_CAP; i++) { const d = i * SPINE; this.px[i] = x - fx * d; this.pz[i] = z - fz * d; this.py[i] = t.height(this.px[i], this.pz[i]) + this.ride(); }
  }
  ride() { return this.r * .36; }
  get segs() { return Math.min(PATH_CAP - 2, Math.ceil(this.len / SPINE)); }
}

export class World {
  constructor({ seed = 11, mode = 'race', bots = 11, player = null, players = player ? [player] : [], terrain = null, match = 1 } = {}) {
    this.seed = seed; this.mode = mode; this.random = rng(seed * 131); this.terrain = terrain || new Terrain(seed); this.track = this.terrain.track;
    this.time = 0; this.tick = 0; this.events = []; this.worms = []; this.phase = mode === 'race' ? 'count' : 'run'; this.count = 3.6; this.finishers = []; this.serial = 0; this.falls = []; this.pikes = []; this.glass = [];
    this.heads = new Int32Array(CN * CN).fill(-1); this.next = new Int32Array(PATH_CAP * 24);
    this.placeRocks(); this.random = rng(match * 7919 + 17); // the map is fixed per seed, the match is not
    this.placeSalt(); this.placePowers();
    const names = [...NAMES].sort(() => this.random() - .5); let id = 0;
    for (const p of players) this.add(p.name || 'You', p.livery || 0, null);
    for (let i = 0; i < bots; i++) this.add(names[i % names.length], (i + 1 + (players[0]?.livery || 0)) % LIVERIES.length, this.brain());
    this.spare = names.slice(bots);
    this.line();
  }
  brain() { const r = this.random; return { skill: .55 + .45 * r(), greed: r(), rage: r(), lane: r() * 2 - 1, t: r() * .12, want: 0, boost: false }; }
  /** a person takes over a bot's worm, or hands it back */
  seat(id, name, livery) { const w = this.worms[id]; w.bot = null; w.auto = null; w.input = { steer: 0, boost: false, use: false }; w.name = name; w.liveryId = livery % LIVERIES.length; w.livery = LIVERIES[w.liveryId]; this.emit('roster', { id, name, livery: w.liveryId, human: 1 }); }
  unseat(id) { const w = this.worms[id]; w.bot = this.brain(); w.name = this.spare.pop() || 'Drifter'; this.emit('roster', { id, name: w.name, livery: w.liveryId, human: 0 }); }
  add(name, livery, bot) { const w = new Worm(this.worms.length, name, LIVERIES[livery % LIVERIES.length], bot); this.worms.push(w); w.liveryId = livery % LIVERIES.length; w.lap = 0; w.gate = 1 % GATES; w.progress = 0; w.done = 0; return w; }
  emit(type, d) { this.events.push({ type, ...d }); }

  // ---------- layout ----------
  placeRocks() {
    const r = this.random; this.rocks = []; let guard = 0;
    while (this.rocks.length < 46 && guard++ < 3000) { const a = r() * 6.283, d = Math.sqrt(r()) * (WORLD_R - 40), x = Math.cos(a) * d, z = Math.sin(a) * d, big = r() < .3; const s = big ? 16 + 15 * r() : 6 + 8 * r(); const kind = big ? [0, 1, 2][r() * 3 | 0] : [0, 1][r() * 2 | 0]; const td = this.track.dist(x, z); if (td < (kind === 2 ? 40 : 34) + s) continue; if (this.rocks.some(q => Math.hypot(q.x - x, q.z - z) < q.s + s + 26)) continue; this.rocks.push({ x, z, s, kind, yaw: r() * 6.283, y: this.terrain.height(x, z) - s * .1 }); }
    for (const q of this.rocks) { q.up = 1; q.down = 0; }
    // the race obelisks are stone too
    this.track.gates.forEach((g, k) => { for (const o of [-1, 1]) { const x = g.x - g.dz * o * 36, z = g.z + g.dx * o * 36; this.rocks.push({ x, z, s: k ? 6 : 7.4, kind: 'pylon', gate: k, yaw: Math.atan2(g.dx, g.dz), y: this.terrain.height(x, z) - 1, up: 1, down: 0 }); } });
    this.rocks.forEach((q, i) => { q.i = i; });
    // collision circles; an arch is two legs you can thread
    this.pillars = []; for (const q of this.rocks) { if (q.kind === 'pylon') this.pillars.push({ stone: q, x: q.x, z: q.z, r: q.s * .36 }); else if (q.kind === 2) for (const k of [-1, 1]) this.pillars.push({ stone: q, x: q.x + Math.cos(q.yaw) * k * q.s * .85, z: q.z - Math.sin(q.yaw) * k * q.s * .85, r: q.s * .34 }); else this.pillars.push({ stone: q, x: q.x, z: q.z, r: q.s * (q.kind ? .72 : .46) }); }
    this.bones = []; guard = 0; while (this.bones.length < 5 && guard++ < 500) { const a = r() * 6.283, d = Math.sqrt(r()) * (WORLD_R - 120), x = Math.cos(a) * d, z = Math.sin(a) * d; if (this.track.dist(x, z) < 70 || this.rocks.some(q => Math.hypot(q.x - x, q.z - z) < q.s + 70)) continue; this.bones.push({ x, z, yaw: r() * 6.283, s: 7 + 5 * r(), n: 11 + (r() * 6 | 0) }); }
  }
  placeSalt() {
    this.MAXM = 2600; const M = this.MAXM; this.mx = new Float32Array(M); this.mz = new Float32Array(M); this.my = new Float32Array(M); this.mv = new Float32Array(M); this.mt = new Float32Array(M); this.mhome = new Uint8Array(M);
    this.mheads = new Int32Array(CN * CN).fill(-1); this.mnext = new Int32Array(M); this.natural = 1250; let i = 0;
    while (i < this.natural) i = this.vein(i, this.natural);
    this.dropAt = this.natural;
  }
  // salt lies in curved veins, the way wind exposes it; half of them hug the course
  vein(i, end) {
    const r = this.random; let x, z, a; if (r() < .5) { const p = this.track.pts[r() * this.track.pts.length | 0]; x = p[0] + (r() - .5) * 60; z = p[1] + (r() - .5) * 60; a = r() * 6.283; } else { const q = r() * 6.283, d = Math.sqrt(r()) * (WORLD_R - 50); x = Math.cos(q) * d; z = Math.sin(q) * d; a = r() * 6.283; }
    const n = 6 + (r() * 12 | 0), bend = (r() - .5) * .3; for (let k = 0; k < n && i < end; k++) { x += Math.cos(a) * 5.5; z += Math.sin(a) * 5.5; a += bend; if (Math.hypot(x, z) > WORLD_R - 12 || this.pillars.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 4)) continue; this.setMote(i++, x + (r() - .5) * 2.4, z + (r() - .5) * 2.4, r() < .12 ? 3 : 1); } return i;
  }
  setMote(i, x, z, v, t = 0) { if (this.saltLog) this.saltLog.push(i); this.mx[i] = x; this.mz[i] = z; this.my[i] = this.terrain.height(x, z); this.mv[i] = v; this.mt[i] = t; }
  drop(x, z, v) { const i = this.dropAt; this.dropAt = this.dropAt + 1 >= this.MAXM ? this.natural : this.dropAt + 1; const d = Math.hypot(x, z); if (d > WORLD_R - 6) { x *= (WORLD_R - 8) / d; z *= (WORLD_R - 8) / d; } this.setMote(i, x, z, v, .8); }
  // relics stand in rows across the course, with a few strays in the open desert
  placePowers() {
    const r = this.random, pts = this.track.pts, rows = 7; this.powers = [];
    for (let i = 0; i < rows; i++) { const k = ((i + .5) / rows * pts.length + 6) | 0, p = pts[k % pts.length], q = pts[(k + 1) % pts.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; for (let j = 0; j < 4; j++) { const o = (j - 1.5) * 15; this.powers.push(this.pad(p[0] - dz / l * o, p[1] + dx / l * o)); } }
    for (let g = 0; this.powers.length < rows * 4 + 12 && g < 400; g++) { const a = r() * 6.283, d = Math.sqrt(r()) * (WORLD_R - 80), x = Math.cos(a) * d, z = Math.sin(a) * d; if (this.track.dist(x, z) < 70 || this.pillars.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 12)) continue; this.powers.push(this.pad(x, z)); }
  }
  pad(x, z) { return { x, z, y: this.terrain.height(x, z), t: 0 }; }
  // what a relic holds depends on how far behind you are
  draw(w) { const n = this.worms.length, f = n > 1 ? ((w.place || n) - 1) / (n - 1) * 2 : 1, i = f < 1 ? 0 : 1, t = f - i; let sum = 0; const W = POWER_KEYS.map(k => { const o = POWERS[k].odds, v = o[i] + (o[i + 1] - o[i]) * t; sum += v; return v; }); let q = this.random() * sum; for (let k = 0; k < W.length; k++) if ((q -= W[k]) <= 0) return POWER_KEYS[k]; return 'gale'; }
  line() { // starting positions
    if (this.mode === 'race') { const g = this.track.gates[0], yaw = Math.atan2(g.dx, g.dz); this.worms.forEach((w, i) => { const row = i / 6 | 0, slot = [3, 2, 4, 1, 5, 0][i % 6], o = (slot - 2.5) * 11.5, back = 14 + row * 76; w.spawn(this, g.x - g.dx * back - g.dz * o, g.z - g.dz * back + g.dx * o, yaw, RIDE.startMass); w.speed = 0; w.grace = 7; }); }
    else this.worms.forEach((w, i) => { this.place(w); if (w.bot) { const m = 12 + Math.pow(this.random(), 2) * 260; w.spawn(this, w.x, w.z, w.yaw, m); } });
  }
  place(w) { // a clear patch of sand, facing inwards
    let best = null, bs = -1; for (let k = 0; k < 14; k++) { const a = this.random() * 6.283, d = Math.sqrt(this.random()) * (WORLD_R - 160), x = Math.cos(a) * d, z = Math.sin(a) * d; let s = 1e9; for (const o of this.worms) if (o !== w && o.state === 'ride') for (let i = 0; i < o.segs; i += 12) s = Math.min(s, Math.hypot(o.px[i] - x, o.pz[i] - z)); for (const p of this.pillars) s = Math.min(s, (Math.hypot(p.x - x, p.z - z) - p.r) * 2); if (s > bs) { bs = s; best = [x, z]; } }
    w.spawn(this, best[0], best[1], Math.atan2(-best[0], -best[1]) + (this.random() - .5), RIDE.startMass);
  }
  respawn(w) {
    if (this.mode === 'race') { const g = this.track.gates[(w.gate + GATES - 1) % GATES]; const keep = Math.max(RIDE.startMass, w.lastMass * .55), o = (this.random() - .5) * 30; w.spawn(this, g.x - g.dz * o, g.z + g.dx * o, Math.atan2(g.dx, g.dz), keep); }
    else this.place(w); this.emit('spawn', { id: w.id, x: w.x, z: w.z, yaw: w.yaw, mass: w.mass });
  }

  // ---------- main step ----------
  step() {
    const dt = TICK; this.time += dt; this.tick++;
    if (this.phase === 'count') { const a = Math.ceil(this.count - .6); this.count -= dt; const b = Math.ceil(this.count - .6); if (b !== a && b >= 0) this.emit('count', { n: b }); if (this.count <= .6) { this.phase = 'run'; this.runT = this.time; } }
    this.index();
    for (const w of this.worms) { if (w.state === 'ride') { if (w.bot || w.auto) think(this, w, dt); this.move(w, dt); } else this.fade(w, dt); }
    this.index();
    if (this.phase !== 'count') for (const w of this.worms) if (w.state === 'ride') this.collide(w, dt);
    this.hazards(dt); this.salt(dt); this.pads(dt); if (this.mode === 'race') this.race(); this.rank();
  }
  index() { const H = this.heads, N = this.next; H.fill(-1); for (const w of this.worms) { if (w.state !== 'ride') continue; const n = w.segs, b = w.id * PATH_CAP; for (let i = 0; i < n; i += 2) { const c = cellOf(w.pz[i]) * CN + cellOf(w.px[i]); N[b + i] = H[c]; H[c] = b + i; } } }
  // visit body points of other worms within radius
  near(x, z, rad, self, f) { const x0 = cellOf(x - rad), x1 = cellOf(x + rad), z0 = cellOf(z - rad), z1 = cellOf(z + rad); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) for (let k = this.heads[j * CN + i]; k >= 0; k = this.next[k]) { const id = k / PATH_CAP | 0; if (id === self) continue; const o = this.worms[id], q = k - id * PATH_CAP, dx = o.px[q] - x, dz = o.pz[q] - z, d = dx * dx + dz * dz; if (d < rad * rad && f(o, q, Math.sqrt(d)) === true) return; } }

  move(w, dt) {
    const T = this.terrain, inp = w.input, hold = this.phase === 'count'; w.stateT += dt;
    for (const k of ['gale', 'iron', 'lode', 'burrow', 'stun', 'grace', 'streakT', 'rolling', 'bumpT', 'gripT']) if (w[k] > 0) w[k] = Math.max(0, w[k] - dt); if (!w.streakT) w.streak = 0; if (w.grip < GRIP.bumps && !w.gripT) { w.grip++; w.gripT = GRIP.recover; }
    const big = Math.min(1, w.mass / 500);
    w.boosting = !hold && inp.boost && w.energy > 1 && !w.stun; if (w.boosting) w.energy -= RIDE.boostDrain * dt; else w.energy = Math.min(100, w.energy + RIDE.boostRegen * dt);
    if (inp.use && !w.held && w.item && !w.rolling && !hold && !this.replica) this.use(w); w.held = inp.use;
    // speed: heavier is faster, dunes push and drag
    let v = RIDE.base + RIDE.sizeBonus * big; if (w.gale) v *= RIDE.gale; else if (w.boosting) v *= RIDE.boost; if (w.stun) v *= RIDE.stun; if (w.burrow) v *= 1.12; if (w.grounded) v *= 1 - .22 * Math.max(-1, Math.min(1, w.pitch * 1.4)); if (hold) v = 0; if (w.done) v *= .8;
    const dist = Math.hypot(w.x, w.z), out = Math.max(0, dist - WORLD_R); if (out) v *= Math.max(.55, 1 - out / 200);
    w.speed += (v - w.speed) * (1 - Math.exp(-dt * (v > w.speed ? 2.4 : 1.7)));
    // steering
    let st = Math.max(-1, Math.min(1, +inp.steer || 0)); // never trust a client if (out > 25) { const home = wrap(Math.atan2(-w.x, -w.z) - w.yaw); st = Math.max(-1, Math.min(1, st + home * out / 40)); }
    const tr = RIDE.turn * Math.pow(3.2 / w.r, .38) * (w.grounded ? 1 : .4) * (w.boosting || w.gale ? .8 : 1) * (hold ? 0 : 1); w.yawRate += (st * tr - w.yawRate) * (1 - Math.exp(-dt * 7)); w.yaw = wrap(w.yaw + w.yawRate * dt);
    const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), ox = w.x, oy = w.y, oz = w.z; w.x += (fx * w.speed + w.sx) * dt; w.z += (fz * w.speed + w.sz) * dt; const sd = Math.exp(-dt * 5); w.sx *= sd; w.sz *= sd;
    // ride the sand, fly off the crests
    const wantDepth = w.burrow > .35 ? 1 : 0; w.depth += (wantDepth - w.depth) * (1 - Math.exp(-dt * 3.4)); const a = w.r * .9; const gy = (T.height(w.x, w.z) * 2 + T.height(w.x + fx * a, w.z + fz * a) + T.height(w.x - fx * a, w.z - fz * a)) / 4 + w.ride() - w.depth * w.r * 2.5;
    const slopeV = hold ? 0 : (gy - (w.lastG ?? gy)) / dt; w.lastG = gy; w.vy -= RIDE.gravity * dt; let y = w.y + w.vy * dt; const was = w.grounded;
    if (y <= gy || w.depth > .06 || (was && y - gy < .035)) { const hit = Math.min(0, w.vy - slopeV); if (!was && w.air > .32) { this.emit('land', { id: w.id, x: w.x, y: gy, z: w.z, power: Math.min(1, -hit / 26), air: w.air }); if (w.air > .9) w.energy = Math.min(100, w.energy + 8 * w.air); } y = w.depth > .06 && y > gy ? w.y + (gy - w.y) * (1 - Math.exp(-dt * 9)) : gy; w.vy = Math.max(-34, Math.min(20, slopeV)); w.grounded = true; w.air = 0; }
    else { w.grounded = false; w.air += dt; }
    w.y = y; const h = Math.max(.01, w.speed * dt); const p = Math.atan2(w.y - oy, h); if (!hold) w.pitch += (Math.max(-1.1, Math.min(1.1, p)) - w.pitch) * (1 - Math.exp(-dt * 9));
    // lay the body path behind the head
    w.carry += Math.hypot(w.x - ox, w.z - oz); w.px[0] = w.x; w.py[0] = w.y; w.pz[0] = w.z; if (w.carry >= SPINE) { w.carry -= SPINE; w.px.copyWithin(1, 0, PATH_CAP - 1); w.py.copyWithin(1, 0, PATH_CAP - 1); w.pz.copyWithin(1, 0, PATH_CAP - 1); }
    const n = Math.min(PATH_CAP, w.segs + 3), rd = w.ride(), k = 1 - Math.exp(-dt * 1.3); for (let i = 2 + (this.tick & 1); i < n; i += 2) { const g = T.height(w.px[i], w.pz[i]) + rd, d = w.py[i] - g; if (d > .02) w.py[i] -= d * k * 2 * Math.min(1, i / 14); }
    // growth
    const L = lenOf(w.mass), R = radOf(w.mass); w.len += Math.max(-40 * dt, Math.min(16 * dt, L - w.len)); w.r += (R - w.r) * (1 - Math.exp(-dt * 1.5)); if (w.mass > w.best) w.best = w.mass;
    if (out > 4) { w.mass = Math.max(RIDE.startMass * .8, w.mass * (1 - .05 * dt)); w.storm = Math.min(1, out / 60); } else w.storm = 0;
  }
  use(w) {
    let k = w.item; if (k === 'gale3') { if (--w.charges <= 0) w.item = null; } else w.item = null; const by = w.id; this.emit('use', { id: by, kind: k, x: w.x, y: w.y, z: w.z, left: w.charges });
    if (k === 'gale' || k === 'gale3') w.gale = Math.max(w.gale, POWERS[k].time); else if (POWERS[k].time) w[k] = POWERS[k].time;
    const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
    if (k === 'quake') for (const o of this.worms) this.strike(o, by, 'quake', { stun: 1.7, shed: .08, drop: true });
    if (k === 'glass') { const i = Math.min(PATH_CAP - 4, w.segs + 1), j = Math.min(PATH_CAP - 1, i + 3), tx = w.px[i] - w.px[j], tz = w.pz[i] - w.pz[j], l = Math.hypot(tx, tz) || 1; for (const o of [-1, 0, 1]) { const x = w.px[i] - tz / l * o * 7.5, z = w.pz[i] + tx / l * o * 7.5; this.glass.push({ n: ++this.serial, by, x, z, y: this.terrain.height(x, z), t: 0 }); } while (this.glass.length > 48) this.glass.shift(); }
    if (k === 'pike') { const t = this.ahead(w); this.pikes.push({ n: ++this.serial, by, target: t ? t.id : -1, x: w.x + fx * (w.r * 2.4), z: w.z + fz * (w.r * 2.4), yaw: w.yaw, t: 0, d: 999 }); if (t) this.emit('hunt', { id: t.id, by, kind: 'pike' }); }
    if (k === 'ringfall') { const t = this.leader(w); if (t) { this.falls.push({ n: ++this.serial, by, target: t.id, x: t.x, z: t.z, t: 0, T: 3.6 }); this.emit('hunt', { id: t.id, by, kind: 'ringfall' }); } }
  }
  leader(not) { return (this.order || this.worms).find(o => o !== not && o.state === 'ride' && !o.done) || null; }
  // the rider one place up, or simply the nearest one if you already lead
  ahead(w) { const O = this.order || this.worms; for (let i = O.indexOf(w) - 1; i >= 0; i--) if (O[i].state === 'ride' && !O[i].done) return O[i]; let b = null, bd = 1e9; for (const o of this.worms) if (o !== w && o.state === 'ride') { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < bd) { bd = d; b = o; } } return b; }
  // an item hit: Burrow slips it, Ironhide spends itself on it
  strike(o, by, kind, h) {
    if (o.id === by && kind === 'quake' || o.state !== 'ride' || o.grace > 1 || o.done) return false; if (o.burrow && o.depth > .3) { this.emit('dodge', { id: o.id, kind }); return false; }
    if (o.iron) { o.iron = 0; this.emit('clang', { id: o.id, x: o.x, y: o.y, z: o.z }); return false; }
    o.stun = Math.max(o.stun, h.stun); this.shed(o, h.shed); if (h.drop && o.item) { o.item = null; o.charges = 0; } if (h.toss) { o.vy = h.toss; o.y += .5; o.grounded = false; } this.emit('hit', { id: o.id, by, kind, x: o.x, y: o.y, z: o.z }); return true;
  }
  hazards(dt) {
    for (const f of this.falls) { f.t += dt; let o = this.worms[f.target]; if (o.state !== 'ride' && f.t < f.T - .6) { const n = this.leader(this.worms[f.by]); if (n) { f.target = n.id; o = n; } } if (f.t < f.T - .55 && o.state === 'ride') { const k = 1 - Math.exp(-dt * 9), a = o.speed * .52; f.x += (o.x + Math.sin(o.yaw) * a - f.x) * k; f.z += (o.z + Math.cos(o.yaw) * a - f.z) * k; } if (f.t >= f.T) { f.dead = true; const y = this.terrain.height(f.x, f.z); this.emit('impact', { x: f.x, y, z: f.z, by: f.by }); for (const w of this.worms) if (w.id !== f.by && Math.hypot(w.x - f.x, w.z - f.z) < 27) this.strike(w, f.by, 'ringfall', { stun: 2, shed: .22, toss: 13 }); for (const p of this.pillars) if (p.stone.up > .6 && Math.hypot(p.x - f.x, p.z - f.z) < 27 + p.r) this.smash(p.stone, null, p.x - f.x, p.z - f.z, 26); } }
    for (const p of this.pikes) { p.t += dt; let o = this.worms[p.target]; if (!o || o.state !== 'ride') { o = this.ahead(this.worms[p.by]); if (!o || p.t > 6) { p.dead = true; continue; } p.target = o.id; } const lead = Math.min(.5, p.d / 160), dx = o.x + Math.sin(o.yaw) * o.speed * lead - p.x, dz = o.z + Math.cos(o.yaw) * o.speed * lead - p.z, want = wrap(Math.atan2(dx, dz) - p.yaw), v = 82; p.d = Math.hypot(o.x - p.x, o.z - p.z); p.yaw = wrap(p.yaw + Math.max(-3 * dt, Math.min(3 * dt, want))); p.x += Math.sin(p.yaw) * v * dt; p.z += Math.cos(p.yaw) * v * dt; if (p.t > 9) p.dead = true;
      if (p.d < o.r + 3.2) { const up = o.y - this.terrain.height(o.x, o.z) > o.r + 3.5; if (up) { if (!p.missed) this.emit('dodge', { id: o.id, kind: 'pike' }); p.missed = true; if (p.t < 8) p.t = 8; } else { this.strike(o, p.by, 'pike', { stun: 1.2, shed: .1 }); p.dead = true; this.emit('bite', { x: p.x, y: this.terrain.height(p.x, p.z), z: p.z }); } } }
    for (const g of this.glass) { g.t += dt; if (g.t > 50) g.dead = true; for (const w of this.worms) if (w.state === 'ride' && !(w.id === g.by && g.t < 3) && w.depth < .3 && w.y - g.y < w.r + 3 && Math.hypot(w.x - g.x, w.z - g.z) < w.r + 2.4) { g.dead = true; this.strike(w, g.by, 'glass', { stun: 1.05, shed: .07 }); this.emit('shatter', { x: g.x, y: g.y, z: g.z }); break; } for (const p of this.pikes) if (!g.dead && Math.hypot(p.x - g.x, p.z - g.z) < 4) { g.dead = p.dead = true; this.emit('shatter', { x: g.x, y: g.y, z: g.z }); } }
    for (const k of ['falls', 'pikes', 'glass']) if (this[k].some(q => q.dead)) this[k] = this[k].filter(q => !q.dead);
    // broken stone works its way back up through the sand
    for (const q of this.rocks) if (q.up < 1) { if (q.down > 0) q.down -= dt; else if (q.up > 0 || !this.worms.some(w => w.state === 'ride' && Math.hypot(w.x - q.x, w.z - q.z) < q.s * 2 + 40)) q.up = Math.min(1, q.up + dt / 3); }
  }
  smash(q, w, dx, dz, v) { q.up = 0; q.down = q.kind === 'pylon' ? 16 : 70; const n = Math.min(12, 2 + q.s * .45 | 0); for (let i = 0; i < n; i++) { const a = this.random() * 6.283, r = q.s * (.5 + .8 * this.random()); this.drop(q.x + Math.cos(a) * r, q.z + Math.sin(a) * r, this.random() < .3 ? 3 : 1.6); } this.emit('break', { id: w ? w.id : -1, i: q.i, x: q.x, y: q.y, z: q.z, s: q.s, dx, dz, v }); }
  shed(w, frac) { const lose = Math.min(w.mass - RIDE.startMass * .7, w.mass * frac); if (lose <= 0) return; w.mass -= lose; const n = Math.min(16, Math.ceil(lose / 3)); for (let i = 0; i < n; i++) { const q = Math.min(w.segs - 1, (this.random() * w.segs * .6) | 0); this.drop(w.px[q] + (this.random() - .5) * 14, w.pz[q] + (this.random() - .5) * 14, lose * .8 / n); } }

  collide(w, dt) {
    let c = null, skim = 1e9, sid = -1; const reach = w.r + 9 + 8.2, fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), under = w.burrow && w.depth > .5;
    this.near(w.x, w.z, reach, w.id, (o, i, d2) => { const n = o.segs, taper = Math.min(1, .25 + (n - i) * SPINE / (o.r * 4.5)), or = o.r * taper, dy = o.py[i] - w.y, d = Math.hypot(d2, dy), touch = w.r * .66 + or * .88; if (d < touch) { const pen = touch - d; if (!c || pen > c.pen) c = { o, i, d, pen }; } else if (i > 6 && Math.abs(dy) < or + w.r && d - or - w.r < skim) { skim = d - or - w.r; sid = o.id; } });
    if (c && !under) {
      const { o, i } = c, j = Math.min(PATH_CAP - 1, i + 2), k = Math.max(0, i - 2); let tx = o.px[k] - o.px[j], tz = o.pz[k] - o.pz[j]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; // which way their body runs here
      let nx = w.x - o.px[i], nz = w.z - o.pz[i]; const al = nx * tx + nz * tz, face = i * SPINE < o.r * 1.6; if (!face) { nx -= tx * al; nz -= tz * al; } let q = Math.hypot(nx, nz); if (q < .05) { nx = -tz; nz = tx; if (nx * fx + nz * fz > 0) { nx = -nx; nz = -nz; } q = 1; } nx /= q; nz /= q;
      const into = -(fx * nx + fz * nz), fo = [Math.sin(o.yaw), Math.cos(o.yaw)], his = fo[0] * nx + fo[1] * nz, hard = Math.sin(GRIP.crashAngle * Math.PI / 180);
      if (!w.grace && !o.grace) {
        if (face && into > .55 && his > .55) { // nose to nose: weight decides
          if (w.iron) this.clang(w); else if (o.iron || w.mass < o.mass * .9) this.kill(w, o, 'head'); else if (w.mass <= o.mass * 1.11) { this.kill(w, o, 'head'); this.kill(o, w, 'head'); } if (w.state !== 'ride') return;
        } else if (into > hard) { if (w.iron) this.clang(w); else { this.kill(w, o, 'flank'); return; } }
        else if (into > -.25 || face) { this.bump(w, o, nx, nz); if (w.state !== 'ride') return; if (i * SPINE < o.r * 6 && his > -.3) this.bump(o, w, -nx, -nz); }
      }
      const p = Math.min(c.pen, 26 * dt); w.x += nx * p; w.z += nz * p; // never let bodies sink into each other
    }
    // riding close along another worm charges you
    w.skim = skim < 4.5 && this.time - (this.runT || 0) > 5 ? Math.min(1, w.skim + dt * 5) : Math.max(0, w.skim - dt * 4); w.skimId = sid; if (w.skim > .5) w.energy = Math.min(100, w.energy + RIDE.skimPower * dt);
    // stone gives way
    if (!w.burrow) for (const p of this.pillars) { if (p.stone.up < .6) continue; const dx = p.x - w.x, dz = p.z - w.z; if (dx * dx + dz * dz < (p.r + w.r * .75) ** 2) { const big = p.stone.s > 15; this.smash(p.stone, w, fx, fz, w.speed); if (!w.iron) { w.speed *= big ? .55 : .74; w.stun = Math.max(w.stun, big ? .55 : .25); this.shed(w, big ? .05 : .025); } } }
  }
  clang(w) { w.iron = 0; w.grace = 1.4; w.vy = 13; w.grounded = false; w.y += .4; this.emit('clang', { id: w.id, x: w.x, y: w.y, z: w.z }); }
  bump(w, o, nx, nz) {
    if (w.bumpT || w.state !== 'ride' || w.done) return; w.bumpT = GRIP.again; if (!w.iron) { if (w.grip <= 0) { this.kill(w, o, 'bump'); return; } w.grip--; w.gripT = GRIP.recover; }
    const s = w.iron ? 5 : 15; w.sx += nx * s; w.sz += nz * s; const t = Math.cos(w.yaw) * nx - Math.sin(w.yaw) * nz > 0 ? 1 : -1; w.yaw = wrap(w.yaw + t * .10); w.yawRate = t * .9; w.speed *= .94; this.emit('bump', { id: w.id, by: o.id, left: w.grip, nx, nz, x: w.x - nx * w.r, y: w.y, z: w.z - nz * w.r });
  }
  kill(w, by, how) {
    w.state = 'loose'; w.stateT = 0; w.lastMass = w.mass; if (by && by !== w) { by.kills++; by.energy = Math.min(100, by.energy + 25); }
    this.emit('death', { id: w.id, by: by?.id ?? -1, how, x: w.x, y: w.y, z: w.z, yaw: w.yaw, speed: w.speed, vy: w.vy, mass: w.mass, r: w.r });
    const n = Math.min(70, 8 + w.mass / 4 | 0), v = w.mass * .62 / n; for (let i = 0; i < n; i++) { const q = Math.min(w.segs - 1, i / n * w.segs | 0); this.drop(w.px[q] + (this.random() - .5) * w.r * 3, w.pz[q] + (this.random() - .5) * w.r * 3, v); }
  }
  // a riderless worm sounds: it dives and is gone
  fade(w, dt) { w.stateT += dt; if (w.state === 'loose') { const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), T = this.terrain; w.speed = Math.max(16, w.speed - 12 * dt); w.x += fx * w.speed * dt; w.z += fz * w.speed * dt; const want = T.height(w.x, w.z) + w.ride() - Math.min(1, w.stateT * .7) * w.r * 3.4; w.y += (want - w.y) * (1 - Math.exp(-dt * 3)); w.carry += w.speed * dt; w.px[0] = w.x; w.py[0] = w.y; w.pz[0] = w.z; if (w.carry >= SPINE) { w.carry -= SPINE; w.px.copyWithin(1, 0, PATH_CAP - 1); w.py.copyWithin(1, 0, PATH_CAP - 1); w.pz.copyWithin(1, 0, PATH_CAP - 1); } const n = w.segs, sink = Math.max(0, w.stateT - .6) * 3.2 * dt * (w.r / 3); for (let i = 1; i < n; i++) w.py[i] -= sink; if (w.stateT > 6.5) w.state = 'gone'; } if (w.bot && !this.replica && w.stateT > 5 && w.state !== 'ride') this.respawn(w); }

  salt(dt) {
    const H = this.mheads, N = this.mnext; if (this.tick % 3 === 0) { H.fill(-1); for (let i = 0; i < this.MAXM; i++) { if (this.mt[i] > 0) this.mt[i] = Math.max(0, this.mt[i] - dt * 3); if (!this.mv[i]) continue; const c = cellOf(this.mz[i]) * CN + cellOf(this.mx[i]); N[i] = H[c]; H[c] = i; } if (!this.replica && this.random() < .5) this.regrow(); }
    for (const w of this.worms) { if (w.state !== 'ride' || w.depth > .5) continue; const grab = w.r * 1.05 + 2.2, pull = w.lode ? 62 : grab * 1.9, x0 = cellOf(w.x - pull), x1 = cellOf(w.x + pull), z0 = cellOf(w.z - pull), z1 = cellOf(w.z + pull); const hx = w.x + Math.sin(w.yaw) * w.r * .6, hz = w.z + Math.cos(w.yaw) * w.r * .6;
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) for (let k = H[j * CN + i]; k >= 0; k = N[k]) { if (!this.mv[k] || this.mt[k] > .3) continue; const dx = hx - this.mx[k], dz = hz - this.mz[k], d = Math.hypot(dx, dz); if (d < grab) { const v = this.mv[k]; this.mv[k] = 0; if (this.replica) { this.ghost.set(k, [v, 1.2]); if (w.id === this.self) { w.streak++; w.streakT = 1.1; this.emit('salt', { id: w.id, v, n: w.streak, x: this.mx[k], y: this.my[k], z: this.mz[k] }); } continue; } if (this.saltLog) this.saltLog.push(k); w.mass += v; w.energy = Math.min(100, w.energy + RIDE.motePower * Math.min(3, v)); w.streak++; w.streakT = 1.1; if (!w.bot) this.emit('salt', { id: w.id, v, n: w.streak, x: this.mx[k], y: this.my[k], z: this.mz[k] }); } else if (d < pull) { const s = Math.min(d, (w.lode ? 78 : 26 + w.speed * .4) * dt * (1.3 - d / pull)); this.mx[k] += dx / d * s; this.mz[k] += dz / d * s; this.my[k] = this.terrain.height(this.mx[k], this.mz[k]) + (w.lode ? 1.4 : .5) * (1 - d / pull); } } }
  }
  regrow() { let n = 0; for (let i = 0; i < this.natural; i++) if (!this.mv[i]) n++; if (n < 24) return; const free = []; for (let i = 0; i < this.natural && free.length < 14; i++) if (!this.mv[i]) free.push(i); const r = this.random, onTrack = r() < .5; let x, z, a = r() * 6.283; if (onTrack) { const p = this.track.pts[r() * this.track.pts.length | 0]; x = p[0] + (r() - .5) * 60; z = p[1] + (r() - .5) * 60; } else { const q = r() * 6.283, d = Math.sqrt(r()) * (WORLD_R - 60); x = Math.cos(q) * d; z = Math.sin(q) * d; } const b = (r() - .5) * .3; for (const i of free) { x += Math.cos(a) * 5.5; z += Math.sin(a) * 5.5; a += b; if (Math.hypot(x, z) > WORLD_R - 12) break; this.setMote(i, x, z, r() < .12 ? 3 : 1, 1.2); } }
  pads(dt) { for (const p of this.powers) { if (p.t > 0) { p.t -= dt; continue; } for (const w of this.worms) if (w.state === 'ride' && w.depth < .5 && !w.item && Math.hypot(w.x - p.x, w.z - p.z) < w.r + 4.5 && Math.abs(w.y - p.y) < 14) { w.item = this.draw(w); w.charges = w.item === 'gale3' ? 3 : 0; w.rolling = 1; p.t = 5; this.emit('power', { id: w.id, kind: w.item, pad: this.powers.indexOf(p), x: p.x, y: p.y, z: p.z }); break; } } }

  race() {
    for (const w of this.worms) { if (w.state !== 'ride' || w.done) continue; const g = this.track.gates[w.gate], dx = w.x - g.x, dz = w.z - g.z, along = dx * g.dx + dz * g.dz, side = dx * -g.dz + dz * g.dx; const prev = this.track.gates[(w.gate + GATES - 1) % GATES], seg = Math.hypot(g.x - prev.x, g.z - prev.z);
      if (w.side !== undefined && w.sideGate === w.gate && w.side < 0 && along >= 0 && Math.abs(side) < GATE_HALF + 9) { w.gate = (w.gate + 1) % GATES; if (w.gate === 1 % GATES) { w.lap++; this.emit('lap', { id: w.id, lap: w.lap }); if (w.lap >= LAPS) { w.done = this.finishers.push(w.id); w.time = this.time - this.runT; this.emit('finish', { id: w.id, place: w.done, time: w.time }); if (!w.bot) w.auto = { skill: 1, greed: .3, rage: 0, lane: 0, t: 0, want: 0, boost: false }; } } this.emit('gate', { id: w.id, gate: w.gate }); w.energy = Math.min(100, w.energy + 12); }
      w.side = along; w.sideGate = w.gate; const passed = w.lap * GATES + (w.gate + GATES - 1) % GATES; w.progress = passed + Math.max(0, Math.min(.999, 1 - Math.hypot(dx, dz) / seg)); }
  }
  rank() { if (this.tick % 10) return; const s = [...this.worms]; if (this.mode === 'race') s.sort((a, b) => (a.done || 99) - (b.done || 99) || b.progress - a.progress); else s.sort((a, b) => (b.state === 'ride' ? b.mass : 0) - (a.state === 'ride' ? a.mass : 0)); this.order = s; s.forEach((w, i) => { w.place = i + 1; }); }

  // ---------- replica: what a guest runs between updates from the host ----------
  makeReplica(self) { this.replica = true; this.self = self; this.ghost = new Map(); this.stones = new Set(); }
  mirror(dt = TICK) {
    this.time += dt; this.tick++; if (this.phase === 'count') this.count = Math.max(.61, this.count - dt);
    for (const w of this.worms) { if (w.state === 'ride') { this.move(w, dt); const c = w.corr; if (c) { const k = 1 - Math.exp(-dt * 7); const dx = c[0] * k, dy = c[1] * k, dz = c[2] * k, da = c[3] * k; w.x += dx; w.y += dy; w.z += dz; w.yaw = wrap(w.yaw + da); c[0] -= dx; c[1] -= dy; c[2] -= dz; c[3] -= da; w.bled = w.bled || [0, 0, 0, 0]; w.bled[0] += dx; w.bled[1] += dy; w.bled[2] += dz; w.bled[3] += da; w.px[0] = w.x; w.py[0] = w.y; w.pz[0] = w.z; } } else this.fade(w, dt); }
    for (const [k, g] of this.ghost) if ((g[1] -= dt) <= 0) { this.mv[k] = g[0]; this.ghost.delete(k); }
    for (const f of this.falls) { f.t += dt; const o = this.worms[f.target]; if (f.t < f.T - .55 && o.state === 'ride') { const k = 1 - Math.exp(-dt * 9), a = o.speed * .52; f.x += (o.x + Math.sin(o.yaw) * a - f.x) * k; f.z += (o.z + Math.cos(o.yaw) * a - f.z) * k; } }
    for (const p of this.pikes) { const o = this.worms[p.target]; p.t += dt; if (o) { const want = wrap(Math.atan2(o.x - p.x, o.z - p.z) - p.yaw); p.yaw = wrap(p.yaw + Math.max(-3 * dt, Math.min(3 * dt, want))); } p.x += Math.sin(p.yaw) * 82 * dt; p.z += Math.cos(p.yaw) * 82 * dt; }
    for (const g of this.glass) g.t += dt; for (const q of this.rocks) if (q.up < 1 && !this.stones.has(q.i)) q.up = Math.min(1, q.up + dt / 3); for (const p of this.powers) if (p.t > 0) p.t -= dt; this.salt(dt);
  }
}
