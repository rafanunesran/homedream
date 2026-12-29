import { create } from 'zustand';
import type { Project } from '../model/types';
import { useEditor } from '../store';
import type { Account } from './cloud';
import { dropProjectBlobs, wipeBlobs } from './blobs';
import { dropFlag, listLocal, loadLocal, ownedBy, removeLocal, saveLocal, setFlag, flag, wipeLocal, type Stored } from './local';

type Cloud = typeof import('./cloud');
export type SyncStatus = 'local' | 'salvando' | 'nuvem' | 'offline' | 'erro';

interface AccountState { ready: boolean; account: Account | null; status: SyncStatus; projects: Stored[]; problem: string | null }
export const useAccount = create<AccountState>(() => ({ ready: false, account: null, status: 'local', projects: listLocal(null), problem: null }));

let cloudLoad: Promise<Cloud> | null = null;
/** O Firebase só é baixado quando a pessoa usa (ou já usou) uma conta. */
export const cloud = () => (cloudLoad ??= import('./cloud').then((c) => {
  c.watchAccount((account) => {
    const old = useAccount.getState().account;
    if (account) setFlag('conta');
    useAccount.setState({ ready: true, account, status: account ? 'salvando' : 'local' });
    if (old?.uid !== account?.uid && useEditor.getState().project && old) useEditor.setState({ project: null });
    refresh();
    if (account) void syncAll();
  });
  return c;
}, (e) => { cloudLoad = null; throw e; }));

export function startAccount() {
  if (flag('conta')) cloud().catch(() => useAccount.setState({ ready: true, status: 'offline' }));
  else useAccount.setState({ ready: true });
}

const me = () => useAccount.getState().account?.uid ?? null;
export const refresh = () => useAccount.setState({ projects: listLocal(me()) });

function explain(e: unknown): Pick<AccountState, 'status' | 'problem'> {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('permission-denied')) return { status: 'erro', problem: 'O banco do Firebase recusou o acesso. Falta publicar as regras do Firestore.' };
  if (code.includes('not-found')) return { status: 'erro', problem: 'O banco Firestore ainda não foi criado no Firebase.' };
  if (code.includes('invalid-argument')) return { status: 'erro', problem: 'Este projeto passou do tamanho que a nuvem aceita.' };
  return { status: 'offline', problem: null };
}

/** Conta sendo excluída: nada mais pode subir. */
let closing = false;
let sending: Promise<unknown> = Promise.resolve();
async function push(s: Stored, user: string) {
  const c = await cloud();
  if (closing) return;
  const job = c.pushProject(user, s.project);
  sending = Promise.allSettled([sending, job]);
  await job;
  // Só limpa a marca se nada mudou enquanto enviava.
  const now = loadLocal(s.project.id);
  if (now) saveLocal({ ...now, owner: user, synced: true, dirty: now.project.updatedAt !== s.project.updatedAt });
}

let running: Promise<void> | null = null;
let again = false;
export function syncAll(): Promise<void> {
  if (closing) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    const user = me();
    if (!user) return;
    useAccount.setState({ status: 'salvando' });
    try {
      const c = await cloud();
      const remote = new Map((await c.pullProjects(user)).map((p) => [p.id, p]));
      if (me() !== user) return;
      const openId = useEditor.getState().project?.id;
      for (const s of listLocal(user)) {
        const r = remote.get(s.project.id);
        remote.delete(s.project.id);
        if (r && r.updatedAt > s.project.updatedAt && s.project.id !== openId) saveLocal({ project: r, owner: user, dirty: false, synced: true });
        else if (!r && s.synced && !s.dirty && s.project.id !== openId) removeLocal(s.project.id); // excluído em outro aparelho
        else if (!r || s.dirty || r.updatedAt < s.project.updatedAt) await push(s, user);
      }
      for (const p of remote.values()) saveLocal({ project: p, owner: user, dirty: false, synced: true });
      if (me() === user) useAccount.setState({ status: 'nuvem', problem: null });
    } catch (e) {
      if (me() === user) useAccount.setState(explain(e));
    }
    refresh();
  })().finally(() => { running = null; if (again) { again = false; void syncAll(); } });
  return running;
}

