// Cabine do Impreza 555 de Grupo A (1995-96) vista do banco do piloto, com o
// volante à direita como nos carros da Prodrive. O que foi seguido:
// - painel de fábrica do GC8 mantido (regra do Grupo A), com a capelinha dos
//   instrumentos sobre o piloto e o console central;
// - painel forrado de flocado preto (não reflete no vidro) e toda a frente dele em
//   fibra de carbono; conta-giros Stack grande de fundo preto, 0 a 8.000 rpm, com o
//   mostrador do turbo à esquerda, botões e luzes-espia à direita e a régua de chaves
//   (buzina, limpador, luzes) embaixo, como nas fotos do chassi de teste de 1993;
// - painel de alumínio com interruptores de alavanca no console (bombas de
//   combustível, ignição, partida, ventoinha, luzes);
// - câmbio em H de alavanca alta com bola preta e coifa de borracha, freio de mão
//   hidráulico de alavanca comprida cromada entre os bancos, extintor vermelho no
//   assoalho do navegador;
// - gaiola de tubos de 45 mm pintada na cor da carroceria, acompanhando as
//   colunas e o teto, com barras nas portas;
// - volante Momo de três raios pretos, prato fundo, aro de camurça e anel azul no cubo;
// - computador de rali Coralba do navegador sobre o painel, com luz de mapa;
// - retrovisor largo e faixa escura no alto do para-brisa.
// - painel do navegador em fibra de carbono com o computador de rali e a inscrição
//   amarela, três mostradores sob as saídas de ar, chaves em carbono, bancos de
//   concha pretos com cintos vermelhos e apoio de pés de alumínio furado, como nas
//   fotos dos chassis Prodrive de 1993 e 1994. Medidas da ficha do carro.
//
// Coordenadas de perfil: X a partir do eixo dianteiro (frente +), Y do chão,
// Z para a direita (piloto em Z = +0,36). Tudo é montado assim e deslocado para
// o referencial do corpo (origem no CG) no fim. A luz é assada nos vértices
// (janela da frente, janelas laterais, oclusão), o que deixa a cabine escura
// como é de verdade e custa quase nada no celular.

import * as THREE from 'three';
import { PARTES } from './malha.js';
import { geometriaPronta } from './modelo.js';
import { TRAMA, atributoTrama, comTrama } from './trama.js';

export const OLHO = [-1.75, 1.13, 0.36];           // olhos do piloto
const CUBO = [-1.38, 0.775, 0.36];                  // centro do cubo do volante
const COLUNA = 22 * Math.PI / 180;                 // inclinação da coluna sobre a horizontal
const AVANCO = 0.10;                               // a cabine toda, para casar com os vidros da carroceria
const ZCAP = 0.375, LCAP = 0.245;                    // meio e meia largura da capela dos instrumentos
const PAINEL = { c: [-1.035, 0.930, ZCAP], w: 0.38, h: 0.11 };
const TACO = { dz: -0.0267, dy: 0.0041, r: 0.0490 };   // conta-giros grande, à esquerda do meio
const TURBO = { dz: -0.1247, dy: -0.0165, r: 0.0282 }; // mostrador do turbo, embaixo à esquerda

const COR = {
  painel: 0x1d1d1e, painelTopo: 0x1b1b1c, capela: 0x19191a, console: 0x141517, moldura: 0x5d6975, azul: 0x10268f, porta: 0x2a2c30,
  borracha: 0x0d0d0e, preto: 0x0a0a0b, aluminio: 0xa3a7ad, aco: 0x6b6f75, vermelho: 0xb5141c,
  amarelo: 0xe8b415, cinza: 0x3a3c40, camurca: 0x222123, raio: 0x1a1b1d,
};

