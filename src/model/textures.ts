import type { FloorMaterial, WallMaterial } from './types';
import { FLOORS } from './catalog';

/** Lado do ladrilho de textura, em centímetros. A mesma imagem serve à planta e ao 3D. */
export const TILE_CM = 240;
const PX = 256;
const cache = new Map<string, HTMLCanvasElement>();
const urls = new Map<FloorMaterial, string>();

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

function bricks(g: CanvasRenderingContext2D, r: () => number, shade: (a: number) => string, rows: number, cols: number) {
  const h = PX / rows, w = PX / cols;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * w + (j % 2 ? w / 2 : 0);
    g.fillStyle = shade(r() * 0.24 - 0.12);
    for (const dx of [0, -PX]) g.fillRect(x + dx, j * h, w, h);
    g.fillStyle = 'rgba(235,228,216,.75)';
    for (const dx of [0, -PX]) { g.fillRect(x + dx, j * h, 1.5, h); g.fillRect(x + dx, j * h, w, 1.5); }
  }
}

const walls = new Map<string, HTMLCanvasElement>();
/** Textura de parede em tons de cinza claro: a cor escolhida para a parede entra por multiplicação. */
export function wallCanvas(m: WallMaterial, fine = 1) {
  const hit = walls.get(m + fine);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = PX * fine;
  const g = cv.getContext('2d')!, r = rng(m.length * 577 + 3);
  g.scale(fine, fine);
  const shade = (a: number) => (a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`);
  g.fillStyle = '#e8e8e8';
  g.fillRect(0, 0, PX, PX);
  if (m === 'tijolo') bricks(g, r, shade, 32, 10);
  if (m === 'azulejo') { const n = 16, s = PX / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(r() * 0.1); g.fillRect(i * s, j * s, s, s); } g.fillStyle = shade(-0.25); for (let i = 0; i < n; i++) { g.fillRect(i * s, 0, 1, PX); g.fillRect(0, i * s, PX, 1); } }
  if (m === 'ripado') { const n = 40, s = PX / n; for (let i = 0; i < n; i++) { g.fillStyle = shade(-0.5); g.fillRect(i * s, 0, s * 0.35, PX); g.fillStyle = shade(r() * 0.12 - 0.06); g.fillRect(i * s + s * 0.35, 0, s * 0.65, PX); } }
  if (m === 'listras') { const n = 12, s = PX / n; g.fillStyle = shade(-0.13); for (let i = 0; i < n; i += 2) g.fillRect(i * s, 0, s, PX); }
  if (m === 'pedra') { const n = 10, h = PX / n; for (let j = 0; j < n; j++) { let x = 0; while (x < PX) { const w = 20 + r() * 40; g.fillStyle = shade(-0.05 - r() * 0.3); g.fillRect(x, j * h, w - 1.5, h - 1.5); x += w; } } }
  if (m === 'cimento') for (let i = 0; i < 260; i++) { g.fillStyle = shade((r() - 0.5) * 0.07); g.beginPath(); g.arc(r() * PX, r() * PX, 8 + r() * 30, 0, 7); g.fill(); }
  walls.set(m + fine, cv);
  return cv;
}

/** `fine` multiplica a definição do mesmo desenho. */
export function floorCanvas(m: FloorMaterial, fine = 1) {
  const hit = cache.get(m + fine);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = PX * fine;
  const g = cv.getContext('2d')!;
  g.scale(fine, fine);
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
  } else if (m === 'deck') {
    const n = 16, h = PX / n;
    for (let i = 0; i < n; i++) { g.fillStyle = shade(r() * 0.14 - 0.07); g.fillRect(0, i * h, PX, h); g.fillStyle = shade(-0.4); g.fillRect(0, i * h, PX, 2); }
  } else if (m === 'xadrez') {
    const n = 8, s = PX / n;
    g.fillStyle = '#4a4f54';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) g.fillRect(i * s, j * s, s, s);
  } else if (m === 'espinha') {
    // Blocos em L que se repetem a cada 4 larguras.
    const s = PX / 16;
    const plank = (x: number, y: number, w: number, h: number) => {
      const tone = shade(r() * 0.2 - 0.1);
      for (const dx of [-PX, 0, PX]) for (const dy of [-PX, 0, PX]) {
        g.fillStyle = tone; g.fillRect(x + dx, y + dy, w, h);
        g.strokeStyle = shade(-0.2); g.lineWidth = 1; g.strokeRect(x + dx, y + dy, w, h);
      }
    };
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
      const x = ((i + j * 8) % 16) * s, y = i * s, X = ((i + j * 8 + 4) % 16) * s;
      if (j < 2) { plank(x, y, 4 * s, s); plank(X, y, s, 4 * s); }
    }
  } else if (m === 'hexagonal') {
    const R = PX / 12, w = PX / 7, hh = PX / 8;
    for (let j = -1; j < 9; j++) for (let i = -1; i < 8; i++) {
      const cx = i * w + (j % 2 ? w / 2 : 0), cy = j * hh;
      g.beginPath();
      for (let k = 0; k < 6; k++) g.lineTo(cx + Math.sin((k * Math.PI) / 3) * w / Math.sqrt(3), cy + Math.cos((k * Math.PI) / 3) * R);
      g.closePath();
      g.strokeStyle = shade(-0.28); g.stroke();
    }
  } else if (m === 'tijolo') {
    bricks(g, r, shade, 24, 8);
  } else if (m === 'pedra') {
    const n = 6, s = PX / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i * s + (j % 2) * s * 0.5) % PX;
      for (const dx of [0, -PX]) { g.fillStyle = shade(-0.3); g.fillRect(x + dx, j * s, s, s); g.fillStyle = FLOORS[m].color; g.beginPath(); g.roundRect(x + dx + 2, j * s + 2, s - 4, s - 4, 9); g.fill(); }
      g.fillStyle = shade(r() * 0.2 - 0.1); g.beginPath(); g.roundRect(x + 2, j * s + 2, s - 4, s - 4, 9); g.fill();
    }
  } else {
    const dots = m === 'grama' ? 3200 : 1800;
    for (let i = 0; i < dots; i++) {
      g.fillStyle = shade((r() - 0.5) * (m === 'grama' ? 0.3 : m === 'granito' ? 0.5 : 0.12));
      g.fillRect(r() * PX, r() * PX, 2, m === 'grama' ? 4 : 2);
    }
  }
  cache.set(m + fine, cv);
  return cv;
}

export function floorUrl(m: FloorMaterial) {
  let u = urls.get(m);
  if (!u) { u = floorCanvas(m).toDataURL(); urls.set(m, u); }
  return u;
}
