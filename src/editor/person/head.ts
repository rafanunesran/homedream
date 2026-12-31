/** Cabeça, olhos, cabelo, barba e acessórios do boneco. Rosto genérico, sem retratar ninguém. Medidas como em body.ts. */
import * as THREE from 'three';
import type { Avatar } from '../../model/avatar';
import { cross, dice, norm, type V } from '../forms/brush';
import { field, type Prim, type Skin } from '../forms/sculpt';
import { geometry, prims, sculpt, TALL, type Dab } from './body';

const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Centro e raios do crânio. */
const SKULL: V = [0, -0.007, 0.9425], R: V = [0.0445, 0.0575, 0.0535];
const EYE: V = [0.0183, 0.0395, 0.9325], EYER = 0.0082;

export function headPrims(soft: boolean): Prim[] {
  return prims((P) => {
    P(SKULL, SKULL, R[2], R[2], 0.02, [R[0] / R[2], R[1] / R[2], 1]);
    P([0, 0.014, 0.957], [0, 0.012, 0.95], 0.036, 0.036, 0.012, [0.97, 1.03, 0.9]);
    P([0, 0.011, 0.918], [0, 0.017, 0.897], 0.038, soft ? 0.0275 : 0.0295, 0.012, [0.86, 0.98, 1]);
    for (const k of [-1, 1]) {
      P([k * 0.030, -0.003, 0.908], [k * (soft ? 0.022 : 0.0255), 0.006, 0.889], 0.0105, 0.0095, 0.01);
      P([k * (soft ? 0.022 : 0.0255), 0.006, 0.889], [k * 0.008, 0.0365, 0.877], 0.0095, 0.0095, 0.01);
      P([k * 0.0235, 0.0295, 0.9165], [k * 0.0285, 0.0205, 0.919], 0.0135, 0.0125, 0.014); P([k * 0.0235, 0.0245, 0.908], [k * 0.021, 0.0225, 0.892], 0.0135, 0.0115, 0.014);
      P([k * 0.007, 0.0455, 0.9455], [k * 0.027, 0.0365, 0.9455], soft ? 0.0058 : 0.0072, soft ? 0.006 : 0.0072, 0.012);
    }
    P([-0.004, 0.0405, 0.8765], [0.004, 0.0405, 0.8765], soft ? 0.0105 : 0.0122, soft ? 0.0105 : 0.0122, 0.01, [1, 1, 0.9]);
    // Boca: a base arredondada e os dois lábios.
    P([-0.004, 0.0355, 0.8975], [0.004, 0.0355, 0.8955], 0.0165, 0.0165, 0.013, [1.1, 1, 0.95]);
    // Órbitas e pálpebras.
    for (const k of [-1, 1]) { P([k * (EYE[0] - 0.0005), 0.0605, 0.9325], [k * (EYE[0] + 0.005), 0.0565, 0.933], 0.0118, 0.0118, 0.008, [0.95, 1, 0.82], true); }
    for (const k of [-1, 1]) P([k * EYE[0], EYE[1] - 0.0012, EYE[2]], [k * EYE[0], EYE[1] - 0.0012, EYE[2]], EYER, EYER, 0.004);
    const w = soft ? 1.12 : 1;
    for (const k of [-1, 1]) {
      P([0, 0.0498, 0.898], [k * 0.0142, 0.0445, 0.897], 0.003 * w, 0.0013, 0.0022); P([0, 0.0488, 0.8922], [k * 0.0122, 0.0445, 0.8955], 0.0038 * w, 0.0016, 0.0022);
    }
    // Nariz: dorso, ponta, asas e narinas.
    P([0, 0.0445, 0.9405], [0, 0.0612, 0.9165], soft ? 0.0048 : 0.0056, 0.0048, 0.009); P([0, 0.0612, 0.9146], [0, 0.0595, 0.9128], soft ? 0.0048 : 0.0055, 0.0045, 0.005);
    for (const k of [-1, 1]) P([k * 0.0068, 0.0545, 0.9122], [k * 0.0076, 0.051, 0.9118], 0.0046, 0.0036, 0.004);
    for (const k of [-1, 1]) P([k * 0.0042, 0.0595, 0.9068], [k * 0.0046, 0.0555, 0.9068], 0.0021, 0.0019, 0.0014, undefined, true);
    for (const k of [-1, 1]) P([k * 0.0115, 0.0445, 0.9195], [k * 0.0135, 0.0425, 0.913], 0.0082, 0.0085, 0.008);
    // Orelhas com a concha.
    for (const k of [-1, 1]) {
      P([k * 0.0465, -0.008, 0.9345], [k * 0.0445, -0.003, 0.913], 0.0125, 0.0068, 0.004, [0.36, 1, 1]);
      P([k * 0.0515, -0.0045, 0.9315], [k * 0.05, -0.002, 0.9215], 0.0062, 0.0042, 0.002, [0.55, 1, 1], true);
    }
  });
}
/** Tom da boca, das bochechas e das pálpebras. */
export function headGeo(soft: boolean) {
  const l = headPrims(soft);
  return geometry(sculpt(l, 0.0048, [[-0.033, 0.036, 0.87], [0.033, 0.072, 0.948]], 0.0015), (p): Dab => {
    const x = Math.abs(p[0]), z = p[2], front = step(0.02, 0.035, p[1]), top = 0.8962 + 0.0052 * Math.exp(-(((x - 0.0032) / 0.0045) ** 2)) - 0.0008 * step(0.004, 0.0155, x), low = 0.8878 + 0.0068 * step(0.004, 0.0155, x);
    const lip = front * step(0.0008, -0.0008, z - top) * step(-0.0008, 0.0008, z - low) * step(0.0158, 0.0134, x), line = front * step(0.0011, 0.0003, Math.abs(z - (0.8949 + 0.0018 * step(0.004, 0.0155, x)))) * step(0.0163, 0.0138, x);
    const cheek = step(0.017, 0.003, Math.hypot(x - 0.0275, z - 0.911)) * front, nose = step(0.012, 0.003, Math.hypot(x, z - 0.913)) * front, ear = step(0.042, 0.045, x) * step(0.012, 0.0, p[1]), eye = step(0.0135, 0.008, Math.hypot(x - EYE[0], (z - EYE[2]) * 1.3)) * front, hole = step(0.003, 0.001, Math.hypot(x - 0.0044, (z - 0.9075) * 0.8)) * front;
    const r = cheek * 0.35 + nose * 0.4 + ear * 0.45, k = 1 - line * 0.62 - eye * 0.12 - hole * 0.7, lr = soft ? 1.25 : 1;
    return { tone: [(1 + r * 0.03 - lip * 0.08 * lr) * k, (1 - r * 0.13 - lip * 0.36 * lr) * k, (1 - r * 0.12 - lip * 0.3 * lr) * k], uv: [lip + nose * 0.3, 9] };
  });
}

