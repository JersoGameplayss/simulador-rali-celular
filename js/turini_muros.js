// Col de Turini: tudo o que segura a estrada na encosta. Parapeitos e arrimos de pedra, defensas de metal e de madeira, a grade do
// Pont du Véséou, os arcos das pontes de pedra e o túnel de La Bollène, aberto na rocha. O lugar, a altura e a parede de apoio
// de cada trecho vêm do laser (ver `muros` em ferramentas/turini.py); o feitio, de vídeos da estrada.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { sorteio } from './beira.js';

const PASSO = 2, PED = 200;            // m entre estações da parede e m de estrada em cada malha
export const PARAPEITO = 1, ARRIMO = 2, METAL = 3, MADEIRA = 4, TUNEL = 5, GRADE = 6, CASA = 7;

/** Junta vértices com tudo o que os materiais daqui leem: a sombra medida (`tapa`) e onde a neve para (`topo`). */
export class Pedra {
  constructor() { this.pos = []; this.cor = []; this.uv = []; this.tapa = []; this.topo = []; this.idx = []; }
  get n() { return this.pos.length / 3; }
  v(x, y, z, u, v, c, tapa, topo = 0) { this.pos.push(x, y, z); this.uv.push(u, v); if (c.length) this.cor.push(c[0], c[1], c[2]); else this.cor.push(c, c, c); this.tapa.push(tapa); this.topo.push(topo); return this.n - 1; }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [n, A, k] of [['position', this.pos, 3], ['color', this.cor, 3], ['uv', this.uv, 2], ['tapa', this.tapa, 1], ['topo', this.topo, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(A, k));
    g.setIndex(this.idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
  malha(mat, nome, alcance) { const m = new THREE.Mesh(this.geo(), mat); m.name = nome; m.userData.alcance = alcance; return m; }
}

/** Um quadrilátero visto de fora (embaixo à esquerda, embaixo à direita, em cima...); `s(y)`: a sombra naquela altura. */
export const quadro = (M, P, uv, c, s, topo = 0) => { const [a, b, d, e] = P.map((p, k) => M.v(p[0], p[1], p[2], k === 1 || k === 2 ? uv[2] : uv[0], k > 1 ? uv[3] : uv[1], c, s(p[1]), topo)); M.quad(a, b, d, e); };

/** Uma caixa sem fundo; `C` leva do canto local (x, y, z) para o mundo. */
export const caixote = (M, C, x0, x1, y0, y1, z0, z1, uv, c, s, topo = 0) => {     // C: do canto local para o mundo
  const f = [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]];
  for (const q of f) quadro(M, q.map((p) => C(...p)), uv, c, s); quadro(M, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]].map((p) => C(...p)), uv, c, s, topo);
};

// Corte de cada tipo de parede: [afastamento do meio dela, altura, x ou y da textura, tom, neve em cima], aos pares (cada par é uma faixa).
// `H` é a altura acima do chão da beira, `f` quanto a pedra desce por fora
function corte(tipo, H, f) {
  if (tipo === PARAPEITO) {
    const c = H - 0.12;
    return [[-0.22, -0.06, 0.2, 0.84, 0], [-0.2, c, c + 0.26, 1, 0], [-0.25, c, 0.02, 1, 0.4], [-0.245, H, 0.15, 1.05, 0.4], [-0.245, H, 0.02, 1.1, 1], [0.245, H - 0.01, 0.155, 1.1, 1], [0.245, H, 0.15, 1.05, 0.4], [0.25, c, 0.02, 1, 0.4], [0.2, c, c, 1, 0], [0.24 + 0.05 * f, -f - 0.6, -f - 0.6, 0.86, 0]];
  }
  const b = Math.min(0.3, 0.09 * H), c = H - 0.14;       // o arrimo inclina para dentro da encosta
  return [[-0.22, -0.06, 0.2, 0.8, 0], [-0.22 + b, c, c + 0.26, 1, 0], [-0.27 + b, c, 0.02, 1, 0.4], [-0.265 + b, H, 0.155, 1.05, 0.4], [-0.265 + b, H, 0.02, 1.1, 1], [0.22 + b, H + 0.02, 0.155, 1.08, 1]];
}
// defensa de metal em dobra dupla, tronco roliço, e os três canos da grade: linhas [afastamento, altura, tom], aos pares
const FERRO = [[-0.05, 0.74, 1], [-0.12, 0.665, 1.06], [-0.12, 0.665, 0.9], [-0.05, 0.585, 0.82], [-0.05, 0.585, 1], [-0.12, 0.505, 1.06], [-0.12, 0.505, 0.9], [-0.05, 0.43, 0.8]];
const TORA = [[0.02, 0.72, 1.1], [-0.12, 0.68, 1.1], [-0.12, 0.68, 0.95], [-0.16, 0.58, 0.95], [-0.16, 0.58, 0.8], [-0.1, 0.47, 0.72]];
const CANOS = [1.04, 0.72, 0.38].flatMap((h) => [[-0.03, h + 0.025, 1.1], [-0.03, h - 0.025, 0.9]]);
const CORES = { [METAL]: [0.42, 0.44, 0.46], [MADEIRA]: [0.33, 0.24, 0.16], [GRADE]: [0.30, 0.34, 0.33] };

