// Gera uma gravação sintética no formato RALITEL1 (layout de memória do ACC)
// a partir da física do simulador, para validar o analisador.
// Uso: node gerar-sintetico.mjs saida.bin.gz [ondulada] [especifica] [inverter]
//   ondulada: subidas, descidas, inclinação lateral, ondulações, saltos e trechos de aderência variável
//   especifica: accG como um acelerômetro (com a gravidade), no referencial da carroceria
//   inverter: troca os sinais das convenções, para testar a detecção
import fs from 'node:fs';
import zlib from 'node:zlib';
import { novoCarro, EstradaPlana, ler } from '../../testes/util.js';
import { carregarTudo } from '../../js/dados.js';
import { montarParametros, Carro } from '../../js/fisica/carro.js';

const saida = process.argv[2] || '/tmp/tel/sint.bin.gz';
const opcoes = process.argv.slice(3);
const inverter = opcoes.includes('inverter');
const especifica = opcoes.includes('especifica');
const ondulada = opcoes.includes('ondulada');

// Estrada com relevo: morros (até ~14% de rampa), inclinação lateral (até 5%), ondulações
// de 2 a 4 cm, três lombadas que fazem o carro saltar e aderência que varia ±5% em manchas.
class EstradaOndulada {
  constructor(sup) { this.sup = sup; }
  h(x, z) {
    const T = 2 * Math.PI;
    let y = 12 * Math.sin(T * x / 900) + 4 * Math.sin(T * x / 330 + 0.7) + 2.5 * Math.sin(T * z / 314);
    if (!opcoes.includes('semondas')) y += 0.02 * Math.sin(T * x / 3.1) * Math.sin(T * z / 2.7) + 0.015 * Math.sin(T * (x / 7.3 + z / 5.9));
    for (const xj of [260, 1150, 2300]) y += 0.35 * Math.exp(-(((x - xj) / 6) ** 2));
    return y;
  }
  altura(x, z) { return this.h(x, z); }
  consulta(x, z, dica, out) {
    const e = 0.05;
    const hx = (this.h(x + e, z) - this.h(x - e, z)) / (2 * e), hz = (this.h(x, z + e) - this.h(x, z - e)) / (2 * e);
    const l = Math.hypot(hx, 1, hz);
    out.y = this.h(x, z); out.nx = -hx / l; out.ny = 1 / l; out.nz = -hz / l;
    out.sup = this.sup; out.grip = opcoes.includes('semmanchas') ? 1 : 1 + 0.05 * Math.sin(2 * Math.PI * x / 137) * Math.sin(2 * Math.PI * z / 89);
    out.s = x; out.d = z;
    return out;
  }
  pontoCentral(s, d = 0) { return { x: s, z: d, y: this.h(s, d), tx: 1, tz: 0, i: 0 }; }
}
const novaEstrada = (sup) => (ondulada ? new EstradaOndulada(sup) : new EstradaPlana(sup));
const Qc = {};
const P = 1024, Gb = 2048, S = 2048;
const FREQ = 10_000_000n;
const partes = [];

function header() {
  const b = Buffer.alloc(8 + 8 + 8 + 12);
  b.write('RALITEL1', 0, 'ascii');
  b.writeBigInt64LE(FREQ, 8);
  b.writeBigInt64LE(638700000000000000n + BigInt(Math.round(Number(process.env.INICIO_S || 0) * 1e7)), 16); // horário UTC do início (ticks)
  b.writeInt32LE(P, 24); b.writeInt32LE(Gb, 28); b.writeInt32LE(S, 32);
  partes.push(b);
}
function registro(tipo, t, corpo) {
  const h = Buffer.alloc(9);
  h.writeUInt8(tipo, 0);
  h.writeBigInt64LE(BigInt(Math.round(t * 1e7)), 1);
  partes.push(h, corpo);
}
function wstr(b, off, s, max) {
  for (let i = 0; i < Math.min(s.length, max - 1); i++) b.writeUInt16LE(s.charCodeAt(i), off + 2 * i);
}
// Curso que o ACR publica: o do amortecedor. Na perna McPherson a roda anda mais que ele.
const cursoAmortecedor = (s, x) => (s.perna ? (Math.sqrt(s.perna.w2 + 2 * s.perna.b * x) - s.perna.a) / s.perna.b : x);
function estatico(carro, pista) {
  const b = Buffer.alloc(S);
  wstr(b, 0, '1.9', 15); wstr(b, 30, '0.4', 15);
  b.writeInt32LE(1, 60); b.writeInt32LE(1, 64);
  wstr(b, 68, carro, 33); wstr(b, 134, pista, 33);
  wstr(b, 200, 'Fulano', 33); wstr(b, 266, 'Detal', 33);
  b.writeInt32LE(7500, 412); b.writeFloatLE(60, 416);
  // curso máximo da suspensão e raio do pneu, por roda
  for (let i = 0; i < 4; i++) { const s = params.suspensoes[i >> 1]; b.writeFloatLE(cursoAmortecedor(s, s.curso), 420 + 4 * i); b.writeFloatLE(params.R, 436 + 4 * i); }
  return b;
}
function grafico(pid, status) {
  const b = Buffer.alloc(Gb);
  b.writeInt32LE(pid, 0); b.writeInt32LE(status, 4);
  return b;
}

