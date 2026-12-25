// Os prédios de Llandudno, no fim do Great Orme: as fachadas vitorianas em cima do contorno e da altura medidos de cada prédio, e o
// resto da cidade em caixas com telhado. O que fica na rua está em llandudno_rua.js.
import * as THREE from 'three';
import { clamp } from './fisica/vetor.js';
import { Malha, sorteio } from './beira.js';
import { texCidade } from './texturas_orme.js';
import { rua } from './llandudno_rua.js';

const FAROL = [-1432, -2262];                    // o farol é desenhado à parte (orme_detalhes.js)
export const CIDADE = 7150;                      // onde a Marine Drive acaba e começam as ruas, em m do traçado de ida
const q4 = (k, n = 4, m = 4, f = 0.004) => { const x = k % n, y = Math.floor(k / n); return [x / n + f, 1 - (y + 1) / m + f, (x + 1) / n - f, 1 - y / m - f]; };
const [LOJA, PORTA, TERREO, BAYT, JAN, JAN2, BAY, BAYL, REBOCO, PEDRA, PLATI, ARDOSIA, AGUA, TOLDO, LONGE, LAJE] = Array.from({ length: 16 }, (_, k) => q4(k));
const TINTAS = [[1, 1, 0.98], [1, 0.97, 0.88], [1, 0.93, 0.76], [0.98, 0.87, 0.82], [0.87, 0.92, 0.95], [0.9, 0.94, 0.86], [0.97, 0.9, 0.78], [1, 0.99, 0.95], [0.93, 0.93, 0.9]];
const TABULETAS = [[0.1, 0.13, 0.2], [0.3, 0.05, 0.08], [0.05, 0.16, 0.12], [0.86, 0.84, 0.78], [0.08, 0.08, 0.09], [0.16, 0.2, 0.36], [0.4, 0.42, 0.44]];
const TOLDOS = [[0.16, 0.18, 0.2], [0.36, 0.08, 0.1], [0.08, 0.2, 0.17], [0.14, 0.17, 0.3], [0.9, 0.88, 0.84]];

// ---------- prédios ----------

// Uma parede vista de fora, de A (à esquerda) a B, com `n` para fora: P(a, y, f) é o ponto a `a` m de A, na altura y e `f` m para fora
function parede(M, A, B, n) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, P = (a, y, f = 0) => [A[0] + ux * a + n[0] * f, y, A[1] + uz * a + n[1] * f];
  const pano = (a, b, y0, y1, cor, uv, f = 0) => { if (b - a > 0.02 && y1 - y0 > 0.02) M.quad(P(a, y0, f), P(b, y0, f), P(b, y1, f), P(a, y1, f), cor, uv); };
  return { L, P, pano };
}

const escuro = (c, v) => c.map((t) => t * v), BRANCO = [1, 1, 1];
// só o vidro com os caixilhos, no meio do quadro da janela
const VIDRO = [JAN[0] + 0.25 * 0.31, JAN[1] + 0.25 * 0.24, JAN[0] + 0.25 * 0.67, JAN[1] + 0.25 * 0.79];

