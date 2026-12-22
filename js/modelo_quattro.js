// Modelo 3D do Audi Sport quattro S1 E2 (1985) de rali do Grupo B. A carroceria
// foi gerada fora do jogo (ferramentas/modelo_quattro: forma por campo de
// distância com as medidas da ficha, malha reduzida a 31 mil triângulos) e vem
// de malha_quattro.js; a pintura é o atlas imagens/quattro.webp (vistas planas:
// lados, topo, frente, traseira e asa). Medidas: 4,24 x 1,86 x 1,344 m,
// entre-eixos 2,224 m, bitolas 1,465 / 1,502 m, rodas 9J x 16 com pneus 18/68-16.
// Aqui entram os materiais e as peças soltas: espelhos, limpadores, faixa do
// para-brisa, para-barros, escapamento lateral, rodas brancas de oito furos e
// freios.

import * as THREE from 'three';
import { PARTES_QUATTRO } from './malha_quattro.js';
import { geometriaPronta, juntar, M, texPneu, geoPneu } from './modelo.js';

const PRETO = 0x0b0c0e;

// faixa escura do alto do para-brisa com o letreiro
function texFaixa() {
  // 1,17 m por 6 cm no vidro: a tela tem a mesma proporção para as letras não esticarem
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 54;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 54);
  gr.addColorStop(0, '#05070c'); gr.addColorStop(1, '#0e1624');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 54);
  g.fillStyle = '#f2f2ee'; g.font = 'bold 34px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('A U D I   S P O R T', 512, 26);
  g.fillStyle = '#c4101f'; g.fillRect(0, 48, 1024, 3);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// roda de 16 polegadas e 9 de tala: aro com borda, disco branco com oito furos redondos
function geoAro() {
  const pecas = [];
  const R = 0.203, larg = 0.229;
  const perfil = [[0.188, -larg / 2], [0.207, -larg / 2 + 0.004], [0.199, -larg / 2 + 0.014], [0.196, larg / 2 - 0.016], [0.205, larg / 2 - 0.006], [0.209, larg / 2], [0.200, larg / 2 + 0.004]]
    .map(([r, z]) => new THREE.Vector2(r, z));
  const tambor = new THREE.LatheGeometry(perfil, 40);
  tambor.rotateX(Math.PI / 2);
  pecas.push({ geo: tambor, cor: 0xd9d9d4 });
  const disco = new THREE.Shape();
  disco.absarc(0, 0, R - 0.010, 0, Math.PI * 2, false);
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8, f = new THREE.Path();
    f.absarc(Math.cos(a) * 0.122, Math.sin(a) * 0.122, 0.040, 0, Math.PI * 2, true);
    disco.holes.push(f);
  }
  const cubo = new THREE.Path(); cubo.absarc(0, 0, 0.032, 0, Math.PI * 2, true); disco.holes.push(cubo);
  const gD = new THREE.ExtrudeGeometry(disco, { depth: 0.010, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 14 });
  gD.translate(0, 0, larg / 2 - 0.058);
  pecas.push({ geo: gD, cor: 0xeeeeea });
  // cubo com porca central e os seis parafusos
  pecas.push({ geo: new THREE.CylinderGeometry(0.036, 0.040, 0.03, 20), matriz: M(0, 0, larg / 2 - 0.045, Math.PI / 2), cor: 0xbfc2c6 });
  pecas.push({ geo: new THREE.CylinderGeometry(0.024, 0.024, 0.03, 6), matriz: M(0, 0, larg / 2 - 0.030, Math.PI / 2), cor: 0x8d9096 });
  // fundo escuro atrás dos furos (vê-se o freio através deles de longe)
  pecas.push({ geo: new THREE.CircleGeometry(0.19, 24), matriz: M(0, 0, -0.03), cor: 0x1c1d1f });
  return juntar(pecas);
}

/**
 * Monta o carro. P: parâmetros da física (lf, hcg, R). envMap: reflexo (opcional).
 * Devolve o mesmo que criarImpreza: { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir }
 * (espelhoDir é o espelho do lado do piloto, aqui o esquerdo).
 */
