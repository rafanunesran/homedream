/**
 * Tecidos e estofados do 3D. Cada tecido é uma camada de uma só textura, desenhada no aparelho:
 * inclinação da trama (R e G), claridade (B) e aspereza (A). Repete sem emenda.
 */
import * as THREE from 'three';

export const FABRICS = ['linho', 'veludo', 'couro', 'boucle', 'trico', 'pelo', 'cortina', 'algodao', 'colcha'] as const;
export type Fabric = (typeof FABRICS)[number];
/** `tile`: lado da amostra em metros. `soft`: raio da borda estofada, em metros. `seam`: costura perto da borda. `sheen`: brilho de lado. */
export const CLOTH_LOOK: Record<Fabric, { tile: number; rough: number; soft: number; seam: number; sheen: number }> = {
  linho: { tile: 0.24, rough: 0.94, soft: 0.04, seam: 1, sheen: 0.15 }, veludo: { tile: 0.5, rough: 0.8, soft: 0.05, seam: 0.8, sheen: 1 }, couro: { tile: 0.32, rough: 0.46, soft: 0.05, seam: 1, sheen: 0 },
  boucle: { tile: 0.26, rough: 1, soft: 0.06, seam: 0, sheen: 0.3 }, trico: { tile: 0.24, rough: 1, soft: 0.02, seam: 0, sheen: 0.2 }, pelo: { tile: 0.4, rough: 1, soft: 0, seam: 0, sheen: 0.25 },
  cortina: { tile: 0.24, rough: 0.95, soft: 0, seam: 0, sheen: 0.1 }, algodao: { tile: 0.6, rough: 0.95, soft: 0.05, seam: 0, sheen: 0.1 }, colcha: { tile: 0.48, rough: 0.95, soft: 0.05, seam: 0, sheen: 0.15 },
};

