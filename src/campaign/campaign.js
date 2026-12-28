// The campaign: a map, ten rides, and what you have done so far. main.js makes one of these and calls mount().
import './campaign.css';
import { World } from '../sim/world.js';
import { RIDES, rulesOf } from './rides.js';
import { Stage } from './stage.js';
import { Sound } from './sound.js';
import { drawMap } from './map.js';
const $ = i => document.getElementById(i), ALL = new URLSearchParams(location.search).get('rides') === 'all';
const HTML = `
<section id="story" hidden><div id="stLeft"><h2>The coat</h2><ol id="stRides"></ol><p id="stSay"></p><div class="row"><button id="stGo" class="go"><b>Ride</b></button><button id="stBack" class="go quiet"><b>Back</b></button></div></div><canvas id="stMap" aria-label="Map of the desert"></canvas></section>
<section id="brief" hidden><small id="brTag"></small><h2 id="brTitle"></h2><p id="brA"></p><p id="brB"></p><i>Press space or click to ride</i></section>
<div id="veil"></div>
<div id="line" aria-live="polite"><b></b><span></span></div>
<section id="card" hidden><h2 id="cdTitle"></h2><p id="cdA"></p><p id="cdB"></p><ul id="cardMedals"></ul><p id="cdNote" class="note"></p><div class="row"><button id="cdNext" class="go"><b>Next ride</b></button><button id="cdAgain" class="go quiet"><b>Again</b></button><button id="cdMap" class="go quiet"><b>The map</b></button></div></section>`;

export class Campaign {
  /** x: what main.js lends us (view, hud, audio, terrain, store, begin, setMe, menu ...) */
  constructor(x) { this.x = x; this.rides = RIDES; this.snd = new Sound(x.audio); this.save = x.store.get('story', {}); this.sel = 0; this.since = 0; this.stage = null; }
  mount() {
    const t = document.createElement('template'); t.innerHTML = HTML.trim(); document.body.insertBefore(t.content, $('load')); const b = document.createElement('button'); b.id = 'goStory'; b.className = 'go'; b.innerHTML = '<b>Campaign</b><span>Ten rides. You fall off in the first.</span>'; b.onclick = () => this.map(); $('goOpen').after(b); if (window.CGS) { CGS.rides = RIDES.map(r => r.id); CGS.ride = (id, o) => this.demo(id, o); }
    $('stGo').onclick = () => this.play(RIDES[this.sel]); $('stBack').onclick = () => this.close(); $('brief').onclick = () => { this.x.audio.start(); if (this.stage?.phase === 'brief') this.stage.go(); }; $('cdAgain').onclick = () => this.play(this.stage.ride, true); $('cdMap').onclick = () => this.map(this.stage.ride.n - 1); $('cdNext').onclick = () => { const n = this.next(this.stage.ride); if (!this.of(this.stage.ride).won) { this.put(this.stage.ride, { skipped: 1 }); } this.play(n); };
    const M = $('stMap'), hit = e => { const r = M.getBoundingClientRect(), k = M.width / r.width; return M.hit?.((e.clientX - r.left) * k, (e.clientY - r.top) * k) ?? -1; }; M.onclick = e => { const i = hit(e); if (i >= 0 && this.open(i)) this.pick(i); }; M.ondblclick = e => { const i = hit(e); if (i >= 0 && this.open(i)) this.play(RIDES[i]); }; M.onpointermove = e => { const i = hit(e); M.style.cursor = i >= 0 && this.open(i) ? 'pointer' : ''; };
    addEventListener('keydown', e => { if ($('story').hidden || e.timeStamp < this.since) return; /* the key that opened the map is not for the map */ const d = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[e.code]; if (d) { e.preventDefault(); let i = this.sel + d; if (i >= 0 && i < RIDES.length && this.open(i)) this.pick(i, true); } if (e.code === 'Escape') this.close(); if ((e.code === 'Enter' || e.code === 'Space') && !e.target.closest?.('#stBack')) { e.preventDefault(); this.play(RIDES[this.sel]); } });
  }

