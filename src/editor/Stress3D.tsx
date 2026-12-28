import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Floor, Project, Pt, Wall } from '../model/types';
import { dist, lerp } from '../model/geometry';
import type { Hold, Level, StructIssue, StructResult } from '../model/structure';
import { sinkColor, useColor } from './heat';

const M = 0.01, GAP = 90;

/** Pedaços da parede em volta das portas e janelas: [de, até, base, topo] em cm. */
function pieces(w: Wall, f: Floor): [number, number, number, number][] {
  const L = dist(w.a, w.b), H = Math.min(w.height ?? f.height, w.heightB ?? w.height ?? f.height), out: [number, number, number, number][] = [];
  let at = 0;
  for (const o of f.openings.filter((k) => k.wallId === w.id).sort((a, b) => a.t - b.t)) {
    const a = Math.max(at, o.t * L - o.width / 2), b = Math.min(L, o.t * L + o.width / 2);
    if (a > at) out.push([at, a, 0, H]);
    if (o.sill > 1) out.push([a, b, 0, o.sill]);
    if (o.sill + o.height < H) out.push([a, b, o.sill + o.height, H]);
    at = Math.max(at, b);
  }
  if (at < L) out.push([at, L, 0, H]);
  return out;
}

const badge = (n: number, level: StructIssue['level']) => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 96;
  g.beginPath(); g.arc(48, 48, 42, 0, 7); g.fillStyle = { erro: '#a8322a', aviso: '#a2571a', dica: '#2c684c' }[level]; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 48px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 48, 51);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, sizeAttenuation: false }));
  s.scale.setScalar(0.075); s.renderOrder = 9;
  return s;
};

