// What holds you in the saddle. Six buckles on a strap: every bump that costs you breaks one, off the end that got hit, and the
// next one along fills up with sand while it heals. When they are all gone there is only the strap, and the next bump is the last.
// It has to be readable without being looked at, so it is big, it sits under the rider, and it jumps when something happens.
// It draws itself on its own small canvas and never touches the sim. hud.js owns one of these and calls update() every frame.
import { GRIP } from '../sim/config.js';
import './straps.css';

const SAND = [250, 232, 200], SUN = [255, 192, 74], RUST = [255, 91, 46], SALT = [75, 233, 223], WHITE = [255, 255, 255], DUSK = '#2a1713';
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const HEX = [[0, -.54], [.5, -.25], [.5, .25], [0, .54], [-.5, .25], [-.5, -.25]]; // his grip hexagon, a good deal bigger
const CUT = Array.from({ length: 12 }, (_, k) => HEX.map(([x, y], i) => [x + .035 * Math.sin(k * 7.3 + i * 2.1), y + .035 * Math.sin(k * 3.7 + i * 4.3)])); // cut by hand, out of bone: no two the same
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
/** the notes a tightening rope makes: one for each buckle that is left when it goes */
const PLUCK = [415, 330, 294, 262, 233, 208, 196];

export class Straps {
  /** $: finds things in this rider's half of the page. seat: 0 or 1, for whose gamepad to shake */
  constructor($, seat = 0) {
    this.$ = $; this.seat = seat; this.audio = null; $('grip')?.remove(); $('strap')?.remove(); // the second rider's page is a copy of the first's, strap and all
    const e = this.el = document.createElement('div'); e.id = 'strap'; e.innerHTML = '<canvas></canvas><p role="status"><b></b><small></small></p>'; $('gauge').prepend(e); this.cv = e.firstElementChild; this.c = this.cv.getContext('2d'); this.reset();
  }
  /** full: how many you can have at all. The places are always there: if somebody has been at your saddle, some of them stay empty */
  reset(full = GRIP.bumps) { const N = this.n = Math.max(full, GRIP.bumps); this.full = full; this.lost = Array.from({ length: N - full }, (_, i) => N - 1 - i); this.q = []; this.bits = []; this.nodes = Array.from({ length: N }, () => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, pop: 9, flash: 0 })); this.t = 0; this.since = 9; this.big = 0; this.acc = 0; this.up = this.low = 0; this.gleam = 9; this.beat = 0; this.lean = 0; this.dirty = true; this.w = 0; this.drawn = -1; this.young = 0; this.off = undefined; this.el.classList.remove('last'); this.say('', ''); }
  get left() { return this.n - this.lost.length; }
  say(a, b) { const p = this.el.lastElementChild; if (p.firstElementChild.textContent !== a) p.firstElementChild.textContent = a; if (p.lastElementChild.textContent !== b) p.lastElementChild.textContent = b; }
  /** where buckle i hangs when nothing is happening: three and three, so nobody has to count */
  home(i) { const N = this.n, u = i - (N - 1) / 2, x = u * 1.3 + (N > 4 ? Math.sign(u) * .42 : 0), e = (N - 1) / 2 * 1.3 + .42; return { x, y: .30 * (1 - (x / e) * (x / e)), r: -.60 * x / (e * e) }; }

  // ---------- things that happen ----------
  /** a bump, as the sim tells it. left: buckles you still have. cost: how many it took, 0 if you were the bigger one. nx, nz: which way it shoved you. view: whose eyes, to know left from right */
  hit({ left, cost, nx = 0, nz = 0, side }, view = null) {
    side ??= nx * Math.cos(view?.camYaw || 0) - nz * Math.sin(view?.camYaw || 0) > 0 ? 1 : -1; const N = this.n, lose = Math.max(0, cost ?? this.left - left), d = -side; this.since = 0; this.big = lose ? 1 : .35;
    this.nodes.forEach((n, i) => { const far = side < 0 ? i : N - 1 - i, f = Math.exp(-far * .28) * (lose ? 1 : .55); n.vx += d * 17 * f; n.vy -= 7.5 * f; n.vr += d * 5 * f; });
    if (!lose) { this.gleam = 0; this.gdir = side < 0 ? 1 : -1; this.audio?.tone(740, .16, .05, 'triangle'); this.shake(.25, 90); return; }
    for (let k = 0; k < lose && this.left - this.q.length > 0; k++) this.q.push({ t: k * .085, side }); this.shake(left ? .75 : 1, left ? 170 : 330);
  }
  /** one buckle goes */
  snap(side) {
    if (!this.left) return; const N = this.n; let i; for (i = side < 0 ? 0 : N - 1; this.lost.includes(i); i -= side); this.lost.push(i); const h = this.home(i), n = this.nodes[i], k = this.left, col = this.tint(k + 1), x = h.x + n.x, y = h.y + n.y;
    /* the pieces go off the end they came from, never across the ones you still have */ const cut = [[-.10, -.5], [.10, -.16], [-.12, .10], [.06, .5]]; for (const s of [-1, 1]) this.bits.push({ x, y, r: 0, vx: side * 2.1 + s * (1.1 + .8 * Math.random()), vy: -4.4 - 1.6 * Math.random(), vr: s * (3 + 4 * Math.random()), t: 0, life: .95, col, p: (s < 0 ? [HEX[0], ...cut, HEX[3], HEX[4], HEX[5]] : [HEX[0], ...cut, HEX[3], HEX[2], HEX[1]]) });
    for (let q = 0; q < 26; q++) { const a = Math.random() * 6.283, v = 2 + 6 * Math.random(); this.bits.push({ x, y, r: 0, vx: Math.cos(a) * v + side * 2, vy: Math.sin(a) * v - 3, vr: 0, t: 0, life: .35 + .45 * Math.random(), col: Math.random() < .5 ? SAND : [214, 168, 108], s: .018 + .03 * Math.random() }); }
    for (const m of this.nodes) m.flash = 1; const A = this.audio; if (A) { A.puff(.55, 2300, .09, 'highpass'); A.thud(.42, 150); A.tone(PLUCK[Math.min(k, 6)], .34, .13, 'triangle'); if (!k) A.tone(PLUCK[0] * 1.5, .5, .05, 'triangle', .07); }
  }
  /** a buckle healed */
  mend() { if (this.left >= this.full) return; const i = this.lost.pop(); if (i === undefined) return; this.nodes[i].pop = 0; this.nodes[i].flash = 1; this.nodes[i].vy -= 3; this.audio?.tone(PLUCK[5] * 3, .10, .05, 'triangle'); this.audio?.tone(PLUCK[5] * 4, .16, .04, 'triangle', .05); }
  /** the pad in your hands feels it too */
  shake(k, ms) { try { const P = [...(navigator.getGamepads?.() || [])].filter(p => p?.connected), two = document.body.classList.contains('split'), pad = two && P.length < 2 ? this.seat ? P[0] : null : P[this.seat]; pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * .7 }); } catch { /* a pad that cannot */ } }

  tint(k) { return k > 3 ? SAND : k > 1 ? SUN : RUST; }

  // ---------- every frame ----------
  /** me: the rider. view: whose eyes, so the edge of the picture can close in when there is nothing left. hide: the rules say grip does not matter here */
  update(me, dt, view = null, hide = false) {
    if (me.state !== 'ride') return; this.young += dt; const off = !!me.eats || !!hide || this.young < .14; /* the rules get a moment to say whether there is a strap at all */ if (off !== this.off) { this.off = off; this.el.hidden = off; } if (off) return; /* nothing can shake you: no strap */ if (me.full && me.full !== this.full) this.reset(me.full); const N = this.n; this.t += dt; this.since += dt; this.gleam += dt; for (const q of this.q) q.t -= dt; while (this.q.length && this.q[0].t <= 0) this.snap(this.q.shift().side);
    const g = clamp(me.grip ?? N, 0, this.full), k = this.left - this.q.length; this.low = g < k ? this.low + dt : 0; this.up = g > k ? this.up + dt : 0; if (this.low > .06) { this.q.push({ t: 0, side: Math.random() < .5 ? -1 : 1 }); this.low = 0; this.since = Math.min(this.since, .05); this.big = Math.max(this.big, .6); } if (this.up > .22) { this.mend(); this.up = 0; } // whatever the rules say is true, even if nobody told us how it happened
    this.heal = g < this.full && this.left < this.full ? clamp(1 - (me.gripT ?? 0) / GRIP.recover) : 0; this.iron = me.iron > 0;
    const last = !this.left; if (last !== this.was) { this.was = last; this.el.classList.toggle('last', last); if (last) this.say('Barely hanging on', 'One more bump throws you off'); }
    if (last) { this.beat -= dt; if (this.beat <= 0) { this.beat = .86; this.pulse = 1; this.audio?.thud(.26, 56); } this.pulse = Math.max(0, (this.pulse || 0) - dt * 2.1); if (view) view.hurt = Math.max(view.hurt, calm ? .3 : .22 + .34 * this.pulse); } else this.beat = 0;
    this.lean += ((me.yawRate || 0) - this.lean) * (1 - Math.exp(-dt * 6)); this.acc = Math.min(.1, this.acc + dt); const h = 1 / 120, L = this.nodes; let live = 0; while (this.acc >= h) { this.acc -= h; for (let i = 0; i < N; i++) { const n = L[i], a = L[i - 1] || Z, b = L[i + 1] || Z; n.vx += (780 * (a.x + b.x - 2 * n.x) - 150 * (n.x - this.lean * .10) - 8.5 * n.vx) * h; n.vy += (780 * (a.y + b.y - 2 * n.y) - 190 * n.y - 8.5 * n.vy) * h; n.vr += (-210 * n.r - 8 * n.vr) * h; } for (const n of L) { n.x += n.vx * h; n.y += n.vy * h; n.r += n.vr * h; } }
    for (const n of L) { n.pop += dt; n.flash = Math.max(0, n.flash - dt * 3.2); live += Math.abs(n.vx) + Math.abs(n.vy) + n.flash; } for (const b of this.bits) { b.t += dt; b.vy += 21 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; } if (this.bits.length) this.bits = this.bits.filter(b => b.t < b.life);
    const sway = live > .08, busy = this.since < 1.2 || this.bits.length || this.gleam < .8 || last || L.some(n => n.pop < .5); if (busy || this.t - this.drawn > (sway ? .032 : .2) || /* a strap that only swings is drawn thirty times a second, and one that hangs still hardly ever */ this.sw !== innerWidth || this.sh !== innerHeight) { this.drawn = this.t; this.draw(); }
  }
  /** how much bigger it is right now: up fast, held long enough to see, then back */
  swell() { const t = this.since; if (calm) return 1; const k = t < .05 ? t / .05 : t < .42 ? 1 : clamp(1 - (t - .42) / .5); return 1 + .36 * this.big * k * k * (3 - 2 * k); }
  size() { this.sw = innerWidth; this.sh = innerHeight; const w = this.$('gauge').clientWidth; if (!w) return false; const s = this.s = clamp(w / 440 * 43, 21, 46) * (this.$('gauge').closest('.half') ? .86 : 1), W = Math.ceil(s * 15), H = Math.ceil(s * 5.4), p = Math.min(2, window.devicePixelRatio || 1); if (this.W !== W || this.H !== H || this.p !== p) { this.W = W; this.H = H; this.p = p; this.cv.width = W * p; this.cv.height = H * p; this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px'; this.el.style.setProperty('--strap', Math.round(s * 1.25) + 'px'); } return true; }
  draw() {
    if ((this.sw !== innerWidth || this.sh !== innerHeight || !this.s) && !this.size()) return; const { c, s, W, H, p, n: N } = this, k = this.left, sw = this.swell(), P = this.nodes.map((n, i) => { const h = this.home(i); return { x: h.x + n.x, y: h.y + n.y - .15, r: h.r + n.r }; }), e = this.home(N - 1), end = e.x + 1.05, sag = -.22;
    c.setTransform(p, 0, 0, p, 0, 0); c.clearRect(0, 0, W, H); c.setTransform(p * s * sw, 0, 0, p * s * sw, W / 2 * p, (H / 2 - s * .22 * (sw - 1)) * p); c.lineJoin = 'round'; c.lineCap = 'round';
    // the strap: a line through every buckle, tied off at both ends. Bare, it is what the words hang from
    const bare = !k, up = bare ? -.86 : 0, Q = [[-end, sag + up], ...P.map((q, i) => [q.x, (bare ? q.y * .55 : q.y) + up + (bare ? .05 * Math.sin(this.t * 46 + i * 1.7) : 0)]), [end, sag + up]], line = () => { c.beginPath(); c.moveTo(...Q[0]); for (let i = 0; i < Q.length - 1; i++) { const a = Q[Math.max(0, i - 1)], b = Q[i], d = Q[i + 1], e = Q[Math.min(Q.length - 1, i + 2)]; c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]); } };
    line(); c.strokeStyle = '#2a1713e0'; c.lineWidth = bare ? .19 : .29; c.stroke(); line(); c.strokeStyle = bare ? css(mix(RUST, WHITE, .35 * (this.pulse || 0))) : '#8a5836'; c.lineWidth = bare ? .085 : .175; c.stroke(); if (!bare) { line(); c.setLineDash([.12, .14]); c.strokeStyle = '#f0d3a4'; c.lineWidth = .035; c.stroke(); c.setLineDash([]); }
    for (const x of [-end, end]) { c.beginPath(); c.arc(x, sag + up, .15, 0, 7); c.fillStyle = DUSK; c.fill(); c.beginPath(); c.arc(x, sag + up, .085, 0, 7); c.fillStyle = bare ? css(RUST) : '#f3d9ae'; c.fill(); }
    if (!bare) P.forEach((q, i) => { const gone = this.lost.includes(i), n = this.nodes[i]; c.save(); c.translate(q.x, q.y); c.rotate(q.r); gone ? this.socket(c, i === this.lost[this.lost.length - 1] ? this.heal : 0) : this.buckle(c, k, n, i); c.restore(); });
    for (const b of this.bits) { const a = clamp((b.life - b.t) / (b.life * .45)); c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.globalAlpha = a; if (b.p) { c.beginPath(); b.p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.strokeStyle = DUSK; c.lineWidth = .15; c.stroke(); c.fillStyle = css(mix(b.col, WHITE, clamp(1 - b.t * 5))); c.fill(); } else { c.fillStyle = css(b.col); c.fillRect(-b.s, -b.s, b.s * 2, b.s * 2); } c.restore(); }
  }
  hex(c, k = 1, H = HEX) { c.beginPath(); H.forEach(([x, y], i) => i ? c.lineTo(x * k, y * k) : c.moveTo(x * k, y * k)); c.closePath(); }
  /** a plate of bone with a rivet through it. A dark edge all round: it has to read over pale sand and over a glowing worm */
  buckle(c, k, n, i) {
    const pop = n.pop < .34 ? .4 + .6 * (1 + 1.9 * Math.pow(n.pop / .34 - 1, 3) + .9 * Math.pow(n.pop / .34 - 1, 2)) : 1, H = CUT[i % 12]; c.scale(pop, pop); let col = mix(this.tint(k), WHITE, n.flash * .85); const g = this.gleam * 9 - (this.gdir > 0 ? i : this.n - 1 - i); if (g > 0 && g < 3) col = mix(col, SALT, 1 - g / 3); if (this.iron) col = mix(col, SALT, .55); const low = mix(col, [112, 62, 34], .46), P = (...p) => { c.beginPath(); p.forEach(([x, y], j) => j ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
    this.hex(c, 1, H); c.strokeStyle = '#2a1713ee'; c.lineWidth = .21; c.stroke(); c.fillStyle = css(col); c.fill();
    P(H[4], H[3], H[2], [H[2][0], H[2][1] - .20], [.02 * Math.sin(i * 5), .29], [H[4][0], H[4][1] - .20]); c.fillStyle = css(low); c.fill(); // light from above and a little to the left, like everything else out here
    c.beginPath(); c.moveTo(H[4][0] + .06, H[4][1] - .24); c.lineTo(H[5][0] + .06, H[5][1] + .03); c.lineTo(H[0][0], H[0][1] + .07); c.strokeStyle = css(mix(col, WHITE, .6)); c.lineWidth = .05; c.stroke();
    const y = -.09; c.beginPath(); c.arc(0, y, .115, 0, 7); c.fillStyle = css(mix(col, [84, 42, 24], .78)); c.fill(); c.beginPath(); c.arc(-.02, y - .025, .055, 0, 7); c.fillStyle = css(mix(col, WHITE, .25)); c.fill();
  }
  /** where one was. It fills with sand from the bottom while it heals */
  socket(c, f) {
    this.hex(c, .86); c.fillStyle = '#1f0f0bc4'; c.fill(); if (f > 0) { c.save(); this.hex(c, .74); c.clip(); const y = .42 - .84 * f; c.beginPath(); c.moveTo(-.5, y + .06); c.quadraticCurveTo(0, y - .12, .5, y + .06); c.lineTo(.5, .6); c.lineTo(-.5, .6); c.closePath(); c.fillStyle = '#e9b368'; c.fill(); c.strokeStyle = '#ffe9c8'; c.lineWidth = .045; c.beginPath(); c.moveTo(-.5, y + .06); c.quadraticCurveTo(0, y - .12, .5, y + .06); c.stroke(); if (f < .95) { c.fillStyle = '#ffdfa6'; c.fillRect(-.025, -.6, .05, y + .56); } c.restore(); } this.hex(c, .86); c.strokeStyle = '#ffe9c89c'; c.lineWidth = .055; c.stroke();
  }
}
const Z = { x: 0, y: 0 };
