// Texturas dos lugares com muito desenho próprio: Fafe (granito e urze do Minho, com eucalipto,
// pinheiro-bravo, carvalho, giesta em flor e feto) e a Islândia (musgo rachado em cima da lava, escória
// escura). Como em js/texturas.js, tudo é desenhado ao abrir o estágio; nada é baixado.
import * as THREE from 'three';
import {
  rngDe, fbm, tela, pintar, circulo, borrar, textura, suave, corRGBA, atlas, tronco, folhagem, moitaMontanha,
  texGrama, texTerra, texCascalho, texCapim, texRocha,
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

/** Faixas de pano na beira da estrada (4 x 0,86 m cada, uma por linha), só com nomes dos lugares. */
export const FAIXAS = 4;
export function texFaixas(w = 512, h = 110) {
  const [c, ctx] = tela(w, h * FAIXAS), r = rngDe(1451);
  [['FAFE', '#f3f3ef', '#12693f', '#c0231d'], ['CONFURCO', '#12693f', '#ffffff', '#f0c419'], ['PEDRA SENTADA', '#c0231d', '#ffffff', '#f0c419'], ['FAFE', '#1b2a4a', '#ffffff', '#c0231d']].forEach(([texto, fundo, letra, tira], k) => {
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
