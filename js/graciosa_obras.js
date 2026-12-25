// Estrada da Graciosa: o que foi construído na serra e a água que passa por baixo. Muretas de pedra com musgo, defensas de metal, pontes de
// concreto e a de ferro do Rio Mãe Catira, os rios com pedras e corredeiras e os estacionamentos de paralelepípedo dos recantos. O lugar
// de cada coisa vem do mapa (ferramentas/graciosa.py); o feitio, de fotos e vídeos da estrada. Tudo é marcado no sentido de ida
// (S em m, d positivo à direita de quem sobe).
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { sorteio } from './beira.js';
import { Pedra, quadro, caixote, PARAPEITO, METAL, GRADE } from './turini_muros.js';
import { depois } from './suecia.js';
import { vila } from './graciosa_vila.js';

const LOTE = 200, PASSO = 2;
export const CONCRETO = [0.40, 0.39, 0.35], FERRO = [0.50, 0.52, 0.53];

/** Onde fica cada ponto do traçado de ida, e o que há ali, corra o carro num sentido ou no outro. */
export function medidas(im, est) {
  const inv = est.invertido, N = est.n - 1, st = (S) => clamp(inv ? N - S : S, 0, N - 0.001), de = (d) => (inv ? -d : d), i = (S) => Math.min(N, Math.round(st(S)));
  const xz = (S, d) => { const s = st(S), k = Math.floor(s), u = s - k, e = de(d); return [est.px[k] + est.tx[k] * u - est.tz[k] * e, est.pz[k] + est.tz[k] * u + est.tx[k] * e]; };
  const chao = (S, d) => { const s = st(S), k = Math.floor(s); return est.alturaVista(k, s - k, de(d)); }, M = (S, l) => (de(l) > 0 ? est.muro.d : est.muro.e), dica = { i: 0 };
  return {
    n: est.n, i, st, xz, chao, sentido: inv ? -1 : 1,
    ponto: (S, d) => { const [x, z] = xz(S, d); return [x, chao(S, d), z]; },
    pista: (S) => est.py[i(S)], meia: (S) => est.larg[i(S)] / 2, sombra: (S, d) => im._tapado(est, st(S), de(d)), altoDaSombra: (S, d) => est.sombraEm(st(S), de(d)),
    tipo: (S, l) => M(S, l).t[i(S)], altura: (S, l) => M(S, l).h[i(S)], muro: (S, l) => (M(S, l).t[i(S)] ? M(S, l).o[i(S)] : 0), kap: (S) => est.kap[i(S)] * (inv ? -1 : 1),
    folga: (S, l) => im.limLado[de(l) > 0 ? 1 : 0][i(S)], outra: (x, z, S, d, m) => est.pertoDeOutroTrecho(x, z, i(S), Math.abs(d), m),
    localiza: (x, z) => { dica.i = 0; const L = est._localizar(x, z, dica); return [inv ? N - L.i - L.u : L.i + L.u, inv ? -L.d : L.d]; },
    // do canto de uma peça posta em (S, d), de frente para a estrada e virada de `giro`, para o mundo: x para a direita de quem olha da pista, z para a pista
    canto: (S, d, giro = 0, base = null) => { const p = xz(S, d), q = xz(S, 0), a = Math.atan2(q[0] - p[0], q[1] - p[1]) + giro, c = Math.cos(a), s = Math.sin(a), y0 = base ?? chao(S, d); return (x, y, z) => [p[0] + x * c + z * s, y0 + y, p[1] - x * s + z * c]; },
  };
}

