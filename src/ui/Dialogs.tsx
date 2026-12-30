import { lazy, Suspense, useEffect, useState } from 'react';
import { Copy, Download, Share2, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { Project } from '../model/types';
import { uid } from '../model/types';
import { dropBlob, listBlobs, putBlob, type Shot, type Version } from '../storage/blobs';
import { shareLink } from '../storage/share';
import { editProject, useEditor } from '../store';
import { AccountDialog } from './Account';
import { InstallDialog } from './Install';
import { PrivacyDialog } from './Privacy';
import { flash, show, useDialog } from './dialog';
import { Elevation } from './Elevation';
import { Board, CheckPlan, Objects, Repeat, Tasks } from './Extras';
import { Kitchen } from './Kitchen';
import { Structure } from './Structure';
import { Retouch } from './Retouch';
import { Dialog } from './fields';
import { download, fileName } from './files';
import { Costs, Report } from './Report';
import { useShot } from './shots';

// Traz o 3D junto, então só é baixado quando a pessoa abre.
const AvatarDialog = lazy(() => import('./AvatarDialog').catch(() => {
  show(null); flash('Não consegui abrir. Confira a internet, recarregue o app e tente de novo.');
  return { default: (_: { onClose: () => void }) => <></> };
}));
const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const ext = (b: Blob) => (b.type === 'video/mp4' ? 'mp4' : b.type.startsWith('video/') ? 'webm' : 'png');

function useUrl(b: Blob | undefined) {
  const [url, setUrl] = useState('');
  useEffect(() => { if (!b) return; const u = URL.createObjectURL(b); setUrl(u); return () => URL.revokeObjectURL(u); }, [b]);
  return url;
}
const Media = ({ s, big }: { s: Shot; big?: boolean }) => {
  const url = useUrl(s.blob);
  return !url ? null : s.blob.type.startsWith('video/') ? <video src={url} controls={big} muted playsInline /> : <img src={url} alt={`${s.name}, ${when(s.at)}`} />;
};

function ShotView() {
  const { shot, kept } = useShot();
  const name = useEditor((s) => s.project?.name ?? 'casa');
  const [edit, setEdit] = useState(false);
  useEffect(() => setEdit(false), [shot]);
  if (!shot) return null;
  if (edit) return <Retouch shot={shot} onClose={() => setEdit(false)} />;
  const close = () => useShot.setState({ shot: null, kept: true });
  const file = `${fileName(name)}-${fileName(shot.name)}.${ext(shot.blob)}`;
  const share = async () => {
    const f = new File([shot.blob], file, { type: shot.blob.type });
    try { await navigator.share({ files: [f], title: name }); } catch { /* a pessoa cancelou */ }
  };
  const can = !!navigator.canShare?.({ files: [new File([shot.blob], file, { type: shot.blob.type })] });
  return (
    <Dialog title={shot.name} big onClose={close}>
      <div className="shot"><Media key={shot.id} s={shot} big /></div>
      <p className="quiet">{kept ? 'Guardada na galeria deste aparelho.' : 'Não coube na galeria deste aparelho. Baixe para não perder.'}{shot.name === 'Foto 360°' ? ' Abra em um visualizador de fotos 360° para olhar em volta.' : ''}</p>
      <div className="row wrap">
        <button className="btn" onClick={async () => { await dropBlob('fotos', shot.id).catch(() => undefined); close(); }}><Trash2 size={17} />Excluir</button>
        {shot.blob.type.startsWith('image/') && <button className="btn" onClick={() => setEdit(true)}><SlidersHorizontal size={17} />Retocar</button>}
        {can && <button className="btn" onClick={share}><Share2 size={17} />Enviar</button>}
        <button className="btn main" onClick={() => download(shot.blob, file)}><Download size={17} />Baixar</button>
      </div>
    </Dialog>
  );
}

function Gallery({ project, onClose }: { project: Project; onClose: () => void }) {
  const [list, setList] = useState<Shot[] | null>(null);
  const shot = useShot((s) => s.shot);
  useEffect(() => { listBlobs('fotos', project.id).then(setList, () => setList([])); }, [project.id, shot]);
  return (
    <Dialog title="Galeria" big onClose={onClose}>
      {list?.length === 0 && <p className="quiet">As fotos e os vídeos que você fizer no 3D aparecem aqui.</p>}
      <div className="gallery">{list?.map((s) => <button key={s.id} onClick={() => useShot.setState({ shot: s, kept: true })}><Media s={s} /><small>{s.name}, {when(s.at)}</small></button>)}</div>
      <p className="quiet">A galeria fica só neste aparelho.</p>
      <div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div>
    </Dialog>
  );
}

export const keepVersion = (p: Project, name: string) => putBlob('versoes', { id: uid(), project: p.id, at: Date.now(), name, json: JSON.stringify(p) });
/** Guarda uma versão por dia de uso e mantém as 30 mais novas. */
export async function dailyVersion(p: Project) {
  try {
    const old = await listBlobs('versoes', p.id);
    if (!p.floors.some((f) => f.walls.length) || (old[0] && Date.now() - old[0].at < 20 * 3600_000)) return;
    await keepVersion(p, 'Automática');
    for (const v of old.filter((k) => k.name === 'Automática').slice(29)) await dropBlob('versoes', v.id);
  } catch { /* sem espaço ou sem IndexedDB: segue sem histórico */ }
}

function Versions({ project, onClose }: { project: Project; onClose: () => void }) {
  const [list, setList] = useState<Version[] | null>(null);
  const [name, setName] = useState('');
  const load = () => listBlobs('versoes', project.id).then(setList, () => setList([]));
  useEffect(() => { void load(); }, [project.id]);
  const back = async (v: Version) => {
    try { await keepVersion(project, `Antes de voltar para “${v.name}”`); } catch { flash('Não consegui guardar a versão atual, então nada mudou.'); return; }
    const old = JSON.parse(v.json) as Project;
    editProject((p) => { p.floors = old.floors; });
    useEditor.setState({ floorId: old.floors[0].id, selection: null });
    onClose();
    flash('Versão antiga de volta. A anterior também ficou guardada.');
  };
  return (
    <Dialog title="Versões" onClose={onClose}>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); keepVersion(project, name.trim() || 'Versão').then(() => { setName(''); void load(); }, () => flash('Não há espaço neste aparelho para guardar a versão.')); }}>
        <input value={name} maxLength={50} placeholder="Nome, ex.: cozinha aberta" aria-label="Nome da versão" onChange={(e) => setName(e.target.value)} /><button className="btn main">Guardar agora</button>
      </form>
      <ul className="versions">{list?.map((v) => <li key={v.id}><span><b>{v.name}</b><small>{when(v.at)}</small></span><button className="btn" onClick={() => void back(v)}>Voltar para esta</button>
        <button className="btn icon" aria-label={`Excluir versão ${v.name}`} onClick={() => dropBlob('versoes', v.id).then(load)}><Trash2 size={17} /></button></li>)}</ul>
      <p className="quiet">O app também guarda uma versão por dia de uso. As versões ficam só neste aparelho.</p>
      <div className="row"><button className="btn" onClick={onClose}>Fechar</button></div>
    </Dialog>
  );
}

