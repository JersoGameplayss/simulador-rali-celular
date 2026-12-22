// Cabine do Audi Sport quattro S1 E2 (1985) vista do banco do piloto, com o
// volante à esquerda. O que foi seguido (carros de fábrica do Grupo B):
// - painel do quattro com a capela retangular sobre os instrumentos e o tampo
//   forrado de feltro preto contra o reflexo no para-brisa;
// - instrumentos VDO de fundo preto: conta-giros de 0 a 10.000 rpm (faixa
//   vermelha a partir de 8.200), turbo, pressão de óleo, água e óleo;
// - console com painel de alumínio e interruptores de alavanca (ignição, bombas,
//   ventoinhas, luzes) e os botões de partida e de corta-tudo;
// - câmbio de 6 marchas em H com alavanca alta e freio de mão hidráulico
//   vertical ao lado, mais perto do piloto;
// - gaiola branca acompanhando as colunas e o teto, com X nas portas;
// - volante de três raios de alumínio com aro de couro;
// - do lado do navegador, o contador Halda Twinmaster e dois cronômetros sobre
//   o painel, luz de mapa e apoio de pés de alumínio;
// - bancos de concha com cintos de quatro pontos.
//
// Coordenadas da cabine: como as de perfil do carro (X a partir do eixo dianteiro,
// frente +; Y do chão; Z para a direita, piloto em Z = -0,36), mas com o X recuado
// de AVANCO. A cabine nasceu numa carroceria com o para-brisa 20 cm mais atrás; na
// carroceria medida nas fotos (malha_quattro.js) o piloto, o volante e os bancos
// ficam esses 20 cm mais à frente: o aro do volante cai em X -0,99 e o encosto do
// banco junto da coluna do meio, como nas fotos de lado e de porta aberta. O que é
// preso na lataria (gaiola nas colunas, tampo do painel até o vidro, parede de trás
// e retrovisor) é dado em X de perfil e convertido por xc(). A luz é assada nos
// vértices, como na cabine do Impreza.

import * as THREE from 'three';
import { PARTES } from './malha.js';
import { MEDIDAS_QUATTRO as MD } from './malha_quattro.js';
import { geometriaPronta } from './modelo.js';
import { Montador, V, UM, rotulo, mostrador, riscos, parafuso, grao, materialBrilho } from './cabine.js';

const AVANCO = 0.20;                      // quanto a cabine anda para a frente dentro da carroceria
const xc = (X) => X - AVANCO;             // X de perfil -> X da cabine
const X_ARCO = -1.72;                     // arco principal da gaiola, logo atrás da coluna do meio
export const OLHO_Q = [-1.50, 1.115, -0.36];
const CUBO = [-1.135, 0.790, -0.36];
const COLUNA = 22 * Math.PI / 180;
const PAINEL = { c: [-0.948, 0.912, -0.36], w: 0.40, h: 0.125 };
const TACO = { dz: 0, dy: 0, r: 0.052 };
const TURBO = { dz: -0.098, dy: -0.004, r: 0.030 };

const COR = {
  feltro: 0x1e1e20, painel: 0x2c2c2e, capela: 0x242426, chapa: 0xc4c4be, gaiola: 0xe2e2dc, porta: 0x222326,
  borracha: 0x0d0d0e, preto: 0x0a0a0b, aluminio: 0xa3a7ad, aco: 0x6b6f75, vermelho: 0xb5141c, couro: 0x161617, raio: 0xa9adb3,
};
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Luz que chega a um ponto desta cabine: para-brisa (mais em pé que o do Impreza),
// janelas dos lados, vidro de trás e luz rebatida; escuro embaixo do painel
function luzQuattro(X, Y, Z, nx, ny, nz) {
  const sobPainel = X > -0.95 && Y < 0.925 ? 1 : 0;
  const vF = (1 - 0.88 * sobPainel) * ss(0.30, 0.97, Y);
  let L = 0.95 * Math.max(0, 0.70 * nx + 0.71 * ny) * vF;
  const vL = ss(0.62, 1.0, Y);
  L += 0.45 * Math.max(0, 0.9 * nz + 0.42 * ny) * vL;
  L += 0.45 * Math.max(0, -0.9 * nz + 0.42 * ny) * vL;
  L += 0.25 * Math.max(0, -0.55 * nx + 0.83 * ny) * ss(0.5, 1.1, Y);
  L += 0.17 + 0.10 * ss(0.35, 1.2, Y);
  return [L, 0.05 * Math.pow(Math.max(0, ny), 6) * vF];
}

// ---------- texturas (desenhadas uma vez) ----------
const AW = 1024, AH = 1024;
const REG = {
  painel: [0, 0, 512, 160], interruptores: [512, 0, 256, 176], espelho: [768, 0, 256, 64], halda: [768, 64, 256, 112],
  buzina: [0, 304, 128, 128], relogio: [128, 304, 128, 128], porta: [0, 512, 512, 316], pisante: [512, 512, 256, 160],
};
const uvDe = ([x, y, w, h]) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];

