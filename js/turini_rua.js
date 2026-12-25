// Col de Turini: o que fica na beira da estrada. Público nos lugares das zonas oficiais de 2023 e nos grampos, bandeiras, fitas e panos, placas francesas, marcos de
// quilômetro nos pontos do mapa do IGN, divisas nas curvas fechadas, varas de neve, postes, carros parados nas ruas vizinhas, o monumento e as placas do passo, os
// torrões que a máquina deixou na neve e o gelo que escorre nos paredões. Tudo é marcado no sentido de ida (S em m, d positivo à direita).
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { sorteio, Malha, bandeira, geoCarro, faixasDePano } from './beira.js';
import { ida, figura } from './llandudno_rua.js';
import { Pedra, quadro, caixote, PARAPEITO, ARRIMO } from './turini_muros.js';
import { altitude, M70 } from './turini.js';
import { fumaca } from './suecia.js';
import { texGente, GENTE } from './texturas_gente.js';
import { texFaixas, FAIXAS } from './texturas_lugares.js';

const q4 = (k, [a, b, c, d] = [0, 0, 1, 1], f = 0.003) => { const x = k % 4, y = Math.floor(k / 4), X = (t) => (x + t) / 4, Y = (t) => 1 - (y + t) / 4; return [X(a) + f, Y(d) + f, X(c) - f, Y(b) - f]; };       // quadro k da folha; [esquerda, cima, direita, baixo] dentro dele
const CIMA = [0, 0, 1, 0.5], BAIXO = [0, 0.5, 1, 1], quarto = (k) => [k % 2 / 2, (k >> 1) / 2, k % 2 / 2 + 0.5, (k >> 1) / 2 + 0.5];
const LISO = q4(11, [0.1, 0.05, 0.6, 0.4]), VARA = q4(11, [0.05, 0.5, 0.45, 1]), TRONCO = q4(11, [0.55, 0.52, 1, 0.98]), TORA = q4(14), FITA = q4(8, [0, 0.03, 1, 0.21]), REDE = q4(8, [0, 0.29, 1, 0.98]), LONA = q4(15);
const FERRO = [0.5, 0.52, 0.54], BRANCO = [1, 1, 1], LOTE = 160;

// [S, pessoas, comprimento do grupo]: a largada, as zonas do mapa oficial e, entre elas, os grampos onde sempre há gente
const GRUPOS = [[140, 30, 56], [1262, 44, 60], [1420, 12, 24], [3606, 80, 76], [3767, 26, 40], [3925, 26, 40], [4611, 12, 26], [5513, 34, 46], [6709, 22, 40], [7085, 16, 30], [7452, 16, 30], [7824, 22, 36], [8031, 16, 30], [9445, 18, 34], [9800, 16, 30],
  [11011, 16, 30], [11236, 18, 30], [12549, 30, 46], [12800, 14, 26], [13909, 24, 40], [14600, 10, 24], [15080, 14, 30], [15335, 40, 60], [15440, 70, 70], [15530, 60, 60], [15610, 40, 50]];

/** Um pedaço de estrada de 160 m com as malhas dele. */
class Lotes {
  constructor() { this.m = new Map(); }
  em(S) { const k = Math.floor(S / LOTE); if (!this.m.has(k)) this.m.set(k, { placas: new Pedra(), gente: new Malha(), panos: new Malha(), neve: new Pedra(), gelo: new Pedra() }); return this.m.get(k); }
}

// ferramentas de cada especial: onde fica cada ponto, a sombra, o que está livre
function medidas(im, est) {
  const I = ida(im, est), dica = { i: 0 }, dentro = (P, x, z) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; return d; };
  const caixas = est._contornos.map((P) => [Math.min(...P.map((p) => p[0])) - 1, Math.max(...P.map((p) => p[0])) + 1, Math.min(...P.map((p) => p[1])) - 1, Math.max(...P.map((p) => p[1])) + 1, P]);
  const M = (S, L) => ((est.invertido ? -L : L) > 0 ? est.muro.d : est.muro.e), i = (S) => clamp(Math.round(I.st(S)), 0, est.n - 1);
  return { ...I, sentido: est.invertido ? -1 : 1, tipo: (S, L) => M(S, L).t[i(S)], altura: (S, L) => M(S, L).h[i(S)], noTunel: (S) => est.tunel && i(S) > est.tunel.a - 4 && i(S) < est.tunel.b + 4,
    noPredio: (x, z) => caixas.some(([a, b, c, d, P]) => x > a && x < b && z > c && z < d && dentro(P, x, z)), outra: (x, z, S, d, m) => est.pertoDeOutroTrecho(x, z, i(S), Math.abs(d), m), kap: (S) => est.kap[i(S)] * (est.invertido ? -1 : 1), i,
    localiza: (x, z) => { const L = est._localizar(x, z, dica); return [est.invertido ? est.n - 1 - L.i : L.i, est.invertido ? -L.d : L.d]; }, alt: (y) => altitude(est, y) };
}

// ---------- placas ----------

