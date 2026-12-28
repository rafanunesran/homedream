import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Gera o sw.js com a lista de arquivos do build, para o app abrir sem internet.
 * Guarda também as duas versões anteriores: quem está com o app aberto ainda usa os arquivos delas.
 */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => (/\.(js|css)$/.test(f) && !/pdf/.test(f)) || /latin-(wght|400)-normal.*woff2$/.test(f)).map((f) => `/${f}`);
      const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset', fileName: 'sw.js', source: `const CACHE = 'homedream-${version}';
const FILES = ${JSON.stringify(['/', ...files])};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).slice(0, -2).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.open(CACHE).then((c) => c.match('/', { ignoreVary: true }))));
  else e.respondWith(caches.match(e.request, { ignoreVary: true }).then((r) => r || fetch(e.request)));
});
`,
      });
    },
  };
}

export default defineConfig({ plugins: [react(), offline()], build: { chunkSizeWarningLimit: 900 } });
