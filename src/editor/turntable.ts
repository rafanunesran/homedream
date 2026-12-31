/** Vista de um item só, grande, que gira com o dedo. Uma tela de desenho só, reaproveitada a cada item. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { OpeningKind, RoofExtraKind } from '../model/types';
import { drop } from './build3d';
import { studioLight } from './sky';
import { cobogoStand, dimly, itemStand, openingStand, roofStand, type Stand } from './stands';

/** O que ver, em texto: `item|sofa2`, `abertura|porta|modelo`, `telhado|claraboia` ou `cobogo|folha`. */
export function standOf(key: string): Stand {
  const [what, id, style] = key.split('|');
  return what === 'abertura' ? openingStand(id as OpeningKind, style || undefined) : what === 'telhado' ? roofStand(id as RoofExtraKind) : what === 'cobogo' ? cobogoStand(id) : itemStand(id);
}

function open() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff3df', 2.6), fill = new THREE.DirectionalLight('#eaf2ff', 0.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 }));
  ground.receiveShadow = true;
  scene.add(sun, sun.target, fill, new THREE.HemisphereLight('#f3f8ff', '#b9b3a3', 1.1), ground);
  scene.environment = studioLight(renderer);
  scene.environmentIntensity = 0.5;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100), orbit = new OrbitControls(camera, renderer.domElement);
  Object.assign(orbit, { enablePan: false, enableDamping: true, dampingFactor: 0.12, rotateSpeed: 0.9 });
  return { renderer, scene, sun, fill, ground, camera, orbit };
}
let table: ReturnType<typeof open> | null = null;

export interface Turntable { turn(x: number, y: number): void; close(): void }

/** Põe o item em `box`. Ele dá uma volta sozinho, até a pessoa tocar, para mostrar que gira. */
export function show(key: string, box: HTMLElement): Turntable {
  if (table?.renderer.getContext().isContextLost()) { table.orbit.dispose(); table = null; }
  const { renderer, scene, sun, fill, ground, camera, orbit } = (table ??= open()), el = renderer.domElement;
  const stand = standOf(key), o = stand.make();
  o.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(o), ball = size.getBoundingSphere(new THREE.Sphere()), r = ball.radius || 0.5, c = ball.center, box3 = size.getSize(new THREE.Vector3()), wide = Math.hypot(box3.x, box3.z) / 2, tall = box3.y;
  scene.add(o);
  box.append(el);
  sun.position.set(-0.5, 1, 0.8).multiplyScalar(r * 3).add(c); sun.target.position.copy(c);
  fill.position.set(4, 1, 1).multiplyScalar(r).add(c);
  Object.assign(sun.shadow.camera, { left: -r * 1.5, right: r * 1.5, top: r * 1.5, bottom: -r * 1.5, near: r * 0.2, far: r * 8 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = r * 0.01;
  ground.visible = !!stand.floor;
  ground.position.set(c.x, size.min.y - r * 0.002, c.z);
  ground.scale.setScalar(r * 8);

  let spin = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.PI * 2, raf = 0, last = 0, far = 0;
  const draw = (t: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    if (spin > 0) { const a = Math.min(spin, dt * 0.55); spin -= a; around(a, 0); }
    const moved = orbit.update();
    dimly(o, () => renderer.render(scene, camera));
    if (spin > 0 || moved) ask(); else last = 0;
  };
  const ask = () => { raf ||= requestAnimationFrame(draw); };
  const at = new THREE.Spherical(), v = new THREE.Vector3();
  const around = (x: number, y: number) => {
    at.setFromVector3(v.copy(camera.position).sub(c));
    at.theta += x; at.phi += y; at.makeSafe();
    camera.position.setFromSpherical(at).add(c);
  };
  const stop = () => { spin = 0; ask(); };
  const fit = new ResizeObserver(() => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = (camera.fov * Math.PI) / 360, across = Math.atan(Math.tan(half) * camera.aspect);
    // Cabe girando de lado: a largura é a da volta completa, a altura é a do item visto um pouco de cima.
    const d = Math.max((wide * 1.06) / Math.sin(across), (tall / 2 + wide * 0.4) / Math.tan(half) + wide * 0.5);
    // Ao virar o celular, mantém a aproximação que a pessoa escolheu.
    const now = far ? (camera.position.distanceTo(c) / far) * d : d;
    if (!far) v.copy(stand.from); else v.copy(camera.position).sub(c).normalize();
    camera.position.copy(c).addScaledVector(v, now);
    Object.assign(camera, { near: r * 0.02, far: d * 2 + r * 10 });
    camera.updateProjectionMatrix();
    orbit.minDistance = Math.min(d * 0.6, r * 1.25); orbit.maxDistance = d * 1.8;
    orbit.target.copy(c);
    far = d;
    ask();
  });
  fit.observe(box);
  orbit.addEventListener('start', stop);
  orbit.addEventListener('change', ask);
  return {
    turn: (x, y) => { around(x, y); stop(); },
    close: () => {
      cancelAnimationFrame(raf); raf = -1;
      fit.disconnect();
      orbit.removeEventListener('start', stop); orbit.removeEventListener('change', ask);
      drop(o); el.remove();
    },
  };
}
