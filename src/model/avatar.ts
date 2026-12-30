/** Aparência do boneco do passeio: opções, sorteio e leitura do que foi guardado. */
export const CUTS = { curto: 'Curto', raspado: 'Raspado', careca: 'Careca', medio: 'Médio', longo: 'Longo', rabo: 'Rabo de cavalo', coque: 'Coque', cacheado: 'Cacheado' };
export const BEARDS = { nenhuma: 'Sem barba', rala: 'Rala', bigode: 'Bigode', cheia: 'Cheia' };
export const BUILDS = { magro: 'Magro', medio: 'Médio', forte: 'Forte', cheio: 'Cheio' };
export const SHAPES = { reta: 'Reta', curvas: 'Com curvas' };
export const TOPS = { regata: 'Regata', curta: 'Manga curta', longa: 'Manga longa' };
export const BOTTOMS = { calca: 'Calça', short: 'Short', saia: 'Saia', vestido: 'Vestido' };
export const HATS = { nenhum: 'Nenhum', bone: 'Boné', chapeu: 'Chapéu' };
export const LENSES = { nao: 'Sem óculos', grau: 'De grau', sol: 'De sol' };

export interface Avatar {
  skin: string; eyes: string; hair: string; cut: keyof typeof CUTS; beard: keyof typeof BEARDS;
  build: keyof typeof BUILDS; shape: keyof typeof SHAPES; /** Altura em cm. */ height: number;
  top: keyof typeof TOPS; shirt: string; bottom: keyof typeof BOTTOMS; pants: string; shoes: string;
  hat: keyof typeof HATS; hatColor: string; lenses: keyof typeof LENSES;
}
export const AVATAR: Avatar = {
  skin: '#d9a983', eyes: '#5a3a22', hair: '#4a3226', cut: 'curto', beard: 'nenhuma', build: 'medio', shape: 'reta', height: 170,
  top: 'longa', shirt: '#2f6f73', bottom: 'calca', pants: '#3d4a5c', shoes: '#2a2622', hat: 'nenhum', hatColor: '#a8452f', lenses: 'nao',
};
export const TALLEST = 200, SHORTEST = 140;
export const PALETTE = {
  skin: ['#f3d3bd', '#e6bd9c', '#d9a983', '#c08a62', '#a06c47', '#7d4f33', '#5c3825', '#40271b'],
  hair: ['#17130f', '#4a3226', '#6f4527', '#a56a35', '#d8b06a', '#9c3d20', '#8d8f92', '#e6e6e3', '#7a3f8c', '#2f7fa8'],
  eyes: ['#2b1c12', '#5a3a22', '#7a6a2e', '#3f6b45', '#3f6f9c', '#6d747a'],
  cloth: ['#f4f2ec', '#8d9398', '#23262a', '#2f6f73', '#2d5f9a', '#3d4a5c', '#4f7a3f', '#d9a62e', '#c8622d', '#a8452f', '#d88aa0', '#6d4a86'],
};

const LISTS = { cut: CUTS, beard: BEARDS, build: BUILDS, shape: SHAPES, top: TOPS, bottom: BOTTOMS, hat: HATS, lenses: LENSES };
/** Aceita só valores conhecidos; o resto volta ao original, para um dado antigo ou estragado nunca derrubar o passeio. */
export function readAvatar(raw: unknown): Avatar {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, a: Record<string, unknown> = { ...AVATAR };
  for (const k of ['skin', 'eyes', 'hair', 'shirt', 'pants', 'shoes', 'hatColor']) if (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k])) a[k] = o[k];
  for (const [k, l] of Object.entries(LISTS)) if (typeof o[k] === 'string' && Object.hasOwn(l, o[k])) a[k] = o[k];
  if (typeof o.height === 'number' && Number.isFinite(o.height)) a.height = Math.round(Math.min(TALLEST, Math.max(SHORTEST, o.height)));
  return a as unknown as Avatar;
}
/** Sorteia um boneco inteiro. */
export function drawAvatar(rnd = Math.random): Avatar {
  const of = <T,>(l: readonly T[]) => l[Math.min(l.length - 1, Math.floor(rnd() * l.length))], key = <T extends object>(o: T) => of(Object.keys(o)) as keyof T;
  return {
    skin: of(PALETTE.skin), eyes: of(PALETTE.eyes), hair: of(PALETTE.hair), cut: key(CUTS), beard: rnd() < 0.65 ? 'nenhuma' : key(BEARDS),
    build: key(BUILDS), shape: key(SHAPES), height: 150 + Math.round(rnd() * 40), top: key(TOPS), shirt: of(PALETTE.cloth), bottom: key(BOTTOMS), pants: of(PALETTE.cloth), shoes: of(PALETTE.cloth),
    hat: rnd() < 0.7 ? 'nenhum' : key(HATS), hatColor: of(PALETTE.cloth), lenses: rnd() < 0.65 ? 'nao' : key(LENSES),
  };
}
