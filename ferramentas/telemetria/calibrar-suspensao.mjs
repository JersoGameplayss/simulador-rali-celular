// Calibra a suspensão do simulador contra o ACR pelo mesmo analisador.
// Uso: node calibrar-suspensao.mjs relatorio_acr.txt [--voltas 6] [--plana] [--aplicar]
//
// O relatório do ACR (rali-analisar.ps1) traz, em "-- Para o simulador", os valores no formato dos
// arquivos do carro. O método tem vieses próprios (o amortecedor lento, por exemplo, sai uns 15 a 20%
// baixo), então copiar os números direto daria um carro diferente do ACR. Aqui o simulador grava
// sessões sintéticas com valores candidatos (gerar-sintetico.mjs com RALI_AJUSTE), o mesmo analisador
// mede essas sessões e cada valor é corrigido pela diferença até as duas medições baterem: os vieses
// do método se cancelam. Cada volta dá uma estimativa corrigida de cada valor; como a medição varia uns
// 10% de uma sessão para outra (amortecedor lento, joelho) e bem mais no batente, o resultado é a
// mediana das estimativas a partir da segunda volta. --aplicar grava os valores nos arquivos do carro
// (só os números, mantendo o resto do texto). Precisa de node e pwsh (PowerShell 7).
// Leva uns 35 s por volta.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const pastaCarro = path.resolve(aqui, '../../dados/carros/impreza_s3');
const args = process.argv.slice(2);
const iv = args.indexOf('--voltas');
const relAcr = args.find((a, i) => !a.startsWith('--') && (iv < 0 || i !== iv + 1));
if (!relAcr) {
  console.error('Uso: node calibrar-suspensao.mjs relatorio_acr.txt [--voltas 6] [--plana] [--aplicar]');
  process.exit(1);
}
const voltas = Math.max(1, parseInt(iv >= 0 ? args[iv + 1] : '6', 10) || 6);
const modo = args.includes('--plana') ? [] : ['ondulada'];
const aplicar = args.includes('--aplicar');

// [arquivo, campo, tipo, escala do erro (só 'soma'), arredondamento final]
// mult: corrige pela razão; soma: pela diferença; fixo: vem direto da página estática do jogo.
const EIXOS = ['suspensao_dianteira', 'suspensao_traseira'];
const CHAVES = [];
for (const a of EIXOS) {
  CHAVES.push(
    [a, 'curso_m', 'fixo', 0, 0.001],
    [a, 'mola_n_m', 'mult', 0, 100],
    [a, 'barra_n_m', 'mult', 0, 100],
    [a, 'centro_rolagem_m', 'soma', 0.03, 0.005],
    [a, 'batente_inicio_antes_do_fim_m', 'soma', 0.01, 0.001],
    [a, 'batente_rigidez_n_m2', 'mult', 0, 'sig2'],
    [a, 'amortecedor.compressao_lenta', 'mult', 0, 10],
    [a, 'amortecedor.compressao_rapida', 'mult', 0, 10],
    [a, 'amortecedor.retorno_lento', 'mult', 0, 10],
    [a, 'amortecedor.retorno_rapido', 'mult', 0, 10],
    [a, 'amortecedor.joelho_m_s', 'soma', 0.03, 0.005],
  );
}
CHAVES.push(
  ['rodas', 'massa_nao_suspensa_kg', 'mult', 0, 0.5],
  ['rodas', 'rigidez_vertical_n_m', 'mult', 0, 1000],
  ['carro', 'cg_altura_m', 'soma', 0.02, 0.005],
);
const RODAS = ['FL', 'FR', 'RL', 'RR'];

