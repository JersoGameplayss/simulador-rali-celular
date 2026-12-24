// Modelo 3D do Subaru Impreza sedã (GC8) de rali do Grupo A. A forma foi tirada
// de fotos do carro real da Prodrive (1993 e 1994: lateral, frente e traseira) e
// esculpida fora do jogo; a malha pronta vem de malha.js e a pintura de
// imagens/carro.webp (vistas planas: lados, topo, frente e traseira). Aqui a
// malha é desempacotada, ganha os materiais e as peças soltas. Medidas da ficha:
// 4,34 x 1,69 x 1,405 m, entre-eixos 2,52 m.

import * as THREE from 'three';
import { comPinturaPorDentro } from './trama.js';
import { PARTES } from './malha.js';

const AZUL = 0x071664, PRETO = 0x0b0c0e;

function bytes(b64) {
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a.buffer;
}

// Malha pronta -> geometria do three (posições em metros; cor de sRGB para linear)
export function geometriaPronta(d) {
  const g = new THREE.BufferGeometry();
  const p16 = new Int16Array(bytes(d.p)), p = new Float32Array(p16.length);
  for (let i = 0; i < p.length; i++) p[i] = p16[i] / 8000;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(d.n)), 3, true));
  if (d.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(d.uv)), 2, true));
  if (d.c) {
    const c8 = new Uint8Array(bytes(d.c)), c = new Float32Array(c8.length);
    for (let i = 0; i < c.length; i++) c[i] = Math.pow(c8[i] / 255, 2.2);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1));
  g.computeBoundingSphere();
  return g;
}

// Junta várias peças numa geometria só (com cor por vértice, se pedida)
export function juntar(pecas, comCor = true) {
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
export const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _um);

// Reflexo para a pintura e os vidros: céu em degradê, sol, nuvens claras e uma
// linha de árvores escura no horizonte (é ela que desenha a forma da lataria),
// filtrado uma vez na largada (PMREM).
export function criarReflexo(renderer, dirSol = new THREE.Vector3(0.4, 1, 0.3)) {
  const cena = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 96, 64);
  const topo = new THREE.Color(0x3f78c0), hor = new THREE.Color(0xe6eef4), chao = new THREE.Color(0x5a5140), mata = new THREE.Color(0x1d2617);
  const c = new THREE.Color(), cores = [], P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i) / 10, a = Math.atan2(P.getZ(i), P.getX(i));
    const copa = 0.13 + 0.05 * Math.sin(a * 3 + 1) + 0.035 * Math.sin(a * 11) + 0.02 * Math.sin(a * 29 + 2);
    if (y > copa) {
      c.copy(hor).lerp(topo, Math.pow(y, 0.55));
      const nuvem = Math.max(0, Math.sin(a * 2 + y * 5) * Math.sin(a * 5 - y * 9 + 1) - 0.25);
      c.lerp(new THREE.Color(1.25, 1.25, 1.25), Math.min(0.8, nuvem * 1.3));
    } else if (y > -0.02) c.copy(mata); else c.copy(chao).multiplyScalar(1 - 0.45 * Math.min(1, -y));
    cores.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  const ceu = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  const sol = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 15, 13) }));
  sol.position.copy(dirSol).normalize().multiplyScalar(9);
  cena.add(ceu, sol);
  const pm = new THREE.PMREMGenerator(renderer);
  const alvo = pm.fromScene(cena, 0.008);
  pm.dispose();
  geo.dispose(); sol.geometry.dispose(); ceu.material.dispose(); sol.material.dispose();
  return alvo.texture;
}

