/** Poço canadense no 3D: torre de captação, tubo enterrado, caixa de condensado e saída no cômodo. */
import * as THREE from 'three';
import type { Line, Pt } from '../model/types';
import type { TubeHeights } from '../model/earthTube';
import { newItem } from '../model/templates';
import { unit } from '../model/geometry';
import { buildItem } from './build3d';
import { along, HOT } from './layers2D';

const M = 0.01;
/** O tubo fica debaixo da terra, por isso aparece por cima do chão, meio transparente. */
const ghost = new Map<string, THREE.MeshBasicMaterial>();
function tubeMat(color: string) {
  let m = ghost.get(color);
  if (!m) ghost.set(color, (m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false })));
  return m;
}

const METAL = new THREE.MeshStandardMaterial({ color: '#b9c0c5', roughness: 0.45, metalness: 0.35 }), DARK = new THREE.MeshStandardMaterial({ color: '#33383d', roughness: 0.8 });
const bands = new Map<string, THREE.MeshStandardMaterial>();
const band = (c: string) => { let m = bands.get(c); if (!m) bands.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }))); return m; };
/** Duto em pé, com grelha e chapéu na ponta de cima. A faixa colorida diz se o ar entra ou sai. */
function duct(g: THREE.Group, p: Pt, from: number, to: number, w: number, color: string) {
  const ring = (z: number, h: number, r0: number, r1: number, m: THREE.Material) => {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(r1 * M, r0 * M, h * M, 20), m);
    k.position.set(p.x * M, (z + h / 2) * M, p.y * M);
    k.castShadow = k.receiveShadow = k.userData.own = true;
    g.add(k);
  };
  const r = w / 2, neck = to - 34;
  ring(from, neck - from, r, r, METAL);
  ring(neck - 12, 8, r + 1.5, r + 1.5, band(color));
  ring(neck, 22, r * 0.8, r * 0.8, DARK);
  for (let k = 0; k < 4; k++) ring(neck + 2 + k * 5, 1.6, r + 3, r + 3, METAL);
  ring(neck + 22, 12, r + 9, 2, METAL);
}

export function buildEarthTube(l: Line, high: TubeHeights = { lift: 0, intake: null, vent: null }) {
  const g = new THREE.Group();
  if (l.pts.length < 2) return g;
  const put = (type: string, p: Pt, rot: number, z = 0) => { const k = buildItem({ ...newItem(type, 0, 0), id: `poco-${type}` }, false); delete k.userData.item; k.position.set(p.x * M, z * M, p.y * M); k.rotation.y = (-rot * Math.PI) / 180; g.add(k); };
  const a = l.pts[0], z = l.pts.at(-1)!, before = unit(l.pts.at(-2)!, z), deg = (Math.atan2(before.y, before.x) * 180) / Math.PI;
  const wide = Math.max(20, l.w);
  if (high.intake) duct(g, a, 0, high.intake, wide, l.color); else put('captacaoAr', a, 0);
  if (high.vent) duct(g, high.vent.at, high.vent.from, high.vent.to, wide, HOT);
  put('caixaCondensado', along(l.pts, 0.8), 0);
  put('pontoCanadense', z, deg - 90, high.lift);
  if (l.buried) return g;
  const m = tubeMat(l.color), n = l.tubes ?? 1, gapCm = Math.max(40, l.w * 3);
  const rod = (from: THREE.Vector3, to: THREE.Vector3) => {
    const d = to.clone().sub(from), len = d.length();
    if (len < 0.01) return;
    const k = new THREE.Mesh(new THREE.CylinderGeometry((l.w / 2) * M, (l.w / 2) * M, len + l.w * M * 0.8, 14), m);
    k.position.copy(from).addScaledVector(d, 0.5);
    k.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    k.renderOrder = 5;
    k.userData.own = k.userData.buried = true;
    g.add(k);
  };
  const v = (p: Pt, h: number) => new THREE.Vector3(p.x * M, h * M, p.y * M);
  for (let t = 0; t < n; t++) {
    const off = (t - (n - 1) / 2) * gapCm;
    l.pts.slice(1).forEach((q, i) => {
      const p = l.pts[i], u = unit(p, q), side = (k: Pt) => ({ x: k.x - u.y * off, y: k.y + u.x * off });
      rod(v(side(p), -l.h), v(side(q), -l.h));
    });
  }
  rod(v(a, 0), v(a, -l.h));
  rod(v(z, high.lift), v(z, -l.h));
  return g;
}
