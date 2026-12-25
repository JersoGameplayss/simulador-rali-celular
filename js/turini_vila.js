// Col de Turini: as construções. As de perto da estrada têm o contorno do mapa do IGN, e a altura, o feitio do telhado e a cor dele medidos no laser e na
// foto aérea (ver `predios` em ferramentas/turini.py); as de longe são caixas com telhado. As fachadas são de casas da região: reboco colorido, persianas e
// pedra em La Bollène, varandas de madeira no passo. O que fica na beira da estrada está em turini_rua.js.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { sorteio } from './beira.js';
import { Pedra, quadro, caixote } from './turini_muros.js';
import { noTracado } from './turini.js';
import { rua } from './turini_rua.js';

const q4 = (k, f = 0.004) => { const x = k % 4, y = Math.floor(k / 4); return [x / 4 + f, 1 - (y + 1) / 4 + f, (x + 1) / 4 - f, 1 - y / 4 - f]; };
const [REBOCO, ABERTA, FECHADA, JANELINHA, PORTA, PORTAO, VITRINE, PEDRA, TELHA, , VARANDA, TABUAS, CHALE, BEIRAL, LONGE, FORRO] = Array.from({ length: 16 }, (_, k) => q4(k));
const linear = (L) => L.map((h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; });
const VILA = linear([0xe6c596, 0xe0a987, 0xeed8ae, 0xd9b27c, 0xdc9f88, 0xf0e4c8, 0xcdbda0, 0xe8cf9c, 0xd8c3a8]), CLARAS = linear([0xf2efe8, 0xe9e4d8, 0xf0e8d6]), LISA = [1, 1, 1];
export const PASSO = 15150;                      // daqui para cima, os hotéis e chalés do passo, em m do traçado de ida

/** A cor que a foto aérea dá a um telhado (três letras em base 16), para tingir a textura cinza. */
const daFoto = (h, ganho) => { const c = new THREE.Color().setRGB(...[0, 1, 2].map((k) => parseInt(h[k], 16) / 15), THREE.SRGBColorSpace); return [c.r * ganho, c.g * ganho, c.b * ganho]; };

