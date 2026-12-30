import { useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, DoorClosed, DoorOpen } from 'lucide-react';
import { stage, useLook } from './look';

/** Controle redondo para andar com o polegar. */
export function Stick() {
  const [at, setAt] = useState({ x: 0, y: 0 }), id = useRef<number | null>(null), R = 38;
  const go = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R, k = Math.max(1, Math.hypot(x, y)), v = { x: x / k, y: y / k };
    setAt(v);
    stage.scene?.stick(v.x, -v.y);
  };
  const end = (e: React.PointerEvent) => { if (id.current !== e.pointerId) return; id.current = null; setAt({ x: 0, y: 0 }); stage.scene?.stick(0, 0); };
  return (
    <div className="joy" role="img" aria-label="Controle para andar. No teclado, use as setas ou W, A, S e D."
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); go(e); }}
      onPointerMove={(e) => { if (id.current === e.pointerId) go(e); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <i style={{ transform: `translate(${at.x * R}px, ${at.y * R}px)` }} />
    </div>
  );
}

const ICON = { abrir: DoorOpen, fechar: DoorClosed, subir: ArrowUpFromLine, descer: ArrowDownToLine };
/** Botões do que está ao alcance: abrir, fechar, subir e descer. */
export function Acts() {
  const acts = useLook((s) => s.acts), climbs = acts.filter((a) => 'climb' in a).slice(0, 2), list = [...climbs, ...acts.filter((a, i) => !('climb' in a) && acts.findIndex((b) => b.label === a.label) === i).slice(0, climbs.length ? 2 : 3)];
  return <div className="acts" role="group" aria-label="Ações perto de você">{list.map((a) => { const Icon = ICON[a.to]; return <button key={a.key} className={a.to === 'subir' || a.to === 'descer' ? 'go' : ''} onClick={() => stage.scene?.act(a)}><Icon size={19} />{a.label}</button>; })}</div>;
}
