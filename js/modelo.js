// Modelo 3D do Subaru Impreza sedã (GC8) de rali, leve: a carroceria é uma
// malha só, feita por seções transversais ao longo do carro (com as caixas de
// roda), e os detalhes são juntados numa segunda malha. Cerca de 1.500
// triângulos e 14 chamadas de desenho no total. Medidas da ficha: 4,34 x 1,69
// x 1,405 m, entre-eixos 2,52 m, balanço dianteiro 0,88 m e traseiro 0,94 m.

import * as THREE from 'three';
import { texDecalques, texAro } from './texturas.js';

const AZUL = 0x1546b0, PRETO = 0x111214;

// Perfil de cima (capô, para-brisa, teto, tampa traseira). X a partir do eixo
// dianteiro, para a frente positivo; alturas a partir do chão. Cada linha:
// X, y do centro (P5), [z, y] da borda do teto ou capô (P4) e [z, y] do ombro
// ou linha de cintura (P3).
const TOPO = [
  [0.88, 0.62, [0.58, 0.60], [0.66, 0.52]],     // alto do para-choque
  [0.80, 0.70, [0.72, 0.68], [0.80, 0.62]],     // frente do capô
  [0.42, 0.76, [0.78, 0.745], [0.845, 0.70]],
  [0.00, 0.815, [0.80, 0.80], [0.85, 0.77]],
  [-0.62, 0.90, [0.80, 0.885], [0.845, 0.875]], // base do para-brisa
  [-1.38, 1.385, [0.63, 1.355], [0.84, 0.93]],  // topo do para-brisa
  [-2.40, 1.38, [0.63, 1.35], [0.84, 0.955]],   // fim do teto
  [-2.98, 1.04, [0.78, 1.02], [0.84, 0.965]],   // base do vidro traseiro
  [-3.32, 1.01, [0.76, 0.99], [0.82, 0.95]],
  [-3.40, 0.92, [0.70, 0.90], [0.78, 0.86]],
  [-3.46, 0.86, [0.62, 0.84], [0.70, 0.78]],    // traseira
];
// Perfil de baixo: [z, y] da parte baixa da lateral (P2), [z, y] da borda de
// baixo ou do forro da caixa de roda (P1) e y do centro do assoalho (P0).
const arco = (x0, zLado) => [
  [x0 + 0.42, [zLado, 0.33], [0.70, 0.25], 0.24],
  [x0 + 0.30, [zLado + 0.02, 0.60], [0.58, 0.62], 0.24],   // para-lamas um pouco alargados
  [x0 + 0.15, [zLado + 0.025, 0.69], [0.58, 0.70], 0.24],
  [x0, [zLado + 0.025, 0.72], [0.58, 0.72], 0.24],
  [x0 - 0.15, [zLado + 0.025, 0.69], [0.58, 0.70], 0.24],
  [x0 - 0.30, [zLado + 0.02, 0.60], [0.58, 0.62], 0.24],
  [x0 - 0.42, [zLado, 0.31], [0.72, 0.24], 0.23],
];
const BAIXO = [
  [0.88, [0.66, 0.34], [0.50, 0.27], 0.26],
  [0.80, [0.81, 0.33], [0.66, 0.25], 0.24],
  ...arco(0, 0.845),
  ...arco(-2.52, 0.84),
  [-3.32, [0.82, 0.34], [0.66, 0.28], 0.27],
  [-3.40, [0.78, 0.36], [0.60, 0.30], 0.28],
  [-3.46, [0.70, 0.38], [0.50, 0.32], 0.30],
];

function interp(tab, X, pega) {
  // tabelas em X decrescente
  if (X >= tab[0][0]) return pega(tab[0]);
  for (let i = 1; i < tab.length; i++) {
    if (X >= tab[i][0]) {
      const a = tab[i - 1], b = tab[i], t = (X - a[0]) / (b[0] - a[0]);
      const va = pega(a), vb = pega(b);
      return va.map((v, k) => v + (vb[k] - v) * t);
    }
  }
  return pega(tab[tab.length - 1]);
}

