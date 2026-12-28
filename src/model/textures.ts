import type { FloorMaterial } from './types';
import { FLOORS } from './catalog';

/** Lado do ladrilho de textura, em centímetros. A mesma imagem serve à planta e ao 3D. */
export const TILE_CM = 240;
const PX = 256;
const cache = new Map<FloorMaterial, HTMLCanvasElement>();
const urls = new Map<FloorMaterial, string>();

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

export function floorCanvas(m: FloorMaterial) {
  const hit = cache.get(m);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = PX;
  const g = cv.getContext('2d')!;
  const r = rng(m.length * 971 + m.charCodeAt(0));
  g.fillStyle = FLOORS[m].color;
  g.fillRect(0, 0, PX, PX);
  const shade = (a: number) => (a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`);
  if (m === 'madeira' || m === 'madeiraEscura') {
    const rows = 12, h = PX / rows;
    for (let i = 0; i < rows; i++) {
      const cut = Math.floor(r() * PX);
      for (const [x, w] of [[0, cut], [cut, PX - cut]]) {
        g.fillStyle = shade(r() * 0.16 - 0.08);
        g.fillRect(x, i * h, w, h);
      }
      g.fillStyle = shade(-0.18);
      g.fillRect(0, i * h, PX, 1);
      g.fillRect(cut, i * h, 1, h);
    }
  } else if (m === 'porcelanato' || m === 'ladrilho' || m === 'marmore') {
    const n = m === 'ladrilho' ? 8 : m === 'porcelanato' ? 4 : 3;
    const s = PX / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = shade(r() * 0.06 - 0.03);
      g.fillRect(i * s, j * s, s, s);
    }
    if (m === 'marmore') {
      g.strokeStyle = 'rgba(110,115,120,.22)';
      for (let k = 0; k < 9; k++) {
        g.beginPath();
        let x = r() * PX, y = r() * PX;
        g.moveTo(x, y);
        for (let q = 0; q < 5; q++) { x += r() * 40 - 8; y += r() * 40 - 12; g.lineTo(x, y); }
        g.stroke();
      }
    }
    g.fillStyle = shade(-0.14);
    for (let i = 0; i < n; i++) { g.fillRect(Math.round(i * s), 0, 1, PX); g.fillRect(0, Math.round(i * s), PX, 1); }
  } else {
    const dots = m === 'grama' ? 3200 : 1800;
    for (let i = 0; i < dots; i++) {
      g.fillStyle = shade((r() - 0.5) * (m === 'grama' ? 0.3 : 0.12));
      g.fillRect(r() * PX, r() * PX, 2, m === 'grama' ? 4 : 2);
    }
  }
  cache.set(m, cv);
  return cv;
}

export function floorUrl(m: FloorMaterial) {
  let u = urls.get(m);
  if (!u) { u = floorCanvas(m).toDataURL(); urls.set(m, u); }
  return u;
}
