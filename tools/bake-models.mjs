// Simplifies the raw sculpts into LODs and packs them into assets/models.bin
import fs from 'node:fs';
import { MeshoptSimplifier as S, MeshoptEncoder as En } from 'meshoptimizer';
await S.ready; await En.ready;
const RAW = process.argv[2] || '/tmp/raw';
// triangle budgets per LOD
const plan = {
  segment: [9000, 2200, 420], skull: [26000, 5200, 900], mandible: [3400, 800, 160], tail: [5000, 900, 200],
  torso: [9000, 1400], rhead: [7000, 1000], uarm: [1800, 300], farm: [3000, 400], thigh: [2200, 350], shin: [3200, 450],
  saddle: [14000, 2200], spire0: [12000, 1800], spire1: [12000, 1800], spire2: [13000, 1900], rib: [3600, 700], pylon: [11000, 1600],
  chunk0: [900, 160], chunk1: [900, 160], chunk2: [900, 160], pike: [3600, 500],
};
const chunks = []; let off = 0; const dir = {};
const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); const o = off; chunks.push(b); off += b.length; const pad = (4 - (off & 3)) & 3; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
let total = 0;
for (const [name, lods] of Object.entries(plan)) {
  const b = fs.readFileSync(`${RAW}/${name}.raw`); const nv = b.readInt32LE(0), nt = b.readInt32LE(4); let o = 8;
  const rd = (T, n) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
  const P = rd(Float32Array, nv * 3), N = rd(Float32Array, nv * 3), AO = rd(Float32Array, nv), M = rd(Int32Array, nv), T = rd(Uint32Array, nt * 3);
  for (let i = 0; i < nt; i++) { const [a, c, d] = [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]]; const e = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]), f = [0, 1, 2].map(k => P[d * 3 + k] - P[a * 3 + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; let s = 0; for (const v of [a, c, d]) for (let k = 0; k < 3; k++) s += N[v * 3 + k] * n[k]; if (s < 0) { T[i * 3 + 1] = d; T[i * 3 + 2] = c; } }
  const attrs = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { attrs[i * 5] = N[i * 3]; attrs[i * 5 + 1] = N[i * 3 + 1]; attrs[i * 5 + 2] = N[i * 3 + 2]; attrs[i * 5 + 3] = AO[i]; attrs[i * 5 + 4] = (M[i] * 0.618) % 1; }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  dir[name] = { lo, hi, lods: [] };
  let src = T;
  { // drop crumbs that noise carved loose from the main form
    const par = new Int32Array(nv).map((_, i) => i), find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }; for (let i = 0; i < nt; i++) { const a = find(T[i * 3]), b = find(T[i * 3 + 1]), c = find(T[i * 3 + 2]); par[b] = a; par[find(c)] = a; }
    const cnt = new Map(); for (let i = 0; i < nt; i++) { const r = find(T[i * 3]); cnt.set(r, (cnt.get(r) || 0) + 1); } const top = Math.max(...cnt.values()), min = name === 'mandible' || name === 'skull' ? top * .5 : top * .004; const k = []; for (let i = 0; i < nt; i++) if (cnt.get(find(T[i * 3])) >= min) k.push(T[i * 3], T[i * 3 + 1], T[i * 3 + 2]); src = new Uint32Array(k);
  }
  if (name === 'segment') { const k = []; for (let i = 0; i < src.length / 3; i++) { const v = [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]; if (v.every(j => { const x = P[j * 3], y = P[j * 3 + 1]; return Math.hypot(x, y) < .80; })) continue; k.push(...v); } src = new Uint32Array(k); }
  for (const tgt of lods) {
    const first = tgt === lods[0], k = first ? 1 : .35, want = tgt * 3, ok = r => r.length > want * .5 && r.length < want * 1.3;
    const w = [.35 * k, .35 * k, .35 * k, .25 * k, .5 * k];
    let [idx, err] = S.simplifyWithAttributes(src, P, 3, attrs, 5, w, null, want, first ? .1 : 1, []);
    if (!ok(idx)) for (const cap of [.3, .15, .08, .04]) { const r = S.simplifyWithAttributes(src, P, 3, attrs, 5, w, null, want, cap, ['Prune']); if (ok(r[0])) { [idx, err] = r; break; } }
    if (!ok(idx)) { [idx, err] = S.simplifySloppy(src, P, 3, null, want, 1); console.log('  (sloppy)'); }
    const remap = new Map(), vs = []; const I = new Uint32Array(idx.length);
    idx.forEach((v, i) => { let r = remap.get(v); if (r === undefined) { r = vs.length; remap.set(v, r); vs.push(v); } I[i] = r; });
    const [ord, uniq] = En.reorderMesh(I, true, true);
    const n = vs.length, pos = new Uint16Array(n * 4), nor = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) { const j = ord[i], v = vs[i]; for (let k = 0; k < 3; k++) { pos[j * 4 + k] = Math.round((P[v * 3 + k] - lo[k]) / (hi[k] - lo[k]) * 65535); nor[j * 4 + k] = Math.round(N[v * 3 + k] * 127); } pos[j * 4 + 3] = M[v]; nor[j * 4 + 3] = Math.round(AO[v] * 127); }
    const ix = n < 65536 ? new Uint16Array(I) : I;
    dir[name].lods.push({ n, t: I.length / 3, p: push(pos), a: push(nor), i: push(ix), w: n < 65536 ? 2 : 4 }); total += I.length / 3;
    console.log(name.padEnd(9), tgt, '->', I.length / 3, 'verts', n, 'err', err.toFixed(4));
  }
}
fs.writeFileSync('assets/models.bin', Buffer.concat(chunks)); fs.writeFileSync('assets/models.json', JSON.stringify(dir));
console.log('total tris', total, 'bytes', off);
