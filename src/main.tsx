import '@fontsource-variable/instrument-sans';
import '@fontsource/instrument-serif/latin-400.css';
import './style.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { openProject, useEditor } from './store';
import { readLink } from './storage/share';
import { openWishLink } from './storage/wishes';
import { parseProject } from './ui/files';
import { saveProject, startAccount, startAutosave, useAccount } from './storage/sync';
import { flag, setFlag } from './storage/local';
import { LoginForm } from './ui/Account';
import { startBack } from './ui/back';
import { InstallDialog } from './ui/Install';
import { startInstall, useInstall } from './ui/installer';
import { Editor } from './ui/Editor';
import { resume3D } from './ui/Open3D';
import { PrivacyDialog } from './ui/Privacy';
import { Projects, Thumb } from './ui/Projects';
import { sampleHouse } from './model/templates';

startInstall();
startAccount();
startAutosave();
/** Link compartilhado: entra como uma cópia nova, sem tocar nos projetos da pessoa. */
async function openLink() {
  if (openWishLink()) { useAccount.setState({ problem: 'Caixa de desejos ligada neste aparelho. Abra um projeto e toque em Itens, Decoração.' }); return; }
  if (!location.hash.startsWith('#p=')) return;
  const hash = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const text = await readLink(hash);
    if (!text) throw new Error('vazio');
    const p = parseProject(text);
    saveProject(p);
    openProject(p);
  } catch { useAccount.setState({ problem: 'Este link de planta está incompleto. Peça para enviarem de novo.' }); }
}
resume3D();
startBack();
void openLink();
addEventListener('hashchange', () => void openLink());
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* segue sem uso offline */ });

const SAMPLE = sampleHouse('exemplo');
function Welcome({ onDone }: { onDone: () => void }) {
  const problem = useAccount((s) => s.problem);
  const [policy, setPolicy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const app = useInstall((s) => s.app);
  return (
    <main className="welcome">
      <div className="hero"><Thumb project={SAMPLE} full /></div>
      <div className="say">
      <h1>Casa dos Sonhos</h1>
      <p>Desenhe a planta, coloque os móveis e ande pela casa em 3D.</p>
      {problem && <p className="note" role="status">{problem}</p>}
      <LoginForm onDone={onDone} onPolicy={() => setPolicy(true)} />
      <div className="row wrap"><button className="btn" onClick={onDone}>Usar sem conta</button>{!app && <button className="btn" onClick={() => setInstalling(true)}>Instalar o app</button>}</div>
      </div>
      {installing && <InstallDialog onClose={() => setInstalling(false)} />}
      {policy && <PrivacyDialog start="politica" onClose={() => setPolicy(false)} />}
    </main>
  );
}

function App() {
  const open = useEditor((s) => !!s.project);
  const logged = useAccount((s) => !!s.account);
  const [seen, setSeen] = useState(() => flag('visto') || flag('conta'));
  if (open) return <Editor />;
  if (!seen && !logged) return <Welcome onDone={() => { setFlag('visto'); setSeen(true); }} />;
  return <Projects />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