/* ---------- Olhos ---------- */

/** Superfície de grade em medidas do corpo. */
function sheet(nu: number, nv: number, f: (u: number, v: number) => V, out: V, dab: (u: number, v: number) => Dab = () => ({})) {
  const s: Skin = { pos: [], nor: [], col: [], tris: [] }, D: Dab[] = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e));
    let n = norm(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]));
    if (!Number.isFinite(n[0]) || Math.hypot(...n) < 0.5) n = norm([p[0] - out[0], p[1] - out[1], p[2] - out[2]]);
    if (n[0] * (p[0] - out[0]) + n[1] * (p[1] - out[1]) + n[2] * (p[2] - out[2]) < 0) n = [-n[0], -n[1], -n[2]];
    s.pos.push(p); s.nor.push(n); s.col.push([1, 1, 1]); D.push(dab(u, v));
    if (i < nu && j < nv) { const o = j * (nu + 1) + i, q = o + nu + 1; s.tris.push(o, q, o + 1, o + 1, q, q + 1); }
  }
  let i = 0; return geometry(s, () => D[i++]);
}
/** Íris com raias, borda escura e pupila; branco levemente rosado nos cantos. */
export function irisMap(color: string) {
  const cv = document.createElement('canvas'), n = 256; cv.width = cv.height = n; const g = cv.getContext('2d')!, r = dice(5), c = new THREE.Color(color), css = (k: number) => `#${c.clone().multiplyScalar(k).getHexString()}`;
  g.fillStyle = '#ece6df'; g.fillRect(0, 0, n, n);
  const R0 = n * 0.235, m = n / 2, rim = g.createRadialGradient(m, m, 0, m, m, R0 * 1.08);
  rim.addColorStop(0, css(1.5)); rim.addColorStop(0.6, css(1.25)); rim.addColorStop(0.86, css(0.7)); rim.addColorStop(0.97, css(0.25)); rim.addColorStop(1, 'rgba(60,50,45,0)');
  g.fillStyle = rim; g.beginPath(); g.arc(m, m, R0 * 1.08, 0, 7); g.fill();
  for (let i = 0; i < 150; i++) { const a = r(Math.PI * 2), q = r(0.42, 0.6), w = r(0.7, 0.95); g.strokeStyle = css(r() > 0.5 ? r(1.8, 2.8) : r(0.4, 0.8)); g.globalAlpha = 0.4; g.lineWidth = r(0.6, 1.6); g.beginPath(); g.moveTo(m + Math.cos(a) * R0 * q, m + Math.sin(a) * R0 * q); g.lineTo(m + Math.cos(a + 0.05) * R0 * w, m + Math.sin(a + 0.05) * R0 * w); g.stroke(); }
  g.globalAlpha = 1; g.fillStyle = '#060505'; g.beginPath(); g.arc(m, m, R0 * 0.42, 0, 7); g.fill();
  return Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
}
/** Globo com a textura projetada de frente. */
export function eyeball(k: number) {
  const r = EYER * TALL, g = new THREE.SphereGeometry(r, 28, 20), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / r / 2, p.getZ(i) > 0 ? 0.5 + p.getY(i) / r / 2 : 0);
  g.rotateY(k * 0.03); g.translate(k * EYE[0] * TALL, EYE[2] * TALL, EYE[1] * TALL); return g;
}
const open = { up: (u: number) => 0.36 * Math.sin(Math.min(1, u * 1.06) * Math.PI) ** 0.62 - 0.02, low: (u: number) => -0.27 * Math.sin(u * Math.PI) ** 0.8 - 0.03 };
const onLid = (k: number, u: number, e: number, r: number): V => { const a = (u - 0.47) * 1.95 * k, q = EYER * r; return [k * EYE[0] + Math.sin(a) * Math.cos(e) * q, EYE[1] + Math.cos(a) * Math.cos(e) * q, EYE[2] + Math.sin(e) * q + (u - 0.5) * 0.0007]; };
/** Pálpebras: cascas sobre o globo, com a abertura em amêndoa. */
export function lidGeo(k: number, soft: boolean) {
  const o = (u: number) => open.up(u) + (soft ? 0.05 : 0), c: V = [k * EYE[0], EYE[1], EYE[2]], tone = (v: number, dark: number): Dab => ({ tone: v < 0.02 || v < dark ? (dark > 0 ? [0.16, 0.12, 0.11] : [0.8, 0.6, 0.57]) : [0.95, 0.88, 0.86], uv: [0.3, 9] });
  // A fila de cílios é a borda escura da pálpebra de cima.
  // A dobra fica logo acima da borda.
  return [sheet(18, 18, (u, v) => onLid(k, u, o(u) + v * 1.0, v < 0.01 ? 1.0 : 1.12 - 0.03 * Math.exp(-(((v - 0.42) / 0.1) ** 2))), c, (_, v) => tone(v, soft ? 0.12 : 0.06)), sheet(18, 7, (u, v) => onLid(k, u, open.low(u) - v * 0.9, v < 0.01 ? 1.0 : 1.09), c, (_, v) => tone(v, 0))];
}

