// O que fica na beira das estradas de verdade: as casas do mapa (Overture), cercas de
// fazenda, placas de divisa por fora das curvas fechadas e o público atrás da fita. Só
// enfeite: nada disso entra na física. Tudo instanciado ou juntado numa malha por região.
import * as THREE from 'three';
import * as TX from './texturas.js';
import { texRede, texCasaMinho, texCasaSueca } from './texturas_lugares.js';
import { ruido2 } from './estagio.js';
import { smoothstep } from './fisica/vetor.js';

const ALC = { casa: 1800, cerca: 260, publico: 260, placa: 420, festa: 420, mureta: 300, carro: 700 };
// Onde o público é de festa: grupos a cada `passo` m, até `maior` pessoas, com bandeiras,
// barracas e gente espalhada no morro; `muretas`: a mureta de pedra velha na beira do barranco;
// `multidao`: [de, até (m do traçado de ida), pessoas, distância da primeira fila e da última à beira, carros parados]
const FESTA = {
  condor: { passo: 130, maior: 34, muretas: true },
  vargasen: { passo: 420, maior: 14, pais: 'se', multidao: [[12690, 12960, 1500, 3.4, 24, 0], [13980, 14200, 260, 3.4, 14, 10], [6180, 6300, 90, 3.4, 11, 4], [3060, 3160, 70, 3.4, 10, 3]] },
  fafe: { passo: 190, maior: 20, pais: 'pt', rede: true, multidao: [[9090, 9350, 1900, 5, 46, 30], [10660, 10900, 1900, 5, 40, 40], [7520, 7670, 360, 5, 26, 14], [7090, 7200, 200, 5, 22, 8], [4440, 4560, 130, 4, 16, 6]] },
};
const SEM_DIVISAS = ['fafe', 'islandia', 'suecia'];     // estradas de terra sem placa de curva

export function sorteio(semente) {
  let s = (Math.abs(Math.floor(semente)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// Curvas que merecem placa e público: trechos seguidos para o mesmo lado, com raio menor que
// 45 m e virando mais de 45 graus. s0 e s1: começo e fim; meio: onde fecha mais; giro em rad.
export function curvasFechadas(est) {
  const lista = [];
  for (let i = Math.floor(est.inicio) + 40; i < est.fim - 40; i++) {
    const sinal = Math.sign(est.kap[i]);
    if (Math.abs(est.kap[i]) < 1 / 45) continue;
    let j = i, giro = 0, meio = i;
    while (j < est.fim - 40 && est.kap[j] * sinal > 1 / 60) {
      giro += Math.abs(est.kap[j]);
      if (Math.abs(est.kap[j]) > Math.abs(est.kap[meio])) meio = j;
      j++;
    }
    if (giro > 0.8) lista.push({ s0: i, s1: j, meio, giro, lado: sinal });
    i = j;
  }
  return lista;
}

// Altura do chão em (x, z): a malha detalhada perto da estrada, a grade do relevo longe dela
export function alturaDoChao(est, x, z, dica) {
  const L = est._localizar(x, z, dica), d = L.d, i = L.i;
  if (Math.abs(d) < Math.min(120, est.folgaLado(i, Math.sign(d) || 1))) return est.alturaSD(i, L.u, d, false);
  const R = est.relevo, fx = (x - R.x0) / R.passo, fz = (z - R.z0) / R.passo, a = Math.floor(fx), b = Math.floor(fz);
  if (a < 0 || b < 0 || a >= R.nx - 1 || b >= R.nz - 1) return null;
  const u = fx - a, v = fz - b, k = b * R.nx + a, h = (q) => R.dm[q] / 10;
  return (h(k) * (1 - u) + h(k + 1) * u) * (1 - v) + (h(k + R.nx) * (1 - u) + h(k + R.nx + 1) * u) * v;
}

// Percorre a beira dos dois lados de `passo` em `passo` m; `poe(lista, d, margem, ...resto)` acrescenta um ponto
// [x, y, z, ...resto] a d m do eixo, se ali couber (nem noutro trecho da estrada, nem numa casa)
export function naBeira(im, est, r, passo, fn) {
  for (let s = 2; s < est.n - 4; s += passo) {
    const i = Math.floor(s), hw = est.larg[i] / 2, k = est.kap[i], ac = est.acost[i];
    for (const lado of [-1, 1]) {
      const limite = Math.min(lado * k > 0 ? im.raioMin[i] * 0.8 : 1e9, est.folgaLado(i, lado) - 2), { enc, W } = est.taludeLado(i, lado);
      const poe = (lista, d, margem, ...resto) => {
        const ss = s + r() * passo;
        if (d > limite) return;
        const y = im._alturaEm(est, ss, lado * d); if (y === null) return;
        const p = est.pontoCentral(ss, lado * d);
        if (est.pertoDeOutroTrecho(p.x, p.z, i, d, margem) || im._pertoDeCasa(est, p.x, p.z, margem)) return;
        lista.push([p.x, y, p.z, ...resto]);
      };
      fn(i, lado, hw + ac, hw + ac + 0.8 + (enc > 0 ? Math.min(W, 3) : 0), poe, enc, W);
    }
  }
}

// Junta caixas e planos com cor por vértice (e textura, se tiver)
export class Malha {
  constructor() { this.pos = []; this.nor = []; this.cor = []; this.uv = []; }
  quad(a, b, c, d, cor, uv = [0, 0, 1, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    const U = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], P = [a, b, c, d];
    for (const k of [0, 1, 2, 0, 2, 3]) { this.pos.push(...P[k]); this.nor.push(...n); this.cor.push(...cor); this.uv.push(...U[k]); }
  }
  caixa(x0, x1, y0, y1, z0, z1, cor) {
    const p = (x, y, z) => [x, y, z];
    this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), cor);
    this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), cor);
    this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), cor);
    this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), cor);
    this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), cor);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [n, a, t] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.cor, 3], ['uv', this.uv, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, t));
    return g;
  }
}

// Cores de parede e telhado de cada lugar (multiplicam a textura clara)
const CASAS = {
  suecia: { par: [[1, 1, 1], [0.9, 0.92, 0.94], [1.08, 1.02, 0.98]], tel: [[1, 1, 1]], neve: 0.3, liso: [0.017, 0.74, 0.482, 0.82] },
  zelandia: { par: [[0.95, 0.94, 0.9], [0.82, 0.84, 0.8], [0.62, 0.68, 0.6], [0.8, 0.72, 0.6]], tel: [[0.42, 0.2, 0.17], [0.28, 0.36, 0.3], [0.5, 0.52, 0.53], [0.3, 0.32, 0.35]] },
  get whaanga() { return this.zelandia; },
  finlandia: { par: [[0.56, 0.2, 0.15], [0.6, 0.24, 0.17], [0.86, 0.76, 0.5], [0.92, 0.91, 0.87]], tel: [[0.3, 0.3, 0.31], [0.42, 0.22, 0.17], [0.24, 0.25, 0.26]] },
  gales: { par: [[0.9, 0.89, 0.85], [0.5, 0.49, 0.47], [0.62, 0.6, 0.56]], tel: [[0.3, 0.32, 0.36], [0.26, 0.28, 0.31]] },
  grecia: { par: [[0.98, 0.96, 0.91], [0.95, 0.88, 0.74], [0.8, 0.74, 0.64]], tel: [[0.72, 0.4, 0.26], [0.66, 0.36, 0.25], [0.76, 0.46, 0.32]] },
  pikes: { par: [[0.56, 0.42, 0.3], [0.64, 0.55, 0.44]], tel: [[0.32, 0.36, 0.33], [0.4, 0.3, 0.25]] },
  fafe: { par: [[1.06, 1.05, 1.02], [1.04, 1.01, 0.94], [0.7, 0.67, 0.62], [1.02, 0.94, 0.78]], tel: [[1, 1, 1], [0.92, 0.88, 0.86], [0.82, 0.8, 0.8]] },
  islandia: { par: [[0.95, 0.95, 0.93], [0.86, 0.84, 0.78], [0.6, 0.62, 0.64]], tel: [[0.55, 0.17, 0.14], [0.24, 0.36, 0.3], [0.3, 0.32, 0.35]] },
};

