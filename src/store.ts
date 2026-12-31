import { overStair } from './model/access';
import { create } from 'zustand';
import { produce } from 'immer';
import type { Area, AreaKind, Dim, Floor, Item, Label, Line, LineKind, Note, OpeningKind, Prefs, Project, Pt, Roof, RoofExtra, RoofExtraKind, Room, Selection, Wall, Opening } from './model/types';
import { PREFS, ROOF, uid } from './model/types';
import { addWall, inFace, lerp, project as onto, roomFaces, syncRooms, unit } from './model/geometry';
import { itemDef } from './model/catalog';
import { transformFloor, transformPieces, turn } from './model/arrange';
import { fitHeight } from './model/beams';
import { besideOnRoof, levelOf, piecesOf, placeOnRoof, ROOF_EXTRAS, roofLevels, settleRoof, isAccess } from './model/roof';
import { setUnits } from './ui/format';
import { chosenWalls, editCopy, itemsInRoom, removeRoom, takeChosen } from './model/edit';
import { facing, linkAligned, type LinkMode, linkWalls, syncLinks, unlink } from './model/links';
import { flash } from './ui/dialog';
import { newFloor, newItem } from './model/templates';
import { inRoom, onlyRoom } from './model/onlyRoom';
import { asVariant } from './model/variants';
import { rehug } from './model/hug';
import { isOpen, opened, toggled } from './model/moves';
import { canOpen, openness } from './model/openings';

export type Tool = 'mover' | 'comodo' | 'parede' | 'abertura' | 'cota' | 'trena' | 'texto' | 'nota' | 'linha' | 'area' | 'varios' | 'escala' | 'fundo';
export type Panel = 'catalogo' | 'menu' | 'mais' | 'exibir' | 'cena' | null;

interface EditorState {
  project: Project | null;
  floorId: string;
  view: '2d' | '3d';
  /** Planta e 3D lado a lado, em telas largas. */
  split: boolean;
  tool: Tool;
  openingKind: OpeningKind;
  /** Modelo da próxima porta ou janela, e cobogó que vai tomar a parede inteira. */
  openingStyle?: string;
  cobogo?: string;
  lineKind: LineKind;
  areaKind: AreaKind;
  /** A próxima parede desenhada é uma divisória invisível. */
  ghostWall: boolean;
  /** Vista do telhado aberta, a peça que o próximo toque coloca e a vista para onde voltar. */
  roofing: boolean;
  roofKind: RoofExtraKind | null;
  roofFrom: '2d' | '3d';
  roofFloor: string;
  /** Aba do painel do telhado. */
  roofTab: 'pecas' | 'tipo' | 'onde';
  /** Móvel que será trocado pelo próximo escolhido no catálogo. */
  replacing: string | null;
  /** Peça escolhida no catálogo: `lugar` enquanto falta colocar, depois o id dela. Ao fechar os ajustes, o catálogo volta. */
  shopping: string | null;
  selection: Selection;
  panel: Panel;
  past: Project[];
  future: Project[];
  gesture: Project | null;
  /** Centro da vista atual, onde entram os móveis novos. */
  center: { x: number; y: number };
  /** Cômodo visto sozinho, na planta e no 3D. Não faz parte do projeto. */
  isolated: string | null;
  /** Lugar pedido para o próximo item do catálogo, como o vão embaixo de uma escada. Vale até o catálogo fechar. */
  spot: { x: number; y: number; rot: number } | null;
}

export const useEditor = create<EditorState>(() => ({
  project: null, floorId: '', view: '2d', split: false, tool: 'mover', openingKind: 'porta', lineKind: 'cerca', areaKind: 'grama', ghostWall: false, roofing: false, roofKind: null, roofFrom: '2d', roofFloor: '', roofTab: 'pecas', replacing: null, shopping: null, selection: null, panel: null,
  past: [], future: [], gesture: null, center: { x: 0, y: 0 }, spot: null, isolated: null,
}));

const get = useEditor.getState;
const set = useEditor.setState;
const LIMIT = 80;

export const currentFloor = (s: EditorState): Floor => s.project!.floors.find((f) => f.id === s.floorId) ?? s.project!.floors[0];
export const useFloor = () => useEditor(currentFloor);

/* ---------- Cômodo isolado ---------- */

