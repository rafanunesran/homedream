import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Cam, Floor, Item, Opening, Project, Pt, Sun } from '../model/types';
import { SUN } from '../model/types';
import { outline } from '../model/bend';
import { hug, type Hugged } from '../model/hug';
import { inFace, roomFaces } from '../model/geometry';
import { levelOf, onFace, piecesOf, roofAt, roofLevels, skyHoles, type RoofLevel } from '../model/roof';
import type { RoofPoint } from '../store';
import { roofArea } from '../model/roofArea';
import { itemDef } from '../model/catalog';
import { ajar, opened } from '../model/moves';
import { canOpen, openness } from '../model/openings';
import { tubeHeights } from '../model/earthTube';
import { buildCeiling, buildFloors, ceilingLights, buildItem, buildOutside, buildRoof, buildTopSlab, buildWalls, leavesIn, roofHalo, drop, swing, M, placeItem, SLAB, sunAt } from './build3d';
import { slabHoles } from '../model/stairwell';
import { LOOK, type Look } from './look';
import { Batch, HIDDEN } from './batch';
import { Pipeline } from './fx';
import { plainInk, unpack } from './pack';
import { measure, useQuality, type Level as Detail } from './quality';
import { Sky, unmap } from './sky';
import { dress, refract, shared } from './surface';
import { backs } from '../model/onlyRoom';
import { gaps, inSight, OUT } from '../model/sight';
import { DROP, World, type Action, type Climb, type Spot, type Target } from '../model/walker';
import { Puppet, warm } from './avatar';
import { useAvatar } from './avatarStore';

const LOW = 110;
const GROUND = { grama: '#a9bd94', areia: '#dccba4', cimento: '#bfc1bf', branco: '#f1f1ee' };

interface Level { floor: Floor; y: number; key: string; sky: string; root: THREE.Group; walls: THREE.Group; ceiling: THREE.Group; roof: THREE.Group; outside: THREE.Group; tubes: string; cover: unknown[]; parts: string; items: Map<string, { g: THREE.Group; i: Item }>; }

export interface SceneEvents { onSelect(id: string | null, room: string | null): void; onMove(id: string, to: { x: number; y: number } & Partial<Hugged>): void; onMoveStart(): void; onMoveEnd(): void; onCenter(p: Pt): void; /** Toque numa porta ou janela, ou numa folha de móvel; sem `leaf`, o móvel inteiro. */ onOpening(id: string): void; onLeaf(id: string, leaf?: number): void; onWalk(at: { x: number; y: number; yaw: number }): void;
  /** O corpo passou para outro andar. */ onFloor(id: string): void; /** O que dá para fazer perto do corpo. */ onActions(l: Action[]): void; onAccess(id: string, to?: boolean): void; onHint(text: string): void;
  /** Toque na vista do telhado: na peça `id` ou no ponto `at`. */ onRoof(id: string | null, at: RoofPoint | null): void; onRoofMove(id: string, to: RoofPoint): void;
  /** Toque no telhado fora da vista dele. */ onRoofHint(id: string | null): void }

/** Mudou só o quanto as portas e janelas estão abertas. */
const onlyOpen = (a: Opening[], b: Opening[]) => a.length === b.length && a.every((o, i) => o === b[i] || JSON.stringify({ ...o, open: 0 }) === JSON.stringify({ ...b[i], open: 0 }));
const GEOMETRY = ['w', 'd', 'h', 'color', 'type', 'tint', 'flip', 'img', 'asset', 'off', 'glow'] as const;
const sameShape = (a: Item, b: Item) => (a.bend === b.bend || JSON.stringify(a.bend) === JSON.stringify(b.bend)) && GEOMETRY.every((c) => a[c] === b[c]) && (a.gear === b.gear || JSON.stringify(a.gear) === JSON.stringify(b.gear)) && (a.mod === b.mod || JSON.stringify({ ...a.mod, open: 0 }) === JSON.stringify({ ...b.mod, open: 0 }));
const SWING_MS = 450;
/** Amostras somadas com a câmera parada e quanto esperar antes de começar, em ms. */
const STILL: Record<Detail, number> = { leve: 0, medio: 20, alto: 32 }, CALM = 140;
/** Por quantos segundos a poeira continua no ar depois do último toque. */
const DRIFT = 25;
const RATIO: Record<Detail, number> = { leve: 1.5, medio: 1.75, alto: 2 }, LAMPS: Record<Detail, number> = { leve: 5, medio: 8, alto: 12 };
/** Sequência de Halton: cobre a área por igual com poucas amostras. */
const halton = (n: number, b: number) => { let f = 1, r = 0; for (let k = n + 1; k > 0; k = Math.floor(k / b)) { f /= b; r += f * (k % b); } return r; };