function casas(im, est, visual, mat) {
  im.chamines = [];                                   // a boca de cada chaminé [x, y, z], para a fumaça do inverno
  const C = CASAS[visual] || CASAS.grecia, r = sorteio(est.semente % 4500 + 77), dica = { i: 0 }, liso = C.liso || [0.004, 0.75, 0.04, 0.95];
  const regioes = new Map();
  for (const [x, z, rumo, comp, larg, alt] of est.casas) {
    dica.i = 0;
    const L = est._localizar(x, z, dica);
    if (Math.abs(L.d) < est.larg[L.i] / 2 + larg / 2 + 1.5 || Object.values(est.marcos).some(([a, b]) => Math.hypot(a - x, b - z) < 18)) { r(); continue; }   // (a Casa do Penedo é desenhada à parte)
    const c = Math.cos(rumo), s = Math.sin(rumo);
    const P = (a, h, b) => [x + a * c - b * s, h, z + a * s + b * c];
    let lo = Infinity, hi = -Infinity;
    for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p = P(a * comp / 2, 0, b * larg / 2), y = alturaDoChao(est, p[0], p[2], { i: dica.i });
      if (y === null) continue;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    if (!(lo < Infinity) || hi - lo > 6) { r(); continue; }
    const galpao = comp * larg > 220, casinha = comp * larg < 30;
    const h = Math.max(casinha ? 2.2 : 2.7, alt ? alt * 0.7 : galpao ? 4.2 : casinha ? 2.3 : 2.9);
    const yb = hi - Math.min(1, (hi - lo) * 0.4), yt = yb + h;                 // meio encaixada na ladeira
    const empena = Math.min(larg * 0.24, galpao ? 2.2 : 3), a = comp / 2, b = larg / 2, bb = 0.35;
    const cp = C.par[Math.floor(r() * C.par.length)], ct = C.tel[Math.floor(r() * C.tel.length)], base = [0.46, 0.44, 0.41];
    const k = Math.floor(x / 800) * 65536 + Math.floor(z / 800);
    if (!regioes.has(k)) regioes.set(k, new Malha());
    const M = regioes.get(k);
    // paredes: a textura se repete a cada ~7 m; galpão e casinha usam só a faixa de tábuas
    const parede = (p0, p1, q0, q1) => {
      const comprim = Math.hypot(p1 - p0, q1 - q0), n = galpao || casinha ? 1 : Math.max(1, Math.round(comprim / 7));
      for (let j = 0; j < n; j++) {
        const f = (t) => [p0 + (p1 - p0) * t, q0 + (q1 - q0) * t], [u0, v0] = f(j / n), [u1, v1] = f((j + 1) / n), [um, vm] = f((j + 0.5) / n);
        // porta só no primeiro pano; nos outros, duas vezes o pedaço da textura que tem a janela
        const uv = galpao || casinha ? C.liso || [0.004, 0.05, 0.04, 0.95] : j === 0 ? [0.002, 0, 0.498, 1] : null, jan = [0.002, 0, 0.2, 1];
        if (uv) M.quad(P(u0, yb, v0), P(u1, yb, v1), P(u1, yt, v1), P(u0, yt, v0), cp, uv);
        else { M.quad(P(u0, yb, v0), P(um, yb, vm), P(um, yt, vm), P(u0, yt, v0), cp, jan); M.quad(P(um, yb, vm), P(u1, yb, v1), P(u1, yt, v1), P(um, yt, vm), cp, jan); }
        if (lo - 0.5 < yb) M.quad(P(u0, lo - 0.5, v0), P(u1, lo - 0.5, v1), P(u1, yb, v1), P(u0, yb, v0), base, [0.004, 0.75, 0.04, 0.95]);
      }
    };
    parede(-a, a, b, b); parede(a, -a, -b, -b); parede(a, a, b, -b); parede(-a, -a, -b, b);
    for (const sx of [1, -1]) M.quad(P(sx * a, yt, sx * b), P(sx * a, yt, -sx * b), P(sx * a, yt + empena, 0), P(sx * a, yt + empena, 0), cp, liso);
    const cai = empena * bb / b, reps = 1;
    for (const sz of [1, -1]) {
      const A = a + bb, B = sz * (b + bb), y0 = yt - cai, y1 = yt + empena, nv = C.neve || 0;       // nv: a camada de neve em cima do telhado
      M.quad(P(-sz * A, y0 + nv, B), P(sz * A, y0 + nv, B), P(sz * A, y1 + nv, 0), P(-sz * A, y1 + nv, 0), ct, [0.502, 0, 0.998, reps]);
      if (nv) {
        const beira = [0.8, 0.85, 0.94], uv = [0.6, 0.4, 0.9, 0.45];
        M.quad(P(-sz * A, y0, B), P(sz * A, y0, B), P(sz * A, y0 + nv, B), P(-sz * A, y0 + nv, B), beira, uv);
        M.quad(P(sz * A, y0, B), P(sz * A, y1, 0), P(sz * A, y1 + nv, 0), P(sz * A, y0 + nv, B), beira, uv); M.quad(P(-sz * A, y1, 0), P(-sz * A, y0, B), P(-sz * A, y0 + nv, B), P(-sz * A, y1 + nv, 0), beira, uv);
      }
      // beiral visto por baixo
      M.quad(P(sz * (a + bb), yt - cai - 0.05, sz * (b + bb)), P(-sz * (a + bb), yt - cai - 0.05, sz * (b + bb)), P(-sz * (a + bb), yt + empena - 0.05, 0), P(sz * (a + bb), yt + empena - 0.05, 0), [0.3, 0.28, 0.26], [0.004, 0.75, 0.04, 0.95]);
    }
    if (!galpao && !casinha && visual !== 'zelandia' && visual !== 'whaanga') {   // chaminé
      const M2 = new Malha(), q = a * 0.45; im.chamines.push(P(q, yt + empena + 0.8, -0.25));
      M2.caixa(q - 0.35, q + 0.35, yt + empena * 0.4, yt + empena + 0.8, -0.6, 0.1, [0.5, 0.4, 0.35]);
      for (let j = 0; j < M2.pos.length; j += 3) {
        M.pos.push(...P(M2.pos[j], M2.pos[j + 1], M2.pos[j + 2]));
        const [nx, ny, nz] = M2.nor.slice(j, j + 3); M.nor.push(nx * c - nz * s, ny, nx * s + nz * c);
      }
      M.cor.push(...M2.cor); for (let j = 0; j < M2.uv.length; j += 2) M.uv.push(0.02, 0.6);
    }
  }
  return [...regioes.values()].map((M) => {
    const g = M.geo(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.userData.alcance = ALC.casa;
    return m;
  });
}

// Cada pano vai de um ponto ao outro no chão: x ao longo do pano, y para cima (o pano
// acompanha a ladeira inclinado, com os mourões em pé)
const _m = new THREE.Matrix4();
export function pano(m, [x0, y0, z0, x1, y1, z1], k) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
  _m.set(dx, 0, -dz / l, x0, y1 - y0, 1, 0, y0, dz, 0, dx / l, z0, 0, 0, 0, 1);
  m.setMatrixAt(k, _m);
}

function geoCerca() {
  const M = new Malha(), mad = [0.5, 0.45, 0.38], topo = [0.62, 0.57, 0.5], fio = [0.42, 0.43, 0.44];
  M.caixa(-0.016, 0.016, -0.35, 1.12, -0.06, 0.06, mad);
  M.caixa(0.49, 0.504, 0.05, 1.05, -0.02, 0.02, topo);
  for (const y of [0.22, 0.42, 0.62, 0.84, 1.04]) {
    M.quad([0, y, 0.062], [1, y, 0.062], [1, y + 0.014, 0.062], [0, y + 0.014, 0.062], fio);
    M.quad([1, y, 0.06], [0, y, 0.06], [0, y + 0.014, 0.06], [1, y + 0.014, 0.06], fio);
  }
  return M.geo();
}

