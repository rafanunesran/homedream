/** Monta as malhas da casa: paredes, aberturas, pisos, telhado, áreas externas e móveis. */
import * as THREE from 'three';
import type { Area, Cobogo, Floor, FloorMaterial, Item, Line, Opening, Pt, Room, RoofExtra, Sun, Wall, WallMaterial } from '../model/types';
import { inFace, inside, lerp, onBody, SLAB, project as onto, roomFaces, unit, wallLen, wallShape, type Face } from '../model/geometry';
import { AREAS, itemDef, partsOf, type Part } from '../model/catalog';
import { cobogoGrid, COBOGO_COLORS, COBOGOS, type XY } from '../model/cobogo';
import { ajar, isOpen, opened, type Moving } from '../model/moves';
import { openness, styleOf, type Style } from '../model/openings';
import { TIJOLO } from '../model/roofParts';
import { ROOF_TYPES } from '../model/roofTypes';
import { fitsKind, fitsRoof, footprint, HOUSE, houseHoles, isAccess, panelGrid, ROOF_EXTRAS, roofAt, roofFaces, onFace, punch, type Face3, type P3 } from '../model/roof';
import { areaOf, cross, grow, minus, pts, roofArea, within, type MultiPolygon } from '../model/roofArea';
import { scatter, shrink, spans } from '../model/soffit';
import { floorCanvas, TILE_CM, wallCanvas } from '../model/textures';
import { getBlob } from '../storage/blobs';
import { buildEarthTube } from './earthTube3d';
import type { TubeHeights } from '../model/earthTube';
import { partColor } from './ItemSymbol';
import { SIMPLE } from './batch';
import { pack, packMesh } from './pack';
import { detail, leafy, type Piece } from './forms';
import { bendGroup } from './bend3d';
import { dress, EDGE, finishOf, glass, glossOf, isCloth, reliefOf, softDepth, trim, TRIM_BANDS, wallRelief, type Finish } from './surface';

export const M = 0.01;
export { SLAB };
export type Rooms = { room: Room; face: Face }[];
export type WallMode = 'cheias' | 'baixas' | 'auto' | 'raiox';

/** Os desenhos do 3D têm o dobro da definição dos da planta. */
const FINE = 2;
const tex = (cv: HTMLCanvasElement) => {
  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
};

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Brilho das lâmpadas acesas: passa do branco, para o bloom pegar. */
export const LAMP = 3;
export function mat(color: string, kind: 'liso' | 'vidro' | 'luz' | 'raiox' | 'moldura' | Finish | `t:${WallMaterial | 'telha' | 'zinco'}` = 'liso') {
  const finish = kind === 'liso' ? finishOf(color) : kind, k = color + finish;
  let m = mats.get(k);
  if (!m) {
    if (finish === 'vidro') m = glass(color);
    else if (finish === 'moldura') m = trim(color);
    else if (finish.startsWith('t:')) {
      const id = finish.slice(2) as WallMaterial | 'telha' | 'zinco', cv = id === 'telha' ? tileCanvas() : id === 'zinco' ? sheetCanvas() : wallCanvas(id, FINE);
      m = dress(new THREE.MeshStandardMaterial({ color, map: tex(cv), ...wallRelief(id, cv), side: THREE.DoubleSide }), 'mapa');
    } else {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
      if (finish === 'raiox') Object.assign(m, { transparent: true, opacity: 0.16, depthWrite: false });
      else if (finish === 'luz') { m.emissive.set(color); m.emissiveIntensity = LAMP; }
      else { dress(m, finish as Finish); m.userData.lot = finish; }
    }
    mats.set(k, m);
  }
  return m;
}
/** Fiadas de telha em tons de cinza; a cor do telhado entra por multiplicação. */
function tileCanvas() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  for (let i = 0; i < 12; i++) {
    const x = (i * 256) / 12, l = g.createLinearGradient(x, 0, x + 256 / 12, 0);
    l.addColorStop(0, '#9a9a9a'); l.addColorStop(0.45, '#ffffff'); l.addColorStop(1, '#8a8a8a');
    g.fillStyle = l; g.fillRect(x, 0, 256 / 12 + 1, 256);
  }
  g.fillStyle = 'rgba(0,0,0,.28)';
  for (let j = 0; j < 6; j++) g.fillRect(0, (j * 256) / 6, 256, 5);
  return cv;
}
/** Chapas metálicas lisas com a emenda em pé a cada 40 cm, no sentido da queda. */
function sheetCanvas() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!, w = 256 / 6;
  g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#ffffff'; g.fillRect(i * w, 0, 4, 256); g.fillStyle = '#8c8c8c'; g.fillRect(i * w + 4, 0, 3, 256); }
  return cv;
}
const paperMats = new Map<string, THREE.MeshStandardMaterial>();
/** Papel de parede feito de uma foto. As faces da parede usam uv em unidades de TILE_CM. */
function paperMat(src: string, size: number) {
  const k = `${size}|${src}`;
  let m = paperMats.get(k);
  if (!m) {
    const map = new THREE.TextureLoader().load(src, (t) => { const i = t.image as HTMLImageElement; t.repeat.set(TILE_CM / size, (TILE_CM / size) * (i.width / i.height)); dispatchEvent(new Event('homedream:3d')); });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    m = dress(new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide }), 'mapa');
    paperMats.set(k, m);
  }
  return m;
}
const floorMats = new Map<string, THREE.MeshStandardMaterial>();
function floorMat(id: FloorMaterial, r?: Room) {
  const k = `${id}|${r?.floorAngle ?? 0}|${r?.floorScale ?? 1}|${r?.floorImg ?? ''}`;
  let m = floorMats.get(k);
  if (!m) {
    const map = r?.floorImg ? new THREE.TextureLoader().load(r.floorImg, () => dispatchEvent(new Event('homedream:3d'))) : tex(floorCanvas(id, FINE));
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.repeat.setScalar(1 / (TILE_CM * M * (r?.floorScale ?? 1)));
    map.rotation = ((r?.floorAngle ?? 0) * Math.PI) / 180;
    // Cada piso tem cópia própria dos mapas, porque a escala e o giro são dele.
    const pbr = (normalMap: THREE.Texture, orm: THREE.Texture) => ({ normalMap, roughnessMap: orm, aoMap: orm, metalnessMap: orm });
    const relief = r?.floorImg ? null : reliefOf(id, floorCanvas(id, FINE)), own = (t: THREE.Texture) => { const c = t.clone(); c.repeat.copy(map.repeat); c.rotation = map.rotation; c.needsUpdate = true; return c; };
    m = dress(new THREE.MeshStandardMaterial({ map, roughness: relief ? 1 : 0.45, ...(relief && pbr(own(relief.normalMap), own(relief.roughnessMap))), side: THREE.DoubleSide }), 'mapa', r?.floorImg ? 0.4 : glossOf(id));
    floorMats.set(k, m);
  }
  return m;
}

/** Liga as bordas das faces com uma faixa, fechada até o shader recuar as faces e abri-la. */
function edged(g: THREE.BufferGeometry, axis: 1 | 2) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, idx = Array.from(g.index!.array), v = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i), m = (i: number) => new THREE.Vector3().fromBufferAttribute(n, i);
  // Posição com a quina aberta, só para saber de que lado fica cada triângulo.
  const cut = (i: number) => { const a = v(i), b = m(i); return axis === 1 ? new THREE.Vector3(...a.toArray().map((q, e) => q - Math.sign(q) * (1 - Math.abs([b.x, b.y, b.z][e])) * 0.1)) : Math.abs(b.y) > 0.97 ? new THREE.Vector3(a.x * 0.8, a.y, a.z * 0.8) : new THREE.Vector3(a.x, a.y * 0.8, a.z); };
  const tri = (a: number, b: number, c: number) => { const A = cut(a), N = cut(b).sub(A).cross(cut(c).sub(A)); if (N.dot(m(a).add(m(b)).add(m(c))) > 0) idx.push(a, b, c); else idx.push(a, c, b); };
  const all = Array.from({ length: p.count }, (_, i) => i), near = (a: number, b: number) => v(a).distanceTo(v(b)) < 1e-4;
  if (axis === 1) {
    for (const a of all) for (const b of all) if (b > a && near(a, b)) for (const c of all) for (const d of all) if (near(c, d) && m(a).equals(m(c)) && m(b).equals(m(d)) && c > a && v(a).distanceTo(v(c)) < 1.01) { tri(a, b, d); tri(a, d, c); }
    for (const a of all) { const [b, c] = all.filter((i) => i > a && near(i, a)); if (c !== undefined) tri(a, b, c); }
  } else {
    const cap = all.filter((i) => Math.abs(m(i).y) > 0.97 && Math.hypot(p.getX(i), p.getZ(i)) > 0.1), side = all.filter((i) => Math.abs(m(i).y) < 0.97);
    for (const i of side) { const j = i + 1; if (!side.includes(j) || Math.abs(p.getY(i) - p.getY(j)) > 0.1 || near(i, j)) continue; const a = cap.find((k) => near(k, i)), b = cap.find((k) => near(k, j)); if (a !== undefined && b !== undefined) { tri(i, j, b); tri(i, b, a); } }
  }
  g.setIndex(idx);
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + EDGE * axis);
  return g;
}
/** Cilindro deitado: gira a malha e troca o eixo marcado. */
const lying = (g: THREE.BufferGeometry, axis: 3 | 4) => { const k = axis === 3 ? g.clone().rotateZ(Math.PI / 2) : g.clone().rotateX(Math.PI / 2), uv = k.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + EDGE * (axis - 2)); return k; };
const BOX = edged(new THREE.BoxGeometry(1, 1, 1), 1);
const CYL = edged(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), 2);
/** Almofada: caixa com quadros a mais, que o shader arredonda. */
const SOFT = (() => {
  const cuts = [-1, -0.75, -0.5, 0, 0.5, 0.75, 1], b = new THREE.BoxGeometry(1, 1, 1, 6, 6, 6), p = b.attributes.position, uv = b.attributes.uv, at = (v: number) => cuts[Math.round((v + 0.5) * 6)] / 2;
  for (let i = 0; i < p.count; i++) { p.setXYZ(i, at(p.getX(i)), at(p.getY(i)), at(p.getZ(i))); uv.setX(i, uv.getX(i) + EDGE * 5); }
  return b;
})();
const BALL = new THREE.SphereGeometry(0.5, 24, 16);
const CONE = new THREE.ConeGeometry(0.5, 1, 28);
/** Cunha que sobe da frente (+z) para o fundo. */
const WEDGE = (() => {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, -0.5), new THREE.Vector2(0.5, -0.5), new THREE.Vector2(0.5, 0.5)]);
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
})();
const GEO: Record<Part['s'], THREE.BufferGeometry> = {
  caixa: BOX, cilindro: CYL, esfera: BALL, cone: CONE, rampa: WEDGE,
  cupula: edged(new THREE.CylinderGeometry(0.34, 0.5, 1, 32), 2), taca: edged(new THREE.CylinderGeometry(0.5, 0.33, 1, 32), 2),
  tuboX: lying(CYL, 3), tuboY: lying(CYL, 4),
};
// Malhas compartilhadas em formato compacto, com uma versão simples para quando ficam pequenas na tela.
{
  const low: [THREE.BufferGeometry, THREE.BufferGeometry][] = [[CYL, new THREE.CylinderGeometry(0.5, 0.5, 1, 9)], [BALL, new THREE.SphereGeometry(0.5, 9, 6)], [CONE, new THREE.ConeGeometry(0.5, 1, 9)], [GEO.cupula, new THREE.CylinderGeometry(0.34, 0.5, 1, 9)], [GEO.taca, new THREE.CylinderGeometry(0.5, 0.33, 1, 9)]];
  low.push([GEO.tuboX, low[0][1].clone().rotateZ(Math.PI / 2)], [GEO.tuboY, low[0][1].clone().rotateX(Math.PI / 2)]);
  low.push([SOFT, BOX]);
  for (const [a, b] of low) SIMPLE.set(a, b);
  for (const g of new Set([...Object.values(GEO), ...SIMPLE.values()])) half(g);
}
/** Compacta sem mudar o tamanho: estas formas já cabem entre -1 e 1. */
function half(g: THREE.BufferGeometry) { pack(g, 1); }
/** Barra de moldura: o desenho da folha corre pela face, no sentido do comprimento. */
const bar = (band: keyof typeof TRIM_BANDS, up: boolean) => {
  const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv, [a, b] = TRIM_BANDS[band];
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i), across = up ? u : v; uv.setXY(i, up ? v : u, a + (b - a) * (0.02 + 0.96 * across)); }
  half(g);
  return g;
};
const JAMB = bar('batente', true), HEAD = bar('batente', false), RAIL_V = bar('perfil', true), RAIL_H = bar('perfil', false);
const GLASS = '#bcdbe6';
/** Cores que só aparecem em lâmpada, vela e fogo. */
const BRIGHT = new Set(['#f7f2e2', '#f2e2b8', '#f7e6b8', '#e08a3c', '#f0cd5a']);

