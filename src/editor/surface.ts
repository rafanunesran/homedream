/**
 * Acabamento das superfícies do 3D: relevo, rugosidade e ruído procedural.
 * Tudo é calculado no aparelho; nenhum arquivo de textura é baixado.
 */
import * as THREE from 'three';
import type { FloorMaterial, WallMaterial } from '../model/types';
import { cloth, CLOTH_LOOK, clothOf, FABRICS, layerOf, type Fabric } from './fabric';

export const isCloth = (f: Finish): f is Fabric => (FABRICS as readonly string[]).includes(f);
export type Finish = 'pintura' | 'madeira' | Fabric | 'metal' | 'folha' | 'louca' | 'chao' | 'mapa' | 'agua' | 'tela' | 'pelagem' | 'escama' | 'pele' | 'camadas' | Wear;
/** Acabamentos do boneco do passeio: pele, malha, brim, fios de cabelo e tênis. */
export type Wear = 'derme' | 'malha' | 'brim' | 'cabelo' | 'tenis';
/** `code` é o ramo no shader; `rough` e `metal` valem para o material inteiro. */
const FINISH: Record<Exclude<Finish, Fabric>, { code: number; rough: number; metal: number }> = {
  pintura: { code: 0, rough: 0.82, metal: 0 }, madeira: { code: 1, rough: 0.55, metal: 0 }, metal: { code: 3, rough: 0.36, metal: 0.7 },
  pelagem: { code: 9, rough: 0.9, metal: 0 }, escama: { code: 10, rough: 0.6, metal: 0 }, pele: { code: 11, rough: 0.55, metal: 0 },
  folha: { code: 4, rough: 0.62, metal: 0 }, louca: { code: 5, rough: 0.2, metal: 0 }, chao: { code: 6, rough: 1, metal: 0 }, mapa: { code: 7, rough: 1, metal: 0 }, agua: { code: 8, rough: 0.06, metal: 0 }, tela: { code: 5, rough: 0.12, metal: 0 },
  // Plástico impresso, com as linhas de cada camada.
  camadas: { code: -1, rough: 0.5, metal: 0 },
  derme: { code: 12, rough: 0.52, metal: 0 }, malha: { code: 13, rough: 0.92, metal: 0 }, brim: { code: 14, rough: 0.88, metal: 0 }, cabelo: { code: 15, rough: 0.56, metal: 0 }, tenis: { code: 16, rough: 0.58, metal: 0 },
};

/** Raio da quina, em metros. */
const EDGES: Partial<Record<Finish, number>> = { louca: 0.012, metal: 0.004, folha: 0.012, tela: 0.004, mapa: 0.003 };
export const edgeOf = (finish: string) => (isCloth(finish as Finish) ? 0.022 : EDGES[finish as Finish] ?? 0.005);

const WET = /^(vaso(Suspenso|CaixaAlta|Acessivel|Infantil|Inteligente|Monobloco|Preto|Turco)?$|lavatorio|cuba|banheira|bide|mictorio|pia|tanque|geladeira|freezer|frigobar|fogao|lava|microondas|cooktop|secadora|hidromassagem|jacuzzi|carro|moto|van|picape|piano)/;
const SCREEN = /^(tv|computador|notebook|homeTheater|fliperama|mesaGamer|estacaoDupla|cooktop)/;
/** Barro e pele: têm tom de madeira, mas não são. */
const CLAY = new Set(['#c98b6b', '#d9a983', '#b5694a', '#e8c7bd', '#b87345']);

const hsl = { h: 0, s: 0, l: 0 }, tmp = new THREE.Color();
/** O catálogo guarda só a cor de cada peça; o acabamento sai dela e do tipo do móvel. */
export function finishOf(color: string, type = '', own = false): Finish {
  tmp.set(color).getHSL(hsl, THREE.SRGBColorSpace);
  const { s, l } = hsl, h = hsl.h * 360, n = parseInt(color.slice(1), 16), cool = (n & 255) >= n >> 16;
  const wood = !CLAY.has(color) && h >= 17 && h <= 43 && s >= 0.18 && s <= 0.64 && l > 0.14 && l < 0.72, steel = cool && s < 0.2 && l > 0.42 && l < 0.92;
  const fabric = clothOf(type, own, color, wood, steel);
  if (fabric) return fabric;
  if (l < 0.16 && SCREEN.test(type)) return 'tela';
  if (wood) return 'madeira';
  if (steel && !own) return 'metal';
  if (h > 72 && h < 165 && s > 0.15 && l < 0.7 && !/^(ofi|art|imp3|feito3|esc[A-Z]|tanquePinceis|cadeiraEsc)/.test(type)) return 'folha';
  if (WET.test(type)) return 'louca';
  return 'pintura';
}