// RALI_AJUSTE=arquivo.json troca valores dos arquivos do carro só nesta gravação, para comparar
// com o ACR pelo mesmo analisador. Ex.: {"suspensao_dianteira": {"mola_n_m": 40000, "amortecedor":
// {"retorno_lento": 5200}}, "rodas": {"massa_nao_suspensa_kg": 38}, "carro": {"cg_altura_m": 0.5}}
const mesclar = (a, b) => { for (const [k, v] of Object.entries(b)) { if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object') mesclar(a[k], v); else a[k] = v; } return a; };
let carro, params;
if (process.env.RALI_AJUSTE) {
  const d = await carregarTudo(ler);
  mesclar(d.arq, JSON.parse(fs.readFileSync(process.env.RALI_AJUSTE, 'utf8')));
  params = montarParametros(d.arq, d.pneus, d.superficies);
  carro = new Carro(params);
} else ({ carro, params } = await novoCarro());
// partes do pneu que dá para desligar, para conferir o analisador por partes
if (opcoes.includes('semtermico')) params.pneu.termico = null;
if (opcoes.includes('termicoforte') && params.pneu.termico) params.pneu.termico.aEsc *= 3;
if (opcoes.includes('semexpoente')) { params.pneu.ePicoY = 0; params.pneu.ePicoX = 0; }
if (opcoes.includes('semaradolong')) for (const sup of Object.values(params.superficies)) if (sup && typeof sup === 'object') sup.arado_long = 0;
let est = novaEstrada('cascalho');
carro.colocar(est, 0, 0);
header();
let t = 0, pid = 0, gpid = 0, ultimoG = -1;
registro(3, 0, estatico('ks_subaru_impreza_s3', 'gravel_test_stage'));

const sx = inverter ? -1 : 1;
function fisica(c) {
  const b = Buffer.alloc(P);
  const f = (off, v) => b.writeFloatLE(v, off);
  const q = c.q;
  // velocidades e acelerações no corpo (x frente, y cima, z direita)
  const rotInv = (v) => {
    const { x, y, z, w } = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
    const ix = w * v.x + y * v.z - z * v.y, iy = w * v.y + z * v.x - x * v.z;
    const iz = w * v.z + x * v.y - y * v.x, iw = -x * v.x - y * v.y - z * v.z;
    return { x: ix * w + iw * -x + iy * -z - iz * -y, y: iy * w + iw * -y + iz * -x - ix * -z,
      z: iz * w + iw * -z + ix * -y - iy * -x };
  };
  // accG: aceleração do movimento ou, com "especifica", o que um acelerômetro preso à carroceria mede
  const vB = rotInv(c.vel), aB = rotInv(especifica ? { x: c.accW.x, y: c.accW.y + 9.81, z: c.accW.z } : c.accW);
  const spd = Math.hypot(c.vel.x, c.vel.y, c.vel.z);
  b.writeInt32LE(pid, 0);
  f(4, c.entrada.acelerador); f(8, c.entrada.freio); f(12, 40);
  b.writeInt32LE(c.caixa.marcha + 1, 16); b.writeInt32LE(Math.round(c.rpm), 20);
  f(24, c.entrada.direcao * sx); f(28, spd * 3.6);
  f(32, c.vel.x); f(36, c.vel.y); f(40, c.vel.z);
  f(44, -aB.z / 9.81 * sx); f(48, aB.y / 9.81); f(52, aB.x / 9.81);
  for (let i = 0; i < 4; i++) {
    const r = c.rodas[i];
    f(56 + 4 * i, Math.hypot(r.e.sx, r.e.sy));
    f(72 + 4 * i, r.Fz);
    f(88 + 4 * i, 26 * (r.e.T + 273.15) / 313.15); // pressão pela lei dos gases (26 psi a 40 °C)
    f(104 + 4 * i, r.omega);
    f(184 + 4 * i, cursoAmortecedor(r.s, r.x));
    f(152 + 4 * i, r.e.T + 273.15); // temperatura do núcleo em kelvin, como o ACR
    // contato, normal e direção da roda no mundo
    est.consulta(r.W.x, r.W.z, r.dica, Qc);
    f(420 + 12 * i, r.W.x); f(424 + 12 * i, Qc.y); f(428 + 12 * i, r.W.z);
    f(468 + 12 * i, Qc.nx); f(472 + 12 * i, Qc.ny); f(476 + 12 * i, Qc.nz);
    const hl = Math.hypot(r.fW.x, r.fW.z) || 1;
    f(516 + 12 * i, r.fW.x / hl); f(520 + 12 * i, 0); f(524 + 12 * i, r.fW.z / hl);
    // forças do pneu no referencial da roda (x para a frente, y para a direita) e um torque de
    // alinhamento sintético: rastro pneumático de 3,5 cm que cai a zero em 15 graus de deriva
    // (só para conferir a análise; o simulador não usa). "trocar" embaralha os três canais.
    const alfa = Math.atan(r.e.sy);
    const rastro = 0.035 * Math.max(-0.3, 1 - Math.abs(alfa) / (15 * Math.PI / 180));
    const canais = { mz: r.e.Fy * rastro * sx, fx: r.e.Fx, fy: r.e.Fy * sx };
    const ordem = opcoes.includes('trocar') ? ['fy', 'mz', 'fx'] : ['mz', 'fx', 'fy'];
    for (let j = 0; j < 3; j++) f(592 + 16 * j + 4 * i, canais[ordem[j]]);
    f(640 + 4 * i, r.e.sx); f(656 + 4 * i, Math.atan(r.e.sy) * sx);
    f(740 + 4 * i, 20); f(756 + 4 * i, 30);
  }
  const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
  f(208, yaw);
  f(288, 20); f(292, 26); // temperatura do ar e do chão (°C)
  f(212, Math.asin(Math.max(-1, Math.min(1, c.ex.y)))); f(216, Math.asin(Math.max(-1, Math.min(1, c.ez.y))) * sx);
  // Canais só para conferir a análise da suspensão (o simulador não tem cambagem):
  // cambagem sintética (frente -1,5° com -0,35° a cada 10 mm comprimindo e 3° no batente do
  // volante pelo cáster; trás -1° e -0,2° a cada 10 mm), altura do CG acima do chão e altura do
  // assoalho (15 cm acima do chão no CG parado) na frente e atrás.
  for (let i = 0; i < 4; i++) {
    const r = c.rodas[i], dx = (r.x - r.s.xs) * 1000;
    const graus = r.eixo === 0 ? -1.5 - 0.035 * dx - 3 * r.lado * c.entrada.direcao : -1 - 0.02 * dx;
    f(168 + 4 * i, graus * Math.PI / 180);
  }
  f(220, c.pos.y - est.altura(c.pos.x, c.pos.z));
  for (let e = 0; e < 2; e++) {
    let h = 0;
    for (const r of [c.rodas[2 * e], c.rodas[2 * e + 1]]) {
      const by = 0.15 - params.hcg;
      const wx = c.pos.x + c.ex.x * r.px + c.ey.x * by + c.ez.x * r.pz;
      const wy = c.pos.y + c.ex.y * r.px + c.ey.y * by + c.ez.y * r.pz;
      const wz = c.pos.z + c.ex.z * r.px + c.ey.z * by + c.ez.z * r.pz;
      h += 0.5 * (wy - est.altura(wx, wz));
    }
    f(268 + 4 * e, h);
  }
  f(296, c.w.z); f(300, -c.w.y * sx); f(304, c.w.x * sx);
  f(364, 0);
  // canais de conferência (só no sintético): forças verdadeiras dos pneus no corpo, por massa
  if (opcoes.includes('verdade')) {
    let lat = 0, latN = 0, lon = 0;
    for (const r of c.rodas) { lat += (r.FgZ ?? 0) - (r.FnZ ?? 0); latN += r.FgZ ?? 0; lon += (r.FgX ?? 0) - (r.FnX ?? 0); }
    f(256, lat / params.m); f(260, latN / params.m); f(280, c.colisao || 0); f(312, lon / params.m);
  }
  f(564, 0.7);
  f(568, -vB.z * sx); f(572, vB.y); f(576, vB.x);
  b.writeInt32LE(7500, 588);
  b.writeInt32LE(1, 772); b.writeInt32LE(1, 780);
  f(712, 358);
  return b;
}

function passo(ent) {
  for (let k = 0; k < 3; k++) {
    if (ent) ent(t, carro);
    carro.passo(0.001, est);
    t += 0.001;
  }
  pid += 3;
  registro(1, t, fisica(carro));
  if (Math.floor(t * 20) !== ultimoG) { ultimoG = Math.floor(t * 20); registro(2, t, grafico(++gpid, 2)); }
}
const correr = (seg, ent) => { const n = Math.round(seg / 0.003); for (let i = 0; i < n; i++) passo(ent); };

// 1) parado, em ponto morto
carro.caixa.marcha = 0;
correr(6, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = 0; c.entrada.direcao = 0; });
// 2) aceleração a fundo com troca automática, em linha reta
carro.caixa.marcha = 1;
correr(32, (tt, c) => { c.entrada.acelerador = 1; c.entrada.freio = 0; c.entrada.direcao = 0; c.autoCambio(); });
// 3) ponto morto, deixando o carro rolar
carro.caixa.marcha = 0; carro.caixa.travada = false;
correr(10, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = 0; c.entrada.direcao = 0; });
// 4) freada forte até quase parar
carro.caixa.marcha = 3;
correr(7, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = c.velFrente > 1 ? 1 : 0; c.entrada.direcao = 0; c.autoCambio(); });
// pausa: física parada, gráfico em pausa
for (let i = 0; i < 40; i++) { t += 0.05; registro(2, t, grafico(++gpid, 3)); }
// 5) controle de velocidade + esterço senoidal crescente
const vAlvo = (v) => (tt, c) => {
  const err = v / 3.6 - c.velFrente;
  c.entrada.acelerador = err > 0 ? Math.min(1, err * 0.4) : 0;
  c.entrada.freio = err < -1 ? Math.min(0.5, -err * 0.2) : 0;
  c.autoCambio();
};
carro.caixa.marcha = 1;
correr(12, vAlvo(70));
let t0 = t;
correr(40, (tt, c) => { vAlvo(70)(tt, c); const a = 0.05 + 0.55 * (tt - t0) / 40; c.entrada.direcao = a * Math.sin(2 * Math.PI * 0.5 * (tt - t0)); });
// 6) rampa lenta de esterço a 55 km/h (até o limite)
correr(6, (tt, c) => { vAlvo(55)(tt, c); c.entrada.direcao = 0; });
t0 = t;
correr(30, (tt, c) => { vAlvo(55)(tt, c); c.entrada.direcao = Math.min(1, 0.9 * (tt - t0) / 30); });
// 7) volante para os dois lados, parado e devagar (batente)
correr(8, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = c.velFrente > 0.5 ? 0.6 : 0; c.entrada.direcao = 0; });
t0 = t;
correr(8, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = 0.3; c.entrada.direcao = Math.sin(2 * Math.PI * (tt - t0) / 8); });
// 8) troca de estágio para asfalto (registro estático novo), aceleração e freada
est = novaEstrada('asfalto');
registro(3, t, estatico('ks_subaru_impreza_s3', 'tarmac_test_stage'));
carro.caixa.marcha = 1;
correr(20, (tt, c) => { c.entrada.acelerador = 1; c.entrada.freio = 0; c.entrada.direcao = 0; c.autoCambio(); });
correr(6, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = c.velFrente > 1 ? 1 : 0; c.entrada.direcao = 0; });
carro.caixa.marcha = 1;
correr(8, vAlvo(60));
t0 = t;
correr(24, (tt, c) => { vAlvo(60)(tt, c); c.entrada.direcao = Math.min(0.8, 0.8 * (tt - t0) / 24); });