// Chapa de frente para quem vem no sentido `vem` (1: de quem sobe), num poste ou dois; d: m do eixo; alt: do chão ao meio da chapa
function chapa(P, m, S, d, alt, w, h, uv, { vem = m.sentido, pes = 1, giro = 0, base = null, cor = BRANCO, verso = FERRO } = {}) {
  // no barranco a chapa vem para a beira da pista; se nem ali há lugar, é rocha, e não há placa
  if (base === null) { const sobe = (e) => m.ponto(S, e)[1] - m.pista(S, 0)[1]; if (sobe(d) > 0.7) { const l = Math.sign(d); d = l * (m.meia(S) + 0.5); if (sobe(d) > 1.2 || sobe(d + l * w / 2) > sobe(d) + alt - h / 2) return; } }
  const p = m.ponto(S, d), q = m.ponto(S - 14 * vem, 0), l = Math.hypot(q[0] - p[0], q[2] - p[2]), a = Math.atan2(q[0] - p[0], q[2] - p[2]) + giro, nx = Math.sin(a), nz = Math.cos(a), y0 = base ?? p[1], y = y0 + alt, sm = m.sombra(S, d, 1.6), s = () => sm, C = (x, Y, z) => [p[0] + x * nz + z * nx, Y, p[2] - x * nx + z * nz];
  if (!l) return;
  quadro(P, [C(-w / 2, y - h / 2, 0), C(w / 2, y - h / 2, 0), C(w / 2, y + h / 2, 0), C(-w / 2, y + h / 2, 0)], uv, cor, s); quadro(P, [C(w / 2, y - h / 2, -0.02), C(-w / 2, y - h / 2, -0.02), C(-w / 2, y + h / 2, -0.02), C(w / 2, y + h / 2, -0.02)], [uv[2], uv[1], uv[0], uv[3]], verso.map((v) => v * 0.7), s);
  for (const x of pes > 1 ? [-w * 0.36, w * 0.36] : pes ? [0] : []) caixote(P, C, x - 0.03, x + 0.03, y0 - 0.3, y + h / 2 + 0.03, -0.09, -0.03, LISO, FERRO, s, 1);
}

function placas(m, L) {
  const E = (S, l, a) => { const o = m.muro(S, l); return l * (o ? o + 0.55 : m.meia(S) + a); }, sobe = m.sentido > 0;
  // limites do lugar, neve, passo, curvas e pedras
  for (const [S, uv] of sobe ? [[3252, q4(3, CIMA)], [4060, q4(3, BAIXO)]] : [[4060, q4(3, CIMA)], [3252, q4(3, BAIXO)]]) chapa(L.em(S).placas, m, S, E(S, m.sentido, 1.1), 1.9, 1.5, 0.68, uv, { pes: 2 });
  for (const S of sobe ? [2168] : [2284]) chapa(L.em(S).placas, m, S, E(S, m.sentido, 1.0), 2.3, 0.62, 0.62, q4(5, quarto(1))), chapa(L.em(S).placas, m, S, E(S, m.sentido, 1.0), 1.62, 0.62, 0.62, q4(5, quarto(0)), { pes: 0 });
  for (const S of sobe ? [4110] : []) chapa(L.em(S).placas, m, S, E(S, 1, 1.1), 2.0, 0.8, 1.04, q4(12)), chapa(L.em(S + 40).placas, m, S + 46, E(S + 46, 1, 1.2), 1.9, 1.5, 0.7, q4(2, BAIXO), { pes: 2 });
  for (const [S, k] of sobe ? [[3700, 2], [4480, 3], [6900, 2], [8950, 3], [10900, 2], [12430, 2]] : [[14050, 2], [12950, 2], [9980, 2], [8300, 3], [5800, 3]]) if (!m.noTunel(S)) chapa(L.em(S).placas, m, S, E(S, m.sentido, 1.0), 1.95, 0.86, 0.86, q4(5, quarto(k)));
  // divisas azuis por fora dos grampos da M70, viradas para quem vem
  for (let S = M70 + 10; S < 15200; S++) {
    if (Math.abs(m.kap(S)) < 1 / 21) continue; let f = S; while (f < 15200 && Math.abs(m.kap(f)) > 1 / 34) f++;
    const k = m.kap(S), fora = -Math.sign(k), dir = k * m.sentido > 0, n = clamp(Math.round((f - S) / 11), 1, 3), u = q4(6, CIMA);
    for (let j = 0; j < n; j++) { const s = S + (f - S) * (j + 0.7) / (n + 0.4), o = m.muro(s, fora), b = o ? m.ponto(s, fora * (o - 0.4))[1] : null; chapa(L.em(s).placas, m, s, fora * (o ? o + 0.5 : m.meia(s) + 1.0), o ? 1.35 : 1.0, 1.15, 0.52, dir ? u : [u[2], u[1], u[0], u[3]], { base: b }); } S = f + 25;
  }
}

// ---------- marcos, varas de neve, postes ----------