let timer = 0;
export function saveProject(p: Project) {
  const old = loadLocal(p.id);
  const ok = saveLocal({ project: p, owner: old?.owner ?? me(), synced: old?.synced ?? false, dirty: true });
  if (!ok) useAccount.setState({ problem: 'O armazenamento deste navegador está cheio ou bloqueado. Baixe uma cópia do projeto no menu.' });
  refresh();
  const user = me();
  if (!user) return;
  useAccount.setState({ status: 'salvando' });
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const s = loadLocal(p.id);
    if (!s || me() !== user) return;
    try {
      await push(s, user);
      if (!loadLocal(p.id)?.dirty) useAccount.setState({ status: 'nuvem', problem: null });
      refresh();
    } catch (e) { useAccount.setState(explain(e)); }
  }, 1800);
}

export async function deleteProject(id: string) {
  const s = loadLocal(id);
  const user = me();
  // Sem internet o Firestore ficaria esperando para sempre.
  if (s?.synced && user && !navigator.onLine) throw new Error('sem internet');
  if (s?.synced && user) await (await cloud()).deleteCloudProject(user, id);
  removeLocal(id);
  refresh();
  await dropProjectBlobs(id).catch(() => undefined);
}

/** Tudo o que o app tem da pessoa, menos fotos do 3D, versões e modelos, que são baixados nas telas deles. */
export async function myData() {
  flushAutosave();
  const conta = me() ? (await cloud()).accountData() : null;
  if (conta) await syncAll();
  return { app: 'casa-dos-sonhos', version: 1, baixadoEm: new Date().toISOString(), conta, projects: listLocal(me()).map((s) => s.project) };
}

/** Exclui a conta, os projetos dela na nuvem e as cópias neste aparelho. */
export async function deleteAccount(password: string) {
  const user = me();
  if (!user) return;
  if (!navigator.onLine) throw new Error('sem internet');
  const c = await cloud();
  await c.confirmIdentity(password);
  flushAutosave();
  closing = true;
  clearTimeout(timer);
  try {
    await running;
    await sending;
    await c.eraseAccount();
  } finally { closing = false; }
  for (const s of ownedBy(user)) { removeLocal(s.project.id); await dropProjectBlobs(s.project.id).catch(() => undefined); }
  dropFlag('conta');
  refresh();
  useAccount.setState({ problem: 'Conta excluída. Os projetos dela saíram da nuvem e deste aparelho.' });
}

/** Deixa o aparelho como se o app nunca tivesse sido aberto. A conta e a nuvem continuam. */
export async function wipeDevice() {
  flushAutosave();
  clearTimeout(timer);
  if (me()) await (await cloud()).logout();
  useEditor.setState({ project: null });
  wipeLocal();
  try { sessionStorage.clear(); } catch { /* bloqueado */ }
  await wipeBlobs().catch(() => undefined);
}

/** Grava já o que ainda espera a pausa da gravação automática. */
export let flushAutosave = () => { /* definida em startAutosave */ };
/** Grava o projeto aberto a cada mudança, com uma pausa curta. */
export function startAutosave() {
  let wait = 0;
  let pending: Project | null = null;
  const flush = () => { clearTimeout(wait); if (pending) { const p = pending; pending = null; saveProject(p); } };
  flushAutosave = flush;
  useEditor.subscribe((s, old) => {
    if (s.project === old.project) return;
    if (!s.project || s.project.id !== old.project?.id) { flush(); return; }
    pending = s.project;
    clearTimeout(wait);
    wait = window.setTimeout(flush, 500);
  });
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('online', () => { if (me()) void syncAll(); });
}
