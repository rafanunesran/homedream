import { describe, expect, it } from 'vitest';
import { besideOnRoof, facing, fitsKind, fitsRoof, footprint, overlapsRoof, placeOnRoof, ROOF_EXTRAS, ROOF_KINDS, roofAt, roofTop, settleRoof, skyHoles } from './roof';
import { addFloor, addRoofExtra, closeRoof, closeSelected, duplicateSelected, editRoof, editRoofExtra, openProject, openRoof, removeSelected, rotateSelected, showFloor, undo, useEditor } from '../store';
import { newFloor, sampleHouse } from './templates';
import { quantities } from './report';
import { ROOF, type Floor, type RoofExtra, type RoofExtraKind } from './types';

const make = (kind: RoofExtraKind, x: number, y: number, v: Partial<RoofExtra> = {}): RoofExtra => { const { w, d, h } = ROOF_EXTRAS[kind]; return { id: kind, kind, x, y, w, d, h, ...v }; };
const house = (v = {}): Floor => { const f = sampleHouse('T').floors[0]; f.roof = { ...ROOF, ...v }; return f; };
const mid = (f: Floor) => { const x = f.walls.flatMap((w) => [w.a.x, w.b.x]), y = f.walls.flatMap((w) => [w.a.y, w.b.y]); return { x: (Math.min(...x) + Math.max(...x)) / 2, y: (Math.min(...y) + Math.max(...y)) / 2 }; };