/** Cômodo isolado que vale agora: some da conta se ele deixou de existir, como num Desfazer. */
export const isolatedRoom = (s: EditorState) => (s.isolated && s.project && !s.roofing && currentFloor(s).rooms.some((r) => r.id === s.isolated) ? s.isolated : null);
/** O andar como aparece na tela: inteiro ou só com o cômodo isolado. Edições partem sempre de `currentFloor`. */
export const shownFloor = (s: EditorState): Floor => { const id = isolatedRoom(s); return id ? onlyRoom(currentFloor(s), id, selectedItems(s)) : currentFloor(s); };
/** Com um cômodo isolado, os móveis não saem dele: do lado de fora sumiriam da vista. */
export const staysIn = (p: Pt) => { const s = get(), id = isolatedRoom(s); return !id || inRoom(currentFloor(s), id, p); };
/** Isola um cômodo. Sem dizer qual, vale o escolhido, o que está no meio da tela ou o maior. */
export function isolateRoom(id?: string) {
  const s = get(), faces = roomFaces(currentFloor(s));
  const hit = faces.find((f) => f.room.id === (id ?? s.selection?.id)) ?? faces.find((f) => inFace(s.center, f.face)) ?? [...faces].sort((a, b) => b.face.area - a.face.area)[0];
  if (!hit) { flash('Este andar ainda não tem um cômodo fechado por paredes.'); return; }
  set({ isolated: hit.room.id, selection: null, panel: null, tool: 'mover', replacing: null });
}
export const showAll = () => set({ isolated: null, selection: null });
/** Passa para o cômodo seguinte ou anterior do andar. */
export function nextRoom(by: 1 | -1) {
  const s = get(), l = roomFaces(currentFloor(s)), n = l.findIndex((f) => f.room.id === s.isolated);
  if (l.length) set({ isolated: l[(n + by + l.length) % l.length].room.id, selection: null });
}
// Trocar de andar, de projeto ou ir para o telhado mostra a casa toda; ferramentas que mexem fora do cômodo também.
useEditor.subscribe((s, old) => {
  if (s.isolated && (s.floorId !== old.floorId || s.project?.id !== old.project?.id || s.roofing || s.tool === 'comodo' || s.tool === 'fundo' || s.tool === 'escala')) set({ isolated: null });
});

export const prefsOf = (p: Project | null): Prefs => ({ ...PREFS, ...p?.prefs });
let lastPrefs: Project['prefs'] | null = null, lastFull = PREFS;
/** Preferências do projeto, com o mesmo objeto enquanto nada muda. */
export const usePrefs = () => useEditor((s) => {
  if (s.project?.prefs !== lastPrefs) { lastPrefs = s.project?.prefs; lastFull = prefsOf(s.project); }
  return lastPrefs === undefined ? PREFS : lastFull;
});
useEditor.subscribe((s, old) => { if (s.project?.prefs !== old.project?.prefs) setUnits(prefsOf(s.project).units); });

/** Muda algo que não deve entrar no desfazer, como preferências de tela, luz e câmeras. */
export function editQuiet(fn: (p: Project) => void) {
  const { project } = get();
  if (project) set({ project: { ...produce(project, (d) => { fn(d); }), updatedAt: Date.now() } });
}
export const setPrefs = (v: Partial<Prefs>) => editQuiet((p) => { p.prefs = { ...p.prefs, ...v }; });

export function openProject(saved: Project) {
  // Projetos antigos podem ter o telhado preso num andar que deixou de ser o último.
  const project = produce(saved, (d) => { roofOnTop(d); });
  setUnits(prefsOf(project).units);
  set({ project, floorId: project.floors[0].id, view: '2d', tool: 'mover', selection: null, panel: null, past: [], future: [], gesture: null });
}
export const closeProject = () => set({ project: null, selection: null, panel: null, past: [], future: [], gesture: null });

/** Campo que está disparando a mudança agora, e o último passo de desfazer que ele abriu. */
let field: EventTarget | null = null;
let burst: { field: EventTarget; base: Project; at: number } | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('input', (e) => { field = e.target; }, true);
  window.addEventListener('input', () => { field = null; });
}

/** Altera o projeto. Dentro de um gesto (arrastar), tudo vira um único passo de desfazer. */
export function editProject(fn: (p: Project) => void, after?: (next: Project, base: Project) => Project | null): boolean {
  const { project, gesture, past } = get();
  if (!project) return false;
  const made = produce(project, (d) => { fn(d); });
  if (made === project) return true;
  const next = after ? after(made, gesture ?? project) : made;
  if (!next) return false;
  const stamped = { ...next, updatedAt: Date.now() };
  if (gesture) { set({ project: stamped }); return true; }
  // Digitar um nome ou correr um controle dispara dezenas de mudanças seguidas: valem um passo só.
  const now = Date.now(), again = field && burst && burst.field === field && now - burst.at < 1500 && past.at(-1) === burst.base;
  const base = again ? burst!.base : project;
  burst = field ? { field, base, at: now } : null;
  set(again ? { project: stamped, future: [] } : { project: stamped, past: [...past, base].slice(-LIMIT), future: [] });
  return true;
}

let warned = 0;
/** Edita o andar atual e leva a mudança para as paredes ligadas dos outros. Falso quando lá não há espaço, e aí nada muda. */
export function editFloor(fn: (f: Floor) => void, walls = false, mode?: LinkMode): boolean {
  const id = currentFloor(get()).id;
  return editProject((p) => {
    const f = p.floors.find((k) => k.id === id)!;
    fn(f);
    if (walls) syncRooms(f);
  }, (next, base) => {
    const r = syncLinks(base, next, id, mode);
    if ('project' in r) return r.project;
    if (Date.now() - warned > 4000) { warned = Date.now(); flash(`A parede ligada em ${r.stuck} não tem espaço para acompanhar.`); }
    return null;
  });
}

/** Refaz a edição a partir de `base`, o andar no começo do arraste. */
export function editFrom(base: Floor, fn: (f: Floor) => void): boolean {
  const { walls, openings, items, rooms } = editCopy(base, fn);
  return editFloor((f) => { Object.assign(f, { walls, openings, items, rooms }); });
}