/* ---------- Ruído no shader ---------- */

/** Valores comuns a todos os materiais, trocados pela cena a cada quadro. */
export const shared = {
  hdDetail: { value: 1 }, hdMirror: { value: null as THREE.Texture | null }, hdMirrorAt: { value: new THREE.Matrix4() }, hdMirrorOn: { value: 0 }, hdPlane: { value: 0 }, hdCloth: cloth,
};
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
black.needsUpdate = true;
shared.hdMirror.value = black;
export const noMirror = black;

const VERT = `attribute vec4 hdC; attribute vec4 hdO; varying vec4 hdInk; uniform float hdEdge; varying vec3 hdP; varying vec3 hdN; varying vec3 hdW; varying vec3 hdE; varying vec3 hdS;`;
/** Marca, no uv, as formas com faixa de quina: 1 é a caixa; 2, 3 e 4 são os cilindros em y, x e z. */
export const EDGE = 512;
// Quina arredondada: a borda de cada face recua a mesma medida real, seja qual for o tamanho da peça, e a faixa entre as faces se abre.
const VERT_EDGE = `
  mat4 hdM = modelMatrix;
  #ifdef USE_INSTANCING
    hdM = modelMatrix * instanceMatrix;
  #endif
  hdS = vec3(length(hdM[0].xyz), length(hdM[1].xyz), length(hdM[2].xyz));
  if (uv.x > 500.) {
    int hdA = int(floor(uv.x / 512. + .1)); float hdB = min(hdEdge, .24 * min(hdS.x, min(hdS.y, hdS.z)));
    if (hdA == 5) {
      // Almofada: canto redondo de raio real e barriga leve no meio de cada face.
      vec3 H = hdS * .5; float mn = min(hdS.x, min(hdS.y, hdS.z)), R = min(.06, .44 * mn); vec3 s = abs(transformed) * 2., g = sign(transformed), q = min(s * 2., 1.), I = H - R, O = abs(normal);
      vec3 u = mix(q, vec3(0.), O), D = g * max(s - .5, 0.) * 2.; float K = mn < .17 ? .2 : .07, b = K * min(mn, .3) * (1. - u.x * u.x) * (1. - u.y * u.y) * (1. - u.z * u.z);
      vec3 N = normalize(D); transformed = (g * q * I + N * R + normal * b) / hdS;
      N = normalize(N + g * u * 2. * K * min(mn, .3) / max(I, vec3(.01)));
      HDNORMAL
    }
    else if (hdA == 1) transformed -= sign(transformed) * (1. - abs(normal)) * hdB / hdS;
    else {
      vec3 ax = hdA == 2 ? vec3(0., 1., 0.) : hdA == 3 ? vec3(1., 0., 0.) : vec3(0., 0., 1.);
      if (abs(dot(normal, ax)) > .97) transformed *= mix(1. - 2. * hdB / hdS, vec3(1.), ax);
      else transformed -= ax * sign(transformed) * hdB / hdS;
    }
  }`;
// A posição da peça já na medida real, para o ruído não esticar junto com ela, e com o lado maior em x, que é o do veio.
const VERT_MAIN = `
  hdInk = hdC; hdP = transformed * hdS; hdN = uv.x > 2500. ? normal * .98 : normal; hdE = transformed; hdW = (hdM * vec4(transformed, 1.)).xyz;
  // Móvel dobrado: a textura segue a peça reta, com a direção da face no quarto valor.
  if (hdO.w > 1.5) { hdS = vec3(1.); hdP = hdE = hdO.xyz; hdN = .98 * (hdO.w < 2.5 ? vec3(1., 0., 0.) : hdO.w < 3.5 ? vec3(0., 1., 0.) : vec3(0., 0., 1.)); }
  else if (hdKind == 1) { if (hdS.y > hdS.x && hdS.y >= hdS.z) { hdP = hdP.yxz; hdN = hdN.yxz; } else if (hdS.z > hdS.x) { hdP = hdP.zyx; hdN = hdN.zyx; } hdP += hdM[3].zxy * .37; }
  // Boneco: a textura fica presa à pose de descanso, e o uv diz a distância até a barra e as costuras.
  if (hdKind > 11) { hdP = position; hdN = normal; hdE = vec3(uv, 0.); }`;
