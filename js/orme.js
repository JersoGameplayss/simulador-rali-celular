// Great Orme (Llandudno, País de Gales): a volta da Marine Drive no asfalto, entre o paredão de calcário e o muro de pedra
// sobre o mar, e o final nas ruas da cidade. Aqui ficam a luz, a rocha, o muro, as montanhas do outro lado da baía, as
// plantas, os prédios e as peças; o traçado, o muro e o relevo medidos vêm de ferramentas/orme.py.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { Malha, sorteio, alturaDoChao, naBeira } from './beira.js';
import { texturasOrme } from './texturas_orme.js';
import { depois, luzDasPecas } from './suecia.js';
import { cidade, CIDADE } from './llandudno.js';
import { detalhes } from './orme_detalhes.js';
import { ROT } from './llandudno_rua.js';

const SOL = [-0.1983, 0.6428, 0.7399];           // começo da tarde de outono: rumo 195°, 40° acima do horizonte (o mesmo da sombra medida)
const MARINE = [235, 7150];                      // a Marine Drive, em m do traçado de ida
const noTracado = (est, s) => (est.invertido ? est.n - 1 - s : s);      // m do traçado de ida <-> estação deste sentido
const meia = (est, i) => est.larg[i] / 2;

// ---------- materiais ----------

const SOMBRA_V = 'attribute float tapa; varying float vTapa;';
const SOMBRA_P = 'uniform float ganhoSol; varying float vTapa;';