function part(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const k = new THREE.Mesh(geo, m);
  k.position.set(x * M, (y + h / 2) * M, z * M);
  // As malhas esculpidas têm o lado maior valendo 1, e não os três.
  const [ux, uy, uz] = (geo.userData.unit as number[] | undefined) ?? [1, 1, 1];
  k.scale.set((w * M) / ux, (h * M) / uy, (d * M) / uz);
  k.castShadow = k.receiveShadow = !(m as THREE.MeshStandardMaterial).transparent;
  if (geo === SOFT) k.customDepthMaterial = softDepth;
  g.add(k);
  return k;
}

/* ---------- Móveis ---------- */

const pictures = new Map<string, THREE.Texture>();
function picture(src: string) {
  let t = pictures.get(src);
  if (!t) { t = new THREE.TextureLoader().load(src, () => dispatchEvent(new Event('homedream:3d'))); t.colorSpace = THREE.SRGBColorSpace; pictures.set(src, t); }
  return t;
}
const models = new Map<string, Promise<THREE.Object3D | null>>();
function model(id: string) {
  let p = models.get(id);
  if (!p) {
    p = (async () => {
      const file = await getBlob('modelos', id);
      if (!file) return null;
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      return (await new GLTFLoader().parseAsync(file.data, '')).scene;
    })().catch(() => null);
    models.set(id, p);
  }
  return p;
}

/** Leva uma folha até a abertura `v`, de 0 a 1. */
export function swing(p: THREE.Object3D, v: number) {
  const m = p.userData.move as Moving;
  p.position.set((m.at[0] + m.dx * v) * M, (m.at[2] + (m.dz ?? 0) * v) * M, (m.at[1] + m.dy * v) * M);
  p.rotation.set((m.tip * v * Math.PI) / 180, (m.turn * v * Math.PI) / 180, 0);
}
/** Folhas de um móvel já montado, na ordem de `opened`. */
export const leavesIn = (g: THREE.Object3D) => (g.userData.leaves ?? []) as THREE.Object3D[];

/** `from` monta o móvel com as folhas em outra abertura, para a cena animar até a do projeto. */
export function buildItem(i: Item, lit: boolean, from?: number[]) {
  const g = new THREE.Group(), def = itemDef(i.type);
  g.userData.item = i.id;
  if (i.asset) {
    void model(i.asset).then((src) => {
      if (!src) return;
      g.clear();
      const o = src.clone(true), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      const box = new THREE.Group();
      o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
      o.traverse((k) => { k.castShadow = k.receiveShadow = true; });
      box.add(o);
      box.scale.set((i.w * M) / (s.x || 1), (i.h * M) / (s.y || 1), (i.d * M) / (s.z || 1));
      g.add(box);
      dispatchEvent(new Event('homedream:3d'));
    });
  }
  const glow = !!def.light && lit && !i.off;
  const parts = partsOf(i), lamp = parts.some((p) => BRIGHT.has(p.c));
  const put = (to: THREE.Group, p: Piece, at: readonly [number, number, number] = [0, 0, 0]) => {
    const shade = glow && (lamp ? BRIGHT.has(p.c) : p.c === 'c'), c = shade && i.glow?.color ? i.glow.color : partColor(i, p.c);
    const kind = shade ? 'luz' : p.finish ? p.finish : (p.c === GLASS && (p.h > 40 || /vidro/i.test(i.type))) || (c === GLASS && i.type === 'terrario') ? 'vidro' : finishOf(c, i.type, p.c === 'c');
    const soft = p.s === 'caixa' && !p.geo && isCloth(kind as Finish) && kind !== 'pelo' && kind !== 'cortina' && Math.min(p.w, p.d, p.h) >= 4;
    const k = part(to, soft ? SOFT : p.geo ?? GEO[p.s], mat(c, kind), p.x - at[0], p.z - at[2], p.y - at[1], p.w, p.h, p.d);
    // Primeiro inclina, depois gira no piso.
    k.rotation.set(((p.tilt ?? 0) * Math.PI) / 180, (-(p.r ?? 0) * Math.PI) / 180, 0, 'YXZ');
    if (shade) k.castShadow = false;
  };
  const add = (to: THREE.Group, l: Part[], at?: readonly [number, number, number]) => { for (const p of detail(i, l)) put(to, p, at); };
  const doors = opened(i);
  if (doors) {
    // Vazado só quando há algo aberto: fechado, o móvel continua com poucas peças.
    const wide = isOpen(i) || !!from?.some((v) => v > 0);
    add(g, wide ? doors.hollow : doors.fixed);
    g.userData.leaves = doors.leaves.map((m, n) => {
      const pivot = new THREE.Group();
      Object.assign(pivot.userData, { leaf: n, move: m });
      add(pivot, wide ? [...m.parts, ...m.inside] : m.parts, m.at);
      pivot.userData.set = from?.[n] ?? ajar(i, n);
      swing(pivot, pivot.userData.set as number);
      g.add(pivot);
      return pivot;
    });
  } else add(g, parts);
  if (i.img && i.type === 'quadro') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((i.w - 6) * M, (i.h - 6) * M), new THREE.MeshStandardMaterial({ map: picture(i.img), roughness: 0.7 }));
    m.position.set(0, (i.h / 2) * M, (i.d * 0.5 + 0.8) * M);
    m.userData.own = true;
    g.add(m);
  }
  if (i.bend && !i.asset) bendGroup(g, i, swing);
  return g;
}
export function placeItem(g: THREE.Object3D, i: Item, rooms: Rooms) {
  const level = rooms.find((r) => r.room.level && inFace(i, r.face))?.room.level ?? 0;
  g.position.set(i.x * M, (i.elev + level) * M, i.y * M);
  g.rotation.set(((i.tilt ?? 0) * Math.PI) / 180, (-i.rot * Math.PI) / 180, 0, 'YXZ');
  g.visible = !i.hidden;
}

/* ---------- Paredes ---------- */

/** Junta faces por material, para a casa inteira virar poucas malhas. */
class Quads {
  map = new Map<string, { pos: number[]; uv: number[]; m: THREE.Material }>();
  poly(m: THREE.Material, p: number[][], uv?: number[][]) {
    let l = this.map.get(m.uuid);
    if (!l) this.map.set(m.uuid, (l = { pos: [], uv: [], m }));
    for (let i = 1; i < p.length - 1; i++) for (const k of [0, i, i + 1]) {
      l.pos.push(p[k][0] * M, p[k][1] * M, p[k][2] * M);
      l.uv.push((uv?.[k][0] ?? 0) / TILE_CM, (uv?.[k][1] ?? 0) / TILE_CM);
    }
  }
  /** Trecho vertical de a até b, com topo que pode ter alturas diferentes em cada ponta. */
  quad(m: THREE.Material, a: Pt, b: Pt, z0: number, za: number, zb = za, u0 = 0, u1 = 0) {
    this.poly(m, [[a.x, z0, a.y], [b.x, z0, b.y], [b.x, zb, b.y], [a.x, za, a.y]], [[u0, z0], [u1, z0], [u1, zb], [u0, za]]);
  }
  into(g: THREE.Group) {
    for (const { pos, uv, m } of this.map.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const k = new THREE.Mesh(geo, m);
      k.castShadow = k.receiveShadow = !m.transparent;
      k.userData.own = true;
      g.add(packMesh(k));
    }
  }
}

const TRIM = '#f7f6f2', CUT = '#3f574c';

