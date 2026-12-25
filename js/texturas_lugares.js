// Texturas dos lugares com muito desenho próprio: Fafe (granito e urze do Minho, com eucalipto,
// pinheiro-bravo, carvalho, giesta em flor e feto), a Islândia (musgo rachado em cima da lava, escória
// escura) e a Suécia no inverno (neve, gelo e a mata carregada de neve). Como em js/texturas.js, tudo é
// desenhado ao abrir o estágio; nada é baixado.
import * as THREE from 'three';
import {
  rngDe, fbm, tela, pintar, circulo, borrar, textura, suave, corRGBA, atlas, tronco, folhagem, moitaMontanha,
  texGrama, texTerra, texCascalho, texCapim, texRocha, conifera, espalharPedras, gravarCor, normaisDeAltura,
} from './texturas.js';

// ---------- Fafe ----------

// Eucalipto de plantação: tronco liso, claro, com a casca em fitas; galhos que sobem e folha comprida,
// azulada, pendurada em cachos com o céu aparecendo no meio
function eucalipto(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, torto = (r() - 0.5) * w * 0.08, eixo = (t) => cx + torto * Math.sin(t * 2.6);   // t: 0 no pé, 1 no topo
  const g = ctx.createLinearGradient(cx - w * 0.03, 0, cx + w * 0.03, 0);
  g.addColorStop(0, '#cbbda4'); g.addColorStop(0.55, '#a5957f'); g.addColorStop(1, '#6f6355');
  ctx.fillStyle = g; ctx.beginPath();
  for (let k = 0; k <= 24; k++) { const t = k / 24; ctx.lineTo(eixo(t) - w * 0.024 * (1 - 0.86 * t), h - t * h * 0.93); }
  for (let k = 24; k >= 0; k--) { const t = k / 24; ctx.lineTo(eixo(t) + w * 0.024 * (1 - 0.86 * t), h - t * h * 0.93); }
  ctx.closePath(); ctx.fill();
  ctx.lineCap = 'round';
  for (let k = 0; k < 34; k++) {                               // fitas de casca castanha, mais no pé
    const t = r() * r() * 0.75, y = h - t * h * 0.93, x = eixo(t) + (r() - 0.5) * w * 0.036;
    ctx.strokeStyle = r() < 0.6 ? 'rgba(98,72,50,0.6)' : 'rgba(226,214,192,0.55)'; ctx.lineWidth = 0.8 + r() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 3, y + 10 + r() * 26); ctx.stroke();
  }
  const cachos = [];
  for (let k = 0; k < 26; k++) {
    const t = 0.34 + 0.6 * (k + r()) / 26, y = h - t * h * 0.93, lado = k % 2 ? 1 : -1, abre = Math.pow(Math.sin(Math.PI * Math.min(1, (t - 0.26) / 0.8)), 0.7);
    const alc = w * (0.05 + 0.27 * abre) * (0.55 + 0.6 * r()), ex = eixo(t) + lado * alc, ey = y - alc * (0.6 + r() * 0.5);
    ctx.strokeStyle = '#8b7b68'; ctx.lineWidth = 2.4 - 1.5 * t;
    ctx.beginPath(); ctx.moveTo(eixo(t), y); ctx.quadraticCurveTo(eixo(t) + lado * alc * 0.62, y - alc * 0.25, ex, ey); ctx.stroke();
    for (const s of [0.6, 1]) if (r() < 0.9) cachos.push([eixo(t) + lado * alc * s + (r() - 0.5) * 8, y + (ey - y) * s * s + (r() - 0.5) * 8, w * (0.07 + r() * 0.05), t]);
    if (r() < 0.62) cachos.push([eixo(t) + (r() - 0.5) * w * 0.16, y - h * 0.02 * r(), w * (0.06 + r() * 0.045), t]);
  }
  for (let k = 0; k < 6; k++) cachos.push([eixo(0.97) + (r() - 0.5) * w * 0.14, h * (0.05 + r() * 0.07), w * (0.055 + r() * 0.035), 1]);
  cachos.sort((a, b) => b[1] - a[1]);
  for (const [bx, by, raio, t] of cachos) {
    ctx.fillStyle = `rgba(48,62,50,${0.34})`;
    ctx.beginPath(); ctx.ellipse(bx, by + raio * 0.3, raio * 0.8, raio * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    for (let q = 0; q < 95; q++) {                             // folhas em foice, penduradas
      const a = r() * Math.PI * 2, d = Math.sqrt(r()), px = bx + Math.cos(a) * raio * 1.1 * d, py = by + Math.sin(a) * raio * 0.95 * d;
      const luz = (0.62 + 0.3 * t - 0.26 * (py - by) / raio - 0.14 * (px - bx) / raio) * (0.72 + 0.55 * r()), novo = r() < 0.12;
      ctx.strokeStyle = novo ? corRGBA(150 * luz, 132 * luz, 92 * luz, 0.95) : corRGBA(116 * luz, 136 * luz, 104 * luz, 0.95); ctx.lineWidth = 1.2 + r() * 1.1;
      const l = 6 + r() * 9, inc = (r() - 0.5) * 1.1;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + inc * l * 0.7, py + l * 0.4, px + inc * l * 0.8, py + l); ctx.stroke();
    }
  }
}

