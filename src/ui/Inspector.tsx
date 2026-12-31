import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Bookmark, Brush, Grid3x3, Utensils, Scissors, ChevronDown, ChevronUp, Copy, DoorClosed, DoorOpen, FlipHorizontal2, FlipVertical2, Lightbulb, LightbulbOff, Lock, LockOpen, Paintbrush, RectangleHorizontal, RefreshCw, RotateCw, Ruler, Scan, Sofa, Split, Trash2, X } from 'lucide-react';
import type { Floor, FloorMaterial, Gear, Item, Opening, OpeningKind, Room, Soffit, SoffitKind } from '../model/types';
import { clampOpening, dist, inFace, lerp, resizeWall, roomFaces, unit, wallLen, type Face } from '../model/geometry';
import { chosenWalls, cutWall, itemsInRoom, type Chosen, junctions, resizeRoom, roomSize, splitWall } from '../model/edit';
import { climbs, curveWall, fitItem, hasSides, mirrorItem, support, wallCurve } from '../model/arrange';
import { applyStyle, furnishRoom, KINDS, kindOf, STYLES, type Kind } from '../model/generate';
import { COBOGOS, COBOGO_COLORS, cobogoGrid } from '../model/cobogo';
import { canOpen, openingName, openness, STYLES as MODELS, styleKey, styleOf } from '../model/openings';
import { CobogoIcon } from './CobogoIcon';
import { FLOORS, ITEM_COLORS, itemDef, nameOf, OPENINGS, partsOf, WALL_COLORS, WALL_TEX } from '../model/catalog';
import { GEAR_COLORS, gearFit, gearSize, RACKS } from '../model/gear';
import { hugTo, nearTurn, rehug } from '../model/hug';
import { isOpen, opened } from '../model/moves';
import { openingAs } from '../model/variants';
import { ItemVariants, OpeningVariants } from './Variants';
import { SOFFITS } from '../model/soffit';
import { saveSet } from './sets';
import { kindOfStair } from '../model/stairs';
import { fitStair, roomBelow, roomiest, stairCheck, stairOver } from '../model/stairwell';
import { closeSelected, copyLook, duplicateSelected, editFloor, editItems, editWalls, pickRun, hasLook, isolatedRoom, isolateRoom, pasteLook, removeRoomNow, removeSelected, rotateSelected, select, toggleLeaf, useEditor, useFloor } from '../store';
import { ExtraFields, extraTitle } from './InspectExtras';
import { Check, Color, Dialog, Fold, ImageButton, NumField, Segment, Select, Slider, Swatches } from './fields';
import { flash, show } from './dialog';
import { partType } from '../model/sizing';
import { Bearing } from './Parts';
import { RoofCheck } from './Roof';
import { WallMaterial } from './Made';
import { WallLink } from './WallLink';
import { meters, sqm } from './format';

const FLOOR_NAMES = Object.fromEntries(Object.entries(FLOORS).map(([k, f]) => [k, f.name])) as Record<FloorMaterial, string>;
const STYLE_NAMES = { '': 'Escolher', ...Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, s.name])) } as Record<string, string>;
/** Tipos básicos e modelos do catálogo numa lista só; os modelos levam "m:" na frente. */
const OPENING_NAMES: Record<string, string> = { ...Object.fromEntries(Object.entries(OPENINGS).map(([k, o]) => [k, o.name])), ...Object.fromEntries(MODELS.map((s) => [`m:${styleKey(s)}`, s.name])) };

function Look({ of }: { of: 'item' | 'room' }) {
  const [copied, setCopied] = useState(false);
  return <div className="pair wide">
    <button className="btn" onClick={() => { copyLook(); setCopied(true); }}><Brush size={17} />{copied ? 'Copiada' : 'Copiar aparência'}</button>
    <button className="btn" disabled={!hasLook(of)} onClick={pasteLook}><Paintbrush size={17} />Colar aparência</button>
  </div>;
}