// Fachada para a rua: casas geminadas de uns 6,4 m, cada uma com um bay window de três andares e uma fila de janelas ao lado
function fachada(M, A, B, n, y0, H, cor, { loja, simples, toldo, aguas }, r) {
  const { L, P, pano } = parede(M, A, B, n), terreo = Math.min(3.7, H * 0.42), nA = Math.max(1, Math.round((H - terreo) / 3.15)), hA = (H - terreo) / nA, nU = Math.max(1, Math.round(L / 6.4)), lu = L / nU, yT = y0 + terreo;
  for (let k = 0; k < nU; k++) {
    const a0 = k * lu, espelho = k % 2 === 1, comBay = !simples && lu > 4.7 && H > 7, larg = 3.1, ba = espelho ? a0 + lu - larg - 0.35 : a0 + 0.35, bb = ba + larg, altos = Math.min(nA, 3), fundo = 0.8, meio = 0.75;
    const janelas = (a, b, y, h, uv) => { const q = Math.max(1, Math.round((b - a) / 3)); for (let j = 0; j < q; j++) pano(a + (b - a) * j / q, a + (b - a) * (j + 1) / q, y, y + h, cor, uv); };
    // térreo: loja com toldo, ou a porta e a janela do hotel
    if (loja) {
      const q = Math.max(1, Math.round(lu / 3.3)); for (let j = 0; j < q; j++) pano(a0 + lu * j / q, a0 + lu * (j + 1) / q, y0, yT, BRANCO, LOJA, 0.06); { const c = TABULETAS[Math.floor(r() * TABULETAS.length)]; pano(a0 + 0.12, a0 + lu - 0.12, y0 + terreo * 0.8, yT - 0.12, c, REBOCO, 0.12); }
      const t = toldo || TOLDOS[Math.floor(r() * TOLDOS.length)], y = y0 + terreo * 0.8; M.quad(P(a0 + 0.1, y - 0.45, 1.9), P(a0 + lu - 0.1, y - 0.45, 1.9), P(a0 + lu - 0.1, y, 0.08), P(a0 + 0.1, y, 0.08), t, TOLDO); M.quad(P(a0 + 0.1, y - 0.75, 1.9), P(a0 + lu - 0.1, y - 0.75, 1.9), P(a0 + lu - 0.1, y - 0.45, 1.9), P(a0 + 0.1, y - 0.45, 1.9), t, REBOCO);
      M.quad(P(a0 + lu - 0.1, y - 0.46, 1.89), P(a0 + 0.1, y - 0.46, 1.89), P(a0 + 0.1, y - 0.02, 0.08), P(a0 + lu - 0.1, y - 0.02, 0.08), escuro(t, 0.4), REBOCO);
    } else if (comBay) { const [a, b] = espelho ? [a0, ba] : [bb, a0 + lu]; pano(a, b, y0, yT, cor, PORTA); pano(espelho ? bb : a0, espelho ? a0 + lu : ba, y0, yT, cor, REBOCO); } else { const q = Math.max(1, Math.round(lu / 3)); for (let j = 0; j < q; j++) pano(a0 + lu * j / q, a0 + lu * (j + 1) / q, y0, yT, cor, j === (q >> 1) ? PORTA : TERREO); }
    for (let j = 0; j < nA; j++) {
      const y = yT + j * hA;
      if (comBay && j < altos) { const [a, b] = espelho ? [a0, ba] : [bb, a0 + lu]; janelas(a, b, y, hA, JAN); pano(espelho ? bb : a0, espelho ? a0 + lu : ba, y, y + hA, cor, REBOCO); } else janelas(a0, a0 + lu, y, hA, j === nA - 1 && r() < 0.5 ? JAN2 : JAN);
    }
    if (comBay) for (let j = loja ? 0 : -1; j < altos; j++) {
      const y = j < 0 ? y0 : yT + j * hA, h = j < 0 ? terreo : hA, uv = j < 0 ? BAYT : BAY, c1 = escuro(cor, 0.97);
      M.quad(P(ba + meio, y, fundo), P(bb - meio, y, fundo), P(bb - meio, y + h, fundo), P(ba + meio, y + h, fundo), cor, uv);
      M.quad(P(ba, y, 0), P(ba + meio, y, fundo), P(ba + meio, y + h, fundo), P(ba, y + h, 0), c1, BAYL); M.quad(P(bb - meio, y, fundo), P(bb, y, 0), P(bb, y + h, 0), P(bb - meio, y + h, fundo), c1, BAYL);
      if (j === altos - 1) { const t = y + h, f = fundo + 0.14; M.quad(P(ba + meio, t, f), P(bb - meio, t, f), P(bb - meio, t + 0.22, f), P(ba + meio, t + 0.22, f), cor, REBOCO); M.quad(P(ba + meio, t + 0.22, f), P(bb - meio, t + 0.22, f), P(bb, t + 0.4, 0), P(ba, t + 0.4, 0), [0.6, 0.62, 0.64], LAJE); M.quad(P(ba, t, 0), P(ba + meio, t, f), P(ba + meio, t + 0.22, f), P(ba, t + 0.4, 0), cor, REBOCO); M.quad(P(bb - meio, t, f), P(bb, t, 0), P(bb, t + 0.4, 0), P(bb - meio, t + 0.22, f), cor, REBOCO); }
    }
    // água-furtada no telhado, uma por casa
    if (!simples && H > 7 && aguas) {
      const c = a0 + lu / 2, y = y0 + H + 0.55, f0 = -0.9, f1 = -2.6; M.quad(P(c - 0.85, y, f0), P(c + 0.85, y, f0), P(c + 0.85, y + 1.75, f0), P(c - 0.85, y + 1.75, f0), cor, AGUA);
      for (const l of [-1, 1]) { const e = c + l * 0.85, p = [P(e, y, f0), P(e, y, f1), P(e, y + 1.75, f1), P(e, y + 1.75, f0)]; if (l > 0) M.quad(p[0], p[1], p[2], p[3], [0.8, 0.82, 0.86], ARDOSIA); else M.quad(p[1], p[0], p[3], p[2], [0.8, 0.82, 0.86], ARDOSIA); }
      M.quad(P(c - 1, y + 1.7, f0 + 0.15), P(c + 1, y + 1.7, f0 + 0.15), P(c + 1, y + 2, f1), P(c - 1, y + 2, f1), [0.7, 0.72, 0.75], LAJE);
    }
  }
  if (H > 5.5) { const n2 = Math.max(1, Math.round(L / 4)); for (let k = 0; k < n2; k++) { const a = L * k / n2, b = L * (k + 1) / n2; pano(a, b, y0 + H - 0.12, y0 + H + 0.85, cor, PLATI, 0.16); M.quad(P(a, y0 + H + 0.85, 0.16), P(b, y0 + H + 0.85, 0.16), P(b, y0 + H + 0.85, -0.2), P(a, y0 + H + 0.85, -0.2), cor, REBOCO); }
    // por baixo e nas pontas da platibanda, senão quem olha ao longo da rua vê o céu entre ela e a parede
    const u = y0 + H - 0.12, v = y0 + H + 0.85; M.quad(P(L, u, 0.16), P(0, u, 0.16), P(0, u, 0), P(L, u, 0), escuro(cor, 0.6), REBOCO);
    M.quad(P(0, u, -0.2), P(0, u, 0.16), P(0, v, 0.16), P(0, v, -0.2), cor, REBOCO); M.quad(P(L, u, 0.16), P(L, u, -0.2), P(L, v, -0.2), P(L, v, 0.16), cor, REBOCO); }
}

