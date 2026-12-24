// Cabine do Audi Sport quattro S1 E2 (1985), refeita pelas fotos do carro de
// fábrica que está no museu Petersen (pintura de Mikkola e Hertz): porta do
// piloto aberta, porta do navegador aberta, os instrumentos de perto, o
// computador de rali e as fotos de fora, pelos vidros.
//
// As medidas saíram da foto de porta aberta: a posição da câmera foi calculada
// por pontos da lataria já medidos (vão da porta, janelas, rodas) e cada peça da
// cabine foi levada da foto para o lugar dela no carro. Conferências: o
// retrovisor de fora do outro lado caiu a 6 mm de onde está no modelo; o volante
// deu 35 cm (o tamanho de catálogo); a foto de frente mostra o banco do piloto
// centrado a 28 cm do meio do carro.
//
// O que existe no carro e está aqui:
// - cabine pintada de branco (assoalho, túnel, portas e gaiola); tampo do painel
//   forrado de feltro escuro com a beira de trás enrolada, branca;
// - caixa preta dos instrumentos na frente do piloto: velocímetro à esquerda,
//   conta-giros de números amarelos fluorescentes (1 a 9) no meio, pressão do
//   turbo (-0,8 a 2,5 bar) à direita, pressão de óleo, um manômetro de 0 a 10
//   bar, temperaturas de óleo e água, voltímetro e a lâmpada laranja grande
//   embaixo do conta-giros; a equipe colou fita amarela e azul nos mostradores;
// - volante de três raios pretos, aro grosso de couro, com a sanfona de borracha
//   na coluna;
// - no meio: lâmpada vermelha, um mostrador pequeno e chaves; difusor de ar de
//   lâminas; o cilindro cromado com a etiqueta vermelha; painel de disjuntores e
//   relés; embaixo, o painel inclinado de teclas com as duas chaves vermelhas
//   do corta-corrente; caixa de aletas e o computador de rali do navegador;
// - alavanca comprida cromada, de pomo preto, sobre uma base fundida no túnel;
// - bancos de concha de kevlar forrados de tecido cinza-chumbo, cintos vermelhos
//   com ombreiras amarelas;
// - gaiola branca: o tubo sobe do assoalho e segue colado na coluna até a quina
//   do teto; travessa na frente com uma tira de furos ovais até o para-brisa;
//   barra da porta com o K; arco principal com a diagonal; uma barra forrada de
//   espuma preta por cima do navegador; luz de mapa de haste flexível;
// - portas: chapa de alumínio com rasgo para puxar, maçaneta preta embutida, o
//   difusor redondo de ar no canto da frente e a janela corrediça.
//
// Coordenadas: as de perfil do carro (X a partir do eixo dianteiro, frente +; Y
// do chão; Z para a direita). O volante fica à esquerda; o eixo do piloto (banco,
// volante e conta-giros) é Z = -0,28. A luz é assada nos vértices.

import * as THREE from 'three';
import { MEDIDAS_QUATTRO as MD } from './malha_quattro.js';
import { Montador, gradeDaLuz, V, UM, rotulo, riscos, parafuso, texturizar, materialBrilho } from './cabine.js';
import { TRAMA } from './trama.js';

const RAD = Math.PI / 180;
const ZP = -0.28;                                   // eixo do piloto
const ZN = 0.28;                                    // eixo do navegador
export const OLHO_Q = [-1.36, 1.150, ZP];           // olhos do piloto (capacete encostado no banco)
const CUBO = [-0.885, 0.910, ZP];                   // centro do aro do volante
const COLUNA = 24.5 * RAD;                          // inclinação da coluna sobre a horizontal
const R_VOL = 0.175;
const X_ARCO = -1.72;                               // arco principal da gaiola, logo atrás da coluna do meio
const Y_PISO = 0.245;
const Z_PORTA = 0.665;                              // forro das portas
// face da caixa dos instrumentos: centro do conta-giros, inclinação (o alto para a frente) e
// limites em metros a partir dele (u para a direita do piloto, v para cima)
const FACE = { c: [-0.685, 0.945, ZP], incl: 4.5 * RAD, u0: -0.290, u1: 0.165, v0: -0.095, v1: 0.056 };
// instrumentos: [u, v, raio do aro]
const INST = {
  giros: [0, 0, 0.041], oleoBar: [-0.077, 0.011, 0.0265], turbo: [0.079, 0.012, 0.030], blocos: [-0.137, -0.052, 0.030],
  oleoC: [-0.065, -0.050, 0.0265], aguaC: [0.064, -0.049, 0.026], volt: [0.131, -0.050, 0.0265], veloc: [-0.233, -0.025, 0.043],
};
const LUZ = [0, -0.072, 0.066, 0.035];              // lâmpada laranja: u, v, largura e altura da moldura

const COR = {
  branco: 0xd9d8d0, gaiola: 0xe4e3db, feltro: 0x2a2a2d, preto: 0x0c0c0d, caixa: 0x161618, borracha: 0x101011,
  aluminio: 0xa9adb3, aco: 0x6b6f75, cromo: 0xd6dade, vermelho: 0xb5141c, tecido: 0x3e3d3f, kevlar: 0xa8763a,
  creme: 0xcfc7ae, isolante: 0x74603a, amarelo: 0xd8c21a, couro: 0x4a4a4e, marrom: 0x3a2b25,
};
// de que é feita cada cor (o que não está aqui é plástico liso; na chapa, tinta; no que brilha, metal)
const TRAMAS = {
  [COR.feltro]: TRAMA.flocado, 0x77735f: TRAMA.flocado, [COR.tecido]: TRAMA.tecido, 0x5a5958: TRAMA.tecido, [COR.kevlar]: TRAMA.kevlar, [COR.isolante]: TRAMA.kevlar,
  0xb08a3a: TRAMA.kevlar, [COR.aluminio]: TRAMA.metal, [COR.aco]: TRAMA.metal, [COR.creme]: TRAMA.liso, [COR.marrom]: TRAMA.liso, [COR.couro]: TRAMA.plastico,
  0xc01a1e: TRAMA.cinto, [COR.amarelo]: TRAMA.cinto, [COR.branco]: TRAMA.pintura, [COR.gaiola]: TRAMA.pintura, [COR.vermelho]: TRAMA.pintura, [COR.borracha]: TRAMA.plastico,
};
const TRAMAS_BRILHO = { ...TRAMAS, [COR.cromo]: TRAMA.metal, 0x1c1c1e: TRAMA.liso, 0x121213: TRAMA.nada, 0xc8201c: TRAMA.nada };
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Luz que chega a um ponto da cabine: para-brisa, janelas dos lados, vidro de trás e a luz
// rebatida na pintura branca; embaixo do painel quase só a rebatida. No fim a luz é comprimida
// para o branco não estourar ao sol.
function luzQuattro(X, Y, Z, nx, ny, nz) {
  const sob = X > -0.80 ? 1 - ss(0.86, 1.0, Y) : 0;
  const vF = (1 - 0.9 * sob) * ss(0.25, 0.95, Y);
  let L = 0.95 * Math.max(0, 0.70 * nx + 0.71 * ny) * vF;
  const vL = ss(0.55, 1.0, Y) * (1 - 0.6 * sob);
  L += 0.45 * Math.max(0, 0.9 * nz + 0.42 * ny) * vL;
  L += 0.45 * Math.max(0, -0.9 * nz + 0.42 * ny) * vL;
  L += 0.25 * Math.max(0, -0.55 * nx + 0.83 * ny) * ss(0.5, 1.1, Y);
  L += (0.22 + 0.12 * ss(0.30, 1.2, Y)) * (1 - 0.5 * sob);
  L = 1.12 * (1 - Math.exp(-L / 0.85));
  return [L, 0.05 * Math.pow(Math.max(0, ny), 6) * vF];
}