const pegar = (o, campo) => campo.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const por = (o, campo, v) => {
  const ks = campo.split('.');
  let a = o;
  for (const k of ks.slice(0, -1)) a = a[k] ??= {};
  a[ks.at(-1)] = v;
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const nome = (a, campo) => `${a.replace('suspensao_', '')} ${campo.replace('amortecedor.', '')}`;

function lerRelatorio(texto) {
  const r = { suspensao_dianteira: {}, suspensao_traseira: {}, rodas: {}, carro: {}, parado: {}, cgCanal: undefined, massa: undefined, frente: undefined };
  const i = texto.indexOf('-- Para o simulador');
  if (i < 0) throw new Error('o relatório não tem a parte "-- Para o simulador" (a suspensão não foi analisada)');
  for (const l of texto.slice(i).split(/\r?\n/).slice(1)) {
    if (!l.trim() || l.startsWith('==')) break;
    const m = l.match(/^\s*(dianteira|traseira): (.*)$/);
    if (m) {
      r[m[1] === 'dianteira' ? 'suspensao_dianteira' : 'suspensao_traseira'] = JSON.parse('{' + m[2].replace(/:\s*-(?=\s*[,}])/g, ': null') + '}');
    } else if (/rodas\.json|carro\.json/.test(l)) {
      for (const [, k, v] of l.matchAll(/"(\w+)":\s*(-?[\d.]+)/g)) (k === 'cg_altura_m' ? r.carro : r.rodas)[k] = Number(v);
    }
  }
  for (const [, roda, mm] of texto.matchAll(/^\s*(FL|FR|RL|RR): curso maximo do jogo .*?; parado (-?\d+) mm/gm)) r.parado[roda] = Number(mm);
  const cg = texto.match(/cgHeight[^\n]*?parado\D*?(\d+\.\d+)/);
  if (cg) r.cgCanal = Number(cg[1]);
  const mf = texto.match(/massa \(kg\) e frente \(%\): (\d+(?:\.\d+)?) e (\d+(?:\.\d+)?)/);
  if (mf) [r.massa, r.frente] = [Number(mf[1]), Number(mf[2]) / 100];
  return r;
}

function arredondar(v, passo) {
  if (passo === 'sig2') {
    if (!v) return v;
    const e = Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - 1);
    return Math.round(v / e) * e;
  }
  const casas = Math.max(0, -Math.floor(Math.log10(passo) + 1e-9));
  return Number((Math.round(v / passo) * passo).toFixed(casas));
}

function erroDe(tipo, escala, alvo, med) {
  if (alvo === undefined || med === undefined) return undefined;
  if (tipo === 'mult') return alvo > 0 ? med / alvo - 1 : undefined;
  if (tipo === 'soma') return (med - alvo) / escala;
  return undefined;
}

const alvo = lerRelatorio(fs.readFileSync(relAcr, 'utf8'));
const atual = {};
for (const a of [...EIXOS, 'rodas', 'carro']) atual[a] = JSON.parse(fs.readFileSync(path.join(pastaCarro, a + '.json'), 'utf8'));

if (alvo.massa && Math.abs(alvo.massa / atual.carro.massa_kg - 1) > 0.03) {
  console.log(`AVISO: massa do ACR ${alvo.massa} kg, do simulador ${atual.carro.massa_kg} kg. Acerte a massa antes: ela muda as cargas e a comparação.`);
}
if (alvo.frente && Math.abs(alvo.frente - atual.carro.distribuicao_frente) > 0.015) {
  console.log(`AVISO: peso na frente do ACR ${(100 * alvo.frente).toFixed(1)}%, do simulador ${(100 * atual.carro.distribuicao_frente).toFixed(1)}%.`);
}

// Primeira tentativa: o próprio número do ACR (sem ele, o valor atual do arquivo).
const P = {};
for (const [a, campo, tipo] of CHAVES) {
  const t = num(pegar(alvo[a], campo));
  P[a + '.' + campo] = t === undefined ? pegar(atual[a], campo) : tipo === 'mult' && t <= 0 ? 0 : t;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'calib-susp-'));