/** Placa em pé: contorno em (largura, altura), com ou sem furos, centrada em y. */
function plate(pts: XY[], holes: XY[][], y: number, d: number, m: THREE.Material) {
  const v = (l: XY[]) => l.map(([x, z]) => new THREE.Vector2(x * M, z * M)), s = new THREE.Shape(v(pts));
  s.holes.push(...holes.map((l) => new THREE.Path(v(l))));
  const k = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d * M, bevelEnabled: false }), m);
  k.position.z = (y - d / 2) * M;
  k.castShadow = k.receiveShadow = !m.transparent;
  k.userData.own = true;
  return packMesh(k);
}

const pieces = new Map<string, THREE.ExtrudeGeometry>();
/** Pano de cobogó com o canto de baixo na origem. `cut` tira as fiadas acima do corte da parede. */
export function cobogoPanel(c: Cobogo, w: number, h: number, d: number, cut = Infinity, m: THREE.Material = mat(c.color ?? COBOGO_COLORS[0])) {
  let geo = pieces.get(c.model);
  if (!geo) {
    const v = (l: XY[]) => l.map(([x, y]) => new THREE.Vector2(x, y)), s = new THREE.Shape(v([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]));
    s.holes.push(...(COBOGOS[c.model] ?? COBOGOS.quadrado).holes.map((l) => new THREE.Path(v(l))));
    geo = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
    half(geo);
    pieces.set(c.model, geo);
  }
  const g = cobogoGrid(w, h, c), rows = Array.from({ length: g.nz }, (_, k) => k).filter((k) => (k + 0.5) * g.h < cut);
  const mesh = new THREE.InstancedMesh(geo, m, g.nx * rows.length), at = new THREE.Matrix4();
  rows.forEach((r) => { for (let k = 0; k < g.nx; k++) mesh.setMatrixAt(r * g.nx + k, at.makeScale(g.w * M, g.h * M, d * M).setPosition((k + 0.5) * g.w * M, (r + 0.5) * g.h * M, 0)); });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Parede que sobra em volta de um vão que não é retangular. */
function infill(g: THREE.Group, shape: XY[], W: number, H: number, t: number, faceA: string, faceB: string) {
  const edges = shape.map((a, i) => [a, shape[(i + 1) % shape.length]] as const), xs = [...new Set([-W / 2, W / 2, ...shape.flatMap(([x]) => [x - 0.01, x + 0.01])].map((x) => Math.max(-W / 2, Math.min(W / 2, x))))].sort((a, b) => a - b);
  const span = xs.map((x) => {
    const z = edges.flatMap(([a, b]) => (Math.min(a[0], b[0]) <= x && Math.max(a[0], b[0]) >= x ? (Math.abs(a[0] - b[0]) < 1e-6 ? [a[1], b[1]] : [a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])]) : []));
    return z.length ? [Math.min(...z), Math.max(...z)] : [0, 0];
  });
  const low = xs.map((x, i): XY => [x, Math.min(H, span[i][0])]), high = xs.map((x, i): XY => [x, Math.min(H, span[i][1])]);
  for (const [y, color] of [[t / 4, faceA], [-t / 4, faceB]] as const) {
    if (low.some(([, z]) => z > 0.1)) g.add(plate([...low, [W / 2, 0], [-W / 2, 0]], [], y, t / 2, mat(color)));
    if (high.some(([, z]) => z < H - 0.1)) g.add(plate([...high, [W / 2, H], [-W / 2, H]], [], y, t / 2, mat(color)));
  }
}

/** Portas e janelas do catálogo ampliado, montadas a partir das peças de cada modelo. */
function buildStyled(o: Opening, s: Style, t: number, top: number, faceA: string, faceB: string) {
  const g = new THREE.Group(), W = o.width, H = Math.min(o.height, top - o.sill), color = o.color ?? s.color, open = openness(o);
  if (H <= 0) return g;
  if (s.cobogo) {
    const k = cobogoPanel({ model: s.cobogo, color }, W, o.height, Math.min(t, 10), H);
    k.position.x = (-W / 2) * M;
    g.add(k);
    return g;
  }
  const shape = s.shape?.(W, o.height);
  if (shape) infill(g, o.flipHinge ? shape.map(([x, z]): XY => [-x, z]) : shape, W, H, t, faceA, faceB);
  const body = new THREE.Group();
  body.scale.set(o.flipHinge ? -1 : 1, 1, o.flipSide ? -1 : 1);
  g.add(body);
  for (const l of s.leaves(W, o.height, t)) {
    const [px, py, pz] = l.at ?? [0, 0, 0], pivot = new THREE.Group();
    pivot.position.set((px + (l.dx ?? 0) * open) * M, (pz + (l.dz ?? 0) * open) * M, py * M);
    pivot.rotation.set(((l.tip ?? 0) * open * Math.PI) / 180, ((l.turn ?? 0) * open * Math.PI) / 180, 0);
    body.add(pivot);
    const kind = (c: string) => mat(c === 'c' ? color : c, c === GLASS ? 'vidro' : 'liso');
    for (const p of l.parts ?? []) {
      const h = Math.min(p.h, H - p.z);
      if (h <= 0.2) continue;
      const k = part(pivot, GEO[p.s], kind(p.c), p.x - px, p.z - pz, p.y - py, p.w, h, p.d);
      k.rotation.set(((p.tilt ?? 0) * Math.PI) / 180, (-(p.r ?? 0) * Math.PI) / 180, 0, 'YXZ');
    }
    for (const p of l.plates ?? []) {
      const cut = (q: XY[]) => q.map(([x, z]): XY => [x - px, Math.min(z, H) - pz]);
      const low = p.hole && Math.max(...p.hole.map((q) => q[1])) > H;
      const m = plate(cut(p.pts), p.hole && !low ? [cut(p.hole)] : [], p.y - py, p.d, kind(p.c));
      // Com a parede cortada, o aro sem o miolo viraria uma chapa fechada.
      if (!low) pivot.add(m);
    }
  }
  return g;
}

export function buildOpening(o: Opening, w: Pick<Wall, 'thickness'>, top: number, faceA: string, faceB: string) {
  const s = styleOf(o);
  if (s) return buildStyled(o, s, w.thickness, top, faceA, faceB);
  const g = new THREE.Group();
  const W = o.width, H = Math.min(o.height, top - o.sill), t = w.thickness, f = 5;
  const frame = mat(TRIM, 'moldura');
  const box = (x: number, y: number, z: number, a: number, h: number, d: number, m: THREE.Material = frame) => h > 0 && part(g, BOX, m, x, y, z, a, h, d);
  if (H <= 0) return g;
  if ((o.kind === 'arco' || o.kind === 'redonda') && o.sill + o.height <= top) {
    // Preenche os cantos do vão retangular para sobrar só a curva.
    const s = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(W / 2, H), new THREE.Vector2(-W / 2, H)].map((p) => p.multiplyScalar(M)));
    const hole = new THREE.Path(), r = Math.min(W / 2, H) * M;
    if (o.kind === 'redonda') hole.absellipse(0, (H / 2) * M, (W / 2 - 0.5) * M, (H / 2 - 0.5) * M, 0, Math.PI * 2, true, 0);
    else { hole.moveTo((-W / 2 + 0.2) * M, 0.002); hole.lineTo((-W / 2 + 0.2) * M, H * M - r); hole.absellipse(0, H * M - r, r - 0.002, r - 0.002, Math.PI, 0, true, 0); hole.lineTo((W / 2 - 0.2) * M, 0.002); hole.closePath(); }
    s.holes.push(hole);
    for (const [k, color] of [[1, faceA], [-1, faceB]] as const) {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: (t / 2) * M, bevelEnabled: false, curveSegments: 24 }), mat(color));
      if (k < 0) m.position.z = (-t / 2) * M;
      m.castShadow = m.receiveShadow = m.userData.own = true;
      g.add(m);
    }
    if (o.kind === 'redonda') { const k = part(g, CYL, mat(GLASS, 'vidro'), 0, H / 2 - 0.5, 0, W, 1, H); k.rotation.x = Math.PI / 2; }
    return g;
  }
  if (o.kind !== 'vao' && o.kind !== 'arco') {
    // Batentes e vergas usam a folha única de molduras.
    for (const x of [-1, 1]) part(g, JAMB, frame, x * (W / 2 - f / 2), 0, 0, f, H, t + 3);
    if (o.sill + o.height <= top) part(g, HEAD, frame, 0, H - f, 0, W, f, t + 3);
  }
  const side = o.flipSide ? 1 : -1, wide = o.open ?? 0.8, wood = mat(o.color ?? '#b58a63');
  const door = (hinge: number, width: number) => {
    // A folha gira em torno do batente, conforme a abertura escolhida.
    const p = new THREE.Group();
    const s = Math.sign(-hinge) || 1;
    const leaf = new THREE.Group();
    part(leaf, BOX, wood, (s * width) / 2, 0, 0, width, H - f, 4);
    if (H > 105) for (const k of [-1, 1]) part(leaf, BOX, mat('#8d9499'), s * (width - 8), 98, k * 4, 12, 2.5, 3);
    p.add(leaf);
    p.position.set(hinge * M, 0, side * (t / 2) * M);
    p.rotation.y = -s * side * wide * (Math.PI / 2);
    g.add(p);
  };
  const h = o.flipHinge ? 1 : -1;
  if (o.kind === 'porta') door(h * (W / 2 - f), W - 2 * f);
  if (o.kind === 'portaDupla') { door(W / 2 - f, W / 2 - f); door(-W / 2 + f, W / 2 - f); }
  if (o.kind === 'garagem') { const up = (o.open ?? 0) * (H - f), n = 5; for (let k = 0; k < n; k++) { const y = up + (k * (H - f)) / n; if (y + (H - f) / n <= H + 1) box(0, y, 0, W - 2 * f, (H - f) / n - 1.5, 4, mat(o.color ?? '#cfd3d4')); } }
  if (o.kind === 'celeiro') { box(-h * wide * W * -1, 0, side * (t / 2 + 4), W + 6, H, 4, wood); box((h * W) / 2, H + 2, side * (t / 2 + 4), W * 2 + 10, 4, 2, mat('#33383d')); }
  if (o.kind === 'sanfonada') { const n = 8, pw = ((W - 2 * f) * (1 - wide * 0.8)) / n; for (let k = 0; k < n; k++) { const l = box(h * (W / 2 - f - pw * (k + 0.5)), 0, 0, (W - 2 * f) / n, H - f, 1.6, mat(o.color ?? '#e6e3dc')); if (l) l.rotation.y = (k % 2 ? 1 : -1) * Math.acos(Math.min(1, pw / ((W - 2 * f) / n))); } }
  if (['correr', 'janela', 'basculante', 'fixa', 'veneziana'].includes(o.kind)) {
    const n = o.kind === 'basculante' || o.kind === 'fixa' ? 1 : 2, pw = (W - 2 * f) / n, rim = mat(o.color ?? TRIM, 'moldura');
    // O basculante gira pela borda de cima; as outras folhas correm.
    const tilt = o.kind === 'basculante' ? new THREE.Group() : null;
    if (tilt) { tilt.position.y = (H - f) * M; tilt.rotation.x = side * openness(o) * 0.8; g.add(tilt); }
    const box = (x: number, y: number, z: number, a: number, h: number, d: number, m: THREE.Material, geo: THREE.BufferGeometry = BOX) => h > 0 && part(tilt ?? g, geo, m, x, tilt ? y - H + f : y, z, a, h, d);
    for (let k = 0; k < n; k++) {
      const slide = ['correr', 'janela', 'veneziana'].includes(o.kind) && k === 0 ? pw * openness(o) : 0;
      const x = -W / 2 + f + pw * (k + 0.5) + slide, z = n > 1 ? (k ? 2 : -2) : 0;
      if (o.kind === 'veneziana') for (let q = 0; q < Math.floor((H - 2 * f) / 7); q++) { const l = box(x, f + 1 + q * 7, z, pw - 6, 1.2, 5, rim); if (l) l.rotation.x = 0.6; }
      else box(x, f, z, pw, H - 2 * f, 1, mat(GLASS, 'vidro'));
      for (const s of [-1, 1]) box(x + s * (pw / 2 - 1.5), f, z, 3, H - 2 * f, 3, rim, RAIL_V);
      box(x, f, z, pw, 3, 3, rim, RAIL_H);
    }
    if (o.sill > 20) part(g, HEAD, frame, 0, -3, 0, W + 6, 3, t + 8);
  }
  return g;
}

