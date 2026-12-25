// Suécia no inverno (Vargåsen, Värmland): a luz baixa de fevereiro entre as árvores, os materiais da neve, a mata
// carregada, os torrões que a máquina joga na beira e a arena do salto Colin's Crest.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { texturasSuecia, texRiscos, texMetros, texFumaca, texFaixas, FAIXAS } from './texturas_lugares.js';
import { Malha, naBeira, sorteio, alturaDoChao, placasDeMetros, faixasDePano } from './beira.js';

const SOL = [-0.1656, 0.3007, 0.9392];           // meio-dia de fevereiro a 60° N: rumo 190°, 17,5° acima do horizonte

// ---------- luz e materiais ----------

// O chão recebe em `tapa` quanto a mata tapa o sol ali (ver sombraEm em js/estagio.js); a beira da sombra é riscada no
// rumo do sol, como a das árvores de verdade. `luz`: 1 onde bate sol.
const CHAO_VERTICE = `attribute float tapa; uniform vec2 rumoSol; varying float vTapa; varying vec2 vUvSol;`;
const CHAO_PONTO = `uniform sampler2D mapaRisco; uniform float ganhoSol; varying float vTapa; varying vec2 vUvSol;
  float solNoChao() { return smoothstep( 0.42, 0.58, 1.0 - vTapa + ( texture2D( mapaRisco, vUvSol ).r - 0.5 ) * 0.84 ); }`;
const CHAO_CONTA = `vTapa = tapa; vUvSol = vec2( dot( position.xz, vec2( -rumoSol.y, rumoSol.x ) ) / 26.0, dot( position.xz, rumoSol ) / 118.0 );`;
export const depois = (txt, chave, mais) => txt.replace(`#include <${chave}>`, `#include <${chave}>\n${mais}`);

