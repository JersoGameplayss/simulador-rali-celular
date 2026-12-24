// Telas da sala com amigos: criar e entrar, tabela da especial, campeonato, parciais e
// chegada. A conversa com o banco fica em js/sala.js. Nomes vêm de outras pessoas: tudo
// entra na página como texto, nunca como HTML.

import {
  Sala, ErroSala, ESPECIAIS, SORTEADAS, MAX_ETAPAS, PENA_VOLTA, lerPista, nomePista, chaveLivre, chaveEtapa, etapasDe,
  categorias, tabela, classificacao, pontosDe, fmtMs, limparCodigo,
} from './sala.js';

const $ = (id) => document.getElementById(id);
function h(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return e;
}
const seg = (ms) => (Math.abs(ms) / 1000).toFixed(3).replace('.', ',') + ' s';
const NOMES_CAT = { geral: 'Só geral', grupo: 'Por grupo', carro: 'Por carro' };

export function criarAmigos(jogo) {
  const { carros } = jogo;
  const sala = new Sala({ config: jogo.config, aoMudar: () => mudou(), ...(globalThis.__sala || {}) });   // __sala: só para os testes
  let modo = null;            // null: especial da vez; número: etapa do campeonato
  let aba = 'especial', cat = 'geral', montando = null, ocupado = false, campVisto = null;
  let corrida = null;         // a disputa em andamento
  let resultado = null;       // o que a tela de chegada mostra

  const camp = () => sala.dados?.camp || null;
  const etapas = () => etapasDe(camp());
  const esperada = () => (modo === null ? sala.dados?.escolha : etapas()[modo]);
  const chaveDaVez = () => (modo === null ? chaveLivre(sala.dados?.escolha) : chaveEtapa(camp(), modo));
  const unica = () => modo !== null && !!camp()?.tent;
  const cats = (deCamp) => categorias(deCamp ? camp()?.cat : 'carro', carros);
  const nomeDono = () => sala.dados?.jogadores?.[sala.dados?.dono] || 'quem criou a sala';
  const suaVez = (i) => tabela(sala.dados, chaveEtapa(camp(), i), Object.keys(carros)).find((l) => l.uid === sala.uid);

  // ---------- acompanhar a sala ----------
  function sincronizar(montar = true) {
    if (!sala.cod || !sala.dados) return;
    const id = camp()?.id || null;
    if (id !== campVisto) {        // campeonato novo ou encerrado
      campVisto = id; montando = null; cat = 'geral';
      if (corrida === null) { modo = null; aba = id ? 'camp' : 'especial'; if (id) modo = proximaPorFazer(); }
    }
    if (modo !== null && !etapas()[modo]) modo = null;
    const cod = esperada();
    if (cod && lerPista(cod) && cod !== jogo.pista()) jogo.escolherPista(cod, montar);
  }
  function proximaPorFazer() {
    const i = etapas().findIndex((_, k) => !suaVez(k));
    return i < 0 ? 0 : i;
  }
  function mudou() {
    if (jogo.noMenu()) sincronizar();
    mostrar();
    if (resultado) mostrarChegada();
  }

  // ---------- tela ----------
  let sujo = false;
  function mostrar() {
    $('porta-amigos').textContent = sala.cod ? `Sala ${sala.cod}, ${gente()}` : 'Sala, tempos e campeonato';
    travar();
    const tela = $('a-corpo');
    // não redesenha embaixo de quem está escrevendo
    if (document.activeElement?.tagName === 'INPUT' && tela.contains(document.activeElement)) { sujo = true; return; }
    sujo = false;
    const antes = [...tela.querySelectorAll('[data-rola]')].map((e) => [e.dataset.rola, e.scrollTop]);
    $('a-titulo').textContent = sala.cod ? `Sala ${sala.cod}` : 'Com amigos';
    $('a-topo').replaceChildren(...(sala.cod ? topo() : []));
    tela.replaceChildren(...(!sala.cod ? fora() : montando ? montagem() : dentro()));
    for (const [r, y] of antes) { const e = tela.querySelector(`[data-rola="${r}"]`); if (e) e.scrollTop = y; }
    if (sala.aviso) { recado(sala.aviso); sala.aviso = ''; }
  }
  $('a-corpo').addEventListener('focusout', () => setTimeout(() => {
    if (sujo) mostrar();
    scrollTo(0, 0);            // o teclado do iPhone empurra a página e ela não volta sozinha
  }, 50));
  const gente = () => { const n = Object.keys(sala.dados?.jogadores || {}).length; return n === 1 ? '1 piloto' : `${n} pilotos`; };
  function recado(txt) { $('a-recado').textContent = txt || ''; $('a-recado').hidden = !txt; }
  async function tentar(fazer) {
    if (ocupado) return;
    ocupado = true; recado('Conectando…');
    try { await fazer(); recado(''); }
    catch (e) {
      recado(e instanceof ErroSala ? e.message : 'Algo deu errado na sala. Tente de novo.');
      if (!(e instanceof ErroSala)) console.error(e);
    } finally { ocupado = false; mostrar(); }
  }

  // convidado não troca a especial: quem escolhe é quem criou
  function travar() {
    const preso = !!sala.cod && !sala.souDono;
    for (const e of document.querySelectorAll('.pista, #invertido, #linha-semente button, #semente')) e.disabled = preso;
    $('trava-pista').hidden = !preso;
    $('trava-pista').textContent = preso ? `Na sala ${sala.cod}, quem escolhe a especial é ${nomeDono()}.` : '';
  }

  function fora() {
    let codigo = new URLSearchParams(location.search).get('sala') || '';
    const nome = h('input', { id: 'a-nome', type: 'text', maxlength: 16, autocomplete: 'nickname', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', placeholder: 'Como você aparece na tabela' });
    nome.value = sala.salvo.nome;
    nome.addEventListener('input', () => sala.definirNome(nome.value));
    const cod = h('input', { id: 'a-codigo', type: 'text', maxlength: 4, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', placeholder: 'K7RP' });
    cod.value = limparCodigo(codigo);
    cod.addEventListener('input', () => { cod.value = limparCodigo(cod.value); });
    const sair = () => document.activeElement?.blur();
    const entrar = () => { codigo = cod.value; sair(); tentar(async () => { sala.definirNome(nome.value); await sala.entrar(codigo); }); };
    for (const [e, f] of [[nome, sair], [cod, entrar]]) e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') f(); });
    return [
      h('div', { class: 'a-coluna rolar', 'data-rola': 'fora' },
        h('label', { for: 'a-nome' }, 'Seu nome'), nome,
        h('button', { type: 'button', class: 'principal', onclick: () => { sair(); tentar(async () => { sala.definirNome(nome.value); await sala.criar(jogo.pista()); }); } }, 'Criar sala'),
        h('label', { for: 'a-codigo' }, 'Ou entre com o código de um amigo'),
        h('div', { class: 'a-linha' }, cod, h('button', { type: 'button', class: 'secundario', onclick: entrar }, 'Entrar'))),
      h('div', { class: 'a-coluna rolar a-regras' },
        h('p', {}, 'Cada um corre no próprio celular, na hora que quiser. A tabela mostra o melhor tempo de cada um.'),
        h('p', {}, `Na sala, pausar não para o relógio e cada volta à estrada soma ${PENA_VOLTA} s.`),
        h('p', {}, 'Quem cria a sala escolhe a especial e pode montar um campeonato com categorias de carro.')),
    ];
  }

  function topo() {
    return [
      h('span', { class: 'a-estado' }, sala.ligada ? gente() : 'Sem conexão: os tempos ficam guardados'),
      h('button', { type: 'button', class: 'texto', onclick: convidar }, 'Convidar'),
      h('button', { type: 'button', class: 'texto', onclick: (e) => {
        // o segundo toque confirma
        if (e.target.dataset.certeza) { modo = null; montando = null; campVisto = null; corrida = null; sala.sair(); return; }
        e.target.dataset.certeza = '1'; e.target.textContent = 'Sair mesmo?';
        setTimeout(() => { delete e.target.dataset.certeza; e.target.textContent = 'Sair da sala'; }, 3000);
      } }, 'Sair da sala'),
    ];
  }
  async function convidar() {
    const url = `${jogo.endereco}?sala=${sala.cod}`, text = `Corra comigo no Simulador de rali. Sala ${sala.cod}:`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); recado('Convite copiado.'); }
    } catch (e) { if (e?.name !== 'AbortError') recado(`Passe o código ${sala.cod} aos amigos.`); }
  }

  const opcoes = (rotulo, lista, atual, escolher) => h('div', { class: 'segmentado', role: 'radiogroup', 'aria-label': rotulo },
    ...lista.map(([id, nome]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === atual), onclick: () => { escolher(id); mostrar(); } }, nome)));

  function dentro() {
    const cs = cats(aba === 'camp'), c = cs.find((x) => x.id === cat) || cs[0];
    const abas = opcoes('Ver', [['especial', 'Especial'], ['camp', 'Campeonato']], aba, (id) => {
      aba = id; cat = 'geral';
      modo = id === 'camp' && camp() ? proximaPorFazer() : null;
      sincronizar();
    });
    const escolhaCat = cs.length > 1 ? opcoes('Categoria', cs.map((x) => [x.id, x.nome]), c.id, (id) => { cat = id; }) : null;
    return aba === 'camp' ? abaCamp(abas, escolhaCat, c) : abaEspecial(abas, escolhaCat, c);
  }
  function botaoLargar() {
    const usada = unica() && sala.jaLargou(chaveDaVez(), jogo.carro());
    const pronta = jogo.pronta() && esperada() === jogo.pista();
    return h('button', { type: 'button', class: 'principal', disabled: !pronta || usada, onclick: jogo.largar },
      usada ? 'Já correu' : !pronta ? 'Carregando…' : unica() ? 'Largar (1 vez)' : 'Largar');
  }
  const seuCarro = () => h('button', { type: 'button', class: 'secundario', onclick: () => jogo.ir('garagem') }, `Carro: ${carros[jogo.carro()].curto}`);
  // coluna da esquerda: o meio rola, e o Largar fica sempre à vista
  const lado = (abas, ...meio) => h('div', { class: 'a-coluna' }, abas,
    h('div', { class: 'a-coluna rolar a-meio', 'data-rola': 'lado' }, ...meio), h('div', { class: 'a-linha a-pe' }, seuCarro(), botaoLargar()));

  function abaEspecial(abas, escolhaCat, c) {
    const cod = sala.dados?.escolha;
    return [
      lado(abas,
        h('h3', {}, cod ? nomePista(cod) : 'Carregando…'),
        h('p', { class: 'info' }, sala.souDono ? 'Você escolhe a especial da sala.' : `Especial escolhida por ${nomeDono()}.`),
        sala.souDono && h('button', { type: 'button', class: 'secundario', onclick: () => jogo.ir('pistas') }, 'Trocar a especial')),
      h('div', { class: 'a-coluna rolar', 'data-rola': 'tabela' }, escolhaCat,
        cod && tabelaTempos(tabela(sala.dados, chaveLivre(cod), c.carros), 'Ninguém correu ainda. Seja o primeiro.')),
    ];
  }

  function abaCamp(abas, escolhaCat, c) {
    const lista = etapas();
    if (!camp()) {
      return [h('div', { class: 'a-coluna rolar' }, abas,
        h('p', { class: 'info' }, sala.souDono ? 'Escolha as etapas e as categorias. Cada um corre quando puder e soma pontos como no WRC.' : `Ainda não há campeonato. Quem monta é ${nomeDono()}.`),
        sala.souDono && h('button', { type: 'button', class: 'principal', onclick: novoCamp }, 'Montar campeonato')), h('div', {})];
    }
    const linhas = classificacao(sala.dados, c.carros);
    return [
      lado(abas,
        h('div', { class: 'lista', role: 'radiogroup', 'aria-label': 'Etapa' }, ...lista.map((cod, i) => {
          const v = suaVez(i), lider = tabela(sala.dados, chaveEtapa(camp(), i), c.carros)[0];
          const power = camp().bonus && lista.length > 1 && i === lista.length - 1;
          return h('button', { type: 'button', role: 'radio', class: 'a-etapa', 'aria-checked': String(modo === i), onclick: () => { modo = i; sincronizar(); mostrar(); } },
            h('b', {}, `${i + 1}. ${nomePista(cod)}`),
            h('span', {}, [power && 'Power Stage', v ? (v.t ? `você: ${fmtMs(v.t)}` : 'você abandonou') : 'você ainda não correu', lider?.t && lider.uid !== sala.uid && `líder: ${lider.nome}`].filter(Boolean).join(' · ')));
        })),
        sala.souDono && h('button', { type: 'button', class: 'texto', onclick: novoCamp }, 'Montar outro campeonato')),
      h('div', { class: 'a-coluna rolar', 'data-rola': 'tabela' }, escolhaCat,
        h('h3', {}, 'Classificação'),
        linhas.length ? h('table', { class: 'a-tabela' }, ...linhas.map((l) => h('tr', { class: l.uid === sala.uid ? 'eu' : null },
          h('td', {}, l.pos), h('td', {}, l.nome), h('td', {}, `${l.feitas}/${lista.length}`), h('td', {}, h('b', {}, l.pontos), l.pontos === 1 ? ' ponto' : ' pontos'))))
          : h('p', { class: 'info' }, 'Ninguém pontuou ainda.'),
        modo !== null && h('h3', {}, `Etapa ${modo + 1}: ${nomePista(lista[modo])}`),
        modo !== null && tabelaTempos(tabela(sala.dados, chaveEtapa(camp(), modo), c.carros), 'Ninguém correu esta etapa.',
          (l) => pontosDe(l.pos, camp().bonus && lista.length > 1 && modo === lista.length - 1))),
    ];
  }

  function tabelaTempos(linhas, vazia, pontos) {
    if (!linhas.length) return h('p', { class: 'info' }, vazia);
    return h('table', { class: 'a-tabela' }, ...linhas.map((l) => h('tr', { class: l.uid === sala.uid ? 'eu' : null },
      h('td', {}, l.pos ?? '–'),
      h('td', {}, l.nome, h('small', {}, carros[l.carro]?.curto || '', l.p ? ` · ${l.p}× à estrada` : '', l.pendente ? ' · a enviar' : '')),
      h('td', {}, l.t === null ? 'abandono' : h('b', {}, fmtMs(l.t)), l.dif ? h('small', {}, `+${seg(l.dif)}`) : null),
      pontos && h('td', {}, l.pos ? `+${pontos(l)}` : '0'))));
  }

  // ---------- montar campeonato ----------
  function novoCamp() { montando = { etapas: [], cat: 'carro', tent: 0, bonus: 1 }; mostrar(); }
  function montagem() {
    const m = montando, cheio = m.etapas.length >= MAX_ETAPAS;
    const por = (cod) => { if (m.etapas.length < MAX_ETAPAS) m.etapas.push(cod); mostrar(); };
    const numero = () => 1 + Math.floor(Math.random() * 9999);
    const opcao = (id, nome, cod) => h('button', { type: 'button', disabled: cheio, onclick: () => por(cod()) }, `+ ${nome}`);
    return [
      h('div', { class: 'a-coluna rolar', 'data-rola': 'escolher' },
        h('h3', {}, 'Toque para pôr no campeonato'),
        h('div', { class: 'a-opcoes' },
          ...Object.entries(ESPECIAIS).map(([id, nome]) => opcao(id, nome, () => id)),
          ...Object.entries(SORTEADAS).map(([id, nome]) => opcao(id, nome, () => `${id}_${numero()}`)))),
      h('div', { class: 'a-coluna rolar', 'data-rola': 'montagem' },
        h('h3', {}, `Etapas (${m.etapas.length} de ${MAX_ETAPAS})`),
        m.etapas.length ? h('ol', { class: 'a-etapas' }, ...m.etapas.map((cod, i) => h('li', {}, h('span', {}, `${i + 1}. ${nomePista(cod)}`),
          ESPECIAIS[cod.split('_')[0]] && h('button', { type: 'button', class: 'texto', onclick: () => { m.etapas[i] = cod.endsWith('_inv') ? cod.slice(0, -4) : `${cod}_inv`; mostrar(); } }, 'Inverter'),
          h('button', { type: 'button', class: 'texto', 'aria-label': `Tirar ${nomePista(cod)}`, onclick: () => { m.etapas.splice(i, 1); mostrar(); } }, 'Tirar'))))
          : h('p', { class: 'info' }, 'Nenhuma etapa ainda.'),
        h('h3', {}, 'Classificação'), opcoes('Categorias', Object.entries(NOMES_CAT), m.cat, (id) => { m.cat = id; }),
        h('h3', {}, 'Tentativas por etapa'), opcoes('Tentativas', [[0, 'Livres'], [1, 'Só uma']], m.tent, (v) => { m.tent = v; }),
        h('h3', {}, 'Bônus na última etapa'), opcoes('Bônus', [[1, 'Sim'], [0, 'Não']], m.bonus, (v) => { m.bonus = v; }),
        camp() && h('p', { class: 'info' }, 'O campeonato atual termina quando este começar.'),
        h('div', { class: 'a-linha' },
          h('button', { type: 'button', class: 'secundario', onclick: () => { montando = null; mostrar(); } }, 'Cancelar'),
          h('button', { type: 'button', class: 'principal', disabled: !m.etapas.length, onclick: () => { montando = null; sala.mudarCampeonato(m); } }, 'Começar'))),
    ];
  }

  // ---------- corrida ----------
  // Devolve false se a largada não pode acontecer. Fora da sala, sempre pode.
  function aoLargar(estagioCerto) {
    corrida = null; resultado = null;
    let pode = true;
    if (sala.cod) {
      recado('');
      const carro = jogo.carro();
      if (!estagioCerto || esperada() !== jogo.pista()) { recado('A especial mudou ou não carregou. Espere o botão Largar acender.'); pode = false; }
      else if (unica() && sala.jaLargou(chaveDaVez(), carro)) { recado('Nesta etapa vale só uma tentativa, e a sua já foi.'); pode = false; }
      else {
        const minhaCat = modo === null || camp().cat === 'geral' ? Object.keys(carros) : cats(true).slice(1).find((x) => x.carros.includes(carro)).carros;
        const lider = tabela(sala.dados, chaveDaVez(), minhaCat).find((l) => l.t);
        corrida = { chave: chaveDaVez(), carro, minhaCat, unica: unica(), modo, parciais: [],
          alvo: lider ? { nome: lider.uid === sala.uid ? 'o seu melhor' : lider.nome, s: lider.s.split(',').map(Number) } : null };
        if (corrida.unica) sala.registrarLargada(corrida.chave, carro);
      }
    }
    $('p-relogio').hidden = !corrida;
    $('p-reiniciar').hidden = !!corrida?.unica;
    $('c-repetir').hidden = !!corrida?.unica;
    $('c-proximo').hidden = !!corrida && (corrida.modo === null ? !sala.souDono : corrida.modo + 1 >= etapas().length);
    $('c-proximo').textContent = corrida?.modo != null ? 'Próxima etapa' : 'Próximo estágio';
    $('c-sala').hidden = true;
    $('chegada').classList.remove('com-sala');
    return pode;
  }
  function parcial(ms) {
    if (!corrida) return;
    corrida.parciais.push(ms);
    const n = corrida.parciais.length, ref = corrida.alvo?.s[n - 1];
    if (!ref) { jogo.aviso(`Parcial ${n}: ${fmtMs(ms)}`, 2.5); return; }
    const d = ms - ref;
    jogo.aviso(`Parcial ${n}: ${d <= 0 ? '−' : '+'}${seg(d)} para ${corrida.alvo.nome}`, 2.5);
  }
  function aoChegar(t, p) {
    if (!corrida) return;
    const { chave, carro, parciais } = corrida;
    const melhorou = sala.registrarTempo(chave, carro, { t, p, s: parciais.join(',') });
    resultado = { chave, carros: corrida.minhaCat, melhorou };
    mostrarChegada();
  }
  function mostrarChegada() {
    const linhas = tabela(sala.dados, resultado.chave, resultado.carros), i = linhas.findIndex((l) => l.uid === sala.uid);
    const eu = linhas[i], frente = linhas.slice(0, Math.max(0, i)).findLast((l) => l.t < eu.t), atras = linhas[i + 1];
    const frase = !eu?.t ? '' : (resultado.melhorou ? '' : `Seu melhor continua ${fmtMs(eu.t)}. `) +
      (frente ? `Faltam ${seg(eu.t - frente.t)} para passar ${frente.nome}.` : atras?.t ? `Você lidera, ${seg(atras.t - eu.t)} à frente de ${atras.nome}.` : 'Você lidera.');
    $('c-sala').replaceChildren(h('p', { class: 'a-frase' }, frase), tabelaTempos(linhas, ''));
    $('c-sala').hidden = false;
    $('chegada').classList.add('com-sala');
  }
  // botão "Próxima etapa" da chegada; false se não é de campeonato
  function proximaEtapa() {
    if (corrida?.modo == null) return false;
    const i = corrida.modo + 1;
    if (etapas()[i]) modo = i;
    aba = 'camp';
    setTimeout(() => jogo.ir('amigos'));
    return true;
  }

  return {
    get naSala() { return !!sala.cod; },
    get emDisputa() { return !!corrida; },
    sala, mostrar, aoLargar, parcial, aoChegar, proximaEtapa,
    // volta ao menu: a disputa acabou e vale o que mudou na sala enquanto se corria
    noMenu() { corrida = null; resultado = null; sincronizar(); mostrar(); },
    // quem criou a sala escolheu outra pista no menu
    pistaEscolhida() { if (sala.souDono) { modo = null; aba = 'especial'; sala.mudarEscolha(jogo.pista()); } },
    iniciar() {
      sincronizar(false);
      mostrar();
      sala.ligar();
      addEventListener('online', () => sala.ligar());
      // no iPhone a ligação morre com o app em segundo plano
      document.addEventListener('visibilitychange', () => { if (document.hidden) sala.desligar(); else sala.ligar(); });
      if (new URLSearchParams(location.search).get('sala') && !sala.cod) jogo.convidado = true;
    },
    get convidado() { return !!jogo.convidado; },
  };
}