function WallFields({ chosen, floor }: { chosen: Chosen; floor: Floor }) {
  const { wall, walls, exact } = chosen, set = editWalls;
  const curve = wallCurve(floor, wall.id), h = wall.height ?? floor.height;
  const [doors, setDoors] = useState<number | null>(null);
  const bend = (sag: number) => {
    let id: string | undefined;
    editFloor((f) => { id = curveWall(f, wall.id, sag); }, true);
    select(id ? { type: 'wall', id } : null);
  };
  const faces = roomFaces(floor), d = unit(wall.a, wall.b), m = lerp(wall.a, wall.b, 0.5);
  const side = (s: 1 | -1) => faces.find((f) => inFace({ x: m.x - d.y * s * (wall.thickness / 2 + 3), y: m.y + d.x * s * (wall.thickness / 2 + 3) }, f.face))?.room;
  const a = side(1), b = side(-1);
  return <>
    {!chosen.plain && <Segment label="O que está escolhido" value={chosen.now} options={{ reta: 'Parede inteira', trecho: 'Só o trecho' }} onChange={(m) => pickRun(m)} />}
    {exact && !wall.arc && <NumField label="Comprimento" unit="m" min={20} value={wallLen(wall)} onChange={(v) => editFloor((f) => resizeWall(f, wall.id, v), true, 'tamanho')} />}
    <NumField label="Espessura" min={5} max={60} value={wall.thickness} onChange={(v) => set({ thickness: v })} />
    {!wall.hidden && !wall.arc && wall.state !== 'demolir' && <WallLink chosen={chosen} floor={floor} />}
    {exact && <button className="btn wide" onClick={() => show('elevacao', wall.id)}><RectangleHorizontal size={17} />Ver a parede de frente</button>}
    {exact && junctions(floor, wall).length > 0 && <button className="btn wide" onClick={() => editFloor((f) => splitWall(f, wall.id), true)}><Split size={17} />Dividir nos encontros</button>}
    {exact && !wall.arc && <button className="btn wide" onClick={() => editFloor((f) => cutWall(f, wall.id, 0.5))}><Scissors size={17} />Cortar ao meio</button>}
    <Segment label="Na reforma" value={wall.state ?? 'fica'} options={{ fica: 'Já existe', nova: 'Nova', demolir: 'Demolir' }} onChange={(k) => { set({ state: k === 'fica' ? undefined : k }); if (k === 'demolir' && walls.some((w) => w.bearing)) flash('Esta parede está marcada como estrutural. Fale com um engenheiro antes de tirar.'); }} />
    {!wall.hidden && !wall.glass && !wall.cobogo && wall.state !== 'demolir' && <WallMaterial wall={wall} />}
    {!wall.hidden && wall.state !== 'demolir' && <Bearing piece={wall} floor={floor} group={exact ? undefined : chosen} />}
    <Fold title="Altura e forma">
      {exact ? <><NumField label="Altura na ponta 1" unit="m" min={10} max={900} value={h} onChange={(v) => set({ height: v, heightB: wall.heightB ?? (wall.height === undefined ? v : h) })} />
      <NumField label="Altura na ponta 2" unit="m" min={10} max={900} value={wall.heightB ?? h} onChange={(v) => set({ height: h, heightB: v })} /></> : <NumField label="Altura" unit="m" min={10} max={900} value={h} onChange={(v) => set({ height: v, heightB: v })} />}
      <Segment label="Altura pronta" value={null} options={{ total: 'Até o teto', meia: 'Meia parede', baixa: 'Mureta' }} onChange={(k) => set(k === 'total' ? { height: undefined, heightB: undefined } : { height: k === 'meia' ? 120 : 60, heightB: k === 'meia' ? 120 : 60 })} />
      {exact && <><NumField label="Curva (flecha)" unit="m" min={-curve.length / 2} max={curve.length / 2} value={curve.sag} onChange={(v) => {
        const ids = curve.parts.map((k) => k.id);
        if (floor.openings.some((o) => ids.includes(o.wallId))) setDoors(v); else bend(v);
      }} />
      <p className="quiet wide">Use um valor negativo para curvar para o outro lado, ou zero para endireitar.</p></>}
      <Check label="Parede de vidro" value={!!wall.glass} onChange={(v) => set({ glass: v || undefined, cobogo: undefined })} />
      <Check label="Divisória invisível (só separa os ambientes)" value={!!wall.hidden} onChange={(v) => set({ hidden: v || undefined })} />
    </Fold>
    <Fold title="Parede de cobogó" open={!!wall.cobogo}>
      <div className="cobogos wide" role="group" aria-label="Modelo do cobogó">
        <button className="btn" aria-pressed={!wall.cobogo} onClick={() => set({ cobogo: undefined })}>Sem cobogó</button>
        {Object.entries(COBOGOS).map(([k, m]) => <button key={k} className="btn" aria-pressed={wall.cobogo?.model === k} onClick={() => set({ cobogo: { ...wall.cobogo, model: k }, glass: undefined })}><CobogoIcon model={k} />{m.name}</button>)}
      </div>
      {wall.cobogo && (() => { const c = wall.cobogo, size = c.size ?? COBOGOS[c.model].size, g = cobogoGrid(exact ? wallLen(wall) : dist(chosen.a, chosen.b), h, c); return <>
        <NumField label="Lado da peça" min={10} max={60} value={size} onChange={(v) => set({ cobogo: { ...c, size: v } })} />
        <Swatches label="Cor do cobogó" colors={COBOGO_COLORS} value={c.color ?? COBOGO_COLORS[0]} onChange={(color) => set({ cobogo: { ...c, color } })} />
        <p className="quiet wide">{g.nx} peças na largura e {g.nz} na altura. O ar e a luz passam. Portas e janelas continuam funcionando nesta parede.</p>
      </>; })()}
      {!wall.cobogo && <p className="quiet wide">Vale para tudo o que está escolhido. Para um pedaço menor, use os painéis da aba Cobogó do catálogo.</p>}
    </Fold>
    <Fold title="Cor de cada lado">
      <Color label={a?.name ?? 'Lado de fora'} value={wall.colorA ?? a?.wallColor ?? floor.exteriorColor} onChange={(c) => set({ colorA: c })} onClear={wall.colorA ? () => set({ colorA: undefined }) : undefined} />
      <Color label={b?.name ?? 'Lado de fora'} value={wall.colorB ?? b?.wallColor ?? floor.exteriorColor} onChange={(c) => set({ colorB: c })} onClear={wall.colorB ? () => set({ colorB: undefined }) : undefined} />
    </Fold>
    {doors !== null && <Dialog title="Curvar esta parede?" onClose={() => setDoors(null)}>
      <p>As portas e janelas desta parede saem, porque só cabem em trecho reto. Dá para voltar com Desfazer.</p>
      <div className="row"><button className="btn" onClick={() => setDoors(null)}>Cancelar</button><button className="btn danger" onClick={() => { bend(doors); setDoors(null); }}>Curvar e tirar</button></div>
    </Dialog>}
  </>;
}