/* ---------- Fios ---------- */

/** Junta mechas: fitas curvas, mais grossas no meio, com a ponta fina. */
class Locks {
  s: Skin = { pos: [], nor: [], col: [], tris: [] }; d: Dab[] = [];
  /** `line`: pontos do caminho. `up`: para fora da cabeça em cada ponto. */
  add(line: V[], up: (p: V, i: number) => V, wide: number, tone: number, seed: number, puff = 0.3, blunt = 0.12) {
    const n = line.length - 1;
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n, i + 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), N = norm(up(p, i)), side = norm(cross(t, N)), v = i / n, w = wide * Math.min(1, 0.55 + v * 2) * (v < 0.55 ? 1 : blunt + (1 - blunt) * Math.cos(((v - 0.55) / 0.45) * Math.PI * 0.5)), o = this.s.pos.length;
      for (const e of [-1, 0, 1]) {
        const h = e ? 0 : puff * w; this.s.pos.push([p[0] + side[0] * e * w * 0.5 + N[0] * h, p[1] + side[1] * e * w * 0.5 + N[1] * h, p[2] + side[2] * e * w * 0.5 + N[2] * h]);
        this.s.nor.push(norm([N[0] + side[0] * e * 0.75, N[1] + side[1] * e * 0.75, N[2] + side[2] * e * 0.75])); this.s.col.push([1, 1, 1]);
        this.d.push({ tone: tone * (0.6 + 0.45 * Math.min(1, v * 1.8)) * (e ? 0.94 : 1.04), uv: [v * line.length * 0.35, seed + (e + 1) * wide * 28] });
        if (i < n && e < 1) { const q = o + e + 1; this.s.tris.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
      }
    });
  }
  geo() { let i = 0; return geometry(this.s, () => this.d[i++]); }
}
/** Altura da raiz do cabelo em volta da cabeça; 0 é a frente. */
const EDGE: [number, number][] = [[0, 0.9735], [0.45, 0.972], [0.8, 0.966], [1.05, 0.955], [1.18, 0.94], [1.3, 0.93], [1.42, 0.936], [1.55, 0.95], [1.95, 0.944], [2.15, 0.912], [2.5, 0.897], [Math.PI, 0.893]];
export const hairline = (a: number) => { a = Math.abs(a); for (let i = 1; i < EDGE.length; i++) if (a <= EDGE[i][0]) { const [p, q] = [EDGE[i - 1], EDGE[i]], t = (a - p[0]) / (q[0] - p[0]); return p[1] + (q[1] - p[1]) * t * t * (3 - 2 * t); } return 0.893; };
/** Distância do centro do crânio até a pele em cada direção, para o cabelo assentar na cabeça de verdade. */
const DOME = { a: 96, e: 40, t: null as Float32Array | null };
function radius(d: V): number {
  if (!DOME.t) {
    const l = headPrims(false), t = (DOME.t = new Float32Array((DOME.a + 1) * (DOME.e + 1)));
    for (let j = 0; j <= DOME.e; j++) for (let i = 0; i <= DOME.a; i++) { const a = (i / DOME.a - 0.5) * 2 * Math.PI, e = (j / DOME.e - 0.5) * Math.PI, c = Math.cos(e), v: V = [Math.sin(a) * c, Math.cos(a) * c, Math.sin(e)]; let q = 0.1; for (let k = 0; k < 24; k++) { const h = field(l, SKULL[0] + v[0] * q, SKULL[1] + v[1] * q, SKULL[2] + v[2] * q); if (h < 2e-4) break; q -= h * 0.85; } t[j * (DOME.a + 1) + i] = Math.max(0.03, q); }
    // As orelhas não contam: o cabelo passa por trás delas.
    for (let j = 0; j <= DOME.e; j++) for (let i = 0; i <= DOME.a; i++) { const e = (j / DOME.e - 0.5) * Math.PI, a = Math.abs(i / DOME.a - 0.5) * 2 * Math.PI, o = j * (DOME.a + 1) + i; if (e < 0.1 && e > -0.75 && a > 1.35 && a < 1.95) t[o] = Math.min(t[o], 0.0455 / Math.max(0.6, Math.cos(e))); }
  }
  const x = (Math.atan2(d[0], d[1]) / Math.PI / 2 + 0.5) * DOME.a, y = (Math.asin(Math.max(-1, Math.min(1, d[2]))) / Math.PI + 0.5) * DOME.e, i = Math.min(DOME.a - 1, Math.floor(x)), j = Math.min(DOME.e - 1, Math.floor(y)), f = x - i, g = y - j, n = DOME.a + 1, t = DOME.t;
  return (t[j * n + i] * (1 - f) + t[j * n + i + 1] * f) * (1 - g) + (t[(j + 1) * n + i] * (1 - f) + t[(j + 1) * n + i + 1] * f) * g;
}
/** Ponto da pele na direção de azimute `a` e elevação `e`, afastado `k`. */
const onHead = (a: number, e: number, k = 0): V => { const c = Math.cos(e), v: V = [Math.sin(a) * c, Math.cos(a) * c, Math.sin(e)], q = radius(v) + k; return [SKULL[0] + v[0] * q, SKULL[1] + v[1] * q, SKULL[2] + v[2] * q]; };
/** Elevação em que a pele chega à altura `z`. */
const lift = (a: number, z: number) => { let lo = -1.35, hi = Math.PI / 2; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (onHead(a, m)[2] < z) lo = m; else hi = m; } return (lo + hi) / 2; };
const outward = (p: V): V => norm([(p[0] - SKULL[0]) / R[0] ** 2, (p[1] - SKULL[1]) / R[1] ** 2, (p[2] - SKULL[2]) / R[2] ** 2]);
/** Empurra o ponto para fora do crânio e, no cabelo comprido, do pescoço e das costas. */
function clear(p: V, layer: number): V {
  if (p[2] > 0.9) { const d: V = [p[0] - SKULL[0], p[1] - SKULL[1], p[2] - SKULL[2]], l = Math.hypot(...d) || 1, u: V = [d[0] / l, d[1] / l, d[2] / l], q = radius(u) + layer; return l < q ? [SKULL[0] + u[0] * q, SKULL[1] + u[1] * q, SKULL[2] + u[2] * q] : p; }
  if (p[2] <= 0.9) {
    // Mandíbula, pescoço e ombros vistos de cima: uma elipse que abre para baixo.
    const w = p[2] > 0.835 ? 0.041 : 0.041 + (0.835 - p[2]) * 1.7, q = p[2] > 0.835 ? 0.04 : Math.min(0.064, 0.04 + (0.835 - p[2]) * 0.55), y = -0.012, m = Math.hypot(p[0] / (w + layer), (p[1] - y) / (q + layer));
    if (m < 1 && m > 0) return p[2] > 0.835 ? [p[0] / m, y + (p[1] - y) / m, p[2]] : [p[0], (p[1] < y + 0.012 ? -1 : 1) * Math.sqrt(Math.max(0, 1 - (p[0] / (w + layer)) ** 2)) * (q + layer) + y, p[2]];
  }
  return p;
}
/** Traz de volta a mecha que se afastou demais da cabeça ou do pescoço. */
function hug(p: V, layer: number): V {
  if (p[2] > 0.9) { const d: V = [p[0] - SKULL[0], p[1] - SKULL[1], p[2] - SKULL[2]], l = Math.hypot(...d) || 1, q = radius([d[0] / l, d[1] / l, d[2] / l]) + layer + 0.002, k = l > q ? (q + (l - q) * 0.35) / l : 1; return [SKULL[0] + d[0] * k, SKULL[1] + d[1] * k, SKULL[2] + d[2] * k]; }
  if (p[2] < 0.835) return p;
  const w = 0.05 + layer, m = Math.hypot(p[0] / w, (p[1] + 0.012) / w), k = m > 1 ? (1 + (m - 1) * 0.6) / m : 1; return [p[0] * k, -0.012 + (p[1] + 0.012) * k, p[2]];
}
interface Style { n: number; wide: number; steps: number; /** Volume acima do crânio. */ puff: number; len: (p: V, a: number) => number; flow: (p: V, a: number, r: number) => V; lift: number; fall: number; keep?: (p: V, a: number) => boolean }

