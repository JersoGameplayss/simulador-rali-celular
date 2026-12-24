// Sala com amigos: nomes, tempos e campeonato guardados no Firebase Realtime Database,
// pela API REST (sem biblioteca). Aqui não há nada de tela: ela fica em js/amigos.js.
//
// salas/<código>/
//   dono                                 quem criou
//   escolha                              especial da vez ('whaanga', 'motu_inv', 'misto_12')
//   camp { id, etapas, cat, tent, bonus } campeonato em andamento
//   jogadores/<uid>                      nome
//   largadas/<chave>/<carro>/<uid>       hora da largada (só com tentativa única)
//   tempos/<chave>/<carro>/<uid>         { t: ms, p: voltas à estrada, s: parciais, em: hora }
//
// As regras do banco estão em ferramentas/regras_sala.json.

// Mudou a física ou o traçado de um estágio? Some 1: os tempos antigos deixam de valer.
export const VERSAO_TEMPOS = 1;
export const PENA_VOLTA = 10;            // segundos por volta à estrada
export const PONTOS = [25, 17, 15, 12, 10, 8, 6, 4, 2, 1];
export const BONUS = [5, 4, 3, 2, 1];
export const MAX_ETAPAS = 8;

// ---------- nomes dos estágios ----------
export const ESPECIAIS = {
  whaanga: 'Whaanga Coast', motu: 'Motu', pikes: 'Pikes Peak 1987', ouninpohja: 'Ouninpohja', condor: 'El Cóndor–Copina',
  loutraki: 'Loutraki', elatia: 'Elatia–Zeli', cwmbiga: 'Cwmbiga–Afon Biga', bidno: 'Afon Bidno–Severn',
};
export const SORTEADAS = {
  treino3: 'Só curvas 3', treino4: 'Só curvas 4', treino34: 'Alternando 3 e 4', grecia: 'Serra sorteada', misto: 'Asfalto e terra',
};
export function codigoPista(aj) {
  if (aj.regiao !== 'grecia') return `${aj.regiao}_${aj.semente}`;
  if (aj.estrada === 'gerado') return `grecia_${aj.semente}`;
  return aj.estrada + (aj.invertido ? '_inv' : '');
}
// devolve os ajustes que escolhem o estágio, ou null se o código não existe nesta versão
export function lerPista(cod) {
  const [id, resto] = String(cod).split('_');
  if (Object.hasOwn(ESPECIAIS, id) && (resto === undefined || resto === 'inv')) return { regiao: 'grecia', estrada: id, invertido: resto ? 1 : 0 };
  if (Object.hasOwn(SORTEADAS, id) && /^[1-9]\d{0,4}$/.test(resto || '')) {
    return id === 'grecia' ? { regiao: 'grecia', estrada: 'gerado', semente: +resto } : { regiao: id, semente: +resto };
  }
  return null;
}
export function nomePista(cod) {
  if (!lerPista(cod)) return 'Especial desconhecida';
  const [id, resto] = cod.split('_');
  return ESPECIAIS[id] ? ESPECIAIS[id] + (resto ? ' (invertida)' : '') : `${SORTEADAS[id]} nº ${resto}`;
}
// 83456 -> '1:23.456'; com uma casa só (cronômetro), corta em vez de arredondar
export function fmtMs(ms, casas = 3) {
  ms = Math.round(ms);
  const m = Math.floor(ms / 60000), r = String(ms % 60000).padStart(5, '0');
  return `${m}:${r.slice(0, 2)}.${r.slice(2, 2 + casas)}`;
}
export const chaveLivre = (cod) => `v${VERSAO_TEMPOS}-${cod}`;
export const chaveEtapa = (camp, i) => `v${VERSAO_TEMPOS}-${camp.id}-${i}`;
export const etapasDe = (camp) => (camp?.etapas ? camp.etapas.split(',').filter(lerPista).slice(0, MAX_ETAPAS) : []);

