import { create } from 'zustand';
import { setLook, stage } from '../editor/look';
import { uid } from '../model/types';
import { putBlob, type Shot } from '../storage/blobs';
import { useEditor } from '../store';
import { flash } from './dialog';

export const SIZES = {
  tela: { name: 'Como na tela', w: 0, h: 0 },
  hd: { name: 'HD (1280 × 720)', w: 1280, h: 720 },
  fhd: { name: 'Full HD (1920 × 1080)', w: 1920, h: 1080 },
  k4: { name: '4K (3840 × 2160)', w: 3840, h: 2160 },
  quadrado: { name: 'Quadrada (1080 × 1080)', w: 1080, h: 1080 },
  pe: { name: 'Em pé (1080 × 1920)', w: 1080, h: 1920 },
} as const;
export type Size = keyof typeof SIZES;

/** Foto que acabou de ser tirada, mostrada em tela cheia pela galeria. */
export const useShot = create<{ shot: Shot | null; kept: boolean }>(() => ({ shot: null, kept: true }));

export async function keep(blob: Blob | null, name: string) {
  const { project } = useEditor.getState();
  if (!blob || !project) { flash('Este navegador não conseguiu gerar a imagem.'); return; }
  const shot: Shot = { id: uid(), project: project.id, at: Date.now(), name, blob };
  let kept = true;
  try { await putBlob('fotos', shot); } catch { kept = false; }
  useShot.setState({ shot, kept });
}
const screen = () => {
  const c = stage.scene!.canvas.parentElement!, k = Math.min(3, Math.max(2, devicePixelRatio));
  return { w: Math.round((c.clientWidth * k) / 2) * 2, h: Math.round((c.clientHeight * k) / 2) * 2 };
};
async function job<T>(name: string, fn: () => Promise<T>) {
  setLook({ job: { name, at: 0 } });
  try { return await fn(); } catch { flash('Não deu certo desta vez. Tente um tamanho menor.'); return null; } finally { setLook({ job: null }); }
}
const tick = (name: string) => (at: number) => setLook({ job: { name, at } });

export async function shoot(size: Size, real = false) {
  const sc = stage.scene;
  if (!sc) return;
  const { w, h } = size === 'tela' ? screen() : SIZES[size];
  const b = real ? await job('Caprichando na luz', () => sc.realPhoto(w, h, w * h > 4e6 ? 40 : 72, tick('Caprichando na luz'))) : await sc.photo(w, h);
  if (b) await keep(b, real ? 'Foto realista' : 'Foto');
}
export async function shoot360() {
  const sc = stage.scene;
  if (!sc) return;
  const b = await job('Montando a foto 360°', () => sc.panorama(4096));
  if (b) await keep(b, 'Foto 360°');
}
export async function film(seconds: number) {
  const sc = stage.scene, p = useEditor.getState().project;
  if (!sc || !p) return;
  const b = await job('Gravando o vídeo', () => sc.video(p.cams ?? [], seconds, tick('Gravando o vídeo')));
  if (b) await keep(b, 'Vídeo'); else flash('Este navegador não grava vídeo.');
}