function marcos(m, L, est) {
  for (const [st, km] of est.marcosKm) {
    const S = est.invertido ? est.n - 1 - st : st; if (m.noTunel(S)) continue; const l = m.muro(S, 1) ? (m.muro(S, -1) ? 0 : -1) : 1; if (!l) continue;
    const p = m.ponto(S, l * (m.meia(S) + 0.42)), q = m.ponto(S + 5, l * (m.meia(S) + 0.42)), a = Math.atan2(q[0] - p[0], q[2] - p[2]), C = (x, y, z) => [p[0] + x * Math.cos(a) + z * Math.sin(a), p[1] + y + 0.12, p[2] - x * Math.sin(a) + z * Math.cos(a)], sm = m.sombra(S, l * 3, 0.5), s = () => sm, P = L.em(S).placas, uv = q4(7, [(km - 1) % 4 / 4, Math.floor((km - 1) / 4) / 4, (km - 1) % 4 / 4 + 0.25, Math.floor((km - 1) / 4) / 4 + 0.25]);
    for (const f of [1, -1]) quadro(P, [C(-0.19 * f, -0.2, 0.1 * f), C(0.19 * f, -0.2, 0.1 * f), C(0.19 * f, 0.52, 0.1 * f), C(-0.19 * f, 0.52, 0.1 * f)], uv, BRANCO, s); caixote(P, C, -0.19, 0.19, -0.2, 0.52, -0.099, 0.099, LISO, [0.78, 0.77, 0.72], s); caixote(P, C, -0.15, 0.15, 0.52, 0.6, -0.08, 0.08, LISO, [0.72, 0.5, 0.06], s, 1);
  }
}

function varas(m, L) {
  for (let S = 9000; S < 15580; S += 42) {
    const y = m.pista(S, 0)[1]; if (m.alt(y) < 1210 || Math.abs(S - 15450) < 60) continue; const l = m.ponto(S, 7)[1] < m.ponto(S, -7)[1] ? 1 : -1, o = m.muro(S, l), d = l * (o ? o + 0.32 : m.meia(S) + 0.55), p = m.ponto(S, d), b = o ? Math.max(p[1], y - 0.4) : p[1], sm = m.sombra(S, d, 1.5), i = 0.05 * ruido2(S / 7, 3, 71);
    caixote(L.em(S).placas, (x, h, z) => [p[0] + x + i * h, b + h, p[2] + z], -0.028, 0.028, -0.4, 2.15, -0.028, 0.028, VARA, BRANCO, () => sm, 1);
  }
}

function postes(m, L) {
  const fios = [], linha = (S0, S1, l, passo) => {
    let ant = null; for (let S = S0; S <= S1; S += passo) {
      let d = l * (m.muro(S, l) ? m.muro(S, l) + 1.1 : m.meia(S) + 1.9); const p = m.ponto(S, d); if (m.noPredio(p[0], p[2]) || m.outra(p[0], p[2], S, d, 1) || m.noTunel(S)) { ant = null; continue; }
      const q = m.ponto(S + 4, d), a = Math.atan2(q[0] - p[0], q[2] - p[2]), H = 7.4, sm = m.sombra(S, d, 4), s = (y) => sm * (y < p[1] + 5 ? 1 : 0.5), C = (x, y, z) => [p[0] + x * Math.cos(a) + z * Math.sin(a), p[1] + y, p[2] - x * Math.sin(a) + z * Math.cos(a)], P = L.em(S).placas;
      caixote(P, C, -0.12, 0.12, -0.5, H, -0.12, 0.12, TRONCO, [0.95, 0.98, 1.0], s, 1); caixote(P, C, -0.7, 0.7, H - 0.75, H - 0.62, -0.05, 0.05, LISO, [0.2, 0.2, 0.21], s, 1);
      const pontas = [-0.62, 0, 0.62].map((x) => C(x, H - 0.55, 0)); if (ant) for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) for (const t of [j / 6, (j + 1) / 6]) fios.push(...[0, 1, 2].map((c) => ant[k][c] + (pontas[k][c] - ant[k][c]) * t - (c === 1 ? 3.2 * t * (1 - t) : 0))); ant = pontas;
    }
  };
  linha(470, 1210, -1, 43); linha(2300, 3560, -1, 45); linha(3640, 4560, 1, 44); linha(12380, 12720, -1, 42); linha(15130, 15390, 1, 40);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fios, 3)); return g;
}

// ---------- o público ----------