const TIE: V = [0, -0.0655, 0.955];
/** Cabelo do corte escolhido: uma touca escura por baixo e as mechas por cima. */
export function hairGeo(cut: Avatar['cut'], hat: boolean): THREE.BufferGeometry[] {
  if (cut === 'careca') return [];
  const shaved = cut === 'raspado', cap = shaved ? 0.0009 : 0.0022, r = dice(17);
  const rim = Array.from({ length: 73 }, (_, i) => { const a = (i / 72 - 0.5) * 2 * Math.PI; return lift(a, hairline(a)); });
  const base = sheet(72, 20, (u, v) => { const a = (u - 0.5) * 2 * Math.PI, i = Math.min(71, Math.floor(u * 72)), h = rim[i] + (rim[i + 1] - rim[i]) * (u * 72 - i), e = Math.PI / 2 - (Math.PI / 2 - h) * v; return onHead(a, e, cap * Math.min(1, (1 - v) * 9) + 0.0006 - (v > 0.97 ? 0.0016 : 0)); }, SKULL,
    (u, v) => ({ tone: shaved ? 0.92 : 0.5, uv: [v * 4, u * 60] }));
  if (shaved) return [base];
  const L = new Locks(), tied = cut === 'rabo' || cut === 'coque', tie: V = hat ? [0, -0.063, 0.925] : cut === 'coque' ? [0, -0.056, 0.975] : TIE;
  // Dividido na frente e solto atrás: na nuca as mechas caem retas, sem abrir.
  const parted = (p: V): V => { const b = step(0.012, -0.03, p[1]), side = (p[0] + 0.012 > 0 ? 1 : -1) * (0.9 - 0.4 * step(0.97, 0.93, p[2])); return [side * (1 - b) + p[0] * 9 * b, -0.4 - 0.3 * b, -0.35 - 0.25 * b]; };
  const styles: Record<string, Style> = {
    curto: { n: 1500, wide: 0.0062, steps: 5, puff: 0.0075, lift: 0.3, fall: 0.6, len: (p) => 0.0075 + 0.0045 * step(0.92, 0.94, p[2]) * step(0.35, 0.6, Math.abs(Math.abs(Math.atan2(p[0], p[1] + 0.007)) - 1.4)) + 0.024 * step(0.945, 0.98, p[2]) + 0.004 * step(0.02, 0.045, p[1]), flow: (p, a) => { const h = step(0.94, 0.985, p[2]), b = step(-0.03, 0.03, p[1]); return [0.03 * Math.sign(a) + 0.55 * h * (0.35 + 0.65 * b), -0.5 + 0.9 * h * b, -0.85 + 0.75 * h * (0.35 + 0.65 * b)]; } },
    medio: { n: 1000, wide: 0.0085, steps: 9, puff: 0.0095, lift: 0.15, fall: 1, len: (p, a) => 0.075 + (p[2] - 0.89) * 0.75 - 0.035 * step(1.0, 0.4, Math.abs(a)), flow: parted },
    longo: { n: 1000, wide: 0.0092, steps: 14, puff: 0.0095, lift: 0.15, fall: 1, len: (p, a) => 0.155 + (p[2] - 0.89) * 0.8 - 0.04 * step(1.0, 0.4, Math.abs(a)), flow: parted },
  };
  const hatLine = (p: V) => !hat || p[2] < 0.957;
  const roots = (n: number, f: (p: V, a: number, i: number) => void) => { for (let i = 0; i < n; i++) { const h = 1 - ((i + 0.5) / n) * 1.9, a = ((i * 2.399963) % (Math.PI * 2)) - Math.PI + r(-0.05, 0.05), p = onHead(a, Math.asin(h)); if (p[2] > hairline(a) + 0.0008 && hatLine(p)) f(p, a, i); } };
  if (cut === 'cacheado') {
    roots(620, (p, a) => {
      const n = outward(p), len = r(0.016, 0.027) + 0.004 * step(0.95, 0.98, p[2]), t = norm(cross(n, [0.3, 0.2, 1])), b = cross(n, t), ph = r(Math.PI * 2), turns = r(1.3, 2.1), rad = r(0.0032, 0.0048), line: V[] = [];
      for (let i = 0; i <= 12; i++) { const v = i / 12, g = ph + v * turns * Math.PI * 2, q = rad * Math.min(1, v * 3), d = len * v; line.push([p[0] + n[0] * d + (t[0] * Math.cos(g) + b[0] * Math.sin(g)) * q + (Math.abs(a) < 0.9 ? 0 : 0), p[1] + n[1] * d * (Math.abs(a) < 0.7 ? 0.55 : 1) + (t[1] * Math.cos(g) + b[1] * Math.sin(g)) * q, p[2] + n[2] * d - v * v * 0.006 + (t[2] * Math.cos(g) + b[2] * Math.sin(g)) * q]); }
      L.add(line, (q) => { const c: V = [p[0] + n[0] * len * 0.5, p[1] + n[1] * len * 0.5, p[2] + n[2] * len * 0.5]; return [q[0] - c[0] + n[0] * 0.004, q[1] - c[1] + n[1] * 0.004, q[2] - c[2] + n[2] * 0.004]; }, r(0.004, 0.0058), r(0.75, 1.25), r(50), 0.25, 0.4);
    });
    return [base, L.geo()];
  }
  if (tied) {
    roots(620, (p, a) => {
      const line: V[] = [], lay = r(0.0016, 0.0042); for (let i = 0; i <= 9; i++) { const v = i / 9, w = v * v * (3 - 2 * v) * 0.6 + v * 0.4; line.push(clear([p[0] + (tie[0] - p[0]) * w, p[1] + (tie[1] - p[1]) * w, p[2] + (tie[2] - p[2]) * w + Math.sin(v * Math.PI) * (Math.abs(a) < 1 ? 0.004 : 0)], lay * Math.min(1, 0.35 + v * 3))); }
      L.add(line, outward, r(0.005, 0.008), r(0.8, 1.2), r(50), 0.22, 0.5);
    });
    if (cut === 'rabo') for (let i = 0; i < 150; i++) {
      const g = r(Math.PI * 2), q = Math.sqrt(r()) * 0.0095, line: V[] = [], len = r(0.13, 0.19); let p: V = [tie[0] + Math.cos(g) * q * 0.5, tie[1] + 0.004, tie[2] + Math.sin(g) * q * 0.5], d: V = norm([Math.cos(g) * 0.12, -1, 0.12 + Math.sin(g) * 0.12]);
      for (let j = 0; j <= 13; j++) { line.push(p); const s = len / 13; p = clear([p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s], 0.006 + q); d = norm([d[0] * 0.93 + Math.cos(g) * 0.02 - p[0] * 0.8, d[1] * 0.74 - 0.03, d[2] - 0.32]); }
      L.add(line, (v) => [v[0] - tie[0], v[1] + 0.055, 0.01], r(0.006, 0.0095), r(0.75, 1.2), r(50), 0.25, 0.08);
    }
    // Coque: mechas enroladas em volta de uma bola achatada.
    else { const c: V = hat ? [0, -0.075, 0.918] : [0, -0.066, 0.991]; for (let i = 0; i < 150; i++) { const ax = norm([r(-0.35, 0.35), -0.55 + r(-0.35, 0.35), 0.8 + r(-0.35, 0.35)]), t = norm(cross(ax, [1, 0.2, 0])), b = cross(ax, t), h = r(-0.8, 0.8), g = r(Math.PI * 2), q = 0.0225 * r(0.9, 1.04), line: V[] = []; for (let j = 0; j <= 10; j++) { const w = g + j * 0.26, e = Math.sqrt(1 - h * h) * q; line.push([c[0] + (t[0] * Math.cos(w) + b[0] * Math.sin(w)) * e + ax[0] * h * q * 0.8, c[1] + (t[1] * Math.cos(w) + b[1] * Math.sin(w)) * e + ax[1] * h * q * 0.8, c[2] + (t[2] * Math.cos(w) + b[2] * Math.sin(w)) * e + ax[2] * h * q * 0.8]); } L.add(line, (v) => [v[0] - c[0], v[1] - c[1], v[2] - c[2]], r(0.006, 0.01), r(0.75, 1.2), r(50), 0.22, 0.3); } }
    return [base, L.geo(), band(tie, cut === 'rabo')];
  }
  const s = styles[cut] ?? styles.curto;
  roots(s.n, (p, a) => {
    const line: V[] = [], n = outward(p), fl = s.flow(p, a, r()), len = Math.max(0.008, s.len(p, a) * r(0.82, 1.12)), h = len / s.steps, lay = s.puff * (s.steps < 6 ? 0.35 + 0.65 * step(0.93, 0.975, p[2]) : 1) * (hat ? 0.35 : 1) * r(0.2, 1) * step(0.0, 0.03, p[2] - hairline(a) + 0.008), j: V = [r(-0.12, 0.12), r(-0.12, 0.12), r(-0.08, 0.08)];
    let q: V = p, d = norm([fl[0] + n[0] * s.lift + j[0], fl[1] + n[1] * s.lift + j[1], fl[2] + n[2] * s.lift + j[2]]);
    for (let i = 0; i <= s.steps; i++) {
      line.push(q); const v = i / s.steps;
      const layer = 0.0014 + lay * Math.min(1, v * 3 + 0.2); const go: V = [q[0] + d[0] * h, q[1] + d[1] * h, q[2] + d[2] * h];
      // Cabelo curto termina na nuca, rente à pele.
      q = s.steps < 6 && go[2] <= 0.901 ? [go[0], Math.max(go[1], q[1]), go[2]] : clear(hug(go, layer), layer);
      const g = s.fall * (0.35 + v); d = norm([d[0] * 0.9 + fl[0] * 0.08 - (s.steps > 8 && v > 0.6 ? q[0] * 1.5 : 0), d[1] * 0.9 + fl[1] * 0.08, d[2] * 0.9 - g * (s.steps > 8 ? 0.9 : 0.45)]);
      // O rosto fica livre: a mecha da frente desvia para o lado.
      if (s.steps > 8 && q[1] > 0.012 && q[2] < 0.962 && Math.abs(q[0]) < 0.05) q = [Math.sign(q[0] || 1) * (Math.abs(q[0]) * 0.4 + 0.05 * 0.6), Math.min(q[1], 0.026), q[2]];
    }
    L.add(line, (v) => (v[2] < 0.9 ? [v[0] * 1.2, v[1] + 0.012, 0.005] : outward(v)), s.wide * r(0.75, 1.25), r(0.74, 1.24), r(50), 0.24, 0.1);
  });
  return [base, L.geo()];
}
/** Elástico do rabo de cavalo ou do coque. */
const band = (c: V, tail: boolean) => { const g = sheet(20, 8, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2, q = (tail ? 0.0092 : 0.0125) + Math.cos(b) * 0.0028; return tail ? [c[0] + Math.cos(a) * q, c[1] - 0.004 + Math.sin(b) * 0.0028, c[2] + Math.sin(a) * q] : [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q * 0.9, c[2] + Math.sin(b) * 0.0028]; }, c, () => ({ tone: 0.25 })); return g; };

