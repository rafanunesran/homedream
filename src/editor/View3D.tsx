import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Camera, DoorClosed, DoorOpen, Footprints, Eye, Home, LogOut, PanelBottomClose, PersonStanding, Scan, Shirt, SquareDashed, SunMedium } from 'lucide-react';
import { addRoofExtra, anyOpen, beginGesture, closeRoof, isolatedRoom, isolateRoom, shownFloor, staysIn, editFloor, editRoofExtra, endGesture, openAll, openRoof, pickItems, select, toggleAccess, toggleLeaf, toggleOpening, useEditor, useFloor } from '../store';
import { liftOf, roomProject } from '../model/onlyRoom';
import { fitsKind, ROOF_EXTRAS, wrongRoof } from '../model/roof';
import { flash, show } from '../ui/dialog';
import { useAvatar } from './avatarStore';
import { shoot } from '../ui/shots';
import { MiniMap } from './MiniMap';
import { setLook, stage, useLook } from './look';
import { HouseScene } from './scene';
import { Acts, Stick } from './Stick';
import { settle } from '../ui/settle';

export default function View3D() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const project = useEditor((s) => s.project!);
  const floorId = useEditor((s) => s.floorId);
  const selection = useEditor((s) => s.selection);
  const panel = useEditor((s) => s.panel);
  const look = useLook();
  const { walking, go, fov, job, above } = look;
  const roofing = useEditor((s) => s.roofing) && !walking;
  // O passeio é sempre pela casa inteira.
  const room = useEditor(isolatedRoom), alone = walking ? null : room, only = useEditor(shownFloor), scene = alone ? roomProject(project, only) : project;
  const lift = alone ? liftOf(project, floorId) : 0;
  // A posição no passeio muda a cada quadro e não mexe na cena.
  const shown = useMemo(() => (roofing ? { ...look, roofing, walls: 'cheias' as const, roof: true, all: true, flat: null, cut: null } : alone ? { ...look, iso: { room: alone, lift } } : look), [roofing, alone, lift, look.walls, look.roof, look.all, look.flat, look.cut, look.eye, look.third]);
  const floor = useFloor(), ajar = useMemo(() => anyOpen(floor), [floor.openings, floor.items]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    try {
      stage.scene = new HouseScene(canvas.current!, {
        onSelect: (id, room) => (id ? pickItems([id]) : select(room ? { type: 'room', id: room } : null)),
        onOpening: toggleOpening,
        onLeaf: toggleLeaf,
        onMoveStart: beginGesture,
        onMoveEnd: () => endGesture(),
        onMove: (id, to) => staysIn(to) && editFloor((f) => {
          const i = f.items.find((k) => k.id === id);
          if (!i) return;
          const dx = to.x - i.x, dy = to.y - i.y;
          if (i.group) for (const k of f.items) { if (k !== i && k.group === i.group) { k.x += dx; k.y += dy; } }
          Object.assign(i, i.group ? { x: to.x, y: to.y } : to);
          if (!i.group && !to.bend) delete i.bend;
        }),
        onCenter: (center) => useEditor.setState({ center }),
        onWalk: (me) => setLook({ me }),
        onFloor: (id) => useEditor.setState({ floorId: id, selection: null }),
        onActions: (acts) => setLook({ acts }),
        onAccess: toggleAccess,
        onHint: flash,
        onRoof: (id, at) => {
          const kind = useEditor.getState().roofKind;
          if (!kind) { select(id ? { type: 'roof', id } : null); return; }
          if (!at) flash('Toque em cima do telhado. Para cobrir outra parte da casa, use Onde.');
          else if (!fitsKind(useEditor.getState().project!.floors.at(-1)!.roof!, kind)) flash(wrongRoof(kind));
          else if (!addRoofExtra(kind, at)) flash(`Não há espaço para ${ROOF_EXTRAS[kind].the} em nenhum lado deste telhado.`);
        },
        onRoofMove: (id, to) => { editRoofExtra(id, (e) => { Object.assign(e, to); }); },
        onRoofHint: (id) => { if (id) openRoof(null, id); else { select(null); flash('Para colocar itens aqui, toque no nome do andar e escolha Telhado.'); } },
      });
    } catch { setFailed(true); return; }
    const el = canvas.current!;
    el.addEventListener('pointerdown', settle, { capture: true });
    return () => { el.removeEventListener('pointerdown', settle, { capture: true }); endGesture(); stage.scene?.dispose(); stage.scene = null; setLook({ walking: false, me: null, acts: [], go: null, job: null }); };
  }, []);

  const walked = useRef(walking);
  useEffect(() => {
    // Quem entra no 3D já passeando, ou sai de um cômodo isolado, precisa da casa montada antes.
    if (walking && stage.scene && (!stage.scene.built || room)) stage.scene.update(project, floorId, null, shown);
    stage.scene?.walk(walking, room ?? undefined);
    if (!walking) setLook({ me: null, acts: [] });
    // Entrar e sair do passeio troca a lente; o controle de zoom acompanha.
    if (walked.current !== walking && !useLook.getState().go && stage.scene) setLook({ fov: stage.scene.fov });
    walked.current = walking;
  }, [walking]);
  const avatar = useAvatar(), worn = useRef(avatar);
  // Trocas seguidas, como arrastar a altura, montam o boneco uma vez só.
  useEffect(() => { if (worn.current === avatar) return; const t = setTimeout(() => { worn.current = avatar; stage.scene?.redress(); }, 150); return () => clearTimeout(t); }, [avatar]);
  const third = useRef(look.third);
  useEffect(() => { if (third.current !== look.third) { third.current = look.third; stage.scene?.view3(!!look.third); } }, [look.third]);
  useEffect(() => { stage.scene?.update(scene, floorId, selection?.type === 'item' || selection?.type === 'roof' ? selection.id : null, shown); }, [scene, floorId, selection, shown, walking]);
  useEffect(() => { if (walking && useEditor.getState().roofing) useEditor.setState({ roofing: false, roofKind: null, selection: null }); }, [walking]);
  // Muda o enquadramento também quando o telhado aparece ou troca de forma.
  const shape = useEditor((s) => { const r = s.project!.floors.at(-1)!.roof; return r ? `${r.kind}${r.turn}` : ''; });
  const roofed0 = useRef(false);
  useEffect(() => {
    if (roofing) stage.scene?.roofView(above); else if (roofed0.current) stage.scene?.leaveRoof();
    roofed0.current = roofing;
  }, [roofing, above, shape]);
  useEffect(() => { stage.scene?.setFov(fov); }, [fov]);
  useEffect(() => { if (go) { stage.scene?.goCam(go); setLook({ go: null }); } }, [go]);

  if (failed) return <div className="empty"><p>Este navegador não conseguiu abrir o 3D. Verifique se a aceleração gráfica está ligada, ou tente outro navegador.</p></div>;
  return (
    <div className="view3d">
      <canvas ref={canvas} aria-label="Casa em 3D" />
      {walking && !job && <p className="tip">{look.third ? 'Ande pelo controle ou tocando no chão' : 'Toque para andar ou abrir. Arraste para olhar'}</p>}
      {walking && !job && <MiniMap />}
      {walking && !job && !panel && <div className="hands">{look.third ? <Stick /> : <span />}<Acts /></div>}
      {job && <div className="job" role="status"><p>{job.name}</p><progress value={job.at} /><small>Deixe esta tela aberta até terminar.</small></div>}
      {!panel && !job && <div className="float3d"><div className="strip">
        {roofing ? <>
          <button aria-pressed={above} onClick={() => { setLook({ above: true }); stage.scene?.roofView(true); }}><SquareDashed size={19} />De cima</button>
          <button aria-pressed={!above} onClick={() => { setLook({ above: false }); stage.scene?.roofView(false); }}><Box size={19} />Inclinada</button>
          <button onClick={closeRoof}><LogOut size={19} />Sair do telhado</button>
        </> : walking
          ? <>
            <button onClick={() => setLook({ walking: false })}><LogOut size={19} />Sair</button>
            <button aria-label={look.third ? 'Ver pelos olhos do boneco' : 'Ver o boneco, em 3ª pessoa'} onClick={() => setLook({ third: !look.third })}>{look.third ? <Eye size={19} /> : <PersonStanding size={19} />}{look.third ? '1ª pessoa' : '3ª pessoa'}</button>
            {look.third && <button aria-label="Personalizar o boneco" onClick={() => show('boneco')}><Shirt size={19} />Boneco</button>}
            <button onClick={() => openAll(!ajar)}>{ajar ? <DoorClosed size={19} /> : <DoorOpen size={19} />}{ajar ? 'Fechar tudo' : 'Abrir tudo'}</button>
          </>
          : <>
            {!alone && <button aria-label="Isolar um cômodo" onClick={() => isolateRoom()}><Scan size={19} />Isolar</button>}
            {!alone && <button aria-label="Baixar paredes" aria-pressed={look.walls === 'baixas'} onClick={() => setLook({ walls: look.walls === 'baixas' ? 'cheias' : 'baixas', flat: null })}><PanelBottomClose size={19} />Paredes</button>}
            <button onClick={() => { select(null); setLook({ walking: true, flat: null }); }}><Footprints size={19} />Passear</button>
            <button aria-label={alone ? 'Enquadrar o cômodo' : 'Enquadrar a casa'} onClick={() => { setLook({ flat: null }); stage.scene?.home(); }}><Home size={19} />Enquadrar</button>
          </>}
        <button aria-label="Luz, câmeras e fotos" onClick={() => useEditor.setState({ panel: 'cena', selection: null })}><SunMedium size={19} />Luz e cena</button>
        <button aria-label="Tirar foto" onClick={() => void shoot('tela')}><Camera size={19} />Foto</button>
      </div></div>}
    </div>
  );
}