export const beginGesture = () => { if (!get().gesture) set({ gesture: get().project }); };
export function endGesture(cancel = false) {
  const { gesture, project, past } = get();
  if (!gesture) return;
  if (cancel) set({ project: gesture, gesture: null });
  else if (project !== gesture) set({ gesture: null, past: [...past, gesture].slice(-LIMIT), future: [] });
  else set({ gesture: null });
}

function travel(from: 'past' | 'future', to: 'past' | 'future') {
  const s = get();
  const target = s[from].at(-1);
  if (!target || !s.project || s.gesture) return;
  const { prefs, sun, cams, prices, budget, folder, client, tasks, board, struct } = s.project;
  const project = { ...target, prefs, sun, cams, prices, budget, folder, client, tasks, board, struct, updatedAt: Date.now() };
  set({
    [from]: s[from].slice(0, -1), [to]: [...s[to], s.project], project, selection: null,
    floorId: project.floors.some((f) => f.id === s.floorId) ? s.floorId : project.floors[0].id,
  } as Partial<EditorState>);
}
export const undo = () => travel('past', 'future');
export const redo = () => travel('future', 'past');

export const select = (selection: Selection) => set({ selection });
// Escolher outra coisa ou mudar de ferramenta encerra a volta ao catálogo.
useEditor.subscribe((s) => {
  if (s.shopping && (s.shopping === 'lugar' ? s.tool !== 'abertura' && s.tool !== 'linha' && !s.roofKind && s.panel !== 'catalogo' : s.selection?.id !== s.shopping)) set({ shopping: null });
});
/** Escolhe o que acabou de ser colocado na planta. */
export const placed = (selection: NonNullable<Selection>) => set((s) => ({ tool: 'mover', selection, panel: null, shopping: s.shopping === 'lugar' ? selection.id : null }));
/** Fecha os ajustes, ou desiste de colocar. Quem veio do catálogo volta para ele. */
export function closeSelected() {
  const { shopping, tool } = get();
  // A linha em andamento só é guardada depois da troca de ferramenta, por isso ela ainda conta como em colocação.
  if (shopping) set({ tool: 'mover', selection: null, panel: 'catalogo', roofKind: null, shopping: tool === 'linha' ? 'lugar' : null });
  else if (tool !== 'mover') setTool('mover');
  else set({ selection: null, roofKind: null });
}
export const setTool = (tool: Tool) => set({ tool, selection: null, panel: null, replacing: null, roofKind: null });

useEditor.subscribe((s) => { if (s.spot && s.panel !== 'catalogo') set({ spot: null }); });
export function addItem(type: string, more: Partial<Item> = {}) {
  const { center, replacing, spot } = get();
  if (replacing) {
    const c = newItem(type, 0, 0);
    editFloor((f) => {
      const i = f.items.find((k) => k.id === replacing);
      if (!i) return;
      fitHeight(c, f);
      // O fundo continua encostado no mesmo lugar.
      const by = turn({ x: 0, y: (c.d - i.d) / 2 }, i.rot);
      Object.assign(i, c, { id: i.id, x: i.x + by.x, y: i.y + by.y, rot: i.rot, group: i.group, tint: undefined, img: undefined, asset: undefined, mod: undefined, open: undefined, label: undefined }, more);
    });
    set({ selection: { type: 'item', id: replacing }, replacing: null, tool: 'mover', panel: null });
    return;
  }
  const it = { ...newItem(type, Math.round((spot ?? center).x), Math.round((spot ?? center).y), spot?.rot), ...more };
  // Viga nova já encosta na laje e pilar novo já vai do chão ao teto, seja qual for a altura do andar.
  editFloor((f) => { if (!more.elev && !more.h) fitHeight(it, f); f.items.push(it); });
  set((s) => ({ selection: { type: 'item', id: it.id }, tool: 'mover', panel: null, shopping: s.panel === 'catalogo' ? it.id : null }));
}

/** Passeio pelas variantes: como o móvel era antes da primeira troca e como ficou na última. */
let trial: { was: Item; now: Item } | null = null;
/** Troca o móvel escolhido por outro do mesmo tipo. Ir e voltar entre modelos não o tira do lugar nem perde as medidas dele. */
export function swapItem(id: string, type: string) {
  const f = currentFloor(get()), i = f.items.find((k) => k.id === id);
  if (!i || i.type === type) return;
  // Se nada mudou desde a última troca, a conta parte sempre do móvel original.
  const was = trial?.now === i ? trial.was : i, next = was.type === type ? was : { ...asVariant(f, was, type) };
  if (next !== was) rehug(next, f);
  editFloor((d) => { d.items[d.items.findIndex((k) => k.id === id)] = next; });
  trial = { was, now: currentFloor(get()).items.find((k) => k.id === id)! };
}

type Extras = { labels: Label; notes: Note; dims: Dim; lines: Line; areas: Area };
export function addExtra<K extends keyof Extras>(key: K, value: Extras[K], pick = true) {
  editFloor((f) => { ((f[key] ??= []) as Extras[K][]).push(value); });
  const type = ({ labels: 'label', notes: 'note', dims: 'dim', lines: 'line', areas: 'area' } as const)[key];
  if (pick) placed({ type, id: value.id });
}