/** Sobrancelhas e barba, com a raiz sobre a pele. */
export function faceHair(soft: boolean, beard: Avatar['beard']) {
  const l = headPrims(soft), L = new Locks(), r = dice(41);
  /** Pele na direção `a` (0 é a frente), na altura `z`. */
  const hit = (a: number, z: number, y0 = 0): V | null => { let q = 0.1; const s = Math.sin(a), c = Math.cos(a); for (let i = 0; i < 60; i++) { const d = field(l, s * q, y0 + c * q, z); if (Math.abs(d) < 1e-4) return [s * q, y0 + c * q, z]; q -= d * 0.8; if (q < 0.005) return null; } return [s * q, y0 + c * q, z]; };
  const slope = (p: V): V => { const e = 0.001; return norm([field(l, p[0] + e, p[1], p[2]) - field(l, p[0] - e, p[1], p[2]), field(l, p[0], p[1] + e, p[2]) - field(l, p[0], p[1] - e, p[2]), field(l, p[0], p[1], p[2] + e) - field(l, p[0], p[1], p[2] - e)]); };
  const strand = (p: V, dir: V, len: number, wide: number, tone: number, lift = 0.2, steps = 3) => {
    const n = slope(p), line: V[] = []; let q: V = [p[0] - n[0] * 0.0002, p[1] - n[1] * 0.0002, p[2] - n[2] * 0.0002], d = norm(dir); const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; d = norm([d[0] - n[0] * (k - lift), d[1] - n[1] * (k - lift), d[2] - n[2] * (k - lift)]);
    for (let i = 0; i <= steps; i++) { line.push(q); q = [q[0] + (d[0] * len) / steps, q[1] + (d[1] * len) / steps, q[2] + (d[2] * len) / steps]; d = norm([d[0] - n[0] * lift * 0.5, d[1] - n[1] * lift * 0.5, d[2] - n[2] * lift * 0.5]); }
    L.add(line, () => n, wide, tone, r(50), 0.2, 0.15);
  };
  for (const k of [-1, 1]) for (let i = 0; i < 130; i++) {
    const u = r(), x = 0.0078 + u * 0.0225, arch = 0.9455 + 0.0032 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.62) - 0.0032 * step(0.62, 1, u), half = (soft ? 0.001 : 0.0016) * (1 - 0.65 * step(0.5, 1, u)) * (0.6 + 0.4 * step(0, 0.15, u)), z = arch + r(-half, half), a = Math.atan2(x, 0.045), p = hit(a * k, z);
    if (p) strand([p[0], p[1], p[2]], [k * (0.75 + u * 0.4), 0, 0.55 - u * 0.75], r(0.0036, 0.0058), 0.00075, r(0.6, 0.95), 0.12);
  }
  if (beard !== 'nenhuma') {
    const full = beard === 'cheia', dots = beard === 'rala';
    if (beard !== 'bigode') for (let i = 0; i < (full ? 2300 : 1900); i++) {
      const a = r(-1.5, 1.5), b = Math.abs(a), top = b > 1.12 ? 0.926 : 0.8985 + 0.024 * step(0.45, 1.15, b), z = r(0.866, top), p = hit(a, z, -0.002); if (!p) continue;
      const x = Math.abs(p[0]); if (p[1] < -0.004 || (z > top - 0.004 && r() > 0.5)) continue;
      if (x < 0.0145 && z > 0.8855 && z < 0.9) { if (!(z < 0.8878 && r() > 0.3)) continue; }
      if (z > 0.8985 && x < 0.018) continue;
      if (dots) strand(p, [0, 0, -1], r(0.0012, 0.0022), 0.0009, r(0.7, 1), 0.25, 2); else strand(p, [p[0] * 6 + r(-0.25, 0.25), 0.15, -1], r(0.008, 0.0125) * (z < 0.885 ? 1.25 : 0.85), 0.0036, r(0.7, 1.2), 0.32);
    }
    for (let i = 0; i < (dots ? 240 : 420); i++) {
      const k = r() > 0.5 ? 1 : -1, u = r(), x = 0.0012 + u * 0.0135, z = 0.9032 - u * 0.0048 + r(-0.0014, 0.0012), p = hit(Math.atan2(x, 0.052) * k, z); if (!p) continue;
      if (dots) strand(p, [k * 0.4, 0, -1], r(0.0012, 0.002), 0.0009, r(0.7, 1), 0.25, 2); else strand(p, [k * (0.75 + u * 0.5), 0.05, -0.75], r(0.0055, 0.008), 0.0021, r(0.7, 1.15), 0.22);
    }
  }
  return L.geo();
}