const buf = zlib.gzipSync(Buffer.concat(partes), { level: 1 });
fs.writeFileSync(saida, buf);
console.log('gravado', saida, (buf.length / 1e6).toFixed(1), 'MB', 't=', t.toFixed(1), 's', 'pid=', pid);
console.log('verdade: R', params.R, 'relações', params.marchas.relacoes.map((r) => (r * params.marchas.final).toFixed(3)).join(' '),
  'm', params.m, 'L', params.lf + params.lr, 'kw', params.suspensoes.map((s) => s.kw.toFixed(0)).join('/'),
  'barra', params.suspensoes.map((s) => s.kBarra).join('/'), 'dirMax', (params.direcaoMax * 180 / Math.PI).toFixed(1));
console.log('verdade da suspensão (na roda): ' + params.suspensoes.map((s, e) => {
  const a = s.amort, m2 = s.MR * s.MR;
  return (e === 0 ? 'frente' : 'trás') + ' amortecedor comp ' + (a.compressao_lenta * m2).toFixed(0) + '/' + (a.compressao_rapida * m2).toFixed(0)
    + ' ret ' + (a.retorno_lento * m2).toFixed(0) + '/' + (a.retorno_rapido * m2).toFixed(0) + ' joelho ' + (a.joelho_m_s / s.MR).toFixed(3)
    + ' m/s; batente a ' + (s.xBatente * 1000).toFixed(0) + ' mm, ' + (s.kBatente / 1e6).toFixed(1) + 'e6 N/m2; fim ' + (s.curso * 1000).toFixed(0)
    + ' mm; parado ' + (s.xs * 1000).toFixed(1) + ' mm; centro de rolagem ' + s.hRC + ' m';
}).join(' | ') + ' | CG total ' + params.hcgTotal + ' m, suspenso ' + params.hcg.toFixed(3) + ' m, massa não suspensa ' + params.mu + ' kg/roda, kt ' + params.rodas.kt);