/** Móveis escolhidos: um só, vários ou o grupo do qual fazem parte. */
export function selectedItems(s = get()): string[] {
  const k = s.selection;
  if (k?.type === 'many') return k.ids;
  return k?.type === 'item' ? [k.id] : [];
}
/** Escolhe móveis, sempre levando o grupo inteiro. */
export function pickItems(ids: string[]) {
  const f = currentFloor(get()), groups = new Set(f.items.filter((i) => ids.includes(i.id) && i.group).map((i) => i.group));
  const all = f.items.filter((i) => ids.includes(i.id) || (i.group && groups.has(i.group))).map((i) => i.id);
  select(!all.length ? null : all.length === 1 ? { type: 'item', id: all[0] } : { type: 'many', id: 'many', ids: all });
}
export function toggleItem(id: string) {
  const now = selectedItems();
  const g = currentFloor(get()).items.find((i) => i.id === id)?.group;
  const mates = currentFloor(get()).items.filter((i) => i.id === id || (g && i.group === g)).map((i) => i.id);
  pickItems(now.includes(id) ? now.filter((k) => !mates.includes(k)) : [...now, ...mates]);
}

/** Muda todas as paredes escolhidas. `v` vale para o sentido da primeira; nas desenhadas ao contrário, os lados trocam. */
export function editWalls(v: Partial<Wall>) {
  const s = get().selection;
  if (s?.type !== 'wall') return;
  const now = chosenWalls(currentFloor(get()), s.id, s.pick);
  if (!now) return;
  editFloor((f) => {
    for (const w of takeChosen(f, s.id, s.pick)) {
      const back = !w.arc && (w.b.x - w.a.x) * (now.wall.b.x - now.wall.a.x) + (w.b.y - w.a.y) * (now.wall.b.y - now.wall.a.y) < 0;
      const own = { ...v };
      if (back) for (const [p, q] of [['colorA', 'colorB'], ['height', 'heightB']] as const) {
        const { [p]: x, [q]: y } = v;
        delete own[p]; delete own[q];
        if (p in v) Object.assign(own, { [q]: x });
        if (q in v) Object.assign(own, { [p]: y });
      }
      Object.assign(w, own);
    }
  }, now.partial || 'hidden' in v || 'thickness' in v);
  followWall();
}

/** Liga a parede escolhida à do andar vizinho. */
export function linkChosen(to: 'baixo' | 'cima') {
  const s = get().selection, p = get().project!, f = currentFloor(get()), now = s?.type === 'wall' && chosenWalls(f, s.id, s.pick);
  if (!s || !now) return;
  const r = linkWalls(p, f.id, (g) => takeChosen(g, s.id, s.pick), now, to);
  if ('why' in r) { flash(r.why === 'longe' ? `Não achei uma parede na mesma direção a menos de 1 m no andar de ${to}.` : 'A parede de cima não tem espaço para chegar até a de baixo.'); return; }
  editProject((d) => { d.floors = r.project.floors; });
  // Se a parede escolhida andou, a escolha vai junto.
  if (to === 'baixo' && s.pick) { const hit = facing(now, p.floors[p.floors.indexOf(f) - 1])!, d = unit(now.a, now.b); followWall({ x: -d.y * hit.off, y: d.x * hit.off }); } else followWall();
  flash(r.moved > 0.5 ? `Paredes ligadas. A de cima andou ${Math.round(r.moved)} cm para ficar sobre a de baixo.` : 'Paredes ligadas.');
}
export function linkAll() {
  let n = 0;
  editProject((d) => { n = linkAligned(d); });
  flash(n ? `${n} ${n === 1 ? 'parede ligada' : 'paredes ligadas'} com o andar de baixo.` : 'Nenhuma outra parede está exatamente em cima da de baixo.');
}
export function unlinkChosen() {
  const s = get().selection, now = s?.type === 'wall' && chosenWalls(currentFloor(get()), s.id, s.pick);
  if (now) editProject((d) => unlink(d, now.walls.flatMap((w) => (w.link ? [w.link] : []))));
}

/** Depois de dividir ou arrastar, a escolha passa para a parede que ficou no lugar do toque. */
export function followWall(by: Pt = { x: 0, y: 0 }) {
  const s = get().selection;
  if (s?.type !== 'wall' || !s.pick) return;
  const pick = { ...s.pick, at: { x: s.pick.at.x + by.x, y: s.pick.at.y + by.y } };
  const id = chosenWalls(currentFloor(get()), s.id, pick)?.wall.id;
  if (id) set({ selection: { ...s, id, pick } });
}

/** Passa da parede inteira para o trecho entre cruzamentos, e de volta. Diz se há o que alternar. */
export function pickRun(mode?: 'reta' | 'trecho'): boolean {
  const s = get().selection;
  if (s?.type !== 'wall') return false;
  const now = chosenWalls(currentFloor(get()), s.id, s.pick);
  if (!now || now.plain) return false;
  const at = s.pick?.at ?? { x: (now.wall.a.x + now.wall.b.x) / 2, y: (now.wall.a.y + now.wall.b.y) / 2 };
  set({ selection: { ...s, pick: { key: s.pick?.key ?? s.id, at, mode: mode ?? (now.now === 'reta' ? 'trecho' : 'reta') } } });
  return true;
}

