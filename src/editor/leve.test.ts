import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Batch, HIDDEN, SIMPLE } from './batch';
import { bytes, pack, packMesh, unpack } from './pack';
import { guess, lighter } from './quality';
import { finishOf, PROFILE, reliefData, TRIM_BANDS } from './surface';
import { drawFabric, FABRICS, SIZE } from './fabric';
import { facing } from './impostor';
import { sampleHouse } from '../model/templates';
import { roomFaces } from '../model/geometry';
import { gaps, inSight, OUT } from '../model/sight';

const box = new THREE.BoxGeometry(1, 1, 1);
const mesh = (x: number, z: number, m: THREE.Material, g: THREE.BufferGeometry = box) => { const k = new THREE.Mesh(g, m); k.position.set(x, 0, z); k.castShadow = true; return k; };
const item = (id: string, ...l: THREE.Object3D[]) => { const g = new THREE.Group(); g.userData.item = id; g.add(...l); return g; };
const about = () => ({ key: 'k', cells: [0], level: 0, still: true });
const cam = () => { const c = new THREE.PerspectiveCamera(50, 1, 0.1, 200); c.position.set(0, 0, 10); c.lookAt(0, 0, 0); c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; };
const lots = (b: Batch) => b.group.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh);

describe('lotes', () => {
  it('junta peças iguais, inclusive de cores diferentes', () => {
    const paint = (c: string) => { const m = new THREE.MeshStandardMaterial({ color: c }); m.userData.lot = 'pintura'; return m; };
    const root = new THREE.Group(); root.add(item('a', mesh(0, 0, paint('#ff0000')), mesh(1, 0, paint('#00ff00')))); root.updateMatrixWorld(true);
    const b = new Batch(); b.sync([root], about); b.cull(null);
    expect(lots(b)).toHaveLength(1);
    expect(lots(b)[0].count).toBe(2);
    expect(lots(b)[0].instanceColor!.getX(0) + lots(b)[0].instanceColor!.getX(1)).toBe(1);
  });
  it('não desenha o que está fora da vista, mas ainda faz a sombra dele', () => {
    const m = new THREE.MeshStandardMaterial(), root = new THREE.Group(); root.add(item('a', mesh(0, 0, m)), item('b', mesh(0, 40, m))); root.updateMatrixWorld(true);
    const b = new Batch(); b.sync([root], about); b.cull({ cam: cam(), height: 800, cards: false });
    const l = lots(b)[0], sh = l as unknown as { onBeforeShadow(): void; onAfterShadow(): void };
    expect(l.count).toBe(1);
    sh.onBeforeShadow(); expect(l.count).toBe(2); sh.onAfterShadow(); expect(l.count).toBe(1);
  });
  it('esconde o móvel de um cômodo que não se vê', () => {
    const m = new THREE.MeshStandardMaterial(), root = new THREE.Group(); root.add(item('a', mesh(0, 0, m))); root.updateMatrixWorld(true);
    const b = new Batch(); b.sync([root], about); b.cull({ cam: cam(), height: 800, cards: false, hidden: (u) => !!u.cells?.includes(0) });
    expect(b.stats.hidden).toBe(1); expect(b.stats.seen).toBe(0);
  });
  it('usa a forma simples de longe e a completa de perto', () => {
    const ball = new THREE.SphereGeometry(0.5, 20, 14); SIMPLE.set(ball, new THREE.SphereGeometry(0.5, 6, 4));
    const m = new THREE.MeshStandardMaterial(), root = new THREE.Group(); root.add(item('a', mesh(0, 5, m, ball)), item('b', mesh(0, -90, m, ball))); root.updateMatrixWorld(true);
    const b = new Batch(); b.sync([root], about); b.cull({ cam: cam(), height: 800, cards: false });
    expect(b.stats).toMatchObject({ seen: 2, simple: 1 });
  });
  it('mantém o que só aparece no reflexo do piso', () => {
    const m = new THREE.MeshStandardMaterial(), root = new THREE.Group(), k = mesh(0, 0, m); k.position.y = -20; root.add(item('a', k)); root.updateMatrixWorld(true);
    const b = new Batch(); b.sync([root], about);
    b.cull({ cam: cam(), height: 800, cards: false }); expect(b.stats.seen).toBe(0);
    b.cull({ cam: cam(), height: 800, cards: false, mirror: -10 }); expect(b.stats.seen).toBe(1);
  });
  it('devolve as malhas originais ao limpar e deixa as espelhadas fora', () => {
    const m = new THREE.MeshStandardMaterial(), a = mesh(0, 0, m), e = mesh(1, 0, m), root = new THREE.Group(); e.scale.x = -1; root.add(a, e); root.updateMatrixWorld(true);
    const b = new Batch(), hid = new THREE.Layers(); hid.set(HIDDEN); b.sync([root], about);
    expect(a.layers.mask).toBe(hid.mask); expect(e.layers.mask).toBe(1);
    b.clear(); expect(a.layers.mask).toBe(1);
  });
});