function geoFita() {
  const M = new Malha(), N = 10;
  M.caixa(-0.008, 0.008, -0.3, 1.1, -0.015, 0.015, [0.75, 0.72, 0.66]);
  for (let j = 0; j < N; j++) {
    const c = j % 2 ? [0.92, 0.92, 0.9] : [0.78, 0.1, 0.09], y = (t) => 0.98 - 0.32 * t * (1 - t);   // barriga da fita
    const a = j / N, b = (j + 1) / N;
    M.quad([a, y(a) - 0.075, 0], [b, y(b) - 0.075, 0], [b, y(b), 0], [a, y(a), 0], c);
    M.quad([b, y(b) - 0.075, -0.004], [a, y(a) - 0.075, -0.004], [a, y(a), -0.004], [b, y(b), -0.004], c);
  }
  return M.geo();
}

function geoPlaca() {
  const M = new Malha();
  M.caixa(-0.36, -0.3, -0.4, 0.62, -0.03, 0.03, [0.55, 0.55, 0.55]);
  M.caixa(0.3, 0.36, -0.4, 0.62, -0.03, 0.03, [0.55, 0.55, 0.55]);
  for (let j = 0; j < M.uv.length; j += 2) { M.uv[j] = 0.02; M.uv[j + 1] = 0.98; }
  M.quad([-0.42, 0.55, 0.045], [0.42, 0.55, 0.045], [0.42, 1.39, 0.045], [-0.42, 1.39, 0.045], [1, 1, 1]);
  M.quad([0.42, 0.55, 0.035], [-0.42, 0.55, 0.035], [-0.42, 1.39, 0.035], [0.42, 1.39, 0.035], [0.5, 0.5, 0.5], [0.02, 0.98, 0.03, 0.99]);
  return M.geo();
}

// Bandeiras: as divisas das colunas e das faixas (0 a 1) e a cor de cada quadro [coluna][faixa, de cima para baixo]
const AZUL = [0.36, 0.6, 0.82], BRANCA = [0.93, 0.94, 0.95], cruz = (c, f, fundo, cor) => ({ c, f, cor: (k, q) => (k === 1 || q === 1 ? cor : fundo) });
const BANDEIRAS = {
  ar: [{ c: [0, 0.25, 0.5, 0.75, 1], f: [0, 1 / 3, 2 / 3, 1], cor: (k, q) => (q === 1 ? (k === 1 || k === 2 ? [0.93, 0.86, 0.66] : BRANCA) : AZUL) }],
  pt: [{ c: [0, 0.2, 0.4, 0.6, 0.8, 1], f: [0, 1 / 3, 2 / 3, 1], cor: (k) => (k < 2 ? [0.02, 0.3, 0.13] : [0.72, 0.05, 0.06]) }],
  // França, Itália e Mônaco
  mc: [{ c: [0, 1 / 3, 2 / 3, 1], f: [0, 1], cor: (k) => [[0.01, 0.05, 0.27], [0.9, 0.9, 0.88], [0.72, 0.03, 0.05]][k] }, { c: [0, 1 / 3, 2 / 3, 1], f: [0, 1], cor: (k) => [[0.01, 0.27, 0.08], [0.9, 0.9, 0.88], [0.62, 0.03, 0.05]][k] }, { c: [0, 0.5, 1], f: [0, 0.5, 1], cor: (k, q) => (q ? [0.9, 0.9, 0.88] : [0.66, 0.02, 0.05]) }],
  // Suécia, Noruega (a cruz azul dentro da branca) e Finlândia
  se: [cruz([0, 0.31, 0.43, 0.72, 1], [0, 0.4, 0.6, 1], [0.02, 0.13, 0.36], [0.95, 0.6, 0.02]), cruz([0, 0.31, 0.43, 0.72, 1], [0, 0.4, 0.6, 1], [0.02, 0.13, 0.36], [0.95, 0.6, 0.02]),
    { c: [0, 0.27, 0.32, 0.41, 0.46, 0.73, 1], f: [0, 0.37, 0.43, 0.57, 0.63, 1], cor: (k, q) => (k === 2 || q === 2 ? [0.01, 0.03, 0.16] : (k > 0 && k < 4) || (q > 0 && q < 4) ? [0.9, 0.9, 0.92] : [0.55, 0.01, 0.03]) },
    cruz([0, 0.28, 0.44, 0.72, 1], [0, 0.36, 0.64, 1], [0.92, 0.93, 0.95], [0.01, 0.08, 0.32])],
};

// Bandeira num mastro fino, com o pano já ondulado (dos dois lados)
export function bandeira(M, [x, y, z], giro, alt, pais = 'ar') {
  const c = Math.cos(giro), s = Math.sin(giro), L = 1.5, H = 0.96, V = BANDEIRAS[pais], D = V[Math.floor((giro * 1.9 + 7) % V.length)];
  const P = (a, h, b) => [x + a * c + b * s, y + h, z - a * s + b * c], onda = (t) => 0.16 * Math.sin(t * 5 + x) * t;
  const mastro = [0.6, 0.58, 0.54];
  M.quad(P(-0.02, -0.3, 0), P(0.02, -0.3, 0), P(0.02, alt, 0), P(-0.02, alt, 0), mastro);
  M.quad(P(0.02, -0.3, 0), P(-0.02, -0.3, 0), P(-0.02, alt, 0), P(0.02, alt, 0), mastro);
  for (let f = 0; f < D.f.length - 1; f++) for (let k = 0; k < D.c.length - 1; k++) {
    const cor = D.cor(k, f), a = D.c[k], b = D.c[k + 1], h1 = alt - D.f[f] * H, h0 = alt - D.f[f + 1] * H, q = (t) => 0.12 * t * t;
    const v = [P(a * L, h0 - q(a), onda(a)), P(b * L, h0 - q(b), onda(b)), P(b * L, h1 - q(b), onda(b)), P(a * L, h1 - q(a), onda(a))];
    M.quad(...v, cor); M.quad(v[1], v[0], v[3], v[2], cor);
  }
  if (pais === 'pt') for (const l of [1, -1]) {              // a esfera armilar, na divisa das duas cores
    const q = (a, h) => P(L * (0.4 + a), alt - H / 2 + h - 0.12 * 0.16, onda(0.4 + a) + l * 0.012), v = [q(-0.1, 0), q(0, -0.17), q(0.1, 0), q(0, 0.17)];
    M.quad(...(l > 0 ? v : [v[1], v[0], v[3], v[2]]), [0.93, 0.74, 0.1]);
  }
}

// Panos de propaganda baixos, dos dois lados: `trechos` [s0, s1, lado, d (m do eixo), desenho ou lista de desenhos]; cada
// pano tem `passo` m e o desenho é uma das `total` linhas da textura
export function faixasDePano(im, est, trechos, total, passo = 4) {
  const M = new Malha(), W = 1 / total;
  for (const [s0, s1, lado, d, qual] of trechos) naLinha(im, est, s0, s1, lado * d, passo).forEach(([x0, y0, z0, x1, y1, z1], k) => {
    const q = typeof qual === 'number' ? qual : qual[k % qual.length], uv = [0, 1 - (q + 1) * W, 1, 1 - q * W], a = [x0, y0 + 0.12, z0], b = [x1, y1 + 0.12, z1], c = [x1, y1 + 0.98, z1], e = [x0, y0 + 0.98, z0], canto = [0.01, uv[1] + 0.01, 0.02, uv[1] + 0.02];
    if (lado > 0) { M.quad(b, a, e, c, [1, 1, 1], uv); M.quad(a, b, c, e, [0.6, 0.6, 0.6], canto); } else { M.quad(a, b, c, e, [1, 1, 1], uv); M.quad(b, a, e, c, [0.6, 0.6, 0.6], canto); }
  });
  return M;
}

// Panos de `passo` m seguindo a estrada, a `d` m do eixo: [x0, y0, z0, x1, y1, z1]
export function naLinha(im, est, s0, s1, d, passo = 4) {
  const L = []; let ant = null;
  for (let s = s0; s <= s1; s += passo) { const y = im._alturaEm(est, s, d), q = est.pontoCentral(s, d), p = y === null ? null : [q.x, y, q.z]; if (p && ant) L.push([...ant, ...p]); ant = p; }
  return L;
}