export function removeSelected() {
  const s = get().selection;
  if (!s) return;
  if (s.type === 'room') { removeRoomNow(s.id, false); return; }
  editFloor((f) => {
    if (s.type === 'item' || s.type === 'many') { const ids = new Set(selectedItems()); f.items = f.items.filter((i) => !ids.has(i.id)); }
    if (s.type === 'opening') f.openings = f.openings.filter((o) => o.id !== s.id);
    if (s.type === 'roof' && f.roof) f.roof.extras = f.roof.extras?.filter((o) => o.id !== s.id);
    if (s.type === 'label') f.labels = f.labels?.filter((o) => o.id !== s.id);
    if (s.type === 'note') f.notes = f.notes?.filter((o) => o.id !== s.id);
    if (s.type === 'dim') f.dims = f.dims?.filter((o) => o.id !== s.id);
    if (s.type === 'line') f.lines = f.lines?.filter((o) => o.id !== s.id);
    if (s.type === 'area') f.areas = f.areas?.filter((o) => o.id !== s.id);
    if (s.type === 'wall') {
      const gone = new Set(takeChosen(f, s.id, s.pick).map((w) => w.id));
      f.walls = f.walls.filter((w) => !gone.has(w.id));
      f.openings = f.openings.filter((o) => !gone.has(o.wallId));
    }
  }, s.type === 'wall');
  closeSelected();
}

export function removeRoomNow(id: string, withItems: boolean) {
  editFloor((f) => removeRoom(f, id, withItems), true);
  select(null);
}

/* ---------- Copiar e colar (vale entre andares e projetos) ---------- */

interface Clip { items: Item[]; walls: Wall[]; openings: Opening[]; room?: Room; areas: Area[] }
let clip: Clip | null = null;
export const hasClip = () => !!clip;

export function copySelected() {
  const s = get().selection, f = get().project && currentFloor(get());
  if (!s || !f) return false;
  if (s.type === 'item' || s.type === 'many') clip = { items: f.items.filter((i) => selectedItems().includes(i.id)), walls: [], openings: [], areas: [] };
  else if (s.type === 'area') clip = { items: [], walls: [], openings: [], areas: f.areas!.filter((a) => a.id === s.id) };
  else if (s.type === 'room') {
    const hit = roomFaces(f).find((k) => k.room.id === s.id);
    if (!hit) return false;
    const { poly } = hit.face, near = (p: Pt) => poly.some((a, i) => onto(p, a, poly[(i + 1) % poly.length]).d < 1);
    const walls: Wall[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], w = f.walls.find((k) => onto(lerp(a, b, 0.5), k.a, k.b).d < 1);
      const { id: _i, a: _a, b: _b, arc: _r, link: _k, ...look } = w ?? { id: '', a, b, thickness: 15 } as Wall;
      // A cópia anda em volta do cômodo; se a parede ia no sentido contrário, os lados trocam.
      if (w && (w.b.x - w.a.x) * (b.x - a.x) + (w.b.y - w.a.y) * (b.y - a.y) < 0) {
        [look.colorA, look.colorB] = [look.colorB, look.colorA];
        if (look.heightB !== undefined) [look.height, look.heightB] = [look.heightB, look.height];
      }
      walls.push({ ...look, id: uid(), a: { ...a }, b: { ...b } });
    });
    const openings = f.openings.flatMap((o) => {
      const w = f.walls.find((k) => k.id === o.wallId)!, c = lerp(w.a, w.b, o.t);
      if (!near(c)) return [];
      const to = walls.find((k) => onto(c, k.a, k.b).d < 1);
      if (!to) return [];
      const turned = (w.b.x - w.a.x) * (to.b.x - to.a.x) + (w.b.y - w.a.y) * (to.b.y - to.a.y) < 0;
      return [{ ...o, wallId: to.id, t: onto(c, to.a, to.b).t, ...(turned ? { flipSide: !o.flipSide, flipHinge: !o.flipHinge } : {}) }];
    });
    clip = { items: itemsInRoom(f, hit.face), walls, openings, room: hit.room, areas: [] };
  } else return false;
  return true;
}

