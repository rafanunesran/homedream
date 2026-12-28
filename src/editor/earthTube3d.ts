/** Poço canadense no 3D: torre de captação, tubo enterrado, caixa de condensado e saída no cômodo. */
import * as THREE from 'three';
import type { Line, Pt } from '../model/types';
import { newItem } from '../model/templates';
import { unit } from '../model/geometry';
import { buildItem } from './build3d';
import { along } from './layers2D';

const M = 0.01;
/** O tubo fica debaixo da terra, por isso aparece por cima do chão, meio transparente. */
const ghost = new Map<string, THREE.MeshBasicMaterial>();
function tubeMat(color: string) {
  let m = ghost.get(color);
  if (!m) ghost.set(color, (m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false })));
  return m;
}

export function buildEarthTube(l: Line) {
  const g = new THREE.Group();
  if (l.pts.length < 2) return g;
  const put = (type: string, p: Pt, rot: number) => { const k = buildItem({ ...newItem(type, 0, 0), id: `poco-${type}` }, false); delete k.userData.item; k.position.set(p.x * M, 0, p.y * M); k.rotation.y = (-rot * Math.PI) / 180; g.add(k); };
  const a = l.pts[0], z = l.pts.at(-1)!, before = unit(l.pts.at(-2)!, z), deg = (Math.atan2(before.y, before.x) * 180) / Math.PI;
  put('captacaoAr', a, 0);
  put('caixaCondensado', along(l.pts, 0.8), 0);
  put('pontoCanadense', z, deg - 90);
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
  rod(v(z, 0), v(z, -l.h));
  return g;
}
