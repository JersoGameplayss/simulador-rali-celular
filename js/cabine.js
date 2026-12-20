// Cabine do Impreza 555 de Grupo A (1995-96) vista do banco do piloto, com o
// volante à direita como nos carros da Prodrive. O que foi seguido:
// - painel de fábrica do GC8 mantido (regra do Grupo A), com a capelinha dos
//   instrumentos sobre o piloto e o console central;
// - conta-giros Stack ST400 de 0 a 8.000 rpm com luz de troca, termômetro de
//   água VDO e mostradores pequenos de óleo e turbo ao lado;
// - painel de alumínio com interruptores de alavanca no console (bombas de
//   combustível, ignição, partida, ventoinha, luzes);
// - câmbio em H de alavanca alta e curso curto, freio de mão hidráulico
//   vertical ao lado do volante;
// - gaiola de tubos de 45 mm pintada na cor da carroceria, acompanhando as
//   colunas e o teto, com barras nas portas;
// - volante de três raios, prato fundo, aro de camurça e marca no alto;
// - computador de rali Coralba do navegador sobre o painel, com luz de mapa;
// - retrovisor largo e faixa escura no alto do para-brisa.
// Fotos de referência não puderam ser baixadas aqui; as medidas vêm da ficha do
// carro (4,34 x 1,69 x 1,405 m, entre-eixos 2,52 m) e das descrições citadas.
//
// Coordenadas de perfil: X a partir do eixo dianteiro (frente +), Y do chão,
// Z para a direita (piloto em Z = +0,36). Tudo é montado assim e deslocado para
// o referencial do corpo (origem no CG) no fim. A luz é assada nos vértices
// (janela da frente, janelas laterais, oclusão), o que deixa a cabine escura
// como é de verdade e custa quase nada no celular.

import * as THREE from 'three';

export const OLHO = [-1.75, 1.13, 0.36];           // olhos do piloto
const CUBO = [-1.38, 0.775, 0.36];                  // centro do cubo do volante
const COLUNA = 22 * Math.PI / 180;                 // inclinação da coluna sobre a horizontal
const PAINEL = { c: [-1.035, 0.930, 0.36], w: 0.36, h: 0.1125 };
const TACO = { dz: 0, dy: 0, r: 0.0475 };          // conta-giros no centro do painel
const TURBO = { dz: 0.095, dy: 0.0025, r: 0.026 };  // mostrador do turbo (à direita do conta-giros)

