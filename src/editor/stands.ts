/** Modelos do catálogo prontos para mostrar fora da planta: nas miniaturas e na vista de um item só. */
import * as THREE from 'three';
import { itemDef } from '../model/catalog';
import { cobogoGrid, COBOGOS } from '../model/cobogo';
import { styleOf } from '../model/openings';
import { ROOF_EXTRAS, type P3 } from '../model/roof';
import { addRoom } from '../model/generate';
import { switchKind } from '../model/roofTypes';
import { newFloor, newItem, newOpening } from '../model/templates';
import { ROOF, type OpeningKind, type RoofExtraKind, type RoofKind } from '../model/types';
import { buildItem, buildOpening, buildRoof, cobogoPanel, LAMP, mat, roofPiece } from './build3d';

/** `from` é o lado de onde o modelo é visto primeiro; `floor` diz se ele fica apoiado no chão. */
export interface Stand { make: () => THREE.Object3D; from: THREE.Vector3; floor?: boolean }
const M = 0.01;

export function itemStand(type: string): Stand {
  const def = itemDef(type), flat = def.d < Math.max(def.w, def.h) * 0.16, low = def.h < Math.max(def.w, def.d) * 0.08;
  // Luz rente ao teto é vista de baixo.
  const above = def.light && (def.elev ?? 0) > 230 && def.h < 30;
  const from = above ? new THREE.Vector3(0.5, -0.75, 1) : low ? new THREE.Vector3(0.35, 1.2, 0.8) : flat ? new THREE.Vector3(0.42, 0.22, 1) : new THREE.Vector3(0.62, 0.55, 1);
  return { make: () => buildItem({ ...newItem(type, 0, 0), elev: 0 }, true), from: from.normalize(), floor: !def.elev };
}

/** Peça do telhado sobre um pedaço de telha. */
export function roofStand(kind: RoofExtraKind): Stand {
  return { from: new THREE.Vector3(0.6, 0.75, 1).normalize(), make: () => {
    const { w, d, h } = ROOF_EXTRAS[kind], flat = ROOF_EXTRAS[kind].flat, slope = flat ? 0 : 0.45, W = w / 2 + 35, D = d / 2 + (kind === 'lucarna' ? 130 : 35), tile = flat ? mat('#cfc3ae') : mat('#a9573f', 't:telha');
    const at = { z: 0, slope, up: { x: 0, y: -1 } }, face: P3[] = [[-W, -D * slope, D], [W, -D * slope, D], [W, D * slope, -D], [-W, D * slope, -D]];
    const g = roofPiece({ id: '', kind, x: 0, y: 0, w, d, h }, at, [face], { wall: mat('#e4ddd0'), slab: tile, soffit: mat('#e9e2d4') });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 2 * M, 6 * M, (D * 2 * M) / Math.cos(Math.atan(slope))), tile);
    bed.rotation.x = Math.atan(slope); bed.position.y = -4 * M;
    if (ROOF_EXTRAS[kind].hole) { const light = new THREE.Mesh(new THREE.BoxGeometry(w * M, 2 * M, d * M), mat('#e6f0f3')); light.position.y = M; const lie = new THREE.Group(); lie.rotation.x = bed.rotation.x; lie.add(light); g.add(lie); }
    g.add(bed);
    return g;
  } };
}

/** Casinha de um cômodo com o telhado, para escolher o tipo. */
export function houseStand(kind: RoofKind): Stand {
  return { from: new THREE.Vector3(0.75, 0.62, 1).normalize(), floor: true, make: () => {
    const f = newFloor(''), W = 780, D = 560, g = new THREE.Group(), h = 170;
    addRoom(f, [{ x: -W / 2, y: -D / 2 }, { x: W / 2, y: -D / 2 }, { x: W / 2, y: D / 2 }, { x: -W / 2, y: D / 2 }], { x: 0, y: 0 }, '', null);
    f.height = h; f.exteriorColor = '#ece7dc';
    const roof = { ...ROOF, over: 40, ...switchKind(undefined, kind) }, top = buildRoof(f, roof), box = new THREE.Mesh(new THREE.BoxGeometry((W + 20) * M, h * M, (D + 20) * M), mat('#ece7dc'));
    box.position.y = (h / 2) * M;
    g.add(box, top);
    return g;
  } };
}

/** Porta ou janela num pedaço de parede, um pouco aberta. */
export function openingStand(kind: OpeningKind, style?: string): Stand {
  return { from: new THREE.Vector3(0.5, 0.28, 1).normalize(), floor: true, make: () => {
    const s = styleOf({ style }), o = { ...newOpening(kind, '', 0.5, style), id: 'mini', open: s?.kind === 'garagem' || kind === 'garagem' ? 0 : 0.3 };
    if (s?.cobogo) { const g = cobogoGrid(o.width, o.height, { model: s.cobogo }); o.width = g.w * Math.min(3, g.nx); o.height = g.h * Math.min(3, g.nz); }
    const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color: '#e4ddd0', roughness: 0.9 }), side = 12, sill = o.sill > 0 ? side : 0, t = 15;
    const block = (x: number, z: number, w: number, h: number) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w * M, h * M, t * M), paint); k.position.set(x * M, (z + h / 2) * M, 0); g.add(k); };
    o.sill = sill;
    const top = sill + o.height, all = o.width + side * 2;
    block(-o.width / 2 - side / 2, 0, side, top); block(o.width / 2 + side / 2, 0, side, top); block(0, top, all, side);
    if (sill) block(0, 0, o.width, sill);
    const leaf = buildOpening(o, { thickness: t }, top + side, '#e4ddd0', '#e4ddd0');
    leaf.position.y = sill * M;
    g.add(leaf);
    return g;
  } };
}

/** Pano de cobogó com quatro peças de lado. */
export function cobogoStand(model: string): Stand {
  return { from: new THREE.Vector3(0.5, 0.28, 1).normalize(), floor: true, make: () => {
    const g = new THREE.Group(), side = COBOGOS[model].size * 4, p = cobogoPanel({ model }, side, side, 15);
    p.position.x = (-side / 2) * M;
    g.add(p);
    return g;
  } };
}

/** Com o brilho cheio, a luminária vira uma mancha branca: aqui ela acende fraco, para mostrar a forma e a cor. */
export function dimly(o: THREE.Object3D, draw: () => void) {
  const lit = new Set<THREE.MeshStandardMaterial>();
  o.traverse((k) => { if (k instanceof THREE.Mesh && k.material instanceof THREE.MeshStandardMaterial && k.material.emissiveIntensity > 1.5) lit.add(k.material); });
  lit.forEach((m) => { m.emissiveIntensity = 0.22; });
  draw();
  lit.forEach((m) => { m.emissiveIntensity = LAMP; });
}