const FRAG = `
varying vec4 hdInk; varying vec3 hdP; varying vec3 hdN; varying vec3 hdW; varying vec3 hdE; varying vec3 hdS;
uniform int hdKind; uniform sampler2DArray hdCloth; uniform int hdLayer; uniform vec4 hdWeft; uniform float hdDetail; uniform float hdMirrorOn; uniform float hdPlane; uniform float hdGloss; uniform sampler2D hdMirror; uniform mat4 hdMirrorAt;
float hdHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hdNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hdHash(i), hdHash(i + vec3(1,0,0)), f.x), mix(hdHash(i + vec3(0,1,0)), hdHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hdHash(i + vec3(0,0,1)), hdHash(i + vec3(1,0,1)), f.x), mix(hdHash(i + vec3(0,1,1)), hdHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// Some com a distância, antes de virar chuvisco.
float hdFade(float size) { return 1. - smoothstep(.25, .8, length(fwidth(hdW)) / size); }
// Relevo por altura, em metros (bump mapping sem textura).
vec3 hdBump(vec3 n, float h) {
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
// Inclina a face na direção do desenho do pano; \`t\` está no plano dele.
vec3 hdLean(vec3 n, vec2 uv, vec2 t) {
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), p = cross(dy, n), q = cross(n, dx); vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 T = p * ux.x + q * uy.x, B = p * ux.y + q * uy.y; float k = max(dot(T, T), dot(B, B));
  return k == 0. ? n : normalize(n + (T * t.x + B * t.y) * inversesqrt(k));
}
float hdWet = 0.; float hdH = 0.; float hdR = 0.; vec2 hdT = vec2(0.); vec2 hdUv = vec2(0.);
`;
const COLOR = `
// Cor do vértice: multiplica a da peça ou, com o quarto valor até zero, toma o lugar dela.
if (hdInk.a > .5) diffuseColor.rgb *= 1. + hdInk.rgb; else { diffuseColor.rgb = hdInk.rgb; if (hdInk.a < -.01) hdWet = -hdInk.a; }
if (hdKind > 11) {
  vec3 a = abs(hdN); vec2 q = a.x > a.y && a.x >= a.z ? hdP.zy : a.y >= a.z ? hdP.xz : hdP.xy; float f;
  if (hdKind == 12) {
    // Pele: tom irregular, poros e brilho diferente em cada área.
    float m = hdNoise(hdP * 24.), p = hdNoise(hdP * 95.); f = hdFade(.0035);
    diffuseColor.rgb *= mix(vec3(1.03, 1.02, 1.01), vec3(1.0, .93, .91), m * .7 + p * .3);
    if (f > 0.) hdH = (hdNoise(hdP * 620.) + .5 * hdNoise(hdP * 1300.)) * .00007 * f;
    hdR = (p - .5) * .14 - hdE.x * .2;
  }
  else if (hdKind == 13) {
    vec4 c = texture(hdCloth, vec3(q / .06, float(hdLayer)));
    diffuseColor.rgb *= mix(1., .3 + 1.7 * c.b, .65) * (.94 + .1 * hdNoise(hdP * 19.)); hdT = (c.rg - .502) * 1.7; hdUv = q; f = hdFade(.003);
    // Barra com costura dupla e gola canelada.
    float s = hdE.x; diffuseColor.rgb *= 1. - f * (.26 * (1. - smoothstep(.0004, .0013, abs(s - .017))) + .2 * (1. - smoothstep(.0004, .0013, abs(s - .0205))));
    float g = hdE.y, rib = 1. - smoothstep(.0165, .0175, g); diffuseColor.rgb *= 1. - .3 * f * (1. - smoothstep(.0004, .0016, abs(g - .0178))) - .16 * rib * f * (.5 + .5 * sin(atan(hdP.x, hdP.z) * 190.));
    hdH = smoothstep(.0225, .0205, s) * .0005 + rib * .0009;
  }
  else if (hdKind == 14) {
    // Brim: diagonal da sarja, fios claros soltos e costura lateral.
    f = hdFade(.0024); float tw = .5 + .5 * sin((q.x * .8 + q.y) * 3600.), sl = hdNoise(hdP * vec3(750., 90., 750.)), big = hdNoise(hdP * 13.);
    diffuseColor.rgb *= .86 + .13 * big + f * (.17 * (tw - .5) + .3 * (sl - .5)); hdH = (tw * .00012 + sl * .0002) * f; hdR = (sl - .5) * .1;
    float s = hdE.x, g = hdE.y, st = step(.3, fract(q.y * 260.));
    diffuseColor.rgb *= 1. - .35 * f * ((1. - smoothstep(.0004, .0012, abs(s - .022))) + (1. - smoothstep(.0003, .0014, g)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .26, .1), .55 * f * st * (1. - smoothstep(.0003, .0008, abs(g - .006))));
    hdH += smoothstep(.024, .021, s) * .0008;
  }
  else if (hdKind == 15) {
    // Fios: mechas claras e escuras correndo ao longo do cabelo.
    f = hdFade(.004); float s = hdNoise(vec3(hdE.y * 9., hdE.x * 1.4, 3.)), t = hdNoise(vec3(hdE.y * 46., hdE.x * 2.6, 9.));
    diffuseColor.rgb *= .58 + .5 * s + .46 * mix(.5, t, f); hdH = (t * .0004 + s * .0004) * f; hdR = (t - .5) * .2;
  }
  else { f = hdFade(.004); float n = hdNoise(hdP * 420.), big = hdNoise(hdP * 26.); diffuseColor.rgb *= .93 + .1 * big; hdH = n * .00016 * f; hdR = (n - .5) * .16 * f; }
}
else if (hdKind == 2) {
  // Tecido: vale em todos os níveis. O pano é aplicado na face pela direção dela, na medida real.
  vec3 a = abs(hdN); bool ex = a.x > a.y && a.x >= a.z, ey = a.y >= a.x && a.y >= a.z;
  vec2 e = ex ? hdE.zy : ey ? hdE.xz : hdE.xy, size = ex ? hdS.zy : ey ? hdS.xz : hdS.xy;
  hdUv = e * size;
  vec4 c = texture(hdCloth, vec3(hdUv / hdWeft.x, float(hdLayer)));
  // A mesma trama lida bem maior quebra a repetição e dá o tom gasto do pano.
  float worn = texture(hdCloth, vec3(hdUv.yx / hdWeft.x * .17 + .3, 1.)).b;
  diffuseColor.rgb *= (.3 + 1.7 * c.b) * (hdLayer == 1 ? 1. : .72 + .68 * worn);
  hdT = (c.rg - .502) * 2.4; hdR = (c.a - .5) * .8;
  // Borda macia de estofado: a luz vira aos poucos perto da quina, só nas faces retas.
  if (hdWeft.y > 0. && max(a.x, max(a.y, a.z)) > .99) {
    vec2 d = (.5 - abs(e)) * size, r = min(vec2(hdWeft.y), size * .3), t = clamp(1. - d / r, 0., 1.);
    hdT += sign(e) * t * t * 1.1;
    float m = min(d.x, d.y); if (min(size.x, size.y) > .14) diffuseColor.rgb *= 1. - .3 * hdWeft.z * (1. - smoothstep(.0015, .0045, abs(m - .016)));
  }
}
else if (hdDetail > .5) {
  float big = hdNoise(hdP * 1.7), f;
  if (hdKind == 0) { f = hdFade(.006); diffuseColor.rgb *= .97 + .05 * big; hdR = (big - .5) * .12; if (f > 0.) hdH = hdNoise(hdP * 170.) * .00022 * f; }
  else if (hdKind == 1) {
    vec3 q = hdP * vec3(1.6, 26., 26.); float w = hdNoise(q * vec3(1., .3, .3)), ring = .5 + .5 * sin((hdP.y + hdP.z) * 95. + w * 9.);
    f = hdFade(.012); float pore = f > 0. ? hdNoise(hdP * vec3(14., 420., 420.)) * f : .5 * f;
    diffuseColor.rgb *= .84 + .16 * w + .1 * ring * hdFade(.04) + .07 * pore; hdR = (w - .5) * .22 + pore * .08; hdH = pore * .00016 + ring * .0001 * f;
  }
  else if (hdKind == 3) { f = hdFade(.01); float b = hdNoise(hdP * vec3(9., 9., 500.)); hdR = (b - .5) * .16 * f + (big - .5) * .1; }
  else if (hdKind == 4) { float m = hdNoise(hdP * 34.); f = hdFade(.03); diffuseColor.rgb *= .74 + .3 * m + .2 * big; hdH = m * .006 * f; hdR = (m - .5) * .2; }
  else if (hdKind == 5) hdR = (big - .5) * .06;
  else if (hdKind == 6) {
    float a = hdNoise(hdW * .35), b = hdNoise(hdW * 3.1); f = hdFade(.03); float c = f > 0. ? hdNoise(hdW * vec3(90., 20., 90.)) : .5;
    float e = hdNoise(hdW * 11.) * hdFade(.12); diffuseColor.rgb *= .78 + .12 * a + .08 * b + .08 * e + .24 * mix(.5, c, f); hdH = c * .012 * f;
  }
  else if (hdKind == 7) { diffuseColor.rgb *= .95 + .08 * hdNoise(hdW * 1.3); hdR = (hdNoise(hdW * 5.) - .5) * .07; }
  else if (hdKind == 9) {
    // Pelo: fios compridos deitados para trás, com a ponta mais clara.
    vec3 q = hdP + .012 * (hdNoise(hdP * 34.) - .5); f = hdFade(.012); float s = hdNoise(q * vec3(330., 330., 46.)), g = hdNoise(q * vec3(90., 90., 16.));
    diffuseColor.rgb *= .8 + .24 * mix(.5, s, f) + .16 * g; hdH = (s * .0011 + g * .0016) * f; hdR = (s - .5) * .1;
  }
  else if (hdKind == 10) {
    // Escamas: grãos arredondados com sulco escuro entre eles.
    f = hdFade(.008); vec3 q = hdP * 260., i = floor(q); float m = 9.;
    if (f > 0.) for (int a = 0; a < 8; a++) { vec3 o = i + vec3(a & 1, (a >> 1) & 1, a >> 2), r = o + .5 * vec3(hdHash(o), hdHash(o + 7.), hdHash(o + 3.)); m = min(m, length(q - r)); } else m = .5;
    diffuseColor.rgb *= 1.08 - .32 * mix(.3, smoothstep(.3, .8, m), f); hdH = -m * .0009 * f; hdR = (big - .5) * .1;
  }
  else if (hdKind == 11) { f = hdFade(.01); diffuseColor.rgb *= .96 + .07 * big; if (f > 0.) hdH = hdNoise(hdP * 420.) * .00012 * f; }
  else if (hdKind == -1) { f = hdFade(.0015); if (f > 0.) hdH = abs(sin(hdP.y * 1570.)) * .0004 * f; diffuseColor.rgb *= .95 + .05 * hdNoise(vec3(1., hdP.y * 160., 1.)) + .05 * big; hdR = (big - .5) * .1; }
  else if (hdKind == 8) hdH = (hdNoise(hdW * 2.3) + .4 * hdNoise(hdW * 6.7 + 4.)) * .012;
}`;
// O piso liso mostra a casa refletida no lugar do céu; quanto mais áspero, mais borrada.
const MIRROR = `
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
if (hdMirrorOn > .5 && hdGloss > 0. && abs(hdW.y - hdPlane) < .06) {
  vec4 mc = hdMirrorAt * vec4(hdW, 1.); vec2 muv = mc.xy / mc.w + (normal - nonPerturbedNormal).xy * .06;
  float lod = clamp(material.roughness * 9., 0., 5.);
  vec3 seen = textureLod(hdMirror, muv, lod).rgb;
  radiance = mix(radiance, min(seen, vec3(12.)) * 1.7, hdMirrorOn * step(0., mc.w) * hdGloss);
}
#endif`;

