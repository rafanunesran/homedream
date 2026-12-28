import type { Floor, Item, Opening, OpeningKind, Project, Pt } from './types';
import { uid } from './types';
import { itemDef, OPENINGS } from './catalog';
import { styleOf } from './openings';
import { project as onto, syncRooms } from './geometry';

export function newFloor(name: string): Floor {
  return { id: uid(), name, height: 270, exteriorColor: '#ece7dc', walls: [], openings: [], items: [], rooms: [] };
}

export function newItem(type: string, x: number, y: number, rot = 0): Item {
  const c = itemDef(type);
  return { id: uid(), type, x, y, rot, w: c.w, d: c.d, h: c.h, elev: c.elev ?? 0, color: c.color };
}

export function newOpening(kind: OpeningKind, wallId: string, t: number, style?: string): Opening {
  const { width, height, sill } = styleOf({ style }) ?? OPENINGS[kind];
  return { id: uid(), wallId, kind, t, width, height, sill, flipSide: false, flipHinge: false, ...(style && { style }) };
}

export function blankProject(name: string): Project {
  const now = Date.now();
  return { id: uid() + uid(), name, createdAt: now, updatedAt: now, floors: [newFloor('Térreo')] };
}

export function sampleHouse(name: string): Project {
  const p = blankProject(name);
  const f = p.floors[0];
  const wall = (x1: number, y1: number, x2: number, y2: number) =>
    f.walls.push({ id: uid(), a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, thickness: 15 });
  wall(0, 0, 1000, 0); wall(1000, 0, 1000, 700); wall(1000, 700, 0, 700); wall(0, 700, 0, 0);
  wall(0, 320, 1000, 320); wall(360, 0, 360, 320); wall(560, 0, 560, 320); wall(650, 320, 650, 700);
  const open = (kind: OpeningKind, at: Pt, more: Partial<Opening> = {}) => {
    const w = f.walls.reduce((a, b) => (onto(at, a.a, a.b).d <= onto(at, b.a, b.b).d ? a : b));
    f.openings.push({ ...newOpening(kind, w.id, onto(at, w.a, w.b).t), ...more });
  };
  open('porta', { x: 120, y: 700 }, { width: 90 });
  open('porta', { x: 300, y: 320 }, { flipSide: true });
  open('porta', { x: 420, y: 320 }, { width: 70, flipSide: true });
  open('porta', { x: 606, y: 320 }, { flipSide: true, flipHinge: true });
  open('vao', { x: 650, y: 480 }, { width: 160 });
  open('porta', { x: 1000, y: 648 }, { width: 75 });
  open('janela', { x: 180, y: 0 }); open('basculante', { x: 500, y: 0 }); open('janela', { x: 740, y: 0 });
  open('janela', { x: 420, y: 700 }, { width: 200 }); open('janela', { x: 825, y: 700 });
  const put = (type: string, x: number, y: number, rot = 0, more: Partial<Item> = {}) => f.items.push({ ...newItem(type, x, y, rot), ...more });
  put('camaCasal', 107.5, 150, 270); put('criado', 27.5, 50, 270); put('criado', 27.5, 250, 270); put('guardaRoupa', 322.5, 110, 90);
  put('box', 412.5, 52.5); put('vaso', 519.5, 125, 90); put('lavatorio', 530, 220, 90);
  put('camaSolteiro', 945, 107.5); put('escrivaninha', 740, 37.5); put('cadeiraEsc', 740, 85, 180); put('guardaRoupa', 850, 282.5, 180, { w: 150 });
  put('tapete', 170, 500, 90); put('rack', 27.5, 500, 270); put('tv', 12, 500, 270); put('mesaCentro', 165, 500, 90); put('sofa3', 290, 500, 90);
  put('planta', 38, 360); put('mesa4', 500, 580, 90); put('pendente', 500, 580);
  put('fogao', 962.5, 366, 90); put('pia', 962.5, 458, 90); put('aereo', 975, 458, 90); put('geladeira', 957.5, 558, 90);
  put('lavadora', 688.5, 640, 270); put('bancada', 720, 357.5); put('microondas', 720, 347);
  syncRooms(f);
  const looks: [Pt, Partial<Floor['rooms'][number]>][] = [
    [{ x: 100, y: 100 }, { name: 'Quarto do casal', wallColor: '#c2d3de' }],
    [{ x: 460, y: 160 }, { name: 'Banheiro', floor: 'ladrilho', wallColor: '#ffffff' }],
    [{ x: 800, y: 100 }, { name: 'Quarto', wallColor: '#b9cbb5' }],
    [{ x: 300, y: 500 }, { name: 'Sala', wallColor: '#f4f1ea' }],
    [{ x: 800, y: 500 }, { name: 'Cozinha', floor: 'porcelanato', wallColor: '#e3ddcf' }],
  ];
  for (const [at, look] of looks) {
    const r = f.rooms.reduce((a, b) => (Math.hypot(a.x - at.x, a.y - at.y) < Math.hypot(b.x - at.x, b.y - at.y) ? a : b));
    Object.assign(r, look);
  }
  return p;
}
