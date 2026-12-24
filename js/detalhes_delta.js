// Peças com profundidade do Lancia Delta HF Integrale Evoluzione. A malha da
// carroceria traz rebaixos no bico, no para-choque e no painel traseiro
// (MEDIDAS_DELTA traz as faces e as medidas de cada um, as mesmas de forma.py);
// aqui eles são preenchidos com o que existe no carro de verdade, medido nas
// fotos do carro de fábrica de 1992:
// - dois faróis redondos por lado numa caixa preta: aro, refletor, lâmpada e
//   lente de vidro canelada (o de fora um pouco maior);
// - grade bipartida de lâminas verticais pretas, cada metade com o filete
//   vermelho, moldura cromada em volta e o emblema redondo no meio;
// - para-choque: boca de ar com três colunas na cor do carro, farol auxiliar
//   e o pisca âmbar que dobra o canto, grelha de baixo de três lâminas e as
//   telas dos cantos;
// - lanternas altas que dobram o canto da traseira (acendem ao frear) e a placa.

import * as THREE from 'three';
import { MEDIDAS_DELTA as MD } from './malha_delta.js';
import { juntar } from './modelo.js';
import { T, cuba, moldura, texCaneluras, texTela, vidroDeLente, planoTela, juntarComUV } from './pecas_carro.js';

// As três faces abauladas na planta: x em função da altura e de z
const xBico = (y, z) => MD.bico.x - MD.bico.incl * (y - MD.bico.y[0]) - MD.bico.recuo * (Math.abs(z) / MD.bico.zRecuo) ** 2;
const xPch = (y, z) => MD.frente - MD.pch.recuo * (Math.abs(z) / MD.pch.zRecuo) ** 2;
const xPainel = (y, z) => MD.painel.x + MD.painel.recuo * (Math.abs(z) / MD.painel.zRecuo) ** MD.painel.exp;

// Quadro de uma peça sobre uma face x = fx(y, z): origem no ponto (yc, zc) dela, eixo x local para a
// direita de quem olha o carro de fora, y para cima acompanhando a face, z para fora
function quadroEm(fx, dir, zc, yc) {
  const h = 0.002;
  const dy = (fx(yc + h, zc) - fx(yc - h, zc)) / (2 * h), dz = (fx(yc, zc + h) - fx(yc, zc - h)) / (2 * h);
  const N = new THREE.Vector3(1, -dy, -dz).normalize().multiplyScalar(dir);
  const U = new THREE.Vector3().crossVectors(new THREE.Vector3(dy, 1, 0).normalize(), N).normalize();
  const V = new THREE.Vector3().crossVectors(N, U);
  return new THREE.Matrix4().makeBasis(U, V, N).setPosition(fx(yc, zc), yc, zc);
}

// Lente redonda levemente abaulada para fora
function lenteRedonda(r, abaulado = 0.006) {
  const g = new THREE.CircleGeometry(r, 30);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, abaulado * (1 - (p.getX(i) ** 2 + p.getY(i) ** 2) / (r * r)));
  g.computeVertexNormals();
  return g;
}

// Refletor parabólico redondo: boca de raio r em z = 0, fundo em z = -fundo
function refletorRedondo(r, fundo) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = 0.16 + 0.84 * i / 8; pts.push(new THREE.Vector2(r * t, -fundo * (1 - t * t))); }
  const g = new THREE.LatheGeometry(pts, 26);
  g.rotateX(Math.PI / 2);
  return g;
}

