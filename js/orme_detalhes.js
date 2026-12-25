// O miúdo da Marine Drive: as cabras brancas do Great Orme, as linhas gastas da beira, o ARAF/SLOW pintado no chão, as placas,
// as caixas de areia, os bancos dos mirantes, o farol e os grupinhos de torcedores no barranco. No sentido de ida, S em m.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { Malha, sorteio, alturaDoChao } from './beira.js';
import { figura, soma, malha, ida } from './llandudno_rua.js';
import { GENTE } from './texturas_gente.js';
import { texMorro } from './texturas_orme.js';

const cel = (k, f = 0.004) => { const x = k % 4, y = Math.floor(k / 4); return [x / 4 + f, 1 - (y + 1) / 2 + f, (x + 1) / 4 - f, 1 - y / 2 - f]; };
const [CABRA, PASTA, ARAF, DIVISA, PEDRAS, AREIA, ZEBRA, LISO] = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => cel(k)), BRANCO = [1, 1, 1], TINTA = [0.62, 0.61, 0.57], AMARELO = [0.62, 0.46, 0.1];
export const FAROL = [-1432, -2262];                 // o prédio do farol, 22 m abaixo da estrada, na beira do penhasco

// Linha pintada no asfalto a `d` m do eixo, gasta em alguns pedaços
function linhas(im, est, I, M) {
  const uv = [LISO[0] + 0.05, LISO[1] + 0.05, LISO[0] + 0.06, LISO[1] + 0.06];
  const risca = (S0, S1, d, larg, cor, gasto) => { let ant = null; for (let S = S0; S <= S1; S += 2) { const D = typeof d === 'function' ? d(S) : d, a = I.pista(S, D - larg / 2), b = I.pista(S, D + larg / 2); if (ant && ruido2(S / 9, D * 3, 77) > gasto) { const v = 0.85 + 0.25 * ruido2(S / 5, D, 78), q = [ant[0], ant[1], b, a]; const cima = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) < 0 ? q : [q[1], q[0], q[3], q[2]]; M.quad(...cima, cor.map((c) => c * v), uv); } ant = [a, b]; } };
  const beira = (l, f) => (S) => l * (I.meia(S) - f);
  for (const [a, b] of [[560, 900], [1180, 1420], [1960, 2230], [2700, 2960], [3180, 3560], [4060, 4330], [5180, 5420], [5930, 6120], [6500, 6780]]) risca(a, b, beira(1, 0.22), 0.1, TINTA, -0.35);
  for (const [a, b] of [[3240, 3480], [4120, 4280], [6000, 6090]]) risca(a, b, beira(-1, 0.25), 0.1, TINTA, -0.2);
  for (const l of [-1, 1]) for (const f of [0.22, 0.4]) { risca(6990, 7300, beira(l, f), 0.07, AMARELO, -0.6); risca(7300, 7530, beira(l, f), 0.07, AMARELO, -0.5); risca(236, 300, beira(l, f), 0.07, AMARELO, -0.4); }
  // ARAF / SLOW, para quem vem no sentido do trânsito, que é o contrário do da especial
  for (const S of [1010, 2330, 3610, 4560, 5480, 6300, 6900]) { const a = 1.05, q = [[S + 4.6, a], [S + 4.6, -a], [S, -a], [S, a]].map(([t, d]) => I.pista(t, d)); M.quad(...q, [0.8, 0.79, 0.75], ARAF); const n = M.nor.length; for (let k = n - 18; k < n; k += 3) { M.nor[k] = 0; M.nor[k + 1] = 1; M.nor[k + 2] = 0; } }
}

