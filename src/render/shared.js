// Uniforms, textures and small helpers used by every render module.
import * as THREE from 'three';
import { SIZE, GRID, WORLD_R } from '../sim/config.js';
import { noise } from '../sim/terrain.js';
import { COMMON, SKY, LIGHT } from './glsl.js';

export const U = { // one set of uniform objects, shared by reference across materials
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, tHeight: { value: null }, tNormal: { value: null }, tDeform: { value: null }, tNoise: { value: null },
  tSh0: { value: null }, tSh1: { value: null }, uSh0: { value: new THREE.Matrix4() }, uSh1: { value: new THREE.Matrix4() }, uShOn: { value: 1 },
  tSpine: { value: null }, uStep: { value: 1.5 }, uWave: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uMound: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, tDetail: { value: null }, tDust: { value: null }, tGlow: { value: null },
  uWall: { value: new THREE.Vector4(0, 0, WORLD_R, 0) }, uRing: { value: 0 }, // storm wall: centre, radius, hardness; how broken the ring is
};
export const pick = (...k) => Object.fromEntries(k.map(n => [n, U[n]]));
const BASE = ['uTime', 'uCam', 'tHeight', 'tNormal', 'tDeform', 'tNoise', 'uWave', 'uMound'], LIT = ['tSh0', 'tSh1', 'uSh0', 'uSh1', 'uShOn'];
export function material({ vs, fs, uniforms = {}, lit = false, spine = false, ...o }) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...pick(...BASE, ...(lit ? LIT : []), ...(spine ? ['tSpine', 'uStep'] : []), 'tDetail', 'tDust', 'tGlow'), ...uniforms }, vertexShader: COMMON + vs, fragmentShader: COMMON + SKY + (lit ? LIGHT : '') + fs, ...o });
}
export function terrainTextures(T) {
  const n = GRID, a = new Float32Array(n * n * 4); for (let i = 0; i < n * n; i++) { a[i * 4] = T.h[i]; a[i * 4 + 1] = T.shade[i]; }
  const h = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.FloatType); h.needsUpdate = true; U.tHeight.value = h;
  const b = new Uint16Array(n * n * 4), F = THREE.DataUtils.toHalfFloat, c = 2 * T.cell; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, l = T.h[j * n + Math.max(0, i - 1)], r = T.h[j * n + Math.min(n - 1, i + 1)], u = T.h[Math.max(0, j - 1) * n + i], d = T.h[Math.min(n - 1, j + 1) * n + i]; b[o * 4] = F((l - r) / c); b[o * 4 + 1] = F((u - d) / c); b[o * 4 + 2] = F(T.h[o]); b[o * 4 + 3] = F(Math.max(-500, T.shade[o])); }
  const m = new THREE.DataTexture(b, n, n, THREE.RGBAFormat, THREE.HalfFloatType); m.minFilter = THREE.LinearMipmapLinearFilter; m.magFilter = THREE.LinearFilter; m.generateMipmaps = true; m.anisotropy = 8; m.needsUpdate = true; U.tNormal.value = m;
}
export function noiseTexture() { // tileable value noise with analytic gradient, plus a finer second channel
  const n = 256, d = new Uint8Array(n * n * 4), P = 16, v = new Float32Array(n * n), w = new Float32Array(n * n); const per = (x, y, p, o) => { let s = 0, a = .5; for (let k = 0; k < o; k++) { const f = (u, q) => noise(((u % p) + p) % p + k * 37, ((q % p) + p) % p + k * 91); const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const g = (i, j) => f(xi + i + .5, yi + j + .5); s += a * ((g(0, 0) * (1 - sx) + g(1, 0) * sx) * (1 - sy) + (g(0, 1) * (1 - sx) + g(1, 1) * sx) * sy) * 1.9; x *= 2; y *= 2; p *= 2; a *= .5; } return s; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { v[j * n + i] = per(i / n * 8, j / n * 8, 8, 3); w[j * n + i] = per(i / n * P + 5, j / n * P + 3, P, 4); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i; const gx = v[j * n + (i + 1) % n] - v[j * n + (i + n - 1) % n], gy = v[((j + 1) % n) * n + i] - v[((j + n - 1) % n) * n + i]; d[o * 4] = 127.5 + 127.5 * Math.max(-1, Math.min(1, v[o] * 1.25)); d[o * 4 + 1] = 127.5 + gx * 1000; d[o * 4 + 2] = 127.5 + gy * 1000; d[o * 4 + 3] = 127.5 + 127.5 * Math.max(-1, Math.min(1, w[o] * 1.25)); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.tNoise.value = t;
}
export function noise3D(n = 48) { // tileable fractal billow for dust volumes
  const d = new Uint8Array(n * n * n), R = 8, g = new Float32Array(R * R * R * 8); for (let i = 0; i < g.length; i++) g[i] = Math.random();
  const at = (x, y, z, p, o) => { const m = 2 * R, q = v => ((v % p) + p) % p; const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let a = x - xi, b = y - yi, c = z - zi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const h = (i, j, k) => g[(q(xi + i) * 73 + q(yi + j) * 179 + q(zi + k) * 283 + o * 997) % g.length]; const l = (i, j, t) => i + (j - i) * t; return l(l(l(h(0, 0, 0), h(1, 0, 0), a), l(h(0, 1, 0), h(1, 1, 0), a), b), l(l(h(0, 0, 1), h(1, 0, 1), a), l(h(0, 1, 1), h(1, 1, 1), a), b), c); };
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, z = k / n; let s = 0, a = .52, p = 4; for (let o = 0; o < 4; o++) { s += a * (1 - Math.abs(at(x * p, y * p, z * p, p, o) * 2 - 1)); p *= 2; a *= .5; } d[(k * n + j) * n + i] = Math.max(0, Math.min(255, (s - .22) * 330)); }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export async function detailArray(urls, aniso) {
  const n = 1024, data = new Uint8Array(n * n * 4 * urls.length); const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < urls.length; i++) { const im = new Image(); im.src = urls[i]; await im.decode(); x.drawImage(im, 0, 0); data.set(x.getImageData(0, 0, n, n).data, i * n * n * 4); }
  const t = new THREE.DataArrayTexture(data, n, n, urls.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; U.tDetail.value = t;
}
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export class Pass { // fullscreen pass
  constructor(fs, uniforms = {}, o = {}) { this.mat = material({ vs: 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fs: 'in vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, ...o }); this.u = this.mat.uniforms; this.mesh = new THREE.Mesh(tri, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera(); }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, this.cam); }
}
export const rgb = h => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
