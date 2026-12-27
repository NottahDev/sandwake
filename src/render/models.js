// Decodes assets/models.bin into THREE.BufferGeometry, per LOD.
import * as THREE from 'three';
import dir from '../../assets/models.json';
import binUrl from '../../assets/models.bin?url';

export async function loadModels(onProgress = () => {}) {
  let buf; // the single-file build inlines this as a data URI, which some hosts will not let us fetch
  if (binUrl.startsWith('data:')) { const s = atob(binUrl.slice(binUrl.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); buf = a.buffer; }
  else buf = await (await fetch(binUrl)).arrayBuffer();
  const out = {};
  for (const [name, d] of Object.entries(dir)) {
    out[name] = d.lods.map(l => {
      const q = new Uint16Array(buf, l.p, l.n * 4), a = new Int8Array(buf, l.a, l.n * 4);
      const idx = l.w === 2 ? new Uint16Array(buf, l.i, l.t * 3) : new Uint32Array(buf, l.i, l.t * 3);
      const pos = new Float32Array(l.n * 3), nor = new Float32Array(l.n * 3), mat = new Float32Array(l.n * 2);
      for (let i = 0; i < l.n; i++) {
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = d.lo[k] + q[i * 4 + k] / 65535 * (d.hi[k] - d.lo[k]); nor[i * 3 + k] = a[i * 4 + k] / 127; }
        mat[i * 2] = q[i * 4 + 3]; mat[i * 2 + 1] = a[i * 4 + 3] / 127;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('mat', new THREE.BufferAttribute(mat, 2)); // x: material id, y: baked occlusion
      g.setIndex(new THREE.BufferAttribute(new (l.w === 2 ? Uint16Array : Uint32Array)(idx), 1));
      return g;
    });
    onProgress(name);
  }
  return out;
}