function placas(im, est, I, M, r) {
  const e = [LISO[0] + 0.05, LISO[1] + 0.1, LISO[0] + 0.1, LISO[1] + 0.2], sentido = est.invertido ? -1 : 1;
  const placa = (S, d, alt, w, h, uv, base = null) => {                 // de frente para quem vem neste sentido
    const p = I.ponto(S, d), q = I.ponto(S - 14 * sentido, 0), l = Math.hypot(q[0] - p[0], q[2] - p[2]), nx = (q[0] - p[0]) / l, nz = (q[2] - p[2]) / l, y = (base ?? p[1]) + alt, a = [p[0] - nz * w / 2, p[2] + nx * w / 2], b = [p[0] + nz * w / 2, p[2] - nx * w / 2], sm = 1 - 0.45 * I.sombra(S, d, 1.5), c = [sm, sm, sm];
    M.quad([a[0], y - h / 2, a[1]], [b[0], y - h / 2, b[1]], [b[0], y + h / 2, b[1]], [a[0], y + h / 2, a[1]], c, uv); M.quad([b[0] - nx * 0.03, y - h / 2, b[1] - nz * 0.03], [a[0] - nx * 0.03, y - h / 2, a[1] - nz * 0.03], [a[0] - nx * 0.03, y + h / 2, a[1] - nz * 0.03], [b[0] - nx * 0.03, y + h / 2, b[1] - nz * 0.03], [0.35 * sm, 0.36 * sm, 0.38 * sm], uv);
    const T = new Malha(); T.caixa(-0.035, 0.035, 0, y - p[1] + (h > 0.7 ? 0.1 : 0), -0.035, 0.035, [0.36 * sm, 0.37 * sm, 0.38 * sm]); solta(M, T, p[0] - nx * 0.06, p[1], p[2] - nz * 0.06, Math.atan2(nx, nz), e);
  };
  // divisas por fora das curvas mais fechadas
  for (let S = 540; S < 7120; S++) {
    const s = Math.round(I.st(S)), k = est.kap[s]; if (Math.abs(k) < 1 / 38) continue; let f = S; while (f < 7120 && Math.abs(est.kap[Math.round(I.st(f))]) > 1 / 60) f++;
    const fora = -Math.sign(k) * (est.invertido ? -1 : 1), giraDir = (est.kap[s] > 0), n = clamp(Math.round((f - S) / 9), 2, 4);      // kap > 0: vira para a direita
    for (let j = 0; j < n; j++) { const q = S + (f - S) * (j + 0.7) / (n + 0.4), o = I.muro(q, fora), d = o ? o + 0.62 : I.meia(q) + 1.15, uv = giraDir ? DIVISA : [DIVISA[2], DIVISA[1], DIVISA[0], DIVISA[3]], base = o ? I.ponto(q, fora * (o - 0.4))[1] : null; placa(q, fora * d, o ? 1.72 : 1.25, 1.0, 0.56, [uv[0], uv[1] + 0.11, uv[2], uv[3] - 0.11], base); }
    S = f + 40;
  }
  for (const S of est.invertido ? [6640, 4350, 2250] : [610, 2420, 4480]) placa(S, I.meia(S) + 1.0, 2.05, 0.72, 0.66, PEDRAS);
  // caixas de areia para o gelo, no pé do barranco
  for (const S of [690, 1890, 3020, 4210, 5330, 6420]) { const T = new Malha(), d = I.meia(S) + 0.95, p = I.ponto(S, d), sm = 1 - 0.4 * I.sombra(S, d, 0.5), c = [sm, sm, sm]; const q = I.ponto(S, 0), g = Math.atan2(q[0] - p[0], q[2] - p[2]); T.caixa(-0.55, 0.55, 0, 0.62, -0.32, 0.32, c); T.quad([-0.6, 0.6, 0.37], [0.6, 0.6, 0.37], [0.6, 0.78, -0.37], [-0.6, 0.78, -0.37], c.map((v) => v * 1.06), AREIA); solta(M, T, p[0], p[1] - 0.05, p[2], g, null, AREIA); }
}