// Plaquinhas de distância na beira da pista depois de um salto: 5, 10, ... 50 m a partir de `s0`, a `d` m do eixo
export function placasDeMetros(im, est, s0, d, lados = [1]) {
  const placa = new Malha();
  for (const lado of lados) for (let k = 0; k < 10; k++) {
    const s = s0 + 5 * (k + 1), y = im._alturaEm(est, s, lado * d), p = est.pontoCentral(s, lado * d), q = est.pontoCentral(s - 10, 0); if (y === null) continue;
    const a = Math.atan2(q.x - p.x, q.z - p.z), dx = Math.cos(a) * 0.2, dz = -Math.sin(a) * 0.2, y0 = y + 0.45, y1 = y + 0.85;
    placa.quad([p.x - dx, y0, p.z - dz], [p.x + dx, y0, p.z + dz], [p.x + dx, y1, p.z + dz], [p.x - dx, y1, p.z - dz], [1, 1, 1], [k / 10, 0, (k + 1) / 10, 1]);
    placa.quad([p.x - dx * 0.12, y - 0.1, p.z - dz * 0.12], [p.x + dx * 0.12, y - 0.1, p.z + dz * 0.12], [p.x + dx * 0.12, y0, p.z + dz * 0.12], [p.x - dx * 0.12, y0, p.z - dz * 0.12], [0.6, 0.55, 0.45], [0.01, 0.2, 0.02, 0.3]);
  }
  return placa;
}

// Carro parado do público: um hatch de linhas simples, com a cor na instância; visto de 30 m para cima
export function geoCarro() {
  const M = new Malha(), lata = [1, 1, 1], vidro = [0.07, 0.08, 0.1], preto = [0.035, 0.035, 0.04], plastico = [0.2, 0.2, 0.21];
  const Q = (a, b, c, d, cor) => { M.quad(a, b, c, d, cor); };
  // perfil: [x (frente positiva), altura, meia largura]
  const baixo = [[-2, 0.3, 0.8], [2, 0.3, 0.8]], cinta = [[-2.02, 0.86, 0.84], [2.04, 0.68, 0.8]], capo = [0.98, 0.93, 0.8], para = [0.3, 1.4, 0.6], teto = [-1.3, 1.42, 0.6], vigia = [-1.88, 0.95, 0.78];
  for (const l of [1, -1]) {
    const p = ([x, y, z]) => [x, y, l * z], lado = (a, b, c, d, cor) => (l > 0 ? Q(p(a), p(b), p(c), p(d), cor) : Q(p(b), p(a), p(d), p(c), cor));
    lado(baixo[0], baixo[1], [2.02, 0.44, 0.8], [-2, 0.46, 0.812], plastico); lado([-2, 0.46, 0.812], [2.02, 0.44, 0.8], cinta[1], cinta[0], lata); lado(cinta[0], cinta[1], capo, vigia, lata);
    lado(vigia, capo, para, teto, vidro);
    lado([-0.52, 0.93, 0.805], [-0.4, 0.93, 0.805], [-0.44, 1.4, 0.615], [-0.52, 1.4, 0.615], lata);        // coluna do meio
    for (const cx of [-1.27, 1.3]) for (let k = 0; k < 4; k++) { const w = (q) => [cx + 0.31 * Math.cos(q * Math.PI / 4), 0.31 + 0.31 * Math.sin(q * Math.PI / 4), 0.83]; lado(w(2 * k), w(2 * k + 1), w(2 * k + 2), [cx, 0.31, 0.83], preto); }
  }
  const T = (a, b, cor) => Q([a[0], a[1], -a[2]], [b[0], b[1], -b[2]], [b[0], b[1], b[2]], [a[0], a[1], a[2]], cor);
  T(cinta[1], capo, lata); T(capo, para, vidro); T(para, teto, lata); T(teto, vigia, vidro); T(vigia, cinta[0], lata); T(baixo[1], [2.03, 0.48, 0.8], plastico); T([2.03, 0.48, 0.8], cinta[1], [0.85, 0.85, 0.85]); T(cinta[0], [-2.01, 0.6, 0.82], [0.85, 0.85, 0.85]); T([-2.01, 0.6, 0.82], baixo[0], plastico);
  for (const z of [0.42, -0.74]) { Q([2.045, 0.5, z + 0.32], [2.045, 0.5, z], [2.055, 0.65, z], [2.055, 0.65, z + 0.32], [0.9, 0.9, 0.85]); Q([-2.035, 0.64, z], [-2.035, 0.64, z + 0.32], [-2.035, 0.8, z + 0.32], [-2.035, 0.8, z], [0.4, 0.03, 0.03]); }
  return M.geo();
}

// Rede plástica verde das zonas de público, num pano de 3 m entre duas estacas de madeira
function geoRede() {
  const M = new Malha(), N = 3, h = (t) => 1.02 - 0.36 * t * (1 - t);           // o pano cede entre as estacas
  for (let k = 0; k < N; k++) { const a = k / N, b = (k + 1) / N; M.quad([a, 0.03, 0], [b, 0.03, 0], [b, h(b), 0], [a, h(a), 0], [1, 1, 1], [3 * a, 0, 3 * b, 1]); }
  return M.geo();
}

// Barraca de camping: cúpula de 6 gomos, com a porta escura
function geoBarraca() {
  const M = new Malha(), N = 6, R = [[1.15, 0], [0.98, 0.62], [0.55, 1.05], [0, 1.2]];
  for (let k = 0; k < N; k++) for (let j = 0; j < 3; j++) {
    const p = (q, [r, h]) => { const a = q / N * 2 * Math.PI; return [r * Math.cos(a), h - (h ? 0 : 0.35), r * Math.sin(a)]; };
    const cor = k === 0 && j < 2 ? [0.22, 0.22, 0.24] : k % 2 ? [1, 1, 1] : [0.86, 0.86, 0.86];
    M.quad(p(k + 1, R[j]), p(k, R[j]), p(k, R[j + 1]), p(k + 1, R[j + 1]), cor);
  }
  return M.geo();
}

// Mureta de pedra seca, um pano de 4 m: topo irregular e falhas (`alto`: vezes a altura de 0,5 m)
export function geoMureta(r, alto = 1) {
  const M = new Malha(), N = 8, e = 0.06;           // a espessura vai em m; o comprimento é esticado pelo pano
  const H = Array.from({ length: N + 1 }, (_, k) => alto * (k === 0 || k === N ? 0.5 : 0.42 + 0.16 * r())), L = 0.17 * Math.sqrt(alto), c1 = [1.15, 1.13, 1.1], c2 = [1, 0.98, 0.95];
  for (let k = 0; k < N; k++) {
    const a = k / N, b = (k + 1) / N, u0 = a, u1 = b;
    M.quad([a, -0.4, L + e], [b, -0.4, L + e], [b, H[k + 1], L], [a, H[k], L], c1, [u0, 0, u1, 1]);
    M.quad([b, -0.4, -L - e], [a, -0.4, -L - e], [a, H[k], -L], [b, H[k + 1], -L], c1, [u1, 0, u0, 1]);
    M.quad([a, H[k], L], [b, H[k + 1], L], [b, H[k + 1], -L], [a, H[k], -L], c2, [u0, 0.68, u1, 0.95]);
  }
  return M.geo();
}