export function paste() {
  if (!clip) return;
  const c = structuredClone(clip), s = get();
  const pts = [...c.items, ...c.walls.flatMap((w) => [w.a, w.b]), ...c.areas.flatMap((a) => a.pts)];
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
  const f0 = currentFloor(s);
  let by = { x: Math.round(s.center.x - (x0 + x1) / 2), y: Math.round(s.center.y - (y0 + y1) / 2) };
  // Um cômodo copiado entra ao lado da casa, para não cortar os que já existem.
  if (c.walls.length && f0.walls.length) by = { x: Math.round(Math.max(...f0.walls.flatMap((w) => [w.a.x, w.b.x])) + 100 - x0), y: 0 };
  else if (Math.abs(by.x) + Math.abs(by.y) < 20) by = { x: 30, y: 30 };
  const go = (p: Pt) => ({ x: p.x + by.x, y: p.y + by.y }), groups = new Map<string, string>();
  const ids: string[] = [];
  let room = '';
  editFloor((f) => {
    for (const i of c.items) {
      const g = i.group && (groups.get(i.group) ?? groups.set(i.group, uid()).get(i.group)!);
      const n = { ...i, ...go(i), id: uid(), group: g || undefined };
      f.items.push(n); ids.push(n.id);
    }
    for (const a of c.areas) (f.areas ??= []).push({ ...a, id: uid(), pts: a.pts.map(go) });
    if (!c.walls.length) return;
    const old = new Set(f.rooms.map((r) => r.id));
    for (const w of c.walls) {
      const { id: _i, a: _a, b: _b, thickness, ...look } = w;
      const [id] = addWall(f, go(w.a), go(w.b), thickness, look);
      for (const o of c.openings) if (o.wallId === w.id && id) f.openings.push({ ...o, id: uid(), wallId: id });
    }
    syncRooms(f);
    const r = f.rooms.find((k) => !old.has(k.id));
    if (r && c.room) { Object.assign(r, { ...c.room, id: r.id, x: r.x, y: r.y, name: `${c.room.name} (cópia)` }); room = r.id; }
  });
  set({ tool: 'mover', panel: null, ...(c.walls.length ? { isolated: null } : {}) });
  if (room) select({ type: 'room', id: room }); else if (ids.length) pickItems(ids);
}

export function duplicateSelected() {
  const old = clip, s = get(), shopping = s.shopping;
  if (s.selection?.type === 'roof') { duplicateRoof(s.selection.id); return; }
  if (!copySelected()) return;
  if (s.selection?.type === 'room') { paste(); clip = old; return; }
  const c = clip!;
  clip = old;
  const groups = new Map<string, string>(), ids: string[] = [];
  editFloor((f) => {
    for (const i of c.items) {
      const n = { ...i, id: uid(), x: i.x + 30, y: i.y + 30, group: i.group && (groups.get(i.group) ?? groups.set(i.group, uid()).get(i.group)!) };
      f.items.push(n); ids.push(n.id);
    }
    for (const a of c.areas) { const n = { ...a, id: uid(), pts: a.pts.map((p) => ({ x: p.x + 40, y: p.y + 40 })) }; f.areas!.push(n); }
  });
  if (ids.length) pickItems(ids); else select({ type: 'area', id: currentFloor(get()).areas!.at(-1)!.id });
  if (shopping) set((k) => ({ shopping: k.selection?.id ?? null }));
}

export function rotateSelected(deg: number) {
  const ids = selectedItems(), k = get().selection;
  if (k?.type === 'roof') { editRoofExtra(k.id, (e) => { e.rot = ((e.rot ?? 0) + deg + 360) % 360; }); return; }
  if (!ids.length) return;
  editFloor((f) => {
    const l = f.items.filter((k) => ids.includes(k.id));
    const c = { x: l.reduce((a, i) => a + i.x, 0) / l.length, y: l.reduce((a, i) => a + i.y, 0) / l.length };
    for (const i of l) {
      const p = turn({ x: i.x - c.x, y: i.y - c.y }, deg);
      i.x = c.x + p.x; i.y = c.y + p.y; i.rot = (i.rot + deg + 360) % 360;
      if (l.length === 1) delete i.bend;
    }
  });
}
/** Abrir e fechar não entra no desfazer: num passeio seriam dezenas de passos. */
const openQuiet = (fn: (f: Floor) => void) => { const id = currentFloor(get()).id; editQuiet((p) => { fn(p.floors.find((k) => k.id === id)!); }); };
export const toggleOpening = (id: string) => openQuiet((f) => { const o = f.openings.find((k) => k.id === id); if (o) o.open = openness(o) > 0.05 ? 0 : 1; });
export function toggleLeaf(id: string, leaf?: number) {
  const i = currentFloor(get()).items.find((k) => k.id === id);
  if (i) openQuiet((f) => { Object.assign(f.items.find((k) => k.id === id)!, toggled(i, leaf)); });
}
/** Abre ou fecha o alçapão ou a porta da saída da escada. */
export const toggleAccess = (id: string, to?: boolean) => editQuiet((p) => { const e = p.floors.at(-1)!.roof?.extras?.find((k) => k.id === id); if (e) e.open = to ?? !e.open; });
export const anyOpen = (f: Floor) => f.openings.some((o) => canOpen(o) && openness(o) > 0.05) || f.items.some(isOpen);
/** Abre ou fecha todas as portas, janelas e móveis do andar. */
export function openAll(to: boolean) {
  const items = new Map(currentFloor(get()).items.filter((i) => opened(i)).map((i) => [i.id, toggled(i, undefined, to)]));
  openQuiet((f) => { for (const o of f.openings) if (canOpen(o)) o.open = to ? 1 : 0; for (const i of f.items) if (items.has(i.id)) Object.assign(i, items.get(i.id)); });
  const p = get().project!, last = p.floors.at(-1)!;
  if (last.id === currentFloor(get()).id && last.roof?.extras?.some((e) => isAccess(e) && !!e.open !== to)) editQuiet((d) => { for (const e of d.floors.at(-1)!.roof!.extras!) if (isAccess(e)) e.open = to; });
}
export const editItems = (fn: (i: Item) => void) => { const ids = selectedItems(); editFloor((f) => f.items.filter((i) => ids.includes(i.id)).forEach(fn)); };

