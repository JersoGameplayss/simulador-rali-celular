// Col de Turini (Alpes Marítimos, França), a especial mais famosa do rali de Monte Carlo: dos caminhos estreitos de Camp de Millo, por
// La Bollène-Vésubie e o túnel, até o passo a 1.607 m, em janeiro. O asfalto é seco embaixo, molhado no meio e coberto de neve pisada em
// cima. Aqui ficam a luz, o chão de folhas secas e neve, o calcário, a pista e as montanhas; as paredes e o túnel estão em
// turini_muros.js, a mata em turini_mata.js, as casas e o público em turini_vila.js. As medidas vêm de ferramentas/turini.py.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { texturasTurini } from './texturas_turini.js';
import { texCasas, texTelhas, texChapa, texPlacas } from './texturas_vila.js';
import { depois, luzDasPecas } from './suecia.js';
import { serra } from './orme.js';
import { paredes } from './turini_muros.js';
import { mata } from './turini_mata.js';
import { lugares } from './turini_vila.js';

export const SOL = [-0.1070, 0.4384, 0.8924];     // perto do meio-dia de 22 de janeiro a 44° N: rumo 190°, 26° acima do horizonte (o mesmo da sombra medida)
export const LINHA = 1330;                        // altitude em que a neve cobre metade do chão, ao sol, em m
export const altitude = (est, y) => y + est.altitudeLargada;
export const M70 = 3608;                          // onde os caminhos estreitos acabam, em La Bollène, em m do traçado de ida
export const noTracado = (est, s) => (est.invertido ? est.n - 1 - s : s);

/** Quanto do chão está com neve a `y` m da largada (0 a 1): o mesmo cálculo da placa de vídeo, sem o miúdo. `sombra`: 1 onde o sol não bate. */
export function neveNoChao(est, x, z, y, sombra) {
  return smoothstep(-0.1, 0.35, (altitude(est, y) - LINHA) / 230 + 0.75 * sombra - 0.2 + 0.5 * ruido2(x / 60, z / 60, 171) + 0.3 * ruido2(x / 14, z / 14, 172));
}

// ---------- materiais ----------

const SOMBRA_V = 'attribute float tapa; varying float vTapa;', SOMBRA_P = 'uniform float ganhoSol; varying float vTapa;';
const NEVE_P = `uniform float linhaNeve; uniform vec3 solN;
  // quanto há de neve num ponto: pela altitude, mais na sombra, em manchas; some onde o chão é íngreme
  float neveDe( float y, vec3 n, float sombra, float macA, float macB, float mata ) {
    float a = ( y - linhaNeve ) / 230.0 + 0.75 * sombra - 0.2 + ( macA - 0.5 ) * 1.5 + ( macB - 0.5 ) * 0.9 - 0.25 * mata;
    return smoothstep( 0.0, 0.3, a ) * smoothstep( 0.5, 0.74, n.y + 0.2 * min( a, 1.3 ) );
  }`;

