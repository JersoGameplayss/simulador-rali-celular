// Modelo 3D do Lancia Delta HF Integrale Evoluzione (1992) de rali do Grupo A. A
// carroceria foi gerada fora do jogo (ferramentas/modelo_delta: forma por campo
// de distância com as medidas da ficha de homologação da FIA e de fotos de lado,
// de frente e de trás, malha reduzida a 43 mil triângulos) e vem de
// malha_delta.js; a pintura é o atlas imagens/delta.webp (vistas planas: lados,
// topo, frente, traseira e as duas faces do aerofólio), com o branco e as faixas
// da equipe de fábrica de 1992. Medidas: 3,90 x 1,77 x 1,365 m (o carro de terra
// anda 4,5 cm mais alto), entre-eixos 2,48 m, rodas de 15 polegadas.
// Aqui entram os materiais e as peças soltas: espelhos, limpadores, faixa do
// para-brisa, tomada de ar do teto, antena, pinos do capô, para-barros traseiros,
// ponteira do escapamento, rodas brancas e freios.

import * as THREE from 'three';
import { comPinturaPorDentro } from './trama.js';
import { PARTES_DELTA, MEDIDAS_DELTA as MD } from './malha_delta.js';
import { geometriaPronta, juntar, M, texPneu, geoPneu } from './modelo.js';
import { contorno } from './pecas_carro.js';
import { criarDetalhes } from './detalhes_delta.js';

// faixa do alto do para-brisa com o nome da equipe: película azul-marinho e letreiro branco por
// fora; por dentro a luz atravessa a película e o letreiro fica escuro
function texFaixa(dentro) {
  // 1,06 m por 9 cm no vidro: a tela tem a mesma proporção para as letras não esticarem
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 88;
  const g = cv.getContext('2d');
  g.fillStyle = dentro ? 'rgba(34,48,92,0.42)' : 'rgba(12,18,44,0.90)';
  g.fillRect(0, 0, 1024, 88);
  g.fillStyle = dentro ? 'rgba(8,12,28,0.62)' : '#f4f4f0';
  g.font = 'italic 900 60px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('MARTINI  RACING', 512, 47);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// roda de 15 polegadas e 7 de tala: aro com borda e a face branca plana de dezesseis raios finos
function geoAro() {
  const pecas = [];
  const R = 0.1905, larg = 0.185, BRANCO = 0xecebe4;
  const perfil = [[0.176, -larg / 2], [0.194, -larg / 2 + 0.004], [0.187, -larg / 2 + 0.014], [0.184, larg / 2 - 0.016], [0.192, larg / 2 - 0.006], [0.196, larg / 2], [0.188, larg / 2 + 0.004]]
    .map(([r, z]) => new THREE.Vector2(r, z));
  const tambor = new THREE.LatheGeometry(perfil, 40);
  tambor.rotateX(Math.PI / 2);
  pecas.push({ geo: tambor, cor: 0xe2e0d6 });
  // face: disco com dezesseis janelas compridas de pontas redondas
  const disco = new THREE.Shape();
  disco.absarc(0, 0, R - 0.006, 0, Math.PI * 2, false);
  const N = 16, r1 = 0.088, r2 = 0.158;
  for (let k = 0; k < N; k++) {
    const c = (k + 0.5) * 2 * Math.PI / N, a1 = 0.095, a2 = 0.128, f = new THREE.Path();
    f.absarc(0, 0, r2, c - a2, c + a2, false);
    f.absarc(0, 0, r1, c + a1, c - a1, true);
    f.closePath();
    disco.holes.push(f);
  }
  const gD = new THREE.ExtrudeGeometry(disco, { depth: 0.010, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 5 });
  gD.translate(0, 0, larg / 2 - 0.040);
  pecas.push({ geo: gD, cor: BRANCO });
  // miolo liso, tampa do cubo e os quatro parafusos
  pecas.push({ geo: new THREE.CylinderGeometry(0.070, 0.078, 0.014, 28), matriz: M(0, 0, larg / 2 - 0.030, Math.PI / 2), cor: BRANCO });
  pecas.push({ geo: new THREE.CylinderGeometry(0.027, 0.029, 0.012, 18), matriz: M(0, 0, larg / 2 - 0.019, Math.PI / 2), cor: 0xb9bcc0 });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    pecas.push({ geo: new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 6), matriz: M(Math.cos(a) * 0.049, Math.sin(a) * 0.049, larg / 2 - 0.018, Math.PI / 2), cor: 0x7d8085 });
  }
  // fundo escuro atrás das janelas (vê-se o freio através delas de longe)
  pecas.push({ geo: new THREE.CircleGeometry(0.178, 24), matriz: M(0, 0, -0.03), cor: 0x1c1d1f });
  return juntar(pecas);
}

