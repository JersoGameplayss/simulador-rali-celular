// Modelo 3D do Subaru Impreza sedã (GC8) de Grupo A, leve. A carroceria é uma
// malha só, puxada por seções transversais ao longo do carro: cada seção passa
// pelas linhas de caráter do carro (centro do teto e do capô, borda do teto e do
// capô, linha de cintura, o vinco do ombro, soleira e assoalho), com curvas
// suaves entre elas, e as caixas de roda recortadas com o forro preto por dentro.
// Para-brisa e vidro traseiro saem da mesma malha, separados por material. Os
// vidros laterais (com a coluna B e a borda inclinada da coluna C), o para-choque
// da frente (entrada de ar, faróis de neblina, placa), a traseira (lanternas que
// acendem ao frear, faixa refletiva, placa), os faróis e a grade, as frestas das
// portas e a pintura da 555 são decalques que seguem a malha. Medidas da ficha:
// 4,34 x 1,69 x 1,405 m (para-lamas alargados do Grupo A, 1,74 m), entre-eixos
// 2,52 m, cintura a 0,93 a 0,99 m e capô a 0,78 m na frente.
// Uns 19 mil triângulos e 23 malhas (8 delas das rodas); monta em uns 70 ms.

import * as THREE from 'three';
import { texDecalques, texAro } from './texturas.js';

const AZUL = 0x1546b0, PRETO = 0x111214, AZUL_CSS = '#1546b0';

// ---------- linhas de caráter: [X, valores...], X a partir do eixo dianteiro (frente +) ----------
// Curvas suaves entre os pontos (Hermite sem passar do ponto); 'q' no fim marca quina.
function curva(tab) {
  const n = tab.length, s = tab.map((r) => -r[0]), nv = tab[0].length - 1 - (typeof tab[0].at(-1) === 'string' ? 1 : 0);
  const val = (i, k) => tab[i][k + 1];
  const quina = (i) => typeof tab[i].at(-1) === 'string';
  const incl = (i, k) => (val(i + 1, k) - val(i, k)) / (s[i + 1] - s[i]);
  const tang = (i, k, lado) => { // lado -1: segmento à esquerda (anterior), +1: à direita
    if (i === 0) return incl(0, k);
    if (i === n - 1) return incl(n - 2, k);
    const a = incl(i - 1, k), b = incl(i, k);
    if (quina(i)) return lado < 0 ? a : b;
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  };
  return (X) => {
    const x = -X;
    if (x <= s[0]) return tab[0].slice(1, nv + 1);
    if (x >= s[n - 1]) return tab[n - 1].slice(1, nv + 1);
    let i = 0;
    while (x > s[i + 1]) i++;
    const h = s[i + 1] - s[i], t = (x - s[i]) / h, t2 = t * t, t3 = t2 * t;
    const r = [];
    for (let k = 0; k < nv; k++) {
      const m0 = tang(i, k, 1) * h, m1 = tang(i + 1, k, -1) * h;
      r.push((2 * t3 - 3 * t2 + 1) * val(i, k) + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * val(i + 1, k) + (t3 - t2) * m1);
    }
    return r;
  };
}

// centro do capô, do para-brisa, do teto, do vidro traseiro e da tampa do porta-malas (y).
// A frente é alta e arredondada (para-choque quase de pé até 0,56 m, faróis inclinados até o
// capô a 0,73 m); para-brisa e vidro traseiro retos, teto a 1,40 m, porta-malas curto e alto.
const CENTRO = curva([
  [0.905, 0.520], [0.901, 0.548], [0.895, 0.572], [0.885, 0.598], [0.870, 0.630], [0.85, 0.670], [0.83, 0.708],
  [0.81, 0.740], [0.79, 0.764], [0.77, 0.779], [0.73, 0.789], [0.66, 0.799], [0.40, 0.825], [0.00, 0.858], [-0.30, 0.880],
  [-0.62, 0.900, 'q'],
  [-1.38, 1.385, 'q'], [-1.55, 1.400], [-1.90, 1.407], [-2.25, 1.401], [-2.42, 1.385, 'q'], [-2.98, 1.066, 'q'],
  [-3.12, 1.058], [-3.30, 1.050], [-3.37, 1.046], [-3.405, 1.028], [-3.430, 0.990], [-3.448, 0.930], [-3.462, 0.830],
  [-3.475, 0.700],
]);
// borda do capô, coluna A, borda do teto, coluna C e borda do porta-malas (z, y)
const TOPO = curva([
  [0.905, 0.40, 0.515], [0.901, 0.50, 0.543], [0.895, 0.565, 0.566], [0.885, 0.615, 0.590], [0.870, 0.655, 0.621],
  [0.85, 0.690, 0.660], [0.83, 0.712, 0.697], [0.81, 0.722, 0.728], [0.79, 0.727, 0.751], [0.77, 0.729, 0.765], [0.73, 0.730, 0.775],
  [0.66, 0.730, 0.785], [0.40, 0.728, 0.808], [0.00, 0.724, 0.836], [-0.30, 0.720, 0.855], [-0.62, 0.714, 0.872, 'q'],
  [-1.38, 0.640, 1.352, 'q'], [-1.55, 0.630, 1.368], [-1.90, 0.626, 1.375], [-2.25, 0.628, 1.369], [-2.42, 0.636, 1.353, 'q'],
  [-2.98, 0.745, 1.035, 'q'], [-3.12, 0.748, 1.030], [-3.30, 0.742, 1.024], [-3.37, 0.735, 1.020], [-3.405, 0.722, 1.004],
  [-3.430, 0.705, 0.970], [-3.448, 0.682, 0.915], [-3.462, 0.640, 0.820], [-3.475, 0.560, 0.700],
]);
// alto do para-lama na frente; atrás da coluna A é a linha de cintura (base das janelas, a
// 0,93 a 0,99 m, como o vidro lateral da cabine); no fim, a borda de cima do para-lama traseiro (z, y)
const CINTURA = curva([
  [0.905, 0.52, 0.505], [0.901, 0.60, 0.532], [0.895, 0.66, 0.553], [0.885, 0.71, 0.576], [0.870, 0.75, 0.605],
  [0.85, 0.785, 0.642], [0.83, 0.805, 0.678], [0.81, 0.813, 0.707], [0.79, 0.817, 0.729], [0.77, 0.820, 0.742],
  [0.73, 0.822, 0.752], [0.66, 0.824, 0.761], [0.40, 0.828, 0.785], [0.00, 0.828, 0.812], [-0.30, 0.822, 0.835], [-0.62, 0.812, 0.856], [-0.74, 0.805, 0.926], [-1.00, 0.802, 0.936],
  [-1.80, 0.798, 0.944], [-2.42, 0.792, 0.956], [-2.70, 0.787, 0.972], [-2.98, 0.780, 0.988], [-3.12, 0.778, 0.992],
  [-3.30, 0.770, 0.988], [-3.37, 0.762, 0.982], [-3.405, 0.748, 0.968], [-3.430, 0.728, 0.945], [-3.448, 0.700, 0.900],
  [-3.462, 0.655, 0.815], [-3.475, 0.600, 0.700],
]);
// vinco do ombro, a parte mais larga: logo acima das caixas de roda, do farol à lanterna (z, y)
const LADO = curva([
  [0.905, 0.600, 0.490], [0.901, 0.690, 0.515], [0.895, 0.752, 0.535], [0.885, 0.795, 0.556], [0.870, 0.823, 0.580],
  [0.85, 0.843, 0.610], [0.83, 0.852, 0.640], [0.79, 0.856, 0.676], [0.60, 0.858, 0.715], [0.30, 0.860, 0.730], [0.00, 0.862, 0.740],
  [-0.30, 0.860, 0.745], [-0.62, 0.854, 0.748], [-1.00, 0.851, 0.746], [-1.80, 0.850, 0.746], [-2.20, 0.855, 0.752],
  [-2.52, 0.862, 0.765], [-2.98, 0.858, 0.785], [-3.20, 0.848, 0.795], [-3.38, 0.828, 0.795], [-3.45, 0.785, 0.785],
  [-3.475, 0.660, 0.690],
]);
// borda de baixo da lateral (z, y)
const SOLEIRA = curva([
  [0.905, 0.60, 0.300], [0.900, 0.68, 0.272], [0.893, 0.74, 0.255], [0.882, 0.78, 0.244], [0.865, 0.80, 0.238], [0.80, 0.828, 0.240],
  [0.60, 0.836, 0.255], [-0.55, 0.834, 0.265], [-2.10, 0.834, 0.265], [-3.20, 0.832, 0.290], [-3.38, 0.805, 0.300],
  [-3.45, 0.745, 0.305], [-3.475, 0.620, 0.310],
]);
const FUNDO = curva([[0.905, 0.300], [0.900, 0.270], [0.893, 0.252], [0.882, 0.240], [0.86, 0.232], [0.80, 0.222], [0.00, 0.212], [-3.20, 0.24], [-3.475, 0.29]]);
const RA = 0.385, RODAS_X = [0, -2.52], YR = 0.324; // caixas de roda: raio e centro