function materiaisDeInverno(im, base) {
  const U = { mapaRisco: { value: texRiscos() }, rumoSol: { value: new THREE.Vector2(SOL[0], SOL[2]).normalize() }, mapaMacro: { value: im.tex.macro }, ...im.uSol };
  const T = im.tex;
  // chão: neve lisa e neve revirada (a mistura), a foto só de longe; na sombra o grão da neve perde o contraste
  const terreno = new THREE.MeshLambertMaterial({ map: T.grama, vertexColors: true });
  terreno.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, im.uFoto, { mapaTerra: im.uTerra });
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${CHAO_VERTICE}\nattribute float mistura; attribute float foto; attribute vec2 uvBanco; uniform vec4 areaFoto; varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec2 vUvBanco;`),
      'begin_vertex', `${CHAO_CONTA} vMistura = mistura; vFoto = foto; vUvBanco = uvBanco; vUvFoto = vec2( ( position.x - areaFoto.x ) / areaFoto.z, 1.0 - ( position.z - areaFoto.y ) / areaFoto.w );`);
    sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', `${CHAO_PONTO}\nuniform sampler2D mapaTerra; uniform sampler2D mapaMacro; uniform sampler2D mapaFoto; uniform float ganhoFoto; varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec2 vUvBanco;`)
      .replace('#include <map_fragment>', `float luz = solNoChao(), dl = length( vViewPosition ), mt = clamp( vMistura, 0.0, 1.0 );
        vec3 mac = texture2D( mapaMacro, vMapUv * 0.037 ).rgb;
        vec3 lisa = mix( texture2D( map, vMapUv ).rgb, texture2D( map, mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.21 + 0.31 ).rgb, 0.35 + 0.4 * smoothstep( 6.0, 40.0, dl ) );
        vec3 neve = mix( lisa, texture2D( mapaTerra, vUvBanco ).rgb, mt );
        neve = mix( vec3( 0.80, 0.84, 0.905 ), neve, mix( 0.62 + 0.2 * mt, 1.0, luz ) * ( 1.0 - 0.55 * smoothstep( 40.0, 160.0, dl ) ) ) * mix( 0.94, 1.05, mac.r );
        if ( vFoto > 0.0 ) {        // a foto do satélite: a mata, de um verde de sol alto, vira a mata azulada de fevereiro
          vec3 daFoto = texture2D( mapaFoto, vUvFoto ).rgb * ganhoFoto; float claro = dot( daFoto, vec3( 0.333 ) );
          neve = mix( neve, mix( claro * vec3( 0.7, 0.88, 1.05 ), daFoto, smoothstep( 0.12, 0.6, claro ) ), vFoto );
        }
        diffuseColor.rgb *= neve;`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol;');
  };
  terreno.customProgramCacheKey = () => 'inverno-terreno';
  // pista: a neve batida e as trilhas de gelo; uma segunda leitura, esticada, desfaz a repetição; o gelo espelha o céu
  // baixo na frente do carro e, contra o sol, brilha
  const pista = new THREE.MeshLambertMaterial({ map: T.cascalho, normalMap: T.cascalho.normal, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true });
  pista.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { corCeu: { value: new THREE.Color(SUECIA.tema.horizonte) } });
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${CHAO_VERTICE}\nattribute float gasto; varying float vGasto;`), 'begin_vertex', `${CHAO_CONTA} vGasto = gasto;`);
    sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', `${CHAO_PONTO}\nuniform sampler2D mapaMacro; uniform vec3 corCeu; varying float vGasto;`)
      .replace('#include <map_fragment>', `float luz = solNoChao();
        vec3 mac = texture2D( mapaMacro, vec2( vMapUv.x * 0.09, vMapUv.y * 0.31 ) ).rgb;
        vec3 neve = mix( texture2D( map, vMapUv ).rgb, texture2D( map, vec2( vMapUv.x + 0.012, vMapUv.y * 0.43 + 0.37 ) ).rgb, 0.75 * smoothstep( 0.38, 0.62, mac.g ) );
        float escuro = 1.0 - dot( neve, vec3( 0.333 ) );
        // onde passou menos carro a neve ainda cobre o gelo e o cascalho
        float coberta = ( 1.0 - clamp( vGasto + ( mac.b - 0.5 ) * 0.7, 0.0, 1.0 ) ) * smoothstep( 0.2, 0.62, escuro );
        neve = mix( neve, vec3( 0.70, 0.74, 0.80 ), 0.88 * coberta );
        float gelo = smoothstep( 0.24, 0.5, escuro ) * ( 1.0 - coberta ) * ( 1.0 - smoothstep( 0.62, 0.8, escuro ) );
        diffuseColor.rgb *= mix( vec3( 0.80, 0.84, 0.90 ), neve, mix( 0.86, 1.0, luz ) );`), 'lights_fragment_end', `reflectedLight.directDiffuse *= luz * ganhoSol;
        vec3 olho = normalize( vViewPosition ); float raso = 1.0 - max( dot( normal, olho ), 0.0 ), fr = raso * raso; fr *= fr;
        totalEmissiveRadiance += corCeu * fr * ( 0.1 + 0.4 * gelo );
        #if NUM_DIR_LIGHTS > 0
          float br = max( dot( normal, normalize( olho + directionalLights[ 0 ].direction ) ), 0.0 );
          totalEmissiveRadiance += directionalLights[ 0 ].color * ganhoSol * luz * ( pow( br, 90.0 ) * ( 0.1 + 0.55 * gelo ) + pow( br, 14.0 ) * 0.035 );
        #endif`);
  };
  pista.customProgramCacheKey = () => 'inverno-pista';
  // árvore: o sol só pega acima da sombra das vizinhas (`sombra`, em m do chão); embaixo, a penumbra azul da mata
  const comAltura = (sh, perfil) => {
    Object.assign(sh.uniforms, im.uSol);
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', 'attribute float sombra; varying vec2 vAltura;'), 'begin_vertex', `${perfil}
      #ifdef USE_INSTANCING
        vAltura = vec2( position.y * length( instanceMatrix[ 1 ].xyz ), sombra );
      #endif`);
    sh.fragmentShader = depois(sh.fragmentShader, 'common', 'uniform float ganhoSol; varying vec2 vAltura;');
  };
  const arvore = new THREE.MeshLambertMaterial({ map: T.arvores, alphaTest: 0.42 });
  arvore.onBeforeCompile = (sh) => {
    base.arvore.onBeforeCompile(sh);
    sh.vertexShader = sh.vertexShader.replace('smoothstep( 0.12, 0.45', 'smoothstep( 0.3, 0.5');      // de perfil, a neve dos galhos virava uma listra branca no meio da copa
    comAltura(sh, '');
    sh.fragmentShader = depois(sh.fragmentShader, 'lights_fragment_end', `float luz = smoothstep( vAltura.y - 1.4, vAltura.y + 1.4, vAltura.x + 1.3 * sin( vMapUv.x * 150.0 + vMapUv.y * 23.0 ) );
      reflectedLight.directDiffuse *= luz * ganhoSol; reflectedLight.indirectDiffuse *= mix( 0.62, 1.0, max( luz, smoothstep( 0.0, 9.0, vAltura.x ) ) );`);
  };
  arvore.customProgramCacheKey = () => 'inverno-arvore';
  const pedra = new THREE.MeshLambertMaterial({ map: T.rocha, vertexColors: true });
  pedra.onBeforeCompile = (sh) => { comAltura(sh, ''); sh.fragmentShader = depois(sh.fragmentShader, 'lights_fragment_end', 'reflectedLight.directDiffuse *= smoothstep( 2.6, 1.6, vAltura.y ) * ganhoSol;'); };
  pedra.customProgramCacheKey = () => 'inverno-pedra';
  arvore.userData.sombra = 7; pedra.userData.sombra = 5;     // onde está a altura da sombra em cada item da lista
  const sombraPe = base.sombraPe.clone(); sombraPe.color.set(0x24324a); sombraPe.opacity = 0.34;       // a cova de neve em volta do tronco
  return { ...base, terreno, cascalho: pista, arvore, pedra, sombraPe };
}