// ---------- texturas (desenhadas uma vez) ----------
const AW = 1024, AH = 1024;
const REG = {
  face: [0, 0, 760, 247], halda: [760, 0, 264, 168], espelho: [760, 176, 264, 64],
  centro: [0, 256, 216, 152], disj: [216, 256, 320, 232], teclas: [536, 256, 320, 228], unidade: [856, 256, 168, 120], etiqueta: [856, 376, 168, 96],
  grade: [0, 416, 200, 144], relA: [200, 496, 96, 96], relB: [296, 496, 96, 96], buzina: [392, 496, 96, 96], zebra: [488, 496, 96, 96],
  lente: [584, 496, 128, 64], recaro: [584, 560, 192, 40],
  pisante: [0, 600, 384, 288], borracha: [384, 608, 192, 192], furado: [576, 608, 448, 52], pedal: [576, 672, 192, 144],
};
const uvDe = ([x, y, w, h]) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];
const FLUO = '#d9f03c';
const circ = (g, x, y, r, cor) => { g.fillStyle = cor; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const linha = (g, x0, y0, x1, y1, larg, cor) => { g.strokeStyle = cor; g.lineWidth = larg; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const polar = (cx, cy, r, graus) => [cx + r * Math.cos(graus * RAD), cy - r * Math.sin(graus * RAD)];

// aro preto e fundo de um instrumento; devolve o raio do mostrador
function rosto(g, cx, cy, R) {
  circ(g, cx, cy, R, '#060607');
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#5a5c60'); aro.addColorStop(0.35, '#1c1d1f'); aro.addColorStop(1, '#2c2d30');
  g.strokeStyle = aro; g.lineWidth = R * 0.085; g.beginPath(); g.arc(cx, cy, R * 0.94, 0, 7); g.stroke();
  const F = R * 0.86;
  const fundo = g.createRadialGradient(cx, cy - F * 0.5, F * 0.1, cx, cy, F);
  fundo.addColorStop(0, '#161617'); fundo.addColorStop(1, '#0a0a0b');
  circ(g, cx, cy, F, fundo);
  return F;
}

// conta-giros: números amarelos fluorescentes de 1 a 9, 5 em cima, 30 graus por 1000 rpm
function giros(g, cx, cy, R) {
  const F = rosto(g, cx, cy, R), A = (k) => 240 - 30 * k;
  for (let i = 4; i <= 47; i++) {
    const k = i * 0.2, maior = i % 5 === 0;
    const [x0, y0] = polar(cx, cy, F * 0.96, A(k)), [x1, y1] = polar(cx, cy, F * (maior ? 0.79 : 0.88), A(k));
    linha(g, x0, y0, x1, y1, maior ? 2.2 : 0.9, FLUO);
  }
  for (let k = 1; k <= 9; k++) { const [x, y] = polar(cx, cy, F * 0.63, A(k)); rotulo(g, String(k), x, y, F * 0.25, FLUO); }
  rotulo(g, 'x  1000  RPM', cx + F * 0.04, cy + F * 0.50, F * 0.105, FLUO);
  g.strokeStyle = FLUO; g.lineWidth = 0.7; g.strokeRect(cx - F * 0.17, cy + F * 0.67, F * 0.34, F * 0.085);
  rotulo(g, 'CONTACTLESS', cx, cy + F * 0.715, F * 0.05, FLUO);
  circ(g, cx, cy, F * 0.25, '#050506');
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, F * 0.25, 3.6, 5.6); g.stroke();
}

// mostrador pequeno de setor (eixo do ponteiro embaixo): pressão, temperaturas e voltímetro
function setor(g, cx, cy, R, marcas, nome, valor, fita = null, vermelho = null) {
  const F = rosto(g, cx, cy, R), px = cx, py = cy + F * 0.30;
  const ini = marcas[0], fim = marcas[marcas.length - 1], A = (v) => 150 - 120 * (v - ini) / (fim - ini);
  if (vermelho) for (let v = vermelho[0]; v <= vermelho[1]; v += (fim - ini) / 60) {
    const [x0, y0] = polar(px, py, F * 0.98, A(v)), [x1, y1] = polar(px, py, F * 0.84, A(v)); linha(g, x0, y0, x1, y1, 1.1, '#e0261c');
  }
  marcas.forEach((v, i) => {
    const [x0, y0] = polar(px, py, F * 0.98, A(v)), [x1, y1] = polar(px, py, F * 0.80, A(v));
    linha(g, x0, y0, x1, y1, 1.6, '#f0f0ec');
    const [tx, ty] = polar(px, py, F * 0.60, A(v)); rotulo(g, String(v), tx, ty, F * 0.21, '#f0f0ec', 'normal');
    if (i < marcas.length - 1) for (let j = 1; j < 4; j++) {
      const vv = v + (marcas[i + 1] - v) * j / 4, [a0, b0] = polar(px, py, F * 0.98, A(vv)), [a1, b1] = polar(px, py, F * 0.88, A(vv));
      linha(g, a0, b0, a1, b1, 0.8, '#d8d8d4');
    }
  });
  rotulo(g, nome, cx, cy - F * 0.66, F * 0.21, '#e8e8e4', 'normal');
  const [nx, ny] = polar(px, py, F * 0.86, A(valor));
  linha(g, px, py, nx, ny, 1.8, '#f0301c');
  circ(g, px, py, F * 0.11, '#0a0a0b');
  if (fita) {
    // a fita colada no vidro cobre a parte de baixo do mostrador
    g.save(); g.beginPath(); g.arc(cx, cy, F * 0.985, 0, 7); g.clip();
    g.fillStyle = fita; g.beginPath(); g.moveTo(cx - F, cy + F * 0.40); g.lineTo(cx + F, cy + F * 0.27); g.lineTo(cx + F, cy + F); g.lineTo(cx - F, cy + F); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(cx - F, cy + F * 0.80, 2 * F, F * 0.2);
    g.restore();
  }
}

// mostrador redondo de 270 graus (0 embaixo à esquerda): manômetro de blocos brancos, turbo e velocímetro
function redondo(g, cx, cy, R, o) {
  const F = rosto(g, cx, cy, R);
  for (const [v, tipo] of o.tracos) {
    const a = o.ang(v), r1 = tipo === 2 ? 0.74 : tipo === 1 ? 0.82 : 0.89;
    const [x0, y0] = polar(cx, cy, F * 0.97, a), [x1, y1] = polar(cx, cy, F * r1, a);
    linha(g, x0, y0, x1, y1, tipo === 2 ? (o.bloco || 1.8) : tipo === 1 ? 1.2 : 0.7, '#f2f2ee');
  }
  for (const [v, txt] of o.numeros) { const [x, y] = polar(cx, cy, F * (o.rNum || 0.56), o.ang(v)); rotulo(g, txt, x, y, F * (o.tam || 0.20), '#f2f2ee', 'normal'); }
  for (const [txt, dy, tam] of o.textos || []) rotulo(g, txt, cx, cy + F * dy, F * tam, '#dcdcd8', 'normal');
  if (o.valor !== undefined) { const [x, y] = polar(cx, cy, F * 0.80, o.ang(o.valor)); linha(g, cx, cy, x, y, 2, '#f0301c'); }
  circ(g, cx, cy, F * 0.12, '#070708');
}

function atlasQuattro() {
  const cv = document.createElement('canvas'); cv.width = AW * 2; cv.height = AH * 2;
  const g = cv.getContext('2d'); g.scale(2, 2);
  let s = 4242; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const chapaPreta = (x, y, w, h, base = '#121214', n = 2600) => {
    g.fillStyle = base; g.fillRect(x, y, w, h);
    for (let k = 0; k < n * w * h / 40000; k++) { const c = rng() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${c},${c},${c},${rng() * 0.05})`; g.fillRect(x + rng() * w, y + rng() * h, 1.2, 1.2); }
  };
  g.fillStyle = '#101011'; g.fillRect(0, 0, AW, AH);

  // ----- face dos instrumentos (465 x 151 mm) -----
  {
    const [x, y, w, h] = REG.face, e = w / (FACE.u1 - FACE.u0);
    const X = (u) => x + (u - FACE.u0) * e, Y = (v) => y + (FACE.v1 - v) * e;
    chapaPreta(x, y, w, h);
    const I = INST;
    redondo(g, X(I.veloc[0]), Y(I.veloc[1]), I.veloc[2] * e, {
      ang: (v) => 225 - 270 * v / 260, rNum: 0.60, tam: 0.155,
      tracos: Array.from({ length: 27 }, (_, i) => [i * 10, i % 2 === 0 ? 2 : 0]), bloco: 1.6,
      numeros: [20, 60, 100, 140, 180, 220, 260].map((v) => [v, String(v)]), textos: [['km/h', 0.40, 0.15], ['VDO', -0.30, 0.11]],
    });
    {
      // hodômetro do velocímetro
      const cx = X(I.veloc[0]), cy = Y(I.veloc[1]), F = I.veloc[2] * e * 0.86;
      g.fillStyle = '#e8e6dc'; g.fillRect(cx - F * 0.30, cy + F * 0.56, F * 0.60, F * 0.15);
      rotulo(g, '0 4 7 1 2', cx - F * 0.04, cy + F * 0.64, F * 0.12, '#111');
      g.fillStyle = '#b22'; g.fillRect(cx + F * 0.20, cy + F * 0.56, F * 0.10, F * 0.15);
    }
    giros(g, X(0), Y(0), I.giros[2] * e);
    setor(g, X(I.oleoBar[0]), Y(I.oleoBar[1]), I.oleoBar[2] * e, [0, 2, 4, 6, 8, 10], 'bar', 4.6, '#d6d62a');
    redondo(g, X(I.turbo[0]), Y(I.turbo[1]), I.turbo[2] * e, {
      ang: (b) => (b >= 0 ? 170 - 84 * b : 170 - 69 * b), rNum: 0.55, tam: 0.17,
      tracos: Array.from({ length: 34 }, (_, i) => { const b = -0.8 + i * 0.1, r = Math.round(b * 10); return [b, r % 5 === 0 ? 2 : 0]; }), bloco: 1.5,
      numeros: [[-0.8, '-0,8'], [-0.5, '-0,5'], [0, '0'], [0.5, '0,5'], [1, '1,0'], [1.5, '1,5'], [2, '2,0'], [2.5, '2,5']], textos: [['bar', 0.42, 0.18], ['VDO', 0.68, 0.10]],
    });
    redondo(g, X(I.blocos[0]), Y(I.blocos[1]), I.blocos[2] * e, {
      ang: (v) => 227 - 27.2 * v, rNum: 0.52, tam: 0.24, valor: 5.4,
      tracos: Array.from({ length: 11 }, (_, i) => [i, 2]), bloco: 4.2,
      numeros: [2, 4, 6, 8, 10].map((v) => [v, String(v)]), textos: [['bar', 0.50, 0.17], ['VDO', 0.70, 0.11]],
    });
    setor(g, X(I.oleoC[0]), Y(I.oleoC[1]), I.oleoC[2] * e, [50, 80, 100, 120, 150], '°Cels.', 104, '#c9b83a');
    setor(g, X(I.aguaC[0]), Y(I.aguaC[1]), I.aguaC[2] * e, [50, 80, 100, 120, 150], '°Cels.', 88, '#2f5a86');
    setor(g, X(I.volt[0]), Y(I.volt[1]), I.volt[2] * e, [8, 12, 16], '', 13.8, null, [8.6, 10.6]);
    // moldura da lâmpada laranja (a lente é uma peça à parte, que acende)
    g.fillStyle = '#070708'; g.fillRect(X(LUZ[0] - LUZ[2] / 2), Y(LUZ[1] + LUZ[3] / 2), LUZ[2] * e, LUZ[3] * e);
    g.strokeStyle = '#2a2b2e'; g.lineWidth = 1; g.strokeRect(X(LUZ[0] - LUZ[2] / 2) + 1, Y(LUZ[1] + LUZ[3] / 2) + 1, LUZ[2] * e - 2, LUZ[3] * e - 2);
    // parafusos de fenda e furos sem uso, como na foto de perto
    for (const [u, v] of [[-99.5, 34.9], [31.4, 38.1], [105.9, 38.1], [-105.2, -24.1], [-92.1, -33.1], [-52, -11], [-30, -35.5], [52.7, -13.4], [29, -33.1], [90.3, -32.2], [37.2, -66.6], [-190, 40], [-276, 30], [-276, -78], [160, 40], [160, -80]]) {
      const cx = X(u / 1000), cy = Y(v / 1000); circ(g, cx, cy, 3.4, '#050506'); circ(g, cx, cy, 2.6, '#2b2c2f'); linha(g, cx - 2, cy + 1, cx + 2, cy - 1, 0.7, '#08080a');
    }
    for (const [u, v] of [[-52.9, 34.9], [-32.1, 39.8], [-97.9, -11], [-41.4, -28.2], [40.4, -28.2], [102.6, -14.2], [105.1, -28.2]]) circ(g, X(u / 1000), Y(v / 1000), 2.6, '#020203');
    // sombra da aba branca do painel sobre o alto da face
    const sombra = g.createLinearGradient(0, y, 0, y + h * 0.5);
    sombra.addColorStop(0, 'rgba(0,0,0,0.70)'); sombra.addColorStop(0.5, 'rgba(0,0,0,0.18)'); sombra.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sombra; g.fillRect(x, y, w, h * 0.5);
  }

  // ----- computador de rali (185 x 95 mm): caixa marrom, janela dos números e teclado -----
  {
    const [x, y, w, h] = REG.halda;
    g.fillStyle = '#3b2c26'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${rng() * 0.08})`; g.fillRect(x + rng() * w, y + rng() * h, 1.5, 1.5); }
    g.fillStyle = '#211813'; g.fillRect(x + 12, y + 12, 96, 72);
    g.fillStyle = '#0b0908'; g.fillRect(x + 20, y + 22, 80, 50);
    rotulo(g, 'halda rally computer', x + 62, y + 98, 8.5, '#e08a2a', 'normal');
    const tecla = (cx, cy, cor, txt, redonda, corTxt = '#f2f2f2') => {
      g.fillStyle = '#261c17'; g.fillRect(cx - 15, cy - 15, 30, 30);
      g.strokeStyle = '#17100d'; g.lineWidth = 1; g.strokeRect(cx - 15, cy - 15, 30, 30);
      if (redonda) circ(g, cx, cy, 11, cor); else { g.fillStyle = cor; g.fillRect(cx - 10.5, cy - 10.5, 21, 21); }
      const linhas = txt.split(' ');
      linhas.forEach((t, i) => rotulo(g, t, cx, cy + (i - (linhas.length - 1) / 2) * 7.5, linhas.length > 1 || t.length > 2 ? 6.5 : 11, corTxt));
    };
    ['ROAD 1', 'ROAD 2', 'ROAD 3', 'TIME'].forEach((t, i) => tecla(x + 27 + i * 31, y + 138, '#1f63c4', t, true));
    const linhasT = [[['+', '#c8242c'], ['0', '#c8242c'], ['–', '#c8242c'], ['DIM', '#1f63c4']], [['7'], ['8'], ['9'], ['CAL', '#1f63c4']], [['4'], ['5'], ['6'], ['CLR 1', '#1c8a6c']], [['1'], ['2'], ['3'], ['CLR', '#1c8a6c']]];
    linhasT.forEach((lin, j) => lin.forEach(([t, cor], i) => tecla(x + 151 + i * 31, y + 26 + j * 37, cor || '#2c2420', t, !!cor, cor ? '#f2f2f2' : '#d8d4cc')));
  }

  // ----- retrovisor de dentro (pintado; ao vivo na cabine) -----
  {
    const [x, y, w, h] = REG.espelho;
    g.fillStyle = '#16171a'; g.fillRect(x, y, w, h);
    const vid = g.createLinearGradient(0, y + 6, 0, y + h - 6);
    vid.addColorStop(0, '#8d9cab'); vid.addColorStop(0.6, '#b3bfca'); vid.addColorStop(0.8, '#5d6a4c'); vid.addColorStop(1, '#3d4434');
    g.fillStyle = vid; g.fillRect(x + 6, y + 6, w - 12, h - 12);
  }

  // ----- painel de cima do meio (135 x 95 mm): lâmpada vermelha, mostrador pequeno e chaves -----
  {
    const [x, y, w, h] = REG.centro, e = w / 0.135;
    chapaPreta(x, y, w, h);
    circ(g, x + 0.030 * e, y + 0.025 * e, 0.0165 * e, '#050506');                   // soquete da lâmpada vermelha
    circ(g, x + 0.010 * e, y + 0.052 * e, 0.007 * e, '#10243c'); circ(g, x + 0.010 * e, y + 0.052 * e, 0.0045 * e, '#2a6ab0');
    redondo(g, x + 0.045 * e, y + 0.064 * e, 0.0235 * e, { ang: (v) => 150 - 120 * v, tracos: [0, 0.25, 0.5, 0.75, 1].map((v) => [v, 1]), numeros: [], valor: 0.35 });
    for (const [u, v] of [[0.090, 0.050], [0.090, 0.076], [0.116, 0.050], [0.116, 0.076]]) { circ(g, x + u * e, y + v * e, 0.0065 * e, '#3a3b3e'); circ(g, x + u * e, y + v * e, 0.0042 * e, '#0a0a0b'); }
    for (const [u, v] of [[0.006, 0.006], [0.129, 0.006], [0.006, 0.089], [0.129, 0.089]]) parafuso(g, x + u * e, y + v * e, 2.2);
    rotulo(g, 'ÖL', x + 0.030 * e, y + 0.047 * e, 5, '#c8c8c4', 'normal');
  }

  // ----- disjuntores e relés (220 x 160 mm) -----
  {
    const [x, y, w, h] = REG.disj, e = w / 0.220;
    chapaPreta(x, y, w, h, '#0f0f11');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) {
      const cx = x + (0.022 + i * 0.035) * e, cy = y + (0.022 + j * 0.032) * e;
      circ(g, cx, cy, 0.0105 * e, '#2a2b2e'); circ(g, cx, cy, 0.0082 * e, '#060607'); circ(g, cx - 1.5, cy - 1.5, 0.003 * e, 'rgba(255,255,255,0.20)');
      g.fillStyle = '#e8e8e2'; g.fillRect(cx - 5, cy + 0.0125 * e, 10, 2.2);
    }
    for (let i = 0; i < 5; i++) {
      const rx = x + (0.010 + i * 0.041) * e, ry = y + 0.078 * e;
      g.fillStyle = '#060607'; g.fillRect(rx, ry, 0.034 * e, 0.036 * e);
      g.strokeStyle = '#2e2f33'; g.lineWidth = 1; g.strokeRect(rx + 0.5, ry + 0.5, 0.034 * e - 1, 0.036 * e - 1);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(rx + 2, ry + 2, 0.034 * e - 4, 4);
    }
    for (let i = 0; i < 3; i++) { g.fillStyle = '#74787c'; g.fillRect(x + (0.010 + i * 0.030) * e, y + 0.122 * e, 0.025 * e, 0.027 * e); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + (0.010 + i * 0.030) * e, y + 0.143 * e, 0.025 * e, 0.006 * e); }
    rotulo(g, '1', x + 0.118 * e, y + 0.137 * e, 12, '#e8e8e2'); rotulo(g, '2T', x + 0.140 * e, y + 0.137 * e, 12, '#e8e8e2');
    for (const [u, v] of [[0.005, 0.005], [0.215, 0.005], [0.005, 0.155], [0.215, 0.155]]) parafuso(g, x + u * e, y + v * e, 2.2);
  }

  // ----- painel inclinado de teclas (220 x 157 mm): lâmpadas, duas fileiras de cinco teclas, AUS/EIN -----
  {
    const [x, y, w, h] = REG.teclas, e = w / 0.220;
    chapaPreta(x, y, w, h, '#0e0e10');
    [['#d8c21a', 0.016], ['#e07a1c', 0.070], ['#c8242c', 0.106], ['#c8242c', 0.142]].forEach(([c, u]) => { circ(g, x + u * e, y + 0.014 * e, 0.0062 * e, '#050506'); circ(g, x + u * e, y + 0.014 * e, 0.0044 * e, c); });
    const sinais = ['◉', '≋', '☼', '⌁', '❄', '▲', '◐', '⇅', '◎', '⏻'];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) {
      const rx = x + (0.012 + i * 0.040) * e, ry = y + (0.032 + j * 0.052) * e, perigo = j === 1 && i === 1;
      g.fillStyle = '#050506'; g.fillRect(rx, ry, 0.030 * e, 0.040 * e);
      const gr = g.createLinearGradient(0, ry, 0, ry + 0.040 * e);
      gr.addColorStop(0, perigo ? '#d42a22' : '#2e2f33'); gr.addColorStop(0.5, perigo ? '#a81a16' : '#18191b'); gr.addColorStop(1, perigo ? '#7a100e' : '#0c0c0e');
      g.fillStyle = gr; g.fillRect(rx + 2, ry + 2, 0.030 * e - 4, 0.040 * e - 4);
      rotulo(g, perigo ? '▲' : sinais[j * 5 + i], rx + 0.015 * e, ry + 0.020 * e, 9, '#e8e8e4', 'normal');
      g.fillStyle = '#d8d8d2'; g.fillRect(rx + 0.004 * e, ry - 4.5, 0.022 * e, 2);
    }
    circ(g, x + 0.196 * e, y + 0.128 * e, 0.007 * e, '#3a3b3e'); circ(g, x + 0.196 * e, y + 0.128 * e, 0.004 * e, '#b8bbc0');
    rotulo(g, 'AUS', x + 0.196 * e, y + 0.113 * e, 6.5, '#e8e8e2'); rotulo(g, 'EIN', x + 0.196 * e, y + 0.145 * e, 6.5, '#e8e8e2');
    for (let i = 0; i < 4; i++) { circ(g, x + (0.030 + i * 0.034) * e, y + 0.140 * e, 0.0055 * e, '#2c2d30'); circ(g, x + (0.030 + i * 0.034) * e, y + 0.140 * e, 0.003 * e, '#0a0a0b'); }
    for (const [u, v] of [[0.005, 0.005], [0.215, 0.005], [0.005, 0.152], [0.215, 0.152]]) parafuso(g, x + u * e, y + v * e, 2.2);
  }

  // ----- unidade com botão giratório e três teclas (110 x 80 mm) -----
  {
    const [x, y, w, h] = REG.unidade, e = w / 0.110;
    chapaPreta(x, y, w, h, '#101012');
    g.strokeStyle = '#2a2b2e'; g.lineWidth = 1.5; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    circ(g, x + 0.026 * e, y + 0.044 * e, 0.016 * e, '#050506');
    for (let i = 0; i < 3; i++) {
      const ry = y + (0.010 + i * 0.022) * e;
      g.fillStyle = '#1c1d20'; g.fillRect(x + 0.062 * e, ry, 0.036 * e, 0.017 * e);
      g.strokeStyle = '#d8d8d2'; g.lineWidth = 1; g.strokeRect(x + 0.074 * e, ry + 0.004 * e, 0.012 * e, 0.009 * e);
    }
    for (let i = 0; i < 9; i++) linha(g, x + 0.008 * e + i * 3.2, y + 0.068 * e, x + 0.008 * e + i * 3.2, y + 0.074 * e, 1, '#8a8a86');
  }

  // ----- etiqueta da caixa de aletas (160 x 90 mm) -----
  {
    const [x, y, w, h] = REG.etiqueta;
    chapaPreta(x, y, w, h, '#17181a');
    g.fillStyle = '#26272a'; g.fillRect(x + 14, y + 12, w - 28, h - 24);
    g.strokeStyle = '#6a6c70'; g.lineWidth = 0.8; g.strokeRect(x + 14.5, y + 12.5, w - 29, h - 25);
    g.strokeRect(x + 22, y + 20, 44, 26); g.strokeRect(x + 22, y + 52, 44, 22); g.strokeRect(x + 78, y + 20, 64, 54);
    for (let i = 0; i < 6; i++) linha(g, x + 84, y + 28 + i * 7.5, x + 84 + 30 + (i * 13) % 22, y + 28 + i * 7.5, 1, '#9a9c9f');
  }

  // ----- difusor de ar de lâminas (125 x 90 mm) -----
  {
    const [x, y, w, h] = REG.grade;
    g.fillStyle = '#0d0d0e'; g.fillRect(x, y, w, h);
    g.fillStyle = '#030304'; g.fillRect(x + 10, y + 10, w - 20, h - 20);
    for (let i = 0; i < 6; i++) {
      const ly = y + 16 + i * ((h - 32) / 5);
      const gr = g.createLinearGradient(0, ly - 6, 0, ly + 6);
      gr.addColorStop(0, '#3a3b3e'); gr.addColorStop(0.45, '#1a1b1d'); gr.addColorStop(1, '#070708');
      g.fillStyle = gr; g.fillRect(x + 11, ly - 5, w - 22, 9);
    }
    g.fillStyle = '#1c1d1f'; g.fillRect(x + w / 2 - 3, y + 10, 6, h - 20);
    g.strokeStyle = '#2c2d30'; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 10, h - 10);
  }

  // ----- dois mostradores pequenos do lado do navegador -----
  for (const [reg, val] of [[REG.relA, 0.6], [REG.relB, 0.3]]) {
    const [x, y, w] = reg;
    g.fillStyle = '#0f0f11'; g.fillRect(x, y, w, w);
    redondo(g, x + w / 2, y + w / 2, w * 0.46, { ang: (v) => 225 - 270 * v, tracos: Array.from({ length: 21 }, (_, i) => [i / 20, i % 5 === 0 ? 2 : 0]), numeros: [], valor: val, textos: [['VDO', 0.5, 0.14]] });
  }

  // ----- botão da buzina: emblema amarelo e preto (genérico) -----
  {
    const [x, y, w] = REG.buzina, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#0c0c0d'; g.fillRect(x, y, w, w);
    circ(g, cx, cy, 47, '#151516'); circ(g, cx, cy, 44, '#0b0b0c'); circ(g, cx, cy, 25, '#d9bc16'); circ(g, cx, cy, 19, '#0c0c0d'); circ(g, cx, cy, 16, '#d9bc16');
    g.fillStyle = '#0c0c0d'; g.beginPath(); g.moveTo(cx - 10, cy + 7); g.lineTo(cx, cy - 11); g.lineTo(cx + 10, cy + 7); g.lineTo(cx + 5, cy + 7); g.lineTo(cx, cy - 2); g.lineTo(cx - 5, cy + 7); g.closePath(); g.fill();
  }

  // ----- etiqueta listrada do quebra-sol -----
  {
    const [x, y, w, h] = REG.zebra;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#e9e6da'; g.fillRect(x, y, w, h);
    g.fillStyle = '#151516'; for (let i = -8; i < 12; i++) { g.beginPath(); g.moveTo(x + i * 14, y + h); g.lineTo(x + i * 14 + 7, y + h); g.lineTo(x + i * 14 + 7 + h * 0.8, y); g.lineTo(x + i * 14 + h * 0.8, y); g.closePath(); g.fill(); }
    g.fillStyle = '#e9e6da'; g.fillRect(x + 22, y + 30, w - 44, h - 60);
    g.restore();
  }

  // ----- lente laranja acesa, de prismas -----
  {
    const [x, y, w, h] = REG.lente;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#ffb63a'); gr.addColorStop(1, '#f08a14');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) {
      g.fillStyle = (i + j) % 2 ? 'rgba(255,240,170,0.30)' : 'rgba(150,60,0,0.22)';
      g.beginPath(); g.moveTo(x + i * 8, y + j * 8); g.lineTo(x + i * 8 + 8, y + j * 8); g.lineTo(x + i * 8, y + j * 8 + 8); g.closePath(); g.fill();
    }
    linha(g, x, y, x + w / 2, y + h / 2, 1.2, 'rgba(255,245,200,0.5)'); linha(g, x + w, y, x + w / 2, y + h / 2, 1.2, 'rgba(255,245,200,0.5)');
    linha(g, x, y + h, x + w / 2, y + h / 2, 1.2, 'rgba(120,40,0,0.4)'); linha(g, x + w, y + h, x + w / 2, y + h / 2, 1.2, 'rgba(120,40,0,0.4)');
  }

  // ----- letreiro do banco -----
  {
    const [x, y, w, h] = REG.recaro;
    g.fillStyle = '#303033'; g.fillRect(x, y, w, h);
    g.fillStyle = '#ecece6'; g.font = 'italic 900 30px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('RECARO', x + w / 2, y + h / 2 + 1);
  }

  // ----- apoio de pés do navegador: chapa de alumínio com furos grandes -----
  {
    const [x, y, w, h] = REG.pisante;
    riscos(g, x, y, w, h, '#a4a8ad', 500, 0.13, rng);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
      const cx = x + 44 + i * 74, cy = y + 40 + j * 70;
      circ(g, cx, cy, 24, '#5d6064'); circ(g, cx + 1.5, cy + 2, 21.5, '#141516');
    }
  }

  // ----- borracha frisada das placas dos calcanhares -----
  {
    const [x, y, w, h] = REG.borracha;
    g.fillStyle = '#0c0c0d'; g.fillRect(x, y, w, h);
    for (let i = 0; i < 48; i++) { g.fillStyle = 'rgba(255,255,255,0.085)'; g.fillRect(x, y + i * 4, w, 1.3); }
    g.strokeStyle = '#b4b7bb'; g.lineWidth = 5; g.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
  }

  // ----- tira de furos ovais da travessa da frente -----
  {
    const [x, y, w, h] = REG.furado;
    g.fillStyle = '#e6e5dd'; g.fillRect(x, y, w, h);
    for (let i = 0; i < 8; i++) {
      const cx = x + 34 + i * 54;
      g.fillStyle = '#8f8f8a'; g.beginPath(); g.ellipse(cx, y + h / 2, 17, 8.5, 0, 0, 7); g.fill();
      g.fillStyle = '#55565a'; g.beginPath(); g.ellipse(cx + 1, y + h / 2 + 1.5, 15, 7, 0, 0, 7); g.fill();
    }
  }

  // ----- descanso do pé esquerdo: chapa preta furada -----
  {
    const [x, y, w, h] = REG.pedal;
    g.fillStyle = '#17181a'; g.fillRect(x, y, w, h);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) circ(g, x + 16 + i * 23 + (j % 2) * 11, y + 14 + j * 23, 5, '#050506');
  }

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// números do computador de rali, atualizados algumas vezes por segundo
function telaHalda() {
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 100;
  const g = cv.getContext('2d');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  let ultimo = '';
  const desenhar = (km) => {
    const a = km.toFixed(2).padStart(6, '0'), b = km.toFixed(1).padStart(6, '0');
    if (a === ultimo) return;
    ultimo = a;
    g.fillStyle = '#0b0908'; g.fillRect(0, 0, 160, 100);
    g.font = 'bold 34px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff7a1c'; g.fillText(a, 80, 30);
    g.fillStyle = '#c85a10'; g.fillText(b, 80, 72);
    t.needsUpdate = true;
  };
  desenhar(0);
  return { textura: t, desenhar };
}

