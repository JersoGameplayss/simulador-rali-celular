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

/** `claro`: quanto o asfalto velho já clareou; `faixas`: quais das duas bordas têm a linha branca; `beira`: quanto a borda está comida; `defeitos`: trincas e remendos; `brita`: tamanho e contraste dos grãos. */
export function texAsfalto(tam = 512, { claro = 0, faixas = [1, 1], beira = 1, semente = 11, defeitos = 1, brita = 1 } = {}) {
  const w = tam, h = tam, r = rngDe(semente);
  const n1 = fbm(w, h, r, 4, 5), n2 = fbm(w, h, r, 16, 3), polido = fbm(w, h, r, 8, 3, 6), gasto = fbm(w, h, r, 24, 2, 4);
  // brita exposta: grãos miúdos e algumas pedras maiores, mais gastas nas trilhas
  const trilhaDe = (u) => Math.exp(-(((u - 0.26) / 0.07) ** 2)) + Math.exp(-(((u - 0.74) / 0.07) ** 2));
  const Ag = new Float32Array(w * h), Tg = new Float32Array(w * h);
  espalharPedras(Ag, Tg, w, h, 3.2, r, 0.55, () => 0.72, 0.6);
  espalharPedras(Ag, Tg, w, h, 7 * brita, r, 0.3, () => 0.55, 1);
  // máscaras: R trincas, G remendos, B piche nas trincas seladas
  const [cm, mx] = tela(w, h);
  mx.fillStyle = '#000'; mx.fillRect(0, 0, w, h);
  mx.globalCompositeOperation = 'lighter';
  mx.lineCap = 'round'; mx.lineJoin = 'round';
  mx.fillStyle = 'rgb(0,255,0)';
  const remendos = defeitos < 1 ? [] : [[0.18, 0.12, 0.32, 0.2], [0.55, 0.55, 0.4, 0.13], [0.03, 0.82, 0.97, 0.06]];
  for (const [u0, v0, du, dv] of remendos) {
    mx.beginPath();
    const p = [[u0, v0], [u0 + du, v0 + (r() - 0.5) * 0.01], [u0 + du + (r() - 0.5) * 0.01, v0 + dv], [u0, v0 + dv + (r() - 0.5) * 0.01]];
    p.forEach(([u, v], k) => (k ? mx.lineTo(u * w, v * h) : mx.moveTo(u * w, v * h)));
    mx.closePath(); mx.fill();
  }
  mx.strokeStyle = 'rgb(255,0,0)';
  for (let i = 0; i < 6 * defeitos; i++) trinca(mx, w, h, r, (i % 3 === 0 ? 0.12 : i % 3 === 1 ? 0.88 : 0.5 + (r() - 0.5) * 0.1) * w, r() * h, Math.PI / 2, 40 + r() * 60, 0.5, 0.7 + r() * 0.5);
  for (let i = 0; i < 4 * defeitos; i++) trinca(mx, w, h, r, r() * w * 0.3, r() * h, (r() - 0.5) * 0.4, 20 + r() * 30, 0.6, 0.6 + r() * 0.4);
  mx.strokeStyle = 'rgb(0,0,255)';
  for (let i = 0; i < Math.round(2 * defeitos); i++) trinca(mx, w, h, r, (0.3 + r() * 0.4) * w, r() * h, Math.PI / 2 + (r() - 0.5) * 0.6, 50 + r() * 40, 0.35, 2.2 + r() * 1.2);
  const [mTr, mRe, mPi] = lerMascara(mx, w, h);
  if (defeitos === 1) couroDeJacare(mTr, w, h, r, 0.8 * w, 0.32 * h, 48, 80, 13);

  const rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, u = x / w;
      const borda = Math.min(u, 1 - u), pol = polido(x, y), b2 = n2(x, y), ga = gasto(x, y);
      const trilha = trilhaDe(u);
      const oleo = Math.exp(-(((u - 0.5) / 0.05) ** 2)) * (0.6 + 0.4 * pol);
      let g = 0.35 + claro + (n1(x, y) - 0.5) * 0.08 + (b2 - 0.5) * 0.045;
      g -= 0.028 * trilha * (0.7 + 0.6 * pol) + 0.03 * oleo;
      let R = g * 255, G = R, B = R * 1.02;
      let H = 0.5 + (b2 - 0.5) * 0.04;
      // grãos: uns claros (quartzo), a maioria cinza escuro/médio
      const hp = Ag[i];
      if (hp > 0) {
        const tp = Tg[i], t = (tp < 0.2 ? 0.48 + tp * 0.5 : 0.25 + (tp - 0.2) * 0.2) + claro;
        const m = Math.min(1, hp * 1.6) * (1 - 0.35 * trilha) * brita;
        const v = 255 * t;
        R = R * (1 - m) + v * m; G = G * (1 - m) + v * m; B = B * (1 - m) + v * 1.01 * m;
        H += hp * 0.05 * (1 - 0.55 * trilha);
      }
      // remendo: mais escuro e liso, com degrau na borda
      const re = mRe[i];
      if (re > 0) { const k = re * 0.32; R = R * (1 - k) + 60 * k; G = G * (1 - k) + 60 * k; B = B * (1 - k) + 64 * k; H += re * 0.05; }
      // borda quebrada: o asfalto acaba de forma irregular e aparece terra com pedrisco
      const quebra = beira * suave(0.045, 0.012, borda + (ga - 0.5) * 0.045);
      if (quebra > 0) {
        R = R * (1 - quebra) + 118 * quebra; G = G * (1 - quebra) + 101 * quebra; B = B * (1 - quebra) + 78 * quebra;
        H -= 0.08 * quebra;
      }
      // faixas brancas das bordas, gastas
      const f = Math.min(Math.abs(u - 0.06), Math.abs(u - 0.94));
      const faixa = faixas[u < 0.5 ? 0 : 1] * suave(0.011, 0.007, f) * Math.max(0, Math.min(1, (ga - 0.3) * 2.2)) * (1 - quebra);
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
  // pedras nas bordas; o desenho das trilhas ondula um pouco ao longo da estrada.
  // trilhaLarg: meia largura da trilha (fração da estrada); trilhaCor: quanto o chão batido
  // da trilha difere do resto (mais escuro e cinza no cascalho solto, mais claro no barro batido)
  const TL = opc.trilhaLarg || 0.065, TC = opc.trilhaCor || [-12, -10, -5];
  const ondulaDe = (x, y) => (sulco(x, y) - 0.5) * 0.035;
  const trilhaDe = (u, o) => Math.exp(-(((u - 0.29 - o) / TL) ** 2)) + Math.exp(-(((u - 0.71 - o) / TL) ** 2));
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
      let R = F[0] + k * 255 + trilha * (TC[0] - e * 30) + ar;
      let G = F[1] + k * 230 + trilha * (TC[1] - e * 26) + ar * 0.9;
      let B = F[2] + k * 200 + trilha * (TC[2] - e * 18) + ar * 0.7;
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
export function texNuvem(w = 256, h = 128, semente = 5, cumulo = false) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(semente);
  if (cumulo) {
    // cúmulo: torres arredondadas, mais altas no meio, em cima de uma base reta e cinzenta
    const base = h * 0.76;
    for (let i = 0; i < 80; i++) {
      const u = 0.13 + r() * 0.74, alto = Math.max(0, 1 - Math.abs(u - 0.5) * 2.3) * (0.3 + 0.7 * r());
      const rad = h * (0.09 + r() * 0.12), x = w * u, y = base - rad * 0.75 - alto * h * 0.4 * r();
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.55, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    // a sombra da própria nuvem escurece de cima para baixo até a base
    ctx.globalCompositeOperation = 'source-atop';
    const sombra = ctx.createLinearGradient(0, h * 0.34, 0, base);
    sombra.addColorStop(0, 'rgba(146,158,176,0)'); sombra.addColorStop(1, 'rgba(146,158,176,0.66)');
    ctx.fillStyle = sombra; ctx.fillRect(0, 0, w, h);
    // base reta: a nuvem acaba logo abaixo da linha
    ctx.globalCompositeOperation = 'destination-in';
    const corte = ctx.createLinearGradient(0, base - h * 0.05, 0, base + h * 0.06);
    corte.addColorStop(0, 'rgba(0,0,0,1)'); corte.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corte; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    return textura(c, false);
  }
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
export function texMontanhas(w = 1024, h = 256, nevoa = 0xc9d8e6, cores = null, serra = false) {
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
    // serra: cristas longas e quebradas, com dentes miúdos, em vez de morros redondos
    const crista = serra ? fbm(w, 1, r, cam.ondas, 6) : null;
    for (let x = 0; x <= w; x += serra ? 2 : 4) {
      if (serra) { ctx.lineTo(x, (cam.base - cam.amp * 2.1 * (crista(x % w, 0) - 0.3)) * h); continue; }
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
  t.premultiplyAlpha = true;            // sem contorno preto na crista
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Sol baixo na bruma: o disco estourado e o clarão quente em volta, para somar à cor do céu. */
export function texSol(tam = 128) {
  const [c, ctx] = tela(tam, tam), g = ctx.createRadialGradient(tam / 2, tam / 2, 0, tam / 2, tam / 2, tam / 2);
  for (let k = 0; k <= 24; k++) { const t = k / 24, v = 1.1 * Math.exp(-((t / 0.045) ** 2)) + 0.36 * Math.exp(-t / 0.11) + 0.12 * (1 - t) ** 3; g.addColorStop(t, `rgb(${Math.min(255, 255 * v) | 0},${Math.min(255, 236 * v) | 0},${Math.min(255, 205 * v) | 0})`); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, tam, tam);
  return textura(c, false);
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
function arbusto(ctx, x0, w, h, r, cor = [60, 80, 44]) {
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
      ctx.fillStyle = seco ? corRGBA(150 * luz, 128 * luz, 84 * luz, 0.95) : corRGBA(cor[0] * luz, cor[1] * luz, cor[2] * luz, 0.95);
      ctx.beginPath(); ctx.ellipse(px, py, 1.3 + r() * 1.8, 0.9 + r() * 1.3, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Moita de montanha (salgueiro anão e zimbro da beira da estrada): ramos finos que sobem em leque, com folha
// miúda, em vez dos bolos redondos do arbusto de maquis. Ocupa o mesmo pedaço da célula que o arbusto.
function moitaMontanha(ctx, x0, w, h, r, cor = [78, 96, 52]) {
  const alto = h * 0.24, N = 150;
  for (let k = 0; k < N; k++) {
    const frente = k / N, u = 0.1 + r() * 0.8, perfil = Math.pow(Math.sin(Math.PI * u), 0.6);
    const bx = x0 + w * (0.5 + (u - 0.5) * 0.62), by = h - 1 - r() * alto * 0.1;
    const comp = alto * perfil * (0.4 + 0.6 * r()) * (0.72 + 0.28 * frente), inc = (u - 0.5) * 1.7 + (r() - 0.5) * 0.5;
    const luz = (0.5 + 0.55 * frente) * (0.8 + 0.4 * r());
    const tx = bx + Math.sin(inc) * comp, ty = by - Math.cos(inc) * comp;
    ctx.strokeStyle = corRGBA(74 * luz, 62 * luz, 46 * luz, 0.55); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + Math.sin(inc) * comp * 0.25, by - comp * 0.6, tx, ty); ctx.stroke();
    const n = Math.round(comp / 1.7);
    for (let q = 2; q <= n; q++) {
      const t = q / n, px = bx + (tx - bx) * t + (r() - 0.5) * 6, py = by + (ty - by) * t + (r() - 0.5) * 4;
      if (py > h - 1) continue;
      const l = luz * (0.72 + 0.55 * t) * (0.8 + 0.4 * r()), seco = r() < 0.06;
      ctx.fillStyle = seco ? corRGBA(156 * l, 132 * l, 84 * l, 0.95) : corRGBA(cor[0] * l, cor[1] * l, cor[2] * l, 0.95);
      ctx.beginPath(); ctx.ellipse(px, py, 1.4 + r() * 1.9, 0.8 + r() * 0.9, inc - Math.PI / 2 + (r() - 0.5) * 1.6, 0, Math.PI * 2); ctx.fill();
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

// ---------- Nova Zelândia: pasto verde, mata nativa e barro ----------
// Árvore de folha larga: copa cheia e irregular, em bolos de folhas, quase até o chão.
function folhosa(ctx, x0, w, h, r, cor, aberta = 0) {
  const cx = x0 + w / 2;
  tronco(ctx, cx, h, h * 0.4, w * 0.035, w * 0.015, '#4d4238');
  const bolos = [];
  for (let k = 0; k < 9; k++) {
    const y = h * (0.84 - aberta * 0.3 - k * 0.012 - r() * 0.5), lado = k % 2 ? 1 : -1;
    const alc = w * (0.06 + r() * 0.2);
    ctx.strokeStyle = '#463b32'; ctx.lineWidth = 2 + r() * 2;
    ctx.beginPath(); ctx.moveTo(cx, y + h * 0.1); ctx.quadraticCurveTo(cx + lado * alc * 0.5, y + h * 0.04, cx + lado * alc, y); ctx.stroke();
  }
  // de baixo (atrás, escuro) para cima (na frente, claro)
  const N = 34;
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1), y = h * (0.9 - aberta * 0.3) - (h * (0.8 - aberta * 0.3)) * t;
    const perfil = Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * t)), 0.7);
    bolos.push([cx + (r() - 0.5) * w * 0.68 * perfil, y + (r() - 0.5) * h * 0.05, w * (0.09 + r() * 0.07), h * (0.035 + r() * 0.028)]);
  }
  bolos.sort((a, b) => b[1] - a[1]);
  for (const [bx, by, rx, ry] of bolos) {
    const tom = 0.85 + r() * 0.3;
    for (let q = 0; q < 230; q++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (0.9 + r() * 0.2);
      const px = bx + Math.cos(a) * rx * d, py = by + Math.sin(a) * ry * d;
      const luz = tom * (0.98 - 0.42 * ((py - by) / ry) - 0.2 * ((px - bx) / rx)) * (0.72 + 0.5 * r());
      ctx.fillStyle = corRGBA(cor[0] * luz, cor[1] * luz, cor[2] * luz, 0.96);
      ctx.beginPath(); ctx.ellipse(px, py, 1.4 + r() * 2, 0.9 + r() * 1.3, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Feto arbóreo (ponga): tronco fino e escuro, saia de folhas secas e uma coroa de
// frondes compridas que se arqueiam para fora.
function fetoArboreo(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, topo = h * 0.36;
  tronco(ctx, cx, h, topo, w * 0.03, w * 0.022, '#33291f');
  ctx.strokeStyle = 'rgba(86,70,52,0.7)'; ctx.lineWidth = 1.2;
  for (let k = 0; k < 90; k++) { const y = topo + (h - topo) * r(), x = cx + (r() - 0.5) * w * 0.055; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 4, y + 7); ctx.stroke(); }
  const fronde = (ang0, comp, C, cai) => {
    let px = cx, py = topo + 3, ang = ang0;
    const lado = Math.cos(ang0) < 0 ? -1 : 1, N = 26;
    for (let j = 1; j <= N; j++) {
      const t = j / N;
      ang += lado * cai / N * (0.5 + t * 1.3);
      const nx = px + Math.cos(ang) * comp / N, ny = py + Math.sin(ang) * comp / N;
      ctx.strokeStyle = corRGBA(C[0] * 0.55, C[1] * 0.55, C[2] * 0.5); ctx.lineWidth = 2 - 1.4 * t;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
      const l = w * 0.085 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.88)), 0.7);
      for (const s of [-1, 1]) for (const q of [0, 0.5]) {
        const luz = (0.62 + 0.5 * r()) * (Math.sin(ang + s * 1.2) < 0 ? 1.15 : 0.8) * (0.8 + 0.3 * t);
        ctx.strokeStyle = corRGBA(C[0] * luz, C[1] * luz, C[2] * luz, 0.97); ctx.lineWidth = 2.1;
        const a = ang + s * (1.15 + r() * 0.15), bx = px + (nx - px) * q, by = py + (ny - py) * q;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l + l * 0.18); ctx.stroke();
      }
      px = nx; py = ny;
    }
  };
  for (let k = 0; k < 7; k++) fronde(Math.PI * (r() < 0.5 ? 0.02 + r() * 0.12 : 0.86 + r() * 0.12), w * (0.26 + r() * 0.1), [118, 92, 58], 1.1);
  for (let k = 0; k < 17; k++) fronde(-Math.PI * (0.04 + 0.92 * ((k * 7) % 17) / 16), w * (0.46 + r() * 0.1), [72, 108, 42], 1.35);
}

// Moita de folhas em espada (harakeke): ocupa o quarto de baixo da coluna
function espadas(ctx, x0, w, h, r) {
  for (let k = 0; k < 120; k++) {
    const bx = x0 + w * (0.5 + (r() - 0.5) * 0.3), a = -Math.PI / 2 + (r() - 0.5) * 1.9, comp = h * (0.13 + r() * 0.11);
    const ex = bx + Math.cos(a) * comp * 0.8, ey = h + Math.sin(a) * comp, cx = bx + Math.cos(a) * comp * 0.25, cy = h + Math.sin(a) * comp * 0.75;
    const v = 0.6 + r() * 0.55, seca = r() < 0.1, C = seca ? [150, 128, 78] : [78, 100, 52], l = 2 + r() * 2;
    ctx.fillStyle = corRGBA(C[0] * v, C[1] * v, C[2] * v);
    ctx.beginPath(); ctx.moveTo(bx - l, h); ctx.quadraticCurveTo(cx - l, cy, ex, ey); ctx.quadraticCurveTo(cx + l, cy, bx + l, h); ctx.closePath(); ctx.fill();
  }
}

function atlas(w, h, desenhos) {
  const [c, ctx] = tela(w * desenhos.length, h);
  ctx.clearRect(0, 0, w * desenhos.length, h);
  desenhos.forEach((f, k) => f(ctx, w * k, w, h));
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Atlas: 0 e 1 folhosas nativas, 2 feto arbóreo, 3 pinheiro plantado, 4 moita de espadas
export function texturasZelandia() {
  return {
    grama: texGrama(512, { semente: 811, fundo: [98, 116, 58], secar: [34, 14, 6], terra: [112, 104, 66],
      folhas: [[0.5, [64, 98, 34], [30, 40, 18], 0.7], [0.88, [112, 142, 58], [36, 28, 20], 0.6], [1, [164, 156, 96], [30, 24, 16], 0.45]] }),
    terra: texTerra(512, { semente: 821, fundo: [146, 122, 86], pedras: 18,
      cores: [[168, 152, 124], [128, 106, 76], [186, 172, 146], [150, 122, 84]] }),
    cascalho: texCascalho(512, { semente: 823, fundo: [164, 153, 132], pedras: [3, 5.4, 9], quantas: [0.9, 0.72, 0.36],
      cores: [[178, 172, 160], [150, 146, 138], [128, 124, 118], [166, 156, 138], [190, 184, 172], [142, 134, 120], [204, 198, 186], [156, 142, 118]] }),
    arvores: atlas(256, 512, [
      (c, x, w, h) => folhosa(c, x, w, h, rngDe(827), [62, 88, 40]),
      (c, x, w, h) => folhosa(c, x, w, h, rngDe(829), [78, 98, 50], 0.35),
      (c, x, w, h) => fetoArboreo(c, x, w, h, rngDe(839)),
      (c, x, w, h) => abeto(c, x, w, h, rngDe(853), false, [54, 78, 40]),
      (c, x, w, h) => espadas(c, x, w, h, rngDe(857)),
    ]),
    capim: texCapim(256, 128, { semente: 859, seca: 0.32, secaBase: [150, 138, 80], secaPonta: [206, 192, 128], verde: [76, 106, 40], verdePonta: [140, 162, 74] }),
    rocha: texRocha(256, { semente: 863, base: 122, liquen: 0.7, veio: 0.6 }),
  };
}

// ---------- Whaanga Coast: a mata nativa da encosta do Karioi, à beira do mar ----------
// Copa de mata fechada (kohekohe, tawa, māhoe): um domo largo de bolos de folhas que desce
// quase até o chão, escuro por baixo e com o alto aceso pelo sol. Na mata uma copa encosta
// na outra, por isso o desenho ocupa a coluna toda.
function copaNativa(ctx, x0, w, h, r, cor, claro = [1.5, 1.36, 1.08]) {
  const cx = x0 + w / 2, N = 64, bolos = [];
  tronco(ctx, cx, h, h * 0.6, w * 0.035, w * 0.016, '#3b332b');
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1);                                  // 0 no pé, 1 no topo
    const perfil = Math.pow(Math.sin(Math.PI * (0.22 + 0.72 * t)), 0.5) * Math.min(1, 0.45 + 5 * t);
    bolos.push([cx + (r() - 0.5) * w * 0.74 * perfil, h * (0.9 - 0.79 * t) + (r() - 0.5) * h * 0.04, w * (0.085 + r() * 0.06), h * (0.042 + r() * 0.03), t]);
  }
  folhagem(ctx, r, bolos, cor, claro, 200);
}

// Bolos de folhas miúdas, de trás (embaixo) para a frente (em cima): cada bolo tem o miolo
// fechado e escuro e as folhas soltas por cima, claras no alto; [x, y, raio x, raio y,
// altura na copa de 0 a 1]
function folhagem(ctx, r, bolos, cor, claro, pinceladas) {
  bolos.sort((a, b) => b[1] - a[1]);
  for (const [bx, by, rx, ry, t] of bolos) {
    const tom = (0.6 + 0.5 * t) * (0.85 + r() * 0.3);
    ctx.fillStyle = corRGBA(cor[0] * tom * 0.62, cor[1] * tom * 0.64, cor[2] * tom * 0.62);
    ctx.beginPath(); ctx.ellipse(bx, by + ry * 0.1, rx * 0.84, ry * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    for (let q = 0; q < pinceladas; q++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (0.9 + r() * 0.2);
      const px = bx + Math.cos(a) * rx * d, py = by + Math.sin(a) * ry * d, alto = 0.5 - 0.5 * (py - by) / ry;
      const luz = tom * (0.66 + 0.5 * alto - 0.12 * (px - bx) / rx) * (0.74 + 0.5 * r()), k = alto * alto * 0.5;
      ctx.fillStyle = corRGBA(cor[0] * luz * (1 + (claro[0] - 1) * k), cor[1] * luz * (1 + (claro[1] - 1) * k), cor[2] * luz * (1 + (claro[2] - 1) * k), 0.97);
      ctx.beginPath(); ctx.ellipse(px, py, 1.6 + r() * 2.2, 1 + r() * 1.4, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Kānuka e mānuka: vários caules finos, escuros e tortos, e a folhagem miúda,
// verde-acinzentada, numa copa baixa e arredondada só no alto
function kanuka(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, bolos = [];
  ctx.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const ex = cx + (k - 2) * w * 0.12 + (r() - 0.5) * w * 0.07, ey = h * (0.3 + r() * 0.12 + Math.abs(k - 2) * 0.03);
    const mx = cx + (ex - cx) * 0.25 + (r() - 0.5) * w * 0.1, my = h * 0.64;
    const grosso = 4.6 - Math.abs(k - 2) * 0.9, pe = cx + (k - 2) * w * 0.016;
    ctx.strokeStyle = '#3a322b'; ctx.lineWidth = grosso;                 // casca cinza-parda, com o lado do sol mais claro
    ctx.beginPath(); ctx.moveTo(pe, h); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    ctx.strokeStyle = 'rgba(126,112,96,0.55)'; ctx.lineWidth = grosso * 0.32;
    ctx.beginPath(); ctx.moveTo(pe - grosso * 0.22, h); ctx.quadraticCurveTo(mx - grosso * 0.22, my, ex, ey); ctx.stroke();
    ctx.strokeStyle = '#3a322b';
    for (let g = 0; g < 3; g++) {                           // galhos que saem do caule para a copa
      const t = 0.6 + r() * 0.3, gx = cx + (ex - cx) * t * t, gy = h + (ey - h) * t, lado = r() < 0.5 ? -1 : 1;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + lado * w * (0.05 + r() * 0.07), gy - h * (0.07 + r() * 0.07)); ctx.stroke();
    }
    for (let q = 0; q < 9; q++) {
      const t = r(), abre = 1 - 0.55 * t;
      bolos.push([ex + (r() - 0.5) * w * 0.34 * abre, ey + h * (0.12 - 0.3 * t) + (r() - 0.5) * h * 0.02, w * (0.075 + r() * 0.055), h * (0.032 + r() * 0.024), 0.3 + 0.7 * t]);
    }
  }
  folhagem(ctx, r, bolos, [64, 78, 48], [1.42, 1.36, 1.2], 170);
}

// Tī kōuka (árvore-repolho): tronco cinza que se divide em poucos galhos, cada um com um
// tufo redondo de folhas em espada; as folhas secas pendem por baixo do tufo
function repolho(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, tufos = [];
  ctx.lineCap = 'round';
  const galho = (x, y, ang, comp, larg, nivel) => {
    const ex = x + Math.cos(ang) * comp, ey = y + Math.sin(ang) * comp;
    ctx.strokeStyle = '#6a6156'; ctx.lineWidth = larg;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,34,28,0.5)'; ctx.lineWidth = larg * 0.35;
    ctx.beginPath(); ctx.moveTo(x + larg * 0.3, y); ctx.lineTo(ex + larg * 0.3, ey); ctx.stroke();
    if (nivel > 0) for (const s of [-1, 1]) galho(ex, ey, ang + s * (0.3 + r() * 0.3), comp * (0.42 + r() * 0.2), larg * 0.7, nivel - 1);
    else tufos.push([ex, ey]);
  };
  galho(cx, h, -Math.PI / 2 + (r() - 0.5) * 0.08, h * 0.44, w * 0.062, 2);
  tufos.sort((a, b) => b[1] - a[1]);
  for (const [tx, ty] of tufos) {
    const R = w * (0.19 + r() * 0.04);
    for (let k = 0; k < 30; k++) {                           // saia de folhas secas
      const a = Math.PI * (0.2 + 0.6 * r()), l = R * (0.45 + r() * 0.45);
      ctx.strokeStyle = corRGBA(126 + r() * 34, 106 + r() * 26, 68 + r() * 14, 0.96); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(a) * l * 0.8, ty + Math.sin(a) * l); ctx.stroke();
    }
    ctx.fillStyle = 'rgb(52,68,32)';
    ctx.beginPath(); ctx.ellipse(tx, ty - R * 0.2, R * 0.42, R * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 150; k++) {                          // leque de folhas verdes
      const a = -Math.PI / 2 + (r() - 0.5) * 4.6, l = R * (0.7 + r() * 0.4), v = 0.62 + r() * 0.6, cima = -Math.sin(a);
      ctx.strokeStyle = corRGBA((84 + 40 * cima) * v, (108 + 36 * cima) * v, (44 + 14 * cima) * v, 0.97); ctx.lineWidth = 1.8 + r() * 1.2;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.6 - l * 0.08, tx + Math.cos(a) * l, ty + Math.sin(a) * l + l * 0.14); ctx.stroke();
    }
  }
}

// Moita de harakeke (linho) com as hastes das flores, escuras, passando das folhas
function linho(ctx, x0, w, h, r) {
  espadas(ctx, x0, w, h, r);
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const bx = x0 + w * (0.5 + (r() - 0.5) * 0.2), a = -Math.PI / 2 + (r() - 0.5) * 0.7, comp = h * (0.25 + r() * 0.1);
    const ex = bx + Math.cos(a) * comp, ey = h + Math.sin(a) * comp;
    ctx.strokeStyle = '#3a2d23'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(bx, h); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.lineWidth = 2.2;
    for (let q = 0; q < 7; q++) {                            // cápsulas, alternadas dos dois lados
      const t = 0.66 + q * 0.05, px = bx + (ex - bx) * t, py = h + (ey - h) * t, lado = q % 2 ? 1 : -1;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + lado * w * 0.022, py - h * 0.011); ctx.stroke();
    }
  }
}

