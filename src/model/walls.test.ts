import { describe, expect, it } from 'vitest';
import { budget } from './budget';
import { setColumns } from './columns';
import { addWall, syncRooms } from './geometry';
import { quantities } from './report';
import { partText, sizeParts } from './sizing';
import { simulate, STRUCT, wallUse } from './structure';
import { blankProject, newFloor, sampleHouse } from './templates';
import type { Floor, Project, StructOpts, Wall, WallMade } from './types';
import { coreOf, MADE_KEYS, MADES, madeWeight, stress, withMade } from './walls';

const rect = (f: Floor, w: number, h: number, t = 15) => { const c = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], t)); syncRooms(f); };
const tower = (n: number, w: number, h: number, t: number) => { const p = blankProject('x'); rect(p.floors[0], w, h, t); for (let k = 1; k < n; k++) { const f = newFloor(`${k}º`); rect(f, w, h, t); p.floors.push(f); } return p; };
const opts = (made?: WallMade, fbk?: number): StructOpts => ({ ...STRUCT, made, fbk });
const first = (p: Project) => p.floors[0].walls[0];

describe('material da parede', () => {
  it('bloco de concreto de 4 MPa segue a conta da norma', () => {
    // fpk 3,2 MPa; 0,7 × 3,2 / 2 / 1,4 = 0,8 MPa; altura 280 com bloco de 14: 1 − (20/40)³ = 0,875.
    expect(stress({ thickness: 15, made: 'concreto' }, 280, 14)).toBeCloseTo(700, 0);
    expect(stress({ thickness: 15, made: 'concreto', fbk: 8 }, 280, 14)).toBeCloseTo(1312.5, 0);
    expect(stress({ thickness: 15 }, 280, 14)).toBeCloseTo(437.5, 0);
  });
  it('o reboco pesa, mas não sustenta', () => {
    expect(coreOf({ thickness: 15, made: 'concreto' })).toBe(14);
    expect(coreOf({ thickness: 20, made: 'concreto' })).toBe(19);
    // Tabela da NBR 6120: 2,3 kN/m² com 1 cm de cada lado.
    expect(madeWeight({ thickness: 16, made: 'concreto' })).toBeCloseTo(2.38, 1);
    expect(madeWeight({ thickness: 11, made: 'baiano' })).toBeCloseTo(1.08, 1);
  });
  it('bloco mais resistente baixa o esforço', () => {
    const p = tower(2, 500, 400, 15), use = (v: Partial<Wall>) => wallUse({ ...first(p), ...v }, p.floors[0], 300).use;
    expect(use({ made: 'concreto' })).toBeLessThan(use({}));
    expect(use({ made: 'concreto', fbk: 8 })).toBeLessThan(use({ made: 'concreto' }));
    expect(use({ made: 'macico' })).toBeGreaterThan(use({}));
  });
  it('material da casa vale para todas, e o da parede vence', () => {
    const p = tower(1, 500, 400, 15); first(p).made = 'drywall';
    const q = withMade(p, { made: 'concreto', fbk: 6 });
    expect(q.floors[0].walls.map((w) => w.made)).toEqual(['drywall', 'concreto', 'concreto', 'concreto']);
    expect(p.floors[0].walls[1].made).toBeUndefined();
  });
  it('drywall não sustenta; tijolo baiano só com colunas', async () => {
    const p = tower(1, 500, 400, 15);
    expect((await simulate(p, opts('drywall'))).levels[0].holds).toHaveLength(0);
    const bare = await simulate(p, opts('baiano'));
    expect(bare.issues.find((i) => i.key.startsWith('semApoio'))!.fix).toContain('colunas');
    for (const w of [...p.floors[0].walls]) setColumns(p, p.floors[0].id, w.id, 1);
    const r = await simulate(p, opts('baiano'));
    expect(r.levels[0].holds.filter((h) => h.type === 'wall')).toHaveLength(4);
    expect(r.issues.filter((i) => i.level === 'erro')).toEqual([]);
    expect(r.levels[0].holds.some((h) => h.type === 'pillar' && (h.share ?? 0) > 0)).toBe(true);
  });
  it('sugere espessura que existe e bloco mais resistente', async () => {
    const p = tower(5, 500, 400, 15); first(p).a = { x: 0, y: 0 };
    p.floors[0].openings.push({ id: 'o', wallId: first(p).id, kind: 'janela', t: 0.5, width: 380, height: 100, sill: 100 } as never);
    const r = await sizeParts(p, opts('concreto', 3)), k = r.parts.find((q) => q.id === first(p).id)!;
    expect(k.use).toBeGreaterThan(1);
    expect(k.need === '20 cm' || !!k.fail).toBe(true);
    expect(k.grade).toBeGreaterThan(3);
    expect(partText(k)).toContain(`bloco de ${k.grade} MPa`);
  });
  it('casa de um andar funciona com todo material que sustenta', async () => {
    for (const made of MADE_KEYS.filter((k) => MADES[k].holds)) {
      const p = tower(1, 400, 300, made === 'taipa' || made === 'adobe' ? 35 : 15), r = await sizeParts(p, opts(made));
      expect(r.parts.filter((k) => k.fail), made).toEqual([]);
      expect(r.parts.every((k) => Number.isFinite(k.use)), made).toBe(true);
    }
  });
  it('taipa fina pede 30 cm, mesmo com colunas', async () => {
    const p = tower(1, 500, 400, 15);
    for (const w of [...p.floors[0].walls]) setColumns(p, p.floors[0].id, w.id, 2);
    expect((await sizeParts(p, opts('taipa'))).parts.filter((k) => k.type === 'wall').every((k) => k.need === '30 cm')).toBe(true);
  });
  it('o custo muda com o material', () => {
    const p = sampleHouse('a'), cost = (made?: WallMade) => budget({ ...p, struct: { ...STRUCT, made } }).rows.filter((r) => r.group === 'Paredes').reduce((s, r) => s + r.sum, 0);
    expect(cost('concreto')).toBeGreaterThan(cost('baiano'));
    expect(cost('drywall')).toBeLessThan(cost('baiano'));
    expect(quantities({ ...p, struct: { made: 'concreto' } }).works.some((r) => r.name.includes('Bloco de concreto estrutural de 4 MPa'))).toBe(true);
  });
});