// Junta a peça girada; `uv`: um ponto liso da folha, ou o quadro inteiro
function solta(M, T, x, y, z, g, uv, quadro) {
  const c = Math.cos(g), s = Math.sin(g);
  for (let k = 0; k < T.pos.length; k += 3) { const a = T.pos[k], b = T.pos[k + 2]; M.pos.push(x + a * c + b * s, y + T.pos[k + 1], z - a * s + b * c); M.nor.push(T.nor[k] * c + T.nor[k + 2] * s, T.nor[k + 1], -T.nor[k] * s + T.nor[k + 2] * c); }
  M.cor.push(...T.cor); for (let k = 0; k < T.uv.length; k += 2) { const [u, v] = [T.uv[k], T.uv[k + 1]]; if (quadro) M.uv.push(quadro[0] + (quadro[2] - quadro[0]) * clamp(u, 0, 1), quadro[1] + (quadro[3] - quadro[1]) * clamp(v, 0, 1)); else M.uv.push(uv[0] + (uv[2] - uv[0]) * clamp(u, 0, 1), uv[1] + (uv[3] - uv[1]) * clamp(v, 0, 1)); }
}

// Cabras em rebanhos pequenos na encosta: figura de lado, virada para a estrada
function cabras(im, est, I, M, r) {
  for (const S0 of [760, 1530, 2080, 2890, 3760, 4640, 5260, 6250]) for (let k = 0, n = 3 + Math.floor(r() * 5); k < n; k++) {
    const S = S0 + (r() - 0.5) * 46, L = est.folgaLado(clamp(Math.round(I.st(S)), 0, est.n - 1), est.invertido ? -1 : 1), d = I.meia(S) + 4 + r() * 26; if (d > L - 2) continue;
    const p = I.ponto(S, d), q = I.ponto(S, d + 1), b = I.ponto(S, d - 1); if (Math.abs(q[1] - b[1]) > 2.2) continue;            // no paredão, não
    const o = I.ponto(S, 0), g = Math.atan2(o[0] - p[0], o[2] - p[2]) + (r() - 0.5) * 0.5, e = (0.95 + 0.35 * r()) * (r() < 0.25 ? 0.62 : 1), dx = 0.75 * e * Math.cos(g), dz = -0.75 * e * Math.sin(g), v = 1.0 - 0.42 * I.sombra(S, d, 0.6), uv = r() < 0.55 ? PASTA : CABRA, m = r() < 0.5;
    M.quad([p[0] - dx, p[1] - 0.08, p[2] - dz], [p[0] + dx, p[1] - 0.08, p[2] + dz], [p[0] + dx, p[1] + 1.42 * e, p[2] + dz], [p[0] - dx, p[1] + 1.42 * e, p[2] - dz], [v, v, v * 0.97], m ? [uv[2], uv[1], uv[0], uv[3]] : uv); const n2 = M.nor.length; for (let j = n2 - 18; j < n2; j += 3) { M.nor[j] = 0; M.nor[j + 1] = 1; M.nor[j + 2] = 0; }
  }
}

