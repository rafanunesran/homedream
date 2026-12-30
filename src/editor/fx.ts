/**
 * Pós-processamento do 3D. A cena é desenhada com brilho real (HDR) e passa por: oclusão de ambiente, luz volumétrica,
 * bloom, desfoque de movimento, cor e curva de tons. Com a câmera parada, muitas imagens levemente diferentes são
 * somadas: é o que dá sombra macia, foco de lente e bordas lisas sem pesar enquanto a pessoa se move.
 */
import * as THREE from 'three';
import type { Fx, Level, Tone } from './quality';
import { noMirror, shared, showGlass } from './surface';

const VERT = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const COMMON = `
precision highp sampler2DShadow;
varying vec2 v;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 back(mat4 m, vec2 uv, float d) { vec4 p = m * vec4(uv * 2. - 1., d * 2. - 1., 1.); return p.xyz / p.w; }`;

const TONES: Record<Tone, { mul: [number, number, number]; sat: number; con: number; vig: number }> = {
  natural: { mul: [1, 1, 1], sat: 1.06, con: 1.04, vig: 0.16 }, quente: { mul: [1.07, 1, 0.9], sat: 1.08, con: 1.04, vig: 0.2 },
  frio: { mul: [0.93, 1, 1.08], sat: 1, con: 1.04, vig: 0.18 }, cinema: { mul: [1.03, 0.99, 0.97], sat: 0.88, con: 1.16, vig: 0.42 },
};
const LIGHTS = 6, MIPS = 5;

export interface Frame {
  cam: THREE.PerspectiveCamera | THREE.OrthographicCamera; draw: () => void; sun: THREE.DirectionalLight; lamps: THREE.PointLight[]; level: Level; fx: Fx;
  /** Passeio: liga raios de sol e poeira. */ inside: boolean; night: boolean; exposure: number;
  /** 0 em movimento; 1, 2, 3… são as amostras com a câmera parada. */ sample: number; blur: boolean; scale: number;
}

export class Pipeline {
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private scene = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private hdr: THREE.WebGLRenderTarget | null = null;
  private ao!: THREE.WebGLRenderTarget;
  private ray!: THREE.WebGLRenderTarget;
  private sum!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private mirror: THREE.WebGLRenderTarget | null = null;
  private size = { w: 0, h: 0, k: 0, W: 0, H: 0 };
  private m: Record<'ao' | 'ray' | 'down' | 'up' | 'mix' | 'copy', THREE.ShaderMaterial>;
  private before = new THREE.Matrix4();
  private fresh = true;
  private dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private dustScene = new THREE.Scene();