// Prisma de pé que acompanha um contorno na planta: pontos de fora e de dentro ([x, z], mesma contagem),
// entre as alturas y0 e y1. Paredes de fora, tampas de cima e de baixo e as duas pontas. espelhar: lado
// de z negativo; frente: contorno de um canto da frente do carro.
function prismaContorno(fora, dentro, y0, y1, espelhar = false, frente = false) {
  const p = [];
  const sz = espelhar ? -1 : 1, vira = espelhar !== frente;      // o contorno da frente corre ao contrário do de trás
  const v = ([x, z], y) => [x, y, sz * z];
  const quad = (a, b, c, d) => { if (vira) p.push(...a, ...c, ...b, ...a, ...d, ...c); else p.push(...a, ...b, ...c, ...a, ...c, ...d); };
  for (let i = 0; i < fora.length - 1; i++) {
    quad(v(fora[i], y0), v(fora[i + 1], y0), v(fora[i + 1], y1), v(fora[i], y1));            // parede de fora
    quad(v(fora[i], y1), v(fora[i + 1], y1), v(dentro[i + 1], y1), v(dentro[i], y1));        // tampa de cima
    quad(v(dentro[i], y0), v(dentro[i + 1], y0), v(fora[i + 1], y0), v(fora[i], y0));        // tampa de baixo
  }
  const n = fora.length - 1;
  quad(v(dentro[0], y0), v(fora[0], y0), v(fora[0], y1), v(dentro[0], y1));
  quad(v(fora[n], y0), v(dentro[n], y0), v(dentro[n], y1), v(fora[n], y1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

// Contorno de um canto da carroceria na planta: a face (x = fx(z)) até zCanto, um arco de raio rc e a
// lateral em z = larg. dir: +1 na frente (a lateral corre para trás), -1 atrás. Devolve os pontos de
// fora (afastados `salto` da carroceria) e os de dentro (afundados `dentro` nela), de z0 até `volta`
// metros depois do arco.
function cantoNaPlanta(fx, dir, z0, larg, rc, volta, salto, dentro) {
  const zc = larg - rc, base = [], normais = [];
  const nFace = 6, nArco = 9;
  for (let i = 0; i <= nFace; i++) {
    const z = z0 + (zc - z0) * i / nFace, h = 0.002, dz = (fx(z + h) - fx(z - h)) / (2 * h);
    const nn = Math.hypot(1, dz);
    base.push([fx(z), z]); normais.push([dir / nn, -dir * dz / nn]);
  }
  for (let i = 1; i <= nArco; i++) {
    const a = Math.PI / 2 * i / nArco, z = zc + rc * Math.sin(a);
    base.push([fx(z) - dir * rc * (1 - Math.cos(a)), z]); normais.push([dir * Math.cos(a), Math.sin(a)]);
  }
  const xc = fx(larg) - dir * rc;
  for (let i = 1; i <= 2; i++) { base.push([xc - dir * volta * i / 2, larg]); normais.push([0, 1]); }
  return {
    fora: base.map(([x, z], i) => [x + normais[i][0] * salto, z + normais[i][1] * salto]),
    dentro: base.map(([x, z], i) => [x - normais[i][0] * dentro, z - normais[i][1] * dentro]),
  };
}

// Placa traseira: fundo branco, letras pretas e o filete (letras de rua comuns, matrícula inventada)
function texPlaca() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 112;
  const g = cv.getContext('2d');
  g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(5, 5, 502, 102);
  g.fillStyle = '#111'; g.font = '700 74px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('TO 48017D', 256, 60);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Emblema redondo do meio da grade: disco azul com aro e friso claros
function texEmblema() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#cfd2d6'; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill();
  g.fillStyle = '#16307c'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill();
  g.strokeStyle = '#d8dade'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 16, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(32, 12); g.lineTo(32, 52); g.stroke();
  g.fillStyle = '#d8dade'; g.fillRect(20, 20, 24, 9);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Monta as peças. Coordenadas no perfil do carro (X do eixo dianteiro, Y do chão):
 * quem chama posiciona o grupo em (lf, -hcg, 0).
 * Devolve { grupo, luzFreio } (luzFreio: material das lanternas, que acende ao frear).
 */
export function criarDetalhes(envMap) {
  const grupo = new THREE.Group();
  const escuras = [], foscas = [], cromadas = [], pratas = [], brancas = [], vermelhas = [];
  const BRANCO = 0xe9e9e3;

  const matEscuro = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.5, envMap, envMapIntensity: 0.6 });
  const matCromo = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.13, envMap, envMapIntensity: 1.3, side: THREE.DoubleSide });
  const matPrata = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.28, envMap, envMapIntensity: 1.0 });
  const canelV = texCaneluras(8, true);

  // ---------- faróis: caixa preta e dois faróis redondos por lado ----------
  const [fz0, fz1, fy0, fy1] = MD.farol;
  const fyc = (fy0 + fy1) / 2, fh = fy1 - fy0, fw = fz1 - fz0;
  // (na foto de frente o farol de dentro tem 11 cm e o de fora 13 cm; centros a 0,464 e 0,601 m do meio)
  const R_DENTRO = 0.055, R_FORA = 0.065, RECUO = 0.016, Z_DENTRO = 0.464, Z_FORA = 0.601;
  const lentesFarol = [], lentesAux = [], lampadas = [], refletores = [];
  for (const lado of [-1, 1]) {
    const Q = quadroEm(xBico, 1, lado * (fz0 + fz1) / 2, fyc);
    escuras.push({ geo: cuba(fw - 0.002, fh - 0.002, MD.fundos.farol - 0.012, 0.97), matriz: Q, cor: 0x0d0e10 });
    // (no quadro, x cresce para a direita de quem olha de frente: o farol de fora fica do lado de -lado)
    for (const [r, dx] of [[R_DENTRO, lado * ((fz0 + fz1) / 2 - Z_DENTRO)], [R_FORA, lado * ((fz0 + fz1) / 2 - Z_FORA)]]) {
      const C = Q.clone().multiply(T(dx, -0.002, 0));
      // aro preto de borracha, friso cromado, refletor, lâmpada com a capinha e a lente
      escuras.push({ geo: new THREE.TorusGeometry(r + 0.004, 0.005, 8, 30), matriz: C.clone().multiply(T(0, 0, -RECUO + 0.004)), cor: 0x08090a });
      cromadas.push({ geo: new THREE.TorusGeometry(r - 0.001, 0.0022, 6, 30), matriz: C.clone().multiply(T(0, 0, -RECUO + 0.002)), cor: 0xe4e7ea });
      refletores.push({ geo: refletorRedondo(r - 0.002, 0.040), matriz: C.clone().multiply(T(0, 0, -RECUO)), cor: 0xffffff });
      const b = new THREE.CylinderGeometry(0.009, 0.010, 0.030, 12);
      b.rotateX(Math.PI / 2);
      lampadas.push({ geo: b, matriz: C.clone().multiply(T(0, 0, -RECUO - 0.024)), cor: 0xfff3d0 });
      const capa = new THREE.SphereGeometry(0.012, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      capa.rotateX(Math.PI / 2);
      cromadas.push({ geo: capa, matriz: C.clone().multiply(T(0, 0, -RECUO - 0.009)), cor: 0xe9ecee });
      const gl = lenteRedonda(r - 0.002, 0.007);
      gl.applyMatrix4(C.clone().multiply(T(0, 0, -RECUO + 0.001)));
      lentesFarol.push(gl);
    }
  }
  {
    const m = new THREE.Mesh(juntarComUV(lentesFarol), vidroDeLente(envMap, canelV, new THREE.Vector2(2 * R_FORA / 0.0095 / 8, 1)));
    m.material.color.set(0x70747a); m.material.envMapIntensity = 1.1;
    m.renderOrder = 4;
    grupo.add(m);
    grupo.add(new THREE.Mesh(juntar(lampadas), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0, emissive: 0xfff0c8, emissiveIntensity: 0.10, envMap })));

  }

  // ---------- grade bipartida: moldura cromada, filete vermelho e lâminas verticais ----------
  {
    const [gz, gy0, gy1] = MD.grade, gh = gy1 - gy0, gyc = (gy0 + gy1) / 2, fundo = MD.fundos.grade;
    const Q0 = quadroEm(xBico, 1, 0, gyc);
    cromadas.push({ geo: moldura(2 * gz - 0.014, gh - 0.014, 0.006, 0.007, 0.006), matriz: Q0.clone().multiply(T(0, 0, -0.004)), cor: 0xdfe2e6 });
    // coluna do meio, mais larga em cima (onde fica o emblema)
    const col = new THREE.Shape();
    col.moveTo(-0.014, -gh / 2 + 0.006); col.lineTo(0.014, -gh / 2 + 0.006); col.lineTo(0.030, gh / 2 - 0.006); col.lineTo(-0.030, gh / 2 - 0.006); col.closePath();
    cromadas.push({ geo: new THREE.ExtrudeGeometry(col, { depth: 0.006, bevelEnabled: false }), matriz: Q0.clone().multiply(T(0, 0, -0.005)), cor: 0xdfe2e6 });
    const emb = new THREE.Mesh(new THREE.CircleGeometry(0.024, 24), new THREE.MeshStandardMaterial({ map: texEmblema(), metalness: 0.4, roughness: 0.3, envMap, envMapIntensity: 0.9 }));
    emb.applyMatrix4(Q0.clone().multiply(T(0, gh / 2 - 0.034, 0.0022)));
    grupo.add(emb);
    for (const lado of [-1, 1]) {
      // cada metade: do pé da coluna até a moldura, com a beira de dentro inclinada como a coluna
      const za = 0.020, zb = gz - 0.012, zm = (za + zb) / 2, w = zb - za, h = gh - 0.026;
      const Q = quadroEm(xBico, 1, lado * zm, gyc);
      const fil = new THREE.Shape();
      const e = lado;      // lado da coluna do meio no quadro (x local cresce para a direita de quem olha de frente)
      const cont = (alvo, m) => {
        const a = w / 2 - m, b = h / 2 - m;
        const p = [[e * a, -b], [-e * a, -b], [-e * a, b], [e * (a - 0.016), b]];
        if (e > 0) p.reverse();
        alvo.moveTo(...p[0]); for (let i = 1; i < 4; i++) alvo.lineTo(...p[i]); alvo.closePath();
        return alvo;
      };
      cont(fil, 0); fil.holes.push(cont(new THREE.Path(), 0.0045));
      vermelhas.push({ geo: new THREE.ExtrudeGeometry(fil, { depth: 0.004, bevelEnabled: false }), matriz: Q.clone().multiply(T(0, 0, -0.008)), cor: 0xd0201c });
      const n = 22;
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + 0.008 + (k + 0.5) * (w - 0.016) / n;
        foscas.push({ geo: new THREE.BoxGeometry(0.0045, h - 0.008, 0.016), matriz: Q.clone().multiply(T(x, 0, -0.018)), cor: 0x18191b });
      }
      for (const y of [-h / 4, h / 4]) foscas.push({ geo: new THREE.BoxGeometry(w - 0.010, 0.004, 0.008), matriz: Q.clone().multiply(T(0, y, -0.026)), cor: 0x101113 });
      foscas.push({ geo: new THREE.PlaneGeometry(w + 0.02, h + 0.02), matriz: Q.clone().multiply(T(0, 0, -fundo + 0.002)), cor: 0x050506 });
    }
  }

  // ---------- para-choque dianteiro ----------
  const telas = [], telasPrata = [], ambares = [];
  {
    // boca de ar: tela escura no fundo e três colunas na cor do carro
    const [bz, by0, by1] = MD.boca, byc = (by0 + by1) / 2, bh = by1 - by0;
    const g = planoTela(2 * bz - 0.008, bh - 0.006, 0.012);
    g.applyMatrix4(quadroEm(xPch, 1, 0, byc).multiply(T(0, 0, -MD.fundos.boca + 0.016)));
    telas.push(g);
    for (const z of [-0.200, 0, 0.200]) brancas.push({ geo: new THREE.BoxGeometry(0.024, bh + 0.004, 0.030), matriz: quadroEm(xPch, 1, z, byc).multiply(T(0, 0, -0.019)), cor: BRANCO });
    // grelha de baixo: três lâminas na cor do carro e a tela atrás
    const [gz, gy0, gy1] = MD.grelha, gyc = (gy0 + gy1) / 2, gh = gy1 - gy0;
    const g2 = planoTela(2 * gz - 0.008, gh - 0.006, 0.012);
    g2.applyMatrix4(quadroEm(xPch, 1, 0, gyc).multiply(T(0, 0, -MD.fundos.grelha + 0.006)));
    telas.push(g2);
    for (let k = 0; k < 3; k++) {
      const y = gy0 + (k + 0.5) * gh / 3;
      for (const lado of [-1, 1]) {
        // a lâmina acompanha o para-choque abaulado em dois trechos
        const A = new THREE.Vector3(xPch(y, 0) - 0.012, y, 0), B = new THREE.Vector3(xPch(y, gz) - 0.012, y, lado * (gz - 0.002));
        const d = B.clone().sub(A), bx = new THREE.BoxGeometry(d.length(), 0.016, 0.022);
        bx.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(-d.z, d.x)).setPosition(A.clone().add(B).multiplyScalar(0.5)));
        brancas.push({ geo: bx, cor: BRANCO });
      }
    }
    for (const z of [-0.365, -0.190, 0, 0.190, 0.365]) brancas.push({ geo: new THREE.BoxGeometry(0.016, gh + 0.004, 0.018), matriz: quadroEm(xPch, 1, z, gyc).multiply(T(0, 0, -0.016)), cor: BRANCO });
    // telas dos cantos de baixo
    const [tz0, tz1, ty0, ty1] = MD.telaCanto;
    for (const lado of [-1, 1]) {
      const gt = planoTela(tz1 - tz0 - 0.006, ty1 - ty0 - 0.006, 0.010);
      gt.applyMatrix4(quadroEm(xPch, 1, lado * (tz0 + tz1) / 2, (ty0 + ty1) / 2).multiply(T(0, 0, -MD.fundos.tela + 0.006)));
      telasPrata.push(gt);
      brancas.push({ geo: moldura(tz1 - tz0 - 0.002, ty1 - ty0 - 0.002, 0.006, 0.010, 0.005), matriz: quadroEm(xPch, 1, lado * (tz0 + tz1) / 2, (ty0 + ty1) / 2).multiply(T(0, 0, -0.003)), cor: BRANCO });
    }
    // vãos de cima, como na foto de frente: um buraco escuro junto da boca, o farol auxiliar pequeno
    // numa chapa clara furada e o pisca âmbar, que vai até o canto e dobra para a lateral
    const [lz0, lz1, ly0, ly1] = MD.bocaLado, lyc = (ly0 + ly1) / 2, lh = ly1 - ly0;
    const zPisca = 0.619, zChapa = 0.474, zAux = 0.515;
    // contorno do canto na planta (da malha): do começo do pisca até 4 cm depois da dobra
    const cont = [], P = MD.cantoPch;
    for (let i = 0; i < P.length - 1; i++) {
      const [xa, za] = P[i], [xb, zb] = P[i + 1];
      if (za < zPisca && zb >= zPisca) { const f = (zPisca - za) / (zb - za); cont.push([xa + (xb - xa) * f, zPisca]); }
      if (zb >= zPisca && cont.length) {
        const xFim = cont[0][0] - 0.072;
        if (xb < xFim) { const f = (xa - xFim) / (xa - xb); cont.push([xFim, za + (zb - za) * f]); break; }
        cont.push([xb, zb]);
      }
    }
    const desloca = (d) => cont.map(([x, z], i) => {
      const a = cont[Math.max(0, i - 1)], b = cont[Math.min(cont.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], n = Math.hypot(tx, tz);
      return [x + tz / n * d, z - tx / n * d];
    });
    for (const lado of [-1, 1]) {
      const wa = zPisca - lz0 - 0.004, zc = lz0 + wa / 2, Q = quadroEm(xPch, 1, lado * zc, lyc);
      escuras.push({ geo: cuba(wa, lh - 0.002, MD.fundos.lado - 0.004, 0.94), matriz: Q, cor: 0x0e0f11 });
      brancas.push({ geo: new THREE.PlaneGeometry(zPisca - zChapa - 0.004, lh - 0.008), matriz: Q.clone().multiply(T(-lado * ((zChapa + zPisca) / 2 - zc), 0, -0.014)), cor: 0xb9bab6 });
      const C = Q.clone().multiply(T(-lado * (zAux - zc), 0, 0));
      refletores.push({ geo: refletorRedondo(0.024, 0.014), matriz: C.clone().multiply(T(0, 0, -0.009)), cor: 0xffffff });
      escuras.push({ geo: new THREE.TorusGeometry(0.027, 0.0055, 6, 22), matriz: C.clone().multiply(T(0, 0, -0.006)), cor: 0x08090a });
      const gl = lenteRedonda(0.024, 0.003);
      gl.applyMatrix4(C.clone().multiply(T(0, 0, -0.008)));
      lentesAux.push(gl);
      // pisca: fundo prateado no vão e a lente por fora
      pratas.push({ geo: new THREE.PlaneGeometry(lz1 - zPisca, lh - 0.006), matriz: quadroEm(xPch, 1, lado * (zPisca + lz1) / 2, lyc).multiply(T(0, 0, -0.012)), cor: 0xc8cacd });
      ambares.push(prismaContorno(desloca(0.0035), desloca(-0.004), ly0 + 0.003, ly1 - 0.003, lado < 0, true));
    }
    const m = new THREE.Mesh(juntarComUV(lentesAux), vidroDeLente(envMap, canelV, new THREE.Vector2(0.75, 1)));
    m.material.color.set(0x70747a); m.material.envMapIntensity = 1.1;
    m.renderOrder = 4;
    grupo.add(m);
  }
  grupo.add(new THREE.Mesh(juntar(ambares.map((geo) => ({ geo, cor: 0xffffff })), false), new THREE.MeshPhysicalMaterial({ color: 0xe77a0c, metalness: 0, roughness: 0.14,
    clearcoat: 1, clearcoatRoughness: 0.05, envMap, envMapIntensity: 1.0, emissive: 0xe77a0c, emissiveIntensity: 0.10 })));

  // ---------- lanternas: bloco alto que dobra o canto; em cima o pisca, embaixo freio e posição ----------
  const luzFreio = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06,
    emissive: 0xff1a10, emissiveIntensity: 0.12, envMap, envMapIntensity: 0.9 });
  {
    const [lz0, lz1, ly0, ly1] = MD.lanterna, lyc = (ly0 + ly1) / 2;
    const larg = lz1 - 0.012, lente = [];
    const c = cantoNaPlanta((z) => xPainel(lyc, z), -1, lz0, larg, 0.022, 0.062, MD.saltoLanterna + 0.006, 0.010);
    const ym = ly0 + (ly1 - ly0) * 0.56;
    for (const lado of [-1, 1]) {
      lente.push({ geo: prismaContorno(c.fora, c.dentro, ly0, ym - 0.002, lado > 0), cor: 0x7a0a0b });
      lente.push({ geo: prismaContorno(c.fora, c.dentro, ym + 0.002, ly1, lado > 0), cor: 0x8f2409 });
      // friso escuro entre as duas luzes e a borda de borracha em volta, por baixo da lente
      escuras.push({ geo: prismaContorno(c.fora.map(([x, z]) => [x + 0.002, z - 0.0005]), c.dentro, ym - 0.003, ym + 0.003, lado > 0), cor: 0x1a0606 });
    }
    grupo.add(new THREE.Mesh(juntar(lente), luzFreio));
  }

  // ---------- placa traseira no rebaixo, com a moldura preta ----------
  {
    const [pz, py0, py1] = MD.placaT, Q = quadroEm(xPainel, -1, 0, (py0 + py1) / 2);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.460, 0.100), new THREE.MeshStandardMaterial({ map: texPlaca(), roughness: 0.5, metalness: 0, envMap, envMapIntensity: 0.3 }));
    pl.applyMatrix4(Q.clone().multiply(T(0, 0.004, -MD.fundos.placa + 0.004)));
    grupo.add(pl);
    foscas.push({ geo: new THREE.PlaneGeometry(2 * pz - 0.004, py1 - py0 - 0.004), matriz: Q.clone().multiply(T(0, 0, -MD.fundos.placa + 0.002)), cor: 0x101113 });
    // luzes da placa: duas caixinhas pretas no alto do rebaixo
    for (const x of [-0.10, 0.10]) escuras.push({ geo: new THREE.BoxGeometry(0.05, 0.012, 0.012), matriz: Q.clone().multiply(T(x, (py1 - py0) / 2 - 0.008, -0.004)), cor: 0x0c0d0e });
  }

  // ---------- saída de ar na face de trás dos para-lamas dianteiros ----------
  {
    const [sy0, sy1] = MD.saidaPlf.y;
    for (const lado of [-1, 1]) {
      const g = new THREE.PlaneGeometry(MD.largPlf - MD.largPorta - 0.030, sy1 - sy0);
      g.rotateY(-Math.PI / 2);
      foscas.push({ geo: g, matriz: T(MD.saidaPlf.x - 0.0015, (sy0 + sy1) / 2, lado * (MD.largPorta + MD.largPlf) / 2), cor: 0x0a0a0b });
    }
  }

  const tela = texTela();
  grupo.add(new THREE.Mesh(juntarComUV(telas), new THREE.MeshStandardMaterial({ color: 0x1c1d20, alphaMap: tela, alphaTest: 0.5, metalness: 0.5, roughness: 0.55, side: THREE.DoubleSide })));
  grupo.add(new THREE.Mesh(juntarComUV(telasPrata), new THREE.MeshStandardMaterial({ color: 0xa4a7ab, alphaMap: tela, alphaTest: 0.5, metalness: 0.8, roughness: 0.4, envMap, envMapIntensity: 0.8, side: THREE.DoubleSide })));
  grupo.add(new THREE.Mesh(juntar(escuras), matEscuro));
  grupo.add(new THREE.Mesh(juntar(foscas), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.92, envMap, envMapIntensity: 0.15 })));
  grupo.add(new THREE.Mesh(juntar(cromadas), matCromo));
  // apagado, o farol é escuro: o refletor espelha pouco e o vidro canelado fica por cima
  grupo.add(new THREE.Mesh(juntar(refletores), new THREE.MeshStandardMaterial({ color: 0x45484c, metalness: 1, roughness: 0.24, envMap, envMapIntensity: 0.6, side: THREE.DoubleSide })));
  grupo.add(new THREE.Mesh(juntar(pratas), matPrata));
  grupo.add(new THREE.Mesh(juntar(brancas), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.42, envMap, envMapIntensity: 0.5 })));
  grupo.add(new THREE.Mesh(juntar(vermelhas), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.4, envMap, envMapIntensity: 0.5 })));
  return { grupo, luzFreio };
}
