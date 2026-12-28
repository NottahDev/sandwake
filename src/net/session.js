// Match logic for host and guests. Knows nothing about sockets: a peer is anything with
// send(obj, reliable) and an id, so the same code runs in the headless network test.
import { World } from '../sim/world.js';
import { MODES } from '../sim/modes.js';
import { LIVERIES, TICK, GRIP } from '../sim/config.js';
import { pack, apply, applyEvent, applySalt, saltRow } from './wire.js';

export const SEATS = 12, PEOPLE = 8, RATE = 4; // one update every 4 ticks: 15 a second
const clean = s => String(s ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 14) || 'Rider', num = (v, a, b) => Math.max(a, Math.min(b, +v || 0)), round = v => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
/** the rules of a mode that can be played in a room, for n riders, and how many ride. Race and Open have none, and twelve */
const rules = (mode, n) => MODES[mode]?.room ? MODES[mode].make(n) : null, saddles = mode => MODES[mode]?.room || SEATS;

export class Host {
  constructor({ name, livery, terrain, on }) { this.role = 'host'; this.me = { id: 'h', name: clean(name), livery, seat: 0 }; this.terrain = terrain; this.on = on; this.peers = new Map(); this.W = null; this.mode = null; }
  people() { return [this.me, ...[...this.peers.values()].map(p => p.info)]; }
  lobby() { const list = this.people().map(p => ({ name: p.name, livery: p.livery, ping: p.ping || 0, host: p === this.me })); for (const p of this.peers.values()) p.send({ t: 'lobby', list, mode: this.mode }, true); this.on.lobby(list); }
  join(peer) { if (this.peers.size >= PEOPLE - 1) { peer.send({ t: 'full' }, true); return; } this.peers.set(peer.id, peer); peer.info = { id: peer.id, name: 'Rider', livery: 0, seat: -1, seq: 0, at: 0, ping: 0 }; }
  leave(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); if (this.W && p.info.seat >= 0 && !this.W.worms[p.info.seat].bot) { this.W.unseat(p.info.seat); if (this.W.worms[p.info.seat].done) this.W.worms[p.info.seat].auto = this.W.brain(); } this.on.left?.(p.info.name); this.lobby(); }
  start(mode, match = Math.random() * 1e6 | 0) {
    this.mode = mode; const P = this.people(); P.forEach((p, i) => { p.seat = i; p.seq = 0; p.at = 0; }); const W = this.W = new World({ mode, rules: rules(mode, saddles(mode)), terrain: this.terrain, match, bots: saddles(mode) - P.length, players: P }); W.saltLog = []; this.out = []; for (const p of this.peers.values()) this.welcome(p); this.match = match; this.lobby(); return W;
  }
  welcome(p) { const W = this.W; p.send({ t: 'start', mode: W.mode, seat: p.info.seat, roster: W.worms.map(w => [w.name, w.liveryId, w.bot ? 0 : 1, round(w.pace)]) }, true); const all = []; for (let i = 0; i < W.MAXM; i++) all.push(saltRow(W, i)); for (let i = 0; i < all.length; i += 420) p.send({ t: 'salt', a: all.slice(i, i + 420), n: 1 }, true); p.send({ t: 's', ...pack(W, () => 0) }, true); p.live = true; }
  dropIn(p) { // open desert: take over the smallest bot
    const W = this.W, b = W.worms.filter(w => w.bot && !w.done && !w.mouthful).sort((a, b) => b.place - a.place)[0]; if (!b) return; p.info.seat = b.id; W.seat(b.id, p.info.name, p.info.livery); W.respawn(b); this.welcome(p); }
  receive(id, m) {
    const p = this.peers.get(id); if (!p || !m || typeof m !== 'object') return; const I = p.info, W = this.W, w = W && I.seat >= 0 ? W.worms[I.seat] : null;
    if (m.t === 'hi') { I.name = clean(m.name); I.livery = num(m.livery, 0, LIVERIES.length - 1) | 0; this.on.joined?.(I.name); if (W) this.dropIn(p); /* nobody waits: a latecomer takes over the last bot */ this.lobby(); }
    else if (m.t === 'i') { const k = num(m.k, 0, 1e9) | 0; if (!w || k <= I.seq) return; I.seq = k; I.at = W.tick; if (!w.done) { w.input.steer = num(m.s, -1, 1); w.input.boost = !!m.b; } }
    else if (m.t === 'use') { if (w && !w.done) { w.held = false; w.input.use = true; I.use = 2; } }
    else if (m.t === 'back') { if (w && w.state !== 'ride' && w.stateT > 1) W.respawn(w); }
    else if (m.t === 'ping') { I.ping = num(m.r, 0, 2000) | 0; p.send({ t: 'pong', n: m.n }, false); }
  }
  before() { for (const p of this.peers.values()) { const I = p.info; if (I.use > 0 && --I.use === 0 && I.seat >= 0) this.W.worms[I.seat].input.use = false; } }
  after() { // call once per tick, before the events are consumed
    const W = this.W; for (const e of W.events) if (e.type !== 'land' && e.type !== 'salt') { const q = {}; for (const k in e) q[k] = round(e[k]); this.out.push(q); }
    for (const p of this.peers.values()) { const w = p.info.seat >= 0 ? W.worms[p.info.seat] : null; if (w && w.state !== 'ride' && w.stateT > 11) W.respawn(w); }
    if (W.tick % RATE) return; const salt = [...new Set(W.saltLog)].map(i => saltRow(W, i)); W.saltLog.length = 0; const ev = this.out; this.out = []; const ack = Object.fromEntries([...this.peers.values()].filter(p => p.info.seat >= 0).map(p => [p.info.seat, p.info.seq ? p.info.seq + W.tick - p.info.at : 0])); const s = { t: 's', ...pack(W, id => ack[id] || 0) };
    for (const p of this.peers.values()) { if (!p.live) continue; if (ev.length || salt.length) p.send({ t: 'e', e: ev, a: salt }, true); p.send(s, false); }
  }
  end() { for (const p of this.peers.values()) p.send({ t: 'bye' }, true); }
}