describe('peças no telhado', () => {
  it('os cantos ficam no plano da água, também com giro', () => {
    const f = house(), top = roofTop(f), c = mid(f), e = make('solar', c.x + 9, c.y + 170, { rot: 90 }), at = roofAt(top, e.x, e.y)!, p = footprint(e, at);
    for (const q of p) expect(Math.abs(roofAt(top, q[0], q[2])!.z - q[1])).toBeLessThan(1);
    expect(Math.hypot(...[0, 1, 2].map((k) => p[0][k] - p[1][k]))).toBeCloseTo(330);
    expect(Math.hypot(...[0, 1, 2].map((k) => p[1][k] - p[2][k]))).toBeCloseTo(170);
  });
  it('em cima da cumeeira, a peça vai para um dos lados', () => {
    const f = house(), top = roofTop(f), c = mid(f), e = make('claraboia', c.x, c.y);
    expect(fitsRoof(top, e)).toBe(false);
    const p = placeOnRoof(top, e)!;
    expect(fitsRoof(top, { ...e, ...p })).toBe(true);
    expect(placeOnRoof(top, { ...e, w: 5000 })).toBeNull();
  });
  it('percebe peças sobrepostas e acha lugar ao lado', () => {
    const f = house({ kind: 'plana' }), top = roofTop(f), c = mid(f), e = make('claraboia', c.x, c.y);
    expect(overlapsRoof(top, make('solar', c.x + 100, c.y), [e])).toBe(true);
    expect(overlapsRoof(top, make('solar', c.x + 300, c.y), [e])).toBe(false);
    const p = besideOnRoof(top, e, [e])!;
    expect(overlapsRoof(top, { ...e, id: 'n', ...p }, [e])).toBe(false);
  });
  it('diz para que lado a peça olha', () => {
    const e = make('solar', 0, 0), down = { up: { x: 0, y: -1 }, slope: 0.5 }, flat = { up: { x: 0, y: -1 }, slope: 0 };
    expect(facing(e, down, 0)).toBe('sul');
    expect(facing(e, down, 180)).toBe('norte');
    expect(facing(e, { up: { x: -1, y: 0 }, slope: 0.5 }, 0)).toBe('leste');
    expect(facing({ ...e, rot: 90 }, flat, 0)).toBe('oeste');
  });
  it('só claraboias e janelas abrem o teto', () => {
    const f = house({ kind: 'plana' }), c = mid(f);
    f.roof!.extras = ROOF_KINDS.map((k) => make(k, c.x, c.y));
    expect(skyHoles(roofTop(f), f.roof!.extras!)).toHaveLength(ROOF_KINDS.filter((k) => ROOF_EXTRAS[k].hole).length);
  });
  it('tem 30 peças ou mais além das dez primeiras, em qualquer telhado e na laje', () => {
    const roof = house({ kind: 'duas' }).roof!, flat = house({ kind: 'plana' }).roof!;
    for (const r of [roof, flat]) expect(ROOF_KINDS.filter((k) => fitsKind(r, k)).length).toBeGreaterThanOrEqual(40);
    expect(fitsKind(roof, 'pergolado')).toBe(false);
    const names = ROOF_KINDS.map((k) => ROOF_EXTRAS[k].name);
    expect(new Set(names).size).toBe(names.length);
  });
  it('desenha cada peça nova dentro da medida, no tamanho normal e em outros', () => {
    const bad: string[] = [];
    for (const kind of ROOF_KINDS) for (const k of [1, 0.6, 1.7]) {
      const def = ROOF_EXTRAS[kind], [w, d, h] = (['w', 'd', 'h'] as const).map((a) => def[a] * (def.size.includes(a) ? k : 1));
      for (const p of def.build?.(w, d, h) ?? []) {
        if (![p.x, p.y, p.z, p.w, p.d, p.h].every(Number.isFinite) || p.w <= 0 || p.d <= 0 || p.h <= 0) bad.push(`${kind} ×${k} sem tamanho ${JSON.stringify(p)}`);
        else if (k === 1 && (Math.abs(p.x) > w * 0.8 + 20 || Math.abs(p.y) > d * 0.8 + 25 || p.z + p.h > h * 1.15 + 15)) bad.push(`${kind} fora ${JSON.stringify(p)}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('mudar o telhado traz as peças de volta para dentro', () => {
    const f = house({ kind: 'plana' }), c = mid(f);
    f.roof!.extras = [make('claraboia', c.x, c.y)];
    f.roof!.kind = 'duas';
    settleRoof([f]);
    expect(fitsRoof(roofTop(f), f.roof!.extras[0])).toBe(true);
  });
});

describe('vista do telhado', () => {
  const s = () => useEditor.getState(), extras = () => s().project!.floors.at(-1)!.roof?.extras ?? [];
  it('abre no último andar e volta para onde estava', () => {
    openProject(sampleHouse('T'));
    const first = s().floorId;
    addFloor(newFloor('Em cima'));
    showFloor(first);
    openRoof('solar');
    expect(s()).toMatchObject({ roofing: true, view: '3d', roofKind: 'solar', floorId: s().project!.floors[1].id });
    showFloor(first);
    expect(s()).toMatchObject({ roofing: false, view: '2d', roofKind: null, floorId: first });
    openRoof();
    closeRoof();
    expect(s()).toMatchObject({ roofing: false, view: '2d', floorId: first });
  });
  it('coloca, muda, gira, duplica, exclui e desfaz', () => {
    openProject(sampleHouse('T'));
    editRoof({ kind: 'duas' });
    const c = mid(s().project!.floors[0]);
    openRoof('claraboia');
    expect(addRoofExtra('claraboia', { x: c.x, y: c.y + 150 })).toBe(true);
    expect(s()).toMatchObject({ roofKind: null, selection: { type: 'roof', id: extras()[0].id } });
    const id = extras()[0].id;
    expect(editRoofExtra(id, (e) => { e.w = 9000; })).toBe(false);
    expect(extras()[0].w).toBe(120);
    rotateSelected(90);
    expect(extras()[0].rot).toBe(90);
    duplicateSelected();
    expect(extras()).toHaveLength(2);
    expect(quantities(s().project!).works.find((r) => r.group === 'Telhado')!.qty).toBe(2);
    removeSelected();
    expect(extras().map((e) => e.id)).toEqual([id]);
    undo();
    expect(extras()).toHaveLength(2);
  });
  it('quem escolheu no catálogo volta para ele', () => {
    openProject(sampleHouse('T'));
    editRoof({ kind: 'duas' });
    const c = mid(s().project!.floors[0]);
    useEditor.setState({ panel: 'catalogo' });
    openRoof('claraboia');
    expect(s().shopping).toBe('lugar');
    addRoofExtra('claraboia', { x: c.x, y: c.y + 150 });
    expect(s()).toMatchObject({ panel: null, shopping: extras()[0].id });
    closeSelected();
    expect(s()).toMatchObject({ panel: 'catalogo', roofing: true, selection: null, shopping: null });
    openRoof('solar');
    closeSelected();
    expect(s()).toMatchObject({ panel: 'catalogo', roofKind: null });
    useEditor.setState({ panel: null });
    openRoof('solar');
    closeSelected();
    expect(s()).toMatchObject({ panel: null, roofing: true, roofKind: null });
  });
  it('na laje, as placas entram viradas para o norte', () => {
    openProject(sampleHouse('T'));
    editRoof({ kind: 'plana' });
    const f = () => s().project!.floors[0];
    addRoofExtra('solar', mid(f()));
    expect(facing(extras()[0], roofAt(roofTop(f()), extras()[0].x, extras()[0].y)!, 0)).toBe('norte');
  });
});