/** Lances de 200 m, cada um com uma malha por material. */
export class Lotes {
  constructor() { this.m = new Map(); }
  em(S, nome) { const k = Math.floor(S / LOTE); if (!this.m.has(k)) this.m.set(k, {}); return (this.m.get(k)[nome] ||= new Pedra()); }
  malhas(im) {
    const DE = { muro: [im.matMuro, 620], lisa: [im.matLisa, 620], portal: [im.matPortal, 900], telha: [im.matTelha, 700], patio: [im.matPatio, 420], pedras: [im.matPedraSolta, 260], agua: [im.matAgua, 420], placas: [im.matPlacas, 360], casas: [im.matCasas, 700] }, out = [];
    for (const G of this.m.values()) for (const [nome, P] of Object.entries(G)) if (P.idx.length) { const [mat, alcance] = DE[nome]; out.push(P.malha(mat, nome, alcance)); }
    return out;
  }
}

// ---------- muretas, defensas e guarda-corpos ----------

const CORTE = [[-0.24, -0.15, 0.7], [-0.21, 0.4, 0.95], [-0.2, 0.93, 1.05], [-0.13, 1, 1.1], [0.14, 0.99, 1.1], [0.21, 0.9, 1.0], [0.24, 0.3, 0.9]];         // mureta: [afastamento do meio, parte da altura, tom]
const VIGA = [[-0.03, 0.79, 1.1], [-0.09, 0.725, 1.15], [-0.09, 0.665, 0.8], [-0.03, 0.62, 0.75], [-0.03, 0.60, 1.0], [-0.09, 0.555, 1.12], [-0.09, 0.495, 0.75], [-0.03, 0.43, 0.7]];      // defensa: a chapa em duas ondas