// Normais suaves só onde a superfície dobra menos que o ângulo dado (quinas vivas no resto)
function normaisComQuina(pos, angulo = 40) {
  const n = pos.length / 9;
  const fn = new Float32Array(n * 3);
  const chave = (i) => `${pos[i].toFixed(4)},${pos[i + 1].toFixed(4)},${pos[i + 2].toFixed(4)}`;
  const mapa = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    a.fromArray(pos, t * 9); b.fromArray(pos, t * 9 + 3); c.fromArray(pos, t * 9 + 6);
    const nn = b.sub(a).cross(c.sub(a));
    if (nn.lengthSq() > 0) nn.normalize();
    fn[t * 3] = nn.x; fn[t * 3 + 1] = nn.y; fn[t * 3 + 2] = nn.z;
    for (let k = 0; k < 3; k++) {
      const ch = chave(t * 9 + k * 3);
      if (!mapa.has(ch)) mapa.set(ch, []);
      mapa.get(ch).push(t);
    }
  }
  const lim = Math.cos(angulo * Math.PI / 180);
  const nor = new Float32Array(pos.length);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      let x = 0, y = 0, z = 0;
      for (const u of mapa.get(chave(t * 9 + k * 3))) {
        const d = fn[u * 3] * fn[t * 3] + fn[u * 3 + 1] * fn[t * 3 + 1] + fn[u * 3 + 2] * fn[t * 3 + 2];
        if (d >= lim) { x += fn[u * 3]; y += fn[u * 3 + 1]; z += fn[u * 3 + 2]; }
      }
      const l = Math.hypot(x, y, z) || 1;
      nor[t * 9 + k * 3] = x / l; nor[t * 9 + k * 3 + 1] = y / l; nor[t * 9 + k * 3 + 2] = z / l;
    }
  }
  return nor;
}

function geometria(pos) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(pos);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normaisComQuina(p), 3));
  g.computeBoundingSphere();
  return g;
}

// Junta várias peças numa geometria só (com cor por vértice, se pedida)
function juntar(pecas, comCor = true) {
  const pos = [], nor = [], cor = [];
  const c = new THREE.Color();
  for (const { geo, matriz, cor: hex } of pecas) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matriz) g.applyMatrix4(matriz);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    if (comCor) { c.set(hex); for (let i = 0; i < g.attributes.position.count; i++) cor.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (comCor) g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.computeBoundingSphere();
  return g;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _um = new THREE.Vector3(1, 1, 1);
const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _um);

// Reflexo do céu para a pintura e os vidros: um céu em degradê com um sol
// forte, filtrado uma vez na largada (PMREM).
export function criarReflexo(renderer, dirSol = new THREE.Vector3(0.4, 1, 0.3)) {
  const cena = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const topo = new THREE.Color(0x4f86c6), hor = new THREE.Color(0xdbe6ee), chao = new THREE.Color(0x4a4636);
  const c = new THREE.Color(), cores = [];
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 10;
    if (y >= 0) c.copy(hor).lerp(topo, Math.pow(y, 0.6)); else c.copy(hor).lerp(chao, Math.min(1, -y * 5));
    cores.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  const ceu = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  const sol = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 9.4, 8.2) }));
  sol.position.copy(dirSol).normalize().multiplyScalar(9);
  cena.add(ceu, sol);
  const pm = new THREE.PMREMGenerator(renderer);
  const alvo = pm.fromScene(cena, 0.02);
  pm.dispose();
  geo.dispose(); sol.geometry.dispose(); ceu.material.dispose(); sol.material.dispose();
  return alvo.texture;
}

/**
 * Monta o carro. P: parâmetros da física (lf, hcg, R). envMap: reflexo (opcional).
 * Devolve { grupo, rodas: [{ suporte, roda }], fora: peças escondidas nas câmeras
 * internas, luzFreio: material das lanternas (emissiveIntensity sobe ao frear) }.
 */
