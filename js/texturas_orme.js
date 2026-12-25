// Texturas do Great Orme: o calcário em camadas, com a cor e o relevo das juntas, a cantaria do muro, o gramado ralo
// de carneiro e as plantas do morro. Como em js/texturas.js, tudo é desenhado ao abrir o estágio; nada é baixado.
import { rngDe, fbm, tela, textura, suave, corRGBA, atlas, tronco, folhosa, moitaMontanha, texGrama, texAsfalto, texCapim, gravarCor, normaisDeAltura } from './texturas.js';

// Pedra partida em faces que se repetem nas duas direções: `nx` por `ny` pontos sorteados, cada um com um plano inclinado
// próprio; em cada pixel fica o mais saliente (ou o mais fundo, com `cava`), e as faces se encontram em quinas, sem degrau.
// Devolve, por pixel, a altura em pixels, a distância à divisa e o dono.
function lascas(w, h, r, nx, ny, { queda = 1, warp = 0, cava = false, alto = 0.3 } = {}) {
  const cx = w / nx, cy = h / ny, m = Math.min(cx, cy), P = Array.from({ length: nx * ny }, (_, k) => [((k % nx) + 0.1 + r() * 0.8) * cx, (Math.floor(k / nx) + 0.1 + r() * 0.8) * cy, (r() - 0.5) * 0.9, (r() - 0.5) * 2 * queda, (r() - 0.5) * 2 * queda]);
  const alt = new Float32Array(w * h), borda = new Float32Array(w * h), dono = new Uint16Array(w * h), a = fbm(w, h, r, nx, 4), b = fbm(w, h, r, ny, 4), sinal = cava ? -1 : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + (a(x, y) - 0.5) * warp, py = y + (b(x, y) - 0.5) * warp, gx = Math.floor(px / cx), gy = Math.floor(py / cy); let z1 = -1e9, z2 = -1e9, q = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = (((gy + j) % ny) + ny) % ny * nx + (((gx + i) % nx) + nx) % nx, [X, Y, H, A, B] = P[k], dx = (px - X - Math.round((px - X) / w) * w) / cx, dy = (py - Y - Math.round((py - Y) / h) * h) / cy, z = H + A * dx + B * dy - 1.5 * (dx * dx + dy * dy);
      if (z > z1) { z2 = z1; z1 = z; q = k; } else if (z > z2) z2 = z;
    }
    const i = y * w + x; dono[i] = q; borda[i] = (z1 - z2) * 0.4 * m; alt[i] = sinal * z1 * m * alto;
  }
  return { alt, borda, dono, tom: Float32Array.from(P, () => r()) };
}

/** Paredão de calcário: faces quebradas em planos de todo tamanho, bancos deitados e poucas rachas fundas, quase todas em pé; cinza-claro, com líquen branco. Um quadrado de uns 7 m. */
export function texCalcario(tam = 512) {
  const w = tam, h = tam, r = rngDe(1709), G = lascas(w, h, r, 5, 3, { warp: 70, alto: 0.34 }), M = lascas(w, h, r, 11, 8, { warp: 44, alto: 0.36, cava: true }), N = lascas(w, h, r, 23, 17, { warp: 26, alto: 0.34 }), P = lascas(w, h, r, 50, 40, { warp: 12, alto: 0.28, cava: true });
  const f1 = fbm(w, h, r, 5, 6), f2 = fbm(w, h, r, 40, 3), some = fbm(w, h, r, 6, 3), escorre = fbm(w, h, r, 26, 4, 8), liquen = fbm(w, h, r, 16, 4), onda = fbm(w, h, r, 3, 4);
  const bancos = [0.05, 0.2, 0.34, 0.56, 0.68, 0.9], nb = bancos.length, rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = f1(x, y), b = f2(x, y), s = some(x, y);
    // o banco: a face avança um pouco de baixo para cima e recua na junta deitada, que some em boa parte do caminho
    const v = (y / h + (onda(x, y) - 0.5) * 0.16 + 1) % 1; let k = bancos.findIndex((q) => v < q); if (k < 0) k = 0;
    const fim = bancos[k] + (v > bancos[nb - 1] ? 1 : 0), ini = bancos[(k + nb - 1) % nb] - (v < bancos[0] ? 1 : 0);
    const junta = (1 - perto(Math.min(v - ini, fim - v) * h, 5)) * suave(0.44, 0.6, f1((y * 1.7) % h, x)), racha = Math.max((1 - perto(G.borda[i], 3)) * suave(0.56, 0.72, s) * 0.6, junta * 0.5);
    const H = G.alt[i] + M.alt[i] + 0.8 * N.alt[i] + 0.7 * P.alt[i] + 9 * ((k * 0.37) % 1) + 16 * (a - 0.5) + 3 * (b - 0.5) - 7 * racha;
    const agua = suave(0.56, 0.76, escorre(x, y)) * 0.24, li = suave(0.58, 0.72, liquen(x, y)) * (1 - racha) * 0.5;
    const c = (0.88 + 0.08 * (M.tom[M.dono[i]] - 0.5) + 0.1 * (N.tom[N.dono[i]] - 0.5) + 0.1 * (P.tom[P.dono[i]] - 0.5) + 0.36 * (a - 0.5) + 0.26 * (b - 0.5)) * (1 - agua) * (1 - 0.5 * racha);
    let R = 188 * c, V = 186 * c, B = 178 * c; R += (222 - R) * li; V += (221 - V) * li; B += (212 - B) * li;
    rgb[3 * i] = R; rgb[3 * i + 1] = V; rgb[3 * i + 2] = B; alt[i] = H;
  }
  const cor = gravarCor(rgb, alt, w, h, 0.035, 9); cor.normal = normaisDeAltura(alt, w, h, 0.55); return cor;
}
const perto = (d, l) => (d <= 0 ? 0 : d >= l ? 1 : d / l);

