import { useEffect, useRef, useState } from 'react';
import type { Shot } from '../storage/blobs';
import { useEditor } from '../store';
import { Check, Dialog, Segment, Slider } from './fields';
import { flash } from './dialog';
import { keep } from './shots';

const ZERO = { light: 0, contrast: 0, color: 0, warm: 0 };
type Tune = typeof ZERO;
const LOOKS = { natural: 'Natural', quente: 'Fim de tarde', frio: 'Manhã fria', vivo: 'Cores vivas', pb: 'Preto e branco' };
const PRESET: Record<keyof typeof LOOKS, Tune> = { natural: ZERO, quente: { light: 0.04, contrast: 0.08, color: 0.12, warm: 0.45 }, frio: { light: 0.05, contrast: 0.05, color: -0.12, warm: -0.4 }, vivo: { light: 0.02, contrast: 0.18, color: 0.4, warm: 0.05 }, pb: { light: 0, contrast: 0.15, color: -1, warm: 0 } };

/** Muda os pixels no próprio canvas, para o resultado ser igual em qualquer navegador. */
function apply(g: CanvasRenderingContext2D, w: number, h: number, t: Tune) {
  const img = g.getImageData(0, 0, w, h), d = img.data, c = 1 + t.contrast, sat = 1 + t.color, add = t.light * 110, wr = t.warm * 26;
  for (let i = 0; i < d.length; i += 4) {
    const r = (d[i] - 128) * c + 128 + add + wr, gg = (d[i + 1] - 128) * c + 128 + add + wr * 0.25, b = (d[i + 2] - 128) * c + 128 + add - wr, l = 0.299 * r + 0.587 * gg + 0.114 * b;
    d[i] = l + (r - l) * sat; d[i + 1] = l + (gg - l) * sat; d[i + 2] = l + (b - l) * sat;
  }
  g.putImageData(img, 0, 0);
}

export function Retouch({ shot, onClose }: { shot: Shot; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), [src, setSrc] = useState<ImageBitmap | null>(null), [t, setT] = useState<Tune>(ZERO), [sign, setSign] = useState(false), [look, setLook] = useState<keyof typeof LOOKS | null>('natural');
  const name = useEditor((s) => s.project?.name ?? '');
  useEffect(() => { createImageBitmap(shot.blob).then(setSrc, () => { flash('Não consegui abrir esta foto.'); onClose(); }); }, [shot]);
  const draw = (c: HTMLCanvasElement, max: number) => {
    const k = Math.min(1, max / Math.max(src!.width, src!.height)), w = Math.round(src!.width * k), h = Math.round(src!.height * k);
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(src!, 0, 0, w, h);
    if (Object.values(t).some(Boolean)) apply(g, w, h, t);
    if (sign && name) { const f = Math.max(12, Math.min(w, h) / 24); g.font = `600 ${f}px Arial`; g.textAlign = 'right'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = f / 3; g.fillStyle = '#fff'; g.fillText(name, w - f, h - f); }
  };
  useEffect(() => { if (src && cv.current) draw(cv.current, 900); }, [src, t, sign]);
  const save = () => { const c = document.createElement('canvas'); draw(c, 8192); c.toBlob((b) => { if (b) { void keep(b, 'Foto retocada'); onClose(); } else flash('Não consegui salvar esta foto.'); }, 'image/png'); };
  const S = (k: keyof Tune, label: string, a = 'menos', b = 'mais') => <Slider label={label} min={-1} max={1} step={0.05} value={t[k]} text={Math.abs(t[k]) < 0.03 ? 'normal' : `${t[k] < 0 ? a : b} (${Math.round(Math.abs(t[k]) * 100)}%)`} onChange={(v) => { setT({ ...t, [k]: v }); setLook(null); }} />;
  return <Dialog title="Retocar foto" big onClose={onClose}>
    <div className="shot"><canvas ref={cv} aria-label="Foto com o retoque" /></div>
    <Segment label="Ajuste pronto" value={look} options={LOOKS} onChange={(k) => { setLook(k); setT(PRESET[k]); }} />
    <div className="fields flat">{S('light', 'Claridade')}{S('contrast', 'Contraste')}{S('color', 'Cor')}{S('warm', 'Tom', 'mais frio', 'mais quente')}<Check label="Escrever o nome do projeto na foto" value={sign} onChange={setSign} /></div>
    <p className="quiet">A foto original continua na galeria.</p>
    <div className="row"><button className="btn" onClick={onClose}>Voltar</button><button className="btn main" disabled={!src} onClick={save}>Salvar cópia</button></div>
  </Dialog>;
}
