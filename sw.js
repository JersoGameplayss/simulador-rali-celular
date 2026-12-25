// Abre o jogo sem internet, com a cópia que js/offline.js guardou no aparelho.
// A cada abertura escolhe de onde vem o jogo INTEIRO, para nunca misturar versões:
//   cópia: sem internet, ou quando a versão do site é a mesma que está guardada;
//   rede:  quando o site tem versão nova (a página baixa a diferença, que vale na abertura seguinte) ou não há cópia.
const COPIA = 'rali-copia-v1', BASE = new URL('./', self.location).href, ESPERA = 2500;
const chave = (nome) => `${BASE}copia/${nome}`;
let modo = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const lerLista = async (c, nome) => (await c.match(chave(nome)))?.json();

/** A versão que está no site, ou null se ele não responde a tempo (ou responde outra coisa, como a tela de entrada de um wi-fi). */
async function versaoNoSite() {
  if (!navigator.onLine) return null;
  const parar = new AbortController(), t = setTimeout(() => parar.abort(), ESPERA);
  try { return (await (await fetch(`${BASE}offline.json`, { cache: 'no-store', signal: parar.signal })).json()).versao || null; }
  catch { return null; } finally { clearTimeout(t); }
}

/** A cópia nova, já inteira, toma o lugar da antiga. */
async function trocarCopia(c) {
  const nova = await lerLista(c, 'lista-nova');
  if (!nova) return;
  await c.put(chave('lista'), new Response(JSON.stringify(nova)));
  await c.delete(chave('lista-nova'));
  const usados = new Set(['lista', 'modo', ...Object.values(nova.arquivos).map((a) => a[0])].map(chave));
  for (const r of await c.keys()) if (!usados.has(r.url)) await c.delete(r);
}

async function escolherModo() {
  const c = await caches.open(COPIA);
  await trocarCopia(c);
  const lista = await lerLista(c, 'lista');
  modo = 'rede';
  if (lista) { const v = await versaoNoSite(); if (v === null || v === lista.versao) modo = 'copia'; }
  await c.put(chave('modo'), new Response(modo));
}

async function daCopia(nome) {
  const c = await caches.open(COPIA), a = (await lerLista(c, 'lista'))?.arquivos[nome];
  return a && c.match(chave(a[0]));
}

async function responder(req, nome) {
  if (req.mode === 'navigate') { try { await escolherModo(); } catch { modo = 'rede'; } }
  // o navegador desliga este arquivo quando quer; o modo da abertura fica anotado
  modo ||= (await (await (await caches.open(COPIA)).match(chave('modo')))?.text()) || 'rede';
  if (modo === 'copia') return (await daCopia(nome)) || fetch(req);
  let r = null, falha = null;
  try { r = await fetch(req.url, { cache: 'no-cache' }); } catch (e) { falha = e; }
  if (r?.ok) return r;
  const guardado = await daCopia(nome);
  if (guardado || r) return guardado || r;
  throw falha;
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(BASE) || u.searchParams.has('baixa')) return;
  const nome = decodeURIComponent(u.pathname.slice(new URL(BASE).pathname.length)) || 'index.html';
  if (nome === 'offline.json' || nome === 'sw.js') return;
  if (e.request.mode === 'navigate' && nome !== 'index.html') return;
  e.respondWith(responder(e.request, nome));
});
