/** Carroceria lofteada: um só casco com capô, vidros, colunas, teto e arcos das rodas, desenhado pelas curvas de perfil de cada modelo. */
import type { Item } from '../../model/types';
import type { Part } from '../../model/catalog/parts';
import { Brush, cross, lerp, norm, sub, type Tone, type V } from './brush';
import { fit, form, type Piece } from './index';

type Line = [number, number][];
/** Alturas em fração da altura do carro, e posições de -1 (traseira) a 1 (frente). */
interface Spec { sill: number; belt: Line; top: Line; /** Para-brisa e vidro de trás: começo e fim. */ ws: [number, number]; rear: [number, number] | null; /** Colunas entre os vidros laterais. */ posts: number[]; doors: number[]; dia: number; /** Quanto os lados fecham em cima. */ lean?: number; round?: number; bed?: [number, number]; open?: boolean; fender?: boolean; grille?: 'larga' | 'fina' | 'nenhuma'; stripe?: string }
const SPECS: Record<string, Spec> = {
  carro: { sill: 0.17, belt: [[-1, 0.62], [-0.8, 0.66], [0, 0.63], [0.55, 0.61], [0.9, 0.52], [1, 0.45]], top: [[-1, 0.66], [-0.62, 0.71], [-0.42, 0.88], [-0.22, 0.98], [0.02, 0.985], [0.16, 0.94], [0.47, 0.67], [0.9, 0.57], [1, 0.48]], ws: [0.13, 0.47], rear: [-0.63, -0.33], posts: [-0.1], doors: [0.38, -0.1, -0.44], dia: 62 },
  carroHatch: { sill: 0.17, belt: [[-1, 0.62], [0, 0.61], [0.6, 0.6], [0.92, 0.52], [1, 0.45]], top: [[-1, 0.66], [-0.86, 0.86], [-0.68, 0.97], [-0.2, 0.99], [0.06, 0.965], [0.18, 0.92], [0.56, 0.66], [0.92, 0.57], [1, 0.48]], ws: [0.16, 0.55], rear: [-0.98, -0.76], posts: [-0.18, -0.62], doors: [0.42, -0.18, -0.56], dia: 62 },
  carroSuv: { sill: 0.2, belt: [[-1, 0.63], [0, 0.62], [0.6, 0.61], [0.94, 0.56], [1, 0.5]], top: [[-1, 0.7], [-0.93, 0.9], [-0.8, 0.965], [0, 0.98], [0.16, 0.95], [0.26, 0.9], [0.52, 0.68], [0.93, 0.615], [1, 0.54]], ws: [0.24, 0.52], rear: [-0.99, -0.86], posts: [-0.14, -0.56], doors: [0.44, -0.14, -0.54], dia: 74 },
  picape: { sill: 0.21, belt: [[-1, 0.6], [0, 0.6], [0.6, 0.6], [0.94, 0.55], [1, 0.48]], top: [[-1, 0.6], [-0.36, 0.6], [-0.34, 0.63], [-0.3, 0.95], [-0.22, 0.985], [0.16, 0.985], [0.24, 0.93], [0.46, 0.67], [0.94, 0.62], [1, 0.52]], ws: [0.2, 0.47], rear: [-0.35, -0.29], posts: [-0.02], doors: [0.4, -0.02, -0.32], dia: 76, bed: [-0.95, -0.38] },
  van: { sill: 0.14, belt: [[-1, 0.5], [0.6, 0.5], [0.86, 0.46], [1, 0.36]], top: [[-1, 0.95], [-0.96, 0.985], [0.36, 0.99], [0.5, 0.95], [0.82, 0.52], [0.95, 0.46], [1, 0.38]], ws: [0.49, 0.84], rear: null, posts: [0.44], doors: [0.66, 0.36, -0.1], dia: 68, lean: 0.1 },
  motorhome: { sill: 0.14, belt: [[-1, 0.46], [0.6, 0.46], [0.9, 0.42], [1, 0.34]], top: [[-1, 0.96], [-0.97, 0.99], [0.7, 0.99], [0.8, 0.93], [0.82, 0.68], [0.9, 0.5], [0.97, 0.43], [1, 0.36]], ws: [0.81, 0.92], rear: null, posts: [], doors: [0.76, 0.5], dia: 78, lean: 0.04, stripe: '#c98f3c' },
  carroConversivel: { sill: 0.18, belt: [[-1, 0.66], [-0.5, 0.7], [0, 0.66], [0.6, 0.62], [0.92, 0.52], [1, 0.45]], top: [[-1, 0.7], [-0.5, 0.74], [-0.42, 0.7], [0.14, 0.66], [0.4, 0.7], [0.92, 0.57], [1, 0.48]], ws: [2, 2], rear: null, posts: [], doors: [0.3, -0.28], dia: 62, open: true },
  carroFusca: { sill: 0.17, belt: [[-1, 0.4], [-0.8, 0.52], [-0.4, 0.6], [0.3, 0.6], [0.7, 0.54], [0.92, 0.44], [1, 0.34]], top: [[-1, 0.44], [-0.86, 0.66], [-0.62, 0.85], [-0.36, 0.96], [-0.08, 0.985], [0.12, 0.95], [0.2, 0.9], [0.38, 0.68], [0.7, 0.62], [0.9, 0.5], [1, 0.38]], ws: [0.19, 0.37], rear: [-0.66, -0.42], posts: [], doors: [0.3, -0.18], dia: 64, round: 1, fender: true, grille: 'nenhuma' },
  carroEletrico: { sill: 0.17, belt: [[-1, 0.54], [0, 0.56], [0.6, 0.55], [0.92, 0.48], [1, 0.4]], top: [[-1, 0.6], [-0.88, 0.8], [-0.66, 0.96], [-0.2, 0.99], [0.12, 0.96], [0.22, 0.9], [0.66, 0.6], [0.93, 0.52], [1, 0.43]], ws: [0.2, 0.64], rear: [-0.98, -0.7], posts: [-0.3], doors: [0.4, -0.3], dia: 58, round: 0.5, grille: 'fina' },
};
const on = (l: Line, t: number) => { if (t <= l[0][0]) return l[0][1]; for (let k = 1; k < l.length; k++) if (t <= l[k][0]) { const [a, y] = l[k - 1], [b, z] = l[k], p = l[k - 2] ?? l[k - 1], q = l[k + 1] ?? l[k], f = (t - a) / (b - a), m0 = ((z - p[1]) / (b - p[0] || 1)) * (b - a), m1 = ((q[1] - y) / (q[0] - a || 1)) * (b - a), f2 = f * f, f3 = f2 * f; return (2 * f3 - 3 * f2 + 1) * y + (f3 - 2 * f2 + f) * m0 * 0.7 + (3 * f2 - 2 * f3) * z + (f3 - f2) * m1 * 0.7; } return l.at(-1)![1]; };
const GLASSY = '#1c252d', TRIM = '#1a1b1e', LENS = '#eef2f4', RED = '#b3231f';

