// Peças com profundidade do Audi Sport quattro S1 E2. A malha da carroceria deixa
// vãos onde ficam os faróis, a grade e as lanternas (ABERTURAS_QUATTRO traz o plano
// de cada face e as medidas); aqui eles são preenchidos com o que existe no carro
// de verdade: carcaça funda, refletores parabólicos cromados, lâmpadas e lente de
// vidro canelada nos faróis; grade de lâminas com as quatro argolas em relevo;
// lanternas com câmaras, refletores e lentes vermelha, âmbar e branca; painel
// traseiro de lâminas; telas e colmeias nas bocas do defletor.

import * as THREE from 'three';
import { ABERTURAS_QUATTRO as AB } from './malha_quattro.js';
import { juntar } from './modelo.js';

// Quadro de uma abertura: origem no centro dela, sobre a face. Eixo x local para a
// direita de quem olha o carro de fora, y para cima acompanhando a face, z para fora.
function quadro([a, b], dir, zc, yc) {
  const V = new THREE.Vector3(b, 1, 0).normalize();
  const N = new THREE.Vector3(1, -b, 0).normalize().multiplyScalar(dir);
  const U = new THREE.Vector3().crossVectors(V, N);
  return new THREE.Matrix4().makeBasis(U, V, N).setPosition(a + b * yc, yc, zc);
}
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);

// Cuba: quatro paredes e fundo virados para dentro, boca de w x h em z = 0
function cuba(w, h, fundo, afunila = 0.92) {
  const a = w / 2, b = h / 2, c = a * afunila, d = b * afunila, z = -fundo;
  const p = [];
  const q = (...v) => p.push(...v);
  const face = (A, B, C, D) => { q(...A, ...B, ...C, ...A, ...C, ...D); };
  const f0 = [-a, -b, 0], f1 = [a, -b, 0], f2 = [a, b, 0], f3 = [-a, b, 0];
  const t0 = [-c, -d, z], t1 = [c, -d, z], t2 = [c, d, z], t3 = [-c, d, z];
  face(t0, t1, t2, t3);                       // fundo
  face(f0, f1, t1, t0);                       // parede de baixo (normal para cima)
  face(f1, f2, t2, t1);                       // direita
  face(f2, f3, t3, t2);                       // cima
  face(f3, f0, t0, t3);                       // esquerda
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

// Refletor parabólico cortado em retângulo: fundo no centro, bordas mais rasas
function refletor(w, h, fundo, rasoCanto = 0.012) {
  const g = new THREE.PlaneGeometry(w, h, 16, 8);
  const k = (w * w / 4 + h * h / 4) / (fundo - rasoCanto);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -(fundo - (p.getX(i) ** 2 + p.getY(i) ** 2) / k));
  g.computeVertexNormals();
  return g;
}

// Lente: folha levemente abaulada para fora
function lente(w, h, abaulado = 0.004, nu = 16, nv = 6) {
  const g = new THREE.PlaneGeometry(w, h, nu, nv);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = 2 * p.getX(i) / w, v = 2 * p.getY(i) / h;
    p.setZ(i, abaulado * (1 - u * u * u * u) * (1 - v * v * v * v));
  }
  g.computeVertexNormals();
  return g;
}

// Moldura em volta de uma abertura (quatro réguas)
function moldura(pecas, mat, w, h, larg, alto, cor) {
  const cx = w / 2 + larg / 2, cy = h / 2 + larg / 2;
  for (const s of [-1, 1]) {
    pecas.push({ geo: new THREE.BoxGeometry(w + 2 * larg, larg, alto), matriz: mat.clone().multiply(T(0, s * cy, alto / 2 - 0.0005)), cor });
    pecas.push({ geo: new THREE.BoxGeometry(larg, h, alto), matriz: mat.clone().multiply(T(s * cx, 0, alto / 2 - 0.0005)), cor });
  }
}

// As quatro argolas: toros cromados entrelaçados (cada uma um pouco à frente ou atrás
// da vizinha). `larg` é a largura total do emblema.
function argolas(pecas, mat, larg, z, cor = 0xffffff) {
  const D = larg / 2.89, passo = 0.63 * D, tubo = D * 0.062;
  for (let k = 0; k < 4; k++) {
    const g = new THREE.TorusGeometry(D / 2 - tubo, tubo, 10, 44);
    g.scale(1, 1, 0.75);
    pecas.push({ geo: g, matriz: mat.clone().multiply(T((k - 1.5) * passo, 0, z + (k % 2 ? 0.0009 : -0.0009))), cor });
  }
}