function publico(m, L, est, r, carros) {
  const noCarro = (x, z) => carros.some((c) => Math.abs(c[0] - x) < 3 && Math.abs(c[2] - z) < 3 && Math.hypot(c[0] - x, c[2] - z) < 2.5);
  const cores = [[0.96, 0.98, 1.02], [1, 1, 1], [1.04, 1, 0.95]];
  for (const [S0, quantos, comp] of GRUPOS) {
    const postos = new Map(), base = (S, l) => { const o = m.muro(S, l); return o ? o + 0.55 : m.meia(S) + 2.5; };
    for (let k = 0; k < quantos; k++) for (let t = 0; t < 9; t++) {
      const S = S0 + (r() + r() - 1) * comp * 0.62, l = r() < 0.5 ? 1 : -1, d = l * (base(S, l) + (r() * r()) * (t < 5 ? 5 : 9)); if (S < 60 || m.noTunel(S) || S > est.n - 70) continue;
      const p = m.ponto(S, d), o = m.pista(S, 0), a = m.ponto(S, d + 0.6)[1] - m.ponto(S, d - 0.6)[1], alto = p[1] - o[1]; if (alto < -1.1 || alto > 7 || Math.abs(a) > 1.05 || m.noPredio(p[0], p[2]) || m.outra(p[0], p[2], S, d, 1.5) || noCarro(p[0], p[2])) continue;
      const v = (1.0 - 0.42 * m.sombra(S, d, 1.2)) * (0.72 + 0.22 * r()), c = cores[Math.floor(r() * 3)], G = L.em(S); figura(G.gente, p[0], p[1] - 0.04, p[2], Math.atan2(o[0] - p[0], o[2] - p[2]) + (r() - 0.5) * 0.7, 0.94 + 0.12 * r(), Math.floor(r() * GENTE.n), r() < 0.5, c.map((q) => q * v));
      const j = `${Math.round(S / 3)},${l}`; postos.set(j, Math.min(postos.get(j) ?? 99, Math.abs(d))); if (r() < 0.085) bandeira(G.panos, [p[0] + 0.3, p[1] + 0.5, p[2]], r() * 6.28, 2.6 + r() * 0.9, 'mc'); break;
    }
    // a fita na frente deles, em estacas de 3 em 3 m
    for (const l of [1, -1]) { let ant = null; for (let j = Math.round((S0 - comp) / 3); j <= Math.round((S0 + comp) / 3); j++) {
      if (![j - 1, j, j + 1].some((q) => postos.has(`${q},${l}`)) || m.muro(j * 3, l)) { ant = null; continue; } const S = j * 3, d = l * (m.meia(S) + 1.75), p = m.ponto(S, d), sm = m.sombra(S, d, 0.8), P = L.em(S).placas; if (m.outra(p[0], p[2], S, d, 0.6)) { ant = null; continue; }
      caixote(P, (x, y, z) => [p[0] + x, p[1] + y, p[2] + z], -0.017, 0.017, -0.2, 1.05, -0.017, 0.017, TRONCO, [1.9, 1.75, 1.5], () => sm); if (ant) quadro(P, [[ant[0], ant[1] + 0.86, ant[2]], [p[0], p[1] + 0.86, p[2]], [p[0], p[1] + 0.95, p[2]], [ant[0], ant[1] + 0.95, ant[2]]], FITA, BRANCO, () => sm); ant = p;
    } }
    // o fiscal, de colete, na ponta do grupo
    for (const l of [1, -1]) { const S = S0 - comp / 2 - 5, o = m.muro(S, l), d = l * (o ? o + 0.55 : m.meia(S) + 0.9), p = m.ponto(S, d), q = m.pista(S, 0), v = 0.9 - 0.36 * m.sombra(S, d, 1.2); if (S < 60 || m.noTunel(S) || Math.abs(m.ponto(S, d + 0.5)[1] - m.ponto(S, d - 0.5)[1]) > 0.4 || Math.abs(p[1] - q[1]) > 1) continue; figura(L.em(S).gente, p[0], p[1] - 0.02, p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), 1, 6, false, [v, v, v]); break; }
  }
}

// ---------- o passo ----------