// Contorno encolhido de d m para dentro (null se ele se dobra)
function encolhe(P, d, sinal) {
  const N = P.length, fora = P.map((a, k) => { const b = P[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [sinal * (b[1] - a[1]) / l, -sinal * (b[0] - a[0]) / l]; }), Q = [];
  for (let k = 0; k < N; k++) {
    const m = fora[(k + N - 1) % N], n = fora[k], c = m[0] * n[0] + m[1] * n[1], f = d / Math.max(0.35, 1 + c); Q.push([P[k][0] - (m[0] + n[0]) * f, P[k][1] - (m[1] + n[1]) * f]);
  }
  for (let k = 0; k < N; k++) { const a = P[k], b = P[(k + 1) % N], c = Q[k], e = Q[(k + 1) % N]; if ((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) <= 0) return null; }
  return Q;
}

const dentro = (P, x, z) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; return d; };

function predios(im, est, mat) {
  const r = sorteio(est.semente % 4500 + 91), regioes = new Map(), dica = { i: 0 }; est._contornos = [];
  for (const q of est.predios) {
    const [chao, beiral, cume, vis] = q, P = []; for (let k = 4; k < q.length; k += 2) P.push([q[k], q[k + 1]]);
    let area = 0; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }); const sinal = area > 0 ? 1 : -1, N = P.length; est._contornos.push(P);
    // a que altura do traçado de ida ele fica, para saber que rua é
    let S = 0, perto = 1e9; for (let i = 0; i < est.n; i += 6) for (const a of P) { const d = Math.hypot(est.px[i] - a[0], est.pz[i] - a[1]); if (d < perto) { perto = d; S = est.invertido ? est.n - 1 - i : i; } }
    const cidade = S > CIDADE, portaria = S > 6800 && S < 6860, grande = S > CIDADE && S < 7250, H = cidade ? Math.max(beiral, cume - 3, 2.6) : Math.max(beiral, cume - 3.2, 2.4), pedra = portaria || (cidade && !grande && r() < 0.16), t = TINTAS[Math.floor(r() * TINTAS.length)], cor = pedra ? [1, 0.98, 0.94] : grande ? [1, 0.985, 0.95] : t;
    const rua = S > 7545 && S < 7960, loja = rua && H > 6, k0 = `${Math.floor(P[0][0] / 150)},${Math.floor(P[0][1] / 150)}`; if (!regioes.has(k0)) regioes.set(k0, new Malha()); const M = regioes.get(k0);
    let base = chao; for (const a of P) { const L = est._localizar(a[0], a[1], dica); if (Math.abs(L.d) < 60) base = Math.min(base, est.alturaSD(L.i, L.u, L.d, false)); }
    const alt = H + chao - base;
    // telhado: águas de ardósia para dentro e, no alto, a laje de chumbo; se o contorno não deixa, só a laje
    const y1 = base + alt + (cidade ? 0.25 : 0), sobe = clamp(cume - H, 0.6, 4), Q = portaria ? null : encolhe(P, Math.min(3.4, sobe * 1.05), sinal), T = Q || P, y2 = Q ? y1 + sobe : y1;
    for (let k = 0; k < N; k++) {
      if (!(vis >> k & 1)) continue;
      const a = P[k], b = P[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
      const n = [sinal * (b[1] - a[1]) / l, -sinal * (b[0] - a[0]) / l], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], esq = (b[0] - a[0]) * n[1] - (b[1] - a[1]) * n[0] > 0, A = esq ? a : b, B = esq ? b : a;
      // a parede que se vê da pista: a estação mais perto dela tem de estar do lado de fora
      let d = 1e9, w = 0; for (let i = 0; i < est.n; i += 5) { const x = est.px[i] - m[0], z = est.pz[i] - m[1], c = Math.hypot(x, z), f = (x * n[0] + z * n[1]) / c; if (f > 0.12 && c < d) { d = c; w = f; } }
      if (d > 220) continue;
      const frente = d < 75 && w > 0.3 && l > 2.6 && cidade && !pedra;
      if (frente) fachada(M, A, B, n, base, alt, cor, { loja, simples: false, aguas: !!Q }, r);
      else {
        const { pano } = parede(M, A, B, n), nA = Math.max(1, Math.round(alt / 3.2)), nW = Math.max(1, Math.round(l / 3.4)), lado = d < 60 && w > 0.3;
        for (let j = 0; j < nA; j++) for (let c = 0; c < nW; c++) pano(l * c / nW, l * (c + 1) / nW, base + alt * j / nA, base + alt * (j + 1) / nA, cor, pedra ? PEDRA : r() < (!cidade && d < 30 ? 0.8 : lado || !cidade ? 0.55 : 0.3) ? (j === 0 ? TERREO : JAN) : REBOCO);
        pano(0, l, base + alt, y1 + 0.02, cor, pedra ? PEDRA : REBOCO);      // até o beiral
        if (pedra) for (let j = 0; j < nA; j++) for (let c = 0; c < nW; c++) if (r() < 0.62) { const x = l * (c + 0.5) / nW, y = base + alt * j / nA + 0.85, h = Math.min(1.75, alt / nA - 1.1); pano(x - 0.62, x + 0.62, y - 0.12, y + h + 0.14, [0.8, 0.76, 0.66], REBOCO, 0.03); pano(x - 0.5, x + 0.5, y, y + h, BRANCO, VIDRO, 0.05); }
      }
      // as ameias da portaria: blocos inteiros, que se veem de qualquer lado
      if (portaria) for (let c = 0; c * 1.1 + 0.6 < l; c++) {
        const { P: W } = parede(M, A, B, n), a0 = c * 1.1, a1 = a0 + 0.6, u = base + alt, v = u + 0.6, f = 0.1, g = -0.25;
        M.quad(W(a0, u, f), W(a1, u, f), W(a1, v, f), W(a0, v, f), cor, PEDRA); M.quad(W(a1, u, g), W(a0, u, g), W(a0, v, g), W(a1, v, g), cor, PEDRA);
        M.quad(W(a0, u, g), W(a0, u, f), W(a0, v, f), W(a0, v, g), cor, PEDRA); M.quad(W(a1, u, f), W(a1, u, g), W(a1, v, g), W(a1, v, f), cor, PEDRA); M.quad(W(a0, v, f), W(a1, v, f), W(a1, v, g), W(a0, v, g), cor, PEDRA);
      }
    }
    if (Q) for (let k = 0; k < N; k++) { const a = P[k], b = P[(k + 1) % N], c = Q[(k + 1) % N], e = Q[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), uv = [ARDOSIA[0], ARDOSIA[1], ARDOSIA[0] + (ARDOSIA[2] - ARDOSIA[0]) * Math.min(1, l / 5), ARDOSIA[3]], v = [[a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y2, c[1]], [e[0], y2, e[1]]]; if (sinal > 0) M.quad(v[1], v[0], v[3], v[2], [0.92, 0.94, 0.98], uv); else M.quad(...v, [0.92, 0.94, 0.98], uv); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(T.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const v = [a, b, c].map((k) => [T[k][0], y2, T[k][1]]), cw = (T[b][0] - T[a][0]) * (T[c][1] - T[a][1]) - (T[b][1] - T[a][1]) * (T[c][0] - T[a][0]) > 0; for (const p of cw ? [v[0], v[2], v[1]] : v) { M.pos.push(...p); M.nor.push(0, 1, 0); M.cor.push(0.72, 0.74, 0.78); M.uv.push(ARDOSIA[0] + (Math.abs(p[0]) % 5) / 5 * 0.24, ARDOSIA[1] + (Math.abs(p[2]) % 5) / 5 * 0.24); } }
    // chaminés de tijolo, com os potes de barro, nas divisas
    if (cume > 6 && !portaria && !grande) for (let k = 0, p = 0; k < N && p < 2; k++) {
      const a = P[k], b = P[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 6 || (cidade && vis >> k & 1)) continue; p++;
      const f = 0.22 + 0.2 * r(), c = Math.cos(Math.atan2(b[1] - a[1], b[0] - a[0])), s = Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0])), x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, C = new Malha(), y = base + alt - 0.5, topo = y2 + 1.1;
      C.caixa(-0.72, 0.72, y, topo, -0.3, 0.3, [0.6, 0.42, 0.34]); C.caixa(-0.8, 0.8, topo, topo + 0.14, -0.37, 0.37, [0.62, 0.58, 0.52]); for (const g of [-0.51, -0.17, 0.17, 0.51]) C.caixa(g - 0.11, g + 0.11, topo + 0.16, topo + 0.62, -0.11, 0.11, [0.86, 0.62, 0.42]);
      for (let j = 0; j < C.pos.length; j += 3) { M.pos.push(x + C.pos[j] * c - C.pos[j + 2] * s, C.pos[j + 1], z + C.pos[j] * s + C.pos[j + 2] * c); M.nor.push(C.nor[j] * c - C.nor[j + 2] * s, C.nor[j + 1], C.nor[j] * s + C.nor[j + 2] * c); }
      M.cor.push(...C.cor); for (let j = 0; j < C.uv.length; j += 2) M.uv.push(REBOCO[0] + 0.02 + 0.2 * C.uv[j], REBOCO[1] + 0.02 + 0.2 * C.uv[j + 1]);
    }
  }
  return [...regioes.values()].filter((M) => M.pos.length).map((M) => { const g = M.geo(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.userData.alcance = 1700; m.name = 'predio'; return m; });
}

