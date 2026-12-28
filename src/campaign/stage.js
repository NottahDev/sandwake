// Everything you see and hear around a ride: the briefing, the voices, the camera when it is not yours, slow motion, and
// the card at the end. The ride itself happens in the World; this only listens to it. main.js calls the hooks.
import { Sound } from './sound.js';
import { ease, clamp, gap } from './kit.js';
import { U } from '../render/shared.js';
const $ = i => document.getElementById(i);
// The rides do not know what is in your hands. They write {steer}, and it is said the way you would do it
const HANDS = {
  keys: { steer: 'Point the mouse where you want to go', surge: 'Or steer with A and D. Hold click, or W, to surge', hold: 'Hold click, or W, to surge', use: 'E or Space', leave: 'Esc when you have had enough', ride: 'Press space or click to ride' },
  pad: { steer: 'Left stick to steer', surge: 'Hold the right trigger to surge', hold: 'Hold the right trigger to surge', use: 'The X button', leave: 'Esc when you have had enough', ride: 'Press A to ride' },
  touch: { steer: 'Drag your left thumb to steer', surge: 'Hold the Surge button to go faster', hold: 'Hold the Surge button', use: 'Tap the picture, bottom right,', leave: 'The bars at the top when you have had enough', ride: 'Tap to ride' },
};
const pads = () => [...(navigator.getGamepads?.() || [])].filter(p => p?.connected);
/** the same words for whatever is in your hands: hands('{steer}', input.touch) */
export const hands = (t, touch) => { const H = HANDS[touch ? 'touch' : pads().length ? 'pad' : 'keys']; return t ? t.replace(/\{(\w+)\}/g, (m, k) => H[k] ?? m) : t; };

export class Stage {
  constructor(camp, ride, W, S, again) { this.c = camp; this.x = camp.x; this.ride = ride; this.W = W; this.S = S; this.again = again; this.phase = 'play'; this.t = 0; this.slow = this.slowTo = 1; this.slowT = 0; this.queue = []; this.lineT = 0; this.snd = camp.snd; this.shot = null; this.eye = null; this.late = []; }


  // ---------- coming and going ----------
  start() {
    const { x, W, S } = this, view = x.view; $('hud').classList.add('story'); $('card').hidden = true; this.veil(0, 0); U.uRing.value = this.ride.ring || 0; this.snd.stop(); this.oldSound = view.emitSound; view.emitSound = (k, p) => this.sound(k, p); view.extra = dt => { this.pour(view, dt); this.ride.draw?.(this, view, dt); };
    if (this.again) this.go(); else { this.phase = 'brief'; W.phase = 'count'; W.count = 1e9; x.hud.dim(true); $('brief').hidden = false; $('brTag').textContent = this.ride.free ? 'After all that' : `Ride ${this.ride.n}`; $('brTitle').textContent = this.ride.title; const L = this.ride.before; $('brA').textContent = L[0] || ''; $('brB').textContent = L[1] || ''; $('brief').lastElementChild.textContent = hands('{ride}', this.x.input?.touch); view.free = () => this.wait_(); }
  }
  go() { const { x, W } = this; this.phase = 'play'; this.t = 0; $('brief').hidden = true; x.view.free = null; x.view.snap = true; x.view.fade = 0; x.hud.dim(false); if (this.ride.count) { W.phase = 'count'; W.count = this.again ? 1.7 : 3.6; } else { W.phase = 'run'; W.runT = W.time; } this.ride.opening?.(this); document.activeElement?.blur(); }
  leave() { if (this.gone) return; const v = this.x.view; if (this.oldSound) v.emitSound = this.oldSound; v.free = v.extra = v.gaze = null; U.uRing.value = 0; this.veil(0, 0); $('hud').classList.remove('story', 'off'); for (const i of ['brief', 'card', 'line']) $(i).hidden = i !== 'line'; $('line').classList.remove('on'); this.snd.stop(); this.gone = true; }
  /** before you ride: a slow look at your own worm, with the desert carrying on behind it */
  wait_() { const me = this.S.me, v = this.x.view, T = v.terrain, t = this.t, s = this.ride.shot || {}, f = v.worms.frame(me.id, me.r * 3.15, this._f || (this._f = {})), a = me.yaw + (s.turn ?? 2.5) + t * (s.drift ?? .035), d = (s.dist ?? 10) + me.r * 1.6, px = f.x + Math.sin(a) * d, pz = f.z + Math.cos(a) * d, side = s.side ?? 4; const lx = f.x + Math.cos(a) * side, lz = f.z - Math.sin(a) * side; return { p: [px, Math.max(T.height(px, pz) + 1.4, f.y + (s.up ?? 1.2)), pz], l: [lx, f.y + 1.6 + me.r * .3, lz], fov: s.fov ?? 40, fade: ease(t / .9), shake: 0 }; }

