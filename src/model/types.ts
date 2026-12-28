/** Todas as medidas do modelo são em centímetros; ângulos em graus. */
export interface Pt { x: number; y: number }

export interface Wall { id: string; a: Pt; b: Pt; thickness: number }

export type OpeningKind = 'porta' | 'portaDupla' | 'correr' | 'garagem' | 'vao' | 'janela' | 'basculante';

export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Posição do centro ao longo da parede, de 0 (ponta a) a 1 (ponta b). */
  t: number;
  width: number;
  height: number;
  sill: number;
  flipSide: boolean;
  flipHinge: boolean;
}

export interface Item {
  id: string;
  type: string;
  x: number;
  y: number;
  rot: number;
  w: number;
  d: number;
  h: number;
  elev: number;
  color: string;
}

export type FloorMaterial = 'madeira' | 'madeiraEscura' | 'porcelanato' | 'ladrilho' | 'cimento' | 'marmore' | 'carpete' | 'grama';

/** Dados de um cômodo. O contorno é calculado das paredes; o ponto diz a qual contorno pertence. */
export interface Room { id: string; x: number; y: number; name: string; floor: FloorMaterial; wallColor: string }

export interface Floor {
  id: string;
  name: string;
  height: number;
  exteriorColor: string;
  walls: Wall[];
  openings: Opening[];
  items: Item[];
  rooms: Room[];
}

export interface Project { id: string; name: string; createdAt: number; updatedAt: number; floors: Floor[] }

export type Selection = { type: 'wall' | 'opening' | 'item' | 'room'; id: string } | null;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