// Superfície áspera não mostra reflexo: a luz ambiente já lida serve, e poupa duas leituras do céu por ponto.
const MAPS = THREE.ShaderChunk.lights_fragment_maps
  .replace('irradiance += getIBLIrradiance( geometryNormal );', 'hdSoft = getIBLIrradiance(geometryNormal); irradiance += hdSoft;')
  .replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'vec3 iblRadiance; if (material.roughness > .6) iblRadiance = hdSoft * RECIPROCAL_PI; else iblRadiance = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);');
/** Aplica o acabamento a um material. `gloss` liga o reflexo da casa, de 0 a 1. */
export function dress<T extends THREE.MeshStandardMaterial>(m: T, finish: Finish, gloss = 0): T {
  const fab = isCloth(finish) ? CLOTH_LOOK[finish] : null, { code, rough, metal } = isCloth(finish) ? { code: 2, rough: CLOTH_LOOK[finish].rough, metal: 0 } : FINISH[finish], layer = isCloth(finish) ? layerOf(finish) : finish === 'malha' ? layerOf('cortina') : 0;
  if (finish !== 'mapa') m.roughness = rough;
  // Com mapa, quem diz onde há metal é o canal azul dele.
  m.metalness = m.metalnessMap ? 1 : metal;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { hdKind: { value: code }, hdEdge: { value: edgeOf(finish) }, hdGloss: { value: gloss }, hdLayer: { value: layer }, hdWeft: { value: new THREE.Vector4(fab?.tile ?? 1, fab?.soft ?? 0, fab?.seam ?? 0, fab?.sheen ?? (finish === 'malha' ? 0.3 : 0)) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform int hdKind; ${VERT}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_EDGE.replace('HDNORMAL', 'vNormal = normalize(mat3(viewMatrix) * (mat3(hdM[0].xyz / hdS.x, hdM[1].xyz / hdS.y, hdM[2].xyz / hdS.z) * N));')}`).replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n#define HD`)
      .replace('void main() {', `${FRAG}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + hdR, .04, 1.); if (hdWet > 0.) roughnessFactor = hdWet;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n// Folha recebe a mesma luz dos dois lados, como se a deixasse passar.\nif (hdKind == 4) normal *= faceDirection;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (hdH != 0.) normal = hdBump(normal, hdH);\nif (hdKind == 2 || hdKind == 13) { normal = hdLean(normal, hdUv, hdT); float rim = 1. - abs(dot(normal, normalize(vViewPosition))); diffuseColor.rgb *= 1. + hdWeft.w * (1.5 * rim * rim - .22); }')
      // Luz que atravessa a pele: onde a claridade cai, a passagem para a sombra puxa para o vermelho.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (hdKind == 12) { vec3 d = reflectedLight.directDiffuse; float k = max(d.r, max(d.g, d.b)) / max(.02, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))); reflectedLight.directDiffuse = d * mix(vec3(1.38, .92, .82), vec3(1.), smoothstep(0., .55, k)); reflectedLight.indirectDiffuse *= vec3(1.07, .99, .96); }')
      .replace('#include <lights_fragment_maps>', `vec3 hdSoft = vec3(0.);\n${MAPS}\n${MIRROR}`);
  };
  m.customProgramCacheKey = () => 'hd';
  return m;
}

/** Sombra da almofada: acompanha o canto redondo, senão a borda ficaria escura. */
export const softDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
softDepth.onBeforeCompile = (s) => { s.uniforms.hdEdge = { value: 0.022 }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float hdEdge; vec3 hdS;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_EDGE.replace('HDNORMAL', '')}`); };