// Torcedores no barranco, atrás da faixa zebrada, e um fiscal em cada grupo
function torcida(im, est, I, M, G, r) {
  const onde = [], e = [LISO[0] + 0.05, LISO[1] + 0.1, LISO[0] + 0.1, LISO[1] + 0.2];
  for (const [S0, comp, quantos] of [[600, 26, 14], [1000, 22, 10], [1480, 30, 18], [2120, 24, 10], [2560, 26, 14], [3340, 34, 22], [3900, 22, 9], [4400, 26, 12], [4990, 40, 26], [5560, 24, 12], [6080, 28, 16], [6560, 24, 11], [6800, 40, 22]]) {
    // o ponto mais manso do lado de dentro perto dali
    let melhor = null; for (let S = S0 - 90; S <= S0 + 90; S += 6) { const w = I.meia(S), h1 = I.ponto(S, w + 3)[1] - I.pista(S, 0)[1], h2 = I.ponto(S, w + 7)[1] - I.pista(S, 0)[1], nota = Math.abs(h1 - 1.0) + 0.6 * Math.abs(h2 - h1) + Math.abs(S - S0) / 120; if (!I.muro(S, 1) && (!melhor || nota < melhor[0])) melhor = [nota, S, h2 - h1]; }
    if (!melhor || melhor[0] > 3.6) continue; const C = melhor[1]; onde.push(C);
    for (let k = 0; k < quantos; k++) { const S = C + (r() - 0.5) * comp, d = I.meia(S) + 3.1 + Math.abs(r() + r() - 0.6) * 3.4, p = I.ponto(S, d), o = I.ponto(S, 0), v = (1.02 - 0.42 * I.sombra(S, d, 1.2)) * (0.8 + 0.24 * r()); figura(G, p[0], p[1] - 0.05, p[2], Math.atan2(o[0] - p[0], o[2] - p[2]) + (r() - 0.5) * 0.7, 0.94 + 0.12 * r(), Math.floor(r() * GENTE.n), r() < 0.5, [v, v, v]); }
    // o fiscal, de colete, no passeio do outro lado, encostado no muro
    { const S = C - comp / 2 - 6, o = I.muro(S, -1), d = -(o ? o - 0.55 : I.meia(S) + 1.6), p = I.ponto(S, d), q = I.ponto(S, 0), v = 1.02 - 0.42 * I.sombra(S, d, 1.2); figura(G, p[0], p[1] - 0.02, p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), 1, 6, false, [v, v, v]); }
    let ant = null; for (let S = C - comp / 2 - 1; S <= C + comp / 2 + 1; S += 3) { const p = I.ponto(S, I.meia(S) + 2.5), v = 1 - 0.4 * I.sombra(S, I.meia(S) + 2.5, 0.7); { const T = new Malha(); T.caixa(-0.02, 0.02, -0.2, 0.98, -0.02, 0.02, [0.5 * v, 0.36 * v, 0.22 * v]); solta(M, T, p[0], p[1], p[2], 0, e); } if (ant) for (const f of [0, 1]) { const [a, b] = f ? [p, ant] : [ant, p]; M.quad([a[0], a[1] + 0.84, a[2]], [b[0], b[1] + 0.84, b[2]], [b[0], b[1] + 0.92, b[2]], [a[0], a[1] + 0.92, a[2]], [v, v, v], [ZEBRA[0], ZEBRA[1], ZEBRA[2], ZEBRA[1] + 0.05]); } ant = p; }
  }
  // na largada, dos dois lados
  for (const l of [-1, 1]) for (let k = 0; k < 26; k++) { const S = 48 + r() * 74, d = l * (I.meia(S) + 3.4 + (r() + r()) * 1.6), p = I.ponto(S, d), q = I.ponto(S, 0), v = 0.8 + 0.24 * r(); if (l > 0 && I.muro(S, 1) && Math.abs(d) < I.muro(S, 1) + 0.6) continue; figura(G, p[0], p[1] - 0.04, p[2], Math.atan2(q[0] - p[0], q[2] - p[2]) + (r() - 0.5) * 0.7, 0.94 + 0.12 * r(), Math.floor(r() * GENTE.n), r() < 0.5, [v, v, v]); }
  im.torcidaOrme = onde;
}

// Bancos virados para o mar, no passeio, nos pontos de vista
function bancos(im, est, I, M) {
  const e = [LISO[0] + 0.05, LISO[1] + 0.1, LISO[0] + 0.1, LISO[1] + 0.2], T = new Malha(), p = [0.3, 0.2, 0.12], f = [0.12, 0.13, 0.13];
  for (const z of [-0.18, 0, 0.18]) T.caixa(-0.8, 0.8, 0.43, 0.47, z - 0.07, z + 0.07, p); for (const y of [0.6, 0.78]) T.caixa(-0.8, 0.8, y, y + 0.12, -0.27, -0.23, p); for (const x of [-0.65, 0.65]) { T.caixa(x - 0.03, x + 0.03, 0, 0.44, -0.2, 0.2, f); T.caixa(x - 0.03, x + 0.03, 0.4, 0.9, -0.27, -0.22, f); }
  for (const S of [1660, 2480, 3300, 3700, 4060, 4900, 5080, 5700, 6340]) { const o = I.muro(S, -1); if (!(o > I.meia(S) + 1.1)) continue; const b = I.ponto(S, -(o - 0.75)), a = I.ponto(S, -(o + 6)); solta(M, T, b[0], b[1] + 0.05, b[2], Math.atan2(a[0] - b[0], a[2] - b[2]), e); }
}

