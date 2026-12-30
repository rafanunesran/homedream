/**
 * Boneco do passeio em 3ª pessoa: corpo em partes articuladas, na mesma pele esculpida das pessoas do catálogo.
 * Rosto genérico, sem retratar ninguém. Olha para +z.
 */
import * as THREE from 'three';
import { mat, M } from './build3d';
import { eye, lid, settle, shade, step } from './forms/animals';
import { Brush, norm, type V } from './forms/brush';
import { lay, mesh, skin, type Paint, type Prim } from './forms/sculpt';
import type { Avatar } from '../model/avatar';

/** Altura em que o boneco é esculpido, em cm; a altura escolhida entra como escala. */
const H = 170;
const HIP = 0.49, KNEE = 0.27, ANKLE = 0.05, SHOULDER = 0.778, ELBOW = 0.625, WRIST = 0.497;

type Add = (a: V, b: V, ra: number, rb: number, c: string, k?: number, sq?: V) => void;
/** Esculpe uma parte e devolve o grupo com a origem na junta dela. */
function limb(at: V, n: number, draw: (add: Add) => void, more?: (l: Prim[], b: Brush) => Paint[]) {
  const l: Prim[] = [], b = new Brush(), S = (v: V): V => [v[0] * H, v[1] * H, v[2] * H];
  draw((p, q, ra, rb, c, k = 0.012, sq) => l.push({ a: S(p), b: S(q), ra: ra * H, rb: rb * H, k: k * H, c, sq }));
  const paints = more?.(l, b) ?? [];
  lay(b, skin(l, paints, mesh(l, n), undefined, undefined, undefined, 0.05));
  return place(at, b);
}
/** Põe a forma no grupo da junta. */
function place(at: V, b: Brush) {
  const geo = b.geometry(), [w, h, d] = geo.userData.size as number[], mid = geo.userData.mid as number[], k = new THREE.Mesh(geo, mat('#ffffff', 'pele')), g = new THREE.Group();
  k.scale.setScalar(Math.max(w, h, d) * M);
  k.position.set(mid[0] * M, mid[1] * M, mid[2] * M);
  k.castShadow = k.receiveShadow = true;
  k.userData.own = true;
  g.add(k);
  g.position.set(at[0] * H * M, at[2] * H * M, at[1] * H * M);
  return g;
}

/** Quanto cada porte alarga o tronco (t), os ombros (s) e os membros (m). */
const BUILD: Record<Avatar['build'], { t: number; s: number; m: number; belly?: boolean }> = { magro: { t: 0.88, s: 0.93, m: 0.86 }, medio: { t: 1, s: 1, m: 1 }, forte: { t: 1.06, s: 1.17, m: 1.2 }, cheio: { t: 1.24, s: 1.1, m: 1.18, belly: true } };

