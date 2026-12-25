// Estrada da Graciosa: o Portal com o sino, os quiosques e os mirantes dos recantos, as casas do planalto, as placas, os balizadores amarelos,
// os postes de luz e o público. Tudo é marcado no sentido de ida (S em m, d positivo à direita de quem sobe); ver js/graciosa_obras.js.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { sorteio, Malha, faixasDePano } from './beira.js';
import { geoCarroParado } from './carro_parado.js';
import { figura } from './llandudno_rua.js';
import { quadro, caixote } from './turini_muros.js';
import { PATIO } from './graciosa_obras.js';
import { texGente, GENTE } from './texturas_gente.js';
import { texFaixas, FAIXAS } from './texturas_lugares.js';
import { texPlacasGraciosa, texCasasGraciosa } from './texturas_graciosa.js';

const Q = (k, [a, b, c, d] = [0, 0, 1, 1], f = 0.002) => { const x = k % 4, y = Math.floor(k / 4), X = (t) => (x + t) / 4, Y = (t) => 1 - (y + t) / 4; return [X(a) + f, Y(d) + f, X(c) - f, Y(b) - f]; };       // quadro k da folha de placas; [esquerda, cima, direita, baixo] dentro dele
const CIMA = [0, 0, 1, 0.5], BAIXO = [0, 0.5, 1, 1], BRANCO = [1, 1, 1], ACO = [0.36, 0.37, 0.37], LISO = Q(12, [0.6, 0.3, 0.98, 0.98]), FITA = Q(12, [0, 0.01, 1, 0.18]), BALIZA = Q(12, [0.01, 0.26, 0.24, 0.99]), MADEIRA = Q(12, [0.32, 0.26, 0.54, 0.99]), LONA = Q(13, CIMA), LONA2 = Q(13, BAIXO);
const NADA = [0, 0, 0, 0], ZERO = () => 0;

// ---------- placas ----------

/** Chapa num poste (ou dois), de frente para quem vem no sentido `vem` (1: subindo); d: m do eixo; alt: do chão ao meio dela. `losango` gira a chapa 45°. */
function chapa(P, m, S, d, alt, w, h, uv, { vem = m.sentido, pes = 1, giro = 0, losango = false, espelha = false } = {}) {
  const p = m.ponto(S, d), [qx, qz] = m.xz(S - 16 * vem, 0), a = Math.atan2(qx - p[0], qz - p[2]) + giro, c = Math.cos(a), s = Math.sin(a), y = p[1] + alt, sm = m.sombra(S, d) * 0.8, luz = () => sm, C = (x, Y, z) => [p[0] + x * c + z * s, Y, p[2] - x * s + z * c];
  if (Math.abs(p[1] - m.pista(S)) > 2.4) return;
  const e = losango ? Math.SQRT1_2 : 1, K = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => (losango ? [(u - v) / 2 * w * e, (u + v) / 2 * h * e] : [u * w / 2, v * h / 2])), U = espelha && !losango ? [uv[2], uv[1], uv[0], uv[3]] : uv;
  const V = K.map(([X, Y]) => C(X, y + Y, 0)), T = K.map(([X, Y]) => C(X, y + Y, -0.02));
  if (losango && espelha) { const base = P.n, us = [[uv[0], uv[3]], [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]]]; [V[0], V[1], V[2], V[3]].forEach((v, k) => P.v(...v, ...[us[1], us[0], us[3], us[2]][k], 1, sm, 0)); P.quad(base, base + 1, base + 2, base + 3); } else quadro(P, V, U, BRANCO, luz);
  quadro(P, [T[1], T[0], T[3], T[2]], LISO, ACO.map((v) => v * 0.7), luz);
  for (const x of pes > 1 ? [-w * 0.36, w * 0.36] : pes ? [0] : []) caixote(P, C, x - 0.035, x + 0.035, p[1] - 0.4, y + (losango ? 0 : h / 2), -0.1, -0.03, losango || pes > 1 ? MADEIRA : LISO, losango || pes > 1 ? BRANCO : ACO, luz, 0);
}

function placas(im, est, m, L, curvas) {
  const beira = (S, l, a = 1.0) => { const o = m.muro(S, l); return l * (o ? o + 0.6 : m.meia(S) + a); }, v = m.sentido, P = (S) => L.em(S, 'placas'), cabe = (S, d) => S > 30 && S < m.n - 40 && Math.abs(d) < m.folga(S, Math.sign(d)) - 0.8;
  for (const c of curvas) {
    // o aviso amarelo, uns 55 m antes, do lado de quem vem
    const S = v > 0 ? c.a - 55 : c.b + 55, l = v, d = beira(S, l, 1.3), direita = c.k * v > 0; if (c.R < 34 && cabe(S, d)) chapa(P(S), m, S, d, 1.9, 0.86, 0.86, Q(0), { losango: true, espelha: !direita });
    // as divisas por fora da curva fechada
    if (c.R < 24) { const fora = -Math.sign(c.k), n = clamp(Math.round((c.b - c.a) / 7), 3, 7); for (let j = 0; j < n; j++) { const s = c.a + (c.b - c.a) * (j + 0.5) / n, e = beira(s, fora, 1.1); if (cabe(s, e)) chapa(P(s), m, s, e, m.muro(s, fora) ? 1.25 : 0.95, 0.5, 0.62, Q(1), { espelha: !direita }); } }
  }
  const I = est.inicio, F = est.fim, a = est.invertido ? est.n - 1 - I : I, b = est.invertido ? est.n - 1 - F : F;       // largada e chegada, no traçado de ida
  for (const [S, k] of [[a - 34 * v, 2], [a, 0], [b - 100 * v, 1], [b, 1]]) for (const l of [1, -1]) { const d = beira(S, l, 1.2); if (S > 3 && S < m.n - 4) chapa(P(S), m, S, d, 1.55, 0.72, 0.72, Q(3, [k % 2 / 2, (k >> 1) / 2, k % 2 / 2 + 0.5, (k >> 1) / 2 + 0.5])); }
  // o nome de cada recanto, na chegada dele, a placa da estrada, a do rio e a do limite
  const R = est.marcos.recantos, NOME = { maecatira: 0, ferradura: 1, belavista: 2, grota: 3, cascata: 4, lacerda: 5, portal: 6 };
  for (const [ra, rb, l, , nome] of R) if (nome in NOME) { const S = v > 0 ? ra - 24 : rb + 24, d = beira(S, l, 1.7); if (cabe(S, d)) chapa(P(S), m, S, d, 1.75, 1.9, 0.95, Q(8 + (NOME[nome] >> 1), NOME[nome] % 2 ? BAIXO : CIMA), { pes: 2 }); }
  for (const S of [250, 1400, 6300, 11700, 16300]) { const d = beira(S, v, 1.8); if (cabe(S, d)) chapa(P(S), m, S, d, 1.9, 1.7, 1.7, Q(2), { pes: 2 }); }
  for (const S of [480, 1720, 3300, 5000, 7700, 9900, 12000, 13900, 15900]) { const d = beira(S, v, 1.2); if (cabe(S, d)) chapa(P(S), m, S, d, 2.0, 0.66, 0.66, Q(6)); }
  { const [pa, pb] = est.marcos.pontes.maecatira, S = v > 0 ? pa - 16 : pb + 16, d = beira(S, v, 1.4); chapa(P(S), m, S, d, 1.7, 1.7, 0.85, Q(11, BAIXO), { pes: 2 }); }
}

