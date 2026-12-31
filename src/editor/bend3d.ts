/** Dobra as malhas prontas de um móvel para ele acompanhar a parede. As medidas são em metros, nos eixos do móvel. */
import * as THREE from 'three';
import type { Item } from '../model/types';
import { bendOf, type Bend } from '../model/bend';
import type { Moving } from '../model/moves';
import { EDGE, edgeOf } from './surface';

const CM = 0.01;
/** Posição, normal, ponto antes da dobra (para a textura não esticar) e cor do vértice. */
const SIZE = 13;
type Vert = number[];
const sign = Math.sign, mixAt = (a: Vert, b: Vert, t: number) => a.map((v, k) => v + (b[k] - v) * t);

/** Faz aqui o que o shader faz nas formas simples: quina arredondada e almofada. */
function shaped(p: number[], n: number[], S: number[], code: number, edge: number): [number[], number[]] {
  const mn = Math.min(...S), B = Math.min(edge, 0.24 * mn);
  if (code === 5) {
    const R = Math.min(0.06, 0.44 * mn), g = p.map(sign), s = p.map((v) => Math.abs(v) * 2), q = s.map((v) => Math.min(v * 2, 1)), u = q.map((v, k) => v * (1 - Math.abs(n[k]))), D = s.map((v, k) => g[k] * Math.max(v - 0.5, 0) * 2);
    const K = mn < 0.17 ? 0.2 : 0.07, m = Math.min(mn, 0.3), b = K * m * u.reduce((t, v) => t * (1 - v * v), 1), l = Math.hypot(...D) || 1, I = S.map((v) => v / 2 - R);
    return [p.map((_, k) => (g[k] * q[k] * I[k] + (D[k] / l) * R + n[k] * b) / S[k]), D.map((v, k) => v / l + (g[k] * u[k] * 2 * K * m) / Math.max(I[k], 0.01))];
  }
  if (code === 1) return [p.map((v, k) => v - (sign(v) * (1 - Math.abs(n[k])) * B) / S[k]), n];
  if (code > 1) {
    const ax = code === 2 ? 1 : code === 3 ? 0 : 2, cap = Math.abs(n[ax]) > 0.97;
    return [p.map((v, k) => (cap ? (k === ax ? v : v * (1 - (2 * B) / S[k])) : k === ax ? v - (sign(v) * B) / S[k] : v)), n];
  }
  return [p, n];
}

interface Pile { out: number[]; axis: number[]; m: THREE.Material; shadow: boolean; ink: boolean }
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), POS = new THREE.Vector3(), SC = new THREE.Vector3();

