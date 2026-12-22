// Texturas desenhadas pelo próprio jogo ao abrir: asfalto, cascalho, grama,
// pinheiros, arbustos, nuvens, montanhas e a sombra do carro. Não há arquivo
// para baixar, e cada uma leva poucos milissegundos para ficar pronta.

import * as THREE from 'three';

// ---------- ruído que se repete sem emenda ----------
function rngDe(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ruído de valor periódico: grade de tamanho p x q que dá a volta nas bordas
function grade(p, q, r) {
  const g = new Float32Array(p * q);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p, y0 = ((yi % q) + q) % q;
    const x1 = (x0 + 1) % p, y1 = (y0 + 1) % q;
    const a = g[y0 * p + x0], b = g[y0 * p + x1], c = g[y1 * p + x0], d = g[y1 * p + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

// Soma de oitavas, de 0 a 1, periódica em w x h pixels
function fbm(w, h, r, base, oitavas, esticaY = 1) {
  const camadas = [];
  for (let o = 0; o < oitavas; o++) {
    const p = base << o, q = Math.max(1, Math.round((base << o) / esticaY));
    camadas.push({ f: grade(p, q, r), sx: p / w, sy: q / h, amp: 1 / (1 << o) });
  }
  let soma = 0; for (const c of camadas) soma += c.amp;
  return (x, y) => {
    let v = 0;
    for (const c of camadas) v += c.f(x * c.sx, y * c.sy) * c.amp;
    return v / soma;
  };
}

function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// Preenche o canvas pixel a pixel: cor(x, y) -> [r, g, b] de 0 a 255
function pintar(ctx, w, h, cor) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = cor(x, y);
      const k = (y * w + x) * 4;
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Desenha círculos que dão a volta nas bordas (para repetir sem emenda)
function circulo(ctx, w, h, x, y, rx, ry, rot) {
  for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) {
    const xx = x + dx, yy = y + dy;
    if (xx < -rx * 2 || xx > w + rx * 2 || yy < -ry * 2 || yy > h + ry * 2) continue;
    ctx.beginPath();
    ctx.ellipse(xx, yy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
}

function textura(canvas, repete = true, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (repete) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---------- pista ----------
// u (x da imagem) atravessa a pista de uma borda à outra; v (y) segue a estrada.
// Cada pista tem cor e relevo (mapa de normais): as pedras, os sulcos das trilhas,
// as trincas e os remendos pegam a luz do sol, o que tira o aspecto de foto colada.

const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Pedras espalhadas por células: cada célula tem no máximo uma pedra, com tamanho,
// formato, giro e tom próprios; cada pedra é um domo desenhado só onde ela cobre
// (bem mais rápido que procurar vizinhos em todo pixel). Periódico em w x h.
// escalaDe(u, v) dá o tamanho conforme o lugar (0 = nenhuma pedra ali).
// Guarda em A (altura) e T (tom) a pedra mais alta de cada pixel.
function espalharPedras(A, T, w, h, tam, r, prob, escalaDe, peso = 1) {
  const nx = Math.max(1, Math.round(w / tam)), ny = Math.max(1, Math.round(h / tam));
  const cx = w / nx, cy = h / ny;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const px = r(), py = r(), rad = r(), tom = r(), ang = r() * Math.PI, asp = 1 + r() * 0.8;
      if (r() >= prob) continue;
      const x0 = (i + px) * cx, y0 = (j + py) * cy;
      const esc = escalaDe(x0 / w, y0 / h);
      if (esc <= 0) continue;
      const rr = (0.32 + 0.5 * rad) * esc * cx, inv = 1 / (rr * rr);
      const cs = Math.cos(ang), sn = Math.sin(ang), R = Math.ceil(rr) + 1;
      const xa = Math.floor(x0 - R), xb = Math.floor(x0 + R), ya = Math.floor(y0 - R), yb = Math.floor(y0 + R);
      for (let yi = ya; yi <= yb; yi++) {
        const ddy = yi + 0.5 - y0, linha = (((yi % h) + h) % h) * w;
        for (let xi = xa; xi <= xb; xi++) {
          const ddx = xi + 0.5 - x0;
          const a = ddx * cs + ddy * sn, b = (ddy * cs - ddx * sn) * asp;
          const d2 = (a * a + b * b) * inv;
          if (d2 >= 1) continue;
          const hh = Math.sqrt(1 - d2) * peso, k = linha + (((xi % w) + w) % w);
          if (hh > A[k]) { A[k] = hh; T[k] = tom; }
        }
      }
    }
  }
}

// Rede de trincas tipo couro de jacaré (bordas de Voronoi) numa elipse
function couroDeJacare(M, w, h, r, cx, cy, rx, ry, tam) {
  const pts = [];
  for (let k = 0; k < (rx * ry * 4) / (tam * tam); k++) pts.push([cx + (r() * 2 - 1) * rx * 1.2, cy + (r() * 2 - 1) * ry * 1.2]);
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (e > 1) continue;
      let d1 = 1e9, d2 = 1e9;
      for (const [px, py] of pts) {
        const d = (x - px) ** 2 + (y - py) ** 2;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const borda = Math.sqrt(d2) - Math.sqrt(d1);
      const v = Math.max(0, 1 - borda / 1.3) * (1 - e * e);
      const k = (((y % h) + h) % h) * w + (((x % w) + w) % w);
      M[k] = Math.max(M[k], v);
    }
  }
}

// Borrão de caixa periódico (separável), para a oclusão nas frestas
function borrar(src, w, h, raio) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * raio + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let k = -raio; k <= raio; k++) s += src[y * w + ((k + w) % w)];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / n;
      s += src[y * w + ((x + raio + 1) % w)] - src[y * w + ((x - raio + w) % w)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -raio; k <= raio; k++) s += tmp[((k + h) % h) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / n;
      s += tmp[((y + raio + 1) % h) * w + x] - tmp[((y - raio + h) % h) * w + x];
    }
  }
  return out;
}

// Altura (0 a 1, em cada pixel) -> mapa de normais no espaço tangente do three.js
// (+x segue u, +y segue v). O canvas tem y para baixo e sobe virado, então dh/dv = -dh/dy.
function normaisDeAltura(alt, w, h, forca) {
  const [c, ctx] = tela(w, h);
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) {
    const ya = ((y - 1 + h) % h) * w, yb = ((y + 1) % h) * w, yy = y * w;
    for (let x = 0; x < w; x++) {
      const nx = -(alt[yy + (x + 1) % w] - alt[yy + (x - 1 + w) % w]) * forca;
      const ny = (alt[yb + x] - alt[ya + x]) * forca;
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), k = (yy + x) * 4;
      d[k] = (nx * l * 0.5 + 0.5) * 255; d[k + 1] = (ny * l * 0.5 + 0.5) * 255;
      d[k + 2] = (l * 0.5 + 0.5) * 255; d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return textura(c, true, false);
}

// Grava cor (Float32 RGB 0-255) com oclusão nas frestas: onde a altura fica abaixo
// da média em volta, escurece (fundo entre pedras, trincas, sulcos).
function gravarCor(rgb, alt, w, h, oclusao, raio) {
  const media = borrar(alt, w, h, raio);
  const [c, ctx] = tela(w, h);
  const img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0; i < w * h; i++) {
    const ao = Math.max(0.55, Math.min(1.12, 1 + (alt[i] - media[i]) * oclusao));
    d[i * 4] = rgb[i * 3] * ao; d[i * 4 + 1] = rgb[i * 3 + 1] * ao; d[i * 4 + 2] = rgb[i * 3 + 2] * ao; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return textura(c);
}

// Máscaras desenhadas com o canvas (trincas, remendos, piche) lidas de volta por canal
function lerMascara(ctx, w, h) {
  const s = ctx.getImageData(0, 0, w, h).data;
  const R = new Float32Array(w * h), G = new Float32Array(w * h), B = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { R[i] = s[i * 4] / 255; G[i] = s[i * 4 + 1] / 255; B[i] = s[i * 4 + 2] / 255; }
  return [R, G, B];
}