/** Abertura que a cena consegue abrir e fechar sem refazer a parede. */
function liveOpening(o: Opening, w: Pick<Wall, 'thickness'>, top: number, faceA: string, faceB: string) {
  const g = new THREE.Group();
  g.userData.opening = o.id;
  g.userData.set = (v: number) => { for (const k of [...g.children]) drop(k); g.userData.now = v; g.add(buildOpening({ ...o, open: v }, w, top, faceA, faceB)); };
  g.userData.set(openness(o));
  return g;
}

/** Parede inteira de cobogó, com os vãos das portas e janelas. */
function buildCobogo(floor: Floor, w: Wall, L: number, cut: number, into: THREE.Group, own: boolean, rooms: Rooms) {
  const g = new THREE.Group(), d = unit(w.a, w.b), n = { x: -d.y, y: d.x }, ha = w.height ?? floor.height, hb = w.heightB ?? ha, thick = Math.min(w.thickness, 10), color = w.cobogo!.color ?? COBOGO_COLORS[0];
  const ops = floor.openings.filter((o) => o.wallId === w.id), list = [...new Set([0, L, ...ops.flatMap((o) => [Math.max(0, o.t * L - o.width / 2), Math.min(L, o.t * L + o.width / 2)])])].sort((a, b) => a - b);
  const top = (u: number) => ha + (hb - ha) * (u / L);
  for (let i = 1; i < list.length; i++) {
    const u0 = list[i - 1], u1 = list[i], mid = (u0 + u1) / 2, full = Math.min(top(u0), top(u1));
    if (u1 - u0 < 2) continue;
    let solid: [number, number][] = [[0, full]];
    for (const o of ops) if (Math.abs(mid - o.t * L) < o.width / 2) solid = solid.flatMap(([a, b]) => [[a, Math.min(b, o.sill)], [Math.max(a, o.sill + o.height), b]] as [number, number][]).filter(([a, b]) => b - a > 2);
    for (const [z0, z1] of solid) {
      if (z0 >= cut) continue;
      const k = cobogoPanel(w.cobogo!, u1 - u0, z1 - z0, thick, cut - z0);
      k.position.set(u0 * M, z0 * M, 0);
      g.add(k);
    }
    // Topo inclinado: um arremate liso fecha o triângulo acima da última fiada inteira.
    if (Math.abs(top(u0) - top(u1)) > 1 && full < cut) g.add(plate([[u0, full], [u1, full], ...(top(u1) > top(u0) ? [[u1, Math.min(cut, top(u1))]] : [[u0, Math.min(cut, top(u0))]]) as XY[]], [], 0, thick, mat(color)));
  }
  for (const o of ops) {
    if (o.sill >= cut) continue;
    const k = liveOpening(o, { thickness: thick + 2 }, Math.min(cut, top(o.t * L)), color, color);
    k.position.set(o.t * L * M, o.sill * M, 0);
    g.add(k);
  }
  g.position.set(w.a.x * M, 0, w.a.y * M);
  g.rotation.y = -Math.atan2(d.y, d.x);
  if (!own) { into.add(g); return; }
  const box = new THREE.Group(), c = lerp(w.a, w.b, 0.5), side = ([1, -1] as const).find((s) => !rooms.some((r) => inFace({ x: c.x + n.x * s * (w.thickness / 2 + 2), y: c.y + n.y * s * (w.thickness / 2 + 2) }, r.face)));
  box.add(g);
  box.userData.wall = w.id;
  if (side) box.userData.out = { n: { x: n.x * side, y: n.y * side }, c: { x: c.x * M, y: c.y * M } };
  into.add(box);
}

/**
 * Paredes do andar. Em "auto" cada parede fica num grupo próprio, para esconder as que tapam a vista;
 * nos outros modos todas viram poucas malhas.
 */