/* ---------- Vidro ---------- */

const glasses = new Set<THREE.MeshPhysicalMaterial>();
/** Vidro: transparente simples, ou com refração e dispersão das cores quando a cena pede. */
export function glass(color: string) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.06, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, ior: 1.5, envMapIntensity: 1.4 });
  if (refracting) bend(m, true);
  glasses.add(m);
  return m;
}
let refracting = false;
function bend(m: THREE.MeshPhysicalMaterial, on: boolean) {
  // De um lado só: com os dois, o three desenharia cada vidro três vezes.
  Object.assign(m, on ? { transmission: 0.96, opacity: 1, roughness: 0, thickness: 0.05, dispersion: 6, side: THREE.FrontSide } : { transmission: 0, opacity: 0.3, roughness: 0.06, thickness: 0, dispersion: 0, side: THREE.DoubleSide });
  m.color.set(m.userData.tint ??= `#${m.color.getHexString()}`);
  if (on) m.color.lerp(new THREE.Color('#ffffff'), 0.75);
  m.needsUpdate = true;
}
export function refract(on: boolean) {
  if (on === refracting) return;
  refracting = on;
  glasses.forEach((m) => bend(m, on));
}
export const showGlass = (on: boolean) => glasses.forEach((m) => { m.visible = on; });