// Atlas: 0 copa de mata fechada, 1 kānuka, 2 feto arbóreo, 3 árvore-repolho, 4 linho.
// Cores conferidas com quadros de vídeos gravados no trecho (rali de 2022 e campeonato da
// Nova Zelândia): capim verde de primavera, barranco de barro ocre do vulcão velho e
// estrada de barro batido bege nas duas trilhas, com brita cinza miúda solta no meio e nas beiras.
export function texturasWhaanga() {
  return {
    grama: texGrama(512, { semente: 911, fundo: [84, 114, 50], secar: [26, 12, 2], terra: [112, 100, 64],
      folhas: [[0.45, [56, 98, 34], [26, 36, 16], 0.7], [0.86, [104, 144, 58], [30, 28, 18], 0.6], [1, [156, 158, 92], [30, 24, 16], 0.45]] }),
    terra: texTerra(512, { semente: 919, fundo: [148, 123, 92], pedras: 46,
      cores: [[172, 146, 108], [132, 104, 74], [186, 162, 126], [158, 120, 82], [124, 116, 104]] }),
    cascalho: texCascalho(512, { semente: 823, fundo: [160, 150, 131], pedras: [2.1, 3.4, 5.6], quantas: [0.95, 0.8, 0.34],
      trilhaLarg: 0.105, trilhaCor: [9, 4, -5],
      cores: [[158, 156, 150], [132, 130, 126], [108, 106, 102], [168, 160, 146], [184, 178, 166], [138, 132, 120], [116, 112, 104], [156, 144, 124]] }),
    arvores: atlas(384, 512, [
      (c, x, w, h) => copaNativa(c, x, w, h, rngDe(929), [52, 76, 38]),
      (c, x, w, h) => kanuka(c, x, w, h, rngDe(937)),
      (c, x, w, h) => fetoArboreo(c, x, w, h, rngDe(839)),
      (c, x, w, h) => repolho(c, x, w, h, rngDe(941)),
      (c, x, w, h) => linho(c, x, w, h, rngDe(857)),
    ]),
    capim: texCapim(256, 128, { semente: 947, seca: 0.24, secaBase: [150, 140, 84], secaPonta: [206, 196, 134], verde: [68, 110, 40], verdePonta: [132, 168, 74] }),
    rocha: texRocha(256, { semente: 953, base: 104, liquen: 0.5, veio: 0.5 }),
  };
}