const COR = {
  painel: 0x34363a, painelTopo: 0x3a3c40, capela: 0x2a2b2e, azul: 0x1b4bb5, porta: 0x2a2c30,
  borracha: 0x0d0d0e, preto: 0x0a0a0b, aluminio: 0xa3a7ad, aco: 0x6b6f75, vermelho: 0xb5141c,
  amarelo: 0xe8b415, cinza: 0x3a3c40, camurca: 0x1c1c1e, raio: 0x2b2c30,
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UM = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Luz que chega a um ponto da cabine com a normal dada: [difusa, brilho]
function luzCabine(X, Y, Z, nx, ny, nz) {
  const sobPainel = X > -1.10 && Y < 0.935 ? 1 : 0;
  const vF = (1 - 0.88 * sobPainel) * ss(0.30, 0.97, Y);
  let L = 0.95 * Math.max(0, 0.78 * nx + 0.62 * ny) * vF;          // para-brisa
  const vL = ss(0.62, 1.0, Y);
  L += 0.45 * Math.max(0, 0.9 * nz + 0.42 * ny) * vL;               // janela direita
  L += 0.45 * Math.max(0, -0.9 * nz + 0.42 * ny) * vL;              // janela esquerda
  L += 0.25 * Math.max(0, -0.55 * nx + 0.83 * ny) * ss(0.5, 1.1, Y); // vidro de trás
  L += 0.17 + 0.10 * ss(0.35, 1.2, Y);                              // luz rebatida
  const brilho = 0.05 * Math.pow(Math.max(0, ny), 6) * vF;
  return [L, brilho];
}

// Junta triângulos com normal, cor de base e (opcional) UV; a luz é assada no fim
class Montador {
  constructor(comUV = false) { this.p = []; this.n = []; this.c = []; this.l = []; this.uv = comUV ? [] : null; }
  vert(p, n, cor, uv = null, luz = -1) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z);
    _c.set(cor); this.c.push(_c.r, _c.g, _c.b); this.l.push(luz);
    if (this.uv) this.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
  }
  // triângulo plano, virado para o lado da normal "fora" se ela for dada
  tri(a, b, c, cor, fora = null, luz = -1) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-16) return;
    n.normalize();
    if (fora && n.dot(fora) < 0) { const t = b; b = c; c = t; n.negate(); }
    this.vert(a, n, cor, null, luz); this.vert(b, n, cor, null, luz); this.vert(c, n, cor, null, luz);
  }
  quad(a, b, c, d, cor, fora = null, luz = -1) { this.tri(a, b, c, cor, fora, luz); this.tri(a, c, d, cor, fora, luz); }
  // geometria pronta do three, transformada (normais dela)
  geo(g, m, cor, luz = -1) {
    const gg = g.index ? g.toNonIndexed() : g;
    if (m) gg.applyMatrix4(m);
    const P = gg.attributes.position, N = gg.attributes.normal, U = gg.attributes.uv;
    _c.set(cor);
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(_c.r, _c.g, _c.b); this.l.push(luz);
      if (this.uv) this.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
  }
  // perfil [[X, Y], ...] puxado ao longo de Z; normais suaves onde a dobra é pequena
  extrudar(perfil, z0, z1, cor, quina = 38) {
    let pts = perfil, area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) pts = pts.slice().reverse();
    const n = pts.length, ne = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      ne.push([dy / l, -dx / l]);
    }
    const lim = Math.cos(quina * Math.PI / 180);
    const media = (p, q) => { const x = p[0] + q[0], y = p[1] + q[1], l = Math.hypot(x, y) || 1; return V(x / l, y / l, 0); };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], e = ne[i], ep = ne[(i - 1 + n) % n], en = ne[(i + 1) % n];
      const na = e[0] * ep[0] + e[1] * ep[1] >= lim ? media(e, ep) : V(e[0], e[1], 0);
      const nb = e[0] * en[0] + e[1] * en[1] >= lim ? media(e, en) : V(e[0], e[1], 0);
      const A0 = V(a[0], a[1], z0), B0 = V(b[0], b[1], z0), B1 = V(b[0], b[1], z1), A1 = V(a[0], a[1], z1);
      this.vert(A0, na, cor); this.vert(B0, nb, cor); this.vert(B1, nb, cor);
      this.vert(A0, na, cor); this.vert(B1, nb, cor); this.vert(A1, na, cor);
    }
    const contorno = pts.map(([x, y]) => new THREE.Vector2(x, y));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contorno, [])) {
      for (const [z, nz] of [[z0, -1], [z1, 1]]) {
        this.tri(V(pts[i][0], pts[i][1], z), V(pts[j][0], pts[j][1], z), V(pts[k][0], pts[k][1], z), cor, V(0, 0, nz));
      }
    }
  }
  // tubo por uma curva suave que passa pelos pontos
  tubo(pontos, r, cor, seg = 24, radial = 8) {
    const curva = new THREE.CatmullRomCurve3(pontos.map((p) => V(...p)), false, 'centripetal');
    this.geo(new THREE.TubeGeometry(curva, seg, r, radial, false), null, cor);
  }
  // cilindro de a até b
  barra(a, b, r, cor, radial = 8, r2 = r) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r2, r, d.length(), radial, 1, false);
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), UM);
    this.geo(g, m, cor);
  }
  // caixa com cantos chanfrados (a luz pega nas quinas)
  caixa(w, h, d, m, cor, chanfro = 0.004) {
    const b = Math.min(chanfro, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + b, -h / 2 + b); s.lineTo(w / 2 - b, -h / 2 + b); s.lineTo(w / 2 - b, h / 2 - b); s.lineTo(-w / 2 + b, h / 2 - b); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -(d - 2 * b) / 2);
    this.geo(g, m, cor);
  }
  // retângulo com textura: centro, eixos (direita e cima de quem olha), tamanho, região do atlas
  placa(c, ex, ey, w, h, reg, luz, cor = 0xffffff) {
    const n = ex.clone().cross(ey).normalize();
    const p = (sx, sy) => c.clone().addScaledVector(ex, sx * w / 2).addScaledVector(ey, sy * h / 2);
    const [u0, v0, u1, v1] = reg;
    const vs = [[p(-1, -1), [u0, v0]], [p(1, -1), [u1, v0]], [p(1, 1), [u1, v1]], [p(-1, 1), [u0, v1]]];
    for (const k of [0, 1, 2, 0, 2, 3]) this.vert(vs[k][0], n, cor, vs[k][1], luz);
  }
  // assa a luz e devolve a geometria (deslocada para o referencial do corpo)
  geometria(dx, dy, exposicao = 1, assar = true) {
    const cor = new Float32Array(this.c.length);
    for (let i = 0; i < this.l.length; i++) {
      let L = assar ? this.l[i] : 1, br = 0;
      if (L < 0) [L, br] = luzCabine(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2], this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]);
      for (let k = 0; k < 3; k++) cor[i * 3 + k] = Math.min(1, this.c[i * 3 + k] * L * exposicao + br);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.translate(dx, dy, 0);
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- texturas da cabine (desenhadas uma vez) ----------
const AW = 1024, AH = 512;
const REG = {
  painel: [0, 0, 512, 160], interruptores: [512, 0, 256, 176], espelho: [768, 0, 256, 64], grade: [768, 64, 256, 64],
  faixa: [0, 176, 1024, 128], buzina: [0, 304, 128, 128], etiquetaE: [128, 304, 64, 64], gradeLateral: [192, 304, 96, 64],
  porta: [288, 304, 128, 128],
};
const uvDe = ([x, y, w, h]) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];

function rotulo(g, txt, x, y, tam, cor = '#fff', peso = 'bold', alinhar = 'center') {
  g.fillStyle = cor; g.font = `${peso} ${tam}px Arial, Helvetica, sans-serif`;
  g.textAlign = alinhar; g.textBaseline = 'middle'; g.fillText(txt, x, y);
}

// conta-giros Stack: fundo branco, 0 a 8 (x1000), faixa vermelha a partir de 7.000
function contaGiros(g, cx, cy, R) {
  const ang = (rpm) => (-225 + 270 * rpm / 8000) * Math.PI / 180;
  g.fillStyle = '#050505'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#3a3b3e'); aro.addColorStop(0.5, '#111'); aro.addColorStop(1, '#2a2b2e');
  g.strokeStyle = aro; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R - 2, 0, 7); g.stroke();
  const fundo = g.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
  fundo.addColorStop(0, '#f6f4ee'); fundo.addColorStop(1, '#d9d6cc');
  g.fillStyle = fundo; g.beginPath(); g.arc(cx, cy, R - 6, 0, 7); g.fill();
  g.strokeStyle = '#c8141c'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R - 12, ang(7000), ang(8000)); g.stroke();
  g.strokeStyle = '#111';
  for (let rpm = 0; rpm <= 8000; rpm += 250) {
    const a = ang(rpm), maior = rpm % 1000 === 0, medio = rpm % 500 === 0;
    const r0 = R - 7, r1 = r0 - (maior ? 11 : medio ? 7 : 4);
    g.lineWidth = maior ? 3 : medio ? 2 : 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    if (maior) rotulo(g, String(rpm / 1000), cx + Math.cos(a) * (R - 27), cy + Math.sin(a) * (R - 27), 17, rpm >= 7000 ? '#c8141c' : '#111');
  }
  rotulo(g, 'STACK', cx, cy - R * 0.36, 11, '#111', 'bold italic');
  rotulo(g, 'RPM x 1000', cx, cy + R * 0.42, 8, '#333');
  g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
}

