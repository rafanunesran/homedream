import type { Backdrop, Pt } from '../model/types';
import { readDxf } from '../model/dxfIn';
import { readImage } from './images';

type Base = Omit<Backdrop, 'x' | 'y'>;
const asFile = (cv: HTMLCanvasElement) => new Promise<File>((ok, no) => cv.toBlob((b) => (b ? ok(new File([b], 'planta.png', { type: 'image/png' })) : no(new Error('Não consegui desenhar este arquivo.'))), 'image/png'));
const canvas = (w: number, h: number) => { const cv = document.createElement('canvas'); cv.width = Math.round(w); cv.height = Math.round(h); const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); return { cv, g }; };
const MAX = 1800, LIMIT = 380_000;

/** DXF traz as medidas reais: a planta entra já na escala certa. */
export async function dxfBackdrop(file: File): Promise<Base> {
  const d = readDxf(await file.text()), w = d.x1 - d.x0, h = d.y1 - d.y0, k = MAX / Math.max(w, h, 1), m = 10;
  const { cv, g } = canvas(w * k + 2 * m, h * k + 2 * m);
  g.strokeStyle = '#1d3a30'; g.lineWidth = 2.6;
  g.beginPath();
  for (const l of d.lines) l.forEach((p: Pt, i) => { const x = (p.x - d.x0) * k + m, y = (p.y - d.y0) * k + m; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.stroke();
  const img = await readImage(await asFile(cv), MAX, LIMIT);
  return { src: img.src, pw: img.w, ph: img.h, scale: cv.width / img.w / k, rot: 0, opacity: 0.85 };
}

/** Abre um PDF e devolve quantas páginas tem e como transformar uma delas em fundo. */
export async function openPdf(file: File) {
  const [lib, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise.catch((e: { name?: string }) => { throw new Error(e.name === 'PasswordException' ? 'Este PDF tem senha. Tire a senha e tente de novo.' : 'Não consegui abrir este PDF.'); });
  const draw = async (n: number, size: number) => {
    const page = await doc.getPage(n), one = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: size / Math.max(one.width, one.height) }), { cv, g } = canvas(v.width, v.height);
    await page.render({ canvas: cv, canvasContext: g, viewport: v }).promise;
    return { cv, points: one.width };
  };
  return {
    pages: doc.numPages,
    preview: async (n: number) => (await draw(n, 260)).cv.toDataURL('image/png'),
    /** `ratio` é a escala do desenho (50 = 1:50); zero quando a pessoa não sabe. */
    backdrop: async (n: number, ratio: number): Promise<Base> => {
      const { cv, points } = await draw(n, MAX), img = await readImage(await asFile(cv), MAX, LIMIT);
      // Um ponto de PDF tem 1/72 de polegada no papel.
      return { src: img.src, pw: img.w, ph: img.h, scale: ratio ? (points / 72) * 2.54 * ratio / img.w : 1000 / img.w, rot: 0, opacity: 0.6 };
    },
    close: () => void task.destroy(),
  };
}
