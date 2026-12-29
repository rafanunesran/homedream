import { useEffect, useState } from 'react';
import { Download, FileText, Smartphone, Trash2 } from 'lucide-react';
import { POLICY, UPDATED } from '../legal/privacy';
import { cloud, deleteAccount, myData, useAccount, wipeDevice } from '../storage/sync';
import { message } from './Account';
import { Dialog } from './fields';
import { download } from './files';

export type Step = 'inicio' | 'politica' | 'conta' | 'aparelho';

function Policy({ onClose }: { onClose: () => void }) {
  return <>
    <div className="policy" tabIndex={0}>
      <p className="quiet">Atualizada em {UPDATED}.</p>
      {POLICY.map((s) => <section key={s.title}><h3>{s.title}</h3>{s.body.map((b, i) => typeof b === 'string' ? <p key={i}>{b}</p> : <ul key={i}>{b.map((l) => <li key={l}>{l}</li>)}</ul>)}</section>)}
    </div>
    <div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div>
  </>;
}

function EraseAccount({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const account = useAccount((s) => s.account);
  const [byPassword, setByPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { void cloud().then((c) => setByPassword(c.usesPassword())); }, []);
  const erase = async () => {
    setBusy(true); setNote('');
    try { await deleteAccount(password); onDone(); } catch (e) {
      const c = (e as { code?: string })?.code ?? '';
      setNote(c.includes('user-mismatch') ? 'Escolha a mesma conta do Google que está aberta no app.' : c.includes('wrong-password') || c.includes('invalid-credential') ? 'A senha não confere. Nada foi apagado.' : message(e) || 'Você fechou a janela do Google. Nada foi apagado.');
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void erase(); }}>
      <p>A conta {account?.name} e todos os projetos dela saem da nuvem e deste aparelho. Não dá para desfazer.</p>
      <p className="quiet">Se quiser guardar os projetos, volte e toque em “Baixar meus dados” antes.</p>
      {byPassword ? <label>Senha, para confirmar que é você<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        : <p className="quiet">O Google vai pedir para você confirmar a conta.</p>}
      {note && <p className="note" role="alert">{note}</p>}
      <div className="row"><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancelar</button><button className="btn danger" disabled={busy}>{busy ? 'Excluindo' : 'Excluir a conta'}</button></div>
    </form>
  );
}

export function PrivacyDialog({ start = 'inicio', onClose }: { start?: Step; onClose: () => void }) {
  const { account, projects } = useAccount();
  const [step, setStep] = useState<Step>(start);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const back = () => { if (busy) return; if (step === start) onClose(); else setStep(start); };
  const save = async () => {
    setBusy(true);
    try {
      const d = await myData();
      download(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), 'meus-dados-casa-dos-sonhos.json');
      setNote(`Arquivo baixado com ${d.projects.length === 1 ? '1 projeto' : `${d.projects.length} projetos`}. Para trazer de volta, use “Abrir cópia”.`);
    } catch { setNote('Não foi possível juntar seus dados agora. Confira a internet e tente de novo.'); }
    setBusy(false);
  };
  const wipe = async () => { setBusy(true); try { await wipeDevice(); location.replace('/'); } catch { setNote('Não foi possível apagar agora. Tente de novo.'); setBusy(false); } };
  return (
    <Dialog title={{ inicio: 'Privacidade e dados', politica: 'Política de privacidade', conta: 'Excluir minha conta', aparelho: 'Apagar tudo deste aparelho' }[step]} onClose={back}>
      {step === 'politica' && <Policy onClose={back} />}
      {step === 'conta' && <EraseAccount onClose={back} onDone={onClose} />}
      {step === 'aparelho' && <>
        <p>Projetos, fotos, versões, modelos 3D e preferências saem deste aparelho. Não dá para desfazer.</p>
        <p className="quiet">{account ? 'Sua conta sai deste aparelho, mas continua existindo, e o que já está na nuvem fica lá. O que ainda não subiu será perdido.' : 'Você está sem conta: não existe outra cópia dos seus projetos.'}</p>
        {note && <p className="note" role="alert">{note}</p>}
        <div className="row"><button className="btn" disabled={busy} onClick={back}>Cancelar</button><button className="btn danger" disabled={busy} onClick={wipe}>Apagar tudo</button></div>
      </>}
      {step === 'inicio' && <>
        <p className="quiet">{account ? `Conta: ${account.name}. Seus projetos ficam na nuvem e neste aparelho.` : 'Você está sem conta. Seus projetos ficam só neste aparelho.'}</p>
        <div className="choices">
          <div><button className="btn" onClick={() => { setNote(''); setStep('politica'); }}><FileText size={17} />Política de privacidade</button><small>O que guardamos, para quê e por quanto tempo</small></div>
          <div><button className="btn" disabled={busy || (!account && !projects.length)} onClick={save}><Download size={17} />Baixar meus dados</button><small>Um arquivo com a conta e todos os projetos</small></div>
          <div><button className="btn" onClick={() => { setNote(''); setStep('aparelho'); }}><Smartphone size={17} />Apagar tudo deste aparelho</button><small>Bom para aparelho emprestado ou vendido</small></div>
          {account && <div><button className="btn danger" onClick={() => { setNote(''); setStep('conta'); }}><Trash2 size={17} />Excluir minha conta</button><small>Apaga a conta e os projetos da nuvem</small></div>}
        </div>
        {note && <p className="note" role="status">{note}</p>}
        <div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div>
      </>}
    </Dialog>
  );
}
