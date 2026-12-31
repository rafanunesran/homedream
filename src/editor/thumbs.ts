/** Miniaturas 3D do catálogo, desenhadas uma vez por item e guardadas na memória. */
import * as THREE from 'three';
import type { OpeningKind, RoofExtraKind, RoofKind } from '../model/types';
import { sketch } from './forms';
import { studioLight } from './sky';
import { dimly, houseStand, itemStand, openingStand, roofStand } from './stands';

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
  dimly(o, () => renderer.render(scene, camera));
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
  const { make, from } = itemStand(type);
  return ask(type, () => sketch(make), from, tell);
}
export function askRoof(kind: RoofExtraKind, tell: (url: string) => void) {
  const { make, from } = roofStand(kind);
  return ask(`telhado:${kind}`, make, from, tell);
}
export function askRoofKind(kind: RoofKind, tell: (url: string) => void) {
  const { make, from } = houseStand(kind);
  return ask(`tipo:${kind}`, make, from, tell);
}
export function askOpening(kind: OpeningKind, style: string | undefined, tell: (url: string) => void) {
  const { make, from } = openingStand(kind, style);
  return ask(`ab:${style ?? kind}`, make, from, tell);
}