// Casa vista de longe: caixa de 1 x 1 x 1 com telhado de duas águas, a cumeeira ao longo de x
function geoCasa(uv, telha) {
  const M = new Malha(), b = 0.82, t = 1.2, p = (x, y, z) => [x, y, z], p2 = [1, 1, 1], v = [0.5, 0.52, 0.57];
  M.quad(p(-0.5, -0.4, 0.5), p(0.5, -0.4, 0.5), p(0.5, b, 0.5), p(-0.5, b, 0.5), p2, uv); M.quad(p(0.5, -0.4, -0.5), p(-0.5, -0.4, -0.5), p(-0.5, b, -0.5), p(0.5, b, -0.5), p2, uv);
  for (const s of [1, -1]) { const q = [p(s * 0.5, -0.4, s * 0.5), p(s * 0.5, -0.4, -s * 0.5), p(s * 0.5, b, -s * 0.5), p(s * 0.5, b, s * 0.5)]; M.quad(...q, [0.94, 0.94, 0.94], REBOCO); M.quad(q[3], q[2], p(s * 0.5, t, 0), p(s * 0.5, t, 0), [0.94, 0.94, 0.94], REBOCO); }
  M.quad(p(-0.53, b - 0.04, 0.56), p(0.53, b - 0.04, 0.56), p(0.53, t, 0), p(-0.53, t, 0), v, telha); M.quad(p(0.53, b - 0.04, -0.56), p(-0.53, b - 0.04, -0.56), p(-0.53, t, 0), p(0.53, t, 0), v, telha);
  return M.geo();
}

