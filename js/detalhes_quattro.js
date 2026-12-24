// Peças com profundidade do Audi Sport quattro S1 E2. A malha da carroceria traz
// rebaixos onde ficam os faróis, a grade, os piscas, as bocas e as saídas de ar
// (MEDIDAS_QUATTRO traz a face e as medidas de cada um, as mesmas de forma.py);
// aqui eles são preenchidos com o que existe no carro de verdade, medido nas
// fotos do carro de 1985:
// - um farol retangular por lado: moldura preta funda, aro cromado, refletor
//   parabólico, lâmpada e a lente de vidro canelada;
// - grade de lâminas pretas com as quatro argolas cromadas em relevo;
// - piscas âmbar no para-choque e a tela da boca de ar entre eles;
// - duas saídas de ar pretas de lâminas no painel traseiro, com moldura
//   aparafusada, e lanternas fumê nos cantos (acendem ao frear);
// - telas nas bocas de entrada e nas saídas dos para-lamas traseiros.

import * as THREE from 'three';
import { MEDIDAS_QUATTRO as MD } from './malha_quattro.js';
import { juntar } from './modelo.js';
import { quadro, T, RX, cuba, refletor, lente, contorno, moldura, texCaneluras, texTela, vidroDeLente, planoTela, juntarSimples, juntarComUV } from './pecas_carro.js';

// As quatro argolas: toros cromados entrelaçados (cada uma um pouco à frente ou atrás da vizinha)
function argolas(pecas, mat, D, passo, z, cor = 0xffffff) {
  const tubo = D * 0.062;
  for (let k = 0; k < 4; k++) {
    const g = new THREE.TorusGeometry(D / 2 - tubo, tubo, 10, 44);
    g.scale(1, 1, 0.75);
    pecas.push({ geo: g, matriz: mat.clone().multiply(T((k - 1.5) * passo, 0, z + (k % 2 ? 0.0012 : -0.0012))), cor });
  }
}

/**
 * Monta as peças. Coordenadas no perfil do carro (X do eixo dianteiro, Y do chão):
 * quem chama posiciona o grupo em (lf, -hcg, 0).
 * Devolve { grupo, luzFreio } (luzFreio: material das lanternas, que acende ao frear).
 */
