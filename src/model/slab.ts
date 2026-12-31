/**
 * Espessura das lajes: a menor que tira os avisos de laje de cada andar, simulando a casa de novo a cada tentativa.
 * A laje mais grossa também pesa mais, então a resposta diz o que piorou embaixo dela. É estimativa para o engenheiro conferir.
 */
import type { Project, StructOpts } from './types';
import { simulate, slabOf, type StructIssue, type StructResult } from './structure';

export const SLAB_MIN = 8, SLAB_MAX = 30;
export interface SlabNeed { floorId: string; from: number; to: number; /** Nem a mais grossa resolve. */ fail?: boolean }
export interface Slabbed { needs: SlabNeed[]; before: StructResult; after: StructResult; /** O que passou do limite por causa do peso novo. */ worse: StructIssue[] }

/** Aviso que uma laje mais grossa pode resolver. */
export const slabIssue = (i: StructIssue) => /^(laje|balanco):/.test(i.key);
const weak = (r: StructResult) => new Set(r.issues.filter((i) => slabIssue(i) && i.level !== 'dica').map((i) => i.floorId));
const withSlabs = (p: Project, t: Map<string, number>): Project => ({ ...p, floors: p.floors.map((f) => (t.has(f.id) ? { ...f, slab: t.get(f.id)! } : f)) });

export async function slabNeeds(p: Project, opts: StructOpts, step: (done: number) => Promise<void> | void = () => undefined): Promise<Slabbed> {
  let k = 0;
  // Umas oito simulações: a de agora, a mais grossa, a busca e a conferência.
  const run = async (t: Map<string, number>, mesh?: number) => { const base = k++; return simulate(withSlabs(p, t), opts, (_, at) => step(Math.min(0.98, (base + at) / 8)), mesh); };
  const before = await run(new Map()), bad = weak(before), from = new Map(p.floors.map((f) => [f.id, slabOf(f, opts)]));
  if (!bad.size) return { needs: [], before, after: before, worse: [] };
  const ids = [...bad], fail = new Set(ids.filter((id) => from.get(id)! >= SLAB_MAX));
  const most = await run(new Map(ids.map((id) => [id, SLAB_MAX])), 1100);
  for (const id of weak(most)) if (bad.has(id)) fail.add(id);
  // Todos os andares são procurados juntos, cada um cortando pela metade o próprio intervalo.
  const range = new Map(ids.filter((id) => !fail.has(id)).map((id) => [id, { lo: from.get(id)!, hi: SLAB_MAX }]));
  while ([...range.values()].some((r) => r.hi - r.lo > 1)) {
    const at = new Map([...range].map(([id, r]) => [id, r.hi - r.lo > 1 ? Math.floor((r.lo + r.hi) / 2) : r.hi])), still = weak(await run(at, 1100));
    for (const [id, r] of range) if (r.hi - r.lo > 1) { if (still.has(id)) r.lo = at.get(id)!; else r.hi = at.get(id)!; }
  }
  const to = new Map([...range].map(([id, r]) => [id, r.hi]));
  let after = to.size ? await run(to) : before;
  // A malha fina da resposta pode pedir um pouco mais que a da busca.
  for (let again = true; again && to.size;) {
    again = false;
    for (const id of weak(after)) if (to.has(id) && to.get(id)! < SLAB_MAX) { to.set(id, to.get(id)! + 1); again = true; }
    if (again) after = await run(to);
  }
  for (const id of weak(after)) if (to.delete(id)) fail.add(id);
  if (to.size < range.size) after = to.size ? await run(to) : before;
  const rank = { dica: 0, aviso: 1, erro: 2 }, old = new Map(before.issues.map((i) => [i.key, rank[i.level]]));
  return {
    needs: p.floors.filter((f) => bad.has(f.id)).map((f) => ({ floorId: f.id, from: from.get(f.id)!, to: to.get(f.id) ?? from.get(f.id)!, ...(fail.has(f.id) && { fail: true }) })),
    before, after, worse: after.issues.filter((i) => i.level !== 'dica' && !slabIssue(i) && rank[i.level] > (old.get(i.key) ?? 0)),
  };
}

export function applySlabs(p: Project, needs: SlabNeed[]) { for (const n of needs) if (!n.fail) { const f = p.floors.find((k) => k.id === n.floorId); if (f) f.slab = n.to; } }