// Peça que fica inteira na sombra da mata: só a luz do céu e da neve
function naSombra(m) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = depois(sh.fragmentShader, 'lights_fragment_end', 'reflectedLight.directDiffuse *= 0.0;'); };
  m.customProgramCacheKey = () => 'inverno-sombra'; m.userData.ganhoSol = true;
  return m;
}

// O sol da cena escurece quando o carro entra na sombra (_luzNoCarro em js/imagem.js); as peças do cenário desfazem isso
export function luzDasPecas(im, grupo) {
  const comuns = Object.values(im.matComum), daqui = new Set(Object.values(im.mat).filter((m) => !comuns.includes(m)));
  grupo.traverse((o) => {
    for (const m of o.material ? [o.material].flat() : []) {
      if (!m.isMeshLambertMaterial || m.userData.ganhoSol || daqui.has(m)) continue;
      const antes = m.onBeforeCompile, chave = m.customProgramCacheKey();
      m.onBeforeCompile = function (sh, r) { antes.call(this, sh, r); sh.uniforms.ganhoSol = im.uSol.ganhoSol; sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', 'uniform float ganhoSol;'), 'lights_fragment_end', 'reflectedLight.directDiffuse *= ganhoSol;'); };
      m.customProgramCacheKey = () => `${chave}|ganhoSol`; m.userData.ganhoSol = true; m.needsUpdate = true;
    }
  });
}

// ---------- plantas e torrões ----------

// Torrão de neve: bola torta de 20 faces, achatada embaixo, branca em cima e azul na barriga
function geoTorrao() {
  const g = new THREE.IcosahedronGeometry(1, 0), P = g.attributes.position, uv = g.attributes.uv, cor = [], nor = [];
  for (let k = 0; k < P.count; k++) {
    const x = P.getX(k), y = P.getY(k), z = P.getZ(k), e = 1 + 0.42 * ruido2(x * 2.1 + 5, z * 2.1 + y * 1.6, 131), Y = Math.max(-0.35, y * e * 0.8);
    P.setXYZ(k, x * e, Y, z * e); uv.setXY(k, x * 0.03 + 0.17, z * 0.03 + 0.62); const l = Math.hypot(x, y + 0.3, z); nor.push(x / l, (y + 0.3) / l, z / l);
    const v = 0.62 + 0.42 * smoothstep(-0.3, 0.6, Y); cor.push(v * 0.95, v * 0.98, v * 1.04);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

const CRISTA = 12812;                             // o alto do Colin's Crest, em m do traçado de ida
// A clareira das tendas, à direita de quem vai para o sudoeste, e a beira aberta onde o público fica
function naArena(est, i, d, fora) {
  const s = noTracado(est, i) - CRISTA, dir = d > 0 !== !!est.invertido;
  return (dir && s > -136 && s < -44 && fora > 12 && fora < 34) || (s > -90 && s < 120 && fora < 5.5);
}
const noTracado = (est, s) => (est.invertido ? est.n - 1 - s : s);      // m do traçado de ida <-> estação deste sentido

function plantas(im, est) {
  const r = sorteio(est.semente * 31 + 17), esp = [[], [], [], [], [], []], torroes = [], giro = () => r() * Math.PI;
  naBeira(im, est, r, 2, (i, lado, beira, b, poe) => {
    const h = (lado > 0 ? est.bancoD : est.bancoE)[i], [conif] = est.cobre(i, lado * (b + 5)), som = (d) => est.sombraEm(i, lado * d), monte = smoothstep(-0.35, 0.35, ruido2(i / 19, lado * 5, 132));
    // torrões na frente e em cima do banco, poucos na pista
    for (let k = 0; k < 3; k++) if (r() < 0.3 + 0.6 * monte) { const d = beira + 0.05 + r() * (0.7 + 1.5 * h); poe(torroes, d, 0, 0.05 + r() * r() * (0.12 + 0.36 * h), r(), som(d)); }
    if (r() < 0.12) { const d = beira - 0.15 - r() * r() * 1.1; poe(torroes, d, -0.3, 0.02 + r() * 0.03, r(), som(d)); }
    // espruces novos, vergados de neve, e moita na beira da mata
    const d1 = b + 1.6 + r() * 6; if (r() < 0.04 + 0.1 * conif) { const q = 1.7 + r() * r() * 3.4; poe(esp[4], d1, 1, q, giro(), r(), q * 0.34, som(d1)); }
    const d2 = b + 1 + r() * 7; if (r() < 0.12 + 0.14 * (1 - conif)) { const q = 0.6 + r() * r() * 1.3; poe(esp[5], d2, 0.8, q * 4, giro(), r(), 0, som(d2)); }
  });
  const crista = noTracado(est, CRISTA);
  im._plantar(est, r, esp, (h, x, z, fora, y, i, d) => {
    if (i !== undefined && naArena(est, i, d, fora)) return null;
    if (h < 4.6) { const e = r() < 0.72 ? 4 : r() < 0.6 ? 1 : 5; return e === 5 ? [5, 3.4 + h * 0.5, 0] : [e, h * 1.05, h * 0.3]; }
    // talhões: o espruce fecha a mata; o pinheiro alto no seco (e em volta do salto); a bétula onde o satélite viu pouca copa verde
    const [conif] = i === undefined ? [0.6] : est.cobre(i, d), t = ruido2(x / 240, z / 240, 133) + 0.35 * ruido2(x / 50, z / 50, 134), q = r(), salto = i === undefined ? 0 : 1 - smoothstep(180, 420, Math.abs(i - crista));
    if (q < 0.05 + 0.5 * (1 - conif) * smoothstep(-0.3, 0.35, ruido2(x / 70, z / 70, 135))) return [3, h * 0.96, 0.9];
    if (r() < smoothstep(0, 0.4, t + 0.8 * salto) * 0.82 && h > 7) return [2, h * 1.06, 1.1];
    return [r() < (h > 15 ? 0.45 : 0.7) ? 0 : 1, h * 1.04, Math.min(2.6, 0.5 + h * 0.12)];
  });
  const malhas = im._malhasPlantas(esp, [], [], { colunas: 6, baixas: [5], larg: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], recorte: [[0.84, 0.17], [0.66, 0.15], [0.5, 1], [0.9, 0.72], [0.94, 0.24], [0.9, 0.8, 0.27]] });
  const o = new THREE.Object3D(), cor = new THREE.Color();
  malhas.push(...im._instancias(geoTorrao(), im.mat.pedra, torroes, 120, (m, [x, y, z, t, q], k) => {
    o.position.set(x, y + t * 0.12, z); o.rotation.set((q - 0.5) * 0.7, q * 40, (((q * 3.7) % 1) - 0.5) * 0.7); o.scale.set(t * (0.85 + ((q * 5.3) % 1) * 0.6), t * (0.8 + 0.4 * ((q * 7.1) % 1)), t); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
    const v = 0.92 + 0.12 * ((q * 11.3) % 1); m.setColorAt(k, cor.setRGB(v, v, v));
  }, 0, 200));
  return malhas;
}

// ---------- a arena do salto e as casas ----------

// Fumaça: rolos que sobem no vento, crescem e somem, sempre de frente para a câmera; `focos` [x, y, z, tamanho]
function fumaca(im, focos) {
  const N = 12, pos = [], canto = [], fase = [], idx = [];
  focos.forEach(([x, y, z, t], f) => { for (let k = 0; k < N; k++) {
    const b = pos.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x, y, z); canto.push(u, v); fase.push((k + ((f * 0.37) % 1)) / N, f * 1.7 + k * 2.4, t); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  } });
  const g = new THREE.BufferGeometry();
  for (const [n, a, t] of [['position', pos, 3], ['canto', canto, 2], ['fase', fase, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, t));
  g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 14;
  const tempo = { value: 0 }; im.animado.push((dt) => { tempo.value += dt; });
  const m = new THREE.Mesh(g, im.texSuecia.matFumaca ||= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { mapa: { value: texFumaca() }, tempo },
    vertexShader: `attribute vec2 canto; attribute vec3 fase; uniform float tempo; varying vec3 vC;
      void main() {
        float t = fract( fase.x + tempo / 8.0 ), e = fase.z, a = fase.y + t * 0.9;
        vec3 c = position + e * ( vec3( 1.0, 0.0, -0.35 ) * t * t * 7.0 + vec3( sin( fase.y + t * 5.0 ), 0.0, cos( fase.y * 1.7 + t * 4.0 ) ) * 0.6 * t + vec3( 0.0, 9.5 * t * ( 1.15 - 0.35 * t ), 0.0 ) );
        vec2 q = canto * 2.0 - 1.0; vec4 mv = viewMatrix * vec4( c, 1.0 );
        mv.xy += e * ( 0.35 + 3.1 * t ) * vec2( q.x * cos( a ) - q.y * sin( a ), q.x * sin( a ) + q.y * cos( a ) );
        gl_Position = projectionMatrix * mv; vC = vec3( canto, smoothstep( 0.0, 0.1, t ) * ( 1.0 - t ) * ( 1.0 - 0.6 * t ) );
      }`,
    fragmentShader: `uniform sampler2D mapa; varying vec3 vC;
      void main() { vec4 c = texture2D( mapa, vC.xy ); gl_FragColor = vec4( c.rgb * 0.6, c.a * vC.z );
        #include <colorspace_fragment>
      }`,
  }));
  im.texSuecia.matFumaca.uniforms.tempo = tempo; m.renderOrder = 5; m.layers.set(1); m.userData.alcance = 700;
  return m;
}