/** Peças que são de pano, seja qual for a cor. */
const CLOTH = /^(sofa|poltrona|pufe|puff|cama|cortina|tapete|chaise|namoradeira|recamier|daybed|dayBed|berco|moises|almofadas|manta|cabeceira|passadeira$|capacho|tapecaria|macrame|rede|conversadeira|toalheiro$|bebeTapete|ursoPelucia|treliche|beliche|tenda|cadeiraEstofada|cadeiraEsc|cadeiraGamer|ombrelone|guardaSol|espreguicadeira|petCama|petCabana|cestoRoupaLimpa|cestoManta|cantoAlemao|banquetaEncosto|conjuntoVaranda|balancoVaranda)/;
/** Nestes, a cor escolhida é a da estrutura, não a do pano. */
const FRAME = /^(camaBau|camaCarro|camaPalete|camaFerro|camaEstante|camaEmbutida|camaCasinha|camaNavio|berco|poltronaPalhinha|cortinaBambu|cestoRoupaLimpa|cestoManta|camaElastica)/;
/** Nestes, o branco também é madeira pintada. */
const PAINTED = /^(camaAlta|camaAuxiliar|daybed|camaPrincesa)/;
const KINDS: [RegExp, Fabric][] = [
  [/^(tapete|bebeTapete|passadeira|capacho)/, 'pelo'], [/^(sofaChesterfield|poltronaReclinavel|cadeiraGamer)/, 'couro'],
  [/^(poltronaBerger|poltronaEgg|sofaCurvo|recamier|chaise|cabeceira|namoradeira)/, 'veludo'], [/^(sofaOrganico|sofaIlha|poltronaGiratoria|poltronaPuff|pufe|puff|ursoPelucia|toalheiro|camaPet|petCama|petCabana)/, 'boucle'],
  [/^(manta|macrame|rede|tapecaria|cestoManta)/, 'trico'], [/^(cortina|tenda|ombrelone|guardaSol|espreguicadeira)/, 'cortina'],
];
/** Tecido de uma peça, ou nulo se ela não é de pano. `wood` e `steel` dizem com o que a cor dela se parece. */
export function clothOf(type: string, own: boolean, color: string, wood: boolean, steel: boolean): Fabric | null {
  if (!CLOTH.test(type) || (own && FRAME.test(type)) || (color === '#f3f3f0' && PAINTED.test(type))) return null;
  const kind = KINDS.find(([r]) => r.test(type))?.[1], bed = /^(cama|berco|beliche|treliche|daybed|dayBed|moises)/.test(type);
  // Num tapete tudo é pano; nos outros, tom de madeira é pé ou estrado, e cinza-claro frio é ferragem.
  if (!own && kind !== 'pelo' && (wood || steel)) return null;
  // Haste de guarda-sol, base de cama box e pés pretos.
  if (!own && kind !== 'pelo' && /^#(33383d|4a4d50|26292c|1d1f21)$/.test(color) && !/^cadeiraGamer/.test(type)) return null;
  if (kind) return kind;
  return !bed ? 'linho' : own && /^(camaCapitone|camaRedonda|camaSuperKing)/.test(type) ? 'veludo' : own ? 'colcha' : 'algodao';
}

/* ---------- Desenho das tramas ---------- */

export const SIZE = 256;
const TAU = Math.PI * 2, mod = (a: number, n: number) => ((a % n) + n) % n;
const rnd = (x: number, y: number, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Ruído que se repete a cada `n` células. */
const noise = (u: number, v: number, n: number, s = 0, m = n) => {
  const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), c = (p: number, q: number) => rnd(mod(p, n), mod(q, m), s);
  return (c(i, j) * (1 - a) + c(i + 1, j) * a) * (1 - b) + (c(i, j + 1) * (1 - a) + c(i + 1, j + 1) * a) * b;
};
/** Distância ao grão mais próximo e a folga até o segundo, em células. */
const cells = (u: number, v: number, n: number, s: number) => {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
  for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) {
    const h = mod(i + p, n), k = mod(j + q, n), d = Math.hypot(i + p + 0.15 + 0.7 * rnd(h, k, s) - x, j + q + 0.15 + 0.7 * rnd(h, k, s + 1) - y);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return [a, b - a] as const;
};
/** Fio sobre fio: altura e tom de uma trama com `n` por `m` fios. */
const weave = (u: number, v: number, n: number, m: number, s: number) => {
  const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), over = (i + j) % 2 === 0, a = Math.sin((x - i) * Math.PI), b = Math.sin((y - j) * Math.PI);
  return { h: over ? a * (0.55 + 0.45 * b) : b * (0.55 + 0.45 * a), id: over ? rnd(i, Math.floor(v * 4), s) : rnd(j, Math.floor(u * 4) + 50, s + 1) };
};
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Altura (em mm), claridade e aspereza a mais ou a menos (0,5 não muda). */
const DRAW: Record<Fabric, (u: number, v: number) => [number, number, number]> = {
  linho: (u, v) => { const w = weave(u, v, 36, 36, 1), k = noise(u, v, 40, 3, 5) - noise(u, v, 5, 4, 40); return [w.h * 1.5, 0.27 + 0.18 * w.h + 0.14 * w.id + 0.1 * k, 0.5]; },
  veludo: (u, v) => { const a = noise(u, v, 5, 5) * 0.6 + noise(u, v, 11, 6) * 0.4, g = noise(u, v, 128, 7); return [g * 0.5 + a * 4, 0.3 + 0.17 * a + 0.12 * g, 0.4 + 0.2 * a]; },
  couro: (u, v) => { const [, e] = cells(u, v, 34, 8), [, f] = cells(u, v, 9, 10), c = clamp(e * 3.2), d = clamp(f * 9), a = noise(u, v, 4, 12); return [c * 0.8 + d * 0.9, 0.24 + 0.14 * c + 0.08 * d + 0.12 * a, 0.68 - 0.22 * c]; },
  boucle: (u, v) => { const [a] = cells(u, v, 22, 14), [b] = cells(u, v, 41, 16), h = clamp(1 - a * 1.15), k = clamp(1 - b * 1.2); return [h * 4 + k * 1.3, 0.2 + 0.32 * h + 0.13 * k, 0.5]; },
  trico: (u, v) => {
    const n = 14, x = u * n, i = Math.floor(x), f = x - i, y = v * 18 + Math.abs(f - 0.5) * 1.5, g = y - Math.floor(y), leg = Math.sin(((f * 2) % 1) * Math.PI), h = Math.pow(leg, 0.6) * (0.35 + 0.65 * Math.sin(g * Math.PI));
    return [h * 4, 0.2 + 0.36 * h + 0.06 * noise(u, v, 90, 18), 0.5];
  },
  pelo: (u, v) => { const [a] = cells(u, v, 40, 20), h = clamp(1 - a * 1.2), b = noise(u, v, 7, 22) * 0.6 + noise(u, v, 17, 23) * 0.4; return [h * 4 + b * 6, 0.18 + 0.36 * h + 0.24 * b, 0.5]; },
  cortina: (u, v) => { const w = weave(u, v, 48, 30, 24); return [w.h * 0.9, 0.3 + 0.14 * w.h + 0.1 * w.id + 0.14 * noise(u, v, 60, 26, 3), 0.5]; },
  algodao: (u, v) => { const a = noise(u + 0.08 * Math.sin(TAU * v), v, 4, 28, 7), b = noise(u, v, 11, 30), w = noise(u, v, 128, 32); return [a * 14 + b * 5 + w * 0.3, 0.38 + 0.1 * a + 0.06 * b + 0.06 * w, 0.5]; },
  colcha: (u, v) => {
    const p = (u + v) * 3, q = (u - v) * 3, a = Math.abs(Math.sin(p * Math.PI)), b = Math.abs(Math.sin(q * Math.PI)), m = Math.min(a, b), puff = Math.pow(a * b, 0.45), line = clamp(1 - m * 9);
    return [puff * 11 + noise(u, v, 24, 34) * 1.2, 0.33 + 0.16 * puff - 0.14 * line + 0.06 * noise(u, v, 100, 36), 0.5];
  },
};
/** Claridade que o shader (0,3 + 1,7 × B) transforma na cor sem mudança. */
export const PURE = 0.7 / 1.7;
/** Pontos de uma camada. */
export function drawFabric(f: Fabric): Uint8Array {
  const n = SIZE, H = new Float32Array(n * n), out = new Uint8Array(n * n * 4), step = (CLOTH_LOOK[f].tile * 1000) / n;
  const T = new Float32Array(n * n); let sum = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, [h, tone, rough] = DRAW[f]((x + 0.5) / n, (y + 0.5) / n); H[i] = h; T[i] = tone; sum += tone; out[i * 4 + 3] = clamp(rough) * 255; }
  // Na média, o pano fica com a cor que a pessoa escolheu.
  for (let i = 0; i < T.length; i++) out[i * 4 + 2] = clamp(T[i] - sum / T.length + PURE) * 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, dx = (H[y * n + ((x + 1) % n)] - H[y * n + mod(x - 1, n)]) / (2 * step), dy = (H[((y + 1) % n) * n + x] - H[mod(y - 1, n) * n + x]) / (2 * step);
    out[i] = clamp(0.5 - dx * 0.35) * 255; out[i + 1] = clamp(0.5 - dy * 0.35) * 255;
  }
  return out;
}

/** Textura com todas as camadas; cada uma só é desenhada quando o primeiro item a usa. */
export const cloth = { value: new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1) };
cloth.value.needsUpdate = true;
const drawn = new Set<Fabric>();
export function layerOf(f: Fabric): number {
  const n = FABRICS.indexOf(f);
  if (drawn.has(f)) return n;
  if (!drawn.size) cloth.value = Object.assign(new THREE.DataArrayTexture(new Uint8Array(SIZE * SIZE * 4 * FABRICS.length).fill(128), SIZE, SIZE, FABRICS.length), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
  drawn.add(f);
  (cloth.value.image.data as Uint8Array).set(drawFabric(f), n * SIZE * SIZE * 4);
  cloth.value.needsUpdate = true;
  return n;
}
