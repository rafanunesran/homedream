import { create } from 'zustand';
import type { Cam } from '../model/types';
import type { Action } from '../model/walker';
import type { WallMode } from './build3d';
import type { HouseScene } from './scene';

/** Vistas sem perspectiva; `iso` é a inclinada, no estilo maquete. */
export type Flat = 'iso' | 'topo' | 'frente' | 'fundos' | 'esquerda' | 'direita';
/** O que a vista 3D mostra. Não faz parte do projeto. */
export interface Look { walls: WallMode; /** Telhado também fora da vista dele. */ roof: boolean; all: boolean; flat: Flat | null; cut: { axis: 'x' | 'z'; at: number } | null; eye: number; /** Vista do telhado: tocar escolhe e coloca peças. */ roofing?: boolean; /** Passeio com a câmera atrás do boneco. */ third?: boolean; /** Cômodo visto sozinho, e a altura em que ele fica na casa, em cm. */ iso?: { room: string; lift: number } | null }
export const LOOK: Look = { walls: 'cheias', roof: false, all: false, flat: null, cut: null, eye: 160 };

interface Stage extends Look {
  walking: boolean;
  /** Onde a pessoa está no passeio, em cm, e para onde olha. */
  me: { x: number; y: number; yaw: number } | null;
  /** O que dá para abrir, subir ou descer perto de quem passeia. */
  acts: Action[];
  fov: number;
  /** Câmera salva que a cena deve assumir assim que estiver pronta. */
  go: Cam | null;
  /** Vista do telhado reta, de cima, ou solta para girar. */
  above: boolean;
  /** Trabalho demorado em andamento (foto realista, vídeo). */
  job: { name: string; at: number } | null;
}
export const useLook = create<Stage>(() => ({ ...LOOK, walking: false, me: null, acts: [], fov: 45, go: null, above: false, job: null }));
export const setLook = useLook.setState;
/** Cena aberta no momento, para os painéis pedirem fotos, vídeo e arquivos. */
export const stage: { scene: HouseScene | null } = { scene: null };