export function buildWalls(floor: Floor, rooms: Rooms, cut: number, mode: WallMode) {
  const g = new THREE.Group();
  const all = new Quads();
  for (const w of floor.walls) {
    const L = wallLen(w);
    if (L < 1 || w.hidden || w.state === 'demolir') continue;
    if (w.cobogo && mode !== 'raiox') { buildCobogo(floor, w, L, cut, g, mode === 'auto', rooms); continue; }
    const own = mode === 'auto', q = own ? new Quads() : all, box = own ? new THREE.Group() : g;
    const s = wallShape(w, floor.walls), d = unit(w.a, w.b), n = { x: -d.y, y: d.x }, half = w.thickness / 2;
    const ha = w.height ?? floor.height, hb = w.heightB ?? ha;
    const top = (u: number) => Math.min(cut, ha + (hb - ha) * Math.max(0, Math.min(1, u / L)));
    const high = Math.max(top(0), top(L)), skin = (c: string, t?: WallMaterial) => (mode === 'raiox' ? mat(c, 'raiox') : w.glass ? mat(GLASS, 'vidro') : t ? mat(c, `t:${t}`) : mat(c));
    const paper = (r?: Room) => (r?.wallImg && mode !== 'raiox' && !w.glass ? paperMat(r.wallImg, r.wallSize ?? 100) : null);
    const along = (p: Pt) => (p.x - w.a.x) * d.x + (p.y - w.a.y) * d.y;
    const ends = { 1: [along(s.aL), along(s.bL)], [-1]: [along(s.aR), along(s.bR)] } as Record<number, number[]>;
    const at = (u: number, side: 1 | -1, out = 0): Pt => {
      const [e0, e1] = ends[side];
      const k = u <= 0 ? e0 : u >= L ? e1 : Math.max(e0, Math.min(e1, u));
      return { x: w.a.x + d.x * k + n.x * (half + out) * side, y: w.a.y + d.y * k + n.y * (half + out) * side };
    };
    const ops = floor.openings.filter((o) => o.wallId === w.id).map((o) => ({ s0: o.t * L - o.width / 2, s1: o.t * L + o.width / 2, z0: o.sill, z1: o.sill + o.height }));
    const cuts = new Set([0, L]);
    for (const o of ops) { cuts.add(Math.max(0, o.s0)); cuts.add(Math.min(L, o.s1)); }
    for (const o of floor.walls) if (o !== w) for (const p of [o.a, o.b]) if (onBody(p, w)) cuts.add(onto(p, w.a, w.b).t * L);
    const list = [...cuts].sort((a, b) => a - b);
    const roomAt = (u: number, side: 1 | -1) => { const p = { x: w.a.x + d.x * u + n.x * (half + 2) * side, y: w.a.y + d.y * u + n.y * (half + 2) * side }; return rooms.find((r) => inFace(p, r.face))?.room; };
    const outer: Pt[] = [];
    for (let i = 1; i < list.length; i++) {
      const u0 = list[i - 1], u1 = list[i];
      if (u1 - u0 < 0.05) continue;
      const mid = (u0 + u1) / 2, t0 = top(u0), t1 = top(u1);
      let solid: [number, number][] = [[0, Infinity]];
      for (const o of ops) if (mid > o.s0 && mid < o.s1) solid = solid.flatMap(([a, b]) => [[a, Math.min(b, o.z0)], [Math.max(a, o.z1), b]] as [number, number][]).filter(([a, b]) => b - a > 0.1);
      solid = solid.filter(([a]) => a < high - 0.1);
      for (const side of [1, -1] as const) {
        const room = roomAt(mid, side), own = side === 1 ? w.colorA : w.colorB, a = at(u0, side), b = at(u1, side);
        if (!room && !outer.length) outer.push({ x: n.x * side, y: n.y * side });
        const wains = !own && room?.wainscot;
        const bands: [number, number, THREE.Material][] = wains ? [[0, wains.h, skin(wains.color)], [wains.h, Infinity, paper(room!) ?? skin(room!.wallColor, room!.wallTex)]] : [[0, Infinity, (own ? null : paper(room)) ?? skin(own ?? room?.wallColor ?? floor.exteriorColor, own ? undefined : room?.wallTex)]];
        for (const [z0, z1] of solid) {
          for (const [b0, b1, m] of bands) {
            const lo = Math.max(z0, b0), hi = Math.min(z1, b1), ta = Math.min(hi, t0), tb = Math.min(hi, t1);
            if (Math.max(ta, tb) > lo) q.quad(m, a, b, lo, Math.max(lo, ta), Math.max(lo, tb), u0, u1);
          }
          const strip = (z: number, h: number, color: string, band: 'rodape' | 'rodateto') => {
            const o0 = at(u0, side, 1.4), o1 = at(u1, side, 1.4), m = mat(color, 'moldura'), [v0, v1] = TRIM_BANDS[band].map((v, n) => (v + (n ? -0.004 : 0.004)) * TILE_CM);
            q.poly(m, [[o0.x, z, o0.y], [o1.x, z, o1.y], [o1.x, z + h, o1.y], [o0.x, z + h, o0.y]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
            for (const k of [z, z + h]) q.poly(m, [[a.x, k, a.y], [b.x, k, b.y], [o1.x, k, o1.y], [o0.x, k, o0.y]]);
          };
          if (mode !== 'raiox' && !w.glass && room?.baseboard && z0 === 0) strip(0, Math.min(room.baseboard.h, z1, high), room.baseboard.color, 'rodape');
          if (mode !== 'raiox' && !w.glass && room?.crown && z1 === Infinity && Math.min(t0, t1) >= floor.height) strip(floor.height - room.crown.h, room.crown.h, room.crown.color, 'rodateto');
        }
      }
      const a1 = at(u0, 1), b1 = at(u1, 1), a2 = at(u0, -1), b2 = at(u1, -1);
      const flat = (za: number, zb: number, c: string) => q.poly(w.glass ? mat(GLASS) : skin(c), [[a1.x, za, a1.y], [b1.x, zb, b1.y], [b2.x, zb, b2.y], [a2.x, za, a2.y]]);
      for (const [z0, z1] of solid) {
        if (z1 >= high) flat(t0, t1, CUT); else flat(Math.min(z1, t0), Math.min(z1, t1), TRIM);
        if (z0 > 0) flat(z0, z0, TRIM);
      }
    }
    // Pontas livres e laterais dos vãos.
    const ext = skin(floor.exteriorColor), cap = skin(CUT), T0 = top(0), T1 = top(L);
    q.quad(ext, s.aL, w.a, 0, T0); q.quad(ext, w.a, s.aR, 0, T0);
    q.quad(ext, s.bL, w.b, 0, T1); q.quad(ext, w.b, s.bR, 0, T1);
    q.poly(cap, [[s.aL.x, T0, s.aL.y], [w.a.x, T0, w.a.y], [s.aR.x, T0, s.aR.y]]);
    q.poly(cap, [[s.bL.x, T1, s.bL.y], [w.b.x, T1, w.b.y], [s.bR.x, T1, s.bR.y]]);
    for (const o of ops) for (const u of [o.s0, o.s1]) if (o.z0 < top(u)) q.quad(skin(TRIM), at(u, 1), at(u, -1), o.z0, Math.min(o.z1, top(u)));
    for (const o of floor.openings) {
      if (o.wallId !== w.id || o.sill >= top(o.t * L)) continue;
      const color = (side: 1 | -1) => (side === 1 ? w.colorA : w.colorB) ?? roomAt(o.t * L, side)?.wallColor ?? floor.exteriorColor;
      const k = liveOpening(o, w, top(o.t * L), color(1), color(-1));
      k.position.set((w.a.x + (w.b.x - w.a.x) * o.t) * M, o.sill * M, (w.a.y + (w.b.y - w.a.y) * o.t) * M);
      k.rotation.y = -Math.atan2(d.y, d.x);
      box.add(k);
    }
    if (own) {
      q.into(box);
      box.userData.wall = w.id;
      if (outer.length) box.userData.out = { n: outer[0], c: { x: ((w.a.x + w.b.x) / 2) * M, y: ((w.a.y + w.b.y) / 2) * M } };
      g.add(box);
    }
  }
  all.into(g);
  return g;
}

/* ---------- Pisos, forros e lajes ---------- */

const v2 = (l: Pt[]) => l.map((p) => new THREE.Vector2(p.x * M, p.y * M));
/** Encolhe a abertura até caber no cômodo; sem isso o recorte da laje sairia torto. */
function fitHole(f: Face, l: Pt[]): Pt[] | null {
  const c = { x: l.reduce((a, p) => a + p.x, 0) / l.length, y: l.reduce((a, p) => a + p.y, 0) / l.length };
  if (!inFace(c, f)) return null;
  for (let k = 1; k > 0.5; k -= 0.02) {
    const r = l.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));
    if (r.every((p) => inside(p, f.poly) && f.poly.every((a, i) => onto(p, a, f.poly[(i + 1) % f.poly.length]).d > 1))) return r;
  }
  return null;
}
const outline = ([out, ...inn]: Pt[][]) => { const s = new THREE.Shape(v2(out)); s.holes.push(...inn.map((l) => new THREE.Path(v2(l)))); return s; };
const close = (l: Pt[]) => [...l, l[0]].map((p): [number, number] => [p.x, p.y]);
/** O cômodo sem as aberturas, recortadas no tamanho exato mesmo quando encostam na parede ou passam para o cômodo ao lado. */
const toShape = (f: Face, holes: Pt[][] = []) => {
  const near = holes.filter((h) => areaOf(cross([[close(f.poly)]], [[close(h)]])) > 1);
  return near.length ? minus([[close(f.poly), ...f.holes.map(close)]], near.map((h) => [close(h)])).map((p) => outline(p.map(pts))) : [outline([f.poly, ...f.holes])];
};
/** `under` é a espessura abaixo do piso: a laje, ou a base quando a casa fica acima do terreno. */
export function buildFloors(rooms: Rooms, under: number, holes: Pt[][]) {
  const g = new THREE.Group();
  for (const { room, face } of rooms) {
    const shape = toShape(face, holes);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, floorMat(room.floor, room));
    m.position.y = 0.012 + (room.level ?? 0) * M;
    m.receiveShadow = true;
    m.userData = { own: true, ground: true, room: room.id };
    g.add(m);
    const depth = under + Math.max(0, room.level ?? 0);
    if (depth) {
      const slab = new THREE.ExtrudeGeometry(shape, { depth: depth * M, bevelEnabled: false });
      slab.rotateX(Math.PI / 2);
      const k = new THREE.Mesh(slab, mat('#e4e1d9'));
      k.position.y = (room.level ?? 0) * M;
      k.castShadow = k.receiveShadow = true;
      k.userData.own = true;
      g.add(k);
    }
  }
  return g;
}

/** Laje em cima de um andar coberto por outro. Onde o de cima não chega, ela é o piso da varanda. */
export function buildTopSlab(rooms: Rooms, h: number, holes: Pt[][], roofed: MultiPolygon) {
  const g = new THREE.Group();
  for (const { room, face } of rooms) {
    if (room.noCeiling) continue;
    // Embaixo de telhado não há laje: ela apareceria por fora, acima do beiral.
    const whole: MultiPolygon = [[close(face.poly), ...face.holes.map(close)]], under = areaOf(cross(whole, roofed)) > 1, rest = under ? minus(minus(whole, roofed), holes.map((l) => [close(l)])) : [];
    const shapes = under ? rest.map((p) => outline(p.map(pts))) : toShape(face, holes);
    if (!shapes.length) continue;
    // Um pouco mais baixa que a laje do andar de cima, para as duas não brigarem pelo mesmo plano.
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: (SLAB - 0.4) * M, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat('#d9d5ca'));
    m.position.y = (h + SLAB - 0.4) * M;
    m.castShadow = m.receiveShadow = m.userData.own = true;
    g.add(m);
  }
  return g;
}

