import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Footprints, Home, LogOut, PanelBottomClose, PanelTop, SunMedium } from 'lucide-react';
import { beginGesture, editFloor, endGesture, pickItems, select, useEditor } from '../store';
import { shoot } from '../ui/shots';
import { MiniMap } from './MiniMap';
import { setLook, stage, useLook } from './look';
import { HouseScene } from './scene';
import { settle } from '../ui/settle';

export default function View3D() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const project = useEditor((s) => s.project!);
  const floorId = useEditor((s) => s.floorId);
  const selection = useEditor((s) => s.selection);
  const panel = useEditor((s) => s.panel);
  const look = useLook();
  const { walking, go, fov, job } = look;
  // A posição no passeio muda a cada quadro e não mexe na cena.
  const shown = useMemo(() => look, [look.walls, look.roof, look.all, look.flat, look.cut, look.eye]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    try {
      stage.scene = new HouseScene(canvas.current!, {
        onSelect: (id, room) => (id ? pickItems([id]) : select(room ? { type: 'room', id: room } : null)),
        onMoveStart: beginGesture,
        onMoveEnd: () => endGesture(),
        onMove: (id, to) => editFloor((f) => {
          const i = f.items.find((k) => k.id === id);
          if (!i) return;
          const dx = to.x - i.x, dy = to.y - i.y;
          if (i.group) for (const k of f.items) { if (k !== i && k.group === i.group) { k.x += dx; k.y += dy; } }
          Object.assign(i, i.group ? { x: to.x, y: to.y } : to);
        }),
        onCenter: (center) => useEditor.setState({ center }),
        onWalk: (me) => setLook({ me }),
      });
    } catch { setFailed(true); return; }
    const el = canvas.current!;
    el.addEventListener('pointerdown', settle, { capture: true });
    return () => { el.removeEventListener('pointerdown', settle, { capture: true }); endGesture(); stage.scene?.dispose(); stage.scene = null; setLook({ walking: false, me: null, go: null, job: null }); };
  }, []);

  const walked = useRef(walking);
  useEffect(() => {
    stage.scene?.walk(walking);
    if (!walking) setLook({ me: null });
    // Entrar e sair do passeio troca a lente; o controle de zoom acompanha.
    if (walked.current !== walking && !useLook.getState().go && stage.scene) setLook({ fov: stage.scene.fov });
    walked.current = walking;
  }, [walking]);
  useEffect(() => { stage.scene?.update(project, floorId, selection?.type === 'item' ? selection.id : null, shown); }, [project, floorId, selection, shown, walking]);
  useEffect(() => { stage.scene?.setFov(fov); }, [fov]);
  useEffect(() => { if (go) { stage.scene?.goCam(go); setLook({ go: null }); } }, [go]);

  if (failed) return <div className="empty"><p>Este navegador não conseguiu abrir o 3D. Verifique se a aceleração gráfica está ligada, ou tente outro navegador.</p></div>;
  const roofed = project.floors.at(-1)?.roof && (look.all || floorId === project.floors.at(-1)!.id);
  return (
    <div className="view3d">
      <canvas ref={canvas} aria-label="Casa em 3D" />
      {walking && !job && <p className="tip">Toque no chão para andar e arraste para olhar</p>}
      {walking && !job && <MiniMap />}
      {job && <div className="job" role="status"><p>{job.name}</p><progress value={job.at} /><small>Deixe esta tela aberta até terminar.</small></div>}
      {!panel && !job && <div className="float3d">
        {walking
          ? <button className="btn" onClick={() => setLook({ walking: false })}><LogOut size={18} />Sair do passeio</button>
          : <>
            {roofed && look.walls === 'cheias'
              ? <button className="btn" aria-pressed={look.roof} aria-label="Mostrar telhado" onClick={() => setLook({ roof: !look.roof })}><PanelTop size={18} />Telhado</button>
              : <button className="btn" aria-label="Baixar paredes" aria-pressed={look.walls === 'baixas'} onClick={() => setLook({ walls: look.walls === 'baixas' ? 'cheias' : 'baixas', flat: null })}><PanelBottomClose size={18} />Paredes</button>}
            <button className="btn" onClick={() => { select(null); setLook({ walking: true, flat: null }); }}><Footprints size={18} />Passear</button>
            <button className="btn icon" aria-label="Enquadrar a casa" onClick={() => { setLook({ flat: null }); stage.scene?.home(); }}><Home size={18} /></button>
          </>}
        <button className="btn icon" aria-label="Luz, câmeras e fotos" onClick={() => useEditor.setState({ panel: 'cena', selection: null })}><SunMedium size={18} /></button>
        <button className="btn icon" aria-label="Tirar foto" onClick={() => void shoot('tela')}><Camera size={18} /></button>
      </div>}
    </div>
  );
}