// conta-giros VDO: fundo preto, 0 a 10 (x1000), faixa vermelha a partir de 8.200
function contaGiros(g, cx, cy, R) {
  const ang = (rpm) => (-225 + 270 * rpm / 10000) * Math.PI / 180;
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#d0d3d7'); aro.addColorStop(0.5, '#5a5d61'); aro.addColorStop(1, '#a9acb0');
  g.fillStyle = aro; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  const fundo = g.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
  fundo.addColorStop(0, '#1b1b1d'); fundo.addColorStop(1, '#070708');
  g.fillStyle = fundo; g.beginPath(); g.arc(cx, cy, R - 4, 0, 7); g.fill();
  g.strokeStyle = '#d0141c'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R - 11, ang(8200), ang(10000)); g.stroke();
  g.strokeStyle = '#eee';
  for (let rpm = 0; rpm <= 10000; rpm += 250) {
    const a = ang(rpm), maior = rpm % 1000 === 0, medio = rpm % 500 === 0;
    const r0 = R - 6, r1 = r0 - (maior ? 11 : medio ? 7 : 4);
    g.lineWidth = maior ? 3 : medio ? 2 : 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    if (maior) rotulo(g, String(rpm / 1000), cx + Math.cos(a) * (R - 27), cy + Math.sin(a) * (R - 27), 16, rpm >= 8000 ? '#ff4a4a' : '#f2f2f2');
  }
  rotulo(g, 'VDO', cx, cy - R * 0.36, 11, '#bbb', 'bold');
  rotulo(g, '1/min x 1000', cx, cy + R * 0.42, 8, '#aaa');
  g.fillStyle = '#333'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
}

function relogio(g, cx, cy, R) {
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#e3e5e8'); aro.addColorStop(0.5, '#6a6d72'); aro.addColorStop(1, '#c0c3c7');
  g.fillStyle = aro; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(cx, cy, R - 5, 0, 7); g.fill();
  g.strokeStyle = '#111';
  for (let k = 0; k < 60; k++) {
    const a = k / 60 * Math.PI * 2, r0 = R - 7, r1 = r0 - (k % 5 ? 3 : 7);
    g.lineWidth = k % 5 ? 1 : 2;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  for (let k = 1; k <= 12; k++) { const a = (k / 12 - 0.25) * Math.PI * 2; rotulo(g, String(k * 5), cx + Math.cos(a) * (R - 20), cy + Math.sin(a) * (R - 20), 9, '#111'); }
  rotulo(g, 'HEUER', cx, cy - R * 0.3, 8, '#222');
  g.strokeStyle = '#c8141c'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + R * 0.55, cy - R * 0.45); g.stroke();
  g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill();
}