function muros(im, est, m, L) {
  const n = est.n - 2;
  for (const lado of [1, -1]) {
    let ant = null, comp = 0;
    for (let S = 0; S <= n; S += PASSO) {
      const t = m.tipo(S, lado), o = m.muro(S, lado); if (t !== PARAPEITO && t !== METAL && t !== GRADE) { ant = null; continue; }
      const nome = t === PARAPEITO ? 'muro' : 'lisa', P = L.em(Math.min(S, n), nome), y = m.chao(S, lado * (m.meia(S) + 0.12)), sm = m.sombra(S, lado * o), [x, z] = m.xz(S, lado * o), [ex, ez] = m.xz(S, lado * (o + 1)), ux = ex - x, uz = ez - z;
      if (ant) comp += Math.hypot(x - ant.x, z - ant.z);
      const dist = (v) => { let k = 0; while (k < 8 && m.tipo(clamp(S + v * k, 0, n), lado) === t) k++; return k; }, ponta = Math.min(dist(1), dist(-1));       // m até onde ela acaba
      const linha = (Q) => {
        const base = Q.n;
        if (t === PARAPEITO) {
          const h = m.altura(S, lado) * (0.95 + 0.10 * ruido2(S / 1.9, lado * 5, 191)) * (ponta < 2 ? 0.8 : 1), torto = 0.035 * ruido2(S / 2.7, lado * 5, 192), tom = 1.05 + 0.25 * ruido2(S / 4.7, lado * 5, 193); let v = 0, dy = 0, dd = 0;
          CORTE.forEach(([d, f, c], k) => { const Y = f < 0 ? -0.15 : f * h; if (k) v += Math.hypot(d - dd, Y - dy); dd = d; dy = Y; Q.v(x + ux * (d + torto), y + Y, z + uz * (d + torto), comp / 1.9, v / 1.9, [2.0, 2.35, 3.5].map((q) => q * c * tom), sm, f > 0.92 ? 0.42 : f > 0.35 ? 0.24 : 0.1); });
          Q.v(x + ux * 0.28, y - 1.1, z + uz * 0.28, comp / 1.9, v / 1.9 + 0.7, [1.0, 1.1, 1.5], sm, 0.4);
        } else if (t === METAL) { const q = 0.18 + 0.82 * smoothstep(0, 7, ponta), sujo = 0.9 + 0.2 * ruido2(S / 11, lado * 5, 194); for (const [d, h, c] of VIGA) Q.v(x + ux * d, y + h * q, z + uz * d, 0, 0, FERRO.map((v) => v * c * sujo), sm, h > 0.75 ? 0.25 : 0); }
        else { const c = [0.46, 0.455, 0.41]; for (const h of [0.84, 0.47]) for (const [d, e, f] of [[-0.045, -0.04, 0.8], [-0.045, 0.04, 1], [-0.045, 0.04, 1.1], [0.045, 0.04, 1.1], [0.045, 0.04, 0.9], [0.045, -0.04, 0.7]]) Q.v(x + ux * d, y + h + e, z + uz * d, 0, 0, c.map((v) => v * f), sm, 0.3); for (const [d, h, f] of [[-0.2, 0, 0.8], [-0.2, 0.2, 1], [-0.2, 0.2, 1.1], [0.22, 0.2, 1.1], [0.22, 0.2, 0.95], [0.22, -0.8, 0.8]]) Q.v(x + ux * d, y + h, z + uz * d, 0, 0, CONCRETO.map((v) => v * f), sm, h > 0.1 ? 0.7 : 0.2); }
        return base;
      };
      const fia = (Q, a, b, N, salta) => { for (let k = 0; k < N - 1; k += salta) if (lado > 0) Q.quad(a + k, a + k + 1, b + k + 1, b + k); else Q.quad(b + k, b + k + 1, a + k + 1, a + k); };
      const N = t === PARAPEITO ? CORTE.length + 1 : t === METAL ? VIGA.length : 18;
      // a emenda entre dois lances repete a linha de vértices na malha do lance novo
      if (ant && ant.t === t) { const Q = ant.P; let a = ant.base, b = linha(Q); fia(Q, a, b, N, t === PARAPEITO ? 1 : 2); if (Q !== P) b = linha(P); ant = { t, P, base: b, x, z }; }
      else {
        const b = linha(P); ant = { t, P, base: b, x, z };
        if (t === PARAPEITO) { const C = (d, h) => P.v(x + ux * d, y + h, z + uz * d, d, h, 0.8, sm, 0.3), H = 0.5; P.quad(C(-0.23, -0.2), C(0.23, -0.2), C(0.2, H), C(-0.2, H)); P.quad(C(0.23, -0.2), C(-0.23, -0.2), C(-0.2, H), C(0.2, H)); }
      }
      const K = (X, Y, Z) => [x + ux * Z + uz * X, y + Y, z + uz * Z - ux * X], s = () => sm;
      if (t === METAL && S % 4 === 0) { const q = 0.18 + 0.82 * smoothstep(0, 7, ponta); if (q > 0.6) caixote(P, K, -0.035, 0.035, -0.4, 0.76 * q, 0, 0.13, [0, 0, 0, 0], FERRO.map((v) => v * 0.7), s, 0.2); }
      if (t === GRADE) caixote(P, K, -0.1, 0.1, 0.1, 0.98, -0.1, 0.1, [0, 0, 0, 0], [0.50, 0.49, 0.44], s, 0.9);
    }
  }
}

// ---------- pontes ----------

function pontes(im, est, m, L) {
  for (const [nome, [a, b]] of Object.entries(est.marcos.pontes)) {
    const rio = est.rios.find((r) => r.nome === nome), meio = (a + b) / 2;
    for (const l of [1, -1]) {
      // o tabuleiro visto de lado e, por baixo dele, o vão escuro até a água
      const P = L.em(meio, 'lisa'), o = m.muro(meio, l) || m.meia(meio) + 0.25; let ant = null;
      for (let S = a - 1; S <= b + 1; S += 1.5) {
        const [x, z] = m.xz(S, l * (o + 0.26)), [x2, z2] = m.xz(S, l * (o + 0.22)), y = m.pista(S), sm = m.sombra(S, l * o), agua = rio ? alturaDaAgua(rio, x, z) : y - 4, v = 0.85 + 0.3 * ruido2(S / 2.1, l, 195), nu = [0.012, 0.014, 0.010], fim = S < a + 1 || S > b - 1;
        const q = [P.v(x, y + 0.02, z, 0, 0, CONCRETO.map((c) => c * v), sm, 0.4), P.v(x, y - 0.95, z, 0, 0, CONCRETO.map((c) => c * v * 0.7), sm, 0.1), P.v(x2, y - 0.95, z2, 0, 0, fim ? CONCRETO.map((c) => c * 0.4) : nu, 1), P.v(x2, agua - 0.6, z2, 0, 0, fim ? CONCRETO.map((c) => c * 0.3) : nu, 1)];
        if (ant) { P.quad(ant[1], q[1], q[0], ant[0]); P.quad(ant[3], q[3], q[2], ant[2]); } ant = q;
      }
      if (b - a > 15) for (const t of [1 / 3, 2 / 3]) { const S = a + (b - a) * t, C = m.canto(S, l * (o - 0.5), 0, m.pista(S)); caixote(P, C, -0.45, 0.45, -6.5, -0.9, -0.5, 0.75, [0, 0, 0, 0], CONCRETO.map((c) => c * 0.75), () => 0.6, 0); }
    }
  }
}