// ---------- Montanhas Rochosas (Pikes Peak): granito rosado, abetos e tundra ----------
// Atlas: 0 e 1 abeto-de-engelmann, 2 pinheiro, 3 abeto jovem, 4 arbusto baixo
/**
 * Granito de perto, para js/penas: relevo de blocos partidos, bancadas e grão. No vermelho a
 * altura; no verde e no azul a inclinação para u e para v (0,5 = plano). Repete sem emenda.
 */
export function texGranito(tam = 512) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1201), N = 7, passo = tam / N;
  const grande = fbm(tam, tam, r, 4, 4), grao = fbm(tam, tam, r, 40, 3), torto = fbm(tam, tam, r, 6, 4), torto2 = fbm(tam, tam, r, 6, 4), banca = fbm(tam, tam, r, 3, 5, 0.3);
  const P = Array.from({ length: N * N }, () => [r(), r(), r()]);
  const alt = new Float32Array(tam * tam);
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
    // blocos: a distância entre as duas sementes mais perto dá a fratura
    const fx = (x + (torto(x, y) - 0.5) * 150) / passo, fy = (y + (torto2(x, y) - 0.5) * 150) / passo, ix = Math.floor(fx), iy = Math.floor(fy);
    let d1 = 9, d2 = 9, tom = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const p = P[((iy + b) % N + N) % N * N + ((ix + a) % N + N) % N], d = Math.hypot(ix + a + p[0] - fx, iy + b + p[1] - fy);
      if (d < d1) { d2 = d1; d1 = d; tom = p[2]; } else if (d < d2) d2 = d;
    }
    const g = grao(x, y) - 0.5, larga = 0.02 + 0.06 * grande(x, y);
    const k = banca(x, y) * 7, degrau = (Math.floor(k) + suave(0.55, 0.95, k - Math.floor(k))) / 7;
    alt[y * tam + x] = 0.5 + 0.5 * (grande(x, y) - 0.5) + 0.16 * (tom - 0.5) + 0.55 * (degrau - 0.5) + 0.3 * g - 0.3 * (1 - suave(0, larga, d2 - d1));
  }
  const img = ctx.createImageData(tam, tam), d = img.data, lim = (v) => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
    const i = y * tam + x, k = i * 4;
    d[k] = lim(alt[i]); d[k + 3] = 255;
    d[k + 1] = lim(0.5 + 3 * (alt[y * tam + (x + 1) % tam] - alt[y * tam + (x + tam - 1) % tam]));
    d[k + 2] = lim(0.5 - 3 * (alt[(y + 1) % tam * tam + x] - alt[(y + tam - 1) % tam * tam + x]));    // a imagem sobe virada
  }
  ctx.putImageData(img, 0, 0);
  return textura(c, true, false);
}