  constructor(private r: THREE.WebGLRenderer) {
    const mk = (fragmentShader: string, uniforms: Record<string, unknown>, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: COMMON + fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false, ...more });
    this.m = {
      ao: mk(`uniform sampler2D depth; uniform mat4 inv, proj; uniform vec2 px; uniform float seed, ortho;
        vec3 at(vec2 uv) { uv = (floor(uv / px + .01) + .5) * px; return back(inv, uv, texture2D(depth, uv).r); }
        void main() {
          // Cada ponto daqui cai entre quatro da imagem cheia: escolhe sempre o mesmo deles.
          vec2 v = (floor(gl_FragCoord.xy) * 2. + .5) * px; float d = texture2D(depth, v).r; if (d >= .99999) { gl_FragColor = vec4(1.); return; }
          vec3 p = at(v), l = p - at(v - vec2(px.x, 0.)), r = at(v + vec2(px.x, 0.)) - p, b = p - at(v - vec2(0., px.y)), t = at(v + vec2(0., px.y)) - p;
          vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
          float R = .55, z = mix(-p.z, 1., ortho), s = 0.; vec2 span = min(vec2(.25), .5 * R * vec2(proj[0][0], proj[1][1]) / z);
          float a = (ign(gl_FragCoord.xy) + fract(seed * .618034)) * 6.2831853;
          for (int i = 0; i < SAMPLES; i++) {
            float k = (float(i) + .5) / float(SAMPLES), q = a + float(i) * 2.399963; vec2 uv = v + vec2(cos(q), sin(q)) * k * span;
            vec3 o = at(uv) - p; float m = dot(o, o); s += max(0., dot(o, n) - .012 - .0015 * z) / (m + .012) * step(m, R * R);
          }
          float o = clamp(1. - s * .34 / float(SAMPLES), 0., 1.);
          gl_FragColor = vec4(mix(1., o * o, 1. - smoothstep(18., 45., -p.z)), 0., 0., 1.);
        }`, { depth: null, inv: new THREE.Matrix4(), proj: new THREE.Matrix4(), px: new THREE.Vector2(), seed: 0, ortho: 0 }, { defines: { SAMPLES: 9 } }),
      ray: mk(`uniform sampler2D depth; uniform sampler2DShadow map; uniform mat4 invVP, toSun; uniform vec3 eye, sunDir, sunColor; uniform float seed, haze, glowK; uniform vec4 lamp[${LIGHTS}]; uniform vec3 tint[${LIGHTS}];
        void main() {
          vec3 a = back(invVP, v, 0.), w = back(invVP, v, texture2D(depth, v).r), d = w - a; float L = length(d); d /= L; vec3 c = vec3(0.);
          if (haze > 0.) {
            float far = min(L, 14.), st = far / float(STEPS), t = st * fract(ign(gl_FragCoord.xy) + seed * .618034), s = 0.;
            for (int i = 0; i < STEPS; i++) { vec4 q = toSun * vec4(a + d * t, 1.); q.xyz /= q.w; s += texture(map, vec3(q.xy, q.z - .0008)); t += st; }
            float g = max(dot(d, sunDir), 0.); c += sunColor * haze * s * st * (.35 + 1.6 * pow(g, 5.));
          }
          // Brilho em volta das lâmpadas: soma exata da luz espalhada ao longo do olhar.
          for (int i = 0; i < ${LIGHTS}; i++) {
            if (lamp[i].w <= 0.) continue;
            vec3 o = lamp[i].xyz - a; float b = dot(o, d), h = max(.12, sqrt(max(0., dot(o, o) - b * b)));
            c += tint[i] * lamp[i].w * glowK * (atan((L - b) / h) - atan(-b / h)) / h;
          }
          gl_FragColor = vec4(min(c, vec3(20.)), 1.);
        }`, { depth: null, map: null, invVP: new THREE.Matrix4(), toSun: new THREE.Matrix4(), eye: new THREE.Vector3(), sunDir: new THREE.Vector3(), sunColor: new THREE.Color(), seed: 0, haze: 0, glowK: 0, lamp: Array.from({ length: LIGHTS }, () => new THREE.Vector4()), tint: Array.from({ length: LIGHTS }, () => new THREE.Color()) }, { defines: { STEPS: 10 } }),
      down: mk(`uniform sampler2D t; uniform vec2 px; uniform float first;
        vec3 g(vec2 o) { vec3 c = min(texture2D(t, v + o * px).rgb, vec3(24.)); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.9, 2.6, l) / (1. + l * .12); } return c; }
        void main() { gl_FragColor = vec4(g(vec2(0.)) * .25 + (g(vec2(1.)) + g(vec2(-1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.))) * .1875, 1.); }`, { t: null, px: new THREE.Vector2(), first: 0 }),
      up: mk(`uniform sampler2D t; uniform vec2 px;
        void main() { vec3 c = texture2D(t, v).rgb * .25; for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; c += texture2D(t, v + vec2(cos(a), sin(a)) * px * 1.6).rgb * .09375; } gl_FragColor = vec4(c, 1.); }`, { t: null, px: new THREE.Vector2() }, { blending: THREE.AdditiveBlending, transparent: true }),
      mix: mk(`uniform sampler2D t, depth, ao, ray, bloom; uniform vec2 half_; uniform mat4 invVP, before; uniform float move, bloomK, share, rays, sat, con, vig, toneMappingExposure; uniform vec3 mul;
        #define saturate(a) clamp(a, 0., 1.)
        ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '')}
        float dep(vec2 uv) { return texture2D(depth, uv).r; }
        void main() {
          float d = dep(v); vec3 c = texture2D(t, v).rgb;
          if (move > 0.) {
            vec4 w = vec4(back(invVP, v, d), 1.), q = before * w; vec2 vel = (v - (q.xy / q.w * .5 + .5)) * move; float l = length(vel); vel *= min(1., .022 / max(l, 1e-6));
            if (l > .0012) { float j = ign(gl_FragCoord.xy) - .5; for (int i = 1; i < 7; i++) c += texture2D(t, v + vel * ((float(i) + j) / 6. - .5)).rgb; c /= 7.; }
          }
          // Média das amostras vizinhas da oclusão que estão na mesma distância.
          float s = 0., n = 0., e = abs(d - 1.) * .02 + 1e-6;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = v + vec2(x, y) * half_; float k = exp(-abs(dep(o) - d) / e) + 1e-4; s += texture2D(ao, o).r * k; n += k; }
          float lum = dot(c, vec3(.2126, .7152, .0722));
          c *= mix(s / n, 1., smoothstep(1.2, 4., lum) * .7);
          c += texture2D(ray, v).rgb * rays + texture2D(bloom, v).rgb * bloomK;
          c *= mul;
          float g = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(g), c, sat));
          vec2 o = (v - .5) * vec2(1., .8); c *= 1. - vig * smoothstep(.12, .62, dot(o, o) * 1.8);
          c = ACESFilmicToneMapping(c);
          c = sRGBTransferOETF(vec4(c, 1.)).rgb;
          c = saturate((c - .5) * con + .5);
          gl_FragColor = vec4(c, share);
        }`, { t: null, depth: null, ao: null, ray: null, bloom: null, half_: new THREE.Vector2(), invVP: new THREE.Matrix4(), before: new THREE.Matrix4(), move: 0, bloomK: 0, share: 1, rays: 0, sat: 1, con: 1, vig: 0, mul: new THREE.Vector3(1, 1, 1), toneMappingExposure: 1 }, { transparent: true, blending: THREE.NormalBlending }),
      copy: mk('uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, v).rgb + (ign(gl_FragCoord.xy) - .5) / 255., 1.); }', { t: null }),
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2) as THREE.BufferGeometry, this.m.copy);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    // Poeira: pontos num cubo de 7 m que acompanha a câmera, acesos só onde o sol bate.
    const N = 420, pos = new Float32Array(N * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, eye: { value: new THREE.Vector3() }, map: { value: null }, toSun: { value: new THREE.Matrix4() }, depth: { value: null }, tint: { value: new THREE.Color() }, k: { value: 1 }, h: { value: 800 } },
      vertexShader: `precision highp sampler2DShadow; uniform sampler2DShadow map; uniform mat4 toSun; uniform vec3 eye; uniform float time, h; varying float lit; varying vec4 q; varying float z;
        void main() {
          vec3 p = position * 7. + vec3(sin(time * .11 + position.y * 40.), -time * .035 + sin(time * .23 + position.x * 60.) * .25, cos(time * .13 + position.z * 50.)) * .5;
          p = mod(p - eye, 7.) - 3.5 + eye;
          vec4 s = toSun * vec4(p, 1.); lit = texture(map, vec3(s.xy / s.w, s.z / s.w - .001)); vec4 m = viewMatrix * vec4(p, 1.);
          float far = length(m.xyz); lit *= smoothstep(3.5, 2.2, far) * smoothstep(.25, .7, far) * (.5 + .5 * sin(time * 1.3 + position.x * 90.));
          gl_Position = projectionMatrix * m; gl_PointSize = clamp(.0042 * (.6 + position.z) * h / max(.2, -m.z), 1., 9.); q = gl_Position;
        }`,
      fragmentShader: `uniform sampler2D depth; uniform vec3 tint; uniform float k; varying float lit; varying vec4 q;
        void main() { vec3 n = q.xyz / q.w * .5 + .5; if (lit < .01 || texture2D(depth, n.xy).r < n.z) discard; float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tint * lit * k * exp(-r * r * 3.5) * (1. - smoothstep(.8, 1., r)), 1.); }`,
    }));
    this.dust.frustumCulled = false;
    this.dustScene.add(this.dust);
  }

  /** O movimento seguinte começa do zero: a câmera pulou de lugar. */
  jump() { this.fresh = true; }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    const auto = this.r.autoClear;
    this.r.autoClear = clear;
    this.r.render(this.scene, this.flat);
    this.r.autoClear = auto;
  }
  private fit(k: number) {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), z = this.size;
    if (z.W === s.x && z.H === s.y && z.k === k) return;
    if (z.W !== s.x || z.H !== s.y) { this.sum?.dispose(); this.sum = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, depthBuffer: false }); }
    const w = Math.max(2, Math.round(s.x * k)), h = Math.max(2, Math.round(s.y * k)), hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.free();
    // Imagem grande dispensa a suavização da placa: as amostras somadas já alisam as bordas.
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: w * h > 3.4e6 ? 0 : 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.ao = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.ray = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType, depthBuffer: false });
    this.mips = Array.from({ length: MIPS }, (_, i) => new THREE.WebGLRenderTarget(Math.max(1, hw >> i), Math.max(1, hh >> i), { type: THREE.HalfFloatType, depthBuffer: false }));
    this.size = { w, h, k, W: s.x, H: s.y };
  }
  private free() { this.hdr?.depthTexture?.dispose(); for (const t of [this.hdr, this.ao, this.ray, ...this.mips]) t?.dispose(); this.mips = []; }

  /** Desenha a casa vista por baixo do piso, para os pisos lisos mostrarem o reflexo. */
  reflect(scene: THREE.Scene, cam: THREE.PerspectiveCamera, y: number, before: () => void, after: () => void) {
    const eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    if (eye.y <= y + 0.02) { shared.hdMirrorOn.value = 0; return; }
    const { x: W, y: H } = this.r.getDrawingBufferSize(new THREE.Vector2());
    const k = Math.min(1, 720 / Math.max(W, H)), w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
    if (!this.mirror || this.mirror.width !== w || this.mirror.height !== h) { this.mirror?.dispose(); this.mirror = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
    const m = this.under;
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(new THREE.Matrix4().extractRotation(cam.matrixWorld)).add(eye), flip = (p: THREE.Vector3) => p.setY(2 * y - p.y);
    m.position.copy(flip(eye.clone()));
    m.up.set(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(cam.matrixWorld)).reflect(new THREE.Vector3(0, 1, 0));
    m.lookAt(flip(look));
    m.updateMatrixWorld();
    m.projectionMatrix.copy(cam.projectionMatrix);
    shared.hdMirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // O plano de corte da câmera fica no piso, para nada de baixo dele aparecer.
    const cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y + 0.004)).applyMatrix4(m.matrixWorldInverse), c = new THREE.Vector4(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant), p = m.projectionMatrix, e = p.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q));
    e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    m.projectionMatrixInverse.copy(p).invert();
    shared.hdMirror.value = noMirror; shared.hdMirrorOn.value = 0;
    showGlass(false); before();
    const auto = this.r.autoClear;
    this.r.autoClear = true;
    this.r.setRenderTarget(this.mirror); this.r.render(scene, m); this.r.setRenderTarget(null);
    this.r.autoClear = auto;
    showGlass(true); after();
    shared.hdMirror.value = this.mirror.texture; shared.hdMirrorOn.value = 1; shared.hdPlane.value = y;
  }
  private under = new THREE.PerspectiveCamera();

  render(f: Frame) {
    const { r, m } = this, still = f.sample > 0, top = f.level === 'alto';
    this.fit(still ? 1 : f.scale);
    const hdr = this.hdr!, cam = f.cam, proj = cam.projectionMatrix;
    r.setRenderTarget(hdr);
    f.draw();
    cam.updateMatrixWorld();
    const inv = proj.clone().invert(), vp = new THREE.Matrix4().multiplyMatrices(proj, cam.matrixWorldInverse), invVP = vp.clone().invert(), depth = hdr.depthTexture, hw = this.ao.width, hh = this.ao.height;

    const n = still || top ? 12 : 8;
    if (m.ao.defines.SAMPLES !== n) { m.ao.defines.SAMPLES = n; m.ao.needsUpdate = true; }
    let u = m.ao.uniforms;
    u.depth.value = depth; u.inv.value.copy(inv); u.proj.value.copy(proj); u.px.value.set(1 / this.size.w, 1 / this.size.h); u.seed.value = f.sample; u.ortho.value = (cam as THREE.OrthographicCamera).isOrthographicCamera ? 1 : 0;
    this.pass(m.ao, this.ao);

    const map = f.sun.shadow.map?.depthTexture ?? null, sunny = f.inside && f.fx.rays && !f.night && !!map, glow = f.fx.rays && f.lamps.length > 0, rays = sunny || glow;
    if (rays) {
      u = m.ray.uniforms;
      const steps = top ? 18 : 11;
      if (m.ray.defines.STEPS !== steps) { m.ray.defines.STEPS = steps; m.ray.needsUpdate = true; }
      u.depth.value = depth; u.map.value = map; u.invVP.value.copy(invVP); u.toSun.value.copy(f.sun.shadow.matrix); u.sunDir.value.copy(f.sun.position).sub(f.sun.target.position).normalize();
      u.sunColor.value.copy(f.sun.color).multiplyScalar(f.sun.intensity); u.seed.value = f.sample; u.haze.value = sunny ? 0.016 : 0; u.glowK.value = f.inside ? 0.0085 : 0.005;
      for (let i = 0; i < LIGHTS; i++) { const l = f.lamps[i]; (u.lamp.value as THREE.Vector4[])[i].set(l?.position.x ?? 0, l?.position.y ?? 0, l?.position.z ?? 0, l?.intensity ?? 0); if (l) (u.tint.value as THREE.Color[])[i].copy(l.color); }
      this.pass(m.ray, this.ray);
    }

    if (f.fx.bloom) {
      u = m.down.uniforms;
      this.mips.forEach((to, i) => { const from = i ? this.mips[i - 1] : hdr; u.t.value = from.texture; u.px.value.set(1 / from.width, 1 / from.height); u.first.value = i ? 0 : 1; this.pass(m.down, to); });
      u = m.up.uniforms;
      for (let i = MIPS - 1; i > 0; i--) { u.t.value = this.mips[i].texture; u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(m.up, this.mips[i - 1], false); }
    }

    u = m.mix.uniforms;
    const t = TONES[f.fx.tone] ?? TONES.natural;
    u.t.value = hdr.texture; u.depth.value = depth; u.ao.value = this.ao.texture; u.ray.value = this.ray.texture; u.bloom.value = this.mips[0].texture; u.half_.value.set(1 / hw, 1 / hh);
    u.invVP.value.copy(invVP); u.before.value.copy(this.before); u.move.value = f.blur && !this.fresh && !still ? 0.75 : 0; u.bloomK.value = f.fx.bloom ? 0.11 : 0; u.rays.value = rays ? 1 : 0;
    u.sat.value = t.sat; u.con.value = t.con; u.vig.value = t.vig; u.mul.value.set(...t.mul); u.toneMappingExposure.value = f.exposure;
    // Média corrente: a imagem em movimento é a primeira amostra, por isso a troca é gradual.
    u.share.value = 1 / (f.sample + 1);
    m.mix.blending = still ? THREE.NormalBlending : THREE.NoBlending;
    this.pass(m.mix, this.sum, !still);
    if (!still) { this.before.copy(vp); this.fresh = false; }
    this.show();
  }
  /** Leva a imagem pronta para a tela. */
  show() { this.m.copy.uniforms.t.value = this.sum.texture; this.pass(this.m.copy, null); }
  /** Poeira no ar, por cima da imagem pronta. */
  motes(cam: THREE.Camera, sun: THREE.DirectionalLight, time: number) {
    const map = sun.shadow.map?.depthTexture;
    if (!map || !this.hdr) return;
    const u = this.dust.material.uniforms;
    u.time.value = time; u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.map.value = map; u.toSun.value.copy(sun.shadow.matrix); u.depth.value = this.hdr.depthTexture; u.tint.value.copy(sun.color); u.k.value = Math.min(0.85, sun.intensity * 0.3); u.h.value = this.size.H;
    const auto = this.r.autoClear;
    this.r.autoClear = false; this.r.setRenderTarget(null); this.r.render(this.dustScene, cam); this.r.autoClear = auto;
  }
  dispose() { this.free(); this.sum?.dispose(); this.mirror?.dispose(); Object.values(this.m).forEach((k) => k.dispose()); this.quad.geometry.dispose(); this.dust.geometry.dispose(); this.dust.material.dispose(); shared.hdMirror.value = noMirror; shared.hdMirrorOn.value = 0; }
}
