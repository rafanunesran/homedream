import { useEffect, useRef, useState } from 'react';
import { Dices, Footprints, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import { Puppet } from '../editor/avatar';
import { setAvatar, useAvatar } from '../editor/avatarStore';
import { setLook, useLook } from '../editor/look';
import { studioLight } from '../editor/sky';
import { AVATAR, BEARDS, BOTTOMS, BUILDS, CUTS, drawAvatar, HATS, LENSES, PALETTE, SHAPES, SHORTEST, TALLEST, TOPS, type Avatar } from '../model/avatar';
import { useEditor } from '../store';
import { Dialog, Segment, Slider, Swatches } from './fields';

const TABS = { corpo: 'Corpo', cabelo: 'Cabelo', rosto: 'Rosto', roupa: 'Roupa', extras: 'Acessórios' };
type Tab = keyof typeof TABS;

/** Prévia do boneco. Arrastar para o lado gira; nas abas da cabeça a câmera chega perto. */
function Preview({ avatar, near }: { avatar: Avatar; near: boolean }) {
  const box = useRef<HTMLDivElement>(null), api = useRef<{ wear: (a: Avatar) => void; look: (near: boolean) => void; turn: (d: number) => void } | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    // Cada montagem tem a própria tela de desenho: a anterior perde o contexto ao fechar.
    const el = document.createElement('canvas');
    box.current!.append(el);
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true }); } catch { el.remove(); setFailed(true); return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30), sun = new THREE.DirectionalLight('#fff3df', 2.4), fill = new THREE.DirectionalLight('#eaf2ff', 0.8);
    sun.position.set(-2, 4, 4); fill.position.set(4, 2, 2);
    scene.add(sun, fill, new THREE.HemisphereLight('#f3f8ff', '#b9b3a3', 1.1));
    scene.environment = studioLight(renderer); scene.environmentIntensity = 0.5;
    let doll: Puppet | null = null, size = 1, want = 0, zoom = 0, yaw = 0.35, raf = 0, last = 0;
    const draw = (t: number) => {
      raf = 0;
      zoom += (want - zoom) * Math.min(1, last ? (t - last) / 110 : 1); last = t;
      if (Math.abs(want - zoom) < 0.004) zoom = want;
      const y = THREE.MathUtils.lerp(0.99, 1.55 * size, zoom), h = THREE.MathUtils.lerp(2.3, 0.62, zoom), d = h / 2 / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(0, y + h * 0.05, d); camera.lookAt(0, y, 0);
      if (doll) doll.root.rotation.y = yaw;
      renderer.render(scene, camera);
      if (zoom !== want) ask(); else last = 0;
    };
    const ask = () => { raf ||= requestAnimationFrame(draw); };
    const fit = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); ask(); });
    fit.observe(el);
    api.current = {
      wear: (a) => { doll?.dispose(); doll = new Puppet(a); size = a.height / 170; scene.add(doll.root); ask(); },
      look: (n) => { want = n ? 1 : 0; ask(); },
      turn: (k) => { yaw += k; ask(); },
    };
    return () => { api.current = null; cancelAnimationFrame(raf); fit.disconnect(); doll?.dispose(); scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss(); el.remove(); };
  }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; api.current?.wear(avatar); return; }
    const t = setTimeout(() => api.current?.wear(avatar), 40);
    return () => clearTimeout(t);
  }, [avatar]);
  useEffect(() => api.current?.look(near), [near]);
  const x = useRef<number | null>(null);
  if (failed) return <div className="doll"><p className="quiet">Não consegui mostrar a prévia neste navegador. As escolhas valem mesmo assim.</p></div>;
  return <div className="doll"><div ref={box} className="turn" tabIndex={0} role="img" aria-label="Prévia do boneco. Arraste para o lado, ou use as setas, para girar."
    onKeyDown={(e) => { const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (k) { e.preventDefault(); api.current?.turn(k * 0.3); } }}
    onPointerDown={(e) => { x.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={(e) => { if (x.current === null) return; api.current?.turn((e.clientX - x.current) * 0.012); x.current = e.clientX; }}
    onPointerUp={() => { x.current = null; }} onPointerCancel={() => { x.current = null; }} /><small>Arraste para girar</small></div>;
}

export default function AvatarDialog({ onClose }: { onClose: () => void }) {
  const a = useAvatar(), [tab, setTab] = useState<Tab>('corpo'), walking = useLook((s) => s.walking && !!s.third);
  const meters = (a.height / 100).toFixed(2).replace('.', ',');
  const stroll = () => { useEditor.setState({ view: '3d', panel: null, selection: null, tool: 'mover' }); setLook({ walking: true, third: true, flat: null }); onClose(); };
  return <Dialog title="Personalizar o boneco" big onClose={onClose}>
    <div className="dresser">
      <Preview avatar={a} near={tab === 'cabelo' || tab === 'rosto' || tab === 'extras'} />
      <div className="wardrobe">
        <div className="tabs" role="tablist" aria-label="Partes do boneco">{(Object.keys(TABS) as Tab[]).map((k) => <button key={k} role="tab" aria-selected={k === tab} onClick={() => setTab(k)}>{TABS[k]}</button>)}</div>
        <div className="fields" role="tabpanel" aria-label={TABS[tab]} key={tab}>
          {tab === 'corpo' && <>
            <Swatches label="Pele" colors={PALETTE.skin} value={a.skin} onChange={(skin) => setAvatar({ skin })} />
            <Segment label="Porte" value={a.build} options={BUILDS} onChange={(build) => setAvatar({ build })} />
            <Segment label="Silhueta" value={a.shape} options={SHAPES} onChange={(shape) => setAvatar({ shape })} />
            <Slider label="Altura" value={a.height} min={SHORTEST} max={TALLEST} step={1} text={`${meters} m`} onChange={(height) => setAvatar({ height })} />
          </>}
          {tab === 'cabelo' && <>
            <Segment label="Corte" value={a.cut} options={CUTS} onChange={(cut) => setAvatar({ cut })} />
            <Swatches label="Cor do cabelo" colors={PALETTE.hair} value={a.hair} onChange={(hair) => setAvatar({ hair })} />
          </>}
          {tab === 'rosto' && <>
            <Swatches label="Olhos" colors={PALETTE.eyes} value={a.eyes} onChange={(eyes) => setAvatar({ eyes })} />
            <Segment label="Barba" value={a.beard} options={BEARDS} onChange={(beard) => setAvatar({ beard })} />
            {a.beard !== 'nenhuma' && <p className="quiet wide">A barba usa a cor do cabelo.</p>}
          </>}
          {tab === 'roupa' && <>
            <Segment label="Parte de cima" value={a.top} options={TOPS} onChange={(top) => setAvatar({ top })} />
            <Swatches label={a.bottom === 'vestido' ? 'Cor do vestido' : 'Cor de cima'} colors={PALETTE.cloth} value={a.shirt} onChange={(shirt) => setAvatar({ shirt })} />
            <Segment label="Parte de baixo" value={a.bottom} options={BOTTOMS} onChange={(bottom) => setAvatar({ bottom })} />
            {a.bottom !== 'vestido' && <Swatches label="Cor de baixo" colors={PALETTE.cloth} value={a.pants} onChange={(pants) => setAvatar({ pants })} />}
            <Swatches label="Sapatos" colors={PALETTE.cloth} value={a.shoes} onChange={(shoes) => setAvatar({ shoes })} />
          </>}
          {tab === 'extras' && <>
            <Segment label="Óculos" value={a.lenses} options={LENSES} onChange={(lenses) => setAvatar({ lenses })} />
            <Segment label="Chapéu" value={a.hat} options={HATS} onChange={(hat) => setAvatar({ hat })} />
            {a.hat !== 'nenhum' && <Swatches label="Cor do chapéu" colors={PALETTE.cloth} value={a.hatColor} onChange={(hatColor) => setAvatar({ hatColor })} />}
          </>}
        </div>
      </div>
    </div>
    <div className="row wrap">
      <button className="btn" onClick={() => setAvatar(drawAvatar())}><Dices size={17} />Sortear</button>
      <button className="btn" onClick={() => setAvatar(AVATAR)}><RotateCcw size={17} />Original</button>
      {walking ? <button className="btn main" onClick={onClose}>Pronto</button> : <button className="btn main" onClick={stroll}><Footprints size={17} />Passear</button>}
    </div>
  </Dialog>;
}