function materiaisDoOrme(im, base) {
  const T = im.texTema.orme, P = im.uPerto = { mapaPerto: { value: null }, areaPerto: { value: new THREE.Vector4(0, 0, 1, 1) }, temPerto: { value: 0 } };
  const rocha = T.rocha, U = { ...im.uSol, mapaMacro: { value: im.tex.macro }, normalRocha: { value: rocha.normal } };
  // chão: gramado de carneiro com a cor da foto; onde o terreno é íngreme aparece o calcário, em camadas deitadas, com o
  // relevo das juntas; a hera e a urze seguram o verde em parte dele
  const terreno = new THREE.MeshLambertMaterial({ map: T.grama, vertexColors: true });
  terreno.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, im.uFoto, P, { mapaTerra: im.uTerra });
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V}
      attribute float mistura; attribute float foto; uniform vec4 areaFoto; uniform vec4 areaPerto;
      varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec2 vUvPerto; varying vec3 vMundo; varying vec3 vCima;`),
    'begin_vertex', `vTapa = tapa; vMistura = mistura; vFoto = foto; vCima = normal; vMundo = position;
      vUvFoto = vec2( ( position.x - areaFoto.x ) / areaFoto.z, 1.0 - ( position.z - areaFoto.y ) / areaFoto.w );
      vUvPerto = vec2( ( position.x - areaPerto.x ) / areaPerto.z, 1.0 - ( position.z - areaPerto.y ) / areaPerto.w );`);
    sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P}
      uniform sampler2D mapaTerra; uniform sampler2D normalRocha; uniform sampler2D mapaMacro; uniform sampler2D mapaFoto; uniform sampler2D mapaPerto;
      uniform float ganhoFoto; uniform float temPerto; uniform vec3 mediaGrama; uniform vec3 mediaTerra;
      varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec2 vUvPerto; varying vec3 vMundo; varying vec3 vCima;
      float sorte( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      // a rocha lida numa parede: a cor, com manchas grandes por cima, e o relevo, em duas escalas
      void leRocha( vec2 uv, vec2 dx, vec2 dy, float peso, float lisa, inout vec3 cor, inout vec2 rel ) {
        vec2 uv2 = uv * 0.23 + vec2( 0.37, 0.11 );
        cor += peso * textureGrad( mapaTerra, uv, dx, dy ).rgb * mix( vec3( 1.0 ), textureGrad( mapaTerra, uv2, dx * 0.23, dy * 0.23 ).rgb / mediaTerra, 0.6 );
        rel += peso * ( ( textureGrad( normalRocha, uv, dx, dy ).xy * 2.0 - 1.0 ) * lisa + ( textureGrad( normalRocha, uv2, dx * 0.23, dy * 0.23 ).xy * 2.0 - 1.0 ) * 0.9 );
      }
      // de perto, o grão da pedra: a mesma imagem quatro vezes menor
      void graoRocha( vec2 uv, vec2 dx, vec2 dy, float peso, inout vec3 cor, inout vec2 rel ) {
        cor *= mix( vec3( 1.0 ), textureGrad( mapaTerra, uv * 4.3, dx * 4.3, dy * 4.3 ).rgb / mediaTerra, 0.75 * peso ); rel += ( textureGrad( normalRocha, uv * 4.3, dx * 4.3, dy * 4.3 ).xy * 2.0 - 1.0 ) * 0.8 * peso;
      }`)
      .replace('#include <map_fragment>', `float dl = length( vViewPosition );
        vec3 mac = texture2D( mapaMacro, vMapUv * 0.037 ).rgb, mac2 = texture2D( mapaMacro, vMapUv * 0.27 + 0.4 ).rgb;
        float luz = 1.0 - smoothstep( 0.3, 0.7, vTapa + ( mac2.r - 0.5 ) * 0.35 );
        // grão do capim em duas escalas; de longe só a maior
        vec3 grao = mix( texture2D( map, vMapUv * 1.9 ).rgb, texture2D( map, mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.43 ).rgb, 0.3 + 0.5 * smoothstep( 10.0, 60.0, dl ) ) / mediaGrama;
        grao = mix( vec3( dot( grao, vec3( 0.333 ) ) ), grao, 0.5 );
        // a cor do chão: a imagem de 2,5 m por ponto e, além dela, a do satélite
        vec2 bp = min( vUvPerto, 1.0 - vUvPerto ); float perto = temPerto * smoothstep( 0.0, 0.03, min( bp.x, bp.y ) );
        vec3 daFoto = vec3( 0.21, 0.24, 0.11 );
        if ( ganhoFoto > 0.0 ) daFoto = perto > 0.0 ? mix( texture2D( mapaFoto, vUvFoto ).rgb, texture2D( mapaPerto, vUvPerto ).rgb, perto ) : texture2D( mapaFoto, vUvFoto ).rgb;
        daFoto = mix( vec3( dot( daFoto, vec3( 0.35, 0.5, 0.15 ) ) ), daFoto, 0.72 );
        vec3 chao = daFoto * ganhoFoto * mix( vec3( 1.0 ), grao, 0.9 );
        chao = mix( mediaGrama * grao * mix( vec3( 1.0 ), vec3( 1.12, 1.02, 0.8 ), mac2.b ), chao, min( 1.0, vFoto * 2.2 ) );
        // a rocha: a parede é lida pelo lado para onde mais olha (leste-oeste ou norte-sul), com uma passagem estreita entre os dois
        vec3 N = normalize( vCima ); float verde = daFoto.g * 2.0 - daFoto.r - daFoto.b;
        float pedra = 1.0 - smoothstep( 0.58, 0.80, N.y + ( mac2.g - 0.5 ) * 0.34 + ( mac.r - 0.5 ) * 0.2 - max( vMistura, 0.0 ) * 0.45 );
        float hera = smoothstep( 0.46, 0.64, mac2.b * 0.6 + mac.g * 0.55 ) * smoothstep( 0.0, 0.12, verde );
        pedra *= 1.0 - 0.9 * hera * smoothstep( 0.1, 0.4, N.y );
        vec3 plano = cross( dFdx( vMundo ), dFdy( vMundo ) ); pedra *= 1.0 - smoothstep( 0.8, 0.93, abs( plano.y ) / ( length( plano ) + 1e-6 ) );       // a beira plana ao pé do paredão
        vec2 rel = vec2( 0.0 );
        vec3 q = vMundo / 7.0, qx = dFdx( q ), qy = dFdy( q );
        if ( pedra > 0.0 ) {
          float lx = smoothstep( 0.42, 0.58, abs( N.x ) / ( abs( N.x ) + abs( N.z ) + 1e-4 ) ), lisa = 1.0 - 0.8 * smoothstep( 40.0, 170.0, dl );
          vec3 rocha = vec3( 0.0 );
          if ( lx > 0.0 ) leRocha( q.zy, qx.zy, qy.zy, lx, lisa, rocha, rel );
          if ( lx < 1.0 ) leRocha( q.xy + vec2( 0.31, 0.0 ), qx.xy, qy.xy, 1.0 - lx, lisa, rocha, rel );
          if ( dl < 30.0 ) graoRocha( lx > 0.5 ? q.zy : q.xy, lx > 0.5 ? qx.zy : qx.xy, lx > 0.5 ? qy.zy : qy.xy, 1.0 - smoothstep( 10.0, 30.0, dl ), rocha, rel );
          // escorridos escuros e ferrugem, em manchas grandes que não se repetem; o capim nasce nas frestas e nas prateleiras
          rocha *= mix( vec3( 1.0 ), vec3( 0.66, 0.65, 0.64 ), smoothstep( 0.5, 0.7, texture2D( mapaMacro, vec2( ( vMundo.x + vMundo.z ) * 0.021, vMundo.y * 0.0035 ) ).g ) * 0.8 );
          rocha *= mix( vec3( 1.0 ), vec3( 1.05, 0.98, 0.88 ), smoothstep( 0.52, 0.72, mac2.r * 0.5 + mac.b * 0.5 ) * 0.5 ) * vec3( 1.06, 1.09, 1.13 );
          pedra = smoothstep( 0.0, 1.0, clamp( pedra * 1.7 + ( dot( rocha, vec3( 0.333 ) ) / dot( mediaTerra, vec3( 0.333 ) ) - 1.0 ) * ( 0.35 + 0.65 * smoothstep( 0.3, 0.62, N.y ) ) - 0.25, 0.0, 1.0 ) );
          chao = mix( chao, rocha, pedra );
        }
        // calçadas da cidade: lajotas de 60 x 45 cm no rumo das ruas, asfalto, ou o asfalto avermelhado do calçadão da praia
        float calc = clamp( -vMistura, 0.0, 1.0 );
        if ( calc > 0.02 ) {
          vec2 g = mat2( 0.766, -0.643, 0.643, 0.766 ) * vMundo.xz / vec2( 0.6, 0.45 ); g.x += 0.5 * mod( floor( g.y ), 2.0 );
          vec2 fg = abs( fract( g ) - 0.5 ), lg = fwidth( g ); float some = 1.0 - smoothstep( 0.2, 0.75, max( lg.x, lg.y ) );
          float junta = max( smoothstep( 0.47 - lg.x, 0.49, fg.x ), smoothstep( 0.46 - lg.y, 0.485, fg.y ) ) * some, tomG = dot( grao, vec3( 0.333 ) );
          vec3 laje = vec3( 0.27, 0.232, 0.186 ) * ( 1.0 + 0.26 * ( sorte( floor( g ) ) - 0.5 ) * some ) * ( 1.0 - 0.42 * junta );
          vec3 piso = mix( vec3( 0.235, 0.226, 0.218 ), laje, smoothstep( 0.32, 0.42, calc ) ); piso = mix( piso, vec3( 0.205, 0.128, 0.108 ), smoothstep( 0.66, 0.84, calc ) );
          piso *= ( 0.78 + 0.26 * mac.g + 0.2 * mac2.r ) * mix( 1.0, tomG, 0.35 );
          chao = mix( chao, piso, smoothstep( 0.04, 0.18, calc ) );
        }
        diffuseColor.rgb *= chao;`), 'normal_fragment_maps', `if ( pedra > 0.0 ) {
          vec3 cimaV = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, tv = normalize( cross( cimaV, normal ) + vec3( 1e-4 ) );
          normal = normalize( normal + ( tv * rel.x + cross( normal, tv ) * rel.y ) * 1.2 * pedra );
        }`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol;');
  };
  terreno.customProgramCacheKey = () => 'orme-terreno';
  // pista e passeio: asfalto velho, com manchas grandes para a repetição não aparecer
  const asfalto = new THREE.MeshLambertMaterial({ map: T.cascalho, normalMap: T.cascalho.normal, normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true });
  asfalto.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', SOMBRA_V), 'begin_vertex', 'vTapa = tapa;');
    sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} uniform sampler2D mapaMacro;`), 'map_fragment', `
        vec3 mac = texture2D( mapaMacro, vec2( vMapUv.x * 0.13, vMapUv.y * 0.19 ) ).rgb, mac2 = texture2D( mapaMacro, vec2( vMapUv.x * 0.5, vMapUv.y * 0.047 ) + 0.3 ).rgb;
        float luz = 1.0 - smoothstep( 0.3, 0.7, vTapa + ( mac.r - 0.5 ) * 0.35 );
        diffuseColor.rgb *= 0.82 + 0.2 * mac.g + 0.18 * mac2.r;`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol;');
  };
  asfalto.customProgramCacheKey = () => 'orme-pista';
  // muro: pedra e argamassa; a mesma luz do chão ao pé dele
  const muro = im.matMuro = new THREE.MeshLambertMaterial({ map: T.muro, normalMap: T.muro.normal, normalScale: new THREE.Vector2(1, 1), vertexColors: true });
  muro.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V} attribute float alto;`), 'begin_vertex', 'vTapa = tapa; transformed.y -= alto * ( 1.0 - smoothstep( 82.0, 98.0, distance( cameraPosition, position ) ) );');
    sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} uniform sampler2D mapaMacro;`), 'map_fragment', 'diffuseColor.rgb *= 0.78 + 0.44 * texture2D( mapaMacro, vMapUv * vec2( 0.11, 0.13 ) ).r;'),
      'lights_fragment_end', 'reflectedLight.directDiffuse *= ( 1.0 - smoothstep( 0.3, 0.7, vTapa ) ) * ganhoSol;');
  };
  muro.customProgramCacheKey = () => 'orme-muro'; muro.userData.ganhoSol = true;       // (já conta a sombra: ver luzDasPecas)
  // as pedras em pé no alto do muro crescem quando a câmera chega perto; de longe, quem faz o contorno é o próprio muro
  const capa = im.matCapa = new THREE.MeshLambertMaterial({ map: T.rocha, vertexColors: true });
  capa.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', SOMBRA_V), 'begin_vertex', `vTapa = tapa;
      #ifdef USE_INSTANCING
        transformed *= 1.0 - smoothstep( 84.0, 100.0, distance( cameraPosition, instanceMatrix[ 3 ].xyz ) );
        vMapUv = uv + fract( instanceMatrix[ 3 ].xz * 0.73 );          // cada pedra num canto da imagem
      #endif`);
    sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', SOMBRA_P), 'lights_fragment_end', 'reflectedLight.directDiffuse *= ( 1.0 - smoothstep( 0.3, 0.7, vTapa ) ) * ganhoSol;');
  };
  capa.customProgramCacheKey = () => 'orme-capa'; capa.userData.ganhoSol = true;
  // plantas e pedras soltas: o sol só pega acima da sombra do paredão naquele lugar (`sombra`, em m do chão)
  const aoSol = (m, chave, antes) => {
    m.onBeforeCompile = (sh) => {
      antes?.(sh); Object.assign(sh.uniforms, im.uSol);
      sh.vertexShader = depois(depois(sh.vertexShader, 'common', 'attribute float sombra; varying float vAcima;'), 'begin_vertex', `vAcima = 9.0;
        #ifdef USE_INSTANCING
          vAcima = position.y * length( instanceMatrix[ 1 ].xyz ) - sombra;
        #endif`);
      sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', 'uniform float ganhoSol; varying float vAcima;'), 'lights_fragment_end', 'reflectedLight.directDiffuse *= smoothstep( -0.7, 0.5, vAcima ) * ganhoSol;');
    };
    m.customProgramCacheKey = () => 'orme-' + chave; return m;
  };
  const arvore = aoSol(new THREE.MeshLambertMaterial({ map: T.arvores, alphaTest: 0.42 }), 'arvore', base.arvore.onBeforeCompile), capim = aoSol(new THREE.MeshLambertMaterial({ map: T.capim, alphaTest: 0.4 }), 'capim'), pedra = aoSol(new THREE.MeshLambertMaterial({ map: T.rocha, vertexColors: true }), 'pedra');
  arvore.userData.sombra = capim.userData.sombra = 7; pedra.userData.sombra = 5;       // onde está a altura da sombra em cada item da lista
  return { ...base, terreno, asfalto, arvore, capim, pedra };
}

