import { useEditor } from '../store';

/** Um documento da nuvem vai até 1 MB; sobra margem para o resto do projeto. */
const ROOM = 900_000;

/** Lê uma imagem do aparelho, reduz e devolve como JPEG embutido. */
export async function readImage(file: File, max: number, limit: number): Promise<{ src: string; w: number; h: number }> {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); } catch { throw new Error('Não consegui abrir esta imagem. Use uma foto em JPG ou PNG.'); } finally { URL.revokeObjectURL(url); }
  const used = JSON.stringify(useEditor.getState().project).length;
  for (let k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), q = 0.82; ; q -= 0.12) {
    if (q < 0.4) { q = 0.7; k *= 0.75; }
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = cv.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);
    const src = cv.toDataURL('image/jpeg', q);
    if (src.length > limit) continue;
    if (used + src.length > ROOM) throw new Error('O projeto já tem imagens demais. Tire alguma antes de colocar outra.');
    return { src, w: cv.width, h: cv.height };
  }
}
