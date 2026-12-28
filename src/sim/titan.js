// How the big one moves. It swims: under the sand, out of it, and back in. Pure steering, so any mode can use it.
import { RIDE } from './config.js';
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const IT = { name: 'It', shell: '#7d6650', hide: '#8d4438', glow: '#ffb347', cloth: '#d8482b' };

/** put it under the sand at x, z, facing yaw, ready for anything */
export function sink(W, w, x, z, yaw, deep = 30) {
  w.hang = .1; w.eats = true; w.livery = { ...IT, cloth: w.livery.cloth }; w.spawn(W, x, z, yaw, w.role?.mass ?? 900); w.grace = 0; w.swim = true; w.vy = 0; w.grounded = false;
  for (let i = 0; i < w.py.length; i++) w.py[i] -= deep; w.y -= deep; w.input = { steer: 0, boost: false, use: false }; w.pilot = rest; w.cruise = deep; return w;
}
/** something that size bridges the dips: smooth its line so no plate stabs up through a crest */
export function drape(w) { const p = w.py.slice(), n = p.length; for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 14); k <= Math.min(n - 1, i + 14); k++) { s += p[k]; c++; } w.py[i] = s / c; } }
/** holds its depth, swimming straight on */
export function rest(W, w) { const g = W.terrain.height(w.x, w.z), want = g - (w.cruise ?? 30); w.swim = true; w.vy = Math.max(-26, Math.min(26, (want - w.y) * 2.2)) + RIDE.gravity / 60; w.input.steer = w.aim === undefined ? 0 : Math.max(-1, Math.min(1, wrap(w.aim - w.yaw) * 2)); w.energy = 100; }
/** throw itself out of the sand, `top` metres high, and dive again on the far side */
export function leap(W, w, top = 36, then = rest) { const T = W.terrain; w.swim = true; w.vy = Math.sqrt(2 * RIDE.gravity * (T.height(w.x, w.z) - w.y + top)); w.leapT = 0; w.topped = false; w.leapS = 0; w.pilot = (W, w) => { w.swim = true; w.energy = 100; w.input.steer = 0; w.leapT += 1 / 60; const h = w.y - T.height(w.x, w.z); if (!w.topped && w.vy < 0) w.topped = true; if (w.leapS === 0 && h > -w.r * .4) { w.leapS = 1; W.emit('surface', { id: w.id, x: w.x, y: T.height(w.x, w.z), z: w.z, r: w.r, up: true }); } if (w.leapS === 1 && w.topped && h < w.r * .2) { w.leapS = 2; W.emit('surface', { id: w.id, x: w.x, y: T.height(w.x, w.z), z: w.z, r: w.r, up: false }); } if (w.topped && h < -(w.cruise ?? 30) * .8) { w.pilot = then; w.vy = Math.max(w.vy, -20); } }; return w; }
/** where it must start, and when, to come down on (x, z) heading along yaw. Returns the start point and the seconds until it lands */
export function leapPlan(W, w, x, z, yaw, top = 36) { const g = RIDE.gravity, deep = w.cruise ?? 30, v = w.speed || RIDE.base, up = Math.sqrt(2 * g * (deep + top)), t = (up + Math.sqrt(2 * g * top)) / g; return { x: x - Math.sin(yaw) * v * t, z: z - Math.cos(yaw) * v * t, t, out: (up - Math.sqrt(2 * g * top)) / g, apex: up / g }; }
/** comes up and rides the surface like anybody else */
export function surface(W, w) { w.swim = false; w.depth = Math.min(1, Math.max(0, (W.terrain.height(w.x, w.z) + w.ride() - w.y) / (w.r * 2.5))); w.burrow = 0; w.pilot = null; w.hang = .5; }