function OpeningFields({ op, floor }: { op: Opening; floor: Floor }) {
  const wall = floor.walls.find((w) => w.id === op.wallId)!, L = wallLen(wall), style = styleOf(op);
  const set = (v: Partial<Opening>) => editFloor((f) => { const o = f.openings.find((i) => i.id === op.id)!; Object.assign(o, v); clampOpening(o, f.walls.find((w) => w.id === o.wallId)!); });
  return <>
    <Select wide label="Tipo" value={op.style ? `m:${op.style}` : op.kind} options={OPENING_NAMES} onChange={(k) => {
      set(openingAs(op, k as OpeningKind, k.startsWith('m:') ? k.slice(2) : undefined));
    }} />
    <NumField label="Largura" min={30} max={800} value={op.width} onChange={(v) => set({ width: v })} />
    <NumField label="Altura" min={20} max={floor.height} value={op.height} onChange={(v) => set({ height: v })} />
    <NumField label="Altura do chão" min={0} max={floor.height - 20} value={op.sill} onChange={(v) => set({ sill: v })} />
    <NumField label="Distância da ponta" unit="m" min={0} max={L} value={op.t * L - op.width / 2} onChange={(v) => set({ t: (v + op.width / 2) / L })} />
    <button className="btn wide" onClick={() => set({ t: 0.5 })}>Centralizar na parede</button>
    {canOpen(op) && <Slider label="Abertura no 3D" min={0} max={1} step={0.05} value={openness(op)} text={`${Math.round(openness(op) * 100)}%`} onChange={(open) => set({ open })} />}
    {op.kind !== 'arco' && (op.kind !== 'vao' || op.style === 'vaoMoldura') && <Swatches label={style?.cobogo ? 'Cor do cobogó' : op.sill > 0 ? 'Cor do caixilho' : 'Cor da folha'} colors={style?.cobogo ? COBOGO_COLORS : ITEM_COLORS} value={op.color ?? style?.color ?? (op.sill > 0 ? '#f7f6f2' : '#b58a63')} onChange={(color) => set({ color })} />}
    {style?.cobogo && (() => { const g = cobogoGrid(op.width, op.height, { model: style.cobogo }); return <p className="quiet wide">{g.nx * g.nz} peças, {g.nx} na largura e {g.nz} na altura.</p>; })()}
    <button className="btn wide" onClick={() => editFloor((f) => { const o = f.openings.find((i) => i.id === op.id)!; for (const k of f.openings) if (k.kind === o.kind && k.style === o.style && k !== o) { Object.assign(k, { width: o.width, height: o.height, sill: o.sill, color: o.color }); clampOpening(k, f.walls.find((w) => w.id === k.wallId)!); } })}>Aplicar a todas deste tipo no andar</button>
  </>;
}