/** O ponto a `d` m do eixo na estação s. */
const ponto = (est, i, d) => [est.px[i] - est.tz[i] * d, est.pz[i] + est.tx[i] * d];

function aoLongo(im, est) {
  const malhas = [], n = est.n - 2, pedacos = Array.from({ length: Math.ceil(n / PED) }, () => [new Pedra(), new Pedra()]);
  for (const [L, lado] of [[est.muro.d, 1], [est.muro.e, -1]]) {
    // comprimento real ao longo da parede, para a pedra não esticar por fora das curvas
    const comp = new Float32Array(est.n); for (let i = 1; i < est.n; i++) { const [a, b] = ponto(est, i, lado * L.o[i]), [c, d] = ponto(est, i - 1, lado * L.o[i - 1]); comp[i] = comp[i - 1] + Math.min(4, Math.hypot(a - c, b - d)); }
    const vale = (i) => (i >= 0 && i <= n && L.h[i] > 0.15 && L.t[i] && L.t[i] !== TUNEL && L.t[i] !== CASA ? L.t[i] : 0);
    for (let a = 0; a < n; a += PED) {
      const [P, F] = pedacos[a / PED]; let antes = null;
      for (let i = a; i <= Math.min(a + PED, n); i += PASSO) {
        const t = vale(i); if (!t) { antes = null; continue; }
        const o = L.o[i], chao = est.alturaSD(i, 0, lado * Math.min(o - 0.26, est.larg[i] / 2 + 0.05), false), sm = im._tapado(est, i, lado * o), u = comp[i], emPedra = t === PARAPEITO || t === ARRIMO;
        const M = emPedra ? P : F, base = M.n, S = est.invertido ? est.n - 1 - i : i;
        if (emPedra) {
          const arco = est.arcos.find((A) => A.lado === lado && i >= A.a && i <= A.b), H = L.h[i] + (t === PARAPEITO ? 0.04 * ruido2(S / 3.1, lado * 9, 181) : 0.12 * ruido2(S / 9, lado * 9, 181)), tom = 0.94 + 0.14 * ruido2(S / 23, lado * 4, 182);
          for (const [d, y, v, c, nv] of corte(t, H, arco ? 0.3 : L.f[i])) { const [x, z] = ponto(est, i, lado * (o + d)); M.v(x, chao + y, z, u / 3, v / 6, tom * c, sm, nv); }
        } else {
          const C = CORES[t], tom = 0.92 + 0.2 * ruido2(S / 13, lado * 4, 183);
          for (const [d, y, c] of t === METAL ? FERRO : t === MADEIRA ? TORA : CANOS) { const [x, z] = ponto(est, i, lado * (o + d)); M.v(x, chao + y, z, u, y, C.map((q) => q * c * tom), sm, y > 0.7 ? 0.5 : 0); }
          if (t !== METAL || (i / PASSO) % 2 === 0) poste(F, est, i, lado, o, chao, t, C, sm);
        }
        const N = M.n - base;
        if (antes && antes.t === t) for (let k = 0; k < antes.N; k += 2) { const p = antes.base + k, q = base + k; if (lado > 0) M.quad(p, p + 1, q + 1, q); else M.quad(p, q, q + 1, p + 1); }
        // as pontas do parapeito são fechadas
        if (t === PARAPEITO) for (const [dir, viz] of [[-1, i - PASSO], [1, i + PASSO]]) if (vale(viz) !== t) {
          const Q = corte(t, L.h[i], L.f[i]), c = 0.92, b = M.n, giro = dir * lado; for (const k of [0, 1, 8, 9]) { const [d, y] = Q[k], [x, z] = ponto(est, i, lado * (o + d)); M.v(x, chao + y, z, d / 3, y / 6, c, sm); }
          if (giro > 0) M.quad(b, b + 3, b + 2, b + 1); else M.quad(b, b + 1, b + 2, b + 3);
        }
        antes = { t, base, N: N > 8 && t === METAL ? 8 : t === MADEIRA ? 6 : t === GRADE ? 6 : N };
      }
    }
  }
  for (const [P, F] of pedacos) { if (P.idx.length) malhas.push(P.malha(im.matMuro, 'muro', 1500)); if (F.idx.length) malhas.push(F.malha(im.matFerro, 'defensa', 260)); }
  return malhas;
}

