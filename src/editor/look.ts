import { create } from 'zustand';
import type { Cam } from '../model/types';
import type { WallMode } from './build3d';
import type { HouseScene } from './scene';

export type Flat = 'topo' | 'frente' | 'fundos' | 'esquerda' | 'direita';
/** O que a vista 3D mostra. Não faz parte do projeto. */
export interface Look { walls: WallMode; roof: boolean; all: boolean; flat: Flat | null; cut: { axis: 'x' | 'z'; at: number } | null; eye: number }
export const LOOK: Look = { walls: 'cheias', roof: true, all: false, flat: null, cut: null, eye: 160 };

interface Stage extends Look {
  walking: boolean;
  fov: number;
  /** Câmera salva que a cena deve assumir assim que estiver pronta. */
  go: Cam | null;
  /** Trabalho demorado em andamento (foto realista, vídeo). */
  job: { name: string; at: number } | null;
}
export const useLook = create<Stage>(() => ({ ...LOOK, walking: false, fov: 45, go: null, job: null }));
export const setLook = useLook.setState;
/** Cena aberta no momento, para os painéis pedirem fotos, vídeo e arquivos. */
export const stage: { scene: HouseScene | null } = { scene: null };
