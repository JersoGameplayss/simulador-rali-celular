// Texturas do Col de Turini em janeiro: o chão de folhas secas, a alvenaria dos parapeitos, o asfalto velho e a mata dos
// Alpes Marítimos no inverno. Como em js/texturas.js, tudo é desenhado ao abrir o estágio; nada é baixado.
import * as THREE from 'three';
import { rngDe, fbm, tela, textura, suave, corRGBA, pintar, conifera, texAsfalto, texCapim, gravarCor, normaisDeAltura } from './texturas.js';
import { espruceNevado, almofada } from './texturas_lugares.js';
import { texCalcario } from './texturas_orme.js';

// ---------- o chão da mata ----------

/** Folhas secas de carvalho, faia e carpa, com terra, gravetos e um pouco de capim e musgo: 4,5 m de lado. */
export function texFolhas(tam = 512) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1811), n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 18, 3);
  pintar(ctx, tam, tam, (x, y) => { const a = n1(x, y), b = n2(x, y), v = 0.62 + 0.42 * a + 0.3 * (b - 0.5); return [110 * v, 97 * v, 78 * v]; });
  const TONS = [[142, 126, 100], [128, 110, 86], [116, 100, 80], [154, 141, 118], [136, 126, 108], [102, 88, 72], [146, 122, 90], [126, 118, 102]];
  const volta = (x, y, q, f) => { for (const dx of [0, -tam, tam]) for (const dy of [0, -tam, tam]) { const X = x + dx, Y = y + dy; if (X > -q && X < tam + q && Y > -q && Y < tam + q) f(X, Y); } };
  ctx.lineCap = 'round';
  for (let k = 0; k < 9200; k++) {
    const x = r() * tam, y = r() * tam, m = n1(x | 0, y | 0), l = 2.2 + r() * 3.4, a = r() * Math.PI, fino = 0.35 + r() * 0.4, T = TONS[Math.floor(r() * TONS.length)], v = (0.78 + 0.32 * r()) * (0.76 + 0.46 * m) * (0.82 + 0.24 * k / 9200);
    if (m < 0.34 && r() < 0.6) continue;                     // onde o vento varreu, a terra aparece
    volta(x, y, 8, (X, Y) => {
      ctx.fillStyle = 'rgba(44,34,26,0.2)'; ctx.beginPath(); ctx.ellipse(X + 0.7, Y + 0.9, l, l * fino, a, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = corRGBA(T[0] * v, T[1] * v, T[2] * v, 0.95); ctx.beginPath(); ctx.ellipse(X, Y, l, l * fino, a, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = corRGBA(T[0] * v * 0.7, T[1] * v * 0.7, T[2] * v * 0.7, 0.55); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(X - Math.cos(a) * l * 0.9, Y - Math.sin(a) * l * 0.9); ctx.lineTo(X + Math.cos(a) * l * 0.9, Y + Math.sin(a) * l * 0.9); ctx.stroke();
    });
  }
  for (let k = 0; k < 90; k++) {                              // gravetos
    const x = r() * tam, y = r() * tam, a = r() * Math.PI, l = 7 + r() * 22, v = 0.7 + 0.5 * r();
    volta(x, y, 32, (X, Y) => { ctx.strokeStyle = corRGBA(92 * v, 78 * v, 64 * v, 0.9); ctx.lineWidth = 0.8 + r() * 1.2; ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + Math.cos(a) * l * 0.5 + 2, Y + Math.sin(a) * l * 0.5 - 2, X + Math.cos(a) * l, Y + Math.sin(a) * l); ctx.stroke(); });
  }
  for (let k = 0; k < 2600; k++) {                            // capim seco e musgo, em moitas
    const x = r() * tam, y = r() * tam, m = n1((x + 170) % tam | 0, (y + 90) % tam | 0); if (m < 0.56) continue;
    const a = -Math.PI / 2 + (r() - 0.5) * 1.6, l = 3 + r() * 6, verde = r() < 0.4, v = 0.7 + 0.5 * r();
    volta(x, y, 10, (X, Y) => { ctx.strokeStyle = verde ? corRGBA(96 * v, 104 * v, 58 * v, 0.85) : corRGBA(168 * v, 150 * v, 104 * v, 0.85); ctx.lineWidth = 0.7 + r() * 0.6; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); ctx.stroke(); });
  }
  return textura(c);
}

