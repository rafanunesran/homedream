import { cobogoPath, COBOGO_COLORS } from '../model/cobogo';

/** Quatro peças juntas, para dar ideia do desenho na parede. */
export function CobogoIcon({ model, color = COBOGO_COLORS[0] }: { model: string; color?: string }) {
  const d = cobogoPath(model);
  return <svg viewBox="0 0 2 2" aria-hidden>{[0, 1, 2, 3].map((k) => <path key={k} transform={`translate(${(k % 2) + 0.5} ${Math.floor(k / 2) + 0.5})`} d={d} fill={color} fillRule="evenodd" />)}</svg>;
}