// pontos de um lado entre a e b, com bojo para fora (z+)
function lado(pts, a, b, us, bojo, seg) {
  const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1;
  let nz = dy / l, ny = -dz / l;
  if (nz < 0) { nz = -nz; ny = -ny; }
  for (const u of us) {
    const k = 4 * u * (1 - u) * bojo;
    pts.push({ z: a[0] + dz * u + nz * k, y: a[1] + dy * u + ny * k, seg, u, nz, ny });
  }
}
const COROA = [0, 0.3, 0.55, 0.75, 0.9];
const coroaY = (yc, y4, u) => yc - (yc - y4) * (0.55 * u * u + 0.45 * Math.pow(u, 6));
// altura da superfície de cima em (X, z), seguindo a malha (coroa, janela e ombro até o
// ponto mais largo), para colar decalques; fora disso devolve a altura do ponto mais largo
export function alturaTopo(X, z) {
  const m = secao(X), az = Math.abs(z);
  for (let i = 0; i < m.length - 1 && m[i + 1].z >= m[i].z; i++) {
    const a = m[i], b = m[i + 1];
    if (az <= b.z) return a.y + (b.y - a.y) * (b.z > a.z ? (az - a.z) / (b.z - a.z) : 0);
  }
  return m.find((p) => p.seg === 3).y;
}

// meia seção (z >= 0), do centro de cima ao centro de baixo
function secao(X) {
  const [yc] = CENTRO(X), [z4, y4] = TOPO(X), [z3, y3] = CINTURA(X);
  let [z2, y2] = LADO(X), [z1, y1] = SOLEIRA(X);
  const [y0] = FUNDO(X);
  let arco = false;
  for (const xr of RODAS_X) {
    const dx = X - xr;
    if (Math.abs(dx) < RA + 0.06) z2 += 0.010 * Math.max(0, 1 - (dx / (RA + 0.06)) ** 2); // para-lama alargado
    if (Math.abs(dx) < RA) {
      const ya = YR + Math.sqrt(RA * RA - dx * dx);
      if (ya > y1) { y1 = ya; arco = true; }
    }
  }
  if (arco) {
    z1 = z2 - 0.004;
    if (y2 < y1 + 0.03) { y2 = y1 + (y3 - y1) * 0.45; z2 = Math.max(z2, z3 + 0.006); }
  }
  const pts = [];
  for (const u of COROA) pts.push({ z: z4 * u, y: coroaY(yc, y4, u), seg: 0, u });
  // janela lateral: moldura de cima, vidro, moldura de baixo (frisos)
  lado(pts, [z4, y4], [z3, y3], [0, 0.05, 0.28, 0.52, 0.76, 0.955], 0.010, 1);
  lado(pts, [z3, y3], [z2, y2], [0, 0.35, 0.7], 0.006, 2);
  lado(pts, [z2, y2], [z1, y1], [0, 0.5], 0.008, 3);
  pts.push({ z: z1, y: y1, seg: 4, u: 0 });
  pts.push(arco ? { z: 0.60, y: y1 - 0.005, seg: 4, u: 0.5 } : { z: z1 - 0.06, y: y0 + 0.01, seg: 4, u: 0.5 });
  pts.push({ z: 0, y: y0, seg: 5, u: 0 });
  return pts;
}

// estações ao longo do carro: mais juntas nas pontas, nas caixas de roda e nas bordas dos vidros
function estacoes() {
  const xs = new Set();
  const faixa = (a, b, passo) => { for (let x = a; x > b + 1e-6; x -= passo) xs.add(+x.toFixed(4)); };
  faixa(0.905, 0.86, 0.009); faixa(0.86, 0.74, 0.015); faixa(0.74, 0.50, 0.03); faixa(0.50, -0.50, 0.04); faixa(-0.50, -2.05, 0.05);
  faixa(-2.05, -3.0, 0.04); faixa(-3.0, -3.44, 0.03); faixa(-3.44, -3.475, 0.007);
  for (const x of [-3.475, 0.77, 0.79, 0.81, 0.83, 0.85, -0.62, -0.64, -0.65, -0.74, -1.36, -1.37, -1.38, -2.42, -2.445, -2.965, -2.98, -3.37, -3.405, -3.43,
    -0.385, 0.385, -2.135, -2.905]) xs.add(x);
  return [...xs].sort((a, b) => b - a);
}

// material de cada faixa (pela meia seção da direita). A lateral das janelas (atrás do
// para-brisa) é pintada e fica escondida nas câmeras de dentro; os vidros laterais, a coluna B
// e as borrachas são um decalque por cima, com a borda da coluna C inclinada.
function materialDe(seg, u0, u1, X) {
  const um = (u0 + u1) / 2;
  if (seg >= 4) return 'baixo';
  if (seg === 0) {
    if (X < -0.645 && X > -1.365 && um < 0.83) return 'vidro';
    if (X < -2.445 && X > -2.965 && um < 0.83) return 'vidro';
    return 'pintura';
  }
  if (seg === 1 && X < -0.62 && X > -2.98) return 'lateral';
  return 'pintura';
}

// Normais suaves só onde a superfície dobra menos que o ângulo dado (quinas vivas no resto)
function normaisComQuina(pos, angulo = 40) {
  const n = pos.length / 9;
  const fn = new Float32Array(n * 3);
  const chave = (i) => `${pos[i].toFixed(4)},${pos[i + 1].toFixed(4)},${pos[i + 2].toFixed(4)}`;
  const mapa = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    a.fromArray(pos, t * 9); b.fromArray(pos, t * 9 + 3); c.fromArray(pos, t * 9 + 6);
    const nn = b.sub(a).cross(c.sub(a));
    if (nn.lengthSq() > 0) nn.normalize();
    fn[t * 3] = nn.x; fn[t * 3 + 1] = nn.y; fn[t * 3 + 2] = nn.z;
    for (let k = 0; k < 3; k++) {
      const ch = chave(t * 9 + k * 3);
      if (!mapa.has(ch)) mapa.set(ch, []);
      mapa.get(ch).push(t);
    }
  }
  const lim = Math.cos(angulo * Math.PI / 180);
  const nor = new Float32Array(pos.length);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      let x = 0, y = 0, z = 0;
      for (const u of mapa.get(chave(t * 9 + k * 3))) {
        const d = fn[u * 3] * fn[t * 3] + fn[u * 3 + 1] * fn[t * 3 + 1] + fn[u * 3 + 2] * fn[t * 3 + 2];
        if (d >= lim) { x += fn[u * 3]; y += fn[u * 3 + 1]; z += fn[u * 3 + 2]; }
      }
      const l = Math.hypot(x, y, z) || 1;
      nor[t * 9 + k * 3] = x / l; nor[t * 9 + k * 3 + 1] = y / l; nor[t * 9 + k * 3 + 2] = z / l;
    }
  }
  return nor;
}