// mostrador VDO pequeno: fundo preto, 240 graus; ponteiro fixo opcional
function mostrador(g, cx, cy, R, ini, fim, passo, nome, valor = null, vermelhoDe = null) {
  const ang = (v) => (-210 + 240 * (v - ini) / (fim - ini)) * Math.PI / 180;
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#c9ccd0'); aro.addColorStop(0.5, '#55585c'); aro.addColorStop(1, '#a5a8ac');
  g.fillStyle = aro; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  g.fillStyle = '#0b0b0c'; g.beginPath(); g.arc(cx, cy, R - 3, 0, 7); g.fill();
  if (vermelhoDe !== null) { g.strokeStyle = '#c8141c'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R - 7, ang(vermelhoDe), ang(fim)); g.stroke(); }
  g.strokeStyle = '#eee';
  for (let v = ini, k = 0; v <= fim + 1e-6; v += passo / 2, k++) {
    const a = ang(v), maior = k % 2 === 0, r0 = R - 4, r1 = r0 - (maior ? 7 : 4);
    g.lineWidth = maior ? 2 : 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    if (maior) rotulo(g, String(Math.round(v * 10) / 10), cx + Math.cos(a) * (R - 17), cy + Math.sin(a) * (R - 17), 9, '#eee');
  }
  rotulo(g, nome, cx, cy + R * 0.45, 7, '#ccc');
  rotulo(g, 'VDO', cx, cy - R * 0.35, 6, '#888');
  if (valor !== null) {
    const a = ang(valor);
    g.strokeStyle = '#ff6a1a'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(cx - Math.cos(a) * 5, cy - Math.sin(a) * 5); g.lineTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8)); g.stroke();
  }
  g.fillStyle = '#222'; g.beginPath(); g.arc(cx, cy, 3.5, 0, 7); g.fill();
}

