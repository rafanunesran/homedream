import { variantsOf } from './variants';
import { describe, expect, it } from 'vitest';
import { CATALOG, GROUPS, partsOf } from './catalog';
import { SALA } from './catalog/sala';
import { QUARTO } from './catalog/quarto';
import { COZINHA } from './catalog/cozinha';
import { BANHEIRO } from './catalog/banheiro';
import { SERVICO } from './catalog/servico';
import { DECORACAO } from './catalog/decoracao';
import { ESTRUTURA } from './catalog/estrutura';
import { ELETRICA } from './catalog/eletrica';
import { EXTERNO } from './catalog/externo';
import { SALA2 } from './catalog/sala2';
import { QUARTO2 } from './catalog/quarto2';
import { COZINHA2 } from './catalog/cozinha2';
import { BANHEIRO2 } from './catalog/banheiro2';
import { SERVICO2 } from './catalog/servico2';
import { DECORACAO2 } from './catalog/decoracao2';
import { ESTRUTURA2 } from './catalog/estrutura2';
import { ELETRICA2 } from './catalog/eletrica2';
import { EXTERNO2 } from './catalog/externo2';
import { LUZ } from './catalog/luz';
import { BICHOS } from './catalog/bichos';
import { SECADORES } from './catalog/secadores';
import { PET } from './catalog/pet';
import { DESEJOS } from './catalog/desejos';
import { ESCRITORIO } from './catalog/escritorio';
import { ARTE } from './catalog/arte';
import { OFICINA } from './catalog/oficina';
import { IMPRESSAO } from './catalog/impressao';
import { IMPRESSOS } from './catalog/impressos';
import { CAFES, ELETROS, LAVA_LOUCAS } from './catalog/eletros';
import { COBOGOS, cobogoGrid, cobogoPath } from './cobogo';
import { earthTube, tubeHeights, tubeNotes } from './earthTube';
import { openingName, STYLES, styleKey, styleOf } from './openings';
import { newItem, newOpening, sampleHouse } from './templates';
import type { Line } from './types';
import { inFace, roomFaces, SLAB } from './geometry';
import { roofFaces } from './roof';

const NEW = { SALA, QUARTO, COZINHA, BANHEIRO, SERVICO, DECORACAO, ESTRUTURA, ELETRICA, EXTERNO,
  SALA2, QUARTO2, COZINHA2, BANHEIRO2, SERVICO2, DECORACAO2, ESTRUTURA2, ELETRICA2, EXTERNO2, PET, LUZ, ESCRITORIO, ARTE, OFICINA, IMPRESSOS };

