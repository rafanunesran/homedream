import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, FlipHorizontal2, FlipVertical2, RotateCw, Split, Trash2, X } from 'lucide-react';
import type { FloorMaterial, Item, Opening, Room } from '../model/types';
import { clampOpening, resizeWall, roomFaces, wallLen } from '../model/geometry';
import { itemsInRoom, junctions, resizeRoom, roomSize, splitWall } from '../model/edit';
import { FLOORS, ITEM_COLORS, itemDef, OPENINGS, WALL_COLORS } from '../model/catalog';
import { duplicateSelected, editFloor, removeRoomNow, removeSelected, rotateSelected, select, useEditor, useFloor } from '../store';
import { Dialog, NumField, Swatches } from './fields';
import { sqm } from './format';

export function Inspector() {
  const sel = useEditor((s) => s.selection);
  const floor = useFloor();
  const view = useEditor((s) => s.view);
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  const faces = useMemo(() => (sel?.type === 'room' ? roomFaces(floor) : []), [sel, floor.walls, floor.rooms]);
  useEffect(() => { setOpen(false); setAsk(false); }, [sel?.id]);
  if (!sel) return null;

  const item = sel.type === 'item' ? floor.items.find((i) => i.id === sel.id) : undefined;
  const wall = sel.type === 'wall' ? floor.walls.find((i) => i.id === sel.id) : undefined;
  const op = sel.type === 'opening' ? floor.openings.find((i) => i.id === sel.id) : undefined;
  const room = sel.type === 'room' ? floor.rooms.find((i) => i.id === sel.id) : undefined;
  if (!item && !wall && !op && !room) return null;

  const setItem = (v: Partial<Item>) => editFloor((f) => { Object.assign(f.items.find((i) => i.id === sel.id)!, v); });
  const setRoom = (v: Partial<Room>) => editFloor((f) => { Object.assign(f.rooms.find((i) => i.id === sel.id)!, v); });
  const setOp = (v: Partial<Opening>) => editFloor((f) => {
    const o = f.openings.find((i) => i.id === sel.id)!;
    Object.assign(o, v);
    clampOpening(o, f.walls.find((w) => w.id === o.wallId)!);
  });
  const face = faces.find((f) => f.room.id === sel.id)?.face;
  const area = face?.area, size = face && roomSize(face), inRoom = face ? itemsInRoom(floor, face).length : 0;
  const how = view !== '2d' ? '' : room ? 'Arraste uma parede para mudar o tamanho, ou o meio do cômodo para mudar de lugar.'
    : wall ? 'Arraste a parede para mover, ou uma ponta para esticar.' : '';
  const title = item ? itemDef(item.type).name : wall ? 'Parede' : op ? OPENINGS[op.kind].name : room!.name;

  return (
    <section className={`panel inspector ${open ? 'open' : ''}`} aria-label="Ajustes">
      <div className="head">
        <button className="title" aria-expanded={open} onClick={() => setOpen(!open)}><b>{title}</b>{area ? <span>{sqm(area)}</span> : null}{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>
        {item && <><button className="btn icon" aria-label="Girar 45 graus" onClick={() => rotateSelected(45)}><RotateCw size={18} /></button>
          <button className="btn icon" aria-label="Duplicar" onClick={duplicateSelected}><Copy size={18} /></button></>}
        {op && op.kind !== 'vao' && <><button className="btn icon" aria-label="Trocar o lado da dobradiça" onClick={() => setOp({ flipHinge: !op.flipHinge })}><FlipHorizontal2 size={18} /></button>
          <button className="btn icon" aria-label="Abrir para o outro lado" onClick={() => setOp({ flipSide: !op.flipSide })}><FlipVertical2 size={18} /></button></>}
        {room || wall ? <button className="btn delete" onClick={() => (inRoom ? setAsk(true) : removeSelected())}><Trash2 size={17} />Excluir</button>
          : <button className="btn icon" aria-label="Excluir" onClick={removeSelected}><Trash2 size={18} /></button>}
        <button className="btn icon" aria-label="Fechar ajustes" onClick={() => select(null)}><X size={18} /></button>
      </div>
      {how && <p className="quiet how">{how}</p>}
      <div className="fields" key={sel.id}>
        {wall && <>
          <NumField label="Comprimento" unit="m" min={20} value={wallLen(wall)} onChange={(v) => editFloor((f) => resizeWall(f, wall.id, v), true)} />
          <NumField label="Espessura" min={5} max={60} value={wall.thickness} onChange={(v) => editFloor((f) => { f.walls.find((w) => w.id === wall.id)!.thickness = v; }, true)} />
          {junctions(floor, wall).length > 0 && <button className="btn wide" onClick={() => editFloor((f) => splitWall(f, wall.id), true)}><Split size={17} />Dividir nos encontros</button>}
          <p className="quiet wide">O comprimento é medido pelo eixo da parede. A cor é escolhida no cômodo.</p>
        </>}
        {op && <>
          <NumField label="Largura" min={30} max={800} value={op.width} onChange={(v) => setOp({ width: v })} />
          <NumField label="Altura" min={20} max={floor.height} value={op.height} onChange={(v) => setOp({ height: v })} />
          <NumField label="Altura do chão" min={0} max={floor.height - 20} value={op.sill} onChange={(v) => setOp({ sill: v })} />
        </>}
        {room && <>
          <label className="field wide"><span>Nome</span><input value={room.name} maxLength={40} onChange={(e) => setRoom({ name: e.target.value })} /></label>
          {size && <>
            <NumField label="Largura" unit="m" min={50} value={size.x} onChange={(v) => editFloor((f) => resizeRoom(f, room.id, 'x', v), true)} />
            <NumField label="Comprimento" unit="m" min={50} value={size.y} onChange={(v) => editFloor((f) => resizeRoom(f, room.id, 'y', v), true)} />
          </>}
          <label className="field wide"><span>Piso</span><select value={room.floor} onChange={(e) => setRoom({ floor: e.target.value as FloorMaterial })}>{Object.entries(FLOORS).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}</select></label>
          <Swatches label="Paredes" colors={WALL_COLORS} value={room.wallColor} onChange={(wallColor) => setRoom({ wallColor })} />
        </>}
        {item && <>
          <NumField label="Largura" min={5} max={2000} value={item.w} onChange={(w) => setItem({ w })} />
          <NumField label="Fundo" min={2} max={2000} value={item.d} onChange={(d) => setItem({ d })} />
          <NumField label="Altura" min={1} max={1000} value={item.h} onChange={(h) => setItem({ h })} />
          <NumField label="Altura do chão" min={0} max={400} value={item.elev} onChange={(elev) => setItem({ elev })} />
          <Swatches label="Cor" colors={ITEM_COLORS} value={item.color} onChange={(color) => setItem({ color })} />
        </>}
      </div>
      {ask && room && <Dialog title={`Excluir ${room.name}?`} onClose={() => setAsk(false)}>
        <p>{inRoom === 1 ? 'Há 1 móvel' : `Há ${inRoom} móveis`} neste cômodo. As paredes divididas com outros cômodos continuam. Dá para voltar com Desfazer.</p>
        <button className="btn danger" onClick={() => removeRoomNow(room.id, true)}>Excluir cômodo e móveis</button>
        <button className="btn" onClick={() => removeRoomNow(room.id, false)}>Excluir só o cômodo</button>
        <button className="btn" onClick={() => setAsk(false)}>Cancelar</button>
      </Dialog>}
    </section>
  );
}
