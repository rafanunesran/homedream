/** Instalar o site como aplicativo. O navegador avisa quando pode; onde ele não avisa, a janela mostra o caminho pelo menu. */
import { create } from 'zustand';

interface InstallEvent extends Event { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const own = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
const running = () => own.matches || (navigator as { standalone?: boolean }).standalone === true;
/** `app`: já está aberto como aplicativo. `done`: acabou de ser instalado, e esta aba continua no navegador. */
export const useInstall = create<{ event: InstallEvent | null; app: boolean; done: boolean }>(() => ({ event: null, app: running(), done: false }));

export function startInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useInstall.setState({ event: e as InstallEvent, done: false }); });
  addEventListener('appinstalled', () => useInstall.setState({ event: null, done: true }));
  own.addEventListener('change', () => useInstall.setState({ app: running() }));
}

/** Abre a janela de instalação do próprio navegador. Cada aviso só serve uma vez. */
export async function install() {
  const e = useInstall.getState().event;
  if (!e) return;
  useInstall.setState({ event: null });
  await e.prompt();
  if ((await e.userChoice).outcome === 'accepted') useInstall.setState({ done: true });
}

export type Where = 'dentro' | 'iphone' | 'samsung' | 'firefox' | 'android' | 'safari' | 'computador';
export function whereAmI(ua = navigator.userAgent, touch = navigator.maxTouchPoints): Where {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  // Navegador de dentro do WhatsApp, Instagram, Facebook e outros: não sabe instalar.
  if (/; wv\)|FBAN|FBAV|Instagram|WhatsApp|Line\//.test(ua)) return 'dentro';
  if (ios) return 'iphone';
  if (/SamsungBrowser/.test(ua)) return 'samsung';
  if (/Android/.test(ua)) return /Firefox/.test(ua) ? 'firefox' : 'android';
  return /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua) ? 'safari' : 'computador';
}