// Pneu de terra: banda com blocos e flanco com frisos, numa textura pequena
export function texPneu(rotulo = '205/65 R15   RALLY') {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#1b1a19'; g.fillRect(0, 0, 1024, 128);
  let s = 77; const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // v: 0-0,27 flanco de dentro, 0,27-0,73 banda, 0,73-1 flanco de fora
  g.fillStyle = '#0a0a0a'; g.fillRect(0, 34, 1024, 60);
  for (let k = 0; k < 64; k++) {
    const x = k * 16;
    for (const [y, h, d] of [[36, 11, 0], [50, 13, 6], [66, 13, 0], [82, 11, 6]]) {
      const t = 44 + rng() * 14 | 0;
      g.fillStyle = `rgb(${t + 6},${t + 2},${t - 4})`; g.fillRect((x + d) % 1024, y, 11, h);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect((x + d) % 1024 + 5, y, 1, h);
    }
  }
  for (const [y0, y1] of [[0, 34], [94, 128]]) {
    for (let y = y0; y < y1; y++) { g.fillStyle = `rgba(${y % 7 < 1 ? '95,86,72' : '0,0,0'},${y % 7 < 1 ? 0.35 : 0.10})`; g.fillRect(0, y, 1024, 1); }
    // ombro com os blocos descendo pelo flanco e poeira
    for (let k = 0; k < 64; k++) { g.fillStyle = 'rgba(64,60,54,0.8)'; g.fillRect(k * 16, y0 ? 94 : 28, 10, 6); }
  }
  g.fillStyle = '#b9b3a4'; g.font = 'bold 13px Arial, sans-serif'; g.textBaseline = 'middle';
  for (let k = 0; k < 4; k++) g.fillText(rotulo, k * 256 + 20, 112);
  for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(150,128,98,${rng() * 0.22})`; g.fillRect(rng() * 1024, rng() * 128, 1 + rng() * 3, 1 + rng() * 2); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export function geoPneu(R, rAro, larg) {
  const w = larg / 2, pts = [], vs = [];
  const p = (r, z, v) => { pts.push(new THREE.Vector2(r, z)); vs.push(v); };
  p(rAro, -w * 0.86, 0); p(rAro + 0.03, -w * 1.02, 0.08); p(R - 0.055, -w * 1.06, 0.18); p(R - 0.016, -w * 0.98, 0.26); p(R - 0.003, -w * 0.84, 0.29);
  p(R, -w * 0.4, 0.4); p(R, w * 0.4, 0.6);
  p(R - 0.003, w * 0.84, 0.71); p(R - 0.016, w * 0.98, 0.74); p(R - 0.055, w * 1.06, 0.82); p(rAro + 0.03, w * 1.02, 0.92); p(rAro, w * 0.86, 1);
  const seg = 40, g = new THREE.LatheGeometry(pts, seg);
  const uv = g.attributes.uv;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < pts.length; j++) uv.setXY(i * pts.length + j, 1 - i / seg, 1 - vs[j]);
  g.rotateX(Math.PI / 2);   // eixo y do torno -> eixo z da roda
  return g;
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
  const peca = (nome, mat) => { const m = new THREE.Mesh(geometriaPronta(PARTES[nome]), mat); m.position.set(lf, -h, 0); grupo.add(m); return m; };

  // ---------- pintura ----------
  const matPintura = new THREE.MeshPhysicalMaterial({ color: AZUL, vertexColors: true, metalness: 0, roughness: 0.5, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.05,
    envMap, envMapIntensity: 0.7 });
  // poeira: a lataria perde o brilho perto do chão
  matPintura.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat suj = 1.0 - smoothstep(0.22, 0.62, vAlt);\nroughnessFactor = mix(roughnessFactor, 0.95, suj);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1.0 - 0.85 * suj) * vColor.r;');
  };
  const matFarol = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.25, roughness: 0.06, envMap, envMapIntensity: 0.9 });
  const luzFreio = new THREE.MeshStandardMaterial({ color: 0x8a0a0a, metalness: 0.1, roughness: 0.08, envMap, envMapIntensity: 0.8, emissive: 0xff2a18, emissiveIntensity: 0.12 });
  const matFaixa = new THREE.MeshStandardMaterial({ color: AZUL, metalness: 0, roughness: 0.25, envMap, envMapIntensity: 0.6 });
  new THREE.TextureLoader().load('imagens/carro.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    for (const m of [matPintura, matFarol, luzFreio, matFaixa]) { m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
    luzFreio.emissiveMap = t; luzFreio.emissive.set(0xffffff);
  });
  // vidro de verdade: deixa ver a cabine
  const matVidro = new THREE.MeshStandardMaterial({ color: 0x0b1210, metalness: 0, roughness: 0.03, envMap, envMapIntensity: 1.7, transparent: true, opacity: 0.42, depthWrite: false });
  const corpo = peca('corpo', matPintura);
  const vidros = peca('vidros', matVidro); vidros.renderOrder = 3;
  const fundo = peca('fundo', new THREE.MeshLambertMaterial({ vertexColors: true }));
  const farois = peca('farol', matFarol), lanternas = peca('lanterna', luzFreio), faixa = peca('faixa', matFaixa);
  faixa.renderOrder = 4;
  fora.push(vidros, fundo, farois, lanternas, faixa);
  corpo.userData.carroceria = true;
  // a lataria não tem espessura: de dentro só se viam as faces de frente para o motorista
  // e a beira das colunas virava um tracejado de triângulos finos. A parte da cabine da
  // mesma malha (colunas, teto, portas de cima: 1/3 dos triângulos), virada para dentro e
  // pintada como a cabine, fecha tudo; vem depois da cabine na ordem de desenho, então
  // quase todo pixel dela é descartado pela profundidade
  const gc = corpo.geometry, pc = gc.attributes.position.array, ic = gc.index.array, sub = [];
  for (let t = 0; t < ic.length; t += 3) {
    const a = 3 * ic[t], b = 3 * ic[t + 1], c = 3 * ic[t + 2];
    const X = (pc[a] + pc[b] + pc[c]) / 3, Y = (pc[a + 1] + pc[b + 1] + pc[c + 1]) / 3;
    if (X < -0.40 && X > -2.90 && Y > 0.70) sub.push(ic[t], ic[t + 1], ic[t + 2]);
  }
  const gCasca = new THREE.BufferGeometry();
  gCasca.setAttribute('position', gc.attributes.position);     // mesmos buffers da lataria
  gCasca.setAttribute('normal', gc.attributes.normal);
  if (gc.attributes.color) gCasca.setAttribute('color', gc.attributes.color);
  gCasca.setIndex(sub);
  gCasca.boundingSphere = gc.boundingSphere;
  const casca = new THREE.Mesh(gCasca, comPinturaPorDentro(new THREE.MeshLambertMaterial({ color: 0x1a3ab8, vertexColors: true, side: THREE.BackSide })));
  casca.position.copy(corpo.position);
  casca.renderOrder = 1;
  grupo.add(casca);

  // ---------- peças soltas ----------
  const montar = (lista) => ({
    caixa: (w, hh, d, x, y, z, cor, rx = 0, ry = 0, rz = 0) => lista.push({ geo: new THREE.BoxGeometry(w, hh, d), matriz: M(bx(x), by(y), z, rx, ry, rz), cor }),
    cil: (r, comp, x, y, z, cor, rx = 0, ry = 0, rz = 0, seg = 14, r2 = r) => lista.push({ geo: new THREE.CylinderGeometry(r2, r, comp, seg), matriz: M(bx(x), by(y), z, rx, ry, rz), cor }),
    // contorno [[x, y], ...] puxado em z, com chanfro
    placa: (pts, z0, larg, cor, ch = 0.006, seg = 2) => {
      const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(bx(x), by(y))));
      const g = new THREE.ExtrudeGeometry(s, { depth: larg - 2 * ch, bevelEnabled: ch > 0, bevelThickness: ch, bevelSize: ch, bevelOffset: -ch, bevelSegments: seg, curveSegments: 6 });
      g.translate(0, 0, z0 + ch); lista.push({ geo: g, cor });
    },
    livre: (geo, cor) => lista.push({ geo, cor }),
  });
  const pecas = [], D = montar(pecas);
  // grade: três lâminas na cor do carro sobre o fundo preto; colmeia da entrada de ar
  for (const y of [0.602, 0.622, 0.642]) D.caixa(0.018, 0.0075, 0.66, 0.795 - (y - 0.6) * 0.3, y, 0, 0x101a55, 0, 0, -0.2);
  D.cil(0.030, 0.012, 0.802, 0.622, 0, 0xaab0ba, 0, 0, Math.PI / 2, 20);
  for (let k = 0; k < 4; k++) D.caixa(0.008, 0.005, 0.78, 0.835, 0.238 + k * 0.03, 0, 0x2b2d31);
  for (let k = -9; k <= 9; k++) D.caixa(0.006, 0.12, 0.005, 0.832, 0.283, k * 0.04, 0x232529);
  // tampas redondas dos faróis de neblina
  for (const s of [-1, 1]) {
    D.cil(0.072, 0.03, 0.784, 0.325, s * 0.515, PRETO, 0, s * 0.27, Math.PI / 2, 24);
    D.cil(0.060, 0.034, 0.786, 0.325, s * 0.515, 0x1a1c20, 0, s * 0.27, Math.PI / 2, 24);
    D.cil(0.004, 0.05, 0.60, 0.755, s * 0.52, 0x9aa0a8, 0, 0, 0, 6);        // presilhas do capô
  }
  // dois respiros do teto, levantados na frente
  for (const s of [-1, 1]) {
    const z = s * 0.26;
    D.placa([[-1.20, 1.375], [-1.185, 1.448], [-1.20, 1.455], [-1.46, 1.408], [-1.46, 1.385]], z - 0.115, 0.23, 0x0d0f14, 0.006);
    D.caixa(0.006, 0.042, 0.195, -1.183, 1.420, z, 0x020203);
    D.caixa(0.004, 0.006, 0.195, -1.180, 1.420, z, 0x34373d);
  }
  D.cil(0.0035, 0.42, -1.83, 1.60, 0, 0x101010, 0, 0, 0.12, 5);             // antena
  D.cil(0.016, 0.02, -1.80, 1.402, 0, 0x101010, 0, 0, 0, 10);
  // para-barros de borracha
  for (const [X, l, a] of [[-0.455, 0.235, 0.30], [-2.985, 0.25, 0.34]]) for (const s of [-1, 1]) D.caixa(0.012, a, l, X, 0.07 + a / 2, s * 0.735, 0x0e0f10, 0, 0, 0.10);
  // escapamento
  for (const [r, r2, cor, c] of [[0.043, 0.043, 0x7a6a5a, 0.22], [0.037, 0.037, 0x050505, 0.223]]) D.cil(r, c, -3.40, 0.250, -0.24, cor, 0, 0, Math.PI / 2, 18, r2);
  D.caixa(2.3, 0.02, 0.55, -1.3, 0.165, 0, 0x2a2b2d);                       // protetor do assoalho
  D.placa([[0.74, 0.19], [0.30, 0.155], [0.30, 0.17], [0.74, 0.205]], -0.38, 0.76, 0x55585c, 0.002, 1); // protetor do cárter
  // discos de freio e pinças ficam nos suportes das rodas (abaixo)
  const matDet = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.5, envMap, envMapIntensity: 0.7 });
  const det = new THREE.Mesh(juntar(pecas), matDet);
  grupo.add(det); fora.push(det);

  // o que também se vê de dentro: espelhos e limpadores
  const sempre = [], S = montar(sempre);
  for (const s of [-1, 1]) {
    const g = new THREE.SphereGeometry(1, 18, 12);
    const q = g.attributes.position;                  // gota: arredondada na frente, reta atrás
    for (let i = 0; i < q.count; i++) if (q.getX(i) < -0.15) q.setX(i, -0.15 - (q.getX(i) + 0.15) * 0.02);
    g.computeVertexNormals();
    g.scale(0.085, 0.064, 0.100); g.rotateY(s * 0.12); g.translate(bx(-0.665), by(1.005), s * 0.905);
    S.livre(g, 0x0c0e12);
    S.caixa(0.006, 0.088, 0.142, -0.684, 1.005, s * 0.907, 0x2a3036, 0, s * 0.12, 0);
    S.placa([[-0.565, 0.945], [-0.60, 1.0], [-0.72, 1.005], [-0.74, 0.945]], s > 0 ? 0.765 : -0.845, 0.08, 0x0b0c0f, 0.008);
  }
  const vara = (a, b, r, cor) => {
    const A = new THREE.Vector3(bx(a[0]), by(a[1]), a[2]), B = new THREE.Vector3(bx(b[0]), by(b[1]), b[2]), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), _um));
    S.livre(g, cor);
  };
  for (const [z0, z1] of [[0.56, -0.03], [-0.06, -0.60]]) {
    vara([-0.455, 0.965, z0], [-0.455, 0.985, z1], 0.006, 0x050506);
    vara([-0.445, 0.955, z0], [-0.460, 0.988, (z0 + z1) / 2], 0.0055, 0x111215);
  }
  grupo.add(new THREE.Mesh(juntar(sempre), matDet));
  let espelhoDir = null;
  // vidro dos espelhos com um reflexo pintado (céu, mata, estrada e a lateral azul do carro do
  // lado de dentro), que se vê de dentro pela janela; no espelho esquerdo a imagem é espelhada
  {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const g = cv.getContext('2d');
    const ceu = g.createLinearGradient(0, 0, 0, 30); ceu.addColorStop(0, '#8fb8e0'); ceu.addColorStop(1, '#dde6ec');
    g.fillStyle = ceu; g.fillRect(0, 0, 128, 30);
    g.fillStyle = '#34482a'; g.fillRect(0, 25, 128, 7);
    const chao = g.createLinearGradient(0, 30, 0, 64); chao.addColorStop(0, '#71784f'); chao.addColorStop(1, '#4e5536');
    g.fillStyle = chao; g.fillRect(0, 31, 128, 33);
    g.fillStyle = '#5c5a56'; g.beginPath(); g.moveTo(70, 31); g.lineTo(80, 31); g.lineTo(128, 64); g.lineTo(18, 64); g.closePath(); g.fill();
    const lat = g.createLinearGradient(0, 0, 34, 0); lat.addColorStop(0, '#081a5a'); lat.addColorStop(1, '#1a3c9a');
    g.fillStyle = lat; g.beginPath(); g.moveTo(0, 16); g.lineTo(26, 30); g.lineTo(34, 64); g.lineTo(0, 64); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 22); g.lineTo(27, 34); g.stroke();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const s of [-1, 1]) {
      const pl = new THREE.PlaneGeometry(0.134, 0.080);
      pl.applyMatrix4(M(bx(-0.684), by(1.005), s * 0.907, 0, s * 0.12, 0).multiply(new THREE.Matrix4().makeTranslation(-0.0038, 0, 0))
        .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
      if (s < 0) { const u = pl.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, 1 - u.getX(k)); }
      const vidro = new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: tex, color: 0xc8ccd0 }));
      grupo.add(vidro);
      if (s > 0) {
        // o do piloto ganha imagem ao vivo na cabine (a Imagem troca a textura). A câmera fica
        // no vidro e olha para trás, 6 graus para fora e 2 para baixo: a lateral do carro
        // aparece na beira de dentro, como num espelho bem regulado
        const pos = new THREE.Vector3(bx(-0.694), by(1.005), 0.907);
        espelhoDir = { malha: vidro, pos, alvo: pos.clone().add(new THREE.Vector3(-1, -0.035, 0.105).multiplyScalar(20)),
          fov: 14.4, aspecto: 0.134 / 0.080, perto: 0.02, tinta: tex };
      }
    }
  }

  // terceira luz de freio, na borda do aerofólio
  const luz3 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.26), new THREE.MeshStandardMaterial({ color: 0x8a0a0a, roughness: 0.2, emissive: 0xff2010, emissiveIntensity: 0.1 }));
  luz3.position.set(bx(-3.403), by(1.124), 0);
  luz3.onBeforeRender = () => { luz3.material.emissiveIntensity = luzFreio.emissiveIntensity * 1.4; };
  grupo.add(luz3); fora.push(luz3);

  // ---------- rodas: pneu de terra, aro de oito raios, disco e pinça ----------
  const larg = 0.205, R = P.R;
  const pneuGeo = geoPneu(R, 0.196, larg);
  const matPneu = new THREE.MeshStandardMaterial({ map: texPneu(), roughness: 0.92, metalness: 0, envMap, envMapIntensity: 0.35 });
  const aroGeo = geometriaPronta(PARTES.aro);
  const matAro = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.36, envMap, envMapIntensity: 1.25 });
  const matFreio = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4, envMap });
  const rodas = [0, 1, 2, 3].map((i) => {
    const lado = i % 2 === 0 ? -1 : 1; // 0 e 2 do lado esquerdo (z negativo)
    const suporte = new THREE.Group();
    const roda = new THREE.Group();
    const aro = new THREE.Mesh(aroGeo, matAro);
    if (lado < 0) aro.rotation.y = Math.PI;
    roda.add(new THREE.Mesh(pneuGeo, matPneu), aro);
    const rd = i < 2 ? 0.150 : 0.140, fr = [];
    fr.push({ geo: new THREE.CylinderGeometry(rd, rd, 0.024, 28), matriz: M(0, 0, lado * -0.012, Math.PI / 2), cor: 0x6f6a64 });
    fr.push({ geo: new THREE.CylinderGeometry(0.085, 0.085, 0.03, 20), matriz: M(0, 0, lado * -0.010, Math.PI / 2), cor: 0x1b1c1e });
    fr.push({ geo: new THREE.BoxGeometry(0.075, 0.15, 0.075), matriz: M(i < 2 ? -0.115 : 0.115, 0.03, lado * -0.012, 0, 0, i < 2 ? 0.2 : -0.2), cor: 0x8d2018 });
    suporte.add(roda, new THREE.Mesh(juntar(fr), matFreio));
    grupo.add(suporte);
    fora.push(suporte);
    return { suporte, roda };
  });

  return { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir };
}
