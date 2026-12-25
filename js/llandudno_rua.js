// O que fica na rua, no final do Great Orme em Llandudno: grades com faixas, blocos e balas de feno que fecham a especial, as ilhas
// das rotatórias, o público, o telão, os postes no lugar medido, o obelisco e a balaustrada do calçadão, e o píer sobre a baía.
// Tudo é marcado no sentido de ida (S em m, d positivo à direita), para ficar no mesmo lugar quando a especial é invertida.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { Malha, sorteio, alturaDoChao } from './beira.js';
import { texFaixas, FAIXAS } from './texturas_lugares.js';
import { texRua } from './texturas_orme.js';
import { texGente, GENTE } from './texturas_gente.js';

const NIVEL = -5.5;                               // o zero do mapa (nível do mar oficial) na altura do jogo
export const ROT = { grampo: [926.95, -330.12, 3.4], palmeiras: [1024.24, -405.87, 4.2] }, OBELISCO = [1125, -486, 13.4];
const cel = (k, f = 0.004) => { const x = k % 4, y = Math.floor(k / 4); return [x / 4 + f, 1 - (y + 1) / 2 + f, (x + 1) / 4 - f, 1 - y / 2 - f]; };
const [SETA, GIRO, GRADE, LISO, , , TELAO, FARDO] = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => cel(k));
const BRANCO = [1, 1, 1], CINZA = [0.34, 0.36, 0.38], PRETO = [0.07, 0.075, 0.085];

export function ida(im, est) {
  const inv = !!est.invertido, st = (S) => (inv ? est.n - 1 - S : S), dica = { i: 0 }, M = (L) => ((inv ? -L : L) > 0 ? est.muro.d : est.muro.e);
  const chao = (x, z) => { dica.i = 0; return alturaDoChao(est, x, z, dica) ?? 0; };
  return {
    chao, st,
    ponto(S, d) { const s = st(S), D = inv ? -d : d, p = est.pontoCentral(s, D), y = im._alturaEm(est, s, D); return [p.x, y ?? chao(p.x, p.z), p.z]; },
    pista(S, d) { const s = clamp(st(S), 0, est.n - 1.01), i = Math.floor(s), D = inv ? -d : d, p = est.pontoCentral(s, D); return [p.x, est.alturaSD(i, s - i, D, false) + 0.012, p.z]; },
    meia: (S) => est.larg[clamp(Math.round(st(S)), 0, est.n - 1)] / 2,
    muro(S, L) { const m = M(L), i = clamp(Math.round(st(S)), 0, est.n - 1); return m.h[i] > 0 ? m.o[i] : 0; },
    sombra: (S, d, h = 0.9) => smoothstep(h - 0.7, h + 0.9, est.sombraEm(st(S), inv ? -d : d)),          // de 0 (ao sol) a 1 a `h` m do chão
  };
}

// Pontos a cada `passo` m medidos ao longo da linha da grade: [x, y, z, S]
function linha(I, S0, S1, L, passo, extra = 0) {
  const P = []; let ant = null, resto = 0;
  for (let S = S0; S <= S1; S += 0.5) {
    const o = typeof extra === 'function' ? extra(S) : I.muro(S, L) + extra, p = [...I.ponto(S, L * o), S];
    if (!ant) P.push(p); else { let l = Math.hypot(p[0] - ant[0], p[2] - ant[2]); while (resto + l >= passo) { const t = (passo - resto) / l; ant = ant.map((v, k) => v + (p[k] - v) * t); P.push(ant); l -= passo - resto; resto = 0; } resto += l; }
    ant = p;
  }
  return P;
}

// ---------- grades, blocos e balas ----------

function grades(I, M, F, S0, S1, L, faixa) {
  const P = linha(I, S0, S1, L, 2.3), n = FAIXAS.orme.length;
  for (let k = 0; k + 1 < P.length; k++) {
    const [a, b] = L > 0 ? [P[k + 1], P[k]] : [P[k], P[k + 1]], v = 1 - 0.38 * I.sombra(P[k][3], L * I.muro(P[k][3], L)), l = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;     // n olha para a pista
    M.quad([a[0], a[1] - 0.04, a[2]], [b[0], b[1] - 0.04, b[2]], [b[0], b[1] + 1.14, b[2]], [a[0], a[1] + 1.14, a[2]], [v, v, v], GRADE);
    if (!faixa(P[k][3], k)) continue;
    const q = Math.floor(k / 2) % n, m = k % 2, x0 = m === (L > 0 ? 1 : 0) ? 0 : 0.5, p = (w, h, f) => [w[0] + nx * f, w[1] + h, w[2] + nz * f], uv = [x0, 1 - (q + 1) / n + 0.004, x0 + 0.5, 1 - q / n - 0.004], canto = [x0 + 0.01, uv[1] + 0.02, x0 + 0.02, uv[1] + 0.03];
    F.quad(p(a, 0.16, 0.05), p(b, 0.16, 0.05), p(b, 0.98, 0.05), p(a, 0.98, 0.05), [v, v, v], uv); F.quad(p(b, 0.16, -0.02), p(a, 0.16, -0.02), p(a, 0.98, -0.02), p(b, 0.98, -0.02), [v * 0.7, v * 0.7, v * 0.72], canto);
  }
}