// Pinheiro-bravo: tronco direito, castanho-arroxeado e gretado; galhos em andares, virados para cima na
// ponta, com a agulha comprida em pincéis; os andares de baixo já secos
function pinheiroBravo(ctx, x0, w, h, r) {
  const cx = x0 + w / 2 + (r() - 0.5) * w * 0.05;
  const g = ctx.createLinearGradient(0, h, 0, h * 0.1);
  g.addColorStop(0, '#54423a'); g.addColorStop(0.5, '#7a5747'); g.addColorStop(1, '#8a644c');
  tronco(ctx, cx, h, h * 0.07, w * 0.032, w * 0.007, g);
  ctx.strokeStyle = 'rgba(34,24,20,0.5)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  for (let k = 0; k < 60; k++) { const y = h * (0.3 + r() * 0.69), x = cx + (r() - 0.5) * w * 0.05 * (y / h); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 2, y + 5 + r() * 9); ctx.stroke(); }
  for (let k = 0; k < 7; k++) {                                // tocos dos galhos secos
    const y = h * (0.62 + r() * 0.2), lado = r() < 0.5 ? 1 : -1; ctx.strokeStyle = 'rgba(84,70,60,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + lado * w * (0.05 + r() * 0.09), y + h * 0.008); ctx.stroke();
  }
  const pinceis = [];
  for (let a = 0; a < 9; a++) {
    const t = a / 8, y = h * (0.58 - 0.5 * t) + (r() - 0.5) * h * 0.03, cheio = Math.sin(Math.PI * (0.22 + 0.68 * t));
    for (let k = 0; k < 4; k++) {
      const lado = k % 2 ? 1 : -1, alc = w * (0.1 + 0.27 * cheio) * (0.45 + 0.7 * r()), ex = cx + lado * alc, ey = y - h * (0.012 + 0.05 * r()) - alc * 0.12;
      ctx.strokeStyle = '#4f3d33'; ctx.lineWidth = 2.8 - 1.8 * t;
      ctx.beginPath(); ctx.moveTo(cx, y + h * 0.018); ctx.quadraticCurveTo(cx + lado * alc * 0.6, y + h * 0.018, ex, ey); ctx.stroke();
      for (const s of [0.36, 0.7, 1]) if (r() < 0.88) pinceis.push([cx + lado * alc * s + (r() - 0.5) * 9, y + h * 0.018 * (1 - s) + (ey - y) * s * s + (r() - 0.5) * 9, w * (0.055 + 0.04 * r()) * (1.15 - 0.3 * t), t]);
    }
  }
  pinceis.push([cx, h * 0.05, w * 0.06, 1], [cx + 4, h * 0.03, w * 0.045, 1]);
  pinceis.sort((a, b) => b[1] - a[1]);
  for (const [tx, ty, raio, t] of pinceis) {
    ctx.fillStyle = 'rgba(30,44,28,0.72)'; ctx.beginPath(); ctx.ellipse(tx, ty + raio * 0.2, raio * 0.72, raio * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    for (let q = 0; q < 64; q++) {
      const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.35, l = raio * (0.6 + 0.6 * r()), bx = tx + (r() - 0.5) * raio * 0.8, by = ty + (r() - 0.2) * raio * 0.4;
      const luz = (0.56 + 0.5 * Math.max(0, -Math.sin(a)) + 0.1 * t) * (0.76 + 0.46 * r()) * (Math.cos(a) < 0 ? 1.12 : 0.88);
      ctx.strokeStyle = corRGBA(88 * luz, 112 * luz, 56 * luz, 0.95); ctx.lineWidth = 0.9 + r() * 0.7;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke();
    }
  }
}

// Carvalho-alvarinho: tronco curto que se abre em galhos grossos e copa larga, feita de massas de folhagem com sombra
// entre elas, verde-clara de primavera (o cartão é largo: aqui tudo vai um pouco estreito)
function carvalho(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, cy = h * 0.44, bolos = [], C = [84, 108, 46];
  tronco(ctx, cx, h, h * 0.5, w * 0.03, w * 0.017, '#54483c');
  ctx.strokeStyle = '#4b4036'; ctx.lineCap = 'round';
  for (let k = 0; k < 9; k++) { const y = h * (0.78 - 0.18 * r()), lado = k % 2 ? 1 : -1, l = w * (0.16 + r() * 0.15); ctx.lineWidth = 2 + r() * 2.2; ctx.beginPath(); ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx + lado * l * 0.45, y - h * 0.05, cx + lado * l, y - h * (0.12 + r() * 0.08)); ctx.stroke(); }
  for (let m = 0; m < 30; m++) {                               // 15 massas em volta da copa e 15 no miolo
    const fora = m < 15, a = fora ? (m + r() * 0.7) / 15 * Math.PI * 2 : r() * Math.PI * 2, d = fora ? 0.72 + r() * 0.26 : Math.sqrt(r()) * 0.66, R = fora ? 0.75 + r() * 0.5 : 1.1;
    const mx = cx + Math.cos(a) * d * w * 0.35, my = cy + Math.sin(a) * d * h * (Math.sin(a) > 0 ? 0.27 : 0.35);
    for (let k = 0; k < 6; k++) {
      const b = r() * Math.PI * 2, q = Math.sqrt(r()), x = mx + Math.cos(b) * q * w * 0.085 * R, y = my + Math.sin(b) * q * h * 0.045 * R;
      bolos.push([x, y, w * (0.045 + r() * 0.032), h * (0.026 + r() * 0.018), Math.min(1, Math.max(0, 0.52 - 0.6 * (y - cy) / (h * 0.36) - 0.3 * (y - my) / (h * 0.05)))]);
    }
  }
  folhagem(ctx, r, bolos, C, [1.5, 1.42, 1.15], 80);
  for (let q = 0; q < 1800; q++) {                             // folhas soltas na borda dos tufos, que desmancham o contorno
    const [bx, by, rx, ry, t] = bolos[Math.floor(r() * bolos.length)], a = r() * Math.PI * 2, d = 0.75 + 0.55 * r(), luz = (0.52 + 0.5 * t - 0.14 * Math.cos(a) - 0.16 * Math.sin(a)) * (0.7 + 0.6 * r());
    ctx.fillStyle = corRGBA(C[0] * luz * 1.12, C[1] * luz * 1.08, C[2] * luz, 0.96); ctx.beginPath(); ctx.ellipse(bx + Math.cos(a) * rx * d, by + Math.sin(a) * ry * d, 1.3 + r() * 1.7, 1 + r() * 1.4, r() * 3, 0, Math.PI * 2); ctx.fill();
  }
}