/* ---------- Mapas de normais e de rugosidade ---------- */

/** Mapa numa tela, e não em bytes soltos, para também sair no arquivo GLB. */
function sheetOf(a: Uint8Array, w: number, h: number) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(a), w, h), 0, 0);
  return Object.assign(new THREE.CanvasTexture(cv), { flipY: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
}
/** Relevo de cada desenho: força, polimento da peça e se a junta é mais clara que ela. */
const RELIEF: Record<string, { k: number; rough: number; light?: boolean; gloss?: number }> = {
  madeira: { k: 1.4, rough: 0.34, gloss: 0.55 }, madeiraEscura: { k: 1.4, rough: 0.32, gloss: 0.55 }, espinha: { k: 1.4, rough: 0.36, gloss: 0.5 }, deck: { k: 3, rough: 0.72 },
  porcelanato: { k: 1.2, rough: 0.1, gloss: 1 }, marmore: { k: 0.5, rough: 0.07, gloss: 1 }, granito: { k: 0, rough: 0.14, gloss: 1 }, ladrilho: { k: 1.6, rough: 0.22, gloss: 0.8 }, xadrez: { k: 0, rough: 0.14, gloss: 1 }, hexagonal: { k: 1.6, rough: 0.26, gloss: 0.7 },
  cimento: { k: 0.8, rough: 0.6, gloss: 0.25 }, carpete: { k: 2.6, rough: 1 }, grama: { k: 3, rough: 1 }, areia: { k: 2, rough: 1 }, tijolo: { k: 2.6, rough: 0.88, light: true }, pedra: { k: 3, rough: 0.78 },
  'p:tijolo': { k: 2.8, rough: 0.9, light: true }, 'p:azulejo': { k: 1.6, rough: 0.14 }, 'p:ripado': { k: 4, rough: 0.55 }, 'p:listras': { k: 0, rough: 0.8 }, 'p:pedra': { k: 3.2, rough: 0.85 }, 'p:cimento': { k: 0.8, rough: 0.62 }, 'p:telha': { k: 4, rough: 0.8 }, 'p:zinco': { k: 3, rough: 0.42 },
};
export const glossOf = (id: FloorMaterial) => RELIEF[id].gloss ?? 0;

/**
 * Textura PBR completa a partir da cor: normais, e um mapa só com oclusão (R), rugosidade (G) e metal (B).
 * A claridade do desenho faz as vezes da altura.
 */
export function reliefData(px: Uint8ClampedArray, w: number, h: number, o: { k: number; rough: number; light?: boolean }) {
  const H = new Float32Array(w * h), normal = new Uint8Array(w * h * 4), rough = new Uint8Array(w * h * 4);
  let sum = 0;
  for (let i = 0; i < H.length; i++) { H[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255; sum += H[i]; }
  const mean = sum / H.length;
  // Só o que foge do tom comum conta como junta; a diferença de cor entre as peças vira um degrau leve.
  for (let i = 0; i < H.length; i++) { const d = (H[i] - mean) * (o.light ? -1 : 1); H[i] = d < 0 ? Math.max(-0.3, d) : d * 0.35; }
  const at = (x: number, y: number) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * o.k, dy = (at(x, y + 1) - at(x, y - 1)) * o.k, l = Math.hypot(dx, dy, 1);
    normal[i] = (dx / l * 0.5 + 0.5) * 255; normal[i + 1] = (-dy / l * 0.5 + 0.5) * 255; normal[i + 2] = (1 / l * 0.5 + 0.5) * 255; normal[i + 3] = 255;
    const joint = o.k ? Math.min(1, Math.max(0, -H[y * w + x] * 7 - 0.25)) : 0;
    rough[i] = rough[i + 2] = 0; rough[i + 1] = (o.rough + (0.95 - o.rough) * joint) * 255; rough[i + 3] = 255;
  }
  // Oclusão: o ponto mais fundo que a vizinhança recebe menos luz do ambiente.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let up = 0;
    for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [-2, 2], [2, -2]]) up += Math.max(0, at(x + a, y + b) - at(x, y));
    rough[(y * w + x) * 4] = 255 * (1 - (o.k ? Math.min(0.55, up * 0.45) : 0));
  }
  return { normal, rough };
}
const reliefs = new Map<string, { normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap: THREE.Texture; metalnessMap: THREE.Texture }>();
/** Mapas prontos para um piso (`madeira`) ou parede (`p:tijolo`). */
export function reliefOf(id: string, cv: HTMLCanvasElement) {
  let r = reliefs.get(id);
  if (!r) {
    // As linhas da tela vêm de cima para baixo e as da textura, de baixo para cima.
    const flip = document.createElement('canvas'); flip.width = cv.width; flip.height = cv.height;
    const g = flip.getContext('2d')!; g.scale(1, -1); g.drawImage(cv, 0, -cv.height);
    const d = reliefData(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, RELIEF[id]);
    const make = (a: Uint8Array) => sheetOf(a, cv.width, cv.height);
    const orm = make(d.rough);
    r = { normalMap: make(d.normal), roughnessMap: orm, aoMap: orm, metalnessMap: orm };
    reliefs.set(id, r);
  }
  return r;
}
/** Rugosidade única de um piso feito de foto, que não tem relevo conhecido. */
export const wallRelief = (m: WallMaterial | 'telha' | 'zinco', cv: HTMLCanvasElement) => reliefOf(`p:${m}`, cv);

