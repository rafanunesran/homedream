import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, SquareDashed } from 'lucide-react';
import type { AreaKind, LineKind, Pt } from '../model/types';
import { AREAS, LINES } from '../model/catalog';
import { dist, signedArea } from '../model/geometry';
import { setPrefs, useEditor, usePrefs } from '../store';
import { calc, isFeet, meters, sqm } from '../ui/format';

interface Props {
  draft: Pt | null; trail: Pt[]; tape: [Pt, Pt] | null;
  onWall(to: Pt): void; onPoint(to: Pt): void; onFinish(): void; onScale(cm: number): void;
}
const toCm = (t: string) => calc(t) * (isFeet() ? 30.48 : 100);

/** Barra com as opções da ferramenta e a medida exata do próximo trecho. */
export function DrawBar({ draft, trail, tape, onWall, onPoint, onFinish, onScale }: Props) {
  const { tool, lineKind, areaKind, ghostWall } = useEditor();
  const prefs = usePrefs();
  const [len, setLen] = useState('');
  const from = tool === 'parede' ? draft : trail.at(-1);
  const go = (x: number, y: number) => {
    const cm = toCm(len);
    if (!(cm > 4) || !from) return;
    (tool === 'parede' ? onWall : onPoint)({ x: from.x + x * cm, y: from.y + y * cm });
  };
  const exact = from && (tool === 'parede' || tool === 'linha' || tool === 'area') && (
    <div className="exact">
      <input inputMode="decimal" aria-label="Medida exata do trecho" placeholder={isFeet() ? 'pés' : 'metros'} value={len} onChange={(e) => setLen(e.target.value)} />
      {([[ArrowLeft, -1, 0, 'esquerda'], [ArrowUp, 0, -1, 'cima'], [ArrowDown, 0, 1, 'baixo'], [ArrowRight, 1, 0, 'direita']] as const).map(([I, x, y, n]) => <button key={n} className="btn icon" aria-label={`Traçar para ${n}`} disabled={!(toCm(len) > 4)} onClick={() => go(x, y)}><I size={18} /></button>)}
    </div>
  );
  if (tool === 'parede') return (
    <div className="drawbar">
      {exact || <><label>Espessura<select value={prefs.wall} onChange={(e) => setPrefs({ wall: Number(e.target.value) })}>{[5, 7, 10, 12, 15, 20, 25, 30].map((n) => <option key={n} value={n}>{n} cm</option>)}</select></label>
        <button className="btn" aria-pressed={ghostWall} onClick={() => useEditor.setState({ ghostWall: !ghostWall })}><SquareDashed size={18} />Divisória invisível</button></>}
    </div>
  );
  if (tool === 'linha' || tool === 'area') return (
    <div className="drawbar">
      {exact || (tool === 'linha'
        ? <label>Tipo<select value={lineKind} onChange={(e) => useEditor.setState({ lineKind: e.target.value as LineKind })}>{Object.entries(LINES).map(([k, l]) => <option key={k} value={k}>{l.name}</option>)}</select></label>
        : <label>Tipo<select value={areaKind} onChange={(e) => useEditor.setState({ areaKind: e.target.value as AreaKind })}>{Object.entries(AREAS).map(([k, l]) => <option key={k} value={k}>{l.name}</option>)}</select></label>)}
      {trail.length > (tool === 'area' ? 2 : 1) && <button className="btn main" onClick={onFinish}><Check size={18} />Fechar{tool === 'area' ? ` (${sqm(Math.abs(signedArea(trail)))})` : ''}</button>}
    </div>
  );
  if (tool === 'trena' && tape) return <div className="drawbar"><b className="big">{meters(dist(...tape))}</b></div>;
  if (tool === 'escala' && tape) return (
    <form className="drawbar" onSubmit={(e) => { e.preventDefault(); const cm = toCm(len); if (cm > 4) onScale(cm); }}>
      <label>Quanto mede de verdade<input inputMode="decimal" placeholder={isFeet() ? 'pés' : 'metros'} value={len} onChange={(e) => setLen(e.target.value)} /></label>
      <button className="btn main" disabled={!(toCm(len) > 4)}>Usar</button>
    </form>
  );
  return null;
}
