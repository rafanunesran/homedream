import { useEffect, useRef, useState } from 'react';
import { Camera, Footprints, Home, LogOut, PanelBottomClose } from 'lucide-react';
import { beginGesture, editFloor, endGesture, select, useEditor } from '../store';
import { download, fileName } from '../ui/files';
import { HouseScene } from './scene';

export default function View3D() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HouseScene | null>(null);
  const project = useEditor((s) => s.project!);
  const floorId = useEditor((s) => s.floorId);
  const selection = useEditor((s) => s.selection);
  const [low, setLow] = useState(false);
  const [walking, setWalking] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    try {
      scene.current = new HouseScene(canvas.current!, {
        onSelect: (id) => select(id ? { type: 'item', id } : null),
        onMoveStart: beginGesture,
        onMoveEnd: () => endGesture(),
        onMove: (id, to) => editFloor((f) => { const i = f.items.find((k) => k.id === id); if (i) Object.assign(i, to); }),
        onCenter: (center) => useEditor.setState({ center }),
      });
    } catch { setFailed(true); return; }
    return () => { endGesture(); scene.current?.dispose(); scene.current = null; };
  }, []);

  useEffect(() => { scene.current?.walk(walking); }, [walking]);
  useEffect(() => { scene.current?.update(project, floorId, selection?.type === 'item' ? selection.id : null, low); }, [project, floorId, selection, low, walking]);

  const photo = async () => {
    const b = await scene.current?.photo();
    if (b) download(b, `${fileName(project.name)}-3d.png`);
  };

  if (failed) return <div className="empty"><p>Este navegador não conseguiu abrir o 3D. Verifique se a aceleração gráfica está ligada, ou tente outro navegador.</p></div>;
  return (
    <div className="view3d">
      <canvas ref={canvas} aria-label="Casa em 3D" />
      {walking && <p className="tip">Toque no chão para andar e arraste para olhar</p>}
      <div className="float3d">
        {walking
          ? <button className="btn" onClick={() => setWalking(false)}><LogOut size={18} />Sair do passeio</button>
          : <>
            <button className="btn" aria-pressed={low} onClick={() => setLow(!low)}><PanelBottomClose size={18} />Baixar paredes</button>
            <button className="btn" onClick={() => { select(null); setWalking(true); }}><Footprints size={18} />Passear</button>
            <button className="btn icon" aria-label="Enquadrar a casa" onClick={() => scene.current?.home()}><Home size={18} /></button>
          </>}
        <button className="btn icon" aria-label="Salvar foto" onClick={photo}><Camera size={18} /></button>
      </div>
    </div>
  );
}