/**
 * Monta o carro. P: parâmetros da física (lf, hcg, R). envMap: reflexo (opcional).
 * Devolve o mesmo que criarImpreza: { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir }
 * (espelhoDir é o espelho do lado do piloto, aqui o esquerdo), mais olhoCapo (X e Y da câmera do capô).
 */
export function criarDelta(P, envMap = null) {
  const grupo = new THREE.Group();
  const lf = P.lf, h = P.hcg;
  const bx = (X) => lf + X;
  const by = (Y) => Y - h;
  const r = (Y) => Y + MD.dy;          // altura medida no carro de rua -> no de terra
  const fora = [];
  const peca = (nome, mat) => { const m = new THREE.Mesh(geometriaPronta(PARTES_DELTA[nome]), mat); m.position.set(lf, -h, 0); grupo.add(m); return m; };

  // ---------- pintura com verniz; poeira tira o brilho perto do chão ----------
  const matPintura = new THREE.MeshPhysicalMaterial({ color: 0xeeeeea, vertexColors: true, metalness: 0, roughness: 0.42, specularIntensity: 0.3,
    clearcoat: 1, clearcoatRoughness: 0.06, envMap, envMapIntensity: 0.6 });
  matPintura.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat suj = 1.0 - smoothstep(0.22, 0.62, vAlt);\nroughnessFactor = mix(roughnessFactor, 0.95, suj);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1.0 - 0.85 * suj) * vColor.r;');
  };
  new THREE.TextureLoader().load('imagens/delta.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    matPintura.map = t; matPintura.color.set(0xffffff); matPintura.needsUpdate = true;
  });
  const matVidro = new THREE.MeshStandardMaterial({ color: 0x0b1210, metalness: 0, roughness: 0.03, envMap, envMapIntensity: 1.7, transparent: true, opacity: 0.42, depthWrite: false });
  const corpo = peca('corpo', matPintura);
  const vidros = peca('vidros', matVidro); vidros.renderOrder = 3;
  const fundo = peca('fundo', new THREE.MeshLambertMaterial({ vertexColors: true }));
  // faróis, grade, bocas, lanternas e placa: peças com profundidade nos rebaixos da malha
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
    // atrás entra também a chapa da traseira, até o assoalho do porta-malas (senão se vê a estrada por ela)
    if (X < -0.34 && X > -3.16 && Y > (X < -2.90 ? 0.55 : 0.70)) sub.push(ic[t], ic[t + 1], ic[t + 2]);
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
  // ponteira do escapamento: sai embaixo do para-choque traseiro, do lado esquerdo
  pecas.push({ geo: new THREE.CylinderGeometry(0.034, 0.034, 0.16, 16), matriz: M(bx(-3.075), by(r(0.272)), -0.430, 0, 0, Math.PI / 2), cor: 0x5a5d61 });
  pecas.push({ geo: new THREE.CylinderGeometry(0.029, 0.029, 0.162, 16), matriz: M(bx(-3.075), by(r(0.272)), -0.430, 0, 0, Math.PI / 2), cor: 0x030303 });
  // protetor do cárter e o fundo
  caixa(0.60, 0.014, 0.80, 0.29, r(0.162), 0, 0x55585c);
  caixa(2.1, 0.02, 0.60, -1.25, r(0.165), 0, 0x2a2b2d);
  // para-barros pequenos de borracha cor de caramelo, só atrás das rodas de trás (como nas fotos)
  for (const s of [-1, 1]) caixa(0.010, 0.16, 0.215, -2.868, r(0.236), s * 0.748, 0x94684a, 0, 0, 0.10);
  // ganchos de reboque pintados de vermelho
  caixa(0.05, 0.035, 0.012, 0.745, r(0.205), 0.33, 0xc0201a);
  caixa(0.05, 0.035, 0.012, -3.125, r(0.290), -0.20, 0xc0201a);
  // tomada de ar do teto: caixa baixa com a boca virada para a frente
  {
    const s = new THREE.Shape();
    s.moveTo(0.12, 0); s.lineTo(0.12, 0.030); s.quadraticCurveTo(0.10, 0.044, 0.02, 0.040); s.lineTo(-0.15, 0.006); s.lineTo(-0.15, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.30, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -0.15);
    const yT = MD.teto - 0.006;
    pecas.push({ geo: g, matriz: M(bx(-1.130), by(yT), 0), cor: 0xe6e6e0 });
    caixa(0.004, 0.022, 0.270, -1.008, yT + 0.016, 0, 0x060607);
  }
  // antena no teto, deitada para trás
  pecas.push({ geo: new THREE.CylinderGeometry(0.0022, 0.0028, 0.62, 5), matriz: M(bx(-1.86), by(MD.teto + 0.27), 0.30, 0, 0, 0.50), cor: 0x1a1a1c });
  pecas.push({ geo: new THREE.CylinderGeometry(0.010, 0.014, 0.024, 8), matriz: M(bx(-1.715), by(MD.teto - 0.004), 0.30), cor: 0x101012 });
  // meia largura da estufa (onde fica o vidro das janelas de lado) no ponto X, Y do perfil
  const EST = MD.estufa;
  const largEstufa = (X, Y) => {
    const f = Math.min(EST.x.length - 1.001, Math.max(0, (EST.x[0] - X) / 0.05)), i = Math.floor(f);
    const base = EST.base[i] + (EST.base[i + 1] - EST.base[i]) * (f - i);
    const t = Math.min(1, Math.max(0, (Y - EST.cintura) / (EST.teto - EST.cintura)));
    return base - EST.a * t - EST.b * t * t;
  };
  const noVidroLado = (X, Y, s, fora = 0.004) => new THREE.Vector3(bx(X), by(Y), s * (largEstufa(X, Y) + fora));
  const varaFora = (A, B, raio, cor) => {
    const d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(raio, raio, d.length(), 6);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    pecas.push({ geo: g, cor });
  };
  // coluna preta que separa o vidro fixo da porta de trás
  for (const s of [-1, 1]) varaFora(noVidroLado(-2.055, MD.janelaTras[0][1], s), noVidroLado(-2.055, MD.janelaTras[2][1], s), 0.011, 0x0b0b0c);
  // limpador do vidro de trás, deitado na base dele
  {
    const TP = MD.tampa, incl = (TP.p0[0] - TP.p1[0]) / (TP.p0[1] - TP.p1[1]);
    const nT = new THREE.Vector3(-1, incl, 0).normalize();
    const naTampa = (y, z, f = 0) => new THREE.Vector3(bx(TP.p1[0] + (y - TP.p1[1]) * incl) + nT.x * f, by(y) + nT.y * f, z);
    const y0 = TP.vidro[1] + 0.022;
    varaFora(naTampa(y0, -0.02, 0.012), naTampa(y0 + 0.010, 0.34, 0.012), 0.006, 0x050506);
    varaFora(naTampa(y0 - 0.030, 0.0, 0.008), naTampa(y0 + 0.004, 0.16, 0.018), 0.005, 0x111215);
  }
  const matDet = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.5, envMap, envMapIntensity: 0.7 });
  const det = new THREE.Mesh(juntar(pecas), matDet);
  grupo.add(det); fora.push(det);

  // ---------- o que também se vê de dentro: espelhos, limpadores, pinos do capô e faixa do para-brisa ----------
  const sempre = [];
  // o para-brisa da malha: reta de p0 a p1 no meio, recuando para os cantos (vidro curvo na planta)
  const PB = MD.parabrisa, incl = (PB.p0[0] - PB.p1[0]) / (PB.p1[1] - PB.p0[1]);
  const nPB = new THREE.Vector3(1, incl, 0).normalize();
  const noVidro = (y, z, f = 0) => new THREE.Vector3(bx(PB.p0[0] - (y - PB.p0[1]) * incl - PB.recuo * (z / PB.zRecuo) ** 2) + nPB.x * f, by(y) + nPB.y * f, z);
  // espelhos de competição pretos, presos no canto da frente das portas: carcaça de cantos redondos
  // num pé curto (vidro de 13,5 x 8 cm)
  const ESP = { x: -0.672, y: r(0.905), z: 0.905, w: 0.150, h: 0.094, giro: 0.12 };
  const noEsp = (s) => M(bx(ESP.x), by(ESP.y), s * ESP.z, 0, -s * ESP.giro, 0);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(contorno(ESP.w, ESP.h, 0.022), { depth: 0.040, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.010, bevelSegments: 2, curveSegments: 5 });
    g.rotateY(-Math.PI / 2);            // a carcaça cresce para a frente a partir do vidro (que olha para trás)
    g.translate(0.006, 0, 0);
    sempre.push({ geo: g, matriz: noEsp(s), cor: 0x0d0e10 });
    // pé: do canto da porta até a carcaça
    const A = new THREE.Vector3(bx(ESP.x + 0.045), by(ESP.y - 0.030), s * 0.782), B = new THREE.Vector3(bx(ESP.x + 0.030), by(ESP.y - 0.012), s * (ESP.z - 0.060));
    const d = B.clone().sub(A), gp = new THREE.BoxGeometry(0.050, d.length(), 0.022);
    gp.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    sempre.push({ geo: gp, cor: 0x0d0e10 });
  }
  const vara = (A, B, raio, cor) => {
    const d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(raio, raio, d.length(), 6);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    sempre.push({ geo: g, cor });
  };
  // limpadores deitados na base do vidro (palheta, braço e o eixo no pé do para-brisa); os dois varrem
  // para o mesmo lado, com o eixo à direita de cada palheta
  const yL = PB.moldura[1] + 0.030;
  for (const [z0, z1, zp] of [[-0.56, -0.08, -0.10], [0.02, 0.50, 0.48]]) {
    vara(noVidro(yL, z0, 0.010), noVidro(yL + 0.006, z1, 0.010), 0.006, 0x050506);
    vara(noVidro(yL - 0.034, zp, 0.006), noVidro(yL + 0.003, (z0 + z1) / 2, 0.017), 0.005, 0x111215);
  }
  // pinos do capô: arruela, pino e a presilha (dois na frente, dois atrás)
  const CP = MD.capo, altoCapo = (X) => { const f = Math.min(CP.x.length - 1.001, Math.max(0, (CP.x[0] - X) / 0.05)), i = Math.floor(f); return CP.vinco[i] + (CP.vinco[i + 1] - CP.vinco[i]) * (f - i); };
  for (const X of [0.540, -0.300]) for (const s of [-1, 1]) {
    // o capô é um pouco mais alto aqui do que no vinco (a 58 cm do meio)
    const Y = altoCapo(X) + 0.004, Z = s * 0.585;
    sempre.push({ geo: new THREE.CylinderGeometry(0.015, 0.015, 0.002, 14), matriz: M(bx(X), by(Y) + 0.002, Z), cor: 0xb9bcc1 });
    sempre.push({ geo: new THREE.CylinderGeometry(0.0035, 0.0035, 0.016, 8), matriz: M(bx(X), by(Y) + 0.009, Z), cor: 0x8f9297 });
    sempre.push({ geo: new THREE.TorusGeometry(0.009, 0.0014, 5, 14), matriz: M(bx(X) + 0.011, by(Y) + 0.012, Z, Math.PI / 2 - 0.25), cor: 0x9da0a5 });
  }
  grupo.add(new THREE.Mesh(juntar(sempre), matDet));
  {
    // faixa do para-brisa: acompanha o vidro, 1,5 mm para fora, de lado a lado
    const yb = PB.moldura[2] - 0.004, ya = yb - 0.090, la = 0.552, lb = 0.520;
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
  // um reflexo pintado (céu, mata, estrada e a lateral do carro na beira de dentro, que no espelho
  // direito é a esquerda da imagem: o UV do plano já cresce para a direita de quem olha)
  let espelhoDir = null;
  {
    const cv = document.createElement('canvas'); cv.width = 176; cv.height = 104;
    const g = cv.getContext('2d');
    const ceu = g.createLinearGradient(0, 0, 0, 48); ceu.addColorStop(0, '#8fb8e0'); ceu.addColorStop(1, '#dde6ec');
    g.fillStyle = ceu; g.fillRect(0, 0, 176, 48);
    g.fillStyle = '#34482a'; g.fillRect(0, 40, 176, 12);
    const chao = g.createLinearGradient(0, 48, 0, 104); chao.addColorStop(0, '#71784f'); chao.addColorStop(1, '#4e5536');
    g.fillStyle = chao; g.fillRect(0, 50, 176, 54);
    g.fillStyle = '#5c5a56'; g.beginPath(); g.moveTo(96, 50); g.lineTo(108, 50); g.lineTo(176, 104); g.lineTo(26, 104); g.closePath(); g.fill();
    g.fillStyle = '#d2261e'; g.beginPath(); g.moveTo(0, 30); g.lineTo(30, 48); g.lineTo(38, 62); g.lineTo(0, 62); g.closePath(); g.fill();
    g.fillStyle = '#e4e4de'; g.beginPath(); g.moveTo(0, 62); g.lineTo(38, 62); g.lineTo(44, 104); g.lineTo(0, 104); g.closePath(); g.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const s of [-1, 1]) {
      const pl = new THREE.PlaneGeometry(ESP.w - 0.014, ESP.h - 0.014);
      pl.applyMatrix4(noEsp(s).multiply(new THREE.Matrix4().makeTranslation(-0.0085, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
      const vidro = new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: tex, color: 0xc8ccd0 }));
      grupo.add(vidro);
      if (s < 0) {
        const pos = new THREE.Vector3(bx(ESP.x - 0.012), by(ESP.y), -ESP.z);
        espelhoDir = { malha: vidro, pos, alvo: pos.clone().add(new THREE.Vector3(-1, -0.035, -0.105).multiplyScalar(20)),
          fov: 15, aspecto: (ESP.w - 0.014) / (ESP.h - 0.014), perto: 0.02, tinta: tex };
      }
    }
  }

  // ---------- rodas: pneu de terra de 15 polegadas, roda branca de raios finos, disco e pinça ----------
  const larg = 0.205, R = P.R;
  const pneuGeo = geoPneu(R, 0.193, larg);
  const matPneu = new THREE.MeshStandardMaterial({ map: texPneu('16/65-15   RALLY'), roughness: 0.92, metalness: 0, envMap, envMapIntensity: 0.35 });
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
    const rd = i < 2 ? 0.150 : 0.140, fr = [];
    fr.push({ geo: new THREE.CylinderGeometry(rd, rd, 0.024, 28), matriz: M(0, 0, lado * -0.020, Math.PI / 2), cor: 0x6f6a64 });
    fr.push({ geo: new THREE.CylinderGeometry(0.08, 0.08, 0.03, 20), matriz: M(0, 0, lado * -0.018, Math.PI / 2), cor: 0x1b1c1e });
    fr.push({ geo: new THREE.BoxGeometry(0.07, 0.15, 0.070), matriz: M(i < 2 ? -0.112 : 0.108, 0.03, lado * -0.020, 0, 0, i < 2 ? 0.2 : -0.2), cor: 0x9a1a14 });
    suporte.add(roda, new THREE.Mesh(juntar(fr), matFreio));
    grupo.add(suporte);
    fora.push(suporte);
    return { suporte, roda };
  });

  // câmera do capô: sobre o ressalto, atrás do emblema (vê-se o capô todo, as faixas e os pinos da frente)
  return { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir, olhoCapo: [-0.02, r(1.035)] };
}
