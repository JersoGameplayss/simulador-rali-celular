// Cabine do Impreza S3 de Grupo A (1993) vista do banco do piloto, com o volante
// à direita como nos carros da Prodrive. O que foi seguido:
// - painel de fábrica do GC8 mantido (regra do Grupo A): capelinha dos
//   instrumentos sobre o piloto, console central com as saídas de ar, porta-luvas
//   do lado do navegador e saídas redondas nas pontas;
// - conta-giros Stack de 0 a 8.000 rpm com luz de troca, mostradores VDO de água,
//   óleo e turbo com aros cromados;
// - painel de alumínio com interruptores de alavanca no console;
// - câmbio em H de alavanca alta com coifa de couro, freio de mão hidráulico
//   vertical ao lado do banco;
// - gaiola de tubos de 45 mm na cor da carroceria, acompanhando as colunas e o
//   teto, com barras em X nas portas e reforços nas juntas;
// - forros de porta de chapa de alumínio rebitada, puxador de cinta;
// - volante de três raios, prato fundo, aro de camurça e marca no alto;
// - Coralba e dois cronômetros do navegador sobre o painel, com luz de mapa;
// - para-brisa com a borda de cerâmica preta pontilhada, faixa escura no alto e
//   o reflexo do painel no vidro.
// Medidas da ficha do carro (4,34 x 1,69 x 1,405 m, entre-eixos 2,52 m).
//
// Coordenadas de perfil: X a partir do eixo dianteiro (frente +), Y do chão,
// Z para a direita (piloto em Z = +0,36). Tudo é montado assim e deslocado para
// o referencial do corpo (origem no CG) no fim.
//
// A luz é assada nos vértices uma vez, na largada: cada vértice soma o céu que
// enxerga pelas janelas (raios contra um casco simplificado da cabine com o
// painel, o console e os bancos como caixas) e, como o olho do piloto quase não
// sai do lugar, também o brilho do céu refletido na direção do olho (Fresnel),
// mais nítido na pintura da gaiola e no vidro dos mostradores, espalhado no
// plástico fosco. Fica escura como uma cabine de verdade e custa quase nada no
// celular: o desenho é só cor de vértice e duas texturas.

import * as THREE from 'three';

export const OLHO = [-1.75, 1.13, 0.36];           // olhos do piloto
const CUBO = [-1.38, 0.775, 0.36];                  // centro do cubo do volante
const COLUNA = 22 * Math.PI / 180;                 // inclinação da coluna sobre a horizontal
const PAINEL = { c: [-1.035, 0.930, 0.36], w: 0.36, h: 0.1125 };
const TACO = { dz: 0, dy: 0, r: 0.0475 };          // conta-giros no centro do painel
const TURBO = { dz: 0.095, dy: 0.0025, r: 0.026 };  // mostrador do turbo (à direita do conta-giros)

const COR = {
  painel: 0x3a3c40, capela: 0x2e3033, azul: 0x1b4bb5, borracha: 0x0d0d0e, preto: 0x0c0c0d,
  aluminio: 0xb4b8be, aco: 0x7a7e84, cromo: 0xd8dbe0, vermelho: 0xb5141c, amarelo: 0xe8b415,
  cinza: 0x45474b, camurca: 0x1e1e20, raio: 0x26272a, couro: 0x18181a, dourado: 0xb89a4a,
};

// Tipos de superfície para a luz assada:
// [brilho especular, abertura do brilho (rad), F0, metal, luz mínima]
const TIPO = { fosco: 0, plastico: 1, pintura: 2, metal: 3, borracha: 4, camurca: 5, instrumento: 6, vidro: 7 };
const PROP = [
  [0.25, 0.55, 0.04, 0, 0],
  [0.45, 0.42, 0.04, 0, 0],
  [1.00, 0.10, 0.04, 0, 0],
  [0.90, 0.28, 0.60, 1, 0],
  [0.20, 0.60, 0.04, 0, 0],
  [0.06, 0.90, 0.04, 0, 0],
  [0.60, 0.06, 0.04, 0, 0.48],
  [1.00, 0.03, 0.04, 0, 0],
];

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UM = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- luz assada ----------
// céu visto por uma direção (unidade linear; o horizonte claro, o alto mais azul e escuro, o chão lá fora)
const ceu = (dy) => (dy >= 0 ? 1.0 - 0.32 * Math.pow(dy, 0.8) : 0.24 + 0.08 * (1 + dy));
// caixas que tapam a luz: [x0, x1, y0, y1, z0, z1, radiância]
const BLOQ = [
  [-1.080, -0.64, 0.58, 0.915, -0.76, 0.76, 0.05],     // painel
  [-1.095, -0.89, 0.885, 1.025, 0.165, 0.555, 0.05],   // capelinha
  [-1.120, -0.86, 0.47, 0.895, -0.135, 0.135, 0.05],   // console
  [-2.05, -1.15, 0.22, 0.475, -0.115, 0.115, 0.06],    // túnel
  [-2.10, -1.92, 0.36, 1.27, 0.12, 0.60, 0.05],        // encosto do piloto
  [-2.10, -1.92, 0.36, 1.27, -0.60, -0.12, 0.05],      // encosto do navegador
  [-1.92, -1.42, 0.24, 0.47, 0.12, 0.60, 0.05],        // assentos
  [-1.92, -1.42, 0.24, 0.47, -0.60, -0.12, 0.05],
  [-1.98, -1.62, 0.48, 1.02, 0.17, 0.55, 0.04],        // tronco do piloto
  [-1.98, -1.62, 0.48, 1.02, -0.55, -0.17, 0.04],      // tronco do navegador
  [-1.62, -0.92, 0.36, 0.60, 0.20, 0.52, 0.04],        // pernas do piloto
];

function raioCaixa(ox, oy, oz, dx, dy, dz, b) {
  let t0 = 0, t1 = Infinity;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let k = 0; k < 3; k++) {
    const lo = b[2 * k], hi = b[2 * k + 1];
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo || o[k] > hi) return Infinity; continue; }
    let ta = (lo - o[k]) / d[k], tb = (hi - o[k]) / d[k];
    if (ta > tb) { const x = ta; ta = tb; tb = x; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return Infinity;
  }
  return t0 > 1e-4 ? t0 : Infinity; // quem começa dentro de uma caixa não é tapado por ela
}

// radiância vista de (o) na direção (d): sai por uma janela (céu) ou bate em algo da cabine
function radiancia(ox, oy, oz, dx, dy, dz) {
  let tm = Infinity, L = 0.06;
  // para-brisa: 0,538 (x + 0,62) + 0,843 (y - 0,90) = 0
  const dn = 0.538 * dx + 0.843 * dy;
  if (dn > 1e-6) {
    const t = -(0.538 * (ox + 0.62) + 0.843 * (oy - 0.90)) / dn;
    if (t > 1e-4 && t < tm) {
      const y = oy + dy * t, z = oz + dz * t, u = (y - 0.90) / 0.485;
      tm = t; L = u > 0.025 && u < 0.86 && Math.abs(z) < 0.79 - 0.165 * u - 0.055 ? 0.9 * ceu(dy) : 0.05;
    }
  }
  // janelas laterais (vidro inclinado para dentro): s z + 0,36 y = 1,1366
  for (let s = -1; s <= 1; s += 2) {
    const dd = s * dz + 0.36 * dy;
    if (dd > 1e-6) {
      const t = (1.1366 - (s * oz + 0.36 * oy)) / dd;
      if (t > 1e-4 && t < tm) {
        const x = ox + dx * t, y = oy + dy * t, xa = -0.74 - 1.56 * (y - 0.935);
        tm = t; L = y > 0.945 && y < 1.30 && ((x < xa && x > -1.74) || (x < -1.87 && x > -2.30)) ? 0.88 * ceu(dy) : 0.06;
      }
    }
  }
  // vidro de trás: -0,491 (x + 2,45) + 0,871 (y - 1,35) = 0
  const dr = -0.491 * dx + 0.871 * dy;
  if (dr > 1e-6) {
    const t = -(-0.491 * (ox + 2.45) + 0.871 * (oy - 1.35)) / dr;
    if (t > 1e-4 && t < tm) {
      const x = ox + dx * t, z = oz + dz * t, u = (x + 2.45) / -0.55;
      tm = t; L = u > 0.06 && u < 0.9 && Math.abs(z) < 0.58 ? 0.8 * ceu(dy) : 0.06;
    }
  }
  let t;
  if (dy > 1e-6 && (t = (1.35 - oy) / dy) > 1e-4 && t < tm) { tm = t; L = 0.08; }    // teto
  if (dy < -1e-6 && (t = (0.22 - oy) / dy) > 1e-4 && t < tm) { tm = t; L = 0.045; } // assoalho
  if (dx > 1e-6 && (t = (-0.62 - ox) / dx) > 1e-4 && t < tm) { tm = t; L = 0.05; }  // parede corta-fogo
  if (dx < -1e-6 && (t = (-2.95 - ox) / dx) > 1e-4 && t < tm) { tm = t; L = 0.05; } // banco de trás
  for (const b of BLOQ) {
    const tb = raioCaixa(ox, oy, oz, dx, dy, dz, b);
    if (tb < tm) { tm = tb; L = b[6]; }
  }
  return L;
}