// Trinca que dá a volta nas bordas: passeio aleatório com direção preferida
function trinca(ctx, w, h, r, x, y, ang, passos, desvio, largura) {
  ctx.lineWidth = largura;
  for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) {
    const rr = rngDe(Math.floor(x * 7919 + y * 104729));
    let px = x + dx, py = y + dy, a = ang;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let k = 0; k < passos; k++) {
      a += (rr() - 0.5) * desvio; px += Math.cos(a) * 3; py += Math.sin(a) * 3;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

export function texAsfalto(tam = 512) {
  const w = tam, h = tam, r = rngDe(11);
  const n1 = fbm(w, h, r, 4, 5), n2 = fbm(w, h, r, 16, 3), polido = fbm(w, h, r, 8, 3, 6), gasto = fbm(w, h, r, 24, 2, 4);
  // brita exposta: grãos miúdos e algumas pedras maiores, mais gastas nas trilhas
  const trilhaDe = (u) => Math.exp(-(((u - 0.26) / 0.07) ** 2)) + Math.exp(-(((u - 0.74) / 0.07) ** 2));
  const Ag = new Float32Array(w * h), Tg = new Float32Array(w * h);
  espalharPedras(Ag, Tg, w, h, 3.2, r, 0.55, () => 0.72, 0.6);
  espalharPedras(Ag, Tg, w, h, 7, r, 0.3, () => 0.55, 1);
  // máscaras: R trincas, G remendos, B piche nas trincas seladas
  const [cm, mx] = tela(w, h);
  mx.fillStyle = '#000'; mx.fillRect(0, 0, w, h);
  mx.globalCompositeOperation = 'lighter';
  mx.lineCap = 'round'; mx.lineJoin = 'round';
  mx.fillStyle = 'rgb(0,255,0)';
  const remendos = [[0.18, 0.12, 0.32, 0.2], [0.55, 0.55, 0.4, 0.13], [0.03, 0.82, 0.97, 0.06]];
  for (const [u0, v0, du, dv] of remendos) {
    mx.beginPath();
    const p = [[u0, v0], [u0 + du, v0 + (r() - 0.5) * 0.01], [u0 + du + (r() - 0.5) * 0.01, v0 + dv], [u0, v0 + dv + (r() - 0.5) * 0.01]];
    p.forEach(([u, v], k) => (k ? mx.lineTo(u * w, v * h) : mx.moveTo(u * w, v * h)));
    mx.closePath(); mx.fill();
  }
  mx.strokeStyle = 'rgb(255,0,0)';
  for (let i = 0; i < 6; i++) trinca(mx, w, h, r, (i % 3 === 0 ? 0.12 : i % 3 === 1 ? 0.88 : 0.5 + (r() - 0.5) * 0.1) * w, r() * h, Math.PI / 2, 40 + r() * 60, 0.5, 0.7 + r() * 0.5);
  for (let i = 0; i < 4; i++) trinca(mx, w, h, r, r() * w * 0.3, r() * h, (r() - 0.5) * 0.4, 20 + r() * 30, 0.6, 0.6 + r() * 0.4);
  mx.strokeStyle = 'rgb(0,0,255)';
  for (let i = 0; i < 2; i++) trinca(mx, w, h, r, (0.3 + r() * 0.4) * w, r() * h, Math.PI / 2 + (r() - 0.5) * 0.6, 50 + r() * 40, 0.35, 2.2 + r() * 1.2);
  const [mTr, mRe, mPi] = lerMascara(mx, w, h);
  couroDeJacare(mTr, w, h, r, 0.8 * w, 0.32 * h, 48, 80, 13);

  const rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, u = x / w;
      const borda = Math.min(u, 1 - u), pol = polido(x, y), b2 = n2(x, y), ga = gasto(x, y);
      const trilha = trilhaDe(u);
      const oleo = Math.exp(-(((u - 0.5) / 0.05) ** 2)) * (0.6 + 0.4 * pol);
      let g = 0.35 + (n1(x, y) - 0.5) * 0.08 + (b2 - 0.5) * 0.045;
      g -= 0.028 * trilha * (0.7 + 0.6 * pol) + 0.03 * oleo;
      let R = g * 255, G = R, B = R * 1.02;
      let H = 0.5 + (b2 - 0.5) * 0.04;
      // grãos: uns claros (quartzo), a maioria cinza escuro/médio
      const hp = Ag[i];
      if (hp > 0) {
        const tp = Tg[i], t = tp < 0.2 ? 0.48 + tp * 0.5 : 0.25 + (tp - 0.2) * 0.2;
        const m = Math.min(1, hp * 1.6) * (1 - 0.35 * trilha);
        const v = 255 * t;
        R = R * (1 - m) + v * m; G = G * (1 - m) + v * m; B = B * (1 - m) + v * 1.01 * m;
        H += hp * 0.05 * (1 - 0.55 * trilha);
      }
      // remendo: mais escuro e liso, com degrau na borda
      const re = mRe[i];
      if (re > 0) { const k = re * 0.32; R = R * (1 - k) + 60 * k; G = G * (1 - k) + 60 * k; B = B * (1 - k) + 64 * k; H += re * 0.05; }
      // borda quebrada: o asfalto acaba de forma irregular e aparece terra com pedrisco
      const quebra = suave(0.045, 0.012, borda + (ga - 0.5) * 0.045);
      if (quebra > 0) {
        R = R * (1 - quebra) + 118 * quebra; G = G * (1 - quebra) + 101 * quebra; B = B * (1 - quebra) + 78 * quebra;
        H -= 0.08 * quebra;
      }
      // faixas brancas das bordas, gastas
      const f = Math.min(Math.abs(u - 0.06), Math.abs(u - 0.94));
      const faixa = suave(0.011, 0.007, f) * Math.max(0, Math.min(1, (ga - 0.3) * 2.2)) * (1 - quebra);
      if (faixa > 0) { R = R * (1 - faixa) + 214 * faixa; G = G * (1 - faixa) + 210 * faixa; B = B * (1 - faixa) + 196 * faixa; H += 0.01 * faixa; }
      // trinca (sulco escuro) e piche (escuro, mais liso, por cima)
      const pi = mPi[i], tr = Math.min(1, mTr[i]) * (1 - pi);
      if (tr > 0) { R *= 1 - 0.55 * tr; G *= 1 - 0.55 * tr; B *= 1 - 0.55 * tr; H -= 0.12 * tr; }
      if (pi > 0) { const k = pi * 0.6; R = R * (1 - k) + 34 * k; G = G * (1 - k) + 34 * k; B = B * (1 - k) + 37 * k; H = H * (1 - pi) + 0.51 * pi; }
      rgb[i * 3] = R; rgb[i * 3 + 1] = G; rgb[i * 3 + 2] = B; alt[i] = H;
    }
  }
  const cor = gravarCor(rgb, alt, w, h, 2.2, 2);
  cor.normal = normaisDeAltura(alt, w, h, 6);
  return cor;
}

