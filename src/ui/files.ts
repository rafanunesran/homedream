import type { Project } from '../model/types';
import { uid } from '../model/types';

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export const fileName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'projeto';

export const exportProject = (p: Project) => download(new Blob([JSON.stringify({ app: 'casa-dos-sonhos', version: 1, project: p })], { type: 'application/json' }), `${fileName(p.name)}.json`);

/** Lê uma cópia de projeto. O projeto entra com id novo, para não sobrescrever um existente. */
export function parseProject(text: string): Project {
  const p = (JSON.parse(text) as { project?: Project }).project;
  const ok = p && typeof p.name === 'string' && Array.isArray(p.floors) && p.floors.length > 0 &&
    p.floors.every((f) => typeof f.id === 'string' && [f.walls, f.openings, f.items, f.rooms].every(Array.isArray));
  if (!ok) throw new Error('formato');
  return { ...p, id: uid() + uid(), updatedAt: Date.now() };
}

/** Desenha a planta visível em uma imagem, sem grade nem marcas de seleção. */
export async function planImage(box: { x0: number; y0: number; x1: number; y1: number }): Promise<Blob | null> {
  const src = document.querySelector<SVGSVGElement>('[data-plan]');
  if (!src) return null;
  const svg = src.cloneNode(true) as SVGSVGElement;
  svg.querySelectorAll('[data-aux]').forEach((n) => n.remove());
  const m = 115, w = box.x1 - box.x0 + 2 * m, h = box.y1 - box.y0 + 2 * m;
  const k = Math.min(4, 2400 / Math.max(w, h));
  svg.setAttribute('viewBox', `${box.x0 - m} ${box.y0 - m} ${w} ${h}`);
  svg.setAttribute('width', String(w * k));
  svg.setAttribute('height', String(h * k));
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('font-family', 'Arial, sans-serif');
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = w * k; cv.height = h * k;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, 0, 0);
  return new Promise((ok) => cv.toBlob(ok, 'image/png'));
}
