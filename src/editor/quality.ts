/** Nível de realismo do 3D. É do aparelho, não do projeto. */
import { create } from 'zustand';

export type Level = 'leve' | 'medio' | 'alto';
export type Tone = 'natural' | 'quente' | 'frio' | 'cinema';
export interface Fx { mirror: boolean; glass: boolean; rays: boolean; blur: boolean; bloom: boolean; /** Profundidade de campo, de 0 a 1. */ focus: number; tone: Tone }
interface Quality { pick: 'auto' | Level; level: Level; /** Resolução durante o movimento, de 0,6 a 1. */ scale: number; fx: Fx }

const KEY = 'homedream:realismo';
const ORDER: Level[] = ['leve', 'medio', 'alto'];
export const FX: Fx = { mirror: true, glass: true, rays: true, blur: true, bloom: true, focus: 0.3, tone: 'natural' };

/** Palpite inicial pelo aparelho; depois o app mede e desce se precisar. */
export function guess(d: { touch: boolean; cores: number; memory?: number }): Level {
  if (d.cores <= 2 || (d.memory ?? 8) <= 2) return 'leve';
  return d.touch || d.cores <= 4 ? 'medio' : 'alto';
}
/** Próximo passo quando o movimento está travando: primeiro menos resolução, depois menos efeitos. */
export function lighter(q: { level: Level; scale: number }): { level: Level; scale: number } {
  if (q.scale > 0.9) return { level: q.level, scale: 0.7 };
  return q.level === 'leve' ? q : { level: ORDER[ORDER.indexOf(q.level) - 1], scale: 1 };
}

const load = (): Partial<Quality> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Quality>; } catch { return {}; } };
const first = (): Level => (typeof matchMedia === 'undefined' ? 'medio' : guess({ touch: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency || 4, memory: (navigator as { deviceMemory?: number }).deviceMemory }));
const saved = typeof localStorage === 'undefined' ? {} : load(), pick = saved.pick && (saved.pick === 'auto' || ORDER.includes(saved.pick)) ? saved.pick : 'auto';
export const useQuality = create<Quality>(() => ({ pick, level: pick !== 'auto' ? pick : saved.level && ORDER.includes(saved.level) ? saved.level : first(), scale: 1, fx: { ...FX, ...saved.fx } }));
const save = () => { const { pick, level, fx } = useQuality.getState(); try { localStorage.setItem(KEY, JSON.stringify({ pick, level, fx })); } catch { /* bloqueado */ } };

export const pickLevel = (p: 'auto' | Level) => { useQuality.setState({ pick: p, level: p === 'auto' ? first() : p, scale: 1 }); save(); };
export const setFx = (v: Partial<Fx>) => { useQuality.setState((s) => ({ fx: { ...s.fx, ...v } })); save(); };

let times: number[] = [];
/** Recebe o tempo entre dois quadros seguidos de movimento, em ms. */
export function measure(ms: number) {
  if (ms > 400) { times = []; return; }
  times.push(ms);
  if (times.length < 24) return;
  const mid = [...times].sort((a, b) => a - b)[12], q = useQuality.getState();
  times = [];
  if (mid < 34) return;
  const next = lighter(q);
  // Escolha feita à mão mantém os efeitos; só a resolução em movimento cede.
  if (q.pick !== 'auto' && next.level !== q.level) return;
  if (next.level !== q.level || next.scale !== q.scale) { useQuality.setState(next); save(); }
}
