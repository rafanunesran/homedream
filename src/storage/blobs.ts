/** Arquivos grandes que ficam só neste aparelho: modelos 3D, fotos da galeria e versões antigas. */
export interface Shot { id: string; project: string; at: number; name: string; blob: Blob }
export interface Version { id: string; project: string; at: number; name: string; json: string }
export interface Model { id: string; name: string; data: ArrayBuffer; at: number }
type Stores = { fotos: Shot; versoes: Version; modelos: Model };

let open: Promise<IDBDatabase> | null = null;
const db = () => (open ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('homedream', 1);
  r.onupgradeneeded = () => { for (const s of ['fotos', 'versoes', 'modelos']) r.result.createObjectStore(s, { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { open = null; no(r.error); };
}));
const run = <T>(q: IDBRequest<T>) => new Promise<T>((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
export const putBlob = async <K extends keyof Stores>(s: K, v: Stores[K]) => { await run((await db()).transaction(s, 'readwrite').objectStore(s).put(v)); };
export const getBlob = async <K extends keyof Stores>(s: K, id: string) => run((await db()).transaction(s).objectStore(s).get(id) as IDBRequest<Stores[K] | undefined>);
export const dropBlob = async (s: keyof Stores, id: string) => { await run((await db()).transaction(s, 'readwrite').objectStore(s).delete(id)); };
export async function listBlobs<K extends 'fotos' | 'versoes'>(s: K, project: string): Promise<Stores[K][]> {
  const all = await run((await db()).transaction(s).objectStore(s).getAll() as IDBRequest<Stores[K][]>);
  return all.filter((v) => v.project === project).sort((a, b) => b.at - a.at);
}
/** Fotos e versões de um projeto que foi excluído. */
export async function dropProjectBlobs(project: string) {
  for (const s of ['fotos', 'versoes'] as const) for (const v of await listBlobs(s, project)) await dropBlob(s, v.id);
}
export async function wipeBlobs() {
  const d = await db();
  for (const s of ['fotos', 'versoes', 'modelos'] as const) await run(d.transaction(s, 'readwrite').objectStore(s).clear());
}