function geometria(pos, uv = null, angulo = 40) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(pos);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normaisComQuina(p, angulo), 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

// Junta várias peças numa geometria só (com cor por vértice, se pedida)
function juntar(pecas, comCor = true) {
  const pos = [], nor = [], cor = [], uv = [];
  const c = new THREE.Color();
  let comUV = pecas.every((p) => p.geo.attributes.uv);
  for (const { geo, matriz, cor: hex } of pecas) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matriz) g.applyMatrix4(matriz);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    if (comUV) uv.push(...g.attributes.uv.array);
    if (comCor) { c.set(hex); for (let i = 0; i < g.attributes.position.count; i++) cor.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (comCor) g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  if (comUV) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _um = new THREE.Vector3(1, 1, 1);
const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _um);

// ---------- texturas do carro (desenhadas uma vez) ----------
function tela(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texDe(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// frente: o que vai no para-choque, projetado de frente sobre tudo o que olha para a frente
// abaixo dos faróis (u pelo z de 0,86 a -0,86, como se vê de frente; v pelo y de 0,18 a 0,66).
// Fora dos desenhos fica transparente e aparece a pintura.
const FRE = { z: 0.86, y0: 0.18, y1: 0.66 };
function texFrente() {
  const W = 1024, H = 512;
  const [c, g] = tela(W, H);
  g.clearRect(0, 0, W, H);
  const px = (z) => (FRE.z - z) / (2 * FRE.z) * W, py = (y) => (1 - (y - FRE.y0) / (FRE.y1 - FRE.y0)) * H;
  const kx = W / (2 * FRE.z), ky = H / (FRE.y1 - FRE.y0);
  const ret = (z0, y0, z1, y1, r) => { g.beginPath(); g.roundRect(Math.min(px(z0), px(z1)), Math.min(py(y0), py(y1)), Math.abs(px(z1) - px(z0)), Math.abs(py(y1) - py(y0)), r); };
  g.fillStyle = '#17181b'; g.fillRect(0, py(0.262), W, H);                                 // lábio de baixo
  // entrada de ar central (trapézio, mais largo embaixo) com as lâminas
  g.beginPath(); g.moveTo(px(0.33), py(0.452)); g.lineTo(px(-0.33), py(0.452)); g.lineTo(px(-0.40), py(0.285)); g.lineTo(px(0.40), py(0.285)); g.closePath();
  g.fillStyle = '#050506'; g.fill(); g.strokeStyle = '#2a2c30'; g.lineWidth = 5; g.stroke();
  g.strokeStyle = '#25272b'; g.lineWidth = 4;
  for (let y = 0.302; y < 0.448; y += 0.021) { const w = 0.40 - (y - 0.285) / 0.167 * 0.07; g.beginPath(); g.moveTo(px(w - 0.015), py(y)); g.lineTo(px(-w + 0.015), py(y)); g.stroke(); }
  for (const s of [1, -1]) {
    // rebaixo preto com o farol de neblina redondo, nos cantos
    ret(s * 0.465, 0.432, s * 0.665, 0.300, 26); g.fillStyle = '#08090a'; g.fill();
    const cx = px(s * 0.565), cy = py(0.366), r = 0.052;
    g.fillStyle = '#1d1f22'; g.beginPath(); g.ellipse(cx, cy, r * 1.2 * kx, r * 1.2 * ky, 0, 0, 7); g.fill();
    const lente = g.createRadialGradient(cx - r * 0.3 * kx, cy - r * 0.3 * ky, 2, cx, cy, r * ky);
    lente.addColorStop(0, '#ffffff'); lente.addColorStop(0.5, '#eceadb'); lente.addColorStop(1, '#85867f');
    g.fillStyle = lente; g.beginPath(); g.ellipse(cx, cy, r * kx, r * ky, 0, 0, 7); g.fill();
  }
  ret(0.19, 0.537, -0.19, 0.463, 8); g.fillStyle = '#f4f4f0'; g.fill();                       // placa
  g.strokeStyle = '#111'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#111'; g.font = 'bold 66px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('555', px(0), py(0.500));
  g.fillStyle = 'rgba(6,8,14,0.8)'; g.fillRect(0, py(0.600), W, 3);                          // fresta sob os faróis
  return texDe(c);
}

// faróis (metade esquerda) e grade com o emblema (metade direita). No farol, x vai de dentro
// (0) para fora (256) e y de trás (0, junto do capô) para a frente (128, junto do para-choque).
function texLuzes() {
  const [c, g] = tela(512, 128);
  g.clearRect(0, 0, 512, 128);
  const contorno = () => {
    g.beginPath(); g.moveTo(12, 20); g.lineTo(188, 6); g.quadraticCurveTo(244, 2, 250, 38); g.lineTo(253, 120);
    g.lineTo(16, 123); g.quadraticCurveTo(5, 122, 5, 108); g.lineTo(5, 30); g.quadraticCurveTo(5, 21, 12, 20); g.closePath();
  };
  g.save(); contorno(); g.clip();
  g.fillStyle = '#1b1e22'; g.fillRect(0, 0, 256, 128);
  // máscara cromada com dois refletores largos, lâmpadas no meio
  for (const [x0, x1] of [[13, 108], [113, 212]]) {
    const gr = g.createLinearGradient(0, 14, 0, 118);
    gr.addColorStop(0, '#f1f4f6'); gr.addColorStop(0.45, '#aab3bb'); gr.addColorStop(1, '#5a636b');
    g.fillStyle = gr; g.beginPath(); g.roundRect(x0, 16, x1 - x0, 100, 24); g.fill();
    const cx = (x0 + x1) / 2, cy = 66;
    const b = g.createRadialGradient(cx, cy, 2, cx, cy, 28);
    b.addColorStop(0, 'rgba(255,255,255,0.95)'); b.addColorStop(0.4, 'rgba(255,255,255,0.35)'); b.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = b; g.fillRect(cx - 30, cy - 30, 60, 60);
    g.fillStyle = '#c9ced2'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
  }
  // pisca âmbar na ponta de fora
  g.fillStyle = '#e19512'; g.fillRect(218, 0, 40, 128);
  const am = g.createLinearGradient(218, 0, 256, 0); am.addColorStop(0, 'rgba(255,255,255,0.35)'); am.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = am; g.fillRect(218, 0, 40, 128);
  // brilho do céu na lente lisa
  const rf = g.createLinearGradient(0, 0, 0, 128);
  rf.addColorStop(0, 'rgba(255,255,255,0.32)'); rf.addColorStop(0.35, 'rgba(255,255,255,0.04)'); rf.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rf; g.fillRect(0, 0, 256, 128);
  g.restore();
  g.strokeStyle = '#0a0b0d'; g.lineWidth = 4; contorno(); g.stroke();
  // grade: abertura oval preta com barras horizontais e o emblema oval azul com as estrelas
  g.save(); g.translate(256, 0);
  g.beginPath(); g.ellipse(128, 66, 120, 46, 0, 0, 7); g.fillStyle = '#0c0d10'; g.fill();
  g.beginPath(); g.ellipse(128, 66, 112, 40, 0, 0, 7); g.fillStyle = '#050506'; g.fill();
  g.save(); g.beginPath(); g.ellipse(128, 66, 112, 40, 0, 0, 7); g.clip();
  g.strokeStyle = '#2a2d32'; g.lineWidth = 4;
  for (let y = 34; y < 100; y += 11) { g.beginPath(); g.moveTo(10, y); g.lineTo(246, y); g.stroke(); }
  g.restore();
  g.beginPath(); g.ellipse(128, 66, 34, 21, 0, 0, 7); g.fillStyle = '#c9ccd1'; g.fill();
  g.beginPath(); g.ellipse(128, 66, 30, 18, 0, 0, 7); g.fillStyle = '#123a8c'; g.fill();
  g.fillStyle = '#f2f2f2';
  for (const [x, y, r] of [[114, 62, 4], [126, 68, 2.5], [134, 60, 2.5], [140, 70, 2.5], [120, 72, 2.5], [146, 64, 2]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.restore();
  return texDe(c);
}

// laterais: metade de cima = lado esquerdo (frente à esquerda), metade de baixo = lado direito
// (frente à direita). u pelo X de 0,86 a -3,44; v pelo y de 0,22 a 1,00.
const LAT = { x0: 0.86, x1: -3.44, y0: 0.22, y1: 1.00 };
function texLateral() {
  const W = 1024, H = 512;
  const [c, g] = tela(W, H);
  g.clearRect(0, 0, W, H);
  for (const lado of ['esq', 'dir']) {
    const oy = lado === 'esq' ? 0 : 256;
    const px = (X) => (lado === 'esq' ? (LAT.x0 - X) : (X - LAT.x1)) / (LAT.x0 - LAT.x1) * W;
    const py = (y) => oy + (1 - (y - LAT.y0) / (LAT.y1 - LAT.y0)) * 256;
    const linha = (pts, cor = 'rgba(8,10,16,0.9)', larg = 1.6) => {
      g.strokeStyle = cor; g.lineWidth = larg; g.beginPath();
      pts.forEach(([X, y], i) => (i ? g.lineTo(px(X), py(y)) : g.moveTo(px(X), py(y)))); g.stroke();
    };
    // faixa amarela fina
    g.fillStyle = '#f2c200';
    g.fillRect(Math.min(px(0.62), px(-3.30)), py(0.432), Math.abs(px(0.62) - px(-3.30)), py(0.418) - py(0.432));
    // frestas das portas: a da frente atrás do para-lama, a coluna B, e a de trás contornando
    // a caixa de roda (círculo de 0,43 m em volta do centro da roda) até a coluna C
    linha([[-0.665, 0.930], [-0.665, 0.300], [-1.800, 0.300], [-1.800, 0.948]]);
    const arco = [];
    for (let a = 0.178; a <= 1.301; a += 0.0935) arco.push([-2.52 + 0.43 * Math.cos(a), 0.324 + 0.43 * Math.sin(a)]);
    linha([[-1.835, 0.948], [-1.835, 0.300], [-2.085, 0.300], ...arco, [-2.405, 0.738], [-2.600, 0.968]]);
    // maçanetas logo acima do vinco do ombro: rebaixo escuro com a borda clara em cima
    for (const [X, w] of [[-1.61, 0.10], [-2.24, 0.09]]) {
      g.fillStyle = 'rgba(5,7,12,0.85)'; g.beginPath(); g.roundRect(Math.min(px(X + w / 2), px(X - w / 2)), py(0.838), Math.abs(px(X + w / 2) - px(X - w / 2)), py(0.812) - py(0.838), 3); g.fill();
      g.fillStyle = 'rgba(200,210,230,0.5)'; g.fillRect(Math.min(px(X + w / 2), px(X - w / 2)) + 2, py(0.838), Math.abs(px(X + w / 2) - px(X - w / 2)) - 4, 1);
    }
    // 555 na porta da frente
    g.save();
    g.translate(px(-1.23), py(0.555));
    g.font = 'italic 900 112px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = '#0b1a3e'; g.strokeText('555', 0, 0);
    g.fillStyle = '#f2c200'; g.fillText('555', 0, 0);
    g.restore();
    // placa de rali com o número na porta de trás
    const x0 = Math.min(px(-1.92), px(-2.30)), x1 = Math.max(px(-1.92), px(-2.30));
    g.fillStyle = '#ffffff'; g.fillRect(x0, py(0.735), x1 - x0, py(0.600) - py(0.735));
    g.strokeStyle = '#d01e24'; g.lineWidth = 5; g.strokeRect(x0 + 3, py(0.735) + 3, x1 - x0 - 6, py(0.600) - py(0.735) - 6);
    g.fillStyle = '#111'; g.font = 'bold 40px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('4', (x0 + x1) / 2, py(0.668));
    // letreiros pequenos: SUBARU no para-lama da frente, PRODRIVE atrás
    g.fillStyle = '#ffffff'; g.font = 'bold 22px Arial, sans-serif';
    g.fillText('SUBARU', px(-0.25), py(0.60));
    g.font = 'bold italic 18px Arial, sans-serif';
    g.fillText('PRODRIVE', px(-2.95), py(0.62));
  }
  return texDe(c);
}

// vidros laterais por cima da lateral das janelas, em (X, y), iguais dos dois lados: borda da
// frente atrás da coluna A, coluna B preta, divisão do vidro fixo e a borda inclinada da coluna C
const JAN = { x0: -0.60, x1: -3.00, y0: 0.86, y1: 1.42 };
const bordaA = (y) => -0.77 - 1.56 * (y - 0.935), bordaC = (y) => -2.34 - (1.36 - y) * 0.71;
function texJanelas() {
  const W = 1024, H = 256;
  const [c, g] = tela(W, H);
  g.clearRect(0, 0, W, H);
  const px = (X) => (JAN.x0 - X) / (JAN.x0 - JAN.x1) * W, py = (y) => (1 - (y - JAN.y0) / (JAN.y1 - JAN.y0)) * H;
  // contorno da área envidraçada: de cima (borda do teto) até a cintura, entre as colunas A e C
  const cima = [], baixo = [];
  for (let X = -0.70; X >= -2.70; X -= 0.02) { cima.push([X, TOPO(X)[1] + 0.02]); baixo.push([X, CINTURA(X)[1] - 0.02]); }
  const area = () => {
    g.beginPath();
    g.moveTo(px(bordaA(0.90)), py(0.90)); g.lineTo(px(bordaA(1.42)), py(1.42));
    for (const [X, y] of cima) g.lineTo(px(X), py(y));
    g.lineTo(px(bordaC(1.42)), py(1.42)); g.lineTo(px(bordaC(0.90)), py(0.90));
    g.closePath();
  };
  g.save(); area(); g.clip();
  g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);                         // borracha em volta
  // vidros: um pouco para dentro da borracha
  const vidro = (xa, xb) => {
    g.beginPath();
    const ys = []; for (let y = 0.90; y <= 1.40; y += 0.01) ys.push(y);
    const xf = (y) => Math.max(xb, Math.min(xa, bordaA(y) - 0.012)), xt = (y) => Math.min(xa, Math.max(xb, bordaC(y) + 0.012));
    ys.forEach((y, i) => (i ? g.lineTo(px(xf(y)), py(y)) : g.moveTo(px(xf(y)), py(y))));
    for (let i = ys.length - 1; i >= 0; i--) g.lineTo(px(xt(ys[i])), py(ys[i]));
    g.closePath();
    const gr = g.createLinearGradient(0, py(1.38), 0, py(0.93));
    gr.addColorStop(0, '#141b24'); gr.addColorStop(1, '#0c1117');
    g.fillStyle = gr; g.fill();
  };
  vidro(-0.60, -1.728); vidro(-1.872, -2.295); vidro(-2.315, -3.0);
  g.restore();
  // borracha de cima e de baixo (segue o teto e a cintura)
  g.fillStyle = '#05060a';
  g.beginPath(); cima.forEach(([X, y], i) => (i ? g.lineTo(px(X), py(y - 0.032)) : g.moveTo(px(X), py(y - 0.032))));
  for (let i = cima.length - 1; i >= 0; i--) g.lineTo(px(cima[i][0]), py(cima[i][1] + 0.05)); g.closePath();
  g.save(); area(); g.clip(); g.fill(); g.restore();
  g.beginPath(); baixo.forEach(([X, y], i) => (i ? g.lineTo(px(X), py(y + 0.035)) : g.moveTo(px(X), py(y + 0.035))));
  for (let i = baixo.length - 1; i >= 0; i--) g.lineTo(px(baixo[i][0]), py(baixo[i][1] - 0.05)); g.closePath();
  g.save(); area(); g.clip(); g.fill(); g.restore();
  return texDe(c);
}

// traseira (tampa do porta-malas e cantos): lanternas largas, faixa refletiva entre elas e as
// frestas. u pelo z de -0,86 a 0,86 (como se vê de trás), v pelo y de 0,70 a 1,06. A segunda
// textura é a das luzes que acendem (só o vermelho das lanternas).
const TRA = { z: 0.86, y0: 0.28, y1: 1.06 };
function texTraseira() {
  const W = 1024, H = 512;
  const [c, g] = tela(W, H), [ce, ge] = tela(W, H);
  g.clearRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const px = (z) => (z + TRA.z) / (2 * TRA.z) * W, py = (y) => (1 - (y - TRA.y0) / (TRA.y1 - TRA.y0)) * H;
  for (const s of [-1, 1]) {
    const forma = (gg) => {
      gg.beginPath();
      gg.moveTo(px(s * 0.30), py(0.952)); gg.lineTo(px(s * 0.72), py(0.975)); gg.quadraticCurveTo(px(s * 0.84), py(0.978), px(s * 0.85), py(0.93));
      gg.lineTo(px(s * 0.85), py(0.80)); gg.lineTo(px(s * 0.30), py(0.818)); gg.closePath();
    };
    forma(g); g.fillStyle = '#0a0b0d'; g.fill();
    g.save(); forma(g); g.clip();
    const v = g.createLinearGradient(0, py(0.98), 0, py(0.80));
    v.addColorStop(0, '#d0222a'); v.addColorStop(0.5, '#a3121a'); v.addColorStop(1, '#6e0a10');
    g.fillStyle = v; g.fillRect(px(-0.9), 0, px(0.9) - px(-0.9), H);
    // âmbar do pisca embaixo, na parte de fora; ré branca embaixo, na parte de dentro
    g.fillStyle = '#d98a12'; g.fillRect(Math.min(px(s * 0.56), px(s * 0.86)), py(0.858), Math.abs(px(s * 0.86) - px(s * 0.56)), py(0.79) - py(0.858));
    g.fillStyle = '#e9ebec'; g.fillRect(Math.min(px(s * 0.31), px(s * 0.43)), py(0.858), Math.abs(px(s * 0.43) - px(s * 0.31)), py(0.80) - py(0.858));
    g.strokeStyle = 'rgba(40,0,0,0.45)'; g.lineWidth = 2;
    for (let y = 0.81; y < 0.975; y += 0.016) { g.beginPath(); g.moveTo(px(-0.9), py(y)); g.lineTo(px(0.9), py(y)); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(Math.min(px(s * 0.30), px(s * 0.86)), py(0.862), Math.abs(px(s * 0.86) - px(s * 0.30)), 3);
    const br = g.createLinearGradient(0, py(0.98), 0, py(0.92)); br.addColorStop(0, 'rgba(255,255,255,0.35)'); br.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = br; g.fillRect(px(-0.9), py(0.98), px(0.9) - px(-0.9), py(0.92) - py(0.98));
    g.restore();
    g.strokeStyle = '#08090a'; g.lineWidth = 3; forma(g); g.stroke();
    // o que acende: o vermelho de cima
    ge.save(); forma(ge); ge.clip();
    ge.fillStyle = '#ff2a1a'; ge.fillRect(px(-0.9), py(0.98), px(0.9) - px(-0.9), py(0.862) - py(0.98));
    ge.restore();
  }
  // faixa refletiva vermelho-escura entre as lanternas, com filete cromado em cima
  g.fillStyle = '#4a0a0e'; g.fillRect(px(-0.295), py(0.935), px(0.295) - px(-0.295), py(0.835) - py(0.935));
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
  for (let y = 0.845; y < 0.93; y += 0.014) { g.beginPath(); g.moveTo(px(-0.29), py(y)); g.lineTo(px(0.29), py(y)); g.stroke(); }
  g.fillStyle = '#c8ccd0'; g.fillRect(px(-0.295), py(0.94), px(0.295) - px(-0.295), 3);
  // frestas: da tampa do porta-malas (sob a faixa e subindo junto das lanternas) e do para-choque
  g.strokeStyle = 'rgba(6,8,14,0.85)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(px(-0.305), py(0.95)); g.lineTo(px(-0.305), py(0.79)); g.lineTo(px(0.305), py(0.79)); g.lineTo(px(0.305), py(0.95)); g.stroke();
  g.beginPath(); g.moveTo(px(-0.86), py(0.722)); g.lineTo(px(0.86), py(0.722)); g.stroke();
  // para-choque: parte de baixo preta, rebaixo e placa, refletores
  const ret = (z0, y0, z1, y1, r) => { g.beginPath(); g.roundRect(Math.min(px(z0), px(z1)), Math.min(py(y0), py(y1)), Math.abs(px(z1) - px(z0)), Math.abs(py(y1) - py(y0)), r); };
  g.fillStyle = '#1b1c1f'; g.fillRect(0, py(0.345), W, H);
  g.fillStyle = 'rgba(6,8,14,0.8)'; g.fillRect(0, py(0.700), W, 3);
  ret(-0.245, 0.63, 0.245, 0.52, 10); g.fillStyle = '#0d1a40'; g.fill();
  ret(-0.22, 0.62, 0.22, 0.53, 8); g.fillStyle = '#f4f4f0'; g.fill();
  g.strokeStyle = '#111'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#111'; g.font = 'bold 72px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('555', px(0), py(0.575));
  for (const s of [1, -1]) { ret(s * 0.60, 0.47, s * 0.50, 0.44, 5); g.fillStyle = '#9a0f12'; g.fill(); }
  return [texDe(c), texDe(ce)];
}

// Reflexo do céu para a pintura e os vidros: um céu em degradê com um sol
// forte, filtrado uma vez na largada (PMREM).
export function criarReflexo(renderer, dirSol = new THREE.Vector3(0.4, 1, 0.3)) {
  const cena = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const topo = new THREE.Color(0x4f86c6), hor = new THREE.Color(0xdbe6ee), chao = new THREE.Color(0x4a4636);
  const c = new THREE.Color(), cores = [];
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 10;
    if (y >= 0) c.copy(hor).lerp(topo, Math.pow(y, 0.6)); else c.copy(hor).lerp(chao, Math.min(1, -y * 5));
    cores.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  const ceu = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  const sol = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 9.4, 8.2) }));
  sol.position.copy(dirSol).normalize().multiplyScalar(9);
  cena.add(ceu, sol);
  const pm = new THREE.PMREMGenerator(renderer);
  const alvo = pm.fromScene(cena, 0.02);
  pm.dispose();
  geo.dispose(); sol.geometry.dispose(); ceu.material.dispose(); sol.material.dispose();
  return alvo.texture;
}