// Balizadores: tocos amarelos com a faixa vermelha, nas curvas sem mureta e na frente dos recantos
function balizas(est, m, L) {
  const poe = (S, d) => { const C = m.canto(S, d), sm = m.sombra(S, d) * 0.8; caixote(L.em(S, 'placas'), C, -0.055, 0.055, -0.2, 0.74, -0.055, 0.055, BALIZA, BRANCO, () => sm, 0); };
  const recanto = (S, l) => est.marcos.recantos.some(([a, b, lado, w]) => lado === l && S > a && S < b && w > 8);
  for (let S = 40; S < m.n - 60; S += 9) for (const l of [1, -1]) {
    if (m.tipo(S, l) || recanto(S, l)) continue; const fora = -m.kap(S) * l > 1 / 70, d = l * (m.meia(S) + 0.6); if (!fora && ruido2(S / 210, l * 3, 211) < 0.28) continue;
    if (Math.abs(m.chao(S, d) - m.pista(S)) < 0.7) poe(S, d);
  }
  for (const [a, b, l, w] of est.marcos.recantos) if (w > 8) for (const S of [a + 2, a + 4.5, a + 7, b - 7, b - 4.5, b - 2]) poe(S, l * (m.meia(S) + 0.7));
}

// ---------- o Portal ----------

