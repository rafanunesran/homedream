/**
 * Lotes de peças iguais, desenhados de uma vez (instâncias). A cada quadro de movimento o lote decide, peça por peça:
 * fora da vista ou atrás de paredes, não desenha; longe, usa a forma simples; móvel bem longe, vira um cartão (impostor).
 * As malhas originais continuam na cena, numa camada que a câmera não vê, para o toque, a seleção e a exportação.
 */
import * as THREE from 'three';
import { Impostors } from './impostor';
import { lotMaterial } from './surface';

/** Camada das malhas que já estão num lote. */
export const HIDDEN = 3;
/** Forma simples de cada geometria redonda, para quando ela fica pequena na tela. */
export const SIMPLE = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Móvel inteiro. `cells` são os cômodos em que ele está. */
export interface Unit { group: THREE.Object3D; key: string; c: THREE.Vector3; r: number; parts: number; cells: number[] | null; level: number; still: boolean; state: 0 | 1 | 2; rest: THREE.Mesh[] }
interface Lot { hi: THREE.InstancedMesh; lo: THREE.InstancedMesh | null; n: number; m: Float32Array; c: Float32Array; ball: Float32Array; unit: (Unit | null)[]; far: number; now: Uint8Array; shown: number }
export interface View { cam: THREE.Camera; /** Altura da imagem, em pixels. */ height: number; /** O móvel está num cômodo que não dá para ver. */ hidden?: (u: Unit) => boolean; cards: boolean; /** Altura do piso que reflete: o que só aparece no reflexo também é desenhado. */ mirror?: number }

const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), BALL = new THREE.Sphere();

export class Batch {
  readonly group = new THREE.Group();
  readonly cards: Impostors;
  units: Unit[] = [];
  private lots = new Map<string, Lot>();
  private moved = new Set<THREE.Mesh>();
  private frustum = new THREE.Frustum();
  stats = { draws: 0, seen: 0, all: 0, simple: 0, cards: 0, hidden: 0 };

  constructor() { this.cards = new Impostors(); this.group.add(this.cards.mesh); }

