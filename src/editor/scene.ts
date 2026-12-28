import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Floor, Item, Opening, Project, Pt, Wall } from '../model/types';
import { inFace, onBody, project as onto, roomFaces, snapItemToWall, unit, wallLen, wallShape, type Face } from '../model/geometry';
import { itemDef, partsOf } from '../model/catalog';
import { floorCanvas, TILE_CM } from '../model/textures';
import type { FloorMaterial, Room } from '../model/types';

const M = 0.01;
const SLAB = 15;
const LOW = 110;
const EYE = 1.6;
type Rooms = { room: Room; face: Face }[];

const mats = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, kind: 'liso' | 'vidro' = 'liso') {
  const k = color + kind;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
    if (kind === 'vidro') Object.assign(m, { transparent: true, opacity: 0.32, roughness: 0.08, depthWrite: false });
    mats.set(k, m);
  }
  return m;
}
const floorMats = new Map<FloorMaterial, THREE.MeshStandardMaterial>();
function floorMat(id: FloorMaterial) {
  let m = floorMats.get(id);
  if (!m) {
    const map = new THREE.CanvasTexture(floorCanvas(id));
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.setScalar(1 / (TILE_CM * M));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, side: THREE.DoubleSide });
    floorMats.set(id, m);
  }
  return m;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 28);
const BALL = new THREE.SphereGeometry(0.5, 20, 14);
const GLASS = '#bcdbe6';

function part(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const k = new THREE.Mesh(geo, m);
  k.position.set(x * M, (y + h / 2) * M, z * M);
  k.scale.set(w * M, h * M, d * M);
  k.castShadow = k.receiveShadow = !(m as THREE.MeshStandardMaterial).transparent;
  g.add(k);
  return k;
}

function buildItem(i: Item) {
  const g = new THREE.Group();
  for (const p of partsOf(i)) {
    const c = p.c === 'c' ? i.color : p.c;
    part(g, p.s === 'caixa' ? BOX : p.s === 'cilindro' ? CYL : BALL, mat(c, c === GLASS && p.h > 40 ? 'vidro' : 'liso'), p.x, p.z, p.y, p.w, p.h, p.d);
  }
  g.userData.item = i.id;
  return g;
}
function placeItem(g: THREE.Object3D, i: Item) {
  g.position.set(i.x * M, i.elev * M, i.y * M);
  g.rotation.y = (-i.rot * Math.PI) / 180;
}

/** Junta faces por cor, para a casa inteira virar poucas malhas. */
class Quads {
  map = new Map<string, number[]>();
  quad(color: string, a: Pt, b: Pt, z0: number, z1: number) { this.poly(color, [[a.x, z0, a.y], [b.x, z0, b.y], [b.x, z1, b.y], [a.x, z1, a.y]]); }
  poly(color: string, p: number[][]) {
    let l = this.map.get(color);
    if (!l) this.map.set(color, (l = []));
    for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) l.push(q[0] * M, q[1] * M, q[2] * M);
  }
  into(g: THREE.Group) {
    for (const [color, list] of this.map) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat(color));
      m.castShadow = m.receiveShadow = true;
      m.userData.own = true;
      g.add(m);
    }
  }
}