// de que é feita cada cor (o que não está aqui é plástico liso; no que brilha, metal)
const TRAMAS = {
  [COR.painel]: TRAMA.flocado, [COR.painelTopo]: TRAMA.flocado, [COR.capela]: TRAMA.flocado, [COR.console]: TRAMA.plastico, 0x1a1b1d: TRAMA.flocado,
  0x17181a: TRAMA.flocado, 0x2a2a2b: TRAMA.plastico, 0x202021: TRAMA.plastico, [COR.azul]: TRAMA.pintura, [COR.vermelho]: TRAMA.pintura, 0xa80f16: TRAMA.pintura,
  [COR.aluminio]: TRAMA.metal, [COR.aco]: TRAMA.metal, [COR.cinza]: TRAMA.metal, [COR.camurca]: TRAMA.camurca,
};
const TRAMAS_BRILHO = { ...TRAMAS, 0x15161a: TRAMA.plastico, 0x17181b: TRAMA.liso, 0x1c1d20: TRAMA.liso, 0x0d0d0e: TRAMA.nada, 0x0e0e0f: TRAMA.liso };

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const UM = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
export const LADO_LUZ = [0.08, 0.26, 0.20];   // maior aresta de um triângulo da cabine (m): onde há sombra fina, no resto e nos tubos
let _grade = null;                      // onde a sombra é fina: { o, n, lado, bits }, vem com a luz assada
export function gradeDaLuz(luz) { _grade = globalThis.__assarLuz?.grade ?? luz?.grade ?? null; }
export const LUZ_MAX = 3;         // a luz assada vai de 0 a LUZ_MAX, guardada como raiz em um byte
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Luz que chega a um ponto da cabine com a normal dada: [difusa, brilho]
export function luzCabine(X, Y, Z, nx, ny, nz) {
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
// (luz: função como luzCabine, que diz quanta luz chega a cada ponto da cabine)
export class Montador {
  // tramas: material de cada cor de peça ({ cor: TRAMA.x }) e o das outras (padrao); this.trama,
  // quando não é nulo, vale por cima da tabela para as peças montadas dali em diante
  constructor(comUV = false, luz = luzCabine, tramas = {}, padrao = TRAMA.liso) { this.p = []; this.n = []; this.c = []; this.l = []; this.t = []; this.tramas = tramas; this.padrao = padrao; this.trama = null; this.uv = comUV ? [] : null; this.luz = luz; this.fino = true; }
  com(trama) { this._uma = trama; return this; }        // material só da próxima placa
  _trama(cor) { return this.trama ?? this.tramas[cor] ?? this.padrao; }
  vert(p, n, cor, uv = null, luz = -1) {
    this.t.push(this._trama(cor));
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
    const trama = this._trama(cor);
    for (let i = 0; i < P.count; i++) {
      this.t.push(trama);
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(_c.r, _c.g, _c.b); this.l.push(luz);
      if (this.uv) this.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
  }
  // malha com cor por vértice (bancos)
  pronta(g, m) {
    const gg = g.toNonIndexed(); gg.applyMatrix4(m);
    const P = gg.attributes.position, N = gg.attributes.normal, C = gg.attributes.color;
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(C.getX(i), C.getY(i), C.getZ(i)); this.l.push(-1);
      // o que é vermelho no banco é cinto
      this.t.push(C.getX(i - i % 3) > 3 * C.getZ(i - i % 3) + 0.02 ? TRAMA.cinto : TRAMA.tecido);
      if (this.uv) this.uv.push(0, 0);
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
    const antes = this.trama; this.trama = this._uma ?? antes; this._uma = null;
    const [u0, v0, u1, v1] = reg;
    const vs = [[p(-1, -1), [u0, v0]], [p(1, -1), [u1, v0]], [p(1, 1), [u1, v1]], [p(-1, 1), [u0, v1]]];
    for (const k of [0, 1, 2, 0, 2, 3]) this.vert(vs[k][0], n, cor, vs[k][1], luz);
    this.trama = antes;
  }
  // Parte os triângulos grandes. A luz fica guardada nos vértices, e um painel liso de um
  // metro só tem vértices nas pontas: sem isto a sombra de um tubo ou do painel não teria
  // onde cair. Toda aresta maior que LADO_LUZ[1] é partida; nas células da grade onde a luz
  // muda depressa (marcadas por quem calculou a luz) o limite desce para LADO_LUZ[0]. A
  // decisão é por aresta, então dois vizinhos partem a aresta comum no mesmo ponto e não
  // abre fresta.
  _partir(dx, dy) {
    if (this._partido) return;
    this._partido = true;
    const P = this.p, N = this.n, C = this.c, L = this.l, U = this.uv, R = this.t, G = _grade;
    // tubos e peças de brilho (fino = false): só o limite do meio, sem olhar a grade
    const fino2 = LADO_LUZ[0] ** 2, grosso2 = (this.fino ? LADO_LUZ[1] : LADO_LUZ[2]) ** 2;
    const d2 = (a, b) => (a.p[0] - b.p[0]) ** 2 + (a.p[1] - b.p[1]) ** 2 + (a.p[2] - b.p[2]) ** 2;
    const longa = (a, b) => {
      const q = d2(a, b);
      if (q > grosso2) return true;
      if (q <= fino2 || !G || !this.fino) return false;
      if (G === true) return true;
      const i = Math.floor(((a.p[0] + b.p[0]) / 2 + dx - G.o[0]) / G.lado), j = Math.floor(((a.p[1] + b.p[1]) / 2 + dy - G.o[1]) / G.lado), k = Math.floor(((a.p[2] + b.p[2]) / 2 - G.o[2]) / G.lado);
      if (i < 0 || j < 0 || k < 0 || i >= G.n[0] || j >= G.n[1] || k >= G.n[2]) return false;
      const c = (i * G.n[1] + j) * G.n[2] + k;
      return (G.bits[c >> 3] >> (c & 7) & 1) === 1;
    };
    const p = [], n = [], c = [], l = [], tr = [], uv = U ? [] : null;
    const ler = (i) => ({ p: [P[3 * i], P[3 * i + 1], P[3 * i + 2]], n: [N[3 * i], N[3 * i + 1], N[3 * i + 2]], c: [C[3 * i], C[3 * i + 1], C[3 * i + 2]], l: L[i], t: R[i], u: U ? [U[2 * i], U[2 * i + 1]] : null });
    const por = (v) => { p.push(...v.p); n.push(...v.n); c.push(...v.c); l.push(v.l); tr.push(v.t); if (uv) uv.push(...v.u); };
    const meio = (a, b) => {
      const nn = [a.n[0] + b.n[0], a.n[1] + b.n[1], a.n[2] + b.n[2]], t = Math.hypot(...nn) || 1;
      return { p: [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, (a.p[2] + b.p[2]) / 2], n: [nn[0] / t, nn[1] / t, nn[2] / t],
        c: [(a.c[0] + b.c[0]) / 2, (a.c[1] + b.c[1]) / 2, (a.c[2] + b.c[2]) / 2], t: a.t, l: a.l < 0 || b.l < 0 ? Math.min(a.l, b.l) : (a.l + b.l) / 2,
        u: a.u ? [(a.u[0] + b.u[0]) / 2, (a.u[1] + b.u[1]) / 2] : null };
    };
    const pilha = [];
    for (let t = 0; t < L.length; t += 3) {
      pilha.push([ler(t), ler(t + 1), ler(t + 2)]);
      while (pilha.length) {
        const [a, b, d] = pilha.pop();
        let ab = longa(a, b), bd = longa(b, d), da = longa(d, a), k = ab + bd + da;
        // na beira de uma região fina, uma aresta que ficasse inteira faria os filhos se
        // achatarem contra ela sem nunca acabar: se uma aresta é partida, as outras do mesmo
        // triângulo seguem o limite fino (só deste lado; a luz ali muda devagar)
        if (k === 1 || k === 2) {
          ab ||= d2(a, b) > fino2; bd ||= d2(b, d) > fino2; da ||= d2(d, a) > fino2; k = ab + bd + da;
        }
        if (k === 0) { por(a); por(b); por(d); continue; }
        const mab = ab && meio(a, b), mbd = bd && meio(b, d), mda = da && meio(d, a);
        if (k === 3) pilha.push([a, mab, mda], [mab, b, mbd], [mda, mbd, d], [mab, mbd, mda]);
        else if (k === 1) {
          if (ab) pilha.push([a, mab, d], [mab, b, d]);
          else if (bd) pilha.push([a, b, mbd], [a, mbd, d]);
          else pilha.push([a, b, mda], [mda, b, d]);
        } else if (!ab) pilha.push([a, b, mbd], [a, mbd, mda], [mda, mbd, d]);
        else if (!bd) pilha.push([a, mab, mda], [mab, b, d], [mab, d, mda]);
        else pilha.push([a, mab, d], [mab, mbd, d], [mab, b, mbd]);
      }
    }
    this.p = p; this.n = n; this.c = c; this.l = l; this.t = tr; this.uv = uv;
  }
  // Põe a luz nos vértices e devolve a geometria (deslocada para o referencial do corpo).
  // Com "assada" (um byte por canal e por vértice, calculado por ferramentas/assar_luz.mjs)
  // a luz é a que entra de verdade pelas janelas, com as sombras e a luz rebatida da cabine;
  // sem ela, ou se a malha mudou desde o cálculo, vale a conta simples de this.luz.
  geometria(dx, dy, exposicao = 1, assar = true, assada = null) {
    if (assar) this._partir(dx, dy);
    const nv = this.l.length;
    if (assada && assada.length !== nv * 3) { console.warn(`luz assada de outra malha (${assada.length / 3} vértices, a malha tem ${nv})`); assada = null; }
    const cor = new Float32Array(this.c.length), luzes = new Float32Array(nv);
    for (let i = 0; i < nv; i++) {
      let L = assar ? this.l[i] : 1, br = 0;
      if (assada) {
        // o que tinha luz fixa bem clara (mostradores, visores) não escurece abaixo de um piso
        const piso = L >= 0.9 ? 0.6 * L : 0;
        luzes[i] = Math.max(piso, (assada[i * 3] + assada[i * 3 + 1] + assada[i * 3 + 2]) ** 2 / (585225) * LUZ_MAX);
        for (let k = 0; k < 3; k++) { const e = assada[i * 3 + k] / 255; cor[i * 3 + k] = Math.min(1, this.c[i * 3 + k] * Math.max(piso, e * e * LUZ_MAX) * exposicao); }
        continue;
      }
      if (L < 0) [L, br] = this.luz(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2], this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]);
      luzes[i] = L;
      for (let k = 0; k < 3; k++) cor[i * 3 + k] = Math.min(1, this.c[i * 3 + k] * L * exposicao + br);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    g.setAttribute('trama', atributoTrama(this.p, this.t, luzes, LUZ_MAX));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    // para a ferramenta que calcula a luz: cor de base e quais vértices têm luz própria
    if (globalThis.__assarLuz && assar) g.userData.luz = { base: Float32Array.from(this.c), fixa: Float32Array.from(this.l) };
    g.translate(dx, dy, 0);
    g.computeBoundingSphere();
    this.p = this.n = this.c = this.l = this.t = this.uv = null;      // a cabine guarda este objeto vivo: solta as listas
    return g;
  }
}

// Lê dados/luz/<carro>.bin: 4 bytes com o tamanho do cabeçalho, o cabeçalho em JSON
// ({ partes: { nome: [início, vértices] }, grade: { o, n, lado, bits: [início, bytes] } }) e
// os bytes. Devolve { nome: Uint8Array, ..., grade }.
export function lerLuzAssada(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const luz = { grade: { ...cab.grade, bits: new Uint8Array(buf, 4 + n + cab.grade.bits[0], cab.grade.bits[1]) } };
  for (const [nome, [ini, nv]] of Object.entries(cab.partes)) luz[nome] = new Uint8Array(buf, 4 + n + ini, nv * 3);
  return luz;
}

// ---------- texturas da cabine (desenhadas uma vez) ----------
const AW = 1024, AH = 1024;
const REG = {
  painel: [0, 0, 512, 160], interruptores: [512, 0, 256, 176], espelho: [768, 0, 256, 64], grade: [768, 64, 256, 64],
  faixa: [0, 176, 1024, 128], buzina: [0, 304, 128, 128], etiquetaE: [128, 304, 64, 64], gradeLateral: [192, 304, 96, 64],
  porta: [0, 512, 512, 316], pisante: [512, 512, 256, 160], carbono: [0, 840, 640, 150], medidores: [640, 840, 384, 128],
  carbonoLiso: [288, 304, 256, 128], chaves: [544, 304, 384, 96], placaPorta: [512, 512, 81, 160], disjuntores: [544, 400, 320, 112],
};
const uvDe = ([x, y, w, h]) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];

export function rotulo(g, txt, x, y, tam, cor = '#fff', peso = 'bold', alinhar = 'center') {
  g.fillStyle = cor; g.font = `${peso} ${tam}px Arial, Helvetica, sans-serif`;
  g.textAlign = alinhar; g.textBaseline = 'middle'; g.fillText(txt, x, y);
}