// direções do hemisfério com peso de cosseno (espiral de Fibonacci)
const DIRS = (() => {
  const N = 28, l = [];
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, a = i * 2.399963, r = Math.sqrt(u);
    l.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]);
  }
  return l;
})();
const CONE = [[0, 0], [1, 0], [-0.5, 0.87], [-0.5, -0.87], [0.5, 0.87], [0.5, -0.87], [-1, 0]];

// devolve [difusa, especular, metal] para um ponto, normal e tipo
function luzPonto(px, py, pz, nx, ny, nz, tipo) {
  const [ks, rug, F0, metal, Emin] = PROP[tipo];
  const ox = px + nx * 0.004, oy = py + ny * 0.004, oz = pz + nz * 0.004;
  // base ortonormal em torno da normal
  let tx, ty, tz;
  if (Math.abs(ny) < 0.9) { tx = nz; ty = 0; tz = -nx; } else { tx = 0; ty = -nz; tz = ny; }
  let l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
  const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
  let E = 0;
  for (const [a, b, c] of DIRS) E += radiancia(ox, oy, oz, tx * a + bx * b + nx * c, ty * a + by * b + ny * c, tz * a + bz * b + nz * c);
  E /= DIRS.length;
  // brilho refletido para o olho
  let vx = OLHO[0] - px, vy = OLHO[1] - py, vz = OLHO[2] - pz;
  l = Math.hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l;
  const cv = nx * vx + ny * vy + nz * vz;
  let S = 0;
  if (cv > 0 && ks > 0.01) {
    const rx = 2 * cv * nx - vx, ry = 2 * cv * ny - vy, rz = 2 * cv * nz - vz;
    let ux, uy, uz;
    if (Math.abs(ry) < 0.9) { ux = rz; uy = 0; uz = -rx; } else { ux = 0; uy = -rz; uz = ry; }
    l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    const wx = ry * uz - rz * uy, wy = rz * ux - rx * uz, wz = rx * uy - ry * ux;
    const n = rug < 0.15 ? 1 : CONE.length;
    let soma = 0;
    for (let k = 0; k < n; k++) {
      const [a, b] = CONE[k];
      let dx = rx + (ux * a + wx * b) * rug, dy = ry + (uy * a + wy * b) * rug, dz = rz + (uz * a + wz * b) * rug;
      l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      soma += dx * nx + dy * ny + dz * nz > 0 ? radiancia(ox, oy, oz, dx, dy, dz) : 0.04;
    }
    S = ks * (F0 + (1 - F0) * Math.pow(1 - cv, 5)) * soma / n;
  }
  return [Math.max(E, Emin), S, metal];
}

