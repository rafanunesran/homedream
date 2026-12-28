import { useEffect, useState, type ReactNode } from 'react';

/** Campo numérico em cm ou em metros. Só aplica ao sair do campo ou com Enter, e aceita vírgula. */
export function NumField({ label, value, unit = 'cm', min = 1, max = 5000, onChange }: {
  label: string; value: number; unit?: 'cm' | 'm'; min?: number; max?: number; onChange: (cm: number) => void;
}) {
  const show = unit === 'm' ? (value / 100).toFixed(2).replace('.', ',') : String(Math.round(value));
  const [text, setText] = useState(show);
  useEffect(() => setText(show), [show]);
  const commit = () => {
    const n = parseFloat(text.replace(/\./g, unit === 'm' && !text.includes(',') ? '.' : '').replace(',', '.'));
    const cm = Math.max(min, Math.min(max, unit === 'm' ? n * 100 : n));
    if (Number.isFinite(cm) && text !== show) onChange(cm);
    setText(show);
  };
  return (
    <label className="field"><span>{label}</span>
      <span className="num"><input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(show); } }} /><i>{unit}</i></span>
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

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div>
    </div>
  );
}