// conta-giros Stack de fundo preto e números brancos, 0 a 8 (x1000), vermelho a partir de 7.000
function contaGiros(g, cx, cy, R) {
  const ang = (rpm) => (-225 + 270 * rpm / 8000) * Math.PI / 180;
  g.fillStyle = '#030303'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  const aro = g.createLinearGradient(cx, cy - R, cx, cy + R);
  aro.addColorStop(0, '#4a4b4e'); aro.addColorStop(0.5, '#141415'); aro.addColorStop(1, '#303134');
  g.strokeStyle = aro; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, R - 2.5, 0, 7); g.stroke();
  const fundo = g.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
  fundo.addColorStop(0, '#1b1b1d'); fundo.addColorStop(1, '#0a0a0b');
  g.fillStyle = fundo; g.beginPath(); g.arc(cx, cy, R - 6, 0, 7); g.fill();
  g.strokeStyle = '#d4161e'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, R - 11, ang(7000), ang(8000)); g.stroke();
  g.strokeStyle = '#f2f2ee';
  for (let rpm = 0; rpm <= 8000; rpm += 250) {
    const a = ang(rpm), maior = rpm % 1000 === 0, medio = rpm % 500 === 0;
    const r0 = R - 7, r1 = r0 - (maior ? 11 : medio ? 7 : 4);
    g.lineWidth = maior ? 3 : medio ? 2 : 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    if (maior) rotulo(g, String(rpm / 1000), cx + Math.cos(a) * (R - 28), cy + Math.sin(a) * (R - 28), 18, rpm >= 7000 ? '#ff3a30' : '#f2f2ee');
  }
  rotulo(g, 'STACK', cx, cy - R * 0.36, 10, '#d8d8d4', 'bold italic');
  rotulo(g, 'RPM x 1000', cx, cy + R * 0.42, 8, '#a8a8a4');
  g.fillStyle = '#2a2a2c'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
}