// Giesta e tojo de maio: moita de varas verdes em leque, com a flor amarela carregada nas pontas
function giesta(ctx, x0, w, h, r) {
  const alto = h * 0.25, N = 230;
  for (let k = 0; k < N; k++) {
    const frente = k / N, u = 0.08 + r() * 0.84, perfil = Math.pow(Math.sin(Math.PI * u), 0.55), inc = (u - 0.5) * 1.5 + (r() - 0.5) * 0.45;
    const bx = x0 + w * (0.5 + (u - 0.5) * 0.66), by = h - 1 - r() * alto * 0.08, comp = alto * perfil * (0.45 + 0.55 * r()) * (0.74 + 0.26 * frente);
    const luz = (0.48 + 0.55 * frente) * (0.8 + 0.4 * r()), tx = bx + Math.sin(inc) * comp, ty = by - Math.cos(inc) * comp;
    ctx.strokeStyle = corRGBA(84 * luz, 104 * luz, 48 * luz, 0.95); ctx.lineWidth = 1.1 + r() * 0.9;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + Math.sin(inc) * comp * 0.25, by - comp * 0.6, tx, ty); ctx.stroke();
    const flor = u < 0.62 ? 0.85 : 0.35;                       // um lado mais florido que o outro
    for (let q = 0; q < comp / 2.4; q++) {
      const t = 0.3 + 0.7 * r(), px = bx + (tx - bx) * t + (r() - 0.5) * 5, py = by + (ty - by) * t + (r() - 0.5) * 4, am = r() < flor * t * t, v = luz * (0.8 + 0.4 * r());
      ctx.fillStyle = am ? corRGBA(238 * Math.min(1.05, v + 0.12), 196 * Math.min(1.05, v + 0.1), 34 * v, 0.97) : corRGBA(92 * v, 116 * v, 50 * v, 0.95);
      ctx.beginPath(); ctx.ellipse(px, py, am ? 1.5 + r() * 1.5 : 1.1 + r(), am ? 1.2 + r() * 1.1 : 0.9 + r() * 0.8, r() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Urzal do alto da serra: urze, tojo e carqueja numa almofada baixa e escura, com um pouco de flor roxa e amarela
function urzal(ctx, x0, w, h, r) {
  moitaMontanha(ctx, x0, w, h, r, [88, 92, 50]);
  for (let k = 0; k < 150; k++) {
    const u = 0.18 + r() * 0.64, topo = Math.pow(Math.sin(Math.PI * u), 0.6), y = h - 3 - h * 0.24 * topo * (0.3 + 0.52 * r()), v = 0.75 + 0.4 * r();
    ctx.fillStyle = u < 0.52 ? corRGBA(146 * v, 96 * v, 120 * v, 0.9) : r() < 0.4 ? corRGBA(206 * v, 172 * v, 48 * v, 0.95) : corRGBA(150 * v, 132 * v, 84 * v, 0.85);
    ctx.beginPath(); ctx.ellipse(x0 + w * u, y, 1 + r() * 1.2, 0.8 + r(), 0, 0, Math.PI * 2); ctx.fill();
  }
}

// Feto-ordinário (samambaia-das-taperas) verde de primavera, misturado com capim alto
function feto(ctx, x0, w, h, r) {
  const alto = h * 0.25;
  for (let k = 0; k < 70; k++) {                               // capim por trás
    const bx = x0 + w * (0.5 + (r() - 0.5) * 0.7), a = (r() - 0.5) * 0.9, l = alto * (0.5 + r() * 0.5), v = 0.6 + r() * 0.5, seca = r() < 0.35;
    ctx.strokeStyle = seca ? corRGBA(196 * v, 178 * v, 118 * v, 0.9) : corRGBA(104 * v, 128 * v, 58 * v, 0.95); ctx.lineWidth = 1 + r();
    ctx.beginPath(); ctx.moveTo(bx, h); ctx.quadraticCurveTo(bx + Math.sin(a) * l * 0.3, h - l * 0.7, bx + Math.sin(a) * l, h - Math.cos(a) * l); ctx.stroke();
  }
  for (let k = 0; k < 30; k++) {
    const lado = r() < 0.5 ? -1 : 1, bx = x0 + w * (0.5 + (r() - 0.5) * 0.66), comp = alto * (0.42 + r() * 0.56), abre = lado * (0.05 + r() * 0.62), v = 0.55 + 0.42 * (k / 30) * (0.7 + 0.5 * r());
    const C = r() < 0.05 ? [150, 122, 74] : [104 + r() * 16, 124 + r() * 10, 58], N = 17; let px = bx, py = h;
    for (let j = 1; j <= N; j++) {
      const t = j / N, ang = -Math.PI / 2 + abre * (0.3 + 1.4 * t * t), nx = px + Math.cos(ang) * comp / N, ny = py + Math.sin(ang) * comp / N;
      ctx.strokeStyle = corRGBA(C[0] * v * 0.7, C[1] * v * 0.7, C[2] * v * 0.7); ctx.lineWidth = 1.6 - t; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
      const l = w * 0.062 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) * (0.8 + r() * 0.4), luz = v * (0.7 + 0.5 * t);
      if (t > 0.34) for (const s of [-1, 1]) {
        const a = ang + s * 1.12; ctx.fillStyle = corRGBA(C[0] * luz, C[1] * luz, C[2] * luz, 0.97);
        ctx.beginPath(); ctx.ellipse(nx + Math.cos(a) * l * 0.5, ny + Math.sin(a) * l * 0.5, l * 0.52, 1 + r() * 0.9, a, 0, Math.PI * 2); ctx.fill();
      }
      px = nx; py = ny;
    }
  }
}

/** Fafe em maio: capim e urze sobre areia de granito, estrada bege batida. Atlas: 0 eucalipto, 1 pinheiro-bravo, 2 carvalho, 3 giesta, 4 feto. */
export function texturasFafe() {
  return {
    grama: texGrama(512, { semente: 1301, fundo: [98, 110, 54], secar: [44, 26, 14], terra: [146, 122, 88],
      folhas: [[0.45, [66, 88, 34], [32, 34, 16], 0.7], [0.84, [116, 134, 60], [38, 28, 20], 0.62], [1, [182, 166, 110], [30, 26, 20], 0.5]] }),
    terra: texTerra(512, { semente: 1303, fundo: [168, 141, 108], pedras: 22,
      cores: [[184, 160, 128], [150, 124, 94], [190, 170, 142], [136, 116, 94], [174, 147, 112]] }),
    cascalho: texCascalho(512, { semente: 1307, fundo: [200, 176, 142], pedras: [1, 1.7, 3], quantas: [0.75, 0.36, 0.1], trilhaLarg: 0.11, trilhaCor: [10, 8, 5],
      cores: [[206, 186, 156], [172, 148, 118], [150, 132, 110], [218, 204, 182], [184, 158, 122], [164, 150, 132], [214, 200, 176], [160, 134, 100]] }),
    arvores: atlas(256, 512, [
      (c, x, w, h) => eucalipto(c, x, w, h, rngDe(1319)),
      (c, x, w, h) => pinheiroBravo(c, x, w, h, rngDe(1321)),
      (c, x, w, h) => carvalho(c, x, w, h, rngDe(1327)),
      (c, x, w, h) => giesta(c, x, w, h, rngDe(1361)),
      (c, x, w, h) => feto(c, x, w, h, rngDe(1367)),
      (c, x, w, h) => urzal(c, x, w, h, rngDe(1399)),
    ]),
    capim: texCapim(256, 128, { semente: 1373, seca: 0.3, secaBase: [140, 128, 76], secaPonta: [196, 182, 128], verde: [78, 100, 38], verdePonta: [130, 148, 66] }),
    rocha: texRocha(256, { semente: 1381, base: 150, liquen: 0.9, veio: 0.35 }),
  };
}

// ---------- Islândia ----------

// Musgo sobre a lava: um tapete fofo cinza-esverdeado, de almofadas pequenas em cima de calombos maiores,
// com frestas escuras que abrem e somem e a pedra preta onde o tapete rasgou. Repete a cada 4,5 m.
function texMusgo(tam = 512) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1409);
  const grande = fbm(tam, tam, r, 3, 5), fino = fbm(tam, tam, r, 72, 2), torto = fbm(tam, tam, r, 10, 4), torto2 = fbm(tam, tam, r, 10, 4), medio = fbm(tam, tam, r, 14, 4), tomA = fbm(tam, tam, r, 5, 4), abre = fbm(tam, tam, r, 6, 3);
  // células de N x N: [distância até a fresta, altura do domo, sorteio da célula]
  const celulas = (N, desvio) => {
    const P = Array.from({ length: N * N }, () => [r(), r(), r()]), passo = tam / N;
    return (x, y) => {
      const fx = (x + (torto(x, y) - 0.5) * desvio) / passo, fy = (y + (torto2(x, y) - 0.5) * desvio) / passo, ix = Math.floor(fx), iy = Math.floor(fy);
      let d1 = 9, d2 = 9, q = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const p = P[((iy + b) % N + N) % N * N + ((ix + a) % N + N) % N], d = Math.hypot(ix + a + p[0] - fx, iy + b + p[1] - fy);
        if (d < d1) { d2 = d1; d1 = d; q = p[2]; } else if (d < d2) d2 = d;
      }
      return [d2 - d1, 1 - d1, q];
    };
  };
  const G = celulas(6, 130), M = celulas(21, 60), alt = new Float32Array(tam * tam), nu = new Float32Array(tam * tam);
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
    const [e1, h1] = G(x, y), [e2, h2, q2] = M(x, y), k = y * tam + x, larga = 0.22 * suave(0.42, 0.72, abre(x, y));
    const fresta = larga > 0.01 ? 1 - suave(larga * 0.35, larga, e1 + (medio(x, y) - 0.5) * 0.16) : 0;
    nu[k] = Math.max(fresta, suave(0.7, 0.8, grande(x, y) * 0.72 + medio(x, y) * 0.34 + q2 * 0.05));
    alt[k] = 0.4 * h1 + 0.2 * h2 * suave(0, 0.3, e2) + 0.3 * medio(x, y) + 0.2 * fino(x, y) - 0.22 * nu[k];
  }
  const rgb = [0, 1, 2].map(() => new Float32Array(tam * tam));
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
    const k = y * tam + x, f = fino(x, y) - 0.5, m = medio(x, y) - 0.5, v = suave(0.36, 0.66, tomA(x, y)), am = suave(0.56, 0.74, grande((x + 190) % tam, (y + 77) % tam));
    // a luz do relevo miúdo e, mais fundo, a sombra dentro das almofadas; os tons mudam pouco, para a repetição não saltar
    const luz = 0.98 + 1.25 * (alt[k] - alt[((y + tam - 2) % tam) * tam + (x + tam - 2) % tam]) + 0.62 * f + 0.55 * m - 0.12 * nu[k];
    const T = [[160, 157, 130], [140, 142, 106], [142, 136, 96]].map((t, j) => t.map((q) => q * [(1 - v) * (1 - am), v * (1 - am), am][j]));
    const musgo = [0, 1, 2].map((q) => (T[0][q] + T[1][q] + T[2][q]) * luz), p = (1 + 1.1 * f + 0.9 * m) * (0.8 + 0.3 * tomA(x, y)), pedra = [76 * p, 68 * p, 62 * p];
    for (let q = 0; q < 3; q++) rgb[q][k] = musgo[q] * (1 - nu[k]) + pedra[q] * nu[k];
  }
  // de longe uma mancha maior que uns 80 cm viraria um xadrez no morro: divide cada cor pela média em volta
  const lisa = rgb.map((v) => { const b = borrar(v, tam, tam, 46), m = v.reduce((a, t) => a + t, 0) / v.length; return v.map((t, k) => t * (0.25 + 0.75 * m / b[k])); });
  pintar(ctx, tam, tam, (x, y) => lisa.map((v) => v[y * tam + x]));
  return textura(c);
}

// Lava de perto: escura, avermelhada nas partes queimadas, cheia de bolhas
function texLava(tam = 256) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1423), n1 = fbm(tam, tam, r, 4, 5), n2 = fbm(tam, tam, r, 20, 3), q1 = fbm(tam, tam, r, 3, 3);
  pintar(ctx, tam, tam, (x, y) => {
    const g = 98 + (n1(x, y) - 0.5) * 80 + (n2(x, y) - 0.5) * 60, quente = suave(0.5, 0.75, q1(x, y));
    return [g * (1.01 + 0.08 * quente), g * 0.96, g * (0.93 - 0.05 * quente)];
  });
  for (let i = 0; i < 1500; i++) {
    const x = r() * tam, y = r() * tam, a = 0.6 + r() * r() * 2.6;
    ctx.fillStyle = `rgba(22,18,18,${0.35 + r() * 0.35})`; circulo(ctx, tam, tam, x, y, a, a * (0.6 + r() * 0.4), r() * 3);
    if (r() < 0.4) { ctx.fillStyle = 'rgba(190,180,170,0.16)'; circulo(ctx, tam, tam, x + a * 0.8, y + a * 0.8, a * 0.5, a * 0.4, 0); }
  }
  return textura(c);
}

// Urze e salgueiro rasteiros: tufos baixos, castanho-avermelhados com verde
const lyng = (cor) => (c, x, w, h, r) => moitaMontanha(c, x, w, h, r, cor);