// Poste da defensa: uma caixa em pé, com a face de cima
function poste(F, est, i, lado, o, chao, tipo, C, sm) {
  const l = tipo === MADEIRA ? 0.085 : tipo === METAL ? 0.05 : 0.03, h = tipo === GRADE ? 1.1 : tipo === METAL ? 0.7 : 0.78, d0 = tipo === METAL ? -0.04 : tipo === MADEIRA ? 0.02 : -0.03, tx = est.tx[i], tz = est.tz[i];
  const [x, z] = ponto(est, i, lado * (o + d0 + l)), b = F.n;
  for (const y of [chao - 0.3, chao + h]) for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) F.v(x + tx * a * l - tz * d * l, y, z + tz * a * l + tx * d * l, 0, 0, C.map((q) => q * (d * lado < 0 ? 0.95 : 0.75)), sm, 0);
  for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; F.quad(b + k, b + q, b + 4 + q, b + 4 + k); }
  F.quad(b + 4, b + 5, b + 6, b + 7);
}

// ---------- o túnel ----------

const VOLTA = 15;            // pontos de um pé ao outro da abóbada

// A boca e o teto: um arco abatido, com a rocha tosca. Devolve [afastamento, altura acima da pista] do ponto k
function abobada(est, i, k, rugas) {
  const M = est.muro, e = M.e.o[i] - 0.22, d = M.d.o[i] - 0.22, t = k / (VOLTA - 1), meio = (d - e) / 2, larg = (d + e) / 2, alto = 4.9, a = Math.PI * (1 - t);
  const c = Math.cos(a), s = Math.sin(a), px = Math.sign(c) * Math.abs(c) ** 0.62, py = Math.max(0, s) ** 0.72;       // pés quase em pé e o alto achatado
  const q = rugas * (0.32 * ruido2(i / 3.1, k * 0.9, 191) + 0.16 * ruido2(i / 1.2, k * 2.3, 192)) * smoothstep(0, 0.25, py);
  return [meio + larg * px + q * c, py * alto + q * s];
}

// a rocha das bocas, de um ocre quente, mais claro no alto, onde a água não escorre
const OCRE = [1.26, 1.0, 0.7], ocre = (v, y) => { const f = 0.45 + 0.55 * smoothstep(0.8, 4.5, y) * (1 - 0.6 * smoothstep(9, 22, y)); return OCRE.map((c) => v * (1 + (c * 1.1 - 1) * f)); };

