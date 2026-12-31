/** Segurar um item do catálogo abre ele grande, em 3D, para girar. O X volta ao catálogo no mesmo lugar. */
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { Plus, Replace, X } from 'lucide-react';
import type { Turntable } from '../editor/turntable';
import { itemDef, OPENINGS } from '../model/catalog';
import { COBOGOS } from '../model/cobogo';
import { openingName, styleOf } from '../model/openings';
import { ROOF_EXTRAS } from '../model/roof';
import type { OpeningKind, RoofExtraKind } from '../model/types';
import { Dialog } from './fields';
import { meters } from './format';

const HOLD = 420, SLIP = 10, KEY = 'homedream:segurou';
const known = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };

/** Gesto de segurar na lista do catálogo. Vale para todo botão com `data-peek`; o botão direito do mouse faz o mesmo. */
export function useHold() {
  const [seen, setSeen] = useState<HTMLElement | null>(null), [fresh, setFresh] = useState(() => !known());
  const press = useRef({ timer: 0, x: 0, y: 0, held: false });
  const drop = () => clearTimeout(press.current.timer);
  useEffect(() => drop, []);
  const spot = (e: { target: EventTarget }) => (e.target as HTMLElement).closest<HTMLElement>('[data-peek]');
  const open = (b: HTMLElement) => {
    drop();
    press.current.held = true;
    setSeen(b); setFresh(false);
    try { localStorage.setItem(KEY, '1'); } catch { /* sem memória no aparelho, a dica volta */ }
  };
  return {
    seen, fresh,
    close: () => { press.current.held = false; seen?.focus({ preventScroll: true }); setSeen(null); },
    on: {
      onPointerDown: (e: PointerEvent) => {
        drop();
        press.current.held = false;
        const b = spot(e);
        if (!b || e.button || !e.isPrimary) return;
        Object.assign(press.current, { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { navigator.vibrate?.(12); open(b); }, HOLD) });
      },
      onPointerMove: (e: PointerEvent) => { if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > SLIP) drop(); },
      onPointerUp: drop, onPointerCancel: drop, onPointerLeave: drop,
      onContextMenu: (e: MouseEvent) => { const b = spot(e); if (!b) return; e.preventDefault(); if (!press.current.held) open(b); },
      // Soltar o dedo depois de segurar não pode valer como toque no item.
      onClickCapture: (e: MouseEvent) => { if (press.current.held && e.detail) { e.preventDefault(); e.stopPropagation(); } press.current.held = false; },
    },
  };
}

function about(key: string): { name: string; size: string; roof?: boolean } {
  const [what, id, style] = key.split('|'), three = (d: { w: number; d: number; h: number }) => `${meters(d.w)} de largura, ${meters(d.d)} de fundo e ${meters(d.h)} de altura`;
  if (what === 'telhado') { const d = ROOF_EXTRAS[id as RoofExtraKind]; return { name: d.name, size: three(d), roof: true }; }
  if (what === 'cobogo') return { name: `Cobogó ${COBOGOS[id].name.toLowerCase()}`, size: `Cada peça tem ${meters(COBOGOS[id].size)} de lado` };
  if (what === 'abertura') { const kind = id as OpeningKind, o = styleOf({ style: style || undefined }) ?? OPENINGS[kind]; return { name: openingName({ kind, style: style || undefined }), size: `${meters(o.width)} de largura e ${meters(o.height)} de altura` }; }
  const d = itemDef(id);
  return { name: d.name, size: three(d) };
}

export function ItemView({ from, swap, onClose }: { from: HTMLElement; swap: boolean; onClose: () => void }) {
  const key = from.dataset.peek!, { name, size, roof } = about(key);
  const box = useRef<HTMLDivElement>(null), api = useRef<Turntable | null>(null), [state, setState] = useState<'abrindo' | 'pronto' | 'falhou'>('abrindo');
  useEffect(() => {
    let live = true;
    import('../editor/turntable').then((t) => { if (live) { api.current = t.show(key, box.current!); setState('pronto'); } }).catch(() => { if (live) setState('falhou'); });
    return () => { live = false; api.current?.close(); api.current = null; };
  }, [key]);
  const keys = (e: KeyboardEvent) => {
    const x = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, y = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (x || y) { e.preventDefault(); api.current?.turn(x * 0.25, y * 0.2); }
  };
  return <Dialog title={name} big onClose={onClose}>
    <button className="btn icon shut" aria-label="Voltar ao catálogo" onClick={onClose}><X size={22} /></button>
    <div className="peek">
      <div ref={box} className="turn" tabIndex={0} role="img" aria-label={`${name} em 3D. Arraste, ou use as setas, para girar.`} onKeyDown={keys} />
      {state !== 'pronto' && <p className="quiet" role="status">{state === 'abrindo' ? 'Abrindo o 3D' : 'Não consegui mostrar este item em 3D agora. Feche e tente de novo.'}</p>}
    </div>
    <p className="quiet">{size}. Arraste para girar e use {matchMedia('(pointer: coarse)').matches ? 'dois dedos' : 'a rodinha do mouse'} para aproximar.</p>
    <button className="btn main" onClick={() => { onClose(); from.click(); }}>{swap ? <Replace size={18} /> : <Plus size={18} />}{swap ? 'Trocar por este' : roof ? 'Colocar no telhado' : 'Colocar na planta'}</button>
  </Dialog>;
}