function portal(im, est, m, L) {
  const S = est.marcos.portal, P = L.em(S, 'portal'), T = L.em(S, 'telha'), G = L.em(S, 'lisa'), F = L.em(S, 'placas'), V = 2.6, PIL = 3.3, d0 = -(V + PIL / 2), C = (() => { const f = m.canto(S, d0, 0, m.pista(S) - 0.03), s = Math.sign(1); void s; return f; })();       // x ao longo da estrada; z para a pista: a frente do Portal olha para x
  const pedra = [1.7, 1.75, 1.8], claro = [0.44, 0.42, 0.38], luz = () => 0.12, E = 0.62;
  // tudo é desenhado num plano (u: ao longo do Portal, y) com a espessura em x; u = 0 no meio, a pista passa no arco de u > 0
  const W = (u, y, x) => C(x, y, u), face = (Q0, u0, y0, u1, y1, x, cor, k = 1.9) => { const q = (a, b, c, d) => quadro(Q0, [W(a, b, x), W(c, b, x), W(c, d, x), W(a, d, x)], [a / k, b / k, c / k, d / k], cor, luz, 0); if (x > 0) q(u1, y0, u0, y1); else q(u0, y0, u1, y1); };
  const laje = (Q0, u0, y0, u1, y1, x, cor, topo = 1) => { face(Q0, u0, y0, u1, y1, x, cor); face(Q0, u0, y0, u1, y1, -x, cor); quadro(Q0, [W(u0, y1, -x), W(u0, y1, x), W(u1, y1, x), W(u1, y1, -x)], [0, 0, (u1 - u0) / 1.9, 0.3], cor, luz, topo); quadro(Q0, [W(u0, y0, x), W(u0, y0, -x), W(u0, y1, -x), W(u0, y1, x)], [0, y0 / 1.9, 0.6, y1 / 1.9], cor, luz); quadro(Q0, [W(u1, y0, -x), W(u1, y0, x), W(u1, y1, x), W(u1, y1, -x)], [0, y0 / 1.9, 0.6, y1 / 1.9], cor, luz); };
  // parede com um arco abatido: o vão vai de c - r a c + r, a imposta em y1 e a flecha f; a guarnição clara contorna o vão
  const arco = (c, r, y1, f, alto) => {
    const N = 10, cr = (t) => [c - r * Math.cos(Math.PI * t), y1 + f * Math.sin(Math.PI * t)];
    for (let k = 0; k < N; k++) {
      const [a, ya] = cr(k / N), [b, yb] = cr((k + 1) / N), g = 0.34, fa = (t) => { const [u, y] = cr(t), q = Math.PI * t; return [u - g * Math.cos(q), y + g * Math.sin(q) * (0.6 + 0.4 * f / r)]; }, [A, YA] = fa(k / N), [B, YB] = fa((k + 1) / N);
      for (const x of [E, -E]) { const q = [W(a, ya, x), W(b, yb, x), W(b, alto, x), W(a, alto, x)], uv = [[a, ya], [b, yb], [b, alto], [a, alto]].map((v) => v.map((t) => t / 1.9)), n = P.n; (x > 0 ? [1, 0, 3, 2] : [0, 1, 2, 3]).forEach((j) => P.v(...q[j], ...uv[j], pedra, 0.12, 0)); P.quad(n, n + 1, n + 2, n + 3); const z = x * 1.035, w = [W(a, ya, z), W(b, yb, z), W(B, YB, z), W(A, YA, z)]; quadro(G, x > 0 ? [w[1], w[0], w[3], w[2]] : w, NADA, claro, luz, 0.1); }
      quadro(G, [W(a, ya, -E * 1.035), W(b, yb, -E * 1.035), W(b, yb, E * 1.035), W(a, ya, E * 1.035)], NADA, claro.map((v) => v * 0.8), luz); quadro(G, [W(b, yb, -E * 1.035), W(a, ya, -E * 1.035), W(a, ya, E * 1.035), W(b, yb, E * 1.035)], NADA, claro.map((v) => v * 0.6), luz);
    }
    for (const [u0, u1] of [[c - r - 0.34, c - r], [c + r, c + r + 0.34]]) { face(G, u0, 0, u1, y1, E * 1.035, claro); face(G, u0, 0, u1, y1, -E * 1.035, claro); } quadro(G, [W(c - r, 0, -E), W(c - r, 0, E), W(c - r, y1, E), W(c - r, y1, -E)], NADA, claro.map((v) => v * 0.7), luz); quadro(G, [W(c + r, 0, E), W(c + r, 0, -E), W(c + r, y1, -E), W(c + r, y1, E)], NADA, claro.map((v) => v * 0.7), luz);
  };
  const cA = V + PIL / 2, ALTO = 8.3, U = cA + V + 1.35, LAT = 6.2, H1 = 4.1, F1 = 1.5;
  for (const c of [cA, -cA]) arco(c, V, H1, F1, ALTO); laje(P, -PIL / 2, 0, PIL / 2, ALTO, E, pedra); for (const l of [1, -1]) laje(P, ...(l > 0 ? [cA + V, 0, U] : [-U, 0, -cA - V]), ALTO, E, pedra);
  laje(G, -U - 0.25, ALTO, U + 0.25, ALTO + 0.28, E + 0.22, claro.map((v) => v * 0.7), 1);
  // volutas e bolas de pedra dos lados da torre
  const TW = 1.75, TE = 1.5, TA = ALTO + 5.0;
  for (const l of [1, -1]) {
    const N = 8, y = (t) => ALTO + 0.28 + 1.75 * (0.10 + 0.90 * (0.5 + 0.5 * Math.cos(Math.PI * t)) ** 1.5), u = (t) => l * (TW + 3.4 * t); for (let k = 0; k < N; k++) { const a = u(k / N), b = u((k + 1) / N), ya = y(k / N), yb = y((k + 1) / N), g = [0.28, 0.265, 0.23]; for (const x of [0.36, -0.36]) { const q = [W(a, ALTO + 0.2, x), W(b, ALTO + 0.2, x), W(b, yb, x), W(a, ya, x)]; quadro(G, (x > 0) === (l > 0) ? [q[1], q[0], q[3], q[2]] : q, NADA, g, luz, 0.4); } quadro(G, l > 0 ? [W(a, ya, -0.36), W(a, ya, 0.36), W(b, yb, 0.36), W(b, yb, -0.36)] : [W(b, yb, -0.36), W(b, yb, 0.36), W(a, ya, 0.36), W(a, ya, -0.36)], NADA, g, luz, 1); }
    const R = 0.62, cu = l * (U - 0.75), cy = ALTO + 0.28 + R * 0.9, V0 = (i, j) => { const a = Math.PI * i / 6, b = 2 * Math.PI * j / 8; return W(cu + R * Math.sin(a) * Math.cos(b), cy + R * Math.cos(a), R * Math.sin(a) * Math.sin(b)); }; for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) quadro(G, [V0(i + 1, j), V0(i, j), V0(i, j + 1), V0(i + 1, j + 1)], NADA, [0.25, 0.24, 0.21], luz, 0.3);
  }
  // a torre, vazada para o sino, e o telhado de quatro águas
  { const y0 = ALTO + 0.28, b = 0.62, h0 = y0 + 1.5, h1 = y0 + 3.6; for (const [u0, u1, a, e] of [[-TW, -b, y0, TA], [b, TW, y0, TA], [-b, b, y0, h0], [-b, b, h1, TA]]) { face(P, u0, a, u1, e, TE, pedra); face(P, u0, a, u1, e, -TE, pedra); }
    for (const l of [1, -1]) { quadro(P, l > 0 ? [W(TW, y0, -TE), W(TW, y0, TE), W(TW, TA, TE), W(TW, TA, -TE)].reverse() : [W(-TW, y0, TE), W(-TW, y0, -TE), W(-TW, TA, -TE), W(-TW, TA, TE)].reverse(), [0, 0, 1.6, (TA - y0) / 1.9], pedra, luz); quadro(G, [W(l * b, h0, -TE), W(l * b, h0, TE), W(l * b, h1, TE), W(l * b, h1, -TE)], NADA, claro, luz); }
    quadro(G, [W(-b, h0, -TE), W(-b, h0, TE), W(b, h0, TE), W(b, h0, -TE)], NADA, claro, luz); for (const x of [TE + 0.03, -TE - 0.03]) for (const [u0, u1, a, e] of [[-b - 0.22, -b, h0, h1 + 0.22], [b, b + 0.22, h0, h1 + 0.22], [-b, b, h1, h1 + 0.22]]) face(G, u0, a, u1, e, x, [0.5, 0.42, 0.33]);
    for (let j = 0; j < 8; j++) for (const [r0, r1, ya, yb] of [[0.40, 0.30, h0 + 0.55, h0 + 0.85], [0.30, 0.20, h0 + 0.85, h0 + 1.3], [0.20, 0.03, h0 + 1.3, h0 + 1.42]]) { const a = j / 8 * 6.283, e = (j + 1) / 8 * 6.283; quadro(G, [W(r0 * Math.cos(e), ya, r0 * Math.sin(e)), W(r0 * Math.cos(a), ya, r0 * Math.sin(a)), W(r1 * Math.cos(a), yb, r1 * Math.sin(a)), W(r1 * Math.cos(e), yb, r1 * Math.sin(e))], NADA, [0.07, 0.065, 0.05], luz); } laje(G, -b, h0 + 1.44, b, h0 + 1.6, 0.09, [0.12, 0.08, 0.05]);
    laje(G, -TW - 0.2, TA, TW + 0.2, TA + 0.2, TE + 0.2, [0.33, 0.24, 0.17]); const A = TW + 0.2, B = TE + 0.2, y = TA + 0.2, cume = W(0, TA + 2.7, 0), K = [[A, B], [A, -B], [-A, -B], [-A, B]].map(([u, x]) => W(u, y, x)); for (let j = 0; j < 4; j++) for (const q of [[K[j], K[(j + 1) % 4], cume, cume]]) { quadro(T, q, [0, 0, 1.7, 1.4], [0.62, 0.62, 0.62], luz, 0.4); quadro(T, [q[1], q[0], q[2], q[2]], [0, 0, 1.7, 1.4], [0.62, 0.62, 0.62], luz, 0.4); } }
  // o painel rosado com a fonte, dos dois lados do pilar do meio
  for (const x of [E + 0.06, -E - 0.06]) { const q = [W(-1.15, 0.9, x), W(1.15, 0.9, x), W(1.15, 5.9, x), W(-1.15, 5.9, x)]; quadro(F, x > 0 ? [q[1], q[0], q[3], q[2]] : q, Q(14), BRANCO, luz); const X = x > 0 ? [E, E + 1.0] : [-E - 1.0, -E], c = [0.36, 0.25, 0.18]; const cx = (a, b, h0, h1, cor) => { const [x0, x1] = X, f = [[a, x0], [b, x0], [b, x1], [a, x1]]; for (let j = 0; j < 4; j++) { const [p, r] = [f[j], f[(j + 1) % 4]]; quadro(G, [W(p[0], h0, p[1]), W(r[0], h0, r[1]), W(r[0], h1, r[1]), W(p[0], h1, p[1])], NADA, cor, luz); } quadro(G, f.map(([u, z]) => W(u, h1, z)), NADA, cor.map((v) => v * 1.1), luz, 0.5); }; cx(-2.0, 2.0, 0, 0.35, c); cx(-1.6, 1.6, 0.35, 0.8, c.map((v) => v * 1.15)); }
  // as alas, com um arco pequeno cada e telha por cima
  for (const l of [1, -1]) { const c = l * (U + 2.6), a = l * U, b = l * (U + 5.2); arco(c, 1.45, 2.9, 1.0, LAT); laje(P, Math.min(a, c - l * 1.45), 0, Math.max(a, c - l * 1.45), LAT, E, pedra); laje(P, Math.min(b, c + l * 1.45), 0, Math.max(b, c + l * 1.45), LAT, E, pedra);
    const u0 = Math.min(a, b), u1 = Math.max(a, b); for (const x of [1, -1]) { const q = [W(u0, LAT, x * (E + 0.35)), W(u1, LAT, x * (E + 0.35)), W(u1, LAT + 0.42, 0), W(u0, LAT + 0.42, 0)]; quadro(T, x > 0 ? [q[1], q[0], q[3], q[2]] : q, [0, 0, (u1 - u0) / 1.6, 0.5], BRANCO, luz, 0.3); } }
}