describe('malhas quantizadas', () => {
  it('ocupam menos e voltam ao mesmo lugar', () => {
    const wall = new THREE.BoxGeometry(12, 2.7, 0.15).toNonIndexed(), before = bytes(wall), was = wall.clone(), m = new THREE.Mesh(wall); m.position.set(3, 1, 2);
    const at = (g: THREE.BufferGeometry, k: THREE.Mesh) => { k.updateMatrixWorld(true); return new THREE.Box3().setFromBufferAttribute(unpack(g).attributes.position as THREE.BufferAttribute).applyMatrix4(k.matrixWorld); };
    const a = at(was, m); packMesh(m); const b = at(m.geometry, m);
    expect(bytes(wall)).toBeLessThan(before * 0.55);
    expect(a.min.distanceTo(b.min)).toBeLessThan(0.0005); expect(a.max.distanceTo(b.max)).toBeLessThan(0.0005);
  });
  it('com escala fixa não muda o tamanho nem o centro', () => {
    const g = new THREE.CylinderGeometry(0.34, 0.5, 1, 12), r = pack(g, 1);
    expect(r.scale).toBe(1); g.computeBoundingBox(); expect(g.boundingBox!.max.y).toBeCloseTo(0.5, 3);
  });
});

describe('o que as paredes escondem', () => {
  const house = () => { const f = sampleHouse('x').floors[0], faces = roomFaces(f).map((r) => r.face); return { f, faces, all: faces.map((_, i) => i) }; };
  it('com as portas fechadas e sem janelas, só o cômodo atual aparece', () => {
    const { f, faces } = house(); f.openings = f.openings.filter((o) => o.kind.startsWith('porta')).map((o) => ({ ...o, open: 0, style: undefined }));
    const eye = { x: 200, y: 500 }, here = faces.findIndex((k) => k.poly.length && inSight(eye, [k], []).has(0));
    expect([...inSight(eye, faces, gaps(f, faces))]).toEqual([here]);
  });
  it('abrir uma porta mostra o cômodo do outro lado', () => {
    const { f, faces } = house(); f.openings = f.openings.filter((o) => o.kind === 'porta').map((o) => ({ ...o, open: 1, style: undefined }));
    expect(inSight({ x: 300, y: 500 }, faces, gaps(f, faces)).size).toBeGreaterThan(1);
  });
  it('a janela mostra o lado de fora', () => { const { f, faces } = house(); expect(inSight({ x: 300, y: 500 }, faces, gaps(f, faces)).has(OUT)).toBe(true); });
  it('nunca esconde um cômodo que uma linha reta alcança', () => {
    // Confere contra a força bruta: anda em linha reta e só passa de um cômodo a outro por um vão.
    const { f, faces } = house(), list = gaps(f, faces), eye = { x: 330, y: 480 }, seen = inSight(eye, faces, list);
    const cross = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }) => { const s = (p: typeof a, q: typeof a, r: typeof a) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)); return s(a, b, c) !== s(a, b, d) && s(c, d, a) !== s(c, d, b); };
    faces.forEach((k, i) => { for (const p of k.inner) { const c = { x: (p.x * 9 + k.inner.reduce((s, q) => s + q.x, 0) / k.inner.length) / 10, y: (p.y * 9 + k.inner.reduce((s, q) => s + q.y, 0) / k.inner.length) / 10 }; const walls = f.walls.filter((w) => cross(eye, c, w.a, w.b)).length, holes = list.filter((g, n) => list.findIndex((h) => h.a === g.a && h.b === g.b) === n && cross(eye, c, g.a, g.b)).length; if (walls <= holes) expect(seen.has(i)).toBe(true); } });
  });
});

