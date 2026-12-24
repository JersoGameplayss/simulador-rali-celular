// Peças que os carros gerados por campo de distância compartilham: o quadro de uma
// abertura na carroceria, cubas, refletores, lentes, molduras, telas e as texturas
// feitas na hora (caneluras das lentes e tela de arame). Usado por detalhes_quattro.js
// e detalhes_delta.js.

import * as THREE from 'three';
import { juntar } from './modelo.js';

// Quadro de uma abertura: origem no centro dela, sobre a face x = a + b.y. Eixo x local
// para a direita de quem olha o carro de fora, y para cima acompanhando a face, z para fora.
export function quadro([a, b], dir, zc, yc) {
  const V = new THREE.Vector3(b, 1, 0).normalize();
  const N = new THREE.Vector3(1, -b, 0).normalize().multiplyScalar(dir);
  const U = new THREE.Vector3().crossVectors(V, N);
  return new THREE.Matrix4().makeBasis(U, V, N).setPosition(a + b * yc, yc, zc);
}
export const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
export const RX = (a) => new THREE.Matrix4().makeRotationX(a);

// Cuba: quatro paredes (e o fundo, se pedido) viradas para dentro, boca de w x h em z = 0
export function cuba(w, h, fundo, afunila = 0.92, comFundo = true) {
  const a = w / 2, b = h / 2, c = a * afunila, d = b * afunila, z = -fundo;
  const p = [];
  const face = (A, B, C, D) => { p.push(...A, ...B, ...C, ...A, ...C, ...D); };
  const f0 = [-a, -b, 0], f1 = [a, -b, 0], f2 = [a, b, 0], f3 = [-a, b, 0];
  const t0 = [-c, -d, z], t1 = [c, -d, z], t2 = [c, d, z], t3 = [-c, d, z];
  if (comFundo) face(t0, t1, t2, t3);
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
export function refletor(w, h, fundo, rasoCanto = 0.012) {
  const g = new THREE.PlaneGeometry(w, h, 16, 10);
  const k = (w * w / 4 + h * h / 4) / (fundo - rasoCanto);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -(fundo - (p.getX(i) ** 2 + p.getY(i) ** 2) / k));
  g.computeVertexNormals();
  return g;
}

// Lente: folha levemente abaulada para fora
export function lente(w, h, abaulado = 0.004, nu = 16, nv = 8) {
  const g = new THREE.PlaneGeometry(w, h, nu, nv);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = 2 * p.getX(i) / w, v = 2 * p.getY(i) / h;
    p.setZ(i, abaulado * (1 - u * u * u * u) * (1 - v * v * v * v));
  }
  g.computeVertexNormals();
  return g;
}

// Retângulo de cantos redondos (contorno para chapas e molduras)
export function contorno(w, h, r, alvo = new THREE.Shape()) {
  const a = w / 2, b = h / 2;
  alvo.moveTo(-a + r, -b); alvo.lineTo(a - r, -b); alvo.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false);
  alvo.lineTo(a, b - r); alvo.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
  alvo.lineTo(-a + r, b); alvo.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false);
  alvo.lineTo(-a, -b + r); alvo.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
  return alvo;
}

// Moldura de cantos redondos em volta de um vão de w x h: anel de `larg`, com `alto` de espessura
export function moldura(w, h, r, larg, alto) {
  const s = contorno(w + 2 * larg, h + 2 * larg, r + larg);
  s.holes.push(contorno(w, h, r, new THREE.Path()));
  return new THREE.ExtrudeGeometry(s, { depth: alto, bevelEnabled: false, curveSegments: 5 });
}

// ---------- texturas feitas na hora ----------
export function texCaneluras(n = 8, vertical = true) {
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

export function texTela() {
  // tela de arame em losangos: os fios ficam, o meio é vazado
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = '#fff'; g.lineWidth = 6.5; g.lineCap = 'square';
  for (const [x0, y0, x1, y1] of [[0, 0, 64, 64], [0, 64, 64, 0], [-32, 32, 32, 96], [32, -32, 96, 32], [-32, 32, 32, -32], [32, 96, 96, 32]]) {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Vidro: quase transparente de frente, mas o reflexo aparece inteiro (a transparência
// cede onde há brilho), como numa lente de verdade
export function vidroDeLente(envMap, tex, repete) {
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

// Plano com a tela de arame: w x h, com o UV em malhas de `passo` metros
export function planoTela(w, h, passo) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / passo, uv.getY(i) * h / passo);
  return g;
}

// Junta geometrias já posicionadas (posição e normal)
export function juntarSimples(geos) {
  return juntar(geos.map((geo) => ({ geo, cor: 0xffffff })), false);
}

// Junta geometrias já posicionadas, guardando o UV
export function juntarComUV(geos) {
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