// ---------- quiosques, casas e barracas ----------

/** Quiosque: esteios de madeira, telhado de quatro águas, mesa com bancos e a churrasqueira. */
function quiosque(L, S, C, w, p, sm) {
  const G = L.em(S, 'lisa'), T = L.em(S, 'telha'), F = L.em(S, 'placas'), s = () => sm, dentro = () => Math.max(sm, 0.85), a = w / 2, b = p / 2, h = 2.35, A = a + 0.6, B = b + 0.6, H = h - 0.16 + Math.min(A, B) * 0.62, cum = Math.max(0, A - B), cz = Math.max(0, B - A);
  caixote(G, C, -a - 0.25, a + 0.25, -0.5, 0.08, -b - 0.25, b + 0.25, NADA, [0.30, 0.29, 0.26], s, 0.6);
  for (const x of [-a, a]) for (const z of [-b, b]) { caixote(F, C, x - 0.1, x + 0.1, 0, h, z - 0.1, z + 0.1, MADEIRA, BRANCO, dentro); caixote(G, C, x - 0.2, x + 0.2, 0, 0.7, z - 0.2, z + 0.2, NADA, [0.26, 0.23, 0.18], dentro, 0.6); }
  const K = [[-A, B], [A, B], [A, -B], [-A, -B]].map(([x, z]) => C(x, h - 0.16, z)), c1 = C(-cum, H, cz), c2 = C(cum, H, cz), c3 = C(cum, H, -cz), c4 = C(-cum, H, -cz), agua = [[K[0], K[1], c2, c1, 2 * A], [K[1], K[2], c3, c2, 2 * B], [K[2], K[3], c4, c3, 2 * A], [K[3], K[0], c1, c4, 2 * B]];
  for (const [p0, p1, p2, p3, l] of agua) { quadro(T, [p0, p1, p2, p3], [0, 0, l / 1.6, B / 1.3], BRANCO, s, 0.45); quadro(F, [p1, p0, p3, p2], MADEIRA, [0.4, 0.4, 0.4], () => 1); }
  caixote(G, C, -0.45, 0.45, 0, 0.78, -0.75, 0.75, NADA, [0.34, 0.33, 0.30], dentro); for (const x of [-0.85, 0.85]) caixote(G, C, x - 0.16, x + 0.16, 0, 0.46, -0.75, 0.75, NADA, [0.32, 0.31, 0.28], dentro);
  caixote(G, C, a - 0.95, a - 0.15, 0, 1.0, -b + 0.15, -b + 0.85, NADA, [0.30, 0.15, 0.10], dentro); caixote(G, C, a - 0.8, a - 0.35, 1.0, H + 0.5, -b + 0.25, -b + 0.7, NADA, [0.27, 0.14, 0.10], s, 0.3);
}