  /** Refaz os lotes com o que está visível dentro de `roots`. As matrizes do mundo já devem estar em dia. */
  sync(roots: THREE.Object3D[], about: (id: string, group: THREE.Object3D) => Pick<Unit, 'key' | 'cells' | 'level' | 'still'>) {
    const found = new Map<string, { m: THREE.Mesh; u: Unit | null }[]>(), now = new Set<THREE.Mesh>();
    this.units = [];
    const walk = (o: THREE.Object3D, u: Unit | null) => {
      if (!o.visible) return;
      if (o.userData.item) { u = { group: o, ...about(o.userData.item as string, o), c: new THREE.Vector3(), r: 0, parts: 0, state: 1, rest: [] }; this.units.push(u); }
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        if (u) u.parts++;
        // Espelhadas ficam de fora: numa instância o lado de fora viraria o de dentro.
        if (!(m as unknown as THREE.InstancedMesh).isInstancedMesh && !m.userData.own && !Array.isArray(m.material) && m.matrixWorld.determinant() > 0) {
          const tag = m.material.userData.lot as string | undefined, k = `${m.geometry.id}|${tag ?? m.material.id}|${m.castShadow}`, l = found.get(k);
          if (l) l.push({ m, u }); else found.set(k, [{ m, u }]);
        } else u?.rest.push(m);
      }
      for (const c of o.children) walk(c, u);
    };
    roots.forEach((r) => walk(r, null));
    for (const u of this.units) { const b = new THREE.Box3().setFromObject(u.group); if (!b.isEmpty()) { b.getBoundingSphere(BALL); u.c.copy(BALL.center); u.r = BALL.radius; } }
    for (const [k, l] of found) {
      let lot = this.lots.get(k);
      const first = l[0].m, tag = (first.material as THREE.Material).userData.lot as string | undefined;
      if (!lot || lot.hi.instanceMatrix.count < l.length) {
        if (lot) this.toss(lot);
        const cap = Math.ceil(l.length * 1.4), mat = tag ? lotMaterial(tag) : (first.material as THREE.Material), low = SIMPLE.get(first.geometry);
        const make = (g: THREE.BufferGeometry) => { const n = new THREE.InstancedMesh(g, mat, cap); if (tag) n.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); n.receiveShadow = first.receiveShadow; if (first.customDepthMaterial) n.customDepthMaterial = first.customDepthMaterial; n.frustumCulled = false; n.count = 0; this.group.add(n); return n; };
        const hi = make(first.geometry), lo = low ? make(low) : null;
        lot = { hi, lo, n: 0, m: new Float32Array(cap * 16), c: new Float32Array(cap * 3), ball: new Float32Array(cap * 4), unit: [], far: (first.geometry.userData.far as number) ?? 22, now: new Uint8Array(cap), shown: 0 };
        // A sombra é de tudo, mesmo do que a câmera não vê: as peças escondidas ficam no fim da lista.
        const own = lot;
        hi.castShadow = first.castShadow;
        hi.onBeforeShadow = () => { hi.count = own.n; };
        hi.onAfterShadow = () => { hi.count = own.shown; };
        this.lots.set(k, lot);
      }
      const { m, c, ball } = lot;
      first.geometry.boundingSphere ?? first.geometry.computeBoundingSphere();
      l.forEach(({ m: k, u }, i) => {
        k.matrixWorld.toArray(m, i * 16);
        if (tag) (k.material as THREE.MeshStandardMaterial).color.toArray(c, i * 3);
        BALL.copy(first.geometry.boundingSphere!).applyMatrix4(k.matrixWorld);
        ball.set([BALL.center.x, BALL.center.y, BALL.center.z, BALL.radius], i * 4);
        k.layers.set(HIDDEN); now.add(k);
      });
      lot.unit = l.map((k) => k.u); lot.n = l.length; lot.now.fill(255);
    }
    for (const m of this.moved) if (!now.has(m)) m.layers.set(0);
    this.moved = now;
    for (const [k, l] of this.lots) if (!found.has(k)) { this.toss(l); this.lots.delete(k); }
  }

  /** Escolhe o que desenhar para esta câmera. Sem `v`, desenha tudo na forma completa. */
  cull(v: View | null) {
    const st = (this.stats = { draws: 0, seen: 0, all: 0, simple: 0, cards: 0, hidden: 0 }), cam = v?.cam, F = this.frustum, eye = new THREE.Vector3();
    let px = 0, flat = false;
    if (cam) {
      cam.updateMatrixWorld();
      F.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      eye.setFromMatrixPosition(cam.matrixWorld);
      flat = !!(cam as THREE.OrthographicCamera).isOrthographicCamera;
      px = (cam.projectionMatrix.elements[5] * v.height) / 2;
    }
    const size = (x: number, y: number, z: number, r: number) => (flat ? r * px : (r * px) / Math.max(0.05, V.set(x, y, z).distanceTo(eye)));
    const HALF = new THREE.Sphere(), sees = (b: THREE.Sphere) => F.intersectsSphere(b) || (v?.mirror !== undefined && F.intersectsSphere(HALF.set(V.set(b.center.x, 2 * v.mirror - b.center.y, b.center.z), b.radius)));
    const cards: Unit[] = [];
    for (const u of this.units) {
      u.state = 1;
      if (!v) continue;
      BALL.set(u.c, u.r);
      if (!sees(BALL)) u.state = 0;
      else if (v.hidden?.(u)) { u.state = 0; st.hidden++; }
      else if (v.cards && !flat && u.still && u.parts >= 7 && size(u.c.x, u.c.y, u.c.z, u.r) < 34 && u.c.distanceTo(eye) > 7 && this.cards.has(u, eye)) { u.state = 2; cards.push(u); }
    }
    for (const u of this.units) for (const m of u.rest) m.layers.set(u.state === 2 ? HIDDEN : 0);
    this.cards.show(cards, eye);
    st.cards = cards.length;
    for (const l of this.lots.values()) {
      let same = true, hi = 0, lo = 0;
      for (let i = 0; i < l.n; i++) {
        const u = l.unit[i], b = i * 4;
        let s = 1;
        if (v) {
          if (u && u.state !== 1) s = 0;
          else {
            BALL.center.set(l.ball[b], l.ball[b + 1], l.ball[b + 2]); BALL.radius = l.ball[b + 3];
            const p = size(BALL.center.x, BALL.center.y, BALL.center.z, BALL.radius);
            // Menor que um pixel, ninguém vê.
            s = p < 0.6 || !sees(BALL) ? 0 : l.lo && p < l.far ? 2 : 1;
          }
        }
        if (l.now[i] !== s) { l.now[i] = s; same = false; }
        if (s === 1) hi++; else if (s === 2) lo++;
      }
      st.all += l.n; st.seen += hi + lo; st.simple += lo; st.draws += Number(hi > 0) + Number(lo > 0);
      if (same) continue;
      let a = 0, z = hi, q = 0;
      const put = (to: THREE.InstancedMesh, at: number, i: number) => {
        (to.instanceMatrix.array as Float32Array).set(l.m.subarray(i * 16, i * 16 + 16), at * 16);
        if (to.instanceColor) (to.instanceColor.array as Float32Array).set(l.c.subarray(i * 3, i * 3 + 3), at * 3);
      };
      for (let i = 0; i < l.n; i++) { put(l.hi, l.now[i] === 1 ? a++ : z++, i); if (l.now[i] === 2) put(l.lo!, q++, i); }
      for (const k of [l.hi, l.lo]) if (k) { k.instanceMatrix.needsUpdate = true; if (k.instanceColor) k.instanceColor.needsUpdate = true; }
      l.shown = l.hi.count = hi;
      if (l.lo) l.lo.count = lo;
    }
  }
  private toss(l: Lot) { for (const k of [l.hi, l.lo]) if (k) { k.removeFromParent(); k.dispose(); } }
  /** Volta a desenhar as malhas originais, uma por uma. */
  clear() {
    for (const m of this.moved) m.layers.set(0);
    this.moved.clear();
    this.units = [];
    for (const l of this.lots.values()) this.toss(l);
    this.lots.clear();
    this.cards.show([], new THREE.Vector3());
  }
  dispose() { this.clear(); this.cards.dispose(); }
}
