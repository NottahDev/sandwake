// The map is the desert itself, drawn once from the same heightmap you ride on, lit by the same sun.
import { SUN, WORLD_R } from '../sim/config.js';
import { Trail, clamp } from './kit.js';
const N = 760, EDGE = WORLD_R + 95, hexPath = (x, cx, cy, r) => { x.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); };
let sand = null;
function aerial(T) { // one pass over the ground: colour, slope, and the long evening shadows that are already baked for the renderer
  if (sand) return sand; const c = sand = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), d = im.data, k = EDGE / (N / 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = -(i + .5 - N / 2) * k, wz = -(j + .5 - N / 2) * k, r = Math.hypot(wx, wz), o = (j * N + i) * 4; if (r > EDGE) { d[o + 3] = 0; continue; }
    const n = T.normal(wx, wz, 3), h = T.height(wx, wz), lit = clamp((h - T.shadeAt(wx, wz)) * .5 + .5) * Math.max(0, n[0] * SUN.x + n[1] * SUN.y + n[2] * SUN.z), v = .30 + 1.55 * lit + h * .0035, st = clamp((r - WORLD_R + 34) / 90), g = (Math.sin(wx * .021 + wz * .013) + Math.sin(wx * -.011 + wz * .027)) * .04;
    const R = 206 * v + 26, G = 128 * v + 13, B = 78 * v + 17; d[o] = R + (176 - R) * st * (.86 + g); d[o + 1] = G + (112 - G) * st * (.86 + g); d[o + 2] = B + (70 - B) * st * (.86 + g); d[o + 3] = 255 * clamp((EDGE - r) / 26); }
  x.putImageData(im, 0, 0); return c;
}
/** pins: [{ at, done, open, medals }], sel: which one is chosen, t: seconds, for the pulse */
export function drawMap(canvas, T, pins, sel, t) {
  const S = canvas.width = canvas.height = Math.round(Math.min(1100, canvas.clientWidth * Math.min(2, devicePixelRatio || 1))) || 700, x = canvas.getContext('2d'), c = S / 2, k = c / EDGE, X = v => c - v * k, Z = v => c - v * k; x.drawImage(aerial(T), 0, 0, S, S);
  const P = pins.map(p => p.at); if (P.length > 1) { const tr = new Trail(P), upto = pins.filter(p => p.open).length; let dSel = 0, m = 1e9; const last = P[Math.max(0, upto - 1)]; for (let i = 0; i < tr.pts.length; i++) { const q = Math.hypot(tr.pts[i][0] - last[0], tr.pts[i][1] - last[1]); if (q < m) { m = q; dSel = tr.D[i]; } } const line = (a, b) => { x.beginPath(); for (let d = a; d <= b; d += 8) { const p = tr.at(d); x.lineTo(X(p.x), Z(p.z)); } x.stroke(); }; x.lineCap = 'butt'; x.lineWidth = S * .0052; x.setLineDash([S * .016, S * .011]); x.strokeStyle = '#2a120666'; line(dSel, tr.length); x.strokeStyle = '#fff0d6'; line(0, dSel); x.setLineDash([]); }
  pins.forEach((p, i) => { const px = X(p.at[0]), pz = Z(p.at[1]), on = i === sel, r = S * (on ? .034 : .023) * (p.open && !p.done ? 1 + .07 * Math.sin(t * 4) : 1); x.save(); x.shadowColor = '#2a1206aa'; x.shadowBlur = S * .012; hexPath(x, px, pz, r); x.fillStyle = p.done ? '#ffc04a' : p.open ? '#4be9df' : '#2a1206aa'; x.fill(); x.restore(); if (!p.open) { hexPath(x, px, pz, r); x.lineWidth = S * .003; x.strokeStyle = '#fff0d699'; x.stroke(); } if (on) { hexPath(x, px, pz, r * 1.34); x.lineWidth = S * .005; x.strokeStyle = '#fff0d6'; x.stroke(); } if (p.open) { x.fillStyle = '#2a1713'; x.font = `800 ${Math.round(r * 1.25)}px 'Big Shoulders Stencil Display',Impact,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(p.free ? '\u2022' : i + 1, px, pz + r * .07); } });
  canvas.hit = (mx, my) => { let b = -1, bd = S * .045; pins.forEach((p, i) => { const d = Math.hypot(X(p.at[0]) - mx, Z(p.at[1]) - my); if (d < bd) { bd = d; b = i; } }); return b; };
}
