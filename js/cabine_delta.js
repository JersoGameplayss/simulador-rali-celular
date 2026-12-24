// Cabine do Lancia Delta HF Integrale Evoluzione de fábrica (Grupo A, 1992), feita
// pelas fotos do carro da Martini (porta do piloto aberta) e, para o formato do
// painel, pelas fotos do Delta de rua, que usa a mesma peça.
//
// O que existe no carro e está aqui:
// - o painel de série, preto e fosco: tampo fundo até o para-brisa e a moldura
//   comprida com aba, que vai da saída de ar da esquerda até o meio do carro;
// - dentro da moldura, no lugar dos instrumentos: chapa de fibra de carbono com
//   três luzes de aviso à esquerda e, na frente do piloto, o mostrador de cristal
//   líquido: o conta-giros é um arco que sobe da esquerda e deita para a direita
//   (1 a 8 mil rpm), com barras ao lado; no meio, chapa preta com o nome do carro,
//   um mostrador pequeno do turbo de números cor de laranja e as duas chaves
//   compridas do interfone;
// - à direita da moldura, a chapa de aço dos disjuntores (fileiras cheias em cima,
//   lugares vagos embaixo, botão vermelho de partida) e a caixa preta com aba dos
//   computadores do navegador, de cristal líquido claro, com o aparelho menor embaixo;
// - no console: um aparelho de mostrador vermelho, o comando de ar de série com os
//   três botões redondos e o registro de latão;
// - volante Momo de camurça, três raios pretos, a marca amarela no alto do aro e o
//   botão de buzina redondo; alavanca de seta à esquerda;
// - alavanca de câmbio alta: sapata de alumínio no túnel, coifa de borracha, haste
//   fina com o colar e o pomo preto de bola;
// - pedais e descanso do pé de alumínio furado; extintor prateado no assoalho do
//   navegador; bancos de concha de tecido cinza; forro das portas de tecido
//   listrado e embaixo a chapa de kevlar; gaiola de tubos cinza-prata.
//
// Coordenadas: as de perfil do carro (X a partir do eixo dianteiro, frente +; Y
// do chão; Z para a direita). O volante fica à esquerda; o eixo do piloto (banco,
// volante e mostrador) é Z = -0,33. A luz é assada nos vértices.
// O mostrador fica baixo, atrás do volante (o piloto senta bem à frente): a cabine pede
// à câmera de dentro que olhe 7 graus para baixo (olhar), em vez dos 3 dos outros carros.

import * as THREE from 'three';
import { MEDIDAS_DELTA as MD } from './malha_delta.js';
import { Montador, gradeDaLuz, V, UM, rotulo, riscos, parafuso, texturizar, materialBrilho } from './cabine.js';
import { TRAMA } from './trama.js';

const RAD = Math.PI / 180;
const ZP = -0.33;                                   // eixo do piloto
const ZN = 0.33;                                    // eixo do navegador
// (na foto de lado do carro de fábrica o piloto senta bem à frente: a cabeça fica uns 25 cm antes da
// coluna do meio e as mãos no volante a 0,86 m do eixo dianteiro)
export const OLHO_D = [-1.22, 1.185, ZP];           // olhos do piloto
const CUBO = [-0.890, 0.865, ZP];                   // centro do aro do volante (o conta-giros aparece por cima do cubo)
const COLUNA = 22 * RAD;                            // inclinação da coluna sobre a horizontal
const R_VOL = 0.175;                                // volante de 35 cm
const X_ARCO = -1.60;                               // arco principal da gaiola, atrás da coluna do meio
const Y_PISO = 0.250;
const Z_PORTA = 0.700;                              // forro das portas
const Z_PAINEL = 0.690;                             // pontas do painel
// moldura dos instrumentos: de Z_Q0 a Z_Q1; a face de dentro, com o centro do conta-giros, a
// inclinação (o alto para a frente) e a meia altura
const Z_Q0 = -0.520, Z_Q1 = 0.115;
const FACE = { c: [-0.710, 0.868, ZP], incl: 6 * RAD, meiaAlt: 0.070 };
const QUADRO = [-0.185, 0.210];                     // chapa de carbono: u de ponta a ponta (a partir do eixo do volante)
const CENTRO = [0.225, 0.440];                      // chapa preta do meio
const LCD = { u0: -0.108, u1: 0.058, v0: -0.030, v1: 0.042 };   // janela do mostrador de cristal líquido
const CHAVES = [0.300, 0.346];                      // as duas chaves compridas do interfone (u)
const TURBO = [0.2725, -0.025, 0.027];              // mostrador pequeno do meio: u, v e raio
const LAMPADA = [0.090, 0.016, 0.010];              // lâmpada de troca de marcha
const BAR = (b) => 225 - 90 * (b + 1);              // ângulo do mostrador do turbo (-1 a 2 bar)

const COR = {
  painel: 0x1a1a1c, plastico: 0x121213, preto: 0x0b0b0c, borracha: 0x0f0f10, piso: 0x8b8d90, chapa: 0xa7a9ac, gaiola: 0x8e9194,
  aluminio: 0xaeb1b5, aco: 0x6b6f75, cromo: 0xd6dade, tecido: 0x646870, aba: 0x3d4046, casco: 0x151517, kevlar: 0x6a5030,
  camurca: 0x2a2a2c, amarelo: 0xe6c21a, latao: 0xb9933a, cinto: 0x1b3f9c, vermelho: 0xb5141c, forro: 0x2f3034,
};
// de que é feita cada cor (o que não está aqui é plástico liso; na chapa, tinta; no que brilha, metal)
const TRAMAS = {
  [COR.painel]: TRAMA.flocado, [COR.plastico]: TRAMA.plastico, [COR.preto]: TRAMA.plastico, [COR.tecido]: TRAMA.malha, [COR.aba]: TRAMA.malha, [COR.forro]: TRAMA.malha,
  [COR.kevlar]: TRAMA.kevlar, [COR.aluminio]: TRAMA.metal, [COR.aco]: TRAMA.metal, 0x8b8e92: TRAMA.metal, 0x9a9da2: TRAMA.metal, [COR.camurca]: TRAMA.camurca,
  [COR.cinto]: TRAMA.cinto, 0x121214: TRAMA.cinto, [COR.gaiola]: TRAMA.pintura, [COR.vermelho]: TRAMA.pintura, [COR.amarelo]: TRAMA.camurca,
};
const TRAMAS_BRILHO = { ...TRAMAS, 0x1c1c1e: TRAMA.liso };
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Luz que chega a um ponto da cabine quando não há luz assada: para-brisa, janelas, vidro de trás
// e a luz rebatida; embaixo do painel quase só a rebatida.
function luzDelta(X, Y, Z, nx, ny, nz) {
  const sob = X > -0.82 ? 1 - ss(0.88, 0.97, Y) : 0;
  const vF = (1 - 0.9 * sob) * ss(0.28, 0.98, Y);
  let L = 0.95 * Math.max(0, 0.74 * nx + 0.67 * ny) * vF;
  const vL = ss(0.60, 1.0, Y) * (1 - 0.6 * sob);
  L += 0.45 * Math.max(0, 0.9 * nz + 0.42 * ny) * vL;
  L += 0.45 * Math.max(0, -0.9 * nz + 0.42 * ny) * vL;
  L += 0.25 * Math.max(0, -0.55 * nx + 0.83 * ny) * ss(0.5, 1.1, Y);
  L += (0.20 + 0.11 * ss(0.30, 1.2, Y)) * (1 - 0.5 * sob);
  L = 1.12 * (1 - Math.exp(-L / 0.85));
  return [L, 0.05 * Math.pow(Math.max(0, ny), 6) * vF];
}

