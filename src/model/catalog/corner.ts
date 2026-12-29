import { box, METAL, rep, type Part } from './parts';

/** Miolo e frente na diagonal de um armário em L com braços de `a` cm. `face` é o giro que põe a frente reta. */
export function diagonal(w: number, d: number, most: number) {
  const a = Math.min(Math.max(most, w * 0.36, d * 0.36), w * 0.6, d * 0.6);
  const L = Math.hypot(w - a, d - a), g = Math.atan2(d - a, w - a), nx = Math.sin(g), ny = Math.cos(g), r = (-g * 180) / Math.PI;
  const at = (u: number, v: number) => ({ x: a / 2 + u * Math.cos(g) + v * nx, y: a / 2 - u * Math.sin(g) + v * ny, r });
  const t = Math.min(a * 1.38, ((w - a) * (d - a)) / L + 3);
  return { a, L, at, face: -r, core: { ...box(0, 0, 0, L, t, 1), ...at(0, -t / 2 - 2) } };
}
/** Armário de canto com portas na diagonal: `cols` lado a lado e `rows` uma sobre a outra. */
export function cornerCabinet(w: number, d: number, h: number, most: number, cols: number, rows: number): Part[] {
  const c = diagonal(w, d, most), a = c.a, dw = (c.L - 3) / cols, dh = (h - 4) / rows;
  return [box(0, -d / 2 + a / 2, 0, w, a, h), box(-w / 2 + a / 2, 0, 0, a, d, h), { ...c.core, h },
    ...rep(rows, (k) => rep(cols, (j) => { const u = -c.L / 2 + 1.5 + dw * (j + 0.5), side = cols > 1 && j ? -1 : 1, z = 2 + k * dh; return [{ ...box(0, 0, z + 0.3, dw - 0.6, 2, dh - 0.6), ...c.at(u, -1) }, { ...box(0, 0, k ? z + 6 : z + dh - 26 - (rows > 1 ? 0 : dh - 30), 1.6, 2, 20, METAL), ...c.at(u + side * (dw / 2 - 4), 1) }]; }))];
}
