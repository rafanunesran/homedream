/**
 * Boneco do passeio em 3ª pessoa: uma pele só presa a um esqueleto, com roupa, cabelo e rosto próprios.
 * As formas ficam em person/ e os acabamentos (pele, malha, brim, fios) em surface.ts. Olha para +z.
 */
import * as THREE from 'three';
import type { Avatar } from '../model/avatar';
import { ANKLE, BONES, fitOf, HEADJ, HIP, KNEE, LEGX, OPEN, collarGeo, pantsGeo, shirtGeo, shoeGeo, skinGeo, skirtGeo, TALL, UPPER, WAIST } from './person/body';
import { eyeball, faceHair, glassesGeo, hairGeo, hatGeo, headGeo, irisMap, lidGeo } from './person/head';
import { dress, type Finish } from './surface';

/** Formas já esculpidas: trocar só a cor não refaz nada, e voltar a um corte é na hora. */
const made = new Map<string, unknown>();
function keep<T>(key: string, make: () => T): T {
  let v = made.get(key) as T | undefined;
  if (v === undefined) v = make(); else made.delete(key);
  made.set(key, v);
  if (made.size > 40) made.delete(made.keys().next().value!);
  return v;
}
/** Todas as formas de um boneco, cada uma com a chave que diz quando dá para reaproveitar. */
const shapes = (a: Avatar) => {
  const f = fitOf(a), shape = `${a.build} ${a.shape}`, soft = f.curvy, dressed = a.bottom === 'vestido', skirt = dressed || a.bottom === 'saia', hat = a.hat !== 'nenhum';
  return {
    skin: () => keep(`pele ${shape} ${a.top} ${a.bottom === 'calca'}`, () => skinGeo(a)),
    top: () => keep(`cima ${shape} ${a.top} ${skirt || a.bottom}`, () => shirtGeo(a)),
    collar: () => a.top === 'regata' ? null : keep(`gola ${shape}`, () => collarGeo(a)),
    bottom: () => skirt ? keep(`saia ${shape} ${dressed}`, () => skirtGeo(a)) : keep(`baixo ${shape} ${a.bottom}`, () => pantsGeo(a)),
    shoes: () => keep(`pes ${shape}`, () => shoeGeo(f)),
    head: () => keep(`rosto ${soft}`, () => headGeo(soft)),
    lids: () => [-1, 1].map((k) => keep(`palpebra ${k} ${soft}`, () => lidGeo(k, soft))),
    face: () => keep(`pelos ${soft} ${a.beard}`, () => faceHair(soft, a.beard)),
    hair: () => keep(`cabelo ${a.cut} ${hat}`, () => hairGeo(a.cut, hat)),
    hat: () => hat ? keep(`chapeu ${a.hat} ${a.cut}`, () => hatGeo(a.hat, a.cut === 'cacheado' ? 0.0045 : a.cut === 'careca' || a.cut === 'raspado' ? 0.0005 : 0.003)) : null,
    glasses: () => a.lenses === 'nao' ? null : keep('oculos', glassesGeo),
  };
};
/** Esculpe as formas aos poucos, uma por vez, para a tela não parar quando o boneco aparecer. `done` é chamado no fim. Devolve como cancelar. */
export function warm(a: Avatar, done: () => void) {
  const l = Object.values(shapes(a)) as (() => unknown)[]; let t = 0;
  const next = () => { l.shift()?.(); if (l.length) t = window.setTimeout(next, 16); else done(); };
  t = window.setTimeout(next, 16); return () => clearTimeout(t);
}
/** Tom de `c` clareado (k > 1) ou escurecido. */
const tint = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

export class Puppet {
  readonly root = new THREE.Group();
  readonly size: number;
  private body = new THREE.Group();
  private bones: Record<(typeof BONES)[number], THREE.Bone>;
  private skeleton: THREE.Skeleton;
  private mats: THREE.Material[] = [];
  private maps: THREE.Texture[] = [];
  private blob: THREE.Mesh;
  private phase = 0;
  /** Quanto a pose de andar vale agora, de 0 (parado) a 1. */
  private pace = 0;
  private reach = 0;
  private climb = 0;

