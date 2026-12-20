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
export function texAsfalto(tam = 512) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(11);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 16, 3), riscos = fbm(tam, tam, r, 64, 2, 8);
  pintar(ctx, tam, tam, (x, y) => {
    const u = x / tam;
    let v = 0.33 + (n1(x, y) - 0.5) * 0.10 + (n2(x, y) - 0.5) * 0.05 + (riscos(x, y) - 0.5) * 0.025;
    // faixas mais lisas e escuras onde os carros passam
    const trilha = Math.exp(-(((u - 0.27) / 0.07) ** 2)) + Math.exp(-(((u - 0.73) / 0.07) ** 2));
    v -= 0.035 * trilha;
    // borda gasta, com terra
    const borda = Math.max(0, 1 - Math.min(u, 1 - u) / 0.035);
    const g = v * 255;
    return [g + borda * 28 + 2, g + borda * 20 + 1, g + borda * 6 - 1];
  });
  // brita aparente
  for (let i = 0; i < tam * tam / 22; i++) {
    const claro = r() < 0.55;
    const tom = claro ? 120 + r() * 60 : 25 + r() * 25;
    ctx.fillStyle = `rgba(${tom},${tom},${tom - 4},${0.35 + r() * 0.5})`;
    const rad = 0.4 + r() * r() * 1.4;
    circulo(ctx, tam, tam, r() * tam, r() * tam, rad, rad * (0.7 + r() * 0.3), r() * 3);
  }
  // remendos e trincas
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = `rgba(20,20,22,${0.07 + r() * 0.05})`;
    const x = (0.2 + r() * 0.6) * tam, y = r() * tam, w = (0.06 + r() * 0.1) * tam, h = (0.08 + r() * 0.2) * tam;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const px = x + Math.cos(a) * w * (0.8 + r() * 0.3), py = y + Math.sin(a) * h * (0.8 + r() * 0.3);
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let x = r() * tam, y = r() * tam;
    ctx.strokeStyle = `rgba(12,12,12,${0.35 + r() * 0.3})`;
    ctx.lineWidth = 0.6 + r() * 0.8;
    ctx.beginPath(); ctx.moveTo(x, y);
    let ang = r() < 0.6 ? Math.PI / 2 : r() * Math.PI * 2;
    for (let k = 0; k < 30; k++) {
      ang += (r() - 0.5) * 0.9; x += Math.cos(ang) * 4; y += Math.sin(ang) * 4;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // faixas brancas das bordas, gastas
  for (const u of [0.045, 0.955]) {
    for (let y = 0; y < tam; y += 2) {
      const a = 0.55 + 0.35 * Math.sin(y * 0.05 + u * 40) * r();
      ctx.fillStyle = `rgba(225,222,210,${a})`;
      ctx.fillRect(u * tam - tam * 0.008, y, tam * 0.016, 2);
    }
  }
  return textura(c);
}

export function texCascalho(tam = 512) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(23);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 32, 2);
  const trilhaDe = (u) => Math.exp(-(((u - 0.30) / 0.075) ** 2)) + Math.exp(-(((u - 0.70) / 0.075) ** 2));
  pintar(ctx, tam, tam, (x, y) => {
    const u = x / tam;
    const t = trilhaDe(u);
    const k = (n1(x, y) - 0.5) * 0.12 + (n2(x, y) - 0.5) * 0.06;
    // trilhas compactadas: mais lisas e acinzentadas
    const R = 150 + k * 255 - 18 * t, G = 132 + k * 230 - 14 * t, B = 104 + k * 200 - 6 * t;
    return [R, G, B];
  });
  // pedras: mais soltas no meio e nas bordas, poucas nas trilhas
  const cores = [[178, 166, 146], [128, 116, 98], [92, 84, 72], [196, 188, 172], [150, 128, 100]];
  for (let i = 0; i < tam * tam / 9; i++) {
    const x = r() * tam, y = r() * tam, u = x / tam;
    const borda = Math.max(0, 1 - Math.min(u, 1 - u) / 0.14);
    if (r() < trilhaDe(u) * 0.8 - borda * 0.5) continue;
    const [R, G, B] = cores[Math.floor(r() * cores.length)];
    const rad = 0.6 + r() * r() * (2.2 + borda * 1.6);
    const rot = r() * 3, ry = rad * (0.6 + r() * 0.4);
    ctx.fillStyle = `rgba(30,24,18,0.35)`; // sombra
    circulo(ctx, tam, tam, x + 0.7, y + 0.8, rad, ry, rot);
    const v = 0.85 + r() * 0.3;
    ctx.fillStyle = `rgb(${R * v | 0},${G * v | 0},${B * v | 0})`;
    circulo(ctx, tam, tam, x, y, rad, ry, rot);
    if (rad > 1.2) { ctx.fillStyle = 'rgba(255,250,235,0.25)'; circulo(ctx, tam, tam, x - rad * 0.3, y - rad * 0.3, rad * 0.4, ry * 0.4, rot); }
  }
  return textura(c);
}