export function texCascalho(tam = 512, opc = {}) {
  const w = tam, h = tam, r = rngDe(opc.semente ?? 23);
  const F = opc.fundo || [150, 132, 104];
  const n1 = fbm(w, h, r, 4, 5), n2 = fbm(w, h, r, 32, 2), estria = fbm(w, h, r, 40, 2, 10), sulco = fbm(w, h, r, 6, 3, 4);
  const areia = fbm(w, h, r, 128, 1);
  // cores das pedras: quase todas acinzentadas/beges, pouca pedra branca
  const cores = opc.cores || [[170, 158, 138], [132, 120, 102], [104, 96, 84], [150, 140, 124], [156, 134, 106], [120, 112, 104], [186, 178, 162], [140, 126, 110]];
  // trilhas (as rodas tiram as pedras e afundam), crista solta no meio e cordão de
  // pedras nas bordas; o desenho das trilhas ondula um pouco ao longo da estrada
  const ondulaDe = (x, y) => (sulco(x, y) - 0.5) * 0.035;
  const trilhaDe = (u, o) => Math.exp(-(((u - 0.29 - o) / 0.065) ** 2)) + Math.exp(-(((u - 0.71 - o) / 0.065) ** 2));
  const bordaDe = (u) => suave(0.13, 0.015, Math.min(u, 1 - u));
  const soltoDe = (u, v) => { const o = ondulaDe(u * w, v * h); return Math.max(0, Math.min(1, 1 - trilhaDe(u, o) * 1.1 + bordaDe(u) * 0.4)); };
  const A = new Float32Array(w * h), T = new Float32Array(w * h);
  const P = opc.pedras || [3.4, 6.5, 12], Q = opc.quantas || [0.9, 0.75, 0.5];   // tamanho (px) e fartura das pedras
  espalharPedras(A, T, w, h, P[0], r, Q[0], (u, v) => 0.55 + 0.3 * soltoDe(u, v), 0.5);
  espalharPedras(A, T, w, h, P[1], r, Q[1], (u, v) => 0.2 + 0.75 * soltoDe(u, v), 0.78);
  espalharPedras(A, T, w, h, P[2], r, Q[2], (u, v) => { const s = soltoDe(u, v); return s < 0.35 ? 0 : 0.15 + 0.6 * s + 0.35 * bordaDe(u); }, 1);
  // buracos rasos e irregulares nas trilhas
  const buracos = [];
  for (let k = 0; k < 3; k++) buracos.push([(r() < 0.5 ? 0.29 : 0.71) * w + (r() - 0.5) * 20, r() * h, 12 + r() * 10, 8 + r() * 6, r() * 10]);
  const rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, u = x / w;
      const o = ondulaDe(x, y), trilha = trilhaDe(u, o);
      const crista = Math.exp(-(((u - 0.5 - o) / 0.06) ** 2)), borda = bordaDe(u), b2 = n2(x, y);
      const k = (n1(x, y) - 0.5) * 0.12 + (b2 - 0.5) * 0.06;
      // fundo: finos de terra (com grão de areia), um pouco mais escuros e
      // acinzentados nas trilhas, com marcas de pneu ao longo da estrada
      const e = estria(x, y) - 0.5, ar = (areia(x, y) - 0.5) * 18;
      let R = F[0] + k * 255 - trilha * (12 + e * 30) + ar;
      let G = F[1] + k * 230 - trilha * (10 + e * 26) + ar * 0.9;
      let B = F[2] + k * 200 - trilha * (5 + e * 18) + ar * 0.7;
      let H = 0.5 - 0.08 * trilha + 0.05 * crista + 0.08 * borda + (b2 - 0.5) * 0.03 + e * 0.02 * trilha + ar * 0.0008;
      const hp = A[i];
      if (hp > 0) {
        const tp = T[i], c = cores[Math.floor(tp * cores.length) % cores.length];
        const v = (0.82 + 0.22 * ((tp * 7.3) % 1)) * (0.84 + 0.22 * hp), m = Math.min(1, hp * 3);
        R = R * (1 - m) + c[0] * v * m; G = G * (1 - m) + c[1] * v * m; B = B * (1 - m) + c[2] * v * m;
        H += hp * 0.13;
      }
      for (const [bx, by, rx, ry, fase] of buracos) {
        let dy = y - by;
        if (dy > h / 2) dy -= h; else if (dy < -h / 2) dy += h;
        const dx = x - bx, ang = Math.atan2(dy, dx);
        const raio = 1 + 0.25 * Math.sin(ang * 3 + fase) + 0.15 * Math.sin(ang * 5 + fase * 2);
        const d2 = ((dx / rx) ** 2 + (dy / ry) ** 2) / (raio * raio);
        if (d2 < 1.5) {
          const fundo = Math.max(0, 1 - d2) ** 1.5;
          H -= fundo * 0.12; R -= fundo * 22; G -= fundo * 20; B -= fundo * 14;
        }
      }
      rgb[i * 3] = R; rgb[i * 3 + 1] = G; rgb[i * 3 + 2] = B; alt[i] = H;
    }
  }
  const cor = gravarCor(rgb, alt, w, h, 3.0, 3);
  cor.normal = normaisDeAltura(alt, w, h, 7);
  return cor;
}

// ---------- terreno ----------
export function texGrama(tam = 512, opc = {}) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(opc.semente ?? 37);
  const F = opc.fundo || [70, 98, 44], S = opc.secar || [40, 18, 0], T = opc.terra || [104, 88, 62];
  // folhas: [fatia, cor de base, variação, opacidade]
  const folhas = opc.folhas || [[0.5, [48, 80, 28], [30, 40, 16], 0.75], [0.85, [100, 126, 52], [40, 30, 20], 0.6], [1, [150, 140, 84], [30, 20, 0], 0.5]];
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 16, 3), seco = fbm(tam, tam, r, 2, 3);
  pintar(ctx, tam, tam, (x, y) => {
    const a = n1(x, y), b = n2(x, y), s = seco(x, y);
    const terra = Math.max(0, (0.38 - a) * 3) * 0.6;
    let R = F[0] + (b - 0.5) * 40 + s * S[0], G = F[1] + (b - 0.5) * 50 + s * S[1], B = F[2] + (b - 0.5) * 20 + s * S[2];
    R = R * (1 - terra) + T[0] * terra; G = G * (1 - terra) + T[1] * terra; B = B * (1 - terra) + T[2] * terra;
    return [R, G, B];
  });
  // folhas de capim
  ctx.lineCap = 'round';
  for (let i = 0; i < tam * tam / 10; i++) {
    const x = r() * tam, y = r() * tam, l = 2 + r() * 5, a = -Math.PI / 2 + (r() - 0.5) * 1.2;
    const v = r();
    const [, C, D, op] = folhas.find((f) => v <= f[0]);
    ctx.strokeStyle = `rgba(${C[0] + r() * D[0]},${C[1] + r() * D[1]},${C[2] + r() * D[2]},${op})`;
    ctx.lineWidth = 0.7 + r() * 0.6;
    for (const dx of [0, -tam, tam]) for (const dy of [0, -tam, tam]) {
      const xx = x + dx, yy = y + dy;
      if (xx < -8 || xx > tam + 8 || yy < -8 || yy > tam + 8) continue;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + Math.cos(a) * l, yy + Math.sin(a) * l); ctx.stroke();
    }
  }
  return textura(c);
}

// Terra batida com pedriscos (valas, barrancos, acostamento de terra)
export function texTerra(tam = 512, opc = {}) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(opc.semente ?? 53);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 24, 3);
  const F = opc.fundo || [118, 98, 72];
  pintar(ctx, tam, tam, (x, y) => {
    const a = n1(x, y), b = n2(x, y);
    const k = (a - 0.5) * 0.16 + (b - 0.5) * 0.08;
    return [F[0] + k * 255, F[1] + k * 220, F[2] + k * 170];
  });
  const cores = opc.cores || [[150, 136, 116], [96, 84, 68], [170, 160, 142], [120, 100, 80]];
  for (let i = 0; i < tam * tam / (opc.pedras ?? 14); i++) {
    const [R, G, B] = cores[Math.floor(r() * cores.length)];
    const rad = 0.5 + r() * r() * 2.4, ry = rad * (0.6 + r() * 0.4), rot = r() * 3;
    const x = r() * tam, y = r() * tam;
    ctx.fillStyle = 'rgba(40,30,20,0.3)';
    circulo(ctx, tam, tam, x + 0.6, y + 0.7, rad, ry, rot);
    const v = 0.85 + r() * 0.3;
    ctx.fillStyle = `rgb(${R * v | 0},${G * v | 0},${B * v | 0})`;
    circulo(ctx, tam, tam, x, y, rad, ry, rot);
  }
  return textura(c);
}

// ---------- vegetação (com transparência) ----------
// Quatro espécies num atlas de 1024 x 512 (uma coluna de 256 px para cada):
// 0 abeto (galhos em camadas caídas nas pontas), 1 pinheiro silvestre (tronco alto
// alaranjado, copa em tufos no alto), 2 bétula (tronco branco, copa leve e vazada),
// 3 abeto jovem (cone denso, para perto da estrada). A luz vem da esquerda e de cima;
// no jogo os planos recebem normais "de cone", então o lado do sol fica mais claro.

function corRGBA(r, g, b, a = 1) { return `rgba(${Math.max(0, Math.min(255, r)) | 0},${Math.max(0, Math.min(255, g)) | 0},${Math.max(0, Math.min(255, b)) | 0},${a})`; }