// ---------- texturas (desenhadas uma vez) ----------
const AW = 1024, AH = 1024;
const REG = {
  quadro: [0, 0, 646, 228], trip: [768, 0, 256, 128], teclado: [768, 136, 192, 72],
  centro: [0, 236, 344, 224], fusiveis: [352, 236, 280, 288], visor: [640, 236, 256, 64], ar: [640, 308, 256, 128],
  buzina: [904, 236, 96, 96], espelho: [640, 444, 264, 64], momo: [904, 340, 112, 28], banco: [904, 376, 112, 28],
  tecido: [0, 532, 512, 200], furado: [520, 532, 192, 192], grade: [720, 532, 128, 96],
};
const uvDe = ([x, y, w, h]) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];
const circ = (g, x, y, r, cor) => { g.fillStyle = cor; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const linha = (g, x0, y0, x1, y1, larg, cor) => { g.strokeStyle = cor; g.lineWidth = larg; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const polar = (cx, cy, r, graus) => [cx + r * Math.cos(graus * RAD), cy - r * Math.sin(graus * RAD)];

// trama de fibra de carbono (sarja 2 x 2)
function carbono(g, x, y, w, h, t = 5) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#0c0d0f'; g.fillRect(x, y, w, h);
  for (let j = 0; j * t < h; j++) for (let i = 0; i * t < w; i++) {
    const k = (i + j) % 4 < 2;
    const gr = k ? g.createLinearGradient(x + i * t, 0, x + (i + 1) * t, 0) : g.createLinearGradient(0, y + j * t, 0, y + (j + 1) * t);
    gr.addColorStop(0, k ? '#17181b' : '#0a0b0c'); gr.addColorStop(0.5, k ? '#2f3136' : '#1a1b1e'); gr.addColorStop(1, k ? '#17181b' : '#0a0b0c');
    g.fillStyle = gr; g.fillRect(x + i * t, y + j * t, t, t);
  }
  g.restore();
}

// aro e fundo preto de um instrumento; devolve o raio do mostrador
function rosto(g, cx, cy, R) {
  circ(g, cx, cy, R, '#050506');
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#55575b'); aro.addColorStop(0.35, '#1a1b1d'); aro.addColorStop(1, '#2b2c2f');
  g.strokeStyle = aro; g.lineWidth = R * 0.07; g.beginPath(); g.arc(cx, cy, R * 0.95, 0, 7); g.stroke();
  const F = R * 0.89;
  const fundo = g.createRadialGradient(cx, cy - F * 0.5, F * 0.1, cx, cy, F);
  fundo.addColorStop(0, '#171718'); fundo.addColorStop(1, '#09090a');
  circ(g, cx, cy, F, fundo);
  return F;
}

function atlasDelta() {
  const cv = document.createElement('canvas'); cv.width = AW * 2; cv.height = AH * 2;
  const g = cv.getContext('2d'); g.scale(2, 2);
  let s = 9173; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  g.fillStyle = '#0f0f10'; g.fillRect(0, 0, AW, AH);
  const sombraDeCima = (x, y, w, h, forca = 0.6) => {
    const sb = g.createLinearGradient(0, y, 0, y + h * 0.55);
    sb.addColorStop(0, `rgba(0,0,0,${forca})`); sb.addColorStop(0.5, `rgba(0,0,0,${forca * 0.25})`); sb.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sb; g.fillRect(x, y, w, h * 0.55);
  };
  const tecla = (x, y, w, h, cor = '#141416') => {
    g.fillStyle = '#050506'; g.fillRect(x - 1, y - 1, w + 2, h + 2);
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#2c2d30'); gr.addColorStop(0.5, cor); gr.addColorStop(1, '#0a0a0b');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  };

  // ----- chapa de carbono da moldura (395 x 140 mm): luzes de aviso, moldura do mostrador e a lâmpada -----
  {
    const [x, y, w, h] = REG.quadro, e = w / (QUADRO[1] - QUADRO[0]);
    const X = (u) => x + (u - QUADRO[0]) * e, Y = (v) => y + (FACE.meiaAlt - v) * e;
    carbono(g, x, y, w, h, 5);
    const CL = '#d8d2c0';
    // luz de aviso: quadrado marrom acinzentado com o desenho claro
    const aviso = (u, v, desenho) => {
      const tx = X(u), ty = Y(v), tw = 0.034 * e, th = 0.030 * e, cx = tx + tw / 2, cy = ty + th / 2;
      g.fillStyle = '#070708'; g.fillRect(tx - 2, ty - 2, tw + 4, th + 4);
      const gr = g.createLinearGradient(0, ty, 0, ty + th);
      gr.addColorStop(0, '#5e564c'); gr.addColorStop(1, '#3b352f'); g.fillStyle = gr; g.fillRect(tx, ty, tw, th);
      g.strokeStyle = CL; g.fillStyle = CL; g.lineWidth = 1.6;
      if (desenho === 'bateria') {
        g.strokeRect(cx - 11, cy - 5, 22, 13); g.fillRect(cx - 8, cy - 9, 5, 4); g.fillRect(cx + 3, cy - 9, 5, 4);
        linha(g, cx - 8, cy + 1, cx - 3, cy + 1, 1.4, CL); linha(g, cx + 3, cy + 1, cx + 8, cy + 1, 1.4, CL); linha(g, cx + 5.5, cy - 1.5, cx + 5.5, cy + 3.5, 1.4, CL);
      }
      if (desenho === 'oleo') {
        g.beginPath(); g.moveTo(cx - 13, cy - 3); g.lineTo(cx - 6, cy); g.lineTo(cx - 6, cy + 7); g.lineTo(cx + 6, cy + 7); g.lineTo(cx + 13, cy - 3); g.lineTo(cx + 2, cy - 1); g.lineTo(cx - 3, cy - 1); g.stroke();
        circ(g, cx + 15, cy + 4, 1.7, CL);
      }
      if (desenho === 'agua') {
        linha(g, cx, cy - 11, cx, cy + 2, 1.8, CL); circ(g, cx, cy + 3, 3.2, CL);
        for (const k of [-8, -4]) linha(g, cx, cy + k, cx + 5, cy + k, 1.4, CL);
        g.strokeStyle = CL; g.lineWidth = 1.4;
        for (const k of [8, 11.5]) { g.beginPath(); g.moveTo(cx - 12, cy + k); g.quadraticCurveTo(cx - 6, cy + k - 3.5, cx, cy + k); g.quadraticCurveTo(cx + 6, cy + k + 3.5, cx + 12, cy + k); g.stroke(); }
      }
    };
    // bloco das três luzes, à esquerda
    g.fillStyle = 'rgba(150,150,150,0.20)'; g.fillRect(X(-0.181), Y(0.066), 0.050 * e, 0.132 * e);
    g.strokeStyle = '#08080a'; g.lineWidth = 1.5; g.strokeRect(X(-0.181), Y(0.066), 0.050 * e, 0.132 * e);
    aviso(-0.176, 0.056, 'bateria'); aviso(-0.170, 0.016, ''); aviso(-0.176, -0.024, 'oleo');
    // moldura preta do mostrador (a tela é uma peça à parte, que muda), com dois ilhoses à esquerda
    g.fillStyle = '#050506'; g.fillRect(X(LCD.u0 - 0.016), Y(LCD.v1 + 0.006), (LCD.u1 - LCD.u0 + 0.022) * e, (LCD.v1 - LCD.v0 + 0.012) * e);
    for (const v of [LCD.v1 - 0.006, LCD.v0 + 0.006]) { circ(g, X(LCD.u0 - 0.008), Y(v), 5.2, '#8d9094'); circ(g, X(LCD.u0 - 0.008), Y(v), 3.2, '#0a0a0b'); }
    // lâmpada de troca (a lente é uma peça à parte, que acende), luz da água e a faixa clara da direita
    circ(g, X(LAMPADA[0]), Y(LAMPADA[1]), (LAMPADA[2] + 0.004) * e, '#060607');
    aviso(0.116, 0.040, 'agua');
    g.fillStyle = 'rgba(170,170,170,0.22)'; g.fillRect(X(0.162), Y(0.066), 0.036 * e, 0.132 * e);
    for (const [u, v] of [[-0.130, 0.062], [0.204, 0.062], [0.204, -0.062], [0.080, -0.062], [-0.130, -0.062]]) parafuso(g, X(u), Y(v), 2.6);
    sombraDeCima(x, y, w, h, 0.75);
  }

  // ----- chapa preta do meio (215 x 140 mm): chaves do interfone, o nome, o mostrador do turbo e botões -----
  {
    const [x, y, w, h] = REG.centro, e = w / (CENTRO[1] - CENTRO[0]);
    const X = (u) => x + (u - CENTRO[0]) * e, Y = (v) => y + (FACE.meiaAlt - v) * e;
    g.fillStyle = '#060607'; g.fillRect(x, y, w, h);
    const br = g.createLinearGradient(x, y, x + w, y + h);
    br.addColorStop(0, '#303236'); br.addColorStop(0.4, '#151517'); br.addColorStop(0.65, '#27282b'); br.addColorStop(1, '#101012');
    g.fillStyle = br; g.fillRect(x + 7, y + 7, w - 14, h - 14);
    g.strokeStyle = '#4a4c50'; g.lineWidth = 1; g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    // mostrador pequeno do turbo: fundo preto e números cor de laranja, de -1 a 2 bar
    const cx = X(TURBO[0]), cy = Y(TURBO[1]), F = rosto(g, cx, cy, TURBO[2] * e), LAR = '#f08a2c';
    for (let i = 0; i <= 30; i++) {
      const b = -1 + i * 0.1, maior = i % 5 === 0;
      const [x0, y0] = polar(cx, cy, F * 0.97, BAR(b)), [x1, y1] = polar(cx, cy, F * (maior ? 0.76 : 0.87), BAR(b));
      linha(g, x0, y0, x1, y1, maior ? 1.7 : 0.8, b >= 1.5 ? '#f0402c' : LAR);
    }
    for (const [b, tx0] of [[-1, '-1'], [0, '0'], [1, '1'], [2, '2']]) { const [tx, ty] = polar(cx, cy, F * 0.52, BAR(b)); rotulo(g, tx0, tx, ty, F * 0.24, LAR, 'normal'); }
    rotulo(g, 'bar', cx, cy + F * 0.55, F * 0.20, LAR, 'normal');
    circ(g, cx, cy, F * 0.14, '#060607');
    // bases das duas chaves compridas (as alavancas são peças) e as etiquetas em volta
    for (const u of CHAVES) { circ(g, X(u), Y(0.038), 7.5, '#3a3c40'); circ(g, X(u), Y(0.038), 5, '#c9ccd0'); }
    rotulo(g, 'OFF', X(CHAVES[0] - 0.024), Y(0.046), 6, '#e6e6e2', 'normal'); rotulo(g, 'PILOTA', X(CHAVES[0] + 0.004), Y(0.056), 6, '#e6e6e2', 'normal');
    rotulo(g, 'INTERFONO', X(CHAVES[1] + 0.002), Y(0.057), 6, '#e6e6e2', 'normal'); rotulo(g, 'RADIO', X(CHAVES[1] + 0.006), Y(0.022), 6, '#e6e6e2', 'normal');
    // nome do carro, luz verde e a chave pequena
    g.font = 'italic bold 25px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e8e8e4'; g.fillText('LANCIA', X(0.362), Y(-0.008));
    circ(g, X(0.316), Y(-0.036), 5, '#26272a'); circ(g, X(0.316), Y(-0.036), 3.2, '#3bd04a');
    circ(g, X(0.332), Y(-0.046), 6, '#3a3c40'); circ(g, X(0.332), Y(-0.046), 3.6, '#c9ccd0');
    for (const [u, v] of [[0.236, 0.058], [0.429, 0.058], [0.236, -0.058], [0.429, -0.058], [0.429, 0.020]]) parafuso(g, X(u), Y(v), 3.4);
    sombraDeCima(x, y, w, h, 0.7);
  }

  // ----- chapa dos disjuntores (175 x 180 mm): botão de partida em cima, cinco fileiras de disjuntores e os lugares vagos embaixo -----
  {
    const [x, y, w, h] = REG.fusiveis;
    const aco = g.createLinearGradient(x, y, x + w, y + h);
    aco.addColorStop(0, '#585b5f'); aco.addColorStop(0.35, '#3a3d40'); aco.addColorStop(0.6, '#676a6e'); aco.addColorStop(1, '#34373a');
    g.fillStyle = aco; g.fillRect(x, y, w, h);
    riscos(g, x, y, w, h, 'rgba(0,0,0,0)', 420, 0.10, rng);
    g.strokeStyle = '#2e3033'; g.lineWidth = 1.5; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    // faixa de cima: etiquetas do botão vermelho e das chaves (as peças são à parte)
    g.fillStyle = '#17181a'; g.fillRect(x + 12, y + 8, w - 24, 44);
    ['', 'AVVIAMENTO', '', 'POMPA', 'VENT'].forEach((tx0, i) => { if (tx0) rotulo(g, tx0, x + 36 + i * 52, y + 45, 5.5, '#e6e6e2', 'normal'); });
    for (const i of [1, 3, 4]) { circ(g, x + 36 + i * 52, y + 26, 8, '#3a3c40'); circ(g, x + 36 + i * 52, y + 26, 5.2, i === 1 ? '#5a1210' : '#c9ccd0'); }
    for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) {
      const bx = x + 24 + i * 40, by = y + 62 + j * 32, cheio = j < 4 || (j === 4 && i > 2);
      if (cheio) {
        g.fillStyle = '#060607'; g.fillRect(bx - 1, by - 1, 34, 26);
        const gr = g.createLinearGradient(0, by, 0, by + 24);
        gr.addColorStop(0, '#2b2c2f'); gr.addColorStop(1, '#0e0e10');
        g.fillStyle = gr; g.fillRect(bx, by, 32, 24);
        g.fillStyle = '#d8d8d2'; g.fillRect(bx + 5, by + 3, 22, 6);
        g.fillStyle = '#060607'; g.fillRect(bx + 12, by + 12, 8, 8);
        g.fillStyle = '#1f2022'; g.fillRect(bx + 13.5, by + 13.5, 5, 5);
      } else {
        circ(g, bx + 16, by + 8, 5.5, '#08080a');
        g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(bx + 16, by + 8, 5.5, 0.4, 2.6); g.stroke();
        g.fillStyle = 'rgba(15,15,16,0.85)'; g.fillRect(bx + 3, by + 16, 26, 8);
        g.fillStyle = '#d8d8d2'; g.fillRect(bx + 6, by + 19, 20, 1.6);
      }
    }
    for (const [dx, dy] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8], [8, h / 2], [w - 8, h / 2]]) parafuso(g, x + dx, y + dy, 3.4);
  }

  // ----- computador do navegador (200 x 100 mm): caixa preta, a janela (a tela é uma peça à parte) e teclas -----
  {
    const [x, y, w, h] = REG.trip;
    g.fillStyle = '#0d0d0e'; g.fillRect(x, y, w, h);
    g.fillStyle = '#050606'; g.fillRect(x + 9, y + 5, w - 18, 96);
    for (let i = 0; i < 6; i++) tecla(x + 16 + i * 38, y + 107, 32, 15, i === 0 ? '#7a1814' : '#1a1b1d');
  }
  // ----- aparelho menor embaixo dele (140 x 52 mm): janela apagada e botões redondos de cor -----
  {
    const [x, y, w, h] = REG.teclado;
    g.fillStyle = '#151516'; g.fillRect(x, y, w, h);
    g.fillStyle = '#060707'; g.fillRect(x + 8, y + 9, 70, 26);
    g.fillStyle = '#23261f'; g.fillRect(x + 11, y + 12, 64, 20);
    const cores = ['#e4e4e0', '#2f6fd0', '#e4e4e0', '#2fae58', '#e4e4e0', '#d03a2c', '#e4e4e0', '#2f6fd0'];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const cx = x + 96 + i * 24, cy = y + 16 + j * 22; circ(g, cx, cy, 8, '#050506'); circ(g, cx, cy, 6, cores[j * 4 + i]); }
    for (let i = 0; i < 4; i++) { circ(g, x + 16 + i * 19, y + h - 9, 5.5, '#050506'); circ(g, x + 16 + i * 19, y + h - 9, 4, i % 2 ? '#2f6fd0' : '#e4e4e0'); }
  }
  // ----- aparelho de mostrador vermelho (180 x 45 mm) -----
  {
    const [x, y, w, h] = REG.visor;
    g.fillStyle = '#0c0c0d'; g.fillRect(x, y, w, h);
    const v = g.createLinearGradient(0, y + 10, 0, y + h - 10);
    v.addColorStop(0, '#d4443a'); v.addColorStop(1, '#a8241e');
    g.fillStyle = v; g.fillRect(x + 14, y + 10, 118, h - 20);
    g.fillStyle = 'rgba(60,0,0,0.55)';
    for (let i = 0; i < 4; i++) g.fillRect(x + 20 + i * 29, y + 16, 22, h - 32);
    for (let i = 0; i < 4; i++) tecla(x + 142 + (i % 2) * 54, y + 9 + Math.floor(i / 2) * 25, 46, 19);
  }
  // ----- comando de ar de série (200 x 100 mm): corrediças em cima e o lugar dos três botões -----
  {
    const [x, y, w, h] = REG.ar;
    g.fillStyle = '#131314'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 2; k++) {
      g.fillStyle = '#050506'; g.fillRect(x + 22, y + 13 + k * 15, w - 44, 5);
      g.fillStyle = '#3c3d40'; g.fillRect(x + 60 + k * 70, y + 9 + k * 15, 16, 13);
    }
    g.fillStyle = '#2a5fc0'; g.fillRect(x + 22, y + 34, 60, 2.5); g.fillStyle = '#c0302a'; g.fillRect(x + w - 82, y + 34, 60, 2.5);
    for (let i = 0; i < 3; i++) {
      const cx = x + 51 + i * 77, cy = y + 70;
      circ(g, cx, cy, 25, '#060607');
      for (let k = 0; k < 9; k++) { const [tx, ty] = polar(cx, cy, 29, 210 - k * 30); circ(g, tx, ty, 1.3, '#c9c9c4'); }
    }
  }
  // ----- botão da buzina: preto, com um escudo simples de aro prateado -----
  {
    const [x, y, w, h] = REG.buzina, cx = x + w / 2, cy = y + h / 2;
    circ(g, cx, cy, 48, '#0b0b0c'); circ(g, cx, cy, 40, '#1b1b1d'); circ(g, cx, cy, 36, '#0e0e0f');
    g.strokeStyle = '#b9bcc0'; g.lineWidth = 2.4; g.beginPath();
    g.moveTo(cx - 15, cy - 17); g.lineTo(cx + 15, cy - 17); g.lineTo(cx + 15, cy + 2); g.quadraticCurveTo(cx + 13, cy + 16, cx, cy + 21); g.quadraticCurveTo(cx - 13, cy + 16, cx - 15, cy + 2); g.closePath(); g.stroke();
    g.beginPath(); g.arc(cx, cy - 1, 8.5, 0, 7); g.stroke();
    linha(g, cx - 8.5, cy - 1, cx + 8.5, cy - 1, 2, '#b9bcc0'); linha(g, cx, cy - 9.5, cx, cy + 7.5, 2, '#b9bcc0');
  }
  // ----- retrovisor de dentro (pintado; ao vivo na cabine) -----
  {
    const [x, y, w, h] = REG.espelho;
    g.fillStyle = '#16171a'; g.fillRect(x, y, w, h);
    const vid = g.createLinearGradient(0, y + 6, 0, y + h - 6);
    vid.addColorStop(0, '#8d9cab'); vid.addColorStop(0.6, '#b3bfca'); vid.addColorStop(0.8, '#5d6a4c'); vid.addColorStop(1, '#3d4434');
    g.fillStyle = vid; g.fillRect(x + 6, y + 6, w - 12, h - 12);
  }
  // ----- letreiros: raio do volante e banco -----
  {
    const [x, y, w, h] = REG.momo;
    g.fillStyle = '#19191b'; g.fillRect(x, y, w, h); rotulo(g, 'MOMO', x + w / 2, y + h / 2 + 1, 19, '#e6c21a');
    const [bx, by, bw, bh] = REG.banco;
    g.fillStyle = '#45474b'; g.fillRect(bx, by, bw, bh); rotulo(g, 'sparco', bx + bw / 2, by + bh / 2 + 1, 19, '#e8e8e4');
  }
  // ----- tecido listrado do forro das portas (970 x 380 mm) -----
  {
    const [x, y, w, h] = REG.tecido;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#3d4046'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 3000; k++) { const c = rng() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${c},${c},${c},${rng() * 0.06})`; g.fillRect(x + rng() * w, y + rng() * h, 1.6, 1.6); }
    for (let k = -8; k < 24; k++) {
      const x0 = x + k * 32;
      for (const [d, larg, cor] of [[0, 3.2, '#1c2f6e'], [5, 2.2, '#5aa6d8'], [9.5, 2.6, '#b8261e']]) linha(g, x0 + d, y + h + 4, x0 + d + h * 0.75, y - 4, larg, cor);
    }
    g.restore();
  }
  // ----- chapa de alumínio furada (pedais e descanso do pé) -----
  {
    const [x, y, w, h] = REG.furado;
    riscos(g, x, y, w, h, '#b4b7bb', 300, 0.10, rng);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
      const cx = x + 16 + i * 32, cy = y + 16 + j * 32;
      circ(g, cx, cy, 9.5, '#e2e4e6'); circ(g, cx + 0.6, cy + 0.8, 8, '#6f7276'); circ(g, cx, cy, 6, '#0c0c0d');
    }
  }
  // ----- saída de ar da ponta do painel -----
  {
    const [x, y, w, h] = REG.grade;
    g.fillStyle = '#0d0d0e'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 6; k++) {
      const yy = y + 8 + k * 14, gr = g.createLinearGradient(0, yy, 0, yy + 9);
      gr.addColorStop(0, '#2c2d30'); gr.addColorStop(1, '#0a0a0b'); g.fillStyle = gr; g.fillRect(x + 7, yy, w - 14, 9);
    }
    g.fillStyle = '#111112'; g.fillRect(x + w / 2 - 3, y + 4, 6, h - 8);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Computador do navegador: cristal líquido claro com os números escuros, em duas fileiras
