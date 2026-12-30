/** Miniaturas 3D do catálogo, desenhadas uma vez por item e guardadas na memória. */
import * as THREE from 'three';
import { itemDef } from '../model/catalog';
import { cobogoGrid } from '../model/cobogo';
import { styleOf } from '../model/openings';
import { newItem, newOpening } from '../model/templates';
import { ROOF_EXTRAS, type P3 } from '../model/roof';
import type { OpeningKind, RoofExtraKind } from '../model/types';
import { buildItem, buildOpening, LAMP, mat, roofPiece } from './build3d';
import { sketch } from './forms';
import { studioLight } from './sky';

const SIDE = 176;
const done = new Map<string, string>();
const waiting = new Map<string, { make: () => THREE.Object3D; from: THREE.Vector3; tell: ((url: string) => void)[] }>();
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera } | null = null;
let busy = false;

function open() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIDE, SIDE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff3df', 2.6), fill = new THREE.DirectionalLight('#eaf2ff', 0.7);
  sun.position.set(-2.5, 5, 4);
  fill.position.set(4, 1, 1);
  scene.add(sun, fill, new THREE.HemisphereLight('#f3f8ff', '#b9b3a3', 1.1));
  scene.environment = studioLight(renderer);
  scene.environmentIntensity = 0.5;
  return { renderer, scene, camera: new THREE.OrthographicCamera() };
}

function draw(o: THREE.Object3D, from: THREE.Vector3) {
  if (studio?.renderer.getContext().isContextLost()) studio = null;
  studio ??= open();
  const { renderer, scene, camera } = studio;
  scene.add(o);
  camera.position.copy(from).multiplyScalar(40);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  o.updateMatrixWorld(true);
  // Enquadra pela silhueta vista da câmera, não pela caixa no mundo.
  const seen = new THREE.Box3(), one = new THREE.Box3(), v = new THREE.Vector3();
  o.traverse((k) => {
    if (!(k instanceof THREE.Mesh)) return;
    if (k instanceof THREE.InstancedMesh) { k.computeBoundingBox(); one.copy(k.boundingBox!); }
    else { k.geometry.boundingBox ?? k.geometry.computeBoundingBox(); one.copy(k.geometry.boundingBox!); }
    for (let n = 0; n < 8; n++) seen.expandByPoint(v.set(n & 1 ? one.max.x : one.min.x, n & 2 ? one.max.y : one.min.y, n & 4 ? one.max.z : one.min.z).applyMatrix4(k.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
  });
  const c = seen.getCenter(v), r = (Math.max(seen.max.x - seen.min.x, seen.max.y - seen.min.y) / 2) * 1.08 || 1;
  Object.assign(camera, { left: c.x - r, right: c.x + r, top: c.y + r, bottom: c.y - r, near: 0.1, far: 120 });
  camera.updateProjectionMatrix();
  // Com o brilho cheio, a luminária vira uma mancha branca: aqui ela acende fraco, para mostrar a forma e a cor.
  const lit = new Set<THREE.MeshStandardMaterial>();
  o.traverse((k) => { if (k instanceof THREE.Mesh && k.material instanceof THREE.MeshStandardMaterial && k.material.emissiveIntensity > 1.5) lit.add(k.material); });
  lit.forEach((m) => { m.emissiveIntensity = 0.22; });
  renderer.render(scene, camera);
  lit.forEach((m) => { m.emissiveIntensity = LAMP; });
  scene.remove(o);
  if (renderer.getContext().isContextLost()) throw new Error('3D interrompido');
  return renderer.domElement.toDataURL('image/webp', 0.85);
}

/** Uma miniatura por vez, para a lista continuar rolando sem travar. */
function step() {
  const next = waiting.entries().next().value;
  if (!next) { busy = false; return; }
  const [key, job] = next;
  waiting.delete(key);
  try {
    const url = draw(job.make(), job.from);
    done.set(key, url);
    job.tell.forEach((f) => f(url));
  } catch { /* sem 3D neste aparelho: fica o desenho de cima */ }
  setTimeout(step, 0);
}

export const ready = (key: string) => done.get(key);
/** Pede uma miniatura. Devolve como desistir, para itens que saíram da tela. */
export function ask(key: string, make: () => THREE.Object3D, from: THREE.Vector3, tell: (url: string) => void) {
  const job = waiting.get(key) ?? { make, from, tell: [] };
  job.tell.push(tell);
  waiting.set(key, job);
  if (!busy) { busy = true; setTimeout(step, 0); }
  return () => { job.tell = job.tell.filter((f) => f !== tell); if (!job.tell.length) waiting.delete(key); };
}

export function askItem(type: string, tell: (url: string) => void) {
  const def = itemDef(type), flat = def.d < Math.max(def.w, def.h) * 0.16, low = def.h < Math.max(def.w, def.d) * 0.08;
  // Luz rente ao teto é vista de baixo.
  const above = def.light && (def.elev ?? 0) > 230 && def.h < 30;
  const from = above ? new THREE.Vector3(0.5, -0.75, 1) : low ? new THREE.Vector3(0.35, 1.2, 0.8) : flat ? new THREE.Vector3(0.42, 0.22, 1) : new THREE.Vector3(0.62, 0.55, 1);
  return ask(type, () => sketch(() => buildItem({ ...newItem(type, 0, 0), elev: 0 }, true)), from.normalize(), tell);
}

/** Peça do telhado sobre um pedaço de telha. */
export function askRoof(kind: RoofExtraKind, tell: (url: string) => void) {
  return ask(`telhado:${kind}`, () => {
    const { w, d, h } = ROOF_EXTRAS[kind], flat = ROOF_EXTRAS[kind].flat, slope = flat ? 0 : 0.45, W = w / 2 + 35, D = d / 2 + (kind === 'lucarna' ? 130 : 35), tile = flat ? mat('#cfc3ae') : mat('#a9573f', 't:telha');
    const at = { z: 0, slope, up: { x: 0, y: -1 } }, face: P3[] = [[-W, -D * slope, D], [W, -D * slope, D], [W, D * slope, -D], [-W, D * slope, -D]];
    const g = roofPiece({ id: '', kind, x: 0, y: 0, w, d, h }, at, [face], { wall: mat('#e4ddd0'), slab: tile, soffit: mat('#e9e2d4') }), M = 0.01;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 2 * M, 6 * M, (D * 2 * M) / Math.cos(Math.atan(slope))), tile);
    bed.rotation.x = Math.atan(slope); bed.position.y = -4 * M;
    if (ROOF_EXTRAS[kind].hole) { const light = new THREE.Mesh(new THREE.BoxGeometry(w * M, 2 * M, d * M), mat('#e6f0f3')); light.position.y = M; const lie = new THREE.Group(); lie.rotation.x = bed.rotation.x; lie.add(light); g.add(lie); }
    g.add(bed);
    return g;
  }, new THREE.Vector3(0.6, 0.75, 1).normalize(), tell);
}