/**
 * Monta o carro. P: parâmetros da física (lf, hcg, R). envMap: reflexo (opcional).
 * Devolve { grupo, rodas: [{ suporte, roda }], fora: peças escondidas nas câmeras
 * internas, luzFreio: material das lanternas (emissiveIntensity sobe ao frear) }.
 */
export function criarImpreza(P, envMap = null) {
  const grupo = new THREE.Group();
  const lf = P.lf, h = P.hcg;
  const bx = (X) => lf + X;       // X do perfil -> x do corpo (origem no CG)
  const by = (Y) => Y - h;        // altura do chão -> y do corpo
  const fora = [];

  // ---------- carroceria ----------
  const xs = estacoes();
  const meias = xs.map((X) => secao(X));
  // anel inteiro: lado direito de cima para baixo, depois o esquerdo de baixo para cima
  const aneis = meias.map((m, i) => {
    const dir = m.map((p) => [bx(xs[i]), by(p.y), p.z]);
    const esq = m.slice(1, -1).reverse().map((p) => [bx(xs[i]), by(p.y), -p.z]);
    return [...dir, ...esq];
  });
  const nMeia = meias[0].length, nAnel = aneis[0].length;
  const listas = { pintura: [], lateral: [], vidro: [], baixo: [] };
  const quad = (lista, a, b, c, d) => lista.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < aneis.length - 1; i++) {
    const A = aneis[i], B = aneis[i + 1], Xm = (xs[i] + xs[i + 1]) / 2, mA = meias[i];
    for (let k = 0; k < nAnel; k++) {
      // a faixa k..k+1 corresponde à faixa e..e+1 da meia seção da direita (o lado esquerdo é espelho)
      const e = k < nMeia - 1 ? k : nAnel - k - 1, p0 = mA[e], p1 = mA[e + 1];
      const u1 = p1.seg === p0.seg ? p1.u : 1;
      const mat = materialDe(p0.seg, p0.u, u1, Xm);
      const k1 = (k + 1) % nAnel;
      quad(listas[mat], A[k], A[k1], B[k1], B[k]);
    }
  }
  // frente e traseira: tampas com a textura do para-choque
  const posT = [];
  const tampa = (i, frente) => {
    const anel = aneis[i], X = xs[i];
    const cont = anel.map((p) => new THREE.Vector2(p[2], p[1]));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(cont, [])) {
      // componente x da normal: positiva na frente, negativa atrás
      const A = anel[a], B = anel[b], C = anel[c];
      const nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
      const tri = (nx > 0) === frente ? [a, b, c] : [a, c, b];
      for (const k of tri) posT.push(...anel[k]);
    }
    return X;
  };
  tampa(0, true);
  tampa(aneis.length - 1, false);
  // confere a orientação: a face do meio da lateral direita tem de olhar para z+
  {
    const L = listas.pintura;
    let soma = 0;
    for (let t = 0; t < L.length; t += 9) {
      const ax = L[t], ay = L[t + 1], az = L[t + 2];
      const ux = L[t + 3] - ax, uy = L[t + 4] - ay, uz = L[t + 5] - az, vx = L[t + 6] - ax, vy = L[t + 7] - ay, vz = L[t + 8] - az;
      const nz = ux * vy - uy * vx;
      const cz = (az + L[t + 5] + L[t + 8]) / 3;
      soma += Math.sign(nz) * Math.sign(cz) * (Math.abs(cz) > 0.5 ? 1 : 0);
      void uz; void vz;
    }
    if (soma < 0) for (const l of Object.values(listas)) for (let t = 0; t < l.length; t += 9) for (let k = 0; k < 3; k++) { const x = l[t + 3 + k]; l[t + 3 + k] = l[t + 6 + k]; l[t + 6 + k] = x; }
  }
  listas.pintura.push(...posT);   // as tampas já saem viradas para fora

  const matPintura = new THREE.MeshStandardMaterial({ color: AZUL, metalness: 0.35, roughness: 0.28, envMap, envMapIntensity: 1.0 });
  const matVidro = new THREE.MeshStandardMaterial({ color: 0x0d1218, metalness: 0.9, roughness: 0.06, envMap, envMapIntensity: 1.25 });
  const matBaixo = new THREE.MeshLambertMaterial({ color: 0x0a0a0b });
  const corpo = new THREE.Mesh(geometria(listas.pintura, null, 38), matPintura);
  const lateral = new THREE.Mesh(geometria(listas.lateral, null, 38), matPintura);
  const vidros = new THREE.Mesh(geometria(listas.vidro, null, 38), matVidro);
  const fundo = new THREE.Mesh(geometria(listas.baixo, null, 60), matBaixo);
  grupo.add(corpo, lateral, vidros, fundo);
  fora.push(lateral, vidros, fundo);

  // decalque projetado: copia os triângulos da pintura escolhidos (pelo centro e pela normal),
  // afastados 2 mm ao longo da normal, com uv dado pelo ponto (x, y do chão, z)
  const projetar = (escolher, uvDe) => {
    const pos = [], uv = [], L = listas.pintura;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
    for (let t = 0; t < L.length; t += 9) {
      A.fromArray(L, t); B.fromArray(L, t + 3); C.fromArray(L, t + 6);
      N.subVectors(B, A).cross(C.clone().sub(A));
      if (N.lengthSq() === 0) continue;
      N.normalize();
      if (!escolher((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3 + h, N)) continue;
      for (const p of [A, B, C]) {
        pos.push(p.x + N.x * 0.002, p.y + N.y * 0.002, p.z + N.z * 0.002);
        uv.push(...uvDe(p.x, p.y + h, p.z));
      }
    }
    return geometria(pos, uv, 60);
  };
  {
    const g = projetar((x, y, n) => x > bx(0.78) && n.x > 0.3 && y < 0.64,
      (x, y, z) => [(FRE.z - z) / (2 * FRE.z), (y - FRE.y0) / (FRE.y1 - FRE.y0)]);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texFrente(), alphaTest: 0.5, metalness: 0.3, roughness: 0.3, envMap, envMapIntensity: 0.9,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    grupo.add(m); fora.push(m);
  }
  corpo.userData.carroceria = true;

  // decalque que acompanha a malha: copia as faixas escolhidas (anel i..i+1, faixa e..e+1 da
  // meia seção) dos dois lados, afastadas da pintura, com uv dado por uma função do ponto do perfil
  const copiarFaixas = (escolher, uvDe, afasta = 0.0025) => {
    const pos = [], uv = [];
    for (let i = 0; i < meias.length - 1; i++) {
      const mA = meias[i], mB = meias[i + 1];
      for (let e = 0; e < nMeia - 1; e++) {
        if (!escolher(mA[e], mA[e + 1], (xs[i] + xs[i + 1]) / 2)) continue;
        for (const s of [1, -1]) {
          const pt = (X, p) => {
            const nz = p.nz ?? 1, ny = p.ny ?? 0;
            return [[bx(X), by(p.y + ny * afasta), s * (p.z + nz * afasta)], uvDe(X, p.y, s * p.z)];
          };
          const q = [pt(xs[i], mA[e]), pt(xs[i], mA[e + 1]), pt(xs[i + 1], mB[e + 1]), pt(xs[i + 1], mB[e])];
          // virado para fora: a normal tem de apontar para o lado (z com o sinal de s)
          const [a, b, c] = [q[0][0], q[1][0], q[2][0]];
          const nzT = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          const ordem = nzT * s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          for (const o of ordem) { pos.push(...q[o][0]); uv.push(...q[o][1]); }
        }
      }
    }
    return geometria(pos, uv, 60);
  };

  // ---------- vidros laterais, coluna B e borrachas (decalque sobre a lateral das janelas) ----------
  {
    const g = copiarFaixas((p0, p1, X) => p0.seg === 1 && X < -0.62 && X > -2.98,
      (X, y) => [(JAN.x0 - X) / (JAN.x0 - JAN.x1), (y - JAN.y0) / (JAN.y1 - JAN.y0)], 0.002);
    const mat = new THREE.MeshStandardMaterial({ map: texJanelas(), alphaTest: 0.5, metalness: 0.9, roughness: 0.06, envMap, envMapIntensity: 1.25,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(g, mat);
    grupo.add(m); fora.push(m);
  }

  // ---------- decalques laterais: grade colada na lateral (cintura até a soleira) ----------
  {
    const pos = [], uv = [];
    const iIni = xs.findIndex((x) => x <= LAT.x0), iFim = xs.findIndex((x) => x < LAT.x1);
    for (const s of [1, -1]) {
      for (let i = iIni; i < (iFim < 0 ? xs.length : iFim) - 1; i++) {
        const linha = (j) => {
          const m = meias[j], X = xs[j];
          // da cintura (início do segmento 2) até a soleira (início do 4), mais o fim da janela
          const ini = m.findIndex((p) => p.seg === 1 && p.u > 0.9), fim = m.findIndex((p) => p.seg === 4);
          return m.slice(ini, fim + 1).map((p) => {
            const nz = 0.003;
            const P = [bx(X), by(p.y), s * (p.z + nz)];
            const u = s < 0 ? (LAT.x0 - X) / (LAT.x0 - LAT.x1) : (X - LAT.x1) / (LAT.x0 - LAT.x1);
            const v = (p.y - LAT.y0) / (LAT.y1 - LAT.y0);
            return [P, [u, (s < 0 ? 0.5 : 0) + 0.5 * Math.min(1, Math.max(0, v))]];
          });
        };
        const A = linha(i), B = linha(i + 1), n = Math.min(A.length, B.length);
        for (let k = 0; k < n - 1; k++) {
          const q = [A[k], A[k + 1], B[k + 1], B[k]];
          const ordem = s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
          for (const o of ordem) { pos.push(...q[o][0]); uv.push(...q[o][1]); }
        }
      }
    }
    const g = geometria(pos, uv, 60);
    const mat = new THREE.MeshStandardMaterial({ map: texLateral(), transparent: true, alphaTest: 0.04, depthWrite: false,
      metalness: 0.2, roughness: 0.35, envMap, envMapIntensity: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 2;
    grupo.add(m); fora.push(m);
  }

  // ---------- faróis e grade, colados na inclinação entre o para-choque e o capô ----------
  {
    const pos = [], uv = [];
    const colar = (Xa, Xb, za, zb, reg, nx = 8, ny = 4, folga = 0.004) => {
      // grade na superfície de cima entre X (frente->trás) e z (de fora para dentro de quem olha)
      const P = (i, j) => {
        const X = Xa + (Xb - Xa) * j / ny, z = za + (zb - za) * i / nx;
        return [[bx(X), by(alturaTopo(X, z) + folga), z], [reg[0] + (reg[2] - reg[0]) * i / nx, reg[1] + (reg[3] - reg[1]) * j / ny]];
      };
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
        const viradoZ = zb < za;
        for (const v of (viradoZ ? [a, b, c, a, c, d] : [a, c, b, a, d, c])) { pos.push(...v[0]); uv.push(...v[1]); }
      }
    };
    // farol esquerdo (z -) e direito (z +): na imagem, a ponta de fora fica à direita
    colar(0.883, 0.784, -0.232, -0.745, [0, 0, 0.5, 1]);
    colar(0.883, 0.784, 0.232, 0.745, [0, 0, 0.5, 1]);
    colar(0.882, 0.795, 0.215, -0.215, [0.5, 0, 1, 1], 6, 3);
    const mat = new THREE.MeshStandardMaterial({ map: texLuzes(), transparent: true, alphaTest: 0.3, metalness: 0.5, roughness: 0.15, envMap, envMapIntensity: 1.1,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(geometria(pos, uv, 80), mat);
    grupo.add(m); fora.push(m);
  }

  // ---------- detalhes (uma geometria só) ----------
  const pecas = [];
  const caixa = (w, hh, d, x, y, z, cor, rx = 0, ry = 0, rz = 0) =>
    pecas.push({ geo: new THREE.BoxGeometry(w, hh, d), matriz: M(x, y, z, rx, ry, rz), cor });
  const cil = (r, comp, x, y, z, cor, rx = 0, ry = 0, rz = 0, seg = 12) =>
    pecas.push({ geo: new THREE.CylinderGeometry(r, r, comp, seg), matriz: M(x, y, z, rx, ry, rz), cor });
  // aerofólio: perfil de asa com placas nas pontas, sobre dois suportes
  {
    const s = new THREE.Shape();
    s.moveTo(0.12, 0); s.quadraticCurveTo(0.10, 0.028, 0.0, 0.026); s.quadraticCurveTo(-0.10, 0.02, -0.12, 0.004); s.lineTo(-0.12, -0.004); s.quadraticCurveTo(0.0, 0.0, 0.12, 0);
    const asa = new THREE.ExtrudeGeometry(s, { depth: 1.34, bevelEnabled: false, curveSegments: 6 });
    asa.translate(0, 0, -0.67);
    pecas.push({ geo: asa, matriz: M(bx(-3.27), by(1.135), 0, 0, 0, 0.07), cor: AZUL });
    for (const z of [-0.675, 0.675]) caixa(0.27, 0.10, 0.01, bx(-3.27), by(1.13), z, AZUL);
    for (const z of [-0.50, 0.50]) caixa(0.11, 0.13, 0.03, bx(-3.24), by(1.065), z, PRETO, 0, 0, 0.15);
  }
  // tomada de ar do capô (intercooler): sobe da superfície, boca virada para a frente
  {
    const secs = [[0.06, 0.29, 0.056], [0.00, 0.285, 0.054], [-0.10, 0.27, 0.044], [-0.20, 0.25, 0.030], [-0.30, 0.225, 0.014], [-0.36, 0.21, 0.002]];
    const pos = [];
    const anel = ([X, w, a]) => [-1, -0.82, -0.45, 0, 0.45, 0.82, 1].map((f) => {
      const z = f * w, base = alturaTopo(X, z), alt = a * (1 - Math.pow(Math.abs(f), 6));
      return [bx(X), by(base + alt - 0.002), z];
    });
    const an = secs.map(anel);
    for (let i = 0; i < an.length - 1; i++) for (let k = 0; k < an[i].length - 1; k++) {
      const A = an[i][k], B = an[i][k + 1], C = an[i + 1][k + 1], D = an[i + 1][k];
      pos.push(...A, ...C, ...B, ...A, ...D, ...C);
    }
    grupo.add(new THREE.Mesh(geometria(pos, null, 50), matPintura));
    // boca preta
    const b = an[0], boca = [];
    for (let k = 1; k < b.length - 2; k++) { const base = [b[k][0] + 0.002, by(alturaTopo(0.06, b[k][2])), b[k][2]]; const base2 = [b[k + 1][0] + 0.002, by(alturaTopo(0.06, b[k + 1][2])), b[k + 1][2]]; boca.push(...base, ...[b[k][0] + 0.002, b[k][1] - 0.004, b[k][2]], ...[b[k + 1][0] + 0.002, b[k + 1][1] - 0.004, b[k + 1][2]], ...base, ...[b[k + 1][0] + 0.002, b[k + 1][1] - 0.004, b[k + 1][2]], ...base2); }
    const gB = new THREE.BufferGeometry(); gB.setAttribute('position', new THREE.Float32BufferAttribute(boca, 3)); gB.computeVertexNormals();
    grupo.add(new THREE.Mesh(gB, new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.DoubleSide })));
  }
  // respiro do teto
  {
    const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(0.13, 0.035, 0.10);
    pecas.push({ geo: g, matriz: M(bx(-1.85), by(1.403), 0), cor: AZUL });
    caixa(0.01, 0.022, 0.15, bx(-1.72), by(1.414), 0, PRETO);
  }
  // escapamento, para-barros e ganchos de reboque
  cil(0.048, 0.20, bx(-3.45), by(0.27), 0.46, 0x5e6064, 0, 0, Math.PI / 2, 14);
  cil(0.036, 0.205, bx(-3.45), by(0.27), 0.46, 0x0c0c0d, 0, 0, Math.PI / 2, 14);
  for (const [X, z] of [[-0.44, 0.77], [-0.44, -0.77], [-2.96, 0.77], [-2.96, -0.77]]) {
    caixa(0.012, 0.26, 0.22, bx(X), by(0.19), z, 0xe9ebee);
    caixa(0.013, 0.06, 0.20, bx(X), by(0.10), z, 0x163a8c);
  }
  caixa(0.06, 0.02, 0.03, bx(0.90), by(0.27), 0.50, 0xd0141c);
  caixa(0.06, 0.02, 0.03, bx(-3.485), by(0.33), -0.50, 0xd0141c);
  const matDet = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.4, envMap, envMapIntensity: 0.9 });
  const det = new THREE.Mesh(juntar(pecas), matDet);
  grupo.add(det); fora.push(det);

  // o que também se vê de dentro: espelhos (caixa arredondada na cor do carro, base preta)
  const sempre = [];
  for (const s of [-1, 1]) {
    const g = new THREE.SphereGeometry(1, 16, 10);
    {
      const q = g.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = Math.pow(Math.abs(x) ** 3.2 + Math.abs(y) ** 3.2 + Math.abs(z) ** 3.2, 1 / 3.2);
        q.setXYZ(i, x / k, y / k, z / k);
      }
    }
    g.scale(0.042, 0.052, 0.082);
    // achata a traseira (onde fica o vidro)
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getX(i) < -0.02) p.setX(i, -0.02 + (p.getX(i) + 0.02) * 0.25);
    g.computeVertexNormals();
    // casco a 0,99 m de altura, saindo até 0,99 m do centro; braço curto e o triângulo preto
    // na quina da janela (o vidro lateral passa a z = 0,80 nessa altura)
    sempre.push({ geo: g, matriz: M(bx(-0.80), by(0.99), s * 0.905, 0, s * -0.10, 0), cor: AZUL });
    sempre.push({ geo: new THREE.BoxGeometry(0.05, 0.028, 0.05), matriz: M(bx(-0.79), by(0.975), s * 0.825, 0, 0, 0), cor: PRETO });
    sempre.push({ geo: new THREE.BoxGeometry(0.11, 0.075, 0.012), matriz: M(bx(-0.80), by(0.975), s * 0.80, s * -0.36, 0, 0), cor: PRETO });
  }
  grupo.add(new THREE.Mesh(juntar(sempre), matDet));
  // vidros dos espelhos com um reflexo pintado: céu, estrada atrás e a lateral azul do carro
  // do lado de dentro (u = 0 do lado de z negativo; no espelho esquerdo a imagem é espelhada)
  {
    const [c, g] = tela(128, 64);
    const ceu = g.createLinearGradient(0, 0, 0, 30); ceu.addColorStop(0, '#8fb8e0'); ceu.addColorStop(1, '#dde6ec');
    g.fillStyle = ceu; g.fillRect(0, 0, 128, 30);
    g.fillStyle = '#3f5a2c'; g.fillRect(0, 26, 128, 6);                                  // árvores no horizonte
    const chao = g.createLinearGradient(0, 30, 0, 64); chao.addColorStop(0, '#71784f'); chao.addColorStop(1, '#4e5536');
    g.fillStyle = chao; g.fillRect(0, 30, 128, 34);
    g.fillStyle = '#5a5b5d'; g.beginPath(); g.moveTo(70, 30); g.lineTo(80, 30); g.lineTo(128, 64); g.lineTo(20, 64); g.closePath(); g.fill();
    const lat = g.createLinearGradient(0, 0, 34, 0); lat.addColorStop(0, '#1a43a6'); lat.addColorStop(1, '#3a72e0');
    g.fillStyle = lat; g.beginPath(); g.moveTo(0, 18); g.lineTo(26, 30); g.lineTo(34, 64); g.lineTo(0, 64); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 24); g.lineTo(27, 34); g.stroke();
    const tex = texDe(c);
    const pos = [], uv = [];
    for (const s of [-1, 1]) {
      const pl = new THREE.PlaneGeometry(0.122, 0.072);
      pl.applyMatrix4(M(bx(-0.8245), by(0.99), s * 0.905, 0, -Math.PI / 2 + s * -0.10, 0));
      const pp = pl.toNonIndexed();
      pos.push(...pp.attributes.position.array);
      const u = pp.attributes.uv.array;
      for (let k = 0; k < u.length; k += 2) uv.push(s < 0 ? 1 - u[k] : u[k], u[k + 1]);
    }
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    grupo.add(new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ map: tex, color: 0xd0d4d8 })));
  }

  // ---------- traseira: lanternas largas (acendem ao frear), faixa refletiva e frestas ----------
  // decalque com as faces da ponta de trás que olham para trás, acima do para-choque
  let luzFreio;
  {
    const xLim = bx(-3.36);
    const g = projetar((x, y, n) => x < xLim && n.x < -0.3,
      (x, y, z) => [(z + TRA.z) / (2 * TRA.z), (y - TRA.y0) / (TRA.y1 - TRA.y0)]);
    const [mapa, mapaLuz] = texTraseira();
    luzFreio = new THREE.MeshStandardMaterial({ map: mapa, emissiveMap: mapaLuz, emissive: 0xffffff, emissiveIntensity: 0.12, alphaTest: 0.5,
      metalness: 0.2, roughness: 0.22, envMap, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(g, luzFreio);
    grupo.add(m); fora.push(m);
  }

  // ---------- decalques de cima: 555 no capô e faixa SUBARU no para-brisa ----------
  {
    const posD = [], uvD = [];
    const R555 = [0.04, 0.53, 0.46, 0.95], RSUB = [0.5, 0.58, 1.0, 0.94];
    const colar = (Xf, Xt, zl, folga, reg, nx = 6, ny = 4) => {
      // quem está na frente do carro lê: embaixo = mais à frente; esquerda = lado z+
      const P = (i, j) => {
        const X = Xf + (Xt - Xf) * j / ny, z = zl - 2 * zl * i / nx;
        return [[bx(X), by(alturaTopo(X, z) + folga), z], [reg[0] + (reg[2] - reg[0]) * i / nx, reg[1] + (reg[3] - reg[1]) * j / ny]];
      };
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
        for (const v of [a, b, c, a, c, d]) { posD.push(...v[0]); uvD.push(...v[1]); }
      }
    };
    colar(0.55, 0.12, 0.40, 0.004, R555);
    colar(-1.19, -1.355, 0.57, 0.003, RSUB);
    const gD = geometria(posD, uvD, 80);
    const matDec = new THREE.MeshStandardMaterial({ map: texDecalques(), transparent: true, alphaTest: 0.08, depthWrite: false,
      metalness: 0.1, roughness: 0.4, envMap, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const dec = new THREE.Mesh(gD, matDec);
    dec.renderOrder = 2;
    grupo.add(dec);
  }

  // ---------- rodas: pneu (banda, ombro e flancos numa malha) e face do aro com textura ----------
  const rAro = 0.195, larg = 0.205, R = P.R;
  const perfilPneu = [[rAro, -larg / 2], [R - 0.03, -larg / 2 - 0.004], [R - 0.008, -larg / 2 + 0.012], [R, -larg / 2 + 0.04], [R, larg / 2 - 0.04],
    [R - 0.008, larg / 2 - 0.012], [R - 0.03, larg / 2 + 0.004], [rAro, larg / 2]].map(([r, y]) => new THREE.Vector2(r, y));
  const pneuGeo = new THREE.LatheGeometry(perfilPneu, 28);
  pneuGeo.rotateX(Math.PI / 2);
  const face = new THREE.CircleGeometry(rAro, 24);
  const matPneu = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0, roughness: 0.9 });
  const matAro = new THREE.MeshStandardMaterial({ map: texAro(), metalness: 0.7, roughness: 0.35, envMap });
  const rodas = [0, 1, 2, 3].map((i) => {
    const lado = i % 2 === 0 ? -1 : 1; // 0 e 2 do lado esquerdo (z negativo)
    const suporte = new THREE.Group();
    const roda = new THREE.Group();
    const aro = new THREE.Mesh(face, matAro);
    aro.position.z = lado * (larg / 2 - 0.025);
    if (lado < 0) aro.rotation.y = Math.PI;
    roda.add(new THREE.Mesh(pneuGeo, matPneu), aro);
    suporte.add(roda);
    grupo.add(suporte);
    fora.push(suporte);
    return { suporte, roda };
  });

  return { grupo, rodas, fora, luzFreio, corpo };
}