function passo(m, L, est) {
  const P = L.em(15440).placas, aqui = (S, d) => { const p = m.ponto(S, d), q = m.pista(S, 0); return [p, Math.atan2(q[0] - p[0], q[2] - p[2])]; }, local = ([p, a], e = 0) => (x, y, z) => [p[0] + x * Math.cos(a + e) + z * Math.sin(a + e), p[1] + y, p[2] - x * Math.sin(a + e) + z * Math.cos(a + e)], s = () => 0;
  // o monumento de pedra, num canteiro
  { const C = local(aqui(15455, 9.6)); caixote(P, C, -1.1, 1.1, -0.4, 0.42, -0.7, 0.7, q4(9, [0, 0.8, 1, 1]), [0.9, 0.9, 0.88], s, 1); caixote(P, C, -0.62, 0.62, 0.42, 2.3, -0.2, 0.2, q4(9, [0, 0.8, 1, 1]), BRANCO, s, 1); quadro(P, [C(-0.62, 0.42, 0.205), C(0.62, 0.42, 0.205), C(0.62, 2.3, 0.205), C(-0.62, 2.3, 0.205)], q4(9), BRANCO, s); }
  // as setas de direção, a placa do passo, as tábuas de trilha e o quadro do mapa
  const placa = (S, d, itens, pes, giro = 0) => { const [p, a] = aqui(S, d), C = local([p, a], giro); let alto = 0; for (const [y, w, h, uv, dx = 0] of itens) { quadro(P, [C(dx - w / 2, y - h / 2, 0), C(dx + w / 2, y - h / 2, 0), C(dx + w / 2, y + h / 2, 0), C(dx - w / 2, y + h / 2, 0)], uv, BRANCO, s); quadro(P, [C(dx + w / 2, y - h / 2, -0.03), C(dx - w / 2, y - h / 2, -0.03), C(dx - w / 2, y + h / 2, -0.03), C(dx + w / 2, y + h / 2, -0.03)], uv, [0.4, 0.4, 0.42], s); alto = Math.max(alto, y + h / 2); } for (const x of pes) caixote(P, C, x - 0.045, x + 0.045, -0.3, alto + 0.04, -0.12, -0.03, itens[0][5] ? TRONCO : LISO, itens[0][5] ? [0.8, 0.72, 0.62] : FERRO, s, 1); };
  placa(15466, 7.3, [[2.55, 1.5, 0.62, q4(0, CIMA), -0.1], [1.9, 1.5, 0.62, q4(0, BAIXO), 0.1], [1.25, 1.5, 0.62, q4(1, CIMA), 0.1]], [0], 0.5 * m.sentido); placa(15480, 7.7, [[1.75, 2.3, 1.1, q4(2, CIMA)]], [-0.95, 0.95], 0.45 * m.sentido);
  placa(15500, 8.4, [[1.45, 1.9, 1.95, q4(4), 0, 1]], [-0.98, 0.98], 0.35 * m.sentido); placa(15470, -9.5, [[2.1, 1.5, 0.38, q4(1, [0, 0.52, 1, 0.73]), 0.2, 1], [1.66, 1.5, 0.38, q4(1, [0, 0.76, 1, 0.98]), 0.25, 1]], [0], -0.3 * m.sentido);
  // relógio, partida e chegada, nas pontas da especial
  const ida1 = est.invertido ? 15604 : 100, fim = est.invertido ? 100 : 15604, v = m.sentido; for (const [S, k] of [[ida1 - 30 * v, 0], [ida1 - 9 * v, 1], [ida1 + 1 * v, 2], [fim - 80 * v, 3], [fim + 1 * v, 3]]) for (const l of S === fim + v ? [1, -1] : [v]) { const o = m.muro(S, l); chapa(L.em(S).placas, m, S, l * (o ? o + 0.5 : m.meia(S) + 1.0), 1.75, 0.86, 0.86, q4(10, quarto(k))); }
}

// Cruzes de ferro em pedestal de pedra, no lugar das do mapa
function cruzes(m, L) {
  for (const [S, d] of [[3404, 3.9], [4607, 8]]) { const p = m.ponto(S, d), q = m.pista(S, 0), a = Math.atan2(q[0] - p[0], q[2] - p[2]), sm = m.sombra(S, d, 1.5), s = () => sm, C = (x, y, z) => [p[0] + x * Math.cos(a) + z * Math.sin(a), p[1] + y, p[2] - x * Math.sin(a) + z * Math.cos(a)], P = L.em(S).placas, B = q4(9, [0, 0.8, 1, 1]); caixote(P, C, -0.55, 0.55, -0.4, 0.5, -0.55, 0.55, B, [0.8, 0.8, 0.78], s, 1); caixote(P, C, -0.32, 0.32, 0.5, 1.4, -0.32, 0.32, B, [0.9, 0.9, 0.88], s, 1); caixote(P, C, -0.045, 0.045, 1.4, 3.1, -0.045, 0.045, LISO, [0.09, 0.09, 0.1], s); caixote(P, C, -0.48, 0.48, 2.5, 2.59, -0.045, 0.045, LISO, [0.09, 0.09, 0.1], s); }
}

// Os pilares e as alas de concreto claro nas quatro pontas do Pont du Véséou
function veseou(m, L, est) {
  const [a, b] = [2203, 2247], P = L.em(a).placas; for (const [S, v] of [[a, -1], [b, 1]]) for (const l of [1, -1]) { const o = m.muro(S, l) || m.meia(S) + 0.4, p = m.ponto(S, l * o), q = m.ponto(S + v * 4.2, l * (o + 2.0)), y = m.pista(S, l * m.meia(S))[1], c = Math.hypot(q[0] - p[0], q[2] - p[2]), ux = (q[0] - p[0]) / c, uz = (q[2] - p[2]) / c, C = (x, h, z) => [p[0] + ux * x - uz * z, y + h, p[2] + uz * x + ux * z], sm = m.sombra(S, l * o, 0.6), s = () => sm; caixote(P, C, 0, 4.4, -1.6, 0.72, -0.16, 0.16, q4(9, [0, 0.8, 1, 1]), [1.1, 1.1, 1.08], s, 1); caixote(P, C, -0.26, 0.26, -1.6, 1.15, -0.26, 0.26, q4(9, [0, 0.8, 1, 1]), [1.15, 1.15, 1.13], s, 1); }
}

// ---------- neve e gelo ----------

