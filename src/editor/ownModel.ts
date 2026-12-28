import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Medidas em cm de um arquivo GLB, para a caixa que o representa na planta. */
export async function sizeOf(data: ArrayBuffer) {
  const s = new Box3().setFromObject((await new GLTFLoader().parseAsync(data.slice(0), '')).scene).getSize(new Vector3());
  const top = Math.max(s.x, s.y, s.z);
  if (!(top > 0) || !Number.isFinite(top)) throw new Error('vazio');
  // Arquivo em milímetros ou centímetros vem enorme: traz para um tamanho de móvel.
  const k = top > 30 ? 200 / top : 100, r = (v: number) => Math.max(2, Math.round(v * k));
  return { w: r(s.x), d: r(s.z), h: r(s.y) };
}