// ---------- o muro ----------

// Pedra da capa: um bloco tosco em pé, mais estreito em cima, com as quinas quebradas
function geoCapa() {
  const M = new Malha(), P = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.46, 0.72, 0.47], [0.44, 0.8, 0.45], [0.42, 0.74, -0.46], [-0.4, 0.66, -0.44], [-0.27, 1.02, 0.22], [0.2, 1.1, 0.26], [0.24, 0.98, -0.24], [-0.2, 0.92, -0.2]];
  const q = (a, b, c, d, t) => M.quad(P[a], P[b], P[c], P[d], [t, t, t], [0.13 * a, 0.1, 0.13 * a + 0.12, 0.22]);
  q(0, 1, 5, 4, 0.9); q(1, 2, 6, 5, 0.86); q(2, 3, 7, 6, 0.9); q(3, 0, 4, 7, 0.86); q(4, 5, 9, 8, 1.02); q(5, 6, 10, 9, 1); q(6, 7, 11, 10, 1.02); q(7, 4, 8, 11, 1); q(8, 9, 10, 11, 1.08);
  return M.geo();
}

function muros(im, est) {
  const malhas = [], capas = [], r = sorteio(est.semente * 7 + 3), PED = 160, passo = 2;
  for (const [L, lado] of [[est.muro.d, 1], [est.muro.e, -1]]) for (let a = 0; a < est.n - 1; a += PED) {
    const pos = [], cor = [], uv = [], tapa = [], alto = [], idx = []; let antes = -1;
    for (let s = a; s <= Math.min(a + PED, est.n - 2); s += passo) {
      const i = Math.floor(s), h = L.h[i], S = noTracado(est, s); if (!(h > 0) || L.c[i] || S > (lado > 0 !== !!est.invertido ? 7302 : CIDADE)) { antes = -1; continue; }        // (na cidade são grades e blocos)
      const o = L.o[i], hw = meia(est, i), chao = est.alturaSD(i, 0, lado * (o - 0.26), false), H = h + 0.05 * ruido2(S / 5, lado * 9, 141), baixo = h < 0.65, corpo = H - (baixo ? 0.11 : 0.17), base = pos.length / 3, sm = im._tapado(est, i, lado * o);
      const fora = Math.min(chao - 0.5, est.alturaSD(i, 0, lado * (o + 0.9), false) - 0.3), t = 0.93 + 0.1 * ruido2(S / 11, lado * 4, 142);
      // [distância do eixo, altura, y da textura, tom, quanto some de perto]: a face de dentro, a cama das pedras do alto, a face de fora e a capa vista de longe
      for (const [d, y, v, c, k] of [[o - 0.23, chao - 0.06, 0, 0.86, 0], [o - 0.205, chao + corpo, corpo / 0.76, 1, 0], [o - 0.205, chao + corpo, 0.5, 0.95, 0], [o + 0.205, chao + corpo, 0.86, 0.95, 0], [o + 0.205, chao + corpo, corpo / 0.76, 1, 0], [o + 0.26, fora, (fora - chao) / 0.76, 0.86, 0],
        [o - 0.19, chao + corpo - 0.02, 0.3, 0.98, 0], [o - 0.13, chao + H + 0.03, 0.6, 1.08, 1], [o + 0.13, chao + H + 0.02, 0.7, 1.08, 1], [o + 0.19, chao + corpo - 0.02, 0.4, 0.98, 0]]) {
        pos.push(est.px[i] - est.tz[i] * lado * d, y, est.pz[i] + est.tx[i] * lado * d); cor.push(t * c, t * c, t * c); uv.push(S / 3, v); tapa.push(sm); alto.push(k ? y - chao - corpo + 0.03 : 0);
      }
      if (antes >= 0) for (const k of [0, 2, 4, 6, 7, 8]) { const p = antes + k, q = base + k; if (lado > 0) idx.push(p, p + 1, q, p + 1, q + 1, q); else idx.push(p, q, p + 1, p + 1, q, q + 1); }
      antes = base;
      for (let w = 0; w < 2;) {                    // as pedras em pé, uma encostada na outra
        const q = r(), larg = 0.17 + q * q * 0.34, u = Math.min(1, (w + larg / 2) / 2), j = Math.min(i + 2, est.n - 2); if (!(L.h[j] > 0) || L.c[j]) break;
        const d = lado * (o + (L.o[j] - o) * u), z = est.pontoCentral(s + 2 * u, d), y = chao + corpo + (est.alturaSD(j, 0, lado * (L.o[j] - 0.24), false) - chao) * u;
        if (r() > 0.05) capas.push([z.x, y - 0.03, z.z, larg, (0.15 + r() * 0.17) * (0.8 + 0.9 * larg) * (baixo ? 0.62 : 1), 0.34 + r() * 0.13, Math.atan2(est.tz[i], est.tx[i]), r(), sm]); w += larg * (0.98 + 0.16 * r());
      }
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry(); for (const [n, A, k] of [['position', pos, 3], ['color', cor, 3], ['uv', uv, 2], ['tapa', tapa, 1], ['alto', alto, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(A, k));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, im.matMuro); m.name = 'muro'; m.userData.alcance = 1800; malhas.push(m);
  }
  const o = new THREE.Object3D(), c = new THREE.Color(), geo = geoCapa();
  malhas.push(...im._instancias(geo, im.matCapa, capas, 100, (m, [x, y, z, l, h, p, giro, q], k) => {
    o.position.set(x, y, z); o.rotation.set((q - 0.5) * 0.24, -giro + (q * 7.3 % 1 - 0.5) * 0.45 + (q * 17.3 % 1 > 0.5 ? Math.PI : 0), (q * 3.1 % 1 - 0.5) * 0.36); o.scale.set(l * 1.06, h, p); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
    const v = 0.66 + 0.4 * (q * 11.7 % 1); m.setColorAt(k, c.setRGB(v, v * 0.975, v * (0.86 + 0.1 * (q * 5.9 % 1))));
  }, 0, 90));
  return malhas;
}

// ---------- as montanhas do outro lado da baía ----------

// Snowdonia, Anglesey e a costa até 41 km, medidas no Copernicus DEM: um leque de pontos em volta do Orme, com a bruma na
// cor dos vértices. Fica além do fim da câmera, então é desenhado antes de tudo, encolhido na direção dela.
// `pinta(c, y, luz, r, v)` dá a cor de um ponto a `y` m de altura, com `luz` do sol, a `r` m do centro
export function serra(im, est, sol = SOL, pinta = null) {
  const { cx, cz, naz, r: R, h: H } = est.longe, m = R.length, pos = [], cor = [], idx = [], bruma = new THREE.Color(im.scene.fog.color), c = new THREE.Color(), K = 0.18;
  const h = (a, k) => H[k * naz + (a + naz) % naz];
  for (let a = 0; a < naz; a++) for (let k = 0; k < m; k++) {
    const t = a / naz * 2 * Math.PI, y = h(a, k), dr = (h(a, Math.min(m - 1, k + 1)) - h(a, Math.max(0, k - 1))) / (R[Math.min(m - 1, k + 1)] - R[Math.max(0, k - 1)]), da = (h(a + 1, k) - h(a - 1, k)) / (2 * R[k] * 2 * Math.PI / naz);
    const sx = Math.cos(t), sz = Math.sin(t), n = new THREE.Vector3(da * sz - dr * sx, 1, -dr * sz - da * sx).normalize(), luz = 0.42 + 0.85 * Math.max(0, n.x * sol[0] + n.y * sol[1] + n.z * sol[2]);
    pos.push(cx + sx * R[k], y, cz + sz * R[k]);
    const alt = smoothstep(120, 520, y), v = luz * (0.92 + 0.14 * ruido2(a / 3.1, k * 1.7, 151));
    if (pinta) pinta(c, y, luz, R[k], ruido2(a / 3.1, k * 1.7, 151), n); else c.setRGB((0.2 + 0.05 * alt) * v, (0.235 - 0.015 * alt) * v, (0.12 + 0.035 * alt) * v);
    c.lerp(bruma, 1 - Math.exp(-Math.max(0, R[k] - 1500) / 15500)); cor.push(c.r, c.g, c.b);
  }
  for (let a = 0; a < naz; a++) for (let k = 0; k < m - 1; k++) {
    const p = a * m + k, q = ((a + 1) % naz) * m + k; if (Math.max(h(a, k), h(a + 1, k), h(a, k + 1), h(a + 1, k + 1)) < est.nivelMar - 60) continue; idx.push(p, p + 1, q, q, p + 1, q + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setIndex(idx);
  const M = new THREE.Mesh(g, im.matSerra ||= new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, depthTest: true, side: THREE.DoubleSide }));
  M.frustumCulled = false; M.renderOrder = -1; M.scale.setScalar(K); M.name = 'serra';
  M.onBeforeRender = (_, __, cam) => { M.position.set(cam.position.x * (1 - K), cam.position.y * (1 - K), cam.position.z * (1 - K)); M.updateMatrixWorld(); M.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, M.matrixWorld); };
  return M;
}

// ---------- plantas ----------

// As moitas e árvores do laser, cada uma com a sua altura: samambaia, tojo e espinheiro vergado na encosta; árvores de copa nas
// ruas, na portaria e no Happy Valley. Mais o capim da beira e os blocos claros que rolaram do paredão
function plantas(im, est) {
  const r = sorteio(est.semente * 31 + 17), esp = [[], [], [], [], [], []], capim = [], pedras = [], giro = () => r() * Math.PI;
  im._plantar(est, r, esp, (h, x, z, fora, y, i, d) => {
    if (i === undefined) return null;
    const W = d > 0 ? est.muro.d : est.muro.e; if (W.h[i] > 0 && Math.abs(d) < W.o[i] + 0.55) return null;                   // o alto do muro, visto pelo laser
    const S = noTracado(est, i), t = ruido2(x / 60, z / 60, 161), u = ruido2(x / 18, z / 18, 162), ingreme = Math.abs(est.alturaSD(i, 0, d + 0.8, false) - est.alturaSD(i, 0, d - 0.8, false)) / 1.6;
    if ((S < 540 || S > 7160) && h < 2.4 && fora < 7) return null;         // na rua, o que o laser viu dessa altura é carro parado
    if (S < 232 || S > 7160) {                       // jardins e ruas
      if (h < 2.2) return [4, h * 1.06, h * 0.4];
      if (S > 7290 && h < 10 && d > 0 === !!est.invertido) return [5, h * 1.05, 0.7];       // no calçadão, palmeiras
      if (h < 7 && u > 0.12) return [5, Math.max(3.4, h) * 1.05, 0.7];
      return [u > -0.25 ? 3 : 4, h * 1.03, h * 0.26];
    }
    if (ingreme > 1.2) return h > 5 ? null : [1, Math.min(h, 1.5) / 0.29, 0];                      // no paredão, só o que se agarra nele
    if (S > 6680 || h > 7.5) return h < 2.6 ? [u > 0 ? 1 : 2, h / 0.29, h * 0.5] : [t > -0.2 ? 3 : 4, h * 1.03, h * 0.26];
    if (h < 1.7) return t + 0.5 * u > -0.15 ? [2, h / 0.28, h * 0.5] : [1, h / 0.29, h * 0.6];
    return h < 3 && u > 0 ? [1, h / 0.3, h * 0.6] : [0, h / 0.53, h * 0.45];
  });
  // os canteiros das duas rotatórias: arbustos baixos e, na da praça, as palmeiras
  for (const [x, z, R, P] of [[ROT.grampo[0], ROT.grampo[1], 2.0, []], [ROT.palmeiras[0], ROT.palmeiras[1], 3.0, [[-2.6, 0.9, 6.7], [-0.8, -2.6, 5.2], [-0.2, 2.8, 5.6], [-2.4, -1.6, 5.0], [2.4, 1.7, 5.7], [1.3, -0.9, 4.6]]]]) {
    const y = (alturaDoChao(est, x, z, { i: 0 }) ?? 0) + 0.6; for (const [a, b, h] of P) esp[5].push([x + a, y, z + b, h * 1.05, giro(), r(), 0.7, 0]);
    for (let k = 0; k < R * R * 5; k++) { const a = r() * 6.283, q = R * Math.sqrt(r()), h = 0.4 + 0.45 * r(); esp[r() < 0.7 ? 1 : 2].push([x + Math.cos(a) * q, y - 0.05, z + Math.sin(a) * q, h / 0.29, giro(), r(), h * 0.6, 0]); }
  }
  const pos = (lista, s, d, ...resto) => { const y = im._alturaEm(est, s, d); if (y === null) return; const p = est.pontoCentral(s, d); lista.push([p.x, y, p.z, ...resto, est.sombraEm(s, d)]); };
  for (let s = 3; s < est.n - 5; s++) {
    const i = Math.floor(s), hw = meia(est, i), S = noTracado(est, s); if (S < MARINE[0] || S > 7000) continue;
    for (const lado of [-1, 1]) {
      const lim = est.folgaLado(i, lado) - 1, M = lado > 0 ? est.muro.d : est.muro.e;
      if (est.passeio(i, 0, lado, 0) > 0) { if (r() < 0.16) pos(capim, s + r(), lado * (M.o[i] - 0.3), 0.14 + r() * 0.16, giro()); continue; }
      if (r() < 0.85) pos(capim, s + r(), lado * (hw + 0.28 + r() * 0.55), 0.26 + r() * 0.42, giro());
      if (r() < 0.6) { const d = hw + 0.9 + r() * r() * 14; if (d < lim) pos(capim, s + r(), lado * d, 0.32 + r() * 0.5, giro()); }
      // blocos de calcário, em grupos, na encosta aberta; e o pedrisco no pé do corte
      const d = hw + 1.4 + r() * r() * 62, monte = smoothstep(-0.25, 0.45, ruido2(S / 31, lado * d / 16, 163));
      if (r() < 0.75 * monte && d < lim && Math.abs(est.alturaSD(i, 0, lado * (d + 1), false) - est.alturaSD(i, 0, lado * (d - 1), false)) < 2.2) pos(pedras, s + r(), lado * d, 0.16 + r() * r() * r() * 1.5, r());
      if (r() < 0.14) pos(pedras, s + r(), lado * (hw + 0.2 + r() * 0.6), 0.04 + r() * 0.1, r());
    }
  }
  return im._malhasPlantas(esp, capim, pedras, { colunas: 6, baixas: [1, 2], larg: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], recorte: [[1, 1, 0.6], [1, 0.94, 0.36], [1, 1, 0.34], [0.86, 0.72], [0.86, 0.72], [0.86, 0.9]], tom: [1.05, 1.04, 1] });
}