// Os torrões que a máquina e os pneus deixam na beira, mais juntos onde há mais neve
function torroes(m, L, est, r) {
  for (let S = 8500; S < est.n - 100; S += 0.42) {
    const neve = est.inverno.beira[m.i(S)]; if (neve < 0.3 || r() > 0.75 * neve) continue; const l = r() < 0.5 ? 1 : -1; if (m.tipo(S, l) === ARRIMO) continue;
    const t = r(), d = l * (m.meia(S) + (t < 0.7 ? -0.12 + 0.6 * r() : 0.5 + 1.2 * r())), p = m.ponto(S, d), e = 0.035 + 0.13 * r() * r() * (0.5 + neve), sm = m.sombra(S, d, 0.2), N = L.em(S).neve, g = r() * 6.28, v = 0.86 + 0.14 * r(), b = N.n; if (m.muro(S, l) && Math.abs(d) > m.muro(S, l) - 0.3) continue;
    for (let k = 0; k < 5; k++) { const a = g + k * 1.257, q = e * (0.8 + 0.6 * r()); N.v(p[0] + Math.cos(a) * q, p[1] - 0.02, p[2] + Math.sin(a) * q, 0.9, 0.1, [0.66 * v, 0.71 * v, 0.8 * v], sm); } N.v(p[0] + e * 0.3 * (r() - 0.5), p[1] + e * (0.7 + 0.5 * r()), p[2] + e * 0.3 * (r() - 0.5), 0.9, 0.1, [0.82 * v, 0.86 * v, 0.92 * v], sm); for (let k = 0; k < 5; k++) N.idx.push(b + 5, b + (k + 1) % 5, b + k);
  }
}

// A água que escorre nos paredões e congela: cortinas coladas na rocha, onde ela é quase a pique e o sol não chega
function gelo(m, L, est, r) {
  for (let S = 5400; S < 14800; S += 8) {
    const l = m.ponto(S, 5)[1] > m.ponto(S, -5)[1] ? 1 : -1; if (m.muro(S, l) || m.noTunel(S) || ruido2(S / 61, 5, 77) < 0.03 || r() < 0.25 || m.sombra(S, l * 5, 2) < 0.7) continue;
    const y0 = m.pista(S, 0)[1], perfil = (s) => { const P = []; for (let d = m.meia(S) + 0.3; d < 9; d += 0.2) P.push([d, m.ponto(s, l * d)[1] - y0]); return P; }, Q = perfil(S), k = Q.findIndex(([, h]) => h > 3.6); if (k < 1 || Q[k][0] - Q[0][0] > 1.75) continue;
    const G = L.em(S).gelo, topo = Math.min(1.7 + 4.2 * r(), Q[Q.length - 1][1] - 0.4), n = 1 + Math.floor(2.9 * r());
    for (let p = 0; p < n; p++) {
      const meio = S + (p - (n - 1) / 2) * 1.9 + 0.5 * (r() - 0.5), W = (0.65 + 0.95 * r()) * Math.min(1, 0.5 + topo / 6), alto = topo * (0.62 + 0.42 * r()), baixo = r() < 0.5 ? -0.15 : alto * 0.35 * r(), folha = r() < 0.5 ? 0 : 0.5, vira = r() < 0.5, claro = 0.92 + 0.14 * r(), M = [];
      for (let i = 0; i <= 5; i++) {
        const s = meio + W * (i / 2.5 - 1), P = perfil(s), onde = (h) => { for (let j = 1; j < P.length; j++) if (P[j][1] >= h) { const [a, b] = P[j - 1], [c, e] = P[j]; return a + (c - a) * clamp((h - b) / (e - b || 1), 0, 1); } return P[P.length - 1][0]; }, u = folha + 0.5 * (vira ? 1 - i / 5 : i / 5); let ant = 99;
        M.push([0, 1, 2, 3, 4, 5].map((j) => { const h = baixo + (alto - baixo) * j / 5, grosso = (0.09 + 0.17 * Math.sin(Math.PI * i / 5)) * (1.15 - 0.6 * j / 5), d = Math.min(ant + 0.5, onde(h)) - grosso, q = m.ponto(s, l * d); ant = Math.min(ant, d + grosso); return G.v(q[0], y0 + h, q[2], u, j / 5, [claro, claro, claro], 1); }));
      }
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (l * m.sentido > 0) G.quad(M[i + 1][j], M[i][j], M[i][j + 1], M[i + 1][j + 1]); else G.quad(M[i][j], M[i + 1][j], M[i + 1][j + 1], M[i][j + 1]);
    }
  }
}

// ---------- ruas vizinhas, com os carros do público ----------