function buildOpening(o: Opening, w: Wall, top: number) {
  const g = new THREE.Group();
  const W = o.width, H = Math.min(o.height, top - o.sill), t = w.thickness, f = 5;
  const frame = mat('#f7f6f2');
  const box = (x: number, y: number, z: number, a: number, h: number, d: number, m: THREE.Material = frame) => h > 0 && part(g, BOX, m, x, y, z, a, h, d);
  if (H <= 0) return g;
  if (o.kind !== 'vao') {
    box(-W / 2 + f / 2, 0, 0, f, H, t + 3); box(W / 2 - f / 2, 0, 0, f, H, t + 3);
    if (o.sill + o.height <= top) box(0, H - f, 0, W, f, t + 3);
  }
  const side = o.flipSide ? 1 : -1;
  const door = (hinge: number, width: number) => {
    // Folha entreaberta, girando em torno do batente.
    const p = new THREE.Group();
    const s = Math.sign(-hinge) || 1;
    const leaf = new THREE.Group();
    const wood = mat('#b58a63');
    part(leaf, BOX, wood, (s * width) / 2, 0, 0, width, H - f, 4);
    if (H > 105) for (const k of [-1, 1]) part(leaf, BOX, mat('#8d9499'), s * (width - 8), 98, k * 4, 12, 2.5, 3);
    p.add(leaf);
    p.position.set(hinge * M, 0, side * (t / 2) * M);
    p.rotation.y = -s * side * 1.25;
    g.add(p);
  };
  const h = o.flipHinge ? 1 : -1;
  if (o.kind === 'porta') door(h * (W / 2 - f), W - 2 * f);
  if (o.kind === 'portaDupla') { door(W / 2 - f, W / 2 - f); door(-W / 2 + f, W / 2 - f); }
  if (o.kind === 'garagem') for (let k = 0; k < 5; k++) box(0, (k * (H - f)) / 5, 0, W - 2 * f, (H - f) / 5 - 1.5, 4, mat('#cfd3d4'));
  if (o.kind === 'correr' || o.kind === 'janela' || o.kind === 'basculante') {
    const n = o.kind === 'basculante' ? 1 : 2, pw = (W - 2 * f) / n;
    for (let k = 0; k < n; k++) {
      const x = -W / 2 + f + pw * (k + 0.5), z = n > 1 ? (k ? 2 : -2) : 0;
      box(x, f, z, pw, H - 2 * f, 1, mat(GLASS, 'vidro'));
      box(x - pw / 2 + 1.5, f, z, 3, H - 2 * f, 3); box(x + pw / 2 - 1.5, f, z, 3, H - 2 * f, 3);
      box(x, f, z, pw, 3, 3);
    }
    if (o.kind !== 'correr') box(0, -3, 0, W + 6, 3, t + 8);
  }
  return g;
}

function buildWalls(floor: Floor, rooms: Rooms, top: number) {
  const g = new THREE.Group();
  const q = new Quads();
  for (const w of floor.walls) {
    const L = wallLen(w);
    if (L < 1) continue;
    const s = wallShape(w, floor.walls), d = unit(w.a, w.b), n = { x: -d.y, y: d.x }, half = w.thickness / 2;
    const along = (p: Pt) => (p.x - w.a.x) * d.x + (p.y - w.a.y) * d.y;
    const ends = { 1: [along(s.aL), along(s.bL)], [-1]: [along(s.aR), along(s.bR)] } as Record<number, number[]>;
    const at = (u: number, side: 1 | -1): Pt => {
      const [e0, e1] = ends[side];
      const k = u <= 0 ? e0 : u >= L ? e1 : Math.max(e0, Math.min(e1, u));
      return { x: w.a.x + d.x * k + n.x * half * side, y: w.a.y + d.y * k + n.y * half * side };
    };
    const ops = floor.openings.filter((o) => o.wallId === w.id).map((o) => ({ s0: o.t * L - o.width / 2, s1: o.t * L + o.width / 2, z0: o.sill, z1: o.sill + o.height }));
    const cuts = new Set([0, L]);
    for (const o of ops) { cuts.add(Math.max(0, o.s0)); cuts.add(Math.min(L, o.s1)); }
    for (const o of floor.walls) if (o !== w) for (const p of [o.a, o.b]) if (onBody(p, w)) cuts.add(onto(p, w.a, w.b).t * L);
    const list = [...cuts].sort((a, b) => a - b);
    for (let i = 1; i < list.length; i++) {
      const u0 = list[i - 1], u1 = list[i];
      if (u1 - u0 < 0.05) continue;
      const mid = (u0 + u1) / 2;
      const color = (side: 1 | -1) => {
        const p = { x: w.a.x + d.x * mid + n.x * (half + 2) * side, y: w.a.y + d.y * mid + n.y * (half + 2) * side };
        return rooms.find((r) => inFace(p, r.face))?.room.wallColor ?? floor.exteriorColor;
      };
      const cL = color(1), cR = color(-1);
      let solid: [number, number][] = [[0, top]];
      for (const o of ops) if (mid > o.s0 && mid < o.s1) solid = solid.flatMap(([a, b]) => [[a, Math.min(b, o.z0)], [Math.max(a, o.z1), b]] as [number, number][]).filter(([a, b]) => b - a > 0.1);
      const a1 = at(u0, 1), b1 = at(u1, 1), a2 = at(u0, -1), b2 = at(u1, -1);
      for (const [z0, z1] of solid) {
        q.quad(cL, a1, b1, z0, z1);
        q.quad(cR, a2, b2, z0, z1);
        const flat = (z: number, c: string) => q.poly(c, [[a1.x, z, a1.y], [b1.x, z, b1.y], [b2.x, z, b2.y], [a2.x, z, a2.y]]);
        flat(z1, z1 === top ? '#59646e' : '#f7f6f2');
        if (z0 > 0) flat(z0, '#f7f6f2');
      }
    }
    // Pontas livres e laterais dos vãos.
    q.quad(floor.exteriorColor, s.aL, w.a, 0, top); q.quad(floor.exteriorColor, w.a, s.aR, 0, top);
    q.quad(floor.exteriorColor, s.bL, w.b, 0, top); q.quad(floor.exteriorColor, w.b, s.bR, 0, top);
    q.poly('#59646e', [[s.aL.x, top, s.aL.y], [w.a.x, top, w.a.y], [s.aR.x, top, s.aR.y]]);
    q.poly('#59646e', [[s.bL.x, top, s.bL.y], [w.b.x, top, w.b.y], [s.bR.x, top, s.bR.y]]);
    for (const o of ops) for (const u of [o.s0, o.s1]) if (o.z0 < top) q.quad('#f7f6f2', at(u, 1), at(u, -1), o.z0, Math.min(o.z1, top));
  }
  q.into(g);
  for (const o of floor.openings) {
    const w = floor.walls.find((k) => k.id === o.wallId);
    if (!w || o.sill >= top) continue;
    const k = buildOpening(o, w, top), d = unit(w.a, w.b);
    k.position.set((w.a.x + (w.b.x - w.a.x) * o.t) * M, o.sill * M, (w.a.y + (w.b.y - w.a.y) * o.t) * M);
    k.rotation.y = -Math.atan2(d.y, d.x);
    g.add(k);
  }
  return g;
}

