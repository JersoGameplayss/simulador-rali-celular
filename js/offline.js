// Jogar sem internet: baixa todos os arquivos do jogo (offline.json) para o aparelho e, depois disso, mantém a cópia em dia.
// Cada arquivo é guardado pelo resumo do conteúdo: o download pode parar e continuar, e a versão nova só baixa o que mudou.
// Quem entrega a cópia ao abrir o jogo é sw.js, com o mesmo nome de cache e as mesmas chaves.
const COPIA = 'rali-copia-v1', BASE = new URL('../', import.meta.url).href;
const chave = (nome) => `${BASE}copia/${nome}`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (n) => `${Math.ceil(n / 1e6)}\u00a0MB`;

/** O que ainda falta baixar, uma vez por conteúdo (há arquivos iguais com nomes diferentes). */
export function oQueFalta(lista, guardados) {
  const falta = new Map();
  for (const [nome, [resumo, tamanho]] of Object.entries(lista.arquivos)) if (!guardados.has(resumo)) falta.set(resumo, { nome, resumo, tamanho });
  return [...falta.values()];
}

async function resumir(b) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  return Array.from(h.subarray(0, 10), (x) => x.toString(16).padStart(2, '0')).join('');
}

const guardados = async (c) => new Set((await c.keys()).map((r) => r.url.slice(chave('').length)));
const lerLista = async (c, nome) => (await c.match(chave(nome)))?.json();
const listaDoSite = async () => {
  const r = await fetch(`${BASE}offline.json`, { cache: 'no-store' });
  if (!r.ok) throw new Error('sem lista');
  return r.json();
};

/** Um arquivo: confere o conteúdo antes de guardar e insiste, porque no celular a rede falha no caminho. */
async function baixarUm(c, a) {
  for (let vez = 1; ; vez++) try {
    const r = await fetch(`${BASE}${a.nome}?baixa=${a.resumo}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${a.nome}: ${r.status}`);
    const b = await r.arrayBuffer();
    if (await resumir(b) !== a.resumo) throw Object.assign(new Error(a.nome), { name: 'Trocado' });
    await c.put(chave(a.resumo), new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
    return;
  } catch (e) { if (vez === 3 || e.name === 'QuotaExceededError') throw e; await espera(700 * vez); }
}

/**
 * Liga os botões. `livre()` diz se dá para baixar agora (durante a corrida o download espera, para não travar a imagem);
 * `instalar()` explica como pôr na Tela de Início, ou é null quando dá para baixar aqui mesmo.
 */
export async function ligarOffline({ botao, texto, apagar, livre, instalar }) {
  if (!('serviceWorker' in navigator) || !globalThis.caches || !globalThis.crypto?.subtle) return;
  let baixando = false, acabou = false, tamanho = '';
  const mostrar = (rotulo, detalhe = '') => { botao.hidden = !rotulo; botao.textContent = rotulo; texto.textContent = detalhe; };
  const convite = () => mostrar(`Baixar para jogar sem internet${tamanho}`, 'O jogo inteiro fica guardado neste aparelho. Prefira o wi-fi.');
  const pronto = (mais = '') => { mostrar('', `Pronto para jogar sem internet. ${mais}`.trim()); apagar.hidden = false; };

  async function baixar(site) {
    if (baixando) return;
    baixando = true; botao.disabled = true;
    let trava = null, feito = 0, total = 0;
    try { trava = await navigator.wakeLock?.request('screen'); } catch { /* a tela pode apagar: o download continua depois */ }
    try {
      site ||= await listaDoSite();
      await navigator.serviceWorker.register(`${BASE}sw.js`);
      const c = await caches.open(COPIA), antiga = await lerLista(c, 'lista'), tem = await guardados(c), fila = oQueFalta(site, tem);
      const atualizando = !!antiga && Object.values(antiga.arquivos).every((a) => tem.has(a[0]));
      total = fila.reduce((s, a) => s + a.tamanho, 0);
      const andamento = () => {
        const p = total ? Math.floor(100 * feito / total) : 100;
        if (atualizando) pronto(`Baixando a versão nova: ${p}%.`); else mostrar(`Baixando… ${p}%`, 'Deixe o jogo aberto até terminar.');
      };
      andamento();
      let parar = false;
      await Promise.all([1, 2, 3, 4].map(async () => {
        for (let a; !parar && (a = fila.shift());) {
          while (!livre()) await espera(500);
          try { await baixarUm(c, a); } catch (e) { parar = true; throw e; }
          feito += a.tamanho; andamento();
        }
      }));
      if (oQueFalta(site, await guardados(c)).length) throw new Error('incompleto');
      // a cópia em uso só é trocada na próxima abertura (sw.js), para não mudar no meio do jogo
      await c.put(chave(antiga ? 'lista-nova' : 'lista'), new Response(JSON.stringify(site)));
      await navigator.serviceWorker.ready;
      try { await navigator.storage?.persist?.(); } catch { /* o sistema decide sozinho */ }
      pronto();
      if (!antiga) { botao.hidden = false; botao.textContent = 'Pronto para jogar sem internet'; acabou = true; }
    } catch (e) {
      const motivo = e?.name === 'QuotaExceededError' ? 'Falta espaço no aparelho.'
        : e?.name === 'Trocado' ? 'O site está sendo atualizado, espere uns minutos.' : 'A conexão caiu.';
      if (await lerLista(await caches.open(COPIA), 'lista').catch(() => null)) pronto(`A versão nova não terminou de baixar. ${motivo}`);
      else mostrar(`${motivo} ${total ? `Continuar (faltam ${mb(total - feito)})` : 'Tentar de novo'}`, 'O que já baixou está guardado.');
    } finally { baixando = false; botao.disabled = acabou; trava?.release?.().catch(() => {}); }
  }

  botao.addEventListener('click', () => (instalar ? instalar() : baixar()));
  apagar.addEventListener('click', async () => {
    if (baixando) return;
    await caches.delete(COPIA);
    (await navigator.serviceWorker.getRegistration(BASE))?.unregister();
    apagar.hidden = true; acabou = botao.disabled = false; convite();
  });

  try {
    const temCopia = await caches.has(COPIA), c = temCopia && await caches.open(COPIA), lista = c && await lerLista(c, 'lista');
    if (lista) pronto(); else convite();
    const site = await listaDoSite().catch(() => null);
    if (!site) return;
    const falta = oQueFalta(site, c ? await guardados(c) : new Set()), n = falta.reduce((s, a) => s + a.tamanho, 0);
    if (lista) { if (falta.length || site.versao !== lista.versao) await baixar(site); }
    else if (!baixando) { tamanho = ` (${mb(n)})`; convite(); }
  } catch { /* sem acesso ao armazenamento (aba anônima): o jogo segue só com internet */ }
}