/** Casa em 3D com as lajes cedendo, aumentadas para dar para ver. Os andares ficam afastados um do outro. */
export default function Stress3D({ project, result, picked, onPick, ids }: { project: Project; result: StructResult; picked: number | null; onPick: (n: number) => void; /** Peças novas ou mudadas, em laranja. */ ids?: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null), api = useRef<{ play(): void; pick(n: number | null): void } | null>(null), choose = useRef(onPick);
  choose.current = onPick;
  const [failed, setFailed] = useState(false);
  // O que não tem apoio fica no teto da escala e não serve de medida para o exagero.
  const most = Math.max(0.3, ...result.levels.map((l) => Math.min(l.most, 6))), zoom = Math.min(200, Math.max(5, Math.round(45 / most / 5) * 5));

  useEffect(() => {
    const el = canvas.current!;
    let gl: THREE.WebGLRenderer;
    try { gl = new THREE.WebGLRenderer({ canvas: el, antialias: true }); } catch { setFailed(true); return; }
    gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 0.1, 400), orbit = new OrbitControls(cam, el), box = new THREE.Box3();
    scene.background = new THREE.Color('#edede4');
    scene.add(new THREE.HemisphereLight('#ffffff', '#b9b3a3', 2.4));
    const sun = new THREE.DirectionalLight('#fff', 1.6);
    sun.position.set(-6, 12, 8);
    scene.add(sun);
    const slabs: { geo: THREE.BufferGeometry; base: Float32Array; sink: Float32Array }[] = [], tags: { s: THREE.Sprite; n: number }[] = [];
    const paint = (c: string, opacity: number) => new THREE.MeshStandardMaterial({ color: c, transparent: opacity < 1, opacity, roughness: 1, depthWrite: opacity === 1 });

    let y = 0;
    const heights = new Map<string, { floor: number; roof: number }>();
    result.levels.forEach((l, n) => {
      const f = project.floors[n], roof = y + f.height;
      heights.set(f.id, { floor: y, roof });
      for (const w of f.walls) {
        if (w.hidden || w.state === 'demolir') continue;
        const hold = l.holds.find((h) => h.id === w.id), L = dist(w.a, w.b), mat = paint(hold ? useColor(hold.use) : '#ffffff', hold ? 0.62 : 0.3);
        for (const [a, b, lo, hi] of pieces(w, f)) {
          if (b - a < 1 || hi - lo < 1) continue;
          const m = new THREE.Mesh(new THREE.BoxGeometry((b - a) * M, (hi - lo) * M, w.thickness * M), mat), c = lerp(w.a, w.b, (a + b) / 2 / L);
          m.position.set(c.x * M, (y + (lo + hi) / 2) * M, c.y * M);
          m.rotation.y = -Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
          scene.add(m);
          box.expandByObject(m);
        }
      }
      for (const h of l.holds) if (h.type !== 'wall') scene.add(post(h, f, y));
      if (l.plate) { const s = slab(l, roof); slabs.push(s); scene.add(s.mesh); box.expandByObject(s.mesh); }
      y = roof + GAP;
    });
    function post(h: Hold, f: Floor, at: number) {
      const i = f.items.find((k) => k.id === h.id)!, beam = h.type === 'beam';
      const m = new THREE.Mesh(new THREE.BoxGeometry(i.w * M, (beam ? i.h : f.height) * M, i.d * M), paint(ids?.includes(h.id) ? '#c8481a' : useColor(h.use), 1));
      m.position.set(i.x * M, (at + (beam ? f.height - i.h / 2 : f.height / 2)) * M, i.y * M);
      m.rotation.y = (-i.rot * Math.PI) / 180;
      return m;
    }
    function slab(l: Level, at: number) {
      const p = l.plate!, k = (p.nx + 1) * (p.ny + 1), base = new Float32Array(k * 3), col = new Float32Array(k * 3), sink = new Float32Array(k), idx: number[] = [], c = new THREE.Color();
      for (let n = 0; n < k; n++) {
        const i = n % (p.nx + 1), j = Math.floor(n / (p.nx + 1));
        base.set([l.x0 * M + i * p.hx, (at + 6) * M, l.y0 * M + j * p.hy], n * 3);
        sink[n] = Math.min(l.sink[n], 8);
        c.set(sinkColor(l.sink[n])).toArray(col, n * 3);
      }
      for (let e = 0; e < p.on.length; e++) if (p.on[e]) { const i = e % p.nx, j = Math.floor(e / p.nx), a = j * (p.nx + 1) + i, b = a + 1, d = a + p.nx + 1; idx.push(a, d, b, b, d, d + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      return { geo, base, sink, mesh: new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })) };
    }
    const spotOf = (i: StructIssue): [Pt, number] => { const h = heights.get(i.floorId)!; return [i.at, ['laje', 'balanco', 'apoio', 'telhado'].includes(i.kind) ? h.roof + 40 : i.kind === 'paredeSolta' ? h.floor + 30 : h.floor + 130]; };
    for (const i of result.issues) { const s = badge(i.n, i.level), [p, h] = spotOf(i); s.position.set(p.x * M, h * M, p.y * M); s.userData.n = i.n; scene.add(s); tags.push({ s, n: i.n }); }

    const draw = () => gl.render(scene, cam);
    const bend = (k: number) => {
      for (const s of slabs) { const a = s.geo.getAttribute('position') as THREE.BufferAttribute; for (let n = 0; n < s.sink.length; n++) a.setY(n, s.base[n * 3 + 1] - s.sink[n] * zoom * k * M); a.needsUpdate = true; s.geo.computeVertexNormals(); }
      draw();
    };
    let frame = 0;
    const play = () => {
      cancelAnimationFrame(frame);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { bend(1); return; }
      const t0 = performance.now(), go = () => { const t = Math.min(1, (performance.now() - t0) / 1800); bend(1 - (1 - t) ** 3); if (t < 1) frame = requestAnimationFrame(go); };
      go();
    };
    const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()), r = box.isEmpty() ? 5 : box.getSize(new THREE.Vector3()).length() / 2;
    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw();
    };
    size();
    const half = (cam.fov * Math.PI) / 360, d = (r * 0.92) / Math.sin(Math.min(half, Math.atan(Math.tan(half) * cam.aspect)));
    cam.position.copy(c).add(new THREE.Vector3(0.55, 0.62, 0.9).normalize().multiplyScalar(d));
    orbit.target.copy(c);
    Object.assign(orbit, { enableDamping: false, minDistance: 2, maxDistance: d * 2.5 });
    orbit.update();
    orbit.addEventListener('change', draw);
    const ro = new ResizeObserver(size);
    ro.observe(el);
    let from: Pt = { x: 0, y: 0 };
    const press = (e: PointerEvent) => { from = { x: e.clientX, y: e.clientY }; };
    const tap = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) return;
      const b = el.getBoundingClientRect(), near = tags.map((t) => { const v = t.s.position.clone().project(cam); return { n: t.n, d: Math.hypot(b.left + ((v.x + 1) / 2) * b.width - e.clientX, b.top + ((1 - v.y) / 2) * b.height - e.clientY) }; }).sort((p, q) => p.d - q.d)[0];
      if (near && near.d < 26) choose.current(near.n);
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', tap);
    api.current = { play, pick: (n) => { for (const t of tags) { t.s.scale.setScalar(t.n === n ? 0.115 : 0.075); t.s.renderOrder = t.n === n ? 10 : 9; } draw(); } };
    play();
    return () => {
      cancelAnimationFrame(frame); ro.disconnect(); orbit.dispose(); api.current = null;
      el.removeEventListener('pointerdown', press); el.removeEventListener('pointerup', tap);
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } if ((o as THREE.Sprite).isSprite) { const s = (o as THREE.Sprite).material; s.map?.dispose(); s.dispose(); } });
      gl.dispose();
    };
  }, [result]);
  useEffect(() => { api.current?.pick(picked); }, [picked, result]);

  if (failed) return <div className="empty"><p>Este navegador não conseguiu abrir o 3D. O mapa mostra os mesmos problemas.</p></div>;
  return <>
    <canvas ref={canvas} className="stress" aria-label="Casa em 3D com as lajes deformadas" />
    <div className="simbar"><p className="quiet">Deformação aumentada {zoom} vezes. Os andares aparecem separados.</p><button className="btn" onClick={() => api.current?.play()}>Repetir</button></div>
  </>;
}