// (distância e velocidade em cima, distância parcial e tempo embaixo).
function telaTrip() {
  const LW = 464, LH = 184;
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH;
  const g = cv.getContext('2d');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  let ultimo = '';
  const janela = (x, y, w, h, txt) => {
    g.fillStyle = '#b4ae8c'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(x, y, w, 5);
    g.fillStyle = '#1b1d18'; g.fillText(txt, x + w / 2, y + h / 2 + 3);
  };
  const desenhar = (km, kmh, seg) => {
    const a = km.toFixed(2).padStart(6, '0'), b = String(Math.round(kmh)).padStart(3, '0');
    const c = (km * 1000 % 1000).toFixed(0).padStart(3, '0'), d = `${Math.floor(seg / 60)}:${String(Math.floor(seg % 60)).padStart(2, '0')}`;
    if (a + b + d === ultimo) return;
    ultimo = a + b + d;
    g.fillStyle = '#060707'; g.fillRect(0, 0, LW, LH);
    g.font = 'bold 60px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    janela(8, 8, 292, 80, a); janela(310, 8, 146, 80, b);
    janela(8, 98, 292, 78, d); janela(310, 98, 146, 78, c);
    t.needsUpdate = true;
  };
  desenhar(0, 0, 0);
  return { textura: t, desenhar };
}