/** Península de Reykjanes. Atlas: 0 urze avermelhada, 1 salgueiro rasteiro verde (só o quarto de baixo de cada coluna é usado). */
export function texturasIslandia() {
  return {
    grama: texMusgo(),
    terra: texTerra(512, { semente: 1427, fundo: [104, 88, 77], pedras: 6,
      cores: [[84, 74, 68], [62, 56, 54], [124, 104, 90], [96, 78, 66], [140, 124, 112], [72, 60, 54]] }),
    cascalho: texCascalho(512, { semente: 1429, fundo: [124, 112, 102], pedras: [1.3, 2.3, 4.2], quantas: [0.85, 0.5, 0.2], trilhaLarg: 0.1, trilhaCor: [-14, -13, -11],
      cores: [[112, 104, 98], [84, 78, 76], [66, 62, 62], [136, 124, 114], [98, 86, 78], [150, 140, 130], [76, 70, 68], [120, 104, 92]] }),
    arvores: atlas(256, 512, [
      (c, x, w, h) => lyng([124, 92, 60])(c, x, w, h, rngDe(1433)),
      (c, x, w, h) => lyng([104, 112, 58])(c, x, w, h, rngDe(1439)),
    ]),
    capim: texCapim(256, 128, { semente: 1447, seca: 0.55, secaBase: [122, 104, 62], secaPonta: [178, 154, 98], verde: [84, 92, 44], verdePonta: [128, 130, 70] }),
    rocha: texLava(),
  };
}

// ---------- Suécia ----------

// Neve da mata: lisa, com ondas baixas de vento. O sol de fevereiro vem do sul, rasante, e a textura segue os eixos do
// mundo (o alto da imagem é o sul): a luz dele no relevo miúdo já vem desenhada, quente de um lado e azul do outro
function texNeve(tam = 512) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1601);
  const onda = fbm(tam, tam, r, 3, 4), torto = fbm(tam, tam, r, 5, 3), medio = fbm(tam, tam, r, 14, 3, 0.6), fino = fbm(tam, tam, r, 64, 2), alt = new Float32Array(tam * tam);
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
    const t = torto(x, y) * 60;                                // ondas de vento: cristas compridas, tortas, de uns 40 cm
    alt[y * tam + x] = 15 * onda(x, y) + 5 * medio(x + t, y) + 1.5 * fino(x, y) + 1.3 * Math.sin((y + t * 1.6 + x * 0.2) / tam * 2 * Math.PI * 9) * suave(0.45, 0.7, onda((x + 200) % tam, y));
  }
  pintar(ctx, tam, tam, (x, y) => {
    const k = y * tam + x, a = alt[((y + tam - 1) % tam) * tam + x], b = alt[((y + 1) % tam) * tam + x], e = alt[y * tam + (x + 1) % tam] - alt[y * tam + (x + tam - 1) % tam];
    const l = Math.max(-0.2, Math.min(0.13, 0.36 * (b - a) * -0.5 + 0.06 * e)), g = (fino((x * 3) % tam, (y * 3) % tam) - 0.5) * 7;
    return [235 * (1 + l) + g, 239 * (1 + l * 0.86) + g, 245 * (1 + l * 0.6) + g];
  });
  for (let k = 0; k < 90; k++) {                               // agulhas, casca e gravetos que o vento derruba
    const x = r() * tam, y = r() * tam, a = r() * 7, l = 1.5 + r() * 4;
    ctx.strokeStyle = `rgba(${84 + r() * 40 | 0},${66 + r() * 30 | 0},${50 + r() * 20 | 0},${0.25 + r() * 0.4})`; ctx.lineWidth = 0.7 + r() * 0.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  return textura(c);
}