export function criarDetalhes(envMap) {
  const grupo = new THREE.Group();
  const escuras = [], foscas = [], cromadas = [], pratas = [];
  const LAMINA = 0x202124;

  const matEscuro = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.5, envMap, envMapIntensity: 0.6 });
  const matCromo = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.13, envMap, envMapIntensity: 1.3 });
  const matPrata = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.28, envMap, envMapIntensity: 1.0 });
  const canelV = texCaneluras(8, true), canelH = texCaneluras(8, false);
  const frente = [MD.xParachoque, 0], painel = [MD.xPainel, 0], fimPl = [MD.xFimPl, 0];

  // ---------- faróis: moldura funda, aro cromado, refletor, lâmpada e lente canelada ----------
  const [fz0, fz1, fy0, fy1] = MD.farol;
  const fw = fz1 - fz0, fh = fy1 - fy0, fyc = (fy0 + fy1) / 2, fzc = (fz0 + fz1) / 2;
  const recuo = 0.024, lw = fw * 0.93 - 0.008, lh = fh * 0.93 - 0.008;
  const lentesFarol = [], lampadas = [];
  for (const lado of [-1, 1]) {
    const Q = quadro(MD.mascara, 1, lado * fzc, fyc);
    // a moldura de plástico afunila da boca até a lente, que fica 2,4 cm para dentro
    escuras.push({ geo: cuba(fw - 0.002, fh - 0.002, recuo, 0.93, false), matriz: Q, cor: 0x111214 });
    const aro = moldura(lw, lh, 0.006, 0.0045, 0.004);
    cromadas.push({ geo: aro, matriz: Q.clone().multiply(T(0, 0, -recuo - 0.002)), cor: 0xe4e7ea });
    // refletor (o fundo fica a 7 cm da face) e a lâmpada com a capinha cromada
    cromadas.push({ geo: refletor(lw, lh, 0.046), matriz: Q.clone().multiply(T(0, 0, -recuo - 0.001)), cor: 0xffffff });
    const b = new THREE.CylinderGeometry(0.010, 0.011, 0.034, 12);
    b.rotateX(Math.PI / 2);
    lampadas.push({ geo: b, matriz: Q.clone().multiply(T(0, 0, -recuo - 0.030)), cor: 0xfff3d0 });
    const capa = new THREE.SphereGeometry(0.0135, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    capa.rotateX(Math.PI / 2);
    cromadas.push({ geo: capa, matriz: Q.clone().multiply(T(0, 0, -recuo - 0.012)), cor: 0xe9ecee });
    const gl = lente(lw, lh, 0.005);
    gl.applyMatrix4(Q.clone().multiply(T(0, 0, -recuo + 0.001)));
    lentesFarol.push(gl);
  }
  {
    const m = new THREE.Mesh(juntarComUV(lentesFarol), vidroDeLente(envMap, canelV, new THREE.Vector2(lw / 0.0095 / 8, 1)));
    m.renderOrder = 4;
    grupo.add(m);
    grupo.add(new THREE.Mesh(juntar(lampadas), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0, emissive: 0xfff0c8, emissiveIntensity: 0.18, envMap })));
  }

  // ---------- grade: lâminas pretas e as quatro argolas em relevo ----------
  {
    const [gz, gy0, gy1] = MD.grade, gw = 2 * gz, gh = gy1 - gy0, fundo = MD.fundos.grade;
    const Q = quadro(MD.mascara, 1, 0, (gy0 + gy1) / 2);
    const n = 5;
    for (let k = 0; k < n; k++) {
      const y = -gh / 2 + (k + 0.5) * gh / n;
      escuras.push({ geo: new THREE.BoxGeometry(gw - 0.008, 0.004, 0.024), matriz: Q.clone().multiply(T(0, y, -0.017)).multiply(RX(0.40)), cor: LAMINA });
    }
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      escuras.push({ geo: new THREE.BoxGeometry(0.006, gh - 0.006, 0.010), matriz: Q.clone().multiply(T(k * gw / 7.4, 0, -fundo + 0.007)), cor: 0x131416 });
    }
    // as argolas ficam presas nas lâminas, 6 mm para dentro da face
    argolas(cromadas, Q, 0.076, 0.0545, -0.006);
  }

  // ---------- para-choque dianteiro: tela na boca de ar e os piscas âmbar ----------
  const telas = [], telasPrata = [];
  {
    const [bz, by0, by1] = MD.boca;
    const g = planoTela(2 * bz - 0.010, by1 - by0 - 0.006, 0.013);
    g.applyMatrix4(quadro(frente, 1, 0, (by0 + by1) / 2).multiply(T(0, 0, -0.014)));
    telasPrata.push(g);
  }
  const [pz0, pz1, py0, py1] = MD.pisca;
  const pw = pz1 - pz0, ph = py1 - py0;
  const lentes = { ambar: [] };
  for (const lado of [-1, 1]) {
    const Q = quadro(frente, 1, lado * (pz0 + pz1) / 2, (py0 + py1) / 2);
    pratas.push({ geo: cuba(pw - 0.002, ph - 0.002, MD.fundos.pisca - 0.002, 0.88), matriz: Q, cor: 0xd8dadd });
    pratas.push({ geo: new THREE.SphereGeometry(0.008, 10, 8), matriz: Q.clone().multiply(T(0, 0, -0.010)), cor: 0xffb040 });
    const gl = lente(pw - 0.004, ph - 0.004, 0.003, 6, 4);
    gl.applyMatrix4(Q.clone().multiply(T(0, 0, -0.003)));
    lentes.ambar.push(gl);
  }
  const lenteCor = (cor, opac, emis, alt) => {
    const normal = canelH.normal.clone(), mapa = canelH.mapa.clone();
    for (const t of [normal, mapa]) { t.repeat.set(1, alt / 0.0085 / 8); t.needsUpdate = true; }
    return new THREE.MeshPhysicalMaterial({ color: cor, normalMap: normal, normalScale: new THREE.Vector2(0.8, 0.8), metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05,
      envMap, envMapIntensity: 1.0, transparent: true, opacity: opac, depthWrite: false, emissive: emis, emissiveIntensity: 0.12 });
  };
  {
    const m = new THREE.Mesh(juntarComUV(lentes.ambar), lenteCor(0xe07008, 0.80, 0x000000, ph));
    m.renderOrder = 4;
    grupo.add(m);
  }

  // ---------- painel traseiro: duas saídas de ar de lâminas com moldura aparafusada ----------
  {
    const [sz0, sz1, sy0, sy1] = MD.saida;
    const sw = sz1 - sz0, sh = sy1 - sy0;
    for (const lado of [-1, 1]) {
      const Q = quadro(painel, -1, lado * (sz0 + sz1) / 2, (sy0 + sy1) / 2);
      escuras.push({ geo: moldura(sw - 0.012, sh - 0.012, 0.022, 0.016, 0.006), matriz: Q.clone().multiply(T(0, 0, -0.001)), cor: 0x0c0d0e });
      const n = 10;
      for (let k = 0; k < n; k++) {
        const y = -sh / 2 + (k + 0.5) * sh / n;
        foscas.push({ geo: new THREE.BoxGeometry(sw - 0.016, 0.003, 0.024), matriz: Q.clone().multiply(T(0, y, -0.018)).multiply(RX(0.48)), cor: 0x1a1b1d });
      }
      for (const x of [-sw / 4, 0, sw / 4]) escuras.push({ geo: new THREE.BoxGeometry(0.006, sh - 0.016, 0.010), matriz: Q.clone().multiply(T(x, 0, -0.036)), cor: 0x131416 });
      // parafusos da moldura
      const a = sw / 2 + 0.002, b = sh / 2 + 0.002;
      for (const [x, y] of [[-a, 0], [a, 0], [-a * 0.5, b], [0, b], [a * 0.5, b], [-a * 0.5, -b], [0, -b], [a * 0.5, -b]]) {
        const p = new THREE.CylinderGeometry(0.0042, 0.0042, 0.003, 8);
        p.rotateX(Math.PI / 2);
        pratas.push({ geo: p, matriz: Q.clone().multiply(T(x, y, 0.0062)), cor: 0x9a9da2 });
      }
    }
  }

  // ---------- lanternas fumê nos cantos: bloco de lente escura sobre o refletor vermelho ----------
  const luzFreio = new THREE.MeshStandardMaterial({ color: 0x4a0709, roughness: 0.35, metalness: 0.2, emissive: 0xff1a10, emissiveIntensity: 0.12, envMap, envMapIntensity: 0.6 });
  {
    const [lz0, lz1, ly0, ly1] = MD.lanterna;
    const lwid = lz1 - lz0, lalt = ly1 - ly0, salto = MD.saltoLanterna;
    const vermelhas = [], fumes = [];
    for (const lado of [-1, 1]) {
      const Q = quadro(fimPl, -1, lado * (lz0 + lz1) / 2, (ly0 + ly1) / 2);
      const dentro = new THREE.ExtrudeGeometry(contorno(lwid - 0.022, lalt - 0.022, 0.012), { depth: salto - 0.014, bevelEnabled: false, curveSegments: 4 });
      dentro.applyMatrix4(Q);
      vermelhas.push(dentro);
      const casca = new THREE.ExtrudeGeometry(contorno(lwid - 0.016, lalt - 0.016, 0.014),
        { depth: salto - 0.008, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 5 });
      casca.applyMatrix4(Q);
      fumes.push(casca);
    }
    grupo.add(new THREE.Mesh(juntarSimples(vermelhas), luzFreio));
    const fume = new THREE.Mesh(juntarSimples(fumes), new THREE.MeshPhysicalMaterial({ color: 0x140506, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04,
      envMap, envMapIntensity: 1.3, transparent: true, opacity: 0.76, depthWrite: false }));
    fume.renderOrder = 4;
    grupo.add(fume);
  }

  // ---------- para-lamas traseiros: telas na saída de trás e nas duas bocas de entrada ----------
  {
    const [z0, z1, y0, y1] = MD.saidaPl;
    const w = z1 - z0, h = y1 - y0;
    const [u0, u1, a0, a1, b0, b1, incl] = MD.bocaPl;
    const [ex, ez, nx, nz] = MD.entrada;
    for (const lado of [-1, 1]) {
      const Q = quadro(fimPl, -1, lado * (z0 + z1) / 2, (y0 + y1) / 2);
      const g = planoTela(w - 0.008, h - 0.008, 0.015);
      g.applyMatrix4(Q.clone().multiply(T(0, 0, -0.012)));
      telas.push(g);
      escuras.push({ geo: moldura(w - 0.010, h - 0.010, 0.010, 0.009, 0.004), matriz: Q.clone().multiply(T(0, 0, -0.002)), cor: 0x0c0d0e });
      // bocas: a face é inclinada (normal nx, nz na planta) e os vãos caem para fora
      const s = -0.012;
      const P = (u, yl) => [ex - nz * u + nx * s, yl - incl * u, lado * (ez + nx * u + nz * s)];
      for (const [ya, yb] of [[a0, a1], [b0, b1]]) {
        const m = 0.006, q = [P(u0 + m, ya + m), P(u1 - m, ya + m), P(u1 - m, yb - m), P(u0 + m, yb - m)];
        const gq = new THREE.BufferGeometry();
        gq.setAttribute('position', new THREE.Float32BufferAttribute([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], 3));
        const lu = (u1 - u0) / 0.015, lv = (yb - ya) / 0.015;
        gq.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, lu, 0, lu, lv, 0, 0, lu, lv, 0, lv], 2));
        gq.computeVertexNormals();
        telas.push(gq);
      }
    }
  }
  const tela = texTela();
  grupo.add(new THREE.Mesh(juntarComUV(telas), new THREE.MeshStandardMaterial({ color: 0x1c1d20, alphaMap: tela, alphaTest: 0.5, metalness: 0.5, roughness: 0.55, side: THREE.DoubleSide })));
  grupo.add(new THREE.Mesh(juntarComUV(telasPrata), new THREE.MeshStandardMaterial({ color: 0xa4a7ab, alphaMap: tela, alphaTest: 0.5, metalness: 0.8, roughness: 0.4, envMap, envMapIntensity: 0.8, side: THREE.DoubleSide })));

  grupo.add(new THREE.Mesh(juntar(escuras), matEscuro));
  // lâminas pintadas de preto fosco das saídas de trás (quase sem reflexo, como na foto)
  grupo.add(new THREE.Mesh(juntar(foscas), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.92, envMap, envMapIntensity: 0.15 })));
  grupo.add(new THREE.Mesh(juntar(cromadas), matCromo));
  grupo.add(new THREE.Mesh(juntar(pratas), matPrata));
  return { grupo, luzFreio };
}
