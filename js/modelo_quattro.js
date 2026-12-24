// Modelo 3D do Audi Sport quattro S1 E2 (1985) de rali do Grupo B. A carroceria
// foi gerada fora do jogo (ferramentas/modelo_quattro: forma por campo de
// distância com as medidas tiradas de fotos de estúdio do carro de 1985, malha
// reduzida a 42 mil triângulos) e vem de malha_quattro.js; a pintura é o atlas
// imagens/quattro.webp (vistas planas: lados, topo, frente, traseira e asa), com
// o amarelo e branco da equipe de fábrica. Medidas: 4,24 x 1,86 x 1,344 m,
// entre-eixos 2,224 m, bitolas 1,465 / 1,502 m, rodas 9J x 16 com pneus 18/68-16.
// Aqui entram os materiais e as peças soltas: espelhos, limpadores, faixa do
// para-brisa, pinos do capô, janelas corrediças das portas, ponteira do
// escapamento, rodas brancas de cinco raios e freios.

import * as THREE from 'three';
import { comPinturaPorDentro } from './trama.js';
import { PARTES_QUATTRO, MEDIDAS_QUATTRO as MD } from './malha_quattro.js';
import { geometriaPronta, juntar, M, texPneu, geoPneu } from './modelo.js';
import { criarDetalhes } from './detalhes_quattro.js';

// faixa do alto do para-brisa com o nome da equipe: película azul-esverdeada e letreiro
// branco por fora; por dentro a luz atravessa a película e o letreiro fica escuro
function texFaixa(dentro) {
  // 1,0 m por 9,6 cm no vidro: a tela tem a mesma proporção para as letras não esticarem
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 96);
  if (dentro) { gr.addColorStop(0, 'rgba(40,160,174,0.40)'); gr.addColorStop(1, 'rgba(48,172,184,0.32)'); }
  else { gr.addColorStop(0, 'rgba(8,104,118,0.86)'); gr.addColorStop(1, 'rgba(16,132,144,0.80)'); }
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 96);
  g.fillStyle = dentro ? 'rgba(10,30,36,0.62)' : '#f4f4f0';
  g.font = 'italic 900 62px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('HB  Audi  TEAM', 512, 50);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// roda de 16 polegadas e 9 de tala: aro com borda e a face branca de cinco raios largos
function geoAro() {
  const pecas = [];
  const R = 0.203, larg = 0.229, BRANCO = 0xe9e5d6;
  const perfil = [[0.188, -larg / 2], [0.207, -larg / 2 + 0.004], [0.199, -larg / 2 + 0.014], [0.196, larg / 2 - 0.016], [0.205, larg / 2 - 0.006], [0.209, larg / 2], [0.200, larg / 2 + 0.004]]
    .map(([r, z]) => new THREE.Vector2(r, z));
  const tambor = new THREE.LatheGeometry(perfil, 40);
  tambor.rotateX(Math.PI / 2);
  pecas.push({ geo: tambor, cor: 0xdedacb });
  // face: disco com cinco janelas em leque (os raios ficam com uns 5,5 cm de largura)
  const disco = new THREE.Shape();
  disco.absarc(0, 0, R - 0.008, 0, Math.PI * 2, false);
  const r1 = 0.066, r2 = 0.166, a1 = 0.19, a2 = 0.465;
  for (let k = 0; k < 5; k++) {
    const c = (k + 0.5) * 2 * Math.PI / 5 + Math.PI / 2, f = new THREE.Path();
    f.absarc(0, 0, r2, c - a2, c + a2, false);
    f.absarc(0, 0, r1, c + a1, c - a1, true);
    f.closePath();
    disco.holes.push(f);
  }
  const gD = new THREE.ExtrudeGeometry(disco, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 10 });
  gD.translate(0, 0, larg / 2 - 0.050);
  pecas.push({ geo: gD, cor: BRANCO });
  // cubo rebaixado, tampa e as cinco porcas
  pecas.push({ geo: new THREE.CylinderGeometry(0.056, 0.060, 0.016, 24), matriz: M(0, 0, larg / 2 - 0.040, Math.PI / 2), cor: BRANCO });
  pecas.push({ geo: new THREE.CylinderGeometry(0.026, 0.028, 0.012, 18), matriz: M(0, 0, larg / 2 - 0.028, Math.PI / 2), cor: 0x2a2b2e });
  for (let k = 0; k < 5; k++) {
    const a = k * 2 * Math.PI / 5 + Math.PI / 2;
    pecas.push({ geo: new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 6), matriz: M(Math.cos(a) * 0.041, Math.sin(a) * 0.041, larg / 2 - 0.028, Math.PI / 2), cor: 0x8d9096 });
  }
  // fundo escuro atrás das janelas (vê-se o freio através delas de longe)
  pecas.push({ geo: new THREE.CircleGeometry(0.19, 24), matriz: M(0, 0, -0.03), cor: 0x1c1d1f });
  return juntar(pecas);
}

