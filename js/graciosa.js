// Estrada da Graciosa (PR-410, Paraná): a subida da Serra do Mar, do Rio Mãe Catira ao Portal, no planalto, pelo paralelepípedo e pelo
// asfalto velho, dentro da Mata Atlântica. Aqui ficam a luz, o chão, a pista e as montanhas; a mata está em graciosa_mata.js e as pontes,
// as muretas, o Portal, os recantos e o público em graciosa_obras.js. As medidas vêm de ferramentas/graciosa.py.
import * as THREE from 'three';
import { smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { texturasGraciosa, prepararGraciosa, soltarGraciosa } from './texturas_graciosa.js';
import { depois, luzDasPecas } from './suecia.js';
import { serra } from './orme.js';
import { mata } from './graciosa_mata.js';
import { obras } from './graciosa_obras.js';

export const SOL = [0.5374, 0.7314, -0.4199];     // rumo 52°, 47° acima do horizonte: o mesmo da sombra medida (o sol daqui anda pelo norte)
export const PLANALTO = 11350;                    // onde a subida acaba e começa o planalto, em m do traçado de ida
// distância até a pista, contada até 60 m
export function ateAPista(est, x, z) {
  est._indexar(); const C = est._celulas, cx = Math.floor(x / 20), cz = Math.floor(z / 20); let V = est._porPerto;
  if (!V) { V = est._porPerto = new Set(); for (const c of C.keys()) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) V.add(c + a * 65536 + b); }
  if (!V.has(cx * 65536 + cz)) return 60;
  let m = 3600; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const j of C.get((cx + a) * 65536 + cz + b) || []) m = Math.min(m, (x - est.px[j]) ** 2 + (z - est.pz[j]) ** 2);
  return Math.sqrt(m);
}
export const noTracado = (est, s) => (est.invertido ? est.n - 1 - s : s);

// ---------- materiais ----------

const SOMBRA_V = 'attribute float tapa; varying float vTapa;', SOMBRA_P = `uniform float ganhoSol; uniform sampler2D mapaMacro; varying float vTapa;
  // o sol que passa entre as folhas: manchas redondas, com a beira mole, só onde a sombra é de copa; de longe, a média delas
  float solNoChao( vec2 p, float tapa, float dl ) {
    float a = texture2D( mapaMacro, p / 5.3 ).g, b = texture2D( mapaMacro, p.yx / 1.9 + 0.3 ).r, sombra = smoothstep( 0.3, 0.7, tapa + ( a - 0.5 ) * 0.6 );
    float furo = mix( smoothstep( 0.56, 0.70, a * 0.45 + b * 0.62 ), 0.28, smoothstep( 16.0, 60.0, dl ) );
    return 1.0 - sombra * ( 1.0 - 0.85 * furo );
  }`;