/** Muro de pedra tosca com argamassa: 3 m por 0,75 m, cor de palha e cinza, baixo contraste, com manchas de líquen branco. */
export function texMuro(w = 512, h = 128) {
  const r = rngDe(1721), P = lascas(w, h, r, 17, 7, { queda: 0.5, warp: 10, alto: 0.2 }), n1 = fbm(w, h, r, 10, 5), n2 = fbm(w, h, r, 64, 2), li = fbm(w, h, r, 22, 4), falta = fbm(w, h, r, 12, 3);
  const quente = P.tom, rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i - x) / w, k = P.dono[i], a = n1(x, y), b = n2(x, y), q = quente[k], tom = (q * 7.3) % 1, massa = 1.4 + 2.4 * suave(0.42, 0.66, falta(x, y)), p = suave(massa * 0.3, massa * 1.25, P.borda[i]), v = (0.76 + 0.24 * tom) * (0.74 + 0.52 * a) * (0.86 + 0.28 * b), l = suave(0.66, 0.71, li(x, y)) * 0.8;
    const S = [(162 + 14 * q) * v, (156 + 5 * q) * v, (145 - 11 * q) * v], g = (0.8 + 0.24 * b) * (0.78 + 0.44 * a), A = [151 * g, 143 * g, 128 * g], base = 1 - 0.36 * suave(0.74, 1, y / h);      // rente ao chão, musgo e sujeira
    for (let c = 0; c < 3; c++) { let t = (A[c] * (1 - p) + S[c] * p) * base; t += ([214, 212, 200][c] - t) * l * p; rgb[3 * i + c] = t; }
    alt[i] = p * (1.1 + P.alt[i]) + 3.4 * a + 1.6 * b;
  }
  const cor = gravarCor(rgb, alt, w, h, 0.09, 3); cor.normal = normaisDeAltura(alt, w, h, 0.5); return cor;
}

// Espinheiro-alvar e sabugueiro na encosta: copa cheia desde perto do chão, mais alta e mais rala do lado para onde o vento do mar empurra
function espinheiro(ctx, x0, w, h, r) {
  const alto = h * 0.5, topo = (u) => Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * u)), 0.62) * (0.62 + 0.38 * smooth(u * 1.25)) * (0.9 + 0.1 * Math.sin(u * 23 + 1)), base = (u) => 0.1 + 0.16 * Math.abs(u - 0.42) * 2;
  for (let k = 0; k < 9; k++) {
    let x = x0 + w * (0.36 + 0.16 * r()), y = h, a = -Math.PI / 2 + (r() - 0.4) * 1.1, l = 5.5 - k * 0.35; ctx.strokeStyle = r() < 0.5 ? '#40392f' : '#554b3f';
    for (let q = 0; q < 11; q++) { const nx = x + Math.cos(a) * alto / 17, ny = y + Math.sin(a) * alto / 17; ctx.lineWidth = l; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke(); x = nx; y = ny; l *= 0.86; a += 0.05 + (r() - 0.5) * 0.4; }
  }
  // tufos de trás para a frente: escuros embaixo e no fundo, claros no alto
  const copas = [];
  for (let k = 0; k < 84; k++) {
    // cada tufo encosta em outro: nenhum fica solto no ar por cima da copa
    let u, t, b, v, X, Y, raio, q = 0;
    do { u = 0.05 + 0.9 * r(); t = topo(u); b = base(u); v = b + (t - b) * Math.pow(r(), 0.8); X = x0 + w * (0.05 + 0.9 * u); Y = h - alto * v; raio = w * (0.045 + 0.05 * r()); }
    while (k > 3 && ++q < 30 && !copas.some((c) => Math.hypot((c[0] - X) / 1.2, (c[1] - Y) / 0.8) < 0.8 * (c[2] + raio)));
    copas.push([X, Y, raio]); const luz0 = 0.42 + 0.66 * (v / t) * (0.75 + 0.25 * k / 84), tinta = r();
    for (let q = 0; q < 46; q++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * raio, x = X + Math.cos(a) * d * 1.2, y = Math.min(h - alto * 0.05, Y + Math.sin(a) * d * 0.8), luz = luz0 * (1.05 - 0.35 * Math.sin(a) * d / raio) * (0.72 + 0.5 * r());
      ctx.fillStyle = r() < 0.012 ? corRGBA(128 * luz, 62 * luz, 42 * luz, 0.9) : corRGBA((82 + 22 * tinta) * luz, (96 + 8 * tinta) * luz, 48 * luz, 0.97); ctx.beginPath(); ctx.ellipse(x, y, 1.5 + r() * 2, 1.1 + r() * 1.3, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}
const smooth = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

// Tojo: almofada densa e espinhenta, verde-escura, com um resto de flor amarela
function tojo(ctx, x0, w, h, r) {
  const alto = h * 0.3;
  for (let k = 0; k < 1500; k++) {
    const u = (r() + r()) / 2, topo = Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.55) * (0.8 + 0.2 * Math.sin(u * 19)), v = Math.pow(k / 1500, 0.9), y = h - alto * topo * (0.05 + 0.95 * v) , x = x0 + w * (0.04 + 0.92 * u), a = -Math.PI / 2 + (u - 0.5) * 1.8 + (r() - 0.5) * 1.1, l = 5 + r() * 9, luz = (0.42 + 0.62 * v) * (0.75 + 0.5 * r());
    ctx.strokeStyle = corRGBA(80 * luz, 100 * luz, 48 * luz, 0.96); ctx.lineWidth = 1 + r() * 1.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    if (r() < 0.07 * v) { ctx.fillStyle = corRGBA(226, 178, 36, 0.95); ctx.beginPath(); ctx.arc(x + Math.cos(a) * l, y + Math.sin(a) * l, 1.4 + r(), 0, 7); ctx.fill(); }
  }
}

// Samambaia do fim do verão: frondes arqueadas, metade já cor de ferrugem
function samambaiaSeca(ctx, x0, w, h, r) {
  const alto = h * 0.28;
  for (let k = 0; k < 46; k++) {
    const bx = x0 + w * (0.5 + (r() - 0.5) * 0.74), comp = alto * (0.5 + r() * 0.55), abre = (r() - 0.5) * 1.5, seca = r() < 0.55, C = seca ? [156, 104, 56] : [112, 116, 54], v = 0.5 + 0.55 * k / 46, N = 15; let px = bx, py = h;
    for (let j = 1; j <= N; j++) {
      const t = j / N, a = -Math.PI / 2 + abre * (0.25 + 1.3 * t * t), nx = px + Math.cos(a) * comp / N, ny = py + Math.sin(a) * comp / N; ctx.strokeStyle = corRGBA(C[0] * v * 0.7, C[1] * v * 0.7, C[2] * v * 0.7); ctx.lineWidth = 1.7 - t; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
      const l = w * 0.07 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), z = v * (0.75 + 0.45 * t) * (0.85 + r() * 0.3);
      if (t > 0.3) for (const s of [-1, 1]) { const b = a + s * 1.1; ctx.fillStyle = corRGBA(C[0] * z, C[1] * z, C[2] * z, 0.97); ctx.beginPath(); ctx.ellipse(nx + Math.cos(b) * l * 0.5, ny + Math.sin(b) * l * 0.5, l * 0.54, 1.2 + r() * 0.9, b, 0, Math.PI * 2); ctx.fill(); }
      px = nx; py = ny;
    }
  }
}

