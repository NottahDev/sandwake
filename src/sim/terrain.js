// The desert: one analytic dune field baked to a heightmap, shared by simulation and renderer.
import { SIZE, GRID, WIND, SUN, WORLD_R, GATES } from './config.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) { const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
const fbm = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= .5; } return s; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Track {
  constructor(seed) {
    const r = rng(seed * 7 + 3), P = []; const n = GATES;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rad = 455 + 190 * Math.sin(i * 2.1 + 1) * (.6 + .4 * r()) + 50 * (r() - .5); P.push([Math.cos(a) * rad * 1.1, Math.sin(a) * rad]); }
    this.pts = []; const at = i => P[(i + n) % n]; const S = 40;
    for (let i = 0; i < n; i++) for (let s = 0; s < S; s++) { const t = s / S, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); const f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); this.pts.push([f(0), f(1)]); }
    this.gates = P.map((p, i) => { const a = this.pts[(i * S + S * n - 1) % (S * n)], b = this.pts[(i * S + 1) % (S * n)]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: p[0], z: p[1], dx: dx / l, dz: dz / l }; });
    let L = 0; for (let i = 0; i < this.pts.length; i++) { const a = this.pts[i], b = this.pts[(i + 1) % this.pts.length]; L += Math.hypot(a[0] - b[0], a[1] - b[1]); } this.length = L;
  }
  dist(x, z) { let m = 1e9; for (let i = 0; i < this.pts.length; i += 2) { const p = this.pts[i], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); }
}

export class Terrain {
  constructor(seed = 11) {
    this.track = new Track(seed); this.n = GRID; this.cell = SIZE / GRID; const n = GRID;
    const h = this.h = new Float32Array(n * n);
    // coarse distance-to-track field so the course itself is a little gentler
    const D = 96, df = new Float32Array(D * D); for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) df[j * D + i] = this.track.dist((i / (D - 1) - .5) * SIZE, (j / (D - 1) - .5) * SIZE);
    const td = (x, z) => { const u = Math.min(D - 1.001, Math.max(0, (x / SIZE + .5) * (D - 1))), v = Math.min(D - 1.001, Math.max(0, (z / SIZE + .5) * (D - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j; return (df[j * D + i] * (1 - a) + df[j * D + i + 1] * a) * (1 - b) + (df[(j + 1) * D + i] * (1 - a) + df[(j + 1) * D + i + 1] * a) * b; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * this.cell - SIZE / 2, z = (j + .5) * this.cell - SIZE / 2; h[j * n + i] = this.shape(x, z, td(x, z)); }
    this.settle(3);
    this.bakeSun();
  }
  shape(x, z, td) {
    const u = x * WIND.x + z * WIND.z, v = -x * WIND.z + z * WIND.x;
    const calm = .62 + .38 * smooth(25, 130, td), rim = smooth(WORLD_R + 20, WORLD_R + 260, Math.hypot(x, z));
    const dune = (u, v, L, lee, seed) => { const w = u + 62 * (L / 190) * fbm(v / (L * 1.25) + seed, u / (L * 3.2), 3) + 16 * noise(v / 60 + seed, u / 90) * (L / 190); let p = w / L; p -= Math.floor(p); const s = 1 - lee; return p < s ? (.5 - .5 * Math.cos(Math.PI * Math.pow(p / s, 1.12))) * .62 + .38 * p / s : (q => 1 - q * q * (3 - 2 * q) * .35 - q * .65)((p - s) / lee); };
    const ampA = 23 * (.35 + .85 * smooth(-.35, .4, fbm(x / 420 + 3, z / 420 + 8, 2))), ampB = 4.6 * smooth(-.3, .35, fbm(x / 170 + 30, z / 170, 2));
    let y = ampA * dune(u, v, 196, .165, 1.7) * calm + ampB * dune(u * .98 + v * .2, v, 64, .24, 9.1) * (calm * .8 + .2);
    y += 11 * fbm(x / 520 + 40, z / 520 + 12, 2) + .9 * fbm(x / 26, z / 26, 3);
    return y + rim * (34 + 26 * dune(u, v, 260, .22, 4));
  }
  // let over-steep sand slide to the angle of repose, which gives crisp crests and clean slip faces
  settle(iter) { const n = this.n, h = this.h, max = Math.tan(33 * Math.PI / 180) * this.cell; for (let k = 0; k < iter * 4; k++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const o = j * n + i; for (const q of [1, -1, n, -n]) { const d = h[o] - h[o + q] - max; if (d > 0) { h[o] -= d * .24; h[o + q] += d * .24; } } } }
  // height of the sun's shadow plane above every texel: anything below it is in shade
  bakeSun() {
    const n = this.n, h = this.h, s = this.shade = new Float32Array(n * n); const l = Math.hypot(SUN.x, SUN.z), dx = SUN.x / l, dz = SUN.z / l, tan = SUN.y / l;
    const major = Math.abs(dx) > Math.abs(dz), step = 1 / Math.max(Math.abs(dx), Math.abs(dz)), sx = dx * step, sz = dz * step, drop = tan * step * this.cell;
    const fwd = (major ? dx : dz) > 0; // walk from the sun outwards
    for (let a = 0; a < n; a++) { const A = fwd ? n - 1 - a : a; for (let b = 0; b < n; b++) { const i = major ? A : b, j = major ? b : A, o = j * n + i; const pi = i + sx, pj = j + sz; let v = -1e3; if (pi >= 0 && pj >= 0 && pi < n - 1 && pj < n - 1) { const i0 = pi | 0, j0 = pj | 0, fu = pi - i0, fv = pj - j0; const g = (t) => (t[j0 * n + i0] * (1 - fu) + t[j0 * n + i0 + 1] * fu) * (1 - fv) + (t[(j0 + 1) * n + i0] * (1 - fu) + t[(j0 + 1) * n + i0 + 1] * fu) * fv; v = Math.max(g(s), g(h)) - drop; } s[o] = v; } }
  }
  _s(t, x, z) { const n = this.n; let u = (x + SIZE / 2) / this.cell - .5, v = (z + SIZE / 2) / this.cell - .5; u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u; v = v < 0 ? 0 : v > n - 1.001 ? n - 1.001 : v; const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (t[o] * (1 - a) + t[o + 1] * a) * (1 - b) + (t[o + n] * (1 - a) + t[o + n + 1] * a) * b; }
  height(x, z) { return this._s(this.h, x, z); }
  shadeAt(x, z) { return this._s(this.shade, x, z); }
  normal(x, z, e = 1.6) { const a = this.height(x - e, z) - this.height(x + e, z), b = this.height(x, z - e) - this.height(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; }
}