function RoomFields({ room, floor, face }: { room: Room; floor: Floor; face?: Face }) {
  const set = (v: Partial<Room>) => editFloor((f) => { Object.assign(f.rooms.find((i) => i.id === room.id)!, v); });
  const size = face && roomSize(face), kind = kindOf(room.name);
  const [seed, setSeed] = useState(1);
  const furnish = (k: Kind) => {
    let n = 0;
    editFloor((f) => {
      const hit = roomFaces(f).find((r) => r.room.id === room.id);
      if (!hit) return;
      const out = new Set(itemsInRoom(f, hit.face).filter((i) => !i.locked && itemDef(i.type).group !== 'Estrutura').map((i) => i.id));
      f.items = f.items.filter((i) => !out.has(i.id));
      n = furnishRoom(f, f.rooms.find((r) => r.id === room.id)!, hit.face, k, seed);
    });
    setSeed(seed + 1);
    if (!n) flash('Este cômodo é pequeno demais para os móveis desse tipo.');
  };
  return <>
    <label className="field wide"><span>Nome</span><input value={room.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} /></label>
    {size && <>
      <NumField label="Largura" unit="m" min={50} value={size.x} onChange={(v) => editFloor((f) => resizeRoom(f, room.id, 'x', v), true)} />
      <NumField label="Comprimento" unit="m" min={50} value={size.y} onChange={(v) => editFloor((f) => resizeRoom(f, room.id, 'y', v), true)} />
    </>}
    <Select wide label="Piso" value={room.floor} options={FLOOR_NAMES} onChange={(v) => set({ floor: v, floorImg: undefined })} />
    <Swatches label="Paredes" colors={WALL_COLORS} value={room.wallColor} onChange={(wallColor) => set({ wallColor })} />
    <Fold title="Mobiliar e decorar">
      <Select wide label="Mobiliar como" value={kind ?? 'sala'} options={KINDS} onChange={(k) => { if (k !== kind) set({ name: KINDS[k] }); furnish(k); }} />
      <button className="btn wide" onClick={() => furnish(kind ?? 'sala')}><Sofa size={17} />{seed > 1 ? 'Tentar outra arrumação' : 'Mobiliar este cômodo'}</button>
      <p className="quiet wide">Troca os móveis do cômodo por uma arrumação pronta. Os travados ficam.</p>
      <Select wide label="Estilo" value="" options={STYLE_NAMES} onChange={(k) => k && editFloor((f) => applyStyle(f, STYLES[k], room.id))} />
    </Fold>
    <Fold title="Acabamento das paredes">
      <Select wide label="Revestimento" value={room.wallTex ?? ''} options={{ '': 'Pintura lisa', ...WALL_TEX } as Record<string, string>} onChange={(v) => set({ wallTex: (v || undefined) as Room['wallTex'] })} />
      <ImageButton label={room.wallImg ? 'Trocar o papel de parede' : 'Papel de parede com uma foto'} max={512} limit={90_000} onPick={(i) => set({ wallImg: i.src, wallSize: room.wallSize ?? 100 })} />
      {room.wallImg && <><NumField label="Largura da imagem" min={5} max={1000} value={room.wallSize ?? 100} onChange={(wallSize) => set({ wallSize })} /><button className="btn end" onClick={() => set({ wallImg: undefined, wallSize: undefined })}>Tirar</button></>}
      <Check label="Meia parede de outra cor" value={!!room.wainscot} onChange={(v) => set({ wainscot: v ? { h: 110, color: '#7f9a86' } : undefined })} />
      {room.wainscot && <><NumField label="Altura" min={20} max={floor.height} value={room.wainscot.h} onChange={(h) => set({ wainscot: { ...room.wainscot!, h } })} /><Color label="Cor" value={room.wainscot.color} onChange={(color) => set({ wainscot: { ...room.wainscot!, color } })} /></>}
      <Check label="Rodapé" value={!!room.baseboard} onChange={(v) => set({ baseboard: v ? { h: 10, color: '#ffffff' } : undefined })} />
      {room.baseboard && <><NumField label="Altura" min={3} max={40} value={room.baseboard.h} onChange={(h) => set({ baseboard: { ...room.baseboard!, h } })} /><Color label="Cor" value={room.baseboard.color} onChange={(color) => set({ baseboard: { ...room.baseboard!, color } })} /></>}
      <Check label="Moldura no teto" value={!!room.crown} onChange={(v) => set({ crown: v ? { h: 8, color: '#ffffff' } : undefined })} />
      {room.crown && <><NumField label="Altura" min={3} max={40} value={room.crown.h} onChange={(h) => set({ crown: { ...room.crown!, h } })} /><Color label="Cor" value={room.crown.color} onChange={(color) => set({ crown: { ...room.crown!, color } })} /></>}
    </Fold>
    <button className="btn wide" onClick={() => show('cozinha', room.id)}><Utensils size={17} />Montar cozinha planejada aqui</button>
    <Fold title="Forro" open={!!room.soffit}>
      <Select wide label="Tipo de forro" value={room.soffit?.kind ?? ''} options={{ '': 'Teto liso', ...SOFFITS } as Record<string, string>} onChange={(k) => set({ soffit: k ? { ...room.soffit, kind: k as SoffitKind, drop: k === 'inclinado' ? 60 : k === 'vigas' ? 20 : 15, band: k === 'vigas' ? 90 : 50, led: k === 'sanca' || k === 'invertida' ? '#ffd9a0' : undefined, spots: k === 'vigas' || k === 'inclinado' ? undefined : 4 } : undefined, noCeiling: undefined })} />
      {room.soffit && (() => { const s = room.soffit, put = (v: Partial<Soffit>) => set({ soffit: { ...s, ...v } }); return <>
        <NumField label={s.kind === 'vigas' ? 'Altura das vigas' : 'Quanto desce'} min={3} max={floor.height - 100} value={s.drop} onChange={(drop) => put({ drop })} />
        {['sanca', 'invertida', 'vigas'].includes(s.kind) && <NumField label={s.kind === 'vigas' ? 'Distância entre vigas' : 'Largura da faixa'} min={10} max={400} value={s.band} onChange={(band) => put({ band })} />}
        {(s.kind === 'vigas' || s.kind === 'inclinado') && <button className="btn end" onClick={() => put({ turn: ((s.turn ?? 0) + 1) % (s.kind === 'vigas' ? 2 : 4) })}><RotateCw size={17} />Virar</button>}
        <NumField label="Pontos de luz" unit="un" min={0} max={40} value={s.spots ?? 0} onChange={(v) => put({ spots: v || undefined })} />
        <Color label={s.kind === 'vigas' ? 'Cor das vigas' : 'Cor do forro'} value={s.color ?? room.ceiling ?? '#ffffff'} onChange={(color) => put({ color })} onClear={s.color ? () => put({ color: undefined }) : undefined} />
        {(s.kind === 'sanca' || s.kind === 'invertida') && <><Check label="Fita de luz" value={!!s.led} onChange={(v) => put({ led: v ? '#ffd9a0' : undefined })} />{s.led && <Color label="Cor da fita" value={s.led} onChange={(led) => put({ led })} />}</>}
        <p className="quiet wide">O forro aparece no passeio e na casa cortada. As luzes acendem à noite.</p></>; })()}
    </Fold>
    <Fold title="Piso e teto">
      <NumField label="Girar o piso" unit="°" min={-180} max={180} value={room.floorAngle ?? 0} onChange={(v) => set({ floorAngle: v || undefined })} />
      <NumField label="Tamanho da peça" unit="%" min={20} max={500} value={(room.floorScale ?? 1) * 100} onChange={(v) => set({ floorScale: v === 100 ? undefined : v / 100 })} />
      <ImageButton label={room.floorImg ? 'Trocar a foto do piso' : 'Usar uma foto como piso'} max={512} limit={90_000} onPick={(i) => set({ floorImg: i.src })} />
      {room.floorImg && <button className="btn wide" onClick={() => set({ floorImg: undefined })}>Tirar a foto do piso</button>}
      <NumField label="Nível do piso" min={-60} max={150} value={room.level ?? 0} onChange={(v) => set({ level: v || undefined })} />
      <Color label="Cor do teto" value={room.ceiling ?? '#fbfaf7'} onChange={(ceiling) => set({ ceiling })} onClear={room.ceiling ? () => set({ ceiling: undefined }) : undefined} />
      <Check label="Sem teto (pátio ou pé-direito duplo)" value={!!room.noCeiling} onChange={(v) => set({ noCeiling: v || undefined })} />
      <RoofCheck floorId={floor.id} room={room} />
    </Fold>
    <Look of="room" />
    <button className="btn wide" onClick={() => editFloor((f) => { const { id: _i, x: _x, y: _y, name: _n, level: _l, noCeiling: _c, roof: _r, floorImg: _f, wallImg: _w, wallSize: _s, soffit: _o, ...rest } = room; for (const r of f.rooms) Object.assign(r, rest); })}>Usar este acabamento em todos os cômodos</button>
    <button className="btn wide" onClick={duplicateSelected}><Copy size={17} />Duplicar cômodo com os móveis</button>
  </>;
}