/** Piso das pontes: pranchas atravessadas com terra por cima; a faixa da esquerda (u < 0,1) é madeira limpa, para as guias. */
export function texTabuas(tam = 256) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1217), n1 = fbm(tam, tam, r, 6, 4), fibra = fbm(tam, tam, r, 6, 4, 0.12), fio = fbm(tam, tam, r, 48, 2, 12), N = 14;
  const tons = Array.from({ length: N }, () => 0.8 + r() * 0.35);
  pintar(ctx, tam, tam, (x, y) => {
    const u = (x / tam - 0.12) / 0.88;
    if (u < 0) { const v = 0.7 + 0.5 * fio(x, y) + 0.2 * (n1(x, y) - 0.5); return [150 * v, 136 * v, 116 * v]; }
    const q = y / tam * N, f = q - Math.floor(q), trilha = Math.max(suave(0.12, 0.02, Math.abs(u - 0.27)), suave(0.12, 0.02, Math.abs(u - 0.73)));
    // a terra junta no meio e some nas trilhas e nas beiras
    const terra = Math.max(0, Math.min(1, (n1(x, y) - 0.5) * 3 + 0.55 * suave(0.02, 0.2, Math.min(u, 1 - u)) - trilha * 0.3));
    const v = tons[Math.floor(q) % N] * (0.72 + 0.5 * fibra(x, y)) * (f < 0.09 ? 0.4 : 1) * (1 - 0.12 * trilha);
    return [[128, 186], [112, 156], [96, 128]].map(([m, t]) => m * v * (1 - terra) + t * (0.8 + 0.35 * fibra(x, y)) * terra);
  });
  return textura(c);
}

/** Pedra lavrada das torres das pontes: fiadas de blocos desencontrados, junta funda, manchas de líquen. 2 m por repetição. */
export function texCantaria(tam = 256) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1231), n1 = fbm(tam, tam, r, 4, 4), n2 = fbm(tam, tam, r, 32, 3), F = 6, alt = tam / F;
  const juntas = Array.from({ length: F }, () => { const L = []; for (let x = r() * 30; x < tam;) { L.push(x); x += 34 + r() * 44; } return L; });
  const tons = juntas.map((L) => L.map(() => [0.78 + r() * 0.4, (r() - 0.5) * 0.08]));
  pintar(ctx, tam, tam, (x, y) => {
    const f = Math.floor(y / alt) % F, L = juntas[f];
    let k = L.length - 1; for (let j = 0; j < L.length; j++) if (x >= L[j]) k = j;
    const dx = Math.min(Math.abs(x - L[k]), Math.abs(x - (L[(k + 1) % L.length] + (k === L.length - 1 ? tam : 0))), k === L.length - 1 && x < L[0] ? L[0] - x : 1e9), dy = Math.min(y - f * alt, (f + 1) * alt - y);
    const junta = suave(0, 2.6, Math.min(dx, dy)), [v, q] = tons[f][k], sujo = Math.max(0, (n1(x, y) - 0.52) * 3);
    const g = (150 + (n2(x, y) - 0.5) * 64) * v * (0.5 + 0.5 * junta) * (1 - 0.35 * sujo);
    return [g * (1.05 + q) + 14 * sujo, g * 1.0 + 12 * sujo, g * (0.9 - q)];
  });
  const t = textura(c); t.anisotropy = 4;
  return t;
}