// Tenda branca de feira, 4 x 4 m, com o telhado em ponta e a frente (z > 0) aberta
function tenda(M, [x, y, z], giro, pano) {
  const c = Math.cos(giro), s = Math.sin(giro), P = (a, h, b) => [x + a * c + b * s, y + h, z - a * s + b * c], A = 2, R = [[2.12, 2.15], [1.05, 2.75], [0.32, 3.7], [0, 4.5]];
  const roda = (q, a, b) => (q === 0 ? [a, b] : q === 1 ? [b, -a] : q === 2 ? [-a, -b] : [-b, a]);
  for (let q = 0; q < 4; q++) {
    const p = (a, h, b) => { const [u, v] = roda(q, a, b); return P(u, h, v); };
    if (q) { M.quad(p(-A, -0.4, A), p(A, -0.4, A), p(A, 2.2, A), p(-A, 2.2, A), pano.map((v) => v * 0.94)); M.quad(p(A, -0.4, A - 0.02), p(-A, -0.4, A - 0.02), p(-A, 2.2, A - 0.02), p(A, 2.2, A - 0.02), pano.map((v) => v * 0.55)); }
    else for (const l of [-1, 1]) M.quad(p(l * A - 0.05, -0.4, A), p(l * A + 0.05, -0.4, A), p(l * A + 0.05, 2.2, A), p(l * A - 0.05, 2.2, A), [0.7, 0.71, 0.73]);
    M.quad(p(-A - 0.12, 1.85, 2.13), p(A + 0.12, 1.85, 2.13), p(A + 0.12, 2.16, 2.12), p(-A - 0.12, 2.16, 2.12), pano);
    for (let k = 0; k < 3; k++) { const [r0, h0] = R[k], [r1, h1] = R[k + 1]; M.quad(p(-r0, h0, r0), p(r0, h0, r0), p(r1, h1, r1), p(-r1, h1, r1), q % 2 ? pano.map((v) => v * 0.93) : pano); }
  }
}

