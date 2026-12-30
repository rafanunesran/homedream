/**
 * Boneco do passeio em 3ª pessoa: corpo em partes articuladas, na mesma pele esculpida das pessoas do catálogo.
 * Rosto genérico, sem retratar ninguém. Olha para +z.
 */
import * as THREE from 'three';
import { mat, M } from './build3d';
import { eye, lid, settle, shade, step } from './forms/animals';
import { Brush, norm, type V } from './forms/brush';
import { lay, mesh, skin, type Paint, type Prim } from './forms/sculpt';

export interface Avatar { skin: string; hair: string; shirt: string; pants: string; shoes: string }
export const AVATAR: Avatar = { skin: '#d9a983', hair: '#4a3226', shirt: '#2f6f73', pants: '#3d4a5c', shoes: '#2a2622' };
/** Altura do boneco em cm. */
const H = 170;
const HIP = 0.49, KNEE = 0.27, ANKLE = 0.05, SHOULDER = 0.778, ELBOW = 0.625, WRIST = 0.497;

type Add = (a: V, b: V, ra: number, rb: number, c: string, k?: number, sq?: V) => void;
/** Esculpe uma parte e devolve o grupo com a origem na junta dela. */
function limb(at: V, n: number, draw: (add: Add, l: Prim[]) => void, more?: (l: Prim[], b: Brush) => Paint[]) {
  const l: Prim[] = [], b = new Brush(), S = (v: V): V => [v[0] * H, v[1] * H, v[2] * H];
  draw((p, q, ra, rb, c, k = 0.012, sq) => l.push({ a: S(p), b: S(q), ra: ra * H, rb: rb * H, k: k * H, c, sq }), l);
  const paints = more?.(l, b) ?? [];
  lay(b, skin(l, paints, mesh(l, n), undefined, undefined, undefined, 0.05));
  const geo = b.geometry(), [w, h, d] = geo.userData.size as number[], mid = geo.userData.mid as number[], k = new THREE.Mesh(geo, mat('#ffffff', 'pele')), g = new THREE.Group();
  k.scale.setScalar(Math.max(w, h, d) * M);
  k.position.set(mid[0] * M, mid[1] * M, mid[2] * M);
  k.castShadow = k.receiveShadow = true;
  k.userData.own = true;
  g.add(k);
  g.position.set(at[0] * H * M, at[2] * H * M, at[1] * H * M);
  return g;
}

export class Puppet {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head: THREE.Group;
  private legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[];
  private arms: { sh: THREE.Group; el: THREE.Group }[];
  private blob: THREE.Mesh;
  private phase = 0;
  /** Quanto a pose de andar vale agora, de 0 (parado) a 1. */
  private pace = 0;
  private reach = 0;
  private climb = 0;