/**
 * Monta o carro. P: parâmetros da física (lf, hcg, R). envMap: reflexo (opcional).
 * Devolve o mesmo que criarImpreza: { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir }
 * (espelhoDir é o espelho do lado do piloto, aqui o esquerdo), mais olhoCapo (X e Y da câmera do capô).
 */
export function criarQuattro(P, envMap = null) {
  const grupo = new THREE.Group();
  const lf = P.lf, h = P.hcg;
  const bx = (X) => lf + X;
  const by = (Y) => Y - h;
  const fora = [];
  const peca = (nome, mat) => { const m = new THREE.Mesh(geometriaPronta(PARTES_QUATTRO[nome]), mat); m.position.set(lf, -h, 0); grupo.add(m); return m; };

  // ---------- pintura com verniz; poeira tira o brilho perto do chão ----------
  const matPintura = new THREE.MeshPhysicalMaterial({ color: 0xeeeeea, vertexColors: true, metalness: 0, roughness: 0.42, specularIntensity: 0.3,
    clearcoat: 1, clearcoatRoughness: 0.06, envMap, envMapIntensity: 0.6 });
  matPintura.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat suj = 1.0 - smoothstep(0.22, 0.62, vAlt);\nroughnessFactor = mix(roughnessFactor, 0.95, suj);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1.0 - 0.85 * suj) * vColor.r;');
  };
  new THREE.TextureLoader().load('imagens/quattro.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    matPintura.map = t; matPintura.color.set(0xffffff); matPintura.needsUpdate = true;
  });
  const matVidro = new THREE.MeshStandardMaterial({ color: 0x0b1210, metalness: 0, roughness: 0.03, envMap, envMapIntensity: 1.7, transparent: true, opacity: 0.42, depthWrite: false });
  const corpo = peca('corpo', matPintura);
  const vidros = peca('vidros', matVidro); vidros.renderOrder = 3;
  const fundo = peca('fundo', new THREE.MeshLambertMaterial({ vertexColors: true }));
  // faróis, grade, lanternas e bocas: peças com profundidade nos rebaixos da malha
  const detalhes = criarDetalhes(envMap);
  detalhes.grupo.position.set(lf, -h, 0);
  grupo.add(detalhes.grupo);
  const luzFreio = detalhes.luzFreio;
  fora.push(vidros, fundo, detalhes.grupo);
  corpo.userData.carroceria = true;
  // lado de dentro das colunas e do teto (a lataria não tem espessura): chapa pintada de branco, como
  // a cabine toda; a luz própria faz o papel da claridade rebatida lá dentro
  const gc = corpo.geometry, pc = gc.attributes.position.array, ic = gc.index.array, sub = [];
  for (let t = 0; t < ic.length; t += 3) {
    const a = 3 * ic[t], b = 3 * ic[t + 1], c = 3 * ic[t + 2];
    const X = (pc[a] + pc[b] + pc[c]) / 3, Y = (pc[a + 1] + pc[b + 1] + pc[c + 1]) / 3;
    if (X < -0.36 && X > -2.95 && Y > 0.70) sub.push(ic[t], ic[t + 1], ic[t + 2]);
  }
  const gCasca = new THREE.BufferGeometry();
  gCasca.setAttribute('position', gc.attributes.position);
  gCasca.setAttribute('normal', gc.attributes.normal);
  gCasca.setAttribute('color', gc.attributes.color);
  gCasca.setIndex(sub);
  gCasca.boundingSphere = gc.boundingSphere;
  const casca = new THREE.Mesh(gCasca, comPinturaPorDentro(new THREE.MeshLambertMaterial({ color: 0xb9b7ae, emissive: 0x5c5b55, vertexColors: true, side: THREE.BackSide })));
  casca.position.copy(corpo.position);
  casca.renderOrder = 1;
  grupo.add(casca);

  // ---------- peças soltas que somem nas câmeras de dentro ----------
  const pecas = [];
  const caixa = (w, hh, d, x, y, z, cor, rx = 0, ry = 0, rz = 0) => pecas.push({ geo: new THREE.BoxGeometry(w, hh, d), matriz: M(bx(x), by(y), z, rx, ry, rz), cor });
  // ponteira do escapamento: achatada e escura, embaixo do para-choque traseiro do lado direito
  pecas.push({ geo: new THREE.CylinderGeometry(0.048, 0.048, 0.20, 18).scale(0.5, 1, 1), matriz: M(bx(-2.925), by(0.338), 0.490, 0, 0, Math.PI / 2), cor: 0x1b1b1d });
  pecas.push({ geo: new THREE.CylinderGeometry(0.041, 0.041, 0.202, 18).scale(0.5, 1, 1), matriz: M(bx(-2.925), by(0.338), 0.490, 0, 0, Math.PI / 2), cor: 0x030303 });
  // protetor do cárter e o fundo
  caixa(0.78, 0.014, 0.80, 0.48, 0.172, 0, 0x55585c);
  caixa(1.9, 0.02, 0.55, -1.25, 0.20, 0, 0x2a2b2d);
  // meia largura da estufa (onde fica o vidro das janelas de lado) no ponto X, Y do perfil
  const EST = MD.estufa;
  const largEstufa = (X, Y) => {
    const f = Math.min(EST.x.length - 1.001, Math.max(0, (EST.x[0] - X) / 0.05)), i = Math.floor(f);
    const base = EST.base[i] + (EST.base[i + 1] - EST.base[i]) * (f - i);
    const t = Math.min(1, Math.max(0, (Y - EST.cintura) / (EST.teto - EST.cintura)));
    return base - EST.a * t - EST.b * t * t;
  };
  // janela corrediça das portas: quadro de alumínio na frente e os trilhos (só nas vistas de
  // fora, para não riscar a visão do piloto para o lado)
  const noVidroLado = (X, Y, s) => new THREE.Vector3(bx(X), by(Y), s * (largEstufa(X, Y) + 0.004));
  const varaFora = (A, B, r, cor) => {
    const d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    pecas.push({ geo: g, cor });
  };
  for (const s of [-1, 1]) {
    const q = [[-0.958, 1.003], [-1.248, 1.003], [-1.248, 1.204], [-0.958, 1.204]];
    for (let k = 0; k < 4; k++) varaFora(noVidroLado(...q[k], s), noVidroLado(...q[(k + 1) % 4], s), 0.0075, 0xb4b7bb);
    varaFora(noVidroLado(-1.248, 1.206, s), noVidroLado(-1.500, 1.206, s), 0.0055, 0xb4b7bb);
    varaFora(noVidroLado(-1.248, 1.004, s), noVidroLado(-1.470, 1.004, s), 0.0055, 0xb4b7bb);
  }
  const matDet = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.5, envMap, envMapIntensity: 0.7 });
  const det = new THREE.Mesh(juntar(pecas), matDet);
  grupo.add(det); fora.push(det);

  // ---------- o que também se vê de dentro: espelhos, limpadores, pinos do capô e faixa do para-brisa ----------
  const sempre = [];
  const BRANCO = 0xe6e6e0;
  // o para-brisa da malha: reta de p0 a p1 no meio, recuando para os cantos (vidro curvo na planta)
  const PB = MD.parabrisa, incl = (PB.p0[0] - PB.p1[0]) / (PB.p1[1] - PB.p0[1]);
  const nPB = new THREE.Vector3(1, incl, 0).normalize();
  const noVidro = (y, z, fora = 0) => new THREE.Vector3(bx(PB.p0[0] - (y - PB.p0[1]) * incl - PB.recuo * (z / PB.zRecuo) ** 2) + nPB.x * fora, by(y) + nPB.y * fora, z);
  const ESP = { x: -0.795, y: 1.004, z: 0.735, r: 0.068 };   // centro e raio do vidro dos espelhos (redondo, 13,6 cm)
  for (const s of [-1, 1]) {
    // espelho de corrida da época: carcaça branca em bala, que nasce no canto da frente da porta e
    // cresce até o aro preto em volta do vidro redondo (medidas das fotos de lado e de porta aberta)
    const NS = 9, NA = 20, pos = [], idx = [];
    const X0 = ESP.x + 0.030, X1 = -0.600;
    for (let k = 0; k < NS; k++) {
      const u = k / (NS - 1), e = 1 - Math.pow(u, 1.7), d = Math.pow(u, 1.2);
      const X = X0 + (X1 - X0) * u, yc = ESP.y + (0.946 - ESP.y) * d, zc = ESP.z + (0.712 - ESP.z) * d;
      const r = 0.012 + (ESP.r + 0.005 - 0.012) * e;
      for (let j = 0; j < NA; j++) {
        const a = j / NA * Math.PI * 2;
        pos.push(bx(X), by(yc + r * Math.sin(a)), s * (zc + r * Math.cos(a)));
      }
    }
    for (let k = 0; k < NS - 1; k++) for (let j = 0; j < NA; j++) {
      const a = k * NA + j, b = k * NA + (j + 1) % NA, c = a + NA, d = b + NA;
      if (s > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    sempre.push({ geo: g, cor: BRANCO });
    // aro preto de borracha em volta do vidro e o friso claro na beira dele, virados como o vidro
    // (um pouco para dentro)
    const noEsp = (dx, rot) => M(bx(ESP.x), by(ESP.y), s * ESP.z, 0, -s * 0.10, 0).multiply(new THREE.Matrix4().makeTranslation(dx, 0, 0)).multiply(rot);
    sempre.push({ geo: new THREE.CylinderGeometry(ESP.r + 0.008, ESP.r + 0.006, 0.034, 28), matriz: noEsp(0.019, new THREE.Matrix4().makeRotationZ(Math.PI / 2)), cor: 0x0c0d0f });
    sempre.push({ geo: new THREE.RingGeometry(ESP.r - 0.001, ESP.r + 0.004, 28), matriz: noEsp(0.0014, new THREE.Matrix4().makeRotationY(-Math.PI / 2)), cor: 0xd9d9d2 });
  }
  const vara = (A, B, r, cor) => {
    const d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    sempre.push({ geo: g, cor });
  };
  // limpadores deitados na base do vidro (palheta, braço e o eixo no pé do para-brisa)
  for (const [z0, z1, zp] of [[-0.50, -0.04, -0.46], [0.07, 0.53, 0.10]]) {
    vara(noVidro(0.990, z0, 0.010), noVidro(0.990, z1, 0.010), 0.006, 0x050506);
    vara(noVidro(0.962, zp, 0.006), noVidro(0.990, (z0 + z1) / 2, 0.017), 0.005, 0x111215);
  }
  // pinos do capô: arruela, pino e a presilha
  for (const [X, Y, Z] of MD.pinos) {
    sempre.push({ geo: new THREE.CylinderGeometry(0.015, 0.015, 0.002, 14), matriz: M(bx(X), by(Y) + 0.002, Z), cor: 0xb9bcc1 });
    sempre.push({ geo: new THREE.CylinderGeometry(0.0035, 0.0035, 0.016, 8), matriz: M(bx(X), by(Y) + 0.009, Z), cor: 0x8f9297 });
    sempre.push({ geo: new THREE.TorusGeometry(0.009, 0.0014, 5, 14), matriz: M(bx(X) + 0.011, by(Y) + 0.012, Z, Math.PI / 2 - 0.25), cor: 0x9da0a5 });
  }
  grupo.add(new THREE.Mesh(juntar(sempre), matDet));
  {
    // faixa do para-brisa: acompanha o vidro, 1,5 mm para fora, de lado a lado
    const ya = 1.243, yb = 1.297, la = 0.522, lb = 0.500;
    const pos = [], uv = [];
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pos.push(...noVidro(ya, -la + 2 * la * t, 0.0015).toArray(), ...noVidro(yb, -lb + 2 * lb * t, 0.0015).toArray());
      // o letreiro se lê de fora (como o adesivo de verdade); de dentro aparece espelhado
      uv.push(1 - t, 0, 1 - t, 1);
    }
    const idx = [];
    for (let i = 0; i < N; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    // a mesma faixa com duas faces: a de fora (película e letras brancas) e a de dentro (clara, letras escuras)
    for (const dentro of [false, true]) {
      const faixa = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texFaixa(dentro), color: dentro ? 0xffffff : 0xd0d0d0, transparent: true, depthWrite: false,
        side: dentro ? THREE.BackSide : THREE.FrontSide }));
      faixa.renderOrder = 2;
      grupo.add(faixa);
    }
  }
  // vidros dos espelhos: o do piloto (esquerdo) ganha imagem ao vivo na cabine; o outro fica com
  // um reflexo pintado (céu, mata, estrada e a lateral amarela do carro na beira de dentro, que no
  // espelho direito é a esquerda da imagem: o UV do plano já cresce para a direita de quem olha)
  let espelhoDir = null;
  {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 104;
    const g = cv.getContext('2d');
    const ceu = g.createLinearGradient(0, 0, 0, 48); ceu.addColorStop(0, '#8fb8e0'); ceu.addColorStop(1, '#dde6ec');
    g.fillStyle = ceu; g.fillRect(0, 0, 128, 48);
    g.fillStyle = '#34482a'; g.fillRect(0, 40, 128, 12);
    const chao = g.createLinearGradient(0, 48, 0, 104); chao.addColorStop(0, '#71784f'); chao.addColorStop(1, '#4e5536');
    g.fillStyle = chao; g.fillRect(0, 50, 128, 54);
    g.fillStyle = '#5c5a56'; g.beginPath(); g.moveTo(70, 50); g.lineTo(80, 50); g.lineTo(128, 104); g.lineTo(18, 104); g.closePath(); g.fill();
    g.fillStyle = '#e9c21a'; g.beginPath(); g.moveTo(0, 26); g.lineTo(26, 48); g.lineTo(34, 70); g.lineTo(0, 70); g.closePath(); g.fill();
    g.fillStyle = '#e4e4de'; g.beginPath(); g.moveTo(0, 70); g.lineTo(34, 70); g.lineTo(38, 104); g.lineTo(0, 104); g.closePath(); g.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const s of [-1, 1]) {
      const pl = new THREE.CircleGeometry(ESP.r, 28);
      pl.applyMatrix4(M(bx(ESP.x), by(ESP.y), s * ESP.z, 0, -s * 0.10, 0).multiply(new THREE.Matrix4().makeTranslation(0.0008, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
      const vidro = new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: tex, color: 0xc8ccd0 }));
      grupo.add(vidro);
      if (s < 0) {
        const pos = new THREE.Vector3(bx(ESP.x - 0.005), by(ESP.y), -ESP.z);
        espelhoDir = { malha: vidro, pos, alvo: pos.clone().add(new THREE.Vector3(-1, -0.035, -0.105).multiplyScalar(20)),
          fov: 22.6, aspecto: 1, perto: 0.02, tinta: tex };
      }
    }
  }

  // ---------- rodas: pneu de terra 18/68-16, roda branca de cinco raios, disco e pinça ----------
  const larg = 0.225, R = P.R;
  const pneuGeo = geoPneu(R, 0.205, larg);
  const matPneu = new THREE.MeshStandardMaterial({ map: texPneu('18/68-16   RALLYE'), roughness: 0.92, metalness: 0, envMap, envMapIntensity: 0.35 });
  const aroGeo = geoAro();
  const matAro = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.42, envMap, envMapIntensity: 0.9 });
  const matFreio = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4, envMap });
  const rodas = [0, 1, 2, 3].map((i) => {
    const lado = i % 2 === 0 ? -1 : 1;
    const suporte = new THREE.Group();
    const roda = new THREE.Group();
    const aro = new THREE.Mesh(aroGeo, matAro);
    if (lado < 0) aro.rotation.y = Math.PI;
    roda.add(new THREE.Mesh(pneuGeo, matPneu), aro);
    const rd = i < 2 ? 0.160 : 0.150, fr = [];
    fr.push({ geo: new THREE.CylinderGeometry(rd, rd, 0.026, 28), matriz: M(0, 0, lado * -0.020, Math.PI / 2), cor: 0x6f6a64 });
    fr.push({ geo: new THREE.CylinderGeometry(0.09, 0.09, 0.03, 20), matriz: M(0, 0, lado * -0.018, Math.PI / 2), cor: 0x1b1c1e });
    fr.push({ geo: new THREE.BoxGeometry(0.08, 0.16, 0.075), matriz: M(i < 2 ? -0.12 : 0.12, 0.03, lado * -0.020, 0, 0, i < 2 ? 0.2 : -0.2), cor: 0x9a1a14 });
    suporte.add(roda, new THREE.Mesh(juntar(fr), matFreio));
    grupo.add(suporte);
    fora.push(suporte);
    return { suporte, roda };
  });

  // câmera do capô à frente da placa colada nele (de tão perto as letras ficariam borradas): vê-se o
  // oval, os pinos e as telas do capô
  return { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir, olhoCapo: [0.27, 1.02] };
}