const toShape = (f: Face) => {
  const v = (l: Pt[]) => l.map((p) => new THREE.Vector2(p.x * M, p.y * M));
  const s = new THREE.Shape(v(f.poly));
  s.holes.push(...f.holes.map((h) => new THREE.Path(v(h))));
  return s;
};

function buildFloors(rooms: Rooms, upper: boolean) {
  const g = new THREE.Group();
  for (const { room, face } of rooms) {
    const geo = new THREE.ShapeGeometry(toShape(face));
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, floorMat(room.floor));
    m.position.y = 0.012;
    m.receiveShadow = true;
    m.userData = { own: true, ground: true };
    g.add(m);
    if (upper) {
      const slab = new THREE.ExtrudeGeometry(toShape(face), { depth: SLAB * M, bevelEnabled: false });
      slab.rotateX(Math.PI / 2);
      const k = new THREE.Mesh(slab, mat('#e4e1d9'));
      k.castShadow = k.receiveShadow = true;
      k.userData.own = true;
      g.add(k);
    }
  }
  return g;
}

/** Laje em cima de um andar coberto por outro. Onde o de cima não chega, ela é o piso da varanda. */
function buildRoofSlab(rooms: Rooms, h: number) {
  const g = new THREE.Group();
  for (const { face } of rooms) {
    // Um pouco mais baixa que a laje do andar de cima, para as duas não brigarem pelo mesmo plano.
    const geo = new THREE.ExtrudeGeometry(toShape(face), { depth: (SLAB - 0.4) * M, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat('#d9d5ca'));
    m.position.y = (h + SLAB - 0.4) * M;
    m.castShadow = m.receiveShadow = true;
    m.userData.own = true;
    g.add(m);
  }
  return g;
}

function buildCeiling(rooms: Rooms, h: number) {
  const g = new THREE.Group();
  for (const { face } of rooms) {
    const geo = new THREE.ShapeGeometry(toShape(face));
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat('#fbfaf7'));
    m.position.y = h * M - 0.005;
    m.userData.own = true;
    g.add(m);
  }
  return g;
}

function drop(o: THREE.Object3D) {
  o.traverse((k) => { if (k.userData.own) (k as THREE.Mesh).geometry.dispose(); });
  o.removeFromParent();
}

interface Level { floor: Floor; y: number; key: string; root: THREE.Group; walls: THREE.Group; ceiling: THREE.Group; items: Map<string, { g: THREE.Group; i: Item }>; }

export interface SceneEvents { onSelect(id: string | null): void; onMove(id: string, to: { x: number; y: number; rot?: number }): void; onMoveStart(): void; onMoveEnd(): void; onCenter(p: Pt): void }