// Mostrador de cristal líquido do piloto: o conta-giros é um arco que sai de baixo à esquerda,
// sobe e deita para a direita, de 0 a 8.500 rpm, com os números de 1 a 8 por dentro; três barras
// (pressão do turbo, pressão do óleo e, pequena no alto, a água). Os trechos ativos escurecem.
const LCD_ARCO = 34, LCD_BARRA = 16, LCD_RPM = 8500;
function telaLcd() {
  const LW = 384, LH = 166;
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH;
  const g = cv.getContext('2d');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const CLARO = '#c4be98', ESCURO = '#171914';
  const cx = 246, cy = 158, rx = 224, ry = 142, esp = 24;
  const noArco = (f, r) => { const a = Math.PI * (1 - 0.5 * f); return [cx + (rx - r) * Math.cos(a), cy - (ry - r) * Math.sin(a)]; };
  const trecho = (f0, f1, r0, r1, cor) => {
    g.fillStyle = cor; g.beginPath();
    for (let k = 0; k <= 4; k++) { const [px, py] = noArco(f0 + (f1 - f0) * k / 4, r0); k ? g.lineTo(px, py) : g.moveTo(px, py); }
    for (let k = 4; k >= 0; k--) { const [px, py] = noArco(f0 + (f1 - f0) * k / 4, r1); g.lineTo(px, py); }
    g.closePath(); g.fill();
  };
  const barra = (x, y, w, h, n, cheios) => {
    g.fillStyle = CLARO; g.fillRect(x, y, w, h);
    const p = w / n;
    g.fillStyle = ESCURO;
    for (let i = 0; i < cheios; i++) g.fillRect(x + i * p + 1.5, y + 2, p - 2, h - 4);
  };
  let ultimo = '';
  const desenhar = (rpm, turbo, oleo) => {
    const n = Math.max(0, Math.min(LCD_ARCO, Math.round(rpm / LCD_RPM * LCD_ARCO)));
    const a = Math.max(0, Math.min(LCD_BARRA, Math.round(turbo * LCD_BARRA))), b = Math.max(0, Math.min(LCD_BARRA, Math.round(oleo * LCD_BARRA)));
    const chave = `${n},${a},${b}`;
    if (chave === ultimo) return;
    ultimo = chave;
    g.fillStyle = '#08090a'; g.fillRect(0, 0, LW, LH);
    trecho(0, 1, 0, esp, CLARO);
    for (let i = 0; i < n; i++) trecho((i + 0.12) / LCD_ARCO, (i + 0.88) / LCD_ARCO, 2.5, esp - 2.5, ESCURO);
    g.font = 'bold 15px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 1; k <= 8; k++) {
      const f = k * 1000 / LCD_RPM, [x0, y0] = noArco(f, esp + 3), [x1, y1] = noArco(f, esp + 9), [tx, ty] = noArco(f, esp + 20);
      g.strokeStyle = CLARO; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.fillStyle = k >= 7 ? '#d8604a' : CLARO; g.fillText(String(k), tx, ty);
    }
    barra(196, 82, 166, 22, LCD_BARRA, a);
    barra(196, 122, 166, 22, LCD_BARRA, b);
    barra(290, 40, 72, 14, 8, 5);
    t.needsUpdate = true;
  };
  desenhar(0, 0, 0);
  return { textura: t, desenhar };
}

// Banco de concha. Estações ao longo do assento e do encosto: [X e Y do meio do tecido, X e Y da
// crista das abas, meia largura, X e Y do meio do casco por fora]. Em cada estação o tecido faz
// um U por dentro e o casco fecha por fora (mesma construção do banco do Audi, com as medidas de
// um banco de competição comum da época).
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
  // a primeira e a última tira do casco são a faixa de tecido que dobra a crista
  const foraTudo = grade(pf, NO), it = foraTudo.index.array, beira = [], casco = [];
  for (let k = 0; k < it.length; k += 6) { const j = (k / 6) % (NO - 1); (j === 0 || j === NO - 2 ? beira : casco).push(...it.slice(k, k + 6)); }
  const parte = (idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', foraTudo.attributes.position); g.setAttribute('normal', foraTudo.attributes.normal); g.setIndex(idx); return g; };
  const fora = parte(casco), dobra = parte(beira);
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

// Aspecto fosco da camurça e do metal anodizado do volante: claro no que olha para cima, escuro
// embaixo, sem reflexo duro.
function materialCetim() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 64);
  f.addColorStop(0, '#dcdcdc'); f.addColorStop(0.35, '#8e8e8e'); f.addColorStop(0.72, '#444444'); f.addColorStop(1, '#5c5c5c');
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshMatcapMaterial({ matcap: t, vertexColors: true });
}

/**
 * Monta a cabine do Delta. P: parâmetros do carro (lf, hcg, relacaoVolante).
 * Devolve o mesmo que criarCabine: { grupo, atualizar(carro, dt), olho, espelho, relacao, zerarTrip }.
 */