  constructor(a: Avatar) {
    this.size = a.height / (TALL * 100);
    const f = fitOf(a), b = (this.bones = Object.fromEntries(BONES.map((n) => [n, new THREE.Bone()])) as typeof this.bones), S = Math.sin(OPEN), C = Math.cos(OPEN);
    /** Liga o osso ao pai, com a junta em medidas do corpo. */
    const at = new Map<THREE.Bone, THREE.Vector3>(), join = (o: THREE.Bone, up: THREE.Bone | null, x: number, y: number, z: number) => { const p = new THREE.Vector3(x, z, y).multiplyScalar(TALL); at.set(o, p); o.position.copy(p); if (up) { o.position.sub(at.get(up)!); up.add(o); } };
    join(b.quadril, null, 0, 0, WAIST - 0.04); join(b.peito, b.quadril, 0, -0.006, 0.62); join(b.cabeca, b.peito, 0, -0.008, HEADJ - 0.015);
    for (const [k, e] of [[-1, 'E'], [1, 'D']] as const) {
      join(b[`braco${e}`], b.peito, k * f.sx, -0.008, 0.79); join(b[`ante${e}`], b[`braco${e}`], k * (f.sx + UPPER * S), -0.008, 0.79 - UPPER * C);
      join(b[`coxa${e}`], b.quadril, k * LEGX, 0, HIP); join(b[`canela${e}`], b[`coxa${e}`], k * LEGX, 0, KNEE); join(b[`pe${e}`], b[`canela${e}`], k * LEGX, -0.012, ANKLE);
    }
    this.body.add(b.quadril); this.body.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(BONES.map((n) => b[n]));
    const paint = (color: string, finish: Finish) => { const o = { color, side: THREE.DoubleSide }, m = dress(finish === 'cabelo' ? new THREE.MeshPhysicalMaterial({ ...o, specularIntensity: 0.55, specularColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25) }) : new THREE.MeshStandardMaterial(o), finish); this.mats.push(m); return m; };
    const wear = (g: THREE.BufferGeometry, m: THREE.Material) => { const k = new THREE.SkinnedMesh(g, m); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; k.bind(this.skeleton, new THREE.Matrix4()); this.body.add(k); };
    // Cabeça: presa inteira ao osso dela.
    const head = new THREE.Group(); head.position.copy(at.get(b.cabeca)!).negate(); b.cabeca.add(head);
    const fix = (g: THREE.BufferGeometry | THREE.BufferGeometry[], m: THREE.Material, shadow = true) => { for (const q of Array.isArray(g) ? g : [g]) { const k = new THREE.Mesh(q, m); k.castShadow = shadow; k.receiveShadow = true; head.add(k); } };

    const skin = paint(a.skin, 'derme'), hair = paint(a.hair, 'cabelo'), cloth = paint(a.shirt, 'malha'), dressed = a.bottom === 'vestido', skirt = dressed || a.bottom === 'saia', form = shapes(a), collar = form.collar(), shoes = form.shoes(), hat = form.hat(), glasses = form.glasses();
    wear(form.skin(), skin); wear(form.top(), cloth); if (collar) wear(collar, cloth);
    wear(form.bottom(), dressed ? cloth : paint(a.pants, skirt ? 'malha' : 'brim'));
    wear(shoes.upper, paint(a.shoes, 'tenis')); wear(shoes.sole, paint('#e9e6df', 'tenis'));

