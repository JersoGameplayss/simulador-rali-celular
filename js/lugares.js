// O que é só de cada lugar: Fafe (o granito, as eólicas, o Confurco, a Casa do Penedo e o salto) e a Islândia
// (lava com musgo, lagos, poças e os postes amarelos da estrada). Cada lugar diz ao desenho do estágio
// (js/imagem.js) o céu e a luz, a cor do chão de perto e de longe, a cor da pista, as plantas e as peças.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { texturasFafe, texturasIslandia, texMetros, texFaixas, FAIXAS } from './texturas_lugares.js';
import { lagos, pocas } from './agua.js';
import { Malha, geoMureta, pano, alturaDoChao } from './beira.js';

function sorteio(semente) {
  let s = (Math.abs(Math.floor(semente)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
const noSentido = (est, s) => (est.invertido ? est.n - 1 - s : s);      // m do traçado de ida -> estação deste sentido

// Percorre a beira dos dois lados de `passo` em `passo` m; `poe(lista, d, margem, ...resto)` acrescenta um ponto
// [x, y, z, ...resto] a d m do eixo, se ali couber (nem noutro trecho da estrada, nem numa casa)
function naBeira(im, est, r, passo, fn) {
  for (let s = 2; s < est.n - 4; s += passo) {
    const i = Math.floor(s), hw = est.larg[i] / 2, k = est.kap[i], ac = est.acost[i];
    for (const lado of [-1, 1]) {
      const limite = Math.min(lado * k > 0 ? im.raioMin[i] * 0.8 : 1e9, est.folgaLado(i, lado) - 2), { enc, W } = est.taludeLado(i, lado);
      const poe = (lista, d, margem, ...resto) => {
        const ss = s + r() * passo;
        if (d > limite) return;
        const y = im._alturaEm(est, ss, lado * d); if (y === null) return;
        const p = est.pontoCentral(ss, lado * d);
        if (est.pertoDeOutroTrecho(p.x, p.z, i, d, margem) || im._pertoDeCasa(est, p.x, p.z, margem)) return;
        lista.push([p.x, y, p.z, ...resto]);
      };
      fn(i, lado, hw + ac, hw + ac + 0.8 + (enc > 0 ? Math.min(W, 3) : 0), poe, enc, W);
    }
  }
}

// ---------- Fafe ----------

// Eólicas de 78 m de torre e rotor de 87 m, todas viradas para o vento; o rotor gira na placa de vídeo
function eolicas(im, est) {
  const branco = [0.94, 0.95, 0.96], torre = new Malha(), rotor = new Malha(), N = 12;
  for (let k = 0; k < N; k++) {
    const a = (q) => q / N * 2 * Math.PI, p = (q, raio, y) => [Math.cos(a(q)) * raio, y, Math.sin(a(q)) * raio];
    for (const [r0, y0, r1, y1, cor] of [[3.1, -3, 3.1, 0.35, [0.62, 0.61, 0.58]], [2.15, 0.3, 1.75, 30, branco], [1.75, 30, 1.2, 76.4, branco]]) torre.quad(p(k + 1, r0, y0), p(k, r0, y0), p(k, r1, y1), p(k + 1, r1, y1), cor);
    torre.quad(p(k + 1, 3.1, 0.35), p(k, 3.1, 0.35), [0, 0.35, 0], [0, 0.35, 0], [0.62, 0.61, 0.58]);
  }
  torre.caixa(-3.4, 7.6, 76.2, 79.9, -1.75, 1.75, branco);
  torre.caixa(6, 7.4, 79.9, 80.9, -0.9, 0.9, [0.8, 0.81, 0.82]);
  torre.quad([-0.62, 0.35, 2.18], [0.62, 0.35, 2.18], [0.62, 2.7, 2.16], [-0.62, 2.7, 2.16], [0.34, 0.37, 0.4]);
  // cubo e três pás, girando em volta do eixo x, com a origem no centro do rotor
  for (let k = 0; k < 8; k++) { const p = (q) => [-3.4, Math.cos(q / 4 * Math.PI) * 1.5, Math.sin(q / 4 * Math.PI) * 1.5], f = (q) => [-5.4, Math.cos(q / 4 * Math.PI) * 0.8, Math.sin(q / 4 * Math.PI) * 0.8]; rotor.quad(p(k), p(k + 1), f(k + 1), f(k), branco); rotor.quad(f(k), f(k + 1), [-6, 0, 0], [-6, 0, 0], branco); }
  const pas = [[1.2, 1.1, 0.5], [7, 1.75, 0.5], [18, 1.3, 0.24], [32, 0.8, 0.1], [43.5, 0.2, 0.03]];      // [distância ao centro, meia corda, torção]
  for (let b = 0; b < 3; b++) for (let k = 0; k < pas.length - 1; k++) {
    const a = b * 2 * Math.PI / 3, p = ([R, w, t], s) => { const u = s * w, x = -4.5 + u * Math.sin(t), z = u * Math.cos(t) + w * 0.5; return [x, R * Math.cos(a) - z * Math.sin(a), R * Math.sin(a) + z * Math.cos(a)]; };
    rotor.quad(p(pas[k], -1), p(pas[k], 1), p(pas[k + 1], 1), p(pas[k + 1], -1), branco);
  }
  const tempo = { value: 0 }, mat = new THREE.MeshLambertMaterial({ vertexColors: true }), matR = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  matR.onBeforeCompile = (sh) => {
    sh.uniforms.tempo = tempo;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform float tempo;
        vec3 gira( vec3 v ) { float a = tempo * 1.25 + instanceMatrix[ 3 ].x * 0.37; float c = cos( a ), s = sin( a ); return vec3( v.x, v.y * c - v.z * s, v.y * s + v.z * c ); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = gira( objectNormal );')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = gira( transformed );');
  };
  matR.customProgramCacheKey = () => 'eolica';
  im.animado.push((dt) => { tempo.value += dt; });
  const o = new THREE.Object3D(), poe = (alt) => (m, [x, y, z], k) => { o.position.set(x, y + alt, z); o.rotation.set(0, -0.75 + 0.12 * Math.sin(x), 0); o.updateMatrix(); m.setMatrixAt(k, o.matrix); };
  const lista = est.eolicas.map(([x, z, y]) => [x, alturaDoChao(est, x, z, { i: 0 }) ?? y, z]);
  return [[torre, mat, 0], [rotor, matR, 78]].map(([M, mt, alt]) => {
    const m = new THREE.InstancedMesh(M.geo(), mt, lista.length); lista.forEach((it, k) => poe(alt)(m, it, k));
    m.computeBoundingSphere(); m.boundingSphere.radius += 60; m.name = 'eolica';
    return m;
  });
}

// Penedo de granito: bola lisa e gasta, mais larga em cima do que no pé
function geoPenedo() {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, cor = [];
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), e = 1 + 0.09 * Math.sin(x * 2.1 + z * 1.4 + 1) + 0.06 * Math.sin(z * 3.3 - y * 2.2), pe = 0.86 + 0.14 * smoothstep(-1, 0.1, y);
    p.setXYZ(k, x * e * pe, y * e, z * e * pe); n.setXYZ(k, x, y, z); uv.setXY(k, (x + y * 0.5) * 1.3, (z + y) * 1.3);
    const c = (0.5 + 0.5 * smoothstep(-0.7, 0.5, y)) * (1 - 0.16 * smoothstep(0.1, 0.5, ruido2(x * 2.4 + 5, z * 2.4 + y * 2, 101))); cor.push(c, c * 0.985, c * 0.95);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  return g;
}

// Casa do Penedo: a casa de pedra encaixada entre penedos redondos, com telhado de duas águas e chaminé de cano
function casaDoPenedo(im, est, M) {
  const [x0, z0] = est.marcos.casa_do_penedo, y0 = alturaDoChao(est, x0, z0, { i: 0 }), L = est._localizar(x0, z0, { i: 0 }), P = est.pontoCentral(L.i, 0);
  if (y0 === null) return [];
  const giro = Math.atan2(P.x - x0, P.z - z0) + 0.35, c = Math.cos(giro), s = Math.sin(giro), W = ([x, y, z]) => [x0 + x * c + z * s, y0 + y, z0 - x * s + z * c];   // +z da casa olha para a estrada
  const parede = new Malha(), liso = new Malha(), q = (m, a, b, d, e, cor, uv) => m.quad(W(a), W(b), W(d), W(e), cor, uv), g = [0.92, 0.88, 0.8], telha = [0.47, 0.4, 0.33], sob = [0.2, 0.18, 0.16];
  const X = 4.2, Z = 2.9, H = 3.3, K = 5;                     // meia largura, meia profundidade, beiral e cumeeira
  q(parede, [-X, -1, Z], [X, -1, Z], [X, H, Z], [-X, H, Z], g, [0, 0, 4, 2]); q(parede, [X, -1, -Z], [-X, -1, -Z], [-X, H, -Z], [X, H, -Z], g, [0, 0, 4, 2]);
  for (const l of [1, -1]) { q(parede, [l * X, -1, l * Z], [l * X, -1, -l * Z], [l * X, H, -l * Z], [l * X, H, l * Z], g, [0, 0, 3, 2]); q(parede, [l * X, H, l * Z], [l * X, H, -l * Z], [l * X, K, 0], [l * X, K, 0], g, [0, 0, 3, 1]); }
  for (const l of [1, -1]) {
    const b = l * (Z + 0.55), yb = H - 0.32, a = l * (X + 0.5);
    q(liso, [-a, yb, b], [a, yb, b], [a, K + 0.22, 0], [-a, K + 0.22, 0], telha); q(liso, [-a, yb - 0.24, b], [a, yb - 0.24, b], [a, yb, b], [-a, yb, b], [0.36, 0.31, 0.26]); q(liso, [a, yb - 0.24, b], [-a, yb - 0.24, b], [-a, K - 0.02, 0], [a, K - 0.02, 0], sob);
    for (let k = -9; k <= 9; k++) { const x = k * (X + 0.4) / 9.2; q(liso, [x - 0.07 * l, yb + 0.03, b * 1.002], [x + 0.07 * l, yb + 0.03, b * 1.002], [x + 0.07 * l, K + 0.27, 0], [x - 0.07 * l, K + 0.27, 0], k % 3 ? [0.38, 0.32, 0.26] : [0.55, 0.47, 0.38]); }
  }
  const vao = (x, y, w, h, cor) => { q(liso, [x - w - 0.09, y - 0.09, Z + 0.02], [x + w + 0.09, y - 0.09, Z + 0.02], [x + w + 0.09, y + h + 0.09, Z + 0.02], [x - w - 0.09, y + h + 0.09, Z + 0.02], [0.6, 0.57, 0.5]); q(liso, [x - w, y, Z + 0.04], [x + w, y, Z + 0.04], [x + w, y + h, Z + 0.04], [x - w, y + h, Z + 0.04], cor); };
  vao(-1.5, -0.05, 0.5, 2.05, [0.13, 0.14, 0.15]); vao(-0.35, 1.9, 0.32, 0.5, [0.1, 0.12, 0.15]); vao(-2.9, 1.8, 0.3, 0.45, [0.1, 0.12, 0.15]);
  for (let k = 0; k < 6; k++) { const p = (t, y) => [-3.3 + 0.17 * Math.cos(t / 3 * Math.PI), y, -0.5 + 0.17 * Math.sin(t / 3 * Math.PI)]; q(liso, p(k + 1, 4), p(k, 4), p(k, 6.4), p(k + 1, 6.4), [0.1, 0.1, 0.11]); }
  const malhas = [[parede, M.cantaria], [liso, M.liso]].map(([m, mat]) => { const h = m.geo(); h.computeBoundingSphere(); return new THREE.Mesh(h, mat); });
  // os penedos: esferas de granito gastas, com a normal lisa
  const cor = new THREE.Color(), T = LUGARES.fafe.tema.rocha, o = new THREE.Object3D(), pedra = geoPenedo();
  const B = [[4.5, 1.7, 2.1, 4.1, 2.9, 3, 0.3], [-5.1, 1.2, 1, 2.7, 2.4, 2.5, 1.2], [4.2, 1.8, -3.4, 3.4, 2.8, 2.8, 2.2], [-4.4, 1.3, -3.4, 2.7, 2.3, 2.4, 4], [9.6, 0.2, -1.5, 2.4, 1.5, 2, 5.2], [-9.4, 0.1, 3.4, 1.9, 1.2, 1.6, 0.8]];
  const m = new THREE.InstancedMesh(pedra, im.mat.pedra, B.length);
  B.forEach(([x, y, z, a, b, e, t], k) => { o.position.set(...W([x, y, z])); o.rotation.set(0, giro + t, 0); o.scale.set(a, b, e); o.updateMatrix(); m.setMatrixAt(k, o.matrix); const v = 0.9 + 0.05 * (k % 3); m.setColorAt(k, cor.setRGB(v * T[0], v * T[1], v * T[2])); });
  m.computeBoundingSphere(); malhas.push(m);
  for (const k of malhas) k.userData.alcance = 2200;
  return malhas;
}

// Guarda-corpo de aço da estrada nacional: a chapa em W nos postes, um pano a cada 4 m
function geoGuarda() {
  const M = new Malha(), aco = [0.72, 0.74, 0.75], perfil = [[0.42, 0], [0.5, 0.05], [0.57, 0.01], [0.64, 0.05], [0.72, 0]];
  M.caixa(-0.012, 0.012, -0.5, 0.7, -0.1, -0.02, [0.5, 0.51, 0.52]);
  for (let k = 0; k < 4; k++) {
    const [y0, z0] = perfil[k], [y1, z1] = perfil[k + 1], v = k % 2 ? 0.86 : 1.06, c = aco.map((x) => x * v);
    M.quad([0, y0, z0], [1, y0, z0], [1, y1, z1], [0, y1, z1], c); M.quad([1, y0, z0 - 0.01], [0, y0, z0 - 0.01], [0, y1, z1 - 0.01], [1, y1, z1 - 0.01], aco.map((x) => x * 0.7));
  }
  return M.geo();
}

function pecasFafe(im, est) {
  const malhas = [...eolicas(im, est)], M = im.matBeira, r = sorteio(est.semente * 3 + 5);
  if (est.marcos.casa_do_penedo) malhas.push(...casaDoPenedo(im, est, M));
  const naLinha = (s0, s1, d, passo = 4) => {                   // panos de `passo` m seguindo a estrada, a d m do eixo
    const L = []; let ant = null;
    for (let s = s0; s <= s1; s += passo) { const y = im._alturaEm(est, s, d), q = est.pontoCentral(s, d), p = y === null ? null : [q.x, y, q.z]; if (p && ant) L.push([...ant, ...p]); ant = p; }
    return L;
  };
  // muros de pedra seca do mapa
  const muros = [];
  for (const L of est.muros) for (let k = 0; k + 3 < L.length; k += 2) {
    const a = alturaDoChao(est, L[k], L[k + 1], { i: 0 }), b = alturaDoChao(est, L[k + 2], L[k + 3], { i: 0 });
    if (a !== null && b !== null && Math.abs(a - b) < 3) muros.push([L[k], a, L[k + 1], L[k + 2], b, L[k + 3]]);
  }
  if (!M.muretaClara) { M.muretaClara = M.mureta.clone(); M.muretaClara.color.setRGB(1.35, 1.36, 1.32); }        // granito cinza-claro
  if (muros.length) malhas.push(...im._instancias(geoMureta(r, 1.7), M.muretaClara, muros, 420, pano));
  const faixas = new Malha(), W = 1 / FAIXAS;
  const faixa = (s0, s1, lado, d, qual) => {                    // pano de propaganda baixo, dos dois lados
    naLinha(s0, s1, lado * d).forEach(([x0, y0, z0, x1, y1, z1], k) => {
      const q = typeof qual === 'number' ? qual : qual[k % qual.length], uv = [0, 1 - (q + 1) * W, 1, 1 - q * W], a = [x0, y0 + 0.12, z0], b = [x1, y1 + 0.12, z1], c = [x1, y1 + 0.98, z1], e = [x0, y0 + 0.98, z0];
      if (lado > 0) { faixas.quad(b, a, e, c, [1, 1, 1], uv); faixas.quad(a, b, c, e, [0.6, 0.6, 0.6], [0.01, uv[1] + 0.01, 0.02, uv[1] + 0.02]); } else { faixas.quad(a, b, c, e, [1, 1, 1], uv); faixas.quad(b, a, e, c, [0.6, 0.6, 0.6], [0.01, uv[1] + 0.01, 0.02, uv[1] + 0.02]); }
    });
  };
  const S = (s) => noSentido(est, s), ld = est.invertido ? -1 : 1, entre = (a, b) => [Math.min(S(a), S(b)), Math.max(S(a), S(b))], i = (s) => Math.floor(clamp(s, 0, est.n - 1)), meia = (s) => est.larg[i(s)] / 2 + est.acost[i(s)];
  // Confurco: guarda-corpo por fora do asfalto (à direita de quem desce), faixas do outro lado
  const [c0, c1] = entre(9184, 9258), guarda = naLinha(c0, c1, ld * (meia(S(9220)) + 0.6));
  malhas.push(...im._instancias(geoGuarda(), M.liso, guarda, 420, pano));
  faixa(...entre(9196, 9240), -ld, meia(S(9220)) + 1.4, [0, 1]); faixa(...entre(9268, 9300), -ld, meia(S(9280)) + 1.6, [1, 2]);
  // salto da Pedra Sentada: pórtico na crista, faixas e as plaquinhas de distância na descida
  const jp = est.saltos[est.invertido ? 0 : est.saltos.length - 1], d0 = meia(jp) + 1.5;
  const arco = im._portico(est, jp - 6, 0x15181d, 'FAFE'); malhas.push(arco);
  for (const l of [1, -1]) faixa(jp + 6, jp + 46, l, d0, l > 0 ? [2, 3] : [3, 0]);
  const placa = new Malha();
  for (let k = 0; k < 10; k++) {
    const s = jp + 5 * (k + 1), y = im._alturaEm(est, s, d0 - 0.5), p = est.pontoCentral(s, d0 - 0.5), q = est.pontoCentral(s - 10, 0); if (y === null) continue;
    const a = Math.atan2(q.x - p.x, q.z - p.z), dx = Math.cos(a) * 0.2, dz = -Math.sin(a) * 0.2, y0 = y + 0.45, y1 = y + 0.85;
    placa.quad([p.x - dx, y0, p.z - dz], [p.x + dx, y0, p.z + dz], [p.x + dx, y1, p.z + dz], [p.x - dx, y1, p.z - dz], [1, 1, 1], [k / 10, 0, (k + 1) / 10, 1]);
    placa.quad([p.x - dx * 0.12, y - 0.1, p.z - dz * 0.12], [p.x + dx * 0.12, y - 0.1, p.z + dz * 0.12], [p.x + dx * 0.12, y0, p.z + dz * 0.12], [p.x - dx * 0.12, y0, p.z - dz * 0.12], [0.6, 0.55, 0.45], [0.01, 0.2, 0.02, 0.3]);
  }
  const T = (im.texFafe ||= { metros: new THREE.MeshLambertMaterial({ map: texMetros(), vertexColors: true, side: THREE.DoubleSide }), faixas: new THREE.MeshLambertMaterial({ map: texFaixas(), vertexColors: true }) });
  for (const [m, mat] of [[placa, T.metros], [faixas, T.faixas]]) if (m.pos.length) { const g = m.geo(); g.computeBoundingSphere(); const h = new THREE.Mesh(g, mat); h.userData.alcance = 420; malhas.push(h); }
  return malhas;
}

// Árvores do mapa com a espécie pela altura (eucalipto, pinheiro-bravo, carvalho), giesta em flor e almofadas de urze
// e tojo nas manchas de mato, feto e capim alto rente à estrada
function plantasFafe(im, est) {
  const r = sorteio(est.semente * 31 + 17), esp = [[], [], [], [], [], []], capim = [], pedras = [];
  naBeira(im, est, r, 2, (i, lado, beira, b, poe, enc, W) => {
    const hw = est.larg[i] / 2, [mato, pasto] = est.cobre(i, lado * (b + 4)), tufo = ruido2(i / 23, lado * 9, 51), flor = ruido2(i / 60, lado * 4, 52), rua = est.sup[i] === 0, giro = () => r() * Math.PI;
    if (r() < 0.85) poe(capim, beira - 0.3 + r() * 1.1, 0.6, 0.24 + r() * 0.3, giro());
    if (r() < 0.8) poe(capim, beira + 0.3 + r() * 1.8, 0.6, 0.32 + r() * 0.42, giro());
    if (r() < 0.7) poe(capim, b + r() * 3, 0.6, 0.45 + r() * 0.5, giro());
    for (let k = 0; k < 3; k++) if (r() < 0.6) poe(capim, b + 2 + r() * [14, 26, 44][k], 0.6, 0.4 + r() * 0.6, giro());
    if (r() < 0.12 + 0.5 * smoothstep(0, 0.5, tufo) * (0.4 + mato)) { const h = 0.7 + r() * 0.75; poe(esp[4], b + 0.4 + r() * 5, 1, h * 4, giro(), r(), h * 0.5); }
    if (r() < 0.5 * smoothstep(0.12, 0.5, flor) * (0.35 + mato) && enc < 2.5) { const h = 0.9 + r() * 1.3; poe(esp[3], b + 1.3 + r() * 7, 1.4, h * 4, giro(), r(), h * 0.7); }
    if (r() < 0.2 * mato) { const h = 0.7 + r() * 1.2; poe(esp[3], b + 7 + r() * 34, 1.4, h * 4, giro(), r(), h * 0.6); }
    const moita = smoothstep(-0.45, 0.3, ruido2(i / 13, lado * 7, 55));
    for (let k = 0; k < 3; k++) if (r() < 0.75 * moita * (mato + 0.3 * pasto)) { const h = 0.32 + r() * r() * 0.55; poe(esp[5], b + 1 + r() * [6, 20, 60][k], 1, h * 4, giro(), r(), h * 1.1); }
    if (r() < 0.22) poe(pedras, hw + 0.1 + r() * est.acost[i], 0.2, 0.04 + r() * r() * 0.11, r());
    if (enc > 0.35) for (let k = 0; k < 2; k++) if (r() < 0.22 + 0.4 * smoothstep(-0.2, 0.3, tufo)) poe(pedras, beira + 0.35 + r() * (W + 0.9), 0.2, 0.15 + r() * r() * 0.55, r());      // granito aflorando no barranco
    if (!rua && r() < 0.06) poe(pedras, hw - 0.15 - r() * 0.6, -0.3, 0.03 + r() * 0.03, r());
  });
  im._plantar(est, r, esp, (h, x, z, fora) => {
    if (h < 2.2) return [r() < 0.55 ? 3 : 4, Math.min(h, 1.7) * 4, h * 0.6];
    // eucaliptal e pinhal em talhões; o carvalho nos vales e junto das casas
    const talhao = ruido2(x / 260, z / 260, 53) + 0.35 * ruido2(x / 60, z / 60, 54);
    const e = h > 7 && talhao > 0 ? (r() < 0.88 ? 0 : 1) : h > 4.5 && talhao > -0.35 ? (r() < 0.8 ? 1 : 2) : r() < 0.72 ? 2 : 1;
    const escala = h * [1.06, 1.08, 1.12][e];
    return [e, e === 2 ? Math.min(escala, (fora + 1.2) * 2.1) : escala, est.naMata(x, z) && fora > 14 ? 0 : Math.min(h * 0.2, 2.6)];
  }, (x, z) => (est.naMata(x, z) ? 1 : 0));
  return im._malhasPlantas(esp, capim, pedras, { colunas: 6, baixas: [4, 5], larg: [0.5, 0.5, 0.74, 0.5, 0.5, 0.66], recorte: [[0.55, 1], [0.8, 1], [0.86, 1, 0.93], [0.92, 0.8, 0.26], [0.95, 1, 0.27], [0.9, 0.72, 0.25]], tom: [1.12, 1.05, 0.96] });
}

// ---------- Islândia ----------

// Cor da pista por trecho, no sentido de ida: [km, r, g, b], tirada das fotos aéreas (escória cinza, castanha e, na
// subida do lago, alaranjada)
const PISTA_ISLANDIA = [[0, 0.8, 0.8, 0.82], [2.6, 0.82, 0.8, 0.8], [3.4, 1.14, 1.03, 0.92], [7.6, 1.12, 1.0, 0.9], [8.4, 0.98, 0.86, 0.85], [9.8, 1, 0.86, 0.82], [10.6, 1.2, 0.92, 0.72], [12.8, 1.16, 0.9, 0.72],
  [13.8, 0.95, 0.94, 0.94], [14.8, 0.98, 0.95, 0.92], [15.6, 1.14, 1.02, 0.9], [17.8, 1.08, 0.96, 0.86], [18.6, 0.9, 0.79, 0.7], [20.6, 0.88, 0.78, 0.7], [21.6, 0.78, 0.78, 0.8], [30, 0.76, 0.77, 0.8]];
const _t = [1, 1, 1];
function tomIslandia(est, s) {
  const km = (noSentido(est, s) - 70) / 1000, T = PISTA_ISLANDIA;
  let k = 0; while (k < T.length - 2 && km > T[k + 1][0]) k++;
  const f = clamp((km - T[k][0]) / (T[k + 1][0] - T[k][0]), 0, 1);
  for (let c = 0; c < 3; c++) _t[c] = T[k][c + 1] * (1 - f) + T[k + 1][c + 1] * f;
  return _t;
}

// Pedra de lava: blocos de faces lascadas (bola puxada para a caixa, torta e mais estreita em cima) e almofadas de
// musgo claro. `partes`: blocos [x, z, raio, altura, detalhe, musgo de 0 a 1] e almofadas [x, z, raio, altura].
function geoLava(semente, blocos, almofadas = []) {
  const pos = [], nor = [], uv = [], cor = [], ROCHA = [0.66, 0.61, 0.59], MUSGO = [2.05, 2.2, 1.42], r = sorteio(semente * 733 + 5);
  const tri = (P, liso, musgo, altura) => {
    const [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    const meio = [(a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3], m = musgo * smoothstep(0.42, 0.66, n[1] + 0.3 * ruido2(meio[0] * 3 + semente, meio[1] * 3, 97) + 0.25 * (musgo - 0.6)), tom = 0.86 + 0.28 * r();
    P.forEach((p, q) => {
      const w = 0.2 + 0.55 * m, N = liso ? liso[q] : n, no = [n[0] * (1 - w) + N[0] * w, n[1] * (1 - w) + N[1] * w, n[2] * (1 - w) + N[2] * w], k = Math.hypot(...no), pe = 0.42 + 0.58 * smoothstep(-0.05, 0.75, p[1] / altura);
      pos.push(...p); nor.push(no[0] / k, no[1] / k, no[2] / k);
      const X = Math.abs(n[0]), Y = Math.abs(n[1]), Z = Math.abs(n[2]);
      uv.push(...(Y >= X && Y >= Z ? [p[0], p[2]] : X > Z ? [p[2], p[1]] : [p[0], p[1]]).map((t) => t * 0.8 + semente * 0.37));
      for (let c = 0; c < 3; c++) cor.push(pe * tom * (ROCHA[c] * (1 - m) + MUSGO[c] * m));
    });
  };
  for (const [cx, cz, raio, alt, detalhe, musgo] of blocos) {
    const g = new THREE.IcosahedronGeometry(1, detalhe), gi = new THREE.Euler(r() * 6, r() * 6, r() * 6), v = new THREE.Vector3(), f = r() * 6, tx = (r() - 0.5) * 0.5, tz = (r() - 0.5) * 0.5, sx = 0.8 + r() * 0.45, sz = 0.8 + r() * 0.45, S = r() * 90, A = g.attributes.position, V = [], L = [];
    for (let k = 0; k < A.count; k++) {
      v.fromBufferAttribute(A, k).applyEuler(gi); const { x, y, z } = v, caixa = (Math.abs(x) ** 3.6 + Math.abs(y) ** 3.6 + Math.abs(z) ** 3.6) ** (-1 / 3.6);
      const e = caixa * (1 + 0.3 * ruido2(x * 2.3 + S, z * 2.3 + y * 1.7, 95)), h = y * e, X = x * e * sx * (1 - 0.16 * h) + tx * h, Z = z * e * sz * (1 - 0.16 * h) + tz * h, C = Math.cos(f), D = Math.sin(f);
      V.push([cx + raio * (X * C - Z * D), alt * (0.42 + 0.58 * h), cz + raio * (X * D + Z * C)]);
      const q = [x * C - z * D, y * 1.4, x * D + z * C], l = Math.hypot(...q); L.push(q.map((t) => t / l));
    }
    for (let k = 0; k < V.length; k += 3) tri([V[k], V[k + 1], V[k + 2]], [L[k], L[k + 1], L[k + 2]], musgo, alt);
  }
  for (const [cx, cz, raio, alt] of almofadas) {       // cúpula macia, com a beira escura onde encosta no chão
    const N = 7, R = [[1, -0.22], [0.86, 0.42], [0.5, 0.86], [0, 1]], S = r() * 90, p = (q, k) => { const a = q / N * 2 * Math.PI, t = R[k][0] * (1 + 0.32 * ruido2(Math.cos(a) * 1.2 + S, Math.sin(a) * 1.2, 98)); return [cx + raio * t * Math.cos(a), alt * R[k][1], cz + raio * t * Math.sin(a)]; };
    const n = (q, k) => { const a = q / N * 2 * Math.PI, h = [0.35, 0.75, 1.1, 1][k], x = R[k][0] * Math.cos(a), z = R[k][0] * Math.sin(a), l = Math.hypot(x, h, z); return [x / l, h / l, z / l]; };
    const ponto = (q, k) => { pos.push(...p(q, k)); nor.push(...n(q, k)); const P = p(q, k), t = [0.34, 0.8, 1.02, 1.06][k] * (0.9 + 0.3 * ruido2(P[0] * 4 + S, P[2] * 4, 99)); uv.push(P[0] * 0.9 + S, P[2] * 0.9); cor.push(MUSGO[0] * t, MUSGO[1] * t, MUSGO[2] * t); };
    for (let q = 0; q < N; q++) for (let k = 0; k < 3; k++) { ponto(q, k); ponto(q, k + 1); ponto(q + 1, k); if (k < 2) { ponto(q + 1, k); ponto(q, k + 1); ponto(q + 1, k + 1); } }
  }
  const g = new THREE.BufferGeometry();
  for (const [nome, a, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', cor, 3]]) g.setAttribute(nome, new THREE.Float32BufferAttribute(a, t));
  return g;
}

// As pedras da Islândia: 0 e 1 soltas; 2 bloco com pedras em volta; 3 afloramento, blocos amontoados com musgo entre eles.
// Depois, o 2 e o 3 vistos de longe.
function pedrasDeLava() {
  const monte = [[-0.12, 0.06, 0.52, 0.78, 1, 0.75], [0.46, -0.3, 0.36, 0.56, 1, 0.9], [-0.62, -0.3, 0.27, 0.42, 0, 0.5], [0.34, 0.5, 0.29, 0.4, 0, 0.9], [-0.42, 0.62, 0.22, 0.3, 0, 0.2], [0.86, 0.12, 0.19, 0.26, 0, 0.3], [-0.05, -0.72, 0.22, 0.3, 0, 0.8]];
  const media = [[0, 0, 0.6, 0.86, 1, 0.75], [0.68, 0.2, 0.28, 0.4, 0, 0.3], [-0.45, 0.62, 0.24, 0.32, 0, 0.8]];
  const simples = (L) => L.map(([x, z, raio, alt, , musgo]) => [x, z, raio, alt, 0, musgo]);
  return [
    geoLava(1, [[0, 0, 0.92, 1, 0, 0]]), geoLava(4, [[0, 0, 0.9, 1.1, 1, 0]]),
    geoLava(7, media, [[-0.5, -0.32, 0.5, 0.3]]),
    geoLava(11, monte, [[-0.52, 0.2, 0.44, 0.34], [0.12, 0.78, 0.42, 0.24], [0.8, -0.05, 0.4, 0.26], [0.1, -0.66, 0.46, 0.28]]),
    geoLava(7, simples(media.slice(0, 2))), geoLava(11, simples(monte.slice(0, 4))),
  ];
}

function plantasIslandia(im, est) {
  const r = sorteio(est.semente * 31 + 17), esp = [[], []], capim = [], pedras = [[], [], [], []];      // pedras: soltas miúdas, soltas, lava com musgo média e grande
  naBeira(im, est, r, 2, (i, lado, beira, b, poe) => {
    const hw = est.larg[i] / 2, C = est.cobre(i, lado * (b + 5)), musgo = C[0], verde = C[1], C2 = est.cobre(i, lado * (b + 30)), musgo2 = C2[0], verde2 = C2[1], giro = () => r() * Math.PI;
    const tufo = ruido2(i / 17, lado * 9, 51), monte = smoothstep(-0.15, 0.45, ruido2(i / 46, lado * 3, 55));
    // capim cor de palha rente à estrada e nas baixadas verdes; urze e salgueiro rasteiro em manchas
    if (r() < 0.2 + 0.5 * verde + 0.35 * smoothstep(0, 0.5, tufo)) poe(capim, beira + 0.2 + r() * 2.6, 0.5, 0.26 + r() * 0.34, giro());
    if (r() < 0.75 * verde + 0.1) poe(capim, b + 1.5 + r() * 12, 0.6, 0.3 + r() * 0.36, giro());
    if (r() < 0.6 * verde2) poe(capim, b + 12 + r() * 30, 0.6, 0.32 + r() * 0.36, giro());
    if (r() < 0.24 * smoothstep(-0.1, 0.5, tufo)) { const h = 0.24 + r() * 0.3; poe(esp[r() < 0.6 ? 0 : 1], b + 0.5 + r() * 9, 0.8, h * 4, giro(), r(), h * 0.5); }
    // a niveladora joga a pedra para fora: um cordão escuro na beira, mais grosso em alguns trechos
    if (r() < 0.55) poe(pedras[0], hw + 0.05 + r() * (est.acost[i] + 0.5), 0.2, 0.05 + r() * r() * 0.12, r());
    if (r() < 0.62 * monte) poe(pedras[0], beira + r() * 1.3, 0.2, 0.09 + r() * r() * 0.2, r());
    if (r() < 0.34 * monte + 0.06) poe(pedras[1], beira + 0.4 + r() * r() * 4, 0.5, 0.2 + r() * r() * 0.42, r());
    if (r() < 0.05) poe(pedras[0], hw - 0.2 - r() * 0.6, -0.3, 0.03 + r() * 0.03, r());
    // pedras que rolaram pela encosta nua
    const nu = 1 - Math.min(1, musgo2 + verde2);
    if (r() < 0.4 * nu) poe(pedras[1], b + 2 + r() * 26, 0.8, 0.18 + r() * r() * 0.6, r());
    if (r() < 0.2 * nu) poe(pedras[1], b + 24 + r() * 60, 0.8, 0.4 + r() * r() * 1.1, r());
    // campo de lava: calombos e blocos com o alto coberto de musgo
    if (r() < 0.36 * musgo) poe(pedras[2], b + 0.9 + r() * 12, 0.9, 0.35 + r() * r() * 0.75, r());
    if (r() < 0.26 * musgo2) poe(pedras[2], b + 12 + r() * 34, 0.9, 0.5 + r() * r() * 1.0, r());
    if (r() < 0.07 * musgo) poe(pedras[3], b + 3.4 + r() * 14, 2, 1.0 + r() * 0.9, r());
    if (r() < 0.17 * musgo2) poe(pedras[3], b + 16 + r() * 62, 2, 1.2 + r() * r() * 2.1, r());
  });
  const malhas = im._malhasPlantas(esp, capim, [], { colunas: 2, larg: [0.62, 0.62], recorte: [[0.9, 0.72, 0.25], [0.9, 0.72, 0.25]], baixas: [0, 1] });
  const o = new THREE.Object3D(), cor = new THREE.Color();
  const poe = (chato) => (m, [x, y, z, t, q], k) => {
    o.position.set(x, y - t * 0.07, z); o.rotation.set((q - 0.5) * 0.3, q * 40, (((q * 3.7) % 1) - 0.5) * 0.3); o.scale.set(t * (0.85 + ((q * 5.3) % 1) * 0.5), t * chato * (0.7 + 0.5 * ((q * 7.1) % 1)), t); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
    const v = 0.82 + q * 0.32; m.setColorAt(k, cor.setRGB(v * (1 + 0.1 * ((q * 11.3) % 1)), v, v * (1 - 0.06 * ((q * 11.3) % 1))));
  };
  const G = (im.geoLava ||= pedrasDeLava());
  [[0, 120, 0.8, 200], [1, 260, 0.85, 200], [2, 330, 0.95, 200], [3, 900, 0.95, 200]].forEach(([q, alcance, chato, celula]) => {
    if (!pedras[q].length) return;
    const L = im._instancias(G[q].clone(), im.mat.pedra, pedras[q], alcance, poe(chato), 0, celula);
    if (q > 1) for (const m of L) { m.userData.inteira = m.geometry; m.userData.simples = (im.geoLavaLonge ||= {})[q] ||= G[q + 2]; }
    malhas.push(...L);
  });
  return malhas;
}

// ---------- o que js/imagem.js usa ----------

// chao(est, i, d, x, y, z, n1, n2, q): cor do terreno na faixa da estrada, a d m do eixo; n1 e n2 são dois ruídos.
// Recebe em q.incl a inclinação do chão. Preenche q: m (0 capim, 1 terra; negativo: capim liso, sem as frestas do musgo), r, g, b (tinta) e sem (quanto a cor
// da foto do satélite sai). longe(est, x, z, alt, incl, n1, n2, q): o mesmo para o relevo em volta, com q.foto.
export const LUGARES = {
  // Fafe em maio: sol entre cúmulos, serra verde e castanha, estrada de saibro bege
  fafe: {
    tema: { horizonte: 0xcddae6, zenite: 0x4a86c6, neblina: [90, 450], real: [400, 8500], ceu: 0xe6eef6, chao: 0x6a5c42, hemi: 1.3, sol: 0xfff1d8,
      solI: 1.85, foto: 1.32, rocha: [1.12, 1.08, 1.0], longe: 0x6e7848, poeira: 0xd9c6a4, poeiraOp: 0.6, montanhas: [[150, 168, 186], [118, 136, 146], [98, 116, 98]], seco: [1.12, 1.02, 0.86],
      longeTinta: [0.5, 0.6, 0.42], estacas: false, nuvens: { cor: 0xffffff, op: 0.96, quantas: 11, cumulo: true } },
    texturas: texturasFafe,
    chao(est, i, d, x, y, z, n1, n2, q) {
      const lado = Math.sign(d), { enc, W } = est.taludeLado(i, lado), ee = Math.abs(d) - est.larg[i] / 2 - est.acost[i], [mato, pasto] = est.cobre(i, d), nu = clamp(1 - mato - pasto, 0, 1);
      q.r = q.g = q.b = 1; q.sem = 0;
      if (ee <= 0.05) { q.m = 0.96; return; }
      if (enc > 0.25 && ee < W + 0.4) {                        // barranco: terra castanha no baixo; no alto, saibro ocre com veio de granito; capim em cima
        const topo = smoothstep(0.55, 0.98, ee / (W + 0.4) + 0.22 * n2 + 0.2 * n1), veio = smoothstep(0.02, 0.42, ruido2(x / 7, z / 7, 84) + 0.3 * ruido2(x / 2.6, z / 2.6, 91)), alto = smoothstep(0.35, 0.9, enc);
        q.m = clamp(0.98 - 0.92 * topo, 0, 1); q.r = 0.8 + 0.17 * alto + 0.12 * veio; q.g = 0.73 + 0.15 * alto + 0.18 * veio; q.b = 0.66 + 0.08 * alto + 0.26 * veio; q.sem = 0.88 * (1 - topo);
        return;
      }
      const falha = smoothstep(0.05, 0.5, ruido2(x / 15, z / 15, 86) + 0.35 * n2 + 0.5 * nu - 0.2), urze = mato * smoothstep(-0.2, 0.35, ruido2(x / 6.5, z / 6.5, 85));
      q.m = clamp(0.05 + 0.12 * n1 + (0.18 + 0.5 * nu) * falha + 0.8 * Math.max(0, 1 - ee / 1.6), 0, 1);
      // o capim da serra não é gramado: manchas de palha e de tufo escuro
      const palha = smoothstep(-0.1, 0.5, ruido2(x / 12, z / 12, 88) + 0.45 * ruido2(x / 4.3, z / 4.3, 89)), escuro = smoothstep(0.05, 0.6, ruido2(x / 7, z / 7, 90) + 0.4 * n2);
      q.r = (1.03 - 0.2 * urze) * (1 + 0.2 * palha - 0.2 * escuro); q.g = (1.02 - 0.14 * urze) * (1 + 0.03 * palha - 0.15 * escuro); q.b = (0.96 - 0.16 * urze) * (1 + 0.02 * palha - 0.2 * escuro);
      if (ee > 1.5 && est.naMata(x, z)) { const f = smoothstep(1.5, 5, ee) * (1 - smoothstep(35, 90, ee)); q.m = clamp(q.m + 0.3 * f, 0, 1); q.r *= 1 - 0.36 * f; q.g *= 1 - 0.36 * f; q.b *= 1 - 0.4 * f; }
    },
    longe(est, x, z, alt, incl, n1, n2, q) {
      q.m = clamp(0.1 + 0.2 * n1 + 0.12 * n2 + 0.6 * smoothstep(0.55, 0.95, incl), 0, 1); q.r = q.g = q.b = 1; q.foto = 0.96;
    },
    // o saibro varia aos poucos do bege ao castanho; no asfalto, a areia que os carros trazem nas duas pontas
    pista(est, s, u, q) {
      const v = 0.5 + 0.5 * ruido2(s / 260, 3, 87), i = Math.floor(s);
      if (est.sup[i] === 0) { let f = 0; for (const [a, b] of est.asfalto) f = Math.max(f, 1 - Math.min(Math.abs(s - a), Math.abs(s - b)) / 16); f = clamp(f, 0, 1); q.r = 1.9 + 0.9 * f; q.g = 1.86 + 0.5 * f; q.b = 1.78 + 0.05 * f; return; }     // (asfalto velho e claro)
      q.r = 1.02 - 0.05 * v; q.g = 1.0 - 0.09 * v; q.b = 0.98 - 0.15 * v;
    },
    plantas: plantasFafe,
    pecas: pecasFafe,
  },
  // Reykjanes no verão: luz fria entre nuvens grandes e claras, chão quase preto, musgo pálido
  islandia: {
    tema: { horizonte: 0xd3dbe0, zenite: 0x7f9fbe, neblina: [90, 450], real: [450, 9000], ceu: 0xe4eaee, chao: 0x4a4540, hemi: 1.55, sol: 0xfff6e8,
      solI: 1.25, foto: 1.5, rocha: [1, 1, 1], longe: 0x5b5c4c, poeira: 0xa08c78, poeiraOp: 0.4, montanhas: false, seco: [1.04, 1.0, 0.92],
      longeTinta: [1, 1, 1], lisoLonge: 0.85, mar: 'sul', bruma: 0xb4bcbe, estacas: { passo: 50, corpo: 0xe8b81e, topo: 0xf4f4f0 }, nuvens: { cor: 0xf2f5f7, op: 0.94, quantas: 15, cumulo: true } },
    texturas: texturasIslandia,
    chao(est, i, d, x, y, z, n1, n2, q) {
      const { enc, W } = est.taludeLado(i, Math.sign(d)), ee = Math.abs(d) - est.larg[i] / 2 - est.acost[i], [musgo, verde] = est.cobre(i, d), T = tomIslandia(est, i);
      const perto = 1 - smoothstep(1.5, 9, ee);                // rente à estrada o chão é da mesma escória que ela
      // a faixa mexida pela niveladora é nua; depois dela o tapete começa em manchas
      const borda = smoothstep(0.3, 2.6 + 1.6 * n1, ee), manta = clamp(musgo + verde, 0, 1), cheio = smoothstep(0.24, 0.62, manta + 0.3 * n1 + 0.16 * n2);
      // no barranco e na frente íngreme do derrame a pedra fica à vista
      const corte = Math.max(enc > 0.25 && ee < W + 0.4 ? 0.75 : 0, 0.8 * smoothstep(0.5, 0.95, q.incl)), k = borda * cheio * (1 - corte), capim = verde / (musgo + verde + 1e-3);
      q.m = clamp(1 - k, 0, 1); if (capim > 0.35 && k > 0.4) q.m = -k * smoothstep(0.35, 0.75, capim);
      const t = 1 - k; q.sem = 0.7 * perto * t;
      // escória: da cor da estrada rente a ela; mais longe, manchas queimadas (avermelhadas) e cinza
      const c = 0.35 + 0.65 * perto, queima = (1 - perto) * smoothstep(-0.1, 0.55, ruido2(x / 37, z / 37, 98) + 0.3 * ruido2(x / 9, z / 9, 99)), v = 1 + (1 - perto) * 0.2 * ruido2(x / 13, z / 13, 100);
      const palha = capim * smoothstep(-0.05, 0.5, ruido2(x / 44, z / 44, 101) + 0.45 * n2), tufo = 1 + 0.12 * capim * ruido2(x / 2.7, z / 2.7, 102);     // capim: manchas douradas de fim de verão
      q.r = k * tufo * (1 + 0.02 * capim + 0.13 * palha) + t * v * (1 + (T[0] - 1) * c + 0.1 * queima); q.g = k * tufo * (1 - 0.03 * capim - 0.05 * palha) + t * v * (1 + (T[1] - 1) * c - 0.08 * queima); q.b = k * tufo * (1 - 0.3 * capim) + t * v * (1 + (T[2] - 1) * c - 0.14 * queima);
    },
    longe(est, x, z, alt, incl, n1, n2, q) {
      q.m = clamp(0.35 + 0.35 * n1 + 0.2 * n2 + 0.5 * smoothstep(0.5, 0.9, incl), 0, 1); q.r = q.g = q.b = 1; q.foto = 0.96;
      const praia = 1 - smoothstep(1, 4, alt - est.nivelMar); if (praia > 0) { q.m = Math.max(q.m, praia); q.foto *= 1 - 0.6 * praia; q.r = q.g = q.b = 1 - 0.35 * praia; }
    },
    pista(est, s, u, q) { const T = tomIslandia(est, s), v = 1 + 0.06 * ruido2(s / 70, 4, 88); q.r = T[0] * v; q.g = T[1] * v; q.b = T[2] * v; },
    plantas: plantasIslandia,
    pecas(im, est) {
      const V = LUGARES.islandia.tema;
      return [...lagos(im, est, V, { cor: [0.012, 0.034, 0.04], corMorro: 0x4d4f42 }), ...pocas(im, est, V, { cor: [0.1, 0.07, 0.048], corMorro: 0x5d5a4e })];
    },
  },
};