// mostrador VDO pequeno: fundo preto, 240 graus; ponteiro fixo opcional
export function mostrador(g, cx, cy, R, ini, fim, passo, nome, valor = null, vermelhoDe = null) {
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

export function riscos(g, x, y, w, h, base, n, alfa, rng) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < n; i++) {
    const yy = y + rng() * h, c = rng() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${c},${c},${c},${alfa * rng()})`;
    g.fillRect(x + rng() * w * 0.3, yy, w * (0.4 + rng() * 0.7), 1);
  }
}

// trama de fibra de carbono (sarja 2x2) com verniz
function carbono(g, x, y, w, h, t = 5) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#0c0d0f'; g.fillRect(x, y, w, h);
  for (let j = 0; j * t < h; j++) for (let i = 0; i * t < w; i++) {
    const k = (i + j) % 4 < 2;
    const gr = k ? g.createLinearGradient(x + i * t, 0, x + (i + 1) * t, 0) : g.createLinearGradient(0, y + j * t, 0, y + (j + 1) * t);
    gr.addColorStop(0, k ? '#17181b' : '#0a0b0c'); gr.addColorStop(0.5, k ? '#33353a' : '#1b1c1f'); gr.addColorStop(1, k ? '#17181b' : '#0a0b0c');
    g.fillStyle = gr; g.fillRect(x + i * t, y + j * t, t, t);
  }
  const b = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  b.addColorStop(0, 'rgba(210,225,255,0.16)'); b.addColorStop(0.45, 'rgba(210,225,255,0.03)'); b.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = b; g.fillRect(x, y, w, h); g.restore();
}

export function parafuso(g, x, y, r = 3) {
  g.fillStyle = '#26272a'; g.beginPath(); g.arc(x, y, r + 1, 0, 7); g.fill();
  g.fillStyle = '#a9adb3'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = '#3a3c40'; g.beginPath(); g.arc(x, y, r * 0.45, 0, 7); g.fill();
}

function atlasCabine() {
  const cv = document.createElement('canvas'); cv.width = AW * 2; cv.height = AH * 2;
  const g = cv.getContext('2d'); g.scale(2, 2);
  let s = 12345; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  g.fillStyle = '#101011'; g.fillRect(0, 0, AW, AH);

  // painel de instrumentos (512 x 160 = 0,36 x 0,1125 m)
  {
    const [x, y, w, h] = REG.painel;
    carbono(g, x, y, w, h, 4);
    const sombra = g.createLinearGradient(0, y, 0, y + h);
    sombra.addColorStop(0, 'rgba(0,0,0,0.65)'); sombra.addColorStop(0.35, 'rgba(0,0,0,0.15)'); sombra.addColorStop(1, 'rgba(0,0,0,0)');
    contaGiros(g, x + 220, y + 74, 66);
    mostrador(g, x + 88, y + 104, 38, -1, 2, 1, 'TURBO bar', null, 1.6);
    // à direita do conta-giros: duas chaves no alto e a régua preta das luzes-espia
    for (const cx of [330, 372]) {
      g.fillStyle = '#050505'; g.beginPath(); g.arc(x + cx, y + 40, 9, 0, 7); g.fill();
      g.fillStyle = '#9a9da2'; g.beginPath(); g.arc(x + cx, y + 40, 6, 0, 7); g.fill();
      g.strokeStyle = '#d8dadd'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + cx, y + 40); g.lineTo(x + cx + 3, y + 30); g.stroke();
    }
    g.fillStyle = '#040405'; g.beginPath(); g.roundRect(x + 300, y + 76, 188, 26, 5); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1; g.beginPath(); g.roundRect(x + 300.5, y + 76.5, 187, 25, 5); g.stroke();
    [['#5a1010', 322], ['#5a3a08', 360], ['#0d4012', 398], ['#12305a', 436], ['#5a1010', 468]].forEach(([c, xx]) => { g.fillStyle = c; g.fillRect(x + xx - 9, y + 83, 18, 12); });
    rotulo(g, 'SUBARU TECNICA INTERNATIONAL', x + 394, y + 122, 7.5, '#c9a81a');
    g.fillStyle = sombra; g.fillRect(x, y, w, h);
  }
  // painel de interruptores de alumínio (256 x 176 = 0,24 x 0,165 m)
  {
    const [x, y, w, h] = REG.interruptores;
    carbono(g, x, y, w, h, 4);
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
      g.fillStyle = li ? ['#2a55d8', '#2a55d8', '#d8b020', '#c8201c', '#2a55d8'][k] : '#7d8085'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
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
  // painel do navegador: carbono, inscrição amarela, visor e teclado
  {
    const [x, y, w, h] = REG.carbono;
    carbono(g, x, y, w, h, 5);
    g.strokeStyle = '#050506'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    for (const px of [9, w / 2, w - 9]) for (const py of [9, h - 9]) parafuso(g, x + px, y + py, 2.6);
    g.save(); g.translate(x + 24, y + 30); g.fillStyle = '#f4c81a'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = 'italic 900 34px Georgia, "Times New Roman", serif'; g.fillText('555', 0, 0);
    g.font = '900 23px "Arial Black", Arial, sans-serif'; g.fillText('SUBARU RALLY TEAM', 74, 1); g.restore();
    // visor de cristal líquido e relógio (o computador de rali vai por cima, à direita)
    g.fillStyle = '#060607'; g.fillRect(x + 24, y + 58, 190, 70); g.fillStyle = '#6f7f3a'; g.fillRect(x + 32, y + 66, 174, 44);
    g.fillStyle = '#20280c'; g.font = 'bold 26px "Courier New", monospace'; g.textAlign = 'center'; g.fillText('SS 04', x + 119, y + 89);
    rotulo(g, 'STAGE', x + 119, y + 119, 9, '#c9ccd0');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      g.fillStyle = '#c9c6bd'; g.fillRect(x + 236 + i * 25, y + 60 + j * 23, 20, 17); rotulo(g, String((j * 4 + i + 1) % 10), x + 246 + i * 25, y + 69 + j * 23, 10, '#222');
    }
  }
  // carbono sem nada (forra a frente do painel) e a régua de chaves embaixo dos instrumentos
  {
    const [x, y, w, h] = REG.carbonoLiso;
    carbono(g, x, y, w, h, 5);
    g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    for (const [px, py] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) parafuso(g, x + px, y + py, 2.4);
  }
  {
    const [x, y, w, h] = REG.chaves;
    carbono(g, x, y, w, h, 5);
    g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ['HORN', 'W/WASH', 'WIPER', 'LIGHTS', 'SPOTS', 'IGN'].forEach((nome, k) => {
      const cx = x + 40 + k * 61, cy = y + 56;
      rotulo(g, nome, cx, cy - 28, 9.5, '#e8e8e4');
      g.fillStyle = '#050505'; g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill();
      g.fillStyle = k === 0 ? '#b9bdc3' : k === 5 ? '#b01018' : '#6f7277'; g.beginPath(); g.arc(cx, cy, k === 0 ? 9 : 6, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(cx + 2, cy + 12, 5, 8, 0, 0, 7); g.fill();
    });
  }
  // console de baixo: carbono com a fila de disjuntores de capa azul, chaves e a caixa cinza
  {
    const [x, y, w, h] = REG.disjuntores;
    carbono(g, x, y, w, h, 5);
    g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    for (let k = 0; k < 8; k++) {
      const cx = x + 30 + k * 26, cy = y + 30;
      g.fillStyle = '#050505'; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill();
      const gr = g.createRadialGradient(cx - 2, cy - 3, 1, cx, cy, 8); gr.addColorStop(0, '#9fb6ff'); gr.addColorStop(0.4, k === 5 ? '#c8a418' : '#2448c8'); gr.addColorStop(1, '#0a1440');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
    }
    for (let k = 0; k < 5; k++) {
      const cx = x + 36 + k * 34, cy = y + 78;
      g.fillStyle = '#050505'; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill(); g.fillStyle = '#8d9096'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      g.strokeStyle = '#d8dadd'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (k % 2 ? 4 : -3), cy + 12); g.stroke();
    }
    const cx = g.createLinearGradient(0, y + 20, 0, y + 96); cx.addColorStop(0, '#a4a8ad'); cx.addColorStop(1, '#6d7176');
    g.fillStyle = cx; g.fillRect(x + 236, y + 22, 66, 70); g.strokeStyle = '#2a2b2e'; g.lineWidth = 2; g.strokeRect(x + 236, y + 22, 66, 70);
    for (const [px, py] of [[242, 28], [296, 28], [242, 86], [296, 86]]) parafuso(g, x + px, y + py, 2);
  }
  // três mostradores do console
  {
    const [x, y, w, h] = REG.medidores;
    // moldura original do centro, pintada de cinza azulado: botão do aquecedor, tampa de carbono e botão vermelho
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#7d8a97'); gr.addColorStop(1, '#58636e');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x + 250, y + 70, 46, 0, 7); g.fill(); g.beginPath(); g.arc(x + 124, y + 70, 50, 0, 7); g.fill();
    g.fillStyle = '#16171a'; g.fillRect(x + 20, y + 26, 34, 60); g.fillStyle = '#2a4a8a'; g.fillRect(x + 24, y + 30, 26, 10);
    g.fillStyle = '#050505'; g.beginPath(); g.arc(x + 340, y + 64, 15, 0, 7); g.fill(); g.fillStyle = '#c01820'; g.beginPath(); g.arc(x + 340, y + 64, 10, 0, 7); g.fill();
  }
  // apoio de pés do navegador: alumínio furado
  {
    const [x, y, w, h] = REG.pisante;
    riscos(g, x, y, w, h, '#a9adb2', 500, 0.16, rng);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) {
      const px = x + 20 + i * 27, py = y + 18 + j * 31;
      g.fillStyle = '#e4e7ea'; g.beginPath(); g.arc(px + 1, py + 1, 10, 0, 7); g.fill(); g.fillStyle = '#0a0a0b'; g.beginPath(); g.arc(px, py, 9.4, 0, 7); g.fill();
    }
  }
  // retrovisor: cabine escura, vidro de trás claro, gaiola azul
  {
    const [x, y, w, h] = REG.espelho;
    g.fillStyle = '#16171a'; g.fillRect(x, y, w, h);
    const vid = g.createLinearGradient(0, y + 10, 0, y + 44);
    vid.addColorStop(0, '#8d9cab'); vid.addColorStop(0.6, '#b3bfca'); vid.addColorStop(0.8, '#5d6a4c'); vid.addColorStop(1, '#3d4434');
    g.fillStyle = vid; g.beginPath(); g.moveTo(x + 38, y + 10); g.lineTo(x + 218, y + 10); g.lineTo(x + 236, y + 46); g.lineTo(x + 20, y + 46); g.closePath(); g.fill();
    g.strokeStyle = '#163a8c';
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
    // anel de alumínio anodizado azul em volta do cubo, como no Momo dos carros da Prodrive
    g.strokeStyle = '#2346c8'; g.lineWidth = 15; g.beginPath(); g.arc(cx, cy, 40, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(160,190,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 46, 3.6, 5.6); g.stroke();
    g.fillStyle = '#050506'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
    g.fillStyle = '#c9ccd0';
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.arc(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, 2.5, 0, 7); g.fill(); }
  }
  // adesivo do extintor
  {
    const [x, y, w] = REG.etiquetaE, cx = x + w / 2, cy = y + w / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
    g.strokeStyle = '#d4141c'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 27, 0, 7); g.stroke();
    rotulo(g, 'E', cx, cy + 2, 36, '#d4141c');
  }
  // forro da porta: plástico preto moldado, maçaneta e rede de guardar capacete
  {
    const [x, y, w, h] = REG.porta;
    g.fillStyle = '#1b1b1d'; g.fillRect(x, y, w, h);
    for (let k = 0; k < 9000; k++) { const c = rng() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${c},${c},${c},${rng() * 0.07})`; g.fillRect(x + rng() * w, y + rng() * h, 1.5, 1.5); }
    const faixa = g.createLinearGradient(0, y, 0, y + 60); faixa.addColorStop(0, 'rgba(255,255,255,0.10)'); faixa.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = faixa; g.fillRect(x, y, w, 60);
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 62); g.lineTo(x + w, y + 56); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + 65); g.lineTo(x + w, y + 59); g.stroke();
    // nicho com a rede
    g.fillStyle = '#0b0b0c'; g.beginPath(); g.ellipse(x + 230, y + 150, 165, 66, 0, 0, 7); g.fill();
    g.save(); g.beginPath(); g.ellipse(x + 230, y + 150, 165, 66, 0, 0, 7); g.clip(); g.strokeStyle = 'rgba(70,70,74,0.9)'; g.lineWidth = 1.6;
    for (let k = -20; k < 40; k++) { g.beginPath(); g.moveTo(x + k * 15, y + 70); g.lineTo(x + k * 15 + 150, y + 230); g.moveTo(x + k * 15 + 150, y + 70); g.lineTo(x + k * 15, y + 230); g.stroke(); }
    g.restore();
    g.strokeStyle = '#38383b'; g.lineWidth = 4; g.beginPath(); g.ellipse(x + 230, y + 150, 165, 66, 0, 0, 7); g.stroke();
    // maçaneta
    g.fillStyle = '#070708'; g.beginPath(); g.ellipse(x + 440, y + 95, 44, 22, 0, 0, 7); g.fill(); g.fillStyle = '#4a4b50'; g.fillRect(x + 414, y + 89, 46, 9);
    g.fillStyle = '#c7ccd2'; g.fillRect(x + 414, y + 89, 46, 1.5);
    for (const [px, py] of [[14, 80], [498, 76], [14, 300], [256, 304], [498, 300]]) parafuso(g, x + px, y + py, 3);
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

// material da cabine com a textura de cada peça (js/trama.js)
export const texturizar = (m, forca = 1) => comTrama(m, LUZ_MAX, forca);

// brilho de tinta e metal: esfera de reflexo desenhada (não custa luz de cena)
export function materialBrilho() {
  const cvB = document.createElement('canvas'); cvB.width = cvB.height = 128;
  { const g = cvB.getContext('2d');
    const f = g.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, '#d8dde4'); f.addColorStop(0.42, '#c4c8ce'); f.addColorStop(0.52, '#6b6e73'); f.addColorStop(0.72, '#54565a'); f.addColorStop(1, '#8a8c90');
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    for (const [x, y, rx, ry, a] of [[50, 24, 34, 9, 0.95], [96, 52, 6, 22, 0.55], [26, 58, 5, 20, 0.4]]) {
      g.save(); g.translate(x, y); g.scale(rx, ry); const h2 = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      h2.addColorStop(0, `rgba(255,255,255,${a})`); h2.addColorStop(0.55, `rgba(255,255,255,${a * 0.7})`); h2.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = h2; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    } }
  const tB = new THREE.CanvasTexture(cvB); tB.colorSpace = THREE.SRGBColorSpace;
  const matBrilho = new THREE.MeshMatcapMaterial({ matcap: tB, vertexColors: true });
  // o brilho branco do verniz soma por cima da cor da tinta
  matBrilho.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;',
    'vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb * 1.7 + vec3(0.30) * smoothstep(0.62, 1.0, matcapColor.r);'); };
  return matBrilho;
}

