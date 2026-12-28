import { Box3, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const plain = () => new MeshStandardMaterial({ color: '#c9c4ba', roughness: 0.8 });
/** Aceita GLB, OBJ e STL. Os dois últimos viram GLB, para o resto do app lidar com um formato só. */
export async function toGlb(file: File): Promise<ArrayBuffer> {
  const kind = file.name.toLowerCase().split('.').at(-1);
  if (kind !== 'obj' && kind !== 'stl') return file.arrayBuffer();
  const root: Object3D = new Group();
  if (kind === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    root.add(new OBJLoader().parse(await file.text()));
    // As cores do OBJ ficam em outro arquivo (MTL), então entra uma cor neutra.
    root.traverse((o) => { if (o instanceof Mesh) o.material = plain(); });
  } else {
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js'), m = new Mesh(new STLLoader().parse(await file.arrayBuffer()), plain());
    m.rotation.x = -Math.PI / 2; // no STL a altura é o eixo Z
    root.add(m);
  }
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  return await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer;
}

/** Medidas em cm de um arquivo GLB, para a caixa que o representa na planta. */
export async function sizeOf(data: ArrayBuffer) {
  const s = new Box3().setFromObject((await new GLTFLoader().parseAsync(data.slice(0), '')).scene).getSize(new Vector3());
  const top = Math.max(s.x, s.y, s.z);
  if (!(top > 0) || !Number.isFinite(top)) throw new Error('vazio');
  // Arquivo em milímetros ou centímetros vem enorme: traz para um tamanho de móvel.
  const k = top > 30 ? 200 / top : 100, r = (v: number) => Math.max(2, Math.round(v * k));
  return { w: r(s.x), d: r(s.z), h: r(s.y) };
}