// Bloco de concreto pintado de branco, 2 m ao longo de x: base larga, corpo que afina
function geoBloco(comp, alt, baixo, cima, cor) {
  const M = new Malha(), c = comp / 2, P = [[baixo, 0], [baixo, alt * 0.22], [cima, alt * 0.5], [cima * 0.92, alt]];
  for (const s of [1, -1]) {
    for (let k = 0; k < 3; k++) { const [a, y0] = P[k], [b, y1] = P[k + 1]; M.quad([-c * s, y0, a * s], [c * s, y0, a * s], [c * s, y1, b * s], [-c * s, y1, b * s], cor, LISO); M.quad([c * s, y0, a], [c * s, y0, -a], [c * s, y1, -b], [c * s, y1, b], cor.map((v) => v * 0.86), LISO); if (s < 0) { const q = M.pos.length - 18; for (let j = 0; j < 3; j++) { const t = M.pos[q + 3 + j]; M.pos[q + 3 + j] = M.pos[q + 6 + j]; M.pos[q + 6 + j] = t; } } }
  }
  const t = cima * 0.92; M.quad([-c, alt, t], [c, alt, t], [c, alt, -t], [-c, alt, -t], cor, LISO);
  return M.geo();
}

// Bala de feno embrulhada em plástico preto, em pé
function geoBala() {
  const M = new Malha(), P = [[0.56, 0], [0.63, 0.14], [0.655, 0.6], [0.62, 1.06], [0.5, 1.19], [0.0, 1.17]], n = 14, [u0, v0, u1, v1] = FARDO;
  for (let k = 0; k < n; k++) for (let j = 0; j + 1 < P.length; j++) {
    const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, p = (t, [r, y]) => [Math.cos(t) * r, y, -Math.sin(t) * r], u = (t) => u0 + (u1 - u0) * (t / n);
    M.quad(p(a, P[j]), p(b, P[j]), p(b, P[j + 1]), p(a, P[j + 1]), [1, 1, 1].map((v) => v * (j > 3 ? 1.5 : 1)), [u(k), v0 + (v1 - v0) * j / 6, u(k + 1), v0 + (v1 - v0) * (j + 1) / 6]);
  }
  const g = M.geo(); g.computeVertexNormals(); return g;
}

function barreiras(im, est, I, Mt, noPredio) {
  const M = new Map(), F = new Map(), pega = (G, S) => { const k = Math.floor(S / 130); if (!G.has(k)) G.set(k, new Malha()); return G.get(k); }, malhas = [], r = sorteio(est.semente % 9000 + 5);
  // grade onde não há ilha, divisor nem grampo; no centro quase toda ela tem faixa
  for (const [L, a, b] of [[1, 7304, 7691], [1, 7796, 8281], [-1, 7154, 7579], [-1, 7917, 8281]]) for (let s = a; s < b; s += 46) { const f = Math.min(b, s + 46), S = (s + f) / 2, centro = S > 7540 && S < 8110; grades(I, pega(M, S), pega(F, S), s, f, L, (_, k) => (centro ? k % 14 < 12 : k % 14 < 4)); }
  for (const [G, mat, camada] of [[M, Mt.rua, 1], [F, Mt.faixas, 0]]) for (const m of G.values()) if (m.pos.length) { const g = m.geo(); g.computeBoundingSphere(); const x = new THREE.Mesh(g, mat); x.userData.alcance = 420; x.layers.set(camada); malhas.push(x); }
  const o = new THREE.Object3D(), c = new THREE.Color(), blocos = [], divisas = [], balas = [];
  const giro = (P, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; return -Math.atan2(b[2] - a[2], b[0] - a[0]); };
  // por fora do grampo: as balas encostadas na linha e, atrás delas, os blocos de concreto
  const noGrampo = (S) => S > 7714 && S < 7778; linha(I, 7716, 7776, 1, 1.4, 0.5).forEach((p) => balas.push([p[0], p[1], p[2], r() * 6.28, 0.95 + 0.12 * r(), I.sombra(p[3], 5)]));
  const B = linha(I, 7690, 7796, 1, 2.12, (S) => I.muro(S, 1) + (noGrampo(S) ? 1.75 : 0.28)); B.forEach((p, k) => blocos.push([p[0], p[1], p[2], giro(B, k), r()]));
  for (const [a, b] of [[7633, 7712], [7769, 7865]]) { const P = linha(I, a, b, -1, 1.32, 0.12); P.forEach((p, k) => divisas.push([p[0], p[1], p[2], giro(P, k), k])); }
  const poe = (m, [x, y, z, g], k, e = 1) => { o.position.set(x, y - 0.02, z); o.rotation.set(0, g, 0); o.scale.setScalar(e); o.updateMatrix(); m.setMatrixAt(k, o.matrix); };
  malhas.push(...im._instancias(geoBloco(2.05, 0.95, 0.3, 0.13, [0.93, 0.93, 0.9]), Mt.solido, blocos, 420, (m, it, k) => { poe(m, it, k); const v = 0.86 + 0.14 * it[4]; m.setColorAt(k, c.setRGB(v, v, v)); }));
  malhas.push(...im._instancias(geoBloco(1.24, 0.78, 0.22, 0.12, [1, 1, 1]), Mt.solido, divisas, 420, (m, it, k) => { poe(m, it, k); m.setColorAt(k, it[4] % 2 ? c.setRGB(0.9, 0.9, 0.88) : c.setRGB(0.7, 0.05, 0.05)); }));
  malhas.push(...im._instancias(geoBala(), Mt.solido, balas, 420, (m, it, k) => { poe(m, it, k, it[4]); const v = 1.15 - 0.3 * it[5]; m.setColorAt(k, c.setRGB(v, v, v)); }));
  return malhas;
}