let look: { of: string; item?: Pick<Item, 'color' | 'tint'>; room?: Partial<Room> } | null = null;
export const hasLook = (of: 'item' | 'room') => look?.of === of;
/** Copia só a aparência do que está escolhido, para colar em outro. */
export function copyLook() {
  const s = get().selection, f = currentFloor(get());
  if (s?.type === 'item') { const i = f.items.find((k) => k.id === s.id)!; look = { of: 'item', item: { color: i.color, tint: i.tint } }; }
  if (s?.type === 'room') { const { id: _i, x: _x, y: _y, name: _n, level: _l, noCeiling: _c, roof: _r, ...rest } = f.rooms.find((k) => k.id === s.id)!; look = { of: 'room', room: rest }; }
}
export function pasteLook() {
  const s = get().selection;
  if (look?.item && (s?.type === 'item' || s?.type === 'many')) editItems((i) => Object.assign(i, look!.item));
  if (look?.room && s?.type === 'room') editFloor((f) => { Object.assign(f.rooms.find((k) => k.id === s.id)!, look!.room); });
}

/* ---------- Telhado ---------- */

/** Ponto tocado no telhado do andar `floor`. */
export type RoofPoint = Pt & { floor?: string };

/** Abre a vista do telhado. Com `kind`, o próximo toque coloca essa peça. */
export function openRoof(kind: RoofExtraKind | null = null, id?: string) {
  const s = get();
  if (!s.project) return;
  set({
    roofing: true, roofKind: kind, roofTab: 'pecas', ...(s.roofing ? {} : { roofFrom: s.view, roofFloor: s.floorId }), view: '3d', floorId: s.project.floors.at(-1)!.id,
    tool: 'mover', panel: null, replacing: null, shopping: kind && s.panel === 'catalogo' ? 'lugar' : null, selection: id ? { type: 'roof', id } : null,
  });
}
export const closeRoof = () => set((s) => ({ roofing: false, roofKind: null, selection: null, view: s.roofFrom, floorId: s.project?.floors.some((f) => f.id === s.roofFloor) ? s.roofFloor : s.floorId }));
// Trocar de andar, de vista ou de ferramenta fecha a vista do telhado.
useEditor.subscribe((s) => {
  if (s.roofing && (!s.project || s.view !== '3d' || s.tool !== 'mover' || s.floorId !== s.project.floors.at(-1)!.id)) set({ roofing: false, roofKind: null, ...(s.selection?.type === 'roof' ? { selection: null } : {}) });
});

/** Muda o telhado do último andar; `null` tira. As peças que ficarem fora do lugar são trazidas de volta. */
export function editRoof(v: Partial<Roof> | null) {
  editProject((p) => {
    const f = p.floors.at(-1)!;
    if (!v) { delete f.roof; return; }
    f.roof = { ...ROOF, ...f.roof, ...v };
    settleRoof(p.floors);
  });
}
/** Põe ou tira o telhado de cima de um cômodo. */
export function roofRoom(floorId: string, roomId: string, on: boolean) {
  editProject((p) => {
    const r = p.floors.find((f) => f.id === floorId)?.rooms.find((k) => k.id === roomId);
    if (!r) return;
    r.roof = on;
    settleRoof(p.floors);
  });
}
/** Coloca a peça no lugar livre mais perto do ponto. `at.floor` diz em qual telhado. Diz se coube. */
export function addRoofExtra(kind: RoofExtraKind, at: RoofPoint): boolean {
  const { project } = get(), f = project!.floors.at(-1)!, { w, d, h } = ROOF_EXTRAS[kind], north = project!.sun?.north ?? 0;
  // Na laje, as placas já entram viradas para o norte, onde bate mais sol no Brasil.
  const rot = f.roof?.kind === 'plana' && (kind === 'solar' || kind === 'aquecedor') ? (Math.round((north + 180) / 90) * 90) % 360 : 0;
  const levels = roofLevels(project!.floors), level = levels.find((l) => l.floor.id === at.floor) ?? levelOf(levels, at) ?? levels[0];
  if (!level) return false;
  // O alçapão e a saída da escada procuram a escada mais perto e se ajustam a ela.
  const e: RoofExtra = { id: uid(), kind, x: Math.round(at.x), y: Math.round(at.y), w, d, h, ...(rot ? { rot } : {}), ...overStair(level.floor, kind, at), floor: level.floor.id }, spot = placeOnRoof(level.top, e);
  if (!spot) return false;
  editProject((p) => { const r = p.floors.at(-1)!.roof!; (r.extras ??= []).push({ ...e, ...spot }); });
  placed({ type: 'roof', id: e.id });
  set({ roofKind: null });
  return true;
}
/** Muda uma peça e a mantém dentro da água. Se a mudança não couber em lugar nenhum, nada muda. */
export function editRoofExtra(id: string, fn: (e: RoofExtra) => void): boolean {
  const { floors } = get().project!, old = floors.at(-1)!.roof?.extras?.find((k) => k.id === id);
  if (!old) return false;
  const levels = roofLevels(floors), e = { ...old, floor: levelOf(levels, old)?.floor.id };
  fn(e);
  const level = levels.find((l) => l.floor.id === e.floor) ?? levels[0], spot = level && placeOnRoof(level.top, e);
  if (!spot) return false;
  editProject((p) => { Object.assign(p.floors.at(-1)!.roof!.extras!.find((k) => k.id === id)!, e, spot); });
  return true;
}
function duplicateRoof(id: string) {
  const { floors } = get().project!, levels = roofLevels(floors), extras = floors.at(-1)!.roof?.extras ?? [], e = extras.find((k) => k.id === id), level = e && levelOf(levels, e);
  if (!e || !level) return;
  const { top } = level, all = extras.filter((k) => levelOf(levels, k) === level), n = { ...e, floor: level.floor.id, id: uid(), ...(besideOnRoof(top, e, all) ?? placeOnRoof(top, { ...e, x: e.x + 40, y: e.y + 40 }) ?? {}) };
  editProject((p) => { p.floors.at(-1)!.roof!.extras!.push(n); });
  set((s) => ({ selection: { type: 'roof', id: n.id }, shopping: s.shopping && n.id }));
}