// A Ponte de Ferro do Rio Mãe Catira, ao lado da de concreto: duas treliças rebitadas de banzo curvo, piso de grade
function ponteDeFerro(im, est, m, L) {
  const [a, b] = est.marcos.pontes.maecatira, A = a - 6, B = b + 7, P = L.em(A, 'lisa'), cinza = [0.30, 0.285, 0.25], n = 12, W = 2.3, D = 9.4, y0 = m.pista((A + B) / 2) - 0.1, C = m.canto((A + B) / 2, D, 0, y0), comp = (B - A) / 2;
  const s = (y) => 0.35 * smoothstep(y0 + 3, y0, y), barra = (p, q, g, c) => {              // uma barra de seção quadrada entre dois pontos do plano da treliça
    const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1, nx = -d[1] / l * g, ny = d[0] / l * g, z = p[2], f = (o, w) => [C(p[0] + nx * o, p[1] + ny * o, z + w), C(q[0] + nx * o, q[1] + ny * o, z + w)];
    const F = [[1, g], [1, -g], [-1, -g], [-1, g]].map(([o, w]) => f(o, w)); for (let k = 0; k < 4; k++) { const [u, v] = F[k], [x, y] = F[(k + 1) % 4]; quadro(P, [u, v, y, x], [0, 0, 0, 0], c.map((t) => t * [1.15, 1, 0.8, 0.95][k]), s, 0.1); quadro(P, [x, y, v, u], [0, 0, 0, 0], c.map((t) => t * 0.8), s, 0.1); }
  };
  const alto = (k) => 1.5 + 2.6 * Math.sin(Math.PI * clamp(k / n, 0, 1)) ** 0.7, X = (k) => -comp + 2 * comp * k / n;
  for (const z of [-W, W]) {
    for (let k = 0; k < n; k++) {
      const ferrugem = (q) => cinza.map((v, j) => v * (1 + 0.25 * ruido2(k + q, z, 196)) * (1 + [0.16, -0.05, -0.2][j] * smoothstep(-0.1, 0.5, ruido2(k * 1.7 + q, z, 197))));
      barra([X(k), alto(k), z], [X(k + 1), alto(k + 1), z], 0.13, ferrugem(0)); barra([X(k), 0, z], [X(k + 1), 0, z], 0.16, ferrugem(3)); barra([X(k), 0, z], [X(k), alto(k), z], 0.09, ferrugem(5));
      if (k > 0 && k < n - 1) barra(k < n / 2 ? [X(k), alto(k), z] : [X(k), 0, z], k < n / 2 ? [X(k + 1), 0, z] : [X(k + 1), alto(k + 1), z], 0.06, ferrugem(7));
      barra([X(k), 0.95, z * 0.94], [X(k + 1), 0.95, z * 0.94], 0.04, ferrugem(9)); for (let j = 1; j < 8; j++) barra([X(k) + (X(1) - X(0)) * j / 8, 0.1, z * 0.94], [X(k) + (X(1) - X(0)) * j / 8, 0.95, z * 0.94], 0.012, cinza);
    }
    barra([X(n), 0, z], [X(n), alto(n), z], 0.09, cinza);
  }
  for (let k = 0; k <= n; k++) { const c = cinza.map((v) => v * 0.8); quadro(P, [C(X(k) - 0.1, -0.05, -W), C(X(k) + 0.1, -0.05, -W), C(X(k) + 0.1, -0.05, W), C(X(k) - 0.1, -0.05, W)], [0, 0, 0, 0], c, s); if (alto(k) > 3.6) quadro(P, [C(X(k) - 0.08, alto(k), -W), C(X(k) - 0.08, alto(k), W), C(X(k) + 0.08, alto(k), W), C(X(k) + 0.08, alto(k), -W)], [0, 0, 0, 0], c, s, 0.3); }
  quadro(P, [C(-comp, 0.02, W), C(comp, 0.02, W), C(comp, 0.02, -W), C(-comp, 0.02, -W)], [0, 0, 0, 0], [0.13, 0.13, 0.12], s);
}