/** Capim-dos-pampas (Cortaderia): moita de folhas compridas e os penachos claros em cima. */
export function texCortadeira(w = 128, h = 256) {
  const [c, ctx] = tela(w, h), r = rngDe(1249);
  ctx.clearRect(0, 0, w, h); ctx.lineCap = 'round';
  for (let k = 0; k < 150; k++) {                          // folhas em fonte
    const a = (r() - 0.5) * 2.1, l = h * (0.3 + r() * 0.3), x1 = w / 2 + Math.sin(a) * l * 0.75, y1 = h - Math.cos(a) * l, v = 0.6 + r() * 0.6, seca = r() < 0.4;
    ctx.strokeStyle = seca ? corRGBA(176 * v, 152 * v, 96 * v) : corRGBA(104 * v, 118 * v, 62 * v); ctx.lineWidth = 1 + r() * 1.3;
    ctx.beginPath(); ctx.moveTo(w / 2 + (r() - 0.5) * 12, h); ctx.quadraticCurveTo(w / 2 + Math.sin(a) * l * 0.25, h - l * 0.8, x1, y1 + Math.abs(a) * 22); ctx.stroke();
  }
  for (let k = 0; k < 11; k++) {                           // hastes e penachos
    const a = (r() - 0.5) * 0.7, l = h * (0.72 + r() * 0.24), x1 = w / 2 + Math.sin(a) * l, y1 = h - Math.cos(a) * l, pl = 34 + r() * 22;
    ctx.strokeStyle = corRGBA(170, 150, 100); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(w / 2 + (r() - 0.5) * 8, h); ctx.lineTo(x1, y1 + pl * 0.6); ctx.stroke();
    for (let q = 0; q < 70; q++) {
      const t = r(), larg = 5.5 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.6, v = 0.82 + r() * 0.25;
      ctx.fillStyle = corRGBA(236 * v, 220 * v, 190 * v, 0.9);
      ctx.beginPath(); ctx.ellipse(x1 + Math.sin(a) * (1 - t) * pl * -1 + (r() - 0.5) * 2 * larg, y1 + pl * (1 - t) * Math.cos(a), 1.6, 2.6, a, 0, 7); ctx.fill();
    }
  }
  const t = textura(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Altas Cumbres de Córdoba: estrada de terra batida rosada, com pedrisco miúdo, capim de
// serra em tufos cor de palha e mato baixo cinza-esverdeado
export function texturasCondor() {
  return {
    grama: texGrama(512, { semente: 1103, fundo: [142, 126, 80], secar: [36, 26, 16], terra: [160, 130, 104],
      folhas: [[0.35, [92, 96, 56], [32, 28, 18], 0.65], [0.75, [150, 134, 82], [40, 32, 24], 0.65], [1, [192, 172, 114], [28, 24, 20], 0.55]] }),
    terra: texTerra(512, { semente: 1109, fundo: [180, 150, 122], pedras: 7,
      cores: [[200, 174, 148], [170, 142, 116], [158, 144, 126], [186, 156, 126]] }),
    cascalho: texCascalho(512, { semente: 1117, fundo: [190, 160, 132], pedras: [1.8, 2.8, 4.6], quantas: [0.75, 0.42, 0.22],
      cores: [[204, 176, 148], [178, 150, 124], [164, 144, 124], [212, 188, 164], [184, 154, 126], [156, 140, 126], [198, 168, 138], [172, 140, 114]] }),
    arvores: atlas(256, 512, [
      (c, x, w, h) => oliveira(c, x, w, h, rngDe(503)),
      (c, x, w, h) => cipreste(c, x, w, h, rngDe(521)),
      (c, x, w, h) => pinheiroAlepo(c, x, w, h, rngDe(547)),
      (c, x, w, h) => arbusto(c, x, w, h, rngDe(1123), [80, 82, 54]),
    ]),
    capim: texCapim(256, 128, { semente: 1129, seca: 0.8, secaBase: [140, 118, 70], secaPonta: [212, 188, 126], verde: [92, 98, 54], verdePonta: [150, 146, 88] }),
    rocha: texRocha(256, { semente: 631, base: 160, liquen: 0.35, veio: 0.35 }),
    granito: texGranito(),
  };
}

// Espruce de Engelmann e abeto subalpino: flecha estreita, galhos em camadas caídas com a ponta
// virada para cima e a agulha curta e escura riscada uma a uma; a copa desce quase até o chão.
// larg: meia largura no pé (fração da coluna); pot: 1 cone, menos que isso a flecha fica de lados
// quase paralelos; queda: quanto o galho pende
function conifera(ctx, x0, w, h, r, o = {}) {
  const cor = o.cor || [50, 74, 58], meia = w * (o.larg ?? 0.36), pot = o.pot ?? 0.85, queda = o.queda ?? 0.3, N = o.camadas ?? 40;
  const cx = x0 + w / 2 + (r() - 0.5) * w * 0.03, topo = h * 0.012, base = h * (o.base ?? 0.955);
  const larg = (t) => meia * (0.035 + 0.965 * Math.pow(t, pot)) * (1 - 0.2 * suave(0.86, 1, t));
  tronco(ctx, cx, h, topo + h * 0.03, w * 0.022, w * 0.004, '#3a2f27');
  // miolo: a sombra de dentro da copa, de beira irregular
  ctx.fillStyle = corRGBA(cor[0] * 0.5, cor[1] * 0.52, cor[2] * 0.56);
  ctx.beginPath(); ctx.moveTo(cx, topo + h * 0.02);
  const P = 36;
  for (const lado of [1, -1]) for (let k = 0; k <= P; k++) { const t = (lado > 0 ? k : P - k) / P; ctx.lineTo(cx + lado * larg(t) * (0.48 + r() * 0.24), topo + (base - topo) * t); }
  ctx.closePath(); ctx.fill();
  ctx.lineCap = 'round';
  for (let k = 0; k < N; k++) {
    const t = Math.min(1, Math.max(0, (k + (r() - 0.5) * 0.9) / (N - 1))), y = topo + (base - topo) * Math.pow(t, 0.95);
    // os galhos que vêm para a frente tapam o miolo: leques de agulhas pendentes, no meio da copa
    for (let f = 0; f < 3; f++) {
      const fx = (r() - 0.5) * 1.3 * larg(t), fy = y + (r() - 0.3) * 9, n = 7 + Math.floor(r() * 5), tam = (4 + r() * 4) * (0.75 + 0.6 * t);
      const claro = (fx < 0 ? 1.1 : 0.86) * (1.06 - 0.26 * t) * (0.66 + 0.3 * Math.abs(fx) / (larg(t) + 1));
      for (let q = 0; q < n; q++) {
        const a = Math.PI / 2 + (q / (n - 1) - 0.5) * 1.7, luz = claro * (0.8 + 0.4 * r()) * (1.1 - 0.3 * Math.abs(q / (n - 1) - 0.5));
        ctx.strokeStyle = corRGBA(cor[0] * luz, cor[1] * luz, cor[2] * luz, 0.95); ctx.lineWidth = 1.3 + r() * 1.1;
        const ax = cx + fx + (q / (n - 1) - 0.5) * tam * 1.5, ay = fy + Math.abs(q / (n - 1) - 0.5) * -3;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(a) * tam * 0.6, ay + Math.sin(a) * tam); ctx.stroke();
      }
    }
    for (const lado of [-1, 1]) {
      if (r() < 0.07 && t > 0.2) continue;                  // galho que falta
      const comp = larg(t) * (0.7 + r() * 0.42), cai = comp * (queda * (0.6 + 0.8 * t) + r() * 0.1) + 2;
      const m = Math.max(5, Math.round(comp / 2.1)), claro = (lado < 0 ? 1.14 : 0.84) * (1.08 - 0.26 * t);
      for (let j = 0; j < m; j++) {
        const s = 0.12 + 0.88 * j / (m - 1), px = cx + lado * comp * s, py = y + cai * Math.sin(2 * s) + (r() - 0.5) * 2.5;
        const ponta = s > 0.86 ? 1.2 : 1;                   // broto novo, mais claro
        for (let q = 0; q < 4; q++) {                        // agulhas que pendem do galho
          const a = Math.PI / 2 + lado * (0.25 - r() * 0.9), l = (2.6 + r() * 3.6) * (0.8 + 0.5 * t);
          const luz = (0.62 + 0.46 * s) * claro * (0.78 + 0.44 * r()) * ponta;
          ctx.strokeStyle = corRGBA(cor[0] * luz * ponta, cor[1] * luz, cor[2] * luz / ponta, 0.95); ctx.lineWidth = 1.3 + r() * 1.1;
          const ax = px + (r() - 0.5) * 3.5, ay = py + (r() - 0.5) * 2;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(a) * l, ay + Math.sin(a) * l); ctx.stroke();
        }
        if (r() < 0.7) {                                     // as de cima do galho pegam o sol
          const a = -Math.PI / 2 + lado * (0.5 + r() * 0.7), l = 2 + r() * 2.6, luz = (0.86 + 0.4 * s) * claro * (0.9 + 0.3 * r());
          ctx.strokeStyle = corRGBA(cor[0] * luz * 1.14, cor[1] * luz * 1.1, cor[2] * luz, 0.95); ctx.lineWidth = 1.1 + r() * 0.7;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); ctx.stroke();
        }
      }
    }
  }
}

