/**
 * Poço canadense: tubo enterrado que refresca o ar antes de entrar na casa.
 * As contas são uma estimativa de primeira ordem, para comparar traçados. Não valem como projeto.
 */
import type { Line } from './types';

export const TUBE = { air: 34, ground: 23, speed: 2.5 };
/** Amplitude da temperatura ao longo do ano na superfície e profundidade em que ela cai para um terço (solo comum). */
const SWING = 5, DAMP = 241;

export function earthTube(l: Line) {
  const n = l.tubes ?? 1, dia = l.w / 100, air = l.air ?? TUBE.air, ground = l.ground ?? TUBE.ground;
  const route = l.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - l.pts[i].x, p.y - l.pts[i].y), 0) / 100;
  const each = route + (2 * l.h) / 100;
  // Pior dia do verão: o solo raso acompanha a estação, o fundo fica perto da média do ano.
  const soil = ground + SWING * Math.exp(-l.h / DAMP);
  const flow = ((Math.PI * dia * dia) / 4) * TUBE.speed * n, re = (TUBE.speed * dia) / 1.6e-5;
  const film = (0.023 * re ** 0.8 * 0.71 ** 0.3 * 0.026) / dia;
  // Metade da troca se perde na parede do tubo e no solo que esquenta em volta.
  const ntu = (0.5 * film * Math.PI * dia * n * each) / (1.15 * flow * 1007);
  const out = soil + (air - soil) * Math.exp(-ntu);
  return { route, each, total: each * n, soil, out, drop: Math.max(0, air - out), flow: flow * 3600, watts: Math.max(0, 1.15 * flow * 1007 * (air - out)) };
}

export function tubeNotes(l: Line) {
  const e = earthTube(l), notes: string[] = [];
  if (l.h < 150) notes.push('Mais fundo ajuda: entre 2 e 4 m o solo quase não esquenta no verão.');
  if (e.each < 25) notes.push('O tubo está curto. O ganho é bem maior a partir de uns 30 m.');
  if (e.each > 100) notes.push('Acima de uns 100 m cada metro a mais refresca muito pouco. Dois tubos lado a lado rendem mais.');
  if (l.w < 10 || l.w > 30) notes.push('O diâmetro usual fica entre 10 e 30 cm.');
  if (e.drop < 1) notes.push('Com estes valores o ar quase não refresca.');
  return notes;
}