// ---------- rios ----------

function alturaDaAgua(rio, x, z) { let b = 1e9, y = 0; for (let k = 0; k < rio.p.length; k += 3) { const d = (rio.p[k] - x) ** 2 + (rio.p[k + 2] - z) ** 2; if (d < b) { b = d; y = rio.p[k + 1]; } } return y; }

function materialAgua(im) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, im.uGraciosa);
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', 'attribute float tapa; attribute float topo; attribute vec2 uv; varying float vTapa; varying float vQueda; varying vec2 vRio;'), 'begin_vertex', 'vTapa = tapa; vQueda = topo; vRio = uv;').replace('attribute vec2 uv; varying', 'varying');
    // água limpa e escura nos poços, branca onde o leito cai ou bate na pedra
    sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', 'uniform sampler2D mapaMacro; uniform float tempo; uniform float ganhoSol; varying float vTapa; varying float vQueda; varying vec2 vRio;'), 'color_fragment', `
      float corre = tempo * ( 0.5 + 2.2 * vQueda ); vec2 q = vRio;
      float a = texture2D( mapaMacro, vec2( q.x / 2.3, ( q.y - corre ) / 5.1 ) ).g, b = texture2D( mapaMacro, vec2( q.x / 0.83 + 0.4, ( q.y - corre * 1.35 ) / 2.1 ) ).r, c = texture2D( mapaMacro, vec2( q.x / 0.37, ( q.y - corre * 1.6 ) / 0.9 ) ).b, fixo = texture2D( mapaMacro, q / 5.7 ).b;
      if ( vColor.r + ( a - 0.5 ) * 0.7 + ( b - 0.5 ) * ( 0.4 + 0.8 * vQueda ) > 1.0 - 0.30 * vQueda ) discard;        // a margem irregular; numa queda, fios de água
      float nota = a * 0.34 + b * 0.30 + fixo * 0.36 + ( c - 0.5 ) * 0.5, espuma = smoothstep( 0.80 - 0.34 * vQueda, 0.94 - 0.26 * vQueda, nota );
      diffuseColor.rgb = mix( mix( vec3( 0.030, 0.042, 0.022 ), vec3( 0.095, 0.090, 0.048 ), fixo ) * ( 0.7 + 0.6 * b ), vec3( 0.60, 0.64, 0.63 ) * ( 0.55 + 0.45 * b + 0.25 * c ), espuma );`)
      .replace('#include <opaque_fragment>', `float fres = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normalize( vNormal ) ), 0.0, 1.0 ), 3.0 );
      vec3 espelho = mix( vec3( 0.020, 0.042, 0.012 ), vec3( 0.42, 0.52, 0.60 ), smoothstep( 0.50, 0.68, a * 0.40 + fixo * 0.30 + b * 0.15 + c * 0.15 + 0.06 * ( 1.0 - vTapa ) ) );      // ora a mata, ora o céu
      outgoingLight += espelho * ( 0.02 + fres * 0.45 ) * ( 1.0 - espuma ) * ( 1.0 - 0.4 * vTapa );\n#include <opaque_fragment>`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= ( 1.0 - 0.9 * vTapa ) * ganhoSol; reflectedLight.indirectDiffuse *= 1.0 - 0.5 * vTapa;');
  };
  m.customProgramCacheKey = () => 'graciosa-agua'; m.userData.ganhoSol = true; return m;
}