// Pontes pênseis do caminho velho (1918), como nas fotos: quatro torres de pedra lavrada em
// obelisco, cabo de aço grosso que desce até a altura do guarda-corpo no meio do vão e segue
// para a âncora atrás da torre, pendurais de ferro chato que também são os montantes do
// guarda-corpo em X, vigas de ferro com treliça por baixo, encontros de pedra, piso de
// pranchas com terra e guias de madeira. O lugar e o vão são os do mapa e da foto aérea.
const TINTAS = [[0.8, 0.78, 0.72], [0.47, 0.33, 0.24], [0.8, 0.78, 0.72], [0.6, 0.25, 0.14]];   // branca descascada, ferro cru, branca, zarcão
const ALT_TORRE = 3.3, ALT_GUARDA = 1.08;
function ponte(im, est, [a, b], qual, M) {
  const ferro = new Malha(), pedra = new Malha(), piso = new Malha(), mato = new Malha();
  const r = sorteio(a * 7 + 1), tinta = TINTAS[qual % TINTAS.length], oxido = [0.36, 0.2, 0.12], aco = [0.3, 0.28, 0.26], madeira = [0.44, 0.38, 0.31];
  const pintado = () => { const c = r() < 0.4 ? oxido : tinta, v = 0.85 + r() * 0.3; return c.map((x) => x * v); };
  const P = (s, d, h) => { const p = est.pontoCentral(s, d), q = est.pontoCentral(s, 0); return [p.x, q.y + h, p.z]; };
  const chao = (s, d) => { const p = est.pontoCentral(s, d), y = im._alturaEm(est, s, d); return y === null ? null : [p.x, y, p.z]; };
  // barra de seção quadrada entre dois pontos
  const barra = (p, q, e, cor, M_ = ferro) => {
    const v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...v), u = Math.abs(v[1]) > 0.9 * l ? [1, 0, 0] : [0, 1, 0];
    let x = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]]; const lx = Math.hypot(...x); x = x.map((c) => c / lx * e);
    const y = [v[1] * x[2] - v[2] * x[1], v[2] * x[0] - v[0] * x[2], v[0] * x[1] - v[1] * x[0]].map((c) => c / l);
    const c = [[x, y], [y, x.map((t) => -t)], [x.map((t) => -t), y.map((t) => -t)], [y.map((t) => -t), x]];
    for (const [g, h] of c) M_.quad(...[[p, g], [q, g], [q, h], [p, h]].map(([o, w]) => [o[0] + w[0], o[1] + w[1], o[2] + w[2]]), cor);
  };
  const dupla = (m, v, cor, uv) => { m.quad(...v, cor, uv); m.quad(v[1], v[0], v[3], v[2], cor, uv); };
  const meia = est.larg[Math.round((a + b) / 2)] / 2, vao = b - a, n = Math.max(6, Math.round(vao / 1.7));
  const G = meia + 0.14, T = G + 0.72;                      // linha do guarda-corpo e eixo das torres
  const cabo = (t) => ALT_GUARDA + 0.06 + (ALT_TORRE + 0.1 - ALT_GUARDA) * (2 * t - 1) ** 2;
  const fora = (t) => 0.72 * Math.max(0, 1 - Math.min(t, 1 - t) * vao / 2.2) ** 2;   // o cabo abre para o topo da torre
  for (const lado of [1, -1]) {
    let ant = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n, s = a + vao * t, alto = P(s, lado * (G + fora(t)), cabo(t)), pe = P(s, lado * G, -0.12), topo = P(s, lado * G, ALT_GUARDA), baixo = P(s, lado * G, 0.2);
      // pendural e montante: uma barra chata só, do piso ao cabo
      if (k && k < n) barra(pe, cabo(t) > ALT_GUARDA + 0.12 ? P(s, lado * G, cabo(t)) : topo, 0.032, pintado());
      else barra(pe, topo, 0.032, pintado());
      if (ant) {
        barra(ant.alto, alto, 0.036, aco);
        barra(ant.topo, topo, 0.026, pintado()); barra(ant.baixo, baixo, 0.022, pintado());
        const c = pintado(); barra(ant.baixo, topo, 0.014, c); barra(ant.topo, baixo, 0.014, c);
        // viga de ferro na beira do piso e a treliça por baixo
        const f = (r() < 0.3 ? tinta : [0.52, 0.27, 0.13]).map((x) => x * (0.8 + r() * 0.3));
        dupla(ferro, [P(ant.s, lado * (G - 0.05), -0.52), P(s, lado * (G - 0.05), -0.52), P(s, lado * (G - 0.05), -0.04), P(ant.s, lado * (G - 0.05), -0.04)], f);
        const h0 = -0.52 - 0.75 * Math.sin(Math.PI * (k - 1) / n), h1 = -0.52 - 0.75 * Math.sin(Math.PI * k / n), g = lado * (G - 0.05);
        barra(P(ant.s, g, h0), P(s, g, h1), 0.03, oxido);
        barra(P(ant.s, g, k % 2 ? -0.52 : h0), P(s, g, k % 2 ? h1 : -0.52), 0.02, oxido);
        // guia de madeira por dentro do guarda-corpo
        const g0 = lado * (meia - 0.2), g1 = lado * (meia + 0.02);
        piso.quad(...(lado > 0 ? [P(ant.s, g0, 0.2), P(ant.s, g1, 0.2), P(s, g1, 0.2), P(s, g0, 0.2)] : [P(ant.s, g1, 0.2), P(ant.s, g0, 0.2), P(s, g0, 0.2), P(s, g1, 0.2)]), [0.75, 0.7, 0.62], [0.03, ant.s / 3, 0.09, s / 3]);
        dupla(piso, [P(ant.s, g0, 0), P(s, g0, 0), P(s, g0, 0.2), P(ant.s, g0, 0.2)], [0.55, 0.5, 0.44], [0.03, ant.s / 3, 0.09, s / 3]);
      }
      ant = { alto, topo, baixo, s };
    }
    for (const [s, sentido] of [[a, -1], [b, 1]]) {
      // estai até a âncora, atrás da torre
      const anc = chao(s + sentido * 5.2, lado * (T + 0.25)) || P(s + sentido * 5.2, lado * (T + 0.25), -0.3);
      barra(P(s, lado * T, ALT_TORRE + 0.1), [anc[0], anc[1] + 0.1, anc[2]], 0.036, aco);
      const bl = (d0, d1, h0, h1, s0, s1, cor, m) => {
        const c = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(([x, d]) => (h) => P(x, lado * d, h));
        for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; dupla(m, [c[k](h0), c[q](h0), c[q](h1), c[k](h1)], cor, [k * 0.31, h0 / 2, k * 0.31 + Math.max(Math.abs(d1 - d0), Math.abs(s1 - s0)) / 2, h1 / 2]); }
        dupla(m, [c[0](h1), c[1](h1), c[2](h1), c[3](h1)], cor, [0.02, 0.02, 0.1, 0.1]);
      };
      // torre: obelisco de pedra lavrada, mais largo embaixo, com a sela de ferro em cima
      const c = (h, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => P(s + x * w, lado * (T + z * w), h));
      const y0 = P(s, 0, 0)[1], cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => chao(s + x * 0.86, lado * (T + z * 0.86)));
      // o pé da torre desce até o chão mais baixo em volta dela, e não mais que isso
      const fundo = -Math.min(6, Math.max(1.2, ...cantos.map((q) => (q ? y0 - q[1] + 0.7 : 1.2))));
      const A = c(-0.6, 0.82), B = c(ALT_TORRE, 0.27), Z = c(fundo, 0.86), tom = [0.95 + r() * 0.1, 0.93 + r() * 0.08, 0.88 + r() * 0.08];
      for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; dupla(pedra, [A[k], A[q], B[q], B[k]], tom, [k * 0.37, 0, k * 0.37 + 0.82, 1.95]); dupla(pedra, [Z[k], Z[q], A[q], A[k]], tom.map((x) => x * 0.85), [k * 0.37, 0.3, k * 0.37 + 0.82, 5]); }
      dupla(pedra, B, tom, [0.02, 0.02, 0.1, 0.1]);
      bl(T - 0.2, T + 0.2, ALT_TORRE, ALT_TORRE + 0.13, s - 0.22, s + 0.22, oxido, ferro);
    }
  }
  // encontros: o muro de pedra debaixo de cada ponta, de torre a torre, virado para o arroio
  for (const [s, sentido] of [[a, 1], [b, -1]]) {
    const x = s + sentido * 0.55, L = T - 0.3;
    dupla(pedra, [P(x, -L, -4.2), P(x, L, -4.2), P(x, L, -0.45), P(x, -L, -0.45)], [0.86, 0.84, 0.8], [0, 0, L, 1.9]);
  }
  // o piso acompanha a malha da pista, um dedo acima dela
  const h = (s, d) => { const p = est.pontoCentral(s, d); return [p.x, im._alturaEm(est, s, Math.max(0.02 - meia, Math.min(meia - 0.02, d))) + 0.03, p.z]; };
  for (let s = Math.ceil(a / 2) * 2; s + 2 <= b; s += 2) {
    const N = 4, L = meia + 0.1;
    for (let k = 0; k < N; k++) {
      const u0 = k / N, u1 = (k + 1) / N, d0 = (u0 * 2 - 1) * L, d1 = (u1 * 2 - 1) * L;
      piso.quad(h(s, d0), h(s, d1), h(s + 2, d1), h(s + 2, d0), [1, 1, 1], [0.12 + 0.86 * u0, s / 3.5, 0.12 + 0.86 * u1, (s + 2) / 3.5]);
    }
  }
  for (let k = 1; k < piso.nor.length; k += 3) { piso.nor[k - 1] = 0; piso.nor[k] = 1; piso.nor[k + 1] = 0; }
  // capim-dos-pampas (cortadeira) nas pontas, onde há água
  for (let k = 0; k < 15; k++) {
    const ponta = r() < 0.5, s = ponta ? a - 0.5 - r() * 11 : b + 0.5 + r() * 11, lado = r() < 0.5 ? 1 : -1, d = lado * (meia + 1.6 + r() * r() * 9), p = chao(s, d);
    if (!p || (est.penas && est.penas.altura(p[0], p[2]) > 0) || est.pertoDeOutroTrecho(p[0], p[2], Math.floor(s), Math.abs(d), 2)) continue;
    const alt = 1.5 + r() * 1.3, w = alt * 0.42, g = r() * 3.14, v = 0.85 + r() * 0.25;
    for (const q of [g, g + 1.571]) {
      const x = Math.cos(q) * w, z = Math.sin(q) * w;
      dupla(mato, [[p[0] - x, p[1] - 0.1, p[2] - z], [p[0] + x, p[1] - 0.1, p[2] + z], [p[0] + x, p[1] + alt, p[2] + z], [p[0] - x, p[1] + alt, p[2] - z]], [v, v, v]);
    }
  }
  for (let k = 0; k < mato.nor.length; k += 3) { mato.nor[k] = 0; mato.nor[k + 1] = 1; mato.nor[k + 2] = 0; }
  return [[ferro, M.liso, 420], [pedra, M.cantaria, 900], [piso, M.tabuas, 420], [mato, M.cortadeira, 420]].filter(([m]) => m.pos.length).map(([m, mat, alcance]) => {
    const g = m.geo(); g.computeBoundingSphere();
    const malha = new THREE.Mesh(g, mat); malha.userData.alcance = alcance; return malha;
  });
}