  // ---------- hooks main.js calls ----------
  get scale() { return this.phase === 'brief' ? 1 : this.slow; }
  input(inp) { if (this.phase !== 'play') return { steer: 0, boost: false, use: false, look: false }; return this.ride.input?.(this, inp) || inp; }
  key(c) { if (this.phase === 'brief') { if (['Space', 'Enter', 'KeyW', 'ArrowUp'].includes(c)) { this.go(); return true; } if (c === 'Escape') { this.c.map(this.ride.n - 1); return true; } return true; } if (c === 'KeyR' && this.phase !== 'wait') { this.c.play(this.ride, true); return true; } return this.phase === 'card'; }
  quit() { this.c.map(this.ride.n - 1); return true; }
  /** the cut-scene is over and nobody is coming back */
  fell() { const v = this.x.view; v.cine.stop(); v.fade = 0; v.star = null; this.x.setMe(null); this.card(); }

  event(e) {
    const { x, W, S } = this, me = S.me, v = x.view, near = e.x === undefined || !me ? 1 : Math.max(0, 1 - Math.hypot(e.x - me.x, e.z - me.z) / 420); if (this.ride.see?.(this, e)) return true;
    if (e.type === 'note' && e.toast) { const T = this.x.input?.touch; e.toast = hands(e.toast, T); e.small = hands(e.small, T); }
    if (e.type === 'say') { this.queue.push(e); return true; }
    if (e.type === 'death' && e.id === me?.id && e.cine === 'spared') this.lock = !this.c.of(this.ride).won;
    if (e.type === 'chapter') { this.ended(e); return true; }
    if (e.type === 'check') { this.c.check = e.name; return true; }
    if (e.type === 'death' && e.how === 'sky' && e.id !== me?.id) { v.event(e); x.hud.feed(`The sky took ${W.worms[e.id].name}`); return true; }
    if (e.type === 'beat') { this.ride.beats?.[e.name]?.(this, e); return true; }
    if (e.type === 'vanish') { const Q = v.riders.r[e.id]; Q.cloth?.show(false); Q.rag = null; v.worms.off(e.id); return true; }
    if (e.type === 'surface') { const k = e.r / 13; v.burst(e.x, e.y, e.z, 80 * k, 34, 7 * k, e.up ? 1.15 : .8, 3.2); v.burst(e.x, e.y, e.z, 40 * k, 20, 11 * k, .5, 2); v.wave(e.x, e.z, 4.2 * k, 44, 2, 9 * k); v.shake = Math.max(v.shake, 2.1 * near); e.up ? this.snd.out(near) : this.snd.in(near); return true; }
    if (e.type === 'clang' && e.coat) { v.event(e); x.audio.thud(1, 95); x.audio.scrape(1); return true; }
    if (e.type === 'death' && e.how === 'eaten' && e.id !== me?.id) { v.event(e); x.hud.feed(`${W.worms[e.id].name} is gone`); return true; }
    return false;
  }
  sound(k, p = 1) { const s = this.snd; if (k === 'hush') s.hush(1); else if (k === 'alone') { for (const w of this.W.worms) { w.state = 'gone'; w.out = true; if (w !== this.S.me) this.x.view.riders.r[w.id].cloth?.show(false); } this.W.stalk = null; for (const p of this.W.powers) p.t = 1e9; for (const i in this.W.mv) if (Math.hypot(this.W.mx[i] - 16, this.W.mz[i] + 368) < 90) this.W.mv[i] = 0; } else if (['rise', 'breath', 'leave', 'gone'].includes(k)) s[k](); else this.oldSound?.(k, p); }