function pecas(im, est) {
  const T = (im.texSuecia ||= { metros: new THREE.MeshLambertMaterial({ map: texMetros(), vertexColors: true, side: THREE.DoubleSide }), faixas: new THREE.MeshLambertMaterial({ map: texFaixas(FAIXAS.suecia), vertexColors: true }),
    fogo: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), sombra: naSombra(new THREE.MeshLambertMaterial({ vertexColors: true })), tinta: new THREE.MeshLambertMaterial({ color: 0xb8281f, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) });
  const jp = noTracado(est, CRISTA), dir = est.invertido ? -1 : 1, meia = (s) => { const i = Math.floor(clamp(s, 0, est.n - 1)); return est.larg[i] / 2 + est.acost[i]; }, d0 = meia(jp) + 1.35, malhas = [];
  // o arco antes da crista, os panos com o público atrás e as plaquinhas da medida do salto, de 5 em 5 m, com a risca vermelha na neve
  malhas.push(im._portico(est, jp - 26, 0x123a72, "COLIN'S CREST"));
  const panos = []; for (const l of [1, -1]) panos.push([jp - 22, jp - 2, l, d0, l > 0 ? [0, 2] : [2, 1]], [jp + 5, jp + 57, l, d0 + 0.5, l > 0 ? [1, 0, 3] : [0, 3, 2]]);
  const risca = new Malha();
  for (const l of [1, -1]) for (let k = 1; k <= 10; k++) for (let j = 0; j < 5; j++) {
    const s = jp + 5 * k, p = (ds, q) => { const d = l * (meia(s) - 0.35 + 0.42 * q), P = est.pontoCentral(s + ds, d), y = im._alturaEm(est, s + ds, d); return [P.x, y + 0.03, P.z]; }, a = p(-0.09, j), b = p(0.09, j), c = p(0.09, j + 1), e = p(-0.09, j + 1);
    if (l > 0) risca.quad(a, b, c, e, [1, 1, 1]); else risca.quad(b, a, e, c, [1, 1, 1]);
  }
  // tendas brancas e fogueiras na clareira, à direita
  const lona = new Malha(), lonaSol = new Malha(), panosTenda = [[0.78, 0.8, 0.83], [0.76, 0.77, 0.79], [0.07, 0.17, 0.36], [0.8, 0.79, 0.76], [0.52, 0.05, 0.05], [0.78, 0.8, 0.83]], lenha = new Malha(), fogo = new Malha(), focos = [], noChao = (s, d) => { const P = est.pontoCentral(noTracado(est, CRISTA + s), dir * d), y = alturaDoChao(est, P.x, P.z, { i: P.i ?? Math.floor(noTracado(est, CRISTA + s)) }); return y === null ? null : [P.x, y, P.z]; };
  for (let k = 0; k < 12; k++) {
    const fila = k % 2, s = -128 + 15 * (k >> 1) + 5 * fila, d = 18 + 9 * fila, p = noChao(s, d), q = est.pontoCentral(noTracado(est, CRISTA + s), 0); if (p) { const sol = est.sombraEm(noTracado(est, CRISTA + s), dir * d) < 2; tenda(sol ? lonaSol : lona, p, Math.atan2(q.x - p[0], q.z - p[2]), panosTenda[(k * 5 + 1) % 6].map((v) => (sol ? 0.72 * v : v))); }
  }
  for (const [s, d, lado] of [[-70, 11, 1], [22, 11.5, -1], [58, 10.5, 1], [-40, 12, -1]]) {
    const P = est.pontoCentral(noTracado(est, CRISTA + s), dir * lado * d), y = alturaDoChao(est, P.x, P.z, { i: Math.floor(noTracado(est, CRISTA + s)) }); if (y === null) continue;
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI, c = Math.cos(a) * 0.5, e = Math.sin(a) * 0.5, n = [-e * 0.16, c * 0.16]; lenha.quad([P.x - c - n[0], y, P.z - e - n[1]], [P.x + c - n[0], y + 0.2, P.z + e - n[1]], [P.x + c + n[0], y + 0.24, P.z + e + n[1]], [P.x - c + n[0], y + 0.04, P.z - e + n[1]], [0.13, 0.09, 0.07]); lenha.quad([P.x + c - n[0], y, P.z + e - n[1]], [P.x - c - n[0], y, P.z - e - n[1]], [P.x - c - n[0], y + 0.16, P.z - e - n[1]], [P.x + c - n[0], y + 0.2, P.z + e - n[1]], [0.16, 0.11, 0.08]); }
    for (let k = 0; k < 7; k++) { const a = k * 2.4, l = 0.16 + 0.05 * (k % 3), h = 0.45 + 0.22 * ((k * 5) % 4) / 3, x = P.x + 0.2 * Math.cos(a), z = P.z + 0.2 * Math.sin(a), c = Math.cos(a * 1.7) * l, e = Math.sin(a * 1.7) * l; fogo.quad([x - c, y + 0.05, z - e], [x + c, y + 0.05, z + e], [x + c * 0.1, y + h, z + e * 0.1], [x - c * 0.1, y + h, z - e * 0.1], k % 2 ? [1, 0.42, 0.06] : [1, 0.7, 0.2]); }
    focos.push([P.x, y + 0.6, P.z, 1]);
  }
  for (const [M, mat, alcance] of [[placasDeMetros(im, est, jp, d0 - 0.35, [1, -1]), T.metros, 420], [faixasDePano(im, est, panos, FAIXAS.suecia.length), T.faixas, 420], [risca, T.tinta, 220], [lona, T.sombra, 900], [lonaSol, im.matBeira.liso, 900], [lenha, im.matBeira.liso, 220], [fogo, T.fogo, 420]]) {
    if (!M.pos.length) continue;
    const g = M.geo(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.userData.alcance = alcance; malhas.push(m);
  }
  malhas.push(fumaca(im, focos));
  // fumaça nas chaminés das casas perto da estrada, em grupos vizinhos
  const casas = new Map();
  for (const [x, y, z] of im.chamines) { const L = est._localizar(x, z, { i: 0 }); if (Math.abs(L.d) > 170) continue; const k = Math.floor(L.i / 700); if (!casas.has(k)) casas.set(k, []); if (casas.get(k).length < 7) casas.get(k).push([x, y, z, 0.5]); }
  for (const L of casas.values()) malhas.push(fumaca(im, L));
  return malhas;
}