/** Malhas da beira de uma estrada de verdade. `im`: a Imagem (instâncias em pedaços). */
export function montarBeira(im, est, visual) {
  const T = (im.texBeira ||= { casa: TX.texCasa(), publico: TX.texPublico(), divisa: TX.texDivisa(), mureta: TX.texMureta(), tabuas: TX.texTabuas(), cantaria: TX.texCantaria(), cortadeira: TX.texCortadeira() });
  const M = (im.matBeira ||= {
    casa: new THREE.MeshLambertMaterial({ map: T.casa, vertexColors: true }),
    liso: new THREE.MeshLambertMaterial({ vertexColors: true }),
    mureta: new THREE.MeshLambertMaterial({ map: T.mureta, vertexColors: true }),
    cantaria: new THREE.MeshLambertMaterial({ map: T.cantaria, vertexColors: true }),
    cortadeira: new THREE.MeshLambertMaterial({ map: T.cortadeira, vertexColors: true, alphaTest: 0.45 }),
    tabuas: new THREE.MeshLambertMaterial({ map: T.tabuas, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    placa: new THREE.MeshLambertMaterial({ map: T.divisa, vertexColors: true }),
    publico: new THREE.MeshBasicMaterial({ map: T.publico, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xe6e0d6 }),   // sem luz: igual dos dois lados, e mais leve
  });
  const festa = FESTA[est.id];
  if (festa?.pais === 'pt') {
    M.publicoPt ||= new THREE.MeshBasicMaterial({ map: TX.texPublico(64, 160, 'pt'), alphaTest: 0.5, side: THREE.DoubleSide, color: 0xe6e0d6 });
    M.rede ||= new THREE.MeshLambertMaterial({ map: texRede(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
  }
  // no inverno a figura do público, que não recebe luz, vem com a da sombra da mata
  if (festa?.pais === 'se') M.publicoSe ||= new THREE.MeshBasicMaterial({ map: TX.texPublico(64, 160, 'se'), alphaTest: 0.5, side: THREE.DoubleSide, color: 0xc4cad6 });
  const matPublico = festa?.pais === 'pt' ? M.publicoPt : festa?.pais === 'se' ? M.publicoSe : M.publico;
  if (visual === 'fafe') M.casaMinho ||= new THREE.MeshLambertMaterial({ map: texCasaMinho(), vertexColors: true });
  if (visual === 'suecia') M.casaSueca ||= new THREE.MeshLambertMaterial({ map: texCasaSueca(), vertexColors: true });
  const malhas = casas(im, est, visual, visual === 'fafe' ? M.casaMinho : visual === 'suecia' ? M.casaSueca : M.casa);
  if (im.lugar?.semBeira) return malhas;              // o lugar desenha tudo o que fica na beira
  est.pontes.forEach((p, k) => malhas.push(...ponte(im, est, p, k, M)));
  const juntoDaPonte = (s, folga) => est.pontes.some(([a, b]) => s > a - folga && s < b + folga);
  const r = sorteio(est.semente * 17 + 3);
  const ponto = (s, d) => {
    if (juntoDaPonte(s, 3)) return null;            // no vão da ponte não fica nada em pé
    const y = im._alturaEm(est, s, d);
    if (y === null) return null;
    const p = est.pontoCentral(s, d);
    return [p.x, y, p.z];
  };
  const naPena = (p) => (p && est.penas ? est.penas.altura(p[0], p[2]) : 0);
  const emCima = (p) => { const h = naPena(p); if (h > 0) p[1] += h; return p; };   // o público sobe na pedra
  const curvas = curvasFechadas(est);

  // placas de divisa por fora da curva, viradas para quem chega
  const placas = [];
  if (!SEM_DIVISAS.includes(visual)) for (const c of curvas) {
    if (c.giro < 1.1) continue;
    const fora = -c.lado, n = c.giro > 1.9 ? 4 : 3, passo = Math.min(9, (c.s1 - c.s0) / n);
    for (let j = 0; j < n; j++) {
      const s = c.meio + (j - (n - 1) / 2) * passo, i = Math.floor(s), d = est.larg[i] / 2 + est.acost[i] + 0.9;
      if (d > est.folgaLado(i, fora) - 0.8) continue;
      const p = ponto(s, fora * d);
      if (!p || naPena(p) || est.pertoDeOutroTrecho(p[0], p[2], i, d, 1)) continue;
      const q = est.pontoCentral(s - 14, 0);
      placas.push([...p, Math.atan2(q.x - p[0], q.z - p[2]), c.lado]);
    }
  }
  const o = new THREE.Object3D();
  if (placas.length) malhas.push(...['1', '-1'].flatMap((l) => {
    const lista = placas.filter((p) => p[4] === +l);
    if (!lista.length) return [];
    const g = geoPlaca();
    if (+l < 0) { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k)); }
    return im._instancias(g, M.placa, lista, ALC.placa, (m, [x, y, z, giro], k) => {
      o.position.set(x, y, z); o.rotation.set(0, giro, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
    });
  }));

  // público: atrás da fita, no lado mais alto da curva; grupos também na largada e na chegada
  const gente = [], fitas = [], redes = [], carros = [], ocupado = [], mastros = [], barracas = [];
  const pessoa = () => (festa || r() < 0.2 ? Math.floor(r() * TX.PESSOAS) : Math.floor(r() * 8));
  const grupo = (s0, lado, n) => {
    const i0 = Math.floor(s0);
    const { enc, W } = est.taludeLado(i0, lado);
    const d0 = est.larg[i0] / 2 + est.acost[i0] + (enc > 0 ? Math.min(W, 6) : 0) + 4.5;
    const comp = 6 + n * 0.9;
    if (est.folgaLado(i0, lado) < d0 + 5) return false;
    const P = [];
    for (let s = s0 - comp / 2; s <= s0 + comp / 2 + 0.1; s += 3) {
      const p = ponto(s, lado * d0);
      if (!p || est.pertoDeOutroTrecho(p[0], p[2], i0, d0, 3)) return false;
      P.push(p);
    }
    for (let k = 1; k < P.length; k++) if (Math.abs(P[k][1] - P[k - 1][1]) > 1.2) return false;   // ladeira demais
    const divisa = festa?.rede && r() < 0.6 ? redes : fitas;
    for (let k = 1; k < P.length; k++) if (!naPena(P[k - 1]) && !naPena(P[k])) divisa.push([...P[k - 1], ...P[k]]);
    for (let k = 0; k < n; k++) {
      const s = s0 + (r() - 0.5) * (comp - 1.5), fundo = 0.6 + r() * r() * 3.2, p = emCima(ponto(s, lado * (d0 + fundo)));
      if (!p) continue;
      const q = est.pontoCentral(s - 5 + r() * 6, 0);
      gente.push([p[0], p[1], p[2], Math.atan2(q.x - p[0], q.z - p[2]), 1.62 + r() * 0.24, pessoa()]);
    }
    if (festa) {
      const b = emCima(ponto(s0 + (r() - 0.5) * comp, lado * (d0 + 2 + r() * 3)));
      if (b) mastros.push([b, r() * 6.28, 2.6 + r() * 1.4]);
      // barracas mais atrás, onde o chão é quase plano, e gente espalhada morro acima
      if (festa.pais !== 'se') for (let k = 0; k < 3; k++) {
        const s = s0 + (r() - 0.5) * (comp + 14), d = lado * (d0 + 8 + r() * 16), p = ponto(s, d), q = ponto(s, d + lado * 1.2), w = ponto(s + 1.5, d);
        if (!p || !q || !w || naPena(p) || naPena(q) || naPena(w) || Math.abs(d) > est.folgaLado(i0, lado) - 4 || est.pertoDeOutroTrecho(p[0], p[2], i0, d, 4)) continue;
        if (Math.max(Math.abs(p[1] - q[1]), Math.abs(p[1] - w[1])) < 0.3) barracas.push([p[0], Math.min(p[1], q[1], w[1]) + 0.05, p[2], r() * 6.28, Math.floor(r() * 5)]);
      }
      for (let k = 0; k < n * 0.7; k++) {
        const s = s0 + (r() - 0.5) * (comp + 40), d = lado * (d0 + 4 + r() * 22), p = emCima(ponto(s, d));
        if (!p || Math.abs(d) > est.folgaLado(i0, lado) - 2 || est.pertoDeOutroTrecho(p[0], p[2], i0, d, 3)) continue;
        const q = est.pontoCentral(s, 0);
        gente.push([p[0], p[1], p[2], Math.atan2(q.x - p[0], q.z - p[2]), 1.6 + r() * 0.24, pessoa()]);
      }
    }
    ocupado.push([s0 - comp / 2 - 4, s0 + comp / 2 + 4, lado]);
    return true;
  };
  // a multidão espalhada pelo morro, dos dois lados, mais cerrada na frente, atrás da rede; e os carros mais atrás
  for (const [a, b, n, d0, d1, vagas] of festa?.multidao || []) {
    const s0 = est.invertido ? est.n - 1 - b : a, s1 = est.invertido ? est.n - 1 - a : b, livre = (p, i, d, folga) => p && Math.abs(d) < est.folgaLado(i, Math.sign(d)) - 1 && !est.pertoDeOutroTrecho(p[0], p[2], i, d, folga) && !im._pertoDeCasa(est, p[0], p[2], 1);
    const beira = (i) => est.larg[i] / 2 + est.acost[i];
    for (let k = 0, postos = 0; k < n * 4 && postos < n; k++) {
      const s = s0 + (s1 - s0) * (0.5 + (r() + r() - 1) * 0.5), i = Math.floor(s), lado = r() < 0.5 ? 1 : -1, d = lado * (beira(i) + d0 + (d1 - d0) * Math.pow(r(), 2));
      if (ruido2(s / 9, d / 7, 77) < -0.05) continue;
      const p = emCima(ponto(s, d)), q = ponto(s, d + lado); if (!livre(p, i, d, 4) || !q || Math.abs(q[1] - p[1]) > 0.95) continue;
      const c = est.pontoCentral(s + (r() - 0.5) * 24, 0);
      gente.push([...p, Math.atan2(c.x - p[0], c.z - p[2]), 1.58 + r() * 0.26, pessoa()]); postos++;
      if (r() < 0.028) mastros.push([p, r() * 6.28, 2.6 + r() * 1.6]);
    }
    for (const lado of [1, -1]) {
      let ant = null;
      for (let s = s0; s <= s1; s += 3) { const i = Math.floor(s), d = lado * (beira(i) + d0 - 1), p = ponto(s, d), ok = livre(p, i, d, 3); if (ok && ant && Math.abs(p[1] - ant[1]) < 1.4) (festa.rede ? redes : fitas).push([...ant, ...p]); ant = ok ? p : null; }
    }
    for (let k = 0, postos = 0; k < 80 && postos < vagas; k++) {      // filas de carros lado a lado
      const s = s0 + (s1 - s0) * (r() * 1.6 - 0.3), i = Math.floor(s), lado = r() < 0.5 ? 1 : -1, d = lado * (beira(i) + d1 + 4 + r() * 42), giro = Math.atan2(est.tx[i], est.tz[i]) + (r() - 0.5) * 0.5;
      for (let j = 0, fila = 3 + Math.floor(r() * 5); j < fila; j++) {
        const p = ponto(s + j * 2.7, d); if (!livre(p, i, d, 8)) break;
        const e = 1.6, h = (x, z) => alturaDoChao(est, p[0] + x, p[2] + z, { i }), hx = (h(e, 0) - h(-e, 0)) / (2 * e), hz = (h(0, e) - h(0, -e)) / (2 * e);
        if (!(Math.hypot(hx, hz) < 0.22)) break;
        carros.push([p[0], p[1], p[2], giro + (r() - 0.5) * 0.12 + (r() < 0.4 ? Math.PI : 0), hx, hz, r()]); postos++;
      }
    }
    ocupado.push([s0 - 8, s1 + 8, 1], [s0 - 8, s1 + 8, -1]);
  }
  grupo(est.inicio + 16, 1, 9); grupo(est.inicio + 20, -1, 7);
  grupo(est.fim - 14, 1, 8); grupo(est.fim - 18, -1, 9);
  let ultimo = est.inicio;
  for (const c of [...curvas].sort((a, b) => a.s0 - b.s0)) {
    if (c.s0 - ultimo < (festa ? festa.passo : c.giro > 1.9 ? 260 : 600) || (festa?.multidao && ocupado.some(([a, b]) => c.meio > a && c.meio < b))) continue;
    const alto = (l) => ponto(c.meio, l * (est.larg[c.meio] / 2 + 8))?.[1] ?? -1e9;
    const lados = alto(1) > alto(-1) ? [1, -1] : [-1, 1];
    for (const l of lados) if (alto(l) > est.py[c.meio] - 1.5 && grupo(c.meio + (r() - 0.5) * 8, l, 4 + Math.floor(r() * (festa ? festa.maior - 4 : 9)))) { ultimo = c.s1; break; }
  }
  if (fitas.length) malhas.push(...im._instancias(geoFita(), M.liso, fitas, ALC.publico, pano));
  if (redes.length) malhas.push(...im._instancias(geoRede(), M.rede, redes, ALC.publico, pano, 4));
  if (carros.length) {
    const cores = [[0.86, 0.87, 0.88], [0.1, 0.11, 0.12], [0.42, 0.44, 0.47], [0.5, 0.06, 0.05], [0.07, 0.13, 0.3], [0.62, 0.63, 0.62], [0.2, 0.22, 0.2]], c = new THREE.Color(), n = new THREE.Vector3(), f = new THREE.Vector3(), l = new THREE.Vector3();
    malhas.push(...im._instancias(geoCarro(), M.liso, carros, ALC.carro, (m, [x, y, z, giro, hx, hz, q], k) => {
      n.set(-hx, 1, -hz).normalize(); f.set(Math.sin(giro), 0, Math.cos(giro)); f.addScaledVector(n, -f.dot(n)).normalize(); l.crossVectors(f, n);
      o.matrix.makeBasis(f, n, l).scale(l.set(1 + 0.12 * q, 1 + 0.35 * ((q * 7) % 1) ** 2, 1 + 0.05 * q)).setPosition(x, y - 0.03, z); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.setRGB(...cores[Math.floor(((q * 13.7) % 1) * cores.length)]));
    }));
  }
  // na festa há gente também nas retas, onde o morro dá vista: onde ainda não tem ninguém por perto
  if (festa) for (let s = est.inicio + 120; s < est.fim - 90; s += 35) {
    if (ocupado.some(([a, b]) => s > a - 110 && s < b + 110)) continue;
    const i = Math.floor(s), alt = (l) => est._secao(i, l, 22), lados = alt(1) > alt(-1) ? [1, -1] : [-1, 1];
    for (const l of lados) if (alt(l) > -1.5 && grupo(s, l, 3 + Math.floor(r() * 8))) break;
  }
  // tribuna: gente no alto dos paredões perto da estrada, de frente para ela
  if (est.penas) for (let s = est.inicio + 60; s < est.fim - 40; s += 14) for (const lado of [1, -1]) {
    const i = Math.floor(s); let melhor = null;
    for (let d = est.larg[i] / 2 + 4; d < Math.min(30, est.folgaLado(i, lado) - 1); d += 1.5) {
      const p = ponto(s, lado * d), h = naPena(p);
      if (h > 1.7 && (!melhor || p[1] + h - d * 0.12 > melhor.v)) melhor = { v: p[1] + h - d * 0.12, d };
    }
    if (!melhor || ruido2(s / 130, lado * 3, 83) < -0.3) continue;
    // onde a pedra é alta e a curva é perto a arquibancada enche; no resto ficam uns poucos
    const cheia = smoothstep(-0.05, 0.45, ruido2(s / 130, lado * 3, 83)) * (1 - smoothstep(9, 24, melhor.d));
    for (let k = 0, n = 5 + Math.floor(r() * 7 + cheia * (30 + r() * 45)); k < n; k++) {
      const q = ponto(s + (r() - 0.5) * 15, lado * (melhor.d + (r() - 0.45) * (6 + 6 * cheia))), h = naPena(q);
      if (h < 0.8 || Math.abs(est.penas.altura(q[0] + 0.6, q[2]) - h) > 0.75 || Math.abs(est.penas.altura(q[0], q[2] + 0.6) - h) > 0.75 || est.pertoDeOutroTrecho(q[0], q[2], i, melhor.d, 3)) continue;
      const c = est.pontoCentral(s, 0);
      gente.push([q[0], q[1] + h, q[2], Math.atan2(c.x - q[0], c.z - q[2]), 1.6 + r() * 0.24, pessoa()]);
    }
  }
  // cada pessoa é um retângulo com a figura desenhada; todas as de um pedaço numa malha só
  const pedacos = (lista, onde, lado = 250) => {
    const G = new Map();
    for (const it of lista) { const p = onde(it), k = Math.floor(p[0] / lado) * 65536 + Math.floor(p[2] / lado); if (!G.has(k)) G.set(k, []); G.get(k).push(it); }
    return [...G.values()];
  };
  const junta = (grupo, mat, alcance, desenha) => {
    const m = new Malha(); for (const it of grupo) desenha(m, it);
    const g = m.geo(); g.computeBoundingSphere();
    const malha = new THREE.Mesh(g, mat); malha.userData.alcance = alcance; malha.layers.set(1);
    malhas.push(malha);
  };
  for (const G of pedacos(gente, (p) => p)) {
    junta(G, matPublico, festa ? ALC.festa : ALC.publico, (m, [x, y, z, giro, alt, q]) => {
      const a = 0.36 * alt * Math.cos(giro), b = 0.36 * alt * Math.sin(giro), y0 = y - 0.05, y1 = y0 + alt;
      m.quad([x - a, y0, z + b], [x + a, y0, z - b], [x + a, y1, z - b], [x - a, y1, z + b], [1, 1, 1], [q / TX.PESSOAS, 0, (q + 1) / TX.PESSOAS, 1]);
    });
  }
  for (const G of pedacos(mastros, (p) => p[0])) junta(G, M.liso, ALC.festa, (m, [p, giro, alt]) => { bandeira(m, p, giro, alt, festa?.pais); for (let k = 1; k < m.nor.length; k += 3) m.nor[k] = 0.8; });   // pano claro dos dois lados
  if (barracas.length) {
    const cores = [[0.72, 0.3, 0.16], [0.2, 0.36, 0.52], [0.3, 0.42, 0.24], [0.78, 0.62, 0.22], [0.5, 0.52, 0.55]], c = new THREE.Color();
    malhas.push(...im._instancias(geoBarraca(), M.liso, barracas, ALC.festa, (m, [x, y, z, giro, q], k) => {
      o.position.set(x, y, z); o.rotation.set(0, giro, 0); o.scale.set(1.15, 1, 1); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.setRGB(...cores[q]));
    }));
  }

  // mureta de pedra seca na beira do barranco, por fora das curvas
  const muros = [];
  if (festa?.muretas) for (const lado of [1, -1]) {
    let ant = null;
    for (let s = est.inicio - 40; s < est.fim + 40; s += 4) {
      const i = Math.floor(s), d = est.larg[i] / 2 + est.acost[i] + 0.75;
      const cai = est._secao(i, lado, d + 9) - est._secao(i, lado, d) < -2.2 && est.kap[i] * lado < 1 / 300;
      let p = null;
      if (cai && ruido2(s / 90, lado * 5, 71) > -0.35 && d < est.folgaLado(i, lado) - 1 && !ocupado.some(([a, b, l]) => l === lado && s > a && s < b)) p = ponto(s, lado * d);
      if (p && (naPena(p) || est.pertoDeOutroTrecho(p[0], p[2], i, d, 2))) p = null;
      if (p && ant && Math.hypot(p[0] - ant[0], p[2] - ant[2]) < 6 && r() > 0.05) muros.push([...ant, ...p]);
      ant = p;
    }
  }
  if (muros.length) malhas.push(...im._instancias(geoMureta(r), M.mureta, muros, ALC.mureta, pano));

  // cerca de fazenda onde não é mata: segue a estrada, com um pano a cada 4 m
  const fc = est.vegetacao.cercas ?? 0, panos = [];
  if (fc > 0) for (const lado of [1, -1]) {
    let ant = null;
    for (let s = Math.max(6, est.inicio - 60); s < est.n - 6; s += 4) {
      const i = Math.floor(s), { enc, W } = est.taludeLado(i, lado);
      const d = est.larg[i] / 2 + est.acost[i] + 2.6 + (enc > 0 ? Math.min(W, 5) : Math.min(W, 1.5));
      let p = null;
      const tem = ruido2(s / 420, lado * 7, 61) < fc * 1.3 - 0.75;
      if (tem && d < est.folgaLado(i, lado) - 1 && !ocupado.some(([a, b, l]) => l === lado && s > a && s < b)) {
        p = ponto(s, lado * d);
        if (p) {
          const lx = p[0] - est.tz[i] * lado * 14, lz = p[2] + est.tx[i] * lado * 14;
          if (naPena(p) || (est.relevo.mata && est.naMata(lx, lz)) || est.pertoDeOutroTrecho(p[0], p[2], i, d, 2) || im._pertoDeCasa(est, p[0], p[2], 1)) p = null;
        }
      }
      if (p && ant && Math.abs(p[1] - ant[1]) < 3 && Math.hypot(p[0] - ant[0], p[2] - ant[2]) < 9) panos.push([...ant, ...p]);
      ant = p;
    }
  }
  if (panos.length) malhas.push(...im._instancias(geoCerca(), M.liso, panos, ALC.cerca, pano));
  return malhas;
}