/** Nome das cores fixas das peças, para o rótulo dos campos. */
const PART_NAMES: Record<string, string> = { '#a9794f': 'Madeira', '#33383d': 'Detalhe escuro', '#b9c0c5': 'Metal', '#f3f3f0': 'Parte branca', '#4a4d50': 'Pedra', '#4f7f4a': 'Folhas', '#26292c': 'Vidro escuro', '#639757': 'Folhas claras', '#a9573f': 'Tijolo', '#4fb0c6': 'Água', '#f2e2b8': 'Cúpula', ...GEAR_COLORS };

/** Bagageiro e suportes de bicicleta dos carros. */
function GearFields({ item, floor }: { item: Item; floor: Floor }) {
  const fit = gearFit(item);
  if (!fit) return null;
  const g = item.gear ?? {}, size = gearSize(item), more = size.h > item.h || size.d > item.d;
  const put = (v: Partial<Gear>) => editFloor((f) => {
    const i = f.items.find((k) => k.id === item.id)!, next = { ...i.gear, ...v };
    for (const k of Object.keys(next) as (keyof Gear)[]) if (next[k] === undefined) delete next[k];
    i.gear = Object.keys(next).length ? next : undefined;
  });
  const bikes = (max: number) => ({ nao: 'Sem', ...Object.fromEntries(Array.from({ length: max + 1 }, (_, k) => [`n${k}`, k ? `${k}` : 'Vazio'])) }) as Record<string, string>;
  const holder = (label: string, key: 'roof' | 'rear', max: number) => <Segment label={label} value={g[key] === undefined ? 'nao' : `n${Math.min(g[key], max)}`} options={bikes(max)} onChange={(k) => put({ [key]: k === 'nao' ? undefined : Number(k.slice(1)) })} />;
  const low = floor.openings.filter((o) => o.kind === 'garagem' && o.height < item.elev + size.h + 5).sort((a, b) => a.height - b.height)[0];
  return <Fold title="Bagageiro e bicicletas" open>
    {fit.roof && <Segment label="Bagageiro no teto" value={g.rack ?? 'nenhum'} options={RACKS} onChange={(k) => put({ rack: k === 'nenhum' ? undefined : k })} />}
    {fit.roofBikes > 0 && holder('Bicicletas no teto', 'roof', fit.roofBikes)}
    {holder('Bicicletas na traseira', 'rear', fit.rearBikes)}
    {!fit.roof && <p className="quiet wide">Neste modelo, o suporte vai só na traseira.</p>}
    {more && <p className="quiet wide">Com os acessórios: {meters(size.h)} de altura e {meters(size.d)} de comprimento.{size.h > item.h && low ? ` Não passa no portão de garagem deste andar, que tem ${meters(low.height)}.` : ''}</p>}
  </Fold>;
}