/**
 * Monta a cabine. P: parâmetros do carro (lf, hcg, relacaoVolante).
 * Devolve { grupo, atualizar(carro, dt), olho } — olho no referencial do corpo.
 */
// luz: o que lerLuzAssada devolve para dados/luz/impreza_s3.bin (ou nada: luz da conta simples)
export function criarCabine(P, luz = null) {
  const lf = P.lf + AVANCO, h = P.hcg;
  gradeDaLuz(luz);
  const relacao = P.relacaoVolante || 6.5;
  const grupo = new THREE.Group();
  const M = new Montador(false, luzCabine, TRAMAS);
  const T = new Montador(true, luzCabine, {}, TRAMA.painel);
  const B = new Montador(false, luzCabine, TRAMAS_BRILHO, TRAMA.metal);          // tinta e metal com brilho (gaiola, alavancas)
  B.fino = false;
  const atlas = atlasCabine();
  const dirZ0 = V(0, 0, 1);

  // ---------- painel do GC8 ----------
  const baixo = [[-1.03, 0.63], [-0.90, 0.585], [-0.70, 0.60], [-0.66, 0.88], [-0.67, 0.905]];
  const traseira = [[-1.093, 0.82], [-1.085, 0.72], [-1.06, 0.66]];
  // lado do navegador e centro: alto arredondado
  const perfilPainel = [...baixo, [-0.80, 0.921], [-0.92, 0.937], [-1.00, 0.942], [-1.045, 0.937], [-1.075, 0.921], [-1.090, 0.893], ...traseira];
  M.extrudar(perfilPainel, -0.765, ZCAP - LCAP, COR.painel);
  // lado do piloto: desce atrás do painel de instrumentos (a capelinha cobre)
  const perfilPiloto = [...baixo, [-0.80, 0.921], [-0.90, 0.932], [-0.995, 0.932], [-1.040, 0.872], [-1.088, 0.870], [-1.093, 0.84], ...traseira];
  M.extrudar(perfilPiloto, ZCAP - LCAP, ZCAP + LCAP, COR.painel);
  M.extrudar(perfilPainel, ZCAP + LCAP, 0.765, COR.painel);

  // tampo do painel até a base do para-brisa. Sem ele o painel acabava 8 cm antes do vidro e
  // 5 cm abaixo dele, e o olhar passava por baixo do capô (via-se o chão entre o painel e o
  // capô). A base do vidro, medida na malha da carroceria, fica em Y 0,951 e X = -0,458 - 0,22 Z²
  // (no referencial do corpo); o tampo sobe de leve do painel até 1 cm abaixo dela.
  {
    const baseVidro = (z) => -0.458 - AVANCO - 0.22 * Math.min(Math.abs(z), 0.62) ** 2;
    const zs = [-0.765, -0.70, -0.62, -0.54, -0.46, -0.38, -0.30, -0.22, -0.14, -0.07, 0];
    for (let i = zs.length - 2; i >= 0; i--) zs.push(-zs[i]);
    const ponto = (z, t) => {
      const xf = baseVidro(z) - 0.012;
      return V(-0.80 + (xf + 0.80) * t, 0.923 + 0.025 * t + 0.006 * t * (1 - t), z);
    };
    const luzTampo = (a, b) => {
      const m = a.clone().add(b).multiplyScalar(0.5);
      return luzCabine(m.x, Math.max(m.y, 0.94), m.z, 0, 1, 0)[0];        // o tampo pega a luz do para-brisa
    };
    const ts = [0, 0.35, 0.7, 1];
    for (let i = 0; i < zs.length - 1; i++) {
      for (let k = 0; k < ts.length - 1; k++) {
        const a = ponto(zs[i], ts[k]), b = ponto(zs[i + 1], ts[k]), c = ponto(zs[i + 1], ts[k + 1]), d = ponto(zs[i], ts[k + 1]);
        M.quad(a, b, c, d, COR.painelTopo, V(0, 1, 0), luzTampo(a, c));
      }
    }
    // desembaçador: fendas escuras perto do vidro
    for (const [z0, z1] of [[-0.60, -0.10], [0.10, 0.60]]) {
      const n = 10;
      for (let k = 0; k < n; k++) {
        const za = z0 + (z1 - z0) * k / n, zb = z0 + (z1 - z0) * (k + 1) / n;
        const up = V(0, 0.0015, 0);
        M.quad(ponto(za, 0.66).add(up), ponto(zb, 0.66).add(up), ponto(zb, 0.80).add(up), ponto(za, 0.80).add(up), 0x050506, V(0, 1, 0), 0.5);
      }
    }
  }
  M.caixa(0.006, 0.125, 0.40, new THREE.Matrix4().makeTranslation(-1.094, 0.785, -0.43), COR.painel, 0.003);
  // friso e emenda ao longo do painel
  M.caixa(0.004, 0.003, 0.60, new THREE.Matrix4().makeTranslation(-1.0905, 0.905, -0.46), 0x0a0a0b, 0.001);

  // console central (saídas de ar em cima, interruptores no meio)
  const perfilConsole = [[-1.20, 0.47], [-0.95, 0.47], [-0.85, 0.80], [-0.95, 0.915], [-1.05, 0.915], [-1.085, 0.903], [-1.108, 0.882],
    [-1.118, 0.80], [-1.138, 0.66], [-1.17, 0.55], [-1.20, 0.50]];
  M.extrudar(perfilConsole, -0.145, 0.145, COR.console);
  // túnel até o banco de trás, pintado
  M.extrudar([[-2.05, 0.22], [-1.15, 0.22], [-1.15, 0.47], [-1.30, 0.485], [-2.05, 0.485]], -0.125, 0.125, COR.azul);

  // capelinha dos instrumentos: arco puxado de X -0,88 até a aba em -1,105
  {
    // arco largo e liso (meia elipse), como a capela acolchoada do GC8
    const sec = [];
    for (let k = 0; k <= 20; k++) { const a = Math.PI * (1 - k / 20); sec.push([ZCAP + LCAP * Math.cos(a), 0.895 + 0.147 * Math.sin(a)]); }
    const nrm = sec.map((p, i) => {
      const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)];
      let nz = b[1] - a[1], ny = -(b[0] - a[0]);
      const l = Math.hypot(nz, ny); nz /= l; ny /= l;
      if (nz * (p[0] - ZCAP) + ny * (p[1] - 0.85) < 0) { nz = -nz; ny = -ny; }
      return [nz, ny];
    });
    const Xf = -0.88, Xl = (z) => -1.108 + 0.024 * ((z - ZCAP) / LCAP) ** 2, e = 0.005;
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

  // borda grossa e redonda da capela
  {
    const pts = [];
    for (let k = 0; k <= 20; k++) { const a = Math.PI * (1 - k / 20), z = ZCAP + LCAP * Math.cos(a); pts.push([-1.106 + 0.024 * ((z - ZCAP) / LCAP) ** 2, 0.893 + 0.147 * Math.sin(a), z]); }
    M.tubo(pts, 0.0105, COR.capela, 44, 8);
  }
  // saídas do desembaçador: ovais com aro claro nos cantos do tampo
  for (const z of [-0.64, 0.655]) {
    M.geo(new THREE.CircleGeometry(0.026, 20).rotateX(-Math.PI / 2).scale(1, 1, 1.75), new THREE.Matrix4().makeTranslation(-0.815, 0.9285, z), 0x040405, 0.3);
    B.geo(new THREE.TorusGeometry(0.026, 0.0035, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 1.75), new THREE.Matrix4().makeTranslation(-0.815, 0.929, z), 0x8a8d92);
  }
  // tampo de carbono envernizado no lado do navegador
  T.placa(V(-0.985, 0.9445, -0.44), dirZ0, V(1, 0, 0), 0.56, 0.16, uvDe(REG.carbonoLiso), 0.8);

  // ---------- painel de instrumentos, interruptores e saídas de ar ----------
  const vPainel = V(OLHO[0] - PAINEL.c[0], OLHO[1] - PAINEL.c[1], 0).normalize();   // normal: olha para o piloto
  const cimaPainel = V(-vPainel.y, vPainel.x, 0).multiplyScalar(-1);
  if (cimaPainel.y < 0) cimaPainel.negate();
  const dirZ = V(0, 0, 1);
  const cPainel = V(...PAINEL.c);
  T.placa(cPainel, dirZ, cimaPainel, PAINEL.w, PAINEL.h, uvDe(REG.painel), 0.95);
  // aros em volta dos mostradores: preto no conta-giros Stack, cromados nos VDO
  {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), vPainel);
    for (const [dz, dy, r, cor] of [[TACO.dz, TACO.dy, TACO.r + 0.0006, 0x1c1d20], [TURBO.dz, TURBO.dy, TURBO.r + 0.0004, 0x26272a]]) {
      const c = cPainel.clone().addScaledVector(dirZ, dz).addScaledVector(cimaPainel, dy).addScaledVector(vPainel, 0.0025);
      B.geo(new THREE.TorusGeometry(r, dz === TACO.dz ? 0.0034 : 0.0024, 6, dz === TACO.dz ? 40 : 28), new THREE.Matrix4().compose(c, q, UM), cor);
    }
  }
  // interruptores no console, um pouco à frente da face
  const nCons = V(-0.99, 0.14, 0).normalize();
  const cimaCons = V(nCons.y, -nCons.x, 0); if (cimaCons.y < 0) cimaCons.negate();
  const yI = 0.700, aI = 0.150;
  T.placa(V(-1.135, yI, 0).addScaledVector(nCons, 0.004), dirZ, cimaCons, 0.24, aI, uvDe(REG.interruptores), 0.95);
  M.caixa(0.012, aI + 0.008, 0.248, new THREE.Matrix4().compose(V(-1.132, yI, 0), new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), nCons.clone().negate()), UM), 0x101113, 0.002);
  for (let li = 0; li < 2; li++) for (let k = 0; k < 5; k++) {
    const zz = -0.12 + (30 + k * 49) / 256 * 0.24, yy = yI + aI / 2 - (42 + li * 56) / 176 * aI;
    const base = V(-1.135, yy, zz).addScaledVector(nCons, 0.006);
    const ponta = base.clone().addScaledVector(nCons, 0.016).addScaledVector(cimaCons, k % 3 ? 0.008 : -0.008);
    B.barra(base.toArray(), base.clone().addScaledVector(nCons, 0.004).toArray(), 0.0042, 0x8d9198, 6);
    B.barra(base.toArray(), ponta.toArray(), 0.0019, 0xd4d7dc, 6, 0.0026);
  }
  // parte de baixo do console: placa larga de carbono com os disjuntores, descendo até o túnel
  {
    const cima = V(0.28, 0.96, 0).normalize(), n = V(-0.96, 0.28, 0);
    M.caixa(0.012, 0.150, 0.300, new THREE.Matrix4().compose(V(-1.160, 0.575, 0), new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), n.clone().negate()), UM), 0x0c0d0f, 0.003);
    T.placa(V(-1.160, 0.575, 0).addScaledVector(n, 0.0068), dirZ, cima, 0.292, 0.142, uvDe(REG.disjuntores), 0.6);
  }
  // moldura das saídas de ar (cantos redondos), lâminas de verdade e os três mostradores
  const cimaVent = V(0.10, 0.995, 0);
  for (const z of [-0.066, 0.066]) {
    M.caixa(0.012, 0.062, 0.126, new THREE.Matrix4().makeTranslation(-1.112, 0.868, z), COR.moldura, 0.006);
    M.caixa(0.004, 0.047, 0.108, new THREE.Matrix4().makeTranslation(-1.1175, 0.868, z), 0x050506, 0.001);
    for (let k = 0; k < 5; k++) M.caixa(0.010, 0.0028, 0.106, new THREE.Matrix4().makeRotationZ(0.35).setPosition(-1.1195, 0.850 + k * 0.009, z), 0x47474a, 0.001);
    for (const dz of [-0.027, 0, 0.027]) M.caixa(0.004, 0.046, 0.003, new THREE.Matrix4().makeTranslation(-1.1165, 0.868, z + dz), 0x2f2f31, 0.001);
  }
  T.placa(V(-1.1235, 0.8065, 0), dirZ, cimaVent, 0.168, 0.056, uvDe(REG.medidores), 0.6);
  B.barra([-1.1245, 0.8065, 0.030], [-1.142, 0.8085, 0.030], 0.0205, 0xb4b8be, 18, 0.018);       // botão do aquecedor
  B.barra([-1.1245, 0.8065, -0.025], [-1.150, 0.8095, -0.025], 0.0225, 0x17181b, 18, 0.021);     // tampa redonda de carbono
  // lado do navegador: saída de ar deitada; lado do piloto: saída em pé, de moldura redonda
  M.caixa(0.010, 0.068, 0.098, new THREE.Matrix4().makeTranslation(-1.090, 0.865, -0.655), 0x2a2a2b, 0.004);
  T.placa(V(-1.0965, 0.865, -0.655), dirZ, cimaVent, 0.085, 0.056, uvDe(REG.gradeLateral), 0.55);
  {
    const z = 0.693;
    M.caixa(0.014, 0.128, 0.088, new THREE.Matrix4().makeTranslation(-1.090, 0.815, z), 0x202021, 0.014);
    M.caixa(0.004, 0.104, 0.066, new THREE.Matrix4().makeTranslation(-1.0965, 0.815, z), 0x040405, 0.006);
    for (let k = 0; k < 7; k++) M.caixa(0.011, 0.0030, 0.064, new THREE.Matrix4().makeRotationZ(0.35).setPosition(-1.0985, 0.773 + k * 0.014, z), 0x3c3c3f, 0.001);
    M.caixa(0.005, 0.100, 0.004, new THREE.Matrix4().makeTranslation(-1.0975, 0.815, z), 0x2c2c2e, 0.001);
  }
  // frente do painel forrada de carbono, como nos carros de 1993: a ponta do lado da porta do
  // piloto (em volta da saída de ar) e a régua de chaves embaixo dos instrumentos
  {
    const cima = V(0.06, 0.998, 0).normalize(), fr = V(-0.998, 0.06, 0);
    T.placa(V(-1.0935, 0.800, -0.705), dirZ, cima, 0.11, 0.205, uvDe(REG.carbonoLiso), 0.6);
    T.placa(V(-1.094, 0.795, ZCAP - 0.01), dirZ, cima, 0.40, 0.100, uvDe(REG.chaves), 0.6);
    for (let k = 0; k < 6; k++) {
      const base = V(-1.094, 0.795 - 0.008, ZCAP - 0.01 - 0.20 + (40 + k * 61) / 384 * 0.40).addScaledVector(fr, 0.002);
      if (k === 0) { B.barra(base.toArray(), base.clone().addScaledVector(fr, 0.007).toArray(), 0.0085, 0xb9bdc3, 12); continue; }
      B.barra(base.toArray(), base.clone().addScaledVector(fr, 0.004).toArray(), 0.0046, k === 5 ? 0xb01018 : 0x8d9198, 6);
      B.barra(base.toArray(), base.clone().addScaledVector(fr, 0.017).addScaledVector(cima, k % 2 ? 0.007 : -0.007).toArray(), 0.0019, 0xd4d7dc, 6, 0.0027);
    }
  }
  // extintor vermelho no assoalho do navegador, com cinta e bico
  B.barra([-1.20, 0.292, -0.56], [-1.20, 0.292, -0.24], 0.058, 0xa80f16, 16);
  B.geo(new THREE.SphereGeometry(0.058, 14, 8), new THREE.Matrix4().makeTranslation(-1.20, 0.292, -0.24), 0xa80f16);
  M.barra([-1.20, 0.292, -0.24], [-1.20, 0.292, -0.175], 0.018, 0x101011, 8);
  for (const z of [-0.47, -0.33]) B.barra([-1.20, 0.292, z - 0.008], [-1.20, 0.292, z + 0.008], 0.0605, 0x9a9da2, 16);
  // chapa de alumínio furado ao pé da coluna, do lado da porta do piloto
  T.com(TRAMA.metal).placa(V(-0.93, 0.50, 0.752), V(-1, 0, 0), V(-0.26, 0.966, 0), 0.105, 0.21, uvDe(REG.placaPorta), 0.55);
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
    B.caixa(0.085, 0.075, 0.22, m, 0x15161a, 0.014);
    const pe = cubo.clone().addScaledVector(eixo, -0.115);
    M.barra([pe.x, pe.y - 0.01, pe.z + 0.035], [pe.x - 0.012, pe.y - 0.045, pe.z + 0.150], 0.0075, 0x0c0c0d, 8, 0.0095);
  }
  // luz de troca sobre a aba da capelinha
  const cLuz = V(-1.085, 1.04, 0.36);
  M.barra([-1.075, 1.026, 0.36], cLuz.toArray(), 0.015, COR.preto, 10);

  // ---------- câmbio e freio de mão ----------
  // alavanca alta de haste preta e bola preta, coifa de borracha sanfonada
  for (let k = 0; k < 5; k++) M.barra([-1.28, 0.482 + k * 0.014, 0.012], [-1.28, 0.496 + k * 0.014, 0.012], 0.066 - k * 0.010, 0x67655f, 16, 0.056 - k * 0.010);
  B.barra([-1.28, 0.54, 0.012], [-1.335, 0.85, 0.026], 0.0080, 0x1c1d20, 8);
  B.barra([-1.330, 0.822, 0.0248], [-1.334, 0.846, 0.0258], 0.011, 0x9a9da2, 8);              // porca sob a bola
  B.geo(new THREE.SphereGeometry(0.026, 14, 10), new THREE.Matrix4().makeTranslation(-1.338, 0.868, 0.027), 0x0d0d0e);
  // freio de mão: alavanca comprida cromada, deitada entre os bancos, com cilindro hidráulico
  M.caixa(0.10, 0.03, 0.05, new THREE.Matrix4().makeTranslation(-1.62, 0.50, 0.105), COR.aco, 0.006);
  B.barra([-1.70, 0.525, 0.105], [-1.60, 0.525, 0.105], 0.016, 0xb89a4a, 10);
  B.barra([-1.62, 0.515, 0.105], [-1.40, 0.585, 0.098], 0.0095, 0xc9ccd0, 10);
  M.barra([-1.41, 0.582, 0.0985], [-1.31, 0.614, 0.095], 0.0150, 0x0e0e0f, 10);
  B.geo(new THREE.SphereGeometry(0.0150, 10, 6), new THREE.Matrix4().makeTranslation(-1.31, 0.614, 0.095), 0x0e0e0f);

  const gBanco = geometriaPronta(PARTES.banco);
  // ---------- assoalho, parede corta-fogo, portas, colunas, teto ----------
  M.quad(V(-0.70, 0.22, -0.78), V(-2.2, 0.22, -0.78), V(-2.2, 0.22, 0.78), V(-0.70, 0.22, 0.78), COR.azul, V(0, 1, 0));
  M.quad(V(-0.71, 0.22, -0.78), V(-0.71, 0.62, -0.78), V(-0.71, 0.62, 0.78), V(-0.71, 0.22, 0.78), COR.azul, V(-1, 0, 0));
  for (const s of [1, -1]) {
    const z = s * 0.768, dentro = V(0, 0, -s);
    // painel lateral sob o painel e forro da porta
    M.quad(V(-0.70, 0.22, z), V(-1.0, 0.22, z), V(-1.0, 0.93, z), V(-0.70, 0.90, z), COR.azul, dentro);
    T.com(TRAMA.plastico).placa(V(-1.50, 0.62, z - s * 0.002), V(s > 0 ? -1 : 1, 0, 0), V(0, 1, 0), 1.0, 0.62, uvDe(REG.porta), 0.55);
    // borda da janela (borracha) e soleira
    M.caixa(1.25, 0.022, 0.05, new THREE.Matrix4().makeTranslation(-1.42, 0.925, s * 0.745), COR.borracha, 0.006);
    // coluna A por dentro (chapa pintada) com a faixa preta do vidro
    const b0 = V(-0.590, 0.903, s * 0.750), t0 = V(-1.215, 1.318, s * 0.575);
    const b1 = V(-0.700, 0.930, s * 0.775), t1 = V(-1.31, 1.325, s * 0.600);
    M.quad(b0, t0, t1, b1, COR.azul, V(-0.3, -0.2, -s));
    const f0 = V(-0.592, 0.905, s * 0.725), f1 = V(-1.217, 1.320, s * 0.552);
    M.quad(b0, t0, f1, f0, 0x050506, V(-0.538, -0.843, 0), 0.6);
    // gaiola: perna da coluna A, trilho do teto e barras da porta
    B.tubo([[-0.70, 0.24, s * 0.700], [-0.72, 0.80, s * 0.708], [-0.745, 0.93, s * 0.700], [-0.80, 0.995, s * 0.682],
      [-1.06, 1.165, s * 0.612], [-1.23, 1.275, s * 0.560], [-1.34, 1.298, s * 0.538], [-1.62, 1.312, s * 0.530], [-1.98, 1.304, s * 0.520]], 0.0195, COR.azul, 52, 12);
    B.barra([-0.80, 0.80, s * 0.700], [-1.97, 0.42, s * 0.69], 0.0195, COR.azul, 12);
    B.barra([-0.80, 0.44, s * 0.700], [-1.97, 0.80, s * 0.69], 0.0195, COR.azul, 12);
    // chapa de reforço com dois furos de cada lado no cruzamento do X
    for (const [dx, dy] of [[-0.085, 0.006], [0.085, 0.006]]) {
      B.caixa(0.19, 0.105, 0.004, new THREE.Matrix4().makeTranslation(-1.385 + dx * 1.15, 0.62, s * 0.6945), COR.azul, 0.001);
      for (const fx of [-0.03, 0.03]) M.barra([-1.385 + dx * 1.15 + fx, 0.62, s * 0.6945 - s * 0.0030], [-1.385 + dx * 1.15 + fx, 0.62, s * 0.6945 - s * 0.0032], 0.019, 0x04060c, 14);
    }
    B.barra([-1.98, 0.23, s * 0.69], [-1.98, 0.92, s * 0.67], 0.0195, COR.azul, 12);
    B.barra([-1.98, 0.92, s * 0.67], [-1.98, 1.304, s * 0.520], 0.0195, COR.azul, 12);
    B.geo(new THREE.SphereGeometry(0.0195, 12, 8), new THREE.Matrix4().makeTranslation(-1.98, 1.304, s * 0.520), COR.azul);
    B.barra([-1.98, 1.300, s * 0.510], [-2.66, 0.72, s * 0.56], 0.0195, COR.azul, 12);        // escora de trás
    B.barra([-1.98, 1.290, s * 0.50], [-1.98, 0.40, s * -0.62], 0.0175, COR.azul, 12);         // X do arco principal
    B.barra([-1.98, 1.300, s * 0.50], [-2.62, 0.74, s * -0.54], 0.0160, COR.azul, 10);         // X atrás
    // chapas furadas de reforço na emenda do arco com o teto
    B.caixa(0.10, 0.004, 0.05, new THREE.Matrix4().makeTranslation(-1.90, 1.318, s * 0.50), COR.azul, 0.001);
    // banco de concha com cintos (o mesmo nos dois lados)
    M.pronta(gBanco, new THREE.Matrix4().makeTranslation(-1.66, 0.34, s * 0.36));
    B.barra([-1.70, 0.505, s * 0.36], [-1.675, 0.525, s * 0.36], 0.032, 0x9a9da2, 16);          // fivela central
    M.caixa(0.42, 0.03, 0.03, new THREE.Matrix4().makeTranslation(-1.62, 0.32, s * 0.36 + 0.19), 0x3a3c40, 0.004);
    M.caixa(0.42, 0.03, 0.03, new THREE.Matrix4().makeTranslation(-1.62, 0.32, s * 0.36 - 0.19), 0x3a3c40, 0.004);
  }
  B.barra([-1.98, 0.93, -0.67], [-1.98, 0.93, 0.67], 0.0175, COR.azul, 12);                    // barra dos cintos
  // apoio de pés do navegador
  T.com(TRAMA.metal).placa(V(-0.93, 0.40, -0.40), dirZ, V(0.55, 0.835, 0).normalize(), 0.44, 0.27, uvDe(REG.pisante), 0.55);
  // borda do teto, barra do para-brisa e teto
  M.caixa(0.13, 0.026, 0.98, new THREE.Matrix4().makeTranslation(-1.295, 1.320, 0), COR.azul, 0.01);
  B.barra([-1.32, 1.292, -0.545], [-1.32, 1.292, 0.545], 0.0195, COR.azul, 12);
  B.barra([-1.98, 1.304, -0.52], [-1.98, 1.304, 0.52], 0.0195, COR.azul, 12);
  // teto com forro preto, caixa dos respiros e luz de leitura
  M.quad(V(-1.33, 1.338, -0.50), V(-1.33, 1.338, 0.50), V(-2.08, 1.338, 0.50), V(-2.08, 1.338, -0.50), 0x1a1b1d, V(0, -1, 0));
  for (const s of [1, -1]) {
    M.caixa(0.74, 0.030, 0.075, new THREE.Matrix4().makeTranslation(-1.61, 1.318, s * 0.515), 0x17181a, 0.008);      // travessa lateral do teto
    M.caixa(0.20, 0.035, 0.22, new THREE.Matrix4().makeTranslation(-1.46, 1.326, s * 0.26), 0x111214, 0.008); }

  // ---------- retrovisor largo, faixa do para-brisa, palhetas ----------
  let espelho = null;
  {
    const c = V(-1.200, 1.258, 0.0);
    const n = V(OLHO[0], OLHO[1], OLHO[2]).sub(c).normalize();
    // o espelho mira o meio do caminho entre o olho e o vidro de trás
    const atras = V(-3.0, 1.2, 0).sub(c).normalize();
    const nm = n.clone().add(atras).normalize();
    const xm = V(0, 1, 0).cross(nm).normalize().negate(), ym = nm.clone().cross(xm).normalize().negate();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xm.clone().negate(), ym, nm));
    M.caixa(0.265, 0.066, 0.026, new THREE.Matrix4().compose(c.clone().addScaledVector(nm, -0.016), q, UM), COR.preto, 0.011);
    T.com(TRAMA.nada).placa(c.clone(), xm.clone().negate(), ym, 0.247, 0.054, uvDe(REG.espelho), 0.85);
    M.barra([c.x - 0.01, c.y + 0.028, 0], [-1.235, 1.318, 0], 0.007, COR.preto, 6);
    // vidro com a imagem ao vivo: a Imagem desenha a vista de trás (do espelho para o vidro
    // traseiro, como o olho do piloto rebatido) numa textura pequena e liga aqui
    const vidroEsp = new THREE.Mesh(new THREE.PlaneGeometry(0.247, 0.054), new THREE.MeshBasicMaterial({ color: 0xb4b8bc }));
    vidroEsp.position.set(lf + c.x, c.y - h, c.z).addScaledVector(nm, 0.0012);
    vidroEsp.quaternion.copy(q);
    vidroEsp.visible = false;
    grupo.add(vidroEsp);
    espelho = { malha: vidroEsp, pos: V(lf + c.x, c.y - h, c.z), alvo: V(lf - 3.0, 1.2 - h, 0), fov: 9.5, aspecto: 0.247 / 0.054, perto: 0.03 };
  }
  {
    // faixa: segue o vidro de 1,24 a 1,34 de altura (o alto some atrás da borda do teto)
    const P0 = (t) => [-0.515 - 0.685 * t, 0.92 + 0.432 * t];
    const ta = 0.875, tb = 1.03, la = 0.53, lb = 0.49;
    const [xa, ya] = P0(ta), [xb, yb] = P0(tb);
    const [u0, v0, u1, v1] = uvDe(REG.faixa);
    const nF = V(-0.538, -0.843, 0);
    const vs = [[V(xa, ya, -la), [u0, v0]], [V(xa, ya, la), [u1, v0]], [V(xb, yb, lb), [u1, v1]], [V(xb, yb, -lb), [u0, v1]]];
    // de dentro, a esquerda de quem olha é Z negativo
    const ordem = V().subVectors(vs[1][0], vs[0][0]).cross(V().subVectors(vs[2][0], vs[0][0])).dot(nF) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    T.trama = TRAMA.nada;
    for (const k of ordem) T.vert(vs[k][0], nF, 0xffffff, vs[k][1], 0.9);
    T.trama = null;
  }
  // ---------- Coralba e luz de mapa no lado do navegador ----------
  const yPc = V(0.40, 0.917, 0).normalize(), nPc = V(0, 0, 1).cross(yPc);
  const qPc = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), yPc, nPc));
  const cPc = V(-1.098, 0.868, -0.435);
  M.caixa(0.566, 0.137, 0.030, new THREE.Matrix4().compose(cPc.clone().addScaledVector(nPc, -0.016), qPc, UM), 0x0c0d0f, 0.006);
  T.placa(cPc.clone(), V(0, 0, 1), yPc, 0.56, 0.131, uvDe(REG.carbono), 0.95);
  const cCor = cPc.clone().addScaledVector(V(0, 0, 1), 0.175).addScaledVector(yPc, -0.018);
  const yCor = yPc, nCor = nPc;
  M.caixa(0.176, 0.074, 0.010, new THREE.Matrix4().compose(cCor.clone().addScaledVector(nCor, 0.002), qPc, UM), 0x08080a, 0.003);
  M.tubo([[-0.94, 0.955, -0.62], [-0.97, 1.02, -0.62], [-1.02, 1.06, -0.58], [-1.06, 1.065, -0.54]], 0.006, 0x18191b, 10, 6);
  M.barra([-1.05, 1.065, -0.545], [-1.09, 1.055, -0.525], 0.014, 0x18191b, 10);
  const coralba = telaCoralba();
  const matCoralba = new THREE.MeshBasicMaterial({ map: coralba.textura, color: 0xb0b0b0 });
  const gCor = new Montador(true);
  gCor.placa(cCor.clone().addScaledVector(nCor, 0.0078), V(0, 0, 1), yCor, 0.164, 0.0615, [0, 0, 1, 1], 1);

  // ---------- malhas ----------
  const matCabine = texturizar(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const matTex = texturizar(new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas }));
  const matBrilho = texturizar(materialBrilho(), 0.3);
  const exposicao = 1.0;
  const corpo = new THREE.Mesh(M.geometria(lf, -h, exposicao, true, luz?.M), matCabine);
  const placas = new THREE.Mesh(T.geometria(lf, -h, exposicao, true, luz?.T), matTex);
  const telaCor = new THREE.Mesh(gCor.geometria(lf, -h, 1), matCoralba);
  const brilho = new THREE.Mesh(B.geometria(lf, -h, 1.25, true, luz?.B), matBrilho);
  corpo.name = 'luz:M'; placas.name = 'luz:T'; brilho.name = 'luz:B';
  grupo.add(corpo, placas, brilho, telaCor);

  // ---------- volante (gira com a direção, luz da cena) ----------
  const W = new Montador(false, luzCabine, TRAMAS);
  const Rv = 0.175, prato = 0.065;
  W.geo(new THREE.TorusGeometry(Rv, 0.0162, 12, 64), new THREE.Matrix4().makeTranslation(0, 0, prato), COR.camurca, 1);
  // empunhaduras mais grossas e costura do aro
  for (const a0 of [0.25, Math.PI - 0.95]) W.geo(new THREE.TorusGeometry(Rv, 0.0182, 10, 16, 0.7).rotateZ(a0), new THREE.Matrix4().makeTranslation(0, 0, prato), COR.camurca, 1);
  for (let k = 0; k < 72; k++) {
    const a = k / 72 * Math.PI * 2;
    W.caixa(0.007, 0.0014, 0.0014, new THREE.Matrix4().makeRotationZ(a).setPosition(Math.cos(a) * (Rv - 0.0172), Math.sin(a) * (Rv - 0.0172), prato), 0x55555a, 0.0003);
  }
  // três raios de alumínio preto com rasgo, presos no aro
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const r0 = 0.030, r1 = Rv - 0.010, comp = Math.hypot(r1 - r0, prato), incl = Math.atan2(prato, r1 - r0), wR = a === -Math.PI / 2 ? 0.034 : 0.044;
    const s = new THREE.Shape(); s.moveTo(-comp / 2, -wR * 0.62); s.quadraticCurveTo(0, -wR * 0.36, comp / 2, -wR * 0.62); s.lineTo(comp / 2, wR * 0.62); s.quadraticCurveTo(0, wR * 0.36, -comp / 2, wR * 0.62); s.closePath();
    const f = new THREE.Path(); f.absellipse(0.008, 0, comp * 0.24, wR * 0.17, 0, Math.PI * 2, true); s.holes.push(f);
    const gR = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 14 });
    const meio = V(Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, prato / 2);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -incl, 0)));
    W.geo(gR, new THREE.Matrix4().compose(meio, q, UM), COR.raio, 1);
  }
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.5; W.geo(new THREE.CylinderGeometry(0.0036, 0.0036, 0.006, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.051, Math.sin(a) * 0.051, 0.012), 0xa9adb3, 1); }
  W.geo(new THREE.CylinderGeometry(0.058, 0.060, 0.010, 28).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0.004), 0x232427, 1);
  W.geo(new THREE.CylinderGeometry(0.044, 0.046, 0.034, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0.0), 0x141416, 1);
  W.geo(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, -0.045), COR.aco, 1);
  const gVol = W.geometria(0, 0, 1, false);
  const matVol = texturizar(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.6);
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
    espelho,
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