// Pinheiro da montanha (ponderosa embaixo, limber e bristlecone no alto): tronco reto de casca
// alaranjada em placas, galhos espaçados que sobem na ponta e a agulha comprida em tufos abertos
// em leque; entre os tufos vê-se o céu e a galhada
function pinheiroMontanha(ctx, x0, w, h, r) {
  const cx = x0 + w / 2 + (r() - 0.5) * w * 0.04;
  const g = ctx.createLinearGradient(0, h, 0, h * 0.1);
  g.addColorStop(0, '#5f4332'); g.addColorStop(0.35, '#96603e'); g.addColorStop(0.8, '#7a5138'); g.addColorStop(1, '#5c4333');
  tronco(ctx, cx, h, h * 0.09, w * 0.034, w * 0.008, g);
  ctx.fillStyle = 'rgba(226,160,110,0.28)'; ctx.fillRect(cx - w * 0.026, h * 0.4, w * 0.014, h * 0.6);       // lado do sol
  ctx.strokeStyle = 'rgba(38,26,20,0.55)'; ctx.lineWidth = 1; ctx.lineCap = 'round';
  for (let k = 0; k < 70; k++) {                              // fendas entre as placas da casca
    const y = h * (0.3 + r() * 0.69), lw = w * 0.03 * (0.4 + 0.6 * y / h), x = cx + (r() - 0.5) * 2 * lw;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 2, y + 4 + r() * 9); ctx.stroke();
  }
  const tufos = [], n = 13 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), yb = h * (0.6 - 0.49 * t) + (r() - 0.5) * h * 0.025, lado = (k % 2 ? 1 : -1) * (r() < 0.14 ? -1 : 1);
    const alc = w * (0.13 + 0.25 * Math.sin(Math.PI * (0.12 + 0.72 * t))) * (0.75 + 0.5 * r());
    const ex = cx + lado * alc, ey = yb - h * (0.015 + 0.05 * r());
    ctx.strokeStyle = '#4b3527'; ctx.lineWidth = 3.2 - 1.8 * t;
    ctx.beginPath(); ctx.moveTo(cx, yb + h * 0.02); ctx.quadraticCurveTo(cx + lado * alc * 0.55, yb + h * 0.016, ex, ey); ctx.stroke();
    const q = 3 + (r() < 0.5 ? 1 : 0);
    for (let j = 0; j < q; j++) {
      const s = 0.42 + 0.58 * j / (q - 1);
      tufos.push([cx + lado * alc * s + (r() - 0.5) * w * 0.03, yb + h * 0.018 * (1 - s) + (ey - yb) * s * s - h * 0.012 + (r() - 0.5) * h * 0.012, w * (0.07 + 0.05 * r()) * (1.1 - 0.3 * t)]);
    }
  }
  tufos.push([cx, h * 0.075, w * 0.085], [cx - w * 0.05, h * 0.1, w * 0.07], [cx + w * 0.055, h * 0.105, w * 0.07]);
  tufos.sort((a, b) => b[1] - a[1]);                           // os de baixo primeiro
  for (const [tx, ty, rad] of tufos) {
    ctx.fillStyle = 'rgba(30,42,30,0.92)'; ctx.beginPath(); ctx.ellipse(tx, ty + rad * 0.22, rad * 0.78, rad * 0.46, 0, 0, Math.PI * 2); ctx.fill();
    for (let q = 0; q < 115; q++) {
      const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.55, l = rad * (0.5 + 0.62 * r());
      const bx = tx + (r() - 0.5) * rad * 0.7, by = ty + (r() - 0.25) * rad * 0.42, alto = -Math.sin(a);
      const luz = (0.56 + 0.56 * Math.max(0, alto)) * (0.78 + 0.44 * r()) * (Math.cos(a) < 0 ? 1.12 : 0.88);
      ctx.strokeStyle = corRGBA(82 * luz, 104 * luz, 56 * luz, 0.95); ctx.lineWidth = 0.9 + r() * 0.7;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke();
    }
  }
}

// Álamo-tremedor: tronco fino, liso e claro, com os olhos pretos de onde caíram os galhos, e a copa
// só no alto, leve, de folha miúda e redonda, verde-clara
function alamo(ctx, x0, w, h, r) {
  const cx = x0 + w / 2 + (r() - 0.5) * w * 0.04, torto = (r() - 0.5) * w * 0.07;
  const em = (u) => [(1 - u) * (1 - u) * cx + 2 * (1 - u) * u * (cx + torto) + u * u * (cx + torto * 0.4), (1 - u) * (1 - u) * h + 2 * (1 - u) * u * h * 0.55 + u * u * h * 0.14];
  const g = ctx.createLinearGradient(0, h, 0, h * 0.15);
  g.addColorStop(0, '#7d7a6a'); g.addColorStop(0.1, '#d2cfba'); g.addColorStop(1, '#e4e1cc');
  ctx.lineCap = 'butt'; ctx.strokeStyle = g; ctx.lineWidth = w * 0.046;
  ctx.beginPath(); ctx.moveTo(cx, h); ctx.quadraticCurveTo(cx + torto, h * 0.55, cx + torto * 0.4, h * 0.14); ctx.stroke();
  ctx.strokeStyle = 'rgba(104,108,90,0.4)'; ctx.lineWidth = w * 0.014;                         // lado da sombra
  ctx.beginPath(); ctx.moveTo(cx + w * 0.014, h); ctx.quadraticCurveTo(cx + torto + w * 0.014, h * 0.55, cx + torto * 0.4 + w * 0.012, h * 0.14); ctx.stroke();
  for (let k = 0; k < 26; k++) {                               // olhos e riscos
    const [x, y] = em(r() * 0.8), lw = w * 0.02;
    ctx.fillStyle = 'rgba(34,32,28,0.85)';
    if (r() < 0.3) { ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * lw, y, 2.2 + r() * 1.6, 1.3 + r(), 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x - 5, y - 2.5, 10, 0.9); }
    else ctx.fillRect(x - lw + r() * lw, y, lw * (0.4 + r() * 0.9), 0.8 + r() * 1.2);
  }
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(70,66,56,0.9)';
  const fc = h * 0.25, rx = w * 0.34, ry = h * 0.225, f1 = r() * 6, f2 = r() * 6, tx = cx + torto * 0.5;
  for (let k = 0; k < 11; k++) {                               // galhos finos que sobem
    const [x, y] = em(0.55 + r() * 0.42), lado = r() < 0.5 ? -1 : 1;
    ctx.lineWidth = 0.9 + r();
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lado * w * 0.12, y - h * 0.035, x + lado * w * (0.16 + r() * 0.16), y - h * (0.06 + r() * 0.08)); ctx.stroke();
  }
  for (let q = 0; q < 5200; q++) {
    const a = r() * Math.PI * 2, contorno = 1 + 0.12 * Math.sin(a * 3 + f1) + 0.08 * Math.sin(a * 7 + f2), d = Math.sqrt(r()) * contorno;
    const px = tx + Math.cos(a) * rx * d, py = fc + Math.sin(a) * ry * d;
    const buraco = Math.sin(px * 0.13 + Math.cos(py * 0.08) * 3) * Math.cos(py * 0.1 + px * 0.04);
    if (buraco > 0.5 && d > 0.2) continue;
    const luz = (0.9 - 0.36 * ((px - tx) / rx + (py - fc) / ry)) * (0.68 + 0.5 * r()), sol = r() < 0.16 ? 1.14 : 1;
    ctx.fillStyle = corRGBA(84 * luz * sol, 112 * luz * sol, 50 * luz, 0.95);
    ctx.beginPath(); ctx.ellipse(px, py, 1.3 + r() * 1.5, 1.1 + r() * 1.2, r() * 3, 0, Math.PI * 2); ctx.fill();
  }
}