function Link({ project, onClose }: { project: Project; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { shareLink(project).then(setUrl, () => setUrl('')); }, [project]);
  const copy = async () => { try { await navigator.clipboard.writeText(url!); flash('Link copiado.'); } catch { flash('Selecione o link e copie.'); } };
  return (
    <Dialog title="Compartilhar por link" onClose={onClose}>
      <p>Quem abrir o link recebe uma cópia da planta para ver em 2D e 3D. O que a pessoa mudar não altera a sua.</p>
      {url === null ? <p className="quiet">Preparando o link</p> : url ? <textarea readOnly rows={3} aria-label="Link" value={url} onFocus={(e) => e.target.select()} /> : <p className="note">Este navegador não consegue criar o link. Use “Baixar cópia do projeto”.</p>}
      <p className="quiet">A planta inteira vai dentro do link, então ele é comprido. Fotos, modelos próprios, preços e dados do cliente ficam de fora.</p>
      {url && url.length > 30_000 && <p className="note">Este projeto é grande e alguns aplicativos podem cortar o link. Se isso acontecer, envie a cópia do projeto.</p>}
      <div className="row wrap"><button className="btn" onClick={onClose}>Fechar</button>
        {!!navigator.share && <button className="btn" disabled={!url} onClick={() => { navigator.share({ title: project.name, url: url! }).catch(() => undefined); }}><Share2 size={17} />Enviar</button>}
        <button className="btn main" disabled={!url} onClick={copy}><Copy size={17} />Copiar link</button></div>
    </Dialog>
  );
}

const KEYS = [['Ctrl Z e Ctrl Y', 'desfazer e refazer'], ['Ctrl C e Ctrl V', 'copiar e colar (vale entre andares e projetos)'], ['Ctrl D', 'duplicar'], ['Ctrl A', 'escolher todos os móveis'], ['Shift ao clicar', 'juntar móveis à escolha'], ['Setas', 'mover 1 cm, ou 10 cm com Shift'], ['R', 'girar 45 graus'], ['G', 'agrupar ou desagrupar'], ['Delete', 'excluir'], ['V, C, P, I', 'mover, cômodo, parede, itens'], ['T, M', 'trena, texto'], ['1, 2, 3', 'planta 2D, vista 3D, passeio'], ['Esc', 'cancelar']];
function Keys({ onClose }: { onClose: () => void }) {
  return <Dialog title="Atalhos do teclado" onClose={onClose}><dl className="keys">{KEYS.map(([k, d]) => <div key={k}><dt>{k}</dt><dd>{d}</dd></div>)}</dl><div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div></Dialog>;
}

export function Dialogs() {
  const { open, wall, note } = useDialog();
  const project = useEditor((s) => s.project!);
  const close = () => show(null);
  return <>
    {open === 'conta' && <AccountDialog onClose={close} />}
    {open === 'instalar' && <InstallDialog onClose={close} />}
    {open === 'privacidade' && <PrivacyDialog onClose={close} />}
    {open === 'boneco' && <Suspense fallback={null}><AvatarDialog onClose={close} /></Suspense>}
    {open === 'custos' && <Costs onClose={close} />}
    {open === 'relatorio' && <Report onClose={close} />}
    {open === 'versoes' && <Versions project={project} onClose={close} />}
    {open === 'link' && <Link project={project} onClose={close} />}
    {open === 'galeria' && <Gallery project={project} onClose={close} />}
    {open === 'atalhos' && <Keys onClose={close} />}
    {open === 'elevacao' && <Elevation wall={wall} onClose={close} />}
    {open === 'cozinha' && <Kitchen target={wall} onClose={close} />}
    {open === 'repetir' && <Repeat onClose={close} />}
    {open === 'conferir' && <CheckPlan onClose={close} />}
    {open === 'estrutura' && <Structure key={wall} start={wall || undefined} onClose={close} />}
    {open === 'objetos' && <Objects onClose={close} />}
    {open === 'tarefas' && <Tasks onClose={close} />}
    {open === 'quadro' && <Board onClose={close} />}
    <ShotView />
    {note && <p className="flash" role="status">{note}</p>}
  </>;
}