  constructor(a: Avatar) {
    // Cada peça de roupa é uma malha, para a barra e a gola saírem nítidas.
    const torso = limb([0, 0, 0], 1300, (P) => {
      P([0, 0, 0.56], [0, 0, 0.72], 0.068, 0.078, a.shirt, 0.03, [1.14, 0.78, 1]);
      P([-0.092, -0.004, 0.785], [0.092, -0.004, 0.785], 0.036, 0.036, a.shirt, 0.045);
      P([-0.03, 0, 0.535], [0.03, 0, 0.535], 0.059, 0.059, a.shirt, 0.03, [1, 0.95, 0.75]);
    });
    torso.add(limb([0, 0, 0], 420, (P) => P([-0.042, 0, 0.495], [0.042, 0, 0.495], 0.055, 0.055, a.pants, 0.03, [1, 0.95, 1])), limb([0, 0, 0], 420, (P) => P([0, -0.004, 0.79], [0, 0, 0.88], 0.0285, 0.025, a.skin)));
    this.head = limb([0, 0, 0.86], 5200, (P) => {
      const z = 0.072;
      P([0, 0.002, z + 0.006], [0, 0.01, z + 0.004], 0.06, 0.058, a.skin, 0.02, [0.86, 1, 1.02]);
      P([0, 0.024, z - 0.036], [0, 0.036, z - 0.044], 0.036, 0.026, a.skin, 0.03, [1, 1, 0.9]);
      P([0, 0.064, z + 0.002], [0, 0.072, z - 0.014], 0.0055, 0.0085, a.skin, 0.008);
      for (const k of [-1, 1]) { P([k * 0.052, 0.004, z + 0.002], [k * 0.054, 0.002, z - 0.018], 0.011, 0.008, a.skin, 0.006, [0.45, 1, 1]); P([k * 0.028, 0.042, z - 0.012], [k * 0.026, 0.042, z - 0.02], 0.017, 0.015, a.skin, 0.02); }
      P([0, -0.008, z + 0.016], [0, -0.006, z + 0.018], 0.0635, 0.062, a.hair, 0.008, [0.9, 1, 1]);
      P([-0.02, 0.04, z + 0.054], [0.026, 0.038, z + 0.05], 0.018, 0.016, a.hair, 0.016);
    }, (l, b) => {
      const z = 0.072, er = 0.0092 * H, mouth = (z - 0.034) * H, paints: Paint[] = [];
      for (const k of [-1, 1]) {
        const [p, n] = settle(l, [k * 0.0215 * H, 0.063 * H, (z - 0.0005) * H], er * 0.42, 0.003 * H);
        eye(b, p, norm([n[0] * 0.35, 1, 0]), er, '#5a3a22');
        paints.push(lid(p, er, shade(a.skin, 0.55), 1.35));
      }
      paints.push({ c: shade(a.hair, 0.8), at: (p) => { const x = Math.abs(p[0]) / H, h = p[2] / H - z; return p[1] / H > 0.038 && x > 0.01 && x < 0.034 ? step(0.0045, 0.002, Math.abs(h - 0.0165 + (x - 0.02) ** 2 * 9)) * 0.85 : 0; } });
      paints.push({ c: '#a8554f', at: (p) => (p[1] / H > 0.038 && Math.abs(p[0]) < 0.018 * H ? step(0.0062, 0.0025, Math.abs((p[2] - mouth) / H - (p[0] / H) ** 2 * 9)) * 0.75 : 0) });
      return paints;
    });
    this.legs = [-1, 1].map((k) => {
      const hip = limb([k * 0.047, 0, HIP], 520, (P) => P([0, 0, 0], [0, 0.004, KNEE - HIP], 0.053, 0.039, a.pants));
      const knee = limb([0, 0, KNEE - HIP], 520, (P) => { P([0, 0.002, 0], [0, -0.006, ANKLE - KNEE + 0.02], 0.039, 0.029, a.pants); P([0, -0.006, ANKLE - KNEE + 0.03], [0, -0.004, ANKLE - KNEE - 0.004], 0.029, 0.031, a.pants); });
      const foot = limb([0, 0, ANKLE - KNEE], 520, (P) => { P([0, -0.014, -0.026], [k * 0.006, 0.085, -0.032], 0.0245, 0.022, a.shoes, 0.012, [1, 1, 0.85]); P([0, -0.006, 0], [0, -0.008, -0.02], 0.022, 0.024, a.shoes); });
      knee.add(foot); hip.add(knee);
      return { hip, knee, foot };
    });
    this.arms = [-1, 1].map((k) => {
      const sh = limb([k * 0.114, -0.004, SHOULDER], 420, (P) => P([0, 0, 0], [k * 0.014, 0, ELBOW - SHOULDER], 0.0335, 0.0265, a.shirt));
      const w = WRIST - ELBOW, el = limb([k * 0.014, 0, ELBOW - SHOULDER], 900, (P) => {
        P([0, 0, w * 0.2], [0, 0, w], 0.0215, 0.0165, a.skin, 0.006);
        P([0, 0, w - 0.008], [0, 0.002, w - 0.045], 0.0165, 0.016, a.skin, 0.01, [0.72, 1.1, 1]); P([0, 0.002, w - 0.045], [0, 0.006, w - 0.075], 0.013, 0.0085, a.skin, 0.012, [0.7, 1.35, 1]);
        P([0, 0.004, w - 0.018], [-k * 0.004, 0.024, w - 0.05], 0.008, 0.006, a.skin, 0.008);
      });
      el.add(limb([0, 0, 0], 260, (P) => P([0, 0, 0], [0, 0, w * 0.32], 0.0265, 0.0245, a.shirt)));
      sh.add(el);
      return { sh, el };
    });
    torso.add(this.head, ...this.legs.map((l) => l.hip), ...this.arms.map((l) => l.sh));
    this.body.add(torso);
    // Sombra macia sob os pés, que prende o boneco ao chão mesmo onde o sol não bate.
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d')!, r = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false }));
    this.blob.position.y = 0.022; this.blob.renderOrder = 2; this.blob.userData.own = true;
    this.root.add(this.body, this.blob);
    this.pose();
  }