// ---------- ilhas, placas, telão ----------

const naVolta = (cx, cz, R, n, fn) => { for (let k = 0; k < n; k++) { const a = k / n * 6.28318, b = (k + 1) / n * 6.28318; fn([cx + Math.cos(a) * R, cz - Math.sin(a) * R], [cx + Math.cos(b) * R, cz - Math.sin(b) * R], k, Math.cos((a + b) / 2), -Math.sin((a + b) / 2)); } };

// Chapa de pé num poste, com o centro em (x, y, z), olhando para o rumo (nx, nz)
function chapa(M, x, y, z, nx, nz, larg, alt, uv, chao, cor = BRANCO) {
  const a = [x + nz * larg / 2, z - nx * larg / 2], b = [x - nz * larg / 2, z + nx * larg / 2], f = 0.05;     // a: à esquerda de quem olha
  M.quad([b[0], y - alt / 2, b[1]], [a[0], y - alt / 2, a[1]], [a[0], y + alt / 2, a[1]], [b[0], y + alt / 2, b[1]], cor, [uv[2], uv[1], uv[0], uv[3]].slice()); const q = M.uv.length - 12, u = M.uv.slice(q); M.uv.splice(q, 12, ...u);
  const e = [LISO[0] + 0.05, LISO[1] + 0.1, LISO[0] + 0.1, LISO[1] + 0.2]; M.quad([a[0] - nx * f, y - alt / 2, a[1] - nz * f], [b[0] - nx * f, y - alt / 2, b[1] - nz * f], [b[0] - nx * f, y + alt / 2, b[1] - nz * f], [a[0] - nx * f, y + alt / 2, a[1] - nz * f], CINZA, e);
  if (chao !== undefined) for (const [dx, dz] of [[1, 0], [0, 1]]) M.quad([x - nx * 0.03 - dx * 0.04, chao, z - nz * 0.03 - dz * 0.04], [x - nx * 0.03 + dx * 0.04, chao, z - nz * 0.03 + dz * 0.04], [x - nx * 0.03 + dx * 0.04, y, z - nz * 0.03 + dz * 0.04], [x - nx * 0.03 - dx * 0.04, y, z - nz * 0.03 - dz * 0.04], CINZA, e);
}