// Uma pedra de rio: um icosaedro com as pontas gastas e a cara torta
const ICO = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, V = [], T = [], K = new Map(); for (let k = 0; k < p.count; k++) { const c = [p.getX(k), p.getY(k), p.getZ(k)], q = c.map((v) => v.toFixed(3)).join(); if (!K.has(q)) { K.set(q, V.length); V.push(c); } T.push(K.get(q)); } g.dispose(); return { V, T }; });
function pedraDeRio(P, x, y, z, raio, r, sm, umida = 0) {
  const { V, T } = (pedraDeRio.ico ||= ICO()), g = r() * 6.28, c = Math.cos(g), s = Math.sin(g), e = [0.85 + 0.5 * r(), 0.55 + 0.35 * r(), 0.75 + 0.4 * r()], k0 = r() * 99, tom = 0.8 + 0.5 * r(), base = P.n;
  for (const v of V) { const f = raio * (1 + 0.34 * ruido2(v[0] * 1.3 + k0, v[1] * 1.3 + v[2] * 1.7, 198)), a = v[0] * e[0] * f, b = v[2] * e[2] * f, h = v[1] * e[1] * f, baixo = smoothstep(0.1, -0.35, v[1]) * umida; P.v(x + a * c + b * s, y + h, z - a * s + b * c, (a + b * 0.7) / 1.7 + k0, (h + b * 0.5) / 1.7, [1.0, 1.1, 1.3].map((q) => q * tom * (1 - 0.6 * baixo)), sm, 0.55 * smoothstep(0.45, 0.9, v[1]) * (umida ? 0.7 : 1)); }
  for (let k = 0; k < T.length; k += 3) P.idx.push(base + T[k], base + T[k + 1], base + T[k + 2]);
}

function rios(im, est, m, L) {
  const r = sorteio(4107);
  for (const rio of est.rios) {
    const p = rio.p, n = p.length / 3, em = (k) => [p[3 * k], p[3 * k + 1], p[3 * k + 2]]; let ant = null, comp = 0;
    for (let k = 0; k < n; k++) {
      const [x, y, z] = em(k), q = em(Math.min(n - 1, k + 1)), a = em(Math.max(0, k - 1)), l = Math.hypot(q[0] - a[0], q[2] - a[2]) || 1, ux = (q[0] - a[0]) / l, uz = (q[2] - a[2]) / l, [S, d] = m.localiza(x, z), perto = Math.abs(d);
      if (k) comp += Math.hypot(x - a[0], z - a[2]); if (perto > 135) { ant = null; continue; }
      const queda = clamp((a[1] - q[1]) / l * 5.5, 0, 1), sm = perto > 58 ? 0.35 : m.sombra(S, d) * 0.8, P = L.em(S, 'agua'), w = rio.w / 2 * (0.92 + 0.3 * ruido2(comp / 13, 3, 199)) + 0.5, wa = w + 1.5, poe = (Q) => [-1, -0.5, 0, 0.5, 1].map((t) => Q.v(x - uz * t * wa, y + 0.05 + 0.10 * queda * ruido2(comp / 1.7, t * 3, 200), z + ux * t * wa, t * wa, comp, [Math.abs(t), 1, 1], sm, queda));       // (a água entra por baixo das margens)
      if (ant) { let b = poe(ant.P); for (let j = 0; j < 4; j++) ant.P.quad(ant.v[j], ant.v[j + 1], b[j + 1], b[j]); if (ant.P !== P) b = poe(P); ant = { P, v: b }; } else ant = { P, v: poe(P) };
      // pedras: grandes no meio da corredeira, miúdas nas margens
      if (perto > 75) continue; const quantas = rio.w > 10 ? 5 : 2.4;
      for (let j = 0; j < quantas; j++) {
        if (r() > quantas - j) break; const t = (r() + r() - 1) * 1.35, g = rio.w > 10 ? 0.35 + 1.5 * r() * r() + (r() < 0.07 ? 1.1 : 0) : 0.22 + 0.7 * r() * r(), v = (r() - 0.5) * 4, X = x - uz * t * w + ux * v, Z = z + ux * t * w + uz * v, [S2, d2] = m.localiza(X, Z); if (Math.abs(d2) < m.meia(S2) + 1.2 + g) continue;
        pedraDeRio(L.em(S2, 'pedras'), X, (Math.abs(t) > 1 ? Math.max(y, m.chao(S2, d2)) : y) + g * 0.12, Z, g, r, perto > 58 ? 0.35 : m.sombra(S2, d2) * 0.8, 1);
      }
    }
  }
}