  // ---------- what you have done ----------
  of(r) { return { medals: 0, tries: 0, won: 0, t: 0, ...(this.save[r.id] || {}) }; }
  put(r, d) { this.save[r.id] = { ...this.of(r), ...d }; this.x.store.set('story', this.save); }
  record(r, o) { const p = this.of(r); if (o.won) { let m = p.medals; o.medals.forEach((g, i) => { if (g) m |= 1 << i; }); this.fresh = !p.won; this.put(r, { won: 1, tries: 0, medals: m, t: p.t ? Math.min(p.t, o.t) : o.t }); } else this.put(r, { tries: p.tries + 1 }); }
  open(i) { return ALL || i === 0 || (p => p.won || p.skipped)(this.of(RIDES[i - 1])); }
  next(r) { return RIDES[r.n] || null; }
  news(r) { return this.fresh && r.gift ? r.gift : ''; }
  /** colours you have earned, for the title screen: indexes into EARNED in config.js */
  earned() { return ['manners', 'knots', 'ring'].map((id, i) => ALL || this.save[id]?.won ? i : -1).filter(i => i >= 0); }

  // ---------- screens ----------
  map(sel) {
    this.stage?.leave(); this.stage = null; this.x.menu(); $('title').hidden = true; $('story').hidden = false; this.since = performance.now(); let far = 0; RIDES.forEach((_, i) => { if (this.open(i)) far = i; }); const L = $('stRides'); L.textContent = '';
    RIDES.forEach((r, i) => { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), h = document.createElement('div'); n.textContent = r.free ? '\u2022' : r.n; s.textContent = this.open(i) ? r.title : '. . .'; h.className = 'hexes'; const m = this.of(r).medals; for (let k = 0; k < (r.medals || []).length; k++) { const q = document.createElement('i'); q.className = 'hex' + (m & 1 << k ? ' on' : ''); h.append(q); } b.disabled = !this.open(i); b.onclick = () => { if (this.sel === i && b.getAttribute('aria-current') === 'true') this.play(r); else this.pick(i); }; b.append(n, s, h); li.append(b); L.append(li); });
    this.pick(sel !== undefined && this.open(sel) ? sel : far); clearInterval(this.tick); const t0 = performance.now(), draw = () => { if ($('story').hidden) { clearInterval(this.tick); return; } drawMap($('stMap'), this.x.terrain, RIDES.map((r, i) => ({ at: r.at, done: !!this.of(r).won, open: this.open(i), free: r.free })), this.sel, (performance.now() - t0) / 1000); }; draw(); this.tick = setInterval(draw, 110); document.fonts?.ready.then(draw);
  }
  pick(i, focus) { this.sel = i; [...$('stRides').children].forEach((li, k) => li.firstElementChild.setAttribute('aria-current', k === i)); const r = RIDES[i], s = $('stSay'); s.textContent = r.before[0]; const m = document.createElement('small'), p = this.of(r); m.textContent = p.won ? (r.medals || []).map(([n], k) => p.medals & 1 << k ? '' : n).filter(Boolean).length ? 'Still to do: ' + (r.medals || []).map(([n], k) => p.medals & 1 << k ? '' : n).filter(Boolean).join('. ') + '.' : 'All done.' : r.objective + '.'; s.append(m); if (focus) $('stRides').children[i].firstElementChild.focus({ preventScroll: true }); }
  close() { $('story').hidden = true; $('title').hidden = false; }
  /** for tests and recordings: jump into a ride with a test rider in the saddle. CGS.ride('ring') */
  demo(id, { auto = true, brief = false, from = null } = {}) { const r = RIDES.find(r => r.id === id || r.n === +id); this.play(r); if (from) { this.check = from; this.play(r, true); } else if (!brief) this.stage.go(); this.auto = auto; return RIDES.map(r => r.id); }
  play(r, again = false) {
    const x = this.x; this.auto = false; if (!again || this.checkOf !== r.id) { this.check = null; this.checkOf = r.id; } this.stage?.leave(); $('story').hidden = $('card').hidden = true; x.audio.start(); const rules = rulesOf(r); rules.S.from = this.check; rules.S.ease = Math.min(3, this.of(r).tries); const W = new World({ mode: 'story', rules, bots: 0, terrain: x.terrain, match: Math.random() * 1e6 | 0, players: [{ name: x.name(), livery: x.livery() }] }); const st = this.stage = new Stage(this, r, W, rules.S, again); const up = W.events.filter(e => e.type === 'mount'); W.events.length = 0; x.begin(W, rules.S.me || W.worms[0], 'story', st); st.start(); for (const e of up) st.event(e); return W; // starting from a checkpoint you may already be on something else
  }
}