function riscos(g, x, y, w, h, base, n, alfa, rng) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < n; i++) {
    const yy = y + rng() * h, c = rng() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${c},${c},${c},${alfa * rng()})`;
    g.fillRect(x + rng() * w * 0.3, yy, w * (0.4 + rng() * 0.7), 1);
  }
}

function atlasCabine() {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const g = cv.getContext('2d');
  let s = 12345; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  g.fillStyle = '#101011'; g.fillRect(0, 0, AW, AH);

  // painel de instrumentos (512 x 160 = 0,36 x 0,1125 m)
  {
    const [x, y, w, h] = REG.painel;
    riscos(g, x, y, w, h, '#161719', 900, 0.05, rng);
    const sombra = g.createLinearGradient(0, y, 0, y + h);
    sombra.addColorStop(0, 'rgba(0,0,0,0.65)'); sombra.addColorStop(0.35, 'rgba(0,0,0,0.15)'); sombra.addColorStop(1, 'rgba(0,0,0,0)');
    contaGiros(g, x + 256, y + 80, 67);
    mostrador(g, x + 121, y + 84, 36, 40, 120, 20, '°C ÁGUA', 86, 110);
    mostrador(g, x + 43, y + 84, 36, 0, 10, 2, 'ÓLEO bar', 4.6);
    mostrador(g, x + 391, y + 84, 36, -1, 2, 1, 'TURBO bar', null, 1.6);
    mostrador(g, x + 469, y + 84, 36, 50, 150, 25, '°C ÓLEO', 96, 130);
    // luzes-espia apagadas
    [['#5a1010', 160], ['#5a3a08', 176], ['#0d4012', 336], ['#5a1010', 352]].forEach(([c, xx]) => {
      g.fillStyle = c; g.beginPath(); g.arc(x + xx, y + 148, 4, 0, 7); g.fill();
    });
    g.fillStyle = sombra; g.fillRect(x, y, w, h);
  }
  // painel de interruptores de alumínio (256 x 176 = 0,24 x 0,165 m)
  {
    const [x, y, w, h] = REG.interruptores;
    riscos(g, x, y, w, h, '#a4a8ae', 700, 0.18, rng);
    g.strokeStyle = '#2a2b2e'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    for (const [px, py] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]]) {
      g.fillStyle = '#4a4c50'; g.beginPath(); g.arc(x + px, y + py, 4, 0, 7); g.fill();
      g.fillStyle = '#d0d3d7'; g.beginPath(); g.arc(x + px - 1, y + py - 1, 1.5, 0, 7); g.fill();
    }
    const linhas = [['IGN', 'FUEL 1', 'FUEL 2', 'FAN', 'INTER'], ['LIGHTS', 'SPOTS', 'WIPER', 'DEMIST', 'ALS']];
    linhas.forEach((nomes, li) => nomes.forEach((nome, k) => {
      const cx = x + 30 + k * 49, cy = y + 42 + li * 56;
      g.fillStyle = '#111'; g.fillRect(cx - 21, cy - 31, 42, 13);
      rotulo(g, nome, cx, cy - 24.5, 8.5, '#f2f2f2');
      g.fillStyle = '#3d3f43'; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
      g.fillStyle = '#7d8085'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(cx + 2, cy + 9, 4, 7, 0, 0, 7); g.fill();
    }));
    const botao = (cx, cy, cor, txt) => {
      g.fillStyle = '#1a1a1c'; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill();
      const gr = g.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 10);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, cor); gr.addColorStop(1, '#000');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fill();
      g.fillStyle = '#111'; g.fillRect(cx - 21, cy - 29, 42, 12); rotulo(g, txt, cx, cy - 23, 8.5, '#f2f2f2');
    };
    botao(x + 40, y + 150, '#1faa3a', 'START');
    botao(x + 96, y + 150, '#d11a1a', 'KILL');
    [['#0e5a18', 150], ['#6a4a08', 172], ['#6a1010', 194]].forEach(([c, xx]) => {
      g.fillStyle = '#222'; g.beginPath(); g.arc(x + xx, y + 152, 6, 0, 7); g.fill();
      g.fillStyle = c; g.beginPath(); g.arc(x + xx, y + 152, 4, 0, 7); g.fill();
    });
    g.fillStyle = '#111'; g.fillRect(x + 208, y + 140, 38, 24); rotulo(g, 'MAP', x + 227, y + 146, 8, '#f2f2f2'); rotulo(g, '1 2 3', x + 227, y + 157, 8, '#f2f2f2');
  }
  // retrovisor: cabine escura, vidro de trás claro, gaiola azul
  {
    const [x, y, w, h] = REG.espelho;
    g.fillStyle = '#16171a'; g.fillRect(x, y, w, h);
    const vid = g.createLinearGradient(0, y + 10, 0, y + 44);
    vid.addColorStop(0, '#8d9cab'); vid.addColorStop(0.6, '#b3bfca'); vid.addColorStop(0.8, '#5d6a4c'); vid.addColorStop(1, '#3d4434');
    g.fillStyle = vid; g.beginPath(); g.moveTo(x + 38, y + 10); g.lineTo(x + 218, y + 10); g.lineTo(x + 236, y + 46); g.lineTo(x + 20, y + 46); g.closePath(); g.fill();
    g.strokeStyle = '#163a8c'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 40, y + 12); g.lineTo(x + 216, y + 46); g.moveTo(x + 216, y + 12); g.lineTo(x + 40, y + 46); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(x + 14, y + 4); g.lineTo(x + 22, y + 60); g.moveTo(x + 242, y + 4); g.lineTo(x + 234, y + 60); g.stroke();
    g.fillStyle = '#0d0e10'; g.fillRect(x, y + 48, w, 16);
    const vin = g.createRadialGradient(x + w / 2, y + h / 2, 20, x + w / 2, y + h / 2, w * 0.6);
    vin.addColorStop(0, 'rgba(0,0,0,0)'); vin.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = vin; g.fillRect(x, y, w, h);
  }
  // grade das saídas de ar
  {
    const [x, y, w, h] = REG.grade;
    g.fillStyle = '#0b0b0c'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 6; k++) {
      const yy = y + 6 + k * 9.5;
      g.fillStyle = '#34363a'; g.fillRect(x + 4, yy, w - 8, 3);
      g.fillStyle = '#55575c'; g.fillRect(x + 4, yy, w - 8, 1);
    }
    g.fillStyle = '#1e1f22'; g.fillRect(x + w / 2 - 3, y, 6, h);
    g.strokeStyle = '#2b2c30'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  }
  {
    const [x, y, w, h] = REG.gradeLateral;
    g.fillStyle = '#0b0b0c'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 5; k++) { g.fillStyle = '#3a3c40'; g.fillRect(x + 8 + k * 17, y + 6, 4, h - 12); }
    g.strokeStyle = '#2b2c30'; g.lineWidth = 5; g.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
  }
  // faixa do para-brisa vista de dentro: azul quase preto, SUBARU espelhado
  {
    const [x, y, w, h] = REG.faixa;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#070b16'); gr.addColorStop(1, '#101a33');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.save(); g.translate(x + w / 2, y + h * 0.55); g.scale(-1, 1);
    g.fillStyle = 'rgba(150,170,215,0.10)'; g.font = 'bold 70px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('S U B A R U', 0, 0); g.restore();
    g.fillStyle = 'rgba(170,190,230,0.35)'; g.fillRect(x, y + h - 3, w, 3);
  }
  // botão da buzina
  {
    const [x, y, w] = REG.buzina, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#101011'; g.fillRect(x, y, w, w);
    const gr = g.createRadialGradient(cx - 14, cy - 18, 4, cx, cy, 60);
    gr.addColorStop(0, '#3a3b3f'); gr.addColorStop(1, '#0c0c0d');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 62, 0, 7); g.fill();
    g.strokeStyle = '#8d9096'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 50, 0, 7); g.stroke();
    g.fillStyle = '#8d9096';
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.arc(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, 2.5, 0, 7); g.fill(); }
  }
  // adesivo do extintor
  {
    const [x, y, w] = REG.etiquetaE, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
    g.strokeStyle = '#d4141c'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 27, 0, 7); g.stroke();
    rotulo(g, 'E', cx, cy + 2, 36, '#d4141c');
  }
  // forro da porta: chapa fina com rebites
  {
    const [x, y, w, h] = REG.porta;
    riscos(g, x, y, w, h, '#1d1e21', 300, 0.06, rng);
    g.fillStyle = '#55585d';
    for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(x + 8 + k * 16, y + 6, 1.6, 0, 7); g.fill(); g.beginPath(); g.arc(x + 8 + k * 16, y + h - 6, 1.6, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// visor do Coralba (atualizado algumas vezes por segundo)
function telaCoralba() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
  const g = cv.getContext('2d');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  let ultimo = '';
  const desenhar = (km, kmh) => {
    const txt = km.toFixed(2), vel = String(Math.round(kmh));
    if (txt + vel === ultimo) return;
    ultimo = txt + vel;
    g.fillStyle = '#121214'; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#2a0606'; g.fillRect(10, 10, 150, 54); g.fillRect(170, 10, 76, 54);
    g.fillStyle = '#ff3a1a'; g.font = 'bold 44px "Courier New", monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText(txt, 156, 39); g.font = 'bold 34px "Courier New", monospace'; g.fillText(vel, 242, 39);
    rotulo(g, 'TRIP km', 85, 80, 13, '#bbb'); rotulo(g, 'km/h', 208, 80, 13, '#bbb');
    rotulo(g, 'CORALBA', 128, 91, 8, '#777');
    t.needsUpdate = true;
  };
  desenhar(0, 0);
  return { textura: t, desenhar };
}

/**
 * Monta a cabine. P: parâmetros do carro (lf, hcg, relacaoVolante).
 * Devolve { grupo, atualizar(carro, dt), olho } — olho no referencial do corpo.
 */
export function criarCabine(P) {
  const lf = P.lf, h = P.hcg;
  const relacao = P.relacaoVolante || 6.5;
  const grupo = new THREE.Group();
  const M = new Montador();
  const T = new Montador(true);
  const atlas = atlasCabine();

  // ---------- painel do GC8 ----------
  const baixo = [[-1.03, 0.63], [-0.90, 0.585], [-0.70, 0.60], [-0.66, 0.88], [-0.67, 0.905]];
  const traseira = [[-1.093, 0.82], [-1.085, 0.72], [-1.06, 0.66]];
  // lado do navegador e centro: alto arredondado
  const perfilPainel = [...baixo, [-0.80, 0.921], [-0.92, 0.937], [-1.00, 0.942], [-1.045, 0.937], [-1.075, 0.921], [-1.090, 0.893], ...traseira];
  M.extrudar(perfilPainel, -0.765, 0.14, COR.painel);
  // lado do piloto: desce atrás do painel de instrumentos (a capelinha cobre)
  const perfilPiloto = [...baixo, [-0.80, 0.921], [-0.90, 0.932], [-0.995, 0.932], [-1.040, 0.872], [-1.088, 0.870], [-1.093, 0.84], ...traseira];
  M.extrudar(perfilPiloto, 0.14, 0.58, COR.painel);
  M.extrudar(perfilPainel, 0.58, 0.765, COR.painel);

  // desembaçador na base do para-brisa e tampa do porta-luvas
  for (const [z0, z1] of [[-0.62, -0.09], [0.09, 0.62]]) {
    M.quad(V(-0.700, 0.9115, z0), V(-0.700, 0.9115, z1), V(-0.735, 0.9160, z1), V(-0.735, 0.9160, z0), 0x050506, V(0.12, 0.99, 0), 0.5);
  }
  M.caixa(0.006, 0.125, 0.40, new THREE.Matrix4().makeTranslation(-1.094, 0.785, -0.43), COR.painel, 0.003);
  M.caixa(0.008, 0.016, 0.06, new THREE.Matrix4().makeTranslation(-1.098, 0.835, -0.43), 0x111113, 0.002);

  // console central (saídas de ar em cima, interruptores no meio)
  const perfilConsole = [[-1.20, 0.47], [-0.95, 0.47], [-0.85, 0.80], [-0.95, 0.915], [-1.05, 0.915], [-1.085, 0.903], [-1.108, 0.882],
    [-1.118, 0.80], [-1.138, 0.66], [-1.17, 0.55], [-1.20, 0.50]];
  M.extrudar(perfilConsole, -0.145, 0.145, COR.painel);
  // túnel até o banco de trás, pintado
  M.extrudar([[-2.05, 0.22], [-1.15, 0.22], [-1.15, 0.47], [-1.30, 0.485], [-2.05, 0.485]], -0.125, 0.125, COR.azul);

  // capelinha dos instrumentos: arco puxado de X -0,88 até a aba em -1,105
  {
    const sec = [[0.150, 0.870], [0.152, 0.955], [0.158, 0.985], [0.172, 1.005], [0.200, 1.020], [0.250, 1.029], [0.36, 1.033],
      [0.470, 1.029], [0.520, 1.020], [0.548, 1.005], [0.562, 0.985], [0.568, 0.955], [0.570, 0.870]];
    const nrm = sec.map((p, i) => {
      const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)];
      let nz = b[1] - a[1], ny = -(b[0] - a[0]);
      const l = Math.hypot(nz, ny); nz /= l; ny /= l;
      if (nz * (p[0] - 0.36) + ny * (p[1] - 0.90) < 0) { nz = -nz; ny = -ny; }
      return [nz, ny];
    });
    const Xf = -0.88, Xl = (z) => -1.105 + 0.022 * ((z - 0.36) / 0.21) ** 2, e = 0.005;
    for (let i = 0; i < sec.length - 1; i++) {
      for (const lado of [1, -1]) {
        const off = lado > 0 ? 0 : -e;
        const pa = sec[i], pb = sec[i + 1], na = nrm[i], nb = nrm[i + 1];
        const A = (X, p, n) => V(X, p[1] + n[1] * off, p[0] + n[0] * off);
        const NA = V(0, na[1] * lado, na[0] * lado), NB = V(0, nb[1] * lado, nb[0] * lado);
        const a0 = A(Xf, pa, na), b0 = A(Xf, pb, nb), b1 = A(Xl(pb[0]), pb, nb), a1 = A(Xl(pa[0]), pa, na);
        const cor = lado > 0 ? COR.capela : 0x0c0c0d;
        // ordem conforme o lado (de fora ou de dentro)
        const face = b0.clone().sub(a0).cross(b1.clone().sub(a0)).dot(NA) >= 0;
        const tri = face ? [[a0, NA], [b0, NB], [b1, NB], [a0, NA], [b1, NB], [a1, NA]] : [[a0, NA], [b1, NB], [b0, NB], [a0, NA], [a1, NA], [b1, NB]];
        for (const [p, n] of tri) M.vert(p, n, cor, null, lado > 0 ? -1 : 0.22);
      }
      // aba
      const pa = sec[i], pb = sec[i + 1], na = nrm[i], nb = nrm[i + 1];
      const o = (p, n, k) => V(Xl(p[0]), p[1] - n[1] * k, p[0] - n[0] * k);
      M.quad(o(pa, na, 0), o(pb, nb, 0), o(pb, nb, e), o(pa, na, e), COR.capela, V(-1, 0, 0));
    }
  }

  // ---------- painel de instrumentos, interruptores e saídas de ar ----------
  const vPainel = V(OLHO[0] - PAINEL.c[0], OLHO[1] - PAINEL.c[1], 0).normalize();   // normal: olha para o piloto
  const cimaPainel = V(-vPainel.y, vPainel.x, 0).multiplyScalar(-1);
  if (cimaPainel.y < 0) cimaPainel.negate();
  const dirZ = V(0, 0, 1);
  const cPainel = V(...PAINEL.c);
  T.placa(cPainel, dirZ, cimaPainel, PAINEL.w, PAINEL.h, uvDe(REG.painel), 0.95);
  // interruptores no console, um pouco à frente da face
  const nCons = V(-0.99, 0.14, 0).normalize();
  const cimaCons = V(nCons.y, -nCons.x, 0); if (cimaCons.y < 0) cimaCons.negate();
  T.placa(V(-1.131, 0.73, 0).addScaledVector(nCons, 0.004), dirZ, cimaCons, 0.24, 0.165, uvDe(REG.interruptores), 0.75);
  M.caixa(0.012, 0.172, 0.248, new THREE.Matrix4().compose(V(-1.128, 0.73, 0), new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), nCons.clone().negate()), UM), COR.cinza, 0.002);
  // alavancas dos interruptores (de pé, viradas para cima)
  for (let li = 0; li < 2; li++) for (let k = 0; k < 5; k++) {
    const zz = -0.12 + (30 + k * 49) / 256 * 0.24, yy = 0.73 + 0.0825 - (42 + li * 56) / 176 * 0.165;
    const base = V(-1.131, yy, zz).addScaledVector(nCons, 0.006);
    const ponta = base.clone().addScaledVector(nCons, 0.016).addScaledVector(cimaCons, 0.008);
    M.barra(base.toArray(), ponta.toArray(), 0.0022, 0xc4c7cc, 6, 0.0016);
  }
  // saídas de ar: duas no console, uma em cada ponta do painel
  const cimaVent = V(0.10, 0.995, 0);
  for (const z of [-0.066, 0.066]) T.placa(V(-1.114, 0.862, z), dirZ, cimaVent, 0.105, 0.048, uvDe(REG.grade), 0.6);
  for (const z of [-0.655, 0.655]) T.placa(V(-1.095, 0.865, z), dirZ, cimaVent, 0.085, 0.056, uvDe(REG.gradeLateral), 0.55);
  // puxador do extintor e adesivo
  M.caixa(0.03, 0.012, 0.05, new THREE.Matrix4().makeTranslation(-1.185, 0.585, 0.085), COR.vermelho, 0.003);
  M.barra([-1.17, 0.585, 0.085], [-1.15, 0.585, 0.085], 0.004, COR.vermelho, 6);
  T.placa(V(-1.162, 0.625, 0.085), dirZ, V(0.25, 0.97, 0).normalize(), 0.032, 0.032, uvDe(REG.etiquetaE), 0.7);

  // ---------- coluna e luz de troca ----------
  const eixo = V(-Math.cos(COLUNA), Math.sin(COLUNA), 0);       // do painel para o piloto
  const cimaVol = V(Math.sin(COLUNA), Math.cos(COLUNA), 0);     // "para cima" no plano do volante
  const cubo = V(...CUBO);
  const qColuna = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirZ, cimaVol, eixo));
  {
    const c = cubo.clone().addScaledVector(eixo, -0.17);
    const m = new THREE.Matrix4().compose(c, qColuna, UM);
    M.caixa(0.085, 0.075, 0.22, m, COR.preto, 0.012);
  }
  // luz de troca sobre a aba da capelinha
  const cLuz = V(-1.085, 1.04, 0.36);
  M.barra([-1.075, 1.026, 0.36], cLuz.toArray(), 0.015, COR.preto, 10);

  // ---------- câmbio e freio de mão ----------
  M.barra([-1.28, 0.485, 0.012], [-1.28, 0.55, 0.012], 0.055, 0x121214, 10, 0.022);   // coifa
  M.barra([-1.28, 0.54, 0.012], [-1.335, 0.85, 0.026], 0.0075, 0x8e9298, 6);           // haste
  M.geo(new THREE.SphereGeometry(0.021, 12, 8).scale(1, 1.2, 1), new THREE.Matrix4().makeTranslation(-1.338, 0.866, 0.027), 0x6d7177);
  M.caixa(0.10, 0.03, 0.05, new THREE.Matrix4().makeTranslation(-1.56, 0.50, 0.10), COR.aco, 0.006);     // base do freio de mão
  M.barra([-1.60, 0.52, 0.10], [-1.50, 0.52, 0.10], 0.016, 0xb89a4a, 10);             // cilindro hidráulico
  M.barra([-1.56, 0.50, 0.10], [-1.468, 0.86, 0.142], 0.0105, 0x1a1b1d, 8);           // alavanca
  M.barra([-1.472, 0.845, 0.140], [-1.452, 0.95, 0.150], 0.0165, 0x101011, 10);       // empunhadura

  // ---------- assoalho, parede corta-fogo, portas, colunas, teto ----------
  M.quad(V(-0.70, 0.22, -0.78), V(-2.2, 0.22, -0.78), V(-2.2, 0.22, 0.78), V(-0.70, 0.22, 0.78), COR.azul, V(0, 1, 0));
  M.quad(V(-0.71, 0.22, -0.78), V(-0.71, 0.62, -0.78), V(-0.71, 0.62, 0.78), V(-0.71, 0.22, 0.78), COR.azul, V(-1, 0, 0));
  for (const s of [1, -1]) {
    const z = s * 0.785, dentro = V(0, 0, -s);
    // painel lateral sob o painel e forro da porta
    M.quad(V(-0.70, 0.22, z), V(-1.0, 0.22, z), V(-1.0, 0.93, z), V(-0.70, 0.90, z), COR.azul, dentro);
    T.placa(V(-1.50, 0.62, z - s * 0.002), V(s > 0 ? -1 : 1, 0, 0), V(0, 1, 0), 1.0, 0.62, uvDe(REG.porta), 0.55);
    // borda da janela (borracha) e soleira
    M.caixa(1.25, 0.022, 0.07, new THREE.Matrix4().makeTranslation(-1.40, 0.935, s * 0.79), COR.borracha, 0.006);
    // coluna A por dentro (chapa pintada) com a faixa preta do vidro
    const b0 = V(-0.628, 0.903, s * 0.790), t0 = V(-1.296, 1.330, s * 0.632);
    const b1 = V(-0.745, 0.930, s * 0.828), t1 = V(-1.40, 1.335, s * 0.665);
    M.quad(b0, t0, t1, b1, COR.azul, V(-0.3, -0.2, -s));
    const f0 = V(-0.630, 0.905, s * 0.765), f1 = V(-1.298, 1.332, s * 0.609);
    M.quad(b0, t0, f1, f0, 0x050506, V(-0.538, -0.843, 0), 0.6);
    // gaiola: perna da coluna A, trilho do teto e barras da porta
    M.tubo([[-0.76, 0.23, s * 0.735], [-0.775, 0.80, s * 0.742], [-0.80, 0.93, s * 0.742], [-0.86, 0.995, s * 0.728],
      [-1.15, 1.178, s * 0.668], [-1.33, 1.290, s * 0.620], [-1.42, 1.300, s * 0.600], [-1.62, 1.302, s * 0.592], [-1.98, 1.302, s * 0.585]], 0.0225, COR.azul, 44);
    M.barra([-0.87, 0.80, s * 0.716], [-1.97, 0.42, s * 0.70], 0.0225, COR.azul);
    M.barra([-0.86, 0.44, s * 0.712], [-1.97, 0.84, s * 0.70], 0.0225, COR.azul);
    M.barra([-1.98, 0.23, s * 0.70], [-1.98, 1.302, s * 0.585], 0.0225, COR.azul);
  }
  // borda do teto, barra do para-brisa e teto
  M.caixa(0.19, 0.045, 1.30, new THREE.Matrix4().makeTranslation(-1.39, 1.34, 0), COR.azul, 0.01);
  M.barra([-1.40, 1.296, -0.60], [-1.40, 1.296, 0.60], 0.0225, COR.azul);
  M.barra([-1.98, 1.302, -0.585], [-1.98, 1.302, 0.585], 0.0225, COR.azul);
  M.quad(V(-1.48, 1.352, -0.70), V(-1.48, 1.352, 0.70), V(-2.2, 1.352, 0.70), V(-2.2, 1.352, -0.70), COR.azul, V(0, -1, 0));

  // ---------- retrovisor largo, faixa do para-brisa, palhetas ----------
  {
    const c = V(-1.262, 1.262, 0.0);
    const n = V(OLHO[0], OLHO[1], OLHO[2]).sub(c).normalize();
    // o espelho mira o meio do caminho entre o olho e o vidro de trás
    const atras = V(-3.0, 1.2, 0).sub(c).normalize();
    const nm = n.clone().add(atras).normalize();
    const xm = V(0, 1, 0).cross(nm).normalize().negate(), ym = nm.clone().cross(xm).normalize().negate();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xm.clone().negate(), ym, nm));
    M.caixa(0.265, 0.066, 0.026, new THREE.Matrix4().compose(c.clone().addScaledVector(nm, -0.016), q, UM), COR.preto, 0.011);
    T.placa(c.clone(), xm.clone().negate(), ym, 0.247, 0.054, uvDe(REG.espelho), 0.85);
    M.barra([c.x - 0.03, c.y + 0.028, 0], [-1.31, 1.318, 0], 0.007, COR.preto, 6);
  }
  {
    // faixa: segue o vidro de 1,24 a 1,34 de altura (o alto some atrás da borda do teto)
    const P0 = (t) => [-0.62 - 0.76 * t - 0.004, 0.90 + 0.485 * t - 0.004];
    const ta = 0.81, tb = 0.905, la = 0.79 - 0.165 * ta, lb = 0.79 - 0.165 * tb;
    const [xa, ya] = P0(ta), [xb, yb] = P0(tb);
    const [u0, v0, u1, v1] = uvDe(REG.faixa);
    const nF = V(-0.538, -0.843, 0);
    const vs = [[V(xa, ya, -la), [u0, v0]], [V(xa, ya, la), [u1, v0]], [V(xb, yb, lb), [u1, v1]], [V(xb, yb, -lb), [u0, v1]]];
    // de dentro, a esquerda de quem olha é Z negativo
    const ordem = V().subVectors(vs[1][0], vs[0][0]).cross(V().subVectors(vs[2][0], vs[0][0])).dot(nF) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of ordem) T.vert(vs[k][0], nF, 0xffffff, vs[k][1], 0.9);
  }
  // palhetas paradas na base do para-brisa, por fora
  const vidro = (t, z) => [-0.62 - 0.76 * t + 0.0043, 0.90 + 0.485 * t + 0.0067, z];
  M.barra(vidro(0.022, 0.56), vidro(0.045, -0.06), 0.006, 0x0b0b0c, 6);
  M.barra(vidro(0.018, -0.05), vidro(0.040, -0.62), 0.006, 0x0b0b0c, 6);

  // ---------- Coralba e luz de mapa no lado do navegador ----------
  const cCor = V(-0.985, 0.995, -0.40);
  const yCor = V(0.16, 1, 0).normalize(), nCor = V(0, 0, 1).cross(yCor);
  const qCor = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), yCor, nCor));
  M.caixa(0.17, 0.066, 0.055, new THREE.Matrix4().compose(cCor, qCor, UM), 0x141416, 0.006);
  M.caixa(0.03, 0.03, 0.06, new THREE.Matrix4().makeTranslation(-0.975, 0.958, -0.40), COR.aco, 0.004);
  M.tubo([[-0.94, 0.955, -0.62], [-0.97, 1.02, -0.62], [-1.02, 1.06, -0.58], [-1.06, 1.065, -0.54]], 0.006, 0x18191b, 10, 6);
  M.barra([-1.05, 1.065, -0.545], [-1.09, 1.055, -0.525], 0.014, 0x18191b, 10);
  const coralba = telaCoralba();
  const matCoralba = new THREE.MeshBasicMaterial({ map: coralba.textura, color: 0xb0b0b0 });
  const gCor = new Montador(true);
  gCor.placa(cCor.clone().addScaledVector(nCor, 0.0285), V(0, 0, 1), yCor, 0.155, 0.058, [0, 0, 1, 1], 1);

  // ---------- malhas ----------
  const matCabine = new THREE.MeshBasicMaterial({ vertexColors: true });
  const matTex = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas });
  const exposicao = 1.0;
  const corpo = new THREE.Mesh(M.geometria(lf, -h, exposicao), matCabine);
  const placas = new THREE.Mesh(T.geometria(lf, -h, exposicao), matTex);
  const telaCor = new THREE.Mesh(gCor.geometria(lf, -h, 1), matCoralba);
  grupo.add(corpo, placas, telaCor);

  // ---------- volante (gira com a direção, luz da cena) ----------
  const W = new Montador();
  const Rv = 0.175, prato = 0.065;
  W.geo(new THREE.TorusGeometry(Rv, 0.0165, 8, 44), new THREE.Matrix4().makeTranslation(0, 0, prato), COR.camurca, 1);
  {
    const marca = new THREE.TorusGeometry(Rv, 0.0172, 8, 4, 0.16);
    marca.rotateZ(Math.PI / 2 - 0.08);
    W.geo(marca, new THREE.Matrix4().makeTranslation(0, 0, prato), COR.amarelo, 1);
  }
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const r0 = 0.034, r1 = Rv - 0.012, comp = Math.hypot(r1 - r0, prato), incl = Math.atan2(prato, r1 - r0);
    const meio = V(Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, prato / 2);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -incl, 0)));
    W.caixa(comp, a === -Math.PI / 2 ? 0.032 : 0.042, 0.006, new THREE.Matrix4().compose(meio, q, UM), COR.raio, 0.002);
  }
  W.geo(new THREE.CylinderGeometry(0.044, 0.046, 0.034, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0.0), 0x141416, 1);
  W.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, -0.045), COR.aco, 1);
  const gVol = W.geometria(0, 0, 1, false);
  const matVol = new THREE.MeshLambertMaterial({ vertexColors: true });
  const giro = new THREE.Group();
  giro.add(new THREE.Mesh(gVol, matVol));
  {
    const b = new THREE.CircleGeometry(0.040, 24);
    const [u0, v0, u1, v1] = uvDe(REG.buzina);
    const uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    b.translate(0, 0, 0.0175);
    giro.add(new THREE.Mesh(b, new THREE.MeshLambertMaterial({ map: atlas })));
  }
  const volante = new THREE.Group();
  volante.position.set(lf + cubo.x, cubo.y - h, cubo.z);
  volante.quaternion.copy(qColuna);
  volante.add(giro);
  grupo.add(volante);

  // ---------- ponteiros e luz de troca ----------
  const quadroPainel = new THREE.Group();
  quadroPainel.position.set(lf + cPainel.x, cPainel.y - h, cPainel.z);
  quadroPainel.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirZ, cimaPainel, vPainel));
  grupo.add(quadroPainel);
  const ponteiro = (comp, larg, cor) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-larg, -comp * 0.18, 0, larg, -comp * 0.18, 0, larg * 0.35, comp, 0,
      -larg, -comp * 0.18, 0, larg * 0.35, comp, 0, -larg * 0.35, comp, 0], 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cor }));
  };
  const pGiro = ponteiro(TACO.r * 0.86, 0.0016, 0xff4d12);
  pGiro.position.set(TACO.dz, TACO.dy, 0.002);
  const pTurbo = ponteiro(TURBO.r * 0.78, 0.0011, 0xff6a1a);
  pTurbo.position.set(TURBO.dz, TURBO.dy, 0.002);
  quadroPainel.add(pGiro, pTurbo);
  const matLuz = new THREE.MeshBasicMaterial({ color: 0x2a0606 });
  const lente = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), matLuz);
  lente.position.set(lf + cLuz.x - 0.008, cLuz.y - h + 0.003, cLuz.z);
  lente.quaternion.setFromUnitVectors(V(0, 0, 1), eixo.clone().add(V(0, 0.15, 0)).normalize());
  grupo.add(lente);

  let trip = 0, tempoTela = 0, piscar = 0;
  const angTaco = (rpm) => (-135 + 270 * Math.min(8400, Math.max(0, rpm)) / 8000) * Math.PI / 180;
  return {
    grupo,
    olho: [lf + OLHO[0], OLHO[1] - h, OLHO[2]],
    relacao,
    zerarTrip() { trip = 0; },
    atualizar(carro, dt) {
      // volante: ângulo das rodas vezes a relação (positivo = para a direita = horário para o piloto)
      giro.rotation.z = -(carro.dir || 0) * relacao;
      pGiro.rotation.z = -angTaco(carro.rpm);
      const bar = -0.6 + 2.0 * (carro.motor ? carro.motor.boost : 0) * Math.min(1, (carro.entrada?.acelerador ?? 1) + 0.3);
      pTurbo.rotation.z = -(-120 + 240 * (bar + 1) / 3) * Math.PI / 180;
      piscar += dt;
      const rpm = carro.rpm;
      const acesa = rpm > 7000 && (rpm < 7400 || Math.floor(piscar * 12) % 2 === 0);
      matLuz.color.setHex(acesa ? 0xff2a10 : 0x2a0606);
      trip += Math.abs(carro.velFrente || 0) * dt;
      tempoTela += dt;
      if (tempoTela > 0.2) { tempoTela = 0; coralba.desenhar(trip / 1000, Math.abs(carro.velFrente || 0) * 3.6); }
    },
  };
}