// Neve que a máquina revirou (5,6 m por repetição): torrões de 4 a 45 cm, gordos e tortos, meio enterrados no farelo,
// com a sombra azul entre eles e a sujeira da estrada
function texNeveRevirada(tam = 512) {
  const r = rngDe(1607), w = tam, h = tam, A = new Float32Array(w * h), T = new Float32Array(w * h), rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  const n1 = fbm(w, h, r, 4, 4), n2 = fbm(w, h, r, 30, 3), suja = fbm(w, h, r, 5, 4), pe = tam / 512, tx = fbm(w, h, r, 34, 2), ty = fbm(w, h, r, 34, 2), monte = (u, v) => 0.45 + 0.75 * n1(u * w, v * h);
  espalharPedras(A, T, w, h, 7 * pe, r, 0.55, () => 0.8, 0.14); espalharPedras(A, T, w, h, 13 * pe, r, 0.6, monte, 0.27);
  espalharPedras(A, T, w, h, 25 * pe, r, 0.62, monte, 0.5); espalharPedras(A, T, w, h, 46 * pe, r, 0.6, monte, 0.86); espalharPedras(A, T, w, h, 80 * pe, r, 0.3, () => 0.66, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = ((Math.round(y + (ty(x, y) - 0.5) * 20 * pe) % h + h) % h) * w + (Math.round(x + (tx(x, y) - 0.5) * 20 * pe) % w + w) % w, a = A[q];      // a beira do torrão é quebrada: cada ponto lê um pouco ao lado
    const k = y * w + x, d = 0.6 * suave(0.6, 0.88, suja(x, y)) * (1 - 0.7 * a), t = (T[q] - 0.5) * 9 * (a > 0 ? 1 : 0), g = (n2(x, y) - 0.5) * 14;
    alt[k] = pe * (21 * a + 9 * n1(x, y) + 5 * n2(x, y));
    rgb[3 * k] = (231 + t + g) * (1 - 0.26 * d); rgb[3 * k + 1] = (236 + t + g) * (1 - 0.3 * d); rgb[3 * k + 2] = (244 + t + g) * (1 - 0.36 * d);
  }
  const lisa = borrar(alt, w, h, 1), S = new Float32Array(w * h * 3), m = borrar(alt, w, h, 9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {     // sol do alto da imagem; entre os torrões, a sombra fria
    const k = y * w + x, dy = lisa[((y + 1) % h) * w + x] - lisa[((y + h - 1) % h) * w + x], dx = lisa[y * w + (x + 1) % w] - lisa[y * w + (x + w - 1) % w];
    const luz = (0.62 + 0.5 * dy * 0.5 + 0.1 * dx) / Math.sqrt(1 + 0.25 * (dx * dx + dy * dy)), l = Math.max(-0.4, Math.min(0.09, 0.62 * (luz - 0.6) + 0.02 * Math.min(0, alt[k] - m[k])));
    S[3 * k] = rgb[3 * k] * (1 + l); S[3 * k + 1] = rgb[3 * k + 1] * (1 + l * 0.86); S[3 * k + 2] = rgb[3 * k + 2] * (1 + l * 0.62);
  }
  return gravarCor(S, alt.map((v) => v / 21), w, h, 0.3, 4);
}

// Pista de inverno, 14 m de estrada: neve batida, riscada pelos pregos dos pneus. As marcas de vários carros, cada par com
// a sua bitola e o seu bamboleio, se cruzam em duas trilhas de gelo cinza, onde o cascalho aparece em manchas; neve solta
// no meio e nas beiras
function texPistaNeve(w = 512, h = 1024) {
  const r = rngDe(1613), n1 = fbm(w, h, r, 5, 5, 1.4), n2 = fbm(w, h, r, 40, 3), risco = fbm(w, h, r, 90, 2, 26), sulco = fbm(w, h, r, 3, 3, 3), gasto = fbm(w, h, r, 4, 4, 2.4), areia = fbm(w, h, r, 128, 1);
  const A = new Float32Array(w * h), T = new Float32Array(w * h), B = new Float32Array(w * h), U = new Float32Array(w * h), rgb = new Float32Array(w * h * 3), alt = new Float32Array(w * h);
  const gauss = (u, c, l) => Math.exp(-(((u - c) / l) ** 2)), beira = (u) => suave(0.16, 0.02, Math.min(u, 1 - u));
  const PARES = [[0, 1, 0.024], [0.032, 0.8, 0.021], [-0.045, 0.75, 0.022], [0.012, 0.9, 0.018], [0.1, 0.45, 0.02], [-0.095, 0.4, 0.019]];     // [centro, força, meia largura da marca]
  // o bamboleio de cada par só depende da distância ao longo da estrada: uma tabela por linha da imagem
  const centro = PARES.map((_, k) => Float32Array.from({ length: h }, (__, y) => (sulco((k * 97 + 31) % w, y) - 0.5) * (0.05 + 0.022 * k)));
  const linhas = Array.from({ length: h }, (_, y) => Float32Array.from({ length: w }, (__, x) => { let t = 0; PARES.forEach(([c, f, l], k) => { const m = 0.5 + c + centro[k][y]; t += f * (gauss(x / w, m - 0.134, l) + gauss(x / w, m + 0.134, l)); }); return 1 - Math.exp(-1.25 * t); }));
  const trilha = (x, y) => linhas[y][x], solta = (u, v) => { const t = trilha(Math.min(w - 1, Math.floor(u * w)), Math.min(h - 1, Math.floor(v * h))); return Math.max(0, 0.16 + 0.8 * beira(u) + 0.2 * gauss(u, 0.5, 0.05) - t); };
  espalharPedras(A, T, w, h, 3.2, r, 0.7, () => 0.62, 0.55); espalharPedras(A, T, w, h, 6, r, 0.4, () => 0.5, 1);                      // o cascalho debaixo do gelo
  espalharPedras(B, U, w, h, 7, r, 0.45, (u, v) => solta(u, v), 0.6); espalharPedras(B, U, w, h, 17, r, 0.32, (u, v) => { const s = solta(u, v); return s < 0.4 ? 0 : 0.75 * s; }, 1);   // farelo de neve
  const cores = [[118, 106, 94], [92, 86, 82], [140, 128, 114], [104, 92, 78], [78, 74, 72], [154, 146, 136]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, u = x / w, t = trilha(x, y), a = n1(x, y) - 0.5, b = n2(x, y) - 0.5, e = risco(x, y) - 0.5;
    // quanto do chão aparece: só nas trilhas, em manchas compridas, com a pedra maior furando o gelo primeiro
    const nu = 0.92 * suave(0.5, 0.92, t * (0.12 + 1.3 * gasto(x, y)) + 0.4 * a + 0.45 * b + 0.4 * e * t + 0.2 * A[k] * t), gelo = Math.min(1, t) * (1 - nu);
    let R = 229 + 34 * a + 22 * b + 20 * e, G = 233 + 32 * a + 22 * b + 20 * e, Bz = 240 + 26 * a + 20 * b + 18 * e;
    R += (170 + 60 * e + 40 * a + 24 * b - R) * gelo * 0.7; G += (177 + 60 * e + 40 * a + 24 * b - G) * gelo * 0.7; Bz += (189 + 56 * e + 36 * a + 24 * b - Bz) * gelo * 0.7;
    if (nu > 0) {
      const c = A[k] > 0 ? cores[Math.floor(T[k] * cores.length) % cores.length] : [122, 114, 105], v = 0.86 + 0.3 * A[k] + 0.2 * (areia(x, y) - 0.5) + 0.5 * e;
      R += (c[0] * v - R) * nu; G += (c[1] * v - G) * nu; Bz += (c[2] * v - Bz) * nu;
    }
    const f = B[k] * (1 - nu); if (f > 0) { const q = 0.55 * Math.min(1, f * 2.5), v = 236 + 14 * (U[k] - 0.5); R += (v - R) * q; G += (v + 3 - G) * q; Bz += (v + 9 - Bz) * q; }
    rgb[3 * k] = R; rgb[3 * k + 1] = G; rgb[3 * k + 2] = Bz;
    alt[k] = 0.5 - 0.16 * t + 0.1 * a + 0.05 * b + 0.05 * e + 0.09 * A[k] * nu + 0.16 * f;
  }
  const cor = gravarCor(rgb, alt, w, h, 2.2, 3); cor.normal = normaisDeAltura(alt, w, h, 5.5);
  for (const t of [cor, cor.normal]) t.repeat.set(1, 0.5);
  return cor;
}

// Neve em cima de um galho, em flocos: `pontos` [x, y, raio]; azulada por baixo, branca por cima, com a beira esfiapada
// e, às vezes, a agulha escura que fura a almofada
export function almofada(ctx, pontos, r, agulha = null) {
  for (const [fundo, n] of [[1, 3], [0, 5]]) for (const [x, y, q] of pontos) for (let k = 0; k < n; k++) {
    const dx = (r() - 0.5) * 2.3 * q, h = fundo ? 0.15 + r() * 0.5 : -0.75 + r() * 0.85, s = Math.min(1, Math.max(0, 0.5 - h * 0.62)) * (0.86 + 0.2 * r()), t = q * (0.34 + 0.34 * r());
    ctx.fillStyle = corRGBA(136 + 112 * s, 154 + 95 * s, 186 + 66 * s, 0.94);
    ctx.beginPath(); ctx.ellipse(x + dx, y + h * q * 0.8, t * 1.35, t * 0.8, (r() - 0.5) * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  if (agulha) for (const [x, y, q] of pontos) for (let k = 0; k < 2; k++) if (r() < 0.55) {
    const l = q * (0.7 + r() * 0.9), v = 0.7 + r() * 0.6, ax = x + (r() - 0.5) * 2 * q, ay = y + (r() - 0.1) * q * 0.8, a = Math.PI / 2 + (r() - 0.5) * 1.5;
    ctx.strokeStyle = corRGBA(agulha[0] * v, agulha[1] * v, agulha[2] * v, 0.95); ctx.lineWidth = 1 + r() * 0.8; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(a) * l, ay + Math.sin(a) * l); ctx.stroke();
  }
}

// Espruce carregado: a conífera de agulha escura por baixo; por cima, a geada nas agulhas e a neve que verga os galhos.
// `gros`: espessura da almofada (px); `neve`: fração dos galhos com neve; `geada`: fartura dos salpicos
export function espruceNevado(ctx, x0, w, h, r, { larg = 0.35, pot = 0.82, queda = 0.38, camadas = 34, neve = 0.72, gros = 3.6, geada = 1, cor = [40, 58, 47] } = {}) {
  conifera(ctx, x0, w, h, r, { cor, larg, pot, queda, camadas });
  const cx = x0 + w / 2, topo = h * 0.012, base = h * 0.955, meia = w * larg, L = (t) => meia * (0.035 + 0.965 * Math.pow(t, pot)) * (1 - 0.2 * suave(0.86, 1, t));
  const salpico = (x, y, q) => { const s = 0.55 + 0.45 * r(); ctx.fillStyle = corRGBA(120 + 124 * s, 140 + 106 * s, 172 + 78 * s, 0.9); ctx.beginPath(); ctx.ellipse(x, y, q * (0.9 + r() * 0.8), q * (0.5 + r() * 0.4), (r() - 0.5) * 0.9, 0, Math.PI * 2); ctx.fill(); };
  for (let k = 0; k < camadas; k++) {
    const t = Math.min(1, Math.max(0, (k + (r() - 0.5) * 0.9) / (camadas - 1))), y = topo + (base - topo) * Math.pow(t, 0.95), falha = 0.45 + 0.75 * r();
    for (const lado of [-1, 1]) {
      const comp = L(t) * (0.76 + r() * 0.38), cai = comp * (queda * (0.6 + 0.8 * t) + r() * 0.12) + 2, py = (s) => y + cai * Math.sin(2 * s);
      for (let q = 0, n = comp * 0.85 * geada; q < n; q++) { const s = 0.08 + 0.94 * r(); salpico(cx + lado * comp * s, py(s) - 1 + (r() - 0.6) * (4 + 5 * t), 0.8 + r() * 1.1); }
      if (r() > neve * falha + 0.12) continue;
      const s0 = 0.15 + r() * 0.4, s1 = Math.min(1.02, s0 + 0.3 + r() * 0.5), n = Math.max(2, Math.round(comp * (s1 - s0) / (gros * 1.1))), P = [];
      for (let q = 0; q <= n; q++) { const s = s0 + (s1 - s0) * q / n; if (r() < 0.16) continue; P.push([cx + lado * comp * s, py(s) - gros * 0.4, gros * (0.5 + 0.55 * t) * (0.5 + 0.65 * Math.sin(Math.PI * (0.1 + 0.8 * q / n))) * (0.6 + r() * 0.75)]); }
      almofada(ctx, P, r, cor);
    }
    for (let f = 0; f < 4; f++) {                              // os galhos que vêm para a frente: leques caídos dos dois lados
      const fx = cx + (r() - 0.5) * 1.5 * L(t), fy = y + (r() - 0.3) * 9, a = (5 + r() * 11) * (0.5 + 0.8 * t) * (gros / 3.6) ** 0.6, P = [];
      for (let q = 0; q < a * geada; q++) { const u = (r() - 0.5) * 2; salpico(fx + u * a * 1.1, fy + u * u * a * 0.55 + (r() - 0.6) * 5, 0.8 + r()); }
      if (r() > neve * falha) continue;
      for (let q = -2; q <= 2; q++) P.push([fx + q / 2 * a * 0.85, fy + (q / 2) ** 2 * a * 0.45, gros * (0.5 + 0.45 * t) * (1 - 0.35 * Math.abs(q / 2)) * (0.6 + r() * 0.75)]);
      almofada(ctx, P, r, cor);
    }
  }
  almofada(ctx, [[cx, topo + h * 0.022, gros * 0.42], [cx, topo + h * 0.04, gros * 0.5]], r);
}

// Pinheiro-silvestre: tronco alto e nu, cinzento embaixo e alaranjado em cima, neve grudada de um lado; copa em tufos, só no alto
function pinheiroNevado(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, torto = (r() - 0.5) * w * 0.07, eixo = (t) => cx + torto * Math.sin(t * 2.8), g = ctx.createLinearGradient(0, h, 0, h * 0.12), alto = (t) => h - t * h * 0.94;
  g.addColorStop(0, '#5b4e48'); g.addColorStop(0.4, '#76594a'); g.addColorStop(0.62, '#a8683f'); g.addColorStop(1, '#b5713f');
  ctx.fillStyle = g; ctx.beginPath();
  for (let k = 0; k <= 20; k++) ctx.lineTo(eixo(k / 20) - w * 0.03 * (1 - 0.8 * k / 20), alto(k / 20));
  for (let k = 20; k >= 0; k--) ctx.lineTo(eixo(k / 20) + w * 0.03 * (1 - 0.8 * k / 20), alto(k / 20));
  ctx.closePath(); ctx.fill(); ctx.lineCap = 'round';
  for (let k = 0; k < 80; k++) { const t = r() * 0.7, x = eixo(t) + (r() - 0.5) * w * 0.05 * (1 - 0.7 * t); ctx.strokeStyle = r() < 0.6 ? 'rgba(36,28,26,0.5)' : 'rgba(150,120,100,0.4)'; ctx.lineWidth = 0.8 + r() * 0.8; ctx.beginPath(); ctx.moveTo(x, alto(t)); ctx.lineTo(x + (r() - 0.5) * 2, alto(t) + 4 + r() * 10); ctx.stroke(); }
  ctx.fillStyle = 'rgba(232,238,247,0.92)';                    // a nevasca gruda de um lado do tronco
  for (let k = 0; k < 46; k++) { const t = r() * r() * 0.75; ctx.beginPath(); ctx.ellipse(eixo(t) - w * 0.021 * (1 - 0.8 * t) + r() * 1.5, alto(t), 1 + r() * 1.7, 3 + r() * 9, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#4d4038';                                  // galhos secos que sobraram embaixo da copa
  for (let k = 0; k < 9; k++) { const t = 0.3 + r() * 0.3, l = (r() < 0.5 ? -1 : 1) * w * (0.05 + r() * 0.1); ctx.lineWidth = 1 + r(); ctx.beginPath(); ctx.moveTo(eixo(t), alto(t)); ctx.lineTo(eixo(t) + l, alto(t) + (r() - 0.3) * 12); ctx.stroke(); }
  const tufos = [];
  for (let k = 0; k < 17; k++) {
    const t = 0.55 + 0.42 * k / 16, lado = k % 2 ? 1 : -1, abre = Math.sin(Math.PI * Math.min(1, (t - 0.47) / 0.62)), alc = w * (0.06 + 0.26 * abre) * (0.7 + 0.5 * r()), y = alto(t), ey = y - alc * (0.1 + 0.4 * r());
    ctx.strokeStyle = '#7b4c33'; ctx.lineWidth = 3 - 2 * (t - 0.5); ctx.beginPath(); ctx.moveTo(eixo(t), y); ctx.quadraticCurveTo(eixo(t) + lado * alc * 0.6, y + 2, eixo(t) + lado * alc, ey); ctx.stroke();
    for (const s of [0.5, 0.78, 1]) tufos.push([eixo(t) + lado * alc * s, y + (ey - y) * s * s - 4, w * (0.062 + 0.045 * r())]);
    if (r() < 0.6) tufos.push([eixo(t) + (r() - 0.5) * w * 0.12, y - 6, w * (0.06 + 0.035 * r())]);
  }
  tufos.push([eixo(1), h * 0.06, w * 0.08], [eixo(1) - w * 0.05, h * 0.09, w * 0.065], [eixo(1) + w * 0.055, h * 0.095, w * 0.065]); tufos.sort((a, b) => b[1] - a[1]);
  for (const [tx, ty, raio] of tufos) {
    ctx.fillStyle = 'rgba(28,40,34,0.94)'; ctx.beginPath(); ctx.ellipse(tx, ty + raio * 0.2, raio * 0.85, raio * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    for (let q = 0; q < 80; q++) {
      const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.7, l = raio * (0.5 + 0.6 * r()), bx = tx + (r() - 0.5) * raio * 0.9, by = ty + (r() - 0.2) * raio * 0.5, luz = (0.6 + 0.45 * Math.max(0, -Math.sin(a))) * (0.75 + 0.5 * r());
      ctx.strokeStyle = corRGBA(62 * luz, 84 * luz, 58 * luz, 0.96); ctx.lineWidth = 1 + r() * 0.8; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke();
    }
    if (r() < 0.8) { const P = []; for (let q = -2; q <= 2; q++) P.push([tx + q / 2 * raio * 0.62, ty - raio * 0.36 + (q / 2) ** 2 * raio * 0.3, raio * (0.3 - 0.07 * Math.abs(q)) * (0.8 + r() * 0.4)]); almofada(ctx, P, r, [40, 58, 42]); }
  }
}

// Bétula sem folha, com geada: tronco branco de manchas pretas e a galhada fina, arroxeada, clara nas pontas
function betulaNua(ctx, x0, w, h, r) {
  const cx = x0 + w / 2; ctx.lineCap = 'round';
  const galho = (x, y, a, l, g, n) => {
    const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
    ctx.strokeStyle = n >= 4 ? '#dcdad6' : n === 3 ? '#a49a98' : n === 2 ? '#8d8287' : 'rgba(196,200,214,0.96)'; ctx.lineWidth = Math.max(1.15, g);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a - 0.1) * l * 0.55, y + Math.sin(a - 0.1) * l * 0.55, x2, y2); ctx.stroke();
    if (!n) return;
    const q = n > 2 ? 3 : 4;
    for (let k = 0; k < q; k++) { const s = 0.35 + 0.65 * (k + r()) / q, lado = k % 2 ? 1 : -1; galho(x + (x2 - x) * s, y + (y2 - y) * s, a + lado * (0.35 + r() * 0.4) + (n < 2 ? 0.25 * Math.sign(Math.cos(a)) : 0), l * (0.5 + r() * 0.22), g * 0.5, n - 1); }
  };
  const g = ctx.createLinearGradient(cx - w * 0.02, 0, cx + w * 0.02, 0); g.addColorStop(0, '#f4f3f0'); g.addColorStop(0.6, '#d9d6d2'); g.addColorStop(1, '#a5a2a4');
  tronco(ctx, cx, h, h * 0.12, w * 0.021, w * 0.006, g);
  for (let k = 0; k < 34; k++) { const y = h * (0.2 + r() * 0.8), l = w * 0.02 * (0.35 + 0.65 * y / h); ctx.fillStyle = 'rgba(38,34,36,0.85)'; ctx.fillRect(cx - l + r() * l, y, l * (0.5 + r()), 1 + r() * 2.2 * (y / h)); }
  for (let k = 0; k < 19; k++) { const t = 0.3 + 0.62 * k / 18, y = h - t * h * 0.9, lado = k % 2 ? 1 : -1; galho(cx, y, -Math.PI / 2 + lado * (0.45 + r() * 0.35), h * (0.21 - 0.15 * (t - 0.3)) * (0.75 + r() * 0.4), 2.6 - 1.6 * t, 2); }
  galho(cx, h * 0.16, -Math.PI / 2, h * 0.13, 1.8, 2);
}

// Moita e gravetos saindo da neve, com um toco coberto (só o quarto de baixo da coluna)
function moitaNevada(ctx, x0, w, h, r) {
  const cx = x0 + w / 2, yb = h * 0.995; ctx.lineCap = 'round';
  for (let k = 0; k < 46; k++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.7, l = h * (0.06 + r() * 0.15), x = cx + (r() - 0.5) * w * 0.35, x2 = x + Math.cos(a) * l, y2 = yb + Math.sin(a) * l, tom = 0.7 + r() * 0.5;
    ctx.strokeStyle = r() < 0.3 ? 'rgba(206,210,222,0.95)' : corRGBA(110 * tom, 84 * tom, 70 * tom, 0.96); ctx.lineWidth = 1.2 + r() * 1.3;
    ctx.beginPath(); ctx.moveTo(x, yb); ctx.quadraticCurveTo(x + (x2 - x) * 0.3, yb + (y2 - yb) * 0.6, x2, y2); ctx.stroke();
    for (let q = 0; q < 3; q++) { const s = 0.4 + r() * 0.6, b = a + (r() - 0.5) * 1.6, m = l * (0.15 + r() * 0.25); ctx.beginPath(); ctx.moveTo(x + (x2 - x) * s, yb + (y2 - yb) * s); ctx.lineTo(x + (x2 - x) * s + Math.cos(b) * m, yb + (y2 - yb) * s + Math.sin(b) * m); ctx.stroke(); }
  }
  for (let k = 0; k < 9; k++) { const x = cx + (r() - 0.5) * w * 0.5, y = yb - h * (0.02 + r() * 0.12), q = 2.5 + r() * 4; almofada(ctx, [[x - q, y + q * 0.3, q * 0.7], [x, y, q], [x + q, y + q * 0.35, q * 0.7]], r); }
}

/** Värmland em fevereiro. Atlas: 0 espruce carregado, 1 espruce estreito com menos neve, 2 pinheiro-silvestre, 3 bétula com
 *  geada, 4 espruce novo dobrado de neve, 5 moita saindo da neve (só o quarto de baixo). */
export function texturasSuecia() {
  const revirada = texNeveRevirada();
  return {
    grama: texNeve(),
    terra: revirada,
    cascalho: texPistaNeve(),
    arvores: atlas(256, 512, [
      (c, x, w, h) => espruceNevado(c, x, w, h, rngDe(1621), {}),
      (c, x, w, h) => espruceNevado(c, x, w, h, rngDe(1627), { larg: 0.26, pot: 0.64, queda: 0.26, camadas: 42, neve: 0.42, gros: 3, geada: 0.6, cor: [36, 52, 44] }),
      (c, x, w, h) => pinheiroNevado(c, x, w, h, rngDe(1637)),
      (c, x, w, h) => betulaNua(c, x, w, h, rngDe(1657)),
      (c, x, w, h) => espruceNevado(c, x, w, h, rngDe(1663), { larg: 0.4, pot: 0.86, queda: 0.46, camadas: 22, neve: 1, gros: 7, geada: 1.5, cor: [42, 60, 48] }),
      (c, x, w, h) => moitaNevada(c, x, w, h, rngDe(1667)),
    ]),
    capim: texCapim(256, 128, { semente: 1669, seca: 1, secaBase: [150, 126, 84], secaPonta: [214, 196, 154], verde: [140, 118, 76], verdePonta: [206, 188, 146] }),
    rocha: revirada,
  };
}

/** A beira da sombra da mata no chão: riscos compridos no rumo do sol (o eixo y da imagem), de troncos e de copas. Os
 *  valores são espalhados por igual de 0 a 1, para que comparar com x dê x de área clara. */
export function texRiscos(w = 256, h = 128) {
  const r = rngDe(1699), copas = fbm(w, h, r, 9, 3, 6), troncos = fbm(w, h, r, 46, 2, 23), v = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) v[y * w + x] = copas(x, y) + 0.32 * troncos(x, y);
  const ordem = Array.from(v.keys()).sort((a, b) => v[a] - v[b]), [c, ctx] = tela(w, h), img = ctx.createImageData(w, h);
  ordem.forEach((k, q) => { img.data[4 * k] = img.data[4 * k + 1] = img.data[4 * k + 2] = 255 * q / (w * h - 1); img.data[4 * k + 3] = 255; });
  ctx.putImageData(img, 0, 0);
  const t = textura(c, false); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** Casa sueca de madeira, no arranjo de texCasa: à esquerda as tábuas em pé pintadas de vermelho de Falun, com os cantos e as
 *  janelas brancas e a neve encostada embaixo; à direita a neve do telhado. */
export function texCasaSueca(tam = 256) {
  const [c, ctx] = tela(tam * 2, tam), r = rngDe(1709);
  for (let x = 0; x < tam; x += 8) {
    const v = 0.86 + r() * 0.26; ctx.fillStyle = corRGBA(134 * v, 44 * v, 34 * v); ctx.fillRect(x, 0, 8, tam);
    ctx.fillStyle = 'rgba(40,8,6,0.5)'; ctx.fillRect(x + 6.4, 0, 1.6, tam); ctx.fillStyle = 'rgba(255,190,170,0.1)'; ctx.fillRect(x, 0, 1.4, tam);
    if (r() < 0.6) { ctx.fillStyle = `rgba(${r() < 0.5 ? '60,16,12' : '190,110,90'},0.16)`; ctx.fillRect(x, r() * tam, 6, 20 + r() * 80); }
  }
  const s = ctx.createLinearGradient(0, 0, 0, tam * 0.16); s.addColorStop(0, 'rgba(20,6,8,0.55)'); s.addColorStop(1, 'rgba(20,6,8,0)'); ctx.fillStyle = s; ctx.fillRect(0, 0, tam, tam * 0.16);      // sombra do beiral
  const branco = '#e9e8e4', vao = (x, y, w, h, porta, acesa) => {
    ctx.fillStyle = 'rgba(30,8,6,0.45)'; ctx.fillRect(x - 8, y - 6, w + 19, h + 16); ctx.fillStyle = branco; ctx.fillRect(x - 8, y - 9, w + 16, h + (porta ? 9 : 17)); ctx.fillStyle = '#cfcfd2'; ctx.fillRect(x - 10, y - 11, w + 20, 3);
    if (porta) { ctx.fillStyle = '#4d5a50'; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(20,26,22,0.5)'; ctx.fillRect(x + 6, y + h * 0.5, w - 12, h * 0.36); ctx.fillStyle = '#c9b182'; ctx.fillRect(x + 7, y + 9, w - 14, h * 0.26); return; }
    const v = ctx.createLinearGradient(x, y, x, y + h); v.addColorStop(0, acesa ? '#e8c07a' : '#51606e'); v.addColorStop(1, acesa ? '#b98443' : '#232b34'); ctx.fillStyle = v; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = branco; ctx.fillRect(x + w / 2 - 2, y, 4, h); for (const f of [0.33, 0.66]) ctx.fillRect(x, y + h * f, w, 2);
    ctx.fillStyle = '#eef2f8'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h + 7, w / 2 + 9, 5, 0, Math.PI, 0); ctx.fill();
  };
  vao(28, 82, 44, 66, false, true); vao(112, 84, 36, 172, true); vao(184, 82, 44, 66, false, false);
  ctx.fillStyle = branco; ctx.fillRect(0, 0, 7, tam); ctx.fillRect(tam - 7, 0, 7, tam);
  ctx.fillStyle = '#dfe7f2'; ctx.beginPath(); ctx.moveTo(0, tam); for (let x = 0; x <= tam; x += 8) ctx.lineTo(x, tam - 15 - 7 * Math.sin(x * 0.045 + 1) - r() * 4); ctx.lineTo(tam, tam); ctx.fill();        // neve encostada na parede
  const n = fbm(tam, tam, r, 5, 4), img = ctx.createImageData(tam, tam);
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) { const k = 4 * (y * tam + x), v = 0.95 + 0.1 * (n(x, y) - 0.5) + 0.22 * (n(x, (y + 5) % tam) - n(x, y)); img.data[k] = 232 * v; img.data[k + 1] = 238 * v; img.data[k + 2] = 247 * v; img.data[k + 3] = 255; }
  ctx.putImageData(img, tam, 0);
  const t = textura(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Fumaça de fogueira: rolo macio e irregular, claro em cima. */
export function texFumaca(tam = 128) {
  const [c, ctx] = tela(tam, tam), r = rngDe(1721), n = fbm(tam, tam, r, 4, 4), img = ctx.createImageData(tam, tam);
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
    const k = 4 * (y * tam + x), d = Math.hypot(x / tam - 0.5, y / tam - 0.5) * 2, a = suave(1, 0.1, d + 0.9 * (n(x, y) - 0.5)), v = 0.88 + 0.24 * (n(x, y) - 0.5) + 0.1 * (0.5 - y / tam);
    img.data[k] = 214 * v; img.data[k + 1] = 222 * v; img.data[k + 2] = 236 * v; img.data[k + 3] = 255 * a * a;
  }
  ctx.putImageData(img, 0, 0);
  return textura(c, false);
}

// ---------- peças ----------

/** Números das plaquinhas de distância depois do salto: 10 quadros de 64 px (5, 10, ... 50 m). */
export function texMetros() {
  const [c, ctx] = tela(640, 64);
  for (let k = 0; k < 10; k++) {
    ctx.fillStyle = '#f2f2ee'; ctx.fillRect(k * 64, 0, 64, 64); ctx.fillStyle = '#b3201c'; ctx.fillRect(k * 64, 0, 64, 9);
    ctx.fillStyle = '#17181a'; ctx.font = 'bold 40px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(5 * (k + 1)), k * 64 + 32, 38);
  }
  return textura(c, false);
}

/** Rede plástica verde das zonas de público (1 m por repetição), com o fio mais fechado em cima e embaixo. */
export function texRede(tam = 64) {
  const [c, ctx] = tela(tam, tam); ctx.clearRect(0, 0, tam, tam);
  ctx.strokeStyle = 'rgba(66,150,112,0.75)'; ctx.lineWidth = 1.5;
  for (let k = -8; k < 16; k++) { ctx.beginPath(); ctx.moveTo(k * 8, 0); ctx.lineTo(k * 8 + tam, tam); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k * 8, 0); ctx.lineTo(k * 8 - tam, tam); ctx.stroke(); }
  ctx.fillStyle = 'rgba(48,128,92,0.9)'; ctx.fillRect(0, 0, tam, 2); ctx.fillRect(0, tam - 2, tam, 2);
  const t = textura(c); t.anisotropy = 4;
  return t;
}

/** Faixas de pano na beira da estrada (4 x 0,86 m cada, uma por linha), só com nomes dos lugares: [texto, fundo, letra, tira]. */
export const FAIXAS = {
  fafe: [['FAFE', '#f3f3ef', '#12693f', '#c0231d'], ['CONFURCO', '#12693f', '#ffffff', '#f0c419'], ['PEDRA SENTADA', '#c0231d', '#ffffff', '#f0c419'], ['FAFE', '#1b2a4a', '#ffffff', '#c0231d']],
  orme: [['LLANDUDNO', '#f3f4f4', '#15478a', '#c22a26'], ['GREAT ORME', '#15478a', '#ffffff', '#f0bd1a'], ['Y GOGARTH', '#f3f4f4', '#1c6b3c', '#c22a26'], ['CYMRU', '#c0231d', '#ffffff', '#1c6b3c']],
  turini: [['COL DE TURINI', '#f3f4f4', '#15356e', '#c22a26'], ['LA BOLLÈNE-VÉSUBIE', '#c0231d', '#ffffff', '#f3f4f4'], ['ALPES-MARITIMES', '#15356e', '#ffffff', '#f0bd1a'], ['1607 m', '#1d2126', '#ffffff', '#c22a26']],
  graciosa: [['SERRA DA GRACIOSA', '#f3f4f4', '#14603a', '#f0bd1a'], ['MORRETES', '#14603a', '#ffffff', '#f0bd1a'], ['QUATRO BARRAS', '#1a3f86', '#ffffff', '#f3f4f4'], ['PARANÁ', '#f0bd1a', '#14603a', '#1a3f86']],
  suecia: [["COLIN'S CREST", '#15478a', '#ffffff', '#f0bd1a'], ['VÄRMLAND', '#f0bd1a', '#15325e', '#15478a'], ['VARGÅSEN', '#f2f3f4', '#15478a', '#c22a26'], ['HAGFORS', '#22262c', '#ffffff', '#f0bd1a']],
};
export function texFaixas(lista, w = 512, h = 110) {
  const [c, ctx] = tela(w, h * lista.length), r = rngDe(1451);
  lista.forEach(([texto, fundo, letra, tira], k) => {
    const y = k * h; ctx.fillStyle = fundo; ctx.fillRect(0, y, w, h); ctx.fillStyle = tira; ctx.fillRect(0, y + h - 14, w, 14);
    ctx.fillStyle = letra; ctx.font = `italic bold ${texto.length > 9 ? 54 : 68}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(texto, w / 2, y + h * 0.46);
    for (let q = 0; q < 16; q++) { const x = r() * w; ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'; ctx.fillRect(x, y, 3 + r() * 12, h); }   // dobras do pano
  });
  const t = textura(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  return t;
}

/** Casa do Minho, no mesmo arranjo de texCasa: à esquerda a parede rebocada com ombreiras de granito, à direita a telha de barro. */
export function texCasaMinho(tam = 256) {
  const [c, ctx] = tela(tam * 2, tam), r = rngDe(1459);
  ctx.fillStyle = '#e9e5db'; ctx.fillRect(0, 0, tam, tam);
  for (let k = 0; k < 90; k++) { ctx.fillStyle = r() < 0.6 ? `rgba(120,110,94,${0.02 + r() * 0.05})` : 'rgba(255,255,255,0.09)'; ctx.fillRect(r() * tam, r() * tam, 8 + r() * 40, 6 + r() * 34); }     // reboco manchado
  for (let k = 0; k < 26; k++) { ctx.fillStyle = `rgba(84,78,66,${0.04 + r() * 0.07})`; ctx.fillRect(r() * tam, 0, 1 + r() * 3, 20 + r() * 60); }                        // água escorrida do beiral
  const g = ctx.createLinearGradient(0, tam * 0.78, 0, tam); g.addColorStop(0, 'rgba(96,84,66,0)'); g.addColorStop(1, 'rgba(96,84,66,0.5)'); ctx.fillStyle = g; ctx.fillRect(0, 0, tam, tam);
  const vao = (x, y, w, h, porta) => {
    for (const [a, b, l, m] of [[x - 9, y - 10, w + 18, 10], [x - 9, y, 9, h], [x + w, y, 9, h], ...(porta ? [] : [[x - 11, y + h, w + 22, 8]])]) { ctx.fillStyle = '#a39c90'; ctx.fillRect(a, b, l, m); for (let k = 0; k < 12; k++) { ctx.fillStyle = r() < 0.5 ? 'rgba(70,66,58,0.25)' : 'rgba(230,226,214,0.25)'; ctx.fillRect(a + r() * l, b + r() * m, 1.5, 1.5); } }
    if (porta) { ctx.fillStyle = '#6a3b2a'; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(30,16,10,0.5)'; for (let k = 1; k < 4; k++) ctx.fillRect(x + k * w / 4, y, 1.2, h); return; }
    const v = ctx.createLinearGradient(x, y, x + w * 0.4, y + h); v.addColorStop(0, '#5e6d77'); v.addColorStop(0.5, '#2c363e'); v.addColorStop(1, '#1f262c');
    ctx.fillStyle = v; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#ece8df'; ctx.fillRect(x + w / 2 - 1.5, y, 3, h); ctx.fillRect(x, y + h * 0.33, w, 2);
    ctx.fillStyle = 'rgba(236,232,222,0.92)'; ctx.fillRect(x, y, w, h * (0.12 + r() * 0.3));                                // persiana meio aberta
  };
  vao(28, 80, 46, 70); vao(112, 80, 36, 176, true); vao(184, 80, 46, 70);
  // telha de barro: canais em pé, fiadas deitadas, umas mais escuras e com líquen
  for (let y = 0; y < tam; y += 16) for (let x = 0; x < tam; x += 11) {
    const v = 0.82 + r() * 0.3, k = r() < 0.12 ? 0.78 : 1, q = ctx.createLinearGradient(tam + x, 0, tam + x + 11, 0), C = (m) => corRGBA(186 * v * k * m, 104 * v * (k < 1 ? 0.95 : 1) * m, 68 * v * m);
    q.addColorStop(0, C(0.62)); q.addColorStop(0.4, C(1.12)); q.addColorStop(0.75, C(0.94)); q.addColorStop(1, C(0.5));
    ctx.fillStyle = q; ctx.fillRect(tam + x, y, 11, 16); ctx.fillStyle = 'rgba(50,22,12,0.38)'; ctx.fillRect(tam + x, y + 14, 11, 2);
  }
  for (let k = 0; k < 40; k++) { ctx.fillStyle = `rgba(120,116,84,${0.05 + r() * 0.14})`; ctx.beginPath(); ctx.ellipse(tam + r() * tam, r() * tam, 5 + r() * 14, 4 + r() * 10, 0, 0, 7); ctx.fill(); }
  const t = textura(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