// luz: o que lerLuzAssada devolve para dados/luz/delta_integrale.bin (ou nada: luz da conta simples)
export function criarCabineDelta(P, luz = null) {
  const lf = P.lf, h = P.hcg;
  gradeDaLuz(luz);
  const relacao = P.relacaoVolante || 6.5;
  const grupo = new THREE.Group();
  const M = new Montador(false, luzDelta, TRAMAS);          // plástico, tecido e borracha (foscos, com grão)
  const N = new Montador(false, luzDelta, { [COR.kevlar]: TRAMA.kevlar }, TRAMA.pintura);          // chapa pintada (grão leve)
  const T = new Montador(true, luzDelta, {}, TRAMA.painel);           // peças com textura
  const B = new Montador(false, luzDelta, TRAMAS_BRILHO, TRAMA.metal);          // metal com brilho (gaiola, alumínio, cromados)
  B.fino = false;
  const atlas = atlasDelta();
  const eZ = V(0, 0, 1), eY = V(0, 1, 0), eX = V(1, 0, 0);
  const base = (c, ex, ey) => new THREE.Matrix4().makeBasis(ex, ey, ex.clone().cross(ey)).setPosition(c);
  const em = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  // fita chata (cintos): pontos do meio, a direção da largura
  const fita = (pts, larg, lado, cor, duasFaces = false) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = V(...pts[i]), b = V(...pts[i + 1]), w = lado.clone().multiplyScalar(larg / 2);
      const q = [a.clone().sub(w), a.clone().add(w), b.clone().add(w), b.clone().sub(w)];
      M.quad(q[0], q[1], q[2], q[3], cor);
      if (duasFaces) M.quad(q[3], q[2], q[1], q[0], cor);
    }
  };

  // o para-brisa da malha (reto no meio, recuando para os cantos) e o vidro das janelas de lado
  const PB = MD.parabrisa, incl = (PB.p0[0] - PB.p1[0]) / (PB.p1[1] - PB.p0[1]);
  const xVidro = (Y, z) => PB.p0[0] - (Y - PB.p0[1]) * incl - PB.recuo * Math.pow(Math.min(Math.abs(z), 0.70) / PB.zRecuo, 2);
  const EST = MD.estufa;
  const largEstufa = (X, Y) => {
    const f = Math.min(EST.x.length - 1.001, Math.max(0, (EST.x[0] - X) / 0.05)), i = Math.floor(f);
    const b = EST.base[i] + (EST.base[i + 1] - EST.base[i]) * (f - i);
    const t = Math.min(1, Math.max(0, (Y - EST.cintura) / (EST.teto - EST.cintura)));
    return b - EST.a * t - EST.b * t * t;
  };

  const lcd = telaLcd();
  const gLcd = new Montador(true, luzDelta);
  // ---------- painel: tampo fosco até o vidro, a aba e a moldura comprida dos instrumentos ----------
  const fi = FACE.incl;
  const uF = eZ.clone(), vF = V(Math.sin(fi), Math.cos(fi), 0), nF = uF.clone().cross(vF);
  const cF = V(...FACE.c);
  const naFace = (u, v, d = 0) => cF.clone().addScaledVector(uF, u).addScaledVector(vF, v).addScaledVector(nF, d);
  {
    const NT = 28;
    const fila = (z) => {
      return [V(-0.746, 0.958, z), V(-0.680, 0.964, z), V(-0.570, 0.958, z), V(xVidro(0.946, z) - 0.030, 0.948, z), V(xVidro(0.940, z) - 0.004, 0.940, z)];
    };
    for (let i = 0; i < NT; i++) {
      const a = fila(-Z_PAINEL + i * 2 * Z_PAINEL / NT), b = fila(-Z_PAINEL + (i + 1) * 2 * Z_PAINEL / NT);
      for (let k = 0; k < 4; k++) M.quad(a[k], b[k], b[k + 1], a[k + 1], COR.painel, eY);
    }
    // corpo do painel: liso nas pontas e do lado do navegador, com o vão da moldura na frente do piloto
    const liso = [[-0.746, 0.958], [-0.753, 0.948], [-0.750, 0.800], [-0.732, 0.705], [-0.685, 0.676], [-0.470, 0.676], [-0.470, 0.930], [-0.730, 0.946]];
    const comVao = [[-0.746, 0.958], [-0.752, 0.950], [-0.746, 0.943], [-0.698, 0.941], [-0.710, 0.796], [-0.742, 0.792], [-0.750, 0.782], [-0.732, 0.705], [-0.685, 0.676], [-0.470, 0.676], [-0.470, 0.930], [-0.730, 0.946]];
    M.extrudar(liso, -Z_PAINEL, Z_Q0, COR.painel, 50);
    M.extrudar(comVao, Z_Q0, Z_Q1, COR.painel, 50);
    M.extrudar(liso, Z_Q1, Z_PAINEL, COR.painel, 50);
    // as duas chapas dentro da moldura e a divisória entre elas
    const placaNaFace = (uv, reg) => T.placa(naFace((uv[0] + uv[1]) / 2, 0, 0.0008), uF, vF, uv[1] - uv[0], 2 * FACE.meiaAlt, uvDe(reg), 0.9);
    placaNaFace(QUADRO, REG.quadro);
    placaNaFace(CENTRO, REG.centro);
    M.caixa(CENTRO[0] - QUADRO[1], 2 * FACE.meiaAlt, 0.030, base(naFace((CENTRO[0] + QUADRO[1]) / 2, 0, 0.012), uF, vF), COR.plastico, 0.004);
    // tela e moldura do mostrador de cristal líquido, aro do mostrador pequeno e as alavancas compridas
    {
      const lu = (LCD.u0 + LCD.u1) / 2, lv = (LCD.v0 + LCD.v1) / 2, lw = LCD.u1 - LCD.u0, lh = LCD.v1 - LCD.v0;
      gLcd.placa(naFace(lu, lv, 0.0012), uF, vF, lw, lh, [0, 0, 1, 1], 1);
      for (const s of [-1, 1]) {
        M.caixa(lw + 0.010, 0.005, 0.005, base(naFace(lu, lv + s * (lh / 2 + 0.0025), 0.0015), uF, vF), 0x070708, 0.001);
        M.caixa(0.005, lh, 0.005, base(naFace(lu + s * (lw / 2 + 0.0025), lv, 0.0015), uF, vF), 0x070708, 0.001);
      }
    }
    B.geo(new THREE.TorusGeometry(TURBO[2] - 0.0015, 0.0026, 6, 28), base(naFace(TURBO[0], TURBO[1], 0.003), uF, vF), 0x1c1c1e);
    for (const [u, lado] of [[CHAVES[0], -1], [CHAVES[1], 1]]) {
      B.barra(naFace(u, 0.038, 0.001).toArray(), naFace(u + lado * 0.002, 0.039, 0.008).toArray(), 0.0026, COR.cromo, 6);
      M.barra(naFace(u + lado * 0.002, 0.039, 0.008).toArray(), naFace(u + lado * 0.010, 0.043, 0.034).toArray(), 0.0030, 0xd9d3bd, 8, 0.0040);
    }
    B.barra(naFace(0.332, -0.046, 0.001).toArray(), naFace(0.332, -0.050, 0.012).toArray(), 0.0018, COR.cromo, 6, 0.0024);
    // saída de ar da ponta esquerda e a da direita
    for (const s of [-1, 1]) T.placa(V(-0.7535, 0.878, s * 0.640), eZ, eY, 0.085, 0.064, uvDe(REG.grade), 0.85);
  }

  // ---------- lado do navegador: disjuntores, a caixa dos computadores e o teclado ----------
  const trip = telaTrip();
  const gTrip = new Montador(true, luzDelta);
  {
    // chapa de alumínio dos disjuntores, um pouco afastada do painel, com as chaves de alavanca em cima
    const zc = 0.2125, yc = 0.862, LX = 0.175, LY = 0.180, xf = -0.766;
    M.caixa(LX, LY, 0.012, base(V(xf + 0.006, yc, zc), eZ, eY), COR.aluminio, 0.002);
    T.placa(V(xf - 0.0006, yc, zc), eZ, eY, LX, LY, uvDe(REG.fusiveis), 0.9);
    {
      const zDe = (i) => zc - LX / 2 + (36 + i * 52) / 1600, y = yc + LY / 2 - 26 / 1600;
      M.barra([xf, y, zDe(1)], [xf - 0.009, y, zDe(1)], 0.0075, 0xc8201c, 12, 0.0068);
      for (const i of [3, 4]) B.barra([xf, y, zDe(i)], [xf - 0.017, y + (i % 2 ? -0.006 : 0.006), zDe(i)], 0.0022, COR.cromo, 6, 0.003);
    }
    // caixa preta com aba: tampo, dois lados e o fundo; dentro, o computador deitado para trás
    const z0 = 0.325, z1 = 0.565, xa = -0.865, xb = -0.740, y0 = 0.852, y1 = 0.992;
    M.extrudar([[xb, y1], [xa, y1 - 0.012], [xa, y1 - 0.020], [xb, y1 - 0.008]], z0, z1, COR.preto, 30);
    M.extrudar([[xb, y0], [xa + 0.035, y0], [xa + 0.035, y0 + 0.008], [xb, y0 + 0.008]], z0, z1, COR.preto, 30);
    for (const z of [z0, z1 - 0.006]) M.extrudar([[xb, y0], [xa + 0.035, y0], [xa, y1 - 0.016], [xb, y1]], z, z + 0.006, COR.preto, 30);
    const vT = V(0.26, 0.966, 0).normalize(), nT = eZ.clone().cross(vT), cT = V(-0.786, 0.922, (z0 + z1) / 2);
    M.caixa(0.200, 0.100, 0.040, base(cT.clone().addScaledVector(nT, -0.021), eZ, vT), 0x0d0d0e, 0.004);
    T.placa(cT.clone(), eZ, vT, 0.200, 0.100, uvDe(REG.trip), 0.95);
    gTrip.placa(cT.clone().addScaledVector(vT, 0.0086).addScaledVector(nT, 0.0008), eZ, vT, 0.183, 0.0726, [0, 0, 1, 1], 1);
    // teclado pequeno pendurado embaixo da caixa
    const cK = V(-0.808, 0.814, 0.420), vK = V(0.17, 0.985, 0).normalize(), nK = eZ.clone().cross(vK);
    M.caixa(0.140, 0.052, 0.050, base(cK.clone().addScaledVector(nK, -0.026), eZ, vK), 0x111112, 0.004);
    T.placa(cK.clone().addScaledVector(nK, 0.0006), eZ, vK, 0.140, 0.052, uvDe(REG.teclado), 0.9);
    M.barra([-0.790, 0.850, 0.420], [-0.790, 0.836, 0.420], 0.008, COR.preto, 6);
    // chicote que desce do painel
    M.tubo([[-0.740, 0.775, 0.250], [-0.710, 0.700, 0.260], [-0.660, 0.600, 0.230], [-0.600, 0.500, 0.180]], 0.008, 0x0b0b0c, 12, 5);
    M.tubo([[-0.740, 0.770, 0.170], [-0.720, 0.690, 0.150], [-0.680, 0.610, 0.150]], 0.0045, 0xa8221c, 10, 5);
  }

  // ---------- console do meio: aparelho de mostrador vermelho, comando de ar e o registro de latão ----------
  {
    M.extrudar([[-0.750, 0.790], [-0.780, 0.700], [-0.812, 0.562], [-0.820, 0.452], [-0.470, 0.452], [-0.470, 0.790]], -0.108, 0.108, COR.plastico, 40);
    const v1 = V(0.030, 0.090, 0).normalize(), n1 = eZ.clone().cross(v1), c1 = V(-0.7665, 0.741, 0.004);
    T.placa(c1.clone().addScaledVector(n1, 0.0008), eZ, v1, 0.180, 0.045, uvDe(REG.visor), 0.85);
    const v2 = V(0.032, 0.138, 0).normalize(), n2 = eZ.clone().cross(v2), c2 = V(-0.797, 0.630, 0.0);
    T.placa(c2.clone().addScaledVector(n2, 0.0008), eZ, v2, 0.200, 0.100, uvDe(REG.ar), 0.85);
    // os três botões redondos de série, com o risco branco
    for (let i = 0; i < 3; i++) {
      const u = (51 + i * 77) / 256 * 0.200 - 0.100, c = c2.clone().addScaledVector(eZ, u).addScaledVector(v2, -0.020);
      M.barra(c.clone().addScaledVector(n2, 0.001).toArray(), c.clone().addScaledVector(n2, 0.020).toArray(), 0.0185, 0x161618, 16, 0.0165);
      M.caixa(0.003, 0.016, 0.002, base(c.clone().addScaledVector(n2, 0.0205).addScaledVector(v2, 0.008), eZ, v2), 0xd8d8d2, 0.0005);
    }
    // registro de latão (regulagem do freio), embaixo à esquerda
    const c3 = V(-0.816, 0.540, -0.050), n3 = V(-0.985, 0.17, 0).normalize();
    B.barra(c3.toArray(), c3.clone().addScaledVector(n3, 0.016).toArray(), 0.013, COR.latao, 14);
    B.barra(c3.clone().addScaledVector(n3, 0.016).toArray(), c3.clone().addScaledVector(n3, 0.034).toArray(), 0.017, COR.latao, 14, 0.015);
    M.barra(c3.clone().addScaledVector(n3, 0.034).toArray(), c3.clone().addScaledVector(n3, 0.037).toArray(), 0.009, 0x2a2015, 10);
    // duas chaves vermelhas do corta-corrente no pé do console
    for (const z of [0.030, 0.070]) M.caixa(0.026, 0.014, 0.020, base(V(-0.826, 0.500, z), eZ, eY), 0xc8201c, 0.004);
  }

  // ---------- coluna do volante: capa de plástico e a alavanca de seta à esquerda ----------
  const eixo = V(-Math.cos(COLUNA), Math.sin(COLUNA), 0);       // do painel para o piloto
  const cimaVol = V(Math.sin(COLUNA), Math.cos(COLUNA), 0);
  const cubo = V(...CUBO);
  const qColuna = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(eZ, cimaVol, eixo));
  const naColuna = (t, lado = 0, sobe = 0) => cubo.clone().addScaledVector(eixo, -t).addScaledVector(eZ, lado).addScaledVector(cimaVol, sobe);
  {
    M.barra(naColuna(0.075).toArray(), naColuna(0.30).toArray(), 0.024, COR.preto, 10);
    M.caixa(0.094, 0.082, 0.120, base(naColuna(0.165, 0, -0.006), eZ, cimaVol), COR.plastico, 0.016);
    M.barra(naColuna(0.150, -0.046).toArray(), naColuna(0.128, -0.205, 0.012).toArray(), 0.0065, 0x151516, 8, 0.0085);
    M.barra(naColuna(0.128, -0.205, 0.012).toArray(), naColuna(0.125, -0.236, 0.014).toArray(), 0.0105, 0x101011, 8);
    M.barra(naColuna(0.150, 0.046).toArray(), naColuna(0.135, 0.150, 0.010).toArray(), 0.0065, 0x151516, 8, 0.0080);
  }

  // ---------- assoalho, túnel, parede corta-fogo, soleiras e a traseira ----------
  {
    N.quad(V(-0.40, Y_PISO, -Z_PORTA), V(-2.02, Y_PISO, -Z_PORTA), V(-2.02, Y_PISO, Z_PORTA), V(-0.40, Y_PISO, Z_PORTA), COR.piso, eY);
    N.extrudar([[-0.40, Y_PISO], [-0.40, 0.50], [-0.56, 0.455], [-0.84, 0.415], [-1.40, 0.395], [-2.02, 0.385], [-2.02, Y_PISO]], -0.095, 0.095, COR.piso);
    const NF = 14;
    for (let i = 0; i < NF; i++) {
      const z0 = -Z_PORTA + i * 2 * Z_PORTA / NF, z1 = z0 + 2 * Z_PORTA / NF, xt = (z) => Math.min(-0.44, xVidro(0.94, z) - 0.035);
      N.quad(V(-0.40, Y_PISO, z0), V(-0.40, Y_PISO, z1), V(xt(z1), 0.94, z1), V(xt(z0), 0.94, z0), COR.piso, V(-1, 0, 0));
    }
    for (const s of [-1, 1]) {
      // caixa de roda, soleira e a lateral atrás da porta da frente
      const z0 = s > 0 ? 0.50 : -Z_PORTA, z1 = s > 0 ? Z_PORTA : -0.50;
      N.extrudar([[-0.40, Y_PISO], [-0.40, 0.64], [-0.49, 0.61], [-0.57, 0.50], [-0.615, 0.36], [-0.625, Y_PISO]], z0, z1, COR.piso);
      N.extrudar([[-0.41, Y_PISO], [-0.41, 0.375], [-2.02, 0.375], [-2.02, Y_PISO]], s > 0 ? 0.630 : -0.715, s > 0 ? 0.715 : -0.630, COR.piso);
    }
    // degrau do banco de trás (que saiu) e o assoalho do porta-malas
    N.quad(V(-2.02, Y_PISO, -0.715), V(-2.02, 0.56, -0.715), V(-2.02, 0.56, 0.715), V(-2.02, Y_PISO, 0.715), COR.piso, eX);
    N.quad(V(-2.02, 0.56, -0.715), V(-3.00, 0.60, -0.715), V(-3.00, 0.60, 0.715), V(-2.02, 0.56, 0.715), COR.piso, eY);
    // parede de trás (por dentro da chapa da traseira, até o pé do vidro) e as caixas de roda do porta-malas
    N.quad(V(-3.012, 0.60, -0.715), V(-3.012, 0.725, -0.715), V(-3.012, 0.725, 0.715), V(-3.012, 0.60, 0.715), COR.chapa, eX);
    N.quad(V(-3.012, 0.725, -0.742), V(-3.012, 0.965, -0.742), V(-3.012, 0.965, 0.742), V(-3.012, 0.725, 0.742), COR.chapa, eX);
    for (const s of [-1, 1]) {
      N.quad(V(-2.02, 0.56, s * 0.715), V(-3.012, 0.60, s * 0.715), V(-3.012, 0.725, s * 0.715), V(-2.02, 0.725, s * 0.715), COR.chapa, V(-s, 0, 0));
      N.quad(V(-2.02, 0.725, s * 0.715), V(-3.012, 0.725, s * 0.715), V(-3.012, 0.725, s * 0.86), V(-2.02, 0.725, s * 0.86), COR.chapa, eY);
      N.quad(V(-2.02, 0.375, s * 0.715), V(-2.02, 0.725, s * 0.715), V(-2.02, 0.725, s * 0.86), V(-2.02, 0.375, s * 0.86), COR.chapa, eX);
    }
    // travessa do teto sobre a dobradiça da tampa: acompanha o teto abaulado, 1 cm abaixo da chapa
    {
      const sv = (v) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
      const yTeto = (X, z) => (X > -2.29 ? 1.405 + (X + 2.20) * 0.089 : X > -2.317 ? 1.397 + (X + 2.29) * 0.333 : 1.388 + (X + 2.317) * 0.604)
        - 0.045 * Math.pow(z / 0.615, 2) * sv((X + 2.42) / 0.12) - 0.010;
      const XS = [-2.200, -2.285, -2.325, -2.368], NZ = 12;
      for (let i = 0; i < NZ; i++) {
        const z0 = -0.60 + i * 1.2 / NZ, z1 = z0 + 1.2 / NZ;
        for (let k = 0; k < XS.length - 1; k++) N.quad(V(XS[k], yTeto(XS[k], z0), z0), V(XS[k + 1], yTeto(XS[k + 1], z0), z0), V(XS[k + 1], yTeto(XS[k + 1], z1), z1), V(XS[k], yTeto(XS[k], z1), z1), COR.chapa, V(0, -1, 0));
      }
    }
    // estepe deitado no porta-malas, preso por uma cinta
    M.geo(new THREE.TorusGeometry(0.235, 0.085, 10, 28).rotateX(Math.PI / 2), em(-2.56, 0.690, 0.05), 0x141415);
    N.geo(new THREE.CylinderGeometry(0.19, 0.19, 0.10, 24), em(-2.56, 0.690, 0.05), 0xdcdcd6);
    fita([[-2.56, 0.782, -0.26], [-2.56, 0.782, 0.36]], 0.045, eX, COR.cinto, true);
    // caixa preta da eletrônica atrás do banco do navegador
    M.caixa(0.22, 0.12, 0.30, em(-1.86, Y_PISO + 0.062, 0.36), 0x101011, 0.006);
  }

  // ---------- pedais e descanso do pé esquerdo, de alumínio furado ----------
  {
    const vP = V(0.34, 0.94, 0).normalize(), [fx, fy] = REG.furado;
    for (const [z, w, alt] of [[-0.455, 0.060, 0.075], [-0.335, 0.070, 0.075], [-0.215, 0.050, 0.125]]) {
      M.caixa(w + 0.004, alt + 0.004, 0.008, base(V(-0.448, 0.420 + alt / 2, z), eZ, vP), 0x8b8e92, 0.002);
      T.com(TRAMA.metal).placa(V(-0.448, 0.420 + alt / 2, z).addScaledVector(eZ.clone().cross(vP), 0.0046), eZ, vP, w, alt, uvDe([fx, fy, Math.round(192 * w / 0.125), Math.round(192 * alt / 0.125)]), -1);
      M.barra([-0.444, 0.45 + alt / 2, z], [-0.424, 0.72, z], 0.007, COR.aco, 6);
    }
    // descanso do pé esquerdo: chapa grande furada, inclinada, encostada na caixa de roda
    const vD = V(0.50, 0.866, 0).normalize();
    T.com(TRAMA.metal).placa(V(-0.545, 0.455, -0.600), eZ, vD, 0.125, 0.250, uvDe([fx, fy, 96, 192]), -1);
    M.caixa(0.129, 0.254, 0.006, base(V(-0.545, 0.455, -0.600).addScaledVector(eZ.clone().cross(vD), -0.0035), eZ, vD), 0x8b8e92, 0.002);
    // chapa dos calcanhares
    T.com(TRAMA.metal).placa(V(-0.665, Y_PISO + 0.012, -0.335), eZ, V(1, 0.03, 0).normalize(), 0.375, 0.250, uvDe([fx, fy, 192, 128]), -1);
    // apoio de pés do navegador: chapa furada inclinada
    const vA = V(0.62, 0.785, 0).normalize();
    T.com(TRAMA.metal).placa(V(-0.585, 0.420, ZN + 0.02), eZ, vA, 0.375, 0.250, uvDe([fx, fy, 192, 128]), -1);
    M.caixa(0.380, 0.255, 0.006, base(V(-0.585, 0.420, ZN + 0.02).addScaledVector(eZ.clone().cross(vA), -0.0035), eZ, vA), 0x8b8e92, 0.002);
  }

  // ---------- alavanca de câmbio alta e o freio de mão ----------
  {
    const zA = 0.020;
    B.caixa(0.150, 0.010, 0.120, em(-1.040, 0.416, zA), COR.aluminio, 0.003);
    for (const [dx, dz] of [[-0.062, -0.048], [0.062, -0.048], [-0.062, 0.048], [0.062, 0.048]]) M.barra([-1.040 + dx, 0.421, zA + dz], [-1.040 + dx, 0.424, zA + dz], 0.005, 0x55585c, 6);
    M.barra([-1.040, 0.421, zA], [-1.036, 0.500, zA], 0.040, COR.borracha, 16, 0.016);          // coifa de borracha
    M.barra([-1.038, 0.470, zA], [-1.037, 0.482, zA], 0.031, 0x1c1c1e, 16, 0.027);
    B.barra([-1.036, 0.495, zA], [-1.024, 0.700, zA], 0.0058, 0x8b8e92, 8);                      // haste
    B.barra([-1.0255, 0.672, zA], [-1.0235, 0.712, zA], 0.0125, COR.aluminio, 12, 0.0105);      // colar da ré
    B.barra([-1.024, 0.700, zA], [-1.020, 0.776, zA], 0.0052, 0x6b6f75, 8);
    M.geo(new THREE.SphereGeometry(0.0235, 14, 10), em(-1.019, 0.795, zA), 0x0c0c0d);
    // cabo do colar da ré
    M.tubo([[-1.032, 0.668, zA + 0.012], [-1.050, 0.600, zA + 0.030], [-1.055, 0.500, zA + 0.045], [-1.070, 0.425, zA + 0.050]], 0.003, 0x0b0b0c, 10, 4);
    // freio de mão: alavanca comprida entre os bancos, com a manopla preta
    B.barra([-1.280, 0.420, -0.020], [-1.125, 0.585, -0.020], 0.0085, 0x8b8e92, 8);
    M.barra([-1.135, 0.574, -0.020], [-1.070, 0.644, -0.020], 0.0155, 0x0e0e0f, 12);
    M.caixa(0.090, 0.040, 0.050, em(-1.270, 0.412, -0.020), 0x2a2b2e, 0.005);
  }

  // ---------- extintor prateado deitado no assoalho, na frente do banco do navegador ----------
  {
    const eA = V(-0.790, Y_PISO + 0.062, 0.560), eD = V(-0.750, Y_PISO + 0.062, 0.165).sub(eA), no = (t) => eA.clone().addScaledVector(eD, t).toArray();
    B.barra(no(0), no(0.86), 0.060, 0xc4c7cb, 18);
    B.barra(no(0.86), no(0.95), 0.060, 0xc4c7cb, 18, 0.028);
    M.barra(no(0.95), no(1.0), 0.020, 0x18191b, 10);
    B.geo(new THREE.SphereGeometry(0.060, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().compose(V(...no(0)), new THREE.Quaternion().setFromUnitVectors(eY, eD.clone().normalize().negate()), V(1, 0.45, 1)), 0xc4c7cb);
    // rótulo branco com a faixa azul, e as duas cintas pretas que prendem a garrafa
    M.barra(no(0.34), no(0.62), 0.0606, 0xe4e6e8, 18);
    M.barra(no(0.40), no(0.47), 0.0612, 0x2a5fc0, 18);
    for (const t of [0.22, 0.72]) M.barra(no(t - 0.02), no(t + 0.02), 0.0625, 0x1a1a1c, 18);
    M.tubo([no(0.98), [-0.72, 0.37, 0.10], [-0.66, 0.44, 0.06], [-0.56, 0.47, 0.05]], 0.006, 0xa8221c, 12, 5);
  }

  // ---------- portas por dentro: tecido listrado em cima, kevlar embaixo ----------
  for (const s of [-1, 1]) {
    const z = s * Z_PORTA, dentro = V(0, 0, -s);
    N.quad(V(-0.485, 0.375, z), V(-1.560, 0.375, z), V(-1.560, 0.560, z), V(-0.485, 0.560, z), COR.kevlar, dentro);
    T.com(TRAMA.malha).placa(V(-1.010, 0.750, z - s * 0.0006), V(-s, 0, 0), eY, 0.970, 0.380, uvDe(REG.tecido), -1);
    M.quad(V(-0.485, 0.560, z), V(-0.525, 0.560, z), V(-0.525, 0.940, z), V(-0.485, 0.940, z), COR.forro, dentro);
    M.quad(V(-1.495, 0.560, z), V(-1.560, 0.560, z), V(-1.560, 0.940, z), V(-1.495, 0.940, z), COR.forro, dentro);
    // friso do alto da porta, puxador e a maçaneta
    M.caixa(1.08, 0.026, 0.060, em(-1.020, 0.948, s * (Z_PORTA + 0.022)), COR.plastico, 0.008);
    M.caixa(0.200, 0.030, 0.035, em(-1.050, 0.700, z - s * 0.020), COR.plastico, 0.010);
    for (const dx of [-0.090, 0.090]) M.caixa(0.022, 0.030, 0.022, em(-1.050 + dx, 0.700, z - s * 0.009), COR.plastico, 0.004);
    M.caixa(0.085, 0.036, 0.010, em(-0.760, 0.840, z - s * 0.006), 0x0c0c0d, 0.004);
    B.caixa(0.050, 0.012, 0.008, em(-0.760, 0.842, z - s * 0.013), COR.cromo, 0.003);
    // forro atrás da porta da frente (a porta de trás é só chapa pintada com o tecido no meio)
    N.quad(V(-1.560, 0.375, z), V(-2.020, 0.375, z), V(-2.020, 0.940, z), V(-1.560, 0.940, z), COR.chapa, dentro);
  }

  // ---------- gaiola de tubos cinza-prata ----------
  {
    const rT = 0.0225;
    const zCol = (X, Y) => largEstufa(X, Y) - 0.062;       // por dentro da coluna e da calha do teto
    const zt = zCol(X_ARCO, 1.336);
    for (const s of [-1, 1]) {
      // tubo da frente: sobe do assoalho, acompanha a coluna do para-brisa e segue pela calha até o arco
      const pts = [[-0.500, Y_PISO + 0.01, 0.655], [-0.500, 0.700, 0.655], [-0.512, 0.880, 0.658]];
      for (const Y of [0.98, 1.08, 1.18, 1.27]) pts.push([xVidro(Y, 0.60) - 0.085, Y, Math.min(0.660, zCol(-0.9, Y))]);
      pts.push([-1.130, 1.318, zCol(-1.13, 1.318)], [-1.250, 1.330, zCol(-1.25, 1.330)], [-1.450, 1.332, zCol(-1.45, 1.332)], [X_ARCO + 0.01, 1.332, zt - 0.012]);
      B.tubo(pts.map(([X, Y, Z]) => [X, Y, s * Z]), rT, COR.gaiola, 80, 12);
      // barras da porta em X e o tirante de trás
      B.barra([-0.500, 0.720, s * 0.657], [X_ARCO, 0.420, s * 0.664], 0.020, COR.gaiola, 10);
      B.barra([-0.500, 0.420, s * 0.657], [X_ARCO, 0.740, s * 0.664], 0.020, COR.gaiola, 10);
      B.barra([X_ARCO, 1.325, s * (zt - 0.012)], [-2.520, 0.640, s * 0.560], rT, COR.gaiola, 12);
      // espuma preta de proteção no tubo, na altura da cabeça
      M.barra([-1.170, 1.3225, s * zCol(-1.17, 1.3225)], [-1.440, 1.332, s * zCol(-1.44, 1.332)], 0.034, 0x0b0b0c, 12);
    }
    // travessa do alto do para-brisa, arco principal, a diagonal e a travessa dos cintos
    B.barra([-1.130, 1.318, -zCol(-1.13, 1.318)], [-1.130, 1.318, zCol(-1.13, 1.318)], 0.019, COR.gaiola, 10);
    const meio = [[Y_PISO + 0.01, 0.668], [0.95, 0.668], [1.16, zt + 0.050], [1.28, zt + 0.018], [1.332, zt - 0.012], [1.352, zt - 0.10], [1.356, 0.25]];
    const arco = [...meio.map(([Y, Z]) => [Y, -Z]), ...meio.slice().reverse()];
    B.tubo(arco.map(([Y, Z]) => [X_ARCO, Y, Z]), rT, COR.gaiola, 72, 12);
    B.barra([X_ARCO, 1.310, -(zt - 0.02)], [X_ARCO, 0.300, 0.650], 0.019, COR.gaiola, 10);
    B.barra([X_ARCO - 0.004, 1.020, -0.650], [X_ARCO - 0.004, 1.020, 0.650], 0.019, COR.gaiola, 10);
    B.barra([-2.520, 0.640, -0.560], [-2.520, 0.640, 0.560], 0.019, COR.gaiola, 10);
  }

  // ---------- bancos, cintos e fixações ----------
  for (const [zc, dx, dy] of [[ZP, 0.140, 0.035], [ZN, 0.070, -0.030]]) {
    const gb = geometriasBanco(zc, dx, dy);
    M.geo(gb.dentro, null, COR.tecido); M.geo(gb.dobra, null, COR.aba); M.geo(gb.frente, null, COR.tecido); M.geo(gb.alto, null, COR.tecido);
    M.geo(gb.fora, null, COR.casco);
    const E = (i) => EST_BANCO[i];
    for (const s of [-1, 1]) { const eL = V(-0.64, 0.77, 0).normalize(); T.com(TRAMA.nada).placa(V(-1.566 + dx, 1.113 + dy, zc + s * 0.1895), eL, V(-s * eL.y, s * eL.x, 0), 0.084, 0.021, uvDe(REG.banco), -1); }
    for (const s of [-1, 1]) {
      // cintos de ombro azuis (com a ombreira preta), presos na travessa do arco; cintos de quadril
      const z = zc + s * 0.072, ptsF = [];
      for (let i = 4; i <= 15; i++) { const [sx, sy, cx, cy] = E(i), l = Math.hypot(cx - sx, cy - sy); ptsF.push([sx + (cx - sx) / l * 0.009 + dx, sy + (cy - sy) / l * 0.009 + dy, z]); }
      for (let i = 0; i < ptsF.length - 1; i++) fita([ptsF[i], ptsF[i + 1]], 0.050, eZ, i >= 6 && i <= 9 ? 0x121214 : COR.cinto);
      fita([[-1.662 + dx, 1.10 + dy, z], [X_ARCO - 0.02, 1.035, z]], 0.050, eZ, COR.cinto, true);
      fita([[-1.20 + dx, 0.515 + dy, zc], [-1.245 + dx, 0.530 + dy, zc + s * 0.19]], 0.048, eX, COR.cinto, true);
      fita([[-1.262 + dx, 0.500 + dy, zc + s * 0.262], [-1.300 + dx, Y_PISO + 0.03, zc + s * 0.270]], 0.048, eX, COR.cinto, true);
      // suportes de alumínio do banco
      const yb = Y_PISO + 0.035, yt = 0.475 + dy;
      for (const xc of [-1.03, -1.36]) M.caixa(0.11, yt - yb, 0.006, em(xc + dx, (yb + yt) / 2, zc + s * 0.236), COR.aluminio, 0.002);
      M.caixa(0.60, 0.030, 0.036, em(-1.20 + dx, Y_PISO + 0.020, zc + s * 0.220), 0x9a9da2, 0.004);
    }
    M.barra([-1.20 + dx, 0.512 + dy, zc], [-1.20 + dx, 0.530 + dy, zc], 0.028, 0x1a1a1c, 12);
    M.barra([-1.20 + dx, 0.530 + dy, zc], [-1.20 + dx, 0.533 + dy, zc], 0.016, 0xa9adb3, 10);
  }

  // ---------- retrovisor de dentro, no alto do para-brisa ----------
  let espelho = null;
  {
    const c = V(-1.035, 1.300, 0.0), LE = 0.200, AE = 0.055;
    const n = V(OLHO_D[0], OLHO_D[1], OLHO_D[2]).sub(c).normalize();
    const atras = V(-3.2, 1.15, 0).sub(c).normalize();
    const nm = n.clone().add(atras).normalize();
    const xm = eY.clone().cross(nm).normalize().negate(), ym = nm.clone().cross(xm).normalize().negate();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xm.clone().negate(), ym, nm));
    M.caixa(LE + 0.018, AE + 0.012, 0.024, new THREE.Matrix4().compose(c.clone().addScaledVector(nm, -0.015), q, UM), COR.preto, 0.010);
    T.com(TRAMA.nada).placa(c.clone(), xm.clone().negate(), ym, LE, AE, uvDe(REG.espelho), 0.85);
    M.barra([c.x + 0.010, c.y + 0.028, 0], [-1.000, 1.352, 0], 0.008, COR.preto, 6);
    const vidroEsp = new THREE.Mesh(new THREE.PlaneGeometry(LE, AE), new THREE.MeshBasicMaterial({ color: 0xb4b8bc }));
    vidroEsp.position.set(lf + c.x, c.y - h, c.z).addScaledVector(nm, 0.0012);
    vidroEsp.quaternion.copy(q);
    vidroEsp.visible = false;
    grupo.add(vidroEsp);
    espelho = { malha: vidroEsp, pos: V(lf + c.x, c.y - h, c.z), alvo: V(lf - 3.2, 1.15 - h, 0), fov: 11, aspecto: LE / AE, perto: 0.03 };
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
  grupo.add(new THREE.Mesh(gTrip.geometria(lf, -h, 1), new THREE.MeshBasicMaterial({ map: trip.textura, color: 0xb4b4b4 })));
  grupo.add(new THREE.Mesh(gLcd.geometria(lf, -h, 1), new THREE.MeshBasicMaterial({ map: lcd.textura, color: 0xb4b4b4 })));

  // ---------- volante: aro de camurça com a marca amarela, três raios chatos pretos e o cubo comprido ----------
  const W = new Montador(false, luzDelta, TRAMAS);
  const Rr = R_VOL - 0.016;
  W.geo(new THREE.TorusGeometry(Rr, 0.016, 12, 72).scale(1, 1, 0.94), null, COR.camurca, 1);
  W.geo(new THREE.TorusGeometry(Rr, 0.0166, 12, 6, 0.115).rotateZ(Math.PI / 2 - 0.0575).scale(1, 1, 0.94), null, COR.amarelo, 1);
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const r0 = 0.040, r1 = Rr - 0.006, fundo = 0.014, comp = Math.hypot(r1 - r0, fundo), inc = Math.atan2(fundo, r1 - r0);
    const sh = new THREE.Shape(); sh.moveTo(-comp / 2, -0.027); sh.lineTo(comp / 2, -0.019); sh.lineTo(comp / 2, 0.019); sh.lineTo(-comp / 2, 0.027); sh.closePath();
    const gR = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 1, curveSegments: 4 });
    const meio = V(Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, -fundo / 2 - 0.002);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -inc, 0)));
    W.geo(gR, new THREE.Matrix4().compose(meio, q, UM), 0x262628, 1);
  }
  W.geo(new THREE.CylinderGeometry(0.047, 0.050, 0.016, 28).rotateX(Math.PI / 2), em(0, 0, -0.016), 0x1c1c1e, 1);
  W.geo(new THREE.CylinderGeometry(0.041, 0.044, 0.070, 24).rotateX(Math.PI / 2), em(0, 0, -0.058), 0x161618, 1);
  const giro = new THREE.Group();
  giro.add(new THREE.Mesh(W.geometria(0, 0, 1, false), texturizar(materialCetim(), 0.6)));
  {
    const b = new THREE.CircleGeometry(0.034, 28);
    const [u0, v0, u1, v1] = uvDe(REG.buzina);
    const uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    b.translate(0, 0, -0.0075);
    giro.add(new THREE.Mesh(b, new THREE.MeshBasicMaterial({ map: atlas, color: 0xb4b4b4 })));
    // letreiro amarelo no raio da direita
    const l = new THREE.PlaneGeometry(0.056, 0.014), [a0, b0, a1, b1] = uvDe(REG.momo), ul = l.attributes.uv;
    for (let i = 0; i < ul.count; i++) ul.setXY(i, a0 + ul.getX(i) * (a1 - a0), b0 + ul.getY(i) * (b1 - b0));
    l.rotateY(-Math.atan2(0.014, Rr - 0.046)); l.translate(0.098, 0, -0.0030);
    giro.add(new THREE.Mesh(l, new THREE.MeshBasicMaterial({ map: atlas, color: 0xa0a0a0 })));
  }
  const volante = new THREE.Group();
  volante.position.set(lf + cubo.x, cubo.y - h, cubo.z);
  volante.quaternion.copy(qColuna);
  volante.add(giro);
  grupo.add(volante);

  // ---------- ponteiro do turbo e a lâmpada de troca ----------
  const quadro = new THREE.Group();
  quadro.position.set(lf + cF.x, cF.y - h, cF.z);
  quadro.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(uF, vF, nF));
  grupo.add(quadro);
  const ponteiro = ([u, v], raiz, comp, larg, cor) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-larg, raiz, 0, larg, raiz, 0, larg * 0.4, comp, 0, -larg, raiz, 0, larg * 0.4, comp, 0, -larg * 0.4, comp, 0], 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cor }));
    m.position.set(u, v, 0.0024);
    quadro.add(m);
    return m;
  };
  const pTurbo = ponteiro(TURBO, -0.004, 0.0195, 0.0009, 0xf0301c);
  const matLampada = new THREE.MeshBasicMaterial({ color: 0x4a0f0c });
  {
    const lente = new THREE.Mesh(new THREE.CircleGeometry(LAMPADA[2], 20), matLampada);
    lente.position.set(LAMPADA[0], LAMPADA[1], 0.0026);
    quadro.add(lente);
  }

  let dist = 0, tempo = 0, tempoTela = 0, tempoLcd = 1, piscar = 0;
  return {
    grupo,
    olho: [lf + OLHO_D[0], OLHO_D[1] - h, OLHO_D[2]],
    olhar: 7,                                       // o mostrador fica baixo, atrás do volante: o piloto olha um pouco mais para baixo
    espelho,
    relacao,
    zerarTrip() { dist = 0; tempo = 0; },
    atualizar(carro, dt) {
      giro.rotation.z = -(carro.dir || 0) * relacao;
      const rpm = Math.max(0, carro.rpm || 0);
      const bar = Math.min(2, -0.6 + 2.2 * (carro.motor ? carro.motor.boost : 0) * Math.min(1, (carro.entrada?.acelerador ?? 1) + 0.3));
      pTurbo.rotation.z = (BAR(bar) - 90) * RAD;
      // o cristal líquido muda aos saltos: só é redesenhado quando um trecho acende ou apaga
      tempoLcd += dt;
      if (tempoLcd > 0.04) { tempoLcd = 0; lcd.desenhar(rpm, Math.max(0, bar) / 2, rpm > 300 ? Math.min(1, (1.2 + rpm / 1500) / 7) : 0); }
      // a lâmpada vermelha acende perto do corte e pisca em cima dele
      piscar += dt;
      const acesa = carro.rpm > 7000 && (carro.rpm < 7350 || Math.floor(piscar * 12) % 2 === 0);
      matLampada.color.setHex(acesa ? 0xff3a22 : 0x4a0f0c);
      dist += Math.abs(carro.velFrente || 0) * dt;
      if (dist > 0.5) tempo += dt;
      tempoTela += dt;
      if (tempoTela > 0.25) { tempoTela = 0; trip.desenhar(dist / 1000, Math.abs(carro.velFrente || 0) * 3.6, tempo); }
    },
  };
}