const estimativas = Object.fromEntries(Object.keys(P).map((c) => [c, []]));
const mediana = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]); };
let ultima = null;
for (let k = 1; k <= voltas; k++) {
  const aj = {};
  for (const [a, campo] of CHAVES) por(aj[a] ??= {}, campo, P[a + '.' + campo]);
  const arqAj = path.join(tmp, 'ajuste.json'), bin = path.join(tmp, 'sessao.bin.gz'), rel = path.join(tmp, `relatorio_${k}.txt`);
  fs.writeFileSync(arqAj, JSON.stringify(aj));
  execFileSync(process.execPath, [path.join(aqui, 'gerar-sintetico.mjs'), bin, ...modo], { env: { ...process.env, RALI_AJUSTE: arqAj }, stdio: ['ignore', 'ignore', 'inherit'] });
  execFileSync('pwsh', ['-NoProfile', '-File', path.join(aqui, 'rali-analisar.ps1'), '-Arquivos', bin, '-Saida', rel], { stdio: ['ignore', 'ignore', 'inherit'] });
  const med = lerRelatorio(fs.readFileSync(rel, 'utf8'));
  let soma = 0, n = 0;
  const linhas = [];
  const usado = { ...P };
  for (const [a, campo, tipo, escala] of CHAVES) {
    const chave = a + '.' + campo, t = num(pegar(alvo[a], campo)), m = num(pegar(med[a], campo));
    const e = erroDe(tipo, escala, t, m);
    if (e !== undefined) { soma += e * e; n++; }
    linhas.push(`  ${nome(a, campo).padEnd(38)} ACR ${t === undefined ? '-' : +t.toPrecision(5)}  jogo ${m === undefined ? '-' : +m.toPrecision(5)}`
      + `${e === undefined ? '' : tipo === 'mult' ? ` (${(100 * e).toFixed(1)}%)` : ` (${(e * escala * 1000).toFixed(0)} mm)`}  valor usado ${+P[chave].toPrecision(5)}`);
    // correção para a próxima volta
    if (tipo === 'fixo') { if (t !== undefined) P[chave] = t; continue; }
    if (t === undefined || m === undefined) continue;
    if (tipo === 'mult') { if (t > 0 && m > 0) P[chave] *= Math.min(1.6, Math.max(0.6, t / m)); else if (t <= 0) P[chave] = 0; }
    else P[chave] += t - m;
    if (k > 1 || voltas < 3) estimativas[chave].push(P[chave]);
  }
  const rms = n ? Math.sqrt(soma / n) : Infinity;
  console.log(`\nvolta ${k}: erro médio ${(100 * rms).toFixed(1)}% (${n} valores comparados)`);
  console.log(linhas.join('\n'));
  ultima = { med };
}

console.log(`\nResultado: mediana das estimativas corrigidas${voltas < 3 ? '' : ' a partir da volta 2'}`);
const final = {};
for (const [a, campo, , , passo] of CHAVES) {
  const c = a + '.' + campo, l = estimativas[c];
  por(final[a] ??= {}, campo, arredondar(l.length ? mediana(l) : P[c], passo));
}
for (const a of [...EIXOS, 'rodas', 'carro']) console.log(`  ${a}.json: ${JSON.stringify(final[a])}`);

const difParado = RODAS.filter((r) => alvo.parado[r] !== undefined && ultima.med.parado[r] !== undefined)
  .map((r) => `${r} ${alvo.parado[r]}/${ultima.med.parado[r]}`);
if (difParado.length) {
  console.log(`  curso parado ACR/jogo (mm): ${difParado.join(', ')}`);
  const d = RODAS.map((r) => (alvo.parado[r] ?? NaN) - (ultima.med.parado[r] ?? NaN)).filter(Number.isFinite);
  if (d.some((x) => Math.abs(x) > 10)) console.log('  (diferença de mais de 1 cm parado: o ACR tem pré-carga ou outra altura; o simulador ainda não tem pré-carga)');
}
if (alvo.cgCanal !== undefined) console.log(`  altura do CG pelo canal do ACR, parado: ${alvo.cgCanal} m`);

if (aplicar) {
  for (const a of [...EIXOS, 'rodas', 'carro']) {
    const arq = path.join(pastaCarro, a + '.json');
    let texto = fs.readFileSync(arq, 'utf8');
    for (const [aa, campo] of CHAVES) {
      if (aa !== a) continue;
      const k = campo.split('.').at(-1), v = pegar(final[a], campo);
      const re = new RegExp(`("${k}"\\s*:\\s*)(-?[\\d.eE+]+)`);
      if (v === undefined || !re.test(texto)) continue;
      texto = texto.replace(re, `$1${v}`);
    }
    if (EIXOS.includes(a)) texto = texto.replace(/("provisorio"\s*:\s*)true/, '$1false');
    JSON.parse(texto);
    fs.writeFileSync(arq, texto);
  }
  console.log('Valores gravados nos arquivos do carro.');
}
fs.rmSync(tmp, { recursive: true, force: true });