// Farol do Great Orme (1862): um fortim de pedra clara, com ameias, e a lanterna envidraçada na frente, voltada para o mar
function farol(im, est, chao, M) {
  const e = [LISO[0] + 0.05, LISO[1] + 0.1, LISO[0] + 0.1, LISO[1] + 0.2], T = new Malha(), p = [0.78, 0.75, 0.66], s = p.map((v) => v * 0.9), v = [0.08, 0.1, 0.12];
  T.caixa(-10.5, 10.5, -6, 8.2, -7.2, 7.2, p); T.caixa(-14, -10.5, -6, 5.6, -5, 5, s); T.caixa(10.5, 16, -6, 6.0, -5.4, 3.4, s); T.caixa(-4.4, 4.4, -6, 9.6, 7.2, 9.4, p);
  const ameias = (x0, x1, z0, z1, y) => { for (let x = x0; x < x1 - 0.5; x += 1.9) for (const z of [z0, z1]) T.caixa(x, x + 1.05, y, y + 0.8, z - 0.25, z + 0.25, p); for (let z = z0; z < z1 - 0.5; z += 1.9) for (const x of [x0, x1]) T.caixa(x - 0.25, x + 0.25, y, y + 0.8, z, z + 1.05, p); }; ameias(-10.5, 10.5, -7.2, 7.2, 8.2); ameias(10.5, 16, -5.4, 3.4, 6.0);
  for (let x = -8; x < 9; x += 3.2) for (const y of [1.4, 5]) for (const z of [-7.25, 7.25]) T.caixa(x - 0.55, x + 0.55, y, y + 1.7, z - 0.03, z + 0.03, v); T.caixa(-3.4, 3.4, 1.2, 4.6, 9.38, 9.46, v); T.caixa(-3.7, 3.7, 4.6, 5.0, 9.2, 9.8, p);
  const [x, z] = FAROL; solta(M, T, x, chao(x, z), z, Math.PI + 0.42, e);
}

export function detalhes(im, est) {
  const T = (im.texDetalhe ||= texMorro()), Mt = (im.matDetalhe ||= { solido: new THREE.MeshLambertMaterial({ map: T, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }), chao: new THREE.MeshLambertMaterial({ map: T, vertexColors: true, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2 }) });
  const I = ida(im, est), r = sorteio(est.semente % 8000 + 19), L = new Malha(), M = new Malha(), G = new Malha(), F = new Malha();
  linhas(im, est, I, L); placas(im, est, I, M, r); cabras(im, est, I, M, r); torcida(im, est, I, M, G, r); bancos(im, est, I, M); farol(im, est, I.chao, F);
  return [...pedacos(L, 240).map((m) => malha(m, Mt.chao, 420, 1)), ...pedacos(M, 240).map((m) => malha(m, Mt.solido, 420, 1)), ...pedacos(G, 240).map((m) => malha(m, im.matRua.publico, 330, 1)), malha(F, Mt.solido, 2200)];
}

// Divide a malha em pedaços de `lado` m, para a câmera só desenhar os que vê
function pedacos(M, lado) {
  const P = new Map();
  for (let k = 0; k < M.pos.length; k += 9) { const c = `${Math.floor(M.pos[k] / lado)},${Math.floor(M.pos[k + 2] / lado)}`; if (!P.has(c)) P.set(c, new Malha()); const Q = P.get(c), v = k / 3; Q.pos.push(...M.pos.slice(k, k + 9)); Q.nor.push(...M.nor.slice(k, k + 9)); Q.cor.push(...M.cor.slice(k, k + 9)); Q.uv.push(...M.uv.slice(2 * v, 2 * v + 6)); }
  return [...P.values()];
}