// Contorno afastado de d m para fora
function abre(P, d, sinal) {
  const N = P.length, fora = P.map((a, k) => { const b = P[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [sinal * (b[1] - a[1]) / l, -sinal * (b[0] - a[0]) / l]; });
  return P.map((p, k) => { const m = fora[(k + N - 1) % N], n = fora[k], f = d / Math.max(0.5, 1 + m[0] * n[0] + m[1] * n[1]); return [p[0] + (m[0] + n[0]) * f, p[1] + (m[1] + n[1]) * f]; });
}

// A parte do contorno em que f(x, z) >= 0
function recorta(P, f) {
  const Q = [];
  for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], u = f(a), v = f(b); if (u >= 0) Q.push(a); if ((u >= 0) !== (v >= 0)) { const t = u / (u - v); Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
  return Q;
}

function predios(im, est, mats) {
  const r = sorteio(est.semente % 4400 + 57), regioes = new Map(), dica = { i: 0 }; est._contornos = []; im.chamines = [];
  est.predios.forEach((q, n) => {
    const [chao, beiral, cume, vis] = q, P = []; for (let k = 4; k < q.length; k += 2) P.push([q[k], q[k + 1]]);
    const t = est.telhados.slice(8 * n, 8 * n + 8), tipo = +t[0], rumo = parseInt(t.slice(1, 4), 16) * Math.PI / 360, desvio = clamp((parseInt(t[4], 16) - 8) / 8, -0.6, 0.6), N = P.length;
    let area = 0; P.forEach((a, k) => { const b = P[(k + 1) % N]; area += (a[0] * b[1] - b[0] * a[1]) / 2; }); const sinal = area > 0 ? 1 : -1, tam = Math.abs(area); est._contornos.push(P);
    const mx = P.reduce((v, p) => v + p[0], 0) / N, mz = P.reduce((v, p) => v + p[1], 0) / N, L = est._localizar(mx, mz, dica), S = noTracado(est, L.i), passo = S > PASSO, vila = S > 3250 && S < 4080, sm = est.sombraEm(L.i, L.d);
    const k0 = `${Math.floor(mx / 330)},${Math.floor(mz / 330)}`; if (!regioes.has(k0)) regioes.set(k0, [new Pedra(), new Pedra(), new Pedra()]); const [M, T, F] = regioes.get(k0);
    let base = chao; for (const a of P) { const l = est._localizar(a[0], a[1], dica); if (Math.abs(l.d) < 90) base = Math.min(base, est.alturaSD(l.i, l.u, l.d, false)); } base = Math.max(base - 0.3, chao - 9);
    // o telhado: a altura dele em cada ponto
    const ux = Math.cos(rumo), uz = Math.sin(rumo), aba = passo ? 0.85 : tam < 26 ? 0.2 : 0.42, chapa = passo || (!vila && r() < 0.35), E = 0.16; let alto, corta = null;
    const faixa = (vx, vz) => { let a = 1e9, b = -1e9; for (const p of P) { const w = p[0] * vx + p[1] * vz; a = Math.min(a, w); b = Math.max(b, w); } return [a, b]; };
    if (tipo === 1) { const [a, b] = faixa(-uz, ux), meia = (b - a) / 2, qr = (a + b) / 2 + desvio * meia, cai = (cume - beiral) / (meia * (1 + Math.abs(desvio))); corta = (p) => -p[0] * uz + p[1] * ux - qr; alto = (p) => chao + cume - cai * Math.abs(corta(p)); }
    else if (tipo === 2) { const [a, b] = faixa(ux, uz); alto = (p) => chao + beiral + (cume - beiral) * (p[0] * ux + p[1] * uz - a) / (b - a); }
    else alto = () => chao + beiral;
    // as paredes
    const pedra = !passo && r() < (vila ? 0.2 : 0.55), cor = pedra ? [0.98, 0.95, 0.9] : passo ? CLARAS[Math.floor(r() * 3)] : (vila ? VILA : [...VILA.slice(5), ...CLARAS])[Math.floor(r() * (vila ? 9 : 7))], bico = passo ? TABUAS : pedra ? PEDRA : REBOCO, corBico = passo ? [0.9, 0.86, 0.8] : cor; let comPorta = -1, nota = 0;
    const lados = P.map((a, k) => { const b = P[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-3, nx = sinal * (b[1] - a[1]) / l, nz = -sinal * (b[0] - a[0]) / l, rx = est.px[L.i] - (a[0] + b[0]) / 2, rz = est.pz[L.i] - (a[1] + b[1]) / 2, frente = (rx * nx + rz * nz) / (Math.hypot(rx, rz) || 1), v = vis >> k & 1; if (v && l > 2.6 && l * (0.4 + frente) > nota) { nota = l * (0.4 + frente); comPorta = k; } return { a, b, l, nx, nz, frente, v }; });
    lados.forEach(({ a, b, l, nx, nz, frente, v }, k) => {
      if (!v || l < 0.25) return;
      const dir = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx > 0, I = dir ? a : b, J = dir ? b : a, vx = (J[0] - I[0]) / l, vz = (J[1] - I[1]) / l, W = (x, y, f = 0) => [I[0] + vx * x + nx * f, y, I[1] + vz * x + nz * f], teto = (x) => alto([I[0] + vx * x, I[1] + vz * x]) - E * 0.6;
      // a sombra que chega nesta parede, medida 2,5 m à frente dela (em cima da casa, o laser só vê o telhado)
      const fora = W(l / 2, 0, 2.5), Lf = est._localizar(fora[0], fora[2], dica), sf = est.sombraEm(Lf.i, Lf.d), yf = est.alturaSD(Lf.i, Lf.u, Lf.d, false), sol = (y) => clamp((sf - (y - yf)) / 2 + 0.2, 0, 1);
      const pano = (x0, x1, y0, y1, uv, c = cor, f = 0) => { if (x1 - x0 > 0.02 && y1 - y0 > 0.02) quadro(M, [W(x0, y0, f), W(x1, y0, f), W(x1, y1, f), W(x0, y1, f)], uv, c, sol); };
      const reto = Math.max(Math.min(teto(0), teto(l)), base + 1.6), H = reto - base, nA = Math.max(1, Math.round(H / 2.95)), nW = Math.max(1, Math.round(l / 2.9)), hA = H / nA, w = l / nW, simples = tam < 24 || l < 1.7, restaurante = passo && frente > 0.3 && tam > 150, varanda = passo && l > 6.5 && tam > 90 && (frente > 0.1 || nz > 0.5);
      for (let j = 0; j < nA; j++) for (let c = 0; c < nW; c++) {
        const terreo = j === 0 || base + j * hA < chao - 1, meio = c === nW >> 1; let uv = REBOCO;
        if (!simples && !(terreo && base + (j + 1) * hA < chao + 0.4)) {
          if (terreo && k === comPorta && restaurante) uv = VITRINE; else if (terreo && k === comPorta && meio) uv = r() < 0.3 && w > 2.5 ? PORTAO : PORTA;
          else { const s = r(); uv = passo ? (s < 0.8 ? CHALE : REBOCO) : s < 0.42 ? ABERTA : s < 0.62 ? FECHADA : s < 0.74 ? JANELINHA : REBOCO; }
        }
        const x0 = c * w, x1 = x0 + w, y0 = base + j * hA, y1 = y0 + hA;
        if (!pedra || uv === VITRINE) pano(x0, x1, y0, y1, uv, uv === VITRINE ? LISA : cor);
        else { pano(x0, x1, y0, y1, PEDRA); if (uv !== REBOCO) { const [a0, b0, a1, b1] = uv === PORTA || uv === PORTAO ? [0.06, 0, 0.94, 0.86] : [0.15, 0.16, 0.86, 0.84]; const U = [uv[0] + (uv[2] - uv[0]) * a0, uv[1] + (uv[3] - uv[1]) * b0, uv[0] + (uv[2] - uv[0]) * a1, uv[1] + (uv[3] - uv[1]) * b1]; pano(x0 + w * a0, x0 + w * a1, y0 + hA * b0, y0 + hA * b1, U, VILA[6], 0.03); } }
      }
      // o que sobra até o telhado: o triângulo da empena
      const X = [[0, teto(0)], [l, teto(l)]]; if (corta) { const u = corta(I), g = corta(J); if (u * g < 0) { const x = l * u / (u - g); X.splice(1, 0, [x, teto(x)]); } }
      for (let c = 0; c < X.length - 1; c++) { const [x0, y0] = X[c], [x1, y1] = X[c + 1]; if (Math.max(y0, y1) - reto < 0.03) continue; const du = (bico[2] - bico[0]), dv = (bico[3] - bico[1]), uv = (x, y) => [bico[0] + du * ((x / 3) % 1), bico[1] + dv * clamp((y - reto) / 3, 0, 1)], p = [[x0, reto - 0.02], [x1, reto - 0.02], [x1, Math.max(y1, reto)], [x0, Math.max(y0, reto)]].map(([x, y]) => { const [s, t2] = uv(Math.min(x, x0 + 2.95), y), g = W(x, y); return M.v(g[0], g[1], g[2], s, t2, corBico, sol(y)); }); M.quad(...p); }
      // fiadas de telha debaixo do beiral, na vila
      if (vila && !pedra && l > 3 && Math.abs(teto(0) - teto(l)) < 0.4 && frente > -0.4) { const y = Math.min(teto(0), teto(l)), m = Math.max(1, Math.round(l / 2.2)); for (let c = 0; c < m; c++) { const f = [l * c / m, l * (c + 1) / m]; quadro(M, [W(f[0], y - 0.34, 0.02), W(f[1], y - 0.34, 0.02), W(f[1], y + 0.02, 0.24), W(f[0], y + 0.02, 0.24)], BEIRAL, LISA, sol); } }
      // varandas de madeira nos hotéis
      if (varanda) for (let j = 1; j < Math.min(nA, 4); j++) {
        const y = base + j * hA, x0 = 0.4, x1 = l - 0.4, f = 1.15, m = Math.max(1, Math.round((x1 - x0) / 2.2)); if (y < chao + 1.8) continue;
        for (let c = 0; c < m; c++) { const u = x0 + (x1 - x0) * c / m, g = x0 + (x1 - x0) * (c + 1) / m; quadro(M, [W(u, y - 0.16, f), W(g, y - 0.16, f), W(g, y + 0.98, f), W(u, y + 0.98, f)], VARANDA, LISA, sol); quadro(M, [W(g, y - 0.16, f - 0.05), W(u, y - 0.16, f - 0.05), W(u, y + 0.98, f - 0.05), W(g, y + 0.98, f - 0.05)], VARANDA, [0.5, 0.5, 0.5], sol); }
        quadro(M, [W(x0, y, f), W(x1, y, f), W(x1, y, 0), W(x0, y, 0)], FORRO, LISA, sol, 0.6); quadro(M, [W(x0, y - 0.16, 0), W(x1, y - 0.16, 0), W(x1, y - 0.16, f), W(x0, y - 0.16, f)], FORRO, [0.5, 0.5, 0.5], sol);
        for (const [x, s] of [[x0, -1], [x1, 1]]) { const p = [W(x, y - 0.16, 0), W(x, y - 0.16, f), W(x, y + 0.98, f), W(x, y + 0.98, 0)]; quadro(M, s < 0 ? p : [p[1], p[0], p[3], p[2]], VARANDA, LISA, sol); }
      }
    });
    // o telhado, em uma ou duas águas, com a testeira e o forro
    const O = abre(P, aba, sinal), tinta = daFoto(t.slice(5), 1.45), D = chapa || tipo === 3 ? F : T, naSombra = clamp((sm - cume - 0.8) / 2.5, 0, 1), topo = () => naSombra, partes = corta ? [recorta(O, corta), recorta(O, (p) => -corta(p))] : [O];
    for (const Q of partes) {
      if (Q.length < 3) continue; const v = Q.map((p) => { const y = alto(p), a = p[0] * ux + p[1] * uz, b = (tipo === 1 ? 1.06 : 1) * (p[1] * ux - p[0] * uz); return D.v(p[0], y, p[1], tipo === 2 ? b / 2 : a / 2, tipo === 2 ? a / 2 : b / 2, tinta, topo(y), 1); }), w = Q.map((p) => { const y = alto(p) - E; return M.v(p[0], y, p[1], FORRO[0] + 0.24 * ((p[0] * 0.13) % 1 + 1) % 0.24, FORRO[1] + 0.1, [0.7, 0.7, 0.7], 1); });
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(Q.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const cw = (Q[b][0] - Q[a][0]) * (Q[c][1] - Q[a][1]) - (Q[b][1] - Q[a][1]) * (Q[c][0] - Q[a][0]) > 0; D.idx.push(v[a], cw ? v[c] : v[b], cw ? v[b] : v[c]); M.idx.push(w[a], cw ? w[b] : w[c], cw ? w[c] : w[b]); }
    }
    O.forEach((a, k) => {
      const b = O[(k + 1) % N], m = [a, b]; if (corta && corta(a) * corta(b) < 0) { const u = corta(a), g = corta(b), f = u / (u - g); m.splice(1, 0, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
      for (let c = 0; c < m.length - 1; c++) { const [p, g] = sinal > 0 ? [m[c + 1], m[c]] : [m[c], m[c + 1]]; quadro(M, [[p[0], alto(p) - E, p[1]], [g[0], alto(g) - E, g[1]], [g[0], alto(g) + 0.02, g[1]], [p[0], alto(p) + 0.02, p[1]]], passo ? TABUAS : REBOCO, passo ? [0.9, 0.86, 0.8] : tinta.map((v) => v * 0.42), topo); }
    });
    // chaminé (`im.chamines`: de onde sai a fumaça)
    if (tam > 45 && tipo !== 3 && r() < 0.8) { const f = 0.25 + 0.5 * r(), a = P[Math.floor(r() * N)], x = a[0] + (mx - a[0]) * (0.45 + 0.4 * f), z = a[1] + (mz - a[1]) * (0.45 + 0.4 * f), y = alto([x, z]), C = (X2, Y2, Z2) => [x + X2 * ux - Z2 * uz, Y2, z + X2 * uz + Z2 * ux], y1 = Math.max(y + 0.9, chao + cume + 0.45); caixote(M, C, -0.36, 0.36, y - 0.5, y1, -0.28, 0.28, pedra ? PEDRA : REBOCO, pedra ? cor : CLARAS[1], topo); caixote(M, C, -0.44, 0.44, y1, y1 + 0.1, -0.36, 0.36, REBOCO, [0.5, 0.42, 0.36], topo, 1); if (r() < 0.45) im.chamines.push([x, y1 + 0.2, z]); }
  });
  const malhas = [];
  for (const L of regioes.values()) L.forEach((M, k) => { if (M.idx.length) malhas.push(M.malha(mats[k], 'predio', 1900)); });
  return malhas;
}

// As outras casas do vale, em caixas de duas águas juntadas por região: parede, telhado com a cor da foto e a sombra dos morros
function caixas(im, est, mat) {
  if (!est.caixas) return [];
  const { n, b, cor } = est.caixas, R = new Map(), r = sorteio(83), sombra = im._sombraDoRelevo(est);
  for (let k = 0; k < n; k++) {
    const [qx, qz, qy, qh, qr, qa, qb] = b.subarray(7 * k, 7 * k + 7), x = qx / 4, z = qz / 4, y = qy / 10, H = qh / 10, c = Math.cos(qr / 1000), s = Math.sin(qr / 1000), A = qa / 20, B = qb / 20, k0 = `${Math.floor(x / 1000)},${Math.floor(z / 1000)}`; if (!R.has(k0)) R.set(k0, new Pedra()); const M = R.get(k0);
    const sobe = Math.min(1.6, 0.42 * B), e = H - sobe * 0.5, C = (u, v, w) => [x + u * c - w * s, y + v, z + u * s + w * c], sm = smoothstep(-8, 12, sombra(x, z) - y), T = () => sm, par = VILA[Math.floor(r() * 9)].map((v) => v * 0.94), tel = daFoto(cor.slice(3 * k, 3 * k + 3), 1.45), uv = H > 4.5 ? LONGE : [LONGE[0], LONGE[1] + 0.082, LONGE[2], LONGE[3] - 0.08];
    quadro(M, [C(-A, -2.5, B), C(A, -2.5, B), C(A, e, B), C(-A, e, B)], uv, par, T); quadro(M, [C(A, -2.5, -B), C(-A, -2.5, -B), C(-A, e, -B), C(A, e, -B)], uv, par, T);
    for (const l of [1, -1]) { const P = [C(l * A, -2.5, l * B), C(l * A, -2.5, -l * B), C(l * A, e, -l * B), C(l * A, e, l * B)]; quadro(M, P, REBOCO, par, T); quadro(M, [P[3], P[2], C(l * A, e + sobe, 0), C(l * A, e + sobe, 0)], REBOCO, par, T); }
    const a = A + 0.3, g = B + 0.3, f = e - 0.3 * sobe / B; quadro(M, [C(-a, f, g), C(a, f, g), C(a, e + sobe, 0), C(-a, e + sobe, 0)], TELHA, tel, T, 1); quadro(M, [C(a, f, -g), C(-a, f, -g), C(-a, e + sobe, 0), C(a, e + sobe, 0)], TELHA, tel, T, 1);
  }
  return [...R.values()].map((M) => M.malha(mat, 'casas', 3600));
}

export function lugares(im, est) {
  if (!est.telhados) return [];
  const mats = [im.matCasa, im.matTelha, im.matChapa];
  return [...predios(im, est, mats), ...caixas(im, est, im.matCasa), ...rua(im, est)];
}