function ilhas(im, est, I, Mt) {
  const R = new Malha(), F = new Malha(), n = FAIXAS.orme.length, r = sorteio(311);
  for (const [nome, [x, z, raio]] of Object.entries(ROT)) {
    const y = I.chao(x, z), grampo = nome === 'grampo', ra = raio - 0.25, rb = grampo ? 2.5 : 3.6, pedra = [0.66, 0.62, 0.55], terra = [0.2, 0.15, 0.1], N = 28;
    naVolta(x, z, 1, N, (a, b, k, nx, nz) => {
      const p = (q, R0, h) => [x + (q[0] - x) * R0, y + h, z + (q[1] - z) * R0], v = 0.9 + 0.16 * r();
      R.quad(p(a, raio, -0.1), p(b, raio, -0.1), p(b, raio, 0.12), p(a, raio, 0.12), pedra.map((t) => t * v), LISO); R.quad(p(a, raio, 0.12), p(b, raio, 0.12), p(b, rb, 0.15), p(a, rb, 0.15), [0.42, 0.33, 0.27].map((t) => t * v), LISO);
      R.quad(p(a, rb, 0.1), p(b, rb, 0.1), p(b, rb, 0.62), p(a, rb, 0.62), pedra.map((t) => t * v), LISO); R.quad(p(a, rb, 0.62), p(b, rb, 0.62), p(b, rb - 0.28, 0.62), p(a, rb - 0.28, 0.62), pedra.map((t) => t * v * 1.1), LISO); R.quad(p(a, rb - 0.28, 0.56), p(b, rb - 0.28, 0.56), p(b, 0, 0.7), p(a, 0, 0.7), terra, LISO);
      if (grampo) { const q = Math.floor(k / 7) % n, u = (k % 7) / 7; F.quad(p(a, rb + 0.06, 0.1), p(b, rb + 0.06, 0.1), p(b, rb + 0.06, 1.02), p(a, rb + 0.06, 1.02), BRANCO, [u, 1 - (q + 1) / n + 0.004, u + 1 / 7, 1 - q / n - 0.004]); F.quad(p(b, rb + 0.03, 0.62), p(a, rb + 0.03, 0.62), p(a, rb + 0.03, 1.02), p(b, rb + 0.03, 1.02), [0.75, 0.75, 0.75], [0.01, 1 - (q + 1) / n + 0.02, 0.02, 1 - (q + 1) / n + 0.03]); }
    });
    // placas azuis de sentido, uma para cada rua que chega; o giro é pela esquerda, como manda a mão inglesa
    for (const S of grampo ? [7680, 7806, 7745] : [7560, 7650, 7850, 7940]) { const q = I.ponto(S, 0), l = Math.hypot(q[0] - x, q[2] - z), nx = (q[0] - x) / l, nz = (q[2] - z) / l; chapa(R, x + nx * (rb - 0.5), y + 1.55, z + nz * (rb - 0.5), nx, nz, 0.75, 0.75, SETA, y + 0.6); }
  }
  // rotatória à vista: a placa redonda de giro na calçada
  for (const [S, d] of [[7668, 6.4], [7548, 6.2], [7826, 6.4]]) { const p = I.ponto(S, d), q = I.ponto(S - 20, 0), l = Math.hypot(q[0] - p[0], q[2] - p[2]); chapa(R, p[0], p[1] + 2.6, p[2], (q[0] - p[0]) / l, (q[2] - p[2]) / l, 0.8, 0.8, GIRO, p[1]); }
  // telão entre as duas mãos da rua, de frente para o grampo, numa torre de treliça sobre um reboque
  { const a = I.ponto(7655, -I.muro(7655, -1)), b = I.ponto(7845, -I.muro(7845, -1)), x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2, y = (a[1] + b[1]) / 2, l = Math.hypot(ROT.grampo[0] - x, ROT.grampo[1] - z), nx = (ROT.grampo[0] - x) / l, nz = (ROT.grampo[1] - z) / l; chapa(R, x, y + 5.0, z, nx, nz, 5.4, 3.1, TELAO, undefined, [1.7, 1.7, 1.7]); chapa(R, x - nx * 0.06, y + 5.0, z - nz * 0.06, nx, nz, 5.8, 3.5, LISO, undefined, PRETO); const T = new Malha(); T.caixa(-0.35, 0.35, 0, 3.4, -0.35, 0.35, [0.15, 0.16, 0.18]); T.caixa(-0.8, 0.8, 0.2, 1.1, -1.7, 1.7, [0.12, 0.13, 0.15]); soma(R, T, x - nx * 0.5, y, z - nz * 0.5, Math.atan2(nx, nz)); }
  return [malha(R, Mt.rua, 700), malha(F, Mt.faixas, 420)];
}

// Acrescenta a peça T, girada, à malha M (com a cor lisa da folha das ruas)
export function soma(M, T, x, y, z, g, e = 1) {
  const c = Math.cos(g), s = Math.sin(g);
  for (let k = 0; k < T.pos.length; k += 3) { const a = T.pos[k] * e, b = T.pos[k + 2] * e; M.pos.push(x + a * c + b * s, y + T.pos[k + 1] * e, z - a * s + b * c); M.nor.push(T.nor[k] * c + T.nor[k + 2] * s, T.nor[k + 1], -T.nor[k] * s + T.nor[k + 2] * c); }
  M.cor.push(...T.cor); for (let k = 0; k < T.uv.length; k += 2) M.uv.push(LISO[0] + 0.05 + 0.1 * T.uv[k], LISO[1] + 0.1 + 0.2 * T.uv[k + 1]);
}

