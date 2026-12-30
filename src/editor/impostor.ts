/** Impostores: o móvel distante vira um cartão com a foto dele, tirada na hora pelo ângulo de quem olha. */
import * as THREE from 'three';
import type { Unit } from './batch';

const SIDE = 128, GRID = 8, MAX = 256;
const DIRS = 16, TILTS = 6;

/** Direção de quem olha, arredondada para poucas fotos servirem a muitos quadros. */
export function facing(c: THREE.Vector3, eye: THREE.Vector3) {
  const d = eye.clone().sub(c).normalize(), az = Math.round((Math.atan2(d.x, d.z) / (Math.PI * 2)) * DIRS) & (DIRS - 1), el = Math.max(0, Math.min(TILTS, Math.round((Math.asin(Math.max(-1, Math.min(1, d.y))) / (Math.PI / 2)) * TILTS)));
  const a = (az / DIRS) * Math.PI * 2, e = Math.min(1.5, (el / TILTS) * (Math.PI / 2));
  return { key: `${az}:${el}`, dir: new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)) };
}

export class Impostors {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private atlas = new THREE.WebGLRenderTarget(SIDE * GRID, SIDE * GRID, { type: THREE.HalfFloatType });
  private tiles = new Map<string, number>();
  private want = new Map<string, { u: Unit; dir: THREE.Vector3 }>();
  private cam = new THREE.OrthographicCamera();
  private at: Record<'iAt' | 'iX' | 'iY' | 'iUv', THREE.InstancedBufferAttribute>;

  constructor() {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.at = { iAt: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), iX: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), iY: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), iUv: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2) };
    for (const [k, a] of Object.entries(this.at)) g.setAttribute(k, a);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: null } },
      vertexShader: `attribute vec3 iAt, iX, iY; attribute vec2 iUv; varying vec2 v;
        #include <fog_pars_vertex>
        void main() { v = (iUv + mix(vec2(.01), vec2(.99), uv)) / ${GRID}.; vec4 mvPosition = viewMatrix * vec4(iAt + iX * position.x + iY * position.y, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D t; varying vec2 v;
        #include <fog_pars_fragment>
        void main() { vec4 c = texture2D(t, v); if (c.a < .5) discard; gl_FragColor = vec4(c.rgb / c.a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        }`,
    }));
    this.mesh.material.uniforms.t.value = this.atlas.texture;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.cam.layers.enableAll();
  }

  /** Já existe a foto deste ângulo? Se não, ela entra na fila. */
  has(u: Unit, eye: THREE.Vector3) {
    const f = facing(u.c, eye), k = `${u.key}|${f.key}`;
    if (this.tiles.has(k)) return true;
    this.want.set(k, { u, dir: f.dir });
    return false;
  }
  get waiting() { return this.want.size > 0; }

  /** Tira algumas das fotos pedidas, com a luz de agora. */
  shoot(r: THREE.WebGLRenderer, light: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; env: THREE.Texture | null; envK: number }, most = 3) {
    if (!this.want.size) return false;
    const s = new THREE.Scene(), sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity), hemi = new THREE.HemisphereLight(light.hemi.color, light.hemi.groundColor, light.hemi.intensity);
    sun.position.copy(light.sun.position).sub(light.sun.target.position);
    s.add(sun, hemi); s.environment = light.env; s.environmentIntensity = light.envK;
    const target = r.getRenderTarget(), stale = r.shadowMap.needsUpdate, color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), clip = r.clippingPlanes;
    r.shadowMap.needsUpdate = false; r.setClearColor(0, 0); r.clippingPlanes = [];
    for (const [k, { u, dir }] of [...this.want].slice(0, most)) {
      this.want.delete(k);
      const home = u.group.parent;
      if (!home) continue;
      if (this.tiles.size >= GRID * GRID) this.tiles.clear();
      const n = this.tiles.size, x = (n % GRID) * SIDE, y = Math.floor(n / GRID) * SIDE;
      Object.assign(this.cam, { left: -u.r, right: u.r, top: u.r, bottom: -u.r, near: 0.01, far: u.r * 4 });
      this.cam.up.set(0, 1, 0);
      this.cam.position.copy(u.c).addScaledVector(dir, u.r * 2); this.cam.lookAt(u.c); this.cam.updateProjectionMatrix();
      // O móvel vai emprestado para uma cena vazia; a posição dele no mundo não muda.
      const auto = u.group.matrixWorldAutoUpdate;
      u.group.matrixWorldAutoUpdate = false; s.children.push(u.group);
      this.atlas.viewport.set(x, y, SIDE, SIDE); this.atlas.scissor.set(x, y, SIDE, SIDE); this.atlas.scissorTest = true;
      r.setRenderTarget(this.atlas); r.render(s, this.cam);
      s.children.pop(); u.group.matrixWorldAutoUpdate = auto;
      this.tiles.set(k, n);
    }
    r.setRenderTarget(target); r.setClearColor(color, alpha); r.clippingPlanes = clip; r.shadowMap.needsUpdate = stale;
    return true;
  }
  /** Joga fora as fotos: a luz mudou. */
  reset() { this.tiles.clear(); this.want.clear(); }

  show(list: Unit[], eye: THREE.Vector3) {
    const n = Math.min(MAX, list.length), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const u = list[i], f = facing(u.c, eye), tile = this.tiles.get(`${u.key}|${f.key}`) ?? 0, x = new THREE.Vector3().crossVectors(Y, f.dir).normalize(), y = new THREE.Vector3().crossVectors(f.dir, x);
      u.c.toArray(this.at.iAt.array, i * 3); x.multiplyScalar(u.r).toArray(this.at.iX.array, i * 3); y.multiplyScalar(u.r).toArray(this.at.iY.array, i * 3);
      this.at.iUv.setXY(i, tile % GRID, Math.floor(tile / GRID));
    }
    for (const a of Object.values(this.at)) a.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
  dispose() { this.atlas.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