function materiais(im, base) {
  const T = im.texTema.turini, P = im.uPerto = { mapaPerto: { value: null }, areaPerto: { value: new THREE.Vector4(0, 0, 1, 1) }, temPerto: { value: 0 } };
  const U = im.uTurini = { ...im.uSol, mapaMacro: { value: im.tex.macro }, normalRocha: { value: T.rocha.normal }, linhaNeve: { value: 700 }, solN: { value: new THREE.Vector3(...SOL) } };
  // chão: folhas secas e capim de inverno com a cor da foto; o calcário aparece onde é íngreme, cinza-claro com manchas de ocre; a neve por cima
  const terreno = new THREE.MeshLambertMaterial({ map: T.grama, vertexColors: true });
  terreno.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, im.uFoto, P, { mapaTerra: im.uTerra });
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V}
      attribute float mistura; attribute float foto; uniform vec4 areaFoto; uniform vec4 areaPerto;
      varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec2 vUvPerto; varying vec3 vMundo; varying vec3 vCima;`),
    'begin_vertex', `vTapa = tapa; vMistura = mistura; vFoto = foto; vCima = normal; vMundo = position;
      vUvFoto = vec2( ( position.x - areaFoto.x ) / areaFoto.z, 1.0 - ( position.z - areaFoto.y ) / areaFoto.w );
      vUvPerto = vec2( ( position.x - areaPerto.x ) / areaPerto.z, 1.0 - ( position.z - areaPerto.y ) / areaPerto.w );`);
    sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} ${NEVE_P}
      uniform sampler2D mapaTerra; uniform sampler2D normalRocha; uniform sampler2D mapaMacro; uniform sampler2D mapaFoto; uniform sampler2D mapaPerto;
      uniform float ganhoFoto; uniform float temPerto; uniform vec3 mediaGrama; uniform vec3 mediaTerra;
      varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec2 vUvPerto; varying vec3 vMundo; varying vec3 vCima;
      // a rocha lida numa parede: a cor, com manchas grandes por cima, e o relevo, em duas escalas
      void leRocha( vec2 uv, vec2 dx, vec2 dy, float peso, float lisa, inout vec3 cor, inout vec2 rel ) {
        vec2 uv2 = uv * 0.23 + vec2( 0.37, 0.11 );
        cor += peso * textureGrad( mapaTerra, uv, dx, dy ).rgb * mix( vec3( 1.0 ), textureGrad( mapaTerra, uv2, dx * 0.23, dy * 0.23 ).rgb / mediaTerra, 0.6 );
        rel += peso * ( ( textureGrad( normalRocha, uv, dx, dy ).xy * 2.0 - 1.0 ) * lisa + ( textureGrad( normalRocha, uv2, dx * 0.23, dy * 0.23 ).xy * 2.0 - 1.0 ) * 0.9 );
      }`)
      .replace('#include <map_fragment>', `float dl = length( vViewPosition );
        vec3 mac = texture2D( mapaMacro, vMapUv * 0.037 ).rgb, mac2 = texture2D( mapaMacro, vMapUv * 0.27 + 0.4 ).rgb;
        float luz = 1.0 - smoothstep( 0.3, 0.7, vTapa + ( mac2.r - 0.5 ) * 0.5 );
        // folhas e capim em duas escalas; de longe só a maior
        vec3 grao = mix( texture2D( map, vMapUv * 1.7 ).rgb, texture2D( map, mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.43 ).rgb, 0.3 + 0.5 * smoothstep( 10.0, 60.0, dl ) ) / mediaGrama;
        // a cor do chão: a imagem de 2,5 m por ponto e, além dela, a de 10 m
        vec2 bp = min( vUvPerto, 1.0 - vUvPerto ); float perto = temPerto * smoothstep( 0.0, 0.03, min( bp.x, bp.y ) );
        vec3 daFoto = vec3( 0.14, 0.12, 0.08 );
        if ( ganhoFoto > 0.0 ) daFoto = perto > 0.0 ? mix( texture2D( mapaFoto, vUvFoto ).rgb, texture2D( mapaPerto, vUvPerto ).rgb, perto ) : texture2D( mapaFoto, vUvFoto ).rgb;
        grao = mix( vec3( dot( grao, vec3( 0.3, 0.55, 0.15 ) ) ), grao, 0.6 );
        vec3 chao = daFoto * ganhoFoto * mix( vec3( 1.0 ), grao, 0.85 );
        chao = mix( mediaGrama * grao * mix( vec3( 0.86, 0.92, 0.9 ), vec3( 1.12, 1.0, 0.82 ), mac2.b ), chao, min( 1.0, vFoto * 1.6 ) );
        // a rocha: a parede é lida pelo lado para onde mais olha (leste-oeste ou norte-sul), com uma passagem estreita entre os dois
        vec3 N = normalize( vCima );
        float pedra = 1.0 - smoothstep( 0.56, 0.76, N.y + ( mac2.g - 0.5 ) * 0.4 + ( mac.r - 0.5 ) * 0.26 );
        float hera = smoothstep( 0.52, 0.66, mac2.b * 0.55 + mac.g * 0.5 ); pedra *= 1.0 - 0.85 * hera * smoothstep( 0.12, 0.5, N.y );
        vec2 rel = vec2( 0.0 );
        vec3 q = vMundo / 7.0, qx = dFdx( q ), qy = dFdy( q );
        if ( pedra > 0.0 ) {
          float lx = smoothstep( 0.42, 0.58, abs( N.x ) / ( abs( N.x ) + abs( N.z ) + 1e-4 ) ), lisa = 1.0 - 0.8 * smoothstep( 40.0, 170.0, dl );
          vec3 rocha = vec3( 0.0 );
          if ( lx > 0.0 ) leRocha( q.zy, qx.zy, qy.zy, lx, lisa, rocha, rel );
          if ( lx < 1.0 ) leRocha( q.xy + vec2( 0.31, 0.0 ), qx.xy, qy.xy, 1.0 - lx, lisa, rocha, rel );
          // escorridos escuros, e o ocre da rocha partida há menos tempo, em manchas grandes
          rocha *= mix( vec3( 1.0 ), vec3( 0.52, 0.52, 0.53 ), smoothstep( 0.52, 0.7, texture2D( mapaMacro, vec2( ( vMundo.x + vMundo.z ) * 0.024, vMundo.y * 0.004 ) ).g ) * 0.8 );
          rocha *= mix( vec3( 0.98, 1.0, 1.02 ), vec3( 1.16, 0.93, 0.66 ), smoothstep( 0.44, 0.66, mac2.r * 0.55 + mac.b * 0.45 ) * 0.85 );
          pedra = smoothstep( 0.0, 1.0, clamp( pedra * 1.7 + ( dot( rocha, vec3( 0.333 ) ) / dot( mediaTerra, vec3( 0.333 ) ) - 1.0 ) * 0.6 - 0.25, 0.0, 1.0 ) );
          chao = mix( chao, rocha, pedra );
        }
        float neve = neveDe( vMundo.y, N, max( smoothstep( 0.2, 0.8, vTapa ), 1.0 - clamp( dot( N, solN ) / 0.4, 0.0, 1.0 ) ), mac.g, mac2.r, vMistura );
        float gr = dot( grao, vec3( 0.333 ) ); neve = smoothstep( 0.3, 0.62, neve + ( 1.0 - gr ) * 0.3 + ( mac2.b - 0.5 ) * 0.5 );       // a neve velha acaba em beira viva, onde as folhas furam
        // rente à pista, o que a máquina empurrou: torrões, e a areia e a lama que os carros jogam
        float suja = neve * ( 1.0 - smoothstep( 0.05, 0.32, vFoto ) ), mac3 = suja > 0.0 ? texture2D( mapaMacro, vMapUv * 3.1 ).g : 0.5;
        vec3 branca = vec3( 0.76, 0.82, 0.92 ) * ( 0.88 + 0.12 * mac2.g + 0.06 * clamp( gr, 0.5, 1.5 ) );
        branca *= mix( vec3( 1.0 ), vec3( 0.90, 0.88, 0.84 ) * ( 0.66 + 0.68 * mac3 ), suja * ( 0.35 + 0.9 * mac2.r ) );
        chao = mix( chao, branca, neve ); rel *= 1.0 - neve;
        diffuseColor.rgb *= chao;`), 'normal_fragment_maps', `if ( pedra > 0.0 ) {
          vec3 cimaV = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, tv = normalize( cross( cimaV, normal ) + vec3( 1e-4 ) );
          normal = normalize( normal + ( tv * rel.x + cross( normal, tv ) * rel.y ) * 1.2 * pedra );
        }`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol;');
  };
  terreno.customProgramCacheKey = () => 'turini-terreno';
  // pista: asfalto velho e claro; molhado ele escurece e reflete o céu; em cima, a neve pisada, que os carros limpam em dois sulcos
  const asfalto = new THREE.MeshLambertMaterial({ map: T.cascalho, normalMap: T.cascalho.normal, normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true });
  asfalto.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { corCeu: { value: new THREE.Color(0xb3bfc9) } });
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V} attribute vec4 inverno; attribute float gasto; varying vec4 vInverno; varying vec2 vChao; varying float vRisca;`), 'begin_vertex', 'vTapa = tapa; vInverno = inverno; vChao = position.xz; vRisca = gasto;');
    sh.fragmentShader = depois(depois(depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} uniform sampler2D mapaMacro; uniform sampler2D normalRocha; uniform vec3 corCeu; varying vec4 vInverno; varying vec2 vChao; varying float vRisca;`), 'map_fragment', `
        vec3 mac = texture2D( mapaMacro, vChao / 33.0 ).rgb, mac2 = texture2D( mapaMacro, vChao / 7.3 + 0.3 ).rgb, mac3 = texture2D( mapaMacro, vChao / 2.1 ).rgb;
        float luz = 1.0 - smoothstep( 0.3, 0.7, vTapa + ( mac2.r - 0.5 ) * 0.5 );
        diffuseColor.rgb *= 0.80 + 0.22 * mac.g + 0.2 * mac2.b;
        // na M70, a linha tracejada do meio (3 m a cada 13) e as finas das beiras, gastas
        if ( vRisca > 0.5 ) {
          float lado = abs( 2.0 * vMapUv.x - 1.0 ), beira = lado > 0.4 ? abs( abs( vInverno.w ) / lado - abs( vInverno.w ) - 0.24 ) : 1.0, no = mod( vMapUv.y * 7.0, 13.0 );
          float risca = max( ( 1.0 - smoothstep( 0.045, 0.07, abs( vInverno.w ) ) ) * smoothstep( 0.0, 0.05, no ) * ( 1.0 - smoothstep( 3.0, 3.05, no ) ), 1.0 - smoothstep( 0.03, 0.055, beira ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.60, 0.60, 0.57 ), risca * ( 0.45 + 0.5 * smoothstep( 0.34, 0.6, mac3.b * 0.6 + mac2.r * 0.4 ) ) );
        }
        float molhado = smoothstep( 0.4, 0.62, vInverno.x + ( mac.r - 0.5 ) * 0.9 + ( mac2.g - 0.5 ) * 0.35 );
        float ax = abs( vInverno.z ), t = abs( ax - 0.8 ), sulco = 1.0 - smoothstep( 0.18, 0.5, t ), a = vInverno.y;
        float cob = a < 0.02 ? 0.0 : clamp( ( a - 0.42 - 0.5 * sulco * ( 1.0 - smoothstep( 0.8, 0.98, a ) ) + 0.3 * smoothstep( 0.9, 2.2, ax ) + 0.75 * ( mac2.r - 0.5 ) + 0.5 * ( mac3.g - 0.5 ) ) * 5.0 + 0.5, 0.0, 1.0 );
        molhado = max( molhado, smoothstep( 0.1, 0.4, a ) ) * ( 1.0 - cob );
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.50, 0.51, 0.54 ), molhado );
        // neve pisada: lisa e cinza onde passam as rodas; no resto, revolvida em torrões, com areia e lama no meio
        float solta = 0.0;
        if ( cob > 0.0 ) {
          float torrao = texture2D( mapaMacro, vChao / 0.71 ).g, barro = smoothstep( 0.36, 0.66, 0.55 * texture2D( mapaMacro, vChao.yx / 13.0 ).b + 0.45 * mac3.r ); solta = cob * ( 1.0 - 0.85 * sulco );
          vec3 neve = mix( vec3( 0.75, 0.80, 0.88 ), vec3( 0.54, 0.57, 0.62 ), 0.8 * sulco ) * ( 0.86 + 0.18 * mac3.r + 0.1 * mac2.b );
          neve *= mix( vec3( 1.0 ), vec3( 0.86, 0.81, 0.73 ), 0.8 * barro ) * mix( 1.0, 0.66 + 0.66 * torrao, 0.25 + 0.75 * solta );
          diffuseColor.rgb = mix( diffuseColor.rgb, neve, cob );
        }`), 'normal_fragment_maps', `normal = normalize( mix( normal, vNormal, max( 0.75 * molhado, 0.6 * cob ) ) );
        if ( solta > 0.0 ) { vec2 nt = ( texture2D( normalRocha, vChao / 2.3 ).xy + texture2D( normalRocha, vChao.yx / 0.9 ).xy - 1.0 ) * solta; normal = normalize( normal + ( viewMatrix * vec4( nt.x, 0.0, nt.y, 0.0 ) ).xyz * 0.55 ); }`),
      'emissivemap_fragment', `float fres = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 4.0 );
        totalEmissiveRadiance += corCeu * fres * ( 0.38 * molhado + 0.05 * cob ) * min( 1.0, 1.15 * vColor.g );`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol;');
  };
  asfalto.customProgramCacheKey = () => 'turini-pista';
  // peças que recebem a sombra medida (atributo `tapa`) e, em cima (atributo `topo`), a neve
  const aoSol = (m, chave) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V} attribute float topo; varying float vTopo; varying vec3 vMundo;`), 'begin_vertex', 'vTapa = tapa; vTopo = topo; vMundo = position;');
      sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} ${NEVE_P} uniform sampler2D mapaMacro; varying float vTopo; varying vec3 vMundo;`), 'color_fragment', `
          vec3 mac = texture2D( mapaMacro, vec2( vMundo.x + vMundo.z, vMundo.y * 1.7 ) / 9.0 ).rgb, mac2 = texture2D( mapaMacro, vMundo.xz / 31.0 ).rgb;
          diffuseColor.rgb *= 0.74 + 0.5 * mac.r;
          float neve = vTopo * smoothstep( 0.0, 0.3, ( vMundo.y - linhaNeve ) / 230.0 + 0.6 * smoothstep( 0.2, 0.8, vTapa ) - 0.1 + ( mac2.g - 0.5 ) * 1.4 + ( mac.b - 0.5 ) * 0.7 );
          diffuseColor.rgb = mix( diffuseColor.rgb, ${chave === 'via' ? 'vec3( 0.64, 0.68, 0.74 ) * ( 0.84 + 0.3 * mac2.r )' : 'vec3( 0.82, 0.86, 0.92 )'}, neve );`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= ( 1.0 - smoothstep( 0.3, 0.7, vTapa ) ) * ganhoSol;');
    };
    m.customProgramCacheKey = () => 'turini-' + chave; m.userData.ganhoSol = true; return m;       // (já conta a sombra: ver luzDasPecas)
  };
  im.matMuro = aoSol(new THREE.MeshLambertMaterial({ map: T.muro, normalMap: T.muro.normal, normalScale: new THREE.Vector2(1, 1), vertexColors: true }), 'muro');
  im.matPedraMuro = aoSol(new THREE.MeshLambertMaterial({ map: T.rocha, normalMap: T.rocha.normal, vertexColors: true }), 'rocha');
  im.matCasa = aoSol(new THREE.MeshLambertMaterial({ map: T.casas, vertexColors: true }), 'casa');
  im.matTelha = aoSol(new THREE.MeshLambertMaterial({ map: T.telha, vertexColors: true }), 'telha');
  im.matChapa = aoSol(new THREE.MeshLambertMaterial({ map: T.chapa, vertexColors: true }), 'chapa');
  im.matPlaca = aoSol(new THREE.MeshLambertMaterial({ map: T.placas, vertexColors: true, alphaTest: 0.4 }), 'placa');
  im.matGelo = aoSol(new THREE.MeshLambertMaterial({ map: T.gelo, vertexColors: true, alphaTest: 0.42 }), 'gelo');
  im.matVia = aoSol(new THREE.MeshLambertMaterial({ map: T.cascalho, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -70 }), 'via');
  im.matNeve = aoSol(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'neve');
  im.matFerro = aoSol(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'ferro');
  // plantas e pedras soltas: o sol só pega acima da sombra naquele lugar (`sombra`, em m do chão)
  const plantaAoSol = (m, chave, antes) => {
    m.onBeforeCompile = (sh) => {
      antes?.(sh); Object.assign(sh.uniforms, im.uSol);
      sh.vertexShader = depois(depois(sh.vertexShader, 'common', 'attribute float sombra; varying float vAcima;'), 'begin_vertex', `vAcima = 9.0;
        #ifdef USE_INSTANCING
          vAcima = position.y * length( instanceMatrix[ 1 ].xyz ) - sombra;
        #endif`);
      sh.fragmentShader = depois(depois(sh.fragmentShader, 'common', 'uniform float ganhoSol; varying float vAcima;'), 'lights_fragment_end', 'reflectedLight.directDiffuse *= smoothstep( -0.7, 0.5, vAcima ) * ganhoSol;');
    };
    m.customProgramCacheKey = () => 'turini-' + chave; return m;
  };
  // os galhos finos somem quando a imagem é reduzida: de longe a copa pesa mais, e a cor perde o preto dos pontos vazios
  const deLonge = (sh) => { base.arvore.onBeforeCompile(sh); sh.fragmentShader = depois(sh.fragmentShader, 'map_fragment', `
      vec2 tex = vMapUv * vec2( ${T.arvores.image.width}.0, ${T.arvores.image.height}.0 ); vec2 ta = dFdx( tex ), tb = dFdy( tex );
      float nivel = max( 0.0, 0.5 * log2( max( dot( ta, ta ), dot( tb, tb ) ) ) ), cela = exp2( ceil( nivel ) ), longe = smoothstep( 0.4, 2.2, nivel );
      vec2 grade = floor( tex / cela ); float sorte = fract( sin( dot( grade, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      diffuseColor.rgb *= ( 1.0 - 0.18 * longe ) / max( diffuseColor.a, 0.15 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.32, 0.5, 0.18 ) ) ) * vec3( 1.02, 1.0, 0.97 ), 0.4 * longe );
      diffuseColor.a = mix( diffuseColor.a, diffuseColor.a * 1.5 + 0.38 - 0.62 * sorte - 0.06, longe );`); };
  const arvore = plantaAoSol(new THREE.MeshLambertMaterial({ map: T.arvores, alphaTest: 0.38 }), 'arvore', deLonge), capim = plantaAoSol(new THREE.MeshLambertMaterial({ map: T.capim, alphaTest: 0.4 }), 'capim'), pedra = plantaAoSol(new THREE.MeshLambertMaterial({ map: T.rocha, vertexColors: true }), 'pedra');
  arvore.userData.sombra = capim.userData.sombra = 7; pedra.userData.sombra = 5;       // onde está a altura da sombra em cada item da lista
  return { ...base, terreno, asfalto, arvore, capim, pedra };
}