// ---------- a alvenaria ----------

/** Parapeito e arrimo de calcário em fiadas, com argamassa: 3 m por 6 m. A fiada de baixo (30 pontos) é de lajes compridas: é ela que cobre os parapeitos. */
export function texAlvenaria(w = 512, h = 1024) {
  const r = rngDe(1823), n1 = fbm(w, h, r, 9, 5, 1), n2 = fbm(w, h, r, 60, 3), n3 = fbm(w, h, r, 5, 4), li = fbm(w, h, r, 26, 4), rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  // as fiadas, de baixo para cima, e as pedras de cada uma: [começo, fim, tom, quente, bojo]
  const filas = [], corta = (F, l) => { let x = -r() * 40; const fim = x + w; while (x < fim) { const q = l(), f = fim - x - q < 34 ? fim : x + q; F.P.push([x, f, r(), r(), 0.5 + r()]); x = f; } filas.push(F); };
  corta({ y: 0, q: 30, laje: true, P: [] }, () => 125 + r() * 60);
  for (let y = 30; y < h - 8;) { const q = 22 + r() * 20, F = { y, q: h - y - q < 20 ? h - y : q, P: [] }; corta(F, () => 26 + r() * r() * 74 + 10); y += F.q; }
  for (const F of filas) for (let y = Math.floor(F.y); y < Math.min(h, Math.ceil(F.y + F.q)); y++) for (let x = 0; x < w; x++) {
    const L = h - 1 - y, i = L * w + x, a = n1(x, y), b = n2(x, y), g = n3(x, y), ox = (n1((x * 2) % w, y) - 0.5) * 16 + (b - 0.5) * 5, oy = (n1(x, (y * 2) % h) - 0.5) * 13 + (n2(y % w, x) - 0.5) * 4; let q = F.P.find((p) => x + ox >= p[0] && x + ox < p[1]); let X = x + ox;
    if (!q) { X = x + ox < F.P[0][0] ? X + w : X - w; q = F.P.find((p) => X >= p[0] && X < p[1]) || F.P[0]; }
    const dx = Math.min(X - q[0], q[1] - X), dy = Math.min(y + oy - F.y, F.y + F.q - y - oy), d = Math.min(dx, dy), massa = F.laje ? 1.6 : 1.7 + 3.6 * suave(0.4, 0.62, g), p = suave(massa * 0.4, massa * 1.5, d), redondo = Math.min(1, Math.max(0, d) / 9);
    const v = (0.8 + 0.2 * q[2]) * (0.7 + 0.6 * a) * (0.82 + 0.36 * b), qu = q[3] ** 1.6, S = F.laje ? [184 * v, 180 * v, 169 * v] : [(160 + 16 * qu) * v, (156 + 3 * qu) * v, (147 - 20 * qu) * v], m = (0.72 + 0.3 * b) * (0.8 + 0.4 * a), l = suave(0.64, 0.72, li(x, y)) * 0.55;
    for (let c = 0; c < 3; c++) { let t = [136, 128, 112][c] * m * (1 - p) + S[c] * p; t += ([205, 202, 186][c] - t) * l * p; rgb[3 * i + c] = t; }
    alt[i] = p * (0.8 + (F.laje ? 0.8 : 1.5 * q[4]) * redondo) + 5 * (a - 0.5) + 3 * (b - 0.5);
  }
  const cor = gravarCor(rgb, alt, w, h, 0.10, 3); cor.normal = normaisDeAltura(alt, w, h, 0.42); return cor;
}

// ---------- a mata sem folhas ----------