// Pikes Peak: granito rosa esfarelado (o grus) no chão e na estrada, tundra verde-oliva, espruce,
// abeto subalpino, pinheiro e álamo. As cores foram tiradas de quadros de vídeos da subida.
export function texturasPikes() {
  return {
    grama: texGrama(512, { semente: 907, fundo: [112, 114, 64], secar: [30, 16, 8], terra: [164, 134, 106],
      folhas: [[0.5, [86, 102, 50], [34, 30, 18], 0.65], [0.84, [136, 134, 78], [36, 28, 22], 0.6], [1, [182, 166, 112], [26, 22, 18], 0.5]] }),
    terra: texTerra(512, { semente: 911, fundo: [196, 162, 134], pedras: 6,
      cores: [[214, 178, 152], [172, 132, 108], [200, 168, 148], [150, 124, 110], [224, 196, 176]] }),
    // a estrada de 1987: grus batido e liso, claro, com as trilhas das rodas mais claras ainda e o solto nas beiras
    cascalho: texCascalho(512, { semente: 919, fundo: [208, 180, 152], pedras: [0.9, 1.5, 2.6], quantas: [0.8, 0.4, 0.1], trilhaLarg: 0.11, trilhaCor: [7, 6, 5],
      cores: [[214, 184, 160], [190, 156, 130], [172, 146, 126], [224, 200, 180], [184, 150, 124], [160, 138, 124], [230, 212, 196], [198, 164, 136]] }),
    arvores: atlas(256, 512, [
      (c, x, w, h) => conifera(c, x, w, h, rngDe(929), { cor: [60, 86, 62], larg: 0.38, pot: 0.85, queda: 0.3 }),
      (c, x, w, h) => conifera(c, x, w, h, rngDe(937), { cor: [50, 76, 62], larg: 0.27, pot: 0.64, queda: 0.14, camadas: 46 }),
      (c, x, w, h) => pinheiroMontanha(c, x, w, h, rngDe(941)),
      (c, x, w, h) => alamo(c, x, w, h, rngDe(947)),
      (c, x, w, h) => moitaMontanha(c, x, w, h, rngDe(953)),
    ]),
    capim: texCapim(256, 128, { semente: 967, seca: 0.55, secaBase: [148, 130, 80], secaPonta: [208, 190, 134], verde: [88, 104, 52], verdePonta: [140, 148, 82] }),
    rocha: texRocha(256, { semente: 971, base: 158, liquen: 0.35, veio: 0.5 }),
  };
}