// ---------- as montanhas ----------

// O Mercantour nevado ao norte e os morros até o mar ao sul (ver `serra` em orme.js): mata escura embaixo, neve em cima, mais baixa na face norte
function montanhas(im, est) {
  return serra(im, est, SOL, (c, y, luz, r, n1, n) => {
    const alt = y + est.altitudeLargada, neve = smoothstep(1250, 1750, alt + 260 * Math.max(0, -n.z) + 150 * n1), mato = 0.86 + 0.2 * n1;
    c.setRGB((0.115 + 0.55 * neve) * luz * mato, (0.115 + 0.585 * neve) * luz * mato, (0.085 + 0.68 * neve) * luz * mato);
  });
}

function pecas(im, est) {
  const A = est.fotoPerto, U = im.uPerto; U.temPerto.value = 0; im.uTurini.linhaNeve.value = LINHA - est.altitudeLargada;
  if (A) {
    U.areaPerto.value.set(A.x0, A.z0, A.w, A.h);
    if (U.mapaPerto.value) U.temPerto.value = 1;
    else new THREE.TextureLoader().load(`dados/estagios/${est.id}_perto.jpg`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; U.mapaPerto.value = t; U.temPerto.value = 1; });
  }
  return [...paredes(im, est), ...lugares(im, est), ...(est.longe ? [montanhas(im, est)] : [])];
}