// Banco de concha, pelas medidas da foto de porta aberta. Estações ao longo do assento e do
// encosto: [X e Y do meio do tecido, X e Y da crista das abas, meia largura, X e Y do meio do
// casco por fora]. As abas são fundas (uns 20 cm na altura dos ombros): a crista delas é o
// contorno da frente do banco na foto, e o fundo do casco é o contorno de trás. Em cada estação
// o tecido faz um U por dentro e o casco de kevlar fecha por fora.
const EST_BANCO = [
  [-0.905, 0.530, -0.915, 0.560, 0.238, -0.890, 0.440],
  [-0.960, 0.522, -0.960, 0.568, 0.236, -0.960, 0.440],
  [-1.060, 0.512, -1.055, 0.582, 0.233, -1.060, 0.442],
  [-1.170, 0.503, -1.150, 0.598, 0.230, -1.170, 0.440],
  [-1.270, 0.500, -1.225, 0.620, 0.230, -1.280, 0.430],
  [-1.340, 0.508, -1.275, 0.657, 0.232, -1.365, 0.420],
  [-1.410, 0.535, -1.325, 0.697, 0.236, -1.440, 0.425],
  [-1.452, 0.610, -1.368, 0.745, 0.242, -1.468, 0.585],
  [-1.479, 0.709, -1.400, 0.785, 0.250, -1.518, 0.705],
  [-1.510, 0.7815, -1.424, 0.830, 0.256, -1.552, 0.781],
  [-1.539, 0.851, -1.442, 0.880, 0.260, -1.583, 0.851],
  [-1.555, 0.910, -1.455, 0.930, 0.258, -1.598, 0.912],
  [-1.560, 0.963, -1.468, 0.970, 0.250, -1.602, 0.965],
  [-1.561, 1.020, -1.492, 1.005, 0.228, -1.606, 1.022],
  [-1.566, 1.068, -1.522, 1.040, 0.198, -1.618, 1.070],
  [-1.574, 1.125, -1.541, 1.090, 0.172, -1.648, 1.128],
  [-1.588, 1.178, -1.548, 1.150, 0.160, -1.672, 1.183],
  [-1.606, 1.202, -1.566, 1.207, 0.138, -1.672, 1.208],
];
const NQ = 13, NO = 11;                             // pontos do U de dentro e do casco, por estação
// Por fora o tecido dobra a crista das abas e cobre uma faixa de uns 5 cm (a beira é um rolo estofado);
// daí para trás é o kevlar à mostra. No apoio da cabeça o tecido cobre o lado todo. O casco tem o
// lado quase reto e o fundo arredondado.
const EST_CABECA = 13, QUINA_CASCO = 2.8;
function geometriasBanco(zc, dx, dy) {
  const sobe = (q) => Math.pow(ss(0.45, 1.0, Math.abs(q)), 1.25);
  const pd = [], pf = [];                           // dentro (tecido) e fora (casco)
  EST_BANCO.forEach(([sx, sy, cx, cy, w, kx, ky], i) => {
    for (let j = 0; j < NQ; j++) { const q = -1 + 2 * j / (NQ - 1), a = sobe(q); pd.push(sx + (cx - sx) * a + dx, sy + (cy - sy) * a + dy, zc + w * q); }
    const alt = Math.hypot(cx - sx, cy - sy), f = Math.max(0, 1 - 0.012 / alt);
    const tx = sx + (cx - sx) * f, ty = sy + (cy - sy) * f, fundo = Math.hypot(tx - kx, ty - ky);
    const d1 = i >= EST_CABECA ? 0.86 : Math.min(0.80, (i < 5 ? 0.045 : 0.050) / Math.max(fundo, 0.02));
    const s1 = Math.asin(Math.pow(d1, QUINA_CASCO / 2)) / (Math.PI / 2);
    const passos = [0, s1, s1 + (1 - s1) * 0.3, s1 + (1 - s1) * 0.6, s1 + (1 - s1) * 0.85, 1];
    const ponto = (t, lado) => {
      const a = t * Math.PI / 2, d = Math.pow(Math.sin(a), 2 / QUINA_CASCO), z = Math.pow(Math.cos(a), 2 / QUINA_CASCO);
      pf.push(tx + (kx - tx) * d + dx, ty + (ky - ty) * d + dy, zc + lado * (w + 0.016) * z);
    };
    for (let j = 0; j < 6; j++) ponto(passos[j], 1);
    for (let j = 4; j >= 0; j--) ponto(passos[j], -1);
  });
  const NS = EST_BANCO.length;
  const grade = (pts, n, extra = null) => {
    const idx = [];
    for (let i = 0; i < NS - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(extra ? pts.concat(extra.pts) : pts, 3));
    g.setIndex(extra ? idx.concat(extra.idx) : idx);
    g.computeVertexNormals();
    return g;
  };
  // beiradas: do topo da aba de dentro até o casco, dos dois lados; e os fechos da frente e de cima
  const bp = [], bi = [];
  const P = (arr, i, j, n) => [arr[(i * n + j) * 3], arr[(i * n + j) * 3 + 1], arr[(i * n + j) * 3 + 2]];
  for (let i = 0; i < NS; i++) { bp.push(...P(pd, i, NQ - 1, NQ), ...P(pf, i, 0, NO), ...P(pf, i, NO - 1, NO), ...P(pd, i, 0, NQ)); }
  const b0 = pd.length / 3;
  for (let i = 0; i < NS - 1; i++) { const a = b0 + i * 4; bi.push(a, a + 4, a + 1, a + 1, a + 4, a + 5, a + 2, a + 6, a + 3, a + 3, a + 6, a + 7); }
  const dentro = grade(pd, NQ, { pts: bp, idx: bi });
  // a primeira e a última tira do casco são a faixa de tecido
  const foraTudo = grade(pf, NO), it = foraTudo.index.array, beira = [], casco = [];
  for (let k = 0; k < it.length; k += 6) { const j = (k / 6) % (NO - 1); (j === 0 || j === NO - 2 ? beira : casco).push(...it.slice(k, k + 6)); }
  const parte = (idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', foraTudo.attributes.position); g.setAttribute('normal', foraTudo.attributes.normal); g.setIndex(idx); return g; };
  const fora = parte(casco), dobra = parte(beira);
  // fechos: leque da frente do assento (estação 0) e do alto do encosto (última)
  const fecho = (i, inverte) => {
    const laco = [];
    for (let j = 0; j < NQ; j++) laco.push(P(pd, i, j, NQ));
    for (let j = 0; j < NO; j++) laco.push(P(pf, i, j, NO));
    const c = laco.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / laco.length);
    const pos = [];
    for (let j = 0; j < laco.length; j++) { const a = laco[j], b = laco[(j + 1) % laco.length]; pos.push(...c, ...(inverte ? b : a), ...(inverte ? a : b)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };
  return { dentro, fora, dobra, frente: fecho(0, false), alto: fecho(NS - 1, true) };
}

// Brilho acetinado do couro e do metal anodizado do volante: claro no que olha para cima, escuro
// embaixo, sem reflexo duro.
function materialCetim() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 64);
  f.addColorStop(0, '#f4f4f4'); f.addColorStop(0.35, '#8e8e8e'); f.addColorStop(0.72, '#3a3a3a'); f.addColorStop(1, '#5c5c5c');
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshMatcapMaterial({ matcap: t, vertexColors: true });
}

