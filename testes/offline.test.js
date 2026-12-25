// A lista da cópia para jogar sem internet (offline.json) tem de estar em dia e completa: se um arquivo mudar e a lista não,
// quem já baixou o jogo não recebe a mudança. Se falhar: node ferramentas/offline.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { montarLista } from '../ferramentas/offline.mjs';
import { oQueFalta } from '../js/offline.js';

const RAIZ = new URL('../', import.meta.url);
const texto = (n) => readFileSync(new URL(n, RAIZ), 'utf8');
const lista = JSON.parse(texto('offline.json'));

// fora do repositório (a cópia na pasta do projeto) as figuras ganham uma marca de origem e o resumo muda
test('offline.json em dia (senão: node ferramentas/offline.mjs)', { skip: !existsSync(new URL('.git', RAIZ)) }, () => {
  assert.deepEqual(lista, montarLista());
});

test('nada do jogo vem de outro site, e tudo o que o código pede pelo nome está na lista', () => {
  const codigo = ['index.html', 'estilo.css', ...readdirSync(new URL('js/', RAIZ)).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f)];
  for (const n of codigo) {
    const t = texto(n);
    assert.doesNotMatch(t, /(?:src|href)="https?:|url\(['"]?https?:|from ['"]https?:|(?:fetch|import|load)\(['"`]https?:|"three": "https?:/, `${n} busca algo em outro site`);
    for (const [, a] of t.matchAll(/['"`(]((?:dados|imagens|fontes|icones)\/[\w./-]+\.\w+)['"`)]/g)) assert.ok(lista.arquivos[a], `${n} pede ${a}, que não está em offline.json`);
  }
});

test('a versão nova só baixa o conteúdo que mudou, uma vez', () => {
  const L = { arquivos: { a: ['1', 10], b: ['2', 20], c: ['2', 20], d: ['3', 5] } };
  assert.deepEqual(oQueFalta(L, new Set(['1'])).map((x) => x.resumo), ['2', '3']);
});