/** Corta os triângulos da malha nas quinas e leva cada ponto para o lugar dobrado. `from` põe a malha nos eixos do móvel. */
function take(k: THREE.Mesh, from: THREE.Matrix4, b: Bend, piles: Map<string, Pile>) {
  const m = k.material as THREE.MeshStandardMaterial, geo = k.geometry, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.hdC, finish = (m.userData.lot as string | undefined) ?? '';
  from.decompose(POS, Q, SC);
  const S = [SC.x, SC.y, SC.z], count = geo.index ? geo.index.count : P.count, key = `${m.uuid}|${k.castShadow}`, edge = edgeOf(finish);
  let pile = piles.get(key);
  if (!pile) piles.set(key, (pile = { out: [], axis: [], m, shadow: k.castShadow, ink: false }));
  pile.ink ||= !!C;
  // O veio da madeira corre pelo lado maior da peça.
  const swap = finish === 'madeira' ? (S[1] > S[0] && S[1] >= S[2] ? 1 : S[2] > S[0] ? 2 : 0) : 0, seed = finish === 'madeira' ? [POS.z * 0.37, POS.x * 0.37, POS.y * 0.37] : [0, 0, 0];
  const read = (e: number): { v: Vert; raw: number[] } => {
    const j = geo.index ? geo.index.getX(e) : e, uv = U?.getX(j) ?? 0, raw = [N.getX(j), N.getY(j), N.getZ(j)], [p, n] = shaped([P.getX(j), P.getY(j), P.getZ(j)], raw, S, uv > 500 ? Math.floor(uv / EDGE + 0.1) : 0, edge);
    const o = p.map((v, a) => v * S[a]);
    V.set(p[0], p[1], p[2]).applyMatrix4(from);
    const at = V.toArray();
    if (uv > 2500) V.set(n[0], n[1], n[2]); else V.set(n[0] / S[0], n[1] / S[1], n[2] / S[2]);
    V.normalize().applyQuaternion(Q);
    if (swap) [o[0], o[swap]] = [o[swap], o[0]];
    return { v: [...at, V.x, V.y, V.z, ...o.map((v, a) => v + seed[a]), ...(C ? [C.getX(j), C.getY(j), C.getZ(j), C.getW(j)] : [0, 0, 0, 1])], raw };
  };
  for (let e = 0; e < count; e += 3) {
    const t = [read(e), read(e + 1), read(e + 2)], sum = [0, 1, 2].map((a) => Math.abs(t[0].raw[a] + t[1].raw[a] + t[2].raw[a])), axis = sum[0] > sum[1] && sum[0] >= sum[2] ? 0 : sum[1] >= sum[2] ? 1 : 2;
    let rest: Vert[][] = [t.map((k) => k.v)];
    const x0 = Math.min(...t.map((k) => k.v[0])), x1 = Math.max(...t.map((k) => k.v[0]));
    // Cada corte separa o que está à esquerda da quina.
    for (const c of b.cuts) {
      const x = c * CM;
      if (x <= x0 + 1e-5 || x >= x1 - 1e-5) continue;
      rest = rest.flatMap((poly) => {
        const L: Vert[] = [], R: Vert[] = [];
        poly.forEach((p, n) => {
          const q = poly[(n + 1) % poly.length], a = p[0] - x, z = q[0] - x;
          if (a <= 0) L.push(p);
          if (a >= 0) R.push(p);
          if (a * z < 0) { const h = mixAt(p, q, a / (a - z)); L.push(h); R.push(h); }
        });
        return [L, R].filter((l) => l.length > 2);
      });
    }
    for (const poly of rest) {
      // O meio do pedaço diz de que lado da quina ele está; as pontas em cima dela servem aos dois.
      const mid = poly.reduce((s, p) => s + p[0], 0) / poly.length;
      const moved = poly.map((p) => { const x = p[0] / CM, y = p[2] / CM, inner = x + Math.sign(mid / CM - x) * 1e-4, q = b.at(inner, y), l = b.lean(inner, y, p[3], p[5]), d = Math.hypot(l.x, p[4], l.y) || 1; return [q.x * CM, p[1], q.y * CM, l.x / d, p[4] / d, l.y / d, ...p.slice(6)]; });
      for (let n = 1; n < moved.length - 1; n++) { pile.out.push(...moved[0], ...moved[n], ...moved[n + 1]); pile.axis.push(axis); }
    }
  }
}
function meshes(piles: Map<string, Pile>) {
  return [...piles.values()].filter((p) => p.out.length).map(({ out, axis, m, shadow, ink }) => {
    const n = out.length / SIZE, get = (at: number, w: number, last?: (v: number) => number) => { const a = new Float32Array(n * w); for (let v = 0; v < n; v++) for (let k = 0; k < w; k++) a[v * w + k] = last && k === w - 1 ? last(v) : out[v * SIZE + at + k]; return new THREE.BufferAttribute(a, w); };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', get(0, 3)); geo.setAttribute('normal', get(3, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.setAttribute('hdO', get(6, 4, (v) => 2 + axis[Math.floor(v / 3)]));
    if (ink) geo.setAttribute('hdC', get(9, 4));
    const k = new THREE.Mesh(geo, m);
    k.castShadow = shadow; k.receiveShadow = !m.transparent; k.userData.own = true;
    return k;
  });
}

/** Troca as malhas do móvel já montado pelas dobradas. As folhas que abrem continuam abrindo, cada uma no seu trecho. */
export function bendGroup(g: THREE.Group, i: Item, swing: (o: THREE.Object3D, v: number) => void) {
  const b = bendOf(i), leaves = (g.userData.leaves ?? []) as THREE.Object3D[];
  if (!b) return;
  const still = new Map<string, Pile>(), old = g.children.filter((o) => !leaves.includes(o));
  for (const o of old) { o.updateMatrix(); if ((o as THREE.Mesh).isMesh) take(o as THREE.Mesh, o.matrix, b, still); g.remove(o); }
  g.add(...meshes(still));
  for (const o of leaves) {
    const mv = o.userData.move as Moving, [x, y, z] = mv.at, q = b.at(x, y), a = (b.spin(x) * Math.PI) / 180, now = o.userData.set as number, own = new Map<string, Pile>(), shut = new THREE.Matrix4().makeTranslation(x * CM, z * CM, y * CM);
    for (const k of [...o.children] as THREE.Mesh[]) { k.updateMatrix(); take(k, shut.clone().multiply(k.matrix), b, own); o.remove(k); }
    // A dobradiça vai para o lugar novo, e a folha é guardada em relação a ela.
    const frame = new THREE.Group(), back = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(-q.x * CM, -z * CM, -q.y * CM));
    for (const k of meshes(own)) { k.geometry.applyMatrix4(back); o.add(k); }
    frame.position.set(q.x * CM, z * CM, q.y * CM); frame.rotation.y = -a;
    o.userData.move = { ...mv, at: [0, 0, 0] };
    g.remove(o); frame.add(o); g.add(frame);
    swing(o, now);
  }
}