// ---------- estacionamentos ----------

export const PATIO = { portal: 10.5, posto: 9 };       // m calçados onde o resto da clareira é gramado

// O terreiro de paralelepípedo de cada recanto, com capim nas juntas e a guia de pedra em volta
function patios(im, est, m, L) {
  for (const [a, b, l, w, nome] of est.marcos.recantos) {
    if (nome === 'mirante' && w < 8) continue; const P = L.em((a + b) / 2, 'patio'), G = L.em((a + b) / 2, 'muro'), larg = PATIO[nome] || w - 1.5, fundo = (S) => m.meia(S) + larg * Math.sqrt(clamp(Math.min(S - a, b - S) / Math.min(9, (b - a) / 3), 0, 1)), n = Math.ceil((larg + 2) / 2.2); let ant = null;
    for (let S = a; S <= b; S += 2) {
      const f = fundo(S), h = m.meia(S) - 0.08, v = Array.from({ length: n + 1 }, (_, k) => { const d = h + (f - h) * k / n, [x, z] = m.xz(S, l * d); return P.v(x, m.chao(S, l * d) + 0.035, z, d / 1.95, S / 1.95, [0.74, 0.76, 0.66], m.sombra(S, l * d), 0.32); });
      const [x, z] = m.xz(S, l * f), [x2, z2] = m.xz(S, l * (f + 0.18)), y = m.chao(S, l * f), sm = m.sombra(S, l * f), g = f > h + 1 ? [G.v(x, y - 0.1, z, S / 2, 0, 0.9, sm, 0), G.v(x, y + 0.16, z, S / 2, 0.14, 1, sm, 0.4), G.v(x2, y + 0.16, z2, S / 2, 0.24, 1.1, sm, 1), G.v(x2, y - 0.2, z2, S / 2, 0.4, 0.8, sm, 0.2)] : null;
      if (ant) { for (let k = 0; k < n; k++) if (l > 0) P.quad(ant.v[k], ant.v[k + 1], v[k + 1], v[k]); else P.quad(v[k], v[k + 1], ant.v[k + 1], ant.v[k]); if (g && ant.g) for (let k = 0; k < 3; k++) { G.quad(ant.g[k], ant.g[k + 1], g[k + 1], g[k]); G.quad(g[k], g[k + 1], ant.g[k + 1], ant.g[k]); } }
      ant = { v, g };
    }
  }
}

export function obras(im, est) {
  const m = medidas(im, est), L = new Lotes(); im.matAgua ||= materialAgua(im);
  muros(im, est, m, L); pontes(im, est, m, L); ponteDeFerro(im, est, m, L); rios(im, est, m, L); patios(im, est, m, L);
  const mais = vila(im, est, m, L);
  return [...L.malhas(im), ...mais];
}