/* ---------- Andares ---------- */

/** Gira ou espelha o andar aberto em volta de `c`. As peças do telhado dele vão junto; as dos outros níveis ficam. */
export function turnFloor(how: 'girar' | 'espelhar', c: Pt) {
  const { floors } = get().project!, { id } = currentFloor(get());
  const mine = new Set(piecesOf(roofLevels(floors), floors.at(-1)!.roof?.extras).get(id)?.map((e) => e.id));
  beginGesture();
  if (editFloor((f) => { transformFloor(f, how, c); syncRooms(f); }) && mine.size) editProject((p) => { transformPieces(p.floors.at(-1)!.roof!.extras!.filter((e) => mine.has(e.id)), how, c); });
  endGesture();
}

const goTo = (id: string) => set({ floorId: id, selection: null });
export function addBasement() {
  const f = newFloor('Subsolo');
  f.sub = true;
  editProject((d) => { d.floors.unshift(f); });
  goTo(f.id);
}
/** Copia o andar para cima dele, com ou sem os móveis. */
export function copyFloor(id: string, withItems: boolean) {
  const src = get().project!.floors.find((f) => f.id === id)!, f = structuredClone(src), ids = new Map<string, string>();
  f.id = uid(); f.name = `${src.name} (cópia)`; f.sub = undefined; f.backdrop = undefined;
  for (const w of f.walls) { const n = uid(); ids.set(w.id, n); w.id = n; }
  for (const o of f.openings) { o.id = uid(); o.wallId = ids.get(o.wallId)!; }
  f.items = f.items.filter((i) => withItems && !itemDef(i.type).stairs);
  for (const l of [f.items, f.rooms, f.labels ?? [], f.notes ?? [], f.dims ?? [], f.lines ?? [], f.areas ?? []]) for (const k of l) k.id = uid();
  f.areas = f.areas?.filter((a) => a.kind === 'vao' || a.kind === 'laje' || a.kind === 'marca');
  editProject((d) => {
    const at = d.floors.findIndex((k) => k.id === id);
    delete d.floors[at].roof;
    d.floors.splice(src.sub ? d.floors.filter((k) => k.sub).length : at + 1, 0, f);
  });
  goTo(f.id);
}
/** O telhado é um só e fica sempre no último andar, seja ele qual for. */
function roofOnTop(d: Project) {
  const from = d.floors.find((f) => f.roof), top = d.floors.at(-1)!;
  if (!from || from === top) return;
  top.roof = from.roof;
  delete from.roof;
}
export function moveFloor(id: string, by: 1 | -1) {
  editProject((d) => {
    const i = d.floors.findIndex((f) => f.id === id), j = i + by;
    if (!d.floors[j] || !!d.floors[j].sub !== !!d.floors[i].sub) return;
    [d.floors[i], d.floors[j]] = [d.floors[j], d.floors[i]];
    roofOnTop(d);
  });
}

export const showFloor = (floorId: string) => set((s) => ({ floorId, selection: null, roofing: false, roofKind: null, ...(s.roofing ? { view: s.roofFrom } : {}) }));

/** Põe o andar no topo da casa e abre a planta dele. O telhado sobe junto. */
export function addFloor(f: Floor) {
  editProject((d) => {
    const base = d.floors.at(-1)!, roof = base.roof;
    delete base.roof;
    d.floors.push(roof ? { ...f, roof } : f);
  });
  set({ floorId: f.id, view: '2d', tool: 'mover', selection: null, panel: null });
}

export function removeFloor(id: string) {
  if (get().project!.floors.length < 2) return;
  const at = get().project!.floors.findIndex((f) => f.id === id);
  editProject((d) => {
    const [gone] = d.floors.splice(at, 1), top = d.floors.at(-1)!;
    if (gone.roof && !top.sub) top.roof = gone.roof;
  });
  const left = get().project!.floors;
  set({ floorId: left[Math.min(at, left.length - 1)].id, selection: null });
}
