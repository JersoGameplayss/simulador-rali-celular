// Carro parado do público, visto de perto: um hatch compacto qualquer, sem marca, de 3,9 m. A lataria é uma pele esticada por cima de uma
// dúzia de seções; a cor de cada carro vem na instância e multiplica a do vértice (branco: lataria).
import * as THREE from 'three';

const LATA = [1, 1, 1], VIDRO = [0.045, 0.055, 0.065], PRETO = [0.03, 0.03, 0.033], BORRACHA = [0.022, 0.022, 0.024], RODA = [0.42, 0.43, 0.45];
// seções da frente para trás: [x, meia largura, altura da cintura, altura do alto, meia largura do alto]
const SEC = [[1.97, 0.62, 0.52, 0.54, 0.50], [1.93, 0.74, 0.62, 0.65, 0.60], [1.74, 0.815, 0.735, 0.78, 0.66], [1.36, 0.838, 0.82, 0.885, 0.69], [0.98, 0.845, 0.885, 0.955, 0.70], [0.24, 0.85, 0.925, 1.40, 0.575], [-0.42, 0.85, 0.945, 1.465, 0.585], [-1.06, 0.845, 0.965, 1.445, 0.575], [-1.50, 0.835, 0.975, 1.375, 0.555], [-1.80, 0.805, 0.955, 1.01, 0.635], [-1.90, 0.775, 0.72, 0.745, 0.63], [-1.93, 0.70, 0.48, 0.50, 0.58]];