/* ---------- Trim sheet ---------- */

/** Faixas da folha única de molduras, de baixo para cima. Rodapés, rodatetos, batentes e esquadrias usam só ela. */
export const TRIM_BANDS = { rodape: [0, 0.25], rodateto: [0.25, 0.5], batente: [0.5, 0.75], perfil: [0.75, 1] } as const;
export type TrimBand = keyof typeof TRIM_BANDS;
const ease = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Perfil de cada moldura: altura do relevo ao longo da largura, de 0 a 1. */
export const PROFILE: Record<TrimBand, (v: number) => number> = {
  rodape: (v) => 1 - 0.55 * ease(0.72, 0.8, v) + 0.25 * ease(0.8, 0.86, v) - 0.7 * ease(0.93, 1, v),
  rodateto: (v) => ease(0, 0.12, v) * 0.35 + 0.3 * ease(0.2, 0.5, v) - 0.2 * ease(0.55, 0.6, v) + 0.45 * ease(0.62, 0.9, v),
  batente: (v) => { const e = Math.min(v, 1 - v); return ease(0, 0.08, e) * 0.7 - 0.45 * ease(0.16, 0.22, e) + 0.35 * ease(0.26, 0.34, e); },
  perfil: (v) => { const e = Math.min(v, 1 - v); return ease(0, 0.14, e); },
};
let sheet: { normalMap: THREE.Texture; roughnessMap: THREE.Texture } | null = null;
function trimSheet() {
  if (sheet) return sheet;
  const H = 256, W = 4, n = new Uint8Array(W * H * 4), r = new Uint8Array(W * H * 4), names = Object.keys(TRIM_BANDS) as TrimBand[];
  for (let y = 0; y < H; y++) {
    const band = Math.min(3, Math.floor((y / H) * 4)), v = ((y + 0.5) / H) * 4 - band, f = PROFILE[names[band]], d = (f(Math.min(1, v + 0.02)) - f(Math.max(0, v - 0.02))) * 3.2, l = Math.hypot(1, d);
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; n.set([127.5, (-d / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5, 255], i); r.set([0, (0.42 + Math.min(0.35, Math.abs(d) * 0.3)) * 255, 0, 255], i); }
  }
  const make = (a: Uint8Array) => sheetOf(a, W, H);
  return (sheet = { normalMap: make(n), roughnessMap: make(r) });
}
export const trim = (color: string) => { const m = dress(new THREE.MeshStandardMaterial({ color, ...trimSheet(), side: THREE.DoubleSide }), 'mapa'); m.userData.lot = 'trim'; return m; };

const lots = new Map<string, THREE.MeshStandardMaterial>();
/** Material branco de cada acabamento, usado pelos lotes: a cor vem de cada instância. */
export function lotMaterial(id: string) {
  let m = lots.get(id);
  if (!m) { m = id === 'trim' ? trim('#ffffff') : dress(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), id as Finish); lots.set(id, m); }
  return m;
}