// ---------- texturas feitas na hora ----------
function texCaneluras(n = 8, vertical = true) {
  const W = 256, H = 16, cv = document.createElement('canvas');
  cv.width = vertical ? W : H; cv.height = vertical ? H : W;
  const g = cv.getContext('2d'), im = g.createImageData(cv.width, cv.height);
  const cor = document.createElement('canvas'); cor.width = cv.width; cor.height = cv.height;
  const gc = cor.getContext('2d'), ic = gc.createImageData(cv.width, cv.height);
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
    const t = (vertical ? x : y) / W * n, fase = (t - Math.floor(t)) * 2 - 1;   // -1..1 dentro de cada canelura
    const nx = fase * 0.62, nz = Math.sqrt(1 - nx * nx), i = 4 * (y * cv.width + x);
    im.data[i] = vertical ? 127.5 + 127.5 * nx : 127.5; im.data[i + 1] = vertical ? 127.5 : 127.5 - 127.5 * nx; im.data[i + 2] = 127.5 + 127.5 * nz; im.data[i + 3] = 255;
    // cor: quase transparente no meio da canelura, risco claro na emenda
    const borda = Math.pow(Math.abs(fase), 7);
    ic.data[i] = ic.data[i + 1] = ic.data[i + 2] = 235; ic.data[i + 3] = 22 + 110 * borda;
  }
  g.putImageData(im, 0, 0); gc.putImageData(ic, 0, 0);
  const normal = new THREE.CanvasTexture(cv), mapa = new THREE.CanvasTexture(cor);
  for (const t of [normal, mapa]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  mapa.colorSpace = THREE.SRGBColorSpace;
  return { normal, mapa };
}

