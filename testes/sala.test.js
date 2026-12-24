// Sala com amigos: tabelas, pontos, códigos de pista e a fila de envio, sem internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARROS } from '../js/dados.js';
import {
  Sala, codigoPista, lerPista, nomePista, fmtMs, tabela, classificacao, categorias, aplicarMudanca, chaveEtapa, limparCodigo, ESPECIAIS, SORTEADAS,
} from '../js/sala.js';

const TODOS = Object.keys(CARROS);
const r = (t, em = 1) => ({ t, p: 0, s: '', em });

test('código da pista vai e volta', () => {
  for (const id of Object.keys(ESPECIAIS)) for (const inv of [0, 1]) {
    const aj = { regiao: 'grecia', estrada: id, invertido: inv, semente: 7 };
    assert.deepEqual(lerPista(codigoPista(aj)), { regiao: 'grecia', estrada: id, invertido: inv });
  }
  for (const id of Object.keys(SORTEADAS)) {
    const p = lerPista(`${id}_42`);
    assert.equal(codigoPista(p), `${id}_42`);
  }
  for (const ruim of ['', 'marte', 'whaanga_12', 'misto', 'misto_0', 'misto_-1', 'constructor', 'toString_1']) assert.equal(lerPista(ruim), null, ruim);
  assert.equal(nomePista('motu_inv'), 'Motu (invertida)');
});

test('tempo na tela: milésimos e virada de minuto', () => {
  assert.equal(fmtMs(83456), '1:23.456');
  assert.equal(fmtMs(59960, 1), '0:59.9');
  assert.equal(fmtMs(60000), '1:00.000');
});

test('tabela: melhor tempo da pessoa, categoria, empate e abandono', () => {
  const d = { jogadores: { a: 'Ana', b: 'Beto', c: 'Caio', d: 'Duda' },
    tempos: { x: { impreza_s3: { a: r(70000), b: r(65000) }, audi_s1_e2: { a: r(60000), c: r(65000, 2) } } },
    largadas: { x: { impreza_s3: { a: 1, d: 1 } } } };
  const g = tabela(d, 'x', TODOS);
  assert.deepEqual(g.map((l) => [l.nome, l.pos, l.t]), [['Ana', 1, 60000], ['Beto', 2, 65000], ['Caio', 2, 65000], ['Duda', null, null]]);
  assert.equal(g[1].dif, 5000);
  assert.deepEqual(tabela(d, 'x', ['impreza_s3']).map((l) => l.nome), ['Beto', 'Ana', 'Duda']);
  assert.deepEqual(categorias('grupo', CARROS).map((c) => [c.id, c.carros.length]), [['geral', 3], ['Grupo A', 2], ['Grupo B', 1]]);
});

test('campeonato: pontos do WRC, bônus na última e categoria à parte', () => {
  const camp = { id: 'ABCD', etapas: 'motu,bidno', cat: 'carro', tent: 0, bonus: 1 };
  const d = { camp, jogadores: { a: 'Ana', b: 'Beto' }, tempos: {
    [chaveEtapa(camp, 0)]: { impreza_s3: { a: r(60000) }, audi_s1_e2: { b: r(50000) } },
    [chaveEtapa(camp, 1)]: { impreza_s3: { a: r(60000) }, audi_s1_e2: { b: r(70000) } } } };
  const g = classificacao(d, TODOS);
  assert.deepEqual(g.map((l) => [l.nome, l.pontos]), [['Ana', 17 + 25 + 5], ['Beto', 25 + 17 + 4]]);
  assert.deepEqual(classificacao(d, ['impreza_s3']).map((l) => [l.nome, l.pontos]), [['Ana', 55]]);
});

test('mudanças do banco entram no espelho sem mexer no resto', () => {
  let d = aplicarMudanca(null, '/', { dono: 'a', jogadores: { a: 'Ana' } });
  d = aplicarMudanca(d, '/jogadores/b', 'Beto');
  d = aplicarMudanca(d, '/', { escolha: 'motu' }, true);
  assert.deepEqual(d, { dono: 'a', jogadores: { a: 'Ana', b: 'Beto' }, escolha: 'motu' });
  assert.deepEqual(aplicarMudanca(d, '/jogadores/a', null).jogadores, { b: 'Beto' });
  assert.equal(limparCodigo(' k7-rp9 '), 'K7RP');
});

test('sem internet o tempo fica guardado e sai depois; tempo pior não é enviado', async () => {
  const guarda = {}, memoria = { getItem: (k) => guarda[k] ?? null, setItem: (k, v) => { guarda[k] = v; } };
  let online = true; const recebidos = [];
  const rede = async (url, op) => {
    if (!online) throw new TypeError('offline');
    const ok = (v) => ({ ok: true, status: 200, json: async () => v });
    if (url.includes('conta')) return ok({ idToken: 't', refreshToken: 'r', localId: 'eu', id_token: 't', refresh_token: 'r', user_id: 'eu', expires_in: '3600', expiresIn: '3600' });
    if (op.method === 'GET') return ok(url.includes('/dono') ? null : {});
    recebidos.push([op.method, new URL(url).pathname]);
    return ok(JSON.parse(op.body));
  };
  class Fonte { addEventListener() {} close() {} }
  const op = { config: { apiKey: 'k', databaseURL: 'https://banco' }, memoria, rede, Fonte, contas: { entrar: 'https://conta', renovar: 'https://conta' } };
  const s = new Sala(op);
  s.definirNome('Ana');
  await s.criar('motu');
  online = false;
  assert.equal(s.registrarTempo('v1-motu', 'impreza_s3', { t: 60000, p: 0, s: '' }), true);
  assert.equal(s.registrarTempo('v1-motu', 'impreza_s3', { t: 61000, p: 0, s: '' }), false);
  await new Promise((f) => setTimeout(f, 5));
  s.desligar();
  // o jogo foi fechado e aberto de novo
  const s2 = new Sala(op);
  assert.equal(tabela(s2.dados, 'v1-motu', TODOS)[0].pendente, true);
  online = true; recebidos.length = 0;
  await s2.enviar();
  assert.deepEqual(recebidos, [['PUT', `/salas/${s2.cod}/tempos/v1-motu/impreza_s3/eu.json`]]);
  assert.equal(s2.salvo.fila.length, 0);
});