function pecas(im, est) {
  const A = est.fotoPerto, U = im.uPerto; U.temPerto.value = 0;
  if (A) {
    U.areaPerto.value.set(A.x0, A.z0, A.w, A.h);
    if (U.mapaPerto.value) U.temPerto.value = 1;
    else new THREE.TextureLoader().load(`dados/estagios/${est.id}_perto.jpg`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; U.mapaPerto.value = t; U.temPerto.value = 1; });
  }
  const malhas = [...muros(im, est), ...cidade(im, est), ...detalhes(im, est)];
  if (est.longe) malhas.push(serra(im, est));
  return malhas;
}

// ---------- o lugar ----------

export const ORME = {
  tema: { horizonte: 0xcfd9e0, zenite: 0x5b8dc0, neblina: [90, 450], real: [350, 9000], ceu: 0xe6edf4, chao: 0x5e5c48, hemi: 1.3, sol: 0xfff0d8,
    solI: 2.1, dirSol: SOL, foto: 1.3, longe: 0x5d6a4a, poeira: 0xb9b4a8, poeiraOp: 0.18, montanhas: false, seco: [1, 1, 1], mar: 'todos', ondas: 0.3, estacas: false,
    nuvens: { cor: 0xffffff, op: 0.92, quantas: 10, cumulo: true } },
  texturas: texturasOrme,
  materiais: materiaisDoOrme,
  luz: luzDasPecas,
  semBeira: true, ateABorda: true,
  // rente à pista, terra e pedrisco caídos do paredão; a foto entra logo depois
  // na cidade: asfalto (-0.25), lajotas (-0.5) ou, no calçadão da praia, asfalto avermelhado (-1)
  chao(est, i, d, x, y, z, n1, n2, q) {
    const e = Math.abs(d) - meia(est, i), S = noTracado(est, i), v = 1 - 0.22 * (1 - smoothstep(0, 0.7, e)), mar = d > 0 === !!est.invertido;
    if (S > (mar ? 7152 : 7300)) {
      q.r = q.g = q.b = 0.94 + 0.12 * n1; q.sem = 0; q.m = y < est.py[i] - 1.3 || e > 95 || q.incl > 0.45 ? 0 : S < 7290 ? -0.5 : mar && (S < 7545 || S > 7965) ? (e < 5.5 ? -0.25 : -1) : mar || e < 2 ? -0.25 : -0.5; return;
    }
    const rente = S > MARINE[0] && S < MARINE[1] ? 1 : 0, junto = rente * (1 - smoothstep(0.2, 0.8, e));
    q.m = rente * clamp(0.75 * (1 - smoothstep(0.05, 0.6, e + 0.3 * n2)) + 0.35 * (1 - smoothstep(0.3, 1.3, e + 0.5 * n1)), 0, 1); q.r = v * (1 - 0.05 * junto); q.g = v * (1 - 0.15 * junto); q.b = v * (1 - 0.02 * junto); q.sem = 0.5 * (1 - smoothstep(1.5, 9, e));
  },
  longe(est, x, z, alt, incl, n1, n2, q) { q.m = 0; q.r = q.g = q.b = 1; q.foto = 1; },
  pista(est, s, u, q) { q.r = q.g = q.b = 1.04; q.gasto = 1; q.desvio = 0; },
  // na Marine Drive não há risca no meio da pista; nas ruas da cidade, sim
  faixaCentral(est) {
    const S = [[60, MARINE[0] - 20], [7175, 7560], [7985, 8280]];
    return S.map(([a, b]) => (est.invertido ? [est.n - 1 - b, est.n - 1 - a] : [a, b]));
  },
  plantas,
  pecas,
};
