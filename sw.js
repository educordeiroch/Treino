/* sw.js — cache-first para todo o app shell, com atualização em segundo plano.
   Ao mudar qualquer arquivo, suba a VERSAO: o cache antigo é limpo no activate. */

const VERSAO = '1.0.0';
const CACHE = 'treinos-' + VERSAO;

const ARQUIVOS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './app.js',
  './roteador.js',
  './estado.js',
  './db.js',
  './seed.js',
  './util.js',
  './ui.js',
  './charts.js',
  './timer.js',
  './estatisticas.js',
  './backup.js',
  './sessao.js',
  './seletores.js',
  './versao.js',
  './vista-treinar.js',
  './vista-sessao.js',
  './vista-historico.js',
  './vista-exercicios.js',
  './vista-modelos.js',
  './vista-ajustes.js'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // addAll falha inteiro se um arquivo faltar; aqui cada um é tolerante.
    await Promise.all(ARQUIVOS.map(async (url) => {
      try {
        const resp = await fetch(new Request(url, { cache: 'reload' }));
        if (resp && resp.ok) await cache.put(url, resp);
      } catch (e) {
        console.warn('[sw] não consegui pré-cachear', url, e);
      }
    }));
  })());
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => n.startsWith('treinos-') && n !== CACHE).map((n) => caches.delete(n)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.disable(); } catch (e) { /* ignorado */ }
    }
    await self.clients.claim();
  })());
});

async function revalidarEmSegundoPlano(requisicao, cache) {
  try {
    const resposta = await fetch(requisicao);
    if (resposta && resposta.ok && resposta.type === 'basic') {
      await cache.put(requisicao, resposta.clone());
    }
  } catch (e) {
    // offline: mantém o que já está em cache
  }
}

self.addEventListener('fetch', (evento) => {
  const req = evento.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);

    // Navegação: sempre entrega o index do cache (roteamento é por hash).
    if (req.mode === 'navigate') {
      const salvo = await cache.match('./index.html') || await cache.match('./');
      if (salvo) {
        revalidarEmSegundoPlano(new Request('./index.html', { cache: 'reload' }), cache);
        return salvo;
      }
      try { return await fetch(req); } catch (e) {
        return new Response('<h1>Offline</h1><p>Abra o app novamente quando houver conexão para concluir a instalação.</p>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 200 });
      }
    }

    const emCache = await cache.match(req, { ignoreSearch: true });
    if (emCache) {
      revalidarEmSegundoPlano(req, cache); // atualiza para a próxima abertura
      return emCache;
    }

    try {
      const resposta = await fetch(req);
      if (resposta && resposta.ok && resposta.type === 'basic') {
        cache.put(req, resposta.clone());
      }
      return resposta;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline e sem cache para este recurso.' });
    }
  })());
});

self.addEventListener('message', (evento) => {
  if (evento.data === 'pular-espera') self.skipWaiting();
});