// ---------- terreno ----------
export function texGrama(tam = 512) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(37);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 16, 3), seco = fbm(tam, tam, r, 2, 3);
  pintar(ctx, tam, tam, (x, y) => {
    const a = n1(x, y), b = n2(x, y), s = seco(x, y);
    const terra = Math.max(0, (0.38 - a) * 3) * 0.6;
    let R = 70 + (b - 0.5) * 40 + s * 40, G = 98 + (b - 0.5) * 50 + s * 18, B = 44 + (b - 0.5) * 20;
    R = R * (1 - terra) + 104 * terra; G = G * (1 - terra) + 88 * terra; B = B * (1 - terra) + 62 * terra;
    return [R, G, B];
  });
  // folhas de capim
  ctx.lineCap = 'round';
  for (let i = 0; i < tam * tam / 10; i++) {
    const x = r() * tam, y = r() * tam, l = 2 + r() * 5, a = -Math.PI / 2 + (r() - 0.5) * 1.2;
    const v = r();
    ctx.strokeStyle = v < 0.5 ? `rgba(${48 + r() * 30},${80 + r() * 40},${28 + r() * 16},0.75)` :
      v < 0.85 ? `rgba(${100 + r() * 40},${126 + r() * 30},${52 + r() * 20},0.6)` : `rgba(${150 + r() * 30},${140 + r() * 20},${84},0.5)`;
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
export function texTerra(tam = 512) {
  const [c, ctx] = tela(tam, tam);
  const r = rngDe(53);
  const n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 24, 3);
  pintar(ctx, tam, tam, (x, y) => {
    const a = n1(x, y), b = n2(x, y);
    const k = (a - 0.5) * 0.16 + (b - 0.5) * 0.08;
    return [118 + k * 255, 98 + k * 220, 72 + k * 170];
  });
  const cores = [[150, 136, 116], [96, 84, 68], [170, 160, 142], [120, 100, 80]];
  for (let i = 0; i < tam * tam / 14; i++) {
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
// Pinheiro: silhueta escura irregular por trás e milhares de tufos de agulhas
// por cima, mais claros do lado do sol (esquerda) e nas pontas dos galhos.
export function texPinheiro(variante = 0, w = 256, h = 512) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(101 + variante * 17);
  const cx = w / 2, base = h * 0.985, topo = h * 0.02, copaBase = h * (variante === 0 ? 0.86 : 0.8);
  const larg = (t) => w * (variante === 0 ? 0.47 : 0.38) * Math.pow(1 - t, variante === 0 ? 0.9 : 1.15) + w * 0.02;
  // tronco
  ctx.fillStyle = '#3f2d1e';
  ctx.beginPath(); ctx.moveTo(cx - w * 0.03, base); ctx.lineTo(cx + w * 0.03, base);
  ctx.lineTo(cx + w * 0.012, topo + h * 0.1); ctx.lineTo(cx - w * 0.012, topo + h * 0.1); ctx.closePath(); ctx.fill();
  // silhueta (contorno serrilhado, sem buracos grandes)
  ctx.fillStyle = 'rgb(16,34,21)';
  ctx.beginPath(); ctx.moveTo(cx, topo);
  const passos = 46;
  for (const lado of [1, -1]) {
    for (let k = 0; k <= passos; k++) {
      const kk = lado > 0 ? k : passos - k;
      const t = 1 - kk / passos;
      const y = topo + (copaBase - topo) * (1 - t);
      const serra = (kk % 2 ? 0.55 : 1) * (0.8 + r() * 0.35);
      ctx.lineTo(cx + lado * larg(t) * serra, y + (kk % 2 ? -h * 0.012 : h * 0.006));
    }
  }
  ctx.closePath(); ctx.fill();
  // tufos de agulhas
  const n = variante === 0 ? 2600 : 2100;
  for (let i = 0; i < n; i++) {
    const t = Math.pow(r(), 0.85);               // altura relativa (0 embaixo)
    const y = copaBase - (copaBase - topo) * t;
    const L = larg(t);
    const rel = (r() * 2 - 1) * Math.pow(r(), 0.35); // mais tufos perto da borda
    const x = cx + rel * L;
    const borda = Math.abs(rel);
    const sol = 1 + (cx - x) / w * 0.9;          // esquerda mais clara
    const v = (0.55 + borda * 0.55 + r() * 0.25) * sol;
    ctx.fillStyle = `rgba(${Math.min(255, 30 * v) | 0},${Math.min(255, 64 * v) | 0},${Math.min(255, 36 * v) | 0},0.92)`;
    const rx = 2 + r() * 4.5, ry = 1.2 + r() * 2.2;
    ctx.beginPath(); ctx.ellipse(x, y + borda * h * 0.01, rx, ry, (rel > 0 ? 0.35 : -0.35) + (r() - 0.5) * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  return textura(c, false);
}

export function texArbusto(w = 256, h = 128) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(211);
  ctx.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const x = w * (0.08 + r() * 0.84), comp = h * (0.25 + r() * 0.7);
    const a = -Math.PI / 2 + (x / w - 0.5) * 1.1 + (r() - 0.5) * 0.6;
    const v = 0.7 + r() * 0.6;
    const seco = r() < 0.18;
    ctx.strokeStyle = seco ? `rgba(${150 * v | 0},${136 * v | 0},${80 * v | 0},0.95)` : `rgba(${60 * v | 0},${96 * v | 0},${38 * v | 0},0.95)`;
    ctx.lineWidth = 1.2 + r() * 1.6;
    ctx.beginPath(); ctx.moveTo(x, h);
    ctx.quadraticCurveTo(x + Math.cos(a) * comp * 0.5, h + Math.sin(a) * comp * 0.6, x + Math.cos(a) * comp, h + Math.sin(a) * comp);
    ctx.stroke();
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
export function texMontanhas(w = 1024, h = 256, nevoa = 0xc9d8e6) {
  const [c, ctx] = tela(w, h);
  const r = rngDe(77);
  const camadas = [
    { amp: 0.40, base: 0.64, cor: [128, 146, 170], ondas: 3 },
    { amp: 0.27, base: 0.69, cor: [98, 118, 128], ondas: 6 },
    { amp: 0.15, base: 0.73, cor: [62, 84, 74], ondas: 13 },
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