function atlasQuattro() {
  const cv = document.createElement('canvas'); cv.width = AW * 2; cv.height = AH * 2;
  const g = cv.getContext('2d'); g.scale(2, 2);
  let s = 4242; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  g.fillStyle = '#101011'; g.fillRect(0, 0, AW, AH);
  // painel de instrumentos (512 x 160 = 0,40 x 0,125 m): chapa preta enrugada
  {
    const [x, y, w, h] = REG.painel;
    g.fillStyle = '#141416'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 7000; k++) { const c = rng() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${c},${c},${c},${rng() * 0.06})`; g.fillRect(x + rng() * w, y + rng() * h, 1.2, 1.2); }
    contaGiros(g, x + 256, y + 80, 66);
    mostrador(g, x + 130.6, y + 85, 38, -1, 2, 1, 'TURBO bar', null, 1.8);
    mostrador(g, x + 53.8, y + 85, 38, 0, 10, 2, 'ÖL bar', 5.2);
    mostrador(g, x + 381.4, y + 85, 38, 40, 120, 20, 'WASSER °C', 84, 110);
    mostrador(g, x + 458.2, y + 85, 38, 50, 150, 25, 'ÖL °C', 98, 130);
    [['#5a1010', 196], ['#5a3a08', 212], ['#0d4012', 300], ['#5a1010', 316]].forEach(([c, xx]) => {
      g.fillStyle = c; g.beginPath(); g.arc(x + xx, y + 150, 4, 0, 7); g.fill();
    });
    for (const [px, py] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) parafuso(g, x + px, y + py, 2.6);
    const sombra = g.createLinearGradient(0, y, 0, y + h);
    sombra.addColorStop(0, 'rgba(0,0,0,0.6)'); sombra.addColorStop(0.35, 'rgba(0,0,0,0.12)'); sombra.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sombra; g.fillRect(x, y, w, h);
  }
  // painel de interruptores de alumínio escovado (256 x 176 = 0,24 x 0,165 m)
  {
    const [x, y, w, h] = REG.interruptores;
    riscos(g, x, y, w, h, '#9fa3a8', 700, 0.18, rng);
    g.strokeStyle = '#3a3c40'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    for (const [px, py] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]]) parafuso(g, x + px, y + py, 3);
    const linhas = [['ZÜND', 'PUMPE 1', 'PUMPE 2', 'LÜFTER', 'LADE'], ['LICHT', 'ZUSATZ', 'WISCH', 'GEBL', 'HUPE']];
    linhas.forEach((nomes, li) => nomes.forEach((nome, k) => {
      const cx = x + 30 + k * 49, cy = y + 42 + li * 56;
      g.fillStyle = '#111'; g.fillRect(cx - 22, cy - 31, 44, 13);
      rotulo(g, nome, cx, cy - 24.5, 8, '#f2f2f2');
      g.fillStyle = '#3d3f43'; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
      g.fillStyle = '#d5d8dc'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(cx + 2, cy + 9, 4, 7, 0, 0, 7); g.fill();
    }));
    const botao = (cx, cy, cor, txt) => {
      g.fillStyle = '#1a1a1c'; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill();
      const gr = g.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 10);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, cor); gr.addColorStop(1, '#000');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fill();
      g.fillStyle = '#111'; g.fillRect(cx - 24, cy - 29, 48, 12); rotulo(g, txt, cx, cy - 23, 8, '#f2f2f2');
    };
    botao(x + 42, y + 150, '#1faa3a', 'START');
    botao(x + 100, y + 150, '#d11a1a', 'NOT-AUS');
    [['#0e5a18', 156], ['#6a4a08', 178], ['#6a1010', 200]].forEach(([c, xx]) => {
      g.fillStyle = '#222'; g.beginPath(); g.arc(x + xx, y + 152, 6, 0, 7); g.fill();
      g.fillStyle = c; g.beginPath(); g.arc(x + xx, y + 152, 4, 0, 7); g.fill();
    });
  }
  // moldura do Halda (os números vêm de outra textura, atualizada)
  {
    const [x, y, w, h] = REG.halda;
    g.fillStyle = '#26272a'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#0d0d0e'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    rotulo(g, 'HALDA  TWINMASTER', x + w / 2, y + 14, 10, '#d8d8d8');
    for (const yy of [30, 70]) { g.fillStyle = '#060607'; g.fillRect(x + 22, y + yy, 170, 30); }
    for (const [px, py] of [[218, 45], [218, 85]]) {
      g.fillStyle = '#0c0c0d'; g.beginPath(); g.arc(x + px, y + py, 11, 0, 7); g.fill();
      g.fillStyle = '#5a5c60'; g.beginPath(); g.arc(x + px, y + py, 7, 0, 7); g.fill();
    }
  }
  // retrovisor (pintado; ao vivo na cabine)
  {
    const [x, y, w, h] = REG.espelho;
    g.fillStyle = '#16171a'; g.fillRect(x, y, w, h);
    const vid = g.createLinearGradient(0, y + 10, 0, y + 44);
    vid.addColorStop(0, '#8d9cab'); vid.addColorStop(0.6, '#b3bfca'); vid.addColorStop(0.8, '#5d6a4c'); vid.addColorStop(1, '#3d4434');
    g.fillStyle = vid; g.beginPath(); g.moveTo(x + 38, y + 10); g.lineTo(x + 218, y + 10); g.lineTo(x + 236, y + 46); g.lineTo(x + 20, y + 46); g.closePath(); g.fill();
    g.fillStyle = '#0d0e10'; g.fillRect(x, y + 48, w, 16);
  }
  // botão da buzina com as argolas
  {
    const [x, y, w] = REG.buzina, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#101011'; g.fillRect(x, y, w, w);
    const gr = g.createRadialGradient(cx - 14, cy - 18, 4, cx, cy, 60);
    gr.addColorStop(0, '#3a3b3f'); gr.addColorStop(1, '#0c0c0d');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 62, 0, 7); g.fill();
    g.strokeStyle = '#c9ccd1'; g.lineWidth = 3;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(cx + (k - 1.5) * 19, cy, 13, 0, 7); g.stroke(); }
  }
  {
    const [x, y, w] = REG.relogio;
    g.fillStyle = '#1a1a1c'; g.fillRect(x, y, w, w);
    relogio(g, x + w / 2, y + w / 2, 58);
  }
  // forro da porta: chapa preta lisa, puxador de cinta vermelha
  {
    const [x, y, w, h] = REG.porta;
    g.fillStyle = '#1c1c1e'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 9000; k++) { const c = rng() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${c},${c},${c},${rng() * 0.07})`; g.fillRect(x + rng() * w, y + rng() * h, 1.5, 1.5); }
    const faixa = g.createLinearGradient(0, y, 0, y + 50); faixa.addColorStop(0, 'rgba(255,255,255,0.10)'); faixa.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = faixa; g.fillRect(x, y, w, 50);
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 52); g.lineTo(x + w, y + 52); g.stroke();
    g.fillStyle = '#b5141c'; g.fillRect(x + 300, y + 86, 150, 16);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x + 300, y + 100, 150, 3);
    for (const px of [306, 444]) parafuso(g, x + px, y + 94, 3.5);
    g.fillStyle = '#070708'; g.beginPath(); g.ellipse(x + 470, y + 96, 26, 15, 0, 0, 7); g.fill(); g.fillStyle = '#5a5b60'; g.fillRect(x + 455, y + 92, 30, 7);
    for (const [px, py] of [[14, 70], [498, 70], [14, 300], [256, 304], [498, 300]]) parafuso(g, x + px, y + py, 3);
  }
  // apoio de pés do navegador: alumínio xadrez
  {
    const [x, y, w, h] = REG.pisante;
    riscos(g, x, y, w, h, '#a9adb2', 400, 0.14, rng);
    for (let j = 0; j < 10; j++) for (let i = 0; i < 16; i++) {
      const px = x + 8 + i * 15.5, py = y + 8 + j * 15.5, a = (i + j) % 2 ? 0.6 : -0.6;
      g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = '#d7dadd'; g.fillRect(-5, -1.5, 10, 3); g.fillStyle = '#6d7075'; g.fillRect(-5, 1.5, 10, 1); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// números do Halda (tambores brancos sobre preto), atualizados algumas vezes por segundo
function telaHalda() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 112;
  const g = cv.getContext('2d');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  let ultimo = '';
  const tambor = (txt, y) => {
    const n = txt.length;
    for (let i = 0; i < n; i++) {
      const x = 24 + i * (166 / n);
      const gr = g.createLinearGradient(0, y, 0, y + 28);
      gr.addColorStop(0, '#2a2a2c'); gr.addColorStop(0.5, '#0b0b0c'); gr.addColorStop(1, '#2a2a2c');
      g.fillStyle = gr; g.fillRect(x, y + 1, 166 / n - 3, 28);
      g.fillStyle = txt[i] === '.' ? '#e8d24a' : '#f2f2ee'; g.font = 'bold 24px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt[i], x + (166 / n - 3) / 2, y + 16);
    }
  };
  const desenhar = (km) => {
    const a = km.toFixed(2).padStart(6, '0'), b = (km * 1.0).toFixed(1).padStart(6, '0');
    if (a + b === ultimo) return;
    ultimo = a + b;
    g.fillStyle = '#26272a'; g.fillRect(0, 0, 256, 112);
    rotulo(g, 'HALDA  TWINMASTER', 128, 14, 10, '#d8d8d8');
    tambor(a, 30); tambor(b, 70);
    for (const [px, py] of [[218, 45], [218, 85]]) {
      g.fillStyle = '#0c0c0d'; g.beginPath(); g.arc(px, py, 11, 0, 7); g.fill();
      g.fillStyle = '#5a5c60'; g.beginPath(); g.arc(px, py, 7, 0, 7); g.fill();
    }
    t.needsUpdate = true;
  };
  desenhar(0);
  return { textura: t, desenhar };
}

/**
 * Monta a cabine do quattro. P: parâmetros do carro (lf, hcg, relacaoVolante).
 * Devolve o mesmo que criarCabine: { grupo, atualizar(carro, dt), olho, espelho, relacao, zerarTrip }.
 */
export function criarCabineQuattro(P) {
  const lf = P.lf + AVANCO, h = P.hcg;
  const relacao = P.relacaoVolante || 6.5;
  const grupo = new THREE.Group();
  const M = new Montador(false, luzQuattro);
  const T = new Montador(true, luzQuattro);
  const B = new Montador(false, luzQuattro);
  const atlas = atlasQuattro();
  const dirZ = V(0, 0, 1);

  // ---------- painel: corpo, tampo de feltro até a base do vidro ----------
  const perfilPainel = [[-0.62, 0.60], [-0.90, 0.625], [-0.945, 0.74], [-0.958, 0.86], [-0.942, 0.902], [-0.895, 0.919], [-0.76, 0.925], [-0.628, 0.924]];
  M.extrudar(perfilPainel, -0.735, 0.735, COR.painel);
  // feltro por cima (fino, um tom mais escuro e sem brilho): a beira da frente acompanha o pé do
  // para-brisa, que é curvo na planta, e sobe num lábio até 5 mm abaixo do vidro, para não
  // sobrar fresta entre o painel e o vidro (limites conferidos no campo de distância da forma)
  const xFrente = (z) => xc(MD.parabrisa.p0[0] - 0.014 - 0.070 * (Math.min(Math.abs(z), 0.64) / 0.60) ** 2);
  const yLabio = (z) => 0.927 + 0.023 * (1 - ss(0.56, 0.64, Math.abs(z)));
  for (let i = 0; i < 24; i++) {
    const linha = (z) => [V(-0.893, 0.9215, z), V(-0.76, 0.9265, z), V(xFrente(z) - 0.035, 0.927, z), V(xFrente(z), yLabio(z), z)];
    const a = linha(-0.733 + i * (1.466 / 24)), b = linha(-0.733 + (i + 1) * (1.466 / 24));
    for (let k = 0; k < 3; k++) M.quad(a[k], b[k], b[k + 1], a[k + 1], COR.feltro, V(0, 1, 0));
  }
  // console central: sai do painel e desce até o túnel
  const perfilConsole = [[-1.22, 0.47], [-0.95, 0.47], [-0.90, 0.62], [-0.93, 0.80], [-0.955, 0.905], [-0.975, 0.902], [-1.00, 0.80], [-1.035, 0.66], [-1.22, 0.50]];
  M.extrudar(perfilConsole, -0.13, 0.13, COR.painel);
  M.extrudar([[-2.10, 0.22], [-1.15, 0.22], [-1.15, 0.47], [-1.30, 0.488], [-2.10, 0.488]], -0.125, 0.125, COR.chapa);

  // ---------- capela retangular sobre os instrumentos ----------
  {
    const zc = PAINEL.c[2];
    const sec = [[-0.590, 0.880], [-0.588, 0.962], [-0.580, 0.988], [-0.560, 1.002], [-0.500, 1.011], [zc, 1.015],
      [-0.220, 1.011], [-0.160, 1.002], [-0.140, 0.988], [-0.132, 0.962], [-0.130, 0.880]];
    const nrm = sec.map((p, i) => {
      const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)];
      let nz = b[1] - a[1], ny = -(b[0] - a[0]);
      const l = Math.hypot(nz, ny); nz /= l; ny /= l;
      if (nz * (p[0] - zc) + ny * (p[1] - 0.90) < 0) { nz = -nz; ny = -ny; }
      return [nz, ny];
    });
    const Xf = -0.78, Xl = (z) => -0.982 + 0.020 * ((z - zc) / 0.23) ** 2, e = 0.005;
    for (let i = 0; i < sec.length - 1; i++) {
      for (const lado of [1, -1]) {
        const off = lado > 0 ? 0 : -e;
        const pa = sec[i], pb = sec[i + 1], na = nrm[i], nb = nrm[i + 1];
        const A = (X, p, n) => V(X, p[1] + n[1] * off, p[0] + n[0] * off);
        const NA = V(0, na[1] * lado, na[0] * lado), NB = V(0, nb[1] * lado, nb[0] * lado);
        const a0 = A(Xf, pa, na), b0 = A(Xf, pb, nb), b1 = A(Xl(pb[0]), pb, nb), a1 = A(Xl(pa[0]), pa, na);
        const cor = lado > 0 ? COR.capela : 0x0c0c0d;
        const face = b0.clone().sub(a0).cross(b1.clone().sub(a0)).dot(NA) >= 0;
        const tri = face ? [[a0, NA], [b0, NB], [b1, NB], [a0, NA], [b1, NB], [a1, NA]] : [[a0, NA], [b1, NB], [b0, NB], [a0, NA], [a1, NA], [b1, NB]];
        for (const [p, n] of tri) M.vert(p, n, cor, null, lado > 0 ? -1 : 0.22);
      }
      const pa = sec[i], pb = sec[i + 1], na = nrm[i], nb = nrm[i + 1];
      const o = (p, n, k) => V(Xl(p[0]), p[1] - n[1] * k, p[0] - n[0] * k);
      M.quad(o(pa, na, 0), o(pb, nb, 0), o(pb, nb, e), o(pa, na, e), COR.capela, V(-1, 0, 0));
    }
  }

  // ---------- instrumentos, interruptores ----------
  const vPainel = V(OLHO_Q[0] - PAINEL.c[0], OLHO_Q[1] - PAINEL.c[1], 0).normalize();
  const cimaPainel = V(-vPainel.y, vPainel.x, 0).multiplyScalar(-1);
  if (cimaPainel.y < 0) cimaPainel.negate();
  const cPainel = V(...PAINEL.c);
  T.placa(cPainel, dirZ, cimaPainel, PAINEL.w, PAINEL.h, uvDe(REG.painel), 0.95);
  {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), vPainel);
    for (const [dz, dy, r] of [[0, 0, 0.0525], [-0.098, -0.004, 0.0302], [-0.158, -0.004, 0.0302], [0.098, -0.004, 0.0302], [0.158, -0.004, 0.0302]]) {
      const c = cPainel.clone().addScaledVector(dirZ, dz).addScaledVector(cimaPainel, dy).addScaledVector(vPainel, 0.0025);
      B.geo(new THREE.TorusGeometry(r, dz === 0 ? 0.0034 : 0.0026, 6, dz === 0 ? 40 : 28), new THREE.Matrix4().compose(c, q, UM), 0xc3c7cc);
    }
  }
  const nCons = V(-0.97, 0.24, 0).normalize();
  const cimaCons = V(nCons.y, -nCons.x, 0); if (cimaCons.y < 0) cimaCons.negate();
  const yI = 0.735, aI = 0.150, xI = -0.988;
  T.placa(V(xI, yI, 0).addScaledVector(nCons, 0.004), dirZ, cimaCons, 0.24, aI, uvDe(REG.interruptores), 0.95);
  M.caixa(0.012, aI + 0.008, 0.248, new THREE.Matrix4().compose(V(xI + 0.003, yI, 0), new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), nCons.clone().negate()), UM), 0x101113, 0.002);
  for (let li = 0; li < 2; li++) for (let k = 0; k < 5; k++) {
    const zz = -0.12 + (30 + k * 49) / 256 * 0.24, yy = yI + aI / 2 - (42 + li * 56) / 176 * aI;
    const base = V(xI, yy, zz).addScaledVector(nCons, 0.006);
    const ponta = base.clone().addScaledVector(nCons, 0.016).addScaledVector(cimaCons, k % 3 ? 0.008 : -0.008);
    B.barra(base.toArray(), base.clone().addScaledVector(nCons, 0.004).toArray(), 0.0042, 0x8d9198, 6);
    B.barra(base.toArray(), ponta.toArray(), 0.0019, 0xd4d7dc, 6, 0.0026);
  }
  // saídas de ar redondas nas pontas do painel
  for (const z of [-0.66, 0.66]) {
    M.geo(new THREE.CylinderGeometry(0.042, 0.046, 0.02, 20).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(-0.950, 0.858, z), 0x1a1a1b);
    M.geo(new THREE.CircleGeometry(0.034, 18).rotateY(-Math.PI / 2), new THREE.Matrix4().makeTranslation(-0.961, 0.858, z), 0x050506, 0.4);
    for (let k = -2; k <= 2; k++) M.caixa(0.006, 0.004, 0.062, new THREE.Matrix4().makeTranslation(-0.963, 0.858 + k * 0.012, z), 0x3a3a3c, 0.001);
  }

  // ---------- lado do navegador: Halda, cronômetros, luz de mapa, apoio de pés ----------
  const yH = V(0.30, 0.954, 0).normalize(), nH = V(0, 0, 1).cross(yH);
  const qH = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), yH, nH));
  const cH = V(-0.962, 0.840, 0.40);
  M.caixa(0.176, 0.082, 0.060, new THREE.Matrix4().compose(cH.clone().addScaledVector(nH, -0.031), qH, UM), 0x1c1d20, 0.006);
  const halda = telaHalda();
  const gHalda = new Montador(true, luzQuattro);
  gHalda.placa(cH.clone().addScaledVector(nH, 0.0005), V(0, 0, 1), yH, 0.17, 0.0744, [0, 0, 1, 1], 1);
  for (const z of [0.31, 0.47]) {
    const c = V(-0.905, 0.962, z), n = V(-0.45, 0.89, 0).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n);
    B.geo(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 22).rotateX(Math.PI / 2), new THREE.Matrix4().compose(c.clone().addScaledVector(n, -0.008), q, UM), 0x9da1a6);
    T.placa(c.clone().addScaledVector(n, 0.0005), V(0, 0, 1), V(0.89, 0.45, 0).normalize(), 0.058, 0.058, uvDe(REG.relogio), 0.9);
    M.caixa(0.03, 0.03, 0.02, new THREE.Matrix4().makeTranslation(-0.885, 0.935, z), 0x111113, 0.004);
  }
  M.tubo([[-0.90, 0.926, 0.60], [-0.93, 0.99, 0.60], [-0.98, 1.03, 0.57], [-1.02, 1.035, 0.53]], 0.006, 0x18191b, 10, 6);
  M.barra([-1.01, 1.035, 0.535], [-1.05, 1.025, 0.515], 0.014, 0x18191b, 10);
  T.placa(V(-0.80, 0.40, 0.40), dirZ, V(0.55, 0.835, 0).normalize(), 0.42, 0.26, uvDe(REG.pisante), 0.55);

  // ---------- coluna, luz de troca ----------
  const eixo = V(-Math.cos(COLUNA), Math.sin(COLUNA), 0);
  const cimaVol = V(Math.sin(COLUNA), Math.cos(COLUNA), 0);
  const cubo = V(...CUBO);
  const qColuna = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirZ, cimaVol, eixo));
  M.caixa(0.085, 0.075, 0.20, new THREE.Matrix4().compose(cubo.clone().addScaledVector(eixo, -0.16), qColuna, UM), COR.preto, 0.012);
  const cLuz = V(-0.972, 1.030, PAINEL.c[2]);
  M.barra([-0.962, 1.014, PAINEL.c[2]], cLuz.toArray(), 0.015, COR.preto, 10);

  // ---------- câmbio em H e freio de mão hidráulico (à direita do piloto) ----------
  for (let k = 0; k < 5; k++) M.barra([-1.30, 0.488 + k * 0.014, -0.010], [-1.30, 0.502 + k * 0.014, -0.010], 0.066 - k * 0.010, 0x2a2a2c, 16, 0.056 - k * 0.010);
  B.barra([-1.30, 0.55, -0.010], [-1.345, 0.82, -0.030], 0.0075, 0x8e9298, 6);
  B.geo(new THREE.SphereGeometry(0.022, 12, 8), new THREE.Matrix4().makeTranslation(-1.348, 0.838, -0.031), 0x141416);
  M.caixa(0.10, 0.03, 0.05, new THREE.Matrix4().makeTranslation(-1.48, 0.505, -0.13), COR.aco, 0.006);
  B.barra([-1.52, 0.525, -0.13], [-1.42, 0.525, -0.13], 0.016, 0xb89a4a, 10);
  B.barra([-1.48, 0.505, -0.13], [-1.40, 0.86, -0.17], 0.0105, 0x1a1b1d, 8);
  M.barra([-1.402, 0.845, -0.168], [-1.385, 0.95, -0.178], 0.0165, 0x101011, 10);

  // ---------- assoalho, parede corta-fogo, portas, gaiola, bancos ----------
  M.quad(V(-0.62, 0.23, -0.78), V(-2.55, 0.23, -0.78), V(-2.55, 0.23, 0.78), V(-0.62, 0.23, 0.78), COR.chapa, V(0, 1, 0));
  M.quad(V(-0.63, 0.23, -0.78), V(-0.63, 0.62, -0.78), V(-0.63, 0.62, 0.78), V(-0.63, 0.23, 0.78), COR.chapa, V(-1, 0, 0));
  // parede atrás dos bancos e a tampa do compartimento de trás (radiadores e tanque embaixo), até a traseira
  {
    const xp = xc(-1.80), xt = xc(-2.93);
    M.quad(V(xp, 0.74, -0.70), V(xt, 0.74, -0.70), V(xt, 0.74, 0.70), V(xp, 0.74, 0.70), 0x1a1a1c, V(0, 1, 0));
    M.quad(V(xp, 0.23, -0.74), V(xp, 0.74, -0.74), V(xp, 0.74, 0.74), V(xp, 0.23, 0.74), 0x1a1a1c, V(1, 0, 0));
  }
  const gBanco = geometriaPronta(PARTES.banco);
  for (const s of [1, -1]) {
    const z = s * 0.747, dentro = V(0, 0, -s);
    M.quad(V(-0.62, 0.23, z), V(-0.95, 0.23, z), V(-0.95, 0.92, z), V(-0.62, 0.90, z), COR.chapa, dentro);
    T.placa(V(-1.22, 0.62, z - s * 0.002), V(s > 0 ? -1 : 1, 0, 0), V(0, 1, 0), 1.0, 0.62, uvDe(REG.porta), 0.55);
    M.caixa(0.76, 0.022, 0.04, new THREE.Matrix4().makeTranslation(-1.38, 0.948, s * 0.715), COR.borracha, 0.006);
    // gaiola branca (X de perfil, conferido por dentro da lataria): a perna sobe do assoalho, acompanha
    // a coluna da frente uns 6 cm para dentro do vidro e vira o trilho do teto até o arco principal
    const xa = xc(X_ARCO);
    B.tubo([[-0.585, 0.32, 0.700], [-0.585, 0.80, 0.700], [-0.595, 0.93, 0.645], [-0.630, 0.99, 0.612], [-0.790, 1.11, 0.572], [-0.940, 1.215, 0.532],
      [-1.050, 1.283, 0.505], [-1.170, 1.303, 0.495], [-1.450, 1.306, 0.500], [X_ARCO, 1.300, 0.515]].map(([X, Y, Z]) => [xc(X), Y, s * Z]), 0.0195, COR.gaiola, 56, 12);
    // barra da porta na altura do quadril e a diagonal que desce da coluna (como na foto de porta aberta)
    B.barra([xc(-0.585), 0.56, s * 0.700], [xa, 0.56, s * 0.69], 0.0195, COR.gaiola, 12);
    B.barra([xc(-0.585), 0.86, s * 0.700], [xc(-0.93), 0.56, s * 0.698], 0.0175, COR.gaiola, 12);
    B.barra([xa, 0.32, s * 0.69], [xa, 0.92, s * 0.68], 0.0195, COR.gaiola, 12);
    B.barra([xa, 0.92, s * 0.68], [xa, 1.300, s * 0.515], 0.0195, COR.gaiola, 12);
    B.geo(new THREE.SphereGeometry(0.0195, 12, 8), new THREE.Matrix4().makeTranslation(xa, 1.300, s * 0.515), COR.gaiola);
    B.barra([xa, 1.296, s * 0.50], [xc(-2.45), 0.76, s * 0.56], 0.0195, COR.gaiola, 12);
    B.barra([xa, 1.288, s * 0.49], [xa, 0.40, s * -0.62], 0.0175, COR.gaiola, 12);
    B.barra([xa, 1.296, s * 0.49], [xc(-2.42), 0.78, s * -0.54], 0.0160, COR.gaiola, 10);
    // banco de concha com cintos
    M.pronta(gBanco, new THREE.Matrix4().makeTranslation(-1.41, 0.34, s * 0.36));
    B.barra([-1.45, 0.505, s * 0.36], [-1.425, 0.525, s * 0.36], 0.032, 0x9a9da2, 16);
    M.caixa(0.42, 0.03, 0.03, new THREE.Matrix4().makeTranslation(-1.37, 0.32, s * 0.36 + 0.19), 0x3a3c40, 0.004);
    M.caixa(0.42, 0.03, 0.03, new THREE.Matrix4().makeTranslation(-1.37, 0.32, s * 0.36 - 0.19), 0x3a3c40, 0.004);
  }
  B.barra([xc(X_ARCO), 0.93, -0.67], [xc(X_ARCO), 0.93, 0.67], 0.0175, COR.gaiola, 12);
  B.barra([xc(-1.050), 1.283, -0.505], [xc(-1.050), 1.283, 0.505], 0.0195, COR.gaiola, 12);
  B.barra([xc(X_ARCO), 1.300, -0.515], [xc(X_ARCO), 1.300, 0.515], 0.0195, COR.gaiola, 12);
  // extintor no túnel, entre os bancos
  B.barra([-1.60, 0.50, 0.0], [-1.95, 0.50, 0.0], 0.045, COR.vermelho, 16);
  M.barra([-1.58, 0.50, 0.0], [-1.55, 0.53, 0.0], 0.012, 0x222224, 8);

  // ---------- retrovisor largo ----------
  let espelho = null;
  {
    const c = V(xc(-0.905), 1.236, 0.0);
    const n = V(OLHO_Q[0], OLHO_Q[1], OLHO_Q[2]).sub(c).normalize();
    const atras = V(-3.0, 1.2, 0).sub(c).normalize();
    const nm = n.clone().add(atras).normalize();
    const xm = V(0, 1, 0).cross(nm).normalize().negate(), ym = nm.clone().cross(xm).normalize().negate();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xm.clone().negate(), ym, nm));
    M.caixa(0.235, 0.064, 0.026, new THREE.Matrix4().compose(c.clone().addScaledVector(nm, -0.016), q, UM), COR.preto, 0.011);
    T.placa(c.clone(), xm.clone().negate(), ym, 0.217, 0.052, uvDe(REG.espelho), 0.85);
    M.barra([c.x - 0.01, c.y + 0.028, 0], [xc(-0.985), 1.322, 0], 0.007, COR.preto, 6);
    const vidroEsp = new THREE.Mesh(new THREE.PlaneGeometry(0.217, 0.052), new THREE.MeshBasicMaterial({ color: 0xb4b8bc }));
    vidroEsp.position.set(lf + c.x, c.y - h, c.z).addScaledVector(nm, 0.0012);
    vidroEsp.quaternion.copy(q);
    vidroEsp.visible = false;
    grupo.add(vidroEsp);
    espelho = { malha: vidroEsp, pos: V(lf + c.x, c.y - h, c.z), alvo: V(lf - 3.0, 1.2 - h, 0), fov: 9.5, aspecto: 0.217 / 0.052, perto: 0.03 };
  }

  // ---------- malhas ----------
  const matCabine = grao(new THREE.MeshBasicMaterial({ vertexColors: true }), 0.55);
  const matTex = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas });
  const corpo = new THREE.Mesh(M.geometria(lf, -h, 1.0), matCabine);
  const placas = new THREE.Mesh(T.geometria(lf, -h, 1.0), matTex);
  const telaH = new THREE.Mesh(gHalda.geometria(lf, -h, 1), new THREE.MeshBasicMaterial({ map: halda.textura, color: 0xb0b0b0 }));
  const brilho = new THREE.Mesh(B.geometria(lf, -h, 1.25), materialBrilho());
  grupo.add(corpo, placas, brilho, telaH);

  // ---------- volante: três raios de alumínio furados, aro de couro ----------
  const W = new Montador(false, luzQuattro);
  const Rv = 0.180, prato = 0.055;
  W.geo(new THREE.TorusGeometry(Rv, 0.0158, 12, 64), new THREE.Matrix4().makeTranslation(0, 0, prato), COR.couro, 1);
  for (const a0 of [0.25, Math.PI - 0.95]) W.geo(new THREE.TorusGeometry(Rv, 0.0176, 10, 16, 0.7).rotateZ(a0), new THREE.Matrix4().makeTranslation(0, 0, prato), COR.couro, 1);
  {
    const marca = new THREE.TorusGeometry(Rv, 0.0166, 8, 4, 0.10);
    marca.rotateZ(Math.PI / 2 - 0.05);
    W.geo(marca, new THREE.Matrix4().makeTranslation(0, 0, prato), 0xe8e8e4, 1);
  }
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const r0 = 0.032, r1 = Rv - 0.010, comp = Math.hypot(r1 - r0, prato), incl = Math.atan2(prato, r1 - r0), wR = a === -Math.PI / 2 ? 0.036 : 0.042;
    const s = new THREE.Shape(); s.moveTo(-comp / 2, -wR * 0.55); s.lineTo(comp / 2, -wR * 0.42); s.lineTo(comp / 2, wR * 0.42); s.lineTo(-comp / 2, wR * 0.55); s.closePath();
    for (const f of [-0.22, 0.05, 0.30]) { const p = new THREE.Path(); p.absarc(f * comp, 0, wR * 0.17, 0, Math.PI * 2, true); s.holes.push(p); }
    const gR = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 10 });
    const meio = V(Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, prato / 2);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -incl, 0)));
    W.geo(gR, new THREE.Matrix4().compose(meio, q, UM), COR.raio, 1);
  }
  W.geo(new THREE.CylinderGeometry(0.058, 0.060, 0.010, 28).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0.004), 0x232427, 1);
  W.geo(new THREE.CylinderGeometry(0.044, 0.046, 0.034, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0.0), 0x141416, 1);
  W.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, -0.045), COR.aco, 1);
  const giro = new THREE.Group();
  giro.add(new THREE.Mesh(W.geometria(0, 0, 1, false), grao(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)));
  {
    const b = new THREE.CircleGeometry(0.040, 24);
    const [u0, v0, u1, v1] = uvDe(REG.buzina);
    const uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    b.translate(0, 0, 0.0175);
    giro.add(new THREE.Mesh(b, new THREE.MeshLambertMaterial({ map: atlas })));
  }
  const volante = new THREE.Group();
  volante.position.set(lf + cubo.x, cubo.y - h, cubo.z);
  volante.quaternion.copy(qColuna);
  volante.add(giro);
  grupo.add(volante);

  // ---------- ponteiros e luz de troca ----------
  const quadro = new THREE.Group();
  quadro.position.set(lf + cPainel.x, cPainel.y - h, cPainel.z);
  quadro.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirZ, cimaPainel, vPainel));
  grupo.add(quadro);
  const ponteiro = (comp, larg, cor) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-larg, -comp * 0.18, 0, larg, -comp * 0.18, 0, larg * 0.35, comp, 0,
      -larg, -comp * 0.18, 0, larg * 0.35, comp, 0, -larg * 0.35, comp, 0], 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cor }));
  };
  const pGiro = ponteiro(TACO.r * 0.86, 0.0016, 0xff6a1a);
  pGiro.position.set(TACO.dz, TACO.dy, 0.002);
  const pTurbo = ponteiro(TURBO.r * 0.78, 0.0011, 0xff6a1a);
  pTurbo.position.set(TURBO.dz, TURBO.dy, 0.002);
  quadro.add(pGiro, pTurbo);
  const matLuz = new THREE.MeshBasicMaterial({ color: 0x2a0606 });
  const lente = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), matLuz);
  lente.position.set(lf + cLuz.x - 0.008, cLuz.y - h + 0.003, cLuz.z);
  lente.quaternion.setFromUnitVectors(V(0, 0, 1), eixo.clone().add(V(0, 0.15, 0)).normalize());
  grupo.add(lente);

  let trip = 0, tempoTela = 0, piscar = 0;
  const angTaco = (rpm) => (-135 + 270 * Math.min(10400, Math.max(0, rpm)) / 10000) * Math.PI / 180;
  return {
    grupo,
    olho: [lf + OLHO_Q[0], OLHO_Q[1] - h, OLHO_Q[2]],
    espelho,
    relacao,
    zerarTrip() { trip = 0; },
    atualizar(carro, dt) {
      giro.rotation.z = -(carro.dir || 0) * relacao;
      pGiro.rotation.z = -angTaco(carro.rpm);
      const bar = Math.min(2, -0.6 + 2.4 * (carro.motor ? carro.motor.boost : 0) * Math.min(1, (carro.entrada?.acelerador ?? 1) + 0.3));
      pTurbo.rotation.z = -(-120 + 240 * (bar + 1) / 3) * Math.PI / 180;
      piscar += dt;
      const rpm = carro.rpm;
      const acesa = rpm > 7800 && (rpm < 8100 || Math.floor(piscar * 12) % 2 === 0);
      matLuz.color.setHex(acesa ? 0xff2a10 : 0x2a0606);
      trip += Math.abs(carro.velFrente || 0) * dt;
      tempoTela += dt;
      if (tempoTela > 0.25) { tempoTela = 0; halda.desenhar(trip / 1000); }
    },
  };
}