function texTela() {
  // tela de arame em losangos: preto nos fios, vazado no meio
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = '#fff'; g.lineWidth = 5.5; g.lineCap = 'square';
  for (const [x0, y0, x1, y1] of [[0, 0, 64, 64], [0, 64, 64, 0], [-32, 32, 32, 96], [32, -32, 96, 32], [-32, 32, 32, -32], [32, 96, 96, 32]]) {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texColmeia() {
  // colmeia de radiador: tubos verticais e aletas finas
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#3a3d40'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4) { g.fillStyle = '#8f9498'; g.fillRect(0, y, 64, 1.3); g.fillStyle = '#1b1c1e'; g.fillRect(0, y + 2, 64, 1.4); }
  for (let x = 0; x < 64; x += 16) { g.fillStyle = '#a7abae'; g.fillRect(x, 0, 3, 64); g.fillStyle = '#111'; g.fillRect(x + 3, 0, 1, 64); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Vidro: quase transparente de frente, mas o reflexo aparece inteiro (a transparência
// cede onde há brilho), como numa lente de verdade
function vidroDeLente(envMap, tex, repete) {
  const normal = tex.normal.clone(), mapa = tex.mapa.clone();
  normal.repeat.copy(repete); mapa.repeat.copy(repete); normal.needsUpdate = mapa.needsUpdate = true;
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: mapa, normalMap: normal, normalScale: new THREE.Vector2(0.75, 0.75), metalness: 0, roughness: 0.03,
    clearcoat: 1, clearcoatRoughness: 0.02, envMap, envMapIntensity: 1.5, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a = clamp(diffuseColor.a + dot(totalSpecular, vec3(0.3333)) * 1.3, 0.0, 1.0);\n#include <opaque_fragment>');
  };
  return m;
}

/**
 * Monta as peças. Coordenadas no perfil do carro (X do eixo dianteiro, Y do chão):
 * quem chama posiciona o grupo em (lf, -hcg, 0).
 * Devolve { grupo, luzFreio } (luzFreio: material da lente vermelha, que acende ao frear).
 */
export function criarDetalhes(envMap) {
  const grupo = new THREE.Group();
  const escuras = [], cromadas = [], pratas = [];
  const PRETO = 0x08090a, LAMINA = 0x1c1d20, BORRACHA = 0x0d0d0e;

  const matEscuro = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, envMap, envMapIntensity: 0.5 });
  const matCromo = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.13, envMap, envMapIntensity: 1.3 });
  const matPrata = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.28, envMap, envMapIntensity: 1.0 });

  // ---------- faróis: uma peça por lado, dois refletores atrás de uma lente só ----------
  const [fz0, fz1, fy0, fy1] = AB.farol;
  const fw = fz1 - fz0, fh = fy1 - fy0, fyc = (fy0 + fy1) / 2, fzc = (fz0 + fz1) / 2;
  const canelV = texCaneluras(8, true), canelH = texCaneluras(8, false);
  const lentesFarol = [], lampadas = [];
  for (const lado of [-1, 1]) {
    const Q = quadro(AB.frente, 1, lado * fzc, fyc);
    const fora = -lado;                              // lado de fora do carro no x local
    const fundo = 0.092;
    cromadas.push({ geo: cuba(fw, fh, fundo, 0.94), matriz: Q, cor: 0xdfe3e6 });
    // refletor grande (baixo e alto) do lado de fora, pequeno (alto) do lado de dentro
    const wg = fw * 0.56, wp = fw - wg - 0.010, hr = fh - 0.008;
    const xg = fora * (fw / 2 - wg / 2 - 0.002), xp = -fora * (fw / 2 - wp / 2 - 0.002);
    cromadas.push({ geo: refletor(wg, hr, fundo - 0.004), matriz: Q.clone().multiply(T(xg, 0, -0.003)), cor: 0xffffff });
    cromadas.push({ geo: refletor(wp, hr, fundo - 0.012), matriz: Q.clone().multiply(T(xp, 0, -0.003)), cor: 0xffffff });
    // divisória entre os dois e friso cromado por dentro da borda
    cromadas.push({ geo: new THREE.BoxGeometry(0.008, fh - 0.004, 0.060), matriz: Q.clone().multiply(T(fora * (fw / 2 - wg - 0.005), 0, -0.032)), cor: 0xcfd3d6 });
    // lâmpadas: bulbo de vidro e a capinha cromada na frente dele
    for (const [x, r] of [[xg, 1], [xp, 0.82]]) {
      const b = new THREE.CylinderGeometry(0.010 * r, 0.011 * r, 0.040, 12);
      b.rotateX(Math.PI / 2);
      lampadas.push({ geo: b, matriz: Q.clone().multiply(T(x, 0, -0.058)), cor: 0xfff3d0 });
      const capa = new THREE.SphereGeometry(0.0135 * r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      capa.rotateX(Math.PI / 2);
      cromadas.push({ geo: capa, matriz: Q.clone().multiply(T(x, 0, -0.036)), cor: 0xe9ecee });
    }
    // lente e moldura de borracha
    const gl = lente(fw - 0.002, fh - 0.002, 0.0045);
    gl.applyMatrix4(Q.clone().multiply(T(0, 0, 0.0012)));
    lentesFarol.push(gl);
    moldura(escuras, Q, fw, fh, 0.007, 0.005, BORRACHA);
  }
  {
    const g = juntarComUV(lentesFarol);
    const m = new THREE.Mesh(g, vidroDeLente(envMap, canelV, new THREE.Vector2(fw / 0.0095 / 8, 1)));
    m.renderOrder = 4;
    grupo.add(m);
    const lamp = new THREE.Mesh(juntar(lampadas), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0, emissive: 0xfff0c8, emissiveIntensity: 0.18, envMap }));
    grupo.add(lamp);
  }

  // ---------- grade: cuba preta, lâminas e as quatro argolas ----------
  {
    const [gz, gy0, gy1] = AB.grade, gw = 2 * gz, gh = gy1 - gy0;
    const Q = quadro(AB.frente, 1, 0, (gy0 + gy1) / 2);
    escuras.push({ geo: cuba(gw, gh, 0.040, 0.97), matriz: Q, cor: PRETO });
    const n = 6;
    for (let k = 0; k < n; k++) {
      const y = -gh / 2 + (k + 0.5) * gh / n;
      escuras.push({ geo: new THREE.BoxGeometry(gw - 0.004, 0.0035, 0.030), matriz: Q.clone().multiply(T(0, y, -0.016)).multiply(RX(0.42)), cor: LAMINA });
    }
    for (const x of [-gw / 4, 0, gw / 4]) escuras.push({ geo: new THREE.BoxGeometry(0.006, gh - 0.004, 0.012), matriz: Q.clone().multiply(T(x, 0, -0.030)), cor: 0x111214 });
    moldura(escuras, Q, gw, gh, 0.006, 0.004, BORRACHA);
    argolas(cromadas, Q, 0.200, 0.0035);
  }

  // ---------- lanternas: câmaras com refletor e lentes âmbar, vermelha e branca ----------
  const [lz0, lz1, ly0, ly1] = AB.lanterna;
  const lw = lz1 - lz0, lh = ly1 - ly0, lyc = (ly0 + ly1) / 2, lzc = (lz0 + lz1) / 2;
  const lentes = { ambar: [], vermelha: [], branca: [] };
  for (const lado of [-1, 1]) {
    const Q = quadro(AB.tras, -1, lado * lzc, lyc);
    const fora = lado;
    const fundo = 0.050;
    pratas.push({ geo: cuba(lw, lh, fundo, 0.95), matriz: Q, cor: 0xd0d3d6 });
    // de fora para dentro: pisca (âmbar), freio e posição (vermelha), ré (branca)
    const partes = [['ambar', 0.27], ['vermelha', 0.53], ['branca', 0.20]];
    let x0 = fora * lw / 2;
    for (const [nome, fr] of partes) {
      const w = lw * fr, xc = x0 - fora * w / 2;
      pratas.push({ geo: refletor(w - 0.006, lh - 0.010, fundo - 0.006, 0.010), matriz: Q.clone().multiply(T(xc, 0, -0.003)), cor: 0xf2f2f2 });
      const b = new THREE.SphereGeometry(0.011, 10, 8);
      pratas.push({ geo: b, matriz: Q.clone().multiply(T(xc, 0, -0.030)), cor: nome === 'ambar' ? 0xffb040 : 0xffffff });
      x0 -= fora * w;
      if (nome !== 'branca') pratas.push({ geo: new THREE.BoxGeometry(0.005, lh - 0.004, fundo - 0.004), matriz: Q.clone().multiply(T(x0, 0, -fundo / 2)), cor: 0x9a9da0 });
      const gl = lente(w - 0.0015, lh - 0.002, 0.003, 6, 4);
      gl.applyMatrix4(Q.clone().multiply(T(xc, 0, 0.001)));
      lentes[nome].push(gl);
    }
    moldura(escuras, Q, lw, lh, 0.007, 0.005, BORRACHA);
  }
  const lenteCor = (cor, opac, emis) => {
    const normal = canelH.normal.clone(), mapa = canelH.mapa.clone();
    for (const t of [normal, mapa]) { t.repeat.set(1, lh / 0.0085 / 8); t.needsUpdate = true; }
    return new THREE.MeshPhysicalMaterial({ color: cor, normalMap: normal, normalScale: new THREE.Vector2(0.8, 0.8), metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05,
      envMap, envMapIntensity: 1.0, transparent: true, opacity: opac, depthWrite: false, emissive: emis, emissiveIntensity: 0.12 });
  };
  const luzFreio = lenteCor(0xa80a0e, 0.78, 0xff1a10);
  const matAmbar = lenteCor(0xe07008, 0.76, 0x000000);
  const matBranca = lenteCor(0xe6e6e2, 0.50, 0x000000);
  for (const [nome, mat] of [['vermelha', luzFreio], ['ambar', matAmbar], ['branca', matBranca]]) {
    const m = new THREE.Mesh(juntarComUV(lentes[nome]), mat);
    m.renderOrder = 4;
    grupo.add(m);
  }

  // ---------- painel entre as lanternas: lâminas pretas e as argolas ----------
  {
    const [pz, py0, py1] = AB.painel, pw = 2 * pz, ph = py1 - py0;
    const Q = quadro(AB.tras, -1, 0, (py0 + py1) / 2);
    escuras.push({ geo: cuba(pw, ph, 0.030, 0.98), matriz: Q, cor: PRETO });
    const n = 9;
    for (let k = 0; k < n; k++) {
      const y = -ph / 2 + (k + 0.5) * ph / n;
      escuras.push({ geo: new THREE.BoxGeometry(pw - 0.004, 0.0035, 0.024), matriz: Q.clone().multiply(T(0, y, -0.013)).multiply(RX(0.45)), cor: LAMINA });
    }
    moldura(escuras, Q, pw, ph, 0.006, 0.004, BORRACHA);
    argolas(cromadas, Q, 0.170, 0.0035);
  }

  // ---------- bocas do defletor: tela de arame na entrada e colmeia no fundo ----------
  const telas = [], colmeias = [];
  for (const [zc, hz, yc, hy] of AB.bocas) {
    const tela = new THREE.PlaneGeometry(2 * hz - 0.006, 2 * hy - 0.006);
    const uv = tela.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (2 * hz) / 0.026, uv.getY(i) * (2 * hy) / 0.026);
    tela.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(1.034, yc, zc));
    telas.push(tela);
    const col = new THREE.PlaneGeometry(2 * hz - 0.012, 2 * hy - 0.012);
    const uc = col.attributes.uv;
    for (let i = 0; i < uc.count; i++) uc.setXY(i, uc.getX(i) * (2 * hz) / 0.085, uc.getY(i) * (2 * hy) / 0.085);
    col.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(1.0075, yc, zc));
    colmeias.push(col);
  }
  grupo.add(new THREE.Mesh(juntarComUV(colmeias), new THREE.MeshStandardMaterial({ map: texColmeia(), metalness: 0.55, roughness: 0.5, envMap, envMapIntensity: 0.5 })));
  grupo.add(new THREE.Mesh(juntarComUV(telas), new THREE.MeshStandardMaterial({ color: 0x1a1b1d, alphaMap: texTela(), alphaTest: 0.5, metalness: 0.5, roughness: 0.55, side: THREE.DoubleSide })));

  grupo.add(new THREE.Mesh(juntar(escuras), matEscuro));
  grupo.add(new THREE.Mesh(juntar(cromadas), matCromo));
  grupo.add(new THREE.Mesh(juntar(pratas), matPrata));
  return { grupo, luzFreio };
}

// Junta geometrias já posicionadas, guardando o UV
function juntarComUV(geos) {
  const pos = [], nor = [], uv = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