// ---------- tabelas ----------
// categorias: { id, nome, carros } com os carros que contam em cada uma
export function categorias(cat, carros) {
  const lista = [{ id: 'geral', nome: 'Geral', carros: Object.keys(carros) }];
  if (cat === 'carro') for (const [id, c] of Object.entries(carros)) lista.push({ id, nome: c.curto, carros: [id] });
  if (cat === 'grupo') {
    for (const g of [...new Set(Object.values(carros).map((c) => c.grupo))].sort()) {
      lista.push({ id: g, nome: g, carros: Object.keys(carros).filter((id) => carros[id].grupo === g) });
    }
  }
  return lista;
}
// Uma linha por pessoa, com o melhor tempo dela nos carros da categoria. Quem largou na
// tentativa única e não chegou entra no fim, sem tempo.
export function tabela(dados, chave, carros) {
  const melhor = new Map();
  for (const carro of carros) {
    for (const [uid, r] of Object.entries(dados?.tempos?.[chave]?.[carro] || {})) {
      if (!r || typeof r.t !== 'number') continue;
      const a = melhor.get(uid);
      if (!a || r.t < a.t) melhor.set(uid, { uid, carro, t: r.t, p: r.p || 0, s: r.s || '', em: r.em || 0, pendente: !!r.pendente });
    }
  }
  const linhas = [...melhor.values()].sort((a, b) => a.t - b.t || a.em - b.em);
  linhas.forEach((l, i) => {
    // tempos iguais dividem a posição
    l.pos = i && linhas[i - 1].t === l.t ? linhas[i - 1].pos : i + 1;
    l.dif = l.t - linhas[0].t;
  });
  for (const carro of carros) {
    for (const uid of Object.keys(dados?.largadas?.[chave]?.[carro] || {})) {
      if (!melhor.has(uid)) { melhor.set(uid, 1); linhas.push({ uid, carro, t: null, pos: null, dif: null }); }
    }
  }
  for (const l of linhas) l.nome = dados?.jogadores?.[l.uid] || 'Sem nome';
  return linhas;
}
export function pontosDe(pos, comBonus) {
  return pos ? (PONTOS[pos - 1] || 0) + (comBonus ? BONUS[pos - 1] || 0 : 0) : 0;
}
// Classificação do campeonato: pontos, depois vitórias, depois a menor soma de tempos
// de quem fez o mesmo número de etapas.
export function classificacao(dados, carros) {
  const camp = dados?.camp, etapas = etapasDe(camp), soma = new Map();
  etapas.forEach((_, i) => {
    for (const l of tabela(dados, chaveEtapa(camp, i), carros)) {
      if (!soma.has(l.uid)) soma.set(l.uid, { uid: l.uid, nome: l.nome, pontos: 0, vitorias: 0, feitas: 0, t: 0 });
      const s = soma.get(l.uid);
      if (!l.pos) continue;
      s.pontos += pontosDe(l.pos, camp.bonus && etapas.length > 1 && i === etapas.length - 1);
      s.vitorias += l.pos === 1 ? 1 : 0; s.feitas++; s.t += l.t;
    }
  });
  const ordem = (a, b) => b.pontos - a.pontos || b.vitorias - a.vitorias || b.feitas - a.feitas || a.t - b.t;
  const linhas = [...soma.values()].sort(ordem);
  linhas.forEach((l, i) => { l.pos = i && ordem(linhas[i - 1], l) === 0 ? linhas[i - 1].pos : i + 1; });
  return linhas;
}

// Junta no espelho local uma mudança que o banco mandou (evento put ou patch)
export function aplicarMudanca(dados, caminho, valor, juntar) {
  const partes = caminho.split('/').filter(Boolean);
  if (juntar) {
    for (const [k, v] of Object.entries(valor || {})) dados = aplicarMudanca(dados, `${caminho}/${k}`, v, false);
    return dados;
  }
  if (!partes.length) return valor;
  const raiz = { ...(dados || {}) };
  let no = raiz;
  for (const p of partes.slice(0, -1)) { no[p] = { ...(no[p] || {}) }; no = no[p]; }
  const fim = partes.at(-1);
  if (valor === null || valor === undefined) delete no[fim]; else no[fim] = valor;
  return raiz;
}