const TINTAS = [[0.86, 0.86, 0.80], [0.62, 0.74, 0.62], [0.88, 0.78, 0.52], [0.60, 0.68, 0.76], [0.80, 0.60, 0.46], [0.92, 0.90, 0.84], [0.72, 0.50, 0.40]];
function casa(L, S, C, w, p, h, r, sm, madeira) {
  const M = L.em(S, 'casas'), T = L.em(S, 'telha'), s = () => sm * 0.8, cor = TINTAS[Math.floor(r() * TINTAS.length)].map((v) => v * (madeira ? 0.86 : 1)), a = w / 2, b = p / 2, emp = Math.min(p * 0.27, 2.6), linha = madeira ? 1 : 0, U = (k) => [k / 4 + 0.002, linha / 2 + 0.004, (k + 1) / 4 - 0.002, linha / 2 + 0.496];
  const parede = (p0, p1, frente) => { const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.max(1, Math.round(l / 4)); for (let j = 0; j < n; j++) { const f = (t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t], q0 = f(j / n), q1 = f((j + 1) / n), k = l < 2.6 ? 3 : frente && j === Math.floor(n / 2) ? (n === 1 ? 2 : 0) : r() < 0.72 ? 1 : 3; quadro(M, [C(q0[0], 0, q0[1]), C(q1[0], 0, q1[1]), C(q1[0], h, q1[1]), C(q0[0], h, q0[1])], U(k), cor, s); quadro(L.em(S, 'lisa'), [C(q0[0], -1.6, q0[1]), C(q1[0], -1.6, q1[1]), C(q1[0], 0.02, q1[1]), C(q0[0], 0.02, q0[1])], NADA, [0.30, 0.28, 0.24], s, 0.3); } };
  parede([-a, b], [a, b], true); parede([a, b], [a, -b]); parede([a, -b], [-a, -b]); parede([-a, -b], [-a, b]);
  for (const x of [1, -1]) quadro(M, [C(x * a, h, x * b), C(x * a, h, -x * b), C(x * a, h + emp, 0), C(x * a, h + emp, 0)], U(3), cor, s);
  const e = 0.55, A = a + 0.45, y0 = h - emp * e / b, tom = 0.8 + 0.35 * r(); for (const z of [1, -1]) { const q = [C(-z * A, y0, z * (b + e)), C(z * A, y0, z * (b + e)), C(z * A, h + emp, 0), C(-z * A, h + emp, 0)]; quadro(T, q, [0, 0, w / 1.6, (b + e) / 1.4], [tom, tom, tom], s, 0.4); quadro(L.em(S, 'lisa'), [q[1], q[0], q[3], q[2]].map(([x, y, Z]) => [x, y - 0.06, Z]), NADA, [0.20, 0.15, 0.11], () => 1); }
  // a varanda da frente, em metade delas
  if (w > 6 && r() < 0.55) { const V = 1.9, F = L.em(S, 'placas'); for (const x of [-a + 0.2, 0, a - 0.2]) caixote(F, C, x - 0.07, x + 0.07, -0.4, y0 - 0.25, b + V - 0.07, b + V + 0.07, MADEIRA, BRANCO, s); quadro(T, [C(-A, y0 - 0.32, b + V + 0.3), C(A, y0 - 0.32, b + V + 0.3), C(A, y0 + 0.02, b + e - 0.1), C(-A, y0 + 0.02, b + e - 0.1)], [0, 0, w / 1.6, 1.2], [tom, tom, tom], s, 0.4); quadro(L.em(S, 'lisa'), [C(A, y0 - 0.37, b + V + 0.3), C(-A, y0 - 0.37, b + V + 0.3), C(-A, y0 - 0.03, b), C(A, y0 - 0.03, b)], NADA, [0.18, 0.13, 0.09], () => 1); }
}

function construcoes(im, est, m, L, r) {
  const R = est.marcos.recantos; im.casasGraciosa = 0;
  for (const [x, z, rumo, comp, larg, , alto] of est.predios) {
    const [S, d] = m.localiza(x, z), c = Math.cos(rumo), s = Math.sin(rumo), h = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => { const X = x + a * comp / 2 * c - b * larg / 2 * s, Z = z + a * comp / 2 * s + b * larg / 2 * c, [S2, d2] = m.localiza(X, Z); return m.chao(S2, d2); }), y = Math.max(...h) - Math.min(0.6, (Math.max(...h) - Math.min(...h)) * 0.4);
    if (Math.max(...h) - Math.min(...h) > 4 || Math.abs(d) < m.meia(S) + larg / 2 + 1.2) { r(); continue; }
    const recanto = R.some(([a, b, l, w]) => l === Math.sign(d) && S > a - 14 && S < b + 14 && Math.abs(d) < w + 30), sm = m.sombra(S, d), q = m.xz(S, 0), frente = -(q[0] - x) * s + (q[1] - z) * c > 0 ? 1 : -1;       // a porta para o lado da estrada
    const C = (X, Y, Z) => [x + frente * (X * c - Z * s), y + Y, z + frente * (X * s + Z * c)]; im.casasGraciosa++;
    if (recanto && comp * larg < 75) quiosque(L, S, C, clamp(comp, 3.4, 6.5), clamp(larg, 3.4, 5.5), sm); else casa(L, S, C, comp, larg, clamp(alto || 3, 2.6, comp * larg > 220 ? 5 : 3.4), r, sm, r() < (S > 11000 ? 0.55 : 0.2));
  }
  // os quiosques que o mapa tem como ponto: Bela Vista, Grota Funda e a beira do Mãe Catira
  for (const [S, d, g] of [[7054, 24, 0.1], [7038, 17, -0.2], [8735, 13.5, 0.15], [8768, 12.5, -0.1], [1000, -24, 0.2], [1040, -25, -0.15], [3640, -21, 0], [10950, -25, 0.1], [10972, -26, -0.2]]) { const p = m.ponto(S, d); if (est.predios.some(([x, z]) => Math.hypot(x - p[0], z - p[2]) < 7)) continue; quiosque(L, S, m.canto(S, d, g), 4.2, 4.0, m.sombra(S, d)); }
}

// ---------- mirantes ----------