describe('catálogo', () => {
  it('tem os bichos pedidos: 15 raças de cachorro, 15 de gato e 8 outros com 5 variações', () => {
    const n = (r: RegExp) => BICHOS.filter((c) => r.test(c.name)).length;
    expect([n(/^Cachorro (?!vira)/), n(/^Gato (?!vira)/), n(/vira-lata/)]).toEqual([15, 15, 2]);
    for (const r of [/^Coelho/, /^Hamster/, /^Porquinho/, /^(Calopsita|Periquito|Papagaio|Canário|Arara)/, /^Peixe/, /^Tartaruga/, /^Lagarto/, /^Gal(inha|o)/]) expect(n(r), String(r)).toBe(5);
    for (const c of BICHOS) { expect(c.group).toBe('Pet'); expect(c.build(c.w, c.d, c.h).length, c.name).toBeLessThan(230); expect(variantsOf({ type: c.type })?.list.length, c.name).toBeGreaterThanOrEqual(5); }
  });
  it('tem pelo menos 30 itens novos em cada ambiente', () => { for (const [k, l] of Object.entries(NEW)) expect(l.length, k).toBeGreaterThanOrEqual(30); });
  it('não repete tipo nem nome', () => {
    for (const l of [CATALOG.map((c) => c.type), CATALOG.map((c) => `${c.group}: ${c.name}`)]) expect(l.filter((v, i) => l.indexOf(v) !== i)).toEqual([]);
    for (const c of CATALOG) expect(GROUPS).toContain(c.group);
  });
  it('desenha cada item dentro da medida, no tamanho normal e em outros', () => {
    const bad: string[] = [];
    for (const c of [...Object.values(NEW), ELETROS, SECADORES, BICHOS, DESEJOS, IMPRESSAO].flat()) for (const k of [1, 0.7, 1.6]) {
      const i = { ...newItem(c.type, 0, 0), id: 'x', w: c.w * k, d: c.d * k, h: c.h * k }, l = partsOf(i);
      if (l.length < Math.min(2, partsOf({ ...i, w: c.w, d: c.d, h: c.h }).length)) bad.push(`${c.type} vazio`);
      for (const p of l) {
        if (![p.x, p.y, p.z, p.w, p.d, p.h].every(Number.isFinite)) bad.push(`${c.type} número`);
        else if (p.w <= 0 || p.d <= 0 || p.h <= 0) bad.push(`${c.type} ×${k} peça sem tamanho ${JSON.stringify(p)}`);
        else if (k === 1 && (Math.abs(p.x) > i.w * 0.9 + 25 || Math.abs(p.y) > i.d * 0.9 + 45 || p.z + p.h > i.h * 1.3 + 30 + (/rampa/i.test(c.type) ? 100 : 0))) bad.push(`${c.type} ×${k} peça fora ${JSON.stringify(p)}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('junta as luzes de todos os ambientes numa aba, sem deixar nenhuma fora', () => {
    const tab = CATALOG.filter((c) => c.group === 'Iluminação' || c.also === 'Iluminação').map((c) => c.name);
    expect(tab).toEqual(expect.arrayContaining(['Luminária de piso', 'Abajur', 'Lustre clássico', 'Poste de jardim', 'Interruptor']));
    expect(CATALOG.filter((c) => c.light && /lumin[aá]ria|abajur|pendente|lustre|arandela|plafon|spot|poste|led|\bluz(es)?\b/i.test(c.name) && !tab.includes(c.name) && !/cristaleira|criado/i.test(c.name)).map((c) => c.name)).toEqual([]);
    for (const c of LUZ) expect(c.light, c.name).toBe(true);
  });
  it('escritório, ateliê e oficina juntam os itens de outras abas e todos têm com o que trocar', () => {
    for (const [g, t] of [['Escritório', 'escrivaninha'], ['Arte e ateliê', 'cavaletePintura'], ['Oficina', 'bancadaFerramentas']]) expect(CATALOG.find((c) => c.type === t)!.also).toBe(g);
    expect([...ESCRITORIO, ...ARTE, ...OFICINA].filter((c) => !variantsOf({ type: c.type })).map((c) => c.name)).toEqual([]);
  });
  it('impressão 3D tem máquinas, material e objetos prontos, todos com o que trocar', () => {
    expect(CATALOG.find((c) => c.type === 'ofiImpressora3d')!.also).toBe('Impressão 3D');
    expect(IMPRESSAO.length).toBeGreaterThanOrEqual(25); expect(IMPRESSOS.length).toBeGreaterThanOrEqual(45);
    const kin = (type: string) => variantsOf({ type })?.name;
    expect([...IMPRESSAO, ...IMPRESSOS].filter((c) => !/impress|filamento|resina/i.test(kin(c.type) ?? '')).map((c) => c.name)).toEqual([]);
    expect([kin('ofiImpressora3d'), kin('feito3Gato'), kin('feito3LuzEspiral')]).toEqual(['Impressoras 3D', 'Enfeites impressos', 'Luminárias impressas']);
  });
  it('tem as coleções pedidas', () => {
    const n = (r: RegExp) => CATALOG.filter((c) => r.test(c.name)).length;
    expect(n(/cristaleira/i)).toBeGreaterThanOrEqual(8);
    expect(n(/estante/i)).toBeGreaterThanOrEqual(10);
    expect(n(/lareira/i)).toBeGreaterThanOrEqual(10);
    expect(LAVA_LOUCAS.length).toBeGreaterThanOrEqual(12);
    expect(CAFES.length).toBeGreaterThanOrEqual(20);
    expect(n(/^penico/i)).toBeGreaterThanOrEqual(5);
    expect(PET.filter((c) => /^bebedouro/i.test(c.name)).length).toBeGreaterThanOrEqual(8);
    expect(SECADORES.length).toBeGreaterThanOrEqual(12);
    for (const c of SECADORES) expect([c.group, /^Secador de toalhas/.test(c.name)], c.name).toEqual(['Banheiro', true]);
    for (const c of ELETROS) expect([c.group, c.also], c.name).toEqual(['Cozinha', 'Decoração']);
  });
});

describe('portas e janelas', () => {
  it('tem pelo menos 30 modelos de cada, sem repetir', () => {
    expect(STYLES.filter((s) => s.group === 'Portas').length).toBeGreaterThanOrEqual(76);
    expect(STYLES.filter((s) => s.group === 'Janelas').length).toBeGreaterThanOrEqual(69);
    const keys = STYLES.map(styleKey), names = STYLES.map((s) => s.name);
    expect(new Set(keys).size).toBe(keys.length);
    expect(names.filter((v, i) => names.indexOf(v) !== i)).toEqual([]);
  });
  it('coloca o modelo com a medida dele e o desenha por inteiro', () => {
    for (const s of STYLES) {
      const o = { ...newOpening(s.kind, 'w', 0.5, styleKey(s)), id: 'o' };
      expect(styleOf(o)).toBe(s);
      expect(openingName(o)).toBe(s.name);
      expect([o.width, o.height, o.sill]).toEqual([s.width, s.height, s.sill]);
      for (const k of [1, 0.6, 1.8]) for (const l of s.leaves(o.width * k, o.height, 15)) for (const p of l.parts ?? []) expect([p.x, p.y, p.z, p.w, p.d, p.h].every(Number.isFinite) && p.w > 0 && p.h > 0 && p.d > 0, `${s.id} ×${k} ${JSON.stringify(p)}`).toBe(true);
      expect(s.plan(o.width, 7.5).length, s.id).toBeGreaterThan(0);
    }
  });
});

describe('cobogó', () => {
  it('preenche a parede com peças inteiras perto da medida pedida', () => {
    for (const model of Object.keys(COBOGOS)) {
      const g = cobogoGrid(400, 260, { model, size: 25 });
      expect(g.nx * g.w).toBeCloseTo(400);
      expect(g.nz * g.h).toBeCloseTo(260);
      expect(cobogoPath(model)).toMatch(/^M.+Z$/s);
    }
    expect(cobogoGrid(400, 260, { model: 'quadrado', size: 25 }).nx).toBe(16);
  });
});

describe('poço canadense', () => {
  const line = (v: Partial<Line> = {}): Line => ({ id: 'l', kind: 'canadense', pts: [{ x: 0, y: 0 }, { x: 3000, y: 0 }], color: '#000', w: 20, h: 200, ...v });
  it('esfria o ar sem passar da temperatura do solo', () => {
    const e = earthTube(line());
    expect(e.out).toBeLessThan(34);
    expect(e.out).toBeGreaterThanOrEqual(e.soil);
    expect(e.total).toBeGreaterThan(30);
  });
  it('tubo mais comprido esfria mais; mais tubos levam mais ar', () => {
    expect(earthTube(line({ pts: [{ x: 0, y: 0 }, { x: 6000, y: 0 }] })).out).toBeLessThan(earthTube(line()).out);
    expect(earthTube(line({ tubes: 2 })).flow).toBeCloseTo(earthTube(line()).flow * 2);
  });
  it('avisa quando o tubo é curto', () => expect(tubeNotes(line({ pts: [{ x: 0, y: 0 }, { x: 300, y: 0 }] })).length).toBeGreaterThan(0));
  it('leva a saída e a captação para acima do telhado do último andar, mesmo desenhadas no térreo', () => {
    const p = sampleHouse('x'), low = p.floors[0];
    p.floors = [low, { ...low, id: 'cima', height: 300, lines: [], roof: { kind: 'duas', pitch: 30, over: 50, color: '#a55', turn: false } }];
    const l = line({ pts: [{ x: 2500, y: 200 }, { x: 540, y: 600 }] }), t = tubeHeights(p, low, l);
    const under = low.height + SLAB + 300;
    expect(t.intake).toBeNull();
    expect(t.vent!.from).toBe(low.height);
    expect(t.vent!.to).toBeGreaterThan(under + 50);
    expect(roomFaces(low).some((r) => inFace(t.vent!.at, r.face) && inFace(l.pts[1], r.face))).toBe(true);
    const ridge = under + roofFaces(p.floors[1], p.floors[1].roof!).rise;
    expect(tubeHeights(p, low, { ...l, high: true }).intake!).toBeGreaterThan(ridge);
    expect(tubeHeights({ ...p, floors: [low] }, low, l).vent!.to).toBeLessThan(under);
    expect(tubeHeights(p, low, { ...l, vent: null }).vent).toBeNull();
    expect(tubeHeights({ ...p, base: 60 }, low, l).vent!.to).toBe(t.vent!.to + 60);
  });
});