// Cordilina ("palmeira de Torquay"), a dos jardins da beira-mar: tronco nu e tufos de folhas em espada
function cordilina(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, tufos = [[0, 0.2, 1], [-0.17, 0.33, 0.8], [0.18, 0.29, 0.85]];
  tronco(ctx, cx, h, h * 0.4, w * 0.045, w * 0.03, '#6a5e4e');
  for (const [dx, topo, t] of tufos) { ctx.strokeStyle = '#6a5e4e'; ctx.lineWidth = w * 0.03; ctx.beginPath(); ctx.moveTo(cx, h * 0.46); ctx.quadraticCurveTo(cx + dx * w * 0.8, h * 0.44, cx + dx * w, h * topo); ctx.stroke(); }
  for (const [dx, topo, t] of tufos) for (let k = 0; k < 150; k++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 4.3, l = w * 0.27 * t * (0.7 + 0.4 * r()), x = cx + dx * w, y = h * topo, luz = (0.55 + 0.5 * k / 150) * (0.8 + 0.4 * r()), cai = Math.abs(a + Math.PI / 2) * 0.16 * l;
    ctx.strokeStyle = corRGBA(96 * luz, 112 * luz, 62 * luz, 0.97); ctx.lineWidth = 1.8 + r(); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l + cai); ctx.stroke();
  }
}

/** Atlas: 0 espinheiro, 1 tojo, 2 samambaia, 3 sicômoro, 4 azinheira, 5 cordilina. */
export function texturasOrme() {
  const calcario = texCalcario();
  return {
    grama: texGrama(512, { semente: 1733, fundo: [98, 104, 66], secar: [44, 30, 14], terra: [134, 124, 102], folhas: [[0.4, [88, 94, 50], [34, 32, 18], 0.7], [0.68, [128, 128, 78], [36, 26, 18], 0.6], [1, [172, 156, 112], [36, 30, 16], 0.6]] }),
    terra: calcario,
    cascalho: texAsfalto(512, { claro: 0.2, faixas: [0, 0], beira: 0.3, defeitos: 0.15, brita: 0.45, semente: 1741 }),
    arvores: atlas(256, 512, [
      (c, x, w, h) => espinheiro(c, x, w, h, rngDe(1747)), (c, x, w, h) => tojo(c, x, w, h, rngDe(1753)), (c, x, w, h) => samambaiaSeca(c, x, w, h, rngDe(1759)),
      (c, x, w, h) => folhosa(c, x, w, h, rngDe(1777), [84, 98, 52]), (c, x, w, h) => folhosa(c, x, w, h, rngDe(1783), [60, 74, 44], 0.1), (c, x, w, h) => cordilina(c, x, w, h, rngDe(1787)),
    ]),
    capim: texCapim(256, 128, { semente: 1789, seca: 0.55, secaBase: [146, 130, 78], secaPonta: [206, 190, 134], verde: [92, 104, 46], verdePonta: [146, 150, 78] }),
    rocha: calcario, muro: texMuro(),
  };
}