const FRAME = new THREE.MeshStandardMaterial({ color: '#1f1c19', roughness: 0.35, side: THREE.DoubleSide });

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

  private skirt: THREE.Group | null = null;
  readonly size: number;

  constructor(a: Avatar) {
    this.size = a.height / H;
    const { t, s, m, belly } = BUILD[a.build], curvy = a.shape === 'curvas', dress = a.bottom === 'vestido', low = dress ? a.shirt : a.pants;
    // Cada peça de roupa é uma malha, para a barra e a gola saírem nítidas.
    const bare = a.top === 'regata', sx = 0.092 * s;
    const torso = limb([0, 0, 0], 1300, (P) => {
      P([0, 0, 0.56], [0, 0, 0.72], (curvy ? 0.059 : 0.068) * t, 0.078 * (t + s) / 2, a.shirt, 0.03, [1.14, 0.78, 1]);
      if (!bare) P([-sx, -0.004, 0.785], [sx, -0.004, 0.785], 0.036, 0.036, a.shirt, 0.045);
      else for (const k of [-1, 1]) for (const f of [-1, 1]) P([k * 0.052 * s, f * 0.048, 0.735], [k * 0.05 * s, f * 0.006, 0.812], 0.014, 0.0125, a.shirt, 0.016);
      P([-0.03, 0, 0.535], [0.03, 0, 0.535], 0.059 * t, 0.059 * t, a.shirt, 0.03, [1, 0.95, 0.75]);
      if (belly) P([0, 0.026, 0.585], [0, 0.024, 0.63], 0.07, 0.066, a.shirt, 0.05, [1.15, 0.85, 1]);
      if (curvy) for (const k of [-1, 1]) P([k * 0.034 * t, 0.038 * t, 0.708], [k * 0.033 * t, 0.044 * t, 0.7], 0.034 * t, 0.032 * t, a.shirt, 0.025);
    });
    const hip = curvy ? 1.17 : 1, skirted = dress || a.bottom === 'saia', hx = skirted ? 0.026 : 0.042 * hip, hr = 0.055 * (curvy && !skirted ? 1.05 : 1);
    torso.add(limb([0, 0, 0], 420, (P) => P([-hx * t, 0, 0.495], [hx * t, 0, 0.495], hr * t, hr * t, low, 0.03, [1, 0.95, 1])));
    torso.add(limb([0, 0, 0], 420, (P) => {
      P([0, -0.004, 0.79], [0, 0, 0.88], 0.0285 * (m + 1) / 2, 0.025 * (m + 1) / 2, a.skin);
      if (bare) P([-sx, -0.004, 0.783], [sx, -0.004, 0.783], 0.0335, 0.0335, a.skin, 0.03);
    }));
    this.head = this.shapeHead(a);
    const legs = a.bottom === 'calca', thigh = legs || a.bottom === 'short' ? a.pants : a.skin, thick = m * (curvy ? 1.06 : 1);
    this.legs = [-1, 1].map((k) => {
      const hip2 = limb([k * 0.047 * (1 + (t * hip - 1) * 0.8), 0, HIP], 520, (P) => P([0, 0, 0], [0, 0.004, KNEE - HIP], (legs || a.bottom === 'short' ? 0.053 : skirted ? 0.041 : 0.049) * thick, (legs ? 0.039 : 0.034) * m, legs ? a.pants : a.skin));
      // A perna do short é mais larga que a coxa e para acima do joelho.
      if (a.bottom === 'short') hip2.add(limb([0, 0, 0], 520, (P) => P([0, 0, 0], [0, 0.002, (KNEE - HIP) * 0.55], 0.055 * thick, 0.05 * thick, thigh)));
      const c = legs ? a.pants : a.skin, w = legs ? 1 : 0.86;
      const knee = limb([0, 0, KNEE - HIP], 520, (P) => {
        P([0, 0.002, 0], [0, -0.006, ANKLE - KNEE + 0.02], 0.039 * w * m, 0.029 * (legs ? 1 : 0.72) * m, c);
        if (legs) P([0, -0.006, ANKLE - KNEE + 0.03], [0, -0.004, ANKLE - KNEE - 0.004], 0.029 * m, 0.031 * m, c);
        else P([0, -0.012, -0.06], [0, -0.01, -0.1], 0.028 * m, 0.024 * m, c, 0.02);
      });
      const foot = limb([0, 0, ANKLE - KNEE], 520, (P) => { P([0, -0.014, -0.026], [k * 0.006, 0.085, -0.032], 0.0245, 0.022, a.shoes, 0.012, [1, 1, 0.85]); P([0, -0.006, 0], [0, -0.008, -0.02], 0.022, 0.024, a.shoes); });
      knee.add(foot); hip2.add(knee);
      return { hip: hip2, knee, foot };
    });
    if (skirted) torso.add((this.skirt = this.sew(low, t * hip, dress ? 0.29 : 0.32)));
    this.arms = [-1, 1].map((k) => {
      const long = a.top === 'longa', drop = ELBOW - SHOULDER;
      const sh = limb([k * (0.022 + sx), -0.004, SHOULDER], 420, (P) => P([0, 0, 0], [k * 0.014, 0, drop], (long ? 0.0335 : 0.0295) * m, (long ? 0.0265 : 0.0225) * m, long ? a.shirt : a.skin));
      if (a.top === 'curta') sh.add(limb([0, 0, 0], 420, (P) => P([0, 0, 0], [k * 0.007, 0, drop * 0.5], 0.034 * m, 0.0325 * m, a.shirt)));
      const w = WRIST - ELBOW, el = limb([k * 0.014, 0, drop], 900, (P) => {
        P([0, 0, long ? w * 0.6 : 0], [0, 0, w], (long ? 0.018 : 0.0225) * m, 0.0165 * (m + 1) / 2, a.skin, 0.006);
        P([0, 0, w - 0.008], [0, 0.002, w - 0.045], 0.0165, 0.016, a.skin, 0.01, [0.72, 1.1, 1]); P([0, 0.002, w - 0.045], [0, 0.006, w - 0.075], 0.013, 0.0085, a.skin, 0.012, [0.7, 1.35, 1]);
        P([0, 0.004, w - 0.018], [-k * 0.004, 0.024, w - 0.05], 0.008, 0.006, a.skin, 0.008);
      });
      if (long) el.add(limb([0, 0, 0], 420, (P) => P([0, 0, 0], [0, 0, w * 0.84], 0.0265 * m, 0.0205 * m, a.shirt)));
      sh.add(el);
      return { sh, el };
    });
    this.root.scale.setScalar(this.size);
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

  private shapeHead(a: Avatar) {
    const z = 0.072, hat = a.hat !== 'nenhum', none = a.cut === 'careca', shaved = a.cut === 'raspado', tied = a.cut === 'rabo' || a.cut === 'coque';
    const head = limb([0, 0, 0.86], 4200, (P) => {
      P([0, 0.002, z + 0.006], [0, 0.01, z + 0.004], 0.06, 0.058, a.skin, 0.02, [0.86, 1, 1.02]);
      P([0, 0.024, z - 0.036], [0, 0.036, z - 0.044], 0.036, 0.026, a.skin, 0.03, [1, 1, 0.9]);
      P([0, 0.064, z + 0.002], [0, 0.072, z - 0.014], 0.0055, 0.0085, a.skin, 0.008);
      for (const k of [-1, 1]) { P([k * 0.052, 0.004, z + 0.002], [k * 0.054, 0.002, z - 0.018], 0.011, 0.008, a.skin, 0.006, [0.45, 1, 1]); P([k * 0.028, 0.042, z - 0.012], [k * 0.026, 0.042, z - 0.02], 0.017, 0.015, a.skin, 0.02); }
    }, (l, b) => {
      const er = 0.0092 * H, mouth = (z - 0.034) * H, paints: Paint[] = [];
      for (const k of [-1, 1]) {
        const [p, n] = settle(l, [k * 0.0215 * H, 0.063 * H, (z - 0.0005) * H], er * 0.42, 0.003 * H);
        eye(b, p, norm([n[0] * 0.35, 1, 0]), er, a.eyes);
        paints.push(lid(p, er, shade(a.skin, 0.55), 1.35));
      }
      paints.push({ c: shade(a.hair, 0.8), at: (p) => { const x = Math.abs(p[0]) / H, h = p[2] / H - z; return p[1] / H > 0.038 && x > 0.01 && x < 0.034 ? step(0.0045, 0.002, Math.abs(h - 0.0165 + (x - 0.02) ** 2 * 9)) * 0.85 : 0; } });
      if (a.beard === 'rala') paints.push({ c: a.hair, at: (p) => { const x = p[0] / H, y = p[1] / H, h = p[2] / H - z; return y > -0.002 && h > -0.075 ? step(-0.019, -0.03, h - Math.abs(x) * 0.42 + Math.max(0, 0.045 - y) * 0.12) * 0.5 : 0; } });
      paints.push({ c: '#a8554f', at: (p) => (p[1] / H > 0.038 && Math.abs(p[0]) < 0.018 * H ? step(0.0062, 0.0025, Math.abs((p[2] - mouth) / H - (p[0] / H) ** 2 * 9)) * 0.75 : 0) });
      return paints;
    });
    // Cabelo e barba em malhas próprias, para o contorno sair nítido.
    if (!none) head.add(limb([0, 0, 0], a.cut === 'cacheado' ? 6000 : 3600, (P) => {
      if (shaved) { P([0, -0.007, z + 0.014], [0, -0.004, z + 0.014], 0.0605, 0.0598, a.hair, 0.004, [0.885, 1, 1]); return; }
      // Com chapéu, o alto do cabelo fica dentro dele.
      P([0, -0.008, z + (hat ? 0.01 : 0.016)], [0, -0.006, z + (hat ? 0.011 : 0.018)], hat ? 0.061 : 0.0635, hat ? 0.0595 : 0.062, a.hair, 0.008, [0.9, 1, 1]);
      if (!hat && !tied && a.cut !== 'cacheado') P([-0.02, 0.04, z + 0.054], [0.026, 0.038, z + 0.05], 0.018, 0.016, a.hair, 0.016);
      if (a.cut === 'medio' || a.cut === 'longo') {
        const end = a.cut === 'longo' ? -0.15 : -0.062;
        P([0, -0.028, z], [0, a.cut === 'longo' ? -0.062 : -0.034, z + end], 0.056, a.cut === 'longo' ? 0.04 : 0.046, a.hair, 0.02, [1.08, 0.62, 1]);
        for (const k of [-1, 1]) P([k * 0.047, 0.006, z + 0.022], [k * 0.053, -0.008, z + Math.max(end, -0.09)], 0.019, 0.016, a.hair, 0.014);
      }
      if (a.cut === 'coque') P([0, -0.062, z + (hat ? -0.02 : 0.038)], [0, -0.066, z + (hat ? -0.022 : 0.04)], 0.027, 0.026, a.hair, 0.006);
      if (a.cut === 'rabo') { const y = z + (hat ? -0.012 : 0.02); P([0, -0.06, y], [0, -0.078, y + 0.002], 0.013, 0.02, a.hair, 0.008); P([0, -0.078, y], [0, -0.09, y - 0.06], 0.02, 0.022, a.hair, 0.014); P([0, -0.09, y - 0.06], [0, -0.084, y - 0.13], 0.022, 0.007, a.hair, 0.014); }
      if (a.cut === 'cacheado') for (let i = 0; i < 64; i++) {
        // Cachos espalhados por igual na parte da cabeça que tem cabelo.
        const h = 1 - ((i + 0.5) / 64) * 1.5, q = Math.sqrt(1 - h * h), w = i * 2.39996, x = Math.cos(w) * q, y = Math.sin(w) * q;
        if ((hat && h > 0.05) || (y > 0.35 && h < 0.52) || (y > 0.1 && h < 0.05)) continue;
        const c: V = [x * 0.061, y * 0.064 - 0.008, z + 0.014 + h * 0.066];
        P(c, [c[0] * 1.02, c[1], c[2] - 0.002], 0.0165, 0.0165, a.hair, 0.005);
      }
    }));
    if (a.beard === 'cheia' || a.beard === 'bigode') head.add(limb([0, 0, 0], a.beard === 'cheia' ? 2600 : 700, (P) => {
      if (a.beard === 'cheia') { P([-0.03, 0.03, z - 0.046], [0.03, 0.03, z - 0.046], 0.021, 0.021, a.hair, 0.012); P([-0.014, 0.05, z - 0.052], [0.014, 0.05, z - 0.052], 0.017, 0.017, a.hair, 0.012); for (const k of [-1, 1]) P([k * 0.049, 0.008, z - 0.008], [k * 0.04, 0.024, z - 0.04], 0.009, 0.016, a.hair, 0.01); }
      if (a.beard === 'bigode' || a.beard === 'cheia') for (const k of [-1, 1]) P([k * 0.003, 0.066, z - 0.0225], [k * 0.017, 0.058, z - 0.029], 0.0052, 0.0032, a.hair, 0.004);
    }));
    if (hat) head.add(limb([0, 0, 0], 5000, (P) => {
      const c = a.hatColor, big = a.cut === 'cacheado' ? 1.04 : 1;
      P([0, 0.002, z + 0.036], [0, 0.003, z + (a.hat === 'chapeu' ? 0.052 : 0.036)], 0.0685 * big, (a.hat === 'chapeu' ? 0.058 : 0.0685) * big, c, 0.01, [0.92, 1, 0.86]);
      if (a.hat === 'bone') P([0, 0.07, z + 0.031], [0, 0.092, z + 0.026], 0.043, 0.038, c, 0.006, [1, 1, 0.16]);
    }));
    if (a.hat === 'chapeu') head.add(this.brim(a.hatColor, z + 0.026));
    if (a.lenses !== 'nao') head.add(this.glasses(a.lenses === 'sol'));
    return head;
  }
  /** Aba redonda do chapéu, um pouco caída na ponta. */
  private brim(c: string, z: number) {
    const b = new Brush();
    b.grid(48, 20, (u, v) => {
      // Vai por cima até a ponta e volta por baixo.
      const q = v < 0.5 ? v * 2 : 2 - v * 2, w = -u * Math.PI * 2, r = 0.05 + 0.068 * q, up = v < 0.5 ? 0.0022 : -0.0022;
      return [Math.cos(w) * r * 0.96 * H, (z + 0.006 - 0.012 * q * q + up * Math.sqrt(1 - q * q * 0.99)) * H, Math.sin(w) * r * H];
    }, () => c);
    return place([0, 0, 0], b);
  }
  /** Armação e, nos escuros, as lentes. */
  private glasses(dark: boolean) {
    const g = new THREE.Group(), u = H * M, z = 0.0715, r = 0.0152, put = (geo: THREE.BufferGeometry, x: number, y: number, h: number) => { const k = new THREE.Mesh(geo, FRAME); k.position.set(x * u, h * u, y * u); k.userData.own = true; g.add(k); return k; };
    for (const k of [-1, 1]) {
      const ring = put(new THREE.TorusGeometry(r * u, 0.0017 * u, 8, 28), k * 0.0222, 0.0745, z); ring.rotation.y = k * 0.16;
      if (dark) put(new THREE.CircleGeometry(r * u, 24), k * 0.0222, 0.0745, z).rotation.y = k * 0.16;
      const arm = put(new THREE.BoxGeometry(0.0025 * u, 0.003 * u, 0.071 * u), k * 0.0465, 0.037, z + 0.002); arm.rotation.y = -k * 0.26;
    }
    put(new THREE.BoxGeometry(0.015 * u, 0.003 * u, 0.0028 * u), 0, 0.077, z + 0.003);
    return g;
  }
  /** Saia: um tubo que abre para baixo, com o avesso. */
  private sew(c: string, wide: number, end: number) {
    const b = new Brush(), top = 0.565;
    b.grid(40, 16, (u, v) => {
      // O começo desce pelo lado de fora e o fim volta por dentro.
      const out = v < 0.86, q = out ? v / 0.86 : 1 - ((v - 0.86) / 0.14) * 0.35, w = -u * Math.PI * 2, h = top + (end - top) * q, r = (0.062 + 0.044 * Math.pow(q, 0.8)) * (out ? 1 : 0.965) * (1 + Math.cos(w * 9) * 0.022 * q);
      return [Math.cos(w) * r * wide * 1.14 * H, h * H, Math.sin(w) * r * wide * H];
    }, () => c);
    return place([0, 0, 0], b);
  }

  /** Avança a animação. `speed` em cm/s. Devolve verdadeiro enquanto ainda há movimento a mostrar. */
  animate(dt: number, o: { speed: number; stairs: boolean; ladder: boolean }) {
    const want = Math.min(1, o.speed / 110), ease = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, dt * k);
    this.pace = ease(this.pace, want, 10); if (Math.abs(this.pace - want) < 0.01) this.pace = want;
    this.climb = ease(this.climb, o.ladder ? 1 : 0, 8); if (!o.ladder && this.climb < 0.02) this.climb = 0;
    this.reach = Math.max(0, this.reach - dt * 1.7);
    // Um passo de cada perna a cada 1,45 m; nos degraus, um por degrau.
    this.phase += (o.speed * dt * Math.PI * 2) / (o.ladder ? 62 : o.stairs ? 66 : 145 * this.size);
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
    // A saia abre com o passo, para a perna não atravessar o pano.
    if (this.skirt) this.skirt.scale.z = 1 + (Math.abs(s) * 0.3 + stairs * 0.55) * w + up * 0.6;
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