export function malha(M, mat, alcance, camada = 0) { const g = M.geo(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.userData.alcance = alcance; m.layers.set(camada); return m; }

// ---------- público ----------

// Uma pessoa de pé virada para o rumo dado (0 = sul), espelhada ou não: um retângulo com a figura
export function figura(M, x, y, z, rumo, e, k, espelho, cor) {
  const a = GENTE.larg / 2 * e, dx = a * Math.cos(rumo), dz = -a * Math.sin(rumo), c = k % GENTE.colunas, l = Math.floor(k / GENTE.colunas), u0 = c / GENTE.colunas + 0.001, u1 = (c + 1) / GENTE.colunas - 0.001, v1 = 1 - l / GENTE.linhas - 0.002, v0 = 1 - (l + 1) / GENTE.linhas + 0.004;
  M.quad([x - dx, y, z - dz], [x + dx, y, z + dz], [x + dx, y + GENTE.alt * e, z + dz], [x - dx, y + GENTE.alt * e, z - dz], cor, espelho ? [u1, v0, u0, v1] : [u0, v0, u1, v1]);
}

function publico(im, est, I, Mt, noPredio) {
  const r = sorteio(est.semente % 7000 + 41), grupos = new Map(); let n = 0;
  // [de, até, lado, fileiras, pessoas por metro em cada fileira, distância a mais da grade]
  const onde = [[7318, 7372, 1, 2, 0.5, 0], [7372, 7545, 1, 3, 0.75, 0], [7545, 7694, 1, 5, 1.25, 0], [7694, 7796, 1, 5, 1.35, 1.7], [7796, 7962, 1, 5, 1.2, 0], [7962, 8060, 1, 4, 1.1, 0], [8060, 8130, 1, 3, 0.8, 0], [8130, 8280, 1, 1, 0.25, 0],
    [7240, 7340, -1, 1, 0.3, 0], [7340, 7520, -1, 2, 0.55, 0], [7975, 8075, -1, 4, 1.0, 0], [8075, 8280, -1, 1, 0.4, 0]];
  for (const [a, b, L, filas, dens, mais] of onde) for (let f = 0; f < filas; f++) for (let S = a + r(); S < b; S += (0.6 + 0.8 * r()) / (dens * (1 - 0.1 * f))) {
    if (ruido2(S / 14, f + L * 9, 71) < -0.42) continue;                 // vão entre um grupo e outro
    const o = I.muro(S, L); if (!o) continue;
    const d = o + mais + 0.62 + 0.66 * f + 0.22 * (r() - 0.5), [x, y, z] = I.ponto(S, L * d), s = Math.round(I.st(S)); if (noPredio(x, z, 0.35) || est.pertoDeOutroTrecho(x, z, s, d, 1.6)) continue;
    const q = est.pontoCentral(I.st(S), 0), rumo = Math.atan2(q.x - x, q.z - z) + (r() - 0.5) * 0.7, e = 0.94 + 0.12 * r() + (f > 2 ? 0.05 : 0), k = Math.floor(r() * GENTE.n), g = Math.floor(S / 110) * 2 + (L > 0 ? 1 : 0), v = (1.02 - 0.42 * I.sombra(S, L * d, 1.2)) * (0.8 + 0.24 * r());
    if (!grupos.has(g)) grupos.set(g, new Malha()); n++; figura(grupos.get(g), x, y - 0.03, z, rumo, e, k, r() < 0.5, [v * (0.93 + 0.14 * r()), v, v * (0.93 + 0.14 * r())]);
  }
  im.publicoOrme = n;
  return [...grupos.values()].map((M) => malha(M, Mt.publico, 330, 1));
}

// ---------- calçadão ----------

function calcadao(im, est, I, Mt) {
  const S = new Malha(), r = sorteio(97), T = new Malha(), P2 = new Malha(), ferro = [0.05, 0.08, 0.07];
  // postes: os baixos são os lampiões do calçadão; os altos, de aço com o braço curvo
  T.caixa(-0.17, 0.17, 0, 0.75, -0.17, 0.17, ferro); T.caixa(-0.07, 0.07, 0.75, 3.6, -0.07, 0.07, ferro); T.caixa(-0.5, 0.5, 3.35, 3.41, -0.03, 0.03, ferro); for (const x of [-0.5, 0.5]) { T.caixa(x - 0.13, x + 0.13, 3.42, 3.86, -0.13, 0.13, [0.95, 0.94, 0.86]); T.caixa(x - 0.17, x + 0.17, 3.86, 3.98, -0.17, 0.17, ferro); } T.caixa(-0.09, 0.09, 3.6, 4.1, -0.09, 0.09, ferro);
  P2.caixa(-0.11, 0.11, 0, 1.4, -0.11, 0.11, [0.32, 0.34, 0.35]); P2.caixa(-0.06, 0.06, 1.4, 8, -0.06, 0.06, [0.42, 0.44, 0.45]); P2.caixa(-0.04, 1.5, 7.95, 8.04, -0.04, 0.04, [0.42, 0.44, 0.45]); P2.caixa(1.1, 1.75, 7.9, 8.02, -0.12, 0.12, [0.6, 0.62, 0.62]);
  const dica = { i: 0 }; for (const [x, z, h] of est.postes) { if (h > 11.5) continue; dica.i = 0; const L = est._localizar(x, z, dica), o = Math.abs(L.d) - est.larg[L.i] / 2; if (o < 1.2 || est.pertoDeOutroTrecho(x, z, L.i, L.d, 1.2)) continue; const q = est.pontoCentral(L.i, 0), g = Math.atan2(-(q.z - z), q.x - x); soma(S, h < 6 ? T : P2, x, I.chao(x, z), z, g, h < 6 ? h / 4.1 : h / 8); }
  // obelisco do memorial de guerra, de granito claro, em três degraus
  { const [x, z, h] = OBELISCO, O = new Malha(), g = [0.66, 0.65, 0.62]; O.caixa(-2.6, 2.6, -0.3, 0.3, -2.6, 2.6, g.map((v) => v * 0.8)); O.caixa(-1.9, 1.9, 0.3, 0.6, -1.9, 1.9, g.map((v) => v * 0.86)); O.caixa(-1.25, 1.25, 0.6, 2.7, -1.25, 1.25, g); O.caixa(-1.4, 1.4, 2.7, 2.95, -1.4, 1.4, g.map((v) => v * 1.05));
    const p = (a, y, b) => [a, y, b], w = 0.72, t = 0.46, y1 = h - 1.1; for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { O.quad(p(a * w, 2.95, b * w), p(c * w, 2.95, d * w), p(c * t, y1, d * t), p(a * t, y1, b * t), g); O.quad(p(a * t, y1, b * t), p(c * t, y1, d * t), p(0, h, 0), p(0, h, 0), g); } soma(S, O, x, I.chao(x, z), z, 0.5); }
  // balaustrada na beira do calçadão: onde o chão cai para a praia
  const B = new Malha(), bancos = []; let ant = null;
  for (let s = 7372; s < 8282; s += 3) {
    if (s > 7530 && s < 7985) { ant = null; continue; }
    let e = null; const y0 = I.ponto(s, -6)[1]; for (let d = 8; d < 95; d += 0.75) { const p = I.ponto(s, -d); if (p[1] < y0 - 0.9) { e = I.ponto(s, -(d - 1.4)); break; } }
    if (!e) { ant = null; continue; }
    const l = ant && Math.hypot(e[0] - ant[0], e[2] - ant[2]);
    if (ant && l < 9) { const m = [(ant[0] + e[0]) / 2, 0, (ant[2] + e[2]) / 2], uv = [GRADE[0], GRADE[1] + 0.12, GRADE[0] + (GRADE[2] - GRADE[0]) * 0.98, GRADE[3]]; B.quad([ant[0], ant[1] - 0.05, ant[2]], [e[0], e[1] - 0.05, e[2]], [e[0], e[1] + 1.12, e[2]], [ant[0], ant[1] + 1.12, ant[2]], [0.55, 0.7, 0.68], uv); if (Math.round(s / 3) % 5 === 0) bancos.push([m[0], e[1], m[2], Math.atan2(-(e[2] - ant[2]), e[0] - ant[0])]); }
    if (!ant || l > 0.8) ant = e;
  }
  const K = new Malha(); K.caixa(-0.9, 0.9, 0.42, 0.48, -0.22, 0.22, [0.42, 0.26, 0.14]); K.caixa(-0.9, 0.9, 0.55, 0.95, -0.26, -0.21, [0.42, 0.26, 0.14]); for (const x of [-0.7, 0.7]) K.caixa(x - 0.04, x + 0.04, 0, 0.5, -0.24, 0.2, ferro);
  for (const [x, y, z, g] of bancos) { const n = [Math.sin(g), Math.cos(g)]; soma(S, K, x - n[0] * 0 + 0, y, z, g); }
  return [malha(S, Mt.solido, 900), ...(B.pos.length ? [malha(B, Mt.rua, 380, 1)] : [])];
}

// ---------- píer ----------

// O tabuleiro (8,7 m acima do zero do mapa), os quatro pares de quiosques e o pavilhão da ponta vêm do laser; as estacas e as peças, das fotos
function pier(Mt) {
  const M = new Malha(), G = new Malha(), y = 8.7 + NIVEL, mar = -1.4 + NIVEL, A = [1294.1, -840.2], B = [1467.4, -1054], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], v = [-u[1], u[0]], P = (t, d, h) => [A[0] + u[0] * t + v[0] * d, h, A[1] + u[1] * t + v[1] * d];
  const tabua = [0.42, 0.37, 0.31], viga = [0.62, 0.66, 0.68], ferro = [0.3, 0.29, 0.28], branco = [0.93, 0.94, 0.94], azul = [0.36, 0.55, 0.68], uvG = [GRADE[0], GRADE[1] + 0.12, GRADE[2], GRADE[3]];
  // tabuleiro de um trecho, com a viga de treliça de cada lado, o corrimão e as estacas: pontos [x, z] do eixo e meia largura
  const trecho = (Q, w, estacas) => { for (let k = 0; k + 1 < Q.length; k++) {
    const a = Q[k], b = Q[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 12)), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = [-t[1], t[0]], q = (s, d, h) => [a[0] + t[0] * s + m[0] * d, h, a[1] + t[1] * s + m[1] * d];
    M.quad(q(0, w, y), q(l, w, y), q(l, -w, y), q(0, -w, y), tabua, LISO); M.quad(q(0, -w, y - 1.1), q(l, -w, y - 1.1), q(l, w, y - 1.1), q(0, w, y - 1.1), [0.2, 0.2, 0.2], LISO);
    for (let j = 0; j < n; j++) { const s0 = l * j / n, s1 = l * (j + 1) / n; for (const e of [1, -1]) { const [c, d] = e > 0 ? [s0, s1] : [s1, s0]; M.quad(q(c, e * w, y - 1.1), q(d, e * w, y - 1.1), q(d, e * w, y), q(c, e * w, y), viga, LISO); for (let g = 0; g < 4; g++) G.quad(q(s0 + (s1 - s0) * g / 4, e * w, y), q(s0 + (s1 - s0) * (g + 1) / 4, e * w, y), q(s0 + (s1 - s0) * (g + 1) / 4, e * w, y + 1.15), q(s0 + (s1 - s0) * g / 4, e * w, y + 1.15), [0.95, 0.97, 0.98], uvG); }
      if (estacas) for (const e of [-0.8, 0, 0.8]) { const c = q(s0, e * w, 0), T = new Malha(); T.caixa(-0.2, 0.2, mar, y - 1, -0.2, 0.2, ferro); soma(M, T, c[0], 0, c[2], 0); }
      if (estacas) for (const e of [-1, 1]) for (const h of [y - 4.5, y - 1.3]) M.quad(q(s0 - 0.09, -0.8 * w * e, h - 0.09), q(s0 + 0.09, -0.8 * w * e, h - 0.09), q(s0 + 0.09, 0.8 * w * e, h + 0.09), q(s0 - 0.09, 0.8 * w * e, h + 0.09), ferro, LISO); }
  } };
  trecho([A, B], 4.7, true); trecho([[1130, -609], [1152, -634], [1185, -659], [1226, -688], [1252, -717], [1267, -742], [1277, -772], [1286, -811], A], 4.6, true);
  // a ponta alargada
  const C = [[1462.5, -1055], [1464, -1100], [1471, -1111.5], [1500, -1101], [1515, -1089], [1524, -1072.5], [1519, -1063.5], [1467.5, -1051.5]], N = C.length;
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(C.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const q = [a, b, c].map((k) => [C[k][0], y, C[k][1]]), cw = (C[b][0] - C[a][0]) * (C[c][1] - C[a][1]) - (C[b][1] - C[a][1]) * (C[c][0] - C[a][0]) > 0; const w = cw ? [q[0], q[2], q[1]] : q; M.quad(w[0], w[1], w[2], w[2], tabua, LISO); }
  let area = 0; C.forEach((a, k) => { const b = C[(k + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; });
  C.forEach((a, k) => { const b = C[(k + 1) % N], [p, q] = area > 0 ? [b, a] : [a, b], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 3)); M.quad([p[0], y - 1.2, p[1]], [q[0], y - 1.2, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], viga, LISO); for (let j = 0; j < n; j++) { const x = (t) => p[0] + (q[0] - p[0]) * t, z = (t) => p[1] + (q[1] - p[1]) * t; G.quad([x(j / n), y, z(j / n)], [x((j + 1) / n), y, z((j + 1) / n)], [x((j + 1) / n), y + 1.15, z((j + 1) / n)], [x(j / n), y + 1.15, z(j / n)], [0.95, 0.97, 0.98], uvG); if (j % 3 === 0) { const T = new Malha(); T.caixa(-0.22, 0.22, mar, y - 1, -0.22, 0.22, ferro); soma(M, T, x(j / n), 0, z(j / n), 0); } } });
  // quiosque de oito lados, com o telhado em sino e a ponteira
  const quiosque = (x, z, R, base, alto, topo, cor) => { const perfil = [[1.16, base], [1.12, base + 0.12], [0.8, base + (topo - base) * 0.3], [0.42, base + (topo - base) * 0.52], [0.3, base + (topo - base) * 0.72], [0.05, topo]]; for (let k = 0; k < 8; k++) { const a = (k + 0.5) * 0.7854, b = a + 0.7854, p = (t, q, h) => [x + Math.cos(t) * q * R, h, z - Math.sin(t) * q * R]; M.quad(p(a, 1, alto), p(b, 1, alto), p(b, 1, base), p(a, 1, base), k % 2 ? branco : [0.86, 0.9, 0.93], LISO); if (k % 2 && R > 1.5) M.quad(p(a + 0.12, 1.012, alto + 0.9), p(b - 0.12, 1.012, alto + 0.9), p(b - 0.12, 1.012, base - 0.35), p(a + 0.12, 1.012, base - 0.35), [0.12, 0.17, 0.21], LISO); for (let j = 0; j + 1 < perfil.length; j++) M.quad(p(a, perfil[j][0], perfil[j][1]), p(b, perfil[j][0], perfil[j][1]), p(b, perfil[j + 1][0], perfil[j + 1][1]), p(a, perfil[j + 1][0], perfil[j + 1][1]), cor, LISO); } };
  const centro = (t) => 14.3 - 0.0443 * (t - 10) - 14.8 + 0.0432 * t;
  for (const t of [57, 119, 183, 251]) for (const e of [-1, 1]) { const [x, , z] = P(t, centro(t) + e * 6.6, 0); quiosque(x, z, 2.5, y + 2.7, y - 0.3, y + 5.2, azul); const [a, , b] = P(t, 0, 0), T = new Malha(); T.caixa(-3.1, 3.1, y - 1.1, y - 0.02, -8.8, 8.8, viga); if (e > 0) soma(M, T, a, 0, b, Math.atan2(v[0], v[1])); }
  quiosque(1473.5, -1100, 5.2, y + 3.2, y, y + 5.4, azul); quiosque(1512.5, -1071.5, 5.6, y + 3.2, y, y + 5.4, azul);
  { const T = new Malha(), g = Math.atan2(-u[1], u[0]); T.caixa(-14, 14, y, y + 3.4, -8.5, 8.5, branco); T.caixa(-14.3, 14.3, y + 3.4, y + 3.75, -8.8, 8.8, azul); T.caixa(-9, 9, y + 3.75, y + 5.5, -5.2, 5.2, [0.88, 0.91, 0.93]); T.caixa(-9.3, 9.3, y + 5.5, y + 5.75, -5.5, 5.5, azul); for (let k = -5; k < 6; k++) for (const e of [-1, 1]) T.caixa(k * 2.5 - 0.7, k * 2.5 + 0.7, y + 0.9, y + 2.8, e * 8.52 - 0.02, e * 8.52 + 0.02, [0.12, 0.17, 0.21]); soma(M, T, 1486, 0, -1077.5, g); quiosque(1492, -1085.5, 3.6, y + 7.2, y + 3.75, y + 11.6, azul); }
  const a = malha(M, Mt.solido, 2600), b = malha(G, Mt.rua, 700, 1); return [a, b];
}

export function rua(im, est, noPredio) {
  const T = (im.texLlan ||= {}); T.rua ||= texRua();
  const Mt = (im.matRua ||= {
    rua: new THREE.MeshLambertMaterial({ map: T.rua, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide }), solido: new THREE.MeshLambertMaterial({ map: T.rua, vertexColors: true }),
    faixas: new THREE.MeshLambertMaterial({ map: texFaixas(FAIXAS.orme), vertexColors: true }), publico: new THREE.MeshBasicMaterial({ map: texGente(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true }),
  });
  const I = ida(im, est);
  return [...barreiras(im, est, I, Mt, noPredio), ...ilhas(im, est, I, Mt), ...publico(im, est, I, Mt, noPredio), ...calcadao(im, est, I, Mt), ...pier(Mt)];
}