// ---------- as ruas de Llandudno ----------

// Janela de guilhotina pintada de branco: moldura de estuque com a sombra do ressalto, vidro com o céu em cima e a cortina atrás
function guilhotina(ctx, x, y, w, h, r, { meio = true, moldura = 9, cimalha = true } = {}) {
  ctx.fillStyle = 'rgba(70,66,58,0.35)'; ctx.fillRect(x - moldura + 3, y - moldura + 4, w + 2 * moldura, h + 2 * moldura + 2);
  ctx.fillStyle = '#f6f4ee'; ctx.fillRect(x - moldura, y - moldura, w + 2 * moldura, h + 2 * moldura - 3);
  ctx.fillStyle = 'rgba(120,114,102,0.55)'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  const v = ctx.createLinearGradient(x, y, x + w * 0.35, y + h); v.addColorStop(0, '#8fa3b0'); v.addColorStop(0.3, '#4c5a65'); v.addColorStop(0.62, '#2a333b'); v.addColorStop(1, '#39444d'); ctx.fillStyle = v; ctx.fillRect(x, y, w, h);
  const cort = r(); ctx.fillStyle = 'rgba(236,232,222,0.6)';
  if (cort < 0.45) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.34, y); ctx.quadraticCurveTo(x + w * 0.22, y + h * 0.6, x + w * 0.1, y + h); ctx.lineTo(x, y + h); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w * 0.66, y); ctx.quadraticCurveTo(x + w * 0.78, y + h * 0.6, x + w * 0.9, y + h); ctx.lineTo(x + w, y + h); ctx.fill(); }
  else if (cort < 0.75) ctx.fillRect(x, y, w, h * (0.2 + 0.25 * r()));
  ctx.fillStyle = 'rgba(16,20,24,0.45)'; ctx.fillRect(x, y, w, 5); ctx.fillRect(x, y, 4, h);                     // sombra do vão
  ctx.fillStyle = '#f4f2ec'; ctx.fillRect(x, y + h * 0.5 - 2.5, w, 5); if (meio) ctx.fillRect(x + w / 2 - 1.6, y, 3.2, h); ctx.strokeStyle = '#f4f2ec'; ctx.lineWidth = 5; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = '#e9e6dd'; ctx.fillRect(x - moldura - 4, y + h + moldura - 5, w + 2 * moldura + 8, 8); ctx.fillStyle = 'rgba(60,56,48,0.4)'; ctx.fillRect(x - moldura - 3, y + h + moldura + 3, w + 2 * moldura + 6, 4);
  if (cimalha) { ctx.fillStyle = '#f8f6f0'; ctx.fillRect(x - moldura - 5, y - moldura - 9, w + 2 * moldura + 10, 9); ctx.fillStyle = 'rgba(60,56,48,0.35)'; ctx.fillRect(x - moldura - 3, y - moldura, w + 2 * moldura + 6, 3); }
}

/** Fachadas vitorianas, 4 x 4 quadros de 3,2 m: 0 loja, 1 porta do hotel, 2 térreo, 3 frente do bay window no térreo; 4 e 5 janelas de andar, 6 e 7 frente e lado do bay
 *  window; 8 reboco, 9 pedra, 10 platibanda, 11 ardósia; 12 água-furtada, 13 toldo, 14 fachada inteira para ver de longe, 15 lona de telhado. */
