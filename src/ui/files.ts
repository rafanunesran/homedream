import type { Project } from '../model/types';
import { uid } from '../model/types';
import { THEMES } from '../editor/theme';
import { prefsOf, useEditor } from '../store';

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
export const parseProject = (text: string): Project => adopt((JSON.parse(text) as { project?: Project }).project);
/** Uma cópia de projeto ou o arquivo de “Baixar meus dados”, que traz todos. */
export function parseProjects(text: string): Project[] {
  const d = JSON.parse(text) as { project?: Project; projects?: Project[] };
  return Array.isArray(d.projects) ? d.projects.map(adopt) : [adopt(d.project)];
}
function adopt(p?: Project): Project {
  const ok = p && typeof p.name === 'string' && Array.isArray(p.floors) && p.floors.length > 0 &&
    p.floors.every((f) => typeof f.id === 'string' && [f.walls, f.openings, f.items, f.rooms].every(Array.isArray));
  if (!ok) throw new Error('formato');
  return { ...p, id: uid() + uid(), updatedAt: Date.now() };
}

type Bounds = { x0: number; y0: number; x1: number; y1: number };
/** Planta visível como SVG, sem grade nem marcas de seleção. */
export function planSvg(box: Bounds) {
  const src = document.querySelector<SVGSVGElement>('[data-plan]');
  if (!src) return null;
  const svg = src.cloneNode(true) as SVGSVGElement;
  svg.querySelectorAll('[data-aux]').forEach((n) => n.remove());
  const m = 115, w = box.x1 - box.x0 + 2 * m, h = box.y1 - box.y0 + 2 * m;
  const paper = THEMES[prefsOf(useEditor.getState().project).style].paper, bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  for (const [k, v] of Object.entries({ x: box.x0 - m, y: box.y0 - m, width: w, height: h, fill: paper === THEMES.cores.paper ? '#ffffff' : paper })) bg.setAttribute(k, String(v));
  svg.insertBefore(bg, svg.querySelector('defs')?.nextSibling ?? svg.firstChild);
  svg.setAttribute('viewBox', `${box.x0 - m} ${box.y0 - m} ${w} ${h}`);
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.setAttribute('font-family', 'Arial, sans-serif');
  svg.removeAttribute('class');
  return { text: new XMLSerializer().serializeToString(svg), w, h };
}
export async function planImage(box: Bounds): Promise<Blob | null> {
  const s = planSvg(box);
  if (!s) return null;
  const k = Math.min(4, 3000 / Math.max(s.w, s.h)), img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.text)}`;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = s.w * k; cv.height = s.h * k;
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((ok) => cv.toBlob(ok, 'image/png'));
}
