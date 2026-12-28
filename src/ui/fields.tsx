import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { calc, isFeet } from './format';
import { readImage } from './images';
import { flash, useLayers } from './dialog';

/**
 * Campo numérico. Aplica ao sair ou com Enter, aceita vírgula e contas (3,5+0,15).
 * Em centímetros vira polegadas, e em metros vira pés, quando o projeto usa pés.
 */
export function NumField({ label, value, unit = 'cm', min = 1, max = 5000, onChange }: {
  label: string; value: number; unit?: 'cm' | 'm' | '°' | '°C' | '%' | 'm²' | 'R$' | 'un'; min?: number; max?: number; onChange: (v: number) => void;
}) {
  const ft = isFeet(), k = unit === 'm' ? (ft ? 30.48 : 100) : unit === 'cm' && ft ? 2.54 : 1;
  const name = unit === 'm' && ft ? 'pés' : unit === 'cm' && ft ? 'pol' : unit;
  const digits = unit === 'm' || unit === 'R$' ? 2 : unit === 'cm' && ft ? 1 : 0;
  const show = (value / k).toFixed(digits).replace('.', ',');
  const [text, setText] = useState(show);
  useEffect(() => setText(show), [show]);
  const commit = () => {
    const n = unit === 'un' ? Math.round(calc(text)) : calc(text) * k;
    if (Number.isFinite(n) && text !== show) onChange(Math.max(min, Math.min(max, n)));
    setText(show);
  };
  return (
    <label className="field"><span>{label}</span>
      <span className="num"><input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(show); } }} /><i>{name}</i></span>
    </label>
  );
}

export function Swatches({ label, colors, value, onChange }: { label: string; colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="field wide"><span>{label}</span>
      <div className="swatches">
        {colors.map((c) => <button key={c} aria-label={`Cor ${c}`} aria-pressed={c === value} style={{ background: c }} onClick={() => onChange(c)} />)}
        <label className="custom" title="Outra cor"><input type="color" value={value} aria-label="Outra cor" onChange={(e) => onChange(e.target.value)} /></label>
      </div>
    </div>
  );
}

/** Cor única, com botão opcional para voltar ao padrão. */
export function Color({ label, value, onChange, onClear }: { label: string; value: string; onChange: (c: string) => void; onClear?: () => void }) {
  return (
    <div className="field"><span>{label}</span>
      <span className="color"><input type="color" value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} />{onClear && <button className="link" onClick={onClear}>Voltar</button>}</span>
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange, wide }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void; wide?: boolean }) {
  return <label className={`field ${wide ? 'wide' : ''}`}><span>{label}</span><select value={value} onChange={(e) => onChange(e.target.value as T)}>{(Object.entries(options) as [T, string][]).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>;
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="check wide"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function Slider({ label, value, min, max, step, text, onChange }: { label: string; value: number; min: number; max: number; step: number; text: string; onChange: (v: number) => void }) {
  return <label className="field wide slider"><span>{label}<b>{text}</b></span><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>;
}

export function Segment<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: Record<T, string>; onChange: (v: T) => void }) {
  return <div className="field wide"><span>{label}</span><div className="segment" role="group" aria-label={label}>{(Object.entries(options) as [T, string][]).map(([k, n]) => <button type="button" key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{n}</button>)}</div></div>;
}

/** Bloco que abre e fecha dentro dos painéis. */
export function Fold({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return <details className="fold wide" open={open}><summary>{title}</summary><div className="fields">{children}</div></details>;
}

/** Botão que pede uma imagem do aparelho e a entrega já reduzida. */
export function ImageButton({ label, max, limit, onPick }: { label: string; max: number; limit: number; onPick: (img: { src: string; w: number; h: number }) => void }) {
  const input = useRef<HTMLInputElement>(null), id = useId();
  return <>
    <button className="btn wide" onClick={() => input.current!.click()}><ImagePlus size={17} />{label}</button>
    <input ref={input} id={id} aria-label={label} type="file" accept="image/*" hidden onChange={async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      try { onPick(await readImage(f, max, limit)); } catch (x) { flash((x as Error).message); }
    }} />
  </>;
}

export function Dialog({ title, onClose, children, big }: { title: string; onClose: () => void; children: ReactNode; big?: boolean }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    addEventListener('keydown', k);
    useLayers.setState((s) => ({ n: s.n + 1 }));
    // Leva o leitor de tela e o teclado para dentro da janela.
    if (!box.current!.contains(document.activeElement)) box.current!.focus({ preventScroll: true });
    return () => { removeEventListener('keydown', k); useLayers.setState((s) => ({ n: s.n - 1 })); };
  }, []);
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} className={`dialog ${big ? 'large' : ''}`} role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div>
    </div>
  );
}
