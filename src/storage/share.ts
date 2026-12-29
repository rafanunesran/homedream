import type { Project } from '../model/types';

const pipe = async (data: BlobPart, t: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());

/** O projeto inteiro vai dentro do link, comprimido. Nada passa por servidor, e as imagens ficam de fora. */
export async function shareLink(p: Project) {
  const light = structuredClone(p);
  for (const f of light.floors) {
    delete f.backdrop;
    for (const i of f.items) { delete i.img; delete i.asset; }
    for (const r of f.rooms) { delete r.floorImg; delete r.wallImg; }
    for (const n of f.notes ?? []) delete n.img;
  }
  delete light.sun?.skyImg; delete light.prices; delete light.budget; delete light.client; delete light.tasks; delete light.board;
  const z = await pipe(JSON.stringify({ project: light }), new CompressionStream('deflate-raw'));
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return `${location.origin}/#p=${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export async function readLink(hash: string): Promise<string | null> {
  const m = /^#p=([\w-]+)$/.exec(hash);
  if (!m) return null;
  const raw = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(await pipe(Uint8Array.from(raw, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')));
}
