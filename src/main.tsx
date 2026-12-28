import '@fontsource-variable/archivo';
import './style.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useEditor } from './store';
import { startAccount, startAutosave, useAccount } from './storage/sync';
import { flag, setFlag } from './storage/local';
import { LoginForm } from './ui/Account';
import { Editor } from './ui/Editor';
import { Projects } from './ui/Projects';

startAccount();
startAutosave();
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* segue sem uso offline */ });

function Welcome({ onDone }: { onDone: () => void }) {
  return (
    <main className="welcome">
      <svg viewBox="0 0 120 96" aria-hidden="true"><path d="M8 90V38l52-32 52 32v52zM8 60h38M66 60h46M60 6v30" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" /><path d="M46 60a20 20 0 0 1 20-20v20" fill="none" stroke="currentColor" strokeWidth="2.5" /></svg>
      <h1>Casa dos Sonhos</h1>
      <p>Desenhe a planta, coloque os móveis e ande pela casa em 3D.</p>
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