function mirantes(im, est, m, L) {
  for (const [a, b, l, w, nome] of est.marcos.recantos) {
    const fundo = (S) => m.meia(S) + (w - 1.5) * Math.sqrt(clamp(Math.min(S - a, b - S) / Math.min(9, (b - a) / 3), 0, 1)) + 0.1;
    if (nome === 'cascata' || nome === 'mirante') {
      // balaustrada branca acompanhando a borda
      const G = L.em(a, 'lisa'), cor = [0.66, 0.655, 0.62]; let ant = null, resto = 0;
      for (let S = a + 1.6; S <= b - 1.6; S += 0.25) {
        const d = l * fundo(S), [x, z] = m.xz(S, d); if (ant && Math.hypot(x - ant[0], z - ant[1]) + resto < 0.42) { resto += Math.hypot(x - ant[0], z - ant[1]); ant = [x, z, ant[2]]; continue; }
        const y = m.chao(S, d) + 0.03, sm = m.sombra(S, d) * 0.8, s = () => sm, p = [x, y, z], C = (X, Y, Z) => [x + X, y + Y, z + Z]; caixote(G, C, -0.055, 0.055, 0.1, 0.72, -0.055, 0.055, NADA, cor, s);
        if (ant?.[2]) { const q = ant[2], n = [-(z - q[2]), x - q[0]], e = Math.hypot(...n) || 1, nx = n[0] / e * 0.11, nz = n[1] / e * 0.11; for (const [h0, h1] of [[0, 0.12], [0.72, 0.86]]) { const V = (P, k, h) => [P[0] + nx * k, P[1] + h, P[2] + nz * k]; for (const k of [1, -1]) quadro(G, k > 0 ? [V(q, 1, h0), V(p, 1, h0), V(p, 1, h1), V(q, 1, h1)] : [V(p, -1, h0), V(q, -1, h0), V(q, -1, h1), V(p, -1, h1)], NADA, cor, s, 0.2); quadro(G, [V(q, 1, h1), V(p, 1, h1), V(p, -1, h1), V(q, -1, h1)], NADA, cor.map((v) => v * 1.05), s, 0.7); } }
        ant = [x, z, p]; resto = 0;
      }
    }
    if (nome === 'cascata') { const S = a + 7, C = m.canto(S, l * (m.meia(S) + 2.4), 0.5), F = L.em(S, 'placas'), sm = m.sombra(S, l * 5) * 0.6, s = () => sm, u = Q(7); for (const z of [1, -1]) quadro(F, z > 0 ? [C(-0.75, 0.2, 0.16), C(0.75, 0.2, 0.16), C(0.75, 4.6, 0.16), C(-0.75, 4.6, 0.16)] : [C(0.75, 0.2, -0.16), C(-0.75, 0.2, -0.16), C(-0.75, 4.6, -0.16), C(0.75, 4.6, -0.16)], u, BRANCO, s); caixote(F, C, -0.75, 0.75, 0, 4.6, -0.155, 0.155, LISO, [0.75, 0.76, 0.78], s, 0.3); }
    if (w > 16 && nome !== 'portal' && nome !== 'posto') { const S = (a + b) / 2, d = l * (m.meia(S) + w - 4.5), C = m.canto(S + 5, d, 0.2), F = L.em(S, 'placas'), sm = m.sombra(S + 5, d) * 0.7, s = () => sm; quadro(F, [C(-0.8, 0.7, 0), C(0.8, 0.7, 0), C(0.8, 2.1, 0), C(-0.8, 2.1, 0)], Q(15), BRANCO, s); quadro(F, [C(0.8, 0.7, -0.03), C(-0.8, 0.7, -0.03), C(-0.8, 2.1, -0.03), C(0.8, 2.1, -0.03)], MADEIRA, BRANCO, s); for (const x of [-0.9, 0.9]) caixote(F, C, x - 0.07, x + 0.07, -0.3, 2.3, -0.07, 0.07, MADEIRA, BRANCO, s); }
  }
}

// Tendas de lona dos vendedores e da organização
function tenda(L, m, S, d, g, azul) {
  const C = m.canto(S, d, g), F = L.em(S, 'placas'), sm = m.sombra(S, d) * 0.7, s = () => sm, u = azul ? LONA : LONA2, a = 1.5, h = 2.15; for (const x of [-a, a]) for (const z of [-a, a]) caixote(F, C, x - 0.03, x + 0.03, 0, h, z - 0.03, z + 0.03, LISO, ACO, s);
  const K = [[-a, a], [a, a], [a, -a], [-a, -a]], t = C(0, h + 0.95, 0); for (let k = 0; k < 4; k++) { const [p, q] = [K[k], K[(k + 1) % 4]]; quadro(F, [C(p[0], h, p[1]), C(q[0], h, q[1]), t, t], u, BRANCO, s); quadro(F, [C(q[0], h, q[1]), C(p[0], h, p[1]), t, t], u, [0.55, 0.55, 0.6], s); for (const o of [0, 1]) quadro(F, (o ? [q, p, p, q] : [p, q, q, p]).map((v, j) => C(v[0], j < 2 ? h - 0.28 : h, v[1])), u, o ? [0.6, 0.6, 0.65] : BRANCO, s); }
  caixote(F, C, -1.1, 1.1, 0, 0.85, 0.6, 1.1, LONA2, [0.8, 0.8, 0.8], s);
}

// ---------- postes de luz ----------

function postes(est, m, L) {
  const fios = [], linha = (S0, S1, l, passo) => {
    let ant = null; for (let S = S0; S <= S1; S += passo) {
      const d = l * (m.muro(S, l) ? m.muro(S, l) + 1.4 : m.meia(S) + 3.1), p = m.ponto(S, d); if (m.outra(p[0], p[2], S, d, 2) || Math.abs(p[1] - m.pista(S)) > 3.5) { ant = null; continue; }
      const C = m.canto(S, d), G = L.em(S, 'lisa'), H = 8.6, sm = m.sombra(S, d) * 0.6, s = (y) => sm * (y < p[1] + 5 ? 1 : 0.3), c = [0.44, 0.43, 0.39]; for (const [h0, h1, e] of [[-0.5, 3, 0.15], [3, 6, 0.13], [6, H, 0.11]]) caixote(G, C, -e, e, h0, h1, -e * 0.8, e * 0.8, NADA, c, s, 0.1); caixote(G, C, -0.05, 0.05, H - 0.5, H - 0.38, -0.9, 0.9, NADA, [0.22, 0.17, 0.12], s);
      const pontas = [[-0.8, H - 0.3], [0, H - 0.3], [0.8, H - 0.3], [0.1, 6.1], [0.1, 5.8]].map(([z, h]) => C(0, h, z)); if (ant) for (let k = 0; k < pontas.length; k++) for (let j = 0; j < 6; j++) for (const t of [j / 6, (j + 1) / 6]) fios.push(...[0, 1, 2].map((q) => ant[k][q] + (pontas[k][q] - ant[k][q]) * t - (q === 1 ? (k > 2 ? 4.2 : 3.0) * t * (1 - t) : 0))); ant = pontas;
    }
  };
  linha(11700, 13350, 1, 40); linha(13480, 15560, -1, 42); linha(15680, 16540, 1, 40);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fios, 3)); g.computeBoundingSphere(); return g;
}