describe('acabamento e qualidade', () => {
  it('reconhece madeira, metal, tecido, planta e louça', () => {
    expect(finishOf('#b98a5e', 'mesa4', true)).toBe('madeira'); expect(finishOf('#8d9499', 'pia')).toBe('metal'); expect(finishOf('#7a5a41', 'sofa3', true)).toBe('linho');
    // Pé e estrado continuam de madeira, e a cor escolhida de uma cama de ferro é do ferro.
    expect(finishOf('#a9794f', 'camaCasal')).toBe('madeira'); expect(finishOf('#8fa3b5', 'camaCasal', true)).toBe('colcha'); expect(finishOf('#26292c', 'camaFerro', true)).toBe('pintura');
    expect(finishOf('#c9a24a', 'tapetePersa')).toBe('pelo'); expect(finishOf('#6b4a33', 'poltronaReclinavel', true)).toBe('couro'); expect(finishOf('#e7dfd0', 'cortina', true)).toBe('cortina');
    expect(finishOf('#3f8a4f', 'planta')).toBe('folha'); expect(finishOf('#f1efe9', 'vaso')).toBe('louca'); expect(finishOf('#c33a32', 'livrosMesa')).toBe('pintura');
  });
  it('a junta afunda, fica áspera e recebe menos luz', () => {
    const n = 16, px = new Uint8ClampedArray(n * n * 4).fill(220); for (let y = 0; y < n; y++) for (let c = 0; c < 3; c++) px[(y * n + 8) * 4 + c] = 90;
    const { normal, rough } = reliefData(px, n, n, { k: 2, rough: 0.1 }), at = (x: number) => (5 * n + x) * 4;
    expect(normal[at(3)]).toBe(127); expect(normal[at(7)]).toBeGreaterThan(130); expect(normal[at(9)]).toBeLessThan(125);
    expect(rough[at(8) + 1]).toBeGreaterThan(rough[at(3) + 1] + 100); expect(rough[at(8)]).toBeLessThan(rough[at(3)]); expect(rough[at(3) + 2]).toBe(0);
  });
  it('a folha de molduras cobre toda a altura, sem buracos', () => {
    const b = Object.values(TRIM_BANDS); b.slice(1).forEach((k, i) => expect(k[0]).toBe(b[i][1])); for (const f of Object.values(PROFILE)) for (let v = 0; v <= 1; v += 0.1) expect(Number.isFinite(f(v))).toBe(true);
  });
  it('desce um passo por vez quando trava e para no leve', () => {
    let q = { level: 'alto' as const, scale: 1 } as Parameters<typeof lighter>[0]; const path = [];
    for (let i = 0; i < 6; i++) { q = lighter(q); path.push(`${q.level}${q.scale}`); }
    expect(path).toEqual(['alto0.7', 'medio1', 'medio0.7', 'leve1', 'leve0.7', 'leve0.7']);
    expect(guess({ touch: true, cores: 8, memory: 8 })).toBe('medio'); expect(guess({ touch: true, cores: 2 })).toBe('leve'); expect(guess({ touch: false, cores: 12 })).toBe('alto');
  });
  it('todo tecido tem trama visível e repete sem emenda', () => {
    for (const f of FABRICS) {
      const a = drawFabric(f); let lo = 255, hi = 0, inside = 0, edge = 0;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const v = a[(y * SIZE + x) * 4 + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); const d = Math.abs(v - a[(y * SIZE + ((x + 1) % SIZE)) * 4 + 2]); if (x === SIZE - 1) edge += d; else inside += d / (SIZE - 1); }
      expect(hi - lo, f).toBeGreaterThan(25); expect(edge, f).toBeLessThan(inside * 2.2 + SIZE);
    }
  });
  it('o impostor reaproveita a foto em ângulos próximos', () => {
    const c = new THREE.Vector3(); expect(facing(c, new THREE.Vector3(10, 3, 0)).key).toBe(facing(c, new THREE.Vector3(10, 3.2, 0.3)).key); expect(facing(c, new THREE.Vector3(10, 3, 0)).key).not.toBe(facing(c, new THREE.Vector3(0, 3, 10)).key);
  });
});
