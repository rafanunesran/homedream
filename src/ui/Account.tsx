import { useState } from 'react';
import { cloud, useAccount } from '../storage/sync';
import { Dialog } from './fields';
import { PrivacyDialog, type Step } from './Privacy';

export function message(e: unknown) {
  const c = (e as { code?: string })?.code ?? '';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return '';
  if (c.includes('popup-blocked')) return 'O navegador bloqueou a janela do Google. Libere janelas para este site e tente de novo.';
  if (c.includes('unauthorized-domain')) return 'Este endereço ainda não está na lista de domínios autorizados do Firebase.';
  if (c.includes('operation-not-allowed') || c.includes('configuration-not-found')) return 'Esta forma de entrar ainda não foi ativada no Firebase.';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'E-mail ou senha não conferem.';
  if (c.includes('email-already')) return 'Já existe uma conta com este e-mail. Use Entrar.';
  if (c.includes('weak-password')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (c.includes('invalid-email')) return 'Confira o e-mail digitado.';
  if (c.includes('too-many')) return 'Muitas tentativas. Espere alguns minutos.';
  return 'Não foi possível conectar. Confira a internet e tente de novo.';
}

export function LoginForm({ onDone, onPolicy }: { onDone: () => void; onPolicy: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [byEmail, setByEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const run = async (f: (c: Awaited<ReturnType<typeof cloud>>) => Promise<unknown>, done?: string) => {
    setBusy(true); setNote('');
    try { await f(await cloud()); if (done) setNote(done); else onDone(); } catch (e) { setNote(message(e)); }
    setBusy(false);
  };
  return (
    <div className="login">
      <button className="btn main" disabled={busy} onClick={() => run((c) => c.loginGoogle())}>Entrar com Google</button>
      {!byEmail ? <button className="btn" onClick={() => setByEmail(true)}>Entrar com e-mail</button> : (
        <form onSubmit={(e) => { e.preventDefault(); void run((c) => c.loginEmail(email, password)); }}>
          <label>E-mail<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Senha<input type="password" autoComplete="current-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <div className="row">
            <button className="btn main" disabled={busy}>Entrar</button>
            <button type="button" className="btn" disabled={busy || !email || password.length < 6} onClick={() => run((c) => c.signUpEmail(email, password))}>Criar conta</button>
          </div>
          <button type="button" className="link" disabled={busy || !email} onClick={() => run((c) => c.resetPassword(email), 'Se houver uma conta com este e-mail, a mensagem para trocar a senha foi enviada.')}>Esqueci a senha</button>
        </form>
      )}
      {note && <p className="note" role="status">{note}</p>}
      <p className="quiet">A conta é para maiores de 18 anos. Veja como cuidamos dos seus dados na <button type="button" className="textlink" onClick={onPolicy}>política de privacidade</button>.</p>
    </div>
  );
}

export const STATUS = { local: 'Salvo neste aparelho', salvando: 'Salvando na nuvem', nuvem: 'Salvo na nuvem', offline: 'Sem conexão, salvo no aparelho', erro: 'Salvo só no aparelho' } as const;

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const { account, status, problem } = useAccount();
  const [privacy, setPrivacy] = useState<Step | null>(null);
  if (privacy) return <PrivacyDialog start={privacy} onClose={() => setPrivacy(null)} />;
  return (
    <Dialog title={account ? 'Sua conta' : 'Entrar'} onClose={onClose}>
      {account ? <>
        <p>{account.name}</p>
        <p className="quiet">{STATUS[status]}{problem ? `. ${problem}` : ''}</p>
        <button className="link start" onClick={() => setPrivacy('inicio')}>Privacidade e dados</button>
        <div className="row"><button className="btn" onClick={async () => { await (await cloud()).logout(); onClose(); }}>Sair da conta</button><button className="btn main" onClick={onClose}>Fechar</button></div>
      </> : <>
        <p className="quiet">Com uma conta, seus projetos ficam na nuvem e abrem em qualquer aparelho.</p>
        <LoginForm onDone={onClose} onPolicy={() => setPrivacy('politica')} />
        <button className="link" onClick={onClose}>Agora não</button>
      </>}
    </Dialog>
  );
}