function ItemFields({ item, floor }: { item: Item; floor: Floor }) {
  const set = (v: Partial<Item>) => editFloor((f) => { Object.assign(f.items.find((i) => i.id === item.id)!, v); });
  const size = (v: Partial<Item>) => editFloor((f) => { const i = f.items.find((k) => k.id === item.id)!; Object.assign(i, v); rehug(i, floor); });
  const def = itemDef(item.type);
  const parts = [...new Set(partsOf(item).map((p) => p.c))].filter((c) => c !== 'c' && c !== '#bcdbe6');
  const fit = (axis: 'w' | 'd') => { let ok = false; editFloor((f) => { ok = fitItem(f, f.items.find((i) => i.id === item.id)!, axis); }); if (!ok) flash('Falta uma parede ou móvel em um dos lados para encaixar.'); };
  const same = floor.items.filter((i) => i.type === item.type).length - 1;
  return <>
    <NumField label="Largura" min={5} max={2000} value={item.w} onChange={(w) => size({ w })} />
    <NumField label="Fundo" min={2} max={2000} value={item.d} onChange={(d) => size({ d })} />
    <NumField label="Altura" min={1} max={1000} value={item.h} onChange={(h) => set({ h })} />
    <NumField label="Altura do chão" min={0} max={400} value={item.elev} onChange={(elev) => set({ elev })} />
    {!item.asset && <Swatches label="Cor" colors={ITEM_COLORS} value={item.color} onChange={(color) => set({ color })} />}
    {!item.locked && nearTurn(item, floor.walls) && <Check label="Dobrar junto com a parede" value={!!item.bend} onChange={(on) => editFloor((f) => { const i = f.items.find((k) => k.id === item.id)!; i.hug = on; hugTo(i, { x: i.x, y: i.y }, floor.walls, true); })} />}
    {partType(item) && <Bearing piece={item} floor={floor} />}
    <GearFields item={item} floor={floor} />
    <div className="pair wide">
      <button className="btn" onClick={() => useEditor.setState({ replacing: item.id, panel: 'catalogo' })}><RefreshCw size={17} />Trocar por outro item</button>
      <button className="btn" aria-pressed={!!item.locked} onClick={() => set({ locked: !item.locked || undefined })}>{item.locked ? <Lock size={17} /> : <LockOpen size={17} />}{item.locked ? 'Travado' : 'Travar'}</button>
      {def.light && <button className="btn" onClick={() => set({ off: !item.off || undefined })}>{item.off ? <LightbulbOff size={17} /> : <Lightbulb size={17} />}{item.off ? 'Apagada' : 'Acesa'}</button>}
    </div>
    {item.type === 'quadro' && <ImageButton label={item.img ? 'Trocar a imagem' : 'Pôr uma foto no quadro'} max={600} limit={90_000} onPick={(i) => set({ img: i.src })} />}
    {item.mod && <><button className="btn main wide" onClick={() => (item.group ? show('cozinha', item.group) : flash('Este módulo não faz parte de uma cozinha. Crie outra em Mais, Cozinha planejada.'))}><Utensils size={17} />Editar a cozinha planejada</button>
      <Slider label="Portas e gavetas abertas" min={0} max={1} step={0.05} value={item.mod.open ?? (item.open ? 1 : 0)} text={item.open ? 'algumas' : `${Math.round((item.mod.open ?? 0) * 100)}%`} onChange={(open) => set({ mod: { ...item.mod!, open: open || undefined }, open: undefined })} /></>}
    {def.light && <Fold title="Luz">
      <Segment label="Cor da luz" value={item.glow?.color ?? '#ffd9a0'} options={{ '#ffb066': 'Vela', '#ffd9a0': 'Quente', '#fff4e0': 'Neutra', '#dbe8ff': 'Fria' }} onChange={(color) => set({ glow: { ...item.glow, color } })} />
      <Color label="Outra cor" value={item.glow?.color ?? '#ffd9a0'} onChange={(color) => set({ glow: { ...item.glow, color } })} />
      <Slider label="Força" min={0.2} max={3} step={0.1} value={item.glow?.power ?? 1} text={`${Math.round((item.glow?.power ?? 1) * 100)}%`} onChange={(power) => set({ glow: { ...item.glow, power } })} />
    </Fold>}
    {parts.length > 0 && !item.asset && <Fold title="Cor de cada parte">
      {parts.map((c) => <Color key={c} label={PART_NAMES[c] ?? 'Detalhe'} value={item.tint?.[c] ?? c} onChange={(v) => set({ tint: { ...item.tint, [c]: v } })} onClear={item.tint?.[c] ? () => { const { [c]: _, ...rest } = item.tint!; set({ tint: Object.keys(rest).length ? rest : undefined }); } : undefined} />)}
    </Fold>}
    <Fold title="Posição e encaixe">
      <NumField label="Giro" unit="°" min={-360} max={360} value={item.rot} onChange={(v) => set({ rot: (v + 360) % 360, bend: undefined })} />
      <NumField label="Inclinação" unit="°" min={-90} max={90} value={item.tilt ?? 0} onChange={(v) => set({ tilt: v || undefined, bend: undefined })} />
      {!item.bend && <><button className="btn" onClick={() => fit('w')}><ArrowLeftRight size={17} />Encaixar largura</button>
      <button className="btn" onClick={() => fit('d')}><ArrowLeftRight size={17} />Encaixar fundo</button></>}
      {!climbs(item) && <button className="btn" onClick={() => set({ flip: !item.flip || undefined })}><FlipVertical2 size={17} />Espelhar</button>}
      <button className="btn" onClick={() => set({ elev: support(floor, item) })}>Apoiar no de baixo</button>
      <button className="btn" onClick={() => show('repetir')}><Grid3x3 size={17} />Repetir</button>
      <button className="btn" onClick={() => saveSet([item])}><Bookmark size={17} />Guardar nos meus</button>
      <Check label="Esconder este item" value={!!item.hidden} onChange={(v) => set({ hidden: v || undefined })} />
    </Fold>
    <Fold title="Nome e aparência">
      <label className="field wide"><span>Nome na planta</span><input value={item.label ?? ''} placeholder={def.name} maxLength={40} onChange={(e) => set({ label: e.target.value || undefined })} /></label>
      <Look of="item" />
      {same > 0 && <button className="btn wide" onClick={() => editFloor((f) => { for (const i of f.items) if (i.type === item.type) Object.assign(i, { color: item.color, tint: item.tint, w: item.w, d: item.d, h: item.h }); })}>Aplicar cor e tamanho aos outros {same} iguais</button>}
    </Fold>
  </>;
}