// Junta triângulos com normal, cor de base, tipo de superfície e (opcional) UV
class Montador {
  constructor(comUV = false) { this.p = []; this.n = []; this.c = []; this.t = []; this.l = []; this.uv = comUV ? [] : null; }
  vert(p, n, cor, tipo = TIPO.plastico, uv = null, luz = -1) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z);
    _c.set(cor); this.c.push(_c.r, _c.g, _c.b); this.t.push(tipo); this.l.push(luz);
    if (this.uv) this.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
  }
  // triângulo plano, virado para o lado da normal "fora" se ela for dada
  tri(a, b, c, cor, tipo, fora = null, luz = -1) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-16) return;
    n.normalize();
    if (fora && n.dot(fora) < 0) { const t = b; b = c; c = t; n.negate(); }
    this.vert(a, n, cor, tipo, null, luz); this.vert(b, n, cor, tipo, null, luz); this.vert(c, n, cor, tipo, null, luz);
  }
  quad(a, b, c, d, cor, tipo, fora = null, luz = -1) { this.tri(a, b, c, cor, tipo, fora, luz); this.tri(a, c, d, cor, tipo, fora, luz); }
  // geometria pronta do three, transformada (normais dela)
  geo(g, m, cor, tipo = TIPO.plastico, luz = -1) {
    const gg = g.index ? g.toNonIndexed() : g;
    if (m) gg.applyMatrix4(m);
    const P = gg.attributes.position, N = gg.attributes.normal, U = gg.attributes.uv;
    _c.set(cor);
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(_c.r, _c.g, _c.b); this.t.push(tipo); this.l.push(luz);
      if (this.uv) this.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
  }
  // grade de pontos pts[linha][coluna] ligada em quadriláteros; normais médias onde
  // a dobra é menor que "quina" graus. A face aponta para (pts[l][c+1]-pts[l][c]) x (pts[l+1][c]-pts[l][c]).
  superficie(pts, cor, tipo, { fechar = false, quina = 40, inverter = false } = {}) {
    const nl = pts.length, nc = pts[0].length, ncq = fechar ? nc : nc - 1;
    const fn = [];
    for (let i = 0; i < nl - 1; i++) {
      fn.push([]);
      for (let j = 0; j < ncq; j++) {
        const a = pts[i][j], b = pts[i][(j + 1) % nc], d = pts[i + 1][j], c = pts[i + 1][(j + 1) % nc];
        const n = b.clone().sub(a).cross(d.clone().sub(a)).add(c.clone().sub(d).cross(c.clone().sub(b)));
        if (inverter) n.negate();
        fn[i].push(n.lengthSq() > 1e-18 ? n.normalize() : null);
      }
    }
    const lim = Math.cos(quina * Math.PI / 180);
    const normal = (i, j, f) => { // normal do vértice (i, j) para a face f
      const s = V(0, 0, 0);
      for (let a = i - 1; a <= i; a++) for (let b = j - 1; b <= j; b++) {
        if (a < 0 || a >= nl - 1) continue;
        const bb = fechar ? (b + ncq) % ncq : b;
        if (bb < 0 || bb >= ncq) continue;
        const g = fn[a][bb];
        if (g && g.dot(f) >= lim) s.add(g);
      }
      return s.lengthSq() > 0 ? s.normalize() : f.clone();
    };
    for (let i = 0; i < nl - 1; i++) {
      for (let j = 0; j < ncq; j++) {
        const f = fn[i][j];
        if (!f) continue;
        const j1 = (j + 1) % nc;
        const A = [pts[i][j], normal(i, j, f)], B = [pts[i][j1], normal(i, j + 1, f)];
        const C = [pts[i + 1][j1], normal(i + 1, j + 1, f)], D = [pts[i + 1][j], normal(i + 1, j, f)];
        const ordem = inverter ? [A, D, C, A, C, B] : [A, B, C, A, C, D];
        for (const [p, n] of ordem) this.vert(p, n, cor, tipo);
      }
    }
  }
  // tubo por uma curva suave que passa pelos pontos
  tubo(pontos, r, cor, tipo = TIPO.pintura, seg = 24, radial = 8) {
    const curva = new THREE.CatmullRomCurve3(pontos.map((p) => V(...p)), false, 'centripetal');
    this.geo(new THREE.TubeGeometry(curva, seg, r, radial, false), null, cor, tipo);
  }
  // cilindro de a até b
  barra(a, b, r, cor, tipo = TIPO.pintura, radial = 8, r2 = r) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r2, r, d.length(), radial, 1, false);
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), UM);
    this.geo(g, m, cor, tipo);
  }
  // caixa com cantos chanfrados (a luz pega nas quinas)
  caixa(w, h, d, m, cor, tipo = TIPO.plastico, chanfro = 0.004) {
    const b = Math.min(chanfro, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + b, -h / 2 + b); s.lineTo(w / 2 - b, -h / 2 + b); s.lineTo(w / 2 - b, h / 2 - b); s.lineTo(-w / 2 + b, h / 2 - b); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 });
    g.translate(0, 0, -(d - 2 * b) / 2);
    this.geo(g, m, cor, tipo);
  }
  // retângulo com textura: centro, eixos (direita e cima de quem olha), tamanho, região do atlas;
  // nx x ny pedaços para a luz assada variar pela placa
  placa(c, ex, ey, w, h, reg, tipo = TIPO.plastico, cor = 0xffffff, nx = 1, ny = 1, luz = -1) {
    const n = ex.clone().cross(ey).normalize();
    const [u0, v0, u1, v1] = reg;
    const P = (i, j) => [c.clone().addScaledVector(ex, (i / nx - 0.5) * w).addScaledVector(ey, (j / ny - 0.5) * h),
      [u0 + (u1 - u0) * i / nx, v0 + (v1 - v0) * j / ny]];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = P(i, j), b = P(i + 1, j), cc = P(i + 1, j + 1), d = P(i, j + 1);
      for (const [p, uv] of [a, b, cc, a, cc, d]) this.vert(p, n, cor, tipo, uv, luz);
    }
  }
  // assa a luz e devolve a geometria (deslocada para o referencial do corpo).
  // grao: UV automática (projeção pela maior componente da normal) para a textura de grão
  geometria(dx, dy, exposicao = 1, { grao = false, transformar = null } = {}) {
    const cor = new Float32Array(this.c.length);
    const cache = new Map();
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < this.t.length; i++) {
      let E, S = 0, metal = 0;
      if (this.l[i] >= 0) E = this.l[i];
      else {
        p.fromArray(this.p, i * 3); n.fromArray(this.n, i * 3);
        if (transformar) { p.applyMatrix4(transformar.m); n.applyMatrix3(transformar.n).normalize(); }
        const chave = `${(p.x * 500) | 0},${(p.y * 500) | 0},${(p.z * 500) | 0},${(n.x * 20) | 0},${(n.y * 20) | 0},${(n.z * 20) | 0},${this.t[i]}`;
        let r = cache.get(chave);
        if (!r) { r = luzPonto(p.x, p.y, p.z, n.x, n.y, n.z, this.t[i]); cache.set(chave, r); }
        [E, S, metal] = r;
      }
      for (let k = 0; k < 3; k++) {
        const a = this.c[i * 3 + k];
        cor[i * 3 + k] = Math.min(1, (a * E * (metal ? 0.35 : 1) + S * (metal ? 0.25 + a : 1)) * exposicao);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    else if (grao) {
      const uv = new Float32Array(this.t.length * 2), E = 7;
      for (let i = 0; i < this.t.length; i++) {
        const ax = Math.abs(this.n[i * 3]), ay = Math.abs(this.n[i * 3 + 1]), az = Math.abs(this.n[i * 3 + 2]);
        const x = this.p[i * 3], y = this.p[i * 3 + 1], z = this.p[i * 3 + 2];
        if (ax >= ay && ax >= az) { uv[i * 2] = z * E; uv[i * 2 + 1] = y * E; }
        else if (ay >= az) { uv[i * 2] = z * E; uv[i * 2 + 1] = x * E; }
        else { uv[i * 2] = x * E; uv[i * 2 + 1] = y * E; }
      }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    }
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
  porta: [288, 304, 128, 128], cron: [416, 304, 96, 96], saidaRedonda: [512, 304, 96, 96], porta2: [608, 304, 128, 128],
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
  aro.addColorStop(0, '#4a4b4e'); aro.addColorStop(0.5, '#111'); aro.addColorStop(1, '#2a2b2e');
  g.strokeStyle = aro; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R - 2, 0, 7); g.stroke();
  const fundo = g.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
  fundo.addColorStop(0, '#f6f4ee'); fundo.addColorStop(1, '#d4d1c6');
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
  aro.addColorStop(0, '#d9dce0'); aro.addColorStop(0.5, '#55585c'); aro.addColorStop(1, '#b5b8bc');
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

function riscos(g, x, y, w, h, base, n, alfa, rng, vertical = false) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < n; i++) {
    const c = rng() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${c},${c},${c},${alfa * rng()})`;
    if (vertical) g.fillRect(x + rng() * w, y + rng() * h * 0.3, 1, h * (0.4 + rng() * 0.7));
    else g.fillRect(x + rng() * w * 0.3, y + rng() * h, w * (0.4 + rng() * 0.7), 1);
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
    riscos(g, x, y, w, h, '#18191b', 900, 0.05, rng);
    contaGiros(g, x + 256, y + 80, 67);
    mostrador(g, x + 121, y + 84, 36, 40, 120, 20, '°C ÁGUA', 86, 110);
    mostrador(g, x + 43, y + 84, 36, 0, 10, 2, 'ÓLEO bar', 4.6);
    mostrador(g, x + 391, y + 84, 36, -1, 2, 1, 'TURBO bar', null, 1.6);
    mostrador(g, x + 469, y + 84, 36, 50, 150, 25, '°C ÓLEO', 96, 130);
    // luzes-espia apagadas
    [['#5a1010', 160], ['#5a3a08', 176], ['#0d4012', 336], ['#5a1010', 352]].forEach(([c, xx]) => {
      g.fillStyle = c; g.beginPath(); g.arc(x + xx, y + 148, 4, 0, 7); g.fill();
    });
    // sombra da capelinha no alto do painel
    const sombra = g.createLinearGradient(0, y, 0, y + h);
    sombra.addColorStop(0, 'rgba(0,0,0,0.55)'); sombra.addColorStop(0.3, 'rgba(0,0,0,0.12)'); sombra.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sombra; g.fillRect(x, y, w, h);
  }
  // painel de interruptores de alumínio (256 x 176 = 0,24 x 0,165 m)
  {
    const [x, y, w, h] = REG.interruptores;
    riscos(g, x, y, w, h, '#a8acb2', 700, 0.18, rng);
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
  // retrovisor: cabine escura, vidro de trás claro, gaiola azul, bancos
  {
    const [x, y, w, h] = REG.espelho;
    g.fillStyle = '#16171a'; g.fillRect(x, y, w, h);
    const vid = g.createLinearGradient(0, y + 8, 0, y + 44);
    vid.addColorStop(0, '#8d9cab'); vid.addColorStop(0.55, '#b9c4ce'); vid.addColorStop(0.75, '#6a775a'); vid.addColorStop(1, '#3d4434');
    g.fillStyle = vid; g.beginPath(); g.moveTo(x + 40, y + 8); g.lineTo(x + 216, y + 8); g.lineTo(x + 234, y + 44); g.lineTo(x + 22, y + 44); g.closePath(); g.fill();
    g.strokeStyle = '#163a8c'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 42, y + 10); g.lineTo(x + 214, y + 44); g.moveTo(x + 214, y + 10); g.lineTo(x + 42, y + 44); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(x + 14, y + 2); g.lineTo(x + 22, y + 62); g.moveTo(x + 242, y + 2); g.lineTo(x + 234, y + 62); g.stroke();
    // encostos dos bancos
    g.fillStyle = '#121316';
    g.beginPath(); g.ellipse(x + 70, y + 58, 40, 22, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(x + 186, y + 58, 40, 22, 0, 0, 7); g.fill();
    const vin = g.createRadialGradient(x + w / 2, y + h / 2, 20, x + w / 2, y + h / 2, w * 0.6);
    vin.addColorStop(0, 'rgba(0,0,0,0)'); vin.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = vin; g.fillRect(x, y, w, h);
  }
  // grade das saídas de ar do console
  {
    const [x, y, w, h] = REG.grade;
    g.fillStyle = '#060607'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 6; k++) {
      const yy = y + 6 + k * 9.5;
      g.fillStyle = '#2e3034'; g.fillRect(x + 4, yy, w - 8, 3);
      g.fillStyle = '#5a5c61'; g.fillRect(x + 4, yy, w - 8, 1);
    }
    g.fillStyle = '#1e1f22'; g.fillRect(x + w / 2 - 3, y, 6, h);
    g.strokeStyle = '#2b2c30'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  }
  {
    const [x, y, w, h] = REG.gradeLateral;
    g.fillStyle = '#060607'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 5; k++) { g.fillStyle = '#34363a'; g.fillRect(x + 8 + k * 17, y + 6, 4, h - 12); g.fillStyle = '#55575c'; g.fillRect(x + 8 + k * 17, y + 6, 1, h - 12); }
    g.strokeStyle = '#2b2c30'; g.lineWidth = 5; g.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
  }
  // saída de ar redonda da ponta do painel
  {
    const [x, y, w] = REG.saidaRedonda, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#101011'; g.fillRect(x, y, w, w);
    g.fillStyle = '#2a2b2e'; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill();
    g.fillStyle = '#050506'; g.beginPath(); g.arc(cx, cy, 37, 0, 7); g.fill();
    for (let k = -3; k <= 3; k++) { g.fillStyle = '#34363a'; g.fillRect(cx - 34, cy + k * 9.5 - 1.5, 68, 3); g.fillStyle = '#5a5c61'; g.fillRect(cx - 34, cy + k * 9.5 - 1.5, 68, 1); }
    g.fillStyle = '#3d3f43'; g.fillRect(cx - 5, cy - 6, 10, 12);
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
    rotulo(g, 'MOMO', cx, cy, 20, '#c9ccd1', 'bold italic');
  }
  // adesivo do extintor
  {
    const [x, y, w] = REG.etiquetaE, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
    g.strokeStyle = '#d4141c'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 27, 0, 7); g.stroke();
    rotulo(g, 'E', cx, cy + 2, 36, '#d4141c');
  }
  // forro da porta: chapa de alumínio escovado com rebites na borda e nas dobras
  for (const reg of [REG.porta, REG.porta2]) {
    const [x, y, w, h] = reg;
    riscos(g, x, y, w, h, reg === REG.porta ? '#8f949a' : '#2a2c30', 500, 0.14, rng);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + h * 0.42, w, 2);
    g.fillStyle = '#3e4146';
    for (let k = 0; k < 8; k++) for (const yy of [y + 6, y + h - 6, y + h * 0.42 + 6]) { g.beginPath(); g.arc(x + 8 + k * 16, yy, 1.7, 0, 7); g.fill(); }
    for (const xx of [x + 5, x + w - 5]) for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(xx, y + 12 + k * 17, 1.7, 0, 7); g.fill(); }
  }
  // cronômetro Heuer: caixa cromada, fundo branco
  {
    const [x, y, w] = REG.cron, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#121214'; g.fillRect(x, y, w, w);
    const aro = g.createLinearGradient(cx, cy - 46, cx, cy + 46);
    aro.addColorStop(0, '#e2e4e8'); aro.addColorStop(0.5, '#6a6d72'); aro.addColorStop(1, '#c4c7cc');
    g.fillStyle = aro; g.beginPath(); g.arc(cx, cy, 46, 0, 7); g.fill();
    g.fillStyle = '#f3f1ea'; g.beginPath(); g.arc(cx, cy, 40, 0, 7); g.fill();
    g.strokeStyle = '#222';
    for (let k = 0; k < 60; k++) {
      const a = k * Math.PI / 30, r1 = k % 5 === 0 ? 31 : 35;
      g.lineWidth = k % 5 === 0 ? 2 : 1;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    }
    rotulo(g, 'HEUER', cx, cy - 14, 9, '#222');
    g.strokeStyle = '#c8141c'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 22, cy - 22); g.stroke();
    g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 6, cy + 20); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// grão do plástico do painel e do tecido (repete a cada ~14 cm), média perto de 0,92
function texGrao() {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N);
  let s = 4242; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const G = 16, grade = Array.from({ length: G * G }, () => rng());
  const suave = (x, y) => {
    const gx = x / N * G, gy = y / N * G, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const v = (i, j) => grade[((j + G) % G) * G + ((i + G) % G)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = 0.92 + 0.05 * (suave(x, y) - 0.5) + 0.07 * (rng() - 0.5) + (rng() < 0.015 ? 0.06 : 0);
    const b = Math.max(0, Math.min(255, v * 255)) | 0, i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

// para-brisa visto de dentro: borda de cerâmica preta com pontilhado, o reflexo do
// painel no vidro (mais claro embaixo, com a sombra da capelinha) e um pouco de pó
function texVidro() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  let s = 99; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  g.clearRect(0, 0, W, H);
  // reflexo do painel: v = 0 embaixo (canvas embaixo), sobe até ~40% da altura
  const refl = g.createLinearGradient(0, H, 0, H * 0.55);
  refl.addColorStop(0, 'rgba(120,124,132,0.20)'); refl.addColorStop(0.5, 'rgba(110,114,122,0.08)'); refl.addColorStop(1, 'rgba(110,114,122,0)');
  g.fillStyle = refl; g.fillRect(0, 0, W, H);
  // a capelinha (lado do piloto, u > 0,5) aparece como uma mancha mais escura
  const cap = g.createRadialGradient(W * 0.73, H * 1.02, 8, W * 0.73, H * 1.02, H * 0.36);
  cap.addColorStop(0, 'rgba(20,20,24,0.18)'); cap.addColorStop(1, 'rgba(20,20,24,0)');
  g.fillStyle = cap; g.fillRect(0, 0, W, H);
  // pó e pontinhos de pedra
  for (let i = 0; i < 420; i++) {
    const x = rng() * W, y = rng() * H, r = 0.5 + rng() * 1.3;
    g.fillStyle = `rgba(150,130,100,${0.04 + rng() * 0.10})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // cerâmica preta (uns 6 px por cm): faixa cheia e pontos de 3 a 1 mm que somem para dentro
  g.fillStyle = '#000';
  const bandaB = 12, bandaL = 16, passo = 4.2;
  g.fillRect(0, H - bandaB, W, bandaB);
  g.fillRect(0, 0, bandaL, H); g.fillRect(W - bandaL, 0, bandaL, H);
  g.fillRect(0, 0, W, 8);
  for (let k = 0; k < 6; k++) {
    const r = 1.55 - k * 0.22;
    for (let x = bandaL; x < W - bandaL; x += passo) { g.beginPath(); g.arc(x + (k % 2) * passo / 2, H - bandaB - 2.2 - k * passo, r, 0, 7); g.fill(); }
    for (let y = 10; y < H - bandaB; y += passo) {
      g.beginPath(); g.arc(bandaL + 2.2 + k * passo, y + (k % 2) * passo / 2, r, 0, 7); g.fill();
      g.beginPath(); g.arc(W - bandaL - 2.2 - k * passo, y + (k % 2) * passo / 2, r, 0, 7); g.fill();
    }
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

// ---------- perfis do painel do GC8 (X, Y), mesmo número de pontos, anti-horários ----------
// lado do navegador e centro: alto arredondado, porta-luvas e beiço embaixo
const PERFIL_NAV = [
  [-0.650, 0.898], [-0.700, 0.909], [-0.780, 0.920], [-0.860, 0.929], [-0.940, 0.936], [-1.000, 0.939],
  [-1.040, 0.934], [-1.068, 0.921], [-1.086, 0.899], [-1.094, 0.870], [-1.097, 0.800], [-1.091, 0.720],
  [-1.076, 0.660], [-1.050, 0.628], [-1.000, 0.607], [-0.900, 0.592], [-0.720, 0.600], [-0.665, 0.860],
];
// lado do piloto: o alto desce atrás do painel de instrumentos (a capelinha cobre) e a
// face recua embaixo para os joelhos
const PERFIL_PIL = [
  [-0.650, 0.898], [-0.700, 0.909], [-0.780, 0.918], [-0.860, 0.924], [-0.930, 0.926], [-0.990, 0.922],
  [-1.020, 0.905], [-1.040, 0.880], [-1.060, 0.866], [-1.085, 0.855], [-1.092, 0.800], [-1.086, 0.730],
  [-1.068, 0.672], [-1.040, 0.636], [-0.990, 0.613], [-0.900, 0.596], [-0.720, 0.600], [-0.665, 0.860],
];

/**
 * Monta a cabine. P: parâmetros do carro (lf, hcg, relacaoVolante).
 * Devolve { grupo, atualizar(carro, dt), olho } — olho no referencial do corpo.
 */
export function criarCabine(P) {
  const lf = P.lf, h = P.hcg;
  const relacao = P.relacaoVolante || 6.5;
  const grupo = new THREE.Group();
  const M = new Montador();          // liso: pintura, metal, borracha, vidro
  const G = new Montador();          // plástico e tecido, com a textura de grão
  const T = new Montador(true);      // placas com o atlas
  const atlas = atlasCabine();
  const vidro = (t, z) => [-0.62 - 0.76 * t, 0.90 + 0.485 * t, z];
  const zVidro = (t) => 0.79 - 0.165 * t;
  const nVidro = V(0.538, 0.843, 0);

  // ---------- painel do GC8: superfície puxada de ponta a ponta, perfil mudando pelo caminho ----------
  {
    const zs = [];
    for (let z = -0.765; z < 0.765; z += 0.03) zs.push(z);
    zs.push(0.765);
    const perfil = (z) => {
      const w = ss(0.10, 0.17, z) * (1 - ss(0.565, 0.625, z));
      // as pontas encolhem um pouco (cantos arredondados contra as portas)
      const ponta = ss(0.70, 0.765, Math.abs(z));
      return PERFIL_NAV.map((p, i) => {
        const q = PERFIL_PIL[i];
        const x = p[0] + (q[0] - p[0]) * w, y = p[1] + (q[1] - p[1]) * w;
        return V(x + (i >= 5 && i <= 14 ? 0.012 * ponta : 0), y - (i <= 9 ? 0.006 * ponta : 0), z);
      });
    };
    G.superficie(zs.map(perfil), COR.painel, TIPO.plastico, { fechar: true, quina: 35 });
    // tampas das pontas
    for (const [z, nz] of [[-0.765, -1], [0.765, 1]]) {
      const pts = perfil(z);
      const contorno = pts.map((p) => new THREE.Vector2(p.x, p.y));
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contorno, [])) G.tri(pts[i], pts[j], pts[k], COR.painel, TIPO.plastico, V(0, 0, nz));
    }
    // vinco entre o alto e a face (borracha fina), porta-luvas e frestas
    M.caixa(0.008, 0.016, 0.06, new THREE.Matrix4().makeTranslation(-1.099, 0.835, -0.43), 0x111113, TIPO.plastico, 0.002);
    for (const y of [0.866, 0.708]) M.caixa(0.004, 0.003, 0.40, new THREE.Matrix4().makeTranslation(-1.0955 - (y < 0.8 ? -0.004 : 0), y, -0.43), 0x0a0a0b, TIPO.borracha, 0.001);
    for (const z of [-0.63, -0.23]) M.caixa(0.004, 0.16, 0.003, new THREE.Matrix4().makeTranslation(-1.0965, 0.787, z), 0x0a0a0b, TIPO.borracha, 0.001);
  }
  // desembaçador na base do para-brisa: grade escura rente ao vidro
  for (const [z0, z1] of [[-0.62, -0.09], [0.09, 0.62]]) {
    M.quad(V(-0.680, 0.9075, z0), V(-0.680, 0.9075, z1), V(-0.725, 0.9145, z1), V(-0.725, 0.9145, z0), 0x050506, TIPO.borracha, V(0.1, 0.99, 0));
  }
  // saídas redondas nas pontas do painel (viradas para os bancos)
  for (const z of [-0.665, 0.665]) {
    const c = V(-1.096, 0.845, z), n = V(-1, 0.06, 0).normalize();
    M.geo(new THREE.CylinderGeometry(0.046, 0.05, 0.012, 20, 1, true).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(c.x - 0.004, c.y, c.z), COR.capela, TIPO.plastico);
    T.placa(c.clone().addScaledVector(n, 0.002), V(0, 0, 1), V(0.06, 1, 0).normalize(), 0.088, 0.088, uvDe(REG.saidaRedonda), TIPO.plastico, 0xffffff, 2, 2);
  }

  // ---------- console central (saídas de ar em cima, interruptores no meio) ----------
  {
    const perfil = [[-1.20, 0.47], [-0.95, 0.47], [-0.85, 0.80], [-0.95, 0.915], [-1.05, 0.915], [-1.085, 0.903], [-1.108, 0.882],
      [-1.118, 0.80], [-1.138, 0.66], [-1.17, 0.55], [-1.20, 0.50]];
    // anti-horário no plano XY
    let area = 0;
    for (let i = 0; i < perfil.length; i++) { const a = perfil[i], b = perfil[(i + 1) % perfil.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const pf = area < 0 ? perfil.slice().reverse() : perfil;
    const cx = pf.reduce((s, p) => s + p[0], 0) / pf.length, cy = pf.reduce((s, p) => s + p[1], 0) / pf.length;
    const anel = (z, enc) => pf.map(([x, y]) => V(x + (cx - x) * enc * 0.06, y + (cy - y) * enc * 0.06, z));
    G.superficie([anel(-0.145, 1), anel(-0.138, 0.25), anel(-0.130, 0), anel(0.130, 0), anel(0.138, 0.25), anel(0.145, 1)], COR.painel, TIPO.plastico, { fechar: true, quina: 30 });
  }
  // túnel até o banco de trás, pintado
  M.caixa(0.90, 0.265, 0.25, new THREE.Matrix4().makeTranslation(-1.60, 0.352, 0), COR.azul, TIPO.fosco, 0.03);

  // capelinha dos instrumentos: arco puxado de X -0,88 até a aba em -1,105
  {
    const sec = [[0.150, 0.870], [0.152, 0.955], [0.158, 0.985], [0.172, 1.005], [0.200, 1.020], [0.250, 1.029], [0.36, 1.033],
      [0.470, 1.029], [0.520, 1.020], [0.548, 1.005], [0.562, 0.985], [0.568, 0.955], [0.570, 0.870]];
    const Xf = -0.88, Xl = (z) => -1.105 + 0.022 * ((z - 0.36) / 0.21) ** 2, e = 0.006;
    const nrm = sec.map((p, i) => {
      const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)];
      let nz = b[1] - a[1], ny = -(b[0] - a[0]);
      const l = Math.hypot(nz, ny); nz /= l; ny /= l;
      if (nz * (p[0] - 0.36) + ny * (p[1] - 0.90) < 0) { nz = -nz; ny = -ny; }
      return [nz, ny];
    });
    const nX = 6;
    // lado de fora (para cima) e de dentro (para os instrumentos)
    for (const lado of [1, -1]) {
      const pts = [];
      for (let k = 0; k <= nX; k++) {
        const f = k / nX;
        pts.push(sec.map((p, i) => {
          const off = lado > 0 ? 0 : -e, n = nrm[i];
          return V(Xf + (Xl(p[0]) - Xf) * f, p[1] + n[1] * off, p[0] + n[0] * off);
        }));
      }
      G.superficie(pts, lado > 0 ? COR.capela : 0x161718, TIPO.plastico, { inverter: lado < 0, quina: 50 });
    }
    // aba (a borda grossa que se vê de frente)
    const aba = [];
    for (const k of [0, 1]) aba.push(sec.map((p, i) => { const n = nrm[i]; return V(Xl(p[0]), p[1] - n[1] * e * k, p[0] - n[0] * e * k); }));
    G.superficie(aba, COR.capela, TIPO.plastico, { inverter: true, quina: 60 });
  }

  // ---------- painel de instrumentos, aros, interruptores e saídas de ar ----------
  const vPainel = V(OLHO[0] - PAINEL.c[0], OLHO[1] - PAINEL.c[1], 0).normalize();   // normal: olha para o piloto
  const cimaPainel = V(-vPainel.y, vPainel.x, 0).multiplyScalar(-1);
  if (cimaPainel.y < 0) cimaPainel.negate();
  const dirZ = V(0, 0, 1);
  const cPainel = V(...PAINEL.c);
  T.placa(cPainel, dirZ, cimaPainel, PAINEL.w, PAINEL.h, uvDe(REG.painel), TIPO.instrumento, 0xffffff, 8, 3);
  {
    // aros dos mostradores, saltando 6 a 9 mm do painel
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), vPainel);
    // posições do atlas: 512 px = 0,36 m; centros em 43, 121, 256, 391 e 469 px
    const mostradores = [[0, 0.0475, 0x111112, 0.009], [-0.1498, 0.0255, COR.cromo, 0.006], [-0.0949, 0.0255, COR.cromo, 0.006],
      [0.0949, 0.0255, COR.cromo, 0.006], [0.1498, 0.0255, COR.cromo, 0.006]];
    for (const [dz, r, cor, alt] of mostradores) {
      const c = cPainel.clone().addScaledVector(dirZ, dz).addScaledVector(cimaPainel, dz === 0 ? 0 : -0.0028).addScaledVector(vPainel, alt / 2);
      const m = new THREE.Matrix4().compose(c, q, UM);
      M.geo(new THREE.CylinderGeometry(r + 0.0035, r + 0.0045, alt, 28, 1, true), m, cor, cor === COR.cromo ? TIPO.metal : TIPO.pintura);
      M.geo(new THREE.RingGeometry(r, r + 0.0035, 28, 1).rotateX(-Math.PI / 2).translate(0, alt / 2, 0), m, cor, cor === COR.cromo ? TIPO.metal : TIPO.pintura);
    }
  }
  // interruptores no console, um pouco à frente da face
  const nCons = V(-0.99, 0.14, 0).normalize();
  const cimaCons = V(nCons.y, -nCons.x, 0); if (cimaCons.y < 0) cimaCons.negate();
  T.placa(V(-1.131, 0.73, 0).addScaledVector(nCons, 0.0065), dirZ, cimaCons, 0.24, 0.165, uvDe(REG.interruptores), TIPO.metal, 0xffffff, 6, 4);
  M.caixa(0.012, 0.172, 0.248, new THREE.Matrix4().compose(V(-1.128, 0.73, 0), new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), nCons.clone().negate()), UM), COR.cinza, TIPO.metal, 0.002);
  // alavancas dos interruptores (de pé, viradas para cima)
  for (let li = 0; li < 2; li++) for (let k = 0; k < 5; k++) {
    const zz = -0.12 + (30 + k * 49) / 256 * 0.24, yy = 0.73 + 0.0825 - (42 + li * 56) / 176 * 0.165;
    const base = V(-1.131, yy, zz).addScaledVector(nCons, 0.0085);
    const ponta = base.clone().addScaledVector(nCons, 0.016).addScaledVector(cimaCons, 0.008);
    M.barra(base.toArray(), ponta.toArray(), 0.0022, COR.cromo, TIPO.metal, 6, 0.0016);
  }
  // saídas de ar do console: moldura funda e grade; nas pontas, as redondas já estão
  const cimaVent = V(0.10, 0.995, 0);
  for (const z of [-0.066, 0.066]) {
    // a face do console passa por X -1,110 nessa altura: grade logo à frente e moldura saltada em volta
    T.placa(V(-1.1145, 0.862, z), dirZ, cimaVent, 0.105, 0.048, uvDe(REG.grade), TIPO.plastico, 0xffffff, 2, 1);
    for (const [dy, dz, a, l] of [[0.027, 0, 0.006, 0.117], [-0.027, 0, 0.006, 0.117], [0, 0.0555, 0.048, 0.006], [0, -0.0555, 0.048, 0.006]]) {
      M.caixa(0.010, a, l, new THREE.Matrix4().makeTranslation(-1.1150 - 0.0027 * Math.sign(dy), 0.862 + dy, z + dz), 0x1a1b1d, TIPO.plastico, 0.002);
    }
  }
  // puxador do extintor e adesivo
  M.caixa(0.03, 0.012, 0.05, new THREE.Matrix4().makeTranslation(-1.185, 0.585, 0.085), COR.vermelho, TIPO.pintura, 0.003);
  M.barra([-1.17, 0.585, 0.085], [-1.15, 0.585, 0.085], 0.004, COR.vermelho, TIPO.pintura, 6);
  T.placa(V(-1.162, 0.625, 0.085), dirZ, V(0.25, 0.97, 0).normalize(), 0.032, 0.032, uvDe(REG.etiquetaE), TIPO.plastico);

  // ---------- coluna e luz de troca ----------
  const eixo = V(-Math.cos(COLUNA), Math.sin(COLUNA), 0);       // do painel para o piloto
  const cimaVol = V(Math.sin(COLUNA), Math.cos(COLUNA), 0);     // "para cima" no plano do volante
  const cubo = V(...CUBO);
  const qColuna = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirZ, cimaVol, eixo));
  {
    const c = cubo.clone().addScaledVector(eixo, -0.17);
    const m = new THREE.Matrix4().compose(c, qColuna, UM);
    G.caixa(0.085, 0.075, 0.22, m, 0x18191b, TIPO.plastico, 0.02);
  }
  // luz de troca sobre a aba da capelinha
  const cLuz = V(-1.085, 1.04, 0.36);
  M.barra([-1.075, 1.026, 0.36], cLuz.toArray(), 0.015, COR.preto, TIPO.plastico, 12);

  // ---------- câmbio e freio de mão ----------
  {
    // coifa de couro com dobras
    const perfil = [];
    for (let k = 0; k <= 10; k++) {
      const f = k / 10, r = 0.058 * (1 - f) + 0.014 * f + 0.004 * Math.sin(f * Math.PI * 5) * (1 - f);
      perfil.push(new THREE.Vector2(r, 0.07 * f));
    }
    const coifa = new THREE.LatheGeometry(perfil, 14);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-0.15, 1, 0.03).normalize());
    G.geo(coifa, new THREE.Matrix4().compose(V(-1.28, 0.482, 0.012), q, UM), COR.couro, TIPO.camurca);
  }
  M.barra([-1.29, 0.54, 0.014], [-1.335, 0.85, 0.026], 0.0075, 0x9ea2a8, TIPO.metal, 8);           // haste
  M.geo(new THREE.SphereGeometry(0.021, 14, 10).scale(1, 1.2, 1), new THREE.Matrix4().makeTranslation(-1.338, 0.866, 0.027), 0x1a1a1c, TIPO.pintura);
  M.caixa(0.10, 0.03, 0.05, new THREE.Matrix4().makeTranslation(-1.56, 0.50, 0.10), COR.aco, TIPO.metal, 0.006);     // base do freio de mão
  M.barra([-1.60, 0.52, 0.10], [-1.50, 0.52, 0.10], 0.016, COR.dourado, TIPO.metal, 10);             // cilindro hidráulico
  M.barra([-1.56, 0.50, 0.10], [-1.468, 0.86, 0.142], 0.0105, 0x1a1b1d, TIPO.pintura, 8);           // alavanca
  G.geo(new THREE.CylinderGeometry(0.0175, 0.0165, 0.105, 12).translate(0, 0, 0), new THREE.Matrix4().compose(V(-1.462, 0.897, 0.145),
    new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.18, 1, 0.08).normalize()), UM), 0x111112, TIPO.borracha);  // empunhadura

  // ---------- assoalho, parede corta-fogo, portas, colunas, teto ----------
  M.quad(V(-0.70, 0.22, -0.78), V(-2.2, 0.22, -0.78), V(-2.2, 0.22, 0.78), V(-0.70, 0.22, 0.78), COR.azul, TIPO.fosco, V(0, 1, 0));
  M.quad(V(-0.71, 0.22, -0.78), V(-0.71, 0.62, -0.78), V(-0.71, 0.62, 0.78), V(-0.71, 0.22, 0.78), COR.azul, TIPO.fosco, V(-1, 0, 0));
  for (const s of [1, -1]) {
    const z = s * 0.785, dentro = V(0, 0, -s);
    // painel lateral sob o painel
    M.quad(V(-0.70, 0.22, z), V(-1.0, 0.22, z), V(-1.0, 0.93, z), V(-0.70, 0.90, z), COR.azul, TIPO.fosco, dentro);
    // forro da porta: chapa rebitada (alumínio do lado do piloto) e o quadro da porta
    T.placa(V(-1.36, 0.60, z - s * 0.004), V(s > 0 ? -1 : 1, 0, 0), V(0, 1, 0), 0.74, 0.56, uvDe(s > 0 ? REG.porta : REG.porta2), TIPO.metal, 0xffffff, 6, 4);
    M.quad(V(-0.98, 0.25, z), V(-1.80, 0.25, z), V(-1.80, 0.93, z), V(-0.98, 0.93, z), 0x1d2a52, TIPO.fosco, dentro);
    // moldura de cima da porta (plástico) e borracha da janela
    G.superficie([[V(-0.80, 0.905, s * 0.765), V(-1.80, 0.905, s * 0.765)], [V(-0.78, 0.935, s * 0.775), V(-1.80, 0.935, s * 0.775)],
      [V(-0.76, 0.94, s * 0.797), V(-1.80, 0.94, s * 0.797)]], COR.painel, TIPO.plastico, { inverter: s > 0, quina: 60 });
    M.caixa(1.02, 0.014, 0.022, new THREE.Matrix4().makeTranslation(-1.29, 0.947, s * 0.802), COR.borracha, TIPO.borracha, 0.006);
    // puxador de cinta e manivela do vidro
    M.tubo([[-1.18, 0.80, s * 0.776], [-1.24, 0.775, s * 0.758], [-1.32, 0.775, s * 0.758], [-1.38, 0.80, s * 0.776]], 0.009, COR.vermelho, TIPO.camurca, 10, 6);
    M.barra([-1.50, 0.70, s * 0.78], [-1.50, 0.70, s * 0.755], 0.012, COR.aco, TIPO.metal, 10);
    M.barra([-1.50, 0.70, s * 0.755], [-1.43, 0.66, s * 0.755], 0.005, COR.aco, TIPO.metal, 6);
    // coluna A por dentro: acabamento de plástico seguindo o vidro, com a borda preta do vidro
    {
      const linha = (t, dz, dn) => { const [x, y] = vidro(t, 0); return V(x - nVidro.x * dn, y - nVidro.y * dn, s * (zVidro(t) + dz)); };
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8 * 0.9;
        pts.push([linha(t, -0.06, 0.004), linha(t, -0.035, 0.03), linha(t, -0.005, 0.045), linha(t, 0.025, 0.035), linha(t, 0.045, 0.004)]);
      }
      G.superficie(pts, COR.capela, TIPO.plastico, { inverter: s < 0, quina: 60 });
    }
    // gaiola: perna da coluna A, trilho do teto e barras em X na porta
    M.tubo([[-0.76, 0.23, s * 0.735], [-0.775, 0.80, s * 0.742], [-0.80, 0.93, s * 0.742], [-0.86, 0.995, s * 0.728],
      [-1.15, 1.178, s * 0.668], [-1.33, 1.290, s * 0.620], [-1.42, 1.300, s * 0.600], [-1.62, 1.302, s * 0.592], [-1.98, 1.302, s * 0.585]], 0.0225, COR.azul, TIPO.pintura, 48, 10);
    M.barra([-0.87, 0.80, s * 0.716], [-1.97, 0.42, s * 0.70], 0.0225, COR.azul, TIPO.pintura, 10);
    M.barra([-0.86, 0.44, s * 0.712], [-1.97, 0.84, s * 0.70], 0.0225, COR.azul, TIPO.pintura, 10);
    M.barra([-1.98, 0.23, s * 0.70], [-1.98, 1.302, s * 0.585], 0.0225, COR.azul, TIPO.pintura, 10);
    // reforços triangulares nas juntas (chapa de 2 mm)
    for (const [a, b, c] of [
      [[-0.775, 0.80, 0.742], [-0.82, 0.785, 0.725], [-0.79, 0.735, 0.738]],
      [[-1.98, 1.302, 0.585], [-1.90, 1.302, 0.588], [-1.98, 1.24, 0.598]],
      [[-1.42, 1.300, 0.600], [-1.40, 1.296, 0.52], [-1.50, 1.301, 0.596]],
    ]) {
      const A = V(a[0], a[1], s * a[2]), B = V(b[0], b[1], s * b[2]), C = V(c[0], c[1], s * c[2]);
      M.tri(A, B, C, COR.azul, TIPO.pintura, V(-0.3, -0.5, -s)); M.tri(A, C, B, COR.azul, TIPO.pintura, V(0.3, 0.5, s));
    }
  }
  // barra do painel ligando as pernas da coluna A por trás do painel (aparece nas pontas)
  M.barra([-0.80, 0.80, -0.735], [-0.80, 0.80, 0.735], 0.0225, COR.azul, TIPO.pintura, 10);
  // borda do teto, barra do para-brisa e teto
  M.caixa(0.19, 0.045, 1.30, new THREE.Matrix4().makeTranslation(-1.39, 1.34, 0), COR.azul, TIPO.pintura, 0.012);
  M.barra([-1.40, 1.296, -0.60], [-1.40, 1.296, 0.60], 0.0225, COR.azul, TIPO.pintura, 10);
  M.barra([-1.98, 1.302, -0.585], [-1.98, 1.302, 0.585], 0.0225, COR.azul, TIPO.pintura, 10);
  M.barra([-1.42, 1.300, -0.58], [-1.97, 1.302, 0.57], 0.0225, COR.azul, TIPO.pintura, 10);   // diagonal do teto
  M.quad(V(-1.48, 1.352, -0.70), V(-1.48, 1.352, 0.70), V(-2.2, 1.352, 0.70), V(-2.2, 1.352, -0.70), COR.azul, TIPO.fosco, V(0, -1, 0));

  // ---------- retrovisor largo, faixa do para-brisa, palhetas ----------
  {
    const c = V(-1.262, 1.262, 0.0);
    const n = V(OLHO[0], OLHO[1], OLHO[2]).sub(c).normalize();
    // o espelho mira o meio do caminho entre o olho e o vidro de trás
    const atras = V(-3.0, 1.2, 0).sub(c).normalize();
    const nm = n.clone().add(atras).normalize();
    const xm = V(0, 1, 0).cross(nm).normalize().negate(), ym = nm.clone().cross(xm).normalize().negate();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xm.clone().negate(), ym, nm));
    G.caixa(0.268, 0.068, 0.028, new THREE.Matrix4().compose(c.clone().addScaledVector(nm, -0.0165), q, UM), COR.preto, TIPO.plastico, 0.012);
    T.placa(c.clone().addScaledVector(nm, 0.0005), xm.clone().negate(), ym, 0.247, 0.054, uvDe(REG.espelho), TIPO.vidro, 0xffffff, 1, 1, 0.85);
    M.barra([c.x - 0.03, c.y + 0.028, 0], [-1.31, 1.318, 0], 0.007, COR.preto, TIPO.plastico, 8);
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
    for (const k of ordem) T.vert(vs[k][0], nF, 0xffffff, TIPO.vidro, vs[k][1], 0.9);
  }
  // palhetas paradas na base do para-brisa, por fora: braço e borracha
  const fora = (t, z, d = 0) => [-0.62 - 0.76 * t + 0.0043 + 0.538 * d, 0.90 + 0.485 * t + 0.0067 + 0.843 * d, z];
  M.barra(fora(0.020, 0.58), fora(0.046, -0.08), 0.0045, 0x0b0b0c, TIPO.borracha, 6);
  M.barra(fora(0.024, 0.57, 0.008), fora(0.045, -0.02, 0.008), 0.003, 0x1c1c1e, TIPO.pintura, 6);
  M.barra(fora(0.016, -0.05), fora(0.040, -0.64), 0.0045, 0x0b0b0c, TIPO.borracha, 6);
  M.barra(fora(0.020, -0.08, 0.008), fora(0.039, -0.60, 0.008), 0.003, 0x1c1c1e, TIPO.pintura, 6);

  // ---------- Coralba, cronômetros e luz de mapa no lado do navegador ----------
  const cCor = V(-0.985, 0.995, -0.40);
  const yCor = V(0.16, 1, 0).normalize(), nCor = V(0, 0, 1).cross(yCor);
  const qCor = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), yCor, nCor));
  G.caixa(0.17, 0.066, 0.055, new THREE.Matrix4().compose(cCor, qCor, UM), 0x141416, TIPO.plastico, 0.006);
  M.caixa(0.03, 0.03, 0.06, new THREE.Matrix4().makeTranslation(-0.975, 0.958, -0.40), COR.aco, TIPO.metal, 0.004);
  {
    // dois cronômetros num suporte de alumínio, à esquerda do Coralba
    const base = V(-1.0, 0.958, -0.56);
    M.caixa(0.04, 0.012, 0.15, new THREE.Matrix4().makeTranslation(base.x, base.y, base.z), COR.aluminio, TIPO.metal, 0.003);
    for (const dz of [-0.04, 0.04]) {
      const c = V(base.x - 0.012, base.y + 0.042, base.z + dz);
      const n = V(OLHO[0], OLHO[1], OLHO[2]).sub(c).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n);
      M.geo(new THREE.CylinderGeometry(0.031, 0.031, 0.018, 20), new THREE.Matrix4().compose(c.clone().addScaledVector(n, -0.009), q, UM), COR.cromo, TIPO.metal);
      M.barra([c.x, c.y - 0.03, c.z], [c.x + 0.005, base.y, c.z], 0.004, COR.aluminio, TIPO.metal, 6);
      const ex = V(0, 1, 0).cross(n).normalize(), ey = n.clone().cross(ex).normalize();
      T.placa(c.clone().addScaledVector(n, 0.0005), ex, ey, 0.058, 0.058, uvDe(REG.cron), TIPO.instrumento, 0xffffff, 2, 2);
    }
  }
  M.tubo([[-0.94, 0.955, -0.62], [-0.97, 1.02, -0.62], [-1.02, 1.06, -0.58], [-1.06, 1.065, -0.54]], 0.006, 0x18191b, TIPO.pintura, 12, 6);
  M.barra([-1.05, 1.065, -0.545], [-1.09, 1.055, -0.525], 0.014, 0x18191b, TIPO.pintura, 12);
  const coralba = telaCoralba();
  const matCoralba = new THREE.MeshBasicMaterial({ map: coralba.textura, color: 0xb0b0b0 });
  const gCor = new Montador(true);
  gCor.placa(cCor.clone().addScaledVector(nCor, 0.0285), V(0, 0, 1), yCor, 0.155, 0.058, [0, 0, 1, 1], TIPO.instrumento, 0xffffff, 1, 1, 1);

  // ---------- malhas ----------
  const exposicao = 1.0;
  const grao = texGrao();
  const matLiso = new THREE.MeshBasicMaterial({ vertexColors: true });
  const matGrao = new THREE.MeshBasicMaterial({ vertexColors: true, map: grao });
  const matTex = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas });
  grupo.add(new THREE.Mesh(M.geometria(lf, -h, exposicao), matLiso));
  grupo.add(new THREE.Mesh(G.geometria(lf, -h, exposicao, { grao: true }), matGrao));
  grupo.add(new THREE.Mesh(T.geometria(lf, -h, exposicao), matTex));
  grupo.add(new THREE.Mesh(gCor.geometria(lf, -h, 1), matCoralba));
  // para-brisa por dentro: borda preta, reflexo do painel e pó (transparente, por cima de tudo lá fora)
  {
    const gV = new Montador(true), nt = 8, nz = 8;
    const P = (t, s) => { const [x, y] = vidro(t, 0); return V(x - nVidro.x * 0.003, y - nVidro.y * 0.003, s * zVidro(t)); };
    for (let i = 0; i < nt; i++) for (let j = 0; j < nz; j++) {
      const t0 = i / nt, t1 = (i + 1) / nt, s0 = -1 + 2 * j / nz, s1 = -1 + 2 * (j + 1) / nz;
      // u: esquerda (z negativo) para a direita de quem olha; v: de baixo para cima
      const q = [[P(t0, s0), [(s0 + 1) / 2, t0]], [P(t0, s1), [(s1 + 1) / 2, t0]], [P(t1, s1), [(s1 + 1) / 2, t1]], [P(t1, s0), [(s0 + 1) / 2, t1]]];
      for (const k of [0, 2, 1, 0, 3, 2]) gV.vert(q[k][0], nVidro, 0xffffff, TIPO.vidro, q[k][1], 1);
    }
    const matVidro = new THREE.MeshBasicMaterial({ map: texVidro(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mVidro = new THREE.Mesh(gV.geometria(lf, -h, 1), matVidro);
    mVidro.renderOrder = 3;
    grupo.add(mVidro);
  }

  // ---------- volante (gira com a direção; luz assada na posição reta) ----------
  const W = new Montador();
  const Rv = 0.175, prato = 0.065;
  W.geo(new THREE.TorusGeometry(Rv, 0.0168, 10, 56), new THREE.Matrix4().makeTranslation(0, 0, prato), COR.camurca, TIPO.camurca);
  {
    const marca = new THREE.TorusGeometry(Rv, 0.0174, 10, 6, 0.16);
    marca.rotateZ(Math.PI / 2 - 0.08);
    W.geo(marca, new THREE.Matrix4().makeTranslation(0, 0, prato), COR.amarelo, TIPO.camurca);
  }
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const r0 = 0.034, r1 = Rv - 0.012, comp = Math.hypot(r1 - r0, prato), incl = Math.atan2(prato, r1 - r0);
    const meio = V(Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, prato / 2);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -incl, 0)));
    W.caixa(comp, a === -Math.PI / 2 ? 0.032 : 0.042, 0.006, new THREE.Matrix4().compose(meio, q, UM), COR.raio, TIPO.metal, 0.002);
  }
  W.geo(new THREE.CylinderGeometry(0.044, 0.046, 0.034, 24).rotateX(Math.PI / 2), null, 0x141416, TIPO.plastico);
  W.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, -0.045), COR.aco, TIPO.metal);
  const mVol = new THREE.Matrix4().compose(cubo, qColuna, UM);
  const gVol = W.geometria(0, 0, exposicao, { transformar: { m: mVol, n: new THREE.Matrix3().getNormalMatrix(mVol) } });
  const giro = new THREE.Group();
  giro.add(new THREE.Mesh(gVol, matLiso));
  {
    const b = new THREE.CircleGeometry(0.040, 24);
    const [u0, v0, u1, v1] = uvDe(REG.buzina);
    const uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    b.translate(0, 0, 0.0175);
    giro.add(new THREE.Mesh(b, new THREE.MeshBasicMaterial({ map: atlas, color: 0x6a6a6a })));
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