export class HouseScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  private orbit: OrbitControls;
  private sun = new THREE.DirectionalLight('#fff3df', 2.4);
  /** Segunda luz com sombra, usada só na foto realista para simular a claridade do céu. */
  private dome = new THREE.DirectionalLight('#eaf2ff', 0);
  private hemi = new THREE.HemisphereLight('#f3f8ff', '#b9b3a3', 1.9);
  private ground!: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private lamps = new THREE.Group();
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private look: Look = LOOK;
  private sunSet: Sun = SUN;
  private sunDir = new THREE.Vector3(0, 1, 0);
  private lit = false;
  private base = 0;
  private busy = false;
  private skyImg: { src: string; t: THREE.Texture } | null = null;
  private levels: Level[] = [];
  private active = '';
  private selected: string | null = null;
  private outline = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#c8481a'));
  private halo = new THREE.Group();
  private frame = 0;
  private walking = false;
  /** Telhados da casa, um por nível. */
  private tops: RoofLevel[] = [];
  private yaw = 0;
  /** Corpo de quem passeia, em cm; `y` da planta é o z da cena. */
  private body: Spot = { x: 0, y: 0, z: 0 };
  /** Altura mostrada, que acompanha os degraus aos poucos, e para onde o boneco olha. */
  private rise = 0;
  private face = 0;
  /** Andar em que o corpo está, para saber quando a pessoa troca de andar pela lista. */
  private here = '';
  private world: World | null = null;
  private puppet: Puppet | null = null;
  /** Cancela o preparo do boneco, enquanto ele é esculpido aos poucos. */
  private warming: (() => void) | null = null;
  private path: Spot[] = [];
  /** Subindo ou descendo uma escada: pontos no ar, sem esbarrar em nada. */
  private ride: { way: Spot[]; ladder: boolean; lift: boolean } | null = null;
  private wait = 0;
  private stickAt = { x: 0, y: 0 };
  private reach3 = 2.7;
  private acts = '';
  private stuck = 0;
  private pitch = 0;
  private target: THREE.Vector3 | null = null;
  private keys = new Set<string>();
  private last = 0;
  /** Folhas em movimento. */
  private swings: { o: THREE.Object3D; set: (v: number) => void; from: number; to: number; t0: number }[] = [];
  private ray = new THREE.Raycaster();
  private saved: { p: THREE.Vector3; t: THREE.Vector3 } | null = null;
  private down: { x: number; y: number; id: number; drag: Item | null; piece: string | null; off: Pt; moved: boolean } | null = null;
  private fingers = 0;
  private off: (() => void)[] = [];
  private batch = new Batch();
  private fx: Pipeline | null = null;
  private sky: Sky;
  private env: THREE.Texture | null = null;
  /** Cor do horizonte como deve aparecer na tela. */
  private haze = new THREE.Color('#dfeaf1');
  private night = false;
  private plain = false;
  /** Algo na cena mudou de lugar ou de forma: refaz os lotes antes do próximo quadro. */
  private dirty = true;
  private moving = true;
  private sample = 0;
  private calm = 0;
  private lastMove = 0;
  private stamp = 0;
  private focus = 5;
  private sunAt0 = new THREE.Vector3();
  private shifted = false;
  private bulbs: THREE.PointLight[] = [];
  /** Cômodo isolado que está na cena, e os móveis que somem com a parede em que estão encostados. */
  private alone = '';
  private shy: { g: THREE.Group; id: string; walls: THREE.Object3D[] }[] | null = null;
  private view: { floor: Floor; faces: ReturnType<typeof roomFaces>; gaps: ReturnType<typeof gaps>; holes: boolean } | null = null;

  constructor(readonly canvas: HTMLCanvasElement, private ev: SceneEvents) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // O vidro com refração usa uma cópia da cena em resolução menor.
    this.renderer.transmissionResolutionScale = 0.6;
    // As posições são recalculadas só quando algo muda, e não a cada quadro.
    this.scene.matrixWorldAutoUpdate = false;
    this.sky = new Sky(this.renderer);
    this.scene.add(this.sky.dome, this.batch.group);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.lamps);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    const ground = this.ground = new THREE.Mesh(new THREE.CircleGeometry(200, 48).rotateX(-Math.PI / 2), dress(new THREE.MeshStandardMaterial({ color: '#a9bd94' }), 'chao'));
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    ground.userData.own = true;
    ground.userData.ground = true;
    this.scene.add(ground, this.outline, this.halo);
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
      if (!this.walking || (e.target as HTMLElement).closest?.('input,select,textarea,.dialog') || document.querySelector('.dialog')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { this.keys.add(k); if (k !== 'shift') this.halt(); e.preventDefault(); this.draw(); }
      // E abre ou fecha o que está mais perto; F sobe ou desce a escada.
      else if ((k === 'e' || k === 'f') && !e.repeat && !e.ctrlKey && !e.metaKey) { const a = this.actions().find((q) => (k === 'f') === 'climb' in q); if (a) this.act(a); }
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.key.toLowerCase()); });
    on(window, 'homedream:3d' as keyof HTMLElementEventMap, () => { this.stale(); this.draw(); });
    // O celular pode tomar a memória do 3D com o app em segundo plano; na volta, desenha de novo.
    on(canvas, 'webglcontextrestored' as keyof HTMLElementEventMap, () => { this.batch.cards.reset(); this.stale(); this.draw(); });
    on(window, 'blur', () => { this.keys.clear(); });
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas.parentElement!);
    this.off.push(() => ro.disconnect());
    this.off.push(useQuality.subscribe((q, p) => { if (q.level !== p.level) this.setLevel(); else if (q.fx !== p.fx) this.draw(); }));
    this.setLevel();
  }

  private get detail() { return useQuality.getState().level; }
  /** Liga e desliga o que o nível pede. */
  private setLevel() {
    const d = this.detail;
    if (d === 'leve') { this.fx?.dispose(); this.fx = null; }
    else this.fx ??= new Pipeline(this.renderer);
    shared.hdDetail.value = d === 'leve' ? 0 : 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, RATIO[d]));
    const s = d === 'leve' ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.radius = d === 'leve' ? 1 : 1.6;
    if (this.levels.length) { this.lightLamps(); this.paintSky(); }
    this.stale();
    this.resize();
  }
  /** A cena mudou: sombras e lotes precisam ser refeitos. */
  private stale() { this.dirty = true; this.renderer.shadowMap.needsUpdate = true; for (const b of this.bulbs) b.shadow.needsUpdate = true; }

  private resize() {
    const p = this.canvas.parentElement!;
    if (!p.clientWidth || !p.clientHeight) return;
    this.renderer.setSize(p.clientWidth, p.clientHeight, false);
    this.camera.aspect = p.clientWidth / p.clientHeight;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  /** Atualiza só o que mudou no projeto. */
  update(project: Project, floorId: string, selected: string | null, look: Look) {
    const first = !this.levels.length;
    const switched = this.active !== floorId;
    this.active = floorId;
    const wider = this.look.all !== look.all;
    this.look = look;
    this.sunSet = { ...SUN, ...project.sun };
    const night = sunAt(this.sunSet).alt < 0.03, lit = night || this.sunSet.lamps, relit = lit !== this.lit;
    this.lit = lit;
    const top = project.floors.findIndex((f) => f.id === floorId);
    const shown = look.all || this.walking ? project.floors : project.floors.slice(0, top + 1);
    for (const l of this.levels.filter((k) => !shown.some((f) => f.id === k.floor.id))) drop(l.root);
    const base = project.base ?? 0, raised = base !== this.base;
    this.base = base;
    let y = base - shown.filter((f) => f.sub).reduce((a, f) => a + f.height + SLAB, 0);
    // No subsolo o terreno desce junto, senão ele taparia a vista.
    const under = !!project.floors[top].sub && !look.all && !this.walking;
    let shadows = relit;
    const roof = project.floors.at(-1)!.roof;
    this.tops = roofLevels(project.floors);
    const pieces = piecesOf(this.tops, roof?.extras);
    this.levels = shown.map((floor, n) => {
      const old = this.levels.find((l) => l.floor.id === floor.id), below = shown[n - 1];
      const mode = look.iso ? 'auto' : floor.id === floorId && !this.walking && !look.flat ? look.walls : 'cheias';
      const cut = mode === 'baixas' ? Math.min(LOW, floor.height) : 1e4, last = n === shown.length - 1;
      const holes = slabHoles(floor, below);
      const above = shown[n + 1], open = above ? slabHoles(above, floor) : [];
      const under = n > 0 ? SLAB : floor.sub ? 0 : base;
      const over = project.floors.slice(n + 1), cover = above || !over.length ? roof : undefined, mine = (cover && pieces.get(floor.id)) ?? [], holesUp = [...open, ...skyHoles(this.tops.find((k) => k.floor === floor)?.top ?? [], mine, floor)], sky = JSON.stringify(holesUp);
      const key = `${under}|${JSON.stringify(open)}|${cut}|${n}|${mode}|${last}|${JSON.stringify(holes)}`;
      // O telhado de um andar de baixo depende do contorno dos de cima.
      const shape = [cover && JSON.stringify({ ...cover, extras: 0 }), ...over.flatMap((f) => [f.walls, f.areas])], moved = !old || shape.length !== old.cover.length || shape.some((k, i) => k !== old.cover[i]);
      const parts = JSON.stringify([mine.map((e) => ({ ...e, open: 0 })), mine.some((e) => e.kind === 'casaEscada') ? sky : 0]);
      const l: Level = old ?? { floor, y, key: '', sky: '', root: new THREE.Group(), walls: new THREE.Group(), ceiling: new THREE.Group(), roof: new THREE.Group(), outside: new THREE.Group(), cover: [], parts: '', tubes: '', items: new Map() };
      if (!old) this.scene.add(l.root);
      const p = l.floor, rooms = roomFaces(floor);
      const rebuilt = !old || (moved && !!above) || l.key !== key || p.walls !== floor.walls || !(p.openings === floor.openings || onlyOpen(p.openings, floor.openings)) || p.rooms !== floor.rooms || p.exteriorColor !== floor.exteriorColor || p.height !== floor.height || (relit && floor.rooms.some((r) => r.soffit));
      if (rebuilt) {
        drop(l.walls);
        l.walls = buildWalls(floor, rooms, cut, mode);
        l.walls.add(buildFloors(rooms, under, holes));
        if (above) l.walls.add(buildTopSlab(rooms, floor.height, open, cover ? roofArea(floor, over).area : []));
        l.root.add(l.walls);
        shadows = true;
      }
      else if (p.openings !== floor.openings) l.walls.traverse((g) => {
        const o = g.userData.opening && floor.openings.find((k) => k.id === g.userData.opening);
        if (o && !p.openings.includes(o)) this.move(g, g.userData.set, g.userData.now, openness(o));
      });
      if (rebuilt || l.sky !== sky) { drop(l.ceiling); l.ceiling = buildCeiling(rooms, floor.height, holesUp, lit); l.root.add(l.ceiling); }
      if (rebuilt || moved || l.parts !== parts) { drop(l.roof); l.roof = buildRoof(floor, cover, over, mine); l.root.add(l.roof); shadows = true; }
      else for (const k of l.roof.children) { const e = k.userData.access && mine.find((q) => q.id === k.userData.access); if (e) this.move(k, k.userData.set, k.userData.now, e.open ? 1 : 0); }
      // Os dutos passam do telhado do último andar, por isso mudam quando outro andar muda.
      const ducts = Object.fromEntries((floor.lines ?? []).filter((k) => k.kind === 'canadense').map((k) => [k.id, tubeHeights(project, floor, k, rooms)])), tubes = JSON.stringify(ducts);
      if (!old || p.areas !== floor.areas || p.lines !== floor.lines || l.tubes !== tubes) { drop(l.outside); l.outside = buildOutside(floor, ducts); l.root.add(l.outside); shadows = true; }
      // As áreas externas do térreo ficam no terreno, mesmo com a casa elevada.
      l.outside.position.y = n === 0 && !floor.sub ? -base * M : 0;
      l.ceiling.visible = this.walking || (!!look.cut && !look.iso);
      // O tubo do poço canadense aparece através do chão; no passeio atrapalharia a vista.
      for (const o of l.outside.children) for (const k of o.children) if (k.userData.buried) k.visible = !this.walking;
      // O telhado aparece na vista dele e no passeio; nos andares, só se a pessoa pedir.
      const roofOn = (look.roof || this.walking) && mode === 'cheias' && look.flat !== 'topo';
      if (l.roof.visible !== roofOn) { l.roof.visible = roofOn; shadows = true; }
      const alive = new Set(floor.items.map((i) => i.id));
      for (const [id, k] of l.items) if (!alive.has(id)) { drop(k.g); l.items.delete(id); shadows = true; }
      for (const i of floor.items) {
        const k = l.items.get(i.id);
        if (k?.i === i && !relit) { if (rebuilt) placeItem(k.g, i, rooms); continue; }
        shadows = true;
        const alike = k && !relit && sameShape(k.i, i), leaves = alike ? leavesIn(k.g) : [], same = alike && leaves.every((_, n) => ajar(k.i, n) === ajar(i, n));
        const now = leaves.map((o) => o.userData.now as number | undefined ?? 0);
        const g = same ? k.g : buildItem(i, lit, alike ? now : undefined);
        leavesIn(g).forEach((o, n) => { if (same) return; o.userData.now = alike ? now[n] : ajar(i, n); if (alike) this.move(o, (v) => { swing(o, v); o.userData.now = v; }, now[n], ajar(i, n)); });
        if (!same) { if (k) drop(k.g); l.root.add(g); }
        placeItem(g, i, rooms);
        l.items.set(i.id, { g, i });
      }
      l.root.position.y = y * M;
      Object.assign(l, { floor, y, key, sky, tubes, cover: shape, parts });
      y += floor.height + SLAB;
      return l;
    });
    this.digGround(project);
    this.world = null;
    this.project = project;
    this.ground.position.y = under ? this.levels[0].y * M - 0.02 : -0.02;
    this.ground.material.color.set(GROUND[this.sunSet.ground]);
    this.selected = selected;
    if (this.walking && this.here !== floorId) this.enterFloor(floorId);
    this.dressUp();
    this.setCut();
    const alone = look.iso?.room ?? '', other = alone !== this.alone;
    this.alone = alone; this.shy = null;
    if (other) for (const l of this.levels) for (const { g, i } of l.items.values()) g.visible = !i.hidden;
    if (first || raised || ((wider || other) && !this.walking)) this.home();
    else if (switched && !this.walking) { const dy = this.level.y * M - this.orbit.target.y + 0.8; this.orbit.target.y += dy; this.camera.position.y += dy; this.orbit.update(); }
    this.orbit.enabled = !this.walking && !look.flat;
    this.view = null;
    this.dirty = true;
    this.aimSun(shadows);
    this.lightLamps();
    if (shadows) this.stale();
    this.mark();
    this.draw();
  }

  /** Abre ou fecha uma folha aos poucos. */
  private move(o: THREE.Object3D, set: (v: number) => void, from: number, to: number) {
    this.swings = this.swings.filter((s) => s.o !== o);
    if (from === to) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { set(to); this.stale(); this.draw(); return; }
    this.swings.push({ o, set, from, to, t0: 0 });
    this.draw();
  }
  private swingStep(t: number) {
    if (!this.swings.length) return false;
    this.swings = this.swings.filter((s) => {
      // Uma parede refeita ou um móvel excluído no meio do caminho.
      if (!s.o.parent) return false;
      s.t0 ||= t;
      const k = Math.min(1, (t - s.t0) / SWING_MS);
      s.set(s.from + (s.to - s.from) * k * k * (3 - 2 * k));
      return k < 1;
    });
    this.stale();
    if (!this.swings.length) this.mark();
    return this.swings.length > 0;
  }
  /** O que há para abrir sob o dedo: porta ou janela, ou um móvel com a folha tocada. */
  private openable(o: THREE.Object3D | null): { opening: string } | { item: string; leaf?: number } | null {
    let leaf: number | undefined;
    for (; o; o = o.parent) {
      if (o.userData.leaf !== undefined) leaf = o.userData.leaf as number;
      if (o.userData.opening) { const d = this.level.floor.openings.find((k) => k.id === o!.userData.opening); return d && canOpen(d) ? { opening: d.id } : null; }
      if (o.userData.item) { const i = this.level.items.get(o.userData.item as string)?.i; return i && opened(i) ? { item: i.id, leaf } : null; }
    }
    return null;
  }
  private curtain(o: THREE.Object3D | null): boolean {
    for (; o; o = o.parent) if (o.userData.item) return /^(cortina|persiana)/.test(this.level.items.get(o.userData.item as string)?.i.type ?? '');
    return false;
  }
  private toggle(e: PointerEvent): boolean {
    // A cortina não atrapalha: o toque vale para a janela atrás dela.
    const hit = this.cast(e, [this.level.root]).find((h) => !this.curtain(h.object)), at = this.openable(hit?.object ?? null);
    if (!at) return false;
    if ('opening' in at) this.ev.onOpening(at.opening); else this.ev.onLeaf(at.item, at.leaf);
    return true;
  }

  private setCut() {
    const c = this.look.cut, b = this.bounds();
    if (!c) { this.renderer.clippingPlanes = []; return; }
    const v = b.min[c.axis] + (b.max[c.axis] - b.min[c.axis]) * c.at;
    // Corta o lado mais perto de quem olha de frente.
    this.renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(c.axis === 'x' ? -1 : 0, 0, c.axis === 'z' ? -1 : 0), v)];
  }

  /** Luzes práticas: as luminárias da casa iluminam de verdade. As duas primeiras fazem sombra no nível alto. */
  private lightLamps() {
    const l = this.level, max = LAMPS[this.detail], want: { color: string; power: number; far: number; at: [number, number, number] }[] = [];
    if (this.lit) {
      for (const i of l.floor.items.filter((i) => itemDef(i.type).light && !i.off && !i.hidden).slice(0, max)) want.push({ color: i.glow?.color ?? '#ffd9a0', power: (itemDef(i.type).tech ? 3 : 6) * (i.glow?.power ?? 1), far: 9, at: [i.x * M, (l.y + i.elev + (i.elev > 150 ? -8 : i.h + 6)) * M, i.y * M] });
      for (const c of ceilingLights(roomFaces(l.floor), l.floor.height).slice(0, max - want.length)) want.push({ color: c.color, power: c.power, far: 8, at: [c.x * M, (l.y + c.z) * M, c.y * M] });
    }
    while (this.bulbs.length > want.length) { const b = this.bulbs.pop()!; b.removeFromParent(); b.dispose(); }
    want.forEach((w, n) => {
      let b = this.bulbs[n];
      if (!b) {
        b = this.bulbs[n] = new THREE.PointLight('#ffffff', 1, 9, 1.8);
        b.shadow.mapSize.set(512, 512); b.shadow.radius = 3; b.shadow.bias = -0.002; b.shadow.normalBias = 0.03; b.shadow.camera.near = 0.3; b.shadow.autoUpdate = false; b.shadow.needsUpdate = true;
        this.lamps.add(b);
      }
      const cast = this.detail === 'alto' && n < 2;
      if (b.castShadow !== cast || b.position.distanceToSquared(new THREE.Vector3(...w.at)) > 1e-8) b.shadow.needsUpdate = true;
      b.castShadow = cast; b.color.set(w.color); b.intensity = w.power; b.distance = w.far; b.position.set(...w.at);
    });
    if (this.bulbs.some((b) => b.castShadow && b.shadow.needsUpdate)) this.renderer.shadowMap.needsUpdate = true;
  }

  private project: Project | null = null;
  private dug = '';
  /** No passeio, o terreno se abre onde a escada desce para o subsolo. */
  private digGround(project: Project) {
    const n = project.floors.findIndex((f) => !f.sub), holes = this.walking && n > 0 ? slabHoles(project.floors[n], project.floors[n - 1]) : [], key = JSON.stringify(holes);
    if (key === (this.dug || '[]')) return;
    this.dug = key;
    const s = new THREE.Shape(new THREE.EllipseCurve(0, 0, 200, 200).getPoints(48).slice(0, -1));
    for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x * M, -p.y * M))));
    this.ground.geometry.dispose();
    this.ground.geometry = (holes.length ? new THREE.ShapeGeometry(s) : new THREE.CircleGeometry(200, 48)).rotateX(-Math.PI / 2) as THREE.CircleGeometry;
  }

  private get level() { return this.levels.find((l) => l.floor.id === this.active) ?? this.levels.at(-1)!; }

  private bounds() {
    const b = new THREE.Box3();
    for (const l of this.levels) for (const w of l.floor.walls) for (const p of [w.a, w.b]) b.expandByPoint(new THREE.Vector3(p.x * M, l.y * M, p.y * M)).expandByPoint(new THREE.Vector3(p.x * M, (l.y + l.floor.height) * M, p.y * M));
    if (b.isEmpty()) b.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(6, 2.7, 6));
    return b;
  }

  private aimSun(shadows: boolean) {
    const b = this.bounds(), c = b.getCenter(new THREE.Vector3()), r = Math.min(40, b.getSize(new THREE.Vector3()).length() / 2 + 3);
    const { alt, dir } = sunAt(this.sunSet), k = Math.max(0, Math.min(1, alt / 0.5)), night = alt < 0.03;
    const moved = !this.sunDir.equals(dir);
    this.sunDir.copy(dir);
    // De noite a mesma luz vira um luar fraco, vindo de cima.
    const from = night ? new THREE.Vector3(-0.4, 1, 0.3).normalize() : dir.clone().setY(Math.max(0.09, dir.y)).normalize();
    this.sun.color.set(night ? '#8fa8d8' : '#ffb066').lerp(new THREE.Color('#fff3df'), night ? 0 : k);
    this.sun.intensity = night ? 0.25 : 1 + 1.5 * k;
    // Quase toda a luz do ambiente vem do céu HDR; esta só levanta um pouco as sombras.
    this.hemi.intensity = night ? 0.12 : 0.3 + 0.25 * k;
    const cloud = night ? 0 : this.sunSet.clouds ?? 0;
    this.sun.intensity *= 1 - 0.85 * cloud;
    this.hemi.intensity *= 1 + 0.25 * cloud;
    for (const l of [this.sun, this.dome]) {
      l.target.position.copy(c);
      l.position.copy(c).add(from.clone().multiplyScalar(r * 2.2));
      l.updateMatrixWorld(); l.target.updateMatrixWorld();
      const s = l.shadow.camera;
      Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 4.4 });
      s.updateProjectionMatrix();
    }
    this.sunAt0.copy(this.sun.position); this.shifted = false;
    const day = new THREE.Color('#f0c39a').lerp(new THREE.Color('#dfeaf1'), k), sky = this.sunSet.sky;
    const color = sky === 'claro' ? new THREE.Color('#ffffff') : sky === 'estudio' ? new THREE.Color('#d9d8d3') : night ? new THREE.Color('#141c2b') : day.lerp(new THREE.Color('#c3c9cd'), cloud);
    this.haze = color; this.night = night; this.plain = sky === 'claro' || sky === 'estudio';
    this.paintSky();
    if (sky === 'foto' && this.sunSet.skyImg) {
      if (this.skyImg?.src !== this.sunSet.skyImg) { const t = new THREE.TextureLoader().load(this.sunSet.skyImg, () => this.draw()); t.colorSpace = THREE.SRGBColorSpace; this.skyImg = { src: this.sunSet.skyImg, t }; }
    }
    if (shadows || moved) this.stale();
  }

  /** Fundo, neblina e luz do ambiente. As cores passam pela curva de tons quando há pós-processamento. */
  private paintSky() {
    const k = Math.max(0, Math.min(1, sunAt(this.sunSet).alt / 0.5)), s = this.sunSet, photo = s.sky === 'foto' && this.skyImg && s.skyImg, flat = !!this.look.flat && !this.walking, color = this.fx ? unmap(this.haze) : this.haze;
    this.env = this.sky.set({ color: this.haze, dir: this.sunDir, alt: sunAt(s).alt, clouds: this.night ? 0.3 : s.clouds ?? 0, soil: new THREE.Color(GROUND[s.ground]), plain: this.plain });
    this.scene.environment = this.env;
    // Dentro de casa entra menos luz do céu; os olhos (a exposição) compensam.
    this.scene.environmentIntensity = this.night ? 1.5 : (0.62 + 0.13 * k) * (this.walking ? 0.95 : 1);
    this.renderer.toneMappingExposure = 1.05 * (this.walking ? 1.22 : 1);
    this.sky.dome.visible = !this.plain && !photo && !flat;
    this.scene.background = photo ? this.skyImg!.t : this.sky.dome.visible ? null : color;
    this.scene.backgroundIntensity = this.fx ? 1.7 : 1;
    this.scene.fog = flat ? null : new THREE.Fog(color, 60, 190);
    this.batch.cards.reset();
  }

  home() {
    this.fx?.jump();
    const b = this.bounds();
    if (this.level.roof.visible && this.level.roof.children.length) b.union(new THREE.Box3().setFromObject(this.level.roof));
    const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    const fov = (this.camera.fov * Math.PI) / 360;
    const r = Math.max(size.x, size.z) * 0.62 + Math.max(0, size.y - 2.7) * 0.6 + (this.look.iso ? 0.85 : 0.5);
    const d = r / Math.tan(Math.min(fov, Math.atan(Math.tan(fov) * this.camera.aspect)));
    this.orbit.target.set(c.x, this.level.y * M * 0.6 + 0.6, c.z);
    this.camera.position.copy(this.orbit.target).add((this.look.iso ? new THREE.Vector3(0.55, 0.82, 0.85) : new THREE.Vector3(0.42, 1.05, 0.85)).normalize().multiplyScalar(d));
    this.orbit.update();
    this.draw();
  }

  private mark() {
    drop(this.halo); this.halo = new THREE.Group(); this.scene.add(this.halo);
    this.dirty = true;
    const e = this.look.roofing && !this.walking && this.level?.floor.roof?.extras?.find((k) => k.id === this.selected), on = e && levelOf(this.tops, e), at = on && roofAt(on.top, e.x, e.y);
    if (e && at) { this.halo.add(roofHalo(e, at, '#c8481a')); this.halo.position.y = this.roofY(on) * M; }
    const k = this.selected && this.level?.items.get(this.selected);
    this.outline.visible = !!k && !this.walking;
    if (k) { k.g.updateWorldMatrix(true, true); this.outline.box.setFromObject(k.g).expandByScalar(0.03); }
  }

  get built() { return this.levels.length > 0; }
  /** `start` é o cômodo onde o passeio começa; sem ele, o maior. */
  walk(on: boolean, start?: string) {
    if (on === this.walking) return;
    this.walking = on;
    this.orbit.enabled = !on;
    this.keys.clear();
    this.halt();
    if (on) {
      this.saved = { p: this.camera.position.clone(), t: this.orbit.target.clone() };
      const rooms = roomFaces(this.level.floor).sort((a, b) => Number(b.room.id === start) - Number(a.room.id === start) || b.face.area - a.face.area);
      const f = rooms[0]?.face;
      const c: Pt = rooms[0]?.room ?? { x: this.orbit.target.x / M, y: this.orbit.target.z / M };
      let at: Pt = c;
      if (f) {
        // Começa perto de um canto do cômodo, olhando para o meio dele.
        const far = f.inner.reduce((a, b) => (Math.hypot(a.x - c.x, a.y - c.y) > Math.hypot(b.x - c.x, b.y - c.y) ? a : b));
        const p = { x: c.x + (far.x - c.x) * 0.72, y: c.y + (far.y - c.y) * 0.72 };
        if (inFace(p, f)) at = p;
      }
      this.here = this.active;
      // Se o ponto cair em cima de um móvel ou de uma escada, começa ao lado.
      at = this.project ? this.space().spot({ ...at, z: this.level.y + (rooms[0]?.room.level ?? 0) }, undefined, undefined, 300) ?? at : at;
      this.body = { ...at, z: this.level.y + (rooms[0]?.room.level ?? 0) };
      this.rise = this.body.z;
      this.camera.position.set(at.x * M, (this.body.z + this.look.eye) * M, at.y * M);
      this.yaw = at === c ? 0 : Math.atan2(-(c.x - at.x), -(c.y - at.y));
      this.pitch = -0.12;
      this.face = this.yaw;
      this.fresh = true;
      this.camera.fov = 68;
    } else {
      this.camera.fov = 45;
      this.dressUp();
      this.tell([]);
      if (this.saved) { this.camera.position.copy(this.saved.p); this.orbit.target.copy(this.saved.t); }
      this.camera.rotation.order = 'XYZ';
      this.orbit.update();
    }
    this.camera.updateProjectionMatrix();
    this.levels.forEach((l) => { l.ceiling.visible = on || !!this.look.cut; });
    this.fx?.jump();
    // O forro passa a fazer sombra, para o sol entrar só pelas janelas.
    this.stale();
    this.paintSky();
    this.mark();
    this.draw();
  }

  /** Leva a pessoa a um ponto da planta, durante o passeio. */
  jump(p: Pt) {
    if (!this.walking) return;
    this.halt();
    this.fx?.jump();
    const n = this.levels.findIndex((l) => l.floor.id === this.active);
    if (this.look.third) this.body = this.space().enter(n, p);
    else this.body = { ...p, z: this.space().ground(p.x, p.y, this.level.y, 60)?.z ?? this.level.y };
    this.rise = this.body.z;
    this.camera.position.set(this.body.x * M, (this.body.z + this.look.eye) * M, this.body.y * M);
    this.draw();
  }

  /* ---------- Corpo e boneco ---------- */

  private fresh = false;
  private space() { return (this.world ??= new World(this.project!)); }
  private get third() { return this.walking && !!this.look.third; }
  /** Para onde está e esquece o caminho. */
  private halt() { this.target = null; this.path = []; this.ride = null; this.wait = 0; this.stuck = 0; }
  /** A pessoa trocou de andar pela lista: o corpo vai junto, para o mesmo ponto quando ele existe lá. */
  private enterFloor(id: string) {
    this.halt();
    const n = this.levels.findIndex((l) => l.floor.id === id);
    if (n < 0) return;
    this.here = id;
    this.body = this.space().enter(n, this.body);
    this.rise = this.body.z;
    this.camera.position.set(this.body.x * M, (this.body.z + this.look.eye) * M, this.body.y * M);
    this.fx?.jump();
  }
  /** Mostra ou guarda o boneco. Ele só é montado na primeira vez, aos poucos, para a tela não parar. */
  private dressUp() {
    if (!this.third) { if (this.puppet?.root.visible) { this.puppet.show(false); this.stale(); } return; }
    if (!this.puppet) {
      this.warming ??= warm(useAvatar.getState(), () => { this.warming = null; this.puppet = new Puppet(useAvatar.getState()); this.puppet.show(false); this.scene.add(this.puppet.root); this.fresh = true; this.dressUp(); this.stale(); this.draw(); });
      return;
    }
    if (!this.fresh) return;
    // Entrando na 3ª pessoa, o corpo precisa de um lugar onde caiba.
    this.fresh = false;
    const w = this.space(), g = w.ground(this.body.x, this.body.y, this.body.z), s = w.spot({ ...this.body, z: g?.z ?? this.body.z }, undefined, undefined, 250);
    if (s) { this.body = s; this.rise = s.z; }
    // Começa olhando para onde a câmera tem espaço atrás.
    const yaws = [0, 1, -1, 2, -2, 3, -3, 4].map((k) => this.yaw + (k * Math.PI) / 4);
    this.scene.updateMatrixWorld();
    this.yaw = this.face = yaws.find((y) => this.behind(y) > 1.9) ?? yaws.reduce((p, q) => (this.behind(q) > this.behind(p) ? q : p));
    this.reach3 = 2.7;
    this.puppet.show(true);
    this.renderer.shadowMap.needsUpdate = true;
  }
  /** O boneco mudou de aparência: monta outro no mesmo lugar. */
  redress() {
    if (!this.puppet) return;
    const on = this.puppet.root.visible;
    this.puppet.dispose();
    this.puppet = new Puppet(useAvatar.getState());
    this.puppet.show(on);
    this.scene.add(this.puppet.root);
    if (on) this.stale();
    this.draw();
  }
  /** Altura da cabeça do boneco, para onde a câmera aponta. */
  private get crown() { return 148 * (useAvatar.getState().height / 170); }
  /** Troca entre os olhos da pessoa e a câmera atrás do boneco. */
  view3(on: boolean) {
    if (!this.walking) return;
    this.halt();
    this.fx?.jump();
    this.fresh = on;
    if (on) { this.face = this.yaw; this.pitch = Math.min(this.pitch, -0.12); }
    else this.camera.position.set(this.body.x * M, (this.body.z + this.look.eye) * M, this.body.y * M);
    this.stale();
  }
  /** Controle de andar na tela: x para o lado e y para a frente, de -1 a 1. */
  stick(x: number, y: number) { const start = !this.stickAt.x && !this.stickAt.y; this.stickAt = { x, y }; if (x || y) { this.halt(); if (start) this.loosen(); } this.draw(); }
  /** Tira o corpo de dentro de um móvel posto em cima dele. */
  private loosen() { const b = this.body, w = this.space(); if (!w.free(b.x, b.y, b.z, 12)) this.body = w.spot(b, undefined, undefined, 250) ?? b; }
  actions(): Action[] { return this.walking && !this.ride && this.project ? this.space().actions(this.body, this.third ? this.face : this.yaw) : []; }
  private tell(l: Action[]) { const s = l.map((a) => a.key + a.to).join(); if (s !== this.acts) { this.acts = s; this.ev.onActions(l); } }
  act(a: Action) {
    if ('climb' in a) { this.climbUp(a.climb, a.up); return; }
    this.faceTo(a.at);
    this.puppet?.touch();
    this.open(a.target);
    this.draw();
  }
  private open(t: Target, to?: boolean) { if (t.kind === 'porta') this.ev.onOpening(t.id); else if (t.kind === 'movel') this.ev.onLeaf(t.id); else this.ev.onAccess(t.id, to); }
  private faceTo(p: Pt) { const dx = p.x - this.body.x, dy = p.y - this.body.y; if (Math.hypot(dx, dy) > 5) this.face = Math.atan2(-dx, -dy); }
  private climbUp(c: Climb, up: boolean) {
    if (!c.top) { if (c.needs) this.ev.onHint(c.needs); return; }
    this.halt();
    const ladder = c.item.type === 'escadaMarinheiro', lift = c.name === 'elevador', start = up ? c.foot : c.top, end = up ? c.top : c.foot;
    if (c.hatch && !this.project!.floors.at(-1)!.roof?.extras?.find((e) => e.id === c.hatch!.id)?.open) this.ev.onAccess(c.hatch.id, true);
    this.ride = { way: [start, ...(up ? c.way : [...c.way].reverse()), end], ladder, lift };
    this.draw();
  }
  /** Um quadro do corpo. Devolve verdadeiro enquanto ele se mexe. */
  private stepBody(dt: number): boolean {
    const w = this.space(), k = this.keys, has = (a: string, b: string) => Number(k.has(a) || k.has(b)), b = this.body, st = this.stickAt;
    let fwd = has('w', 'arrowup') - has('s', 'arrowdown') + st.y, side = has('d', '') - has('a', '') + st.x, speed = 0, stairs = false, ladder = false;
    const spin = has('arrowleft', '') - has('arrowright', '');
    // O lado do controle também vira a câmera um pouco, para dar para andar com um dedo só.
    this.yaw += (spin * 1.9 - (this.third ? st.x * 1.1 : 0)) * dt;
    const L = Math.hypot(fwd, side), was = { ...b };
    if (this.ride) {
      const to = this.ride.way[0], gap = Math.hypot(to.x - b.x, to.y - b.y, to.z - b.z), flat = Math.hypot(to.x - b.x, to.y - b.y), v = (this.ride.lift && Math.abs(to.z - b.z) > flat ? 130 : this.ride.ladder ? 75 : 125) * dt;
      ladder = this.ride.ladder && Math.abs(to.z - b.z) > flat; stairs = !ladder && !this.ride.lift;
      if (gap <= v) { this.body = { ...to }; this.ride.way.shift(); if (!this.ride.way.length) { this.ride = null; this.body.z = w.ground(to.x, to.y, to.z)?.z ?? to.z; } }
      else this.body = { x: b.x + ((to.x - b.x) * v) / gap, y: b.y + ((to.y - b.y) * v) / gap, z: b.z + ((to.z - b.z) * v) / gap };
      if (flat > 3) this.turnTo(Math.atan2(-(to.x - b.x), -(to.y - b.y)), dt, true);
      speed = this.ride?.lift && Math.abs(to.z - b.z) > flat ? 0 : v / dt;
    } else if (L > 0.05) {
      const n = Math.min(1, L), max = this.third ? (k.has('shift') ? 340 : 190) : k.has('shift') ? 420 : 240;
      fwd = (fwd / L) * n * max * dt; side = (side / L) * n * max * dt;
      const dx = -Math.sin(this.yaw) * fwd + Math.cos(this.yaw) * side, dy = -Math.cos(this.yaw) * fwd - Math.sin(this.yaw) * side;
      this.walkBy(w, dx, dy);
      if (this.third) this.turnTo(Math.atan2(-dx, -dy), dt, false);
      speed = Math.hypot(this.body.x - was.x, this.body.y - was.y) / dt;
    } else if (this.path.length) {
      const to = this.path[0], gap = Math.hypot(to.x - b.x, to.y - b.y), v = Math.min(gap, 190 * dt);
      if (gap < 3) this.path.shift();
      else {
        this.walkBy(w, ((to.x - b.x) * v) / gap, ((to.y - b.y) * v) / gap);
        const done = Math.hypot(this.body.x - was.x, this.body.y - was.y);
        speed = done / dt;
        this.turnTo(Math.atan2(-(to.x - b.x), -(to.y - b.y)), dt, true);
        // Uma porta fechada no caminho se abre; preso em outra coisa, desiste.
        if (done < v * 0.35) {
          const door = this.wait <= 0 ? w.doorAt(b.x + ((to.x - b.x) * 25) / gap, b.y + ((to.y - b.y) * 25) / gap, b.z) : undefined;
          if (door) { this.wait = 0.7; this.puppet?.touch(); this.open(door, true); }
          this.stuck += dt;
          if (this.stuck > 1.4) this.halt();
        } else this.stuck = 0;
      }
    } else if (this.target) {
      const c = this.target, gx = c.x / M - b.x, gy = c.z / M - b.y, l = Math.hypot(gx, gy) * M;
      if (l < 0.02) this.target = null; else { const f = Math.min(1, (dt * Math.max(1.2, l * 2.5)) / l); this.walkBy(w, gx * f, gy * f); }
    }
    this.wait = Math.max(0, this.wait - dt);
    if (!this.third && !this.ride && (this.body.x !== was.x || this.body.y !== was.y)) this.rise0 = false;
    // Os pés acompanham os degraus sem tranco.
    const dz = this.body.z - this.rise;
    if (Math.abs(dz) > DROP * 2.5) this.rise = this.body.z; else this.rise += Math.abs(dz) < 0.2 ? dz : dz * Math.min(1, dt * 14);
    if (Math.abs(this.body.z - was.z) > 1 && !ladder) this.steps = 0.35; else this.steps = Math.max(0, this.steps - dt);
    let busy = L > 0.05 || spin !== 0 || !!this.ride || this.path.length > 0 || !!this.target || Math.abs(this.body.z - this.rise) > 0.1;
    if (this.third && this.puppet) busy = this.puppet.animate(dt, { speed, stairs: stairs || this.steps > 0, ladder }) || busy;
    const n = w.storeyAt(this.body.z), id = this.levels[n]?.floor.id;
    if (id && id !== this.here) { this.here = id; this.ev.onFloor(id); }
    return busy;
  }
  private steps = 0;
  /** Com uma câmera salva, a altura dos olhos é a dela até a pessoa andar. */
  private rise0 = false;
  /** Na 1ª pessoa nada segura o corpo, como sempre foi; na 3ª ele respeita paredes e móveis. */
  private walkBy(w: World, dx: number, dy: number) {
    const b = this.body;
    if (this.third) { this.body = w.move(b, dx, dy); return; }
    const x = b.x + dx, y = b.y + dy, g = w.ground(x, y, b.z);
    this.body = { x, y, z: g && b.z - g.z <= DROP ? g.z : b.z };
  }
  /** Vira o corpo; seguindo um caminho, a câmera vai junto, devagar. */
  private turnTo(a: number, dt: number, follow: boolean) {
    const near = (from: number, k: number) => { let d = (a - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return from + d * Math.min(1, dt * k); };
    this.face = near(this.face, 11);
    if (follow && !this.down) this.yaw = near(this.yaw, this.third ? 2.2 : 3.5);
  }
  /** Põe a câmera nos olhos ou atrás do boneco, sem atravessar parede, laje ou porta. */
  private aim(dt: number) {
    const c = this.camera, b = this.body;
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (!this.third) { if (!this.rise0) c.position.set(b.x * M, (this.rise + this.look.eye) * M, b.y * M); return; }
    const want = 2.7, free = this.behind(this.yaw);
    const back = new THREE.Vector3(0, 0, 1).applyEuler(c.rotation), from = new THREE.Vector3(b.x * M, (this.rise + this.crown) * M, b.y * M);
    // Encosta na hora; afasta aos poucos.
    this.reach3 = free < this.reach3 ? free : Math.min(want, free, this.reach3 + Math.max(0.02, dt) * 3.2);
    c.position.copy(from).addScaledVector(back, this.reach3);
    if (this.puppet) {
      const r = this.puppet.root;
      r.position.set(b.x * M, this.rise * M, b.y * M);
      r.rotation.y = this.face + Math.PI;
      this.puppet.show(this.reach3 > 0.5);
      r.updateMatrixWorld(true);
      if (this.detail !== 'leve') this.renderer.shadowMap.needsUpdate = true;
    }
  }
  /** Espaço livre atrás da cabeça do boneco para a câmera, em metros, olhando para `yaw`. */
  private behind(yaw: number) {
    const b = this.body, back = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(this.pitch, yaw, 0, 'YXZ')), from = new THREE.Vector3(b.x * M, (this.rise + this.crown) * M, b.y * M), want = 2.7;
    this.ray.layers.enable(HIDDEN);
    this.ray.set(from, back); this.ray.far = want + 0.3; this.ray.near = 0;
    const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
    const hit = this.ray.intersectObjects([this.ground, ...this.levels.flatMap((l) => [l.walls, l.ceiling, l.roof, ...[...l.items.values()].filter(({ i }) => !i.hidden && i.elev + i.h > 150 && i.w * i.d > 2500 && Math.hypot(i.x - b.x, i.y - b.y) < 700).map((k) => k.g)])], true).find((h) => seen(h.object));
    this.ray.far = Infinity;
    return Math.max(0.12, Math.min(want, (hit?.distance ?? 99) - 0.22));
  }

  private cast(e: PointerEvent, objs: THREE.Object3D[]) {
    const r = this.canvas.getBoundingClientRect();
    this.ray.layers.enable(HIDDEN);
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.eye(this.camera.aspect));
    // O raio também acerta o que está escondido (forro, telhado) ou cortado; isso não conta como toque.
    const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
    return this.ray.intersectObjects(objs, true).filter((h) => seen(h.object) && this.renderer.clippingPlanes.every((k) => k.distanceToPoint(h.point) >= 0));
  }
  private onFloor(e: PointerEvent, h: number): Pt | null {
    this.cast(e, []);
    const p = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3());
    return p && { x: p.x / M, y: p.z / M };
  }
  /** Altura, em cm, do topo das paredes embaixo de um telhado. */
  private roofY(l: RoofLevel) { const k = this.levels.find((n) => n.floor.id === l.floor.id); return (k?.y ?? 0) + l.floor.height; }
  /** Ponto do telhado sob o dedo, mesmo com uma peça na frente. Com dois níveis, vale o que está mais perto dos olhos. */
  private onRoof(e: PointerEvent): RoofPoint | null {
    // Uma parede na frente esconde o telhado de trás dela.
    const wall = this.cast(e, this.levels.map((l) => l.walls))[0]?.distance ?? Infinity;
    const { origin, direction } = this.ray.ray, v = () => new THREE.Vector3();
    let best: { t: number; p: RoofPoint } | null = null;
    for (const l of this.tops) for (const f of l.top) {
      const y0 = this.roofY(l) * M, whole = f.base ?? f, [a, b, c] = [whole[0], whole[1], whole.at(-1)!].map((p) => v().set(p[0] * M, p[1] * M + y0, p[2] * M)), n = b.sub(a).cross(c.sub(a)), k = n.dot(direction);
      const t = Math.abs(k) < 1e-9 ? -1 : n.dot(a.sub(origin)) / k;
      if (t <= 0 || t > wall + 0.3 || (best && t >= best.t)) continue;
      const p = { x: (origin.x + direction.x * t) / M, y: (origin.z + direction.z * t) / M, floor: l.floor.id };
      if (onFace(p, f)) best = { t, p };
    }
    return best && best.p;
  }
  /** Peça do telhado sob o dedo. No toque vale também a que estiver bem perto, porque muitas são pequenas. */
  private pieceAt(e: PointerEvent): string | null {
    for (let o: THREE.Object3D | null = this.cast(e, this.look.roofing ? this.levels.map((l) => l.root) : [this.level.root])[0]?.object ?? null; o; o = o.parent) if (o.userData.extra) return o.userData.extra as string;
    if (e.pointerType === 'mouse' || !this.look.roofing) return null;
    const r = this.canvas.getBoundingClientRect(), cam = this.eye(this.camera.aspect);
    let best: string | null = null, near = 24;
    for (const k of this.levels.flatMap((l) => l.roof.children)) if (k.userData.extra) {
      const p = k.getWorldPosition(new THREE.Vector3()).project(cam), d = Math.hypot(((p.x + 1) / 2) * r.width + r.left - e.clientX, ((1 - p.y) / 2) * r.height + r.top - e.clientY);
      if (d < near) { near = d; best = k.userData.extra as string; }
    }
    return best;
  }
  /** Enquadra o telhado: reto, de cima, ou inclinado. */
  roofView(above: boolean) {
    this.fx?.jump();
    const b = new THREE.Box3();
    for (const l of this.levels) if (l.roof.visible && l.roof.children.length) b.union(new THREE.Box3().setFromObject(l.roof));
    if (b.isEmpty()) b.copy(this.bounds());
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), t = Math.tan((this.camera.fov * Math.PI) / 360), a = this.camera.aspect;
    const o = this.orbit;
    // De cima, um dedo arrasta a vista em vez de girar.
    o.enableRotate = !above;
    o.touches.ONE = above ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    o.mouseButtons.LEFT = above ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    o.target.copy(c);
    // A barra de botões cobre o pé da tela: o telhado fica um pouco acima do meio.
    if (!above) o.target.y -= s.y * 0.35 + 0.8;
    if (above) this.camera.position.set(c.x, c.y + Math.max(s.x / 2 / (t * a), s.z / 2 / t) * 1.12 + s.y / 2, c.z + 0.001);
    else this.camera.position.copy(o.target).add(new THREE.Vector3(0.42, 0.95, 0.9).normalize().multiplyScalar(Math.max((Math.hypot(s.x, s.z) / 2) * 1.02 / (t * Math.min(1, a)), 3) + s.y / 2));
    o.update();
    this.draw();
  }
  /** Volta ao jeito comum de girar a casa. */
  leaveRoof() {
    Object.assign(this.orbit, { enableRotate: true });
    this.orbit.touches.ONE = THREE.TOUCH.ROTATE; this.orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    if (!this.walking) this.home();
  }
  private itemAt(e: PointerEvent): string | null {
    const hit = this.cast(e, [this.level.root])[0];
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) if (o.userData.item) return o.userData.item as string;
    return null;
  }

  private press = (e: PointerEvent) => {
    if (this.busy) return;
    this.fingers++;
    if (this.fingers > 1) { if (this.down?.drag || this.down?.piece) { this.ev.onMoveEnd(); this.orbit.enabled = !this.walking; } this.down = null; return; }
    this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: null, piece: null, off: { x: 0, y: 0 }, moved: false };
    if (this.walking) { this.canvas.setPointerCapture(e.pointerId); return; }
    if (this.look.roofing) {
      const id = e.button === 0 ? this.pieceAt(e) : null, k = id && this.level.floor.roof?.extras?.find((x) => x.id === id), p = k && (id === this.selected || e.pointerType === 'mouse') ? this.onRoof(e) : null;
      if (!k || !p) return;
      Object.assign(this.down, { piece: id, off: { x: k.x - p.x, y: k.y - p.y } });
      this.orbit.enabled = false;
      this.canvas.setPointerCapture(e.pointerId);
      return;
    }
    const id = e.button === 0 && !this.look.flat ? this.itemAt(e) : null;
    if (id && (id === this.selected || e.pointerType === 'mouse')) {
      const i = this.level.items.get(id)!.i;
      const p = this.onFloor(e, (this.level.y + i.elev) * M);
      if (!p) return;
      if (i.locked) return;
      Object.assign(this.down, { drag: i, off: { x: i.x - p.x, y: i.y - p.y } });
      this.orbit.enabled = false;
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  private slide = (e: PointerEvent) => {
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < (e.pointerType === 'mouse' ? 4 : 9)) return;
    if (!d.moved && d.drag) { this.ev.onSelect(d.drag.id, null); this.ev.onMoveStart(); }
    if (!d.moved && d.piece) { this.ev.onRoof(d.piece, null); this.ev.onMoveStart(); }
    d.moved = true;
    if (this.walking) {
      const k = 0.0042;
      this.yaw += (e.clientX - d.x) * k;
      this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch + (e.clientY - d.y) * k));
      d.x = e.clientX; d.y = e.clientY;
      this.draw();
    } else if (d.piece) {
      const p = this.onRoof(e);
      if (p) this.ev.onRoofMove(d.piece, { x: Math.round((p.x + d.off.x) / 5) * 5, y: Math.round((p.y + d.off.y) / 5) * 5, floor: p.floor });
    } else if (d.drag) {
      const p = this.onFloor(e, (this.level.y + d.drag.elev) * M);
      if (!p) return;
      const to = { x: p.x + d.off.x, y: p.y + d.off.y };
      const now = this.level.items.get(d.drag.id)?.i ?? d.drag, s = this.project?.prefs?.snap !== false && !d.drag.group ? hug(now, to, this.level.floor.walls) : null;
      this.ev.onMove(d.drag.id, s ?? { x: Math.round(to.x), y: Math.round(to.y) });
    }
  };

  private release = (e: PointerEvent) => {
    this.fingers = Math.max(0, this.fingers - 1);
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    this.down = null;
    if (d.drag || d.piece) { if (d.moved) this.ev.onMoveEnd(); this.orbit.enabled = !this.walking; }
    if (d.moved || e.type === 'pointercancel') return;
    if (this.look.roofing && !this.walking) { this.ev.onRoof(this.pieceAt(e), this.onRoof(e)); return; }
    if (!this.walking) {
      let up: THREE.Object3D | null = this.cast(e, [this.level.root])[0]?.object ?? null;
      while (up && up !== this.level.roof) up = up.parent;
      if (up) { this.ev.onRoofHint(this.pieceAt(e)); return; }
      const id = this.itemAt(e);
      // O primeiro toque escolhe o móvel; o seguinte abre. Portas e janelas abrem direto.
      if ((!id || id === this.selected) && this.toggle(e)) return;
      const hit = id ? null : this.cast(e, [this.level.root])[0]?.object.userData.room as string | undefined;
      this.ev.onSelect(id, hit ?? null);
      return;
    }
    const lid = this.accessAt(e);
    if (lid) { this.puppet?.touch(); this.ev.onAccess(lid); return; }
    if (this.toggle(e)) return;
    if (this.third) { this.goTo(e); return; }
    const hit = this.cast(e, [this.level.root, ...this.scene.children.filter((o) => o.userData.ground)])[0];
    if (hit?.object.userData.ground) { this.halt(); this.target = hit.point.clone(); this.last = 0; this.draw(); }
  };
  /** Alçapão ou porta da laje sob o dedo. */
  private accessAt(e: PointerEvent): string | null {
    for (let o: THREE.Object3D | null = this.cast(e, this.levels.map((l) => l.root))[0]?.object ?? null; o; o = o.parent) if (o.userData.access) return o.userData.access as string;
    return null;
  }
  /** O boneco vai até o ponto tocado, desviando e abrindo as portas do caminho. Tocar numa escada perto sobe ou desce por ela. */
  private goTo(e: PointerEvent) {
    const hit = this.cast(e, [...this.levels.map((l) => l.root), this.ground])[0], w = this.space();
    if (!hit) return;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.item) { const id = o.userData.item as string, a = this.actions().find((k) => 'climb' in k && k.climb.item.id === id); if (a) { this.act(a); return; } }
    const to = { x: hit.point.x / M, y: hit.point.z / M, z: hit.point.y / M }, g = w.ground(to.x, to.y, to.z, 20);
    this.halt();
    this.loosen();
    this.path = w.route(this.body, g && Math.abs(g.z - to.z) < 60 ? { ...to, z: g.z } : { ...to, z: this.body.z });
    this.last = 0;
    this.draw();
  }

  /** Esconde as paredes externas que ficam entre a câmera e a casa. */
  private hideNear(cam: THREE.Camera) {
    const iso = !!this.look.iso;
    if (this.walking || (!iso && (this.look.walls !== 'auto' || this.look.flat))) return;
    let turned = false;
    for (const g of this.level.walls.children) {
      const o = g.userData.out as { n: Pt; c: Pt } | undefined;
      if (!o) continue;
      const seen = (cam.position.x - o.c.x) * o.n.x + (cam.position.z - o.c.y) * o.n.y < 0;
      if (seen !== g.visible) { g.visible = seen; this.dirty = turned = true; }
    }
    if (!iso) return;
    if (!this.shy) {
      const l = this.level;
      this.shy = [...backs(l.floor)].flatMap(([id, w]) => { const k = l.items.get(id); return k && !k.i.hidden ? [{ id, g: k.g, walls: l.walls.children.filter((c) => c.userData.wall === w) }] : []; });
    }
    for (const { g, id, walls } of this.shy) {
      const seen = id === this.selected || walls.every((w) => w.visible);
      if (seen !== g.visible) { g.visible = seen; g.userData.shy = !seen; this.dirty = turned = true; }
    }
    // A parede que some deixa de fazer sombra: o sol entra por onde a pessoa olha.
    if (turned) { this.renderer.shadowMap.needsUpdate = true; for (const b of this.bulbs) b.shadow.needsUpdate = true; }
  }
  /** Câmera em uso: a comum ou a das vistas retas (fachadas e vista de cima), sem perspectiva. */
  private eye(aspect: number): THREE.Camera {
    const f = this.look.flat;
    if (!f || this.walking) return this.camera;
    const b = this.bounds();
    for (const l of this.levels) if (l.roof.visible && l.roof.children.length) b.union(new THREE.Box3().setFromObject(l.roof));
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const dir = { iso: [0.7, 0.75, 0.9], topo: [0, 1, 0], frente: [0, 0, 1], fundos: [0, 0, -1], esquerda: [-1, 0, 0], direita: [1, 0, 0] }[f];
    if (f === 'iso') {
      const r = s.length() / 2 / Math.min(1, aspect);
      Object.assign(this.ortho, { left: -r * aspect, right: r * aspect, top: r, bottom: -r });
      this.ortho.up.set(0, 1, 0);
      this.ortho.position.copy(c).add(new THREE.Vector3(...(dir as [number, number, number])).multiplyScalar(60));
      this.ortho.lookAt(c);
      this.ortho.updateProjectionMatrix();
      return this.ortho;
    }
    const w = f === 'topo' || f === 'frente' || f === 'fundos' ? s.x : s.z, h = f === 'topo' ? s.z : s.y;
    const half = Math.max(h / 2, w / 2 / aspect) * 1.16;
    Object.assign(this.ortho, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    this.ortho.up.set(0, f === 'topo' ? 0 : 1, f === 'topo' ? -1 : 0);
    this.ortho.position.copy(c).add(new THREE.Vector3(...(dir as [number, number, number])).multiplyScalar(80));
    this.ortho.lookAt(c);
    this.ortho.updateProjectionMatrix();
    return this.ortho;
  }
  /** Cômodo de cada móvel, para saber o que as paredes escondem. */
  private cells(i: Item): number[] {
    this.view ??= this.plan();
    const at = [{ x: i.x, y: i.y }, ...outline(i)], out = new Set(at.map((p) => this.view!.faces.findIndex((f) => inFace(p, f.face))));
    return [...out];
  }
  private plan() { const floor = this.level.floor, faces = roomFaces(floor), n = this.levels.indexOf(this.level); return { floor, faces, gaps: gaps(floor, faces.map((f) => f.face)), holes: slabHoles(floor, this.levels[n - 1]?.floor).length > 0 || (!!this.levels[n + 1] && slabHoles(this.levels[n + 1].floor, floor).length > 0) }; }
  /** Refaz os lotes se algo mudou e escolhe o que desenhar para a câmera. */
  private sort(cam: THREE.Camera, mirror?: number) {
    if (this.dirty) {
      this.dirty = false;
      this.scene.updateMatrixWorld();
      this.batch.sync(this.levels.map((l) => l.root), (id) => {
        const n = this.levels.findIndex((l) => l.items.has(id)), i = this.levels[n]?.items.get(id)?.i;
        return { level: n, cells: i && this.levels[n] === this.level ? this.cells(i) : null, still: !!i && id !== this.selected && !this.swings.length, key: i ? JSON.stringify({ ...i, id: 0, x: 0, y: 0, elev: 0, group: 0 }) : id };
      });
    }
    let hidden: ((u: { cells: number[] | null }) => boolean) | undefined;
    if (this.walking && cam === this.camera && !this.swings.length) {
      this.view ??= this.plan();
      const p = this.camera.position, eye = { x: p.x / M, y: p.z / M }, faces = this.view.faces.map((f) => f.face);
      // Fora de um cômodo, ou no alto (câmera salva), não há parede para confiar.
      if (faces.some((f) => inFace(eye, f)) && p.y < (this.level.y + this.level.floor.height) * M && p.y > this.level.y * M) {
        const seen = inSight(eye, faces, this.view.gaps), others = this.view.holes || seen.has(OUT);
        hidden = (u) => (u.cells ? !u.cells.some((c) => seen.has(c)) : !others);
      }
    }
    this.batch.cull({ cam, height: this.renderer.domElement.height, hidden, cards: true, mirror });
    if (this.batch.cards.waiting) this.batch.cards.shoot(this.renderer, { sun: this.sun, hemi: this.hemi, env: this.env, envK: this.scene.environmentIntensity });
  }

  private paint(cam: THREE.Camera) {
    const r = this.renderer, clip = r.clippingPlanes;
    if (!clip.length) { r.render(this.scene, cam); return; }
    // O corte vale só para a casa: o terreno é desenhado antes, inteiro.
    const back = this.scene.background, on = this.levels.map((l) => l.root.visible), dome = this.sky.dome.visible;
    const house = (v: boolean) => { this.levels.forEach((l, i) => { l.root.visible = v && on[i]; }); this.batch.group.visible = v; };
    house(false);
    r.clippingPlanes = [];
    r.render(this.scene, cam);
    house(true);
    r.clippingPlanes = clip;
    this.ground.visible = false; this.scene.background = null; this.sky.dome.visible = false; r.autoClear = false;
    r.render(this.scene, cam);
    r.autoClear = true; this.scene.background = back; this.ground.visible = true; this.sky.dome.visible = dome;
  }

  /** Desenha um quadro. `sample` 0 é o de movimento; os outros afinam a imagem parada. */
  private render(aspect = this.camera.aspect, sample = 0, blur = false) {
    const { level, fx, scale } = useQuality.getState();
    const cam = this.eye(aspect) as THREE.PerspectiveCamera | THREE.OrthographicCamera, rest = sample > 0;
    this.hideNear(cam);
    if (!rest) { this.settle(); this.sort(cam, this.fx && fx.mirror ? this.level.y * M : undefined); }
    if (!this.fx) { if (!this.busy) this.sharp(this.moving || blur ? scale : 1); this.paint(cam); return; }
    const flat = cam !== this.camera, rich = level === 'alto' || rest;
    refract(rich && fx.glass && !flat);
    const undo = rest ? this.jitter(cam, sample, fx.focus) : null;
    if (rich && fx.mirror && !flat && !this.renderer.clippingPlanes.length) {
      const lines = [this.outline.visible, this.halo.visible];
      this.fx.reflect(this.scene, this.camera, (this.level.y + 1.2) * M, () => { this.outline.visible = this.halo.visible = false; }, () => { [this.outline.visible, this.halo.visible] = lines; });
    } else shared.hdMirrorOn.value = 0;
    this.fx.render({ cam, draw: () => this.paint(cam), sun: this.sun, lamps: this.near(), level, fx, inside: this.walking, night: this.night, exposure: this.renderer.toneMappingExposure, sample, blur: blur && fx.blur && !flat, scale });
    undo?.();
  }
  /** No nível leve, o aparelho lento desenha com menos pontos só enquanto a câmera anda. */
  private sharp(k: number) {
    const v = Math.min(devicePixelRatio, RATIO[this.detail]) * k;
    if (Math.abs(this.renderer.getPixelRatio() - v) > 0.01) this.renderer.setPixelRatio(v);
  }
  /** Lâmpadas mais perto da câmera, para o brilho no ar. */
  private near() { const p = this.camera.position; return [...this.bulbs].sort((a, b) => a.position.distanceToSquared(p) - b.position.distanceToSquared(p)).slice(0, 6); }

  /** Desloca um pouco a câmera (foco e bordas) e o sol (penumbra) para uma amostra. Devolve como desfazer a câmera. */
  private jitter(cam: THREE.PerspectiveCamera | THREE.OrthographicCamera, n: number, focus: number) {
    const e = cam.projectionMatrix.elements, w = this.canvas.width, h = this.canvas.height, back = cam.position.clone(), persp = cam === this.camera;
    const jx = (2 * (halton(n, 2) - 0.5)) / w, jy = (2 * (halton(n, 3) - 0.5)) / h;
    // Com um item escolhido a pessoa está editando: tudo fica em foco.
    if (persp && focus > 0 && (!this.selected || this.walking)) {
      const a = halton(n, 5) * Math.PI * 2, r = Math.sqrt(halton(n, 7)) * focus * (this.walking ? 0.016 : this.focus * 0.0035), dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      cam.position.addScaledVector(right, dx).addScaledVector(up, dy);
      e[8] -= (e[0] * dx) / this.focus; e[9] -= (e[5] * dy) / this.focus;
    }
    if (persp) { e[8] += jx; e[9] += jy; } else { e[12] += jx; e[13] += jy; }
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    const c = this.sun.target.position, R = this.sunAt0.distanceTo(c), a = halton(n, 3) * Math.PI * 2, q = Math.sqrt(halton(n, 2)) * R * 0.022, dir = this.sunAt0.clone().sub(c).normalize(), x = new THREE.Vector3(0, 1, 0.01).cross(dir).normalize(), y = new THREE.Vector3().crossVectors(dir, x);
    this.sun.position.copy(this.sunAt0).addScaledVector(x, Math.cos(a) * q).addScaledVector(y, Math.sin(a) * q);
    this.sun.updateMatrixWorld();
    this.shifted = true;
    this.renderer.shadowMap.needsUpdate = true;
    return () => { cam.position.copy(back); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  }
  /** Devolve o sol ao lugar depois das amostras. */
  private settle() {
    if (!this.shifted) return;
    this.shifted = false;
    this.sun.position.copy(this.sunAt0);
    this.sun.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
  }
  /** Distância do que está no meio da tela, que é onde fica o foco. */
  private measureFocus() {
    this.ray.layers.enable(HIDDEN);
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hit = this.ray.intersectObjects(this.levels.map((l) => l.root), true).find((k) => { for (let o: THREE.Object3D | null = k.object; o; o = o.parent) if (!o.visible) return false; return true; });
    this.focus = Math.max(0.5, hit?.distance ?? (this.walking ? 5 : this.camera.position.distanceTo(this.orbit.target)));
  }

  /** Algo mudou: desenha de novo e, quando tudo parar, afina a imagem. */
  draw() { this.moving = true; this.sample = 0; this.wake(); }
  private wake() {
    clearTimeout(this.calm);
    if (this.frame || this.busy) return;
    this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (t: number) => {
    this.frame = 0;
    if (this.moving) {
      this.moving = false;
      let more = false;
      if (this.walking) {
        const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0.016;
        more = this.stepBody(dt);
        this.aim(dt);
        if (this.third && this.puppet && this.reach3 < 2.6 && this.reach3 !== this.reachWas) more = true;
        this.reachWas = this.reach3;
        this.ev.onWalk({ x: Math.round(this.body.x), y: Math.round(this.body.y), yaw: this.yaw });
        this.tell(this.actions());
      }
      this.last = more ? t : 0;
      if (this.swingStep(t)) more = true;
      if (this.stamp) measure(t - this.stamp);
      this.stamp = t;
      this.lastMove = t;
      this.render(this.camera.aspect, 0, !this.third);
      this.dust(t);
      if (more) this.draw();
      else if (!this.moving) { clearTimeout(this.calm); this.calm = window.setTimeout(() => { this.stamp = 0; if (this.moving) return; if (this.fx) { this.measureFocus(); this.wake(); } else if (useQuality.getState().scale < 1) this.render(); }, CALM); }
      return;
    }
    if (!this.fx) return;
    if (this.sample < STILL[this.detail]) { this.render(this.camera.aspect, ++this.sample); this.dust(t); this.wake(); return; }
    // Imagem pronta: daqui em diante só a poeira se mexe, por cima dela, e por pouco tempo.
    if (this.dusty && t - this.lastMove < DRIFT * 1000) { this.fx.show(); this.dust(t); this.wake(); }
  };
  private reachWas = 0;
  private get dusty() { return this.walking && !this.night && useQuality.getState().fx.rays && !matchMedia('(prefers-reduced-motion: reduce)').matches; }
  private dust(t: number) { if (this.fx && this.dusty) this.fx.motes(this.camera, this.sun, t / 1000); }

  /** Números do último quadro, para medir o desempenho. */
  get stats() { return { ...this.batch.stats, calls: this.renderer.info.render.calls, level: this.detail, sample: this.sample }; }

  /* ---------- Câmeras, fotos e vídeo ---------- */

  getCam(): Omit<Cam, 'id' | 'name'> {
    const p = this.camera.position, t = this.walking ? p.clone().add(new THREE.Vector3(0, 0, -2).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'))) : this.orbit.target;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    // O cômodo isolado fica no chão; a câmera é guardada na altura em que ele está na casa.
    const up = this.lift;
    return { floorId: this.active, p: [r(p.x), r(p.y + up), r(p.z)], t: [r(t.x), r(t.y + up), r(t.z)], fov: this.camera.fov, ...(this.walking ? { walk: true } : {}) };
  }
  /** Leva a câmera a um ponto salvo. O modo de passeio já deve estar ligado ou desligado conforme a câmera. */
  goCam(c: Pick<Cam, 'p' | 't' | 'fov'>) {
    const p = new THREE.Vector3(...c.p), t = new THREE.Vector3(...c.t);
    p.y -= this.lift; t.y -= this.lift;
    this.target = null;
    this.fx?.jump();
    this.camera.position.copy(p);
    this.camera.fov = c.fov;
    this.camera.updateProjectionMatrix();
    if (this.walking) {
      const d = t.sub(p).normalize();
      this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      const z = p.y / M - this.look.eye;
      this.body = { x: p.x / M, y: p.z / M, z: this.space().ground(p.x / M, p.z / M, z)?.z ?? z };
      this.rise = this.body.z; this.rise0 = true; this.here = this.active; this.halt();
    } else { this.orbit.target.copy(t); this.orbit.update(); }
    this.draw();
  }
  private get lift() { return this.walking ? 0 : (this.look.iso?.lift ?? 0) * M; }
  get fov() { return this.camera.fov; }
  setFov(v: number) { this.camera.fov = v; this.camera.updateProjectionMatrix(); this.draw(); }

  private async offscreen<T>(w: number, h: number, fn: () => Promise<T>): Promise<T> {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.calm);
    this.frame = 0;
    this.busy = true;
    this.stamp = 0;
    this.dirty = true;
    this.outline.visible = this.halo.visible = false;
    const ratio = this.renderer.getPixelRatio();
    try {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      return await fn();
    } finally {
      this.busy = false;
      this.renderer.setPixelRatio(ratio);
      this.mark();
      this.resize();
    }
  }
  private blob = () => new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, 'image/png'));

  photo(w: number, h: number): Promise<Blob | null> {
    return this.offscreen(w, h, async () => {
      this.measureFocus();
      this.render(w / h);
      // Um respiro a cada amostra, para o celular não travar numa foto grande.
      for (let i = 1; this.fx && i <= 24; i++) { await new Promise((ok) => setTimeout(ok)); this.render(w / h, i); }
      this.fx?.show();
      this.dust(performance.now());
      return this.blob();
    });
  }

  /**
   * Foto realista: soma muitas imagens, cada uma com o sol um pouco deslocado e a luz do céu vindo de um lado,
   * o que dá sombras macias, cantos escurecidos e bordas lisas.
   */
  async realPhoto(w: number, h: number, passes: number, progress: (v: number) => void): Promise<Blob | null> {
    return this.offscreen(w, h, async () => {
      const sum = new Uint32Array(w * h * 3), cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d', { willReadFrequently: true })!, base = this.sun.position.clone(), c = this.sun.target.position, R = base.distanceTo(c);
      const hemi = this.hemi.intensity, env = this.scene.environmentIntensity, cam = this.eye(w / h) as THREE.PerspectiveCamera;
      this.scene.add(this.dome, this.dome.target);
      this.dome.castShadow = true;
      this.dome.shadow.mapSize.set(1024, 1024); this.dome.shadow.bias = -0.0006; this.dome.shadow.normalBias = 0.04;
      // Parte da luz do céu passa a vir de um ponto por vez, com sombra.
      this.dome.intensity = env * 1.9;
      this.scene.environmentIntensity = env * 0.45;
      try {
        for (let i = 0; i < passes; i++) {
          const u = halton(i, 2), v = halton(i, 3), a = u * Math.PI * 2, y = Math.sqrt(1 - v * 0.96), q = Math.sqrt(1 - y * y);
          this.dome.position.set(c.x + Math.cos(a) * q * R, c.y + y * R, c.z + Math.sin(a) * q * R);
          this.sun.position.copy(base).add(new THREE.Vector3(halton(i, 5) - 0.5, halton(i, 7) - 0.5, u - 0.5).multiplyScalar(R * 0.05));
          cam.setViewOffset(w, h, halton(i, 5) - 0.5, v - 0.5, w, h);
          this.dome.updateMatrixWorld(); this.sun.updateMatrixWorld();
          this.renderer.shadowMap.needsUpdate = true;
          this.render(w / h);
          g.drawImage(this.canvas, 0, 0);
          const d = g.getImageData(0, 0, w, h).data;
          for (let k = 0, m = 0; k < d.length; k += 4, m += 3) { sum[m] += d[k]; sum[m + 1] += d[k + 1]; sum[m + 2] += d[k + 2]; }
          progress((i + 1) / passes);
          await new Promise((ok) => setTimeout(ok));
        }
      } finally {
        cam.clearViewOffset();
        this.dome.removeFromParent(); this.dome.target.removeFromParent();
        this.dome.intensity = 0;
        this.hemi.intensity = hemi; this.scene.environmentIntensity = env;
        this.sun.position.copy(base); this.sun.updateMatrixWorld();
        this.stale();
      }
      const out = g.createImageData(w, h);
      for (let k = 0, m = 0; k < out.data.length; k += 4, m += 3) { out.data[k] = sum[m] / passes; out.data[k + 1] = sum[m + 1] / passes; out.data[k + 2] = sum[m + 2] / passes; out.data[k + 3] = 255; }
      g.putImageData(out, 0, 0);
      return new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/png'));
    });
  }

  /** Foto 360° (equirretangular) a partir do ponto onde a pessoa está, ou do meio do andar. */
  panorama(w: number): Promise<Blob | null> {
    return this.offscreen(w, w / 2, async () => {
      const rt = new THREE.WebGLCubeRenderTarget(Math.min(2048, w / 2), { type: THREE.HalfFloatType });
      const cube = new THREE.CubeCamera(0.05, 400, rt);
      if (this.walking) cube.position.copy(this.camera.position);
      else { const r = roomFaces(this.level.floor).sort((a, b) => b.face.area - a.face.area)[0]?.room; cube.position.set((r?.x ?? 0) * M, (this.level.y + this.look.eye) * M, (r?.y ?? 0) * M); }
      const tops = this.levels.map((l) => l.ceiling.visible);
      this.levels.forEach((l) => { l.ceiling.visible = true; });
      // Seis vistas, para todos os lados: nada pode ficar de fora.
      this.settle(); refract(false); shared.hdMirrorOn.value = 0;
      this.dirty = true; this.sort(this.camera); this.batch.cull(null);
      const bg = this.scene.background, fog = this.scene.fog;
      if (this.fx && !this.sky.dome.visible && bg instanceof THREE.Color) this.scene.background = unmap(this.haze);
      cube.updateMatrixWorld();
      cube.update(this.renderer, this.scene);
      this.scene.background = bg; this.scene.fog = fog; this.dirty = true;
      this.levels.forEach((l, i) => { l.ceiling.visible = tops[i]; });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { t: { value: rt.texture } }, depthTest: false,
        vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `uniform samplerCube t; varying vec2 v;
          void main() { float a = (v.x - .5) * 6.2831853, b = (v.y - .5) * 3.14159265; gl_FragColor = textureCube(t, vec3(-sin(a) * cos(b), sin(b), -cos(a) * cos(b)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`,
      }));
      const s = new THREE.Scene(), clip = this.renderer.clippingPlanes;
      s.add(quad);
      this.renderer.clippingPlanes = [];
      this.renderer.render(s, new THREE.Camera());
      this.renderer.clippingPlanes = clip;
      const b = await this.blob();
      quad.geometry.dispose(); quad.material.dispose(); rt.dispose();
      return b;
    });
  }

  /** Grava um voo pelas câmeras salvas ou, sem pelo menos duas, uma volta em torno da casa. */
  async video(cams: Cam[], seconds: number, progress: (v: number) => void): Promise<Blob | null> {
    const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm'].find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
    if (!type || !this.canvas.captureStream) return null;
    const land = this.camera.aspect >= 1, back = { p: this.camera.position.clone(), t: this.orbit.target.clone(), fov: this.camera.fov };
    return this.offscreen(land ? 1280 : 720, land ? 720 : 1280, async () => {
      const stream = this.canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 }), parts: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      const done = new Promise<void>((ok) => { rec.onstop = () => ok(); });
      const fly = cams.length > 1, v = (l: 'p' | 't') => new THREE.CatmullRomCurve3(cams.map((c) => new THREE.Vector3(...c[l])), false, 'centripetal');
      const P = fly ? v('p') : null, T = fly ? v('t') : null, off = back.p.clone().sub(back.t);
      const ceil = this.levels.map((l) => l.ceiling.visible);
      rec.start(250);
      const t0 = performance.now();
      try {
        for (;;) {
          const k = Math.min(1, (performance.now() - t0) / 1000 / seconds), e = fly ? k * k * (3 - 2 * k) : k;
          if (P && T) {
            const seg = Math.min(cams.length - 1.001, e * (cams.length - 1)), i = Math.floor(seg), f = seg - i;
            this.camera.position.copy(P.getPoint(e)); this.camera.lookAt(T.getPoint(e));
            this.camera.fov = cams[i].fov + (cams[i + 1].fov - cams[i].fov) * f;
            this.camera.updateProjectionMatrix();
            // Por dentro da casa a câmera vê o forro; por fora ele atrapalharia.
            const top = this.levels.at(-1)!;
            const inside = this.camera.position.y < (top.y + top.floor.height) * M;
            if (this.levels.some((l) => l.ceiling.visible !== inside)) { this.levels.forEach((l) => { l.ceiling.visible = inside; }); this.stale(); }
          } else { this.camera.position.copy(back.t).add(off.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), e * Math.PI * 2)); this.camera.lookAt(back.t); }
          this.render(this.camera.aspect, 0, true);
          progress(k);
          if (k >= 1) break;
          await new Promise((ok) => requestAnimationFrame(ok));
        }
      } finally {
        rec.stop();
        await done;
        stream.getTracks().forEach((t) => t.stop());
        this.levels.forEach((l, i) => { l.ceiling.visible = ceil[i]; });
        this.camera.position.copy(back.p); this.camera.fov = back.fov;
        if (!this.walking) this.orbit.update();
      }
      return new Blob(parts, { type: type.split(';')[0] });
    });
  }

  /** Casa inteira em um arquivo 3D, em metros. */
  async model(kind: 'glb' | 'obj' | 'stl'): Promise<Blob> {
    const root = new THREE.Group(), made = new Map<string, { geo: THREE.BufferGeometry; mt: THREE.Material }>();
    for (const l of this.levels) { const c = l.root.clone(true); root.add(c); }
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.userData.out || o.userData.shy) o.visible = true; o.userData = {}; const m = o as THREE.Mesh; if (!m.isMesh) return;
      // A mesma malha na mesma cor vai uma vez só para o arquivo.
      const base = m.material as THREE.MeshStandardMaterial, key = `${m.geometry.id}|${base.uuid}`;
      let k = made.get(key);
      if (!k) { const geo = unpack(m.geometry); geo.deleteAttribute('hdO'); let mt: THREE.Material = base; if (base.color && plainInk(geo, base.color)) { mt = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: base.roughness ?? 1, metalness: base.metalness ?? 0, transparent: base.transparent, opacity: base.opacity, side: base.side }); } made.set(key, (k = { geo, mt })); }
      m.geometry = k.geo; m.material = k.mt; });
    if (kind === 'glb') { const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'); return new Blob([await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer], { type: 'model/gltf-binary' }); }
    if (kind === 'obj') { const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js'); return new Blob([new OBJExporter().parse(root)], { type: 'text/plain' }); }
    const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
    return new Blob([new STLExporter().parse(root, { binary: true }) as unknown as BlobPart], { type: 'model/stl' });
  }

  /**
   * Casa no ambiente real, pela câmera de um celular com ARCore. Toque no chão para colocar.
   * Pequena, cabe em cima da mesa; grande, dá para andar dentro.
   */
  async ar(size: 'maquete' | 'real', overlay: HTMLElement, onEnd: () => void) {
    const xr = this.renderer.xr, session = await navigator.xr!.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay } } as XRSessionInit);
    cancelAnimationFrame(this.frame); this.frame = 0;
    this.busy = true;
    // A câmera do celular desenha direto, sem lotes nem pós-processamento.
    clearTimeout(this.calm); this.settle(); this.batch.clear(); refract(false); shared.hdMirrorOn.value = 0; this.scene.matrixWorldAutoUpdate = true; this.sky.dome.visible = false;
    const b = this.bounds(), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), k = size === 'real' ? 1 : 0.6 / Math.max(s.x, s.z);
    // A casa inteira vira filha de um grupo que é encolhido e levado ao ponto tocado.
    const home = new THREE.Group(), place = new THREE.Group();
    for (const l of this.levels) home.add(l.root);
    home.position.set(-c.x, -this.level.y * M, -c.z);
    place.add(home); place.scale.setScalar(k); place.visible = false;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2b632' }));
    ring.visible = false; ring.matrixAutoUpdate = false;
    this.scene.add(place, ring);
    const back = this.scene.background, fog = this.scene.fog, shadow = this.sun.castShadow;
    this.scene.background = null; this.scene.fog = null; this.ground.visible = false; this.outline.visible = this.halo.visible = false; this.sun.castShadow = false;
    this.renderer.clippingPlanes = [];
    let source: XRHitTestSource | null = null;
    const finish = () => {
      this.renderer.setAnimationLoop(null);
      source?.cancel();
      xr.enabled = false;
      for (const l of this.levels) this.scene.add(l.root);
      place.removeFromParent(); ring.removeFromParent(); ring.geometry.dispose();
      this.scene.background = back; this.scene.fog = fog; this.ground.visible = true; this.sun.castShadow = shadow;
      this.scene.matrixWorldAutoUpdate = false; this.paintSky(); this.stale();
      this.busy = false;
      this.setCut(); this.mark(); this.resize();
      onEnd();
    };
    session.addEventListener('end', finish);
    session.addEventListener('select', () => { if (!ring.visible) return; place.position.setFromMatrixPosition(ring.matrix); place.visible = true; });
    try {
      xr.enabled = true;
      xr.setReferenceSpaceType('local');
      await xr.setSession(session);
      source = (await session.requestHitTestSource!({ space: await session.requestReferenceSpace('viewer') })) ?? null;
    } catch (e) { await session.end(); throw e; }
    this.renderer.setAnimationLoop((_, frame) => {
      const space = xr.getReferenceSpace(), hit = frame && source && space ? frame.getHitTestResults(source)[0]?.getPose(space) : null;
      ring.visible = !!hit;
      if (hit) ring.matrix.fromArray(hit.transform.matrix);
      this.renderer.render(this.scene, this.camera);
    });
    return () => void session.end();
  }

  dispose() {
    cancelAnimationFrame(this.frame); clearTimeout(this.calm);
    this.warming?.(); this.puppet?.dispose(); this.batch.dispose(); this.fx?.dispose(); this.sky.dispose(); this.bulbs.forEach((b) => b.dispose()); refract(false);
    this.off.forEach((f) => f());
    this.orbit.dispose();
    this.levels.forEach((l) => drop(l.root));
    this.renderer.dispose();
  }
}