// ---------- o lugar ----------

export const TURINI = {
  tema: { horizonte: 0xc9d6e2, zenite: 0x4d7fb8, neblina: [90, 450], real: [300, 8200], ceu: 0xe4eaf0, chao: 0x5a5348, hemi: 1.25, sol: 0xffecd0,
    solI: 2.3, dirSol: SOL, foto: 1.0, longe: 0x4d4a3c, poeira: 0xcfd6de, poeiraOp: 0.2, montanhas: false, seco: [1, 1, 1], estacas: false,
    nuvens: { cor: 0xffffff, op: 0.8, quantas: 7, cumulo: false } },
  texturas: () => ({ ...texturasTurini(), casas: texCasas(), telha: texTelhas(), chapa: texChapa(), placas: texPlacas() }),
  materiais,
  luz: luzDasPecas,
  semBeira: true, ateABorda: true, sombraLonge: true, ralo: 330,
  // rente à pista, folhas e terra caídas do barranco; `m` diz quanto de mata há em cima (segura parte da neve)
  chao(est, i, d, x, y, z, n1, n2, q) {
    const e = Math.abs(d) - est.larg[i] / 2, v = 1 - 0.2 * (1 - smoothstep(0, 0.8, e));
    q.m = 0.5; q.r = v * 1.02; q.g = v; q.b = v * 0.97; q.sem = 0.55 * (1 - smoothstep(1.5, 12, e));
  },
  longe(est, x, z, alt, incl, n1, n2, q) { q.m = est.mataSuave(x, z); q.r = q.g = q.b = 1; q.foto = 1; },
  // `gasto`: 1 na M70, que tem as linhas pintadas; nos caminhos de baixo, não. Dentro do túnel, só a claridade das bocas
  pista(est, s, u, q) {
    const T = est.tunel, S = noTracado(est, s), v = (S < M70 ? 0.9 : 1.05) * (T && s > T.a && s < T.b ? 0.14 + 0.6 * Math.exp(-Math.min(s - T.a, T.b - s) / 6.5) : 1);
    q.r = q.g = q.b = v; q.gasto = S < M70 ? 0 : 1; q.desvio = 0;
  },
  faixaCentral: () => [],
  plantas: mata,
  pecas,
};