function hull(b: Brush, s: Spec, w: number, d: number, h: number, q: number) {
  const lean = s.lean ?? 0.3, R = s.dia / 2, wheels = [0.62, -0.62], sill = s.sill * h, soft = s.round ?? 0;
  const half = (t: number) => { const a = Math.abs(t), k = Math.max(0, (a - 0.72) / 0.28); return (w / 2) * (1 - (0.1 + 0.16 * soft) * k * k - 0.03 * soft * a) * (t < 0 ? 1 - 0.02 * a : 1); };
  const bottom = (t: number) => { const y = (t * d) / 2; let z = sill + (Math.abs(t) > 0.93 ? (Math.abs(t) - 0.93) * h * 0.55 : 0); for (const k of wheels) { const e = y - (k * d) / 2, r = R * 1.16; if (Math.abs(e) < r) z = Math.max(z, R + Math.sqrt(r * r - e * e)); } return z; };
  /** Seção em `t`: `u` de 0 (soleira) a 1 (meio do teto). */
  const at = (t: number, u: number): V => {
    const W = half(t), B = on(s.belt, t) * h, T = Math.max(B, on(s.top, t) * h), z0 = Math.min(bottom(t), B - 3), c = Math.min(1, Math.max(0, (T - B) / (h * 0.12))), C = T - B, y = (t * d) / 2;
    const p: [number, number][] = [[W * 0.95, z0], [W, lerp(z0, B, 0.4)], [W * 0.99, lerp(z0, B, 0.78)], [W * 0.945, B], [lerp(W * 0.82, W * 0.93 - C * lean, c), T - lerp(0.5, 6, c)], [lerp(W * 0.6, W * 0.86 - C * lean, c), T - lerp(0.2, 1.2, c)], [0, T + lerp(1.5, 1, c)]];
    const x = Math.min(5.9999, u * 6), i = Math.floor(x), f = x - i; if (i === 3) return [lerp(p[3][0], p[4][0], f) + Math.sin(f * Math.PI) * c * 1.2, lerp(p[3][1], p[4][1], f), y];
    const g = (k: number) => (i < 3 ? p[Math.max(0, Math.min(3, k))] : p[Math.max(4, Math.min(6, k))]), r = [0, 1].map((e) => { const [a, m, n, o] = [g(i - 1)[e], g(i)[e], g(i + 1)[e], g(i + 2)[e]]; return 0.5 * (2 * m + (n - a) * f + (2 * a - 5 * m + 4 * n - o) * f * f + (3 * m - a - 3 * n + o) * f * f * f); }); return [Math.max(0, r[0]), r[1], y];
  };
  const [w0, w1] = s.ws, T: number[] = [-1, -0.985, 1, 0.985, w0, w1, ...(s.rear ?? []), ...(s.bed ?? []), ...s.posts.flatMap((p) => [p - 0.018, p + 0.018])], n = q < 1 ? 16 : 46;
  for (let k = 0; k <= n; k++) T.push(-1 + (2 * k) / n);
  for (const k of wheels) for (let a = 0; a <= (q < 1 ? 4 : 12); a++) T.push(k - Math.cos((a / (q < 1 ? 4 : 12)) * Math.PI) * (R * 1.16 * 2) / d);
  const ts = [...new Set(T.filter((t) => t >= -1 && t <= 1).map((t) => Math.round(t * 2000) / 2000))].sort((a, z) => a - z).filter((t, k, l) => !k || t - l[k - 1] > 0.002), us = q < 1 ? [0, 0.17, 0.33, 0.5, 0.667, 0.833, 1] : [0, 0.08, 0.167, 0.25, 0.333, 0.42, 0.5, 0.515, 0.6, 0.652, 0.667, 0.75, 0.833, 0.9, 1];
  // Cor de cada quadro: vidro, coluna ou lataria. Os limites caem sempre numa linha da malha.
  const cls = (t: number, u: number): Tone => {
    const B = on(s.belt, t) * h, C = on(s.top, t) * h - B, tall = C > h * 0.09;
    if (s.open) return u > 0.667 && t > -0.42 && t < 0.13 ? TRIM : 1;
    if (t > w0 && t < w1) return u > 0.667 && u < 1.01 && (C > h * 0.012) ? GLASSY : u > 0.5 && u < 0.667 && t < w0 + (w1 - w0) * 0.45 && tall ? GLASSY : 1;
    if (s.rear && t > s.rear[0] && t < s.rear[1]) return u > 0.667 && C > h * 0.05 ? GLASSY : 1;
    if (s.bed && t > s.bed[0] && t < s.bed[1] && u > 0.667) return TRIM;
    if (u > 0.515 && u < 0.652 && tall && !(s.rear === null && t < 0.36) && t < w0 && t > (s.rear ? s.rear[1] : -0.9) - (s.rear && s.posts.length > 1 ? 0.12 : 0)) return s.posts.some((p) => Math.abs(t - p) < 0.019) ? TRIM : GLASSY;
    if (s.stripe && u > 0.333 && u < 0.5) return s.stripe;
    return u < 0.08 && s.dia > 70 ? '#2a2c30' : 1;
  };
  for (const side of [1, -1]) {
    const seen = new Map<string, number>(), pt = (i: number, j: number, c: Tone) => {
      const key = `${i},${j},${String(c)}`; let v = seen.get(key); if (v !== undefined) return v;
      const t = ts[i], u = us[j], e = 0.004, U = u > 0.499 && u < 0.501 ? [0.5, 0.505] : [Math.max(0, u - 0.01), Math.min(1, u + 0.01)], a = sub(at(Math.min(1, t + e), u), at(Math.max(-1, t - e), u)), z = sub(at(t, U[1]), at(t, U[0])), m = norm(cross(z, a)), p = at(t, u), g = u === 1 ? norm([0, m[1], m[2]]) : m, o = g[0] < -0.01 || (g[1] < -0.6 && u > 0.4) ? [-g[0], -g[1], -g[2]] as V : g;
      v = b.point([p[0] * side, p[1], p[2]], [o[0] * side, o[1], o[2]], c, typeof c === 'string' ? (c === GLASSY ? 0.07 : 0.6) : 0); seen.set(key, v); return v;
    };
    for (let i = 0; i < ts.length - 1; i++) for (let j = 0; j < us.length - 1; j++) { const c = cls((ts[i] + ts[i + 1]) / 2, (us[j] + us[j + 1]) / 2), P = pt(i, j, c), Q = pt(i + 1, j, c), S = pt(i + 1, j + 1, c), U = pt(i, j + 1, c); if (side > 0) b.idx.push(P, U, S, P, S, Q); else b.idx.push(P, S, U, P, Q, S); }
    // Frente e traseira fechadas, com cantos levemente abaulados.
    for (const t of [1, -1]) b.grid(us.length - 1, 4, (u, v) => { const p = at(t, u), k = Math.cos(v * Math.PI / 2); return [p[0] * side * k, p[1], p[2] + t * Math.sin(v * Math.PI / 2) * 2.2]; }, (u) => (u < 0.18 ? '#2a2c30' : 1));
    // Riscos das portas, maçanetas e retrovisor.
    const strip = (t: number, a: number, z: number, c: Tone, e: number) => b.grid(1, 8, (u, v) => { const p = at(t + (u - 0.5) * e, lerp(a, z, v)); return [(p[0] + 0.25) * side, p[1], p[2]]; }, () => c);
    if (q === 1) for (const t of s.doors) strip(t, 0.02, 0.498, '#101113', 1.1 / d * 2);
    if (q === 1) s.doors.slice(0, -1).forEach((t, k) => { const e = s.doors[k + 1] + 0.055, p = at(e, 0.4); b.block([(p[0] + 0.8) * side, p[1], p[2]], 2.4, 2.4, 15, 0.4, 2, 0.95); void t; });
    if (!s.open || q === 1) { const e = s.open ? 0.3 : lerp(w0, w1, 0.62), p = at(Math.min(0.9, e), 0.5); b.block([(p[0] + 8) * side, p[1] + 7, p[2] - 4], 17, 12, 9, 0.55, q < 1 ? 1 : 4); b.block([(p[0] + 8.5) * side, p[1] + 7, p[2] - 8.6], 13, 9, 1, 0.3, 1, '#a9b8c2'); b.block([p[0] * side, p[1] + 3, p[2] - 3], 8, 3, 5, 0.3, 1, TRIM); }
    // Para-lama saltado dos clássicos.
    if (s.fender) for (const k of wheels) b.grid(q < 1 ? 8 : 20, q < 1 ? 3 : 8, (u, v) => { const a = lerp(-0.12, 1.12, u) * Math.PI, r = v * Math.PI, y = (k * d) / 2 - Math.cos(a) * (R + 4 + Math.sin(r) * 9), z = R + Math.sin(a) * (R + 4 + Math.sin(r) * 9); return [side * (w / 2 - 28 + (1 - Math.cos(r)) * 14.4), Math.max(10, z), y]; });
    // Faróis e lanternas acompanham a chapa.
    const lampAt = (t: number, uu: [number, number], back: number, c: string, g: number) => b.grid(8, 3, (u, v) => { const p = at(t * (1 - back * u), lerp(uu[0], uu[1], v)); return [(p[0] + 0.6) * side, p[1], p[2] + t * 0.8 * (1 - u)]; }, (u, v) => (c === LENS && (u > 0.86 || v < 0.2) ? '#c9d3d8' : c), g);
    if (s.fender) { for (const [y, c, r] of [[d * 0.478, LENS, 9], [-d * 0.47 + 4, RED, 5]] as const) { b.ball([side * w * 0.33, h * 0.42, y], r * 2, r * 2, r * 1.5, c, 14, 0.06); b.lathe([[r, -0.6], [r + 1.2, 0], [r, 0.6]], 18, () => '#c3c9cd', [side * w * 0.33, h * 0.42 - 0.2, y]); } }
    else { lampAt(1, [0.36, 0.48], 0.09, LENS, 0.08); lampAt(-1, [0.35, 0.49], 0.07, RED, 0.1); for (const [t, c, g] of [[1, LENS, 0.08], [-1, RED, 0.1]] as const) { const p = at(t, 0.42); b.block([side * p[0] * 0.8, p[1] + 1, p[2] + t * 1.6], p[0] * 0.38, h * 0.055, 2.4, 0.3, 3, c, undefined, g); } }
  }
  // Grade, para-choque, placas e assoalho escuro entre as rodas.
  const f = at(1, 0.35), k = at(-1, 0.35), zf = d / 2 + 2, H = f[1] - s.sill * h;
  if (s.grille !== 'nenhuma') { const gw = w * (s.grille === 'fina' ? 0.34 : 0.42), gh = s.grille === 'fina' ? 5 : Math.min(16, H * 0.42); b.block([0, f[1] - 1, zf + 0.2], gw, gh, 1.6, 0.25, 2, '#141517'); if (q === 1 && gh > 6) for (let e = 0; e < 4; e++) b.block([0, f[1] - 1 - gh / 2 + (gh / 4) * (e + 0.5), zf + 1.1], gw * 0.94, 1, 0.6, 0.2, 1, '#8d9499'); b.lathe([[2.6, -0.4], [2.6, 0.4], [0.001, 0.6]], 12, () => '#d5dadd', [0, f[1] + gh / 2 + 3, zf]); }
  for (const [y, z] of [[zf, f[1] - H * 0.55], [-zf, k[1] - H * 0.1]] as const) { b.block([0, z, y + Math.sign(y) * 0.6], 38, 11, 0.9, 0.1, 1, '#f1f1ec'); b.block([0, z, y + Math.sign(y) * 1.15], 29, 5, 0.3, 0, 1, '#3a4046'); }
  if (s.fender) for (const e of [-1, 1]) b.tube([[-w * 0.42, h * 0.24, e * (d / 2 - 8)], [-w * 0.3, h * 0.24, e * (d / 2 + 2)], [w * 0.3, h * 0.24, e * (d / 2 + 2)], [w * 0.42, h * 0.24, e * (d / 2 - 8)]], () => 3.2, () => '#c3c9cd', 8, 10, 0.2);
  b.block([0, sill + (R * 2 + 6 - sill) / 2, 0], w - 46, R * 2 + 6 - sill, d * 0.9, 0.1, 1, '#141517');
  if (s.open) {
    // Conversível: para-brisa com moldura, bancos de couro, painel e volante.
    b.grid(8, 3, (u, v) => { const x = (u - 0.5) * 2, W = w / 2 - 17 - v * 7; return [x * W, h * (0.68 + v * 0.3), d * (0.185 - v * 0.075) - x * x * 9]; }, () => '#a9c3cf', 0.05);
    b.tube([[-w / 2 + 17, h * 0.67, d * 0.165], [-w / 2 + 25, h * 0.98, d * 0.092], [0, h * 0.995, d * 0.112], [w / 2 - 25, h * 0.98, d * 0.092], [w / 2 - 17, h * 0.67, d * 0.165]], () => 1.8, () => TRIM, 7, 20);
    for (const x of [-1, 1]) { b.block([x * w * 0.21, h * 0.6, -d * 0.04], 48, 18, 50, 0.4, 4, '#b98f63'); b.block([x * w * 0.21, h * 0.78, -d * 0.12], 46, 52, 16, 0.45, 4, '#c9a77f', ([a, y, z]) => [a, y, z - (y - h * 0.6) * 0.2]); b.block([x * w * 0.21, h * 1.01, -d * 0.145], 24, 13, 9, 0.6, 3, '#c9a77f'); }
    b.block([0, h * 0.68, d * 0.11], w - 40, 14, 24, 0.5, 4, '#26282b'); const t = new Brush(); t.tube([[0, 17, 0], [17, 0, 0], [0, -17, 0], [-17, 0, 0], [0, 17, 0]], () => 1.4, () => TRIM, 7, 24); b.join(t, [-w * 0.21, h * 0.76, d * 0.06]);
  }
}
/** Trailer: caixa de cantos redondos com janela, porta e faixa. */
export const CARS = new Set([...Object.keys(SPECS), 'moto', 'bicicleta']);
export function car(i: Item, own: Part[]): Piece[] {
  if (i.type === 'moto') return [...own.filter((p) => p.s === 'tuboX'), { ...mesh(i, 75, 200, 110, bike) }];
  if (i.type === 'bicicleta') return [...own.filter((p) => p.s === 'tuboX' && p.h > 50), { ...mesh(i, 60, 170, 100, cycle) }];
  const s = SPECS[i.type], back = i.type === 'carro', g = form(`carro:${i.type}:${[i.w, i.d, i.h].map(Math.round).join('x')}`, 90, (b, q) => hull(b, s, i.w, i.d, i.h, q)), p = fit(g, 'c', 1, 1, 1, 'louca');
  // Rodas do catálogo, janelas e toldo dos trailers continuam; o casco substitui o resto.
  const rest = own.filter((e) => e.s === 'tuboX' || (i.type === 'motorhome' && (e.w === 2 || e.w === 100)));
  return [...rest, back ? { ...p, r: 180, y: -p.y } : p];
}
const mesh = (i: Item, w: number, d: number, h: number, f: (b: Brush, w: number, d: number, h: number, q: number) => void) => fit(form(i.type, 60, (b, q) => f(b, w, d, h, q)), 'c', i.w / w, i.d / d, i.h / h, 'louca');
/** Moto com a frente em -y, montada em +z e virada no fim. */
function bike(b0: Brush, w: number, d: number, h: number, q: number) {
  const b = new Brush(), s = q < 1 ? 6 : 14, f = d * 0.35, st = '#aab1b6', bl = '#1a1b1e';
  for (const k of [-1, 1]) { b.tube([[k * 9, 29, f], [k * 9, h - 32, f - 22], [k * 8, h - 14, f - 30]], (t) => (t < 0.45 ? 2.8 : 2), (t) => (t < 0.45 ? '#33383d' : st), s, 6, 0.25); b.tube([[k * 8.5, 29, -f], [k * 9, 34, -f + 28], [k * 8, 42, -16]], () => 2.3, () => bl, s, 6); b.tube([[k * 10, 34, -f + 12], [k * 9, 62, -f + 30]], () => 2.6, (t) => (Math.floor(t * 12) % 2 ? '#c33a32' : '#8f2a24'), s, 14); b.tube([[0, h - 12, f - 30], [k * 14, h - 9, f - 32], [k * (w / 2 - 12), h - 7, f - 40], [k * (w / 2), h - 8, f - 46]], (t) => (t > 0.68 ? 2 : 1.3), (t) => (t > 0.68 ? bl : st), s, 14, 0.3); b.ball([k * (w / 2 - 9), h + 4, f - 34], 13, 9, 4, bl, 10); b.tube([[k * (w / 2 - 14), h - 7, f - 38], [k * (w / 2 - 9), h + 3, f - 35]], () => 0.7, () => bl, 5, 2); b.ball([k * 13, h - 26, f - 20], 6, 6, 7, '#e08a24', 8, 0.1); b.ball([k * 11, 66, -f - 4], 5, 5, 6, '#e08a24', 8, 0.1); }
  // Tanque em gota, banco em dois níveis, motor aletado, escape e para-lamas.
  b.block([0, 72, 16], 30, 24, 58, 0.75, q < 1 ? 3 : 8, 1, ([x, y, z]) => [x * lerp(0.55, 1, Math.min(1, Math.max(0, (z + 14) / 34))), y + (z - 16) * 0.12, z]); b.lathe([[3.4, 0], [3.4, 1.4], [0.001, 1.8]], 12, () => st, [0, 85, 20], 1, 0.2);
  b.block([0, 68, -26], 26, 11, 38, 0.55, 5, bl, ([x, y, z]) => [x, y + Math.max(0, -z - 26) * 0.18, z]); b.block([0, 75, -58], 21, 10, 34, 0.55, 5, bl); b.block([0, 69, -66], 17, 8, 40, 0.6, 4, 1, ([x, y, z]) => [x * lerp(1, 0.5, Math.min(1, Math.max(0, (-z - 50) / 36))), y - (z + 66) * 0.06, z]);
  for (let k = 0; k < 7; k++) b.block([0, 44 + k * 2.6, 8 + k * 1], 25, 1.2, 24, 0.2, 1, k % 2 ? '#5b6166' : st); b.block([0, 36, -2], 28, 20, 40, 0.4, 4, '#4a5056'); for (const k of [-1, 1]) { const o = b.size; b.lathe([[9, -2], [9.4, 0], [8, 2.4], [0.001, 3]], s * 2, () => st, [0, 0, 0], 1, 0.25); for (let e = o; e < b.size; e++) { const [x, y, z] = b.pos.slice(e * 3, e * 3 + 3), [a, c, n] = b.nor.slice(e * 3, e * 3 + 3); b.pos.splice(e * 3, 3, k * (y + 13), x + 36, z - 6 * k); b.nor.splice(e * 3, 3, k * c, a, n); } }
  b.tube([[-6, 50, 20], [-11, 40, 27], [-14, 26, 16], [-15, 24, -20], [-16, 32, -56], [-16, 36, -76]], (t) => (t > 0.62 ? 4.6 : 2.2), (t) => (t > 0.97 ? '#1a1b1e' : '#c9cfd3'), s, 26, 0.18);
  for (const [z, a0, a1] of [[f, 0.25, 0.86], [-f, 0.3, 0.95]] as const) b.grid(q < 1 ? 6 : 16, 5, (u, v) => { const a = lerp(a0, a1, u) * Math.PI, r = 32.5 + Math.sin(v * Math.PI) * 2.6; return [(0.5 - v) * 17, 29 + Math.sin(a) * r, z - Math.cos(a) * r]; });
  b.ball([0, h - 23, f - 14], 19, 19, 15, bl, 14); b.ball([0, h - 23, f - 10], 16.5, 16.5, 10, LENS, 14, 0.06); b.block([0, h - 9, f - 24], 13, 7, 5, 0.5, 3, bl); b.block([0, 70, -f - 17], 11, 5, 4, 0.4, 3, RED, undefined, 0.1); b.block([0, 58, -f - 22], 15, 11, 0.8, 0.1, 1, '#f1f1ec');
  b.tube([[6, 20, -4], [15, 6, -10], [19, 1, -14]], () => 1.1, () => bl, 6, 4);
  b0.join(b, [0, 0, 0], Math.PI);
}
/** Bicicleta: quadro de tubos, garfo, guidão, selim, coroa, corrente e pedais. Frente em -y. */
export function cycle(b0: Brush, w: number, d: number, h: number, q: number) {
  const b = new Brush(), s = q < 1 ? 5 : 10, f = d * 0.3, st = '#b9c0c5', bl = '#1a1b1e', T = (p: V[], r = 1.5, c: Tone = 1, n = 1) => b.tube(p, () => r, () => c, s, n, typeof c === 'string' ? 0.3 : 0), crank: V = [0, 29, -4], seat: V = [0, 74, -17], head: V = [0, 78, f - 17], low: V = [0, 64, f - 13];
  T([crank, seat]); T([[0, 71, -16.5], head]); T([crank, low], 1.9); T([low, [0, 84, f - 18.5]], 2.1);
  for (const k of [-1, 1]) { T([crank, [k * 5, 33, -f]], 0.9); T([[0, 70, -16], [k * 5, 33, -f]], 0.8); T([[k * 2, 64, f - 13], [k * 5, 55, f - 11], [k * 5, 33, f]], 1.1, 1, 6); T([[k * 7, 29, -4], [k * 9, 29 - k * 15, -4 + k * 7]], 1, st); b.block([k * 13, 29 - k * 15, -4 + k * 7], 9, 2.4, 7, 0.2, 1, bl); T([[0, 90, f - 20], [k * 9, 92, f - 18], [k * (w / 2 - 8), h - 4, f - 27], [k * (w / 2), h - 3.5, f - 33]], 1.1, st, 10); T([[k * (w / 2 - 10), h - 4, f - 27], [k * (w / 2), h - 3.5, f - 33]], 1.7, bl); }
  T([[0, 84, f - 18.5], [0, 91, f - 20]], 1.3, st); T([seat, [0, 84, -19]], 1.2, st);
  b.block([0, 88, -21], 15, 6, 27, 0.6, q < 1 ? 2 : 6, bl, ([x, y, z]) => [x * lerp(1, 0.28, Math.min(1, Math.max(0, (z + 26) / 16))), y, z]);
  const ring = (y: number, z: number, r: number, c: string) => { const o = b.size; b.lathe([[r * 0.8, -0.4], [r, -0.4], [r, 0.4], [r * 0.8, 0.4], [r * 0.8, -0.4]], s * 2, () => c, [0, 0, 0], 1, 0.3); for (let e = o; e < b.size; e++) { const [x, a, k] = b.pos.slice(e * 3, e * 3 + 3), [m, n, l] = b.nor.slice(e * 3, e * 3 + 3); b.pos.splice(e * 3, 3, a + 5, x + y, k + z); b.nor.splice(e * 3, 3, n, m, l); } };
  ring(29, -4, 8.5, st); ring(33, -f, 4, st); T([[5, 37.6, -4], [5, 37, -f]], 0.45, bl); T([[5, 20.6, -4], [5, 29, -f]], 0.45, bl); T([[5, 29, 3], [5, 29, -11]], 0.8, st); T([[5, 21, -4], [5, 37, -4]], 0.8, st);
  void d; b0.join(b, [0, 0, 0], Math.PI);
}