/** Tetos do andar, com o forro de cada cômodo. `lit` acende as fitas e os pontos de luz. */
export function buildCeiling(rooms: Rooms, h: number, holes: Pt[][], lit: boolean) {
  const g = new THREE.Group();
  const flat = (shape: THREE.Shape | THREE.Shape[], y: number, m: THREE.Material) => { const k = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), m); k.position.y = y * M; k.castShadow = k.receiveShadow = k.userData.own = true; g.add(k); };
  const solid = (shape: THREE.Shape | THREE.Shape[], y: number, thick: number, m: THREE.Material) => { const k = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thick * M, bevelEnabled: false }).rotateX(Math.PI / 2), m); k.position.y = (y + thick) * M; k.receiveShadow = k.userData.own = true; g.add(k); };
  const ring = (out: Pt[], inn: Pt[]) => { const s = new THREE.Shape(v2(out)); s.holes.push(new THREE.Path(v2(inn))); return s; };
  for (const { room, face } of rooms) {
    if (room.noCeiling) continue;
    const s = room.soffit, base = mat(room.ceiling ?? '#fbfaf7'), body = mat(s?.color ?? room.ceiling ?? '#ffffff'), top = h - 0.5;
    if (s?.kind !== 'inclinado') flat(toShape(face, holes), top, base);
    if (!s) continue;
    const inn = face.inner, low = top - s.drop, led = mat(s.led ?? '#ffe2b0', lit ? 'luz' : 'liso');
    const strip = (l: Pt[], y: number) => l.forEach((p, i) => { const q = l[(i + 1) % l.length], L = Math.hypot(q.x - p.x, q.y - p.y); part(g, BOX, led, (p.x + q.x) / 2, y, (p.y + q.y) / 2, L, 2, 3).rotation.y = -Math.atan2(q.y - p.y, q.x - p.x); });
    let lamps = inn, y = top;
    if (s.kind === 'rebaixado') { solid(toShape({ ...face, poly: inn }, holes), low, 2, body); y = low; }
    if (s.kind === 'sanca') { const r = shrink(inn, s.band); if (r) { solid(ring(inn, r), low, 3, body); solid(ring(shrink(inn, Math.max(2, s.band - 3)) ?? inn, r), low, s.drop * 0.55, body); if (s.led) strip(shrink(inn, Math.max(4, s.band - 8)) ?? r, low + s.drop * 0.5); lamps = r; } }
    if (s.kind === 'invertida') { const r = shrink(inn, s.band); if (r) { solid(new THREE.Shape(v2(r)), low, Math.max(3, s.drop * 0.5), body); if (s.led) strip(shrink(inn, s.band + 5) ?? r, low + s.drop * 0.5 + 1); lamps = r; y = low; } }
    if (s.kind === 'vigas' || s.kind === 'inclinado') {
      const xs = inn.map((p) => p.x), ys = inn.map((p) => p.y), axis = (s.turn ?? 0) % 2 ? 'x' : 'y', v = axis === 'x' ? xs : ys, lo = Math.min(...v), span = Math.max(...v) - lo || 1;
      if (s.kind === 'vigas') {
        const n = Math.max(1, Math.round(span / Math.max(30, s.band)) - 1);
        for (let i = 1; i <= n; i++) { const c = lo + (span * i) / (n + 1); for (const [a, b] of spans(face, axis, c)) part(g, BOX, body, axis === 'x' ? c : (a + b) / 2, low, axis === 'x' ? (a + b) / 2 : c, axis === 'x' ? 12 : b - a, s.drop, axis === 'x' ? b - a : 12); }
      } else {
        // Desce de um lado ao outro; as laterais acompanham para não sobrar fresta.
        const back = (s.turn ?? 0) >= 2, z = (p: Pt) => { const k = (p[axis] - lo) / span; return top - s.drop * Math.max(0, Math.min(1, back ? 1 - k : k)); };
        const geo = new THREE.ShapeGeometry(toShape({ ...face, poly: inn })).rotateX(Math.PI / 2), p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, z({ x: p.getX(i) / M, y: p.getZ(i) / M }) * M);
        geo.computeVertexNormals();
        const k = new THREE.Mesh(geo, body); k.userData.own = true; g.add(k);
      }
    }
    if (s.spots) for (const p of scatter(lamps, s.spots)) { part(g, CYL, mat('#e9e9e6'), p.x, y - 1, p.y, 11, 1.2, 11); part(g, CYL, mat('#fff1d6', lit ? 'luz' : 'liso'), p.x, y - 1.4, p.y, 8, 1, 8); }
  }
  return g;
}
/** Onde ficam as luzes do forro, para a cena acender de verdade. */
export function ceilingLights(rooms: Rooms, h: number) {
  return rooms.flatMap(({ room, face }) => {
    const s = room.soffit;
    if (!s || room.noCeiling || (!s.led && !s.spots)) return [];
    const l = scatter(face.inner, s.spots ? Math.min(3, s.spots) : 1);
    return l.map((p) => ({ x: p.x, y: p.y, z: h - s.drop - 12, color: s.spots ? '#ffe9c8' : s.led!, power: s.spots ? 4 : 5 }));
  });
}

/** Face do telhado com furos para as janelas. */
function cutFace(q: Quads, m: THREE.Material, f: P3[], uv: number[][], holes: number[][][]) {
  // `f` é o plano inteiro da face, que pode ser maior que o contorno `uv`.
  const s = new THREE.Shape(uv.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  const geo = new THREE.ShapeGeometry(s), p = geo.attributes.position, idx = geo.index!;
  // Volta do plano da face para o espaço: a origem é o primeiro ponto e o eixo u segue o primeiro lado.
  const a = f[0], b = f[1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), U = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], c = f.at(-1)!, w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], k = w[0] * U[0] + w[1] * U[1] + w[2] * U[2], V0 = [w[0] - U[0] * k, w[1] - U[1] * k, w[2] - U[2] * k], n = Math.hypot(...V0) || 1;
  const at = (i: number) => [0, 1, 2].map((e) => a[e] + U[e] * p.getX(i) + (V0[e] / n) * p.getY(i));
  for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; q.poly(m, t.map(at), t.map((j) => [p.getX(j), p.getY(j)])); }
  geo.dispose();
}

type Spot = { z: number; slope: number; up: Pt };
const DOME = new THREE.SphereGeometry(0.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1).translate(0, -0.5, 0);

/** Grupos de uma peça: `up` fica em pé e `on` deita na água. Nos dois, -z aponta para a cumeeira. */
function roofSpot(e: RoofExtra, at: Spot) {
  const g = new THREE.Group(), up = new THREE.Group(), lie = new THREE.Group(), on = new THREE.Group(), rot = (-(e.rot ?? 0) * Math.PI) / 180;
  g.position.set(e.x * M, at.z * M, e.y * M);
  g.rotation.y = Math.atan2(-at.up.x, -at.up.y);
  lie.rotation.x = Math.atan(at.slope);
  up.rotation.y = on.rotation.y = rot;
  lie.add(on); g.add(up, lie);
  return { g, up, on };
}

/** Moldura em volta da peça escolhida. */
export function roofHalo(e: RoofExtra, at: Spot, color: string) {
  const { g, on } = roofSpot(e, at), m = mat(color, 'luz'), W = e.w + 24, D = e.d + 24;
  for (const i of [-1, 1]) for (const k of [part(on, BOX, m, (i * W) / 2, 0, 0, 6, 6, D + 6), part(on, BOX, m, 0, 0, (i * D) / 2, W + 6, 6, 6)]) k.castShadow = false;
  return g;
}