/* ---------- Acessórios ---------- */

/** Boné ou chapéu: uma casca de pano, a aba e os detalhes escuros, com `loose` de folga para o cabelo. */
export function hatGeo(kind: Avatar['hat'], loose: number) {
  const cap = kind === 'bone', cen: V = [0, -0.005, cap ? 0.952 : 0.957], rx = 0.0495 + loose, ry = 0.063 + loose, main: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], tilt = (p: V): V => { const a = cap ? 0.1 : 0.05, y = p[1] - cen[1], z = p[2] - cen[2]; return [p[0], cen[1] + y * Math.cos(a) - z * Math.sin(a), cen[2] + z * Math.cos(a) + y * Math.sin(a)]; };
  // Perfil do lado de fora, da borda ao topo, e a volta por dentro.
  const prof = (v: number): [number, number] => { if (cap) { const e = v * Math.PI * 0.5; return [Math.cos(e) ** 0.8, Math.sin(e) * 0.054]; } const e = Math.min(1, v / 0.72); return v < 0.72 ? [1 - 0.2 * e, e * 0.044] : [0.8 * Math.cos(((v - 0.72) / 0.28) * Math.PI * 0.5) ** 0.7, 0.044 + 0.006 * Math.sin(((v - 0.72) / 0.28) * Math.PI)]; };
  main.push(sheet(64, 24, (u, v) => { const a = u * Math.PI * 2, [q, h] = prof(v), pinch = cap ? 1 : 1 - 0.24 * step(0.3, 0.72, v) * Math.exp(-(((Math.abs(Math.sin(a)) - 0.55) / 0.35) ** 2)) * step(-0.2, 0.6, Math.cos(a)), dent = cap ? 0 : 0.011 * step(0.72, 0.95, v) * step(1, 0.2, Math.abs(Math.sin(a) * q)); return tilt([Math.sin(a) * rx * q * pinch, cen[1] + Math.cos(a) * ry * q, cen[2] + h - dent]); }, cen,
    (u, v) => { const seam = cap ? Math.min(...[0, 1, 2, 3, 4, 5, 6].map((k) => Math.abs(u - k / 6))) : 1; return { tone: seam < 0.004 ? 0.72 : 1, uv: cap ? [0.0165 + v * 0.09, 9] : [9, 9] }; }));
  if (cap) {
    main.push(sheet(28, 12, (u, v) => { const s = (u - 0.5) * 2, w = v < 0.5 ? v * 2 : 2 - v * 2, a = s * 0.98, y0 = cen[1] + Math.cos(a) * ry * 0.985, x0 = Math.sin(a) * rx * 0.985, out = 0.043 * Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 2.6)) * w; return tilt([x0 * (1 + 0.08 * w), y0 + out, cen[2] + 0.002 - 0.009 * s * s - 0.12 * out + (v < 0.5 ? 0.0011 : -0.0011) * Math.min(1, (1 - w) * 6 + 0.2)]); }, [0, 0.07, 0.7], (_, v) => ({ tone: v > 0.5 ? 0.6 : 0.97, uv: [v < 0.5 ? (1 - v * 2) * 0.05 + 0.012 : 9, 9] })));
    main.push(sheet(12, 6, (u, v) => { const a = u * Math.PI * 2, e = v * Math.PI * 0.5; return tilt([Math.cos(a) * 0.0042 * Math.cos(e), cen[1] + Math.sin(a) * 0.0042 * Math.cos(e), cen[2] + 0.0535 + Math.sin(e) * 0.0024]); }, [0, 0, 0.9], () => ({ tone: 0.85 })));
  } else {
    main.push(sheet(72, 20, (u, v) => { const a = u * Math.PI * 2, up = v < 0.5, w = up ? v * 2 : 2 - v * 2, q = 0.97 + 0.76 * w, roll = 0.010 * w * w * (Math.sin(a) ** 2) * 1.2 - 0.0035 * w * w * Math.cos(a) ** 2; return tilt([Math.sin(a) * rx * q * 1.03, cen[1] + Math.cos(a) * ry * (1 + (q - 1) * 0.82), cen[2] + roll + (up ? 0.0012 : -0.0012) * Math.sqrt(1 - w * w * 0.98)]); }, [0, 0, 0.5], (_, v) => ({ tone: v > 0.5 ? 0.7 : 1, uv: [(1 - Math.abs(1 - v * 2 < 0 ? 2 - v * 2 : v * 2)) * 0.07 + 0.004, 9] })));
    trim.push(sheet(64, 4, (u, v) => { const a = u * Math.PI * 2; return tilt([Math.sin(a) * rx * (1.018 - 0.035 * v), cen[1] + Math.cos(a) * ry * (1.018 - 0.035 * v), cen[2] + 0.001 + v * 0.0165]); }, cen, () => ({ tone: 1 })));
  }
  return { main, trim };
}
/** Óculos: aros de acetato, ponte, hastes e lentes. */
export function glassesGeo() {
  const cx = 0.0203, y = 0.0585, z = 0.9318, rx = 0.0143, rz = 0.012, wrap = 0.12, frame: THREE.BufferGeometry[] = [], lens: THREE.BufferGeometry[] = [];
  const rim = (k: number, a: number, s: number): V => { const c = Math.cos(a), d = Math.sin(a), e = 2 / 2.7, x = Math.sign(c) * Math.abs(c) ** e * rx * s, h = Math.sign(d) * Math.abs(d) ** e * rz * s; return [k * (cx + x), y - (x + rx) * wrap, z + h * (1 - 0.05 * (x / rx))]; };
  const tube = (line: V[], w: number, h: number) => frame.push(sheet(line.length - 1, 8, (u, v) => { const i = u * (line.length - 1), a = Math.min(line.length - 2, Math.floor(i)), t = i - a, p = line[a].map((q, e) => q + (line[a + 1][e] - q) * t) as V, d = norm([line[a + 1][0] - line[a][0], line[a + 1][1] - line[a][1], line[a + 1][2] - line[a][2]]), s = norm(cross(d, [0, 0, 1])), b = v * Math.PI * 2; return [p[0] + s[0] * Math.cos(b) * w, p[1] + s[1] * Math.cos(b) * w, p[2] + Math.sin(b) * h]; }, [0, 0, z]));
  for (const k of [-1, 1]) {
    frame.push(sheet(48, 8, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2, p = rim(k, a, 1 + Math.cos(b) * 0.085); return [p[0], p[1] + Math.sin(b) * 0.0014, p[2]]; }, [k * cx, y - 0.02, z]));
    lens.push(sheet(32, 4, (u, v) => { const p = rim(k, u * Math.PI * 2, v * 0.99); return [p[0], p[1] + 0.0009 * (1 - v * v), p[2]]; }, [k * cx, 0, z]));
    tube([[k * (cx + rx), y - 2 * rx * wrap, z + 0.004], [k * 0.0425, 0.044, z + 0.004], [k * 0.0465, 0.02, z + 0.003], [k * 0.0482, -0.002, z + 0.003], [k * 0.0478, -0.012, z - 0.002], [k * 0.0465, -0.02, z - 0.013]], 0.0009, 0.0016);
  }
  tube([-1, -0.5, 0, 0.5, 1].map((q): V => [q * (cx - rx), y + 0.0022 * (1 - q * q), z + 0.0032 + 0.001 * (1 - q * q)]), 0.0011, 0.0014);
  return { frame, lens };
}