function tronco(ctx, cx, yBase, yTopo, larg0, larg1, cor) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(cx - larg0, yBase); ctx.lineTo(cx + larg0, yBase);
  ctx.lineTo(cx + larg1, yTopo); ctx.lineTo(cx - larg1, yTopo);
  ctx.closePath(); ctx.fill();
}

function abeto(ctx, x0, w, h, r, jovem, cor = [25, 52, 31]) {
  const cx = x0 + w / 2, topo = h * 0.015, baseCopa = h * (jovem ? 0.985 : 0.9);
  const larg = (t) => w * 0.47 * (0.05 + 0.95 * Math.pow(t, 0.85));
  tronco(ctx, cx, h, topo + h * 0.05, w * 0.03, w * 0.006, '#3b2e24');
  // miolo escuro e irregular: a copa não fica vazada por dentro (só um pouco embaixo)
  ctx.fillStyle = corRGBA(cor[0] * 0.56, cor[1] * 0.54, cor[2] * 0.58);
  ctx.beginPath(); ctx.moveTo(cx, topo + h * 0.01);
  const P = 30;
  for (const lado of [1, -1]) {
    for (let k = 0; k <= P; k++) {
      const kk = lado > 0 ? k : P - k, t = kk / P;
      const y = topo + (baseCopa - topo) * t;
      ctx.lineTo(cx + lado * larg(t) * (jovem ? 0.42 + r() * 0.16 : 0.5 + r() * 0.25), y);
    }
  }
  ctx.closePath(); ctx.fill();
  const n = jovem ? 40 : 44;
  for (let k = 0; k < n; k++) {
    const t = Math.min(1, Math.max(0, (k + (r() - 0.5) * 0.8) / (n - 1)));
    const y = topo + (baseCopa - topo) * Math.pow(t, 0.92);
    for (const lado of [-1, 1]) {
      if (r() < 0.1 && t > 0.15) continue; // galho que falta
      const comp = larg(t) * (jovem ? 0.75 + r() * 0.4 : 0.62 + r() * 0.5), queda = comp * (0.18 + r() * 0.2);
      ctx.strokeStyle = 'rgba(36,30,22,0.9)'; ctx.lineWidth = 0.8 + t * 1.2;
      ctx.beginPath(); ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(cx + lado * comp * 0.6, y + queda * 0.1, cx + lado * comp, y + queda); ctx.stroke();
      // raminhos laterais caídos que enchem o espaço entre as camadas
      const ram = [];
      for (let j = 0; j < 3; j++) { const s = 0.3 + r() * 0.6; ram.push([cx + lado * comp * s, y + queda * s * s, lado * (0.6 + r() * 0.8), 4 + r() * comp * 0.25]); }
      const m = Math.max(7, Math.round(comp / 1.8));
      for (let j = 0; j < m; j++) {
        const s = j / (m - 1), px = cx + lado * comp * s, py = y + queda * s * s + (r() - 0.5) * 4;
        const luz = (0.42 + 0.58 * s) * (lado < 0 ? 1.15 : 0.86) * (0.85 + 0.3 * r()) * (0.9 + 0.2 * (1 - t));
        const nova = s > 0.88 ? 1.2 : 1; // ponta de crescimento novo, mais clara
        for (let q = 0; q < 3; q++) {
          ctx.fillStyle = corRGBA(cor[0] * luz * nova, cor[1] * luz * nova, cor[2] * luz, 0.95);
          ctx.beginPath();
          ctx.ellipse(px + (r() - 0.5) * 3, py + (r() - 0.25) * 5, 2.2 + r() * 2.8, 1.4 + r() * 2, lado * (0.3 + s * 0.4) + (r() - 0.5) * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const [rx, ry, dir, l] of ram) {
        for (let q = 0; q < 5; q++) {
          const s = q / 4, px = rx + dir * l * 0.5 * s, py = ry + l * s;
          const luz = (0.6 + 0.3 * s) * (lado < 0 ? 1.1 : 0.85) * (0.8 + 0.3 * r());
          ctx.fillStyle = corRGBA(cor[0] * 0.92 * luz, cor[1] * 0.92 * luz, cor[2] * 0.93 * luz, 0.95);
          ctx.beginPath(); ctx.ellipse(px, py, 2 + r() * 2, 1.4 + r() * 1.6, dir * 0.8, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
}

function pinheiro(ctx, x0, w, h, r) {
  const cx = x0 + w / 2 + (r() - 0.5) * 6;
  // tronco alto: cinza-marrom embaixo e alaranjado em cima, com casca riscada
  const g = ctx.createLinearGradient(0, h, 0, h * 0.2);
  g.addColorStop(0, '#4a3a2e'); g.addColorStop(0.45, '#7a4e32'); g.addColorStop(1, '#b8693c');
  tronco(ctx, cx, h, h * 0.12, w * 0.032, w * 0.012, g);
  ctx.strokeStyle = 'rgba(40,28,20,0.5)'; ctx.lineWidth = 1;
  for (let k = 0; k < 40; k++) {
    const y = h * (0.35 + r() * 0.63), lw = w * 0.03 * (y / h);
    ctx.beginPath(); ctx.moveTo(cx - lw * r(), y); ctx.lineTo(cx + lw * r(), y + 2); ctx.stroke();
  }
  // braços tortos subindo até os tufos da copa
  const tufos = [];
  const nT = 6 + Math.floor(r() * 3);
  for (let k = 0; k < nT; k++) {
    const yb = h * (0.16 + 0.32 * (k / nT)) + (r() - 0.5) * h * 0.03;
    const lado = k % 2 ? 1 : -1, alcance = w * (0.12 + r() * 0.26) * (k === 0 ? 0.3 : 1);
    const ex = cx + lado * alcance, ey = yb - h * (0.02 + r() * 0.05);
    ctx.strokeStyle = '#5a3a26'; ctx.lineWidth = 2.2 - k * 0.15;
    ctx.beginPath(); ctx.moveTo(cx, yb + h * 0.03);
    ctx.quadraticCurveTo(cx + lado * alcance * 0.4, yb, ex, ey); ctx.stroke();
    tufos.push([ex, ey, w * (0.1 + r() * 0.08), h * (0.04 + r() * 0.025)]);
  }
  tufos.push([cx, h * 0.06, w * 0.13, h * 0.035]); // topo
  // cada tufo é uma nuvem achatada de agulhas, feita de 3 a 4 bolos que se sobrepõem;
  // embaixo mais escuro (sombra), em cima e à esquerda mais claro
  for (const [tx, ty, rx0, ry0] of tufos) {
    const bolos = 3 + Math.floor(r() * 2);
    for (let b = 0; b < bolos; b++) {
      const bx = tx + (r() - 0.5) * rx0 * 1.1, by = ty + (r() - 0.5) * ry0 * 0.8;
      const rx = rx0 * (0.55 + r() * 0.35), ry = ry0 * (0.5 + r() * 0.35);
      for (let q = 0; q < 110; q++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r());
        const px = bx + Math.cos(a) * rx * d, py = by + Math.sin(a) * ry * d;
        const luz = (1.0 - 0.55 * ((py - by) / ry) - 0.2 * ((px - bx) / rx)) * (0.78 + 0.4 * r());
        ctx.fillStyle = corRGBA(44 * luz, 70 * luz, 46 * luz, 0.95);
        ctx.beginPath(); ctx.ellipse(px, py, 2 + r() * 3, 1.3 + r() * 1.8, (r() - 0.5) * 1.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function betula(ctx, x0, w, h, r, verde = [92, 128, 50], amarelas = 0.08) {
  const cx = x0 + w / 2;
  // tronco branco com marcas pretas, inclinado de leve
  tronco(ctx, cx, h, h * 0.25, w * 0.026, w * 0.012, '#e4e0d6');
  ctx.fillStyle = 'rgba(30,28,26,0.85)';
  for (let k = 0; k < 34; k++) {
    const y = h * (0.3 + r() * 0.68), lw = w * 0.024;
    ctx.fillRect(cx - lw + r() * lw, y, lw * (0.4 + r() * 0.9), 1 + r() * 1.5);
  }
  // galhos finos
  ctx.strokeStyle = 'rgba(50,44,40,0.9)';
  for (let k = 0; k < 12; k++) {
    const yb = h * (0.22 + r() * 0.4), lado = r() < 0.5 ? -1 : 1;
    ctx.lineWidth = 1 + r();
    ctx.beginPath(); ctx.moveTo(cx, yb);
    ctx.quadraticCurveTo(cx + lado * w * 0.15, yb - h * 0.05, cx + lado * w * (0.2 + r() * 0.2), yb - h * (0.08 + r() * 0.1)); ctx.stroke();
  }
  // copa: muitas folhas pequenas, com buracos, mais clara em cima à esquerda
  const fc = h * 0.37, rx = w * 0.38, ry = h * 0.32, f1 = r() * 6, f2 = r() * 6;
  for (let q = 0; q < 5600; q++) {
    const a = r() * Math.PI * 2;
    const contorno = 1 + 0.1 * Math.sin(a * 3 + f1) + 0.07 * Math.sin(a * 7 + f2) + (Math.sin(a) > 0.6 ? 0.1 : 0); // galhos caídos embaixo
    const d = Math.sqrt(r()) * contorno;
    const px = cx + Math.cos(a) * rx * d, py = fc + Math.sin(a) * ry * d;
    const buraco = Math.sin(px * 0.11 + Math.cos(py * 0.07) * 3) * Math.cos(py * 0.09 + px * 0.03);
    if (buraco > 0.55 && d > 0.25) continue;
    const luz = (1.08 - 0.35 * ((px - cx) / rx + (py - fc) / ry)) * (0.75 + 0.45 * r());
    const amarela = r() < amarelas;
    ctx.fillStyle = amarela ? corRGBA(170 * luz, 168 * luz, 70 * luz, 0.95) : corRGBA(verde[0] * luz, verde[1] * luz, verde[2] * luz, 0.95);
    ctx.beginPath(); ctx.ellipse(px, py, 1.6 + r() * 2, 1.2 + r() * 1.4, r() * 3, 0, Math.PI * 2); ctx.fill();
  }
}

export function texArvores(w = 256, h = 512) {
  const [c, ctx] = tela(w * 4, h);
  ctx.clearRect(0, 0, w * 4, h);
  abeto(ctx, 0, w, h, rngDe(101), false);
  pinheiro(ctx, w, w, h, rngDe(131));
  betula(ctx, w * 2, w, h, rngDe(151));
  abeto(ctx, w * 3, w, h, rngDe(171), true);
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Touceira de capim: folhas finas que afinam na ponta, verdes e algumas secas,
// mais claras nas pontas
export function texCapim(w = 256, h = 128, opc = {}) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(opc.semente ?? 211);
  const parteSeca = opc.seca ?? 0.2;
  const verdeBase = opc.verde || [70, 104, 40], verdePonta = opc.verdePonta || [128, 156, 66];
  const secaBase = opc.secaBase || [150, 136, 82], secaPonta = opc.secaPonta || [196, 182, 120];
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    const x = w * (0.5 + (r() + r() + r() - 1.5) * 0.36), comp = h * (0.3 + r() * 0.66) * (1 - Math.abs(x / w - 0.5) * 0.9);
    const a = -Math.PI / 2 + (x / w - 0.5) * 1.3 + (r() - 0.5) * 0.5;
    const seca = r() < parteSeca, v = 0.75 + r() * 0.5;
    const ex = x + Math.cos(a) * comp, ey = h + Math.sin(a) * comp, mx = x + Math.cos(a) * comp * 0.5 + (r() - 0.5) * 6, my = h + Math.sin(a) * comp * 0.55;
    const base = seca ? secaBase : verdeBase, ponta = seca ? secaPonta : verdePonta;
    const larg = 1.2 + r() * 1.4;
    const g = ctx.createLinearGradient(x, h, ex, ey);
    g.addColorStop(0, corRGBA(base[0] * v * 0.7, base[1] * v * 0.7, base[2] * v * 0.7));
    g.addColorStop(1, corRGBA(ponta[0] * v, ponta[1] * v, ponta[2] * v));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - larg, h);
    ctx.quadraticCurveTo(mx - larg * 0.6, my, ex, ey);
    ctx.quadraticCurveTo(mx + larg * 0.6, my, x + larg, h);
    ctx.closePath(); ctx.fill();
  }
  return textura(c, false);
}

// ---------- céu ----------
export function texNuvem(w = 256, h = 128, semente = 5) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(semente);
  for (let i = 0; i < 40; i++) {
    const x = w * (0.15 + r() * 0.7), y = h * (0.35 + r() * 0.35), rad = h * (0.12 + r() * 0.22);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const base = 235 + r() * 20;
    g.addColorStop(0, `rgba(${base},${base},${base + 5},0.55)`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
  return textura(c, false);
}

// Faixa de montanhas ao longe para fechar o horizonte (repete em volta). A base
// some na névoa da cor do horizonte, igual à neblina da cena, para emendar com
// o terreno. No anel da cena, o horizonte fica a 67,5% da altura da imagem.
export function texMontanhas(w = 1024, h = 256, nevoa = 0xc9d8e6, cores = null) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(77);
  const cc = cores || [[128, 146, 170], [98, 118, 128], [62, 84, 74]];
  const camadas = [
    { amp: 0.40, base: 0.64, cor: cc[0], ondas: 3 },
    { amp: 0.27, base: 0.69, cor: cc[1], ondas: 6 },
    { amp: 0.15, base: 0.73, cor: cc[2], ondas: 13 },
  ];
  for (const cam of camadas) {
    const fases = Array.from({ length: 4 }, () => r() * Math.PI * 2);
    ctx.fillStyle = `rgb(${cam.cor.join(',')})`;
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const t = x / w * Math.PI * 2;
      const y = cam.base - cam.amp * (0.5 * Math.sin(t * cam.ondas + fases[0]) * 0.5 + 0.25 * Math.sin(t * cam.ondas * 2.3 + fases[1]) +
        0.12 * Math.sin(t * cam.ondas * 5.1 + fases[2]) + 0.06 * Math.sin(t * cam.ondas * 11 + fases[3]) + 0.5);
      ctx.lineTo(x, y * h);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  }
  // névoa: só sobre as montanhas (source-atop), mais forte embaixo
  const R = (nevoa >> 16) & 255, G = (nevoa >> 8) & 255, B = nevoa & 255;
  const g = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.70);
  g.addColorStop(0, `rgba(${R},${G},${B},0.15)`);
  g.addColorStop(1, `rgba(${R},${G},${B},1)`);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  const t = textura(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Sombra suave sob o carro: retângulo arredondado do tamanho da carroceria,
// com a borda esfumada. A imagem cobre 5,4 x 2,6 m (o plano da sombra na cena).
export function texSombra(w = 128, h = 64) {
  const [c, ctx] = tela(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const X = ((x + 0.5) / w - 0.5) * 5.4, Y = ((y + 0.5) / h - 0.5) * 2.6;
      const qx = Math.abs(X) - 2.1 + 0.3, qy = Math.abs(Y) - 0.8 + 0.3;
      const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.3;
      const k = (y * w + x) * 4;
      d[k] = d[k + 1] = d[k + 2] = 0;
      d[k + 3] = 255 * 0.72 * (1 - sm(-0.3, 0.5, sdf));
    }
  }
  ctx.putImageData(img, 0, 0);
  return textura(c, false, false);
}

// Nuvem de poeira: mancha redonda e macia (cor vem do material)
export function texPoeira(tam = 64) {
  const [c, ctx] = tela(tam, tam);
  const g = ctx.createRadialGradient(tam / 2, tam / 2, 0, tam / 2, tam / 2, tam / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, tam, tam);
  return textura(c, false, false);
}

// Decalques do carro: 555, SUBARU, número de porta
export function texDecalques(w = 1024, h = 512) {
  const [c, ctx] = tela(w, h);
  ctx.clearRect(0, 0, w, h);
  // 0) "555" amarelo grande (porta e capô): metade de cima à esquerda
  ctx.fillStyle = '#f2c200';
  ctx.font = 'italic 900 200px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('555', w * 0.25, h * 0.27);
  // 1) faixa SUBARU do para-brisa: metade de cima à direita
  ctx.fillStyle = '#0c1a3a';
  ctx.fillRect(w * 0.5, h * 0.06, w * 0.5, h * 0.36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 120px "Arial Black", Arial, sans-serif';
  ctx.fillText('SUBARU', w * 0.75, h * 0.25);
  // 2) placa de rali com número: embaixo à esquerda
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(w * 0.04, h * 0.56, w * 0.42, h * 0.38);
  ctx.strokeStyle = '#d01e24'; ctx.lineWidth = 14;
  ctx.strokeRect(w * 0.04 + 7, h * 0.56 + 7, w * 0.42 - 14, h * 0.38 - 14);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 150px Arial, sans-serif';
  ctx.fillText('4', w * 0.25, h * 0.76);
  // 3) "Prodrive"/faixa amarela fina: embaixo à direita
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(w * 0.52, h * 0.66, w * 0.46, h * 0.07);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText('WORLD RALLY TEAM', w * 0.75, h * 0.86);
  const t = textura(c, false);
  return t;
}

// Aro dourado com seis raios
export function texAro(tam = 256) {
  const [c, ctx] = tela(tam, tam);
  const m = tam / 2;
  ctx.fillStyle = '#151515';
  ctx.beginPath(); ctx.arc(m, m, m, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a227';
  ctx.beginPath(); ctx.arc(m, m, m * 0.98, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a2418';
  for (let k = 0; k < 6; k++) {
    const a0 = k / 6 * Math.PI * 2 + 0.22, a1 = a0 + Math.PI / 3 - 0.44;
    ctx.beginPath();
    ctx.moveTo(m + Math.cos(a0) * m * 0.34, m + Math.sin(a0) * m * 0.34);
    ctx.arc(m, m, m * 0.84, a0, a1);
    ctx.lineTo(m + Math.cos(a1) * m * 0.34, m + Math.sin(a1) * m * 0.34);
    ctx.closePath(); ctx.fill();
  }
  const g = ctx.createRadialGradient(m * 0.8, m * 0.7, 0, m, m, m);
  g.addColorStop(0, 'rgba(255,240,190,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0.15)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m, m, m * 0.98, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a7020';
  ctx.beginPath(); ctx.arc(m, m, m * 0.14, 0, Math.PI * 2); ctx.fill();
  return textura(c, false);
}

// Ruído em grande escala para o terreno (três canais independentes, linear): o
// shader usa para variar o tom da grama e misturar duas escalas da textura, e
// assim a repetição a cada 4,5 m some.
export function texMacro(tam = 256) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(301);
  const a = fbm(tam, tam, r, 3, 4), b = fbm(tam, tam, r, 5, 3), d = fbm(tam, tam, r, 2, 4);
  pintar(ctx, tam, tam, (x, y) => [a(x, y) * 255, b(x, y) * 255, d(x, y) * 255]);
  return textura(c, true, false);
}

// Rocha: cinza com veios, manchas de líquen e pontos escuros (mapa esférico da pedra)
export function texRocha(tam = 256, opc = {}) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(opc.semente ?? 331);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 16, 3), veio = fbm(tam, tam, r, 6, 3, 0.25);
  const base = opc.base ?? 128, fl = opc.liquen ?? 1, fv = opc.veio ?? 1;
  pintar(ctx, tam, tam, (x, y) => {
    const a = n1(x, y), b = n2(x, y), v = Math.abs(veio(x, y) - 0.5);
    let g = base + (a - 0.5) * 70 + (b - 0.5) * 40 - Math.max(0, 0.04 - v) * 900 * fv;
    const liquen = fl * Math.max(0, (b - 0.62) * 4) * (a > 0.5 ? 1 : 0.3);
    return [g * (1 - liquen * 0.3) + 150 * liquen * 0.3, g * (1 - liquen * 0.3) + 160 * liquen * 0.3, g * 0.96 * (1 - liquen * 0.3) + 110 * liquen * 0.3];
  });
  for (let i = 0; i < 500; i++) {
    const v = r() < 0.5 ? 60 : 190;
    ctx.fillStyle = `rgba(${v},${v},${v - 6},${0.25 + r() * 0.3})`;
    circulo(ctx, tam, tam, r() * tam, r() * tam, 0.6 + r() * 1.2, 0.6 + r(), 0);
  }
  return textura(c);
}

// ---------- Grécia: chão seco, cascalho claro, oliveiras, ciprestes, pinheiros e arbustos ----------
// Chão de encosta mediterrânea no verão: capim seco cor de palha, manchas de terra
// clara, tufos escuros de arbusto baixo e pedrinhas de calcário.
export function texChaoSeco(tam = 512) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(401);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 16, 3), terra = fbm(tam, tam, r, 3, 4);
  pintar(ctx, tam, tam, (x, y) => {
    const a = n1(x, y), b = n2(x, y), t = terra(x, y);
    const nu = Math.max(0, Math.min(1, (t - 0.5) * 3.2));          // terra nua
    let R = 166 + (b - 0.5) * 46 + (a - 0.5) * 30, G = 146 + (b - 0.5) * 40 + (a - 0.5) * 24, B = 94 + (b - 0.5) * 24;
    R = R * (1 - nu) + (178 + (a - 0.5) * 30) * nu; G = G * (1 - nu) + (160 + (a - 0.5) * 26) * nu; B = B * (1 - nu) + (128 + (a - 0.5) * 20) * nu;
    return [R, G, B];
  });
  ctx.lineCap = 'round';
  // talos de capim seco (palha, alguns cinza-esverdeados)
  for (let i = 0; i < tam * tam / 9; i++) {
    const x = r() * tam, y = r() * tam, l = 2 + r() * 6, a = -Math.PI / 2 + (r() - 0.5) * 1.4;
    const v = r();
    ctx.strokeStyle = v < 0.55 ? corRGBA(196 + r() * 30, 176 + r() * 24, 112 + r() * 20, 0.7)
      : v < 0.85 ? corRGBA(140 + r() * 30, 124 + r() * 20, 80, 0.6) : corRGBA(120, 128, 92, 0.55);
    ctx.lineWidth = 0.6 + r() * 0.7;
    for (const dx of [0, -tam, tam]) for (const dy of [0, -tam, tam]) {
      const xx = x + dx, yy = y + dy;
      if (xx < -8 || xx > tam + 8 || yy < -8 || yy > tam + 8) continue;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + Math.cos(a) * l, yy + Math.sin(a) * l); ctx.stroke();
    }
  }
  // tufos escuros de arbusto rasteiro (tomilho, carrasco) e pedrinhas claras
  for (let i = 0; i < 70; i++) {
    const x = r() * tam, y = r() * tam, rad = 1.5 + r() * r() * 5;
    ctx.fillStyle = 'rgba(40,36,20,0.35)';
    circulo(ctx, tam, tam, x + 1, y + 1.2, rad, rad * 0.8, 0);
    for (let k = 0; k < 9; k++) {
      ctx.fillStyle = corRGBA(64 + r() * 30, 78 + r() * 30, 44 + r() * 16, 0.9);
      circulo(ctx, tam, tam, x + (r() - 0.5) * rad * 1.4, y + (r() - 0.5) * rad * 1.1, rad * (0.3 + r() * 0.35), rad * (0.25 + r() * 0.3), r() * 3);
    }
  }
  for (let i = 0; i < tam * tam / 60; i++) {
    const rad = 0.5 + r() * r() * 2.6, x = r() * tam, y = r() * tam, v = 0.85 + r() * 0.25;
    ctx.fillStyle = 'rgba(60,50,36,0.3)';
    circulo(ctx, tam, tam, x + 0.6, y + 0.7, rad, rad * 0.75, 0);
    ctx.fillStyle = corRGBA(212 * v, 204 * v, 188 * v);
    circulo(ctx, tam, tam, x, y, rad, rad * 0.75, r() * 3);
  }
  return textura(c);
}

// Oliveira: tronco curto, torto e rachado, que se abre em braços; copa larga e baixa
// de folhas miúdas verde-acinzentadas (prateadas por baixo), com vãos. Ocupa a metade
// de baixo da coluna (fica quadrada no jogo).
function oliveira(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, base = h, topoTronco = h * 0.8;
  // troncos entrelaçados
  for (let t = 0; t < 3; t++) {
    const dx = (t - 1) * w * 0.035, curva = (r() - 0.5) * w * 0.12;
    ctx.strokeStyle = t === 1 ? '#5f554b' : '#4c443c'; ctx.lineWidth = w * (0.05 - t * 0.008);
    ctx.beginPath(); ctx.moveTo(cx + dx, base);
    ctx.bezierCurveTo(cx + dx + curva, h * 0.92, cx - dx - curva, h * 0.86, cx + dx * 2 + (r() - 0.5) * w * 0.1, topoTronco);
    ctx.stroke();
  }
  // braços até a copa
  const pontas = [];
  for (let k = 0; k < 7; k++) {
    const lado = k % 2 ? 1 : -1, alc = w * (0.12 + r() * 0.3);
    const ex = cx + lado * alc, ey = h * (0.6 + r() * 0.12);
    ctx.strokeStyle = '#564c42'; ctx.lineWidth = 2.5 + r() * 2;
    ctx.beginPath(); ctx.moveTo(cx + (r() - 0.5) * 8, topoTronco + 4);
    ctx.quadraticCurveTo(cx + lado * alc * 0.4, h * 0.72, ex, ey); ctx.stroke();
    pontas.push([ex, ey]);
  }
  // copa: nuvens de folhinhas em vários bolos, mais claras em cima à esquerda
  const bolos = [[cx, h * 0.62, w * 0.42, h * 0.11]];
  for (const [px, py] of pontas) bolos.push([px, py - h * 0.01, w * (0.12 + r() * 0.08), h * (0.05 + r() * 0.03)]);
  for (const [bx, by, rx, ry] of bolos) {
    const n = Math.round(rx * ry * 0.5);
    for (let q = 0; q < n; q++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const px = bx + Math.cos(a) * rx * d, py = by + Math.sin(a) * ry * d;
      const buraco = Math.sin(px * 0.13 + Math.cos(py * 0.09) * 3) * Math.cos(py * 0.11 + px * 0.04);
      if (buraco > 0.6 && d > 0.3) continue;
      const luz = (1.05 - 0.4 * ((py - by) / ry) - 0.2 * ((px - bx) / rx)) * (0.78 + 0.4 * r());
      const prata = r() < 0.3;
      ctx.fillStyle = prata ? corRGBA(168 * luz, 174 * luz, 150 * luz, 0.95) : corRGBA(104 * luz, 116 * luz, 76 * luz, 0.95);
      ctx.beginPath(); ctx.ellipse(px, py, 1.4 + r() * 2.2, 0.8 + r() * 1.1, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Cipreste: coluna estreita em forma de chama, verde muito escuro e denso.
function cipreste(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, topo = h * 0.02, base = h * 0.97;
  const larg = (t) => w * 0.16 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (t < 0.92 ? 1 : 1 - (t - 0.92) * 6) + w * 0.01;
  tronco(ctx, cx, h, base - h * 0.04, w * 0.018, w * 0.012, '#3d3128');
  ctx.fillStyle = 'rgb(18,34,20)';
  ctx.beginPath(); ctx.moveTo(cx, topo);
  for (let k = 0; k <= 40; k++) { const t = k / 40; ctx.lineTo(cx + larg(t) * (0.85 + r() * 0.2), topo + (base - topo) * t); }
  for (let k = 40; k >= 0; k--) { const t = k / 40; ctx.lineTo(cx - larg(t) * (0.85 + r() * 0.2), topo + (base - topo) * t); }
  ctx.closePath(); ctx.fill();
  for (let q = 0; q < 5200; q++) {
    const t = Math.pow(r(), 0.9), y = topo + (base - topo) * t, lw = larg(t);
    const xr = (r() * 2 - 1), px = cx + xr * lw;
    const luz = (1.0 - 0.45 * xr) * (0.8 + 0.4 * r()) * (0.9 + 0.2 * (1 - t));
    ctx.fillStyle = corRGBA(34 * luz, 60 * luz, 34 * luz, 0.95);
    ctx.beginPath(); ctx.ellipse(px, y, 1.5 + r() * 2, 2 + r() * 2.5, (r() - 0.5) * 0.8, 0, Math.PI * 2); ctx.fill();
  }
}

// Pinheiro-de-alepo: tronco cinza que entorta, copa aberta e irregular em tufos
// verde-claros acinzentados, no terço de cima.
function pinheiroAlepo(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, inclina = (r() < 0.5 ? -1 : 1) * w * (0.06 + r() * 0.1);
  const eixo = (y) => cx + inclina * Math.pow(Math.max(0, (h - y) / (h * 0.62)), 1.4);
  ctx.fillStyle = '#5e5145';
  ctx.beginPath();
  for (let k = 0; k <= 20; k++) { const y = h - k / 20 * h * 0.62; ctx.lineTo(eixo(y) - w * (0.045 - k * 0.0014), y); }
  for (let k = 20; k >= 0; k--) { const y = h - k / 20 * h * 0.62; ctx.lineTo(eixo(y) + w * (0.045 - k * 0.0014), y); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,32,26,0.5)'; ctx.lineWidth = 1;
  for (let k = 0; k < 30; k++) { const y = h * (0.45 + r() * 0.53); ctx.beginPath(); ctx.moveTo(eixo(y) - 4, y); ctx.lineTo(eixo(y) + 3, y + 3); ctx.stroke(); }
  // braços abertos em leque e tufos em camadas, copa larga e irregular
  const tufos = [];
  for (let k = 0; k < 13; k++) {
    const yb = h * (0.3 + 0.24 * r()), lado = r() < 0.5 ? -1 : 1, alc = w * (0.08 + r() * 0.34);
    const sx = eixo(yb), ex = sx + lado * alc, ey = yb - h * (0.03 + r() * 0.1);
    ctx.strokeStyle = '#54473b'; ctx.lineWidth = 2 + r() * 2;
    ctx.beginPath(); ctx.moveTo(sx, yb + 6); ctx.quadraticCurveTo(sx + lado * alc * 0.5, yb - h * 0.01, ex, ey); ctx.stroke();
    tufos.push([ex, ey, w * (0.1 + r() * 0.1), h * (0.04 + r() * 0.03)]);
    if (r() < 0.6) tufos.push([sx + lado * alc * 0.55, yb - h * 0.03, w * (0.08 + r() * 0.06), h * (0.03 + r() * 0.02)]);
  }
  tufos.push([eixo(h * 0.25), h * 0.2, w * 0.2, h * 0.06]);
  for (const [tx, ty, rx0, ry0] of tufos) {
    for (let b = 0; b < 4; b++) {
      const bx = tx + (r() - 0.5) * rx0, by = ty + (r() - 0.5) * ry0 * 0.8, rx = rx0 * (0.55 + r() * 0.4), ry = ry0 * (0.55 + r() * 0.4);
      for (let q = 0; q < 120; q++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r());
        const px = bx + Math.cos(a) * rx * d, py = by + Math.sin(a) * ry * d;
        const luz = (1.02 - 0.55 * ((py - by) / ry) - 0.2 * ((px - bx) / rx)) * (0.8 + 0.4 * r());
        ctx.fillStyle = corRGBA(80 * luz, 106 * luz, 66 * luz, 0.95);
        ctx.beginPath(); ctx.ellipse(px, py, 2 + r() * 3, 1.2 + r() * 1.6, (r() - 0.5) * 1.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

// Arbusto do mato baixo (lentisco, carrasco): moita densa e arredondada, verde
// escuro com reflexos, alguns galhos secos. Ocupa o quarto de baixo da coluna.
function arbusto(ctx, x0, w, h, r) {
  const alto = h * 0.24;
  const bolos = [];
  // fileira de baixo encostada no chão e bolos de cima, mais altos no meio
  for (let k = 0; k < 8; k++) { const u = 0.1 + (k + r() * 0.8) / 8 * 0.8, ry = alto * (0.18 + r() * 0.1); bolos.push([x0 + w * u, h - ry * 0.7, w * (0.07 + r() * 0.05), ry]); }
  for (let k = 0; k < 10; k++) {
    const u = 0.15 + r() * 0.7, perfil = Math.sin(Math.PI * u);
    bolos.push([x0 + w * u, h - alto * (0.3 + 0.5 * perfil * (0.6 + r() * 0.4)), w * (0.06 + r() * 0.07), alto * (0.16 + r() * 0.14)]);
  }
  for (const [bx, by, rx, ry] of bolos) {
    for (let q = 0; q < Math.round(rx * ry * 1.6); q++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const px = bx + Math.cos(a) * rx * d, py = by + Math.sin(a) * ry * d;
      if (py > h - 1) continue;
      const luz = (1.08 - 0.55 * ((py - by) / ry) - 0.2 * ((px - bx) / rx)) * (0.7 + 0.5 * r()) * (0.75 + 0.25 * (1 - (py - (h - alto)) / alto));
      const seco = r() < 0.07;
      ctx.fillStyle = seco ? corRGBA(150 * luz, 128 * luz, 84 * luz, 0.95) : corRGBA(60 * luz, 80 * luz, 44 * luz, 0.95);
      ctx.beginPath(); ctx.ellipse(px, py, 1.3 + r() * 1.8, 0.9 + r() * 1.3, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function texArvoresGregas(w = 256, h = 512) {
  const [c, ctx] = tela(w * 4, h);
  ctx.clearRect(0, 0, w * 4, h);
  oliveira(ctx, 0, w, h, rngDe(503));
  cipreste(ctx, w, w, h, rngDe(521));
  pinheiroAlepo(ctx, w * 2, w, h, rngDe(547));
  arbusto(ctx, w * 3, w, h, rngDe(563));
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Tudo o que muda no cenário da Grécia (desenhado só quando o primeiro estágio de lá é montado)
export function texturasGrecia() {
  return {
    grama: texChaoSeco(),
    terra: texTerra(512, { semente: 611, fundo: [172, 156, 128], pedras: 9,
      cores: [[214, 208, 194], [190, 180, 162], [152, 140, 120], [200, 176, 146]] }),
    cascalho: texCascalho(512, { semente: 617, fundo: [176, 162, 138],
      cores: [[210, 202, 186], [186, 174, 154], [162, 150, 130], [222, 216, 202], [194, 172, 144], [152, 142, 128], [232, 226, 212], [180, 154, 126]] }),
    arvores: texArvoresGregas(),
    capim: texCapim(256, 128, { semente: 619, seca: 0.82, secaBase: [156, 138, 84], secaPonta: [214, 196, 132], verde: [86, 98, 56], verdePonta: [130, 138, 84] }),
    rocha: texRocha(256, { semente: 631, base: 176, liquen: 0.25, veio: 0.35 }),
  };
}

// ---------- País de Gales: floresta plantada no outono ----------
// Samambaia-das-águias (bracken): frondes arqueadas que nascem do chão, cor de ferrugem
// no outono, com algumas ainda verdes. Ocupa a parte de baixo da coluna do atlas.
function samambaia(ctx, x0, w, h, r) {
  const alto = h * 0.25;
  for (let k = 0; k < 46; k++) {
    const lado = r() < 0.5 ? -1 : 1, bx = x0 + w * (0.5 + (r() - 0.5) * 0.62), comp = alto * (0.55 + r() * 0.5);
    const abre = lado * (0.15 + r() * 0.75), verde = r() < 0.16, v = 0.65 + r() * 0.5;
    const C = verde ? [92, 104, 44] : [[136, 92, 50], [116, 78, 44], [152, 112, 66], [94, 66, 42]][Math.floor(r() * 4)];
    let px = bx, py = h;
    const N = 15;
    for (let j = 1; j <= N; j++) {
      const t = j / N, ang = -Math.PI / 2 + abre * (0.35 + 1.5 * t * t);
      const nx = px + Math.cos(ang) * comp / N, ny = py + Math.sin(ang) * comp / N;
      ctx.strokeStyle = corRGBA(C[0] * v * 0.6, C[1] * v * 0.6, C[2] * v * 0.6); ctx.lineWidth = 1.5 - t;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
      const l = w * 0.085 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) * (0.8 + r() * 0.4);
      const luz = v * (0.72 + 0.45 * t);
      if (t > 0.22) for (const s of [-1, 1]) {
        ctx.fillStyle = corRGBA(C[0] * luz, C[1] * luz, C[2] * luz, 0.96);
        const a = ang + s * 1.15;
        ctx.beginPath(); ctx.ellipse(nx + Math.cos(a) * l * 0.5, ny + Math.sin(a) * l * 0.5, l * 0.52, 1.5 + r() * 1.1, a, 0, Math.PI * 2); ctx.fill();
      }
      px = nx; py = ny;
    }
  }
}

// Atlas de 5 colunas: 0 e 1 abeto-de-sitka adulto (azulado), 2 bétula de folha
// amarelando, 3 abeto-de-sitka jovem, 4 samambaia
export function texArvoresGalesas(w = 256, h = 512) {
  const [c, ctx] = tela(w * 5, h);
  ctx.clearRect(0, 0, w * 5, h);
  abeto(ctx, 0, w, h, rngDe(701), false, [46, 76, 55]);
  abeto(ctx, w, w, h, rngDe(727), false, [52, 80, 50]);
  betula(ctx, w * 2, w, h, rngDe(733), [104, 112, 50], 0.22);
  abeto(ctx, w * 3, w, h, rngDe(739), true, [56, 90, 64]);
  samambaia(ctx, w * 4, w, h, rngDe(743));
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Casca e topo das toras empilhadas na beira da estrada: metade esquerda casca (enrolada
// na tora), metade direita o corte claro com os anéis
export function texTora(tam = 128) {
  const [c, ctx] = tela(tam * 2, tam);
  const r = rngDe(751);
  ctx.fillStyle = '#5d5148'; ctx.fillRect(0, 0, tam, tam);
  for (let i = 0; i < 900; i++) {
    const v = 0.65 + r() * 0.7;
    ctx.fillStyle = corRGBA(98 * v, 84 * v, 72 * v, 0.55);
    ctx.fillRect(r() * tam, r() * tam, 3 + r() * 9, 1 + r() * 2.5);
  }
  ctx.fillStyle = '#6b5a4a'; ctx.fillRect(tam, 0, tam, tam);
  const cx = tam * 1.5, cy = tam / 2;
  for (let k = 26; k > 0; k--) {
    const t = k / 26, v = 0.86 + 0.14 * (k % 2) - 0.12 * (1 - t);
    ctx.fillStyle = corRGBA(214 * v, 178 * v, 128 * v);
    ctx.beginPath(); ctx.ellipse(cx + (r() - 0.5) * 1.5, cy, tam * 0.47 * t, tam * 0.45 * t, 0, 0, Math.PI * 2); ctx.fill();
  }
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Tudo o que muda no cenário do País de Gales: grama molhada com capim palha, barro
// cinzento, cascalho de ardósia, abetos plantados, samambaia e pedra com musgo
export function texturasGales() {
  return {
    grama: texGrama(512, { semente: 757, fundo: [84, 104, 54], secar: [44, 24, 16], terra: [84, 76, 60],
      folhas: [[0.5, [54, 82, 32], [34, 38, 18], 0.75], [0.8, [100, 122, 58], [36, 28, 20], 0.6], [1, [158, 148, 100], [34, 28, 22], 0.5]] }),
    terra: texTerra(512, { semente: 761, fundo: [98, 88, 74], pedras: 11,
      cores: [[134, 130, 124], [92, 88, 84], [116, 108, 98], [156, 150, 142]] }),
    cascalho: texCascalho(512, { semente: 769, fundo: [120, 115, 106], pedras: [2.8, 4.8, 8], quantas: [0.9, 0.7, 0.3],
      cores: [[142, 140, 136], [112, 112, 112], [92, 94, 98], [128, 122, 114], [136, 126, 112], [104, 102, 100], [164, 162, 158], [118, 110, 98]] }),
    arvores: texArvoresGalesas(),
    capim: texCapim(256, 128, { semente: 773, seca: 0.6, secaBase: [138, 118, 70], secaPonta: [206, 182, 124], verde: [66, 84, 36], verdePonta: [118, 130, 62] }),
    rocha: texRocha(256, { semente: 787, base: 112, liquen: 1.1, veio: 0.7 }),
    tora: texTora(),
  };
}