    fix(form.head(), skin);
    const iris = irisMap(a.eyes), eye = new THREE.MeshStandardMaterial({ map: iris, roughness: 0.08, envMapIntensity: 1.3 }); this.maps.push(iris); this.mats.push(eye);
    for (const k of [-1, 1]) fix(keep(`olho ${k}`, () => eyeball(k)), eye, false);
    for (const g of form.lids()) fix(g, skin, false);
    fix(form.face(), a.beard === 'rala' ? paint(tint(a.hair, 0.8), 'cabelo') : hair, false);
    fix(form.hair(), hair);
    if (hat) { fix(hat.main, paint(a.hatColor, 'malha')); if (hat.trim.length) fix(hat.trim, paint(tint(a.hatColor, 0.18), 'malha')); }
    if (glasses) {
      const frame = new THREE.MeshStandardMaterial({ color: '#17130f', roughness: 0.22 }), dark = a.lenses === 'sol', lens = new THREE.MeshStandardMaterial({ color: dark ? '#14100d' : '#eaf2f6', roughness: 0.04, transparent: true, opacity: dark ? 0.9 : 0.14, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
      this.mats.push(frame, lens); fix(glasses.frame, frame); fix(glasses.lens, lens, false);
    }
    // Sombra macia sob os pés, que prende o boneco ao chão mesmo onde o sol não bate.
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d')!, r = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64);
    const soil = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false });
    this.mats.push(soil); this.maps.push(soil.map!);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.62).rotateX(-Math.PI / 2), soil);
    this.blob.position.y = 0.022; this.blob.renderOrder = 2;
    this.root.add(this.body, this.blob);
    this.root.scale.setScalar(this.size);
    this.pose();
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
    const w = this.pace, s = Math.sin(this.phase), up = this.climb, b = this.bones, hand = Math.sin(Math.min(1, this.reach * 1.15) * Math.PI), S = Math.sin(OPEN), C = Math.cos(OPEN);
    ([[-1, 'E'], [1, 'D']] as const).forEach(([k, e], i) => {
      const q = i ? s : -s, lift = Math.max(0, i ? Math.cos(this.phase) : -Math.cos(this.phase)), hip = b[`coxa${e}`], knee = b[`canela${e}`], arm = b[`braco${e}`];
      // Girar em x para trás leva a perna à frente.
      hip.rotation.x = -(q * 0.44 + (stairs * 0.45 + up * 0.7) * lift) * w - up * 0.35;
      hip.rotation.z = k * 0.018 * (1 - w);
      knee.rotation.x = (lift * (0.95 + stairs * 0.4 + up * 0.5) + 0.07) * w + up * 0.5;
      // O calcanhar toca primeiro e a ponta empurra no fim do passo.
      b[`pe${e}`].rotation.x = -hip.rotation.x * 0.25 - lift * 0.2 * w + Math.max(0, -q) * 0.22 * w - Math.max(0, q) * 0.16 * w;
      // Braço: solta ao lado do corpo a pose aberta em que ele foi esculpido.
      const o = -q, r = i ? 0 : hand;
      arm.rotation.set(-o * 0.4 * w * (1 - up) + 0.03 - r * 1.25 - up * (2 + o * 0.4), 0, -k * (OPEN - 0.13 + up * 0.08));
      const bend = -(0.16 + 0.3 * w + Math.max(0, -o) * 0.2 * w) * (1 - up) - r * 0.35 - up * (0.7 - o * 0.35);
      b[`ante${e}`].quaternion.setFromAxisAngle(new THREE.Vector3(C, k * S, 0), bend);
    });
    const hips = b.quadril.position; hips.x = -s * 0 + Math.cos(this.phase) * -0.012 * w; b.quadril.rotation.set(0.02 * w, -s * 0.09 * w, Math.cos(this.phase) * 0.028 * w);
    b.peito.rotation.set(0.03 * w, s * 0.17 * w, -Math.cos(this.phase) * 0.034 * w);
    b.cabeca.rotation.set(-0.045 * w - up * 0.25, -s * 0.08 * w, Math.cos(this.phase) * 0.006 * w);
    this.body.position.y = (Math.abs(Math.cos(this.phase)) * 0.018 - 0.014) * w * (1 - up);
  }
  show(v: boolean) { this.root.visible = v; }
  dispose() { for (const m of [...this.mats, ...this.maps]) m.dispose(); this.blob.geometry.dispose(); this.skeleton.dispose(); this.root.removeFromParent(); }
}