// ---------- o público e os carros dele ----------

function carros(est, m, r) {
  const C = [], poe = (S, d, giro) => { const p = m.ponto(S, d), h = m.ponto(S + 2, d), q = m.xz(S, 0), a = Math.atan2(-(q[1] - p[2]), q[0] - p[0]) + giro; if (Math.abs(h[1] - p[1]) > 0.5 || est.predios.some(([x, z, , w]) => Math.hypot(x - p[0], z - p[2]) < w / 2 + 3)) return; C.push([p[0], p[1] + 0.05, p[2], a, 0, 0, r(), m.sombra(S, d)]); };
  for (const [a, b, l, w, nome] of est.marcos.recantos) { if (w < 16 || nome === 'grota') continue; const fila = m.meia((a + b) / 2) + (PATIO[nome] ? PATIO[nome] - 3.2 : w - 5.5); for (let S = a + 9; S < b - 9; S += 2.8) if (r() < (nome === 'portal' ? 0.5 : 0.72)) poe(S, l * fila, (r() < 0.6 ? 0 : Math.PI) + (r() - 0.5) * 0.1); if (w > 22 && !PATIO[nome]) for (let S = a + 14; S < b - 14; S += 5.6) if (r() < 0.3) poe(S, l * (fila - 9.5), Math.PI / 2 + (r() - 0.5) * 0.1); }
  return C;
}

// [S, pessoas, comprimento do grupo]
const GRUPOS = [[140, 34, 56], [800, 40, 50], [1000, 70, 80], [3648, 70, 66], [7050, 66, 60], [8752, 40, 56], [9640, 70, 56], [10958, 50, 56], [15626, 20, 36], [16604, 40, 80], [16760, 60, 70], [16850, 70, 60]];

// Bandeira do Brasil num mastro fino, com o pano ondulado, dos dois lados
function bandeira(P, x, y, z, giro, alt, sm) {
  const c = Math.cos(giro), s = Math.sin(giro), W = 1.45, H = 1.02, N = 6, luz = () => sm, V = (t, h) => { const o = 0.15 * Math.sin(t * 6 + x) * t; return [x + W * t * c + o * s, y + alt - h * H - 0.14 * t * t, z - W * t * s + o * c]; }, [u0, v0, u1, v1] = Q(4, [0, 0, 1, 0.703]);
  caixote(P, (a, b, e) => [x + a, y + b, z + e], -0.018, 0.018, -0.4, alt + 0.06, -0.018, 0.018, LISO, [0.55, 0.53, 0.48], luz);
  for (let k = 0; k < N; k++) { const a = k / N, b = (k + 1) / N, A = u0 + (u1 - u0) * a, B = u0 + (u1 - u0) * b; quadro(P, [V(a, 1), V(b, 1), V(b, 0), V(a, 0)], [A, v0, B, v1], BRANCO, luz); quadro(P, [V(b, 1), V(a, 1), V(a, 0), V(b, 0)], [B, v0, A, v1], [0.85, 0.85, 0.85], luz); }
}

function publico(im, est, m, L, r, curvas, gente, lotados) {
  const cores = [[0.96, 0.98, 1.02], [1, 1, 1], [1.04, 1, 0.95]], P = (S) => L.em(S, 'placas'), malha = (Z, S) => { const k = Math.floor(S / 160); if (!Z.has(k)) Z.set(k, new Malha()); return Z.get(k); }, W = (S, l) => { let w = 0; for (const [a, b, lado, larg] of est.marcos.recantos) if (lado === l && S > a && S < b) w = Math.max(w, larg); return w; };
  const grupos = [...GRUPOS, ...curvas.filter((c) => c.R < 16.5 && !GRUPOS.some(([S]) => Math.abs(S - (c.a + c.b) / 2) < 170)).map((c, k) => [Math.round((c.a + c.b) / 2), 13 + (k * 7) % 11, 34])]; let n = 0;
  for (const [S0, quantos, comp] of grupos) {
    const postos = new Map(); if (m.outra) for (let k = 0; k < quantos; k++) for (let t = 0; t < 9; t++) {
      const S = S0 + (r() + r() - 1) * comp * 0.6, l = r() < 0.5 ? 1 : -1, o = m.muro(S, l), w = W(S, l), d = l * ((o ? o + 0.7 : m.meia(S) + 2.4) + r() * r() * (w ? Math.min(9, w - 4) : 4.5)); if (S < 40 || S > m.n - 60 || Math.abs(d) > m.folga(S, l) - 1) continue;
      const p = m.ponto(S, d), y0 = m.pista(S), ing = m.chao(S, d + 0.6) - m.chao(S, d - 0.6); if (p[1] - y0 < -1 || p[1] - y0 > 5 || Math.abs(ing) > 1.0 || m.outra(p[0], p[2], S, d, 1.5) || lotados.some((c) => Math.hypot(c[0] - p[0], c[2] - p[2]) < 2.4) || (Math.abs(S - est.marcos.portal) < 3 && Math.abs(d) < 26)) continue;
      const q = m.xz(S, 0), v = (0.98 - 0.46 * m.sombra(S, d)) * (0.74 + 0.22 * r()), c = cores[Math.floor(r() * 3)]; figura(malha(gente, S), p[0], p[1] - 0.04, p[2], Math.atan2(q[0] - p[0], q[1] - p[2]) + (r() - 0.5) * 0.7, 0.92 + 0.12 * r(), Math.floor(r() * GENTE.n), r() < 0.5, c.map((u) => u * v)); n++;
      const j = `${Math.round(S / 3)},${l}`; postos.set(j, 1); if (r() < 0.075) bandeira(P(S), p[0] + 0.3, p[1] + 0.4, p[2], r() * 6.28, 2.7 + r() * 0.9, m.sombra(S, d) * 0.8); break;
    }
    for (const l of [1, -1]) { let ant = null; for (let j = Math.round((S0 - comp) / 3); j <= Math.round((S0 + comp) / 3); j++) {
      if (![j - 1, j, j + 1].some((q) => postos.has(`${q},${l}`)) || m.muro(j * 3, l)) { ant = null; continue; } const S = j * 3, d = l * (m.meia(S) + 1.7), p = m.ponto(S, d), sm = m.sombra(S, d) * 0.8, s = () => sm; if (m.outra(p[0], p[2], S, d, 0.6)) { ant = null; continue; }
      caixote(P(S), (x, y, z) => [p[0] + x, p[1] + y, p[2] + z], -0.02, 0.02, -0.2, 1.05, -0.02, 0.02, MADEIRA, BRANCO, s); if (ant) { const q = [[ant[0], ant[1] + 0.86, ant[2]], [p[0], p[1] + 0.86, p[2]], [p[0], p[1] + 0.95, p[2]], [ant[0], ant[1] + 0.95, ant[2]]]; quadro(P(S), q, FITA, BRANCO, s); quadro(P(S), [q[1], q[0], q[3], q[2]], FITA, BRANCO, s); } ant = p;
    } }
  }
  im.publicoGraciosa = n;
}