export function texCidade(q = 256) {
  const [c, ctx] = tela(q * 4, q * 4), r = rngDe(1801), cel = (k, fn) => { ctx.save(); ctx.beginPath(); ctx.rect((k % 4) * q, Math.floor(k / 4) * q, q, q); ctx.clip(); ctx.translate((k % 4) * q, Math.floor(k / 4) * q); fn(); ctx.restore(); };
  const reboco = (cor = '#eeebe3') => {
    ctx.fillStyle = cor; ctx.fillRect(0, 0, q, q);
    for (let k = 0; k < 40; k++) { ctx.fillStyle = r() < 0.6 ? `rgba(104,98,84,${0.015 + r() * 0.03})` : `rgba(255,255,255,${0.04 + r() * 0.05})`; ctx.fillRect(r() * q - 20, r() * q - 20, 10 + r() * 70, 8 + r() * 60); }
    for (let k = 0; k < 10; k++) { ctx.fillStyle = `rgba(88,84,72,${0.03 + r() * 0.05})`; ctx.fillRect(r() * q, 0, 1 + r() * 4, 30 + r() * 150); }
  };
  const faixa = (y, h, cor = '#f7f5ef') => { ctx.fillStyle = cor; ctx.fillRect(0, y, q, h); ctx.fillStyle = 'rgba(66,62,54,0.42)'; ctx.fillRect(0, y + h, q, 4); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, y, q, 2); };
  const sulcos = () => { for (let k = 1; k < 9; k++) { ctx.fillStyle = 'rgba(80,76,66,0.32)'; ctx.fillRect(0, k * q / 9, q, 2.4); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(0, k * q / 9 + 2.4, q, 1.6); } };
  cel(0, () => {                                  // loja: rodapé, vitrine, porta recuada e a tabuleta escura sem letreiro
    ctx.fillStyle = '#26302f'; ctx.fillRect(0, 0, q, q);
    const vitrine = (x, w) => { const v = ctx.createLinearGradient(x, 70, x + w * 0.5, 212); v.addColorStop(0, '#7e8f98'); v.addColorStop(0.4, '#4a4b46'); v.addColorStop(1, '#6e5f48'); ctx.fillStyle = v; ctx.fillRect(x, 70, w, 142); for (let k = 0; k < 16; k++) { ctx.fillStyle = ['#c9b18c', '#8f3b30', '#dfe2df', '#39566b', '#d2a13c', '#56614a'][Math.floor(r() * 6)]; ctx.globalAlpha = 0.65; ctx.fillRect(x + r() * (w - 14), 150 + r() * 46, 6 + r() * 14, 10 + r() * 22); ctx.globalAlpha = 1; } ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.moveTo(x + w * 0.2, 70); ctx.lineTo(x + w * 0.45, 70); ctx.lineTo(x + w * 0.2, 212); ctx.lineTo(x, 212); ctx.fill(); ctx.strokeStyle = '#d9d2bf'; ctx.lineWidth = 3; ctx.strokeRect(x, 70, w, 142); };
    vitrine(12, 92); vitrine(168, 78); ctx.fillStyle = '#14191b'; ctx.fillRect(112, 74, 48, 182); ctx.fillStyle = '#5d6c74'; ctx.fillRect(118, 82, 36, 110);
    ctx.fillStyle = '#e8e3d5'; ctx.fillRect(0, 0, q, 12); ctx.fillStyle = '#5f1f24'; ctx.fillRect(0, 16, q, 44); ctx.fillStyle = 'rgba(220,190,110,0.8)'; ctx.fillRect(6, 21, q - 12, 2); ctx.fillRect(6, 53, q - 12, 2); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 60, q, 9);
  });
  cel(1, () => { reboco(); sulcos(); ctx.fillStyle = '#f8f6f0'; ctx.fillRect(52, 34, 152, 24); ctx.fillRect(58, 58, 20, 198); ctx.fillRect(178, 58, 20, 198); ctx.fillStyle = 'rgba(60,56,48,0.4)'; ctx.fillRect(52, 58, 152, 5); ctx.fillRect(78, 60, 5, 196); ctx.fillStyle = '#22303c'; ctx.fillRect(83, 63, 95, 193); ctx.fillStyle = '#6f8290'; ctx.fillRect(92, 72, 77, 34); ctx.fillRect(94, 118, 32, 70); ctx.fillRect(135, 118, 32, 70); ctx.fillStyle = '#c3a24d'; ctx.fillRect(127, 196, 4, 12); });
  cel(2, () => { reboco(); sulcos(); guilhotina(ctx, 82, 62, 92, 146, r); });
  cel(3, () => { reboco(); for (const x of [18, 97, 176]) guilhotina(ctx, x, 58, 62, 128, r, { meio: false, moldura: 6, cimalha: false }); faixa(14, 14); ctx.fillStyle = 'rgba(80,76,66,0.25)'; for (const x of [18, 97, 176]) ctx.strokeRect(x, 208, 62, 38); });
  cel(4, () => { reboco(); guilhotina(ctx, 84, 52, 88, 150, r); faixa(q - 13, 9); });
  cel(5, () => { reboco(); guilhotina(ctx, 48, 54, 64, 146, r, { meio: false }); guilhotina(ctx, 144, 54, 64, 146, r, { meio: false }); faixa(q - 13, 9); });
  cel(6, () => { reboco(); for (const x of [16, 97, 178]) guilhotina(ctx, x, 46, 62, 146, r, { meio: false, moldura: 6, cimalha: false }); faixa(8, 13); faixa(q - 24, 9); });
  cel(7, () => { reboco('#e6e3da'); guilhotina(ctx, 58, 46, 140, 146, r, { meio: false, moldura: 14, cimalha: false }); faixa(8, 13, '#efece4'); faixa(q - 24, 9, '#efece4'); });
  cel(8, () => reboco());
  cel(9, () => {                                  // pedra lavrada em fiadas
    ctx.fillStyle = '#8f8878'; ctx.fillRect(0, 0, q, q);
    for (let j = 0, y = 0; j < 11; j++) { const h = q / 11; for (let x = -r() * 40; x < q;) { const w = 26 + r() * 40, v = 0.82 + 0.3 * r(); ctx.fillStyle = corRGBA(178 * v, 168 * v, 146 * v); ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x + 1.5, y + 1.5, w - 3, 2.5); x += w; } y += h; }
  });
  cel(10, () => {                                 // cornija com mísulas e a platibanda de balaústres
    reboco('#f1eee6'); ctx.fillStyle = '#69655b'; ctx.fillRect(0, 34, q, 92); for (let x = 6; x < q; x += 21.3) { ctx.fillStyle = '#f2efe7'; ctx.beginPath(); ctx.ellipse(x + 5, 92, 7, 26, 0, 0, 7); ctx.fill(); ctx.fillRect(x, 34, 10, 92); ctx.fillStyle = 'rgba(80,76,66,0.4)'; ctx.fillRect(x + 9, 34, 3, 92); }
    faixa(14, 22); faixa(122, 16); faixa(150, 30); for (let x = 8; x < q; x += 32) { ctx.fillStyle = '#f7f5ef'; ctx.fillRect(x, 184, 14, 34); ctx.fillStyle = 'rgba(66,62,54,0.5)'; ctx.fillRect(x + 14, 186, 4, 34); } ctx.fillStyle = 'rgba(66,62,54,0.22)'; ctx.fillRect(0, 184, q, 40);
  });
  cel(11, () => {                                 // ardósia: fiadas de lâminas desencontradas
    ctx.fillStyle = '#3d4249'; ctx.fillRect(0, 0, q, q); const n = 16, h = q / n; for (let j = 0; j < n; j++) for (let k = -1; k < 13; k++) { const v = 0.78 + 0.42 * r(), x = (k + (j % 2) / 2) * q / 12; ctx.fillStyle = corRGBA(92 * v, 98 * v, 108 * v); ctx.fillRect(x + 0.8, j * h + 1, q / 12 - 1.6, h - 1.4); if (r() < 0.05) { ctx.fillStyle = 'rgba(150,152,120,0.4)'; ctx.fillRect(x + 2, j * h + 2, 12, 8); } }
  });
  cel(12, () => { ctx.fillStyle = '#eceae2'; ctx.fillRect(0, 0, q, q); ctx.fillStyle = 'rgba(70,66,58,0.4)'; ctx.fillRect(0, 34, q, 6); guilhotina(ctx, 44, 62, 168, 160, r, { moldura: 12, cimalha: false }); });
  cel(13, () => { const g = ctx.createLinearGradient(0, 0, 0, q); g.addColorStop(0, '#8b9499'); g.addColorStop(1, '#5a6469'); ctx.fillStyle = g; ctx.fillRect(0, 0, q, q); for (let x = 0; x < q; x += 32) { ctx.fillStyle = '#20262a'; ctx.fillRect(x, 0, 4, q); } ctx.fillStyle = '#20262a'; ctx.fillRect(0, q - 26, q, 26); ctx.fillRect(0, 0, q, 8); ctx.fillStyle = '#cfc9b8'; for (let x = 5; x < q; x += 14) { ctx.beginPath(); ctx.arc(x, q - 8, 4, 0, 7); ctx.fill(); } });
  cel(14, () => { reboco('#e8e4da'); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const x = 28 + k * 78, y = 20 + j * 82, w = 44, h = 56; ctx.fillStyle = '#f7f5ef'; ctx.fillRect(x - 5, y - 5, w + 10, h + 12); const v = ctx.createLinearGradient(x, y, x, y + h); v.addColorStop(0, '#7b8c98'); v.addColorStop(1, '#2d363e'); ctx.fillStyle = v; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#f2f0ea'; ctx.fillRect(x + w / 2 - 1.5, y, 3, h); ctx.fillRect(x, y + h / 2 - 1.5, w, 3); } });
  cel(15, () => { ctx.fillStyle = '#767a7c'; ctx.fillRect(0, 0, q, q); for (let k = 0; k < 120; k++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '40,42,44' : '190,192,190'},${0.03 + r() * 0.06})`; ctx.fillRect(r() * q, r() * q, 10 + r() * 60, 4 + r() * 30); } });
  const t = textura(c, false); t.anisotropy = 4; return t;
}

/** Placas e panos da especial, 4 x 2 quadros: 0 seta azul, 1 rotatória, 2 grade de público, 3 grade com pano; 4 divisa, 5 placa do lugar, 6 telão, 7 bala de feno embrulhada. */
export function texRua(q = 256) {
  const [c, ctx] = tela(q * 4, q * 2), r = rngDe(1811), em = (k, fn) => { ctx.save(); ctx.translate((k % 4) * q, Math.floor(k / 4) * q); fn(); ctx.restore(); }; ctx.clearRect(0, 0, q * 4, q * 2);
  const disco = () => { ctx.fillStyle = '#e9ecef'; ctx.beginPath(); ctx.arc(128, 128, 122, 0, 7); ctx.fill(); ctx.fillStyle = '#1450a3'; ctx.beginPath(); ctx.arc(128, 128, 114, 0, 7); ctx.fill(); };
  em(0, () => { disco(); ctx.fillStyle = '#f4f6f8'; ctx.beginPath(); ctx.moveTo(204, 128); ctx.lineTo(136, 66); ctx.lineTo(136, 106); ctx.lineTo(52, 106); ctx.lineTo(52, 150); ctx.lineTo(136, 150); ctx.lineTo(136, 190); ctx.fill(); });
  em(1, () => { disco(); ctx.strokeStyle = ctx.fillStyle = '#f4f6f8'; ctx.lineWidth = 20; for (let k = 0; k < 3; k++) { const a = k * 2.094 - 0.6; ctx.beginPath(); ctx.arc(128, 128, 64, a, a + 1.35); ctx.stroke(); const b = a + 1.42, x = 128 + 64 * Math.cos(b), y = 128 + 64 * Math.sin(b); ctx.save(); ctx.translate(x, y); ctx.rotate(b + Math.PI / 2); ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-10, -26); ctx.lineTo(-10, 26); ctx.fill(); ctx.restore(); } });
  em(2, () => { ctx.strokeStyle = '#8d9499'; ctx.lineWidth = 6.5; ctx.strokeRect(7, 14, 242, 190); ctx.lineWidth = 3; for (let x = 22; x < 246; x += 14.2) { ctx.beginPath(); ctx.moveTo(x, 14); ctx.lineTo(x, 204); ctx.stroke(); } ctx.lineWidth = 6; for (const x of [44, 212]) { ctx.beginPath(); ctx.moveTo(x, 204); ctx.lineTo(x, 250); ctx.moveTo(x - 24, 252); ctx.lineTo(x + 24, 252); ctx.stroke(); } });
  em(3, () => { ctx.fillStyle = '#e7e9ea'; ctx.fillRect(0, 0, q, q); });
  em(4, () => { ctx.fillStyle = '#16181a'; ctx.fillRect(4, 4, 248, 248); ctx.fillStyle = '#eef0f0'; for (let k = 0; k < 2; k++) { const x = 24 + k * 108; ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x + 52, 20); ctx.lineTo(x + 104, 128); ctx.lineTo(x + 52, 236); ctx.lineTo(x, 236); ctx.lineTo(x + 52, 128); ctx.fill(); } });
  em(5, () => { ctx.fillStyle = '#5a2f1a'; ctx.fillRect(2, 50, 252, 156); ctx.strokeStyle = '#f3efe6'; ctx.lineWidth = 5; ctx.strokeRect(9, 57, 238, 142); ctx.fillStyle = '#f7f4ec'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 46px system-ui, sans-serif'; ctx.fillText('Y Gogarth', 128, 101); ctx.fillText('Great Orme', 128, 157, 226); });
  em(6, () => {                                   // telão: a estrada na encosta, com o carro de lado
    ctx.fillStyle = '#0c0d0f'; ctx.fillRect(0, 0, q, q); const g = ctx.createLinearGradient(0, 30, 0, 226); g.addColorStop(0, '#9cc0e0'); g.addColorStop(0.42, '#d7e3ea'); g.addColorStop(0.43, '#4d8296'); g.addColorStop(0.6, '#3a6b7e'); ctx.fillStyle = g; ctx.fillRect(8, 30, 240, 196);
    ctx.fillStyle = '#7d8a4c'; ctx.beginPath(); ctx.moveTo(248, 30); ctx.lineTo(150, 118); ctx.lineTo(248, 160); ctx.fill(); ctx.fillStyle = '#8c8c8a'; ctx.beginPath(); ctx.moveTo(146, 120); ctx.lineTo(160, 120); ctx.lineTo(248, 226); ctx.lineTo(8, 226); ctx.fill(); ctx.fillStyle = '#c9bfa6'; ctx.beginPath(); ctx.moveTo(146, 114); ctx.lineTo(146, 121); ctx.lineTo(8, 226); ctx.lineTo(8, 190); ctx.fill();
    ctx.fillStyle = '#d6dade'; ctx.fillRect(100, 156, 74, 24); ctx.fillStyle = '#1b2026'; ctx.fillRect(114, 142, 44, 16); ctx.fillStyle = '#c2201f'; ctx.fillRect(100, 166, 74, 5); ctx.fillStyle = '#141517'; for (const x of [116, 158]) { ctx.beginPath(); ctx.arc(x, 181, 8, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(230,232,230,0.5)'; ctx.beginPath(); ctx.ellipse(186, 180, 24, 10, 0, 0, 7); ctx.fill();
  });
  em(7, () => { ctx.fillStyle = '#17191b'; ctx.fillRect(0, 0, q, q); for (let k = 0; k < 90; k++) { const y = r() * q, l = 20 + r() * 120, x = r() * q - 30; ctx.strokeStyle = r() < 0.6 ? `rgba(200,210,220,${0.05 + r() * 0.22})` : 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8 + r() * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y + (r() - 0.5) * 16, x + l, y + (r() - 0.5) * 24); ctx.stroke(); } });
  const t = textura(c, false); t.anisotropy = 4; return t;
}

/** Miudezas do morro, 4 x 2 quadros: 0 e 1 cabra da Caxemira (andando e pastando), 2 ARAF/SLOW pintado no chão, 3 divisa preta e branca, 4 queda de pedras, 5 caixa de areia para o gelo, 6 faixa zebrada, 7 branco liso. */
export function texMorro(q = 256) {
  const [c, ctx] = tela(q * 4, q * 2), r = rngDe(1907), em = (k, fn) => { ctx.save(); ctx.translate((k % 4) * q, Math.floor(k / 4) * q); ctx.beginPath(); ctx.rect(1, 1, q - 2, q - 2); ctx.clip(); fn(); ctx.restore(); }; ctx.clearRect(0, 0, q * 4, q * 2);
  const cabra = (pasta) => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const perna = (x, dx, cor) => { ctx.strokeStyle = cor; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(x, 168); ctx.lineTo(x + dx * 0.5, 202); ctx.lineTo(x + dx, 238); ctx.stroke(); ctx.strokeStyle = '#3a332c'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(x + dx, 240); ctx.lineTo(x + dx, 246); ctx.stroke(); };
    perna(78, 8, '#a59d8e'); perna(168, -8, '#a59d8e');
    const cab = pasta ? [214, 196] : [214, 78], corpo = new Path2D(); corpo.ellipse(122, 136, 74, 42, -0.03, 0, 7); corpo.moveTo(160, 108); corpo.quadraticCurveTo(190, pasta ? 118 : 92, cab[0] - 16, cab[1] - 12); corpo.lineTo(cab[0] - 4, cab[1] + 16); corpo.quadraticCurveTo(196, 160, 168, 170); corpo.closePath(); ctx.fillStyle = '#d9d3c6'; ctx.fill(corpo);
    perna(66, -4, '#d3ccbd'); perna(154, 8, '#d3ccbd');
    // pelo comprido, em mechas que descem do lombo
    ctx.save(); ctx.clip(corpo); const g = ctx.createLinearGradient(0, 92, 0, 184); g.addColorStop(0, '#f1ede4'); g.addColorStop(0.5, 'rgba(226,220,208,0.6)'); g.addColorStop(1, 'rgba(120,110,96,0.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, q, q); ctx.restore();
    for (let k = 0; k < 420; k++) { const x = 52 + r() * 128, y = 98 + r() * 74, l = 10 + r() * 18, v = 150 + r() * 100; ctx.strokeStyle = `rgba(${v},${v * 0.97},${v * 0.9},0.55)`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 2 + r() * 4, y + l * 0.6, x - 5 + r() * 10, y + l); ctx.stroke(); }
    // rabo, cabeça comprida, barbicha, orelha e os chifres curvos para trás
    ctx.strokeStyle = '#e4dfd3'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(52, 118); ctx.lineTo(40, 104); ctx.stroke(); ctx.save(); ctx.translate(...cab); ctx.rotate(pasta ? 0.95 : 0.42); ctx.fillStyle = '#e9e4d9'; ctx.beginPath(); ctx.ellipse(4, 0, 25, 13, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#8d8275'; ctx.beginPath(); ctx.ellipse(25, 2, 6, 6.6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1b1613'; ctx.beginPath(); ctx.arc(4, -3, 2.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#cfc8b9'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-28, 6); ctx.stroke(); ctx.strokeStyle = '#ddd7ca'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(14, 12); ctx.lineTo(10, 28); ctx.stroke();
    for (const d of [5, 0]) { ctx.strokeStyle = d ? '#5a5046' : '#7b6f60'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-9 + d, -10); ctx.quadraticCurveTo(-26 + d, -44, -62 + d, -50 + d); ctx.stroke(); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-58 + d, -50 + d); ctx.lineTo(-74 + d, -44 + d); ctx.stroke(); } ctx.restore();
  };
  em(0, () => cabra(false)); em(1, () => cabra(true));
  em(2, () => { ctx.fillStyle = '#e6e4dc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 92px Arial, Helvetica, sans-serif'; ctx.fillText('ARAF', 128, 70, 236); ctx.fillText('SLOW', 128, 190, 236); ctx.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 900; k++) { ctx.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; ctx.fillRect(r() * q, r() * q, 1 + r() * 3, 1 + r() * 7); } });
  em(3, () => { ctx.fillStyle = '#15171a'; ctx.fillRect(3, 58, 250, 140); ctx.strokeStyle = '#eef0f0'; ctx.lineWidth = 5; ctx.strokeRect(9, 64, 238, 128); ctx.fillStyle = '#f2f3f3'; for (let k = 0; k < 3; k++) { const x = 26 + k * 72; ctx.beginPath(); ctx.moveTo(x, 76); ctx.lineTo(x + 34, 76); ctx.lineTo(x + 66, 128); ctx.lineTo(x + 34, 180); ctx.lineTo(x, 180); ctx.lineTo(x + 32, 128); ctx.fill(); } });
  em(4, () => { ctx.lineJoin = 'round'; ctx.fillStyle = '#c01f28'; ctx.beginPath(); ctx.moveTo(128, 18); ctx.lineTo(248, 226); ctx.lineTo(8, 226); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f3f3f0'; ctx.beginPath(); ctx.moveTo(128, 62); ctx.lineTo(212, 206); ctx.lineTo(44, 206); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#17181a'; ctx.beginPath(); ctx.moveTo(168, 132); ctx.lineTo(206, 200); ctx.lineTo(120, 200); ctx.lineTo(132, 178); ctx.lineTo(146, 172); ctx.lineTo(150, 150); ctx.fill(); for (const [x, y, e] of [[126, 140, 9], [112, 162, 8], [96, 186, 10], [80, 196, 6]]) { ctx.beginPath(); ctx.arc(x, y, e, 0, 7); ctx.fill(); } });
  em(5, () => { ctx.fillStyle = '#d9b21c'; ctx.fillRect(0, 0, q, q); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 86, q, 6); ctx.fillStyle = '#1b1c1e'; ctx.font = 'bold 58px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('GRAEAN', 128, 160, 220); ctx.fillText('GRIT', 128, 222, 200); });
  em(6, () => { ctx.fillStyle = '#eceae4'; ctx.fillRect(0, 0, q, q); ctx.fillStyle = '#c4212a'; for (let x = -q; x < q * 2; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 32, 0); ctx.lineTo(x + 32 - 64, q); ctx.lineTo(x - 64, q); ctx.fill(); } });
  em(7, () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, q, q); });
  const t = textura(c, false); t.anisotropy = 8; return t;
}
