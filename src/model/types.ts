/** Todas as medidas do modelo são em centímetros; ângulos em graus. */
export interface Pt { x: number; y: number }

/** Campos opcionais: projetos antigos não os têm e continuam valendo. */
export interface Wall {
  id: string; a: Pt; b: Pt; thickness: number;
  /** Altura própria na ponta a e na ponta b (topo inclinado). Sem valor, vale o pé-direito. */
  height?: number; heightB?: number;
  /** Divisória invisível: separa ambientes sem existir de fato. */
  hidden?: boolean;
  glass?: boolean;
  /** Parede vazada, montada com peças de cobogó. */
  cobogo?: Cobogo;
  /** Cor de cada face, por cima da cor do cômodo. A face A fica à direita de quem olha de a para b na tela. */
  colorA?: string; colorB?: string;
  /** Trechos da mesma parede curva têm o mesmo valor. */
  arc?: string;
}

export type OpeningKind =
  | 'porta' | 'portaDupla' | 'correr' | 'garagem' | 'vao' | 'janela' | 'basculante'
  | 'celeiro' | 'sanfonada' | 'arco' | 'fixa' | 'redonda' | 'veneziana';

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
  /** Cor da folha e quanto ela está aberta (0 a 1). */
  color?: string;
  open?: number;
  /** Modelo do catálogo (src/model/openings.ts). `kind` continua sendo o tipo básico mais parecido. */
  style?: string;
}
/** `size` = lado da peça em cm; sem valor, vale o do modelo. */
export interface Cobogo { model: string; color?: string; size?: number }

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
  /** Troca de cor das outras partes: cor original da peça → cor nova. */
  tint?: Record<string, string>;
  flip?: boolean;
  tilt?: number;
  label?: string;
  hidden?: boolean;
  locked?: boolean;
  group?: string;
  /** Luminária apagada. */
  off?: boolean;
  /** Imagem de quadros. */
  img?: string;
  /** Modelo 3D guardado no aparelho (ver storage/blobs). */
  asset?: string;
}

export type FloorMaterial =
  | 'madeira' | 'madeiraEscura' | 'porcelanato' | 'ladrilho' | 'cimento' | 'marmore' | 'carpete' | 'grama'
  | 'espinha' | 'hexagonal' | 'granito' | 'pedra' | 'deck' | 'areia' | 'tijolo' | 'xadrez';
export type WallMaterial = 'tijolo' | 'azulejo' | 'ripado' | 'listras' | 'pedra' | 'cimento';

/** Dados de um cômodo. O contorno é calculado das paredes; o ponto diz a qual contorno pertence. */
export interface Room {
  id: string; x: number; y: number; name: string; floor: FloorMaterial; wallColor: string;
  floorAngle?: number; floorScale?: number; floorImg?: string;
  wallTex?: WallMaterial;
  /** Faixa inferior da parede com outra cor. */
  wainscot?: { h: number; color: string };
  baseboard?: { h: number; color: string };
  crown?: { h: number; color: string };
  ceiling?: string; noCeiling?: boolean;
  /** Piso mais alto (ou mais baixo) que o do andar. */
  level?: number;
}

export interface Label { id: string; x: number; y: number; text: string; size: number; color: string; rot: number }
export interface Note { id: string; x: number; y: number; text: string; done: boolean }
/** Cota: mede de a até b, desenhada a `off` cm da linha. */
export interface Dim { id: string; a: Pt; b: Pt; off: number }
export type LineKind = 'linha' | 'tracejada' | 'cerca' | 'guardaCorpo' | 'muro' | 'cercaViva' | 'canadense';
export interface Line {
  id: string; pts: Pt[]; kind: LineKind; color: string; w: number; h: number;
  /** Só no poço canadense, em que `w` é o diâmetro do tubo e `h` a profundidade: número de tubos, ar de fora e média do ano em °C. */
  tubes?: number; air?: number; ground?: number;
  /** Não mostrar o tubo enterrado no 3D. */
  buried?: boolean;
}
export type AreaKind = 'grama' | 'deck' | 'pedra' | 'cimento' | 'areia' | 'agua' | 'terra' | 'lote' | 'laje' | 'vao' | 'marca';
/** Superfície livre: jardim, deck, piscina, lote, tablado ou abertura na laje. */
export interface Area { id: string; pts: Pt[]; kind: AreaKind; name: string; h: number; slope?: number; color?: string }

export type RoofKind = 'plana' | 'uma' | 'duas' | 'quatro';
export interface Roof { kind: RoofKind; pitch: number; over: number; color: string; turn: boolean }
/** Imagem de fundo para desenhar por cima. `scale` = cm por pixel. */
export interface Backdrop { src: string; pw: number; ph: number; x: number; y: number; scale: number; rot: number; opacity: number; hidden?: boolean }

export interface Floor {
  id: string;
  name: string;
  height: number;
  exteriorColor: string;
  walls: Wall[];
  openings: Opening[];
  items: Item[];
  rooms: Room[];
  /** Fica abaixo do nível do chão. */
  sub?: boolean;
  labels?: Label[];
  notes?: Note[];
  dims?: Dim[];
  lines?: Line[];
  areas?: Area[];
  roof?: Roof;
  backdrop?: Backdrop;
}

export interface Cam { id: string; name: string; floorId: string; p: [number, number, number]; t: [number, number, number]; fov: number; walk?: boolean }
export type SkyKind = 'auto' | 'claro' | 'estudio' | 'foto';
export interface Sun { hour: number; month: number; north: number; lamps: boolean; sky: SkyKind; skyImg?: string; ground: 'grama' | 'areia' | 'cimento' | 'branco' }

export type Layer = 'moveis' | 'cotas' | 'nomes' | 'areas' | 'grade' | 'eletrica' | 'textos' | 'externo' | 'notas' | 'norte';
export interface Prefs {
  style: 'cores' | 'pb' | 'tecnico';
  off: Layer[];
  units: 'm' | 'ft';
  wall: number;
  snap: boolean;
  lockWalls: boolean;
  lockItems: boolean;
}
export const PREFS: Prefs = { style: 'cores', off: [], units: 'm', wall: 15, snap: true, lockWalls: false, lockItems: false };
export const SUN: Sun = { hour: 10, month: 12, north: 0, lamps: false, sky: 'auto', ground: 'grama' };
export const ROOF: Roof = { kind: 'duas', pitch: 30, over: 50, color: '#a9573f', turn: false };

export interface Project {
  id: string; name: string; createdAt: number; updatedAt: number; floors: Floor[];
  prefs?: Partial<Prefs>;
  sun?: Partial<Sun>;
  cams?: Cam[];
  /** Preço unitário por móvel (tipo) ou material. */
  prices?: Record<string, number>;
  folder?: string;
  client?: string;
}

export type ExtraKind = 'label' | 'note' | 'dim' | 'line' | 'area';
export type Selection =
  | { type: 'wall' | 'opening' | 'item' | 'room' | ExtraKind; id: string; ids?: undefined }
  | { type: 'many'; id: string; ids: string[] }
  | null;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