function tunel(im, est) {
  const { a, b } = est.tunel, T = new Pedra(), i0 = Math.ceil(a / PASSO) * PASSO, i1 = Math.floor(b / PASSO) * PASSO, malhas = [], esc = 5;
  // o tubo, para dentro: escuro no meio, com a claridade que entra pelas bocas
  const luz = (i) => 0.10 + 0.62 * Math.exp(-Math.min(i - i0, i1 - i) / 6.5);
  for (let i = i0; i <= i1; i += PASSO) {
    const base = T.n; let v = 0, ant = null;
    for (let k = 0; k < VOLTA; k++) {
      const [d, y] = abobada(est, i, k, 1), [x, z] = ponto(est, i, d), Y = est.py[i] + (k === 0 || k === VOLTA - 1 ? -0.3 : y);
      if (ant) v += Math.hypot(d - ant[0], y - ant[1]); ant = [d, y];
      T.v(x, Y, z, i / esc, v / esc, OCRE.map((c) => c * luz(i) * (0.92 + 0.16 * ruido2(i / 5, k / 2, 193))), 1);
    }
    if (i > i0) for (let k = 0; k < VOLTA - 1; k++) { const p = base - VOLTA + k, q = base + k; T.quad(p, q, q + 1, p + 1); }
  }
  malhas.push(T.malha(im.matPedraMuro, 'tunel', 900));
  // o chão entre a pista e o pé da rocha, até a primeira estação de fora
  const F = new Pedra(), fora = (i) => i < i0 || i > i1, beira = (i, l) => est.larg[i] / 2 + (fora(i) ? est.degrau(i, 0, l) || 1 : 1);
  for (const l of [-1, 1]) {
    let ant = null; for (let i = i0 - PASSO; i <= i1 + PASSO; i += PASSO) {
      const hw = est.larg[i] / 2, [x, z] = ponto(est, i, l * (hw - 0.08)), [x2, z2] = ponto(est, i, l * beira(i, l)), y = est.alturaSD(i, 0, l * (hw - 0.08), false) - 0.015, c = fora(i) ? 0.55 : 0.8 * luz(i), p = F.v(x, y, z, i / 3, 0, c, 1), q = F.v(x2, y + 0.03, z2, i / 3, 0.3, c * 0.9, 1);
      if (ant) { if (l > 0) F.quad(ant[0], p, q, ant[1]); else F.quad(ant[0], ant[1], q, p); } ant = [p, q];
    }
  }
  malhas.push(F.malha(im.matPedraMuro, 'tunel', 300));
  // as bocas: o terreno de fora acaba no nível da estrada e o de dentro começa no alto do morro; a rocha em volta do arco e os dois lados dela fecham o vão
  for (const [i, dir] of [[i0, -1], [i1, 1]]) {
    const j = i + dir * PASSO; if (j < 0 || j > est.n - 2) continue;
    const B = new Pedra(), ANEIS = 7, CANTO = 4, w = est.larg[i] / 2 + 1, linhas = [], sm = Math.min(0.5, im._tapado(est, j, 0)), morro = (d) => Math.max(est.alturaVista(i, 0, d) - est.py[i], 5.2) + 0.12, som = (d, y) => ocre(0.96 + 0.16 * ruido2(d / 3, y / 3, 195), y);
    // o contorno de fora sobe por um lado, segue a linha do morro e desce pelo outro
    const contorno = (k) => { const l = k <= CANTO ? -1 : 1, q = Math.min(k, VOLTA - 1 - k); if (q < CANTO) { const alto = morro(l * w); return [l * w, -0.3 + (alto + 0.3) * (q / CANTO) ** 1.4]; } const d = -w + 2 * w * (k - CANTO) / (VOLTA - 1 - 2 * CANTO); return [d, morro(d)]; };
    for (let r = 0; r <= ANEIS; r++) {
      const t = (r / ANEIS) ** 1.5, linha = [];
      for (let k = 0; k < VOLTA; k++) {
        let [d0, y0] = abobada(est, i, k, 1); if (k === 0 || k === VOLTA - 1) y0 = -0.3; const [d1, y1] = contorno(k), d = d0 + (d1 - d0) * t, y = y0 + (y1 - y0) * t;
        const sai = dir * (r === 0 || r === ANEIS ? 0 : (0.3 + 0.75 * ruido2(d / 2.3 + i, y / 2.1, 194)) * Math.sin(Math.PI * Math.min(1, t * 1.6)) * smoothstep(-0.3, 1.5, y)), [x, z] = ponto(est, i, d);
        linha.push(B.v(x + est.tx[i] * sai, est.py[i] + y, z + est.tz[i] * sai, d / esc, y / esc, som(d, y), sm));
      }
      linhas.push(linha);
    }
    for (let r = 0; r < ANEIS; r++) for (let k = 0; k < VOLTA - 1; k++) { const p = linhas[r][k], q = linhas[r][k + 1], s = linhas[r + 1][k + 1], u = linhas[r + 1][k]; if (dir < 0) B.quad(p, q, s, u); else B.quad(p, u, s, q); }
    for (const l of [-1, 1]) {
      const alto = morro(l * w), dj = l * beira(j, l), yj = est.alturaVista(j, 0, dj) - est.py[i], [x0, z0] = ponto(est, i, l * w), [x1, z1] = ponto(est, j, dj), N = 5; let ant = null;
      for (let k = 0; k <= N; k++) { const f = k / N, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = alto + (yj + 0.05 - alto) * f, p = B.v(x, est.py[i] - 0.35, z, (l * w + 2 * f) / esc, 0, som(f, 0), sm), q = B.v(x, est.py[i] + y, z, (l * w + 2 * f) / esc, y / esc, som(f, y), sm); if (ant) { if (dir * l > 0) B.quad(ant[0], ant[1], q, p); else B.quad(ant[0], p, q, ant[1]); } ant = [p, q]; }
    }
    malhas.push(B.malha(im.matPedraMuro, 'boca', 1800));
  }
  // na boca de baixo, o pilar de blocos claros que escora a rocha, inclinado para a estrada, e ao lado dele a janela que dá para o vale
  {
    const l = est.invertido ? -1 : 1, dir = est.invertido ? 1 : -1, j = (est.invertido ? i1 : i0) + dir * PASSO, sm = Math.min(0.5, im._tapado(est, j, l * 5)), P = new Pedra(), J = new Pedra();
    const C = (d, y, s) => { const [x, z] = ponto(est, j, l * d); return [x + est.tx[j] * dir * s, est.py[j] + y, z + est.tz[j] * dir * s]; }, N = 12, D = 6.75, arco = (k, e) => { const a = Math.PI * (1 - k / N), c = Math.cos(a), q = Math.max(0, Math.sin(a)) ** 0.7; return [D + Math.sign(c) * Math.abs(c) ** 0.7 * (1.25 + e) + 0.1 * ruido2(k * 1.7, e * 3, 197), q * (3.1 + e) + 0.12 * ruido2(k * 1.3, e * 5, 198) - 0.1]; };
    caixote(P, (x, y, z) => C(4.5 + l * -dir * x - 0.17 * y, y, z + 0.5), -0.72, 0.72, -0.4, 5.3, -0.45, 0.45, [0, 0.06, 0.48, 0.96], [2.35, 2.32, 2.2], () => sm);
    const meio = J.v(...C(D, 1.2, 0.05), 0, 0, 0.03, 1), aneis = [[0, 0.06, 0.03], [0, 0.07, 0.5], [0.22, 0.34, 1], [0.7, 0.02, 1]].map(([e, s, c]) => Array.from({ length: N + 1 }, (_, k) => { const [d, y] = arco(k, e); return J.v(...C(d, y, s), d / esc, y / esc, ocre(c * (0.96 + 0.2 * ruido2(d, y, 199)), y + 2), sm); }));
    const vira = dir * l > 0; J.idx.push(meio, ...(vira ? [aneis[0][N], aneis[0][0]] : [aneis[0][0], aneis[0][N]])); for (let k = 0; k < N; k++) { const [a, b] = [aneis[0][k], aneis[0][k + 1]]; J.idx.push(meio, ...(vira ? [a, b] : [b, a])); for (let r = 1; r < 3; r++) { const [p, q, s, u] = [aneis[r][k], aneis[r][k + 1], aneis[r + 1][k + 1], aneis[r + 1][k]]; if (vira) J.quad(p, u, s, q); else J.quad(p, q, s, u); } }
    malhas.push(P.malha(im.matMuro, 'pilar', 500), J.malha(im.matPedraMuro, 'janela', 500));
  }
  return malhas;
}