/** Espelhar a escada fica à vista, sem abrir os ajustes. */
function StairFlip({ item, floor }: { item: Item; floor: Floor }) {
  const go = (how: 'lados' | 'subida') => editFloor((f) => mirrorItem(f.items.find((i) => i.id === item.id)!, how));
  const fit = { ...item };
  fitStair(fit, floor);
  const below = roomBelow(item), c = stairCheck(item, floor), better = fit.w !== item.w || fit.d !== item.d || fit.h !== item.h, n1 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return <><div className="pair stairflip">
    {hasSides(item) && <button className="btn" onClick={() => go('lados')}><FlipVertical2 size={17} />Espelhar lados</button>}
    <button className="btn" onClick={() => go('subida')}><FlipHorizontal2 size={17} />Inverter subida</button>
  </div>
  {c && <div className="stairinfo" role="status">
    <p><b>{c.s.n} degraus</b> de {n1(c.s.e)} cm de altura, com pisada de {n1(c.s.p)} cm</p>
    {c.wrong.map((t) => <p key={t} className="off">{t}</p>)}
    {c.wrong.length > 0 && better && <button className="btn main" onClick={() => editFloor((f) => fitStair(f.items.find((i) => i.id === item.id)!, f))}><Ruler size={17} />Ajustar para {meters(fit.d)} × {meters(fit.w)}</button>}
    {!c.wrong.length && <p className="quiet">Altura e pisada dentro da norma.</p>}
    {below && <><p className="quiet">Embaixo cabem móveis de até {below.landing ? `${meters(below.landing)} sob o patamar e ${meters(below.high)} sob o segundo lanço` : `${meters(below.high)} na metade mais alta`}.</p>
      <button className="btn" onClick={() => useEditor.setState({ spot: { ...roomiest(item), rot: (item.rot + (kindOfStair(item.type) === 'l' ? 0 : 90)) % 360 }, panel: 'catalogo', selection: null })}><Sofa size={17} />Pôr um móvel embaixo</button></>}
    {c.note && <p className="quiet">{c.note}</p>}
  </div>}</>;
}

/** Móvel embaixo de uma escada vazada: diz quanto cabe ali. */
function UnderStair({ item, floor }: { item: Item; floor: Floor }) {
  const u = stairOver(item, floor);
  if (!u) return null;
  const h = Math.floor(u.free - item.elev);
  return <div className="stairinfo" role="status">
    {u.fits ? <p className="quiet">Cabe embaixo da escada. Ali a altura livre é de {meters(u.free)}.</p> : <p className="off">Alto demais para este ponto: embaixo da escada, a altura livre ali é de {meters(u.free)}.</p>}
    {!u.fits && h >= 20 && !item.asset && <button className="btn main" onClick={() => editFloor((f) => { f.items.find((i) => i.id === item.id)!.h = h; })}><Ruler size={17} />Ajustar altura para {meters(h)}</button>}
  </div>;
}