function vias(im, m, est, r, carros, motor) {
  const R = new Map(), larguras = (P) => { let s = 0; return P.map((p, k) => (k ? (s += Math.hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1])) : 0)); };
  for (const [dm, tipo, ...q] of est.vias) {
    const P = []; for (let k = 0; k < q.length; k += 2) P.push([q[k] / 10, q[k + 1] / 10]); const c = larguras(P), total = c[c.length - 1], W = dm / 20, em = (t) => { let k = 1; while (k < P.length - 1 && c[k] < t) k++; const f = clamp((t - c[k - 1]) / (c[k] - c[k - 1] || 1), 0, 1), a = P[k - 1], b = P[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const k0 = `${Math.floor(P[0][0] / 500)},${Math.floor(P[0][1] / 500)},${tipo === 0 ? 0 : tipo}`; if (!R.has(k0)) R.set(k0, [tipo, new Pedra()]); const M = R.get(k0)[1]; let ant = null, N = Math.max(2, Math.ceil(total / 2.5)), alturas = [];
    for (let j = 0; j <= N; j++) { const [x, z] = em(total * j / N); alturas.push(m.chao(x, z)); } alturas = alturas.map((_, j) => { let s = 0, w = 0; for (let t = -2; t <= 2; t++) if (alturas[j + t] !== undefined) { s += alturas[j + t]; w++; } return s / w; });
    for (let j = 0; j <= N; j++) {
      const [x, z, ux, uz] = em(total * j / N), [S, d] = m.localiza(x, z), sm = m.sombra(S, d, 0.2), y = alturas[j] + (tipo === 2 ? -0.02 : 0.08), v = [-1, -0.5, 0, 0.5, 1].map((t) => { const X = x - uz * t * W, Z = z + ux * t * W, h = clamp(m.chao(X, Z) + 0.08, y - 0.04, y + 0.35); return M.v(X, tipo === 2 ? y : h, Z, (t + 1) / 2, total * j / N / 7, tipo === 0 ? 0.9 : tipo === 1 ? [0.92, 0.8, 0.62] : [0.5, 0.56, 0.58], sm, tipo === 2 ? 0 : 1); });
      if (ant) for (let t = 0; t < 4; t++) M.quad(ant[t], ant[t + 1], v[t + 1], v[t]); ant = v;
      // os carros de quem veio ver, enfileirados de um lado, longe da pista
      if (tipo < 2 && j % 3 === 1 && total > 14 && Math.abs(d) > 13 && r() < 0.5) { const o = W + 0.5, X = x - uz * o, Z = z + ux * o, h = [[-2, 0], [2, 0], [0, 0.8], [0, -0.8]].map(([a, b]) => m.chao(X + ux * a - uz * b, Z + uz * a + ux * b)); if (Math.max(...h) - Math.min(...h) < 0.75 && !m.noPredio(X, Z)) (r() < 0.12 ? motor : carros).push([X, Math.min(...h) + 0.06, Z, Math.atan2(-uz, ux) + (r() < 0.5 ? Math.PI : 0), (h[1] - h[0]) / 4, 0, r(), sm]); }
    }
  }
  return R;
}

// Os carros de quem subiu cedo: em filas no terreiro do passo, e de ré nos recuos da estrada
function patios(m, r, carros, motor) {
  const poe = (x, z, giro) => {
    const c = Math.cos(giro), s = -Math.sin(giro), h = [[-2.2, 0], [2.2, 0], [0, 0.9], [0, -0.9]].map(([a, b]) => m.chao(x + c * a - s * b, z + s * a + c * b)), [S, d] = m.localiza(x, z); if (Math.max(...h) - Math.min(...h) > 0.9 || Math.abs(d) < m.meia(S) + 3.4 || m.noPredio(x, z) || m.outra(x, z, S, d, 3) || r() < 0.14) return;
    (r() < 0.12 ? motor : carros).push([x, (h[0] + h[1]) / 2 + 0.03, z, giro, (h[1] - h[0]) / 4.4, 0, r(), m.sombra(S, d, 0.5)]);
  };
  const [x0, , z0] = m.pista(15440, 0); for (const dE of [25, 31, 42, 48]) for (let dN = 14; dN < 66; dN += 3) poe(x0 + dE + (r() - 0.5) * 0.6, z0 - dN, (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.12);
  for (const [a, b, d] of [[15474, 15522, -11], [15462, 15500, 13.5], [5500, 5524, 9], [6696, 6724, 9], [6696, 6724, -9], [12556, 12580, -9]]) for (let S = a; S < b; S += 2.9) { const p = m.ponto(S, d), q = m.ponto(S, d * 1.1); poe(p[0], p[2], Math.atan2(-(q[2] - p[2]), q[0] - p[0]) + (r() < 0.6 ? Math.PI : 0) + (r() - 0.5) * 0.1); }
}

// Motorhome de 6 m: uma caixa alta com a cabine na frente
function geoMotor() {
  const P = new Pedra(), C = (x, y, z) => [x, y, z], s = () => 0, L = q4(13, CIMA), F = q4(13, [0, 0.52, 0.48, 0.98]), T = q4(13, [0.52, 0.52, 1, 0.98]);
  quadro(P, [C(-3, 0.35, 1.05), C(3, 0.35, 1.05), C(3, 2.85, 1.05), C(-3, 2.85, 1.05)], L, BRANCO, s); quadro(P, [C(3, 0.35, -1.05), C(-3, 0.35, -1.05), C(-3, 2.85, -1.05), C(3, 2.85, -1.05)], [L[2], L[1], L[0], L[3]], BRANCO, s); quadro(P, [C(3, 0.35, 1.05), C(3, 0.35, -1.05), C(3, 2.85, -1.05), C(3, 2.85, 1.05)], F, BRANCO, s); quadro(P, [C(-3, 0.35, -1.05), C(-3, 0.35, 1.05), C(-3, 2.85, 1.05), C(-3, 2.85, -1.05)], T, BRANCO, s); quadro(P, [C(-3, 2.85, 1.05), C(3, 2.85, 1.05), C(3, 2.85, -1.05), C(-3, 2.85, -1.05)], LISO, [0.85, 0.86, 0.87], s, 1);
  const g = P.geo(); return g;
}

export function rua(im, est) {
  const T = im.texTema.turini, m = medidas(im, est), L = new Lotes(), r = sorteio(est.semente % 6000 + 23), malhas = [], Mt = (im.matTurini ||= {
    publico: new THREE.MeshBasicMaterial({ map: texGente(2023, tricolor), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true }), faixas: new THREE.MeshLambertMaterial({ map: texFaixas(FAIXAS.turini), vertexColors: true }), fios: new THREE.LineBasicMaterial({ color: 0x2b2d2f }) });
  const carros = [], motor = [], ruas = vias(im, m, est, r, carros, motor); patios(m, r, carros, motor);
  placas(m, L); marcos(m, L, est); varas(m, L); const fios = postes(m, L); publico(m, L, est, r, [...carros, ...motor]); passo(m, L, est); cruzes(m, L); veseou(m, L, est); torroes(m, L, est, r); gelo(m, L, est, r);
  for (const G of L.m.values()) {
    if (G.placas.idx.length) malhas.push(G.placas.malha(im.matPlaca, 'placas', 420)); if (G.neve.idx.length) malhas.push(G.neve.malha(im.matNeve, 'torroes', 90)); if (G.gelo.idx.length) malhas.push(G.gelo.malha(im.matGelo, 'gelo', 420));
    for (const [M, mat, alcance, nome] of [[G.gente, Mt.publico, 330, 'publico'], [G.panos, im.matBeira.liso, 420, 'bandeiras']]) if (M.pos.length) { const g = M.geo(); g.computeBoundingSphere(); const q = new THREE.Mesh(g, mat); q.name = nome; q.userData.alcance = alcance; q.layers.set(1); malhas.push(q); }
  }
  for (const [tipo, M] of ruas.values()) malhas.push(M.malha(tipo === 2 ? im.matFerro : im.matVia, 'via', 900));
  // panos com o nome dos lugares, onde não há parede
  const panos = []; for (const [a, b, l, q] of [[1236, 1260, -1, [1, 0]], [3560, 3584, 1, [1, 2]], [5490, 5506, -1, [0, 2]], [12536, 12560, 1, [2, 0]], [15372, 15404, 1, [0, 3]], [15540, 15596, 1, [0, 2, 3]], [15556, 15596, -1, [3, 0]]]) { const s = est.invertido ? [est.n - 1 - b, est.n - 1 - a, -l] : [a, b, l]; if (!m.muro((a + b) / 2, l)) panos.push([s[0], s[1], s[2], m.meia((a + b) / 2) + 1.5, q]); }
  { const g = faixasDePano(im, est, panos, FAIXAS.turini.length).geo(); g.computeBoundingSphere(); const q = new THREE.Mesh(g, Mt.faixas); q.name = 'panos'; q.userData.alcance = 1e9; malhas.push(q); }
  fios.computeBoundingSphere(); const f = new THREE.LineSegments(fios, Mt.fios); f.userData.alcance = 1e9; f.layers.set(1); malhas.push(f);
  const o = new THREE.Object3D(), cor = new THREE.Color(), TINTAS = [0xe8e9ea, 0xb9bec3, 0x5b6066, 0x1c1f24, 0x7d1f22, 0x23406f, 0xd8d3c6, 0x3c5246, 0x9c1f24, 0x8fa5b5], poe = (q, [x, y, z, giro, incl, , t], k, c) => { o.position.set(x, y, z); o.rotation.set(0, giro, Math.atan(incl)); o.scale.setScalar(0.96 + 0.08 * t); o.updateMatrix(); q.setMatrixAt(k, o.matrix); q.setColorAt(k, cor.set(c)); };
  if (carros.length) malhas.push(...im._instancias(geoCarro(), im.matBeira.liso, carros, 380, (q, it, k) => poe(q, it, k, TINTAS[Math.floor(it[6] * 9.99)]))); if (motor.length) malhas.push(...im._instancias(geoMotor(), im.matPlaca, motor, 480, (q, it, k) => poe(q, it, k, 0xffffff)));
  // fumaça das chaminés
  const focos = new Map(); for (const [x, y, z] of im.chamines || []) { const k = `${Math.floor(x / 500)},${Math.floor(z / 500)}`; if (!focos.has(k)) focos.set(k, []); if (focos.get(k).length < 6) focos.get(k).push([x, y, z, 0.5]); } for (const F of focos.values()) malhas.push(fumaca(im, F));
  im.contaTurini = { carros: carros.length, motor: motor.length }; return malhas;
}

function tricolor(ctx, x, y, w, h) { const n = 24; for (let k = 0; k < n; k++) { const t = k / n, s = 1 - 0.16 * Math.cos(t * 5.2), c = [[22, 50, 130], [238, 240, 238], [200, 30, 40]][Math.floor(t * 3)]; ctx.fillStyle = `rgb(${c.map((v) => Math.round(v * s)).join(',')})`; ctx.fillRect(x + w * t, y + 3 * Math.sin(t * 5.2), w / n + 1, h); } }