export function geoCarroParado() {
  const pos = [], nor = [], cor = [], n = SEC.length, solto = (a, b, c, N, k) => { for (const [p, q] of [[a, N], [b, N], [c, N]]) { pos.push(...p); nor.push(...q); cor.push(...k); } };
  // a pele: por seção, de um lado ao outro, de baixo para cima e por cima
  const linha = ([x, w, yc, ya, wa]) => { const m = [[w * 0.93, 0.21], [w * 0.99, 0.36], [w, 0.55 * yc + 0.12], [w * 0.985, yc], [w * 0.93, yc + Math.min(0.02, (ya - yc) * 0.4)], [wa, ya - Math.min(0.05, (ya - yc) * 0.5)], [wa * 0.86, ya - 0.006], [0, ya + 0.014]]; return [...m.map(([z, y]) => [x, y, z]), ...m.slice(0, -1).reverse().map(([z, y]) => [x, y, -z])]; };
  const G = SEC.map(linha), M = G[0].length, N = G.map((L) => L.map(() => [0, 0, 0]));
  const vet = (a, b, c) => { const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; }, um = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < M - 1; j++) { const v = um(vet(G[i][j], G[i][j + 1], G[i + 1][j])), w = um(vet(G[i + 1][j + 1], G[i + 1][j], G[i][j + 1])); for (const [a, b, q] of [[i, j, v], [i, j + 1, v], [i + 1, j, v], [i + 1, j + 1, w], [i + 1, j, w], [i, j + 1, w]]) for (let k = 0; k < 3; k++) N[a][b][k] += q[k]; }
  const vidro = (i, j) => { const t = Math.min(j, M - 2 - j); if (i === 4) return t >= 5; if (i === 8) return t >= 5; return t === 4 && i >= 5 && i <= 7; };        // para-brisa, vigia e janelas
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < M - 1; j++) {
    const V = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], t = Math.min(j, M - 2 - j), k = vidro(i, j) ? VIDRO : t === 0 ? PRETO : t === 4 && (i === 4 || i === 8) ? PRETO : LATA;
    for (const q of [0, 1, 2, 0, 2, 3]) { const [a, b] = V[q]; pos.push(...G[a][b]); nor.push(...um(N[a][b])); cor.push(...k); }
  }
  // as duas pontas, os faróis, as lanternas, as placas e a grade
  const chapa = (P, k) => { const v = um(vet(P[0], P[1], P[2])); solto(P[0], P[1], P[2], v, k); solto(P[0], P[2], P[3], v, k); }, atras = (x, z0, z1, y0, y1, k) => chapa([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], k), frente = (x, z0, z1, y0, y1, k, dx = 0) => chapa([[x, y0, z1], [x, y0, z0], [x - dx, y1, z0], [x - dx, y1, z1]], k);
  for (const [L, s] of [[G[0], 1], [G[n - 1], -1]]) for (let j = 1; j < M - 1; j++) (s > 0 ? solto(L[0], L[j + 1], L[j], [1, 0, 0], j < 2 || j > M - 3 ? PRETO : LATA) : solto(L[0], L[j], L[j + 1], [-1, 0, 0], j < 2 || j > M - 3 ? PRETO : LATA));
  frente(1.985, -0.46, 0.46, 0.26, 0.38, PRETO); frente(1.985, -0.34, 0.34, 0.455, 0.505, PRETO); frente(1.99, -0.2, 0.2, 0.385, 0.45, [0.6, 0.6, 0.58]); atras(-1.945, -0.2, 0.2, 0.40, 0.49, [0.6, 0.6, 0.58]); atras(-1.94, -0.52, 0.52, 0.24, 0.34, PRETO);
  for (const s of [1, -1]) {
    const Z = (a, b) => (s > 0 ? [a, b] : [-b, -a]); frente(1.955, ...Z(0.47, 0.70), 0.545, 0.635, [0.72, 0.75, 0.78], 0.05); atras(-1.915, ...Z(0.52, 0.74), 0.63, 0.86, [0.34, 0.018, 0.014]);
    const lado = (P, k) => chapa(s > 0 ? P : [P[1], P[0], P[3], P[2]], k), z = (y) => s * (0.853 - 0.02 * Math.abs(y - 0.6));
    // colunas, frisos das portas, retrovisor e maçaneta
    for (const [x, w] of [[-0.40, 0.045], [-1.14, 0.05]]) lado([[x - w, 0.955, s * 0.812], [x + w, 0.955, s * 0.812], [x + w, 1.40, s * 0.622], [x - w, 1.40, s * 0.622]], x > -1 ? PRETO : LATA);
    for (const x of [0.62, -0.42, -1.02]) lado([[x - 0.007, 0.34, z(0.34)], [x + 0.007, 0.34, z(0.34)], [x + 0.007, 0.92, z(0.92)], [x - 0.007, 0.92, z(0.92)]], [0.08, 0.08, 0.08]);
    for (const x of [-0.22, -0.86]) lado([[x - 0.07, 0.80, s * 0.862], [x + 0.07, 0.80, s * 0.862], [x + 0.07, 0.83, s * 0.862], [x - 0.07, 0.83, s * 0.862]], PRETO);
    { const x = 0.60, a = s * 0.84, b = s * 1.0; chapa(s > 0 ? [[x, 0.93, a], [x, 0.93, b], [x, 1.07, b], [x, 1.07, a]] : [[x, 0.93, b], [x, 0.93, a], [x, 1.07, a], [x, 1.07, b]], [0.10, 0.10, 0.11]); chapa(s > 0 ? [[x + 0.1, 0.93, b], [x + 0.1, 0.93, a], [x + 0.1, 1.05, a], [x + 0.1, 1.05, b]] : [[x + 0.1, 0.93, a], [x + 0.1, 0.93, b], [x + 0.1, 1.05, b], [x + 0.1, 1.05, a]], LATA); }
    // rodas: a caixa escura, o pneu e o aro
    for (const cx of [1.26, -1.24]) { const K = 14, p = (r, k, y = s * 0.862) => [cx + r * Math.cos(k / K * 6.2832), 0.295 + r * Math.sin(k / K * 6.2832), y]; for (let k = 0; k < K; k++) { const T = (a, b, c, q) => (s > 0 ? solto(a, b, c, [0, 0, 1], q) : solto(a, c, b, [0, 0, -1], q)); if (p(0.36, k)[1] > 0.2) T([cx, 0.295, s * 0.856], p(0.365, k, s * 0.856), p(0.365, k + 1, s * 0.856), PRETO); T([cx, 0.295, s * 0.866], p(0.295, k, s * 0.866), p(0.295, k + 1, s * 0.866), BORRACHA); T([cx, 0.295, s * 0.862], p(0.195, k, s * 0.872), p(0.195, k + 1, s * 0.872), k % 2 ? RODA : RODA.map((v) => v * 0.45)); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); return g;
}