export function criarImpreza(P, envMap = null) {
  const grupo = new THREE.Group();
  const lf = P.lf, h = P.hcg;
  const bx = (X) => lf + X;       // X do perfil -> x do corpo (origem no CG)
  const by = (Y) => Y - h;        // altura do chão -> y do corpo
  const fora = [];

  // ---------- carroceria ----------
  const xs = [...new Set([...TOPO.map((t) => t[0]), ...BAIXO.map((b) => b[0])])].sort((a, b) => b - a);
  const aneis = xs.map((X) => {
    const [p5y, p4z, p4y, p3z, p3y] = interp(TOPO, X, (t) => [t[1], t[2][0], t[2][1], t[3][0], t[3][1]]);
    const [p2z, p2y, p1z, p1y, p0y] = interp(BAIXO, X, (b) => [b[1][0], b[1][1], b[2][0], b[2][1], b[3]]);
    const meio = [[0, p5y], [p4z, p4y], [p3z, p3y], [p2z, p2y], [p1z, p1y], [0, p0y]];
    // anel fechado: topo -> lado direito (z+) -> fundo -> lado esquerdo
    const anel = [...meio, ...meio.slice(1, 5).reverse().map(([z, y]) => [-z, y])];
    return { X, pts: anel.map(([z, y]) => [bx(X), by(y), z]), forro: p1y > 0.4 };
  });
  const pintura = [], vidro = [], preto = [];
  const quad = (lista, a, b, c, d) => lista.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < aneis.length - 1; i++) {
    const A = aneis[i], B = aneis[i + 1];
    const Xm = (A.X + B.X) / 2;
    const nPts = A.pts.length;
    for (let k = 0; k < nPts; k++) {
      // faixas do anel: 0/9 teto ou capô, 1/8 vidro lateral ou ombro, 2/7 lateral,
      // 3/6 parte baixa (ou forro da caixa de roda), 4/5 assoalho
      let lista = pintura;
      if (k === 4 || k === 5) lista = preto;
      else if ((k === 3 || k === 6) && (A.forro || B.forro)) lista = preto;
      else if ((k === 1 || k === 8) && Xm < -0.62 && Xm > -2.40) lista = vidro;
      else if ((k === 0 || k === 9) && ((Xm < -0.62 && Xm > -1.38) || (Xm < -2.40 && Xm > -2.98))) lista = vidro;
      quad(lista, A.pts[k], B.pts[k], B.pts[(k + 1) % nPts], A.pts[(k + 1) % nPts]);
    }
  }
  // tampas da frente e de trás
  const tampa = (anel, frente) => {
    const c = anel.pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / anel.pts.length);
    for (let k = 0; k < anel.pts.length; k++) {
      const a = anel.pts[k], b = anel.pts[(k + 1) % anel.pts.length];
      if (frente) pintura.push(...c, ...a, ...b); else pintura.push(...c, ...b, ...a);
    }
  };
  tampa(aneis[0], true);
  tampa(aneis[aneis.length - 1], false);

  const matPintura = new THREE.MeshStandardMaterial({ color: AZUL, metalness: 0.3, roughness: 0.32, envMap, envMapIntensity: 1.0 });
  const matVidro = new THREE.MeshStandardMaterial({ color: 0x10161e, metalness: 0.9, roughness: 0.05, envMap, envMapIntensity: 1.2 });
  const matPreto = new THREE.MeshLambertMaterial({ color: 0x0c0d0f });
  const corpo = new THREE.Mesh(geometria(pintura), matPintura);
  const vidros = new THREE.Mesh(geometria(vidro), matVidro);
  const fundo = new THREE.Mesh(geometria(preto), matPreto);
  grupo.add(corpo, vidros, fundo);
  fora.push(vidros, fundo);
  // na câmera de capô só o capô aparece; a carroceria fica, mas sem o teto (ver imagem.js)
  corpo.userData.carroceria = true;

  // ---------- detalhes (uma geometria só) ----------
  const pecas = [];
  const caixa = (w, hh, d, x, y, z, cor, rx = 0, ry = 0, rz = 0) =>
    pecas.push({ geo: new THREE.BoxGeometry(w, hh, d), matriz: M(x, y, z, rx, ry, rz), cor });
  const cil = (r, comp, x, y, z, cor, rx = 0, ry = 0, rz = 0, seg = 12) =>
    pecas.push({ geo: new THREE.CylinderGeometry(r, r, comp, seg), matriz: M(x, y, z, rx, ry, rz), cor });
  // barra entre dois pontos (colunas)
  const barra = (p0, p1, esp, larg, cor) => {
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
    const d = b.clone().sub(a);
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()), _um);
    pecas.push({ geo: new THREE.BoxGeometry(d.length(), esp, larg), matriz: m, cor });
  };
  // frente: faróis e grade na face inclinada entre o para-choque e o capô
  const incl = 2.34;
  for (const z of [-0.44, 0.44]) caixa(0.115, 0.02, 0.28, bx(0.849), by(0.655), z, 0xdfe6ea, 0, 0, incl);
  caixa(0.115, 0.02, 0.34, bx(0.849), by(0.668), 0, PRETO, 0, 0, incl);
  caixa(0.05, 0.10, 1.0, bx(0.89), by(0.32), 0, PRETO);                       // entrada de ar do para-choque
  for (const z of [-0.47, 0.47]) cil(0.075, 0.05, bx(0.895), by(0.42), z, 0xfff3c4, 0, 0, Math.PI / 2); // faróis de neblina
  caixa(0.02, 0.11, 0.48, bx(0.905), by(0.50), 0, 0xf2f2f2);                  // placa da frente
  // espelhos com haste
  for (const s of [-1, 1]) {
    caixa(0.11, 0.09, 0.15, bx(-0.72), by(0.99), s * 0.95, AZUL);
    caixa(0.05, 0.03, 0.10, bx(-0.70), by(0.96), s * 0.87, PRETO);
  }
  // colunas: A na cor do carro, B preta
  for (const s of [-1, 1]) {
    barra([bx(-0.62), by(0.887), s * 0.805], [bx(-1.38), by(1.357), s * 0.635], 0.05, 0.07, AZUL);
    barra([bx(-1.78), by(0.94), s * 0.843], [bx(-1.78), by(1.352), s * 0.637], 0.07, 0.015, PRETO);
    barra([bx(-0.66), by(0.888), s * 0.846], [bx(-2.40), by(0.957), s * 0.842], 0.025, 0.02, PRETO); // friso da janela
  }
  // capô: tomada de ar do intercooler
  caixa(0.42, 0.06, 0.46, bx(-0.24), by(0.85), 0, AZUL, 0, 0, -0.09);
  caixa(0.04, 0.04, 0.38, bx(-0.035), by(0.857), 0, PRETO, 0, 0, -0.09);
  caixa(0.22, 0.04, 0.22, bx(-1.9), by(1.40), 0, PRETO);                      // respiro do teto
  // aerofólio com suportes
  caixa(0.32, 0.03, 1.44, bx(-3.30), by(1.17), 0, AZUL, 0, 0, 0.06);
  for (const z of [-0.70, 0.70]) caixa(0.30, 0.12, 0.012, bx(-3.30), by(1.17), z, AZUL);
  for (const z of [-0.52, 0.52]) caixa(0.10, 0.16, 0.035, bx(-3.24), by(1.08), z, PRETO);
  // traseira: placa, escapamento, para-barros
  caixa(0.02, 0.11, 0.48, bx(-3.472), by(0.60), 0, 0xf2f2f2);
  cil(0.045, 0.18, bx(-3.47), by(0.30), 0.50, 0x6e6e6e, 0, 0, Math.PI / 2, 10);
  for (const [X, z] of [[-0.47, 0.72], [-0.47, -0.72], [-2.99, 0.72], [-2.99, -0.72]]) caixa(0.015, 0.24, 0.22, bx(X), by(0.24), z, 0x23272f);
  const matDet = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.45, envMap, envMapIntensity: 0.9 });
  const det = new THREE.Mesh(juntar(pecas), matDet);
  grupo.add(det); fora.push(det);

  // ---------- lanternas (acendem ao frear) ----------
  const lant = [];
  for (const z of [-0.44, 0.44]) lant.push({ geo: new THREE.BoxGeometry(0.03, 0.10, 0.40), matriz: M(bx(-3.468), by(0.75), z) });
  const luzFreio = new THREE.MeshStandardMaterial({ color: 0x6a0a0a, metalness: 0.2, roughness: 0.3, envMap, emissive: 0xff1a10, emissiveIntensity: 0.12 });
  const lanternas = new THREE.Mesh(juntar(lant, false), luzFreio);
  grupo.add(lanternas); fora.push(lanternas);

  // ---------- decalques (555, SUBARU, placa de porta, faixa amarela) ----------
  const posD = [], uvD = [];
  const decal = ([a, b, c, d], [u0, v0, u1, v1]) => { // cantos: embaixo-esq, embaixo-dir, em cima-dir, em cima-esq (vistos de fora)
    posD.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvD.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };
  const R555 = [0.04, 0.53, 0.46, 0.95], RSUB = [0.5, 0.58, 1.0, 0.94], RPLACA = [0.04, 0.06, 0.46, 0.44], RFAIXA = [0.55, 0.285, 0.95, 0.325];
  for (const lado of [1, -1]) {
    const z = lado * 0.851;
    const ret = (X0, X1, Y0, Y1, regiao) => { // X0 > X1 (frente para trás)
      const p = (X, Y) => [bx(X), by(Y), z];
      if (lado > 0) decal([p(X1, Y0), p(X0, Y0), p(X0, Y1), p(X1, Y1)], regiao); // lado direito: frente à direita
      else decal([p(X0, Y0), p(X1, Y0), p(X1, Y1), p(X0, Y1)], regiao);
    };
    ret(-1.00, -1.68, 0.46, 0.80, R555);      // porta da frente
    ret(-1.86, -2.28, 0.73, 0.92, RPLACA);    // porta de trás, acima da caixa de roda
    ret(-0.45, -2.08, 0.41, 0.44, RFAIXA);
  }
  // "555" no capô e faixa SUBARU no para-brisa, lidos por quem está na frente do carro
  // (embaixo = mais à frente; esquerda = lado z+)
  const alto = (X, dz) => interp(TOPO, X, (t) => [t[1]])[0] + dz;
  const topoQuad = (Xf, Xt, zl, dz, regiao) => decal([
    [bx(Xf), by(alto(Xf, dz)), zl], [bx(Xf), by(alto(Xf, dz)), -zl],
    [bx(Xt), by(alto(Xt, dz)), -zl], [bx(Xt), by(alto(Xt, dz)), zl]], regiao);
  topoQuad(0.55, 0.10, 0.42, 0.012, R555);
  topoQuad(-1.20, -1.36, 0.56, 0.006, RSUB);
  const gD = new THREE.BufferGeometry();
  gD.setAttribute('position', new THREE.Float32BufferAttribute(posD, 3));
  gD.setAttribute('uv', new THREE.Float32BufferAttribute(uvD, 2));
  gD.computeVertexNormals();
  const matDec = new THREE.MeshStandardMaterial({ map: texDecalques(), transparent: true, alphaTest: 0.08, depthWrite: false,
    metalness: 0.1, roughness: 0.4, envMap, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const dec = new THREE.Mesh(gD, matDec);
  dec.renderOrder = 2;
  grupo.add(dec); fora.push(dec);

  // ---------- rodas: pneu (banda e flancos numa malha) e face do aro com textura ----------
  const rAro = 0.195, larg = 0.205, R = P.R;
  const banda = new THREE.CylinderGeometry(R, R, larg, 24, 1, true); banda.rotateX(Math.PI / 2);
  const flanco = new THREE.RingGeometry(rAro, R, 24, 1);
  const pneuGeo = juntar([
    { geo: banda }, { geo: flanco, matriz: M(0, 0, larg / 2) }, { geo: flanco, matriz: M(0, 0, -larg / 2, 0, Math.PI, 0) },
  ], false);
  const face = new THREE.CircleGeometry(rAro, 24);
  const matPneu = new THREE.MeshLambertMaterial({ color: 0x1a1a1c });
  const matAro = new THREE.MeshStandardMaterial({ map: texAro(), metalness: 0.7, roughness: 0.35, envMap });
  const rodas = [0, 1, 2, 3].map((i) => {
    const lado = i % 2 === 0 ? -1 : 1; // 0 e 2 do lado esquerdo (z negativo)
    const suporte = new THREE.Group();
    const roda = new THREE.Group();
    const aro = new THREE.Mesh(face, matAro);
    aro.position.z = lado * (larg / 2 - 0.025);
    if (lado < 0) aro.rotation.y = Math.PI;
    roda.add(new THREE.Mesh(pneuGeo, matPneu), aro);
    suporte.add(roda);
    grupo.add(suporte);
    fora.push(suporte);
    return { suporte, roda };
  });

  return { grupo, rodas, fora, luzFreio, corpo };
}

/**
 * Interior visto da câmera de cabine (volante à direita, como o carro de fábrica
 * de rali): painel, colunas, teto, forro das portas, retrovisor e volante.
 * Uma malha só, só aparece nessa câmera.
 */
export function criarInterior(P) {
  const lf = P.lf, h = P.hcg;
  const bx = (X) => lf + X, by = (Y) => Y - h;
  const pecas = [];
  const caixa = (w, hh, d, x, y, z, cor, rx = 0, ry = 0, rz = 0) =>
    pecas.push({ geo: new THREE.BoxGeometry(w, hh, d), matriz: M(x, y, z, rx, ry, rz), cor });
  const barra = (p0, p1, esp, cor) => {
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), d = b.clone().sub(a);
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()), _um);
    pecas.push({ geo: new THREE.BoxGeometry(d.length(), esp, esp), matriz: m, cor });
  };
  const PAINEL = 0x2a2c30, FORRO = 0x404247;
  caixa(0.40, 0.16, 1.56, bx(-0.98), by(0.89), 0, PAINEL);                    // painel
  caixa(0.14, 0.05, 0.36, bx(-1.12), by(0.975), 0.36, 0x18191c, 0, 0, 0.25);  // capelinha dos instrumentos
  caixa(0.10, 0.02, 0.30, bx(-1.07), by(1.04), -0.30, 0x2b2d31);              // tampa do porta-luvas
  for (const s of [-1, 1]) {
    barra([bx(-0.64), by(0.90), s * 0.79], [bx(-1.40), by(1.36), s * 0.62], 0.075, FORRO);  // colunas A
    caixa(1.75, 0.46, 0.03, bx(-1.52), by(0.70), s * 0.80, FORRO);              // forro das portas
    caixa(1.75, 0.05, 0.09, bx(-1.52), by(0.92), s * 0.77, PAINEL);              // apoio na base da janela
  }
  caixa(0.10, 0.06, 1.26, bx(-1.42), by(1.34), 0, FORRO);                      // borda do teto
  caixa(1.0, 0.02, 1.26, bx(-1.92), by(1.35), 0, 0x4a4a4c);                     // forro do teto
  caixa(0.02, 0.05, 0.17, bx(-1.22), by(1.255), 0.02, 0x1a1a1a);               // retrovisor
  // volante (aro, cubo e raios), virado para o piloto
  const giro = new THREE.Matrix4().compose(new THREE.Vector3(bx(-1.36), by(0.885), 0.36),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0.38, 'YZX')), _um);
  pecas.push({ geo: new THREE.TorusGeometry(0.18, 0.02, 6, 22), matriz: giro, cor: 0x151617 });
  pecas.push({ geo: new THREE.BoxGeometry(0.34, 0.03, 0.02), matriz: giro, cor: 0x202124 });
  pecas.push({ geo: new THREE.CylinderGeometry(0.035, 0.035, 0.30, 8), matriz: new THREE.Matrix4().compose(
    new THREE.Vector3(bx(-1.22), by(0.84), 0.36), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 + 0.38)), _um), cor: 0x101113 });
  const g = juntar(pecas);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.visible = false;
  return m;
}