/** Porta ou janela num pedaço de parede, um pouco aberta. */
export function askOpening(kind: OpeningKind, style: string | undefined, tell: (url: string) => void) {
  return ask(`ab:${style ?? kind}`, () => {
    const s = styleOf({ style }), o = { ...newOpening(kind, '', 0.5, style), id: 'mini', open: s?.kind === 'garagem' || kind === 'garagem' ? 0 : 0.3 };
    if (s?.cobogo) { const g = cobogoGrid(o.width, o.height, { model: s.cobogo }); o.width = g.w * Math.min(3, g.nx); o.height = g.h * Math.min(3, g.nz); }
    const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color: '#e4ddd0', roughness: 0.9 }), M = 0.01, side = 12, sill = o.sill > 0 ? side : 0, t = 15;
    const block = (x: number, z: number, w: number, h: number) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w * M, h * M, t * M), paint); k.position.set(x * M, (z + h / 2) * M, 0); g.add(k); };
    o.sill = sill;
    const top = sill + o.height, all = o.width + side * 2;
    block(-o.width / 2 - side / 2, 0, side, top); block(o.width / 2 + side / 2, 0, side, top); block(0, top, all, side);
    if (sill) block(0, 0, o.width, sill);
    const leaf = buildOpening(o, { thickness: t }, top + side, '#e4ddd0', '#e4ddd0');
    leaf.position.y = sill * M;
    g.add(leaf);
    return g;
  }, new THREE.Vector3(0.5, 0.28, 1).normalize(), tell);
}