/** Curvas de raio menor que 40 m, no sentido de ida: { a, b, k (positivo à direita), R (o menor raio) }. */
function curvasDe(m) {
  const K = Float32Array.from({ length: m.n }, (_, S) => m.kap(S)), C = []; let c = null;
  for (let S = 60; S < m.n - 60; S++) { const k = K[S]; if (Math.abs(k) > 1 / 40) { if (c && Math.sign(k) === Math.sign(c.k) && S - c.b < 12) { c.b = S; if (Math.abs(k) > Math.abs(c.k)) c.k = k; } else C.push((c = { a: S, b: S, k })); } }
  return C.map((q) => ({ ...q, R: 1 / Math.abs(q.k) })).filter((q) => q.b - q.a > 6);
}

// Panos com o nome dos lugares, onde há gente, no traçado de ida: [de, até, lado, quais]
export const PANOS = [[1062, 1086, -1, [0, 1]], [3690, 3714, -1, [0, 3]], [6990, 7010, 1, [3, 0]], [10994, 11014, -1, [2, 0]], [16700, 16736, -1, [0, 2]], [16700, 16736, 1, [3, 1]], [16912, 16936, 1, [0, 3]]];

export function vila(im, est, m, L) {
  const r = sorteio(est.semente * 13 + 97), Mt = (im.matVilaGraciosa ||= {
    publico: new THREE.MeshBasicMaterial({ map: texGente(2024, brasil, true), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true }), faixas: new THREE.MeshLambertMaterial({ map: texFaixas(FAIXAS.graciosa), vertexColors: true }), fios: new THREE.LineBasicMaterial({ color: 0x1d1e1f }) });
  im.matPlacas ||= im.pecaAoSol(new THREE.MeshLambertMaterial({ map: texPlacasGraciosa(), vertexColors: true, side: THREE.FrontSide }), 'placas'); im.matCasas ||= im.pecaAoSol(new THREE.MeshLambertMaterial({ map: texCasasGraciosa(), vertexColors: true }), 'casas');
  const curvas = curvasDe(m), gente = new Map(), lotados = carros(est, m, r), out = [];
  placas(im, est, m, L, curvas); balizas(est, m, L); portal(im, est, m, L); construcoes(im, est, m, L, r); mirantes(im, est, m, L);
  for (const [S, d, g, azul] of [[1022, -15, 0.1, 1], [1027, -15.4, 0.05, 1], [1033, -15.2, -0.1, 0], [846, 13, 0, 0], [3630, -14, 0.1, 1], [10944, -13, 0.1, 0], [16612, -13, 0, 0], [16790, 13.5, 0.1, 1], [16796, 13.8, 0, 0]]) tenda(L, m, S, d, g, azul);
  publico(im, est, m, L, r, curvas, gente, lotados);
  for (const M of gente.values()) { const g = M.geo(); g.computeBoundingSphere(); const q = new THREE.Mesh(g, Mt.publico); q.name = 'publico'; q.userData.alcance = 330; q.layers.set(1); out.push(q); }
  const fios = new THREE.LineSegments(postes(est, m, L), Mt.fios); fios.userData.alcance = 1e9; fios.layers.set(1); fios.name = 'fios'; out.push(fios);
  const trechos = []; for (const [a, b, l, q] of PANOS) { if (m.muro((a + b) / 2, l)) continue; const s = est.invertido ? [est.n - 1 - b, est.n - 1 - a, -l] : [a, b, l]; trechos.push([...s, m.meia((a + b) / 2) + 1.5, q]); }
  { const g = faixasDePano(im, est, trechos, FAIXAS.graciosa.length).geo(); g.computeBoundingSphere(); const q = new THREE.Mesh(g, Mt.faixas); q.name = 'panos'; q.userData.alcance = 1e9; out.push(q); }
  const o = new THREE.Object3D(), cor = new THREE.Color(), PINTURAS = [0xe9eaea, 0xb9bec3, 0x5b6066, 0x1c1f24, 0x8c1f22, 0x23406f, 0xd8d3c6, 0xe9eaea, 0xa3281f, 0x8fa5b5];
  if (lotados.length) out.push(...im._instancias(geoCarroParado(), im.matBeira.liso, lotados, 380, (q, [x, y, z, giro, , , t, s], k) => { o.position.set(x, y, z); o.rotation.set(0, giro, 0); o.scale.setScalar(0.96 + 0.08 * t); o.updateMatrix(); q.setMatrixAt(k, o.matrix); q.setColorAt(k, cor.set(PINTURAS[Math.floor(t * 9.99)]).multiplyScalar(1 - 0.45 * s)); }));
  im.contaVila = { curvas: curvas.length, carros: lotados.length, publico: im.publicoGraciosa, construcoes: im.casasGraciosa };
  return out;
}

function brasil(x, a, b, w, h) { x.fillStyle = '#0a8a3c'; x.fillRect(a, b, w, h); x.fillStyle = '#f7d116'; x.beginPath(); x.moveTo(a + w * 0.07, b + h / 2); x.lineTo(a + w / 2, b + h * 0.09); x.lineTo(a + w * 0.93, b + h / 2); x.lineTo(a + w / 2, b + h * 0.91); x.fill(); x.fillStyle = '#14286e'; x.beginPath(); x.arc(a + w / 2, b + h / 2, h * 0.24, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = h * 0.045; x.beginPath(); x.arc(a + w / 2 - h * 0.1, b + h * 0.95, h * 0.46, -2.0, -1.1); x.stroke(); }
