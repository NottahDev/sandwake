// One ride's script: a clock, the counts every ride needs, and a few verbs. Runs in Node, so it can be tested without a browser.
import { TICK, POWERS } from '../sim/config.js';

export const COAT = '#d8482b'; // whatever you are riding, the coat is the coat

export class Script {
  constructor(ride) {
    this.ride = ride; this.ease = 0; /* how many times running you have failed this one, up to three: a ride may be a little kinder, and never says so */ this.W = this.me = null; this.over = null; this.won = false; this.from = null; this.t = 0; this.jobs = []; this.seen = new Set(); this.st = ride.state ? ride.state() : {};
    this.bumps = this.nudges = this.unseated = this.ate = this.smashed = this.dodged = this.hits = this.air = this.best = 0; this.skim = {}; this.skimT = 0; // counts of what the rider has done
  }
  who(name) { return this.W.worms.find(w => w.name === name); }

  // ---------- setting up ----------
  casting(W) { this.W = W; for (const c of this.ride.cast || []) { const w = W.add(c.name, c.livery ?? 0, { ...W.brain(), ...(c.brain || {}) }); w.role = c; if (c.look) w.livery = { ...w.livery, ...c.look }; for (const k of ['girth', 'hang', 'eats', 'empty', 'tag', 'pilot', 'pace']) if (c[k] !== undefined) w[k] = c[k]; } }
  setup(W) {
    this.W = W; const me = this.me = W.worms[0], s = this.ride.start; me.livery = { ...me.livery, ...(this.ride.worm || {}), cloth: COAT }; if (s) { me.spawn(W, s[0], s[1], s[2], s[3] ?? 30); me.speed = 0; }
    for (const w of W.worms) if (w.role?.at) { const [x, z, yaw] = w.role.at; w.spawn(W, x, z, yaw, w.role.mass ?? 60); } else if (w.role?.wait) { w.state = 'gone'; w.stateT = 0; w.out = true; } // waits in the wings: S.enter() brings it on
    this.ride.setup?.(W, this); W.phase = this.ride.count ? 'count' : 'run'; W.runT = W.time;
  }
  /** bring someone on who was waiting in the wings */
  enter(w, x, z, yaw, mass = w.role?.mass ?? 60) { w.out = false; w.spawn(this.W, x, z, yaw, mass); w.grace = 1.2; this.W.emit('spawn', { id: w.id, x, z, yaw, mass }); return w; }

  /** gone between one frame and the next: only ever on a cut */
  vanish(w) { w.state = 'gone'; w.out = true; this.W.emit('vanish', { id: w.id }); }

  // ---------- verbs ----------
  say(who, text) { this.W.emit('say', { who, text }); }
  hint(text, small = '', ms = 3600) { this.W.emit('note', { toast: text, small, ms }); }
  big(text) { this.W.emit('note', { big: text }); }
  beat(name, d = {}) { this.W.emit('beat', { name, ...d }); }
  at(sec, f) { this.jobs.push({ t: this.t + sec, f }); }
  every(sec, f) { this.jobs.push({ t: this.t + sec, f, every: sec }); }
  /** a place to start again from */
  check(name) { this.W.emit('check', { name }); }
  /** true the first time it is asked with this key and the condition holds */
  once(key, ok = true) { if (!ok || this.seen.has(key)) return false; this.seen.add(key); return true; }
  win(why = '') { this.end(true, why); }
  fail(why = '') { this.end(false, why); }
  end(won, why) { if (this.over) return; this.won = won; this.over = { won, why, t: this.t, medals: [] }; this.over.medals = (this.ride.medals || []).map(m => won && !!m[1](this, this.W)); this.W.emit('chapter', { won, why }); }

  /** undo a fall: whatever just threw the rider only knocks them into the air, and they get some of their buckles back */
  save(e, grip = 3) { const w = this.W.worms[e.id], E = this.W.events, i = E.indexOf(e); if (i >= 0) E.splice(i, 1); w.state = 'ride'; w.stateT = 9; w.grace = 2.2; w.grip = Math.min(w.full, grip); w.gripT = 0; w.vy = 12; w.y += .4; w.grounded = false; w.stun = 0; this.W.emit('clang', { id: w.id, x: w.x, y: w.y, z: w.z, coat: true }); }

  // ---------- every tick, after the world has moved ----------
  step(W, dt = TICK) {
    if (W.phase === 'count' && !this.ride.count) return; const me = this.me;
    if (!this.over) for (const e of [...W.events]) {
      if (e.id === me.id) { if (e.type === 'bump') { if (e.cost === 0) this.nudges++; else this.bumps++; } if (e.type === 'salt') this.ate += e.v; if (e.type === 'dodge') this.dodged++; if (e.type === 'hit') this.hits++; if (e.type === 'break') this.smashed++; if (e.type === 'land') this.air = Math.max(this.air, e.air); }
      if (e.type === 'death' && e.id !== me.id && e.by === me.id) this.unseated++;
      if (e.type === 'death' && e.id === me.id) { if (!this.ride.fell?.(W, this, e)) this.fail(e.how); }
      this.ride.event?.(W, this, e);
    }
    if (W.phase === 'count') return; this.t += dt; this.best = Math.max(this.best, me.len || 0);
    if (me.state === 'ride' && me.skim > .5 && me.skimId >= 0) { const n = W.worms[me.skimId]?.name; this.skim[n] = (this.skim[n] || 0) + dt; this.skimT += dt; }
    for (const j of this.jobs) if (this.t >= j.t && !j.dead) { if (j.every) j.t += j.every; else j.dead = true; j.f(); } if (this.jobs.some(j => j.dead)) this.jobs = this.jobs.filter(j => !j.dead);
    if (!this.over) { const n = W.events.length; this.ride.step?.(W, this, dt); if (!this.over && this.me === me && me.state !== 'ride') { const e = W.events.slice(n).find(e => e.type === 'death' && e.id === me.id); if (e && !this.ride.fell?.(W, this, e)) this.fail(e.how); } /* a ride can kill you too */ } else this.ride.after_?.(W, this, dt);
  }
  hud(W, me) { const h = this.ride.hud?.(W, this, me) || {}; return { rows: [], line: this.ride.objective, clock: '', big: '', sup: '', strap: this.ride.strap, ...h }; }
}

/** a ride, dressed as rules the World understands */
export function rulesOf(ride) {
  const S = new Script(ride), r = { id: 'story', story: ride, S, course: !!ride.course, laps: ride.laps ?? 99, count: true, respawns: false, wait: ride.wait ?? 1e9, diet: ride.diet ?? 1, odds: ride.odds, salt: ride.salt, strap: ride.strap /* false: nothing in this ride can shake you off, so there is no strap to look at */,
    cast: W => S.casting(W), setup: W => S.setup(W), step: (W, dt) => S.step(W, dt), hud: (W, me) => S.hud(W, me) };
  if (ride.map) r.map = W => ride.map(W, S); if (ride.goal) r.goal = (W, w, b) => ride.goal(W, S, w, b); if (ride.drive) r.drive = (W, w, b) => ride.drive(W, S, w, b); if (ride.place) r.place = (W, w) => ride.place(W, S, w); if (ride.sort) r.sort = (a, b) => ride.sort(S, a, b);
  return r;
}
export { POWERS };