  frame(dt) { // real seconds
    if (this.c.auto && this.phase === 'play') { const S = this.S, r = this.ride, m = S.me; if (m && !m.auto && !m.bot && !['cut', 'jump'].includes(S.st.phase)) m.auto = { skill: .95, greed: .4, rage: 0, lane: 0, t: 0, want: m.yaw, boost: false, goal: (W, w, b) => r.auto?.(W, S, w, b) }; }
    if (!$('pause').hidden || this.gone) return; this.t += dt; const { x, S, W } = this, v = x.view; if (this.phase === 'brief') { W.count = 1e9; const b = pads().some(p => p.buttons[0]?.pressed || p.buttons[9]?.pressed); if (b && this.padUp) { this.x.audio.start(); this.go(); } this.padUp = !b; }
    this.slowT -= dt; if (this.slowT <= 0) this.slowTo = 1; this.slow += (this.slowTo - this.slow) * (1 - Math.exp(-dt * (this.slowTo < this.slow ? 9 : 3.2))); if (Math.abs(this.slow - 1) < .01 && this.slowTo === 1) this.slow = 1;
    for (const l of this.late) if ((l.t -= dt) <= 0) l.f(); if (this.late.length) this.late = this.late.filter(l => l.t > 0);
    if (v.cine.on && this.lock) { v.cine.locked = true; $('skip').hidden = true; }
    this.voices(dt); this.snd.frame(dt); if (this.phase === 'play') this.ride.frame?.(this, dt);
    // something big in the sky is hard to look away from
    if (this.eye) { const g = this.eye(), me = S.me, on = g && me ? ((g.x - me.x) * Math.sin(me.yaw) + (g.z - me.z) * Math.cos(me.yaw)) / (Math.hypot(g.x - me.x, g.z - me.z) + 14) : 0, k = g ? clamp(g.k) * ease((on - .12) / .5) : 0; /* it lets go once the thing is no longer in front of you */ this.look = (this.look || 0) + (k - (this.look || 0)) * (1 - Math.exp(-dt * 5)); if (g) this.lastG = g; if (this.lastG && this.look > .01) v.gaze = { x: this.lastG.x, y: this.lastG.y, z: this.lastG.z, k: this.look }; else v.gaze = null; if (!g && this.look < .01) this.eye = null; }
    if (W.stalk) { this.st = (this.st || 0) - dt; if (this.st <= 0) { const k = clamp(W.stalk.k ?? 1); this.st = .62 - .30 * k; this.snd.under(k * Math.max(0, 1 - gap(W.stalk, S.me || W.stalk) / 260)); } }
  }
  /** sand runs off anything that big when it leaves the ground */
  pour(v, dt) { if (dt <= 0) return; const T = v.terrain, G = v.air.grains, P = v.air.puffs; for (const w of this.W.worms) { if (!w.eats || w.state !== 'ride' || v.near(w.x, w.z) > 460) continue; this.pr = (this.pr || 0) + dt * 90 * v.q.rate; let g = 0; while (this.pr > 1 && g++ < 14) { this.pr--; const i = Math.random() * Math.min(w.segs, 130) | 0, x = w.px[i], z = w.pz[i], y = w.py[i], h = y - T.height(x, z); if (h < w.r * 1.1) continue; const o = (Math.random() - .5) * w.r * 1.7, fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), n = 5 + 6 * (1 - i / 130); for (let k = 0; k < n; k++) G.add(x + fz * o + Math.random() * 2 - 1, y - w.r * (.55 + .4 * Math.random()), z - fx * o + Math.random() * 2 - 1, fx * w.speed * .35 + Math.random() * 3 - 1.5, -2 - 3 * Math.random(), fz * w.speed * .35 + Math.random() * 3 - 1.5, 1.3 + Math.random(), .07, .03, .9); if (g % 2) P.add(x + fz * o, y - w.r * .8, z - fx * o, fx * w.speed * .3, -3, fz * w.speed * .3, 2.2, w.r * .16, w.r * .5, .28); } } }
  /** slow the world to k for so many real seconds */
  slowmo(k, sec) { this.slowTo = k; this.slowT = sec; }
  after(sec, f) { this.late.push({ t: sec, f }); }
  /** keep the drums up, 0 to 1 */
  heat(k) { const a = this.x.audio; if (a.heat !== undefined) a.heat = Math.max(a.heat, k); }
  /** a curtain: 'black' or 'white', how much of it, and how many seconds it takes */
  veil(k, sec = .5, tone = '#0c0605') { const e = $('veil'); if (k) e.style.background = tone === 'white' ? '#fff4e2' : tone; e.style.transition = sec ? `opacity ${sec}s ease-in-out` : 'none'; e.style.opacity = k; }
  /** how broken the ring is, 0 to 1 */
  ring(k) { U.uRing.value = k; }
  /** clear the picture: no numbers, no map, just what is in front of you */
  clean(b) { if (this.isClean !== !!b) { this.isClean = !!b; $('hud').classList.toggle('off', !!b); } }

  // ---------- voices ----------
  voices(dt) { const L = $('line'); this.lineT -= dt; if (this.lineT > 0) return; if (this.queue.length && this.phase === 'play' && this.lineT < -.25) { const e = this.queue.shift(); L.firstElementChild.textContent = e.who || ''; L.lastElementChild.textContent = e.text; L.classList.add('on'); this.lineT = Math.max(2.1, .9 + e.text.length * .052); } else L.classList.remove('on'); }

  // ---------- the end ----------
  ended(e) {
    const { x, S } = this, me = S.me; this.c.record(this.ride, S.over); this.queue.length = 0; if (me.state !== 'ride') return; // thrown: the cut-scene plays first, then fell()
    this.phase = 'wait'; me.grace = 99; me.stun = 0; me.auto = { skill: 1, greed: .2, rage: 0, lane: 0, t: 0, want: me.yaw, boost: false }; this.slowmo(e.won ? .32 : .22, 1.5); if (e.won) x.audio.chime(9); this.ride.closing?.(this, e); const hold = e.won ? this.ride.hold ?? 1.5 : 1.15; this.after(hold, () => { if (this.gone) return; x.view.star = me; x.view.orbit = 0; x.view.oa = 0; this.card(); });
  }
  card() {
    const { x, ride: R, S } = this, o = S.over || { won: false, medals: [] }, won = o.won, prog = this.c.of(R), dark = won && R.dark; this.phase = 'card'; if (!(won && R.keep)) x.view.free = null; if (x.me) x.setMe(null); x.hud.show(false); x.hud.dim(false); $('skip').hidden = $('touch').hidden = true; $('line').classList.remove('on');
    const fail = R.fails?.[o.why] || R.fail || ['Thrown', '']; $('card').className = dark ? 'dark' : ''; $('cdTitle').textContent = won ? R.done || R.title : fail[0]; const L = won ? R.after : [fail[1]]; [$('cdA'), $('cdB')].forEach((p, i) => { p.textContent = L[i] || ''; p.hidden = !L[i]; p.className = won ? 'slow' : ''; p.style.animationDelay = won ? `${(dark ? 1.1 : .3) + i * (dark ? 2.4 : 1.1)}s` : ''; });
    const M = $('cardMedals'); M.textContent = ''; M.hidden = !won || !R.medals; if (won) (R.medals || []).forEach(([name], i) => { const li = document.createElement('li'), h = document.createElement('i'); const got = o.medals[i] || prog.medals & 1 << i; li.className = got ? 'on' : ''; h.className = 'hex' + (got ? ' on' : ''); h.style.animationDelay = `${(dark ? 5.6 : 2.2) + i * .22}s`; li.append(h, name); M.append(li); });
    const next = this.c.next(R); const skip = !won && prog.tries >= 3 && !prog.medals && next; $('cdNote').textContent = won ? this.c.news(R) : ''; $('cdNote').hidden = !$('cdNote').textContent; const N = $('cdNext'); N.hidden = won ? !next : !skip; N.firstElementChild.textContent = won ? 'Next ride' : 'Skip this ride'; N.className = won ? 'go' : 'go quiet'; $('cdAgain').className = won ? 'go quiet' : 'go'; $('cdAgain').firstElementChild.textContent = won ? 'Again' : 'Again'; $('card').hidden = false; (won && next ? N : $('cdAgain')).focus({ preventScroll: true }); this.snd.hush(dark ? 1 : 0);
  }
}