// Uma árvore nua: o tronco que se divide e a galhada até as pontas finas. `forma`: aberta (carvalho) ou em pé (faia, carpa)
function nua(ctx, x0, w, h, r, { casca, ponta, abre = 0.42, tronco: tr = 0.5, folhas = 0, torto = 0.12, copa = 0.94 }) {
  ctx.save(); ctx.translate(x0 + w / 2, 0); ctx.scale(0.86, 1); ctx.translate(-x0 - w / 2, 0);       // (a copa cabe na coluna)
  const cx = x0 + w / 2, escala = h / 512; ctx.lineCap = 'round'; const pontas = [];
  const galho = (x, y, a, l, g, n) => {
    const seg = n > 3 ? 4 : n > 1 ? 3 : 2; let px = x, py = y, b = a;
    for (let k = 0; k < seg; k++) {
      b += (r() - 0.5) * torto * 2.2 + (-Math.PI / 2 - b) * 0.05; const qx = px + Math.cos(b) * l / seg, qy = py + Math.sin(b) * l / seg, f = g * (1 - 0.45 * (k + 0.5) / seg), v = (n > 2 ? 1 : 0.92) * (0.82 + 0.3 * r()), C = n > 1 ? casca : ponta;
      ctx.strokeStyle = corRGBA(C[0] * v, C[1] * v, C[2] * v); ctx.lineWidth = Math.max(0.85, f); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke();
      if (g > 5) { ctx.strokeStyle = 'rgba(30,26,22,0.35)'; ctx.lineWidth = f * 0.35; ctx.beginPath(); ctx.moveTo(px + f * 0.28, py); ctx.lineTo(qx + f * 0.28, qy); ctx.stroke(); }
      if (n > 0 && (k > 0 || n < 3)) { const q = n > 2 ? 1 : 2; for (let j = 0; j < q; j++) { const lado = r() < 0.5 ? 1 : -1; galho(qx, qy, b + lado * (abre + r() * 0.5), l * (0.46 + r() * 0.24), f * 0.55, n - 1); } }
      px = qx; py = qy;
    }
    if (n > 0) galho(px, py, b + (r() - 0.5) * 0.4, l * 0.62, g * 0.5, n - 1); else pontas.push([px, py]);
  };
  const topo = h * (1 - tr), g0 = w * 0.05; let x = cx, y = h;
  for (let k = 0; k < 8; k++) { const nx = cx + Math.sin(k * 0.9 + torto * 20) * w * torto * 0.10 * k / 7, ny = h - (h - topo) * (k + 1) / 8, g = g0 * (1 - 0.4 * k / 8); ctx.strokeStyle = corRGBA(casca[0], casca[1], casca[2]); ctx.lineWidth = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke(); ctx.strokeStyle = 'rgba(30,26,22,0.3)'; ctx.lineWidth = g * 0.4; ctx.beginPath(); ctx.moveTo(x + g * 0.27, y); ctx.lineTo(nx + g * 0.27, ny); ctx.stroke(); if (k > 3) galho(nx, ny, -Math.PI / 2 + (k % 2 ? 1 : -1) * (0.6 + r() * 0.5), h * 0.16 * (0.8 + 0.4 * r()), g * 0.34, 3); x = nx; y = ny; }
  const n = abre > 0.5 ? 4 : 3; for (let k = 0; k < n; k++) galho(x, y, -Math.PI / 2 + (k - (n - 1) / 2) * (abre > 0.5 ? 0.52 : 0.32) + (r() - 0.5) * 0.2, h * (copa - tr) * (0.35 + 0.08 * r()), g0 * 0.42, 4);
  for (const [px, py] of pontas) if (r() < folhas) for (let q = 0; q < 5; q++) { const v = 0.75 + 0.5 * r(); ctx.fillStyle = corRGBA(122 * v, 101 * v, 76 * v, 0.95); ctx.beginPath(); ctx.ellipse(px + (r() - 0.5) * 11 * escala, py + (r() - 0.5) * 10 * escala, 1.3 + r() * 1.3, 0.8 + r() * 0.8, r() * 3, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// Pinheiro-silvestre: tronco alaranjado e nu, copa irregular em andares, verde-azulada; `neve`, quanto dela fica nos tufos
function silvestre(ctx, x0, w, h, r, neve = 0) {
  const cx = x0 + w / 2, torto = (r() - 0.5) * w * 0.16, eixo = (t) => cx + torto * Math.sin(t * 2.6), alto = (t) => h - t * h * 0.93, g = ctx.createLinearGradient(0, h, 0, h * 0.1);
  g.addColorStop(0, '#655448'); g.addColorStop(0.35, '#7d5f4b'); g.addColorStop(0.6, '#a87350'); g.addColorStop(1, '#b07a52'); ctx.fillStyle = g; ctx.beginPath();
  for (let k = 0; k <= 20; k++) ctx.lineTo(eixo(k / 20) - w * 0.027 * (1 - 0.8 * k / 20), alto(k / 20)); for (let k = 20; k >= 0; k--) ctx.lineTo(eixo(k / 20) + w * 0.027 * (1 - 0.8 * k / 20), alto(k / 20)); ctx.closePath(); ctx.fill(); ctx.lineCap = 'round';
  for (let k = 0; k < 70; k++) { const t = r() * 0.65, x = eixo(t) + (r() - 0.5) * w * 0.045 * (1 - 0.7 * t); ctx.strokeStyle = r() < 0.6 ? 'rgba(46,34,28,0.5)' : 'rgba(190,150,120,0.35)'; ctx.lineWidth = 0.8 + r() * 0.9; ctx.beginPath(); ctx.moveTo(x, alto(t)); ctx.lineTo(x + (r() - 0.5) * 2, alto(t) + 4 + r() * 10); ctx.stroke(); }
  ctx.strokeStyle = '#5a463a'; for (let k = 0; k < 13; k++) { const t = 0.24 + r() * 0.34, l = (r() < 0.5 ? -1 : 1) * w * (0.05 + r() * 0.14); ctx.lineWidth = 0.9 + r(); ctx.beginPath(); ctx.moveTo(eixo(t), alto(t)); ctx.quadraticCurveTo(eixo(t) + l * 0.5, alto(t) - 3, eixo(t) + l, alto(t) + (r() - 0.5) * 16); ctx.stroke(); }
  const tufos = [];
  for (let k = 0; k < 24; k++) {
    const t = 0.46 + 0.5 * k / 23, lado = k % 2 ? 1 : -1, abre = Math.sin(Math.PI * Math.min(1, (t - 0.38) / 0.68)) * (1 - 0.6 * suave(0.7, 1, t)), alc = w * (0.05 + 0.33 * abre) * (0.4 + 0.8 * r()), y = alto(t), ey = y - alc * (0.05 + 0.4 * r());
    ctx.strokeStyle = '#8a5b3e'; ctx.lineWidth = 3 - 2 * (t - 0.4); ctx.beginPath(); ctx.moveTo(eixo(t), y); ctx.quadraticCurveTo(eixo(t) + lado * alc * 0.6, y + 2, eixo(t) + lado * alc, ey); ctx.stroke();
    for (const s of [0.45, 0.75, 1]) tufos.push([eixo(t) + lado * alc * s, y + (ey - y) * s * s - 3, w * (0.05 + 0.045 * r())]); if (r() < 0.6) tufos.push([eixo(t) + (r() - 0.5) * w * 0.14, y - 6, w * (0.05 + 0.035 * r())]);
  }
  tufos.push([eixo(1), h * 0.07, w * 0.07], [eixo(1) - w * 0.06, h * 0.1, w * 0.06], [eixo(1) + w * 0.06, h * 0.105, w * 0.06]); tufos.sort((a, b) => b[1] - a[1]);
  for (const [tx, ty, raio] of tufos) {
    ctx.fillStyle = 'rgba(34,46,32,0.9)'; ctx.beginPath(); ctx.ellipse(tx, ty + raio * 0.2, raio * 0.75, raio * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    for (let q = 0; q < 95; q++) { const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.8, l = raio * (0.45 + 0.65 * r()), bx = tx + (r() - 0.5) * raio * 1.1, by = ty + (r() - 0.2) * raio * 0.5, luz = (0.66 + 0.55 * Math.max(0, -Math.sin(a))) * (0.75 + 0.5 * r()); ctx.strokeStyle = corRGBA(82 * luz, 98 * luz, 62 * luz, 0.96); ctx.lineWidth = 0.9 + r() * 0.8; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke(); }
    if (r() < neve) { const P = []; for (let q = -2; q <= 2; q++) P.push([tx + q / 2 * raio * 0.6, ty - raio * 0.34 + (q / 2) ** 2 * raio * 0.3, raio * (0.28 - 0.06 * Math.abs(q)) * (0.7 + r() * 0.4)]); almofada(ctx, P, r, [50, 66, 44]); }
  }
}

// Moita sem folha: varas finas em leque, com um resto de folhas secas (só o terço de baixo da coluna)
function varas(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, yb = h; ctx.lineCap = 'round';
  for (let k = 0; k < 64; k++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.5, l = h * (0.12 + r() * 0.2), x = cx + (r() - 0.5) * w * 0.3, x2 = x + Math.cos(a) * l, y2 = yb + Math.sin(a) * l, v = 0.7 + r() * 0.5; ctx.strokeStyle = corRGBA(124 * v, 106 * v, 88 * v); ctx.lineWidth = 1 + r() * 1.3; ctx.beginPath(); ctx.moveTo(x, yb); ctx.quadraticCurveTo(x + (x2 - x) * 0.3, yb + (y2 - yb) * 0.6, x2, y2); ctx.stroke();
    for (let q = 0; q < 5; q++) {
      const s = 0.35 + r() * 0.65, b = a + (r() - 0.5) * 1.7, m = l * (0.14 + r() * 0.24), ax = x + (x2 - x) * s, ay = yb + (y2 - yb) * s, ex = ax + Math.cos(b) * m, ey = ay + Math.sin(b) * m; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
      if (r() < 0.5) { const u = 0.7 + 0.5 * r(); ctx.fillStyle = corRGBA(156 * u, 114 * u, 70 * u, 0.95); ctx.beginPath(); ctx.ellipse(ex, ey, 1.6 + r() * 2, 1 + r(), r() * 3, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

// As plantas lado a lado, desenhadas numa malha de 256 x 512 por coluna e gravadas com `f` vezes essa resolução
/** A água que congelou escorrendo na rocha, em duas cortinas lado a lado: véu fino em cima, colunas que engrossam e acabam em ponta. O vazio entre elas deixa ver a pedra. */
export function texGelo(q = 256) {
  const [c, ctx] = tela(q * 2, q * 2), r = rngDe(1907); ctx.clearRect(0, 0, q * 2, q * 2); ctx.scale(q / 256, q / 256);
  for (const x0 of [0, 256]) {
    ctx.save(); ctx.beginPath(); ctx.rect(x0 + 3, 0, 250, 512); ctx.clip();
    const alto = (x) => 60 + 46 * Math.sin((x - x0) / 39 + x0) + 24 * Math.sin((x - x0) / 13) + 150 * Math.abs((x - x0) / 128 - 1) ** 3, fundo = (x) => 500 - 190 * Math.abs((x - x0) / 128 - 1) ** 1.6;
    const coluna = (x, w, a, b, claro, raiz) => {     // uma coluna, com nós, que afina embaixo; raiz: a largura dela em cima
      const fase = r() * 6, P = []; for (let k = 0; k <= 16; k++) { const t = k / 16, l = w * (raiz + (1 - raiz) * suave(0, 0.3, t)) * (1 - 0.92 * suave(0.66, 1, t)) * (1 + 0.16 * Math.sin(t * 17 + fase)); P.push([x + 2.2 * Math.sin(t * 5 + fase), a + (b - a) * t, l]); }
      const g = ctx.createLinearGradient(x - w, 0, x + w, 0), tom = (v) => corRGBA(Math.min(255, v * 0.94), Math.min(255, v * 0.985), Math.min(255, v * 1.03), 1); g.addColorStop(0, tom(158 * claro)); g.addColorStop(0.22, tom(208 * claro)); g.addColorStop(0.42, tom(248 * claro)); g.addColorStop(0.55, tom(238 * claro)); g.addColorStop(0.8, tom(200 * claro)); g.addColorStop(1, tom(150 * claro));
      ctx.fillStyle = g; ctx.beginPath(); P.forEach(([px, py, l], k) => (k ? ctx.lineTo(px - l, py) : ctx.moveTo(px - l, py))); for (const [px, py, l] of P.reverse()) ctx.lineTo(px + l, py); ctx.fill();
    };
    for (let k = 0; k < 34; k++) { const x = x0 + 9 + k * 7.2 + r() * 4, a = alto(x) + r() * r() * 26; coluna(x, 6 + r() * 8, a, a + (fundo(x) - a) * (0.3 + 0.5 * r()), 0.78 + 0.14 * r(), 0.7); }          // o véu de trás, mais escuro
    for (let k = 0; k < 44; k++) { const x = x0 + 10 + r() * 236, a = alto(x) + 10 + r() * 170; coluna(x, 2.5 + r() * r() * 12, a, a + (fundo(x) - a) * (0.35 + 0.65 * r()), 0.88 + 0.16 * r(), 0.12); }
    ctx.globalCompositeOperation = 'source-atop';    // bolhas brancas, a terra que a água trouxe e o brilho nos nós
    for (let k = 0; k < 420; k++) { const x = x0 + r() * 256, y = r() * 512; ctx.fillStyle = r() < 0.7 ? `rgba(240,245,250,${0.05 + r() * 0.16})` : `rgba(116,92,58,${0.05 + r() * 0.13 * (1 - y / 700)})`; ctx.beginPath(); ctx.ellipse(x, y, 1 + r() * 4, 3 + r() * 22, 0, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  const t = textura(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t;
}

function floresta(f, desenhos) {
  const w = 256, h = 512, [c, ctx] = tela(w * f * desenhos.length, h * f); ctx.clearRect(0, 0, c.width, c.height); ctx.scale(f, f);
  desenhos.forEach((d, k) => { ctx.save(); ctx.beginPath(); ctx.rect(w * k + 1, 0, w - 2, h); ctx.clip(); d(ctx, w * k, w, h); ctx.restore(); });
  const t = textura(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// (a copa do pinheiro, com os galhos mais compridos, cabe na coluna)
const cabe = (d, e) => (ctx, x, w, h) => { ctx.save(); ctx.translate(x + w / 2, 0); ctx.scale(e, 1); ctx.translate(-x - w / 2, 0); d(ctx, x, w, h); ctx.restore(); };

/** Atlas: 0 faia, 1 carvalho com folhas secas, 2 pinheiro-silvestre, 3 abeto, 4 abeto com neve, 5 pícea carregada, 6 pinheiro com neve, 7 moita. */
export function texturasTurini() {
  const calcario = texCalcario(), muro = texAlvenaria(); for (const t of [calcario, muro]) t.anisotropy = t.normal.anisotropy = 4;        // paredes vistas quase de lado
  return {
    grama: texFolhas(), terra: calcario, muro,
    cascalho: texAsfalto(512, { claro: 0.24, faixas: [0, 0], beira: 0.5, defeitos: 0, brita: 0.5, semente: 1831 }),
    arvores: floresta(1.5, [
      (c, x, w, h) => nua(c, x, w, h, rngDe(1847), { casca: [122, 117, 107], ponta: [104, 95, 82], abre: 0.36, tronco: 0.42 }),
      (c, x, w, h) => nua(c, x, w, h, rngDe(1861), { casca: [92, 84, 74], ponta: [92, 85, 74], abre: 0.56, tronco: 0.3, folhas: 0.10, torto: 0.24, copa: 0.88 }),
      cabe((c, x, w, h) => silvestre(c, x, w, h, rngDe(1867)), 0.86),
      (c, x, w, h) => conifera(c, x, w, h, rngDe(1871), { cor: [62, 80, 54], larg: 0.37, pot: 0.72, queda: 0.22, camadas: 38 }),
      (c, x, w, h) => espruceNevado(c, x, w, h, rngDe(1873), { larg: 0.36, pot: 0.74, queda: 0.26, camadas: 34, neve: 0.34, gros: 3, geada: 0.35, cor: [58, 76, 53] }),
      (c, x, w, h) => espruceNevado(c, x, w, h, rngDe(1877), { larg: 0.35, pot: 0.78, queda: 0.36, camadas: 32, neve: 0.8, gros: 4.2, geada: 0.9, cor: [54, 70, 54] }),
      cabe((c, x, w, h) => silvestre(c, x, w, h, rngDe(1879), 0.62), 0.86),
      (c, x, w, h) => varas(c, x, w, h, rngDe(1889)),
    ]),
    capim: texCapim(256, 128, { semente: 1901, seca: 0.86, secaBase: [136, 116, 78], secaPonta: [196, 176, 128], verde: [92, 98, 52], verdePonta: [140, 140, 84] }),
    rocha: calcario, gelo: texGelo(),
  };
}
