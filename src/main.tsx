import '@fontsource-variable/archivo';
import './style.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { openProject, useEditor } from './store';
import { readLink } from './storage/share';
import { parseProject } from './ui/files';
import { saveProject, startAccount, startAutosave, useAccount } from './storage/sync';
import { flag, setFlag } from './storage/local';
import { LoginForm } from './ui/Account';
import { Editor } from './ui/Editor';
import { resume3D } from './ui/Open3D';
import { Projects } from './ui/Projects';

startAccount();
startAutosave();
/** Link compartilhado: entra como uma cópia nova, sem tocar nos projetos da pessoa. */
async function openLink() {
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
void openLink();
addEventListener('hashchange', () => void openLink());
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* segue sem uso offline */ });

function Welcome({ onDone }: { onDone: () => void }) {
  const problem = useAccount((s) => s.problem);
  return (
    <main className="welcome">
      <svg viewBox="0 0 120 96" aria-hidden="true"><path d="M8 90V38l52-32 52 32v52zM8 60h38M66 60h46M60 6v30" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" /><path d="M46 60a20 20 0 0 1 20-20v20" fill="none" stroke="currentColor" strokeWidth="2.5" /></svg>
      <h1>Casa dos Sonhos</h1>
      <p>Desenhe a planta, coloque os móveis e ande pela casa em 3D.</p>
      {problem && <p className="note" role="status">{problem}</p>}
      <LoginForm onDone={onDone} />
      <button className="link" onClick={onDone}>Usar sem conta</button>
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
