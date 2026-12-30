import { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { flag, setFlag } from '../storage/local';
import { useAccount } from '../storage/sync';
import { Dialog } from './fields';
import { install, useInstall, whereAmI, type Where } from './installer';

const STEPS: Record<Where, string[]> = {
  dentro: ['Toque nos três pontos no canto da tela.', 'Escolha “Abrir no navegador” ou “Abrir no Chrome”.', 'No navegador, toque de novo em “Instalar o app”.'],
  android: ['Toque nos três pontos no canto de cima do Chrome.', 'Toque em “Instalar e criar atalho”. Em versões antigas, é “Adicionar à tela inicial”.', 'Toque em “Instalar” e confirme.'],
  samsung: ['Toque nas três linhas no canto de baixo.', 'Toque em “Adicionar página a” e depois em “Tela inicial”.', 'Confirme.'],
  firefox: ['Toque nos três pontos do Firefox.', 'Toque em “Adicionar à tela inicial” ou em “Instalar”.', 'Confirme.'],
  iphone: ['Abra este site no Safari.', 'Toque em Compartilhar, o quadrado com a seta para cima. Se não aparecer, toque antes nos três pontos.', 'Toque em “Adicionar à Tela de Início”.', 'Deixe “Abrir como App da Web” ligado e toque em “Adicionar”.'],
  safari: ['No menu do Safari, abra Arquivo.', 'Clique em “Adicionar ao Dock” e confirme.'],
  computador: ['Abra este site no Chrome ou no Edge.', 'Clique no ícone de instalar, no fim da barra de endereço.', 'Clique em “Instalar”.'],
};

export function InstallDialog({ onClose }: { onClose: () => void }) {
  const { event, app, done } = useInstall();
  const { account, projects } = useAccount();
  const where = whereAmI();
  const ready = app || done;
  return (
    <Dialog title="Instalar o app" onClose={onClose}>
      {ready ? <p>{app ? 'Você já está usando o app instalado.' : 'Pronto. O ícone “Casa dos Sonhos” fica junto com os outros aplicativos. Pode levar um minuto para aparecer.'}</p> : <>
        <p>O app ganha um ícone, abre em tela cheia e funciona sem internet. É grátis e se atualiza sozinho.</p>
        {!event && <ol className="steps">{STEPS[where].map((s) => <li key={s}>{s}</li>)}</ol>}
        {/* No iPhone, o app da tela de início não enxerga o que foi salvo no Safari. */}
        {where === 'iphone' && projects.length > 0 && <p className="note">{account
          ? 'No app instalado, entre com a mesma conta para ver seus projetos.'
          : 'No iPhone, o app instalado começa vazio. Antes de instalar, entre em uma conta ou use “Baixar meus dados”, em “Privacidade e dados”.'}</p>}
        {where === 'dentro' && projects.length > 0 && !account && <p className="note">Os projetos feitos aqui não aparecem no outro navegador. Entre em uma conta para levar os projetos.</p>}
      </>}
      <div className="row">
        <button className={`btn ${event && !ready ? '' : 'main'}`} onClick={onClose}>{event && !ready ? 'Agora não' : 'Fechar'}</button>
        {event && !ready && <button className="btn main" onClick={() => void install()}>Instalar</button>}
      </div>
    </Dialog>
  );
}

/** Convite em “Meus projetos”. Quem dispensa ainda acha a opção no fim da tela e na busca de funções. */
export function InstallCard({ onOpen }: { onOpen: () => void }) {
  const { app, done } = useInstall();
  const [hidden, setHidden] = useState(() => flag('semInstalar'));
  if (app || done || hidden) return null;
  return (
    <aside className="install">
      <Smartphone size={22} aria-hidden="true" />
      <p><b>Use como aplicativo</b><small>Ícone próprio, tela cheia e sem internet</small></p>
      <div className="row"><button className="link" onClick={() => { setFlag('semInstalar'); setHidden(true); }}>Agora não</button><button className="btn main" onClick={onOpen}>Instalar o app</button></div>
    </aside>
  );
}