// ---------- a sala ----------
const CHAVE = 'rali-sala';
const LETRAS = 'ACDEFGHJKLMNPQRTUVWXY34679';     // sem as que se confundem (0 O, 1 I, 2 Z, 5 S, 8 B)
const sorteia = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => LETRAS[v % LETRAS.length]).join('');
export const limparCodigo = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
export const limparNome = (t) => String(t).replace(/\s+/g, ' ').trim().slice(0, 16).trim();
export class ErroSala extends Error {}
const HORA = { '.sv': 'timestamp' };

export class Sala {
  constructor({ config, aoMudar = () => {}, memoria = globalThis.localStorage, rede = (...a) => fetch(...a), Fonte = globalThis.EventSource, contas = {} }) {
    this.config = config; this.aoMudar = aoMudar; this.memoria = memoria; this.rede = rede; this.Fonte = Fonte;
    this.urlEntrar = contas.entrar || 'https://identitytoolkit.googleapis.com/v1/accounts:signUp';
    this.urlRenovar = contas.renovar || 'https://securetoken.googleapis.com/v1/token';
    // o que fica no aparelho: conta anônima, nome, sala, tempos ainda não enviados
    this.salvo = { nome: '', uid: '', renovar: '', cod: '', dados: null, fila: [] };
    try { Object.assign(this.salvo, JSON.parse(memoria.getItem(CHAVE) || '{}')); } catch { /* nada guardado */ }
    this.dados = this.salvo.cod ? this.salvo.dados : null;
    this.ligada = false; this.fonte = null; this.token = ''; this.vence = 0; this.falhas = 0; this.aviso = '';
  }

  get configurada() { return !!(this.config.apiKey && this.config.databaseURL); }
  get cod() { return this.salvo.cod; }
  get uid() { return this.salvo.uid; }
  get souDono() { return !!this.cod && this.dados?.dono === this.uid; }
  guardar() {
    this.salvo.dados = this.cod ? this.dados : null;
    try { this.memoria.setItem(CHAVE, JSON.stringify(this.salvo)); } catch { /* sem armazenamento */ }
  }
  mudou() { this.guardar(); this.aoMudar(); }

