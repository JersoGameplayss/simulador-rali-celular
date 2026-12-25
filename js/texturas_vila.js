// Texturas das casas, das placas e do que fica na rua no Col de Turini, desenhadas na hora: reboco, janelas com persiana, pedra, telha e as
// placas de lugar. Nada aqui é foto; o feitio vem de vídeos da estrada.
import { rngDe, tela, textura, corRGBA } from './texturas.js';

const cinza = (v, a = 1) => corRGBA(v, v, v, a);

/**
 * Pedaços de casa, 4 x 4 quadros de uns 3 m. 0 reboco, 1 janela de persiana aberta, 2 fechada, 3 janelinha; 4 porta, 5 portão, 6 vitrine, 7 pedra;
 * 8 telha, 9 chapa, 10 varanda de madeira, 11 tábuas; 12 janela de chalé, 13 beiral de telha, 14 fachada de longe, 15 forro.
 */
export function texCasas(q = 256) {
  const [c, ctx] = tela(q * 4, q * 4), r = rngDe(2606), em = (k, fn) => { ctx.save(); ctx.beginPath(); ctx.rect((k % 4) * q, Math.floor(k / 4) * q, q, q); ctx.clip(); ctx.translate((k % 4) * q, Math.floor(k / 4) * q); ctx.scale(q / 256, q / 256); fn(); ctx.restore(); };
  // reboco à colher, com remendos, escorridos e a barra encardida
  const reboco = (cor = '#ebe6dc') => {
    ctx.fillStyle = cor; ctx.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 260; k++) { ctx.fillStyle = r() < 0.5 ? `rgba(96,84,66,${0.012 + r() * 0.03})` : `rgba(255,255,255,${0.02 + r() * 0.05})`; ctx.beginPath(); ctx.ellipse(r() * 256, r() * 256, 4 + r() * 30, 3 + r() * 14, r() * 3, 0, 7); ctx.fill(); }
    for (let k = 0; k < 14; k++) { const x = r() * 256, h = 30 + r() * 170, g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(82,74,60,${0.04 + r() * 0.08})`); g.addColorStop(1, 'rgba(82,74,60,0)'); ctx.fillStyle = g; ctx.fillRect(x, 0, 2 + r() * 9, h); }
    for (let k = 0; k < 900; k++) { ctx.fillStyle = r() < 0.5 ? 'rgba(70,60,46,0.05)' : 'rgba(255,255,255,0.07)'; ctx.fillRect(r() * 256, r() * 256, 1.4, 1.4); }
  };
  const vidro = (x, y, w, h, colunas = 2, linhas = 3, moldura = '#d9d2c4') => {
    const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h); g.addColorStop(0, '#5d6b75'); g.addColorStop(0.35, '#323a40'); g.addColorStop(1, '#1b1f22'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(214,206,190,0.35)'; ctx.fillRect(x + 3, y + 4, w * 0.2, h - 8); ctx.fillRect(x + w * 0.8 - 3, y + 4, w * 0.2, h - 8);              // as cortinas
    ctx.fillStyle = moldura; ctx.fillRect(x, y, w, 4); ctx.fillRect(x, y + h - 5, w, 5); ctx.fillRect(x, y, 4, h); ctx.fillRect(x + w - 4, y, 4, h);
    for (let k = 1; k < colunas; k++) ctx.fillRect(x + w * k / colunas - 3, y, 6, h); for (let k = 1; k < linhas; k++) ctx.fillRect(x, y + h * k / linhas - 1.5, w, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(x, y, w, 7); ctx.fillRect(x, y, 5, h);                                                         // a sombra do vão
  };
  // folha de persiana de ripas, com a sombra dela na parede
  const folha = (x, y, w, h, cor, ripas = 22) => {
    ctx.fillStyle = 'rgba(40,34,26,0.35)'; ctx.fillRect(x + 4, y + 5, w, h); const [a, b, d] = cor; ctx.fillStyle = corRGBA(a, b, d); ctx.fillRect(x, y, w, h);
    for (let k = 0; k < ripas; k++) { const Y = y + 5 + (h - 10) * k / ripas, p = (h - 10) / ripas; ctx.fillStyle = corRGBA(a * 0.6, b * 0.6, d * 0.6); ctx.fillRect(x + 5, Y + p * 0.6, w - 10, p * 0.4); ctx.fillStyle = corRGBA(a * 1.18, b * 1.18, d * 1.18); ctx.fillRect(x + 5, Y, w - 10, p * 0.22); }
    ctx.strokeStyle = corRGBA(a * 0.75, b * 0.75, d * 0.75); ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); ctx.fillStyle = corRGBA(a * 0.85, b * 0.85, d * 0.85); ctx.fillRect(x + 4, y + h * 0.5 - 4, w - 8, 8);
  };
  const peitoril = (x, y, w) => { ctx.fillStyle = '#c9c0ae'; ctx.fillRect(x, y, w, 9); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x, y, w, 2); ctx.fillStyle = 'rgba(50,42,32,0.4)'; ctx.fillRect(x, y + 9, w, 4); ctx.fillStyle = 'rgba(80,70,56,0.10)'; ctx.fillRect(x + 4, y + 13, 7, 50); ctx.fillRect(x + w - 14, y + 13, 7, 38); };
  const tabuas = (cor, larg, deitado = false, y0 = 0, y1 = 256) => {
    for (let x = 0; x < 256; x += larg) { const v = 0.8 + 0.36 * r(), [a, b, d] = cor; ctx.fillStyle = corRGBA(a * v, b * v, d * v); if (deitado) ctx.fillRect(0, x, 256, larg); else ctx.fillRect(x, y0, larg, y1 - y0); for (let k = 0; k < 9; k++) { ctx.fillStyle = `rgba(20,12,6,${0.05 + r() * 0.16})`; const w = r() * larg; if (deitado) ctx.fillRect(r() * 200, x + w, 30 + r() * 120, 1); else ctx.fillRect(x + w, y0 + r() * (y1 - y0) * 0.7, 1, 20 + r() * 120); } ctx.fillStyle = 'rgba(10,6,3,0.7)'; if (deitado) ctx.fillRect(0, x, 256, 1.6); else ctx.fillRect(x, y0, 1.6, y1 - y0); }
  };
  const VERDE = [104, 122, 104], AZUL = [122, 140, 146], PARDO = [122, 86, 58];
  em(0, () => reboco());
  em(1, () => { reboco(); ctx.fillStyle = '#f3eee4'; ctx.fillRect(82, 48, 92, 146); vidro(90, 56, 76, 132); peitoril(78, 190, 100); folha(42, 54, 42, 136, VERDE); folha(172, 54, 42, 136, VERDE); });
  em(2, () => { reboco(); ctx.fillStyle = '#f3eee4'; ctx.fillRect(82, 48, 92, 146); folha(90, 56, 38, 134, AZUL); folha(128, 56, 38, 134, AZUL); peitoril(78, 190, 100); });
  em(3, () => { reboco(); ctx.fillStyle = '#f0ebe0'; ctx.fillRect(96, 78, 64, 84); vidro(102, 84, 52, 72, 2, 2); peitoril(92, 160, 72); });
  em(4, () => {                                   // porta de tábuas numa moldura de pedra em arco
    reboco(); ctx.fillStyle = '#b9ae9a'; ctx.beginPath(); ctx.moveTo(74, 256); ctx.lineTo(74, 96); ctx.arc(128, 96, 54, Math.PI, 0); ctx.lineTo(182, 256); ctx.fill(); ctx.strokeStyle = 'rgba(80,70,56,0.6)'; ctx.lineWidth = 1.5; for (let k = 0; k < 7; k++) { ctx.strokeRect(74, 100 + k * 23, 13, 23); ctx.strokeRect(169, 100 + k * 23, 13, 23); }
    ctx.save(); ctx.beginPath(); ctx.moveTo(88, 256); ctx.lineTo(88, 98); ctx.arc(128, 98, 40, Math.PI, 0); ctx.lineTo(168, 256); ctx.clip(); tabuas([98, 66, 44], 13); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(88, 50, 80, 24); ctx.fillRect(88, 50, 6, 210); ctx.fillStyle = '#2a2420'; ctx.fillRect(88, 134, 80, 4); ctx.fillStyle = '#b79a55'; ctx.fillRect(156, 176, 5, 12); ctx.restore(); ctx.fillStyle = '#a89e8b'; ctx.fillRect(66, 246, 124, 10);
  });
  em(5, () => { reboco(); ctx.fillStyle = '#c3b9a6'; ctx.fillRect(18, 42, 220, 214); ctx.save(); ctx.beginPath(); ctx.rect(30, 56, 196, 200); ctx.clip(); tabuas([112, 84, 60], 16.4); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(30, 56, 196, 9); ctx.fillStyle = 'rgba(20,14,8,0.85)'; ctx.fillRect(126, 56, 4, 200); ctx.fillStyle = 'rgba(30,20,12,0.5)'; ctx.fillRect(30, 96, 196, 7); ctx.fillRect(30, 208, 196, 7); ctx.restore(); });
  em(6, () => {                                   // restaurante: vidraças de caixilho de madeira, luz lá dentro e a tabuleta sem letreiro
    ctx.fillStyle = '#5b4330'; ctx.fillRect(0, 0, 256, 256); for (const x of [10, 92, 174]) { const g = ctx.createLinearGradient(0, 64, 0, 220); g.addColorStop(0, '#6e624c'); g.addColorStop(0.5, '#3a322a'); g.addColorStop(1, '#241f1b'); ctx.fillStyle = g; ctx.fillRect(x, 60, 72, 158); for (let k = 0; k < 7; k++) { ctx.fillStyle = `rgba(255,${190 + r() * 40},120,${0.12 + r() * 0.35})`; ctx.beginPath(); ctx.arc(x + 8 + r() * 56, 72 + r() * 60, 2 + r() * 5, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(180,196,206,0.16)'; ctx.beginPath(); ctx.moveTo(x, 60); ctx.lineTo(x + 40, 60); ctx.lineTo(x + 6, 218); ctx.lineTo(x, 218); ctx.fill(); ctx.fillStyle = '#7a5b40'; ctx.fillRect(x + 33, 60, 6, 158); ctx.fillRect(x, 108, 72, 5); }
    ctx.fillStyle = '#3b2b1f'; ctx.fillRect(0, 8, 256, 42); ctx.fillStyle = '#8d6d4c'; ctx.fillRect(4, 12, 248, 3); ctx.fillRect(4, 43, 248, 3); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 50, 256, 8);
  });
  em(7, () => {                                   // pedra irregular, com o rejunte de cal
    ctx.fillStyle = '#a79c88'; ctx.fillRect(0, 0, 256, 256); const P = [[150, 138, 116], [128, 118, 100], [168, 152, 124], [112, 106, 96], [142, 122, 94]];
    for (let y = -6; y < 256;) { const h = 16 + r() * 16; for (let x = -r() * 26; x < 256;) { const w = 18 + r() * r() * 46, [a, b, d] = P[Math.floor(r() * 5)], v = 0.8 + 0.34 * r(); ctx.fillStyle = corRGBA(a * v, b * v, d * v); ctx.beginPath(); ctx.moveTo(x + 3, y + 2 + r() * 3); ctx.lineTo(x + w - 3 - r() * 3, y + 2 + r() * 3); ctx.lineTo(x + w - 2, y + h - 3 - r() * 4); ctx.lineTo(x + 2 + r() * 3, y + h - 2 - r() * 3); ctx.fill(); ctx.fillStyle = 'rgba(255,248,230,0.14)'; ctx.fillRect(x + 4, y + 3, w - 9, 2); ctx.fillStyle = 'rgba(30,24,16,0.28)'; ctx.fillRect(x + 4, y + h - 5, w - 8, 2.4); x += w; } y += h; }
  });
  em(8, () => telhas(ctx, r, 256, 8, 7)); em(9, () => chapa(ctx, r, 256, 9));
  em(10, () => {                                  // guarda-corpo de tábuas recortadas, com o escuro da varanda atrás
    ctx.fillStyle = '#2b221b'; ctx.fillRect(0, 0, 256, 256); for (let x = 4; x < 256; x += 21.3) { const v = 0.85 + 0.3 * r(); ctx.fillStyle = corRGBA(124 * v, 84 * v, 52 * v); ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x + 14, 26); ctx.lineTo(x + 14, 104); ctx.quadraticCurveTo(x + 7, 128, x + 14, 152); ctx.lineTo(x + 14, 236); ctx.lineTo(x, 236); ctx.lineTo(x, 152); ctx.quadraticCurveTo(x + 7, 128, x, 104); ctx.fill(); ctx.fillStyle = 'rgba(255,220,170,0.16)'; ctx.fillRect(x, 28, 2, 206); }
    ctx.fillStyle = '#8a5f3c'; ctx.fillRect(0, 0, 256, 30); ctx.fillStyle = '#b98a5c'; ctx.fillRect(0, 0, 256, 6); ctx.fillStyle = '#75502f'; ctx.fillRect(0, 226, 256, 30); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 30, 256, 6);
  });
  em(11, () => tabuas([112, 78, 50], 18.3));
  em(12, () => { reboco('#f0eee8'); ctx.fillStyle = '#6d4c32'; ctx.fillRect(78, 56, 100, 128); vidro(86, 64, 84, 112, 2, 2, '#7d5a3c'); folha(38, 58, 40, 124, PARDO, 9); folha(178, 58, 40, 124, PARDO, 9); ctx.fillStyle = '#6d4c32'; ctx.fillRect(72, 182, 112, 11); ctx.fillStyle = 'rgba(50,42,32,0.35)'; ctx.fillRect(72, 193, 112, 4); });
  em(13, () => {                                  // três fiadas de telha debaixo do beiral
    reboco(); for (let j = 0; j < 3; j++) { const y = 26 + j * 62; ctx.fillStyle = 'rgba(46,34,24,0.55)'; ctx.fillRect(0, y, 256, 58); for (let x = (j % 2) * 16 - 16; x < 256; x += 32) { const v = 0.85 + 0.3 * r(); ctx.fillStyle = corRGBA(196 * v, 132 * v, 96 * v); ctx.beginPath(); ctx.arc(x + 16, y + 40, 14, Math.PI, 0); ctx.lineTo(x + 24, y + 40); ctx.arc(x + 16, y + 40, 8, 0, Math.PI, true); ctx.fill(); } ctx.fillStyle = '#e0d8c8'; ctx.fillRect(0, y + 44, 256, 12); }
  });
  em(14, () => { reboco(); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const x = 30 + k * 78, y = 18 + j * 84; ctx.fillStyle = '#2f363c'; ctx.fillRect(x, y, 28, 48); ctx.fillStyle = j === 2 && k === 1 ? '#6a4a33' : '#7e8c82'; if (r() < 0.35) ctx.fillRect(x, y, 28, 48); else { ctx.fillRect(x - 15, y, 14, 48); ctx.fillRect(x + 29, y, 14, 48); } } });
  em(15, () => tabuas([84, 62, 44], 25.6, true));
  const t = textura(c, false); t.anisotropy = 4; return t;
}

// Telha de canal: colunas de capa e bica, em fiadas, cada peça num tom; cinza, que a cor da foto aérea tinge
function telhas(ctx, r, lado, colunas, filas) {
  const w = lado / colunas, h = lado / filas; ctx.fillStyle = cinza(110); ctx.fillRect(0, 0, lado, lado);
  for (let k = 0; k < colunas; k++) for (let j = 0; j < filas; j++) {
    const x = k * w, y = j * h, v = 166 + 66 * r(), q = r() < 0.08 ? 0.72 : 1, g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, cinza(74)); g.addColorStop(0.16, cinza(v * 0.62 * q)); g.addColorStop(0.42, cinza(Math.min(255, v * 1.1) * q)); g.addColorStop(0.66, cinza(v * 0.86 * q)); g.addColorStop(0.84, cinza(98)); g.addColorStop(1, cinza(74)); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(x + w * 0.12, y + h - 3, w * 0.62, 3); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + w * 0.2, y, w * 0.45, 2);
    if (r() < 0.14) { ctx.fillStyle = `rgba(84,86,70,${0.2 + 0.3 * r()})`; ctx.beginPath(); ctx.ellipse(x + w * 0.45, y + h * r(), w * 0.3, h * 0.28, 0, 0, 7); ctx.fill(); }        // líquen
  }
}

// Chapa de aço em nervuras, com ferrugem escorrida
function chapa(ctx, r, lado, nervuras) {
  const w = lado / nervuras; ctx.fillStyle = cinza(196); ctx.fillRect(0, 0, lado, lado);
  for (let k = 0; k < 60; k++) { ctx.fillStyle = r() < 0.5 ? `rgba(110,84,62,${0.04 + r() * 0.1})` : `rgba(255,255,255,${0.03 + r() * 0.08})`; ctx.fillRect(r() * lado, 0, 3 + r() * 22, lado); }
  for (let k = 0; k < nervuras; k++) { const x = k * w; ctx.fillStyle = cinza(238); ctx.fillRect(x, 0, 4, lado); ctx.fillStyle = cinza(112); ctx.fillRect(x + 4, 0, 3.5, lado); } ctx.fillStyle = 'rgba(40,30,24,0.35)'; ctx.fillRect(0, lado * 0.62, lado, 2);
}

/** O telhado visto de perto, que se repete: 2 m de lado, cinza, para tingir. */
export function texTelhas(q = 256) { const [c, ctx] = tela(q, q); telhas(ctx, rngDe(2611), q, 8, 6); const t = textura(c); t.anisotropy = 4; return t; }
export function texChapa(q = 256) { const [c, ctx] = tela(q, q); chapa(ctx, rngDe(2612), q, 8); const t = textura(c); t.anisotropy = 4; return t; }

/**
 * Placas e miudezas da beira, 4 x 4 quadros. 0 setas brancas de direção (duas, uma em cima da outra), 1 seta do passo e tábua de trilha, 2 placa do passo e a de
 * aberto, 3 entrada e saída do lugar; 4 quadro do mapa, 5 quatro placas redondas e de perigo, 6 divisas azuis e as do rali, 7 dezesseis marcos de km;
 * 8 fita zebrada e rede laranja, 9 pedra do monumento, 10 quatro placas de controle do rali, 11 branco liso e vara de neve; 12 placa de pneu de inverno, 13 lado, frente e
 * traseira do motorhome, 14 tora de madeira, 15 areia e neve pisada.
 */
export function texPlacas(km = [], q = 256) {
  const [c, ctx] = tela(q * 4, q * 4), r = rngDe(2703), F = 'system-ui, "Helvetica Neue", Arial, sans-serif'; ctx.clearRect(0, 0, q * 4, q * 4);
  const em = (k, fn) => { ctx.save(); ctx.translate((k % 4) * q, Math.floor(k / 4) * q); ctx.beginPath(); ctx.rect(1, 1, q - 2, q - 2); ctx.clip(); ctx.scale(q / 256, q / 256); fn(); ctx.restore(); };
  const texto = (s, x, y, tam, cor = '#15181b', larg = 220, peso = 'bold', lado = 'center') => { ctx.fillStyle = cor; ctx.font = `${peso} ${tam}px ${F}`; ctx.textAlign = lado; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y, larg); };
  const seta = (y, h, dir, fundo = '#f0f1ee', borda = '#1b1e22') => { const p = (m) => { ctx.beginPath(); if (dir < 0) { ctx.moveTo(4 + m, y + h / 2); ctx.lineTo(34 + m * 0.6, y + m); ctx.lineTo(252 - m, y + m); ctx.lineTo(252 - m, y + h - m); ctx.lineTo(34 + m * 0.6, y + h - m); } else { ctx.moveTo(252 - m, y + h / 2); ctx.lineTo(222 - m * 0.6, y + m); ctx.lineTo(4 + m, y + m); ctx.lineTo(4 + m, y + h - m); ctx.lineTo(222 - m * 0.6, y + h - m); } ctx.closePath(); }; ctx.fillStyle = '#c9ccc9'; p(0); ctx.fill(); ctx.fillStyle = fundo; p(2); ctx.fill(); ctx.strokeStyle = borda; ctx.lineWidth = 2.4; p(6); ctx.stroke(); };
  const sujo = (x, y, w, h, f = 1) => { for (let k = 0; k < 26 * f; k++) { ctx.fillStyle = `rgba(70,62,48,${0.02 + r() * 0.07})`; ctx.fillRect(x + r() * w, y + r() * h, 1 + r() * 18, 1 + r() * 26); } };
  em(0, () => { seta(6, 116, -1); texto('8   PEÏRA-CAVA', 142, 44, 27); texto('47   NICE', 142, 84, 27); seta(134, 116, 1); texto('LA BOLLÈNE-VBIE   12', 116, 172, 25, undefined, 204); texto('NICE   67', 116, 212, 27); });
  em(1, () => { seta(6, 116, 1); texto("Camp d'Argent", 116, 44, 28, undefined, 200, 'italic bold'); texto("Circuit de l'Authion", 116, 84, 25, undefined, 200, 'italic bold');
    for (const [y, t] of [[136, "L'AUTHION"], [198, 'BAISSE DE LA CABANETTE']]) { ctx.fillStyle = '#a87b4a'; ctx.beginPath(); ctx.moveTo(8, y + 24); ctx.lineTo(30, y); ctx.lineTo(248, y); ctx.lineTo(248, y + 48); ctx.lineTo(30, y + 48); ctx.fill(); for (let k = 0; k < 12; k++) { ctx.fillStyle = `rgba(70,42,18,${0.1 + r() * 0.2})`; ctx.fillRect(30 + r() * 60, y + r() * 48, 60 + r() * 100, 1.4); } texto(t, 140, y + 25, 21, '#3a2412', 200); } });
  em(2, () => { ctx.fillStyle = '#e9e9e4'; ctx.fillRect(2, 2, 252, 124); ctx.fillStyle = '#17191b'; ctx.fillRect(9, 9, 238, 110); texto('COL DE TURINI', 128, 48, 33, '#f3f3ee', 224); texto('altitude  1607 m', 128, 90, 25, '#f3f3ee', 224); ctx.fillStyle = '#d9dad6'; ctx.fillRect(2, 134, 252, 118); ctx.fillStyle = '#f4f4f0'; ctx.fillRect(7, 139, 242, 108); texto('COL DE TURINI', 128, 166, 30, '#14171a', 220); ctx.fillStyle = '#1c7a3e'; ctx.fillRect(50, 192, 156, 44); texto('OUVERT', 128, 215, 32, '#f6f7f2'); });
  em(3, () => { for (const [y, sai] of [[6, 0], [134, 1]]) { ctx.fillStyle = '#b91f24'; ctx.fillRect(2, y, 252, 116); ctx.fillStyle = '#f3f3ef'; ctx.fillRect(12, y + 10, 232, 96); texto('LA BOLLÈNE-', 128, y + 40, 31, '#14171a', 214); texto('VÉSUBIE', 128, y + 78, 31, '#14171a', 214); if (sai) { ctx.strokeStyle = '#b91f24'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(14, y + 104); ctx.lineTo(242, y + 12); ctx.stroke(); } } });
  em(4, () => {                                   // quadro azul com o mapa, recortado em cima como as montanhas
    ctx.fillStyle = '#1c5b94'; ctx.beginPath(); ctx.moveTo(8, 254); ctx.lineTo(8, 78); ctx.lineTo(54, 44); ctx.lineTo(84, 60); ctx.lineTo(132, 18); ctx.lineTo(168, 46); ctx.lineTo(202, 26); ctx.lineTo(248, 62); ctx.lineTo(248, 254); ctx.fill(); ctx.fillStyle = '#5f9cc8'; ctx.beginPath(); ctx.moveTo(8, 92); ctx.lineTo(60, 62); ctx.lineTo(96, 80); ctx.lineTo(140, 44); ctx.lineTo(196, 74); ctx.lineTo(248, 82); ctx.lineTo(248, 104); ctx.lineTo(8, 112); ctx.fill();
    ctx.fillStyle = '#d9d7b8'; ctx.fillRect(66, 122, 96, 104); ctx.fillStyle = '#86a56b'; for (let k = 0; k < 14; k++) { ctx.beginPath(); ctx.ellipse(70 + r() * 88, 126 + r() * 96, 5 + r() * 14, 4 + r() * 9, r() * 3, 0, 7); ctx.fill(); } ctx.strokeStyle = '#c23a2a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(68, 216); ctx.bezierCurveTo(120, 210, 70, 170, 112, 166); ctx.bezierCurveTo(150, 160, 110, 134, 158, 128); ctx.stroke(); for (let k = 0; k < 22; k++) { ctx.fillStyle = `rgba(240,244,248,${0.5 + r() * 0.4})`; ctx.fillRect(k % 2 ? 172 : 18, 122 + (k >> 1) * 10, 20 + r() * 46, 3); }
  });
  em(5, () => {                                   // 30, prioridade para quem vem, curvas perigosas e queda de pedras
    const roda = (x, y, fn) => { ctx.fillStyle = '#c21f26'; ctx.beginPath(); ctx.arc(x, y, 60, 0, 7); ctx.fill(); ctx.fillStyle = '#f4f4f0'; ctx.beginPath(); ctx.arc(x, y, 46, 0, 7); ctx.fill(); fn(x, y); }; roda(64, 64, (x, y) => texto('30', x, y + 3, 58)); roda(192, 64, (x, y) => { const s = (dx, d, cor) => { ctx.fillStyle = cor; ctx.fillRect(x + dx - 5, y - 26, 10, 52); ctx.beginPath(); ctx.moveTo(x + dx - 14, y + d * 14); ctx.lineTo(x + dx + 14, y + d * 14); ctx.lineTo(x + dx, y + d * 36); ctx.fill(); }; s(-16, 1, '#15181b'); s(16, -1, '#c21f26'); });
    const tri = (x, y, fn) => { const p = (m) => { ctx.beginPath(); ctx.moveTo(x, y - 58 + m * 1.7); ctx.lineTo(x + 62 - m * 1.5, y + 50 - m * 0.9); ctx.lineTo(x - 62 + m * 1.5, y + 50 - m * 0.9); ctx.closePath(); }; ctx.fillStyle = '#c21f26'; p(0); ctx.fill(); ctx.fillStyle = '#f4f4f0'; p(11); ctx.fill(); fn(x, y); }; tri(64, 196, (x, y) => { ctx.strokeStyle = '#15181b'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x + 9, y + 34); ctx.bezierCurveTo(x + 14, y + 6, x - 22, y + 12, x - 6, y - 14); ctx.stroke(); ctx.fillStyle = '#15181b'; ctx.beginPath(); ctx.moveTo(x - 15, y - 8); ctx.lineTo(x + 5, y - 8); ctx.lineTo(x - 3, y - 26); ctx.fill(); });
    tri(192, 196, (x, y) => { ctx.fillStyle = '#15181b'; ctx.beginPath(); ctx.moveTo(x - 30, y + 36); ctx.lineTo(x - 22, y - 6); ctx.lineTo(x - 8, y - 16); ctx.lineTo(x - 2, y + 36); ctx.fill(); for (const [a, b, s] of [[8, -4, 5], [16, 12, 6], [6, 22, 5], [24, 26, 6], [14, 32, 4]]) ctx.fillRect(x + a, y + b, s, s); });
  });
  em(6, () => { for (const [y, a, b, dir] of [[6, '#1d4fa0', '#f3f4f4', 1], [134, '#f3f4f2', '#c3222a', 1]]) { ctx.fillStyle = '#e8eaea'; ctx.fillRect(2, y, 252, 116); ctx.fillStyle = a; ctx.fillRect(7, y + 5, 242, 106); ctx.fillStyle = b; for (let k = 0; k < 3; k++) { const x = 18 + k * 78; ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x + 34, y + 12); ctx.lineTo(x + 70, y + 58); ctx.lineTo(x + 34, y + 104); ctx.lineTo(x, y + 104); ctx.lineTo(x + 36, y + 58); ctx.fill(); } } });
  em(7, () => { for (let k = 0; k < 16; k++) { const x = (k % 4) * 64, y = Math.floor(k / 4) * 64; ctx.fillStyle = '#e9e7df'; ctx.fillRect(x, y, 64, 64); ctx.fillStyle = '#e0b21e'; ctx.fillRect(x, y, 64, 19); texto('D 70', x + 32, y + 10, 15, '#1c1b18', 56); texto(String(km[k] ?? k + 1), x + 32, y + 42, 32, '#1c1b18', 56); } sujo(0, 0, 256, 256, 2); });
  em(8, () => { ctx.save(); ctx.beginPath(); ctx.rect(0, 4, 256, 54); ctx.clip(); ctx.fillStyle = '#eceeec'; ctx.fillRect(0, 0, 256, 60); ctx.fillStyle = '#c9252b'; for (let x = -40; x < 260; x += 42) { ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x + 21, 58); ctx.lineTo(x + 45, 4); ctx.lineTo(x + 24, 4); ctx.fill(); } ctx.restore();
    ctx.strokeStyle = '#e2601c'; ctx.lineWidth = 5.5; for (let x = 6; x < 256; x += 15.6) { ctx.beginPath(); ctx.moveTo(x, 74); ctx.lineTo(x, 252); ctx.stroke(); } for (let y = 76; y < 254; y += 14.6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); } });
  em(9, () => { ctx.fillStyle = '#b3aca0'; ctx.fillRect(0, 0, 256, 256); for (let k = 0; k < 900; k++) { const v = 130 + r() * 90; ctx.fillStyle = corRGBA(v, v * 0.97, v * 0.9, 0.25); ctx.fillRect(r() * 256, r() * 256, 2 + r() * 7, 2 + r() * 5); } ctx.fillStyle = 'rgba(70,64,54,0.75)'; ctx.fillRect(120, 40, 16, 150); ctx.fillRect(92, 70, 72, 14); ctx.fillRect(80, 104, 96, 14); });
  em(10, () => {                                  // relógio e bandeira, em amarelo e vermelho
    const placa = (x, y, fundo, fn) => { ctx.fillStyle = '#dfe1df'; ctx.fillRect(x + 4, y + 4, 120, 120); ctx.fillStyle = fundo; ctx.fillRect(x + 8, y + 8, 112, 112); fn(x + 64, y + 64); }, relogio = (x, y) => { ctx.strokeStyle = '#15171a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(x, y, 38, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.lineTo(x, y); ctx.lineTo(x + 18, y + 10); ctx.stroke(); }, pano = (x, y) => { ctx.fillStyle = '#15171a'; ctx.fillRect(x - 36, y - 40, 6, 84); for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) { ctx.fillStyle = (a + b) % 2 ? '#15171a' : '#f2f3f1'; ctx.fillRect(x - 30 + a * 13, y - 38 + b * 13, 13, 13); } }, chama = (x, y) => { ctx.fillStyle = '#15171a'; ctx.fillRect(x - 34, y - 40, 6, 84); ctx.beginPath(); ctx.moveTo(x - 28, y - 38); ctx.quadraticCurveTo(x, y - 52, x + 38, y - 34); ctx.lineTo(x + 38, y + 8); ctx.quadraticCurveTo(x, y - 8, x - 28, y + 6); ctx.fill(); };
    placa(0, 0, '#e8b81c', relogio); placa(128, 0, '#c3242a', relogio); placa(0, 128, '#c3242a', chama); placa(128, 128, '#c3242a', pano);
  });
  em(11, () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 256, 128); for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#22201e' : '#c9402a'; ctx.fillRect(0, 128 + k * 16, 128, 16); } for (let k = 0; k < 60; k++) { const v = 90 + r() * 60; ctx.fillStyle = corRGBA(v, v * 0.76, v * 0.52, 0.5); ctx.fillRect(128 + r() * 128, 128, 1 + r() * 6, 128); } });
  em(12, () => { ctx.fillStyle = '#e6e8e8'; ctx.fillRect(30, 2, 196, 176); ctx.fillStyle = '#1f55a5'; ctx.fillRect(36, 8, 184, 164); ctx.fillStyle = '#f5f6f6'; ctx.beginPath(); ctx.moveTo(48, 116); ctx.lineTo(96, 40); ctx.lineTo(124, 78); ctx.lineTo(146, 50); ctx.lineTo(206, 116); ctx.fill(); ctx.strokeStyle = '#f5f6f6'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(128, 136, 24, 0, 7); ctx.stroke(); ctx.lineWidth = 3; for (let k = 0; k < 6; k++) { const a = k * 1.047; ctx.beginPath(); ctx.moveTo(184, 34); ctx.lineTo(184 + 15 * Math.cos(a), 34 + 15 * Math.sin(a)); ctx.stroke(); } ctx.fillStyle = '#e9ebea'; ctx.fillRect(30, 184, 196, 68); texto('DU 1/11', 128, 204, 27); texto('AU 31/3', 128, 234, 27); });
  em(13, () => {                                  // motorhome branco: o lado (porta, janelas e faixa), a frente e a traseira
    ctx.fillStyle = '#eceeed'; ctx.fillRect(0, 0, 256, 256); ctx.fillStyle = '#3a4149'; for (const [x, y, w, h] of [[14, 30, 40, 24], [74, 32, 44, 26], [206, 46, 42, 32], [26, 146, 78, 40], [156, 142, 78, 30]]) { ctx.fillStyle = '#2b3238'; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(170,190,205,0.35)'; ctx.fillRect(x + 2, y + 2, w - 4, h * 0.35); } ctx.strokeStyle = '#b9bdbc'; ctx.lineWidth = 2; ctx.strokeRect(136, 22, 34, 88); ctx.strokeRect(202, 40, 48, 70); ctx.fillStyle = '#6f8fae'; ctx.fillRect(0, 74, 200, 6); ctx.fillStyle = '#a63a34'; ctx.fillRect(0, 82, 200, 3); ctx.fillStyle = '#23262a'; ctx.fillRect(0, 114, 256, 14); ctx.fillStyle = '#121315'; for (const x of [52, 214]) { ctx.beginPath(); ctx.arc(x, 116, 15, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#c9cccb'; ctx.fillRect(14, 206, 100, 14); ctx.fillStyle = '#fbf7e4'; ctx.fillRect(12, 194, 18, 12); ctx.fillRect(98, 194, 18, 12); ctx.fillStyle = '#b3262a'; ctx.fillRect(138, 200, 10, 22); ctx.fillRect(242, 200, 10, 22); ctx.fillStyle = '#23262a'; ctx.fillRect(0, 236, 256, 20);
  });
  em(14, () => { ctx.fillStyle = '#8a7256'; ctx.fillRect(0, 0, 256, 256); for (let k = 0; k < 260; k++) { const v = 0.55 + r() * 0.75; ctx.fillStyle = corRGBA(140 * v, 114 * v, 84 * v, 0.45); ctx.fillRect(r() * 200 - 20, r() * 256, 40 + r() * 200, 1 + r() * 3); } });
  em(15, () => { ctx.fillStyle = '#e8ecf1'; ctx.fillRect(0, 0, 256, 256); for (let k = 0; k < 700; k++) { const v = 200 + r() * 55; ctx.fillStyle = corRGBA(v * 0.97, v * 0.985, v, 0.3); ctx.beginPath(); ctx.ellipse(r() * 256, r() * 256, 2 + r() * 10, 1.5 + r() * 6, r() * 3, 0, 7); ctx.fill(); } });
  const t = textura(c, false); t.anisotropy = 4; return t;
}