// ---------- beira da pista ----------
// Casas: esquerda parede de tábuas com janelas e porta, direita telhado de chapa. Claras,
// porque a cor de cada casa entra pelos vértices.
export function texCasa(tam = 256) {
  const [c, ctx] = tela(tam * 2, tam);
  const r = rngDe(1009);
  ctx.fillStyle = '#eeeae2'; ctx.fillRect(0, 0, tam, tam);
  for (let y = 0; y < tam; y += 9) {
    ctx.fillStyle = `rgba(60,56,50,${0.16 + r() * 0.1})`; ctx.fillRect(0, y, tam, 1.5);
    ctx.fillStyle = `rgba(90,80,66,${r() * 0.07})`; ctx.fillRect(0, y + 1.5, tam, 7.5);
  }
  const g = ctx.createLinearGradient(0, tam * 0.7, 0, tam);
  g.addColorStop(0, 'rgba(70,60,46,0)'); g.addColorStop(1, 'rgba(70,60,46,0.4)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, tam, tam);
  const vao = (x, y, w, h, porta) => {
    ctx.fillStyle = 'rgba(40,36,32,0.35)'; ctx.fillRect(x - 5, y - 4, w + 11, h + (porta ? 4 : 12));
    ctx.fillStyle = '#f8f6f0'; ctx.fillRect(x - 5, y - 6, w + 10, h + (porta ? 6 : 11));
    if (porta) { ctx.fillStyle = '#5b4a3c'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#453729'; ctx.fillRect(x + 5, y + 8, w - 10, h * 0.36); ctx.fillRect(x + 5, y + h * 0.52, w - 10, h * 0.36); return; }
    const v = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
    v.addColorStop(0, '#6d7f8c'); v.addColorStop(0.5, '#34414b'); v.addColorStop(1, '#222a31');
    ctx.fillStyle = v; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#efece4'; ctx.fillRect(x + w / 2 - 1.5, y, 3, h); ctx.fillRect(x, y + h * 0.45, w, 2.5);
  };
  vao(26, 78, 50, 74); vao(112, 78, 36, 178, true); vao(182, 78, 50, 74);
  // telhado: chapas onduladas com manchas de tempo
  for (let x = 0; x < tam; x += 8) {
    const v = 214 + r() * 14;
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(tam + x, 0, 5, tam);
    ctx.fillStyle = `rgb(${v - 52},${v - 52},${v - 50})`; ctx.fillRect(tam + x + 5, 0, 3, tam);
  }
  for (let k = 0; k < 60; k++) { ctx.fillStyle = `rgba(110,78,54,${0.03 + r() * 0.08})`; ctx.fillRect(tam + r() * tam, r() * tam, 4 + r() * 14, 20 + r() * 80); }
  for (const y of [85, 170]) { ctx.fillStyle = 'rgba(40,40,40,0.35)'; ctx.fillRect(tam, y, tam, 2); }
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Oito pessoas de pé, de frente, com roupa de frio e boné ou gorro (uma coluna para cada)
export const PESSOAS = 12;   // as 4 últimas torcem: braços para cima, bandeira aberta e camisa listrada
export function texPublico(w = 64, h = 160, pais = 'ar') {
  const [c, ctx] = tela(w * PESSOAS, h);
  ctx.clearRect(0, 0, w * PESSOAS, h);
  const r = rngDe(1013);
  const pt = pais === 'pt';        // Portugal em maio: mais claro, com vermelho e verde na torcida
  const frio = pais === 'se';      // Suécia em fevereiro: casaco grosso, gorro e cachecol
  const roupas = frio ? ['#a8262a', '#1f3f78', '#d9701c', '#24272d', '#2f6a48', '#d9dadb', '#3b3e45', '#74305f', '#1d5fa3', '#e3a712', '#23262c', '#b52a28'] : pt ? ['#b02a2c', '#2f5288', '#e2e2de', '#24272d', '#c9cccf', '#d9a02e', '#8a9096', '#4f7f9c', '#b5262b', '#d6d9dc', '#23653d', '#b5262b']
    : ['#8f2f2b', '#2d4a73', '#3e5a3c', '#22262d', '#3a3d42', '#b9bcc0', '#a5562c', '#546a80', '#7fb2dc', '#c8cdd2', '#7fb2dc', '#9c3a30'];
  const pernas = ['#2b3442', '#3a3a3c', '#4d4436', '#27303c', '#5b5347', '#2f3338', '#343c4c', '#403a34', '#2b3442', '#3a3a3c', '#4d4436', '#27303c'];
  const peles = ['#d9a986', '#c68f6a', '#e0b797', '#8d5f43', '#d3a27e', '#b98260', '#e2bb9d', '#a06f50', '#d3a27e', '#c68f6a', '#e0b797', '#b98260'];
  for (let k = 0; k < PESSOAS; k++) {
    const cx = w * (k + 0.5), lado = k % 2 ? 1 : -1, ombro = 12 + r() * 2.5, quadril = 9.5 + r() * 2 + (frio ? 1 : 0);
    // pernas e botas
    for (const s of [-1, 1]) {
      const g = ctx.createLinearGradient(cx - 10, 0, cx + 12, 0);
      g.addColorStop(0, pernas[k]); g.addColorStop(1, '#15181c');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(cx + s * 1, 88); ctx.lineTo(cx + s * quadril, 88); ctx.lineTo(cx + s * (8.5 + r() * 2), 152); ctx.lineTo(cx + s * 3, 152); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1b1713'; ctx.beginPath(); ctx.ellipse(cx + s * 6.5, 154.5, 5.5, 4.5, 0, 0, 7); ctx.fill();
    }
    // braços: soltos, no bolso ou segurando o celular
    const pose = k > 7 ? 3 + (k % 2) : k % 3;   // 3: braços para cima; 4: segura a bandeira aberta
    ctx.strokeStyle = roupas[k]; ctx.lineWidth = 7.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + s * (ombro - 2), 46);
      if (pose === 0) { ctx.lineTo(cx + s * (ombro + 2.5), 68); ctx.lineTo(cx + s * (ombro + 0.5), 88); }
      else if (pose === 1) { ctx.lineTo(cx + s * (ombro + 4), 66); ctx.lineTo(cx + s * (quadril - 1), 82); }
      else if (pose === 3) { ctx.lineTo(cx + s * (ombro + 7), 30); ctx.lineTo(cx + s * (ombro + 3 + r() * 6), 9); }
      else if (pose === 4) { ctx.lineTo(cx + s * (ombro + 5), 52); ctx.lineTo(cx + s * (ombro + 11), 42); }
      else { ctx.lineTo(cx + s * (ombro + 3), 60); ctx.lineTo(cx + s * 4, 47); }
      ctx.stroke();
    }
    // casaco
    const g = ctx.createLinearGradient(cx - ombro, 34, cx + ombro, 96);
    g.addColorStop(0, roupas[k]); g.addColorStop(0.55, roupas[k]); g.addColorStop(1, '#181818');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(cx - 5, 35); ctx.quadraticCurveTo(cx - ombro, 37, cx - ombro, 48); ctx.lineTo(cx - quadril - 1.5, 94);
    ctx.lineTo(cx + quadril + 1.5, 94); ctx.lineTo(cx + ombro, 48); ctx.quadraticCurveTo(cx + ombro, 37, cx + 5, 35); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx, 38); ctx.lineTo(cx, 93); ctx.stroke();
    for (let q = 0; q < 6; q++) { ctx.strokeStyle = 'rgba(0,0,0,0.14)'; const y = 50 + r() * 40; ctx.beginPath(); ctx.moveTo(cx - ombro + 4, y); ctx.lineTo(cx - 3 + r() * 10, y + 4); ctx.stroke(); }
    if (pose === 1) { ctx.fillStyle = peles[k]; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + s * quadril, 82, 2.6, 3, 0, 0, 7); ctx.fill(); } }
    if (roupas[k] === '#7fb2dc') {   // camisa celeste e branca
      ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = '#e9edf0';
      for (const q of [-9, -1.5, 6]) ctx.fillRect(cx + q, 42, 4, 51);
      ctx.restore();
    }
    if (pose === 3) { ctx.fillStyle = peles[k]; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + s * (ombro + 5), 8, 3.2, 4, 0, 0, 7); ctx.fill(); } }
    if (pose === 4 && pt) {
      const y = (t) => 44 + 5 * Math.sin(t * Math.PI), n = 14;
      for (let q = 0; q < n; q++) { ctx.fillStyle = q / n < 0.4 ? '#0b5a2e' : '#b41f24'; ctx.fillRect(cx - 28 + 56 * q / n, y(q / n), 56 / n + 0.6, 37); }
      ctx.fillStyle = '#e2b523'; ctx.beginPath(); ctx.arc(cx - 5.6, 66, 6.2, 0, 7); ctx.fill(); ctx.fillStyle = '#b41f24'; ctx.fillRect(cx - 8.2, 62.5, 5.2, 6.4); ctx.fillStyle = '#f1f1ee'; ctx.fillRect(cx - 6.9, 63.6, 2.6, 4);
    } else if (pose === 4 && frio) {   // cruz nórdica: a da Suécia e a da Noruega
      const y = (t) => 44 + 5 * Math.sin(t * Math.PI), n = 28, se = k === 9, faixa = (a, b, f0, f1, cor) => { ctx.fillStyle = cor; for (let q = Math.round(a * n); q < Math.round(b * n); q++) ctx.fillRect(cx - 28 + 56 * q / n, y(q / n) + 36 * f0, 56 / n + 0.5, 36 * (f1 - f0)); };
      faixa(0, 1, 0, 1, se ? '#15548f' : '#b3222c');
      if (!se) { faixa(0.25, 0.5, 0, 1, '#eef0f0'); faixa(0, 1, 0.36, 0.64, '#eef0f0'); }
      faixa(se ? 0.29 : 0.32, se ? 0.43 : 0.43, 0, 1, se ? '#e9b90c' : '#1c2f5c'); faixa(0, 1, se ? 0.4 : 0.43, se ? 0.6 : 0.57, se ? '#e9b90c' : '#1c2f5c');
    } else if (pose === 4) {         // bandeira aberta na frente do corpo
      const y = (t) => 44 + 5 * Math.sin(t * Math.PI), n = 12;
      ['#7fb2dc', '#eef1f3', '#7fb2dc'].forEach((cf, f) => {
        ctx.fillStyle = cf; ctx.beginPath();
        for (let q = 0; q <= n; q++) ctx.lineTo(cx - 28 + 56 * q / n, y(q / n) + f * 12);
        for (let q = n; q >= 0; q--) ctx.lineTo(cx - 28 + 56 * q / n, y(q / n) + f * 12 + 12.5);
        ctx.fill();
      });
      ctx.fillStyle = '#d9a63a'; ctx.beginPath(); ctx.arc(cx, 67, 4, 0, 7); ctx.fill();
    }
    // cabeça
    ctx.fillStyle = peles[k]; ctx.fillRect(cx - 3.2, 27, 6.4, 10);
    const f = ctx.createLinearGradient(cx - 7, 0, cx + 8, 0); f.addColorStop(0, peles[k]); f.addColorStop(1, '#6b4632');
    ctx.fillStyle = f; ctx.beginPath(); ctx.ellipse(cx, 21, 5.4, 9, 0, 0, 7); ctx.fill();      // (estreita: na tela a figura é esticada 1,8 vez na largura)
    ctx.fillStyle = k % 4 === 1 ? '#2d2219' : roupas[(k + 3) % 8 + (k === 8 ? 5 : 0)];
    ctx.beginPath(); ctx.ellipse(cx, 17, 6, 8, 0, Math.PI, 0); ctx.fill();
    if (frio) {                      // gorro com dobra e pompom, cachecol
      const g = roupas[(k * 5 + 3) % 12]; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, 17, 6.1, 10, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(cx - 6.3, 14, 12.6, 4.6);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(cx - 6.3, 14, 12.6, 1.4); if (k % 3 === 0) { ctx.fillStyle = '#e8e6e0'; ctx.beginPath(); ctx.ellipse(cx, 6.6, 2, 3, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = roupas[(k * 7 + 1) % 12]; ctx.beginPath(); ctx.ellipse(cx, 33.5, 6.6, 4.2, 0, 0, 7); ctx.fill(); if (k % 2) ctx.fillRect(cx + lado * 2.4 - 1.4, 33, 2.8, 17);
    } else if (k % 4 === 0) { ctx.beginPath(); ctx.ellipse(cx + lado * 4, 17, 5.4, 2, 0, 0, 7); ctx.fill(); }
    if (pose === 2) { ctx.fillStyle = '#111'; ctx.fillRect(cx - 5, 38, 10, 7); ctx.fillStyle = peles[k]; ctx.beginPath(); ctx.ellipse(cx - 5, 44, 3, 3, 0, 0, 7); ctx.ellipse(cx + 5, 44, 3, 3, 0, 0, 7); ctx.fill(); }
  }
  const t = textura(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Mureta de pedra seca: fiadas irregulares de granito claro, com a fresta escura entre elas
export function texMureta(w = 512, h = 96) {
  const [c, ctx] = tela(w, h), r = rngDe(77);
  ctx.fillStyle = '#6f675b'; ctx.fillRect(0, 0, w, h);
  for (let y = -2; y < h;) {
    const alt = 15 + r() * 9;
    for (let x = -r() * 20; x < w;) {
      const larg = 14 + r() * 30, v = 116 + r() * 44, q = () => (r() - 0.5) * 4;
      const g = ctx.createLinearGradient(0, y, 0, y + alt);
      g.addColorStop(0, `rgb(${v + 26},${v + 20},${v + 6})`); g.addColorStop(1, `rgb(${v - 30},${v - 36},${v - 46})`);
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(x + 2.5 + q(), y + 1); ctx.lineTo(x + larg - 3 + q(), y + 0.5 + r() * 2); ctx.lineTo(x + larg - 0.6, y + alt * 0.45 + q());
      ctx.lineTo(x + larg - 2.5 + q() * 0.6, y + alt - 0.4); ctx.lineTo(x + 2.5 + q(), y + alt - 0.2 - r() * 2); ctx.lineTo(x + 0.6, y + alt * 0.5 + q()); ctx.closePath(); ctx.fill();
      for (let k = 0; k < 5; k++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,250,235,0.16)' : 'rgba(40,34,26,0.2)'; ctx.fillRect(x + 4 + r() * (larg - 9), y + 3 + r() * (alt - 7), 1 + r() * 4, 1 + r() * 2); }
      x += larg;
    }
    y += alt;
  }
  const t = textura(c, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// Placa de curva: divisas pretas no amarelo, gastas de poeira (a ponta aponta para a direita)
export function texDivisa(tam = 128) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(1019);
  ctx.fillStyle = '#e3b21c'; ctx.fillRect(0, 0, tam, tam);
  ctx.fillStyle = '#17181a';
  const a = tam * 0.3, b = tam * 0.27, m = tam * 0.09;
  ctx.beginPath(); ctx.moveTo(a, m); ctx.lineTo(a + b, m); ctx.lineTo(a + b + tam * 0.24, tam / 2); ctx.lineTo(a + b, tam - m); ctx.lineTo(a, tam - m); ctx.lineTo(a + tam * 0.24, tam / 2); ctx.closePath(); ctx.fill();
  for (let k = 0; k < 500; k++) { ctx.fillStyle = `rgba(150,130,100,${r() * 0.16})`; ctx.fillRect(r() * tam, tam * (1 - r() * r()), 1 + r() * 3, 1 + r() * 2); }
  return textura(c, false);
}

// O que js/texturas_lugares.js usa para desenhar os seus
export { rngDe, fbm, tela, pintar, circulo, borrar, textura, suave, corRGBA, atlas, tronco, folhosa, folhagem, moitaMontanha, conifera, espalharPedras, gravarCor, normaisDeAltura };