export function Inspector() {
  const sel = useEditor((s) => s.selection);
  const floor = useFloor();
  const view = useEditor((s) => s.view), iso = useEditor(isolatedRoom);
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  const faces = useMemo(() => (sel?.type === 'room' ? roomFaces(floor) : []), [sel, floor.walls, floor.rooms]);
  // Dividir ou alternar a parede troca o id, mas a escolha é a mesma: o painel não fecha.
  const key = sel?.pick?.key ?? sel?.id;
  useEffect(() => { setOpen(sel?.type === 'label' || sel?.type === 'note'); setAsk(false); }, [key, sel?.type]);
  if (!sel) return null;

  const item = sel.type === 'item' ? floor.items.find((i) => i.id === sel.id) : undefined;
  const chosen = sel.type === 'wall' ? chosenWalls(floor, sel.id, sel.pick) : null, wall = chosen?.wall;
  const op = sel.type === 'opening' ? floor.openings.find((i) => i.id === sel.id) : undefined;
  const room = sel.type === 'room' ? floor.rooms.find((i) => i.id === sel.id) : undefined;
  const extra = extraTitle(floor, sel);
  if (!item && !wall && !op && !room && !extra) return null;

  const setOp = (v: Partial<Opening>) => editFloor((f) => { Object.assign(f.openings.find((i) => i.id === sel.id)!, v); });
  const face = faces.find((f) => f.room.id === sel.id)?.face;
  const area = face?.area, inRoom = face ? itemsInRoom(floor, face).length : 0;
  const how = view !== '2d' ? '' : room && iso ? 'Arraste uma parede para mudar o tamanho. O cômodo vizinho acompanha.' : room ? 'Arraste uma parede para mudar o tamanho, ou o meio do cômodo para mudar de lugar.'
    : wall?.arc ? 'Para mudar a curva, abra “Altura e forma”.' : chosen ? `${chosen.exact ? 'Arraste a parede para mover, ou uma ponta para esticar.' : 'Arraste para mover.'}${chosen.plain ? '' : ` Dois toques escolhem ${chosen.now === 'reta' ? 'só o trecho' : 'a parede inteira'}.`}` : sel.type === 'area' || sel.type === 'line' ? 'Arraste um ponto para mudar a forma, ou o meio para mover.' : '';
  const title = item ? nameOf(item) : wall ? (wall.arc ? 'Parede curva' : wall.hidden ? 'Divisória invisível' : chosen!.plain || !chosen!.now ? 'Parede' : chosen!.now === 'reta' ? 'Parede inteira' : 'Trecho') : op ? openingName(op) : room ? room.name : extra!;
  const many = sel.type === 'many';

  return (
    <section className={`panel inspector ${open ? 'open' : ''}`} aria-label="Ajustes">
      <div className="head">
        <button className="title" aria-expanded={open} onClick={() => setOpen(!open)}><b>{title}</b>{area ? <span>{sqm(area)}</span> : chosen && !wall!.arc ? <span>{meters(dist(chosen.a, chosen.b))}</span> : null}{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>
        {item && view === '3d' && opened(item) && <button className="btn leafbtn" title={isOpen(item) ? 'Fechar' : 'Abrir'} onClick={() => toggleLeaf(item.id)}>{isOpen(item) ? <DoorClosed size={18} /> : <DoorOpen size={18} />}<span>{isOpen(item) ? 'Fechar' : 'Abrir'}</span></button>}
        {room && !iso && <button className="btn leafbtn" title="Isolar este cômodo" onClick={() => isolateRoom(room.id)}><Scan size={18} /><span>Isolar</span></button>}
        {(item || many) && <button className="btn icon" aria-label="Girar 45 graus" onClick={() => rotateSelected(45)}><RotateCw size={18} /></button>}
        {(item || many || sel.type === 'area') && <button className="btn icon" aria-label="Duplicar" onClick={duplicateSelected}><Copy size={18} /></button>}
        {op && op.kind !== 'vao' && <><button className="btn icon" aria-label="Trocar o lado da dobradiça" onClick={() => setOp({ flipHinge: !op.flipHinge })}><FlipVertical2 size={18} /></button>
          <button className="btn icon" aria-label="Abrir para o outro lado" onClick={() => setOp({ flipSide: !op.flipSide })}><FlipHorizontal2 size={18} /></button></>}
        {room || wall ? <button className={`btn ${room && !iso ? 'icon' : ''} delete`} aria-label="Excluir" onClick={() => (inRoom ? setAsk(true) : removeSelected())}><Trash2 size={17} />{room && !iso ? '' : 'Excluir'}</button>
          : <button className="btn icon" aria-label="Excluir" onClick={removeSelected}><Trash2 size={18} /></button>}
        <button className="btn icon" aria-label="Fechar ajustes" onClick={closeSelected}><X size={18} /></button>
      </div>
      {item && climbs(item) && <StairFlip item={item} floor={floor} />}
      {item && !item.locked && <UnderStair item={item} floor={floor} />}
      {item && <ItemVariants key={`v${item.id}`} item={item} />}
      {op && <OpeningVariants key={`v${op.id}`} op={op} />}
      {how && <p className="quiet how">{how}</p>}
      <div className="fields" key={key}>
        {chosen && <WallFields chosen={chosen} floor={floor} />}
        {op && <OpeningFields op={op} floor={floor} />}
        {room && <RoomFields room={room} floor={floor} face={face} />}
        {item && <ItemFields item={item} floor={floor} />}
        {extra && <ExtraFields floor={floor} sel={sel} />}
        {item?.group && <button className="btn wide" onClick={() => editItems((i) => { i.group = undefined; })}>Tirar do grupo</button>}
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