  // ---------- conta anônima ----------
  async _token(novo = false) {
    if (!novo && this.token && Date.now() < this.vence) return this.token;
    // pedidos ao mesmo tempo esperam a mesma resposta, para não criar duas contas
    this._pedindo ||= this._pedirToken().finally(() => { this._pedindo = null; });
    return this._pedindo;
  }
  async _pedirToken() {
    const chave = `?key=${encodeURIComponent(this.config.apiKey)}`;
    let r, d;
    if (this.salvo.renovar) {
      r = await this._rede(this.urlRenovar + chave, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(this.salvo.renovar)}` });
      if (r.ok) { d = await r.json(); d = { id: d.id_token, renovar: d.refresh_token, uid: d.user_id, dura: d.expires_in }; }
      else if (r.status !== 400) throw new ErroSala('O banco de tempos não respondeu. Tente de novo daqui a pouco.');
    }
    if (!d) {   // primeira vez, ou a conta antiga foi apagada
      r = await this._rede(this.urlEntrar + chave, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
      if (!r.ok) throw new ErroSala('O banco de tempos recusou a entrada.');
      d = await r.json(); d = { id: d.idToken, renovar: d.refreshToken, uid: d.localId, dura: d.expiresIn };
    }
    this.token = d.id; this.vence = Date.now() + (Number(d.dura) - 120) * 1000;
    this.salvo.renovar = d.renovar; this.salvo.uid = d.uid; this.guardar();
    return this.token;
  }
  async _rede(url, op) {
    try { return await this.rede(url, { ...op, signal: AbortSignal.timeout(12000) }); }
    catch { throw Object.assign(new ErroSala('Sem conexão com a internet.'), { semRede: true }); }
  }
  _url(caminho, token) {
    const [base, busca] = this.config.databaseURL.replace(/\/$/, '').split('?');
    return `${base}/salas/${caminho}.json?${busca ? busca + '&' : ''}auth=${token}`;
  }
  async _banco(metodo, caminho, corpo) {
    for (let vez = 0; ; vez++) {
      const token = await this._token(vez > 0);
      const r = await this._rede(this._url(caminho, token), { method: metodo, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) });
      if (r.ok) return r.json();
      if (r.status === 401 && vez === 0) continue;      // credencial vencida (ou regra): tenta uma vez com outra
      throw Object.assign(new ErroSala('O banco de tempos recusou o pedido.'), { recusado: r.status === 401 || r.status === 403 || r.status === 400 });
    }
  }

  // ---------- entrar e sair ----------
  definirNome(nome) { this.salvo.nome = limparNome(nome); this.guardar(); return this.salvo.nome; }
  _exigir() {
    if (!this.configurada) throw new ErroSala('O banco de tempos ainda não foi ligado ao jogo.');
    if (!this.salvo.nome) throw new ErroSala('Escreva o seu nome.');
  }
  async criar(escolha) {
    this._exigir();
    await this._token();
    for (let vez = 0; vez < 5; vez++) {
      const cod = sorteia(4);
      if (await this._banco('GET', `${cod}/dono`) !== null) continue;     // código em uso
      const novo = { dono: this.uid, escolha };
      await this._banco('PATCH', cod, novo);
      return this._abrir(cod, novo);
    }
    throw new ErroSala('Não consegui criar a sala. Tente de novo.');
  }
  async entrar(texto) {
    this._exigir();
    const cod = limparCodigo(texto);
    if (cod.length !== 4) throw new ErroSala('O código tem 4 letras ou números.');
    const dados = await this._banco('GET', cod);
    if (!dados?.dono) throw new ErroSala(`Não achei a sala ${cod}. Confira o código.`);
    return this._abrir(cod, dados);
  }
  async _abrir(cod, dados) {
    await this._banco('PUT', `${cod}/jogadores/${this.uid}`, this.salvo.nome);
    this.salvo.cod = cod;
    this.dados = this._comPendentes(aplicarMudanca(dados, `jogadores/${this.uid}`, this.salvo.nome));
    this.mudou();
    this.ligar();
  }
  sair() {
    this.desligar();
    this.salvo.cod = ''; this.dados = null; this.aviso = '';
    this.mudou();
  }

  // ---------- ouvir a sala ----------
  ligar() {
    this.desligar();
    if (this.cod && this.configurada) this._ouvir(this._sessao);
  }
  desligar() {
    this._sessao = {};                       // respostas da ligação antiga são ignoradas
    clearTimeout(this._timer);
    this.fonte?.close(); this.fonte = null; this.ligada = false;
  }
  async _ouvir(sessao) {
    const tentarDepois = (renovar) => {
      if (sessao !== this._sessao) return;
      this.fonte?.close(); this.fonte = null;
      if (renovar) this.vence = 0;
      if (this.ligada) { this.ligada = false; this.aoMudar(); }
      clearTimeout(this._timer);
      this._timer = setTimeout(() => this._ouvir(sessao), Math.min(30000, 1000 * 2 ** this.falhas++));
    };
    let token;
    try { token = await this._token(); } catch { tentarDepois(false); return; }
    if (sessao !== this._sessao) return;
    const f = this.fonte = new this.Fonte(this._url(this.cod, token));
    const receber = (juntar) => (e) => {
      if (sessao !== this._sessao) return;
      const m = JSON.parse(e.data);
      this.dados = this._comPendentes(aplicarMudanca(this.dados, m.path, m.data, juntar));
      const chegou = !this.ligada;
      this.ligada = true; this.falhas = 0;
      this.mudou();
      if (chegou) this.enviar();
    };
    f.addEventListener('put', receber(false));
    f.addEventListener('patch', receber(true));
    f.addEventListener('cancel', () => tentarDepois(true));
    f.addEventListener('auth_revoked', () => { this.falhas = 0; tentarDepois(true); });
    f.addEventListener('error', () => tentarDepois(this.falhas > 0));
  }

  // ---------- escrever ----------
  // Tudo entra numa fila guardada no aparelho e sai quando houver internet.
  _por(caminho, corpo) {
    this.salvo.fila = this.salvo.fila.filter((x) => x.cod !== this.cod || x.caminho !== caminho);
    this.salvo.fila.push({ cod: this.cod, caminho, corpo });
    this.dados = this._comPendentes(this.dados);
    this.mudou();
    return this.enviar();
  }
  // o espelho local já mostra o que ainda não saiu
  _comPendentes(dados) {
    for (const x of this.salvo.fila) {
      if (x.cod !== this.cod) continue;
      const tempo = x.caminho.startsWith('tempos/');
      if (tempo) {
        const [, chave, carro, uid] = x.caminho.split('/'), a = dados?.tempos?.[chave]?.[carro]?.[uid];
        if (a && a.t < x.corpo.t) continue;
      }
      dados = aplicarMudanca(dados, x.caminho, tempo ? { ...x.corpo, em: Date.now(), pendente: true } : x.corpo?.['.sv'] ? Date.now() : x.corpo);
    }
    return dados;
  }
  async enviar() {
    if (this._enviando || !this.cod || !this.configurada) return;
    this._enviando = true;
    try {
      while (this.salvo.fila.length) {
        const x = this.salvo.fila[0];
        const tirar = () => { this.salvo.fila = this.salvo.fila.filter((y) => y !== x); this.guardar(); };
        try {
          const v = await this._banco('PUT', `${x.cod}/${x.caminho}`, x.corpo);
          tirar();
          if (x.cod === this.cod) { this.dados = this._comPendentes(aplicarMudanca(this.dados, x.caminho, v)); this.mudou(); }
        } catch (e) {
          if (!e.recusado) break;             // sem internet: fica para a próxima
          tirar();
          // recusado: ou já havia um tempo melhor (de outra aba), ou as regras não deixam
          let atual;
          try { atual = await this._banco('GET', `${x.cod}/${x.caminho}`); } catch { break; }
          if (x.cod !== this.cod) continue;
          this.dados = this._comPendentes(aplicarMudanca(this.dados, x.caminho, atual));
          if (atual === null) this.aviso = 'O banco recusou um envio seu.';
          this.mudou();
        }
      }
    } finally { this._enviando = false; }
  }
  mudarEscolha(cod) { if (this.souDono && this.dados?.escolha !== cod) return this._por('escolha', cod); }
  mudarCampeonato(c) {
    if (!this.souDono) return;
    return this._por('camp', c && { id: sorteia(4), etapas: c.etapas.join(','), cat: c.cat, tent: c.tent ? 1 : 0, bonus: c.bonus ? 1 : 0 });
  }
  registrarLargada(chave, carro) { return this._por(`largadas/${chave}/${carro}/${this.uid}`, HORA); }
  // só o que melhora o tempo da pessoa com aquele carro é enviado; devolve se melhorou
  registrarTempo(chave, carro, { t, p, s }) {
    const a = this.dados?.tempos?.[chave]?.[carro]?.[this.uid];
    if (a && a.t <= t) return false;
    this._por(`tempos/${chave}/${carro}/${this.uid}`, { t, p: Math.min(999, p), s, em: HORA });
    return true;
  }
  // com tentativa única: já largou nesta etapa? Só com a geral, qualquer carro conta.
  jaLargou(chave, carro) {
    const l = this.dados?.largadas?.[chave] || {};
    return (this.dados?.camp?.cat === 'geral' ? Object.keys(l) : [carro]).some((c) => l[c]?.[this.uid]);
  }
}