  /** Avança a animação. `speed` em cm/s. Devolve verdadeiro enquanto ainda há movimento a mostrar. */
  animate(dt: number, o: { speed: number; stairs: boolean; ladder: boolean }) {
    const want = Math.min(1, o.speed / 110), ease = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, dt * k);
    this.pace = ease(this.pace, want, 10); if (Math.abs(this.pace - want) < 0.01) this.pace = want;
    this.climb = ease(this.climb, o.ladder ? 1 : 0, 8); if (!o.ladder && this.climb < 0.02) this.climb = 0;
    this.reach = Math.max(0, this.reach - dt * 1.7);
    // Um passo de cada perna a cada 1,45 m; nos degraus, um por degrau.
    this.phase += (o.speed * dt * Math.PI * 2) / (o.ladder ? 62 : o.stairs ? 66 : 145);
    this.pose(o.stairs ? 1 : 0);
    return this.pace > 0 || this.reach > 0 || this.climb > 0;
  }
  /** Estica o braço, para abrir alguma coisa. */
  touch() { this.reach = 1; }
  private pose(stairs = 0) {
    const w = this.pace, s = Math.sin(this.phase), up = this.climb;
    this.legs.forEach((l, i) => {
      const q = i ? s : -s, lift = Math.max(0, i ? Math.cos(this.phase) : -Math.cos(this.phase));
      // Girar em x para trás leva a perna à frente.
      l.hip.rotation.x = -(q * 0.5 + (stairs * 0.45 + up * 0.7) * lift) * w - up * 0.35;
      l.knee.rotation.x = (lift * (0.95 + stairs * 0.4 + up * 0.5) + 0.08) * w + up * 0.5;
      l.foot.rotation.x = -l.hip.rotation.x * 0.25 - lift * 0.15 * w;
    });
    const hand = Math.sin(Math.min(1, this.reach * 1.15) * Math.PI);
    this.arms.forEach((l, i) => {
      const q = i ? -s : s, r = i ? hand : 0;
      l.sh.rotation.x = -q * 0.42 * w * (1 - up) - r * 1.25 - up * (2.2 + q * 0.45);
      l.sh.rotation.z = (i ? 1 : -1) * (0.05 + up * 0.06);
      l.el.rotation.x = -(0.14 + 0.32 * w + Math.max(0, -q) * 0.2 * w) * (1 - up) - r * 0.35 - up * (0.7 - q * 0.35);
    });
    this.body.position.y = (Math.abs(Math.cos(this.phase)) * 0.018 - 0.012) * w * (1 - up);
    this.body.rotation.x = 0.045 * w;
    this.head.rotation.x = -0.035 * w - up * 0.25;
  }
  show(v: boolean) { this.root.visible = v; }
  dispose() { this.root.traverse((o) => { if (o.userData.own) (o as THREE.Mesh).geometry.dispose(); }); const m = this.blob.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.root.removeFromParent(); }
}
