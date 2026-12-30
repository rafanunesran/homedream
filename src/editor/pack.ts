/** Malhas menores na memória: posição em 16 bits, normal em 8 bits e vértices repetidos juntados. */
import * as THREE from 'three';

const whole = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => a.array instanceof Float32Array;

/** Quantiza a geometria (com `fixed`, numa escala dada e sem mudar o centro) e devolve a escala e o centro que a malha precisa ter para voltar ao tamanho certo. */
export function pack(geo: THREE.BufferGeometry, fixed = 0): { scale: number; at: THREE.Vector3 } {
  const p = geo.attributes.position, nn = geo.attributes.normal;
  geo.computeBoundingBox();
  const b = geo.boundingBox!, s = b.getSize(new THREE.Vector3()), at = fixed ? new THREE.Vector3() : b.getCenter(new THREE.Vector3()), scale = fixed || Math.max(s.x, s.y, s.z) / 2 || 1;
  if (!whole(p)) return { scale: 1, at: new THREE.Vector3() };
  const uv = geo.attributes.uv, hd = geo.attributes.hdC as THREE.BufferAttribute | undefined, n = p.count, seen = new Map<string, number>(), order: number[] = [], old = geo.index, count = old ? old.count : n, idx = new Uint32Array(count);
  const q = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32767), k = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127);
  for (let i = 0; i < count; i++) {
    const j = old ? old.getX(i) : i;
    const key = `${q((p.getX(j) - at.x) / scale)},${q((p.getY(j) - at.y) / scale)},${q((p.getZ(j) - at.z) / scale)},${k(nn.getX(j))},${k(nn.getY(j))},${k(nn.getZ(j))},${uv ? `${uv.getX(j).toFixed(4)},${uv.getY(j).toFixed(4)}` : ''}${hd ? `,${hd.array[j * 4]},${hd.array[j * 4 + 1]},${hd.array[j * 4 + 2]},${hd.array[j * 4 + 3]}` : ''}`;
    let to = seen.get(key);
    if (to === undefined) { to = order.length; seen.set(key, to); order.push(j); }
    idx[i] = to;
  }
  // Quatro valores por vértice, porque a placa de vídeo lê de quatro em quatro bytes.
  const P = new Int16Array(order.length * 4), N = new Int8Array(order.length * 4), U = uv && new Float32Array(order.length * 2), C = hd && new Int16Array(order.length * 4);
  order.forEach((j, i) => {
    P.set([q((p.getX(j) - at.x) / scale), q((p.getY(j) - at.y) / scale), q((p.getZ(j) - at.z) / scale), 0], i * 4);
    N.set([k(nn.getX(j)), k(nn.getY(j)), k(nn.getZ(j)), 0], i * 4);
    if (U) U.set([uv.getX(j), uv.getY(j)], i * 2);
    if (C) for (let e = 0; e < 4; e++) C[i * 4 + e] = hd.array[j * 4 + e];
  });
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(P, 4), 3, 0, true));
  geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  if (U) geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) geo.setAttribute('hdC', new THREE.BufferAttribute(C, 4, true));
  geo.setIndex(new THREE.BufferAttribute(order.length < 65536 ? new Uint16Array(idx) : idx, 1));
  geo.boundingBox = geo.boundingSphere = null;
  return { scale, at };
}
/** Quantiza a malha e ajusta a posição e a escala dela, sem mudar nada na tela. */
export function packMesh<T extends THREE.Mesh>(m: T): T {
  const { scale, at } = pack(m.geometry);
  m.position.add(at.multiply(m.scale).applyQuaternion(m.quaternion));
  m.scale.multiplyScalar(scale);
  return m;
}
/** Volta a números comuns, para os arquivos exportados abrirem em qualquer programa. */
export function unpack(geo: THREE.BufferGeometry) {
  const g = geo.clone();
  for (const k of ['position', 'normal']) {
    const a = g.attributes[k];
    if (!a || whole(a) && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
    const f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    g.setAttribute(k, new THREE.BufferAttribute(f, 3));
  }
  return g;
}
/** Passa as cores das malhas esculpidas para o jeito que os outros programas entendem: cor por vértice sobre material branco. */
export function plainInk(g: THREE.BufferGeometry, base: THREE.Color) {
  const h = g.attributes.hdC as THREE.BufferAttribute | undefined;
  if (!h) return false;
  const c = new Float32Array(h.count * 3);
  for (let i = 0; i < h.count; i++) {
    const v = [h.getX(i), h.getY(i), h.getZ(i)], over = h.getW(i) > 0.5;
    c.set([base.r, base.g, base.b].map((b, e) => Math.min(1, Math.max(0, over ? b * (1 + v[e]) : v[e]))), i * 3);
  }
  g.deleteAttribute('hdC'); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return true;
}
export const bytes = (g: THREE.BufferGeometry) => Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, g.index?.array.byteLength ?? 0);