function caixas(im, est, mat) {
  if (!est.caixas) return [];
  const { n, b } = est.caixas, altas = [], baixas = [], r = sorteio(77), o = new THREE.Object3D(), c = new THREE.Color();
  for (let k = 0; k < n; k++) { const q = b.subarray(7 * k, 7 * k + 7), h = q[3] / 10; if (Math.hypot(q[0] / 4 - FAROL[0], q[1] / 4 - FAROL[1]) < 30) continue; (h > 7.5 ? altas : baixas).push([q[0] / 4, q[2] / 10, q[1] / 4, h, q[4] / 1000, q[5] / 10, q[6] / 10, r()]); }
  const janelas = [JAN2[0], JAN2[1] + 0.02, JAN2[2], JAN2[3]];
  return [[altas, LONGE], [baixas, janelas]].flatMap(([L, uv]) => im._instancias(geoCasa(uv, LAJE), mat, L, 3200, (m, [x, y, z, h, giro, comp, larg, q], k) => {
    o.position.set(x, y, z); o.rotation.set(0, -giro, 0); o.scale.set(comp, h, larg); o.updateMatrix(); m.setMatrixAt(k, o.matrix); const t = TINTAS[Math.floor(q * TINTAS.length)], v = 0.86 + 0.2 * ((q * 13.7) % 1); m.setColorAt(k, c.setRGB(t[0] * v, t[1] * v, t[2] * v));
  }, 0, 600));
}

export function cidade(im, est) {
  const T = (im.texLlan ||= {}); T.cidade ||= texCidade(); const mat = (im.matCidade ||= new THREE.MeshLambertMaterial({ map: T.cidade, vertexColors: true })), malhas = predios(im, est, mat);
  // está dentro de um prédio, ou a menos de `folga` m dele?
  const caixa = est._contornos.map((P) => [Math.min(...P.map((p) => p[0])), Math.max(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[1]))]);
  const noPredio = (x, z, folga) => est._contornos.some((P, k) => x > caixa[k][0] - folga && x < caixa[k][1] + folga && z > caixa[k][2] - folga && z < caixa[k][3] + folga && (dentro(P, x, z) || dentro(P, x - folga, z) || dentro(P, x + folga, z) || dentro(P, x, z - folga) || dentro(P, x, z + folga)));
  return [...malhas, ...caixas(im, est, mat), ...rua(im, est, noPredio)];
}