/**
 * Monta a cabine do quattro. P: parâmetros do carro (lf, hcg, relacaoVolante).
 * Devolve o mesmo que criarCabine: { grupo, atualizar(carro, dt), olho, espelho, relacao, zerarTrip }.
 */
// luz: o que lerLuzAssada devolve para dados/luz/audi_s1_e2.bin (ou nada: luz da conta simples)
export function criarCabineQuattro(P, luz = null) {
  const lf = P.lf, h = P.hcg;
  gradeDaLuz(luz);
  const relacao = P.relacaoVolante || 6.5;
  const grupo = new THREE.Group();
  const M = new Montador(false, luzQuattro, TRAMAS);        // feltro, tecido, borracha e plástico (foscos, com grão)
  const N = new Montador(false, luzQuattro, {}, TRAMA.pintura);        // chapa pintada de branco (grão leve)
  const T = new Montador(true, luzQuattro, {}, TRAMA.painel);         // peças com textura
  const B = new Montador(false, luzQuattro, TRAMAS_BRILHO, TRAMA.metal);        // tinta e metal com brilho (gaiola, cromados)
  B.fino = false;
  const atlas = atlasQuattro();
  const eZ = V(0, 0, 1), eY = V(0, 1, 0), eX = V(1, 0, 0);
  const base = (c, ex, ey) => new THREE.Matrix4().makeBasis(ex, ey, ex.clone().cross(ey)).setPosition(c);
  const em = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  // retângulo qualquer com textura: a, b embaixo (esquerda, direita de quem olha), c, d em cima
  const quadTex = (a, b, c, d, reg, luz = -1, cor = 0xffffff) => {
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(), [u0, v0, u1, v1] = reg;
    const vs = [[a, [u0, v0]], [b, [u1, v0]], [c, [u1, v1]], [d, [u0, v1]]];
    for (const k of [0, 1, 2, 0, 2, 3]) T.vert(vs[k][0], n, cor, vs[k][1], luz);
  };
  // fita chata (cintos): pontos do meio, a direção da largura e a normal de cima
  const fita = (pts, larg, lado, cor, duasFaces = false) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = V(...pts[i]), b = V(...pts[i + 1]), w = lado.clone().multiplyScalar(larg / 2);
      const q = [a.clone().sub(w), a.clone().add(w), b.clone().add(w), b.clone().sub(w)];
      M.quad(q[0], q[1], q[2], q[3], cor);
      if (duasFaces) M.quad(q[3], q[2], q[1], q[0], cor);
    }
  };

  // o para-brisa da malha (reta no meio, recuando para os cantos) e o vidro das janelas de lado
  const PB = MD.parabrisa, incl = (PB.p0[0] - PB.p1[0]) / (PB.p1[1] - PB.p0[1]);
  const xVidro = (Y, z) => PB.p0[0] - (Y - PB.p0[1]) * incl - PB.recuo * Math.pow(Math.min(Math.abs(z), 0.66) / PB.zRecuo, 2);
  const EST = MD.estufa;
  const largEstufa = (X, Y) => {
    const f = Math.min(EST.x.length - 1.001, Math.max(0, (EST.x[0] - X) / 0.05)), i = Math.floor(f);
    const b = EST.base[i] + (EST.base[i + 1] - EST.base[i]) * (f - i);
    const t = Math.min(1, Math.max(0, (Y - EST.cintura) / (EST.teto - EST.cintura)));
    return b - EST.a * t - EST.b * t * t;
  };

  // ---------- painel: tampo de feltro até o vidro e a beira de trás enrolada, branca ----------
  {
    const ZT = 0.635, NT = 26;
    const fila = (z) => {
      const cai = 0.012 * ss(0.50, 0.635, Math.abs(z));
      return [V(-0.694, 1.0365 - cai, z), V(-0.62, 1.031 - cai, z), V(xVidro(1.0, z) - 0.035, 1.006 - cai, z), V(xVidro(0.993 - cai, z) - 0.006, 0.993 - cai, z)];
    };
    for (let i = 0; i < NT; i++) {
      const a = fila(-ZT + i * 2 * ZT / NT), b = fila(-ZT + (i + 1) * 2 * ZT / NT);
      for (let k = 0; k < 3; k++) M.quad(a[k], b[k], b[k + 1], a[k + 1], COR.feltro, eY);
    }
    N.extrudar([[-0.694, 1.004], [-0.708, 1.004], [-0.716, 1.010], [-0.719, 1.020], [-0.716, 1.030], [-0.708, 1.0365], [-0.694, 1.0375]], -ZT, ZT, COR.branco, 50);
    // franja clara do feltro, na junção com a beira branca
    M.caixa(0.006, 0.004, 2 * ZT - 0.02, em(-0.692, 1.0385, 0), 0x77735f, 0.001);
  }

  // ---------- caixa dos instrumentos ----------
  const fi = FACE.incl;
  const uF = eZ.clone(), vF = V(Math.sin(fi), Math.cos(fi), 0), nF = uF.clone().cross(vF);
  const cF = V(...FACE.c);
  const naFace = (u, v, d = 0) => cF.clone().addScaledVector(uF, u).addScaledVector(vF, v).addScaledVector(nF, d);
  {
    const wF = FACE.u1 - FACE.u0, hF = FACE.v1 - FACE.v0, uM = (FACE.u0 + FACE.u1) / 2, vM = (FACE.v0 + FACE.v1) / 2;
    M.caixa(wF, hF, 0.055, base(naFace(uM, vM, -0.0285), uF, vF), COR.caixa, 0.010);
    // à esquerda da caixa, o que a foto mostra: dois conectores creme e um chicote de fios descendo
    for (const [y, z] of [[0.968, -0.602], [0.938, -0.614]]) M.barra([-0.668, y, z], [-0.628, y - 0.004, z - 0.004], 0.011, COR.creme, 8);
    M.tubo([[-0.640, 0.930, -0.600], [-0.622, 0.860, -0.606], [-0.600, 0.800, -0.592], [-0.565, 0.740, -0.570]], 0.0045, 0x3a3a3c, 10, 5);
    // embaixo da caixa: caixas de ligação pretas, um conector amarelo e os chicotes, como na foto
    M.caixa(0.200, 0.120, 0.090, base(V(-0.640, 0.790, -0.330), eZ, eY), 0x0d0d0e, 0.008);
    M.caixa(0.090, 0.060, 0.060, base(V(-0.660, 0.800, -0.480), eZ, eY), 0x111113, 0.006);
    for (let k = 0; k < 4; k++) M.barra([-0.672, 0.760 - k * 0.004, -0.475 + k * 0.012], [-0.700, 0.752 - k * 0.004, -0.470 + k * 0.012], 0.0035, 0xb9a23a, 5);
    M.tubo([[-0.60, 0.74, -0.42], [-0.58, 0.64, -0.46], [-0.52, 0.58, -0.52], [-0.47, 0.52, -0.56]], 0.007, 0x0b0b0c, 10, 5);
    M.tubo([[-0.62, 0.75, -0.25], [-0.56, 0.66, -0.20], [-0.50, 0.60, -0.14]], 0.006, 0x0b0b0c, 8, 5);
    // parafusos da beira branca do painel
    for (const z of [-0.50, -0.09, 0.26]) B.barra([-0.7190, 1.021, z], [-0.7222, 1.021, z], 0.0048, 0xa6a9ad, 8);
    T.placa(naFace(uM, vM, 0.0006), uF, vF, wF, hF, uvDe(REG.face), 0.95);
    for (const [u, v, r] of Object.values(INST)) B.geo(new THREE.TorusGeometry(r - 0.0022, 0.003, 6, r > 0.035 ? 36 : 28), base(naFace(u, v, 0.003), uF, vF), 0x1c1c1e);
    M.caixa(LUZ[2], LUZ[3], 0.014, base(naFace(LUZ[0], LUZ[1], 0.0062), uF, vF), 0x09090a, 0.003);
  }

  // ---------- meio do painel: lâmpada vermelha, mostrador e chaves; difusor; disjuntores e relés ----------
  // (alturas conferidas nas duas fotos de porta aberta: a lâmpada vermelha a 0,947 m do chão)
  const XM = -0.685;                                 // face do meio do painel
  {
    M.caixa(0.380, 0.203, 0.125, base(V(XM + 0.0635, 0.9015, 0.085), eZ, eY), COR.caixa, 0.006);
    const yC = 0.9245, zC = -0.0475;                 // painel de cima do meio (135 x 95 mm)
    T.placa(V(XM - 0.0008, yC, zC), eZ, eY, 0.135, 0.095, uvDe(REG.centro), 0.85);
    T.placa(V(XM - 0.0008, yC - 0.1025, zC), eZ, eY, 0.125, 0.090, uvDe(REG.grade), 0.85);
    T.placa(V(XM - 0.0008, 0.925, 0.125), eZ, eY, 0.220, 0.160, uvDe(REG.disj), 0.85);
    B.geo(new THREE.SphereGeometry(0.0135, 14, 8).scale(0.7, 1, 1), em(XM - 0.004, yC + 0.0225, zC - 0.0375), 0xc8201c);
    B.geo(new THREE.TorusGeometry(0.0215, 0.0026, 6, 24), base(V(XM - 0.003, yC - 0.0165, zC - 0.0225), eZ, eY), 0x1c1c1e);
    for (const [dz, dy, cima] of [[0.0225, -0.0025, 1], [0.0225, -0.0285, -1], [0.0485, -0.0025, -1], [0.0485, -0.0285, 1]]) B.barra([XM - 0.001, yC + dy, zC + dz], [XM - 0.019, yC + dy + cima * 0.007, zC + dz], 0.0022, COR.cromo, 6, 0.003);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) M.barra([XM - 0.0005, 0.983 - j * 0.032, 0.037 + i * 0.035], [XM - 0.011, 0.983 - j * 0.032, 0.037 + i * 0.035], 0.0078, 0x0a0a0b, 8);
    for (let i = 0; i < 5; i++) M.caixa(0.034, 0.036, 0.020, base(V(XM - 0.010, 0.909, 0.042 + i * 0.041), eZ, eY), 0x0b0b0c, 0.003);
    // cilindro cromado preso na beira do painel: ponta fina em cima, pomo preto de lado e a etiqueta
    // vermelha pendurada embaixo
    B.barra([-0.750, 0.905, 0.030], [-0.750, 1.020, 0.030], 0.0155, COR.cromo, 14);
    B.barra([-0.750, 1.020, 0.030], [-0.750, 1.052, 0.030], 0.0085, COR.cromo, 10);
    M.barra([-0.750, 1.052, 0.030], [-0.750, 1.060, 0.030], 0.0105, COR.preto, 10);
    M.geo(new THREE.SphereGeometry(0.0125, 10, 8), em(-0.752, 1.008, 0.004), COR.preto);
    M.caixa(0.040, 0.014, 0.036, base(V(-0.733, 0.995, 0.030), eZ, eY), COR.preto, 0.003);
    M.quad(V(-0.752, 0.903, 0.023), V(-0.752, 0.903, 0.039), V(-0.755, 0.874, 0.042), V(-0.755, 0.874, 0.026), 0xa81a18, V(-1, 0, 0));
    // lado do navegador: parede branca do painel, por trás dos aparelhos
    N.quad(V(-0.600, 0.740, 0.275), V(-0.600, 0.740, 0.635), V(-0.600, 1.004, 0.635), V(-0.600, 1.004, 0.275), COR.branco, V(-1, 0, 0));
    N.quad(V(-0.600, 1.004, 0.275), V(-0.600, 1.004, 0.635), V(-0.694, 1.004, 0.635), V(-0.694, 1.004, 0.275), COR.branco, V(0, -1, 0));
    N.quad(V(-0.600, 1.004, -0.635), V(-0.600, 1.004, -0.570), V(-0.694, 1.004, -0.570), V(-0.694, 1.004, -0.635), COR.branco, V(0, -1, 0));
    N.quad(V(-0.630, 0.800, -0.635), V(-0.630, 0.800, -0.570), V(-0.630, 1.004, -0.570), V(-0.630, 1.004, -0.635), COR.branco, V(-1, 0, 0));
  }

  // ---------- painel inclinado de teclas, chaves vermelhas do corta-corrente e os aparelhos do navegador ----------
  // (o lado do navegador foi medido com as duas fotos: os aparelhos ficam logo abaixo da beira do painel)
  const halda = telaHalda();
  const gHalda = new Montador(true, luzQuattro);
  {
    const vK = V(0.052, 0.160, 0).normalize(), nK = eZ.clone().cross(vK), cK = V(-0.726, 0.720, 0.060);
    M.extrudar([[-0.700, 0.802], [-0.752, 0.640], [-0.720, 0.625], [-0.600, 0.625], [-0.600, 0.802]], -0.052, 0.172, COR.caixa);
    T.placa(cK.clone().addScaledVector(nK, 0.0008), eZ, vK, 0.220, 0.157, uvDe(REG.teclas), 0.80);
    for (const z of [0.010, 0.092]) {
      M.caixa(0.052, 0.015, 0.022, base(V(-0.768, 0.628, z), eZ, vK), 0xd0221c, 0.004);
      M.barra([-0.756, 0.630, z], [-0.738, 0.628, z], 0.006, 0xd0221c, 6);
    }
    // unidade com botão giratório, embaixo dos relés
    M.caixa(0.110, 0.080, 0.090, base(V(-0.655, 0.800, 0.190), eZ, eY), COR.caixa, 0.004);
    T.placa(V(-0.7008, 0.800, 0.190), eZ, eY, 0.110, 0.080, uvDe(REG.unidade), 0.80);
    M.barra([-0.700, 0.804, 0.161], [-0.718, 0.804, 0.161], 0.013, 0x0a0a0b, 12, 0.012);
    // caixa de aletas (dissipador) presa embaixo da beira do painel, com a etiqueta virada para o navegador
    M.caixa(0.135, 0.125, 0.125, base(V(-0.7125, 0.9075, 0.3825), eZ, eY), 0x1d1e21, 0.004);
    T.placa(V(-0.7758, 0.905, 0.3825), eZ, eY, 0.125, 0.075, uvDe(REG.etiqueta), 0.80);
    for (let k = 0; k < 6; k++) M.caixa(0.135, 0.016, 0.004, base(V(-0.765 + k * 0.021, 0.977, 0.3825), eZ, eY), 0x2a2b2e, 0.001);
    // mostradores soltos do lado do navegador e o cilindro preto
    M.caixa(0.070, 0.078, 0.060, base(V(-0.655, 0.953, 0.272), eZ, eY), COR.caixa, 0.004);
    T.placa(V(XM - 0.0012, 0.953, 0.272), eZ, eY, 0.056, 0.056, uvDe(REG.relA), 0.85);
    B.geo(new THREE.TorusGeometry(0.026, 0.0026, 6, 24), base(V(XM - 0.003, 0.953, 0.272), eZ, eY), 0x1c1c1e);
    M.barra([-0.705, 0.745, 0.228], [-0.620, 0.745, 0.228], 0.027, COR.preto, 12);
    T.placa(V(-0.7058, 0.745, 0.228), eZ, eY, 0.050, 0.050, uvDe(REG.relB), 0.85);
    M.barra([-0.725, 0.630, 0.150], [-0.640, 0.622, 0.160], 0.030, 0x0a0a0b, 12);
    // computador de rali: pendurado na beira do painel, de frente para trás e um pouco deitado, com a
    // almofada creme embaixo; o conector branco com os fios fica à direita dele
    const cH = V(-0.775, 0.988, 0.555), nH = V(-0.9848, 0.1736, 0).normalize();
    const exH = eY.clone().cross(nH).normalize(), eyH = nH.clone().cross(exH);
    const LH = 0.185, AH2 = 0.095;                    // face do computador de rali
    M.caixa(LH, AH2, 0.045, base(cH.clone().addScaledVector(nH, -0.0235), exH, eyH), COR.marrom, 0.006);
    T.placa(cH.clone(), exH, eyH, LH, AH2, uvDe(REG.halda), 0.90);
    gHalda.placa(cH.clone().addScaledVector(exH, -0.2727 * LH).addScaledVector(eyH, 0.2202 * AH2).addScaledVector(nH, 0.0012), exH, eyH, 0.303 * LH, 0.2976 * AH2, [0, 0, 1, 1], 1);
    M.caixa(0.115, 0.032, 0.030, base(cH.clone().addScaledVector(exH, -0.028).addScaledVector(eyH, -0.0635).addScaledVector(nH, -0.010), exH, eyH), COR.creme, 0.011);
    M.barra([-0.748, 1.000, 0.500], [-0.714, 1.012, 0.500], 0.010, COR.preto, 6);
    M.caixa(0.016, 0.040, 0.014, em(-0.735, 0.900, 0.640), 0xe6e4da, 0.003);
    for (const dz of [-0.004, 0.004]) M.tubo([[-0.735, 0.918, 0.640 + dz], [-0.720, 0.950, 0.630 + dz], [-0.690, 0.962, 0.615]], 0.0018, 0xe6e4da, 8, 4);
    // cabo espiralado do intercomunicador, que desce do painel até o assoalho
    const esp = [];
    for (let k = 0; k <= 110; k++) { const t = k / 110, a = t * Math.PI * 2 * 15; esp.push(V(-0.715 + 0.10 * t * t + 0.011 * Math.cos(a), 0.830 - 0.500 * t, 0.345 - 0.170 * t + 0.011 * Math.sin(a))); }
    M.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(esp), 170, 0.0032, 4, false), null, 0x0b0b0c);
    // apoio de pés do navegador: chapa de alumínio de furos grandes, com a borda de borracha à esquerda
    {
      const vA = V(0.62, 0.785, 0).normalize(), [ax, ay] = REG.pisante;
      for (const k of [-1, 0, 1]) T.com(TRAMA.metal).placa(V(-0.60, 0.40, 0.370).addScaledVector(vA, k * 0.140), eZ, vA, 0.300, 0.140, uvDe([ax, ay + (k === 0 ? 140 : 0), 300, 140]), -1);
      M.caixa(0.014, 0.420, 0.012, base(V(-0.603, 0.404, 0.214), eZ, vA), 0x0c0c0d, 0.004);
    }
    // extintor deitado atravessado na frente do banco do navegador (corpo vermelho, rótulo prateado)
    // e a chave de roda no assoalho
    {
      const eA = V(-0.880, Y_PISO + 0.047, 0.455), eD = V(-0.842, Y_PISO + 0.047, 0.165).sub(eA), noExt = (t) => eA.clone().addScaledVector(eD, t).toArray();
      B.barra(noExt(0), noExt(0.20), 0.045, COR.vermelho, 14);
      B.barra(noExt(0.20), noExt(0.78), 0.0455, 0xb9bcc0, 14);
      B.barra(noExt(0.78), noExt(0.92), 0.045, COR.vermelho, 14, 0.030);
      M.barra(noExt(0.92), noExt(1.0), 0.016, 0x18191b, 8);
    }
    B.barra([-0.66, Y_PISO + 0.012, 0.22], [-0.80, Y_PISO + 0.012, 0.50], 0.008, 0x6b6f75, 6);
    B.barra([-0.64, Y_PISO + 0.012, 0.42], [-0.80, Y_PISO + 0.012, 0.28], 0.008, 0x6b6f75, 6);
  }

  // ---------- coluna do volante: tubo, sanfona de borracha e as alavancas de seta e limpador ----------
  const eixo = V(-Math.cos(COLUNA), Math.sin(COLUNA), 0);       // do painel para o piloto
  const cimaVol = V(Math.sin(COLUNA), Math.cos(COLUNA), 0);
  const cubo = V(...CUBO);
  const qColuna = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(eZ, cimaVol, eixo));
  const naColuna = (t, lado = 0, sobe = 0) => cubo.clone().addScaledVector(eixo, -t).addScaledVector(eZ, lado).addScaledVector(cimaVol, sobe);
  {
    M.barra(naColuna(0.10).toArray(), naColuna(0.47).toArray(), 0.022, COR.preto, 10);
    // coifa de borracha sanfonada: larga junto do cubo do volante, fina para o lado do painel; cada
    // gomo tem a face de cima mais clara, para o relevo aparecer como na foto
    const gomos = 4, t0 = 0.042, t1 = 0.128;
    for (let k = 0; k < gomos; k++) {
      const f = (i) => t0 + (t1 - t0) * (k + i) / gomos, r = (i) => 0.049 - 0.024 * (k + i) / gomos;
      M.barra(naColuna(f(0)).toArray(), naColuna(f(0.45)).toArray(), r(0) - 0.006, 0x29292c, 18, r(0.45));
      M.barra(naColuna(f(0.45)).toArray(), naColuna(f(1)).toArray(), r(0.45), 0x0b0b0c, 18, r(1) - 0.006);
    }
    M.barra(naColuna(t1).toArray(), naColuna(t1 + 0.012).toArray(), 0.021, 0x1b1b1d, 14);
    // caixa das alavancas e as duas alavancas (seta e limpador), de ponta clara
    M.caixa(0.090, 0.058, 0.050, base(naColuna(0.170), eZ, cimaVol), 0x0e0e0f, 0.012);
    for (const s of [-1, 1]) {
      M.barra(naColuna(0.170, s * 0.042).toArray(), naColuna(0.158, s * 0.150, 0.014).toArray(), 0.0055, 0x151516, 8, 0.0075);
      M.barra(naColuna(0.158, s * 0.150, 0.014).toArray(), naColuna(0.157, s * 0.166, 0.016).toArray(), 0.0080, 0x8a8d91, 8);
    }
  }

  // ---------- assoalho, túnel, parede corta-fogo, soleiras e a traseira ----------
  {
    N.quad(V(-0.44, Y_PISO, -Z_PORTA), V(-1.80, Y_PISO, -Z_PORTA), V(-1.80, Y_PISO, Z_PORTA), V(-0.44, Y_PISO, Z_PORTA), COR.branco, eY);
    N.extrudar([[-0.44, Y_PISO], [-0.44, 0.56], [-0.60, 0.47], [-0.78, 0.415], [-1.30, 0.385], [-1.80, 0.36], [-1.80, Y_PISO]], -0.105, 0.105, COR.branco);
    const NF = 14;
    for (let i = 0; i < NF; i++) {
      const z0 = -Z_PORTA + i * 2 * Z_PORTA / NF, z1 = z0 + 2 * Z_PORTA / NF, xt = (z) => Math.min(-0.50, xVidro(1.0, z) - 0.045);
      N.quad(V(-0.44, Y_PISO, z0), V(-0.44, Y_PISO, z1), V(xt(z1), 1.0, z1), V(xt(z0), 1.0, z0), COR.branco, V(-1, 0, 0));
    }
    for (const s of [-1, 1]) {
      // caixa de roda forrada de isolante dourado, soleira e a lateral atrás da porta
      const z0 = s > 0 ? 0.52 : -Z_PORTA, z1 = s > 0 ? Z_PORTA : -0.43;
      M.extrudar([[-0.44, Y_PISO], [-0.44, 0.66], [-0.52, 0.63], [-0.60, 0.52], [-0.645, 0.38], [-0.655, Y_PISO]], z0, z1, COR.isolante);
      N.extrudar([[-0.47, Y_PISO], [-0.47, 0.425], [-1.80, 0.425], [-1.80, Y_PISO]], s > 0 ? 0.585 : -0.700, s > 0 ? 0.700 : -0.585, COR.branco);
      N.quad(V(-1.635, 0.425, s * Z_PORTA), V(-1.80, 0.425, s * Z_PORTA), V(-1.80, 0.95, s * Z_PORTA), V(-1.635, 0.95, s * Z_PORTA), COR.branco, V(0, 0, -s));
    }
    N.quad(V(-1.80, Y_PISO, -0.70), V(-1.80, 0.78, -0.70), V(-1.80, 0.78, 0.70), V(-1.80, Y_PISO, 0.70), COR.branco, eX);
    N.quad(V(-1.80, 0.78, -0.70), V(-2.90, 0.90, -0.70), V(-2.90, 0.90, 0.70), V(-1.80, 0.78, 0.70), COR.branco, eY);
    // caixa preta embaixo do console, sobre o cavalete branco
    M.caixa(0.20, 0.15, 0.18, em(-0.52, 0.665, 0.06), 0x0b0b0c, 0.006);
    for (const dz of [-0.04, 0.04]) B.barra([-0.50, 0.592, 0.02], [-0.50 + dz * 0.6, 0.505, 0.02 + dz], 0.008, COR.gaiola, 6);
  }

  // ---------- pedais, descanso do pé esquerdo e as placas dos calcanhares ----------
  {
    const vP = V(0.34, 0.94, 0).normalize();
    for (const [z, w, alt] of [[-0.400, 0.055, 0.070], [-0.290, 0.065, 0.070], [-0.175, 0.045, 0.110]]) {
      M.caixa(w, alt, 0.010, base(V(-0.470, 0.415 + alt / 2, z), eZ, vP), 0x2a2b2e, 0.003);
      M.barra([-0.466, 0.44 + alt / 2, z], [-0.446, 0.72, z], 0.007, COR.aco, 6);
    }
    // descanso do pé esquerdo: chapa preta furada, curva, assentada na caixa de roda
    {
      const [px, py] = REG.pedal;
      T.placa(V(-0.630, 0.4525, -0.545), eZ, V(0.306, 0.952, 0), 0.150, 0.150, uvDe([px, py, 144, 144]), -1);
      T.placa(V(-0.5665, 0.5797, -0.545), eZ, V(0.588, 0.809, 0), 0.150, 0.136, uvDe([px, py, 144, 130]), -1);
    }
    // placas dos calcanhares: chapas pretas frisadas de beira de alumínio, elevadas sobre uma armação;
    // a de trás quase deitada e a da frente inclinada, embaixo dos pedais
    for (const z of [-0.400, -0.215]) {
      T.com(TRAMA.liso).placa(V(-0.680, 0.388, z), eZ, V(0.985, 0.174, 0), 0.165, 0.180, uvDe(REG.borracha), -1);
      T.com(TRAMA.liso).placa(V(-0.545, 0.426, z), eZ, V(0.819, 0.574, 0), 0.165, 0.100, uvDe(REG.borracha), -1);
    }
    M.caixa(0.27, 0.125, 0.36, em(-0.66, 0.3075, -0.3075), 0x141415, 0.004);
  }

  // ---------- alavanca de câmbio: sapata no túnel, tubo de baixo, colar fundido, haste cromada e pomo preto ----------
  // (pomo a 0,72 m do chão e colar a 0,58 m, pelas duas fotos)
  {
    const zA = -0.020;
    M.caixa(0.110, 0.030, 0.085, em(-0.890, 0.425, zA), 0x151516, 0.006);
    B.barra([-0.886, 0.435, zA], [-0.878, 0.580, zA], 0.011, 0x8b8e92, 10);
    B.barra([-0.879, 0.568, zA], [-0.877, 0.592, zA], 0.017, COR.aluminio, 12);
    B.barra([-0.877, 0.590, zA], [-0.851, 0.700, zA], 0.0068, COR.cromo, 8);
    B.geo(new THREE.SphereGeometry(0.022, 12, 9).scale(1, 1.25, 1), em(-0.848, 0.722, zA), 0x121213);
    M.barra([-0.846, 0.748, zA], [-0.845, 0.754, zA], 0.006, 0xe8e8e2, 8);
    // braço do colar até a caixa preta do trambulador, e a vareta que segue para a frente
    B.caixa(0.020, 0.022, 0.060, em(-0.876, 0.575, zA + 0.036), COR.aluminio, 0.004);
    M.caixa(0.070, 0.075, 0.045, em(-0.872, 0.560, zA + 0.085), 0x101011, 0.008);
    B.barra([-0.87, 0.47, 0.035], [-0.46, 0.585, 0.045], 0.006, 0x8b8e92, 6);
    B.barra([-1.20, 0.405, 0.0], [-1.27, 0.402, 0.0], 0.018, COR.aluminio, 10);
  }

  // ---------- portas por dentro ----------
  // (medidas na porta do navegador, vista pela foto da porta do piloto aberta)
  for (const s of [-1, 1]) {
    const z = s * Z_PORTA, dentro = V(0, 0, -s);
    N.quad(V(-0.485, 0.425, z), V(-1.635, 0.425, z), V(-1.635, 0.947, z), V(-0.485, 0.947, z), COR.branco, dentro);
    // a faixa de cima do forro é rebaixada e fica na sombra; embaixo dela, o friso
    N.quad(V(-0.500, 0.812, z - s * 0.0008), V(-1.630, 0.812, z - s * 0.0008), V(-1.630, 0.944, z - s * 0.0008), V(-0.500, 0.944, z - s * 0.0008), 0xbdbcb4, dentro);
    N.caixa(1.10, 0.008, 0.010, em(-1.06, 0.812, z - s * 0.004), COR.branco, 0.003);
    N.caixa(1.10, 0.010, 0.012, em(-1.06, 0.705, z - s * 0.004), COR.branco, 0.003);
    N.caixa(1.14, 0.012, 0.044, em(-1.06, 0.952, s * (Z_PORTA + 0.014)), 0xd5d3c8, 0.004);
    // chapa de alumínio com o rasgo de puxar a porta em cima e quatro parafusos embaixo
    M.caixa(0.249, 0.094, 0.004, em(-1.108, 0.878, z - s * 0.003), COR.aluminio, 0.001);
    M.caixa(0.160, 0.020, 0.002, em(-1.108, 0.910, z - s * 0.0055), 0x101012, 0.0005);
    for (const dx of [-0.096, -0.032, 0.032, 0.096]) M.barra([-1.108 + dx, 0.846, z - s * 0.005], [-1.108 + dx, 0.846, z - s * 0.0062], 0.0038, 0x6b6f75, 6);
    // maçaneta preta embutida, deitada
    M.caixa(0.098, 0.051, 0.005, em(-0.883, 0.855, z - s * 0.0025), 0x1a1a1c, 0.001);
    M.caixa(0.072, 0.024, 0.013, em(-0.883, 0.855, z - s * 0.008), 0x0c0c0d, 0.005);
    // difusor redondo de ar no canto da frente, na ponta de um cotovelo dourado
    const cD = V(-0.565, 0.985, s * 0.645), dD = V(OLHO_Q[0] - cD.x, 1.08 - cD.y, s * 0.30 - cD.z).normalize();
    M.geo(new THREE.SphereGeometry(0.043, 14, 10), em(cD.x, cD.y, cD.z), 0x0d0d0e);
    M.barra(cD.clone().addScaledVector(dD, 0.020).toArray(), cD.clone().addScaledVector(dD, 0.050).toArray(), 0.031, 0x050506, 14, 0.034);
    M.barra([-0.49, 0.975, s * 0.675], [-0.545, 0.982, s * 0.655], 0.030, 0xb08a3a, 10);
    // janela corrediça: quadro da folha da frente e os trilhos, de plástico claro, por dentro do vidro
    const nv = (X, Y) => V(X, Y, s * (largEstufa(X, Y) - 0.005));
    const tira = (a, b, larg) => { const A = nv(...a), Bq = nv(...b), d = Bq.clone().sub(A), ey = dentro.clone().cross(d).normalize(); M.caixa(d.length(), larg, 0.004, base(A.clone().add(Bq).multiplyScalar(0.5), d.clone().normalize(), ey), 0xd6d3c6, 0.001); };
    const q = [[-0.951, 0.999], [-1.217, 1.006], [-1.244, 1.213], [-0.975, 1.214]];
    for (let k = 0; k < 4; k++) tira(q[k], q[(k + 1) % 4], 0.013);
    tira([-1.244, 1.214], [-1.520, 1.232], 0.010);
    tira([-1.217, 1.006], [-1.470, 1.011], 0.010);
  }

  // ---------- gaiola branca ----------
  // (medida pela foto da porta aberta: o tubo da frente sobe colado na coluna e chega à quina do teto
  // na altura do alto do para-brisa; os tubos do teto ficam encostados na quina; travessa na frente
  // com a tira de furos ovais; o arco principal vem um pouco para a frente em cima)
  {
    const rT = 0.0225, X_TOPO = -1.675, Y_TOPO = 1.315;
    const xArco = (Y) => X_ARCO + (X_TOPO - X_ARCO) * ss(0.95, 1.30, Y);
    for (const s of [-1, 1]) {
      B.tubo([[-0.530, 0.400, 0.630], [-0.530, 0.800, 0.630], [-0.540, 0.880, 0.626], [-0.580, 0.940, 0.612], [-0.640, 0.990, 0.598], [-0.714, 1.045, 0.585],
        [-0.800, 1.118, 0.565], [-0.883, 1.192, 0.545], [-0.964, 1.262, 0.530], [-1.020, 1.297, 0.523], [-1.100, 1.312, 0.519], [-1.250, 1.316, 0.518],
        [-1.500, 1.316, 0.518], [-1.640, 1.308, 0.516], [-1.690, 1.290, 0.510]].map(([X, Y, Z]) => [X, Y, s * Z]), rT, COR.gaiola, 80, 12);
      // barra da porta e o K (diagonal que desce da coluna até a barra e a que vai dela ao assoalho)
      B.barra([-0.530, 0.535, s * 0.632], [X_ARCO, 0.615, s * 0.640], rT, COR.gaiola, 12);
      B.barra([-0.538, 0.850, s * 0.630], [-0.745, 0.560, s * 0.634], 0.019, COR.gaiola, 10);
      B.barra([-0.745, 0.512, s * 0.634], [-0.640, 0.405, s * 0.640], 0.019, COR.gaiola, 10);
      // tirantes de trás
      B.barra([-1.690, 1.288, s * 0.505], [-2.48, 0.80, s * 0.500], rT, COR.gaiola, 12);
    }
    // travessa da frente e a tira de furos ovais que vai dela ao quadro do para-brisa
    B.barra([-1.077, 1.306, -0.512], [-1.077, 1.306, 0.512], 0.019, COR.gaiola, 10);
    for (const s of [-1, 1]) T.com(TRAMA.metal).placa(V(-1.036, 1.3145, s * 0.235), eZ, V(-0.979, -0.203, 0), 0.47, 0.084, uvDe([576, 608, 288, 52]), -1);
    // arco principal e a diagonal (do alto do lado do piloto ao pé do lado do navegador)
    const arco = [[0.40, -0.645], [0.95, -0.640], [1.15, -0.600], [1.262, -0.550], [1.303, -0.47], [Y_TOPO, -0.26], [Y_TOPO, 0.26], [1.303, 0.47], [1.262, 0.550], [1.15, 0.600], [0.95, 0.640], [0.40, 0.645]];
    B.tubo(arco.map(([Y, Z]) => [xArco(Y), Y, Z]), rT, COR.gaiola, 72, 12);
    B.barra([xArco(1.29), 1.290, -0.47], [X_ARCO, 0.43, 0.61], 0.019, COR.gaiola, 10);
    // barra forrada de espuma preta por cima do navegador (dois pedaços e o anel da ponta), da travessa
    // da frente ao arco, presa nele por uma chapa branca de furo
    B.barra([-1.077, 1.297, 0.28], [-1.640, 1.297, 0.28], 0.016, COR.gaiola, 8);
    M.barra([-1.090, 1.297, 0.28], [-1.318, 1.297, 0.28], 0.0325, 0x0b0b0c, 14);
    M.barra([-1.324, 1.297, 0.28], [-1.600, 1.297, 0.28], 0.0325, 0x0b0b0c, 14);
    M.barra([-1.600, 1.297, 0.28], [-1.624, 1.297, 0.28], 0.037, 0x0b0b0c, 14);
    N.caixa(0.090, 0.110, 0.005, em(-1.665, 1.280, 0.28), COR.branco, 0.001);
    M.barra([-1.665, 1.262, 0.2770], [-1.665, 1.262, 0.2830], 0.015, 0x2c2c2e, 12);
    M.barra([-1.650, 1.238, 0.2772], [-1.650, 1.238, 0.2828], 0.006, 0x2c2c2e, 8);
    // mangueira preta por baixo do tubo do teto do piloto, com a fita preta na ponta da frente
    M.tubo([[-1.135, 1.288, -0.500], [-1.25, 1.293, -0.503], [-1.45, 1.294, -0.503], [-1.63, 1.290, -0.500], [-1.70, 1.270, -0.515]], 0.007, 0x0b0b0c, 18, 6);
    M.barra([-1.120, 1.288, -0.500], [-1.150, 1.289, -0.500], 0.010, 0x0b0b0c, 8);
    // luz de mapa: haste flexível cromada presa junto da chapa, que vem para a frente por baixo da barra
    B.tubo([[-1.612, 1.262, 0.305], [-1.52, 1.256, 0.325], [-1.435, 1.253, 0.330], [-1.281, 1.243, 0.330], [-1.195, 1.232, 0.335]], 0.005, COR.cromo, 28, 6);
    M.barra([-1.195, 1.232, 0.335], [-1.133, 1.213, 0.330], 0.013, 0x0a0a0b, 10, 0.015);
  }

  // ---------- teto: peça redonda com o cabo e os quebra-sóis de espuma creme dobrados para cima ----------
  {
    M.barra([-1.423, 1.343, -0.241], [-1.423, 1.334, -0.241], 0.030, 0xbdbcb4, 16);
    M.barra([-1.423, 1.334, -0.241], [-1.423, 1.324, -0.241], 0.012, 0x0a0a0b, 10);
    M.tubo([[-1.423, 1.328, -0.241], [-1.48, 1.335, -0.215], [-1.58, 1.337, -0.17], [-1.668, 1.333, -0.138]], 0.004, 0x0a0a0b, 12, 5);
    // o do piloto, com o adesivo listrado, encostado no teto; o do navegador, caído na ponta de fora
    M.caixa(0.110, 0.014, 0.330, em(-1.145, 1.329, -0.230), COR.creme, 0.006);
    T.placa(V(-1.145, 1.3215, -0.330), eZ, V(-1, 0, 0), 0.105, 0.085, uvDe(REG.zebra), -1);
    M.caixa(0.130, 0.014, 0.310, new THREE.Matrix4().makeRotationX(0.17).setPosition(-1.160, 1.298, 0.250), COR.creme, 0.006);
    // hastes que prendem os quebra-sóis na travessa
    for (const [z, y] of [[-0.365, 1.327], [-0.095, 1.327], [0.125, 1.317], [0.375, 1.277]]) M.barra([-1.077, 1.312, z], [-1.100, y, z], 0.004, 0x9a9da2, 6);
    M.caixa(0.075, 0.002, 0.150, new THREE.Matrix4().makeRotationX(0.17).setPosition(-1.160, 1.2905, 0.2513), 0x9c9a90, 0.0005);
  }

  // ---------- bancos, cintos e fixações ----------
  for (const [zc, dx, dy] of [[ZP, 0, 0], [ZN, -0.03, -0.08]]) {
    const gb = geometriasBanco(zc, dx, dy);
    M.geo(gb.dentro, null, COR.tecido); M.geo(gb.dobra, null, 0x5a5958); M.geo(gb.frente, null, COR.tecido); M.geo(gb.alto, null, COR.tecido);
    M.geo(gb.fora, null, COR.kevlar);
    const E = (i) => EST_BANCO[i];
    // letreiro nas abas da cabeça
    for (const s of [-1, 1]) { const eL = V(-0.64, 0.77, 0).normalize(); T.com(TRAMA.nada).placa(V(-1.566 + dx, 1.113 + dy, zc + s * 0.1895), eL, V(-s * eL.y, s * eL.x, 0), 0.095, 0.021, uvDe(REG.recaro), -1); }
    // cintos de ombro (com a ombreira amarela), descendo por trás até a traseira; cintos de quadril e a fivela
    for (const s of [-1, 1]) {
      const z = zc + s * 0.072, ptsF = [];
      for (let i = 4; i <= 15; i++) { const [sx, sy, cx, cy] = E(i), l = Math.hypot(cx - sx, cy - sy); ptsF.push([sx + (cx - sx) / l * 0.009 + dx, sy + (cy - sy) / l * 0.009 + dy, z]); }
      for (let i = 0; i < ptsF.length - 1; i++) fita([ptsF[i], ptsF[i + 1]], 0.050, eZ, i >= 6 && i <= 9 ? COR.amarelo : 0xc01a1e);
      fita([[-1.662 + dx, 1.10 + dy, z], [-2.06, 0.80, z + s * 0.02]], 0.050, eZ, 0xc01a1e, true);
      // o cinto de quadril atravessa o casco por um rasgo e desce por fora até o assoalho
      fita([[-1.20 + dx, 0.515 + dy, zc], [-1.245 + dx, 0.530 + dy, zc + s * 0.19]], 0.048, eX, 0xc01a1e, true);
      fita([[-1.262 + dx, 0.500 + dy, zc + s * 0.262], [-1.300 + dx, Y_PISO + 0.03, zc + s * 0.270]], 0.048, eX, 0xc01a1e, true);
      // chapas de alumínio que prendem o banco no trilho
      const yb = Y_PISO + 0.035, yt = 0.475 + dy;
      for (const xc of [-1.03, -1.36]) M.caixa(0.11, yt - yb, 0.006, em(xc + dx, (yb + yt) / 2, zc + s * 0.236), COR.aluminio, 0.002);
      M.caixa(0.60, 0.030, 0.036, em(-1.20 + dx, Y_PISO + 0.020, zc + s * 0.220), 0x9a9da2, 0.004);
    }
    M.barra([-1.20 + dx, 0.512 + dy, zc], [-1.20 + dx, 0.530 + dy, zc], 0.028, 0x1a1a1c, 12);
    M.barra([-1.20 + dx, 0.530 + dy, zc], [-1.20 + dx, 0.533 + dy, zc], 0.016, 0xb89a3a, 10);
  }

  // ---------- retrovisor de dentro, pequeno, no alto do para-brisa ----------
  let espelho = null;
  {
    const c = V(-0.945, 1.272, 0.0), LE = 0.165, AE = 0.046;
    const n = V(OLHO_Q[0], OLHO_Q[1], OLHO_Q[2]).sub(c).normalize();
    const atras = V(-3.0, 1.2, 0).sub(c).normalize();
    const nm = n.clone().add(atras).normalize();
    const xm = eY.clone().cross(nm).normalize().negate(), ym = nm.clone().cross(xm).normalize().negate();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xm.clone().negate(), ym, nm));
    M.caixa(LE + 0.018, AE + 0.012, 0.022, new THREE.Matrix4().compose(c.clone().addScaledVector(nm, -0.014), q, UM), COR.preto, 0.009);
    T.com(TRAMA.nada).placa(c.clone(), xm.clone().negate(), ym, LE, AE, uvDe(REG.espelho), 0.85);
    M.barra([c.x - 0.006, c.y + 0.026, 0], [-0.975, 1.320, 0], 0.007, COR.preto, 6);
    const vidroEsp = new THREE.Mesh(new THREE.PlaneGeometry(LE, AE), new THREE.MeshBasicMaterial({ color: 0xb4b8bc }));
    vidroEsp.position.set(lf + c.x, c.y - h, c.z).addScaledVector(nm, 0.0012);
    vidroEsp.quaternion.copy(q);
    vidroEsp.visible = false;
    grupo.add(vidroEsp);
    espelho = { malha: vidroEsp, pos: V(lf + c.x, c.y - h, c.z), alvo: V(lf - 3.0, 1.2 - h, 0), fov: 9.5, aspecto: LE / AE, perto: 0.03 };
  }

  // ---------- malhas ----------
  const matFosco = texturizar(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const matTex = texturizar(new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas }));
  const malhas = { M: [M, 1.0, matFosco], N: [N, 1.0, matFosco], T: [T, 1.0, matTex], B: [B, 1.25, texturizar(materialBrilho(), 0.3)] };
  for (const [nome, [mont, exposicao, mat]] of Object.entries(malhas)) {
    const malha = new THREE.Mesh(mont.geometria(lf, -h, exposicao, true, luz?.[nome]), mat);
    malha.name = 'luz:' + nome;
    grupo.add(malha);
  }
  grupo.add(new THREE.Mesh(gHalda.geometria(lf, -h, 1), new THREE.MeshBasicMaterial({ map: halda.textura })));

  // ---------- volante: aro grosso de couro, três raios chatos pretos, botão de buzina amarelo ----------
  // (o cubo fica 2,5 cm para dentro do plano do aro; o brilho acetinado não gira com o volante)
  const W = new Montador(false, luzQuattro, TRAMAS);
  const Rr = R_VOL - 0.0155;
  W.geo(new THREE.TorusGeometry(Rr, 0.0155, 12, 72).scale(1, 1, 0.92), null, COR.couro, 1);
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const r0 = 0.036, r1 = Rr - 0.006, fundo = 0.026, comp = Math.hypot(r1 - r0, fundo), inc = Math.atan2(fundo, r1 - r0);
    const sh = new THREE.Shape(); sh.moveTo(-comp / 2, -0.029); sh.lineTo(comp / 2, -0.020); sh.lineTo(comp / 2, 0.020); sh.lineTo(-comp / 2, 0.029); sh.closePath();
    const gR = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 1, curveSegments: 4 });
    const meio = V(Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, -fundo / 2 - 0.002);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -inc, 0)));
    W.geo(gR, new THREE.Matrix4().compose(meio, q, UM), 0x343437, 1);
  }
  W.geo(new THREE.CylinderGeometry(0.046, 0.049, 0.020, 28).rotateX(Math.PI / 2), em(0, 0, -0.031), 0x242426, 1);
  W.geo(new THREE.TorusGeometry(0.0335, 0.0026, 6, 28), em(0, 0, -0.0205), 0x9a9da2, 1);
  const giro = new THREE.Group();
  giro.add(new THREE.Mesh(W.geometria(0, 0, 1, false), texturizar(materialCetim(), 0.6)));
  {
    const b = new THREE.CircleGeometry(0.031, 24);
    const [u0, v0, u1, v1] = uvDe(REG.buzina);
    const uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    b.translate(0, 0, -0.0200);
    giro.add(new THREE.Mesh(b, new THREE.MeshBasicMaterial({ map: atlas, color: 0xb4b4b4 })));
  }
  const volante = new THREE.Group();
  volante.position.set(lf + cubo.x, cubo.y - h, cubo.z);
  volante.quaternion.copy(qColuna);
  volante.add(giro);
  grupo.add(volante);

  // ---------- ponteiros (conta-giros, turbo e velocímetro) e a lâmpada laranja ----------
  const quadro = new THREE.Group();
  quadro.position.set(lf + cF.x, cF.y - h, cF.z);
  quadro.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(uF, vF, nF));
  grupo.add(quadro);
  const ponteiro = ([u, v], raiz, comp, larg, cor) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-larg, raiz, 0, larg, raiz, 0, larg * 0.4, comp, 0, -larg, raiz, 0, larg * 0.4, comp, 0, -larg * 0.4, comp, 0], 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cor }));
    m.position.set(u, v, 0.0022);
    quadro.add(m);
    return m;
  };
  const pGiro = ponteiro(INST.giros, 0.0075, 0.0300, 0.0013, 0xe6f23a);
  const pTurbo = ponteiro(INST.turbo, -0.004, 0.0205, 0.0009, 0xf0301c);
  const pVeloc = ponteiro(INST.veloc, -0.006, 0.0300, 0.0011, 0xf0301c);
  const matLente = new THREE.MeshBasicMaterial({ map: atlas, color: 0x6a5a48 });
  {
    const gl = new THREE.PlaneGeometry(0.057, 0.027), [u0, v0, u1, v1] = uvDe(REG.lente), uv = gl.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    const lente = new THREE.Mesh(gl, matLente);
    lente.position.set(LUZ[0], LUZ[1], 0.0138);
    quadro.add(lente);
  }

  let trip = 0, tempoTela = 0, piscar = 0;
  return {
    grupo,
    olho: [lf + OLHO_Q[0], OLHO_Q[1] - h, OLHO_Q[2]],
    espelho,
    relacao,
    zerarTrip() { trip = 0; },
    atualizar(carro, dt) {
      giro.rotation.z = -(carro.dir || 0) * relacao;
      const rpm = Math.min(9400, Math.max(800, carro.rpm || 0));
      pGiro.rotation.z = (150 - 30 * rpm / 1000) * RAD;
      const bar = Math.min(2.5, -0.6 + 2.4 * (carro.motor ? carro.motor.boost : 0) * Math.min(1, (carro.entrada?.acelerador ?? 1) + 0.3));
      pTurbo.rotation.z = (80 - (bar >= 0 ? 84 : 69) * bar) * RAD;
      const kmh = Math.min(260, Math.abs(carro.velFrente || 0) * 3.6);
      pVeloc.rotation.z = (135 - 270 * kmh / 260) * RAD;
      // a lâmpada laranja grande faz de luz de troca: acende perto do corte e pisca em cima dele
      piscar += dt;
      const acesa = carro.rpm > 7800 && (carro.rpm < 8100 || Math.floor(piscar * 12) % 2 === 0);
      matLente.color.setHex(acesa ? 0xffffff : 0x6a5a48);
      trip += Math.abs(carro.velFrente || 0) * dt;
      tempoTela += dt;
      if (tempoTela > 0.25) { tempoTela = 0; halda.desenhar(trip / 1000); }
    },
  };
}