export class HouseScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  private orbit: OrbitControls;
  private sun = new THREE.DirectionalLight('#fff3df', 2.4);
  private levels: Level[] = [];
  private active = '';
  private selected: string | null = null;
  private outline = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#1f4fbf'));
  private frame = 0;
  private walking = false;
  private yaw = 0;
  private pitch = 0;
  private target: THREE.Vector3 | null = null;
  private keys = new Set<string>();
  private last = 0;
  private ray = new THREE.Raycaster();
  private saved: { p: THREE.Vector3; t: THREE.Vector3 } | null = null;
  private down: { x: number; y: number; id: number; drag: Item | null; off: Pt; moved: boolean } | null = null;
  private fingers = 0;
  private off: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private ev: SceneEvents) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.background = new THREE.Color('#dfeaf1');
    this.scene.fog = new THREE.Fog('#dfeaf1', 60, 190);
    this.scene.add(new THREE.HemisphereLight('#f3f8ff', '#b9b3a3', 1.9), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(200, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9bd94', roughness: 1 }));
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    ground.userData.ground = true;
    this.scene.add(ground, this.outline);
    this.outline.visible = false;
    this.orbit = new OrbitControls(this.camera, canvas);
    Object.assign(this.orbit, { enableDamping: false, maxPolarAngle: Math.PI / 2 - 0.03, minDistance: 1.5, maxDistance: 90 });
    this.orbit.addEventListener('change', () => { this.ev.onCenter({ x: this.orbit.target.x / M, y: this.orbit.target.z / M }); this.draw(); });
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Window, k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as EventListener, o);
      this.off.push(() => t.removeEventListener(k, f as EventListener, o));
    };
    // Na fase de captura, para decidir antes do OrbitControls se o gesto é de arrastar móvel.
    on(canvas, 'pointerdown', this.press, { capture: true });
    on(canvas, 'pointermove', this.slide);
    on(canvas, 'pointerup', this.release);
    on(canvas, 'pointercancel', this.release);
    on(window, 'keydown', (e) => {
      if (!this.walking || (e.target as HTMLElement).closest?.('input,select,textarea')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); this.target = null; e.preventDefault(); this.draw(); }
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.key.toLowerCase()); });
    on(window, 'blur', () => { this.keys.clear(); });
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas.parentElement!);
    this.off.push(() => ro.disconnect());
    this.resize();
  }

  private resize() {
    const p = this.canvas.parentElement!;
    if (!p.clientWidth || !p.clientHeight) return;
    this.renderer.setSize(p.clientWidth, p.clientHeight, false);
    this.camera.aspect = p.clientWidth / p.clientHeight;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  /** Atualiza só o que mudou no projeto. */
  update(project: Project, floorId: string, selected: string | null, low: boolean) {
    const first = !this.levels.length;
    const switched = this.active !== floorId;
    this.active = floorId;
    const top = project.floors.findIndex((f) => f.id === floorId);
    const shown = project.floors.slice(0, top + 1);
    for (const l of this.levels.filter((k) => !shown.some((f) => f.id === k.floor.id))) drop(l.root);
    let y = 0;
    let shadows = false;
    this.levels = shown.map((floor, n) => {
      const old = this.levels.find((l) => l.floor.id === floor.id);
      const cut = low && floor.id === floorId && !this.walking ? Math.min(LOW, floor.height) : floor.height;
      const covered = n < top;
      const key = `${cut}|${n}|${covered}`;
      const l: Level = old ?? { floor, y, key: '', root: new THREE.Group(), walls: new THREE.Group(), ceiling: new THREE.Group(), items: new Map() };
      if (!old) this.scene.add(l.root);
      const p = l.floor;
      if (!old || l.key !== key || p.walls !== floor.walls || p.openings !== floor.openings || p.rooms !== floor.rooms || p.exteriorColor !== floor.exteriorColor || p.height !== floor.height) {
        drop(l.walls); drop(l.ceiling);
        const rooms = roomFaces(floor);
        l.walls = buildWalls(floor, rooms, cut);
        l.walls.add(buildFloors(rooms, n > 0));
        if (covered) l.walls.add(buildRoofSlab(rooms, floor.height));
        l.ceiling = buildCeiling(rooms, floor.height);
        l.root.add(l.walls, l.ceiling);
        shadows = true;
      }
      l.ceiling.visible = this.walking && n === top;
      const alive = new Set(floor.items.map((i) => i.id));
      for (const [id, k] of l.items) if (!alive.has(id)) { k.g.removeFromParent(); l.items.delete(id); shadows = true; }
      for (const i of floor.items) {
        const k = l.items.get(i.id);
        if (k?.i === i) continue;
        shadows = true;
        const sameShape = k && k.i.w === i.w && k.i.d === i.d && k.i.h === i.h && k.i.color === i.color && k.i.type === i.type;
        const g = sameShape ? k.g : buildItem(i);
        if (!sameShape) { k?.g.removeFromParent(); l.root.add(g); }
        placeItem(g, i);
        l.items.set(i.id, { g, i });
      }
      l.root.position.y = y * M;
      Object.assign(l, { floor, y, key });
      y += floor.height + SLAB;
      return l;
    });
    this.selected = selected;
    if (first) this.home();
    else if (switched && !this.walking) { const dy = this.level.y * M - this.orbit.target.y + 0.8; this.orbit.target.y += dy; this.camera.position.y += dy; this.orbit.update(); }
    if (shadows) this.aimSun();
    this.mark();
    this.draw();
  }

  private get level() { return this.levels.at(-1)!; }

  private bounds() {
    const b = new THREE.Box3();
    for (const l of this.levels) for (const w of l.floor.walls) for (const p of [w.a, w.b]) b.expandByPoint(new THREE.Vector3(p.x * M, l.y * M, p.y * M)).expandByPoint(new THREE.Vector3(p.x * M, (l.y + l.floor.height) * M, p.y * M));
    if (b.isEmpty()) b.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(6, 2.7, 6));
    return b;
  }

  private aimSun() {
    const b = this.bounds(), c = b.getCenter(new THREE.Vector3()), r = Math.min(40, b.getSize(new THREE.Vector3()).length() / 2 + 3);
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).add(new THREE.Vector3(-0.55, 1.15, 0.7).normalize().multiplyScalar(r * 2.2));
    const s = this.sun.shadow.camera;
    Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 4.4 });
    s.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
  }

  home() {
    const b = this.bounds(), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    const fov = (this.camera.fov * Math.PI) / 360;
    const r = Math.max(size.x, size.z) * 0.62 + Math.max(0, size.y - 2.7) * 0.6 + 0.5;
    const d = r / Math.tan(Math.min(fov, Math.atan(Math.tan(fov) * this.camera.aspect)));
    this.orbit.target.set(c.x, this.level.y * M * 0.6 + 0.6, c.z);
    this.camera.position.copy(this.orbit.target).add(new THREE.Vector3(0.42, 1.05, 0.85).normalize().multiplyScalar(d));
    this.orbit.update();
    this.draw();
  }

  private mark() {
    const k = this.selected && this.level?.items.get(this.selected);
    this.outline.visible = !!k && !this.walking;
    if (k) { k.g.updateWorldMatrix(true, true); this.outline.box.setFromObject(k.g).expandByScalar(0.03); }
  }

  walk(on: boolean) {
    if (on === this.walking) return;
    this.walking = on;
    this.orbit.enabled = !on;
    this.keys.clear();
    this.target = null;
    if (on) {
      this.saved = { p: this.camera.position.clone(), t: this.orbit.target.clone() };
      const rooms = roomFaces(this.level.floor).sort((a, b) => b.face.area - a.face.area);
      const f = rooms[0]?.face;
      const c = rooms[0]?.room ?? { x: this.orbit.target.x / M, y: this.orbit.target.z / M };
      let at: Pt = c;
      if (f) {
        // Começa perto de um canto do maior cômodo, olhando para o meio dele.
        const far = f.inner.reduce((a, b) => (Math.hypot(a.x - c.x, a.y - c.y) > Math.hypot(b.x - c.x, b.y - c.y) ? a : b));
        const p = { x: c.x + (far.x - c.x) * 0.72, y: c.y + (far.y - c.y) * 0.72 };
        if (inFace(p, f)) at = p;
      }
      this.camera.position.set(at.x * M, this.level.y * M + EYE, at.y * M);
      this.yaw = at === c ? 0 : Math.atan2(-(c.x - at.x), -(c.y - at.y));
      this.pitch = -0.12;
      this.camera.fov = 68;
    } else {
      this.camera.fov = 45;
      if (this.saved) { this.camera.position.copy(this.saved.p); this.orbit.target.copy(this.saved.t); }
      this.camera.rotation.order = 'XYZ';
      this.orbit.update();
    }
    this.camera.updateProjectionMatrix();
    this.levels.forEach((l) => { l.ceiling.visible = on && l === this.level; });
    this.mark();
    this.draw();
  }

  private cast(e: PointerEvent, objs: THREE.Object3D[]) {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray.intersectObjects(objs, true);
  }
  private onFloor(e: PointerEvent, h: number): Pt | null {
    this.cast(e, []);
    const p = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3());
    return p && { x: p.x / M, y: p.z / M };
  }
  private itemAt(e: PointerEvent): string | null {
    const hit = this.cast(e, [this.level.root])[0];
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) if (o.userData.item) return o.userData.item as string;
    return null;
  }

  private press = (e: PointerEvent) => {
    this.fingers++;
    if (this.fingers > 1) { if (this.down?.drag) { this.ev.onMoveEnd(); this.orbit.enabled = !this.walking; } this.down = null; return; }
    this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: null, off: { x: 0, y: 0 }, moved: false };
    if (this.walking) { this.canvas.setPointerCapture(e.pointerId); return; }
    const id = e.button === 0 ? this.itemAt(e) : null;
    if (id && (id === this.selected || e.pointerType === 'mouse')) {
      const i = this.level.items.get(id)!.i;
      const p = this.onFloor(e, (this.level.y + i.elev) * M);
      if (!p) return;
      Object.assign(this.down, { drag: i, off: { x: i.x - p.x, y: i.y - p.y } });
      this.orbit.enabled = false;
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  private slide = (e: PointerEvent) => {
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < (e.pointerType === 'mouse' ? 4 : 9)) return;
    if (!d.moved && d.drag) { this.ev.onSelect(d.drag.id); this.ev.onMoveStart(); }
    d.moved = true;
    if (this.walking) {
      const k = 0.0042;
      this.yaw += (e.clientX - d.x) * k;
      this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch + (e.clientY - d.y) * k));
      d.x = e.clientX; d.y = e.clientY;
      this.draw();
    } else if (d.drag) {
      const p = this.onFloor(e, (this.level.y + d.drag.elev) * M);
      if (!p) return;
      const to = { x: p.x + d.off.x, y: p.y + d.off.y };
      const s = itemDef(d.drag.type).wall ? snapItemToWall(to, d.drag.d, this.level.floor.walls) : null;
      this.ev.onMove(d.drag.id, s ? { x: s.x, y: s.y, rot: s.rot } : { x: Math.round(to.x), y: Math.round(to.y) });
    }
  };

  private release = (e: PointerEvent) => {
    this.fingers = Math.max(0, this.fingers - 1);
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    this.down = null;
    if (d.drag) { if (d.moved) this.ev.onMoveEnd(); this.orbit.enabled = !this.walking; }
    if (d.moved || e.type === 'pointercancel') return;
    if (!this.walking) { this.ev.onSelect(this.itemAt(e)); return; }
    const hit = this.cast(e, [this.level.root, ...this.scene.children.filter((o) => o.userData.ground)])[0];
    if (hit?.object.userData.ground) { this.target = hit.point.clone().setY(this.level.y * M + EYE); this.last = 0; this.draw(); }
  };

  private step(dt: number) {
    const k = this.keys, has = (a: string, b: string) => Number(k.has(a) || k.has(b));
    const f = has('w', 'arrowup') - has('s', 'arrowdown'), s = has('d', '') - has('a', '');
    this.yaw += (has('arrowleft', '') - has('arrowright', '')) * dt * 1.8;
    const c = this.camera.position;
    c.x += (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * dt * 2.4;
    c.z += (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * dt * 2.4;
    if (this.target) {
      const gap = this.target.clone().sub(c), l = gap.length();
      if (l < 0.02) this.target = null; else c.add(gap.multiplyScalar(Math.min(1, (dt * Math.max(1.2, l * 2.5)) / l)));
    }
    return k.size > 0 || !!this.target;
  }

  draw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame((t) => {
      this.frame = 0;
      let more = false;
      if (this.walking) {
        more = this.step(this.last ? Math.min(0.05, (t - this.last) / 1000) : 0.016);
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      }
      this.last = more ? t : 0;
      this.renderer.render(this.scene, this.camera);
      if (more) this.draw();
    });
  }

  photo(): Promise<Blob | null> {
    this.outline.visible = false;
    this.renderer.render(this.scene, this.camera);
    return new Promise((ok) => {
      this.canvas.toBlob((b) => { this.mark(); this.draw(); ok(b); }, 'image/png');
    });
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.off.forEach((f) => f());
    this.orbit.dispose();
    this.levels.forEach((l) => drop(l.root));
    this.renderer.dispose();
  }
}