// ---------- o lugar ----------

export const SUECIA = {
  tema: { horizonte: 0xdde4ea, zenite: 0x7ba3d2, neblina: [60, 420], real: [70, 4200], ceu: 0xe4edfb, chao: 0xccd5e2, hemi: 1.85, sol: 0xffe4bd,
    solI: 4.4, dirSol: SOL, brilho: 0xfff0d6, foto: 1.25, longe: 0xb9c4d0, poeira: 0xf0f5fc, poeiraOp: 0.55, montanhas: false, seco: [1, 1, 1], bruma: 0xd0d8e0, sombraCarro: 0.72,
    estacas: { passo: 50, corpo: 0xd4541e, topo: 0xf2f2f0, grossa: 0.035, alta: 1.7, fora: 1.15 }, nuvens: { cor: 0xf3f5f8, op: 0.42, quantas: 9 } },
  texturas: texturasSuecia,
  materiais: materiaisDeInverno,
  luz: luzDasPecas,
  // a máquina revirou a neve no banco; atrás dele a neve lisa, mais escura e azul debaixo da mata fechada
  chao(est, i, d, x, y, z, n1, n2, q) {
    const lado = Math.sign(d), e = Math.abs(d) - est.larg[i] / 2, ee = e - est.acost[i], h = (lado > 0 ? est.bancoD : est.bancoE)[i], [conif] = est.cobre(i, d);
    q.m = 1 - smoothstep(1.1 + 1.4 * h, 2 + 2.6 * h + 0.7 * n1, ee + 0.35 * n2);
    const mata = conif * smoothstep(2.5, 13, ee), v = 1 - 0.34 * mata * (0.8 + 0.4 * n1);
    q.r = v * (1 - 0.05 * mata); q.g = v; q.b = v * (1 + 0.03 * mata); q.sem = 1 - smoothstep(26, 80, e);
  },
  longe(est, x, z, alt, incl, n1, n2, q) { q.m = 0; q.r = q.g = q.b = 1; q.foto = 0.96; },
  // quanto as trilhas já gastaram a neve, em trechos; na curva os carros cortam por dentro
  pista(est, s, u, q) {
    const S = noTracado(est, s), i = Math.min(est.n - 1, Math.floor(s));
    q.r = q.g = q.b = 1.08; q.gasto = clamp(0.42 + 0.75 * ruido2(S / 210, 5, 136) + 0.3 * ruido2(S / 46, 6, 137), 0.1, 1);
    q.desvio = -clamp(est.kap[i] * 5, -0.13, 0.13) * Math.sin(Math.PI * u);
  },
  plantas,
  pecas,
};