/** Peça do telhado pronta, no lugar dela. */
export function roofPiece(e: RoofExtra, at: Spot, surface: P3[][], m: { wall: THREE.Material; slab: THREE.Material; soffit: THREE.Material }) {
  const { g: k, up, on } = roofSpot(e, at), frame = mat('#59646e'), glass = mat('#bcdbe6', 'vidro'), steel = mat('#c9d0d5');
  // Peças em pé descem um pouco para não sobrar vão embaixo delas.
  const down = (Math.max(e.w, e.d) * at.slope) / 2 + 12;
  k.userData.extra = e.id;
  const def = ROOF_EXTRAS[e.kind];
  if (isAccess(e)) {
    // Uma folha que a cena abre e fecha: a tampa do alçapão ou a porta da casinha.
    const leaf = new THREE.Group(), h = e.h, W = e.w, D = e.d, to = e.kind === 'alcapao' ? on : up, dark = mat('#2b2f33');
    if (e.kind === 'alcapao') {
      for (const i of [-1, 1]) { part(on, BOX, frame, (i * (W + 4)) / 2, -8, 0, 4, 8 + h * 0.6, D + 8); part(on, BOX, frame, 0, -8, (i * (D + 4)) / 2, W, 8 + h * 0.6, 4); part(on, GEO.tuboX, dark, i * W * 0.3, h * 0.5, -D / 2 - 3, 13, 7, 7); }
      leaf.position.set(0, h * 0.6 * M, (-D / 2) * M);
      part(leaf, BOX, steel, 0, 0, D / 2, W + 6, h * 0.4, D + 4); part(leaf, BOX, dark, 0, h * 0.4, D * 0.86, W * 0.26, 5, 4); part(leaf, BOX, dark, 0, -5, D * 0.86, W * 0.26, 5, 4);
    } else {
      const t = HOUSE.wall, door = HOUSE.door(W), wall = mat('#ece7dc'), H = h - 12, L = door.x - door.w / 2, R = door.x + door.w / 2, z = D / 2 - t / 2, dh = Math.min(door.h, H - 6), white = mat('#f7f6f2'), wx = (R + W / 2) / 2, ww = Math.max(20, W / 2 - R - 44), wz = 115, wh = Math.min(60, H - wz - 12);
      part(up, BOX, wall, 0, 0, -D / 2 + t / 2, W, H, t);
      for (const i of [-1, 1]) part(up, BOX, wall, (i * (W - t)) / 2, 0, 0, t, H, D - 2 * t);
      part(up, BOX, wall, (L - W / 2) / 2, 0, z, L + W / 2, H, t); part(up, BOX, wall, door.x, dh, z, door.w, H - dh, t);
      part(up, BOX, wall, wx, 0, z, W / 2 - R, wz, t); part(up, BOX, wall, wx, wz + wh, z, W / 2 - R, H - wz - wh, t);
      for (const i of [-1, 1]) { const x0 = i < 0 ? R : wx + ww / 2, x1 = i < 0 ? wx - ww / 2 : W / 2; part(up, BOX, wall, (x0 + x1) / 2, wz, z, x1 - x0, wh, t); part(up, BOX, white, door.x + i * (door.w / 2 - 2), 0, z, 4, dh, t + 4); part(up, BOX, white, wx + i * (ww / 2 - 2), wz, z, 4, wh, t + 4); }
      part(up, BOX, white, door.x, dh - 4, z, door.w, 4, t + 4); part(up, BOX, white, wx, wz, z, ww, 4, t + 4); part(up, BOX, white, wx, wz + wh - 4, z, ww, 4, t + 4); part(up, BOX, glass, wx, wz, z, ww, wh, 1.5);
      part(up, BOX, mat('#cfc9bd'), 0, H, 8, W + 30, 12, D + 40);
      leaf.position.set((L + 4) * M, 0, (z + 2) * M);
      const lw = door.w - 8; part(leaf, BOX, mat('#a97a50'), lw / 2, 1, 0, lw, dh - 5, 4); for (const i of [-1, 1]) part(leaf, BOX, steel, lw - 8, 96, i * 4, 12, 3, 3);
    }
    const set = (v: number) => { k.userData.now = v; if (e.kind === 'alcapao') leaf.rotation.x = -v * 1.75; else leaf.rotation.y = -v * 1.6; };
    k.userData.access = e.id; k.userData.set = set;
    set(e.open ? 1 : 0);
    to.add(leaf);
  } else if (def.build) {
    for (const p of def.build(e.w, e.d, e.h)) {
      // O que apoia na telha desce para não sobrar vão embaixo.
      const foot = !def.lies && p.z === 0 && !p.tilt ? down : 0;
      const n = part(def.lies ? on : up, leafy(p).geo ?? GEO[p.s], mat(p.c, p.c === GLASS ? 'vidro' : p.c === TIJOLO ? 't:tijolo' : 'liso'), p.x, p.z - foot, p.y, p.w, p.h + foot, p.d);
      n.rotation.set(((p.tilt ?? 0) * Math.PI) / 180, (-(p.r ?? 0) * Math.PI) / 180, 0, 'YXZ');
    }
  } else if (e.kind === 'claraboia' || e.kind === 'cupula' || e.kind === 'janela') {
    const curb = e.kind === 'janela' ? 8 : 12;
    for (const i of [-1, 1]) { part(on, BOX, frame, (i * (e.w + 6)) / 2, -8, 0, 6, 8 + curb, e.d + 12); part(on, BOX, frame, 0, -8, (i * (e.d + 6)) / 2, e.w, 8 + curb, 6); }
    if (e.kind === 'cupula') part(on, DOME, mat('#d9ecf3', 'vidro'), 0, curb - 2, 0, e.w + 4, e.h, e.d + 4);
    else part(on, BOX, glass, 0, curb - 5, 0, e.w, 1.5, e.d);
    // Claraboia grande leva travessas para o vidro não ficar em um pano só.
    if (e.kind === 'claraboia') for (const [L, x] of [[e.w, 1], [e.d, 0]]) { const n = Math.ceil(L / 130); for (let i = 1; i < n; i++) part(on, BOX, frame, x ? -L / 2 + (L * i) / n : 0, curb - 7, x ? 0 : -L / 2 + (L * i) / n, x ? 4 : e.w, 6, x ? e.d : 4); }
  } else if (e.kind === 'solar' || e.kind === 'aquecedor') {
    // Na laje, as placas ficam inclinadas sobre um suporte.
    const lean = at.slope < 0.01 ? 0.26 : 0, bed = new THREE.Group();
    bed.rotation.x = lean;
    bed.position.y = (Math.sin(lean) * e.d * M) / 2;
    on.add(bed);
    if (lean) for (const i of [-1, 1]) part(on, BOX, steel, i * (e.w / 2 - 15), 0, (-Math.cos(lean) * e.d) / 2 + 6, 5, Math.sin(lean) * e.d, 5);
    if (e.kind === 'solar') {
      const { cols, rows } = panelGrid(e), w = e.w / cols, d = e.d / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x = -e.w / 2 + w * (i + 0.5), z = -e.d / 2 + d * (j + 0.5);
        part(bed, BOX, steel, x, 8, z, w - 2, 3, d - 2); part(bed, BOX, mat('#16294a'), x, 10.6, z, w - 7, 0.8, d - 7);
        for (const l of [-1, 0, 1]) part(bed, BOX, mat('#5d7393'), x + (l * w) / 4, 11, z, 0.8, 0.6, d - 7);
        for (const l of [-1, 0, 1]) part(bed, BOX, mat('#5d7393'), x, 11, z + (l * d) / 4, w - 7, 0.6, 0.8);
      }
    } else {
      const R = Math.min(e.h, e.d * 0.3), n = Math.max(1, Math.round(e.w / 100)), w = e.w / n, D = e.d - R - 8;
      for (let i = 0; i < n; i++) { const x = -e.w / 2 + w * (i + 0.5), z = e.d / 2 - D / 2; part(bed, BOX, steel, x, 6, z, w - 4, 6, D); part(bed, BOX, mat('#1b2126'), x, 11, z, w - 12, 1.4, D - 8); for (let j = 1; j < 6; j++) part(bed, BOX, mat('#3c464e'), x - w / 2 + (w * j) / 6, 12, z, 1, 0.6, D - 10); }
      part(bed, GEO.tuboX, mat('#dfe4e6'), 0, 6, -e.d / 2 + R / 2, e.w, R, R);
      for (const i of [-1, 1]) part(bed, GEO.tuboX, frame, i * (e.w / 2 - 1), 6, -e.d / 2 + R / 2, 4, R + 2, R + 2);
    }
  } else if (e.kind === 'chamine') {
    part(up, BOX, mat('#b0694f', 't:tijolo'), 0, -down, 0, e.w, down + e.h, e.d);
    part(up, BOX, mat('#8d9499'), 0, e.h, 0, e.w + 12, 8, e.d + 12); part(up, CYL, frame, 0, e.h + 8, 0, 22, 22, 22);
  } else if (e.kind === 'exaustor') {
    part(up, CYL, steel, 0, -down, 0, e.w * 0.62, down + e.h * 0.4, e.w * 0.62);
    part(up, BALL, mat('#b4bdc3'), 0, e.h * 0.32, 0, e.w, e.h * 0.68, e.w);
    // Aletas da turbina.
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, r = e.w * 0.5; part(up, BOX, mat('#7f8a92'), Math.cos(a) * r, e.h * 0.44, Math.sin(a) * r, 1.4, e.h * 0.44, 6).rotation.set(0, -a, 0); }
    part(up, CYL, frame, 0, e.h * 0.95, 0, e.w * 0.3, 4, e.w * 0.3);
  } else if (e.kind === 'caixa') {
    // Base nivelada, porque a caixa cheia não pode ficar inclinada.
    part(up, BOX, mat('#b9b4a8'), 0, -down, 0, e.w * 0.96, down + down - 6, e.w * 0.96);
    const z = down - 6, blue = mat('#3f7fb5');
    part(up, GEO.taca, blue, 0, z, 0, e.w, e.h * 0.84, e.w); part(up, CYL, mat('#356f9f'), 0, z + e.h * 0.84, 0, e.w * 1.04, e.h * 0.05, e.w * 1.04); part(up, DOME, blue, 0, z + e.h * 0.89, 0, e.w * 0.98, e.h * 0.11, e.w * 0.98);
  } else if (e.kind === 'antena') {
    part(up, CYL, frame, 0, -down, 0, 6, down + e.h * 0.6, 6);
    const dish = new THREE.Group();
    dish.position.y = e.h * 0.62 * M; dish.rotation.x = 0.85;
    part(dish, GEO.taca, mat('#dfe3e4'), 0, 0, 0, e.w, e.w * 0.14, e.w); part(dish, CYL, mat('#f3f5f5'), 0, e.w * 0.14, 0, e.w * 0.94, 0.6, e.w * 0.94);
    part(dish, CYL, frame, 0, e.w * 0.1, 0, 2.5, e.w * 0.42, 2.5); part(dish, CYL, frame, 0, e.w * 0.5, 0, 9, 9, 9);
    up.add(dish);
  } else {
    // Lucarna: casinha que avança do telhado, com telhado próprio de duas águas.
    const rise = e.w * 0.32;
    // Anda até a cumeeira: a lucarna acaba onde encontra o telhado e nunca passa dele.
    let ridge = 0, reach = 10;
    for (let s = 10; s <= 1200; s += 10) { const z = roofAt(surface, e.x + at.up.x * s, e.y + at.up.y * s)?.z; if (z === undefined || z - at.z < ridge - 0.5) break; ridge = z - at.z; reach = s; if (ridge >= e.h + rise) break; }
    const h = Math.max(40, Math.min(e.h, ridge - rise)), back = reach, W = e.w / 2, over = 14, d = new Quads();
    const skin = (pts: number[][]) => d.poly(m.wall, pts);
    skin([[-W, -20, 0], [W, -20, 0], [W, h, 0], [0, h + rise, 0], [-W, h, 0]]);
    for (const i of [-1, 1]) skin([[i * W, -20, 0], [i * W, h, 0], [i * W, h, -back], [i * W, -20, -back]]);
    const kk = rise / W, ez = h - over * kk;
    for (const i of [-1, 1]) for (const dz of [0, -4]) d.poly(dz ? m.soffit : m.slab, [[i * (W + over), ez + dz, over], [0, h + rise + dz, over], [0, h + rise + dz, -back], [i * (W + over), ez + dz, -back]], [[0, 0], [0, e.w / 2], [back, e.w / 2], [back, 0]]);
    d.into(k);
    const ww = e.w * 0.62, wh = h * 0.68;
    part(k, BOX, mat('#f7f6f2'), 0, h * 0.2, 1, ww + 10, wh + 10, 5); part(k, BOX, mat('#5c7c8c'), 0, h * 0.2 + 5, 3, ww, wh, 3); part(k, BOX, mat('#f7f6f2'), 0, h * 0.2 + 5, 4, 4, wh, 4);
  }
  return k;
}

/** Poço de luz: liga a abertura do telhado à do teto, para a claraboia iluminar o cômodo. */
function shafts(floor: Floor, extras: { e: RoofExtra; at: Spot }[], q: Quads) {
  for (const { e, at } of extras) if (e.kind === 'casaEscada') for (const l of houseHoles(floor, e)) l.forEach((a, i) => q.quad(mat('#fbfaf7'), a, l[(i + 1) % l.length], -0.5, at.z));
  const list = extras.filter((k) => ROOF_EXTRAS[k.e.kind].hole), rooms = list.length ? roomFaces(floor) : [], white = mat('#fbfaf7');
  for (const { e, at } of list) {
    const top = footprint(e, at), plan = top.map((p) => ({ x: p[0], y: p[2] }));
    for (const { room, face } of rooms) {
      const hole = room.noCeiling ? null : fitHole(face, plan);
      if (!hole) continue;
      const low = room.soffit?.kind === 'rebaixado' ? -room.soffit.drop - 0.5 : -0.5;
      hole.forEach((a, i) => { const j = (i + 1) % 4, b = hole[j]; q.poly(white, [[a.x, low, a.y], [b.x, low, b.y], [top[j][0], top[j][1], top[j][2]], [top[i][0], top[i][1], top[i][2]]]); });
    }
  }
}