export class Guest {
  constructor({ name, livery, terrain, on, peer }) { this.role = 'guest'; this.name = name; this.livery = livery; this.terrain = terrain; this.on = on; this.peer = peer; this.W = null; this.rtt = 80; this.pt = 0; this.hist = []; this.wasUse = false; peer.send({ t: 'hi', name, livery }, true); }
  receive(m) {
    const W = this.W; if (m.t === 'lobby') { this.on.lobby(m.list, m.mode); }
    else if (m.t === 'start') { const n = m.roster.length, X = this.W = new World({ mode: m.mode, rules: rules(m.mode, n), terrain: this.terrain, match: 1, bots: n, players: [] }); X.makeReplica(m.seat); X.worms.forEach((w, i) => this.name_(w, m.roster[i])); X.rules?.setup?.(X); /* again, now that it knows who is who: where you start depends on it */ X.events.length = 0; X.mv.fill(0); this.hist = []; this.seat = m.seat; this.on.start(X, X.worms[m.seat], m.mode); }
    else if (m.t === 'pong') { const r = performance.now() - m.n; this.rtt += (r - this.rtt) * (r < this.rtt ? .5 : .15); }
    else if (m.t === 'full') this.on.end('That game is full.'); else if (m.t === 'bye') this.on.end('The host ended the game.');
    else if (!W) return; else if (m.t === 'salt') applySalt(W, m.a, true);
    else if (m.t === 's') { this.heard = 0; apply(W, m, { self: this.seat, lag: Math.min(.25, this.rtt / 2000), hist: this.hist }); }
    else if (m.t === 'e') { applySalt(W, m.a || []); for (const e of m.e || []) { if (e.type === 'roster') { this.name_(W.worms[e.id], [e.name, e.livery, e.human, e.pace]); this.on.roster?.(e.id); continue; } applyEvent(W, e); W.events.push(e); } }
  }
  name_(w, [name, livery, human, pace = 1]) { w.name = clean(name); w.liveryId = livery; w.livery = LIVERIES[livery] || LIVERIES[0]; w.bot = human ? null : { t: 0 }; w.auto = null; w.full = human ? GRIP.bumps : GRIP.rival; w.pace = pace; } // how many buckles, how quick: the host's numbers, not a guess
  step(inp) { // one tick: predict, remember, report
    const W = this.W, w = W.worms[this.seat]; if (w && !w.done) w.input = { steer: inp.steer || 0, boost: !!inp.boost, use: false }; W.mirror(TICK); if (w) this.hist[W.tick % 256] = { k: W.tick, x: w.x, y: w.y, z: w.z, yaw: w.yaw, b: [...(w.bled || [0, 0, 0, 0])] };
    if (inp.use && !this.wasUse) this.peer.send({ t: 'use' }, true); this.wasUse = !!inp.use; if (W.tick % 3 === 0) this.peer.send({ t: 'i', k: W.tick, s: Math.round((inp.steer || 0) * 100) / 100, b: inp.boost ? 1 : 0 }, false); if (++this.pt % 45 === 1) this.peer.send({ t: 'ping', n: performance.now(), r: Math.round(this.rtt) }, false); this.heard = (this.heard || 0) + 1;
  }
  back() { this.peer.send({ t: 'back' }, true); }
}