function materiais(im, base) {
  const T = im.texTema.graciosa;
  const U = im.uGraciosa = { ...im.uSol, mapaMacro: { value: im.tex.macro }, mapaCopas: { value: T.copas }, mapaRocha: { value: T.rocha }, mapaFolhas: { value: T.terra }, tempo: { value: 0 } };
  // chão: relva roçada na beira, folhas caídas dentro da mata, pedra com musgo no corte; a mais de uns 40 m o terreno é o alto das copas
  const terreno = new THREE.MeshLambertMaterial({ map: T.grama, vertexColors: true });
  terreno.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, im.uFoto);
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V}
      attribute float mistura; attribute float foto; uniform vec4 areaFoto;
      varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec3 vMundo; varying vec3 vCima;`),
    'begin_vertex', `vTapa = tapa; vMistura = mistura; vFoto = foto; vCima = normal; vMundo = position;
      vUvFoto = vec2( ( position.x - areaFoto.x ) / areaFoto.z, 1.0 - ( position.z - areaFoto.y ) / areaFoto.w );`);
    sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P}
      uniform sampler2D mapaCopas; uniform sampler2D mapaRocha; uniform sampler2D mapaFolhas; uniform sampler2D mapaFoto; uniform float ganhoFoto;
      varying float vMistura; varying float vFoto; varying vec2 vUvFoto; varying vec3 vMundo; varying vec3 vCima;`)
      .replace('#include <map_fragment>', `float dl = length( vViewPosition ), copa = smoothstep( 0.86, 0.945, vFoto ) * smoothstep( 0.25, 0.6, vMistura ), luz = 1.0;
        vec3 mac = texture2D( mapaMacro, vMundo.xz / 121.0 ).rgb, chao = vec3( 0.0 );
        vec3 daFoto = ganhoFoto > 0.0 ? texture2D( mapaFoto, vUvFoto ).rgb * ganhoFoto : vec3( 0.05, 0.09, 0.03 );
        if ( copa < 1.0 ) {
          vec3 mac2 = texture2D( mapaMacro, vMundo.xz / 16.7 + 0.4 ).rgb; vec3 N = normalize( vCima );
          // relva: duas leituras, a de perto e uma maior, que não deixa a repetição aparecer
          vec3 relva = mix( texture2D( map, vMundo.xz / 1.6 ).rgb, texture2D( map, mat2( 0.8, -0.6, 0.6, 0.8 ) * vMundo.xz / 5.9 ).rgb, 0.25 + 0.5 * smoothstep( 8.0, 40.0, dl ) );
          relva *= mix( vec3( 1.05, 1.50, 1.15 ), vec3( 1.55, 1.72, 1.30 ), mac2.b ) * ( 0.82 + 0.4 * mac.g );
          vec3 folhas = mix( texture2D( mapaFolhas, vMundo.xz / 1.9 ).rgb, texture2D( mapaFolhas, mat2( 0.6, 0.8, -0.8, 0.6 ) * vMundo.xz / 6.7 ).rgb, 0.2 + 0.4 * smoothstep( 8.0, 40.0, dl ) ) * ( 1.1 + 0.5 * mac2.r );
          float m = smoothstep( 0.3, 0.7, vMistura + ( mac2.r - 0.5 ) * 0.55 + ( dot( folhas, vec3( 0.33 ) ) - dot( relva, vec3( 0.33 ) ) ) * 0.9 );
          chao = mix( relva, folhas, m );
          // no corte, a pedra e a terra molhada cobertas de musgo; lidas de lado, para não esticar
          vec3 Nf = normalize( cross( dFdx( vMundo ), dFdy( vMundo ) ) ); if ( abs( Nf.y ) < 0.5 ) N = Nf;        // (numa quina a normal lisa engana)
          float ing = 1.0 - smoothstep( 0.60, 0.84, abs( N.y ) + ( mac2.g - 0.5 ) * 0.3 );
          if ( ing > 0.0 ) {
            vec2 q = abs( N.x ) > abs( N.z ) ? vMundo.zy : vMundo.xy; vec3 r1 = texture2D( mapaRocha, q / 3.1 ).rgb, r2 = texture2D( mapaFolhas, q / 2.3 + 0.2 ).rgb;
            float nu = smoothstep( 0.42, 0.62, mac2.b * 0.6 + r1.g * 0.55 ), musgo = smoothstep( 0.35, 0.65, texture2D( mapaMacro, q / 2.7 ).g );
            vec3 rocha = mix( r2 * vec3( 1.25, 1.05, 0.85 ), r1 * vec3( 0.52, 0.50, 0.45 ), nu ); rocha = mix( rocha, vec3( 0.080, 0.150, 0.030 ) * ( 0.5 + 3.0 * r1.g ), musgo * 0.8 );
            chao = mix( chao, rocha, ing );
          }
          // nos campos e quintais do planalto a cor é a do satélite
          chao = mix( chao, daFoto * ( 0.55 + 0.45 * relva.g / 0.16 ), smoothstep( 0.8, 0.95, vFoto ) * ( 1.0 - ing ) );
          luz = solNoChao( vMundo.xz, vTapa, dl );
        }
        if ( copa > 0.0 ) {
          // o alto da mata: copas vistas de cima, com a luz do sol já nelas, em dois tamanhos que se alternam; de longe só a cor do satélite
          vec2 p = vMundo.xz; float troca = smoothstep( 0.42, 0.58, mac.r ), lado = 1.0 - smoothstep( 0.45, 0.8, normalize( vCima ).y );
          if ( lado > 0.5 ) p = vec2( abs( vCima.x ) > abs( vCima.z ) ? vMundo.z : vMundo.x, vMundo.y * 0.8 ) * 1.3;
          vec3 c = mix( texture2D( mapaCopas, p / 64.0 ).rgb, texture2D( mapaCopas, mat2( 0.31, -0.95, 0.95, 0.31 ) * p / 83.0 + 0.37 ).rgb, troca ) / vec3( 0.034, 0.061, 0.0145 );
          c = mix( c, vec3( dot( c, vec3( 0.3, 0.5, 0.2 ) ) ), 0.35 ); vec3 alto = daFoto * vec3( 1.12, 1.18, 0.86 ) * mix( c, vec3( 1.0 ), 0.12 + 0.33 * smoothstep( 150.0, 700.0, dl ) + 0.25 * smoothstep( 700.0, 3500.0, dl ) ) * ( 0.8 + 0.42 * mac.g ) * mix( 1.0, 0.42, lado ) * mix( 0.60, 0.74, smoothstep( 60.0, 900.0, dl ) ) * mix( vec3( 1.0 ), vec3( 0.86, 0.90, 1.12 ), smoothstep( 200.0, 2500.0, dl ) );
          chao = mix( chao, alto, copa ); luz = mix( luz, 1.0, copa );
        }
        diffuseColor.rgb *= chao;`), 'normal_fragment_maps', 'normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), 0.5 * copa ) );        // (as folhas espalham a luz: a encosta contra o sol não fica preta)'), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol;');
  };
  terreno.customProgramCacheKey = () => 'graciosa-terreno';

  // pista: o paralelepípedo em fiadas atravessadas e o asfalto velho, remendado; folhas caídas na beira, a faixa amarela gasta e, na
  // sombra, a pedra que não seca e reflete o céu
  const pista = (pedra) => {
    const t = pedra ? T.cascalho : T.betume, m = new THREE.MeshLambertMaterial({ map: t, normalMap: t.normal, normalScale: new THREE.Vector2(pedra ? 1.15 : 0.7, pedra ? 1.15 : 0.7), vertexColors: true });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { corCeu: { value: new THREE.Color(0xa9c3dc) } });
      sh.vertexShader = depois(depois(depois(sh.vertexShader, 'common', `${SOMBRA_V} attribute vec4 inverno; attribute float gasto; varying vec4 vInverno; varying vec2 vChao; varying vec2 vPista; varying float vMeia;`),
        'uv_vertex', `vPista = vec2( inverno.w, uv.y * 7.0 ); vMapUv = vNormalMapUv = vPista / ${pedra ? '1.95' : '3.4'};`), 'begin_vertex', 'vTapa = tapa; vInverno = inverno; vChao = position.xz; vMeia = gasto;');
      sh.fragmentShader = depois(depois(depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} uniform sampler2D mapaFolhas; uniform vec3 corCeu; varying vec4 vInverno; varying vec2 vChao; varying vec2 vPista; varying float vMeia;`), 'map_fragment', `
          vec3 mac = texture2D( mapaMacro, vChao / 37.0 ).rgb, mac2 = texture2D( mapaMacro, vChao / 7.7 + 0.3 ).rgb, mac3 = texture2D( mapaMacro, vChao / 2.1 ).rgb;
          float luz = solNoChao( vChao, vTapa, 0.6 * length( vViewPosition ) ), ax = abs( vPista.x ), beira = vMeia - ax, roda = 1.0 - smoothstep( 0.2, 0.62, abs( abs( vInverno.z ) - 0.82 ) ), claro = dot( diffuseColor.rgb, vec3( 0.33 ) );
          ${pedra ? `// pedras cinza-claras, mais escuras e verdes onde não passa roda; limo nas juntas
          diffuseColor.rgb *= vec3( 0.86, 0.84, 0.80 ) * ( 0.70 + 0.36 * mac.g + 0.26 * mac2.b ) * ( 0.92 + 0.14 * roda );
          float limo = ( 1.0 - 0.75 * roda ) * smoothstep( 0.40, 0.66, mac2.r * 0.6 + mac3.g * 0.4 + 0.2 * smoothstep( 1.4, 0.1, beira ) ) * ( 1.0 - smoothstep( 0.10, 0.30, claro ) * 0.6 );
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.50, 0.62, 0.30 ), limo * 0.85 );` : `// asfalto roxo-acinzentado, com remendos mais escuros e as trilhas polidas
          float remendo = smoothstep( 0.60, 0.63, texture2D( mapaMacro, floor( vPista * vec2( 0.31, 0.11 ) ) * 0.173 + 0.11 ).r ) * step( 0.5, mac.b );
          diffuseColor.rgb *= vec3( 0.66, 0.615, 0.655 ) * ( 0.78 + 0.3 * mac.g + 0.18 * mac2.b ) * ( 0.94 + 0.12 * roda ) * ( 1.0 - 0.28 * remendo );`}
          // a faixa do meio, amarela, e as da beira do asfalto, brancas, gastas pelos pneus
          float gasta = smoothstep( ${pedra ? '0.40, 0.66' : '0.30, 0.62'}, mac3.b * 0.55 + mac2.r * 0.35 + claro * ${pedra ? '0.6' : '0.2'} ), risca = 1.0 - smoothstep( 0.045, 0.062, ax );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.40, 0.045 ) * ( 0.75 + 0.6 * claro ), risca * gasta * ${pedra ? '0.72' : '0.85'} );
          ${pedra ? '' : 'float lateral = 1.0 - smoothstep( 0.045, 0.065, abs( beira - 0.28 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.55, 0.55, 0.52 ), lateral * gasta * 0.7 );'}
          float molhado = smoothstep( 0.4, 0.66, vInverno.x + ( mac.r - 0.5 ) * 0.7 + ( mac2.g - 0.5 ) * 0.3 );
          diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.50, 0.51, 0.53 ), molhado );
          // folhas caídas: um cordão na beira, mais largo debaixo das copas, e umas poucas no meio, fora das trilhas
          float junto = smoothstep( 0.75 + 0.6 * vTapa * mac.b, 0.0, beira + ( mac3.g - 0.5 ) * 0.9 + ( mac2.r - 0.5 ) * 0.7 ), solta = smoothstep( 0.52, 0.80, mac2.b * 0.6 + mac3.r * 0.4 + 0.12 * vTapa ) * ( 1.0 - 0.8 * roda );
          vec3 folha = texture2D( mapaFolhas, vChao / 1.7 ).rgb; float brilho = dot( folha, vec3( 0.33 ) ), cobre = max( clamp( junto * 1.5 - ( 1.0 - smoothstep( 0.012, 0.055, brilho ) ) * 0.8, 0.0, 1.0 ), smoothstep( 0.0, 0.012, brilho - mix( 0.19, 0.085, solta ) ) * step( 0.08, solta ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, folha * vec3( 1.7, 1.45, 1.1 ) * ( 0.8 + 0.5 * mac2.b ), cobre * 0.92 );`), 'normal_fragment_maps', 'normal = normalize( mix( normal, vNormal, max( 0.6 * molhado, 0.7 * cobre ) ) );'),
        'emissivemap_fragment', `float fres = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 4.0 );
          totalEmissiveRadiance += corCeu * fres * ( ${pedra ? '0.05' : '0.03'} + 0.30 * molhado ) * ( 1.0 - cobre ) * ( 1.0 - 0.7 * vTapa );`), 'lights_fragment_end', 'reflectedLight.directDiffuse *= luz * ganhoSol; reflectedLight.indirectDiffuse *= 1.0 - 0.32 * vTapa;');
    };
    m.customProgramCacheKey = () => 'graciosa-pista-' + pedra; return m;
  };

  // peças que recebem a sombra medida (atributo `tapa`); `topo`: 1 em cima, onde junta musgo
  const aoSol = (m, chave) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = depois(depois(sh.vertexShader, 'common', `${SOMBRA_V} attribute float topo; varying float vTopo; varying vec3 vMundo;`), 'begin_vertex', 'vTapa = tapa; vTopo = topo; vMundo = position;');
      sh.fragmentShader = depois(depois(depois(sh.fragmentShader, 'common', `${SOMBRA_P} varying float vTopo; varying vec3 vMundo;`), 'color_fragment', `
          vec3 mac = texture2D( mapaMacro, vec2( vMundo.x + vMundo.z, vMundo.y * 1.7 ) / 9.0 ).rgb; diffuseColor.rgb *= 0.74 + 0.5 * mac.r;
          float musgo = vTopo * smoothstep( 0.34, 0.6, mac.g * 0.6 + texture2D( mapaMacro, vMundo.xz / 1.3 + vMundo.y ).b * 0.4 + 0.12 * vTapa ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.12, 0.022 ) * ( 0.7 + 1.1 * mac.b ), musgo * 0.85 );`),
      'lights_fragment_end', 'reflectedLight.directDiffuse *= solNoChao( vMundo.xz + vMundo.y, vTapa, length( vViewPosition ) ) * ganhoSol; reflectedLight.indirectDiffuse *= 1.0 - 0.3 * vTapa;');
    };
    m.customProgramCacheKey = () => 'graciosa-' + chave; m.userData.ganhoSol = true; return m;       // (já conta a sombra: ver luzDasPecas)
  };
  const lisa = { vertexColors: true }; im.pecaAoSol = aoSol;
  im.matMuro = aoSol(new THREE.MeshLambertMaterial({ map: T.muro, ...lisa }), 'muro');
  im.matPortal = aoSol(new THREE.MeshLambertMaterial({ map: T.portal, ...lisa }), 'portal');
  im.matTelha = aoSol(new THREE.MeshLambertMaterial({ map: T.telha, ...lisa }), 'telha');
  im.matPedraSolta = aoSol(new THREE.MeshLambertMaterial({ map: T.rocha, ...lisa }), 'rocha');
  im.matLisa = aoSol(new THREE.MeshLambertMaterial({ ...lisa, side: THREE.DoubleSide }), 'lisa');
  im.matPatio = aoSol(new THREE.MeshLambertMaterial({ map: T.cascalho, ...lisa, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 'patio');
  return { ...base, terreno, asfalto: pista(false), cascalho: pista(true), arvore: base.arvore, capim: base.capim, pedra: base.pedra };
}

// ---------- as montanhas ----------

// O Marumbi e o Ibitiraquire, cobertos de mata quase até o cume, e a planície do litoral até a baía
function montanhas(im, est) {
  return serra(im, est, SOL, (c, y, luz, r, n1) => {
    const alt = y + est.altitudeLargada, campo = smoothstep(1350, 1750, alt + 160 * n1), mar = alt < 2 && r > 14000 ? 1 : 0, v = 0.88 + 0.2 * n1;
    if (mar) c.setRGB(0.20, 0.27, 0.31); else c.setRGB((0.058 + 0.075 * campo) * luz * v * 1.25, (0.098 + 0.05 * campo) * luz * v * 1.25, (0.040 + 0.03 * campo) * luz * v * 1.25);
  });
}

function pecas(im, est) {
  im.animado.push((dt) => { im.uGraciosa.tempo.value = (im.uGraciosa.tempo.value + dt) % 1000; });
  return [...obras(im, est), ...(est.longe ? [montanhas(im, est)] : [])];
}

// ---------- o lugar ----------

export const GRACIOSA = {
  tema: { horizonte: 0xc4d7e6, zenite: 0x3f7fc4, neblina: [90, 450], real: [250, 9500], ceu: 0xdfeaf2, chao: 0x44502c, hemi: 1.55, sol: 0xfff0d2,
    solI: 3.1, dirSol: SOL, foto: 1.0, longe: 0x3f5a35, poeira: 0xc9c4b6, poeiraOp: 0.12, montanhas: false, seco: [1, 1, 1], estacas: false,
    nuvens: { cor: 0xffffff, op: 0.92, quantas: 9, cumulo: true } },
  preparar: prepararGraciosa, solta: soltarGraciosa, texturas: texturasGraciosa,
  materiais,
  luz: luzDasPecas,
  semBeira: true, ateABorda: true, ralo: 240,
  // `m`: 0 relva, 1 folhas caídas; a relva roçada acaba onde a mata começa, e debaixo de copa fechada nem ela há
  chao(est, i, d, x, y, z, n1, n2, q) {
    const e = Math.abs(d) - est.larg[i] / 2, alto = smoothstep(PLANALTO - 300, PLANALTO + 900, noTracado(est, i)), sombra = smoothstep(0, 5, est.sombraEm(i, d)), mata = est.mataSuave(x, z);
    const beira = 2.2 + 1.6 * alto + 1.3 * n1, dentro = smoothstep(beira, beira + 2.4, e) * (1 - 0.55 * alto * (1 - mata));
    q.m = e > 24 ? mata : Math.min(1, 0.55 * dentro + 0.24 * sombra * (1 - 0.4 * alto) + 0.12 * n2); q.sem = 1 - smoothstep(15, 30, e);
    const v = 1 - 0.22 * (1 - smoothstep(0, 0.7, e)); q.r = v * 1.02; q.g = v; q.b = v * 0.97;
  },
  // `foto` acima de 0,86: o alto das copas. Por dentro das curvas esta grade chega perto da pista, e ali ela é o chão da mata; uma
  // encosta é sempre mata, mesmo onde o mapa de 60 m não a mostra
  longe(est, x, z, alt, incl, n1, n2, q) { q.m = Math.max(est.mataSuave(x, z), smoothstep(0.35, 0.7, incl)); q.r = q.g = q.b = 1; const e = smoothstep(0.45, 0.8, incl); q.foto = 0.5 + 0.5 * smoothstep(27 - 9 * e, 43 - 14 * e, ateAPista(est, x, z)); },
  // `gasto` leva a meia largura da pista, para as faixas e as folhas da beira
  pista(est, s, u, q) { q.r = q.g = q.b = 1; q.gasto = est.larg[Math.min(est.n - 1, Math.floor(s))] / 2; q.desvio = 0; },
  faixaCentral: () => [],
  plantas: mata,
  pecas,
};