/** Telhado de um andar. Num andar de baixo, `roof` vem do último e `over` traz os andares de cima. `pieces` são as peças deste nível. */
export function buildRoof(floor: Floor, roof = floor.roof, over: Floor[] = [], pieces = roof?.extras ?? []) {
  const g = new THREE.Group();
  if (!roof) return g;
  const { top, gable, deco } = roofFaces(floor, roof, over), q = new Quads();
  const slab = mat(roof.color, roof.kind === 'plana' ? 'liso' : ROOF_TYPES[roof.kind].metal ? 't:zinco' : 't:telha'), soffit = mat('#e9e2d4');
  // As mesmas faces de `top`: o recorte das claraboias compara uma por uma.
  const surface = roof.kind === 'plana' ? top.filter((f) => f.every((p) => p[1] === 14)) : top;
  const extras = pieces.flatMap((e) => { const at = roofAt(surface, e.x, e.y); return at && fitsKind(roof, e.kind) ? [{ e, at }] : []; });
  // Na curva, o furo passa por mais de uma face: cada uma perde o seu pedaço.
  const bent = extras.filter((k) => ROOF_EXTRAS[k.e.kind].hole && k.at.face.curve && fitsRoof(surface, k.e)).map(({ e, at }) => footprint(e, at).map((p) => ({ x: p[0], y: p[2] })));
  for (const f of bent.length ? top.flatMap((f) => (f.curve ? punch(f, bent) : [f])) : top) {
    // A telha corre da cumeeira para o beiral: u ao longo do beiral, v pela inclinação.
    const whole = f.base ?? f, [a, b] = whole, L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = [(b[0] - a[0]) / L, (b[2] - a[2]) / L];
    const plane = (x: number, y: number, z: number) => { const dx = x - a[0], dz = z - a[2], along = dx * u[0] + dz * u[1]; return [along, Math.hypot(-dx * u[1] + dz * u[0], y - a[1])]; };
    const flat = (l: P3[]) => l.map((p) => plane(p[0], p[1], p[2])), uv = flat(f), level = roof.kind === 'plana' && f.every((p) => p[1] === a[1]);
    // Na laje, o furo atravessa a face de cima e a de baixo.
    const windows = extras.filter((k) => ROOF_EXTRAS[k.e.kind].hole && !k.at.face.curve && (level ? onFace(k.e, f) : k.at.face === f) && fitsRoof(surface, k.e));
    const holes = [...(f.holes ?? []).map(flat), ...windows.map(({ e, at }) => footprint(e, at).map((p) => plane(p[0], level ? a[1] : p[1], p[2]))), ...(level ? extras.filter((k) => k.e.kind === 'casaEscada' && onFace(k.e, f)).flatMap((k) => houseHoles(floor, k.e)).map((l) => l.map((p) => plane(p.x, a[1], p.y))) : [])];
    const cut = holes.length > 0 || !!f.base;
    if (cut) cutFace(q, slab, whole, uv, holes); else q.poly(slab, f, uv);
    if (roof.kind !== 'plana') { const down = (l: Face3) => l.map((p): P3 => [p[0], p[1] - 6, p[2]]); if (cut) cutFace(q, soffit, down(whole), uv, holes); else q.poly(soffit, down(f)); }
  }
  const wall = mat(floor.exteriorColor);
  // Um pouco abaixo da telha, para a parede não aparecer através dela.
  for (const f of gable) q.poly(wall, f.map((p) => [p[0], p[1] > 0 ? Math.max(0, p[1] - 4) : 0, p[2]]));
  for (const { f, m } of deco) q.poly(m === 'vidro' ? mat('#5c7c8c') : m === 'moldura' ? mat('#f7f6f2') : mat('#cfc9bd'), f);
  for (const { e, at } of extras) g.add(roofPiece(e, at, surface, { wall, slab, soffit }));
  shafts(floor, extras, q);
  if (roof.parapet && roof.kind !== 'embutido') {
    // Só as paredes entre o telhado e o lado de fora sobem acima dele.
    const { area, above } = roofArea(floor, over), upper = grow(above, 10);
    for (const w of floor.walls) {
      const L = wallLen(w), d = unit(w.a, w.b), m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, off = w.thickness / 2 + 3;
      if (L < 1 || w.hidden || w.state === 'demolir' || within(m, upper) || [1, -1].filter((s) => within({ x: m.x - d.y * off * s, y: m.y + d.x * off * s }, area)).length !== 1) continue;
      for (const [z, h, t, m2] of [[0, roof.parapet, w.thickness, wall], [roof.parapet, 4, w.thickness + 6, mat('#cfc9bd')]] as const) part(g, BOX, m2, m.x, z, m.y, L + t, h, t).rotation.y = -Math.atan2(d.y, d.x);
    }
  }
  q.into(g);
  g.position.y = floor.height * M;
  return g;
}

/* ---------- Área externa ---------- */

function buildArea(a: Area) {
  const g = new THREE.Group(), def = AREAS[a.kind] ?? AREAS.marca, color = a.color ?? def.color;
  if (a.kind === 'vao' || a.pts.length < 3) return g;
  if (a.kind === 'lote') {
    a.pts.forEach((p, i) => { const r = a.pts[(i + 1) % a.pts.length], L = Math.hypot(r.x - p.x, r.y - p.y); const m = part(g, BOX, mat(color), (p.x + r.x) / 2, 0, (p.y + r.y) / 2, L, 2, 6); m.rotation.y = -Math.atan2(r.y - p.y, r.x - p.x); });
    return g;
  }
  if (a.dome && a.h > 5) {
    // Morro: malha fina que sobe da borda para o meio.
    const box = new THREE.Box2().setFromPoints(a.pts.map((p) => new THREE.Vector2(p.x, p.y))), s = box.getSize(new THREE.Vector2()), n = 36, pos: number[] = [], uv: number[] = [];
    const reach = Math.min(s.x, s.y) * 0.42, z = (x: number, y: number) => { const p = { x, y }; if (!inside(p, a.pts)) return -2; const e = Math.min(1, Math.min(...a.pts.map((q, i) => onto(p, q, a.pts[(i + 1) % a.pts.length]).d)) / reach); return a.h * e * e * (3 - 2 * e); };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = box.min.x + (s.x * i) / n, y = box.min.y + (s.y * j) / n; pos.push(x * M, z(x, y) * M, y * M); uv.push(x / TILE_CM, y / TILE_CM); }
    const idx: number[] = [], id = (i: number, j: number) => i * (n + 1) + j;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const k = new THREE.Mesh(geo, mat(color)); k.castShadow = k.receiveShadow = true; k.userData = { own: true, ground: true };
    g.add(k);
    return g;
  }
  const pool = a.kind === 'agua', h = Math.max(0.5, a.h), d = unit(a.pts[0], a.pts[1]);
  const run = a.pts.map((p) => (p.x - a.pts[0].x) * d.x + (p.y - a.pts[0].y) * d.y), lo = Math.min(...run), span = Math.max(...run) - lo || 1;
  const lift = (geo: THREE.BufferGeometry, base: number) => {
    // Inclinação: sobe `slope` cm ao longo do primeiro lado, sem mexer no que está no chão.
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > base) p.setY(i, p.getY(i) + (((p.getX(i) / M - a.pts[0].x) * d.x + (p.getZ(i) / M - a.pts[0].y) * d.y - lo) / span) * (a.slope ?? 0) * M);
    p.needsUpdate = true;
    geo.computeVertexNormals();
  };
  const shape = new THREE.Shape(v2(a.pts));
  const top = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2).translate(0, h * M, 0);
  if (a.slope) lift(top, -1);
  const surface = pool ? mat(color, 'agua') : a.kind === 'marca' ? mat(color, 'raiox') : def.floor && !a.color ? floorMat(def.floor) : mat(color);
  const m = new THREE.Mesh(top, surface);
  m.receiveShadow = true;
  m.userData = { own: true, ground: true };
  g.add(m);
  if (a.kind !== 'marca') {
    const body = new THREE.ExtrudeGeometry(shape, { depth: h * M, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, (h - 0.3) * M, 0);
    if (a.slope) lift(body, (h - 0.5) * M);
    const k = new THREE.Mesh(body, mat(pool ? '#d9d5cb' : color));
    k.castShadow = k.receiveShadow = k.userData.own = true;
    g.add(k);
    if (pool) a.pts.forEach((p, i) => { const r = a.pts[(i + 1) % a.pts.length], L = Math.hypot(r.x - p.x, r.y - p.y); const e = part(g, BOX, mat('#e6e3dc'), (p.x + r.x) / 2, 0, (p.y + r.y) / 2, L + 30, h + 3, 30); e.rotation.y = -Math.atan2(r.y - p.y, r.x - p.x); });
  }
  return g;
}

function buildLine(l: Line) {
  const g = new THREE.Group();
  if (l.kind === 'linha' || l.kind === 'tracejada' || l.kind === 'seta') return g;
  l.pts.slice(1).forEach((b, i) => {
    const a = l.pts[i], L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1) return;
    const s = new THREE.Group(), m = mat(l.color);
    if (l.kind === 'muro' || l.kind === 'cercaViva') part(s, BOX, m, 0, 0, 0, L + l.w * 0.98, l.h, l.w);
    else {
      const every = l.kind === 'cerca' ? 180 : 110, n = Math.max(1, Math.round(L / every));
      for (let k = 0; k <= n; k++) part(s, BOX, m, -L / 2 + (L / n) * k, 0, 0, l.w, l.h, l.w);
      if (l.kind === 'cerca') { for (const z of [0.25, 0.75]) part(s, BOX, m, 0, l.h * z, 0, L, 8, 3); const c = Math.max(1, Math.round(L / 16)); for (let k = 0; k < c; k++) part(s, BOX, m, -L / 2 + (L / c) * (k + 0.5), 4, 2.5, 9, l.h - 8, 2); }
      else { part(s, BOX, m, 0, l.h - 5, 0, L, 5, l.w + 1); part(s, BOX, mat(GLASS, 'vidro'), 0, 8, 0, L - l.w, l.h - 16, 1); }
    }
    s.position.set(((a.x + b.x) / 2) * M, 0, ((a.y + b.y) / 2) * M);
    s.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    g.add(s);
  });
  return g;
}
export function buildOutside(floor: Floor, tubes: Record<string, TubeHeights> = {}) {
  const g = new THREE.Group();
  for (const a of floor.areas ?? []) g.add(buildArea(a));
  for (const l of floor.lines ?? []) g.add(l.kind === 'canadense' ? buildEarthTube(l, tubes[l.id]) : buildLine(l));
  return g;
}

/* ---------- Sol ---------- */

/** Direção do sol e altura dele em radianos, para a latitude de São Paulo. O norte da planta vem em graus a partir do alto da tela. */
export function sunAt(s: Pick<Sun, 'hour' | 'month' | 'north'>, lat = -23.5) {
  const rad = Math.PI / 180, day = (s.month - 1) * 30.4 + 21, dec = 23.45 * rad * Math.sin(rad * (360 / 365) * (284 + day)), H = (s.hour - 12) * 15 * rad, f = lat * rad;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) + Math.PI + s.north * rad;
  return { alt, dir: new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)) };
}

export function drop(o: THREE.Object3D) {
  o.traverse((k) => { if (k.userData.own) (k as THREE.Mesh).geometry.dispose(); });
  o.removeFromParent();
}