export function criarQuattro(P, envMap = null) {
  const grupo = new THREE.Group();
  const lf = P.lf, h = P.hcg;
  const bx = (X) => lf + X;
  const by = (Y) => Y - h;
  const fora = [];
  const peca = (nome, mat) => { const m = new THREE.Mesh(geometriaPronta(PARTES_QUATTRO[nome]), mat); m.position.set(lf, -h, 0); grupo.add(m); return m; };

  // ---------- pintura branca com verniz; poeira tira o brilho perto do chão ----------
  const matPintura = new THREE.MeshPhysicalMaterial({ color: 0xeeeeea, vertexColors: true, metalness: 0, roughness: 0.42, specularIntensity: 0.3,
    clearcoat: 1, clearcoatRoughness: 0.06, envMap, envMapIntensity: 0.6 });
  matPintura.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat suj = 1.0 - smoothstep(0.22, 0.62, vAlt);\nroughnessFactor = mix(roughnessFactor, 0.95, suj);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1.0 - 0.85 * suj) * vColor.r;');
  };
  const matFarol = new THREE.MeshStandardMaterial({ color: 0xd8dce0, vertexColors: true, metalness: 0.2, roughness: 0.05, envMap, envMapIntensity: 1.0 });
  const luzFreio = new THREE.MeshStandardMaterial({ color: 0x8a0a0a, vertexColors: true, metalness: 0.1, roughness: 0.08, envMap, envMapIntensity: 0.8, emissive: 0xff2a18, emissiveIntensity: 0.12 });
  new THREE.TextureLoader().load('imagens/quattro.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    for (const m of [matPintura, matFarol, luzFreio]) { m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
    luzFreio.emissiveMap = t; luzFreio.emissive.set(0xffffff);
  });
  const matVidro = new THREE.MeshStandardMaterial({ color: 0x0b1210, metalness: 0, roughness: 0.03, envMap, envMapIntensity: 1.7, transparent: true, opacity: 0.42, depthWrite: false });
  const corpo = peca('corpo', matPintura);
  const vidros = peca('vidros', matVidro); vidros.renderOrder = 3;
  const fundo = peca('fundo', new THREE.MeshLambertMaterial({ vertexColors: true }));
  const farois = peca('farol', matFarol), lanternas = peca('lanterna', luzFreio);
  fora.push(vidros, fundo, farois, lanternas);
  corpo.userData.carroceria = true;
  // lado de dentro das colunas e do teto (a lataria não tem espessura), na cor da chapa pintada
  const gc = corpo.geometry, pc = gc.attributes.position.array, ic = gc.index.array, sub = [];
  for (let t = 0; t < ic.length; t += 3) {
    const a = 3 * ic[t], b = 3 * ic[t + 1], c = 3 * ic[t + 2];
    const X = (pc[a] + pc[b] + pc[c]) / 3, Y = (pc[a + 1] + pc[b + 1] + pc[c + 1]) / 3;
    if (X < -0.45 && X > -2.70 && Y > 0.70) sub.push(ic[t], ic[t + 1], ic[t + 2]);
  }
  const gCasca = new THREE.BufferGeometry();
  gCasca.setAttribute('position', gc.attributes.position);
  gCasca.setAttribute('normal', gc.attributes.normal);
  gCasca.setAttribute('color', gc.attributes.color);
  gCasca.setIndex(sub);
  gCasca.boundingSphere = gc.boundingSphere;
  const casca = new THREE.Mesh(gCasca, new THREE.MeshLambertMaterial({ color: 0x8e8e8a, vertexColors: true, side: THREE.BackSide }));
  casca.position.copy(corpo.position);
  casca.renderOrder = 1;
  grupo.add(casca);

  // ---------- peças soltas que somem nas câmeras de dentro ----------
  const pecas = [];
  const caixa = (w, hh, d, x, y, z, cor, rx = 0, ry = 0, rz = 0) => pecas.push({ geo: new THREE.BoxGeometry(w, hh, d), matriz: M(bx(x), by(y), z, rx, ry, rz), cor });
  const cil = (r, comp, x, y, z, cor, rx = 0, ry = 0, rz = 0, seg = 14, r2 = r) => pecas.push({ geo: new THREE.CylinderGeometry(r2, r, comp, seg), matriz: M(bx(x), by(y), z, rx, ry, rz), cor });
  // para-barros de borracha atrás das quatro rodas
  for (const [X, l, a] of [[-0.445, 0.25, 0.30], [-2.655, 0.27, 0.32]]) for (const s of [-1, 1]) caixa(0.012, a, l, X, 0.075 + a / 2, s * 0.745, 0x0e0f10, 0, 0, 0.10);
  // escapamento saindo pelo lado direito, antes da roda de trás
  cil(0.046, 0.16, -1.63, 0.255, 0.865, 0x6f6458, Math.PI / 2, 0, 0, 18);
  cil(0.039, 0.162, -1.63, 0.255, 0.866, 0x050505, Math.PI / 2, 0, 0, 18);
  // protetor do cárter e antena
  caixa(0.78, 0.014, 0.80, 0.48, 0.172, 0, 0x55585c);
  caixa(1.9, 0.02, 0.55, -1.25, 0.20, 0, 0x2a2b2d);
  cil(0.0035, 0.40, -1.78, 1.53, 0, 0x101010, 0, 0, 0.14, 5);
  cil(0.014, 0.02, -1.76, 1.348, 0, 0x101010, 0, 0, 0, 10);
  const matDet = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.5, envMap, envMapIntensity: 0.7 });
  const det = new THREE.Mesh(juntar(pecas), matDet);
  grupo.add(det); fora.push(det);

  // ---------- o que também se vê de dentro: espelhos, limpadores e faixa do para-brisa ----------
  const sempre = [];
  for (const s of [-1, 1]) {
    // espelho pequeno de corrida no canto da janela, carenado
    const g = new THREE.SphereGeometry(1, 18, 12);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) if (q.getX(i) < -0.2) q.setX(i, -0.2 - (q.getX(i) + 0.2) * 0.02);
    g.computeVertexNormals();
    g.scale(0.078, 0.056, 0.090); g.rotateY(s * 0.10); g.translate(bx(-0.765), by(1.000), s * 0.925);
    sempre.push({ geo: g, cor: PRETO });
    sempre.push({ geo: new THREE.BoxGeometry(0.06, 0.022, 0.09), matriz: M(bx(-0.76), by(0.965), s * 0.845, 0, 0, 0.1), cor: PRETO });
  }
  const vara = (a, b, r, cor) => {
    const A = new THREE.Vector3(bx(a[0]), by(a[1]), a[2]), B = new THREE.Vector3(bx(b[0]), by(b[1]), b[2]), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    sempre.push({ geo: g, cor });
  };
  // limpadores deitados na base do vidro (o do piloto, à esquerda, por cima)
  for (const [z0, z1] of [[-0.58, 0.02], [0.05, 0.62]]) {
    vara([-0.640, 0.944, z0], [-0.640, 0.947, z1], 0.006, 0x050506);
    vara([-0.630, 0.936, z0], [-0.652, 0.958, (z0 + z1) / 2], 0.0055, 0x111215);
  }
  grupo.add(new THREE.Mesh(juntar(sempre), matDet));
  {
    // faixa do para-brisa: no plano do vidro (aresta de (-0,598, 0,912) a (-1,005, 1,312)), 1,5 mm para fora
    const n = new THREE.Vector3(0.400, 0.407, 0).normalize();
    const ponto = (y, z) => new THREE.Vector3(bx(-0.598 - (y - 0.912) * 1.0175) + n.x * 0.0015, by(y) + n.y * 0.0015, z);
    const ya = 1.238, yb = 1.281, la = 0.585, lb = 0.552;
    const pos = [], uv = [];
    const N = 8;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pos.push(...ponto(ya, -la + 2 * la * t).toArray(), ...ponto(yb, -lb + 2 * lb * t).toArray());
      // o letreiro se lê de fora (como o adesivo de verdade); de dentro aparece espelhado
      uv.push(1 - t, 0, 1 - t, 1);
    }
    const idx = [];
    for (let i = 0; i < N; i++) { const a = 2 * i; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const faixa = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texFaixa(), color: 0xc8c8c8, side: THREE.DoubleSide }));
    faixa.renderOrder = 2;
    grupo.add(faixa);
  }
  // vidros dos espelhos: o do piloto (esquerdo) ganha imagem ao vivo na cabine; o outro fica com
  // um reflexo pintado (céu, mata, estrada e a lateral branca do carro na beira de dentro, que no
  // espelho direito é a esquerda da imagem: o UV do plano já cresce para a direita de quem olha)
  let espelhoDir = null;
  {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const g = cv.getContext('2d');
    const ceu = g.createLinearGradient(0, 0, 0, 30); ceu.addColorStop(0, '#8fb8e0'); ceu.addColorStop(1, '#dde6ec');
    g.fillStyle = ceu; g.fillRect(0, 0, 128, 30);
    g.fillStyle = '#34482a'; g.fillRect(0, 25, 128, 7);
    const chao = g.createLinearGradient(0, 30, 0, 64); chao.addColorStop(0, '#71784f'); chao.addColorStop(1, '#4e5536');
    g.fillStyle = chao; g.fillRect(0, 31, 128, 33);
    g.fillStyle = '#5c5a56'; g.beginPath(); g.moveTo(70, 31); g.lineTo(80, 31); g.lineTo(128, 64); g.lineTo(18, 64); g.closePath(); g.fill();
    const lat = g.createLinearGradient(0, 0, 34, 0); lat.addColorStop(0, '#b9b9b4'); lat.addColorStop(1, '#e4e4de');
    g.fillStyle = lat; g.beginPath(); g.moveTo(0, 16); g.lineTo(26, 30); g.lineTo(34, 64); g.lineTo(0, 64); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(190,16,34,0.8)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 40); g.lineTo(30, 52); g.stroke();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const s of [-1, 1]) {
      const pl = new THREE.PlaneGeometry(0.122, 0.074);
      pl.applyMatrix4(M(bx(-0.783), by(1.000), s * 0.925, 0, s * 0.10, 0).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
      const vidro = new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: tex, color: 0xc8ccd0 }));
      grupo.add(vidro);
      if (s < 0) {
        const pos = new THREE.Vector3(bx(-0.792), by(1.000), -0.925);
        espelhoDir = { malha: vidro, pos, alvo: pos.clone().add(new THREE.Vector3(-1, -0.035, -0.105).multiplyScalar(20)),
          fov: 14.4, aspecto: 0.122 / 0.074, perto: 0.02, tinta: tex };
      }
    }
  }

  // ---------- rodas: pneu de terra 18/68-16, roda branca de oito furos, disco e pinça ----------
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

  return { grupo, rodas, fora, luzFreio, corpo, casca, espelhoDir };
}