// ---------- pontes e viaduto ----------

// A face de pedra de um lado, da pista ao chão, com os vãos em arco: por dentro deles a abóbada e o chão até o meio da ponte ou, no viaduto encostado no
// paredão, a rocha do fundo
function arcada(est, im, { lado, a, b, vazado, vaos: todos }, M, R) {
  const W = lado > 0 ? est.muro.d : est.muro.e, FUNDO = 3.4, n = est.n - 2;
  const em = (V, s) => { const i = Math.min(n, Math.floor(s)); return V[i] + (V[i + 1] - V[i]) * (s - i); }, de = (s) => em(W.o, s) + 0.225, chao = (s, d) => est.alturaSD(Math.min(n, Math.floor(s)), s - Math.floor(s), lado * d, false), pista = (s) => em(est.py, s);
  const solo = (s) => Math.min(chao(s, de(s) + 0.5), pista(s) - 1), P = (s, d, y, v, c, sm) => { const p = est.pontoCentral(s, lado * d); return M.v(p.x, y, p.z, s / 3, v / 6, c, sm); };
  const outro = (s) => { const V = lado > 0 ? est.muro.e : est.muro.d; return Math.min(chao(s, -(em(V.o, s) + 0.8)), pista(s) - 1); };
  const vaos = todos.filter(([m, , t]) => solo(m) < pista(m) - t - 0.5);        // (onde o chão chega ao alto do arco não há vão)
  const pontos = []; for (let s = a; s <= b; s++) if (!vaos.some(([m, w]) => Math.abs(s - m) < w + 0.3)) pontos.push([s, null]);
  for (const [m, w, t] of vaos) { const N = w > 3 ? 14 : 8, y0 = pista(m) - t - w; for (const l of [-1, 1]) { pontos.push([m + l * w, 'fora' + l], [m + l * w, 'dentro' + l]); } for (let k = 1; k < N; k++) { const c = -Math.cos(Math.PI * k / N); pontos.push([m + w * c, y0 + w * Math.sqrt(1 - c * c)]); } }
  const ordem = (p) => (typeof p[1] === 'string' ? (p[1] === 'fora-1' || p[1] === 'dentro1' ? 0 : 1) : 0.5); pontos.sort((p, q) => p[0] - q[0] || ordem(p) - ordem(q));
  const sm = (s) => im._tapado(est, Math.min(n, Math.floor(s)), lado * de(s)); let antes = null;
  for (const [s, q] of pontos) {
    const v = vaos.find(([m, w]) => Math.abs(s - m) < w + 1e-3), y0 = v ? pista(v[0]) - v[2] - v[1] : 0, dentro = typeof q === 'number' || (typeof q === 'string' && q.startsWith('dentro')), base = dentro ? Math.max(typeof q === 'number' ? q : y0, solo(s)) : solo(s) - 0.4, topo = pista(s) - 0.35, som = sm(s), tom = 0.95 + 0.1 * ruido2(s / 5, lado, 186);
    const u = P(s, de(s), topo, -0.35, tom, som), d = P(s, de(s) + 0.02 * (topo - base), base, base - pista(s), tom * 0.92, som); if (antes && s > antes.s + 1e-4) { if (lado > 0) M.quad(antes.u, antes.d, d, u); else M.quad(antes.u, u, d, antes.d); } antes = { s, u, d };
  }
  // por dentro de cada vão
  const Q = (s, d, y, u, v, c) => { const p = est.pontoCentral(s, lado * d); return M.v(p.x, y, p.z, u / 3, v / 6, c, 1); };
  for (const [m, w, t] of vaos) {
    const y0 = pista(m) - t - w, N = w > 3 ? 14 : 8, perfil = [[m - w, solo(m - w) - 0.4]]; for (let k = 0; k <= N; k++) { const c = -Math.cos(Math.PI * k / N); perfil.push([m + w * c, Math.max(y0 + w * Math.sqrt(Math.max(0, 1 - c * c)), solo(m + w * c))]); } perfil.push([m + w, solo(m + w) - 0.4]);
    let ant = null, anda = 0; for (const [s, y] of perfil) { const f = de(s), g = vazado ? 0 : f - FUNDO; if (ant) anda += Math.hypot(s - ant.s, y - ant.y); const p = Q(s, f, y, 0, anda, 0.62), q = Q(s, g, y, f - g, anda, vazado ? 0.4 : 0.26); if (ant) { if (lado > 0) M.quad(ant.p, ant.q, q, p); else M.quad(ant.p, p, q, ant.q); } ant = { s, y, p, q }; }
    // o chão debaixo do arco e, no viaduto, a rocha do fundo
    ant = null; for (let k = 0; k <= 4; k++) {
      const s = m - w + 2 * w * k / 4, f = de(s), g = vazado ? 0 : f - FUNDO, yf = solo(s) + 0.05, yg = vazado ? (solo(s) + outro(s)) / 2 : Math.min(yf + 1.8, pista(m) - t - 0.1), pt = (d, y, c) => { const p = est.pontoCentral(s, lado * d); return R.v(p.x, y, p.z, s / 5, y / 5, c, 1); };
      const p = pt(f + 0.4, yf, 0.6), q = pt(g, yg, 0.42), q2 = pt(g, yg, 0.42), z = pt(g, pista(m) - t + 0.3, 0.2); if (ant) { const [A, B, C, D] = ant; if (lado > 0) { R.quad(A, p, q, B); if (!vazado) R.quad(C, q2, z, D); } else { R.quad(A, B, q, p); if (!vazado) R.quad(C, D, z, q2); } } ant = [p, q, q2, z];
    }
  }
}

export function paredes(im, est) {
  if (!est.muro?.tipos) return [];
  const pontes = new Map(), malhas = [];
  for (const A of est.arcos) { const k = Math.floor(A.a / 800); if (!pontes.has(k)) pontes.set(k, [new Pedra(), new Pedra()]); arcada(est, im, A, ...pontes.get(k)); }
  for (const [M, R] of pontes.values()) { if (M.idx.length) malhas.push(M.malha(im.matMuro, 'ponte', 900)); if (R.idx.length) malhas.push(R.malha(im.matPedraMuro, 'ponte', 350)); }
  return [...aoLongo(im, est), ...malhas, ...(est.tunel ? tunel(im, est) : [])];
}
