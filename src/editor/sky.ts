/** Céu em alta faixa de brilho (HDR), calculado pela hora, pelo mês e pelas nuvens. É o fundo e também a luz do ambiente. */
import * as THREE from 'three';

const EXPO = 1.05;
/** Curva ACES do three para um cinza. */
const aces = (x: number, e: number) => { const v = (x * e) / 0.6; return Math.min(1, Math.max(0, (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081))); };
/** Cor que, depois da curva de tons da câmera, aparece na tela como `c`. */
export function unmap(c: THREE.Color, e = EXPO) {
  const f = (y: number) => { let a = 0, b = 24; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (aces(m, e) < Math.min(y, 0.985)) a = m; else b = m; } return a; };
  return new THREE.Color(f(c.r), f(c.g), f(c.b));
}

const NOISE = `
float h2(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 41.); }
float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }`;

export class Sky {
  readonly dome: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private capture = new THREE.Scene();
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private key = '';

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, soil: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color() }, clouds: { value: 0 }, night: { value: 0 }, disc: { value: 1 }, soft: { value: 0 } },
      vertexShader: 'varying vec3 v; void main() { v = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 50., 1.); gl_Position = vec4(p.xy, p.w * .999999, p.w); }',
      fragmentShader: `varying vec3 v; uniform vec3 horizon, zenith, soil, sun, glow; uniform float clouds, night, disc, soft; ${NOISE}
        void main() {
          vec3 d = normalize(v); float up = max(d.y, 0.), s = max(dot(d, sun), 0.);
          vec3 c = mix(horizon, zenith, 1. - exp(-up * 3.2));
          c += glow * (pow(s, 6.) * .22 + pow(s, 48.) * .7) * (1. - clouds * .85);
          c += glow * disc * smoothstep(.99955, .99985, s) * 60. * (1. - clouds);
          if (night > .5) { vec2 q = floor(d.xz / (abs(d.y) + .35) * 210.); float st = h2(q); c += vec3(.8, .88, 1.) * smoothstep(.9965, 1., st) * up * (1. - clouds) * 1.2; }
          if (d.y > .015) {
            vec2 p = d.xz / (d.y + .12) * 1.15; float k = fbm(p + 3.7), cover = smoothstep(.72 - clouds * .62, 1.02 - clouds * .5, k + .12);
            float shade = cover > 0. ? fbm(p * 1.9 + sun.xz * .35 + 9.) : 0.;
            vec3 body = mix(horizon * 1.25 + glow * .18, horizon * .55, shade * (.45 + clouds * .4));
            c = mix(c, body, cover * smoothstep(.015, .16, d.y) * (.55 + .4 * clouds));
          }
          c = mix(c, soil, smoothstep(0., -.03, d.y));
          // Como luz, o céu perde quase todo o azul: a câmera corrige o branco, como nas fotos.
          c = mix(c, dot(c, vec3(.2126, .7152, .0722)) * vec3(1.03, 1., .95), soft);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.frustumCulled = false;
    const twin = new THREE.Mesh(this.dome.geometry, this.dome.material);
    twin.frustumCulled = false;
    this.capture.add(twin);
    // Por último entre os opacos: só pinta onde não há nada na frente.
    this.dome.renderOrder = 1000;
  }

  /** `color` é a cor do horizonte, a mesma da neblina. Devolve o mapa de ambiente, refeito só quando algo muda. */
  set(o: { color: THREE.Color; dir: THREE.Vector3; alt: number; clouds: number; soil: THREE.Color; plain: boolean }): THREE.Texture {
    const key = [o.color.getHexString(), o.dir.toArray().map((v) => v.toFixed(3)), o.clouds, o.soil.getHexString(), o.plain].join();
    if (key === this.key) return this.env!.texture;
    this.key = key;
    const u = this.dome.material.uniforms, night = o.alt < 0.03 && !o.plain, day = Math.max(0, Math.min(1, o.alt / 0.5));
    u.horizon.value.copy(unmap(o.color));
    const top = o.plain ? new THREE.Color('#ffffff') : night ? new THREE.Color('#0a1120') : new THREE.Color('#5a6f9c').lerp(new THREE.Color('#6fa3d8'), day).lerp(o.color, o.clouds * 0.85);
    u.zenith.value.copy(unmap(top));
    u.soil.value.copy(o.soil).multiplyScalar(night ? 0.04 : 0.25 + 0.35 * day);
    u.sun.value.copy(o.dir);
    u.glow.value.set(night || o.plain ? '#000000' : '#ffb066').lerp(new THREE.Color('#fff3df'), night || o.plain ? 0 : day);
    u.clouds.value = o.plain ? 0 : 0.18 + 0.82 * o.clouds; u.night.value = night ? 1 : 0;
    // O disco fica fora da luz ambiente: quem ilumina por ele é o sol da cena, com sombra.
    u.disc.value = 0; u.soft.value = night ? 0.35 : 0.82;
    const env = this.pmrem.fromScene(this.capture, 0, 0.1, 100, { size: 128 });
    u.disc.value = 1; u.soft.value = 0;
    this.env?.dispose();
    this.env = env;
    return env.texture;
  }
  dispose() { this.env?.dispose(); this.pmrem.dispose(); this.dome.geometry.dispose(); this.dome.material.dispose(); }
}

/** Luz neutra de estúdio, para os metais das miniaturas terem o que refletir. */
export function studioLight(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), p = new THREE.PMREMGenerator(renderer);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying float y; void main() { y = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float y; void main() { gl_FragColor = vec4(mix(vec3(.45, .42, .38), vec3(1.5, 1.6, 1.7), smoothstep(-.3, .6, y)), 1.); }' })));
  const t = p.fromScene(s, 0, 0.1, 100, { size: 64 }).texture;
  p.dispose();
  return t;
}
