// Imagem: estrada e terreno com texturas desenhadas pelo próprio jogo (nada é
// baixado), pinheiros e capim em billboards, pedras, céu com nuvens e
// montanhas, o carro, a sombra dele e as câmeras. Tudo leve de propósito: o
// esforço do aparelho vai para a física.

import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { criarImpreza, criarReflexo } from './modelo.js';
import { criarCabine, lerLuzAssada } from './cabine.js';
import { Garagem } from './garagem.js';
import * as TX from './texturas.js';
import { montarBeira } from './beira.js';
import { ALCANCE_PENAS } from './penas.js';
import { LUGARES } from './lugares.js';

const HORIZONTE = 0xc9d8e6;
const DIR_SOL = new THREE.Vector3(0.4, 1, 0.3);
// Céu, luz, névoa e cores de cada tema: misto (mata fria e úmida), Grécia (verão
// seco: céu mais fundo, horizonte com bruma quente, sol forte, poeira clara) e Gales
// (outono nublado: luz difusa e sem direção forte, bruma nos morros, quase sem poeira)
const VISUAL = {
  misto: { horizonte: 0xc9d8e6, zenite: 0x5b8ccc, neblina: [80, 430], ceu: 0xdfe8f2, chao: 0x4a4030, hemi: 1.25, sol: 0xfff2dd,
    solI: 1.6, longe: 0x33412a, poeira: 0xb8a586, poeiraOp: 0.5, montanhas: null, seco: [1.18, 1.07, 0.7] },
  grecia: { horizonte: 0xe0dacb, zenite: 0x3c7bd0, neblina: [95, 470], ceu: 0xf2eee4, chao: 0x6e5c40, hemi: 1.2, sol: 0xfff1d6,
    solI: 2.0, foto: 1.15, rocha: [1.16, 1.12, 1.02], longe: 0x8f7d5a, poeira: 0xd8caa8, poeiraOp: 0.6, montanhas: [[184, 176, 166], [156, 144, 124], [128, 116, 90]], seco: [1.05, 1.02, 0.94] },
  gales: { horizonte: 0xc4cbce, zenite: 0x8b98a3, neblina: [80, 430], real: [140, 4200], ceu: 0xdde4e8, chao: 0x4b4a3c, hemi: 1.75, sol: 0xfff6ea,
    solI: 0.75, foto: 1.45, longe: 0x54603f, poeira: 0xa9a59b, poeiraOp: 0.2, montanhas: [[150, 160, 166], [116, 128, 128], [78, 92, 80]], seco: [1.16, 1.05, 0.88],
    nuvens: { cor: 0xc9d0d5, op: 0.85, quantas: 13 } },
  // Finlândia: a floresta de Gales no verão, com sol, céu azul e cascalho claro que levanta poeira
  finlandia: { horizonte: 0xcfdde8, zenite: 0x4f8ccf, neblina: [90, 450], real: [250, 6000], ceu: 0xe4edf5, chao: 0x55543c, hemi: 1.35, sol: 0xfff0d4,
    solI: 1.75, foto: 1.4, longe: 0x48603a, poeira: 0xc4b79c, poeiraOp: 0.45, montanhas: [[150, 168, 184], [108, 130, 134], [70, 94, 76]], seco: [0.98, 1.04, 0.8],
    cascalho: [1.3, 1.22, 1.1] },
  // Nova Zelândia: fim de verão no litoral, pasto verde, ar limpo e úmido
  zelandia: { horizonte: 0xcddbe4, zenite: 0x4a87c6, neblina: [90, 450], real: [300, 7000], ceu: 0xe6eef4, chao: 0x5a5a3e, hemi: 1.35, sol: 0xfff3dc,
    solI: 1.7, foto: 1.4, longe: 0x64783f, poeira: 0xc9bda2, poeiraOp: 0.42, montanhas: [[150, 170, 182], [112, 136, 130], [84, 108, 72]], seco: [1.2, 1.06, 0.82],
    longeTinta: [0.44, 0.54, 0.44] },
  // Whaanga Coast: a costa oeste na época do rali (primavera): capim verde, o mar de Tasman de
  // um lado, sem serra desenhada no horizonte (o Karioi e os morros são os do relevo), ar limpo
  // até bem longe e o céu de sol entre nuvens grandes que os vídeos do trecho mostram
  whaanga: { horizonte: 0xd3dde4, zenite: 0x5389c2, neblina: [90, 450], real: [400, 8200], ceu: 0xe8eef3, chao: 0x56603c, hemi: 1.4, sol: 0xfff4e0,
    solI: 1.65, foto: 1.4, longe: 0x64783f, poeira: 0xc9bda2, poeiraOp: 0.42, montanhas: false, seco: [1.06, 1.03, 0.9],
    longeTinta: [0.44, 0.54, 0.44], costa: true, nuvens: { cor: 0xffffff, op: 0.96, quantas: 10, cumulo: true } },
  // Pikes Peak: ar fino da montanha, céu fundo, sol duro e os cúmulos da tarde. A foto do chão já
  // vem com a mata escura (longeTinta quase não mexe); a neve de junho vem à parte, no mapa do
  // estágio. Sem serra desenhada no horizonte: do alto vê-se por cima de tudo em volta, até a
  // planície na névoa (bruma: a cor do céu abaixo do horizonte)
  pikes: { horizonte: 0xc9d9e8, zenite: 0x2a66b4, neblina: [95, 470], real: [500, 9000], ceu: 0xdfe9f6, chao: 0x6e5a4a, hemi: 1.1, sol: 0xfff4e2,
    solI: 2.1, foto: 1.12, rocha: [1.42, 1.17, 1.0], longe: 0x8a8468, poeira: 0xd8bea4, poeiraOp: 0.6, montanhas: false, seco: [1.08, 0.98, 0.86],
    longeTinta: [0.86, 0.93, 0.86], bruma: 0xa9b2ae, nuvens: { cor: 0xffffff, op: 0.95, quantas: 8, cumulo: true } },
  // El Cóndor: planalto a 2.000 m no outono, ar limpo, serras azuladas ao longe, terra rosada
  condor: { horizonte: 0xcbd7e2, zenite: 0x3f7cc4, neblina: [95, 470], real: [450, 9000], ceu: 0xe4ebf3, chao: 0x6e5a44, hemi: 1.15, sol: 0xffeed2,
    solI: 2.15, foto: 1.25, rocha: [1, 0.97, 0.9], longe: 0x85785a, poeira: 0xcfae90, poeiraOp: 0.65, montanhas: [[138, 156, 180], [112, 128, 144], [104, 108, 98]], serra: true, seco: [1.05, 1.0, 0.9] },
};
const TEXTURAS = { condor: 'texturasCondor', gales: 'texturasGales', finlandia: 'texturasGales', zelandia: 'texturasZelandia', whaanga: 'texturasWhaanga', pikes: 'texturasPikes' };
for (const k of Object.keys(LUGARES)) VISUAL[k] = LUGARES[k].tema;
const PASSO = 2;          // metros entre seções da malha da estrada
const OFS_GRECIA = [0, 0.5, 1.0, 1.6, 2.3, 3.1, 4.1, 5.4, 7, 9.5, 13, 19, 28, 42];
const OFS_REAL = [...OFS_GRECIA, 62, 90, 125];
// com o relevo a laser, mais pontos onde ficam a valeta e o barranco medidos
const OFS_LASER = [0, 0.35, 0.8, 1.4, 2.1, 3, 4, 5.3, 7, 9.5, 13, 18, 25, 36, 52, 75, 100, 125];
// na neve, o desenho do banco: o pé, a frente, a crista e a volta até a neve da mata
const OFS_NEVE = [0, 0.18, 0.42, 0.72, 1.1, 1.6, 2.3, 3.3, 4.8, 7, 10, 14, 20, 30, 45, 65, 90, 125];
const OFS_MEDIDOS = 24;   // pontos de cada lado onde eles seguem o relevo medido (ver _ofsMedidos)
const COR_MAR = 0x4f7fa6;
// Mancha de pinhal no relevo ao redor das estradas de verdade (0 a 1): de longe o morro
// coberto de pinheiro é verde-escuro, não capim. 'p' é o peso dos pinheiros do estágio.
function floresta(x, z, p) {
  const n = 0.5 + 0.5 * (0.7 * ruido2(x / 420, z / 420, 23) + 0.3 * ruido2(x / 130, z / 130, 24));
  return smoothstep(0.66 - 0.4 * p, 0.8 - 0.4 * p, n);
}
const TINTA_FLORESTA = [0.46, 0.56, 0.36];
// Floresta plantada de Gales: talhões de idades diferentes, de centenas de metros. De 0 a
// 0,28 cortado há pouco, até 0,4 replantado (árvores de 2 a 5 m), daí para cima adulto.
function idadeTalhao(est, x, z) {
  if (est.arvores) return 0.5;   // as árvores são as do mapa: aqui só a sombra e o mato baixo de mata adulta
  return 0.5 + 0.5 * (0.8 * ruido2(x / 310, z / 310, 41) + 0.2 * ruido2(x / 85, z / 85, 42));
}
const TINTA_ABETO = [0.34, 0.5, 0.6];
// Quanto (0 a 1) o chão visto de longe tem cor de copa de árvore, e a cor
function copaDeLonge(est, x, z) {
  if (est.satelite) return 0;    // a foto já tem a cor da copa
  if (est.laser) return est.naMata(x, z) ? 0.8 + 0.15 * ruido2(x / 90, z / 90, 43) : 0.06;
  if (est.tema !== 'gales') return 0.8 * floresta(x, z, est.vegetacao.pinheiros ?? 0.3);
  return est.naMata(x, z) ? 0.12 + 0.83 * smoothstep(0.26, 0.42, idadeTalhao(est, x, z)) : 0;
}
// Até onde (m) cada tipo de instância é desenhado: além disso fica menor que um pixel
// ou some na neblina (a 10 m do chão uma pedra de 20 cm já não aparece a 150 m)
const _q = { m: 0, r: 1, g: 1, b: 1, sem: 0, foto: 1, gasto: 1, desvio: 0 };     // o que LUGARES[...].chao, .longe e .pista preenchem
const ALCANCE = { arvore: 1500, arvoreGales: 800, samambaia: 350, arbusto: 600, sombra: 160, capim: 160, pedrinha: 140, pedra: 500, faixa: 2500, relevoFino: 1600 };

// Cor média de uma textura desenhada em canvas, em luz linear
function corMedia(t) {
  if (t.userData.media) return t.userData.media;
  let c = t.image;
  if (!c.getContext) { c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').drawImage(t.image, 0, 0, 64, 64); }       // figura baixada, e não desenhada aqui
  const { width: w, height: h } = c, p = c.getContext('2d').getImageData(0, 0, w, h).data, s = [0, 0, 0];
  let n = 0;
  for (let k = 0; k < p.length; k += 4 * 7) { for (let c = 0; c < 3; c++) s[c] += (p[k + c] / 255) ** 2.2; n++; }
  return (t.userData.media = s.map((v) => v / n));
}

// Pseudoaleatório simples e repetível
function sorteio(semente) {
  let s = (Math.abs(Math.floor(semente)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// Dois planos cruzados, base em y = 0, com as duas faces na malha. Normais "de
// cone" (para fora do tronco e para cima: o lado do sol fica mais claro e a
// árvore ganha volume) ou todas para cima (capim, com a mesma luz do chão).
// `base`, `topo` e `v1` recortam o plano ao desenho (um trapézio da largura `base` embaixo
// à `topo` em cima, até a fração `v1` da altura da figura): a figura sai igual e a placa
// deixa de gastar pixels no vazio em volta de uma árvore em ponta.
function planosCruzados(w, h, u0, u1, cone, base = 1, topo = 1, v1 = 1) {
  const pos = [], nor = [], uv = [];
  for (const giro of [0, Math.PI / 2]) {
    const c = Math.cos(giro), sn = Math.sin(giro);
    const N = (x, y) => {
      if (!cone) return [0, 1, 0];
      const nx = x * c * 1.8 / w, nz = -x * sn * 1.8 / w, ny = 0.5 + 0.35 * y / h, l = Math.hypot(nx, ny, nz);
      return [nx / l, ny / l, nz / l];
    };
    const um = (u0 + u1) / 2, du = (u1 - u0) / 2, xb = w / 2 * base, xt = w / 2 * topo;
    const v = [[-xb, 0, um - du * base, 0], [xb, 0, um + du * base, 0], [xt, h * v1, um + du * topo, v1], [-xt, h * v1, um - du * topo, v1]];
    for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) {
      const [x, y, uu, vv] = v[k];
      pos.push(x * c, y, -x * sn); nor.push(...N(x, y)); uv.push(uu, vv);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

// A mesma geometria com mais um número por instância (o de ordem `k` do item): a altura da sombra da mata naquele lugar
function comSombra(geo, itens, k) {
  const g = new THREE.BufferGeometry();
  for (const n of Object.keys(geo.attributes)) g.setAttribute(n, geo.attributes[n]);
  g.setIndex(geo.index); g.setAttribute('sombra', new THREE.InstancedBufferAttribute(Float32Array.from(itens, (it) => it[k] || 0), 1));
  return g;
}

// Luz da cabine calculada de antemão (ferramentas/assar_luz.mjs). Se o arquivo faltar, a
// cabine usa a conta simples de luz e o jogo segue.
// Carros que não vêm no primeiro carregamento: o que baixar e as duas funções que montam cada um
const A_PARTE = {
  audi_s1_e2: () => Promise.all([import('./modelo_quattro.js'), import('./cabine_quattro.js')])
    .then(([a, b]) => [a.criarQuattro, b.criarCabineQuattro]),
  delta_integrale: () => Promise.all([import('./modelo_delta.js'), import('./cabine_delta.js')])
    .then(([a, b]) => [a.criarDelta, b.criarCabineDelta]),
};

const _luz = new Map();
function baixarLuz(idCarro) {
  if (globalThis.__assarLuz) return Promise.resolve(null);
  if (!_luz.has(idCarro)) {
    _luz.set(idCarro, fetch(`dados/luz/${idCarro}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => b && lerLuzAssada(b))
      .catch(() => null));
  }
  return _luz.get(idCarro);
}

// De longe, a mesma malha com menos triângulos: os vértices continuam os mesmos, só a lista de triângulos muda
function deLonge(malha, triangulos, troca) {
  const inteira = malha.geometry, simples = new THREE.BufferGeometry();
  for (const k of Object.keys(inteira.attributes)) simples.setAttribute(k, inteira.attributes[k]);
  simples.setIndex(triangulos); simples.boundingSphere = inteira.boundingSphere; Object.assign(malha.userData, { inteira, simples, troca });
}

export class Imagem {
  constructor(canvas, qualidade = 1.5) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.qualidade = qualidade;
    this.naGaragem = false; this.nitidezGaragem = 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualidade));
    this.renderer.setClearColor(HORIZONTE);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(HORIZONTE, 80, 430);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 520);
    this.camera.layers.enable(1);
    this.hemi = new THREE.HemisphereLight(0xdfe8f2, 0x4a4030, 1.25);
    this.scene.add(this.hemi);
    const sol = new THREE.DirectionalLight(0xfff2dd, 1.6);
    sol.position.copy(DIR_SOL);
    this.scene.add(sol);
    this.sol = sol;
    this.temaAtual = 'misto';

    // texturas: desenhadas uma vez na largada (cerca de meio segundo)
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const T = this.tex = {
      asfalto: TX.texAsfalto(), cascalho: TX.texCascalho(), grama: TX.texGrama(), terra: TX.texTerra(),
      arvores: TX.texArvores(), capim: TX.texCapim(), sombra: TX.texSombra(), macro: TX.texMacro(), rocha: TX.texRocha(),
      poeira: TX.texPoeira(),
    };
    for (const t of [T.asfalto, T.cascalho, T.grama, T.terra, T.asfalto.normal, T.cascalho.normal]) t.anisotropy = aniso;
    this.texTema = { misto: T };
    this.env = criarReflexo(this.renderer, DIR_SOL);
    this.dirSol = DIR_SOL;                       // para onde fica o sol; muda com o tema
    this.uSol = { ganhoSol: { value: 1 } };      // desfaz, no cenário, a sombra da mata que escurece o sol do carro (ver _luzNoCarro)
    this.luzCarro = 1;
    this.matComum = this.mat = this._materiais(); this.matDoTema = {};

    this.modoCamera = 0; // 0 perseguição, 1 capô, 2 cabine
    this.cam = { pos: new THREE.Vector3(), alvo: new THREE.Vector3(), rumo: new THREE.Vector3(1, 0, 0), iniciada: false };
    this._q = new THREE.Quaternion();
    this._qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
    // cabine: olhar 3 graus para baixo; cabeça como massa e mola presa ao carro
    this._qOlhar = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -3 * Math.PI / 180);
    this._cab = { ini: false, vAnt: new THREE.Vector3(), h: new THREE.Vector3(), hv: new THREE.Vector3(), f: new THREE.Vector3(),
      qi: new THREE.Quaternion(), qr: new THREE.Quaternion(), qt: new THREE.Quaternion(), fr: new THREE.Vector3() };
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._dica = { i: 0 };
    this.rolagem = 0;           // giro do celular (rad, horário) para a imagem nivelada
    this._chao = { y: 0, nx: 0, ny: 1, nz: 0, sup: '', grip: 1, s: 0, d: 0 };
    this.estagioGrupo = null;
    this._ceu(VISUAL.misto);
    // chão distante, por baixo de tudo, para não sobrar buraco além do terreno
    const chao = new THREE.Mesh(new THREE.CircleGeometry(470, 24), new THREE.MeshBasicMaterial({ color: VISUAL.misto.longe }));
    chao.rotation.x = -Math.PI / 2;
    this.chaoLonge = chao;
    this.scene.add(chao);
    this._criarSombra();
    this._poeira();
    this.redimensionar();
  }

  definirQualidade(q) {
    this.qualidade = q;
    this._nitidez();
  }

  // pontos por pixel: no estágio vale o ajuste de qualidade; na garagem, com um carro
  // só e nada mais na tela, sobra folga para a imagem ficar nítida
  _nitidez() {
    const r = Math.min(window.devicePixelRatio || 1, this.naGaragem ? this.nitidezGaragem : this.qualidade);
    if (this.renderer.getPixelRatio() !== r) this.renderer.setPixelRatio(r);
    this.redimensionar();
  }

  redimensionar() {
    const w = this.renderer.domElement.clientWidth || innerWidth;
    const h = this.renderer.domElement.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _materiais() {
    const T = this.tex;
    // terreno: mistura grama e terra conforme um atributo por vértice
    const terreno = new THREE.MeshLambertMaterial({ map: T.grama, vertexColors: true });
    this.uTerra = { value: T.terra };
    this.uFoto = { mapaFoto: { value: null }, areaFoto: { value: new THREE.Vector4(0, 0, 1, 1) }, ganhoFoto: { value: 0 },
      neveFoto: { value: 0 }, mapaNeve: { value: null }, areaNeve: { value: new THREE.Vector4(0, 0, 1, 1) },
      mediaGrama: { value: new THREE.Vector3(1, 1, 1) }, mediaTerra: { value: new THREE.Vector3(1, 1, 1) }, lisoLonge: { value: 0 } };
    this.uSeco = { value: new THREE.Vector3(...VISUAL.misto.seco) };
    terreno.onBeforeCompile = (sh) => {
      sh.uniforms.mapaTerra = this.uTerra;
      sh.uniforms.mapaMacro = { value: T.macro };
      sh.uniforms.fatorSeco = this.uSeco;
      Object.assign(sh.uniforms, this.uFoto);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float mistura;\nattribute float foto;\nuniform vec4 areaFoto;\nuniform vec4 areaNeve;\nvarying float vMistura;\nvarying float vFoto;\nvarying vec2 vUvFoto;\nvarying vec2 vUvNeve;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMistura = mistura;\nvFoto = foto;\nvUvFoto = vec2( ( position.x - areaFoto.x ) / areaFoto.z, 1.0 - ( position.z - areaFoto.y ) / areaFoto.w );\nvUvNeve = vec2( ( position.x - areaNeve.x ) / areaNeve.z, ( position.z - areaNeve.y ) / areaNeve.w );');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D mapaTerra;\nuniform sampler2D mapaMacro;\nuniform vec3 fatorSeco;\nuniform sampler2D mapaFoto;\nuniform vec3 mediaGrama;\nuniform vec3 mediaTerra;\nuniform float ganhoFoto;\nuniform float lisoLonge;\nuniform float neveFoto;\nuniform sampler2D mapaNeve;\nvarying float vMistura;\nvarying float vFoto;\nvarying vec2 vUvFoto;\nvarying vec2 vUvNeve;')
        .replace('#include <map_fragment>', `#ifdef USE_MAP
          // variação em duas escalas grandes (122 m e 634 m): tom, partes secas e
          // mistura de duas escalas da grama, para a repetição não aparecer
          vec3 mac = texture2D( mapaMacro, vMapUv * 0.037 ).rgb;
          vec3 mac2 = texture2D( mapaMacro, vMapUv * 0.0071 + vec2( 0.31, 0.57 ) ).rgb;
          vec2 uv2 = vMapUv * 0.37 + vec2( 0.13, 0.71 );
          float escala = smoothstep( 0.35, 0.65, mac.b ), dl = length( vViewPosition );
          // lisoLonge (Islândia): a segunda leitura muda de tamanho com a distância. De perto é miúda (o grão do musgo e do
          // gramado), no meio a ampliada e, de longe, as manchas da encosta; o peso é zero em cada troca
          if ( lisoLonge > 0.0 ) {
            if ( dl < 26.0 ) uv2 = vMapUv * 3.7 + vec2( 0.4, 0.2 ); else if ( dl > 110.0 ) uv2 = mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.066 + mac2.rg * 0.6;
            escala *= smoothstep( 26.0, 50.0, dl ) * ( 1.0 - smoothstep( 80.0, 110.0, dl ) );
          }
          vec4 segunda = texture2D( map, uv2 );
          vec4 corGrama = mix( texture2D( map, vMapUv ), segunda, escala );
          float seco = smoothstep( 0.5, 0.8, mac2.b * 0.7 + mac.g * 0.3 );
          corGrama.rgb *= mix( vec3( 1.0 ), fatorSeco, seco );
          vec4 corTerra = texture2D( mapaTerra, vMapUv * 0.8 );
          float brilho = mix( 0.84, 1.12, mac.r * 0.6 + mac2.g * 0.4 );
          float mt = clamp( vMistura, 0.0, 1.0 );
          if ( lisoLonge > 0.0 ) {
            // mistura negativa: gramado, sem as frestas do musgo; de longe tudo alisa, senão a textura repetida vira trama no morro
            float gramado = clamp( -1.4 * vMistura, 0.0, 1.0 );
            corGrama.rgb = mix( corGrama.rgb, mediaGrama, 0.7 * gramado );
            corGrama.rgb *= mix( vec3( 1.0 ), segunda.rgb / mediaGrama, ( 1.0 - smoothstep( 8.0, 26.0, dl ) ) * ( 0.45 + 0.15 * gramado ) );
            corGrama.rgb = mix( corGrama.rgb, mediaGrama, lisoLonge * smoothstep( 90.0, 420.0, dl ) );
          }
          vec4 corChao = mix( corGrama, corTerra, mt ) * brilho;
          // estrada de verdade: a cor vem da foto do satélite e a textura dá só o grão
          if ( ganhoFoto > 0.0 && ( vFoto > 0.0 || neveFoto > 0.0 ) ) {
            vec3 grao = clamp( corChao.rgb / mix( mediaGrama, mediaTerra, mt ), 0.45, 1.8 );
            vec3 daFoto = texture2D( mapaFoto, vUvFoto ).rgb;
            // neve (estágios com o mapa da fração coberta): mancha de borda viva onde a fração passa do ruído grande,
            // branca e fria, sem o grão do capim nem a tinta dos vértices, até junto da estrada
            float neve = 0.0;
            if ( neveFoto > 0.0 ) neve = smoothstep( -0.015, 0.015, texture2D( mapaNeve, vUvNeve ).r - clamp( ( mac.g - 0.52 ) * 2.6 + 0.5 + ( dot( grao, vec3( 0.333 ) ) - 1.0 ) * 0.07, 0.04, 0.97 ) );
            vec3 corFoto = max( daFoto * ganhoFoto, vec3( 0.075, 0.066, 0.036 ) ) * mix( vec3( dot( grao, vec3( 0.333 ) ) ), grao, 0.3 );
            if ( neve > 0.0 ) corFoto = mix( corFoto, vec3( 1.16, 1.22, 1.34 ) * ( 0.95 + 0.05 * dot( grao, vec3( 0.333 ) ) ) / max( vColor.rgb, vec3( 0.3 ) ), neve );
            // encosta vista de longe: manchas de musgo e de escória (a foto, com 10 m por ponto, sozinha sai borrada)
            if ( lisoLonge > 0.0 ) corFoto *= mix( vec3( 1.0 ), segunda.rgb / mediaGrama, lisoLonge * ( 0.3 + 0.7 * smoothstep( 0.38, 0.6, mac.g ) ) * smoothstep( 110.0, 260.0, dl ) * ( 1.0 - 0.6 * smoothstep( 800.0, 2400.0, dl ) ) );
            float pesoFoto = max( vFoto, neve );
            corChao.rgb = mix( corChao.rgb, corFoto, pesoFoto );
            // a neve na sombra não fica cinza: devolve a luz do céu, azulada
            totalEmissiveRadiance += vec3( 0.26, 0.3, 0.38 ) * ( neve * pesoFoto );
          }
          diffuseColor *= corChao;
        #endif`);
    };
    terreno.customProgramCacheKey = () => 'terreno-mistura';
    // árvores e capim com luz de verdade (normais de cone nas árvores), as duas faces na
    // própria malha para a normal não virar do avesso atrás. Dos dois planos cruzados, o que
    // fica quase de perfil para a câmera estreita até sumir: de perfil ele era uma tira
    // escura em pé no meio da copa.
    const arvore = new THREE.MeshLambertMaterial({ map: T.arvores, alphaTest: 0.42 });
    arvore.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 nPlano = abs( position.x ) > abs( position.z ) ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
          vec2 nMundo = normalize( ( mat3( modelMatrix ) * ( mat3( instanceMatrix ) * nPlano ) ).xz );
          vec2 ver = cameraPosition.xz - ( modelMatrix * instanceMatrix * vec4( 0.0, position.y, 0.0, 1.0 ) ).xz;
          transformed.xz *= smoothstep( 0.12, 0.45, abs( dot( nMundo, ver / max( length( ver ), 0.001 ) ) ) );
        #endif`);
    };
    arvore.customProgramCacheKey = () => 'arvore-perfil';
    return {
      terreno,
      asfalto: new THREE.MeshLambertMaterial({ map: T.asfalto, normalMap: T.asfalto.normal, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true }),
      cascalho: new THREE.MeshLambertMaterial({ map: T.cascalho, normalMap: T.cascalho.normal, normalScale: new THREE.Vector2(1.1, 1.1), vertexColors: true }),
      arvore,
      capim: new THREE.MeshLambertMaterial({ map: T.capim, alphaTest: 0.4 }),
      pedra: new THREE.MeshLambertMaterial({ map: T.rocha, vertexColors: true }),
      pena: this._materialPena(),
      tora: new THREE.MeshLambertMaterial({ map: T.rocha }),   // a textura entra com o tema de Gales
      sombraPe: new THREE.MeshBasicMaterial({ map: T.poeira, color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    };
  }

  // ---------- Céu: cúpula em degradê, montanhas com névoa na base e nuvens ----------
  _ceu(V) {
    const g = new THREE.Group();
    const R = 480;
    const geo = new THREE.SphereGeometry(R, ...(V.brilho ? [48, 28] : [24, 12])), sol = V.brilho ? new THREE.Vector3(...V.dirSol).normalize() : null, cs = new THREE.Color(V.brilho || 0), P = geo.attributes.position;
    const cz = new THREE.Color(V.zenite), ch = new THREE.Color(V.horizonte), c = new THREE.Color(), cores = [];
    // bruma: do alto da montanha vê-se abaixo do horizonte; ali o céu vira a cor da planície na névoa
    const cb = V.bruma ? new THREE.Color(V.bruma) : null;
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const y = geo.attributes.position.getY(i) / R;
      if (cb && y < 0) c.copy(ch).lerp(cb, Math.min(1, -y * 3.9)); else c.copy(ch).lerp(cz, Math.pow(Math.max(0, y), 0.5));
      if (sol) { const f = Math.max(0, (P.getX(i) * sol.x + P.getY(i) * sol.y + P.getZ(i) * sol.z) / R); c.lerp(cs, 0.35 * f * f * f + 0.55 * Math.pow(f, 14)); }     // sol baixo: o céu em volta dele é claro e quente
      cores.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
    const cupula = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    cupula.renderOrder = -3;
    g.add(cupula);
    if (sol) {
      const disco = new THREE.Mesh(new THREE.PlaneGeometry(230, 230), new THREE.MeshBasicMaterial({ map: TX.texSol(), transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
      disco.position.copy(sol).multiplyScalar(R * 0.96); disco.lookAt(0, 0, 0); disco.renderOrder = -2; g.add(disco);
    }
    if (V.montanhas !== false) {     // na costa não há serra no horizonte: é o mar; em Pikes Peak, tudo em volta é mais baixo
      const tm = TX.texMontanhas(1024, 256, V.horizonte, V.montanhas, V.serra);
      tm.repeat.set(3, 1);
      const anel = new THREE.Mesh(new THREE.CylinderGeometry(440, 440, 80, 48, 1, true),
        new THREE.MeshBasicMaterial({ map: tm, transparent: true, premultipliedAlpha: true, side: THREE.BackSide, fog: false, depthWrite: false }));
      anel.position.y = 14; // de 26 m abaixo a 54 m acima dos olhos
      anel.renderOrder = -2;
      g.add(anel);
    }
    // nuvens: planos virados para o centro, juntados por textura (3 chamadas de desenho)
    const r = sorteio(7), N = V.nuvens || { cor: 0xffffff, op: 0.9, quantas: 6 };
    [5, 9, 14].forEach((semente, t) => {
      const pos = [], uv = [];
      for (let k = 0; k < N.quantas; k++) {
        const a = r() * Math.PI * 2, dist = 330 + r() * 100, h = 70 + r() * 130;
        const e = 110 + r() * 150, w2 = e / 2, h2 = e * 0.21;
        const cx = Math.cos(a) * dist, cz = Math.sin(a) * dist, tx = -Math.sin(a), tz = Math.cos(a);
        const P = (sx, sy) => [cx + tx * sx * w2, h + sy * h2, cz + tz * sx * w2];
        const v = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
        pos.push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]);
        uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: TX.texNuvem(256, 128, semente, N.cumulo), color: N.cor, transparent: true,
        opacity: N.op, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      m.renderOrder = -1;
      m.frustumCulled = false;
      g.add(m);
    });
    this.ceu = g;
    this.scene.add(g);
  }

  // Troca céu, luz, névoa e texturas para o tema do estágio. As texturas da Grécia e
  // de Gales são desenhadas só na primeira vez (cerca de meio segundo).
  aplicarTema(tema) {
    if (!VISUAL[tema]) tema = 'misto';
    if (tema === this.temaAtual) return;
    LUGARES[this.temaAtual]?.solta?.();           // solta da placa de vídeo as figuras grandes do lugar de antes
    this.temaAtual = tema;
    const V = VISUAL[tema];
    if (!this.texTema[tema]) {
      const G = LUGARES[tema] ? LUGARES[tema].texturas() : TX[TEXTURAS[tema] || 'texturasGrecia']();
      const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      for (const t of [G.grama, G.terra, G.cascalho, G.cascalho.normal]) t.anisotropy = aniso;
      this.texTema[tema] = { ...this.tex, ...G };
    }
    const T = this.texTema[tema], L = LUGARES[tema];
    this.mat = L?.materiais ? (this.matDoTema[tema] ||= L.materiais(this, this.matComum)) : this.matComum;
    this.mat.terreno.map = T.grama;
    this.uTerra.value = T.terra;
    this.uSeco.value.set(...V.seco);
    this.uFoto.lisoLonge.value = V.lisoLonge || 0; this.uFoto.mediaGrama.value.set(...corMedia(T.grama)); this.uFoto.mediaTerra.value.set(...corMedia(T.terra));
    this.mat.cascalho.map = T.cascalho; this.mat.cascalho.normalMap = T.cascalho.normal;
    this.mat.cascalho.color.setRGB(...(V.cascalho || [1, 1, 1]));
    this.mat.arvore.map = T.arvores; this.mat.capim.map = T.capim; this.mat.pedra.map = T.rocha; if (T.granito) this.uPena.granito.value = T.granito;
    if (T.tora) this.mat.tora.map = T.tora;
    this.renderer.setClearColor(V.horizonte);
    this.scene.fog.color.set(V.horizonte); this.scene.fog.near = V.neblina[0]; this.scene.fog.far = V.neblina[1];
    this.hemi.color.set(V.ceu); this.hemi.groundColor.set(V.chao); this.hemi.intensity = V.hemi;
    this.sol.color.set(V.sol); this.sol.intensity = V.solI; this.uSol.ganhoSol.value = 1; this.luzCarro = 1;
    this.dirSol = V.dirSol ? new THREE.Vector3(...V.dirSol) : DIR_SOL; this.sol.position.copy(this.dirSol);
    this.chaoLonge.material.color.set(V.longe);
    this.poeira.material.color.set(V.poeira); this.poeira.material.opacity = V.poeiraOp;
    if (this.ceu) {
      this.scene.remove(this.ceu);
      this.ceu.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    }
    this._ceu(V);
  }

  // O que o lugar do estágio precisa baixar antes de ser montado (as figuras da Graciosa)
  async preparar(est) { await LUGARES[est.visual || est.tema]?.preparar?.(); }

  // ---------- Estágio ----------
  montarEstagio(est) {
    if (this.estagioGrupo) {
      this.scene.remove(this.estagioGrupo);
      this.estagioGrupo.traverse((o) => { for (const g of [o.geometry, o.userData.inteira, o.userData.simples]) g?.dispose?.(); o.userData.textura?.dispose(); });
    }
    this.aplicarTema(est.visual || est.tema);
    this.est = est; this.marMesh = null;
    this.animado = [];          // funções (dt, carro) chamadas a cada quadro: água, eólicas, respingo
    const lugar = this.lugar = LUGARES[this.temaAtual];
    this._carregarFoto(est);
    this._carregarNeve(est);
    this._dica.i = 0;
    const g = new THREE.Group();
    this.estagioGrupo = g;
    const estacoes = [];
    for (let s = 0; s < est.n - 1; s += PASSO) estacoes.push(s);
    estacoes.push(est.n - 1);

    // Raio mínimo nas redondezas, para o terreno de dentro das curvas não se dobrar
    const raioMin = new Float64Array(est.n);
    for (let i = 0; i < est.n; i++) {
      let k = 0;
      for (let j = Math.max(0, i - 30); j <= Math.min(est.n - 1, i + 30); j += 3) {
        if (Math.sign(est.kap[j]) === Math.sign(est.kap[i]) || est.kap[i] === 0) k = Math.max(k, Math.abs(est.kap[j]));
      }
      raioMin[i] = k > 1e-6 ? 1 / k : 1e6;
    }
    this.raioMin = raioMin;
    // Largura da faixa de terreno de cada lado: por dentro das curvas ela para antes do centro
    // da curva, e entre dois trechos vizinhos para no meio do caminho. A largura muda aos poucos
    // de uma seção para a outra (1 m por metro de estrada): com o salto de 125 m para uns 10 m
    // na entrada de uma curva fechada, a malha esticava uma cortina de triângulos em pé.
    const limLado = [new Float32Array(est.n), new Float32Array(est.n)];
    for (let i = 0; i < est.n; i++) {
      const dentro = Math.max(est.larg[i] / 2 + 3, raioMin[i] * 0.85), k = est.kap[i];
      limLado[0][i] = Math.min(k < 0 ? dentro : 400, est.folgaLado(i, -1));
      limLado[1][i] = Math.min(k > 0 ? dentro : 400, est.folgaLado(i, 1));
    }
    for (const L of limLado) {
      for (let i = 1; i < est.n; i++) L[i] = Math.min(L[i], L[i - 1] + 1);
      for (let i = est.n - 2; i >= 0; i--) L[i] = Math.min(L[i], L[i + 1] + 1);
    }
    this.limLado = limLado;
    this.ofsMedidos = est.muro ? this._ofsMedidos(est) : null;

    let yMin = Infinity;
    for (let i = 0; i < est.n; i++) yMin = Math.min(yMin, est.py[i]);
    this.chaoLonge.position.y = yMin - (est.treino ? 3 : est.tema !== 'misto' ? 40 : 6);
    // estrada de verdade: o relevo ao redor aparece de longe (névoa leve de verão), e o
    // chão distante vira o mar ou o vale mais baixo
    const V = VISUAL[this.temaAtual];
    this.chaoLonge.material.color.set(V.longe);
    this.chaoLonge.scale.setScalar(1);
    if (est.real) {
      [this.scene.fog.near, this.scene.fog.far] = V.real || [350, 7500]; this.camera.far = 9000;
      const R = est.relevo;
      let hMin = Infinity;
      for (let k = 0; k < R.dm.length; k++) hMin = Math.min(hMin, R.dm[k] / 10);
      const mar = hMin <= est.nivelMar + 1;
      this.chaoLonge.position.y = mar ? est.nivelMar + 0.15 : hMin - 4;
      if (mar) this.chaoLonge.material.color.set(COR_MAR);
      this.chaoLonge.scale.setScalar(22);
    } else {
      this.scene.fog.near = V.neblina[0]; this.scene.fog.far = V.neblina[1]; this.camera.far = 520;
    }
    this.camera.updateProjectionMatrix();
    // o céu vai para trás do relevo de verdade: com 440 m de raio, o anel de montanhas
    // desenhadas tapava os morros reais que passam disso
    this.ceu.scale.setScalar(est.real ? 18 : 1);

    const POR_PEDACO = 50;
    // pedaço de pista ou de terreno: de longe, nas estradas de verdade, fica só o relevo
    const pedaco = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      if (est.real) { geo.computeBoundingSphere(); m.userData.alcance = est.satelite ? 1500 : ALCANCE.faixa; }
      if (geo.userData.rala) deLonge(m, geo.userData.rala, lugar.ralo);
      g.add(m);
    };
    const perto = [];  // vértices do terreno detalhado e da pista: o relevo fica abaixo deles
    // pista: um pedaço para cada sequência do mesmo piso
    const pistas = (lista) => {
      for (let a = 0, b; a < lista.length - 1; a = b) {
        const piso = est.sup[lista[a]] === 0;
        for (b = a + 1; b < lista.length - 1 && (est.sup[lista[b]] === 0) === piso;) b++;
        const pis = this._pista(est, lista.slice(a, b + 1));
        perto.push(pis.attributes.position.array);
        pedaco(pis, piso ? this.mat.asfalto : this.mat.cascalho);
      }
    };
    for (let c = 0; c < estacoes.length - 1; c += POR_PEDACO) {
      const lista = estacoes.slice(c, Math.min(estacoes.length, c + POR_PEDACO + 1));
      const ter = this._terreno(est, lista);
      const faixa = ter.attributes.position.array.subarray(0, ter.userData.faixa);
      perto.push(est.muro ? this._encorpa(faixa, ter.userData.porLinha) : faixa);
      pedaco(ter, this.mat.terreno);
      if (!lugar?.ralo) pistas(lista);
      else if (c % (3 * POR_PEDACO) === 0) pistas(estacoes.slice(c, c + 3 * POR_PEDACO + 1));      // a pista pesa pouco: em pedaços maiores, para dar menos chamadas de desenho
    }
    if (est.real) for (const m of this._relevo(est, perto)) g.add(m);
    this.chaoLonge.visible = !this.marMesh;    // o mar de verdade já vai até o horizonte
    g.add(this._faixaCentral(est));
    if (V.estacas !== false) g.add(this._marcos(est, V.estacas));
    for (const m of this._vegetacao(est)) g.add(m);
    if (est.rochas) for (const m of this._rochedos(est)) g.add(m);
    if (est.real) for (const m of montarBeira(this, est, this.temaAtual)) g.add(m);
    if (lugar) for (const m of lugar.pecas(this, est)) g.add(m);
    this._comAlcance = [];
    g.traverse((o) => { if (o.userData.alcance) this._comAlcance.push(o); });
    this._penas = est.penas ? { est, prontas: new Map(), chao: new Map() } : null;
    g.add(this._portico(est, est.inicio, 0x1d4ed8, 'LARGADA'));
    g.add(this._portico(est, est.fim, 0xc81e1e, 'CHEGADA'));
    lugar?.luz?.(this, g);
    this.alturaFina = null;
    this.scene.add(g);
  }

  // Perfil transversal: deslocamentos laterais (d) e tipo de cada ponto, da esquerda para a direita.
  // Não passa de uns 55 m do eixo, para não cobrir outro trecho da estrada (que fica a 70 m ou mais).
  _perfil(est, i) {
    const hw = est.larg[i] / 2;
    const k = est.kap[i];
    const limDentro = Math.max(hw + 3, this.raioMin[i] * 0.85);
    if (est.tema !== 'misto') {
      // pontos mais juntos perto da pista, onde ficam o corte na rocha e a borda do barranco;
      // na estrada de verdade vai até 125 m, onde encontra o relevo ao redor, sem passar
      // da metade do caminho até outro trecho da estrada (grampos, zigue-zagues)
      let OFS = est.nevado ? OFS_NEVE : est.laser ? OFS_LASER : est.real ? OFS_REAL : OFS_GRECIA;
      if (est.vala && !est.vala.medida) {   // os pontos seguem o acostamento e o desenho da valeta
        const a = est.acost[i], L = est.vala.largura;
        OFS = [0, a, a + 0.25 * L, a + 0.5 * L, a + 0.75 * L, a + L, a + L + 0.8, a + L + 1.8, a + L + 3.2, ...OFS_REAL.slice(9)];
      }
      const lado = (sinal) => {
        const lim = this.limLado[sinal > 0 ? 1 : 0][i];
        if (this.ofsMedidos) {
          const O = this.ofsMedidos[sinal > 0 ? 1 : 0], k = Math.floor(i / PASSO) * OFS_MEDIDOS;
          OFS = O.subarray(k, k + OFS_MEDIDOS); return Array.from(OFS, (o) => [sinal * (hw + o), o === 0 ? 'borda' : 'encosta']);
        }
        return OFS.map((o) => [sinal * Math.min(hw + o, Math.max(lim, hw + 0.6)), o === 0 ? 'borda' : 'encosta']);
      };
      const meio = [[-hw, 'pista'], [-hw / 2, 'pista'], [0, 'pista'], [hw / 2, 'pista'], [hw, 'pista']];
      return [...lado(-1).reverse(), ...meio, ...lado(1)];
    }
    const lado = (sinal, tal) => {
      const dentro = (sinal > 0 && k > 0) || (sinal < 0 && k < 0);
      const lim = Math.min(dentro ? limDentro : 1e9, est.folgaLado(i, sinal));
      const b = hw + 1.8 + tal;
      const pts = [
        [hw, 'borda'], [hw + 0.45, 'vala'], [hw + 0.9, 'vala'], [hw + 1.35, 'vala'], [hw + 1.8, 'grama'],
        [hw + 1.8 + tal * 0.5, 'grama'], [b, 'grama'], [b + 1.5, 'barranco'], [b + 3, 'barranco'], [b + 4.5, 'mata'],
        [b + 9, 'mata'], [b + 15, 'mata'], [b + 23, 'mata'], [b + 34, 'mata'],
      ];
      return pts.map(([d, t]) => [sinal * Math.min(d, lim), t]);
    };
    const esq = lado(-1, est.talE[i]).reverse();
    const meio = [[-hw, 'pista'], [-hw / 2, 'pista'], [0, 'pista'], [hw / 2, 'pista'], [hw, 'pista']];
    const dir = lado(1, est.talD[i]);
    return [...esq, ...meio, ...dir];
  }

  // Paredão, arrimo e muro (Great Orme): os pontos de cada seção vão para onde o terreno se dobra. Os três primeiros são fixos (a
  // guia e o fim do passeio, onde fica o muro) e os outros repartem por igual o comprimento da seção medida, que pesa menos
  // quanto mais longe da pista; a posição de cada um muda aos poucos de uma seção para a outra, para a malha não torcer
  _ofsMedidos(est) {
    const N = OFS_MEDIDOS, nE = Math.ceil(est.n / PASSO), livres = N - 3;
    return [-1, 1].map((lado, l) => {
      const O = new Float32Array(nE * N), E = new Float32Array(120), S = new Float32Array(120);
      for (let k = 0; k < nE; k++) {
        const i = Math.min(k * PASSO, est.n - 2), hw = est.larg[i] / 2, P = est.passeio(i, 0, lado, 0), B = est.arrimo(i, lado) > 0, G = this._noTunel(est, i) ? 0 : est.degrau(i, 0, lado), ini = G > 0 ? G + 0.02 : P > 0 ? P : B ? 1.18 : 1, lim = Math.max(ini + 0.6, Math.min(128, this.limLado[l][i] - hw));
        let m = 1, y = est.alturaVista(i, 0, lado * (hw + ini)); E[0] = ini; S[0] = 0;
        for (let e = ini; e < lim - 0.01; m++) {
          const b = Math.min(lim, e + (e < 12 ? 0.5 : e < 30 ? 1 : e < 70 ? 2 : 4)), h = est.alturaVista(i, 0, lado * (hw + b));
          S[m] = S[m - 1] + Math.hypot(b - e, 1.3 * (h - y)) / (1 + (e + b) / 18); E[m] = e = b; y = h;
        }
        O[k * N + 1] = G > 0 ? 0.6 * G : P > 0 ? 0.13 : B ? 0.7 : 0.4; O[k * N + 2] = G > 0 ? G - 0.01 : ini;
        for (let j = 1, q = 1; j <= livres; j++) {
          // (atrás da parede há dois pontos no mesmo lugar: o acostamento e o terreno)
          const alvo = S[m - 1] * (G > 0 ? j - 1 : j) / (G > 0 ? livres - 1 : livres); while (q < m - 1 && S[q] < alvo) q++;
          O[k * N + 2 + j] = E[q - 1] + (E[q] - E[q - 1]) * Math.min(1, (alvo - S[q - 1]) / (S[q] - S[q - 1] || 1));
        }
      }
      const A = O.slice();
      for (let k = 0; k < nE; k++) for (let j = 3; j < N; j++) {
        let v = 0, p = 0; for (let q = Math.max(0, k - 3); q <= Math.min(nE - 1, k + 3); q++) { const w = 4 - Math.abs(q - k); v += w * A[q * N + j]; p += w; }
        const i = Math.min(k * PASSO, est.n - 2); if (j === 3 && est.muro.tipos && !this._noTunel(est, i) && est.degrau(i, 0, lado) > 0) { O[k * N + 3] = O[k * N + 2] + 0.03; continue; }
        O[k * N + j] = Math.max(O[k * N + j - 1] + 0.02, Math.min(v / p, Math.max(this.limLado[l][i] - est.larg[i] / 2, 1.7)));
      }
      return O;
    });
  }

  // Estação em que a estrada vai por dentro do túnel: ali a faixa do terreno é o morro, inteira, por cima dela
  _noTunel(est, i) { return !!est.tunel && i >= est.tunel.a && i <= est.tunel.b; }

  // Altura da malha visual numa estação (múltiplo de PASSO) e deslocamento d,
  // interpolando entre os pontos do perfil como a placa de vídeo faz.
  _alturaVisual(est, i, d) {
    const p = this._perfil(est, i);
    if (d <= p[0][0] || d >= p[p.length - 1][0]) return null;
    for (let j = 0; j < p.length - 1; j++) {
      const d0 = p[j][0], d1 = p[j + 1][0];
      if (d >= d0 && d <= d1) {
        if (d1 - d0 < 1e-6) return est.alturaVista(i, 0, d0);
        const t = (d - d0) / (d1 - d0);
        return est.alturaVista(i, 0, d0) * (1 - t) + est.alturaVista(i, 0, d1) * t;
      }
    }
    return null;
  }

  _terreno(est, lista) {
    const pos = [], cor = [], uv = [], mis = [], idx = [], fora = [], tapa = [], semFoto = [];   // semFoto: quanto da cor da foto sai (barranco de barro)
    const costa = !!VISUAL[this.temaAtual].costa;
    let nPorLinha = 0;
    for (let a = 0; a < lista.length; a++) {
      const i = Math.min(lista[a], est.n - 2);
      const perfil = this._perfil(est, i);
      nPorLinha = perfil.length;
      const x0 = est.px[i], z0 = est.pz[i], tx = est.tx[i], tz = est.tz[i];
      const asf = est.sup[i] === 0;
      const hw = est.larg[i] / 2;
      const grecia = est.tema === 'grecia', gales = est.tema === 'gales';
      // atrás do muro de arrimo a encosta às vezes já começa metros acima dele: o primeiro ponto dela
      // desce para dentro do muro, senão sobra uma fresta entre os dois
      const noMuro = est.muro ? [-1, 1].map((l) => { const P = est.passeio(i, 0, l, 0), M = l > 0 ? est.muro.d : est.muro.e; return P > 0 ? [hw + P, est.alturaSD(i, 0, l * hw, false) + 0.6 * M.h[i]] : null; }) : null;
      for (const [d, tipo] of perfil) {
        let y = est.alturaVista(i, 0, d);
        const mu = noMuro && noMuro[d > 0 ? 1 : 0];
        if (mu && Math.abs(Math.abs(d) - mu[0]) < 0.01 && y > mu[1]) y = mu[1];
        const x = x0 - tz * d, z = z0 + tx * d;
        pos.push(x, y, z);
        fora.push(Math.abs(d) - hw); semFoto.push(0); if (est.sombra) tapa.push(this._tapado(est, i, d));
        uv.push(x / 4.5, z / 4.5);
        const e = Math.abs(d) - hw;
        const n1 = ruido2(x / 9, z / 9, 3), n2 = ruido2(x / 2.5, z / 2.5, 4);
        let m, t;
        if (gales && tipo === 'encosta') {
          const lado = Math.sign(d), { enc, W } = est.taludeLado(i, lado), ac = est.acost[i], ee = e - ac;
          const V = (lado > 0 ? est.valaD : est.valaE)[i], L = est.vala.largura;
          let c = [1, 1, 1];
          if (ee <= 0.05) { m = 1; t = 1.02; }                                                    // cordão de cascalho solto
          else if (V > 0.3 && ee < L * 0.9) { m = 0.62 + 0.2 * n1; t = 0.74; }                      // valeta: barro escuro e molhado
          else if (enc > 0.25 && ee < W + 0.4) { m = 0.62 + 0.3 * n1; t = 0.86; }                   // corte: barro e capim
          else {
            m = 0.12 + 0.3 * n1 + 0.1 * n2; t = 1;
            // dentro do talhão adulto o chão é de agulhas secas, escuro
            const f = est.naMata(x, z) ? smoothstep(0.36, 0.46, idadeTalhao(est, x, z)) * smoothstep(1, 5, ee - Math.max(W, L)) * (1 - smoothstep(35, 90, e)) : 0;
            m += 0.4 * f; c = [1 - 0.42 * f, 1 - 0.5 * f, 1 - 0.48 * f];
          }
          mis.push(clamp(m + 0.12 * n2, 0, 1));
          const v = t * (0.92 + 0.1 * n2);
          cor.push(v * c[0], v * (1 + 0.03 * n1) * c[1], v * 0.97 * c[2]);
          continue;
        }
        if (this.lugar && (tipo === 'encosta' || this.lugar.ateABorda)) {
          const q = _q, D = pos.length - 6;
          q.incl = pos.length > 3 ? Math.abs(y - pos[D + 1]) / Math.max(0.5, Math.hypot(x - pos[D], z - pos[D + 2])) : 0;
          this.lugar.chao(est, i, d, x, y, z, n1, n2, q);
          semFoto[semFoto.length - 1] = q.sem;
          mis.push(q.m < 0 ? q.m : clamp(q.m + 0.1 * n2, 0, 1));
          const v = 0.94 + 0.09 * n2;
          cor.push(v * q.r, v * (1 + 0.03 * n1) * q.g, v * 0.98 * q.b);
          continue;
        }
        if (est.laser && tipo === 'encosta') {
          const { enc, W } = est.taludeLado(i, Math.sign(d)), ee = e - est.acost[i], mata = est.naMata(x, z), pikes = this.temaAtual === 'pikes';
          let c = [1, 1, 1];
          t = 1;
          if (ee <= 0.05) m = 0.95;                                                              // beira: cascalho solto
          else if (enc > 0.25 && ee < W + 0.4) {                                                  // barranco
            if (pikes) {
              // corte no granito podre: o grus cor de salmão, com costelas de rocha firme, mais
              // escuras, e o capim que desce do alto do barranco
              const costela = smoothstep(0.15, 0.6, ruido2(x / 13, z / 13, 81)), topo = smoothstep(0.75, 1.05, ee / (W + 0.4) + 0.2 * n2);
              m = clamp(0.94 + 0.06 * n1 - 0.6 * topo, 0, 1);
              c = [1.06 - 0.2 * costela, 0.97 - 0.19 * costela, 0.91 - 0.15 * costela];
              semFoto[semFoto.length - 1] = 0.9 * (1 - topo);
            } else if (costa) {
              // barro ocre do vulcão velho, com veios de rocha escura e capim que desce do alto
              // (o corte fresco é o pé do barranco; mais acima o capim já tomou conta). Em
              // boa parte da estrada o capim e a samambaia já cobriram o pé também: o barro
              // aparece em manchas de uns 10 a 30 m, como nos vídeos do trecho
              const pedra = smoothstep(0.15, 0.55, ruido2(x / 17, z / 17, 61));
              const topo = Math.max(smoothstep(0.5, 1, ee / (W + 0.4)), smoothstep(0.9, 3.4, ee + 1.5 * ruido2(x / 23, z / 23, 62)));
              const coberto = smoothstep(-0.3, 0.05, 0.65 * ruido2(x / 14, z / 14, 63) + 0.5 * ruido2(x / 75, z / 75, 64));
              const b = clamp((1 - topo * (0.9 + 0.3 * n2)) * (1 - 0.9 * coberto), 0, 1);     // 0 capim, 1 barro à vista
              m = clamp(0.04 + 0.06 * n1 + (0.86 + 0.2 * n1) * b, 0, 1);
              c = [1 + (0.02 - 0.2 * pedra) * b, 1 - (0.02 + 0.16 * pedra) * b, 1 - (0.05 + 0.1 * pedra) * b];
              semFoto[semFoto.length - 1] = 0.85 * b;
            } else { m = 0.68 + 0.5 * n1 + 0.2 * n2; t = 0.98; }                                  // barro com capim
          } else if (enc < -0.25 && ee < W && pikes) {                                            // aterro: pedra solta
            m = 0.8 + 0.2 * n1; c = [0.95, 0.91, 0.88]; semFoto[semFoto.length - 1] = 0.6;
          } else if (pikes) {
            // chão: capim e tundra, com manchas de grus à vista (mais acima da linha das árvores) e o
            // cascalho que a niveladora joga para fora, rente à estrada
            const alto = smoothstep(-70, 30, y - est.linhaArvores), nu = smoothstep(0.1, 0.55, ruido2(x / 21, z / 21, 82) + 0.4 * n1);
            m = clamp(0.06 + 0.16 * n1 + (0.2 + 0.3 * alto) * nu + 0.6 * Math.max(0, 1 - ee / 2.4), 0, 1);
            // a foto dá a cor de 10 em 10 m; de perto, o capim puxa para o verde e o grus para o rosa
            const v = smoothstep(-0.1, 0.5, ruido2(x / 8, z / 8, 83) - 0.9 * nu);
            c = [1.07 - 0.2 * v, 0.99 + 0.02 * v, 0.95 - 0.18 * v];
          } else m = 0.03 + 0.12 * n1 + 0.3 * Math.max(0, 1 - ee / 1.5);
          if (mata && ee > 1.5 && costa) {
            // mata nativa: rente à estrada, folhas secas e sombra; mais para dentro o que se vê
            // entre as árvores é copa, verde-escura como na foto
            const f = smoothstep(1.5, 5, ee) * smoothstep(0.3, 0.7, est.mataSuave(x, z));
            m += 0.22 * f * (1 - smoothstep(3, 10, ee));
            c = [c[0] * (1 - 0.36 * f), c[1] * (1 - 0.2 * f), c[2] * (1 - 0.3 * f)];
          } else if (mata && ee > 1.5) {                                                         // chão de mata, na sombra
            const f = smoothstep(1.5, 5, ee) * (1 - smoothstep(35, 90, e));
            // (em Pikes Peak a foto já vem escura debaixo da mata: aqui só as agulhas secas no chão)
            m += (pikes ? 0.22 : 0.35) * f; c = pikes ? [c[0] * (1 - 0.14 * f), c[1] * (1 - 0.14 * f), c[2] * (1 - 0.18 * f)] : [1 - 0.45 * f, 1 - 0.42 * f, 1 - 0.46 * f];
          }
          mis.push(clamp(m + 0.1 * n2, 0, 1));
          const v = t * (0.94 + 0.09 * n2);
          cor.push(v * c[0], v * (1 + 0.03 * n1) * c[1], v * 0.98 * c[2]);
          continue;
        }
        if (grecia && tipo === 'encosta') {
          const { enc, W } = est.taludeLado(i, Math.sign(d)), ac = est.acost[i], ee = e - ac;
          if (ee <= 0.05) { m = 1; t = 0.98; }                                                   // acostamento de pedra solta
          else if (enc > 0.25 && ee < W + 0.4) {                                                  // corte na rocha: cinza-claro
            m = 1; const v = (0.84 + 0.06 * n1) * (0.94 + 0.08 * n2);
            mis.push(1); cor.push(v * 0.98, v * 0.97, v * 0.95); continue;
          } else if (enc < -0.25 && ee < W) { m = 0.6 + 0.3 * n1; t = 0.95; }                    // barranco: cascalho e terra
          else { m = 0.18 + 0.35 * n1 + 0.1 * n2; t = 1; }                                       // encosta de capim seco
          mis.push(clamp(m + 0.12 * n2, 0, 1));
          const v = t * (0.92 + 0.1 * n2);
          cor.push(v, v * (1 + 0.02 * n1), v * 0.97);
          continue;
        }
        if (tipo === 'pista' || tipo === 'borda') { m = 1; t = 0.95; }
        else if (tipo === 'vala') { m = asf ? clamp(1 - e / 0.9, 0.2, 1) : clamp(1.15 - e / 2.5, 0.35, 1); t = 0.92; }
        else if (tipo === 'grama') { m = (asf ? 0.08 : 0.2) + 0.25 * n1; t = 1; }
        else if (tipo === 'barranco') { m = 0.6 + 0.25 * n1; t = 0.88; }
        else { m = 0.1 + 0.3 * n1; t = 0.78; } // mata: chão de floresta mais escuro
        mis.push(clamp(m + 0.12 * n2, 0, 1));
        const v = t * (0.92 + 0.1 * n2);
        cor.push(v, v * (1 + 0.04 * n1), v * 0.97);
      }
    }
    // debaixo das pontes o barranco fica na sombra do piso
    if (est.pontes?.length) for (let a = 0; a < lista.length; a++) {
      const dentro = est.naPonte(lista[a]);
      if (dentro > 0) for (let j = 0; j < nPorLinha; j++) {
        const q = a * nPorLinha + j, f = fora[q] > 0.05 ? 1 - 0.72 * smoothstep(0, 2, dentro) * (1 - smoothstep(1.2, 6.5, fora[q])) : 1;
        for (let c = 0; c < 3; c++) cor[3 * q + c] *= f;
      }
    }
    if (est.real) {
      // longe da pista a cor vai para a do relevo ao redor (pinhal), para não ter emenda
      const TINTA = VISUAL[this.temaAtual].longeTinta || (est.tema === 'gales' ? TINTA_ABETO : TINTA_FLORESTA);
      for (let q = 0; q < fora.length; q++) {
        const f = fora[q] > 35 ? copaDeLonge(est, pos[3 * q], pos[3 * q + 2]) * smoothstep(35, 110, fora[q]) : 0;
        for (let c = 0; c < 3; c++) cor[3 * q + c] *= 1 + (TINTA[c] - 1) * f;
      }
    }
    const foto = fora.map((e, q) => (est.satelite ? (0.4 * smoothstep(0.3, 2.5, e) + 0.35 * smoothstep(2.5, 9, e) + 0.21 * smoothstep(9, 40, e)) * (1 - semFoto[q]) : 0));
    const L = (nPorLinha - 5) / 2;   // pontos de cada lado (os 5 do meio são a pista)
    for (let a = 0; a < lista.length - 1; a++) {
      for (let j = 0; j < nPorLinha - 1; j++) {
        const dentro = this._noTunel(est, lista[a]), boca = dentro !== this._noTunel(est, lista[a + 1]);
        if (boca ? j >= L - 3 && j < L + 7 : !dentro && j >= L - 1 && j < L + 5) continue;      // pista e emendas de largura zero; na boca do túnel, a rocha é outra malha
        if ((j === L - 4 || j === L + 7) && est.arcos?.length && est.arcos.some((A) => A.lado > 0 === j > L && lista[a] >= A.a && lista[a + 1] <= A.b)) continue;       // nos vãos, a face da ponte é outra malha
        if (est.muro && j >= L - 3 && j < L + 7 && [a, a + 1].every((q) => est.passeio(Math.min(lista[q], est.n - 2), 0, j < L ? -1 : 1, 0) > 0)) continue;     // o passeio vai com a pista
        const p = a * nPorLinha + j, q = p + nPorLinha;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('mistura', new THREE.Float32BufferAttribute(mis, 1));
    geo.setAttribute('foto', new THREE.Float32BufferAttribute(foto, 1));
    if (est.sombra) geo.setAttribute('tapa', new THREE.Float32BufferAttribute(tapa, 1));
    if (est.nevado) {
      // o banco de neve é quase em pé: a textura dele segue a estrada e sobe pela encosta, em vez de vir de cima
      const uvb = new Float32Array(fora.length * 2);
      for (let a = 0; a < lista.length; a++) for (const lado of [-1, 1]) for (let j = lado < 0 ? L : L + 4, anda = 0; j >= 0 && j < nPorLinha; j += lado) {
        const q = a * nPorLinha + j, o = q - lado;
        if (j !== L && j !== L + 4) anda += Math.hypot(pos[3 * q] - pos[3 * o], pos[3 * q + 1] - pos[3 * o + 1], pos[3 * q + 2] - pos[3 * o + 2]);
        uvb[2 * q] = lista[a] / 5.6 + (lado > 0 ? 0.37 : 0); uvb[2 * q + 1] = anda / 5.6;
      }
      geo.setAttribute('uvBanco', new THREE.Float32BufferAttribute(uvb, 2));
    }
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // em cima do arrimo o chão é plano: a borda dele não herda a inclinação da face da parede
    if (est.muro?.tipos) { const N = geo.attributes.normal; for (let a = 0; a < lista.length; a++) for (const lado of [-1, 1]) if (est.degrau(Math.min(lista[a], est.n - 2), 0, lado) > 0) { const q = a * nPorLinha + (lado > 0 ? L + 9 : L - 5), o = q - lado; N.setXYZ(o, N.getX(q), N.getY(q), N.getZ(q)); } }
    geo.userData.faixa = pos.length; geo.userData.porLinha = nPorLinha;
    if (est.real) this._saia(geo, fora, nPorLinha, lista.length, !!est.neve || est.nevado || !!est.muro);
    if (this.lugar?.ralo) geo.userData.rala = this._rala(est, lista, nPorLinha, fora);
    return geo;
  }

  // Os triângulos do mesmo pedaço para quem está longe: uma linha sim e outra não, e metade das colunas (a beira
  // da pista e a face das paredes ficam). O pedaço do túnel vai sempre inteiro.
  _rala(est, lista, por, fora) {
    if (lista.some((i) => this._noTunel(est, i))) return null;
    const L = (por - 5) / 2, n = lista.length, topo = n * por, idx = [], K = [0, 2]; for (let k = 3; k < L; k += 2) K.push(k); if (K[K.length - 1] !== L - 1) K.push(L - 1);
    for (let a = 0, b; a < n - 1; a = b) {
      b = Math.min(n - 1, a + 2);
      for (const lado of [-1, 1]) {
        const j = (k) => (lado > 0 ? L + 5 + k : L - 1 - k);
        for (let k = 0; k < K.length - 1; k++) {
          if (K[k] === 2 && est.arcos?.some((A) => A.lado === lado && lista[a] >= A.a && lista[b] <= A.b)) continue;
          const [e, d] = lado > 0 ? [j(K[k]), j(K[k + 1])] : [j(K[k + 1]), j(K[k])], p = a * por, q = b * por; idx.push(p + e, p + d, q + e, p + d, q + d, q + e);
        }
        const o = lado > 0 ? por - 1 : 0, p = a * por + o, q = b * por + o, u = topo + (lado > 0 ? n : 0); if (fora[p] > 118 && fora[q] > 118) continue;
        if (lado < 0) idx.push(p, q, u + a, q, u + b, u + a); else idx.push(p, u + a, q, q, u + a, u + b);
      }
    }
    return idx;
  }

  // Quanto a mata tapa o sol no chão em s, a d m do eixo (0 a 1); longe da estrada a sombra é a que está na foto
  _tapado(est, s, d) { return smoothstep(0, 4, est.sombraEm(s, d)) * (this.lugar?.sombraLonge ? 1 : 1 - smoothstep(70, 115, Math.abs(d))); }

  // Até que altura vai a sombra que um morro joga no outro, na grade de 60 m do relevo: uma função de (x, z)
  _sombraDoRelevo(est) {
    if (est._sombraR) return est._sombraR;
    const R = est.relevo, { nx, nz, passo: p, x0, z0, dm } = R, S = new Float32Array(nx * nz), [sx, sy, sz] = this.lugar.tema.dirSol, l = Math.hypot(sx, sz), ux = sx / l / p, uz = sz / l / p, sobe = sy / l;
    const em = (G, fx, fz) => { fx = clamp(fx, 0, nx - 1.001); fz = clamp(fz, 0, nz - 1.001); const a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * nx + a; return (G[k] * (1 - u) + G[k + 1] * u) * (1 - v) + (G[k + nx] * (1 - u) + G[k + nx + 1] * u) * v; };
    const T = []; for (let t = p; t < 3600; t += clamp(t * 0.1, p, 2 * p)) T.push([ux * t, uz * t, sobe * t]);
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { let m = -1e9; for (const [u, v, h] of T) m = Math.max(m, em(dm, a + u, b + v) / 10 - h); S[b * nx + a] = m; }
    return (est._sombraR = (x, z) => em(S, (x - x0) / p, (z - z0) / p));
  }

  // Entre dois trechos vizinhos (grampos, zigue-zagues) as duas faixas de terreno nem sempre
  // se encontram, e pela fresta aparecia o céu por baixo do morro. Onde a faixa acaba antes
  // do relevo, uma saia de 14 m desce da beira dela, com a cor da própria beira e a luz do chão plano.
  // `luzDaBeira`: a saia fica também com a luz da beira (na neve, a ponta da saia que sobra por cima da
  // outra faixa aparecia como um risco claro na encosta em sombra).
  _saia(geo, fora, por, linhas, luzDaBeira = false) {
    const A = geo.attributes, idx = Array.from(geo.index.array), novos = [], topo = A.position.count;
    for (const [ponta, sinal] of [[0, 1], [por - 1, -1]]) {
      const base = topo + novos.length;
      for (let a = 0; a < linhas; a++) novos.push(a * por + ponta);
      for (let a = 0; a < linhas - 1; a++) {
        const p = a * por + ponta, q = p + por;
        if (fora[p] > 118 && fora[q] > 118) continue;
        const u = base + a, v = u + 1;
        if (sinal > 0) idx.push(p, q, u, q, v, u); else idx.push(p, u, q, q, u, v);
      }
    }
    for (const nome of Object.keys(A)) {
      const v = A[nome], t = v.itemSize, arr = new Float32Array((topo + novos.length) * t);
      arr.set(v.array);
      novos.forEach((o, k) => { for (let c = 0; c < t; c++) arr[(topo + k) * t + c] = v.array[o * t + c] - (nome === 'position' && c === 1 ? 14 : nome === 'uv' ? 2.2 : 0); });
      // na beira os pontos podem estar um sobre o outro, sem normal: vale a do chão plano
      if (nome === 'normal') for (let k = 0; k < topo + novos.length; k++) if ((k >= topo && !luzDaBeira) || !(arr[3 * k + 1] > 0.01)) arr.set([0, 1, 0], k * 3);
      geo.setAttribute(nome, new THREE.BufferAttribute(arr, t));
    }
    geo.setIndex(idx);
  }

  // Faixa de rolamento: u atravessa a pista (0 a 1), v segue a estrada (uma repetição a cada 7 m)
  _pista(est, lista) {
    const pos = [], cor = [], uv = [], idx = [], tapa = [], gasto = [], inv = [];      // `inv`: água, neve e a distância até o meio dos sulcos e até o eixo (ver `inverno` no estágio)
    const N = 5;
    for (let a = 0; a < lista.length; a++) {
      const i = Math.min(lista[a], est.n - 2);
      const hw = est.larg[i] / 2;
      const x0 = est.px[i], z0 = est.pz[i], tx = est.tx[i], tz = est.tz[i];
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1), d = -hw + 2 * hw * u;
        pos.push(x0 - tz * d, est.alturaSD(i, 0, d, false), z0 + tx * d);
        uv.push(u, lista[a] / 7);
        // variação lenta de tom para a repetição não aparecer
        const v = (0.9 + 0.07 * ruido2(lista[a] / 40, u * 2, 21) + 0.05 * ruido2(lista[a] / 9, u * 4, 22)) * (est.sup[i] === 2 ? 1.05 : 1);
        if (this.lugar) { this.lugar.pista(est, lista[a], u, _q); cor.push(v * _q.r, v * _q.g, v * _q.b); } else cor.push(v, v, v);
        if (est.sombra) { tapa.push(this._tapado(est, lista[a], d)); gasto.push(_q.gasto); uv[uv.length - 2] += _q.desvio; }     // desvio: as trilhas vão para dentro da curva
        if (est.inverno) inv.push(est.inverno.umido[i], est.inverno.pista[i], d - clamp(est.kap[i] * 14, -0.5, 0.5), d);
      }
    }
    for (let a = 0; a < lista.length - 1; a++) {
      for (let k = 0; k < N - 1; k++) {
        const p = a * N + k, q = p + N;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
    if (est.muro) this._passeio(est, lista, { pos, cor, uv, idx, tapa, gasto });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (est.sombra) { geo.setAttribute('tapa', new THREE.Float32BufferAttribute(tapa, 1)); geo.setAttribute('gasto', new THREE.Float32BufferAttribute(gasto, 1)); }
    if (est.inverno) geo.setAttribute('inverno', new THREE.Float32BufferAttribute(inv, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // A guia de pedra e o passeio de asfalto entre a pista e o muro, na mesma malha da pista
  _passeio(est, lista, { pos, cor, uv, idx, tapa, gasto }) {
    for (const lado of [-1, 1]) {
      let antes = -1;
      for (const s of lista) {
        const i = Math.min(s, est.n - 2), P = est.passeio(i, 0, lado, 0), hw = est.larg[i] / 2;
        if (!(P > 0.2)) { antes = -1; continue; }
        const y0 = est.alturaSD(i, 0, lado * hw, false), v = 0.94 + 0.09 * ruido2(s / 7, lado * 3, 23), base = pos.length / 3, pedra = [1.62 * v, 1.58 * v, 1.48 * v], asf = [1.1 * v, 1.06 * v, 1.0 * v], u1 = 0.36 + P / 5.6;
        // [afastamento, altura, x da textura, cor]: a face da guia, o alto dela e o passeio, cada um com os seus vértices
        for (const [e, h, u, c] of [[-0.01, -0.03, 0.47, pedra.map((q) => q * 0.66)], [0.02, 0.085, 0.485, pedra], [0.02, 0.085, 0.485, pedra], [0.14, 0.095, 0.51, pedra], [0.14, 0.093, 0.36, asf], [P, 0.09 + 0.012 * P, u1, asf]]) {
          const d = lado * (hw + e); pos.push(est.px[i] - est.tz[i] * d, y0 + h, est.pz[i] + est.tx[i] * d); cor.push(...c); uv.push(u, s / 7);
          if (est.sombra) { tapa.push(this._tapado(est, i, d)); gasto.push(0); }
        }
        if (antes >= 0) for (const k of [0, 2, 4]) { const a = antes + k, b = a + 1, c = base + k, d = c + 1; if (lado > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
        antes = base;
      }
    }
  }

  _faixaCentral(est) {
    const pos = [], idx = [];
    let n = 0;
    const partes = this.lugar?.faixaCentral ? this.lugar.faixaCentral(est) : [[est.inicio - 30, est.sT - 10], ...(est.asfalto || []).map(([a, b]) => [Math.max(a + 6, 2), b - 9])];
    for (const [s0, s1] of partes) for (let s = s0; s < s1; s += 9) {
      const quads = [];
      for (let k = 0; k <= 3; k++) quads.push(est.pontoCentral(s + k, 0));
      for (const p of quads) {
        const w = 0.06;
        pos.push(p.x + p.tz * w, p.y + 0.012, p.z - p.tx * w, p.x - p.tz * w, p.y + 0.012, p.z + p.tx * w);
      }
      for (let k = 0; k < 3; k++) { const b = n + k * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      n += 8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xd8d4c8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
  }

  _marcos(est, { passo = 25, corpo: corCorpo = 0xeeeeee, topo: corTopo = 0x151515, grossa = 0.1, alta = 0.9, fora = 2.3 } = {}) {
    // estaca branca com o topo preto (ou da cor do lugar)
    const corpo = new THREE.BoxGeometry(grossa, alta, grossa); corpo.translate(0, alta / 2, 0);
    const topo = new THREE.BoxGeometry(grossa * 1.05, 0.14, grossa * 1.05); topo.translate(0, alta - 0.08, 0);
    const pos = [], nor = [], cor = [];
    const c = new THREE.Color();
    for (const [g, hex] of [[corpo, corCorpo], [topo, corTopo]]) {
      const ng = g.toNonIndexed();
      pos.push(...ng.attributes.position.array); nor.push(...ng.attributes.normal.array);
      c.set(hex);
      for (let i = 0; i < ng.attributes.position.count; i++) cor.push(c.r, c.g, c.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    const lista = [];
    for (let s = est.inicio; s < est.fim; s += passo) for (const lado of [-1, 1]) {
      const q = est.pontoCentral(s, lado * (est.larg[Math.floor(s)] / 2 + fora));
      if ((est.pontes?.length && est.naPonte(s) > 0) || (est.penas && est.penas.altura(q.x, q.z) > 0)) continue;   // nem no vão da ponte, nem em cima da rocha
      lista.push([s, lado]);
    }
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), lista.length);
    const o = new THREE.Object3D();
    lista.forEach(([s, lado], k) => {
      const hw = est.larg[Math.floor(s)] / 2;
      const p = est.pontoCentral(s, lado * (hw + fora));
      o.position.set(p.x, est.altura(p.x, p.z, { i: p.i }) - 0.05, p.z);
      o.rotation.y = -Math.atan2(p.tz, p.tx);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    });
    return m;
  }

  // Pinheiros (dois desenhos), capim na beira e pedras, tudo instanciado: 4 chamadas de desenho
  _vegetacao(est) {
    if (this.lugar) return this.lugar.plantas(this, est);
    if (est.laser) return this._vegetacaoMapa(est);
    if (est.tema === 'grecia') return this._vegetacaoGrecia(est);
    if (est.tema === 'gales') return this._vegetacaoGales(est);
    const r = sorteio(est.semente * 31 + 7);
    const arvores = [[], [], [], []], capim = [], pedras = [];
    const hVis = (s, d) => {
      const i0 = Math.floor(s / PASSO) * PASSO, i1 = Math.min(i0 + PASSO, est.n - 2);
      const h0 = this._alturaVisual(est, i0, d), h1 = this._alturaVisual(est, i1, d);
      if (h0 === null || h1 === null) return null;
      const t = (s - i0) / PASSO;
      return h0 * (1 - t) + h1 * t;
    };
    const ponto = (s, d) => {
      const y = hVis(s, d);
      if (y === null) return null;
      const p = est.pontoCentral(s, d);
      return [p.x, y, p.z];
    };
    for (let s = 2; s < est.n - 4; s += 2) {
      const i = Math.floor(s);
      const hw = est.larg[i] / 2;
      const k = est.kap[i];
      for (const lado of [-1, 1]) {
        const tal = lado > 0 ? est.talD[i] : est.talE[i];
        const dentro = (lado > 0 && k > 0) || (lado < 0 && k < 0);
        const limite = dentro ? this.raioMin[i] * 0.8 : 1e9;
        const b = hw + 1.8 + tal; // começo do barranco
        // pinheiros: do alto do barranco para fora; mais densos no fundo (parede de mata)
        const nArv = r() < 0.5 ? 1 : 2;
        for (let a = 0; a < nArv; a++) {
          const longe = r() < 0.5;
          const d = longe ? b + 18 + r() * 15 : b + 3.5 + r() * 15;
          if (d > limite) continue;
          const p = ponto(s + r() * 2, lado * d);
          if (!p) continue;
          // espécie (0 abeto, 1 pinheiro, 2 bétula): perto da estrada mais variado,
          // ao fundo quase só conífera; alturas de árvore adulta
          const q = r();
          const esp = longe ? (q < 0.58 ? 0 : q < 0.92 ? 1 : 2) : (q < 0.45 ? 0 : q < 0.68 ? 1 : 2);
          const alt = [11, 13, 8][esp] + r() * [8, 7, 5][esp];
          arvores[esp].push([p[0], p[1] - 0.3, p[2], alt, r() * Math.PI, r(), longe ? 0 : 1]);
        }
        // abetos jovens na beira da mata
        if (r() < 0.25) {
          const d = b + 1.2 + r() * 4;
          const p = d < limite ? ponto(s + r() * 2, lado * d) : null;
          if (p) arvores[3].push([p[0], p[1] - 0.12, p[2], 2.2 + r() * 2.8, r() * Math.PI, r(), 1]);
        }
        // capim: da valeta até o barranco
        if (r() < 0.75) {
          const d = hw + 0.25 + r() * (1.6 + tal);
          if (d < limite) {
            const p = ponto(s + r() * 2, lado * d);
            if (p) capim.push([p[0], p[1] - 0.04, p[2], 0.55 + r() * 0.6, r() * Math.PI]);
          }
        }
        // pedras: na valeta (mais no cascalho) e algumas maiores no barranco
        const cas = est.sup[i] !== 0;
        if (r() < (cas ? 0.16 : 0.05)) {
          const d = hw + 0.3 + r() * 1.4;
          const p = d < limite ? ponto(s + r() * 2, lado * d) : null;
          if (p) pedras.push([p[0], p[1], p[2], 0.12 + r() * r() * 0.35, r()]);
        }
        if (r() < 0.05) {
          const d = b + 0.5 + r() * 3;
          const p = d < limite ? ponto(s + r() * 2, lado * d) : null;
          if (p) pedras.push([p[0], p[1], p[2], 0.4 + r() * 0.7, r()]);
        }
      }
    }
    const malhas = [];
    const o = new THREE.Object3D(), cor = new THREE.Color();
    const cruzado = planosCruzados;
    const pes = [];
    arvores.forEach((lista, esp) => {
      if (!lista.length) return;
      malhas.push(...this._instancias(cruzado(0.5, 1, esp / 4 + 0.001, (esp + 1) / 4 - 0.001, true), this.mat.arvore, lista, ALCANCE.arvore,
        (m, [x, y, z, alt, giro, q, perto], k) => {
          o.position.set(x, y, z); o.rotation.set(0, giro, 0); o.scale.set(alt, alt, alt); o.updateMatrix();
          m.setMatrixAt(k, o.matrix);
          // cada árvore com um tom um pouco diferente
          const b = 0.84 + q * 0.3;
          m.setColorAt(k, cor.setRGB(b * (0.94 + q * 0.12), b, b * (1.05 - q * 0.14)));
        }));
      for (const [x, y, z, alt, , , perto] of lista) if (perto) pes.push([x, y + 0.3, z, alt * (esp === 2 ? 0.36 : 0.3)]);
    });
    // sombra macia no pé das árvores perto da estrada (prende a árvore no chão)
    if (pes.length) {
      const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
      malhas.push(...this._instancias(g, this.mat.sombraPe, pes, ALCANCE.sombra, (m, [x, y, z, raio], k) => {
        o.position.set(x, y + 0.06, z); o.rotation.set(0, 0, 0); o.scale.set(raio, 1, raio); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }, 1));
    }
    if (capim.length) {
      malhas.push(...this._instancias(cruzado(1, 0.5, 0, 1, false), this.mat.capim, capim, ALCANCE.capim, (m, [x, y, z, e, giro], k) => {
        o.position.set(x, y, z); o.rotation.set(0, giro, 0); o.scale.set(e * 1.4, e, e * 1.4); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }));
    }
    malhas.push(...this._pedras(pedras, true, (q) => cor.setRGB((0.82 + q * 0.3) * 1.03, 0.82 + q * 0.3, (0.82 + q * 0.3) * 0.93)));
    return malhas;
  }


  // Grécia: arbustos do mato baixo por toda parte, capim seco na beira, oliveiras em
  // manchas (no barranco e no plano), pinheiros no morro acima do corte, ciprestes
  // soltos perto da estrada; pedras soltas no acostamento e na beira da pista, blocos
  // no corte e no barranco. Tudo instanciado, como na mata.
  _vegetacaoGrecia(est) {
    const r = sorteio(est.semente * 31 + 11);
    const esp = [[], [], [], []];   // 0 oliveira, 1 cipreste, 2 pinheiro, 3 arbusto
    const capim = [], pedras = [];
    const hVis = (s, d) => {
      const i0 = Math.floor(s / PASSO) * PASSO, i1 = Math.min(i0 + PASSO, est.n - 2);
      const h0 = this._alturaVisual(est, i0, d), h1 = this._alturaVisual(est, i1, d);
      if (h0 === null || h1 === null) return null;
      const t = (s - i0) / PASSO;
      return h0 * (1 - t) + h1 * t;
    };
    const sr = est.sementeInterna % 1000;
    // estrada de verdade: quantidade de cada planta pelo lugar (pinhal na Gerania,
    // mato baixo e oliveiras em Elatia); estágio gerado: as quantidades de sempre
    const doMapa = est.arvores ? esp.slice(0, 3) : [];   // estas vêm do mapa de copa, não do sorteio
    const VG = est.vegetacao || {};
    const fArb = VG.arbustos ?? 1, fOli = VG.oliveiras ?? 1, fCip = VG.ciprestes ?? 0.035, fPed = VG.pedras ?? 1;
    const pPinho = (enc) => (VG.pinheiros !== undefined ? VG.pinheiros * (enc > 0.25 ? 0.5 : 0.32) : (enc > 0.25 ? 0.28 : 0.08));
    for (let s = 2; s < est.n - 4; s += 2) {
      const i = Math.floor(s), hw = est.larg[i] / 2, k = est.kap[i], ac = est.acost[i];
      const bosque = ruido2(s / 160, 0.5, sr + 11);
      for (const lado of [-1, 1]) {
        const dentro = (lado > 0 && k > 0) || (lado < 0 && k < 0);
        const limite = Math.min(dentro ? this.raioMin[i] * 0.8 : 1e9, est.folgaLado(i, lado) - 2);
        const { enc, W } = est.taludeLado(i, lado);
        const add = (lista, d, margem, ...resto) => {
          const ss = s + r() * 2;
          if (doMapa.includes(lista) || ((est.rochas || est.penas) && lista === pedras && resto[0] > 0.3)) return false;
          if (est.treino && margem >= 2) d += 7;   // treino: árvore longe da beira
          if (d > limite) return;
          let y = hVis(ss, lado * d);
          if (y === null) return;
          if (est.penas) {                                 // na rocha só o capim, nas partes planas
            const q = est.pontoCentral(ss, lado * d), h = est.penas.altura(q.x, q.z);
            if (h > 0) {
              if (lista !== capim || h < 0.5 || Math.max(Math.abs(est.penas.altura(q.x + 0.7, q.z) - h), Math.abs(est.penas.altura(q.x, q.z + 0.7) - h)) > 0.3) return false;
              y += h; resto[0] *= 0.75;
            }
          }
          if (est.pontes?.length && est.naPonte(ss) > 0 && d < 12) return false;
          const p = est.pontoCentral(ss, lado * d);
          if (est.pertoDeOutroTrecho(p.x, p.z, i, d, margem) || this._pertoDeCasa(est, p.x, p.z, margem)) return;
          lista.push([p.x, y, p.z, ...resto]);
        };
        const nA = r() < 0.75 * Math.min(1, fArb) ? (r() < 0.4 * fArb ? 2 : 1) : 0;
        for (let a = 0; a < nA; a++) { const h = 0.7 + r() * 1.1; add(esp[3], hw + ac + 0.6 + r() * 14, 1.5, h * 4, r() * Math.PI, r(), h * 0.75); }
        if (r() < 0.7) add(capim, hw + 0.2 + r() * (ac + 1.8), 0.6, 0.45 + r() * 0.5, r() * Math.PI);
        // campo de capim alto em tufos (pampa de Achala)
        for (let a = 0; a < (VG.tufos ?? 0); a++) add(capim, hw + ac + 0.8 + r() * r() * 34, 0.6, 0.5 + r() * 0.5, r() * Math.PI);
        if (bosque > 0.05 && enc < 0.4 && r() < 0.45 * fOli) { const h = 3.5 + r() * 2.8; add(esp[0], hw + ac + W * 0.4 + 3 + r() * 26, 3, h * 2, r() * Math.PI, r(), h * 0.55); }
        if (r() < pPinho(enc)) { const h = 7 + r() * 7; add(esp[2], hw + ac + W + 2 + r() * 28, 3.5, h, r() * Math.PI, r(), h * 0.25); }
        if (r() < fCip) { const h = 8 + r() * 7; add(esp[1], hw + ac + (enc > 0.25 ? W + 1 : 2) + r() * 6, 2.5, h, r() * Math.PI, r(), h * 0.09); }
        if (r() < 0.5) add(pedras, hw + 0.1 + r() * ac, 0.2, 0.05 + r() * r() * 0.16, r());
        if (r() < 0.12) add(pedras, hw - 0.15 - r() * 0.8, -0.3, 0.035 + r() * 0.05, r());
        if (W > 0 && r() < 0.16 * fPed) add(pedras, hw + ac + 0.4 + r() * W, 0.5, 0.45 + r() * 0.9, r());
        // pinhal fechado: mais pinheiros de 30 a 110 m, onde o terreno vai até o relevo
        if (est.real && (VG.pinheiros ?? 0) > 0.4 && bosque > -0.25 && r() < VG.pinheiros * 0.55) {
          const h = 9 + r() * 7; add(esp[2], hw + 30 + r() * 80, 4, h, r() * Math.PI, r(), h * 0.25);
        }
      }
    }
    if (est.arvores) this._plantar(est, r, esp, (h) => {
      if (h < 2.2) return [3, h * 4, h * 0.75];
      if (r() < fCip * 0.5) return [1, h * 1.2, h * 0.1];
      return h > 7 || r() < (VG.pinheiros ?? 0.3) ? [2, h * 1.1, h * 0.25] : [0, h * 2, h * 0.55];
    });
    const malhas = [];
    const o = new THREE.Object3D(), cor = new THREE.Color();
    const pes = [];
    esp.forEach((lista, e) => {
      if (!lista.length) return;
      malhas.push(...this._instancias(planosCruzados(0.5, 1, e / 4 + 0.001, (e + 1) / 4 - 0.001, true), this.mat.arvore, lista,
        e === 3 ? ALCANCE.arbusto : ALCANCE.arvore, (m, [x, y, z, alt, giro, q], k) => {
          o.position.set(x, y - 0.2, z); o.rotation.set(0, giro, 0); o.scale.set(alt, alt, alt); o.updateMatrix();
          m.setMatrixAt(k, o.matrix);
          const b = 0.86 + q * 0.26;
          m.setColorAt(k, cor.setRGB(b * (0.96 + q * 0.08), b, b * (1.03 - q * 0.1)));
        }));
      for (const [x, y, z, , , q, raio] of lista) if (raio && (e !== 3 || q < 0.3)) pes.push([x, y, z, raio]);
    });
    if (pes.length) {
      const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
      malhas.push(...this._instancias(g, this.mat.sombraPe, pes, ALCANCE.sombra, (m, [x, y, z, raio], k) => {
        o.position.set(x, y + 0.06, z); o.rotation.set(0, 0, 0); o.scale.set(raio, 1, raio); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }, 1));
    }
    if (capim.length) {
      malhas.push(...this._instancias(planosCruzados(1, 0.5, 0, 1, false), this.mat.capim, capim, ALCANCE.capim, (m, [x, y, z, e, giro], k) => {
        o.position.set(x, y - 0.04, z); o.rotation.set(0, giro, 0); o.scale.set(e * 1.4, e, e * 1.4); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }));
    }
    malhas.push(...this._pedras(pedras, false, (q) => cor.setRGB((0.9 + q * 0.2) * 1.02, 0.9 + q * 0.2, (0.9 + q * 0.2) * 0.95)));
    return malhas;
  }

  // País de Gales: floresta plantada de abeto-de-sitka em talhões (adulto, replantado ou
  // cortado há pouco), capim alto na beira e na valeta, samambaia cor de ferrugem e bétulas
  // na borda da mata, tocos no corte raso, pilhas de toras à espera do caminhão. Fora da
  // mata do mapa, campo aberto.
  _vegetacaoGales(est) {
    const r = sorteio(est.semente * 31 + 13);
    const esp = [[], [], [], [], []];   // 0 e 1 abeto adulto, 2 bétula, 3 abeto jovem, 4 samambaia
    const capim = [], pedras = [], tocos = [], pilhas = [];
    const hVis = (s, d) => {
      const i0 = Math.floor(s / PASSO) * PASSO, i1 = Math.min(i0 + PASSO, est.n - 2);
      const h0 = this._alturaVisual(est, i0, d), h1 = this._alturaVisual(est, i1, d);
      if (h0 === null || h1 === null) return null;
      const t = (s - i0) / PASSO;
      return h0 * (1 - t) + h1 * t;
    };
    const doMapa = est.arvores ? esp.slice(0, 4) : [];   // estas vêm do mapa de copa, não do sorteio
    const VG = est.vegetacao, fAb = VG.abetos ?? 1, fMu = VG.mudas ?? 0.5, fSa = VG.samambaias ?? 0.8, fCa = VG.capim ?? 1, fBe = (VG.betulas ?? 0.07) / 0.07;
    let ultimaPilha = 0;
    for (let s = 2; s < est.n - 4; s += 2) {
      const i = Math.floor(s), hw = est.larg[i] / 2, k = est.kap[i], ac = est.acost[i];
      for (const lado of [-1, 1]) {
        const dentro = (lado > 0 && k > 0) || (lado < 0 && k < 0);
        const limite = Math.min(dentro ? this.raioMin[i] * 0.8 : 1e9, est.folgaLado(i, lado) - 2);
        const { enc, W } = est.taludeLado(i, lado);
        const vl = (lado > 0 ? est.valaD : est.valaE)[i] > 0.5 ? est.vala.largura : 0;
        const b = hw + ac + Math.max(vl, enc > 0 ? W : Math.min(W, 3));   // onde a mata pode começar
        const add = (lista, d, margem, ...resto) => {
          const ss = s + r() * 2;
          if (doMapa.includes(lista) || ((est.rochas || est.penas) && lista === pedras && resto[0] > 0.3)) return false;
          if (d > limite) return false;
          const y = hVis(ss, lado * d);
          if (y === null) return false;
          const p = est.pontoCentral(ss, lado * d);
          if (est.pertoDeOutroTrecho(p.x, p.z, i, d, margem) || this._pertoDeCasa(est, p.x, p.z, margem)) return false;
          lista.push([p.x, y, p.z, ...resto]);
          return true;
        };
        const cx = est.px[i] - est.tz[i] * lado * (b + 12), cz = est.pz[i] + est.tx[i] * lado * (b + 12);
        const mata = est.naMata(cx, cz), idade = mata ? idadeTalhao(est, cx, cz) : -1;
        const adulto = (d) => { const h = 13 + 8 * smoothstep(0.4, 0.7, idade) + r() * 5; add(esp[r() < 0.55 ? 0 : 1], d, 4.5, h, r() * Math.PI, r(), h * 0.2); };
        const jovem = (d, e0, e1) => { const h = e0 + r() * (e1 - e0); add(esp[3], d, 2, h, r() * Math.PI, r(), h * 0.28); };
        // beira: capim no acostamento, na valeta e no barranco
        for (let a = 0; a < 2; a++) if (r() < 0.8 * fCa) add(capim, hw + 0.12 + r() * (ac + vl + 1.4), 0.6, 0.4 + r() * 0.55, r() * Math.PI);
        if (r() < 0.45 * fCa) add(capim, b + r() * 9, 0.6, 0.6 + r() * 0.7, r() * Math.PI);
        if (idade >= 0.4) {
          if (r() < 0.6 * fAb) adulto(b + 3 + r() * 3.5);
          if (r() < 0.95 * fAb) adulto(b + 6 + r() * 11);
          if (r() < 0.75 * fAb) adulto(b + 16 + r() * 22);
          if (r() < 0.5 * fAb) adulto(b + 38 + r() * 75);
          if (r() < 0.12 * fMu) jovem(b + 0.6 + r() * 2.5, 1.2, 3.5);
          if (r() < 0.07 * fBe) { const h = 6 + r() * 5; add(esp[2], b + 0.8 + r() * 3, 3, h, r() * Math.PI, r(), h * 0.3); }
          if (r() < 0.22 * fSa) { const h = 0.7 + r() * 0.6; add(esp[4], b + 0.2 + r() * 3, 1, h * 4, r() * Math.PI, r(), h * 0.6); }
        } else if (idade >= 0.28) {
          for (let a = 0; a < 2; a++) if (r() < 1.5 * fMu) jovem(b + 1 + r() * 26, 1.6, 4.8);
          if (r() < 0.6 * fMu) jovem(b + 27 + r() * 60, 2.2, 5);
          if (r() < 0.3 * fSa) { const h = 0.7 + r() * 0.6; add(esp[4], b + 0.2 + r() * 6, 1, h * 4, r() * Math.PI, r(), h * 0.6); }
          if (r() < 0.05 * fBe) { const h = 5 + r() * 4; add(esp[2], b + 1 + r() * 12, 3, h, r() * Math.PI, r(), h * 0.3); }
        } else {
          // corte raso (com tocos) ou campo aberto: capim alto, samambaia e uma ou outra árvore
          if (mata) for (let a = 0; a < 2; a++) if (r() < 0.45) add(tocos, b + 0.8 + r() * 30, 0.8, 0.16 + r() * 0.14, r());
          if (r() < (mata ? 0.55 : 0.3) * fSa) { const h = 0.7 + r() * 0.7; add(esp[4], b + 0.2 + r() * 16, 1, h * 4, r() * Math.PI, r(), h * 0.6); }
          for (let a = 0; a < 2; a++) if (r() < 0.6 * fCa) add(capim, b + r() * 24, 0.6, 0.7 + r() * 0.8, r() * Math.PI);
          if (r() < 0.05) { const h = 4 + r() * 6; add(esp[2], b + 2 + r() * 30, 3, h, r() * Math.PI, r(), h * 0.3); }
          if (mata && r() < 0.1 * fMu) jovem(b + 1 + r() * 25, 0.8, 2.4);
        }
        if (r() < 0.4) add(pedras, hw + 0.1 + r() * (ac + vl), 0.2, 0.05 + r() * r() * 0.16, r());
        if (r() < 0.1) add(pedras, hw - 0.15 - r() * 0.8, -0.3, 0.03 + r() * 0.04, r());
        if (enc > 0.25 && r() < 0.05) add(pedras, b - r() * 1.5, 0.5, 0.25 + r() * 0.35, r());
        // pilha de toras: no plano, em trecho reto, no máximo uma a cada 260 m
        if (mata && idade < 0.55 && Math.abs(enc) < 0.3 && Math.abs(k) < 1 / 90 && s - ultimaPilha > 260 && s > est.inicio + 60 && r() < 0.05) {
          if (add(pilhas, b + 2.6, 4, Math.atan2(est.tz[i], est.tx[i]), r())) ultimaPilha = s;
        }
      }
    }
    if (est.arvores) this._plantar(est, r, esp, (h) => {
      if (r() < 0.07 * fBe && h > 3) return [2, h, h * 0.3];
      return h < 6 ? [3, h, h * 0.28] : [r() < 0.55 ? 0 : 1, h * 1.1, h * 0.2];
    });
    const malhas = [], o = new THREE.Object3D(), cor = new THREE.Color(), pes = [];
    // nada de mato por dentro das pilhas de toras
    const livre = (l) => (pilhas.length ? l.filter(([x, , z]) => !pilhas.some((p) => (p[0] - x) ** 2 + (p[2] - z) ** 2 < 9)) : l);
    esp.forEach((lista, e) => {
      lista = livre(lista);
      if (!lista.length) return;
      malhas.push(...this._instancias(planosCruzados(e < 2 ? 0.42 : 0.5, 1, e / 5 + 0.001, (e + 1) / 5 - 0.001, true), this.mat.arvore, lista,
        e === 4 ? ALCANCE.samambaia : ALCANCE.arvoreGales, (m, [x, y, z, alt, giro, q], k) => {
          o.position.set(x, y - (e === 4 ? 0.05 : 0.25), z); o.rotation.set(0, giro, 0); o.scale.set(alt, alt, alt); o.updateMatrix();
          m.setMatrixAt(k, o.matrix);
          const v = 0.82 + q * 0.32;
          m.setColorAt(k, cor.setRGB(v * (0.94 + q * 0.1), v, v * (1.05 - q * 0.12)));
        }));
      for (const [x, y, z, , , q, raio] of lista) if (raio && (e !== 4 || q < 0.3)) pes.push([x, y, z, raio]);
    });
    if (pes.length) {
      const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
      malhas.push(...this._instancias(g, this.mat.sombraPe, pes, ALCANCE.sombra, (m, [x, y, z, raio], k) => {
        o.position.set(x, y + 0.06, z); o.rotation.set(0, 0, 0); o.scale.set(raio, 1, raio); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }, 1));
    }
    if (capim.length) {
      malhas.push(...this._instancias(planosCruzados(1, 0.5, 0, 1, false), this.mat.capim, livre(capim), ALCANCE.capim, (m, [x, y, z, e, giro], k) => {
        o.position.set(x, y - 0.05, z); o.rotation.set(0, giro, 0); o.scale.set(e * 1.4, e, e * 1.4); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }));
    }
    if (tocos.length) {
      malhas.push(...this._instancias(this._geoToras([[0, 0, 0, 1]], 1.6, true), this.mat.tora, livre(tocos), ALCANCE.pedrinha, (m, [x, y, z, raio, q], k) => {
        o.position.set(x, y + 0.02, z); o.rotation.set((q - 0.5) * 0.2, q * 9, (0.5 - q) * 0.2); o.scale.set(raio, raio * (0.8 + q), raio); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }));
    }
    if (pilhas.length) {
      const toras = [];
      for (let n = 0; n < 5; n++) for (let j = 0; j < 9 - n; j++) toras.push([(j - (8 - n) / 2) * 0.37, 0.17 + n * 0.31, ((j * 7 + n * 3) % 5 - 2) * 0.05, 0.155 + ((j * 5 + n) % 4) * 0.012]);
      malhas.push(...this._instancias(this._geoToras(toras, 3.4, false), this.mat.tora, pilhas, ALCANCE.pedra, (m, [x, y, z, rumo, q], k) => {
        o.position.set(x, y - 0.05, z); o.rotation.set(0, -rumo, 0); o.scale.setScalar(1); o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
      }));
    }
    malhas.push(...this._pedras(pedras, true, (q) => cor.setRGB(0.86 + q * 0.24, 0.88 + q * 0.24, 0.9 + q * 0.24)));
    return malhas;
  }

  // O mapa da neve (fração coberta, em quadros de 10 m) vira uma textura de um canal só para o chão
  _carregarNeve(est) {
    const U = this.uFoto, N = est.neve;
    this._neve?.dispose(); this._neve = U.mapaNeve.value = null; U.neveFoto.value = 0;
    if (!N) return;
    const t = new THREE.DataTexture(N.g, N.nc, N.nl, THREE.RedFormat);
    t.unpackAlignment = 1; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    this._neve = U.mapaNeve.value = t;
    U.areaNeve.value.set(N.x0, N.z0, N.nc * N.passo, N.nl * N.passo); U.neveFoto.value = 1;
  }

  // A foto do satélite que dá a cor do chão. Enquanto não chega (ou se faltar), valem as texturas.
  _carregarFoto(est) {
    const U = this.uFoto, S = est.satelite, ganho = VISUAL[this.temaAtual].foto ?? 1;
    U.ganhoFoto.value = 0;
    if (!S) return;
    U.areaFoto.value.set(S.x0, S.z0, S.w, S.h);
    if (this._foto?.name === est.id) { U.ganhoFoto.value = ganho; return; }
    new THREE.TextureLoader().load(`dados/estagios/${est.id}.jpg`, (t) => {
      if (this.est.id !== est.id) { t.dispose(); return; }
      t.name = est.id; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      this._foto?.dispose();
      this._foto = U.mapaFoto.value = t;
      U.ganhoFoto.value = ganho;
    });
  }

  // Percorre os pontos do mapa (árvores ou pedras) que caem na faixa de terreno: fn(x, y, z, valor, inclinação do chão)
  _noChao(est, P, margem, fn) {
    const dica = { i: 0 };
    for (let q = 0; q < P.n; q++) {
      const x = P.x[q], z = P.z[q], { i, u, d } = est._localizar(x, z, dica), ad = Math.abs(d), lado = Math.sign(d);
      const dentro = lado * est.kap[i] > 0;
      if (ad < est.larg[i] / 2 + margem || ad > Math.min(dentro ? this.raioMin[i] * 0.85 : 1e9, est.folgaLado(i, lado), 124)) continue;
      if (est.pertoDeOutroTrecho(x, z, i, d, margem) || this._pertoDeCasa(est, x, z, 0.5)) continue;
      const h = (e) => est.alturaVista(i, u, d + e);
      fn(x, h(0) - 0.004 * ad, z, P.v[q], Math.abs(h(0.7) - h(-0.7)) / 1.4, ad - est.larg[i] / 2, i, P.s ? P.s[q] : est.muro ? est.sombraEm(i, d) : 0, d, q);
    }
  }

  // As árvores do mapa, cada uma no seu lugar e com a sua altura; `especie` escolhe
  // [coluna do atlas, escala, raio da sombra] pela altura (e, se quiser, pelo lugar e pela
  // distância à beira da estrada)
  _plantar(est, r, esp, especie, vizinhas = null) {
    const poe = (x, y, z, h, incl, fora, i, sombra, d, q) => {
      const E = especie(h, x, z, fora, y, i, d, q); if (!E) return;       // (clareira)
      const [e, escala, raio] = E;
      // perto da estrada os dois planos da árvore ficam a 45 graus dela: quem vem pela pista
      // nunca vê um deles de perfil, como uma tira em pé
      const giro = fora < 40 ? Math.PI / 4 - Math.atan2(est.tz[i], est.tx[i]) + (r() - 0.5) * 0.5 : r() * Math.PI;
      esp[e].push([x, y, z, escala, giro, r(), raio, sombra]);
    };
    this._noChao(est, est.arvores, 1.2, poe);
    if (vizinhas) {
      // O mapa de copa não separa todas as árvores de uma mata fechada. `vizinhas(x, z)` diz
      // quantas faltam em volta de cada uma; elas entram sorteadas a poucos metros, um pouco
      // mais baixas, e longe da estrada só uma parte (de lá as copas se tapam)
      const A = est.arvores, X = [], Z = [], V = [];
      for (let q = 0; q < A.n; q++) for (let k = vizinhas(A.x[q], A.z[q]); k > 0; k--) {
        const a = r() * 2 * Math.PI, d = 2.4 + r() * 3.4;
        X.push(A.x[q] + Math.cos(a) * d); Z.push(A.z[q] + Math.sin(a) * d); V.push(A.v[q] * (0.55 + r() * 0.42));
      }
      this._noChao(est, { n: X.length, x: X, z: Z, v: V }, 1.2, (x, y, z, h, incl, fora, i) => { if (fora < 60 || r() < 0.45) poe(x, y, z, h, incl, fora, i); });
    }
    this._mataDeLonge(est, r, esp, especie);
  }

  // Além da faixa detalhada (de 125 a uns 450 m) a mata do mapa segue em árvores mais ralas e
  // maiores, em pé no relevo: sem elas o morro coberto de mata parecia um gramado
  _mataDeLonge(est, r, esp, especie) {
    const R = est.relevo, { nx, nz, passo, x0, z0, dm } = R;
    if (!R.mata) return;
    const perto = new Map(), RAIO = 7;                       // célula da grade -> ponto da estrada mais próximo
    for (let i = 0; i < est.n; i += 20) {
      const gx = (est.px[i] - x0) / passo, gz = (est.pz[i] - z0) / passo;
      for (let b = Math.ceil(gz - RAIO); b <= gz + RAIO; b++) for (let a = Math.ceil(gx - RAIO); a <= gx + RAIO; a++) {
        if (a < 1 || b < 1 || a >= nx - 1 || b >= nz - 1) continue;
        const k = b * nx + a, d = (a - gx) ** 2 + (b - gz) ** 2, v = perto.get(k);
        if (!v || d < v[0]) perto.set(k, [d, i]);
      }
    }
    let soma = 0, n = 0;
    for (const h of est.arvores.v) if (h > 4) { soma += h; n++; }
    const media = n ? soma / n : 8;
    for (const [k, [, i]] of perto) {
      if (!((R.mata[k >> 3] >> (k & 7)) & 1)) continue;
      const a = k % nx, b = (k - a) / nx;
      for (let q = 0; q < 6; q++) {
        const u = r(), v = r(), x = x0 + (a - 0.5 + u) * passo, z = z0 + (b - 0.5 + v) * passo;
        let d2 = 1e9;
        for (let j = Math.max(0, i - 100); j <= Math.min(est.n - 1, i + 100); j += 10) d2 = Math.min(d2, (x - est.px[j]) ** 2 + (z - est.pz[j]) ** 2);
        if (d2 < 128 * 128) continue;
        const fx = (x - x0) / passo, fz = (z - z0) / passo, ga = Math.floor(fx), gb = Math.floor(fz), s = fx - ga, t = fz - gb, c = gb * nx + ga;
        const yf = R.fino ? est.alturaFina(x, z) : NaN;      // onde há a grade fina, é nela que a árvore pisa
        const y = Number.isNaN(yf) ? (s + t <= 1 ? dm[c] * (1 - s - t) + dm[c + 1] * s + dm[c + nx] * t : dm[c + nx + 1] * (s + t - 1) + dm[c + nx] * (1 - s) + dm[c + 1] * (1 - t)) / 10 : yf;
        const [e, escala] = especie(media * (0.8 + r() * 0.5), x, z, 999, y);
        esp[e].push([x, y - 0.8, z, escala * 1.35, r() * Math.PI, r(), 0, est.arvores.s ? escala * 0.7 : this.lugar?.sombraLonge ? Math.max(0, this._sombraDoRelevo(est)(x, z) - y) : 0]);
      }
    }
  }

  // Granito à vista: matacões e lajes arredondados pelo tempo, meio enterrados
  _rochedos(est) {
    const T = VISUAL[this.temaAtual].rocha || [1, 1, 1], grupos = [[], [], []], r = sorteio(est.semente * 13 + 5);
    // na ladeira a pedra entra mais no morro, para não parecer pousada nele
    this._noChao(est, est.rochas, 0.8, (x, y, z, t, incl) => grupos[t < 0.6 ? 0 : t < 1.7 ? 1 : 2].push([x, y - 0.65 * t * Math.min(1, incl), z, t, r()]));
    const o = new THREE.Object3D(), cor = new THREE.Color();
    const malhas = grupos.flatMap((lista, g) => (lista.length ? this._instancias(this._geoMatacao(g), this.mat.pedra, lista, [110, 240, 900][g], (m, [x, y, z, t, q], k) => {
      const chata = 0.42 + 0.5 * ((q * 7.13) % 1);
      o.position.set(x, y - t * chata * 0.3, z); o.rotation.set((q - 0.5) * 0.35, q * 40, (((q * 3.7) % 1) - 0.5) * 0.35);
      o.scale.set(t * (0.85 + ((q * 5.3) % 1) * 0.5), t * chata, t); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      const v = 0.84 + q * 0.3;
      m.setColorAt(k, cor.setRGB(v * T[0], v * T[1], v * T[2]));
    }, 0, [100, 100, 200][g]) : []));
    // só o pedaço em volta do carro tem a pedra redonda; no resto, um quarto dos triângulos
    const simples = this._geoMatacao(0);
    for (const m of malhas) { m.userData.inteira = m.geometry; m.userData.simples = simples; }
    return malhas;
  }

  // Paredão de granito: faces planas (a normal sai da própria face), textura projetada de cima ou
  // de lado conforme a inclinação, líquen escuro nas manchas, capim nas bancadas e o pé na sombra
  _materialPena() {
    this.uPena = { granito: { value: this.tex.macro } };       // o granito entra com o tema do estágio
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.mapaGranito = this.uPena.granito; sh.uniforms.mapaMacro = { value: this.tex.macro };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float alt;\nvarying float vAlt;\nvarying vec3 vP;\nvarying vec3 vLisa;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = alt;\nvP = position;\nvLisa = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D mapaGranito;
          uniform sampler2D mapaMacro;
          varying float vAlt;
          varying vec3 vP;
          varying vec3 vLisa;
          vec3 normalPena;
          // a textura vista dos três lados, com peso: x altura, yzw inclinação no espaço do mundo
          vec4 granito( float e, vec3 w ) {
            vec3 a = texture2D( mapaGranito, vP.zy * e ).rgb - 0.5, b = texture2D( mapaGranito, vP.xz * e + 0.37 ).rgb - 0.5, c = texture2D( mapaGranito, vP.xy * e + 0.71 ).rgb - 0.5;
            return vec4( a.r, 0.0, a.b, a.g ) * w.x + vec4( b.r, b.g, 0.0, b.b ) * w.y + vec4( c.r, c.g, c.b, 0.0 ) * w.z;
          }`)
        .replace('#include <map_fragment>', `
          // normal da face pela posição vista da câmera: longe da origem falta precisão à do mundo
          vec3 nf = normalize( ( vec4( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ), 0.0 ) * viewMatrix ).xyz );
          vec3 nl = normalize( vLisa );
          vec3 w = abs( nl ); w = w * w * w; w /= w.x + w.y + w.z;
          vec4 g1 = granito( 0.31, w ), g2 = granito( 0.067, w );
          vec3 mac = texture2D( mapaMacro, vP.xz * 0.021 + vP.y * 0.013 ).rgb, mic = texture2D( mapaMacro, vP.xz * 0.11 + vP.y * 0.09 ).rgb;
          float perto = 1.0 - smoothstep( 30.0, 120.0, length( vViewPosition ) );
          float relevo = g1.x * mix( 0.5, 1.0, perto ) + g2.x;
          vec3 pedra = mix( vec3( 0.31, 0.295, 0.265 ), vec3( 0.49, 0.465, 0.41 ), smoothstep( 0.3, 0.7, mac.r * 0.6 + mic.r * 0.4 ) ) * clamp( 1.0 + 1.5 * relevo, 0.25, 1.7 );
          // líquen amarelado nas partes altas e água escura escorrida nas paredes
          pedra = mix( pedra, vec3( 0.44, 0.39, 0.24 ) * ( 1.0 + relevo ), 0.5 * smoothstep( 0.5, 0.66, mic.g * 0.55 + mac.b * 0.45 + 0.25 * g1.x ) );
          float escorre = texture2D( mapaMacro, vec2( ( vP.x + vP.z ) * 0.16, vP.y * 0.05 ) ).b;
          pedra *= 1.0 - 0.28 * smoothstep( 0.52, 0.66, escorre ) * ( 1.0 - smoothstep( 0.45, 0.75, nl.y ) );
          normalPena = normalize( mix( nf * sign( dot( nf, nl ) ), nl, 0.4 ) ) - mix( 0.8, 1.5, perto ) * g2.yzw - 1.7 * perto * g1.yzw;
          // capim e terra juntam nos baixos e nas partes planas, com a beira roída pelo relevo da pedra
          float capim = smoothstep( 0.02, 0.16, nl.y - 0.86 + ( mic.g - 0.5 ) * 0.5 + ( mac.g - 0.52 ) * 0.7 - 0.45 * relevo );
          pedra = mix( pedra, mix( vec3( 0.24, 0.185, 0.085 ), vec3( 0.42, 0.33, 0.17 ), clamp( 0.5 + 2.2 * g1.x + mic.r - 0.5, 0.0, 1.0 ) ), capim );
          diffuseColor.rgb *= pedra * mix( 0.55, 1.0, smoothstep( -0.2, 1.0, vAlt ) );`)
        // o grão e as fraturas também mexem na luz, senão a face grande fica lisa como papelão
        .replace('#include <normal_fragment_maps>', `
          normal = normalize( ( viewMatrix * vec4( normalPena, 0.0 ) ).xyz );`);
    };
    m.customProgramCacheKey = () => 'pena';
    return m;
  }

  // Monta os paredões em volta da câmera, até `quantos` pedaços por quadro (Infinity: todos), e
  // solta os que ficaram para trás
  _penasPerto(cam, quantos) {
    const { est, prontas, chao } = this._penas, P = est.penas;
    if (!prontas.size) quantos = Infinity;
    const R = est.relevo, dica = { i: 0 };
    // altura do terreno numa malha de 4 m, guardada: os vértices da rocha ficam entre os pontos dela
    const base = (a, b) => {
      const k = (b + 32768) * 65536 + a + 32768;
      let y = chao.get(k);
      if (y !== undefined) return y;
      const x = a * 4, z = b * 4, L = est._localizar(x, z, dica), d = L.d, fx = (x - R.x0) / R.passo, fz = (z - R.z0) / R.passo;
      if (Math.abs(d) < Math.min(124, est.folgaLado(L.i, Math.sign(d) || 1))) y = est.alturaSD(L.i, L.u, d, false);
      else {
        const i = Math.max(0, Math.min(R.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(R.nz - 2, Math.floor(fz))), u = fx - i, v = fz - j, q = j * R.nx + i;
        y = ((R.dm[q] * (1 - u) + R.dm[q + 1] * u) * (1 - v) + (R.dm[q + R.nx] * (1 - u) + R.dm[q + R.nx + 1] * u) * v) / 10 - 0.5;
      }
      chao.set(k, y);
      return y;
    };
    // junto da estrada o corte do morro é mais fino que a malha de 4 m
    const exato = (x, z) => { const L = est._localizar(x, z, dica); return est.alturaSD(L.i, L.u, L.d, false); };
    const terreno = (x, z) => {
      const a = Math.floor(x / 4), b = Math.floor(z / 4), u = x / 4 - a, v = z / 4 - b;
      return (base(a, b) * (1 - u) + base(a + 1, b) * u) * (1 - v) + (base(a, b + 1) * (1 - u) + base(a + 1, b + 1) * u) * v;
    };
    for (let q = 0; q < P.niveis.length; q++) {
      const N = P.niveis[q], lado = N.passo * 64, alc = ALCANCE_PENAS[q];
      const longe = (tx, tz) => Math.hypot(Math.max(0, Math.abs(cam.x - N.x0 - (tx + 0.5) * lado) - lado / 2), Math.max(0, Math.abs(cam.z - N.z0 - (tz + 0.5) * lado) - lado / 2));
      const T = Math.ceil(alc / lado), cx = Math.floor((cam.x - N.x0) / lado), cz = Math.floor((cam.z - N.z0) / lado);
      for (let tz = Math.max(0, cz - T); tz <= cz + T; tz++) for (let tx = Math.max(0, cx - T); tx <= cx + T; tx++) {
        const chave = tz * 256 + tx, id = q * 65536 + chave;
        if (tx > 255 || prontas.has(id) || !N.pedacos.has(chave) || quantos <= 0 || longe(tx, tz) > alc) continue;
        quantos--;
        const D = P.malha(q, chave, q === 0 ? exato : terreno), g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(D.pos, 3)); g.setAttribute('alt', new THREE.BufferAttribute(D.alt, 1));
        g.setIndex(new THREE.BufferAttribute(D.tri, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
        const m = new THREE.Mesh(g, this.mat.pena);
        this.estagioGrupo.add(m); prontas.set(id, { m, q, tx, tz });
      }
      for (const [id, p] of prontas) if (p.q === q && longe(p.tx, p.tz) > alc * 1.2) { this.estagioGrupo.remove(p.m); p.m.geometry.dispose(); prontas.delete(id); }
    }
    if (chao.size > 60000) chao.clear();
  }

  // Matacão: esfera deformada, com a luz lisa e a base escura de terra
  _geoMatacao(g) {
    const geo = new THREE.IcosahedronGeometry(1, g === 0 ? 0 : 1), cores = [];
    // a pedra fica enterrada até 0,3 da altura: as faces todas abaixo disso nunca aparecem
    const P0 = geo.attributes.position, ficam = [];
    for (let i = 0; i < P0.count; i += 3) if (Math.max(P0.getY(i), P0.getY(i + 1), P0.getY(i + 2)) > (g === 0 ? -0.4 : 0.05)) ficam.push(i, i + 1, i + 2);
    for (const n of ['position', 'normal', 'uv']) {
      const a = geo.attributes[n], b = new Float32Array(ficam.length * a.itemSize);
      ficam.forEach((i, k) => { for (let q = 0; q < a.itemSize; q++) b[k * a.itemSize + q] = a.array[i * a.itemSize + q]; });
      geo.setAttribute(n, new THREE.BufferAttribute(b, a.itemSize));
    }
    const { position: p, normal: nr, uv } = geo.attributes;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 1 + 0.16 * Math.sin(x * 2.3 + g * 2 + y) * Math.cos(z * 2.1 + g) + 0.1 * Math.sin(y * 3.7 + z * 2.9 + x * 1.3 + g);
      const f = n * (0.74 + 0.2 / Math.max(Math.abs(x), Math.abs(y), Math.abs(z)));   // um pouco quadrada, como bloco gasto
      p.setXYZ(i, x * f, y * f, z * f);
      // a luz fica no meio do caminho entre a face e a esfera: arredondada, mas com planos
      const l = Math.hypot(x, y * 1.35, z), nx = nr.getX(i) * 0.35 + 0.65 * x / l, ny = nr.getY(i) * 0.35 + 0.88 * y / l, nz = nr.getZ(i) * 0.35 + 0.65 * z / l, m = Math.hypot(nx, ny, nz);
      nr.setXYZ(i, nx / m, ny / m, nz / m);
      uv.setXY(i, (x + y * 0.4) * f * 0.7, (z + y * 0.8) * f * 0.7);
      const c = 0.55 + 0.45 * Math.min(1, Math.max(0, (y * f + 0.55) / 0.9));
      cores.push(c, c * 0.985, c * 0.95);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
    return geo;
  }

  // Altura do chão desenhado no ponto (s, d), entre duas estações da malha
  _alturaEm(est, s, d) {
    const i0 = Math.floor(s / PASSO) * PASSO, i1 = Math.min(i0 + PASSO, est.n - 2);
    const h0 = this._alturaVisual(est, i0, d), h1 = this._alturaVisual(est, i1, d);
    if (h0 === null || h1 === null) return null;
    const t = (s - i0) / PASSO;
    return h0 * (1 - t) + h1 * t;
  }

  // Verdadeiro se (x, z) cai dentro (ou a menos de 'margem' m) de uma casa do mapa
  _pertoDeCasa(est, x, z, margem) {
    if (!est.casas?.length) return false;
    if (!est._casas) {
      est._casas = new Map();
      for (const c of est.casas) {
        const k = Math.floor(c[0] / 60) * 65536 + Math.floor(c[1] / 60);
        if (!est._casas.has(k)) est._casas.set(k, []);
        est._casas.get(k).push(c);
      }
    }
    const cx = Math.floor(x / 60), cz = Math.floor(z / 60);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const [hx, hz, rumo, comp, larg] of est._casas.get((cx + a) * 65536 + cz + b) || []) {
        const dx = x - hx, dz = z - hz, c = Math.cos(rumo), s = Math.sin(rumo);
        if (Math.abs(dx * c + dz * s) < comp / 2 + margem && Math.abs(dz * c - dx * s) < larg / 2 + margem) return true;
      }
    }
    return false;
  }

  // Estradas com relevo a laser: a mata fica onde o mapa diz que é mata. Nova Zelândia:
  // mata nativa fechada com fetos arbóreos na beira, moitas e pasto fora dela. Pikes Peak:
  // abetos até a linha das árvores (cada vez menores) e daí para cima só capim e granito.
  _vegetacaoMapa(est) {
    const r = sorteio(est.semente * 31 + 17), pikes = this.temaAtual === 'pikes', costa = !!VISUAL[this.temaAtual].costa, VG = est.vegetacao;
    const esp = [[], [], [], [], []], capim = [], pedras = [];
    const doMapa = est.arvores ? esp.slice(0, 4) : [];   // estas vêm do mapa de copa, não do sorteio
    const fMa = VG.mata ?? 1, fFe = VG.fetos ?? 0, fCa = VG.capim ?? 1, fPe = VG.pedras ?? 0.6;
    for (let s = 2; s < est.n - 4; s += 2) {
      const i = Math.floor(s), hw = est.larg[i] / 2, k = est.kap[i], ac = est.acost[i];
      for (const lado of [-1, 1]) {
        const dentro = (lado > 0 && k > 0) || (lado < 0 && k < 0);
        const limite = Math.min(dentro ? this.raioMin[i] * 0.8 : 1e9, est.folgaLado(i, lado) - 2);
        const { enc, W } = est.taludeLado(i, lado), corte = enc > 0 ? W : 0;
        const b = hw + ac + 0.8 + Math.min(corte, 3);
        const add = (lista, d, margem, ...resto) => {
          const ss = s + r() * 2;
          if (doMapa.includes(lista) || ((est.rochas || est.penas) && lista === pedras && resto[0] > 0.3)) return false;
          if (d > limite) return;
          const y = this._alturaEm(est, ss, lado * d);
          if (y === null) return;
          const p = est.pontoCentral(ss, lado * d);
          if (est.pertoDeOutroTrecho(p.x, p.z, i, d, margem) || this._pertoDeCasa(est, p.x, p.z, margem)) return;
          if (est.neve && lista !== pedras && est.neveEm(p.x, p.z) > 0.3) return;      // nem capim nem moita em cima da neve
          lista.push([p.x, y, p.z, ...resto]);
        };
        const mataEm = (d) => est.naMata(est.px[i] - est.tz[i] * lado * d, est.pz[i] + est.tx[i] * lado * d);
        const planta = (e, d, margem, h, raio) => add(esp[e], d, margem, h, r() * Math.PI, r(), raio);
        if (r() < 0.8 * fCa) add(capim, hw + 0.1 + r() * (ac + 1.6), 0.6, 0.35 + r() * 0.5, r() * Math.PI);
        if (r() < 0.6 * fCa) add(capim, b + r() * 8, 0.6, 0.45 + r() * 0.6, r() * Math.PI);
        if (pikes) {
          const falta = est.linhaArvores - est.py[i];          // m até a linha das árvores
          const vigor = smoothstep(0, 220, falta), tam = 0.35 + 0.65 * smoothstep(0, 380, falta);
          for (const [d, q] of [[b + 1.8 + r() * 4, 0.42], [b + 6 + r() * 12, 0.62], [b + 18 + r() * 22, 0.55], [b + 40 + r() * 75, 0.6]]) {
            const mata = mataEm(d);
            if (falta > 0 && r() < q * fMa * vigor * (mata ? 1 : 0.13)) {
              const e = r() < 0.4 ? 0 : r() < 0.7 ? 1 : r() < 0.7 ? 3 : 2, h = tam * ([13, 11, 10, 4.5][e] + r() * [8, 7, 6, 4][e]);
              planta(e, d, 3, h, h * 0.2);
            }
          }
          if (falta > -120 && r() < 0.3) { const h = 0.4 + r() * 0.7; planta(4, b + r() * 14, 1, h * 4, h * 0.7); }
          if (r() < 0.3) add(pedras, hw + 0.1 + r() * ac, 0.2, 0.04 + r() * r() * 0.14, r());
          if (r() < 0.22 * fPe) add(pedras, b + r() * 9, 0.6, 0.12 + r() * r() * 0.8, r());
          if (falta < 60 && r() < 0.16 * fPe) add(pedras, b + 1 + r() * r() * 45, 1, 0.35 + r() * r() * 1.3, r());
        } else {
          if (mataEm(b + 6)) {
            if (r() < 0.62 * fMa) { const h = 5 + r() * 6; planta(r() < 0.55 ? 0 : 1, b + 2 + r() * 3.5, 3, h, h * 0.25); }
            if (r() < 0.8 * fMa) { const h = 8 + r() * 8; planta(r() < 0.6 ? 0 : 1, b + 5 + r() * 10, 4, h, h * 0.25); }
            if (r() < 0.28 * fFe) { const h = 3 + r() * 3.6; planta(2, b + 1.8 + r() * 6, 2, h * 1.25, h * 0.3); }
            if (r() < 0.3 * fFe) { const h = 0.8 + r() * 0.8; planta(4, b + r() * 3, 1, h * 4, h * 0.6); }
          } else {
            if (r() < 0.035) { const h = 5 + r() * 7; planta(r() < 0.5 ? 1 : 3, b + 4 + r() * 12, 4, h, h * 0.25); }
            if (r() < 0.05 * fFe) { const h = 0.8 + r() * 0.9; planta(4, b + r() * 6, 1, h * 4, h * 0.6); }
            if (r() < 0.5 * fCa) add(capim, b + 3 + r() * 20, 0.6, 0.4 + r() * 0.5, r() * Math.PI);
          }
          for (const [d, q, e] of [[b + 15 + r() * 22, 0.6, 9], [b + 38 + r() * 75, 0.62, 10]]) {
            if (r() < q * fMa * (mataEm(d) ? 1 : 0.03)) { const h = e + r() * 7; planta(r() < 0.55 ? 0 : 1, d, 4, h, h * 0.25); }
          }
          if (r() < 0.25) add(pedras, hw + 0.1 + r() * ac, 0.2, 0.04 + r() * r() * 0.12, r());
        }
        if (r() < 0.1) add(pedras, hw - 0.15 - r() * 0.7, -0.3, 0.03 + r() * 0.04, r());
      }
    }
    if (est.arvores) this._plantar(est, r, esp, (h, x, z, fora, y) => {
      if (pikes) {
        // A altura é a do mapa de copa corrigida pelo laser. A espécie vai pela altitude: embaixo
        // (até uns 3050 m) pinheiro ponderosa e abeto-de-douglas; daí até a linha das árvores,
        // espruce e abeto subalpino; perto dela, limber e bristlecone. O álamo vem em capões.
        const falta = est.linhaArvores - y, baixo = 1 - smoothstep(110, 300, y), mata = est.naMata(x, z);
        const capao = ruido2(x / 75, z / 75, 71) + 0.5 * ruido2(x / 24, z / 24, 72);
        let e;
        if (h > 5 && falta > 140 && capao > 0.5 && r() < 0.85) e = 3;
        else if (r() < 0.06 + 0.5 * baixo + 0.3 * (1 - smoothstep(40, 170, falta))) e = 2;
        else e = r() < 0.42 - 0.2 * baixo ? 1 : 0;
        let escala = h * (e === 3 ? 1 : 1.08);
        // a saia do espruce e do abeto desce até o chão: rente à estrada a árvore encolhe até caber
        if (e < 2) escala = Math.min(escala, (fora + 0.9) / (e ? 0.115 : 0.16));
        return [e, escala, mata && fora > 14 ? 0 : Math.min(escala * 0.14, 2.4)];
      }
      if (costa) {
        // Mata da costa: copas largas, que encostam umas nas outras. Kānuka nas baixas e na
        // beira da estrada (a copa dela fica no alto dos caules e não tapa a pista), mata
        // fechada nas altas, fetos arbóreos e, mais no pasto, uma árvore-repolho. Dentro da
        // mata não vai sombra no pé: o chão ali já é escuro.
        const mata = est.naMata(x, z), sombra = mata ? 0 : 1;
        if (h < 2.4) return [4, Math.min(h, 1.8) * 4, h * 0.6 * sombra];
        if (h < 7 && r() < 0.16 * fFe) return [2, Math.min(h * 1.25, (fora + 1.3) * 3), h * 0.3 * sombra];
        if (h < 9 && r() < (mata ? 0.03 : 0.14)) return [3, Math.max(h, 4.5) * 1.1, h * 0.12];
        // a copa que desce até o chão não pode entrar na pista: rente à estrada vai a kānuka,
        // e a baixa encolhe até caber
        let escala = Math.max(h, 3.6) * 1.12, e = h < 5 + r() * 5 ? 1 : 0;
        if (fora < 0.45 * escala + 0.3) {
          // (na beira da mata alta, metade são árvores menores, de copa cheia, na frente das grandes)
          if (r() < 0.5 && fora > 1.6) { e = 0; escala = (fora + 0.3) * 2.2; } else e = 1;
        }
        if (e === 1 && escala < 8) escala = Math.min(escala, (fora + 1) * 2.4);
        return [e, escala, h * 0.34 * sombra];
      }
      if (h < 2.4) return [4, Math.min(h, 1.8) * 4, h * 0.6];
      if (h < 7 && r() < 0.2 * fFe) return [2, h * 1.25, h * 0.3];
      return [r() < 0.05 ? 3 : r() < 0.58 ? 0 : 1, h * 1.08, h * 0.25];
    }, pikes ? (x, z) => (est.naMata(x, z) ? 1 + (r() < 0.3 ? 1 : 0) : r() < 0.3 ? 1 : 0) : null);
    return this._malhasPlantas(esp, capim, pedras, {
      larg: pikes ? [0.42, 0.42, 0.42, 0.42, 0.5] : costa ? [0.9, 0.82, 0.66, 0.6, 0.6] : [0.62, 0.56, 0.62, 0.46, 0.5],
      // (Pikes: a placa recortada ao desenho de cada espécie, medido no atlas: espruce e abeto em ponta,
      // álamo de tronco nu embaixo, moita só no pé da figura)
      recorte: pikes ? [[0.84, 0.2], [0.66, 0.26], [1, 1], [0.46, 1], [0.9, 0.72, 0.25]] : [],
      tom: pikes ? [1.22, 1.06, 0.95] : [0.98, 1, 0.95], musgoso: !pikes,
    });
  }

  // As plantas de um estágio instanciadas: `esp`, uma lista por coluna do atlas (`colunas`), com a largura e o
  // recorte de cada uma (as `baixas` só aparecem de perto); a sombra no pé, o capim e as pedras soltas
  _malhasPlantas(esp, capim, pedras, { larg, recorte = [], tom = [1, 1, 1], musgoso = false, colunas = 5, baixas = [4], celula = 400 }) {
    const malhas = [], o = new THREE.Object3D(), cor = new THREE.Color(), pes = [];
    const poe = (afunda) => (m, [x, y, z, e, giro, q], k) => {
      o.position.set(x, y - afunda, z); o.rotation.set(0, giro, 0); o.scale.set(e, e, e); o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      const v = 0.8 + q * 0.34;
      m.setColorAt(k, cor.setRGB(v * (0.93 + q * 0.12), v, v * (1.05 - q * 0.14)));
    };
    esp.forEach((lista, e) => {
      if (!lista.length) return;
      const baixa = baixas.includes(e);
      malhas.push(...this._instancias(planosCruzados(larg[e], 1, e / colunas + 0.001, (e + 1) / colunas - 0.001, true, ...(recorte[e] || [])), this.mat.arvore, lista,
        baixa ? ALCANCE.samambaia : ALCANCE.arvoreGales, poe(baixa ? 0.05 : 0.25), 0, celula));
      for (const [x, y, z, , , q, raio] of lista) if (raio && (!baixa || q < 0.3)) pes.push([x, y, z, raio]);
    });
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    malhas.push(...this._instancias(g, this.mat.sombraPe, pes, ALCANCE.sombra, (m, [x, y, z, raio], k) => {
      o.position.set(x, y + 0.06, z); o.rotation.set(0, 0, 0); o.scale.set(raio, 1, raio); o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    }, 1));
    malhas.push(...this._instancias(planosCruzados(1.4, 0.5 * 1.3, 0, 1, false), this.mat.capim, capim.map(([x, y, z, e, giro, som]) => [x, y, z, e, giro, 0.5, 0, som]), ALCANCE.capim, poe(0.05)));
    malhas.push(...this._pedras(pedras, musgoso, (q) => cor.setRGB((0.86 + q * 0.26) * tom[0], (0.86 + q * 0.26) * tom[1], (0.86 + q * 0.26) * tom[2])));
    return malhas;
  }

  // Toras juntas numa geometria só: cada uma [x, y, z, raio], de 'comp' m, com a casca no
  // lado esquerdo da textura e o corte no direito. Em pé (toco) ou deitadas ao longo de z.
  _geoToras(toras, comp, empe) {
    const pos = [], nor = [], uv = [];
    for (const [x, y, z, raio] of toras) {
      const c = new THREE.CylinderGeometry(raio, raio * (empe ? 1.25 : 1.04), comp, 8, 1), nLado = 9 * 2;
      const u = c.attributes.uv;
      for (let k = 0; k < u.count; k++) u.setX(k, k < nLado ? 0.01 + u.getX(k) * 0.48 : 0.5 + u.getX(k) * 0.5);
      if (!empe) c.rotateX(Math.PI / 2);
      c.translate(x, y, z);
      const g = c.toNonIndexed();
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  // Instâncias em pedaços de 400 x 400 m: a câmera só desenha os pedaços que estão na
  // frente dela, e cada tipo só até o seu alcance (a pedrinha some antes da árvore).
  _instancias(geo, mat, lista, alcance, por, ordem = 0, celula = 400) {
    const grupos = new Map();
    for (const it of lista) {
      const k = Math.floor(it[0] / celula) * 65536 + Math.floor(it[2] / celula);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(it);
    }
    const malhas = [];
    for (const itens of grupos.values()) {
      // material que recebe a sombra da mata: até que altura ela vai em cada árvore, num atributo à parte
      const m = new THREE.InstancedMesh(mat.userData.sombra ? comSombra(geo, itens, mat.userData.sombra) : geo, mat, itens.length);
      itens.forEach((it, k) => por(m, it, k));
      m.computeBoundingSphere();
      m.userData.alcance = alcance;
      // o miúdo (capim, samambaia, pedrinhas, sombras de pé) fica na camada 1: a câmera do
      // jogo vê, a dos retrovisores não, e cada espelho custa bem menos
      if (alcance <= 350) m.layers.set(1);
      m.renderOrder = ordem;
      malhas.push(m);
    }
    return malhas;
  }

  // Pedras: as pequenas (beira da pista) com 20 triângulos, as grandes com 80
  _pedras(pedras, musgoso, tom) {
    const o = new THREE.Object3D(), malhas = [];
    for (const grande of [false, true]) {
      const lista = pedras.filter((p) => (p[3] > 0.3) === grande);
      if (!lista.length) continue;
      malhas.push(...this._instancias(this._geoPedra(musgoso, grande ? 1 : 0), this.mat.pedra, lista, grande ? ALCANCE.pedra : ALCANCE.pedrinha,
        (m, [x, y, z, e, q], k) => {
          o.position.set(x, y - e * 0.3, z);
          o.rotation.set((q - 0.5) * 0.6, q * 17.3, (q - 0.5) * 0.5);
          o.scale.set(e * (1 + q * 0.6), e * (0.6 + q * 0.3), e * (1.2 - q * 0.3));
          o.updateMatrix();
          m.setMatrixAt(k, o.matrix);
          m.setColorAt(k, tom(q));
        }));
    }
    return malhas;
  }

  // Pontos no meio dos quadriláteros grandes da faixa do terreno (no máximo 4 m entre eles). Na
  // falésia a faixa sobe quase reta e os vértices ficam longe uns dos outros: só com eles, a
  // grade do relevo ao redor passava na frente da pedra.
  _encorpa(P, porLinha) {
    const out = [], linhas = P.length / 3 / porLinha, A = [0, 0, 0], B = [0, 0, 0];
    for (let a = 0; a < linhas - 1; a++) {
      for (let j = 0; j < porLinha - 1; j++) {
        const p = 3 * (a * porLinha + j), q = p + 3 * porLinha;
        out.push(P[p], P[p + 1], P[p + 2]);
        const nd = Math.ceil(Math.max(Math.hypot(P[p + 3] - P[p], P[p + 5] - P[p + 2]), Math.hypot(P[q + 3] - P[q], P[q + 5] - P[q + 2])) / 4);
        const nl = Math.ceil(Math.max(Math.hypot(P[q] - P[p], P[q + 2] - P[p + 2]), Math.hypot(P[q + 3] - P[p + 3], P[q + 5] - P[p + 5])) / 4);
        if (nd < 2 && nl < 2) continue;
        for (let u = 0; u < nd; u++) {
          for (let c = 0; c < 3; c++) { A[c] = P[p + c] + (P[p + 3 + c] - P[p + c]) * u / nd; B[c] = P[q + c] + (P[q + 3 + c] - P[q + c]) * u / nd; }
          for (let v = u ? 0 : 1; v < nl; v++) for (let c = 0; c < 3; c++) out.push(A[c] + (B[c] - A[c]) * v / nl);
        }
      }
    }
    for (let q = 3 * (linhas - 1) * porLinha; q < P.length; q++) out.push(P[q]);
    return out;
  }

  // Relevo ao redor de uma estrada de verdade (grade de 60 m do Copernicus DEM): as
  // montanhas, os vales e o mar que se vê do estágio. Perto da estrada afunda uns
  // metros, por baixo do terreno detalhado da faixa; usa o mesmo material do terreno.
  _relevo(est, perto) {
    const R = est.relevo, { nx, nz, passo, x0, z0, dm } = R;
    const mar = est.nivelMar, V = VISUAL[this.temaAtual], costa = !!V.costa;
    const Y = new Float32Array(nx * nz), agua = new Uint8Array(nx * nz);
    for (let k = 0; k < nx * nz; k++) {
      Y[k] = dm[k] / 10;
      if (Y[k] <= mar + 0.5) { agua[k] = 1; Y[k] = mar - 1.5; }
    }
    // Grade fina (20 m) dos quadros por onde a estrada passa, guardada numa grade só para os
    // quadros vizinhos dividirem os pontos da beira (NaN onde não há quadro fino)
    const F = R.fino, Q = F ? F.quadro : 0, r = F ? Math.round(passo / F.passo) : 1, pf = passo / r;
    const fnx = (nx - 1) * r + 1, fnz = (nz - 1) * r + 1, qnx = F ? Math.ceil((nx - 1) / Q) : 0;
    const YF = F ? new Float32Array(fnx * fnz).fill(NaN) : null, comFino = new Uint8Array(F ? qnx * Math.ceil((nz - 1) / Q) : 0);
    if (F) for (const b of F.blocos) {
      comFino[b.bz * qnx + b.bx] = 1;
      for (let l = 0; l <= F.lado; l++) for (let c = 0; c <= F.lado; c++) {
        const h = b.h[l * (F.lado + 1) + c];
        YF[(b.bz * F.lado + l) * fnx + b.bx * F.lado + c] = h <= mar + 0.5 ? mar - 1.5 : h;
      }
    }
    // Cor de um ponto do relevo (antes de a estrada empurrar a grade para baixo, para a
    // inclinação ser a do morro): pasto e tundra lisos, pedra ou barro onde é íngreme
    const TINTA = V.longeTinta || (est.tema === 'gales' ? TINTA_ABETO : TINTA_FLORESTA), pikes = this.temaAtual === 'pikes';
    const pinta = (x, z, alt, incl, cor, mis, foto, k) => {
      const n1 = ruido2(x / 700, z / 700, 21), n2 = ruido2(x / 180, z / 180, 22);
      if (this.lugar) {
        this.lugar.longe(est, x, z, alt, incl, n1, n2, _q);
        const v = 0.9 + 0.08 * n2;
        cor[3 * k] = v * _q.r; cor[3 * k + 1] = v * (1 + 0.03 * n1) * _q.g; cor[3 * k + 2] = v * 0.96 * _q.b; mis[k] = _q.m; foto[k] = _q.foto;
        return;
      }
      let m = clamp(0.25 + 0.3 * n1 + 0.15 * n2, 0, 1), ft = est.satelite ? 0.96 : 0, c0 = 1, c1 = 1, c2 = 1;
      if (est.laser) m = clamp((pikes ? 0.22 : 0.06) + 0.25 * n1 + 0.12 * n2 + (pikes ? 0.7 : 0.5) * smoothstep(pikes ? 0.5 : 0.7, pikes ? 0.9 : 1.2, incl), 0, 1);
      if (costa) {
        // falésia: rocha vulcânica escura e barro (a foto ali vem borrada de sombra e espuma);
        // rente ao mar, a areia preta e a pedra molhada da maré
        const rocha = smoothstep(0.8, 1.35, incl) * (0.75 + 0.25 * n2), praia = 1 - smoothstep(1.2, 4.5, alt - mar);
        m = clamp(m + 0.6 * rocha + 0.9 * praia, 0, 1); ft *= 1 - 0.5 * rocha;
        c0 = 1 - 0.34 * rocha; c1 = 1 - 0.4 * rocha; c2 = 1 - 0.43 * rocha;
      }
      const v = 0.9 + 0.08 * n2, f = copaDeLonge(est, x, z);
      cor[3 * k] = v * c0 * (1 + (TINTA[0] - 1) * f);
      cor[3 * k + 1] = v * c1 * (1 + 0.03 * n1) * (1 + (TINTA[1] - 1) * f);
      cor[3 * k + 2] = v * c2 * 0.96 * (1 + (TINTA[2] - 1) * f);
      mis[k] = m; foto[k] = ft;
    };
    // Pé da saia do lado da grade de 60 m: cada nó dela na beira de um quadro fino ganha uma cópia rebaixada
    const pe = new Map();
    if (F) for (const b of F.blocos) for (let q = 0; q <= Q; q++) for (const [gx, gz] of [[b.bx * Q + q, b.bz * Q], [b.bx * Q + q, (b.bz + 1) * Q], [b.bx * Q, b.bz * Q + q], [(b.bx + 1) * Q, b.bz * Q + q]]) {
      if (gx < nx && gz < nz && !pe.has(gz * nx + gx)) pe.set(gz * nx + gx, nx * nz + pe.size);
    }
    const nTodos = nx * nz + pe.size;
    const pos = new Float32Array(nTodos * 3), uv = new Float32Array(nTodos * 2), nor = new Float32Array(nTodos * 3);
    const cor = new Float32Array(nTodos * 3), mis = new Float32Array(nTodos), foto = new Float32Array(nTodos);
    for (let gz = 0; gz < nz; gz++) {
      for (let gx = 0; gx < nx; gx++) {
        const k = gz * nx + gx, x = x0 + gx * passo, z = z0 + gz * passo;
        const a = Math.max(0, gx - 1), b = Math.min(nx - 1, gx + 1), c = Math.max(0, gz - 1), d = Math.min(nz - 1, gz + 1);
        const incl = Math.hypot((dm[gz * nx + b] - dm[gz * nx + a]) / (b - a), (dm[d * nx + gx] - dm[c * nx + gx]) / (d - c)) / 10 / passo;
        pinta(x, z, dm[k] / 10, incl, cor, mis, foto, k);
      }
    }
    // os quadros finos: cor de cada ponto, com a inclinação medida na própria grade fina
    const quadros = F ? F.blocos.map((b) => {
      const L = F.lado + 1, q = { ...b, cor: new Float32Array(L * L * 3), mis: new Float32Array(L * L), foto: new Float32Array(L * L) };
      for (let l = 0; l < L; l++) for (let c = 0; c < L; c++) {
        const i = b.bx * F.lado + c, j = b.bz * F.lado + l, h = (ii, jj) => { const v = YF[clamp(jj, 0, fnz - 1) * fnx + clamp(ii, 0, fnx - 1)]; return Number.isNaN(v) ? YF[j * fnx + i] : v; };
        const incl = Math.hypot(h(i + 1, j) - h(i - 1, j), h(i, j + 1) - h(i, j - 1)) / (2 * pf);
        pinta(x0 + i * pf, z0 + j * pf, YF[j * fnx + i], incl, q.cor, q.mis, q.foto, l * L + c);
      }
      return q;
    }) : [];
    // A grade tem 60 m (20 m nos quadros finos): nos grampos e nos cortes do morro um
    // triângulo dela passaria por cima da estrada. Cada vértice do terreno detalhado e da
    // pista empurra para baixo os três vértices do triângulo da grade em que cai, o mínimo
    // para ficar 1,5 m abaixo dele (como só desce, uma passada basta). Longe da estrada o
    // relevo fica como o mapa.
    const empurra = (G, gnx, gnz, p) => {
      for (const P of perto) {
        for (let q = 0; q < P.length; q += 3) {
          const fx = (P[q] - x0) / p, fz = (P[q + 2] - z0) / p;
          const gx = Math.floor(fx), gz = Math.floor(fz);
          if (gx < 0 || gz < 0 || gx >= gnx - 1 || gz >= gnz - 1) continue;
          const u = fx - gx, v = fz - gz, a = gz * gnx + gx;
          // triângulos (a, c, b) e (b, c, d), divididos pela diagonal b-c
          let k0, k1, k2, w0, w1, w2;
          if (u + v <= 1) { k0 = a; k1 = a + 1; k2 = a + gnx; w0 = 1 - u - v; w1 = u; w2 = v; }
          else { k0 = a + gnx + 1; k1 = a + gnx; k2 = a + 1; w0 = u + v - 1; w1 = 1 - u; w2 = 1 - v; }
          const exc = w0 * G[k0] + w1 * G[k1] + w2 * G[k2] - (P[q + 1] - 1.5);
          if (!(exc > 0)) continue;       // também pula onde não há grade fina (NaN)
          const f = exc / (w0 * w0 + w1 * w1 + w2 * w2);
          G[k0] -= f * w0; G[k1] -= f * w1; G[k2] -= f * w2;
        }
      }
    };
    empurra(Y, nx, nz, passo);
    if (F) empurra(YF, fnx, fnz, pf);
    // a altura desta grade num ponto qualquer, para quem planta em cima dela (NaN fora dos quadros finos); vale enquanto a cena é montada
    this.alturaFina = !F ? null : (x, z) => {
      const fx = (x - x0) / pf, fz = (z - z0) / pf, gx = Math.floor(fx), gz = Math.floor(fz), u = fx - gx, v = fz - gz, a = gz * fnx + gx;
      if (gx < 0 || gz < 0 || gx >= fnx - 1 || gz >= fnz - 1) return NaN;
      return u + v <= 1 ? YF[a] * (1 - u - v) + YF[a + 1] * u + YF[a + fnx] * v : YF[a + fnx + 1] * (u + v - 1) + YF[a + fnx] * (1 - u) + YF[a + 1] * (1 - v);
    };
    // posição e normal (pela diferença das alturas vizinhas, igual nos dois lados de cada emenda)
    const normal = (G, gnx, gnz, p, i, j, out, o) => {
      const h0 = G[j * gnx + i], h = (ii, jj) => { const v = ii < 0 || jj < 0 || ii >= gnx || jj >= gnz ? NaN : G[jj * gnx + ii]; return Number.isNaN(v) ? h0 : v; };
      const dx = h(i + 1, j) - h(i - 1, j), dz = h(i, j + 1) - h(i, j - 1), l = Math.hypot(dx, 2 * p, dz);
      out[o] = -dx / l; out[o + 1] = 2 * p / l; out[o + 2] = -dz / l;
    };
    for (let gz = 0; gz < nz; gz++) {
      for (let gx = 0; gx < nx; gx++) {
        const k = gz * nx + gx, x = x0 + gx * passo, z = z0 + gz * passo;
        pos[3 * k] = x; pos[3 * k + 1] = Y[k]; pos[3 * k + 2] = z;
        uv[2 * k] = x / 4.5; uv[2 * k + 1] = z / 4.5;
        normal(Y, nx, nz, passo, gx, gz, nor, 3 * k);
      }
    }
    for (const [k, o] of pe) {
      for (const T of [pos, nor, cor]) for (let c = 0; c < 3; c++) T[3 * o + c] = T[3 * k + c];
      pos[3 * o + 1] -= 22; uv[2 * o] = uv[2 * k]; uv[2 * o + 1] = uv[2 * k + 1] + 3; mis[o] = mis[k]; foto[o] = foto[k];
    }
    // a sombra de um morro no outro (só onde o sol é baixo e a foto não a traz)
    const sombraR = this.lugar?.sombraLonge ? this._sombraDoRelevo(est) : null, tapado = (P) => Float32Array.from({ length: P.length / 3 }, (_, k) => smoothstep(-8, 12, sombraR(P[3 * k], P[3 * k + 2]) - P[3 * k + 1]));
    const A = { position: [pos, 3], color: [cor, 3], uv: [uv, 2], mistura: [mis, 1], foto: [foto, 1], normal: [nor, 3], ...(sombraR ? { tapa: [tapado(pos), 1] } : {}) };
    for (const k of Object.keys(A)) A[k] = new THREE.BufferAttribute(...A[k]);
    const malhas = [];
    // malha de um retângulo de células da grade de 60 m (as que não são só mar), com a esfera
    // de recorte dela (a geometria divide os pontos da grade inteira com as outras)
    // saia: na divisa com um quadro fino (que pode estar na grade de 20 m), tapa a fresta de quem olha do lado dele
    const fino = (gx, gz) => gx >= 0 && gz >= 0 && gx < nx - 1 && gz < nz - 1 && comFino[Math.floor(gz / Q) * qnx + Math.floor(gx / Q)];
    const pedaco = (ax, az, bx, bz, pula) => {
      const sel = []; let lo = Infinity, hi = -Infinity;
      const saia = (p, q) => { const p2 = pe.get(p), q2 = pe.get(q); if (p2 && q2) sel.push(p, q, p2, q, q2, p2); };
      for (let gz = az; gz < bz; gz++) {
        for (let gx = ax; gx < bx; gx++) {
          if (pula && pula(gx, gz)) continue;
          const a = gz * nx + gx, b = a + 1, c = a + nx, d = c + 1;
          if (agua[a] && agua[b] && agua[c] && agua[d]) continue;
          sel.push(a, c, b, b, c, d);
          if (F) {
            if (gx % Q === 0 && fino(gx - 1, gz)) saia(c, a);
            if ((gx + 1) % Q === 0 && fino(gx + 1, gz)) saia(b, d);
            if (gz % Q === 0 && fino(gx, gz - 1)) saia(a, b);
            if ((gz + 1) % Q === 0 && fino(gx, gz + 1)) saia(d, c);
          }
          lo = Math.min(lo, Y[a], Y[b], Y[c], Y[d]); hi = Math.max(hi, Y[a], Y[b], Y[c], Y[d]);
        }
      }
      if (!sel.length) return null;
      const geo = new THREE.BufferGeometry();
      for (const k of Object.keys(A)) geo.setAttribute(k, A[k]);
      geo.setIndex(sel);
      const cx = x0 + (ax + bx) / 2 * passo, cz = z0 + (az + bz) / 2 * passo;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (lo + hi) / 2, cz), Math.hypot((bx - ax) * passo, hi - lo, (bz - az) * passo) / 2 + 1);
      const m = new THREE.Mesh(geo, this.mat.terreno);
      m.name = 'relevo';
      m.layers.set(1);            // morros de longe: fora dos retrovisores (é a malha mais pesada)
      // Desenhado depois do resto do chão e das árvores (e antes do mar): quase todo o relevo fica atrás
      // deles, e assim a placa de vídeo descarta esses pixels pela profundidade em vez de pintar duas vezes
      m.renderOrder = 1;
      malhas.push(m);
      return m;
    };
    // em pedaços, para a câmera desenhar só o que vê; os quadros finos ficam de fora
    const PED = 48, noFino = (gx, gz) => F && comFino[Math.floor(gz / Q) * qnx + Math.floor(gx / Q)];
    for (let bz = 0; bz < nz - 1; bz += PED) {
      for (let bx = 0; bx < nx - 1; bx += PED) pedaco(bx, bz, Math.min(nx - 1, bx + PED), Math.min(nz - 1, bz + PED), noFino);
    }
    // quadro fino: de perto a grade de 20 m, com uma saia na beira para tapar a fresta com o
    // vizinho de 60 m; de longe o mesmo quadro na grade de 60 m
    for (const q of quadros) {
      const L = F.lado + 1, n = L * L, i0 = q.bx * F.lado, j0 = q.bz * F.lado;
      const beira = []; for (let c = 0; c < L; c++) beira.push(c); for (let l = 1; l < L; l++) beira.push(l * L + L - 1);
      for (let c = L - 2; c >= 0; c--) beira.push((L - 1) * L + c); for (let l = L - 2; l > 0; l--) beira.push(l * L);
      const nb = beira.length, P = new Float32Array((n + nb) * 3), N = new Float32Array((n + nb) * 3), U = new Float32Array((n + nb) * 2);
      const C = new Float32Array((n + nb) * 3), M = new Float32Array(n + nb), Ft = new Float32Array(n + nb);
      let lo = Infinity, hi = -Infinity;
      for (let l = 0; l < L; l++) for (let c = 0; c < L; c++) {
        const k = l * L + c, x = x0 + (i0 + c) * pf, z = z0 + (j0 + l) * pf, y = YF[(j0 + l) * fnx + i0 + c];
        P[3 * k] = x; P[3 * k + 1] = y; P[3 * k + 2] = z; U[2 * k] = x / 4.5; U[2 * k + 1] = z / 4.5;
        normal(YF, fnx, fnz, pf, i0 + c, j0 + l, N, 3 * k);
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      C.set(q.cor); M.set(q.mis); Ft.set(q.foto);
      const idx = [], indices = (t, I) => {
        for (let l = 0; l < L - 1; l += t) for (let c = 0; c < L - 1; c += t) {
          const a = l * L + c, b = a + t, c2 = a + t * L, d = c2 + t;
          if (P[3 * a + 1] < mar && P[3 * b + 1] < mar && P[3 * c2 + 1] < mar && P[3 * d + 1] < mar) continue;
          I.push(a, c2, b, b, c2, d);
        }
        return I;
      };
      indices(1, idx);
      if (!idx.length) continue;
      beira.forEach((k, e) => {
        const o = n + e;
        P[3 * o] = P[3 * k]; P[3 * o + 1] = P[3 * k + 1] - 22; P[3 * o + 2] = P[3 * k + 2];
        for (let c = 0; c < 3; c++) { N[3 * o + c] = N[3 * k + c]; C[3 * o + c] = C[3 * k + c]; }
        U[2 * o] = U[2 * k]; U[2 * o + 1] = U[2 * k + 1] + 3; M[o] = M[k]; Ft[o] = Ft[k];
        const k2 = beira[(e + 1) % nb], o2 = n + (e + 1) % nb;
        if (P[3 * k + 1] > mar || P[3 * k2 + 1] > mar) idx.push(k, k2, o, k2, o2, o);           // virada para fora
      });
      const geo = new THREE.BufferGeometry();
      for (const [nome, arr, t] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['mistura', M, 1], ['foto', Ft, 1], ...(sombraR ? [['tapa', tapado(P), 1]] : [])]) geo.setAttribute(nome, new THREE.BufferAttribute(arr, t));
      geo.setIndex(idx);
      const lado = F.lado * pf;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + i0 * pf + lado / 2, (lo + hi) / 2, z0 + j0 * pf + lado / 2), Math.hypot(lado, hi - lo, lado) / 2 + 1);
      const m = new THREE.Mesh(geo, this.mat.terreno);
      m.name = 'relevo'; m.layers.set(1); m.renderOrder = 1;
      m.userData.alcance = ALCANCE.relevoFino;
      if (this.lugar?.ralo) {        // de longe, a grade de 10 m vira de 20, com a mesma saia
        const I = indices(2, []); for (let e = 0; e < nb; e += 2) { const f = (e + 2) % nb; I.push(beira[e], beira[f], n + e, beira[f], n + f, n + e); }
        deLonge(m, I, this.lugar.ralo);
      }
      m.userData.gemeo = pedaco(q.bx * Q, q.bz * Q, Math.min(nx - 1, (q.bx + 1) * Q), Math.min(nz - 1, (q.bz + 1) * Q));
      if (m.userData.gemeo) m.userData.gemeo.visible = false;
      malhas.push(m);
    }
    if (costa || V.mar) malhas.push(this._mar(est, agua, YF, fnx, fnz, pf));
    else {
      const idxMar = [];
      for (let gz = 0; gz < nz - 1; gz++) {
        for (let gx = 0; gx < nx - 1; gx++) {
          const a = gz * nx + gx, b = a + 1, c = a + nx, d = c + 1;
          if (agua[a] && agua[b] && agua[c] && agua[d]) idxMar.push(a, c, b, b, c, d);
        }
      }
      if (idxMar.length) {
        const geo = new THREE.BufferGeometry();
        const pm = Float32Array.from(pos);
        for (let k = 0; k < nx * nz; k++) pm[3 * k + 1] = mar + 0.15;
        geo.setAttribute('position', new THREE.BufferAttribute(pm, 3));
        geo.setIndex(idxMar);
        geo.computeVertexNormals();
        malhas.push(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: COR_MAR })));
      }
    }
    return malhas;
  }

  // Mar de verdade: um plano só, que acompanha a câmera. A cor é a da foto do satélite (o
  // verde leitoso da arrebentação, o azul fundo ao largo, as manchas de areia em suspensão) e,
  // além da foto, a do mar aberto. Por cima, as linhas de espuma andando para a costa (pela
  // distância até a terra, guardada numa textura pequena), a ondulação e o reflexo do céu,
  // mais forte quanto mais rasante o olhar.
  _mar(est, agua, YF, fnx, fnz, pf) {
    const R = est.relevo, { nx, nz, passo, x0, z0 } = R, mar = est.nivelMar, V = VISUAL[this.temaAtual];
    // distância de cada ponto de mar até a terra, na área dos quadros finos (2 m por degrau, até 510 m)
    let a0 = fnx, a1 = 0, b0 = fnz, b1 = 0; const r = Math.round(passo / pf), folga = Math.round(700 / pf);
    for (const b of R.fino.blocos) { a0 = Math.min(a0, b.bx * R.fino.lado); a1 = Math.max(a1, (b.bx + 1) * R.fino.lado); b0 = Math.min(b0, b.bz * R.fino.lado); b1 = Math.max(b1, (b.bz + 1) * R.fino.lado); }
    a0 = Math.max(0, a0 - folga); b0 = Math.max(0, b0 - folga); a1 = Math.min(fnx - 1, a1 + folga); b1 = Math.min(fnz - 1, b1 + folga);
    const w = a1 - a0 + 1, h = b1 - b0 + 1, D = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = YF[(b0 + j) * fnx + a0 + i];
      const terra = Number.isNaN(v) ? !agua[Math.min(nz - 1, Math.round((b0 + j) / r)) * nx + Math.min(nx - 1, Math.round((a0 + i) / r))] : v > mar;
      D[j * w + i] = terra ? 0 : 1e6;
    }
    const passa = (i, j, di, dj, c) => { const q = D[(j + dj) * w + i + di] + c; if (q < D[j * w + i]) D[j * w + i] = q; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (i > 0) passa(i, j, -1, 0, 1); if (j > 0) { passa(i, j, 0, -1, 1); if (i > 0) passa(i, j, -1, -1, 1.414); if (i < w - 1) passa(i, j, 1, -1, 1.414); }
    }
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
      if (i < w - 1) passa(i, j, 1, 0, 1); if (j < h - 1) { passa(i, j, 0, 1, 1); if (i < w - 1) passa(i, j, 1, 1, 1.414); if (i > 0) passa(i, j, -1, 1, 1.414); }
    }
    const tex = new THREE.DataTexture(Uint8Array.from(D, (d) => Math.min(255, d * pf / 2)), w, h, THREE.RedFormat);
    tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const U = this.uMar = {
      mapaCosta: { value: tex }, areaCosta: { value: new THREE.Vector4(x0 + (a0 - 0.5) * pf, z0 + (b0 - 0.5) * pf, w * pf, h * pf) },
      mapaRuido: { value: this.tex.macro }, tempo: { value: 0 },
      corFundo: { value: new THREE.Color().setRGB(...(est.mar?.fundo || [0.09, 0.19, 0.26]), THREE.SRGBColorSpace) },
      corCeu: { value: new THREE.Color(V.zenite).lerp(new THREE.Color(V.horizonte), 0.5) },
    };
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uFoto, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D mapaFoto; uniform vec4 areaFoto; uniform float ganhoFoto;
          uniform sampler2D mapaCosta; uniform vec4 areaCosta; uniform sampler2D mapaRuido;
          uniform vec3 corFundo; uniform vec3 corCeu; uniform float tempo;
          varying vec3 vMundo;`)
        .replace('#include <map_fragment>', `
          vec2 pm = vMundo.xz;
          vec2 uvF = vec2( ( pm.x - areaFoto.x ) / areaFoto.z, ( pm.y - areaFoto.y ) / areaFoto.w );
          // além da foto, para o lado do mar aberto, a cor do largo
          float largo = ganhoFoto > 0.0 ? ${V.mar === 'sul' ? 'smoothstep( 0.9, 0.97, uvF.y )' : V.mar === 'todos' ? '1.0 - smoothstep( 0.0, 0.08, min( min( uvF.x, 1.0 - uvF.x ), min( uvF.y, 1.0 - uvF.y ) ) )' : '1.0 - smoothstep( 0.0, 0.06, uvF.x )'} : 1.0;
          vec3 corAgua = mix( texture2D( mapaFoto, vec2( clamp( uvF.x, 0.002, 0.998 ), 1.0 - clamp( uvF.y, 0.002, 0.998 ) ) ).rgb, corFundo, largo );
          // ondulação: duas escalas de ruído que derivam devagar
          float nA = texture2D( mapaRuido, pm * 0.0013 + tempo * vec2( 0.0016, 0.0009 ) ).r;
          float nB = texture2D( mapaRuido, pm * 0.0105 + tempo * vec2( -0.0048, 0.0031 ) ).g;
          float nC = texture2D( mapaRuido, pm * 0.047 + tempo * vec2( 0.011, -0.017 ) ).b;
          corAgua *= 0.86 + 0.2 * nA + 0.12 * nB;
          // espuma: a faixa branca que lambe a costa e as linhas de onda que andam para ela
          vec2 uvC = ( pm - areaCosta.xy ) / areaCosta.zw;
          vec2 bc = min( uvC, 1.0 - uvC );
          float naCosta = smoothstep( 0.0, 0.02, min( bc.x, bc.y ) );
          float dist = texture2D( mapaCosta, clamp( uvC, 0.0, 1.0 ) ).r * 510.0;
          float fase = fract( dist / 47.0 + tempo * 0.085 + nA * 2.2 );
          float linha = smoothstep( 0.0, 0.04, fase ) * ( 1.0 - smoothstep( 0.06, 0.55, fase ) );
          float zona = 1.0 - smoothstep( 25.0, 230.0, dist );
          float rasgo = smoothstep( 0.32, 0.6, nB * 0.6 + nC * 0.5 );
          float orla = 1.0 - smoothstep( 3.0, 15.0 + 9.0 * sin( tempo * 0.45 + nA * 14.0 ), dist );
          float espuma = naCosta * clamp( linha * zona * rasgo * ${(0.85 * (V.ondas ?? 1)).toFixed(3)} + orla * ( 0.55 + 0.45 * nC ), 0.0, 1.0 );
          corAgua = mix( corAgua * max( ganhoFoto, 1.0 ), vec3( 0.9, 0.93, 0.92 ), espuma );
          // reflexo do céu: quase nada olhando de cima, forte olhando rasante
          vec3 olhar = normalize( cameraPosition - vMundo );
          float reflete = ( 0.03 + 0.5 * pow( 1.0 - clamp( olhar.y, 0.0, 1.0 ), 4.0 ) ) * ( 1.0 - espuma );
          diffuseColor.rgb *= corAgua * ( 1.0 - reflete );
          totalEmissiveRadiance += corCeu * reflete * ( 0.9 + 0.2 * nB );`)
        // a névoa não chega a apagar o mar: sobra a linha do horizonte
        .replace('#include <fog_fragment>', `#ifdef USE_FOG
          gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) * 0.8 );
        #endif`);
    };
    mat.customProgramCacheKey = () => 'mar-' + (V.mar || 'oeste');
    const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(9000, 1, 9000); m.position.y = mar + 0.15; m.frustumCulled = false;
    m.name = 'mar'; m.userData.textura = tex;
    m.renderOrder = 2;          // depois da terra: onde ela tapa o mar, a conta da água nem é feita
    this.marMesh = m;
    return m;
  }

  // Pedra angulosa: icosaedro subdividido e deformado por ruído, facetado, mais
  // escuro embaixo e com musgo em cima (cores por vértice) e textura de rocha.
  // Sem musgo: calcário seco da Grécia.
  _geoPedra(musgoso = true, detalhe = 1) {
    const g = new THREE.IcosahedronGeometry(1, detalhe);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 1 + 0.2 * Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 - x) + 0.1 * Math.sin(y * 5.3 + z * 4.1 + x * 2.2);
      p.setXYZ(i, x * n, y * n * 0.85, z * n);
    }
    g.computeVertexNormals();
    const nrm = g.attributes.normal, cores = [];
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), ny = nrm.getY(i);
      const ao = 0.62 + 0.38 * Math.min(1, Math.max(0, (y + 0.7) / 1.4));
      const musgo = musgoso ? Math.max(0, (ny - 0.72) * 3.5) : 0;
      cores.push(ao * (1 - musgo * 0.45) + 0.42 * musgo * 0.45, ao * (1 - musgo * 0.45) + 0.55 * musgo * 0.45, ao * (1 - musgo * 0.45) + 0.25 * musgo * 0.45);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
    return g;
  }

  _portico(est, s, cor, texto) {
    const g = new THREE.Group();
    const p = est.pontoCentral(s, 0);
    const hw = est.larg[Math.floor(s)] / 2 + 0.8;
    const matP = new THREE.MeshLambertMaterial({ color: 0x333333 });
    for (const lado of [-1, 1]) {
      const poste = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 0.3), matP);
      poste.position.set(0, 2.5, hw * lado);          // (o grupo inteiro é que gira para o rumo da estrada)
      g.add(poste);
    }
    // faixa com o texto desenhado num canvas
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 96;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#' + cor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(texto, 256, 50, 480);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const faixa = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, hw * 2 + 0.3), [
      new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex }),
      matP, matP, matP, matP,
    ]);
    faixa.userData.textura = tex;
    faixa.position.set(0, 4.6, 0);
    g.add(faixa);
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = -Math.atan2(p.tz, p.tx);
    return g;
  }

  // ---------- Carro ----------
  // idCarro: pasta do carro em dados/carros. O Audi e o Lancia (malha e cabine) só são baixados se escolhidos.
  // Cada carro é montado uma vez e guardado: na garagem dá para trocar à vontade sem encher
  // a memória do celular.
  async montarCarro(carro, idCarro = 'impreza_s3') {
    this._carros ||= new Map();
    if (!this._carros.has(idCarro)) {
      let m, cabine;
      if (A_PARTE[idCarro]) {
        const [[criarCarro, criarCabineDele], luz] = await Promise.all([this.baixarCarro(idCarro), baixarLuz(idCarro)]);
        m = criarCarro(carro.p, this.env);
        cabine = criarCabineDele(carro.p, luz);
      } else {
        const luz = await baixarLuz(idCarro);
        m = criarImpreza(carro.p, this.env);
        cabine = criarCabine(carro.p, luz);
      }
      // painel, assoalho e forros não aparecem no retrovisor de dentro: só a gaiola e o que brilha
      cabine.grupo.traverse((o) => { if (o.isMesh && /^luz:[MNT]$/.test(o.name)) o.layers.set(1); });
      this._carros.set(idCarro, { m, cabine });
    }
    const { m, cabine } = this._carros.get(idCarro);
    if (this.naGaragem) { this.garagem.tirar(); this.naGaragem = false; }
    this.carroGrupo?.removeFromParent();
    this.carroGrupo = m.grupo;
    this.idCarro = idCarro;
    this.paramsCarro = carro.p;
    this.rodasMesh = m.rodas;
    this.pecasFora = m.fora;
    this.casca = m.casca;
    this.luzFreio = m.luzFreio;
    this.olhoCapo = m.olhoCapo || [0, 1.03];      // câmera do capô: X e Y no perfil do carro
    this.cabine = cabine;
    // quanto o piloto olha para baixo, em graus: a cabine pode pedir o seu, para os instrumentos caberem na tela
    this._qOlhar.setFromAxisAngle(this._eixoX || (this._eixoX = new THREE.Vector3(1, 0, 0)), -(cabine.olhar ?? 3) * Math.PI / 180);
    this.interior = this.cabine.grupo;
    m.grupo.add(this.interior);
    this._prepararEspelhos(m);
    this._modoVisto = undefined;
    this.scene.add(m.grupo);
  }

  // Os arquivos dos carros que vêm à parte (1 MB cada), baixados só quando o carro é escolhido
  // ou a garagem é aberta. Devolve [criarCarro, criarCabine]
  baixarCarro(idCarro) {
    if (!A_PARTE[idCarro]) return Promise.resolve([]);
    this._arqCarro ||= {};
    this._arqCarro[idCarro] ||= A_PARTE[idCarro]().catch((e) => { this._arqCarro[idCarro] = null; throw e; });
    return this._arqCarro[idCarro];
  }

  // ---------- Garagem do menu ----------
  // O mesmo carro do estágio, visto de fora e parado, noutra cena (garagem.js)
  entrarGaragem(letreiro) {
    this.garagem ||= new Garagem(this.renderer);
    for (const p of this.pecasFora) p.visible = true;
    this.interior.visible = this.casca.visible = true;
    this._ligarEspelhos(false);
    this._modoVisto = undefined;
    this.luzFreio.emissiveIntensity = 0.12;
    this.garagem.por(this.carroGrupo, this.rodasMesh, this.paramsCarro, letreiro);
    this.naGaragem = true;
    this._nitidez();
  }

  desenharGaragem(dt) {
    if (!this.naGaragem) return;
    this.garagem.desenhar(dt);
    // celular que não acompanha (média acima de 40 ms por quadro): menos pontos por pixel
    if (dt > 0 && dt < 0.25) this._dtGar = this._dtGar ? this._dtGar + (dt - this._dtGar) * 0.02 : 0.016;
    if (this._dtGar > 0.040 && this.nitidezGaragem > 1) { this.nitidezGaragem -= 0.5; this._dtGar = 0; this._nitidez(); this.garagem.desenhar(0); }
  }

  sairGaragem() {
    if (!this.naGaragem) return;
    this.garagem.tirar();
    this.naGaragem = false;
    this.scene.add(this.carroGrupo);
    this._nitidez();
  }

  // Sombra suave sob o carro, deitada no chão e um pouco deslocada pelo sol
  _criarSombra() {
    const mat = new THREE.MeshBasicMaterial({ map: this.tex.sombra, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.sombra = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.6), mat);
    this.sombra.matrixAutoUpdate = false;
    this.sombra.renderOrder = 1;
    this.sombra.visible = false;
    this.scene.add(this.sombra);
    this._f = new THREE.Vector3(); this._n = new THREE.Vector3(); this._l = new THREE.Vector3();
  }

  _atualizarSombra(carro) {
    const est = this.est;
    if (!est) { this.sombra.visible = false; return; }
    const ex = carro.ex;
    // o centro da carroceria fica um pouco atrás do CG; o sol empurra a sombra de leve
    const cx = carro.pos.x - ex.x * 0.18 - DIR_SOL.x * 0.6, cz = carro.pos.z - ex.z * 0.18 - DIR_SOL.z * 0.6;
    const ch = est.consulta(cx, cz, this._dica, this._chao);
    this._dica.i = Math.floor(ch.s);
    const n = this._n.set(ch.nx, ch.ny, ch.nz);
    const f = this._f.set(ex.x, ex.y, ex.z);
    f.addScaledVector(n, -f.dot(n));
    if (f.lengthSq() < 1e-6) f.set(1, 0, 0);
    f.normalize();
    // o plano fica no xy local: x ao longo do carro, y para o lado, z (normal) para cima
    const l = this._l.crossVectors(n, f);
    this._m.makeBasis(f, l, n);
    this._m.setPosition(cx + n.x * 0.03, ch.y + n.y * 0.03, cz + n.z * 0.03);
    this.sombra.matrix.copy(this._m);
    this.sombra.matrixWorldNeedsUpdate = true;
    const alt = carro.pos.y - ch.y - carro.p.hcg;
    this.sombra.material.opacity = clamp(1 - alt / 2.5, 0.15, 1) * (VISUAL[this.temaAtual].sombraCarro ?? 1);
    this.sombra.visible = true;
  }

  // Na mata o carro entra e sai da sombra das árvores: o sol dele (e da poeira) escurece, e `ganhoSol` devolve ao resto do
  // cenário, que já tem a sombra calculada ponto a ponto, a luz tirada aqui
  _luzNoCarro(dt) {
    const V = VISUAL[this.temaAtual], alvo = 1 - smoothstep(0.3, 2.4, this.est.sombraEm(this._chao.s, this._chao.d));
    this.luzCarro += (alvo - this.luzCarro) * (1 - Math.exp(-dt / 0.12));
    const f = 0.08 + 0.92 * this.luzCarro;
    this.sol.intensity = V.solI * f; this.uSol.ganhoSol.value = 1 / f;
    this.poeira.material.color.set(V.poeira).multiplyScalar(0.5 + 0.5 * this.luzCarro);
  }

  // ---------- Poeira ----------
  _poeira() {
    const N = 260;
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(N * 3);
    this.pVel = new Float32Array(N * 3);
    this.pVida = new Float32Array(N);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    const mat = new THREE.PointsMaterial({ map: TX.texPoeira(), color: 0xb8a586, size: 1.9, transparent: true, opacity: 0.5, depthWrite: false });
    this.poeira = new THREE.Points(geo, mat);
    this.poeira.frustumCulled = false;
    this.pProx = 0;
    this.scene.add(this.poeira);
  }

  _atualizarPoeira(carro, dt) {
    const N = this.pVida.length;
    const cp = this.camera.position;
    const v = carro.velocidade;
    for (const r of [carro.rodas[2], carro.rodas[3], carro.rodas[0], carro.rodas[1]]) {
      if (!r.contato || r.sup === 'asfalto' || r.sup === 'paralelepipedo') continue;
      const taxa = (v * 0.6 + Math.abs(r.e.sx) * 40 + Math.abs(r.e.sy) * 30) * dt * (r.sup.endsWith('_molhado') ? 0.35 : 1);      // no molhado, só o borrifo
      let n = Math.floor(taxa + Math.random());
      while (n-- > 0) {
        const k = this.pProx; this.pProx = (this.pProx + 1) % N;
        this.pPos[k * 3] = r.W.x + (Math.random() - 0.5) * 0.4;
        this.pPos[k * 3 + 1] = r.W.y - 0.2;
        this.pPos[k * 3 + 2] = r.W.z + (Math.random() - 0.5) * 0.4;
        this.pVel[k * 3] = carro.vel.x * 0.25 + (Math.random() - 0.5) * 2;
        this.pVel[k * 3 + 1] = 0.6 + Math.random() * 1.2;
        this.pVel[k * 3 + 2] = carro.vel.z * 0.25 + (Math.random() - 0.5) * 2;
        this.pVida[k] = 1.6;
      }
    }
    for (let k = 0; k < N; k++) {
      if (this.pVida[k] <= 0) { this.pPos[k * 3 + 1] = -1e4; continue; }
      this.pVida[k] -= dt;
      this.pPos[k * 3] += this.pVel[k * 3] * dt;
      this.pPos[k * 3 + 1] += this.pVel[k * 3 + 1] * dt;
      this.pPos[k * 3 + 2] += this.pVel[k * 3 + 2] * dt;
      this.pVel[k * 3] *= 0.97; this.pVel[k * 3 + 2] *= 0.97; this.pVel[k * 3 + 1] *= 0.985;
      // perto demais da câmera a nuvem cobriria a tela: some
      const dx = this.pPos[k * 3] - cp.x, dy = this.pPos[k * 3 + 1] - cp.y, dz = this.pPos[k * 3 + 2] - cp.z;
      if (dx * dx + dy * dy + dz * dz < 6.25) this.pPos[k * 3 + 1] = -1e4;
    }
    this.poeira.geometry.attributes.position.needsUpdate = true;
  }

  // ---------- Quadro ----------
  desenhar(carro, dt) {
    this.sairGaragem();
    const g = this.carroGrupo;
    g.position.set(carro.pos.x, carro.pos.y, carro.pos.z);
    g.quaternion.set(carro.q.x, carro.q.y, carro.q.z, carro.q.w);
    carro.rodas.forEach((r, k) => {
      const m = this.rodasMesh[k];
      m.suporte.position.set(r.px, r.s.yDroop + r.x, r.pz);
      m.suporte.rotation.y = -r.steer;
      m.roda.rotation.z = -r.ang;
    });
    this.luzFreio.emissiveIntensity = 0.12 + 1.6 * clamp(carro.entrada.freio, 0, 1);
    this._atualizarSombra(carro);
    if (this.est?.sombra) this._luzNoCarro(dt);
    this._atualizarPoeira(carro, dt);

    const cam = this.camera;
    if (this._modoVisto !== this.modoCamera) {
      // nas câmeras de dentro some o que ficaria na frente da lente; o interior só na cabine
      this._modoVisto = this.modoCamera;
      for (const p of this.pecasFora) p.visible = this.modoCamera === 0;
      this.interior.visible = this.modoCamera !== 1;   // de fora ela aparece pelos vidros
      this.casca.visible = this.interior.visible;
      this._ligarEspelhos(this.modoCamera === 2);
    }
    if (this.camDebug) {
      // câmera livre para os testes: posição e alvo relativos ao carro, no mundo
      const d = this.camDebug;
      cam.position.set(carro.pos.x + d.pos[0], carro.pos.y + d.pos[1], carro.pos.z + d.pos[2]);
      cam.up.set(0, 1, 0);
      cam.lookAt(carro.pos.x + d.alvo[0], carro.pos.y + d.alvo[1], carro.pos.z + d.alvo[2]);
      cam.fov = d.fov || 50;
    } else if (this.modoCamera === 0) {
      // perseguição: segue o rumo do carro com atraso
      const ex = carro.ex;
      this._v.set(ex.x, 0, ex.z);
      if (this._v.lengthSq() < 1e-4) this._v.set(1, 0, 0);
      this._v.normalize();
      const c = this.cam;
      const f = 1 - Math.exp(-dt * 5);
      if (!c.iniciada) { c.rumo.copy(this._v); }
      c.rumo.lerp(this._v, f).normalize();
      const desejo = this._v2.set(carro.pos.x, carro.pos.y + 1.75, carro.pos.z).addScaledVector(c.rumo, -5.6);
      if (!c.iniciada) { c.pos.copy(desejo); c.iniciada = true; }
      c.pos.lerp(desejo, 1 - Math.exp(-dt * 10));
      cam.position.copy(c.pos);
      c.alvo.set(carro.pos.x, carro.pos.y + 0.55, carro.pos.z).addScaledVector(c.rumo, 2.5);
      cam.up.set(0, 1, 0);
      cam.lookAt(c.alvo);
      cam.fov = 62;
    } else if (this.modoCamera === 2) {
      this._cameraCabine(carro, dt);
      this.cam.iniciada = false;
    } else {
      // capô: 16 cm acima do capô, logo à frente da tomada de ar (o capô e a pintura aparecem embaixo)
      const P = carro.p;
      this._q.set(carro.q.x, carro.q.y, carro.q.z, carro.q.w);
      this._v.set(P.lf + this.olhoCapo[0], this.olhoCapo[1] - P.hcg, 0).applyQuaternion(this._q);
      cam.position.set(carro.pos.x + this._v.x, carro.pos.y + this._v.y, carro.pos.z + this._v.z);
      cam.quaternion.copy(this._q).multiply(this._qy);
      cam.fov = 70;
      this.cam.iniciada = false;
    }
    if (this.modoCamera !== 2) { cam.near = 0.1; this._cab.ini = false; }
    // imagem nivelada: a câmera gira junto com o celular, e a pista fica reta no mundo
    if (this.rolagem) cam.rotateZ(-this.rolagem);
    cam.updateProjectionMatrix();
    this.ceu.position.copy(cam.position);
    this.chaoLonge.position.x = cam.position.x;
    this.chaoLonge.position.z = cam.position.z;
    if (this.marMesh) { this.marMesh.position.x = cam.position.x; this.marMesh.position.z = cam.position.z; this.uMar.tempo.value += dt; }
    if (this.animado) for (const f of this.animado) f(dt, carro);
    if (this._comAlcance) {
      for (const m of this._comAlcance) {
        const b = m.boundingSphere || m.geometry.boundingSphere;
        const longe = cam.position.distanceTo(b.center) - b.radius;
        m.visible = longe < m.userData.alcance;
        if (m.userData.gemeo) m.userData.gemeo.visible = !m.visible;   // de longe, o quadro na grade de 60 m
        if (m.userData.simples) m.geometry = longe < (m.userData.troca || 15) ? m.userData.inteira : m.userData.simples;
      }
    }
    if (this._penas) this._penasPerto(cam.position, 1);
    if (this.modoCamera === 2) this._desenharEspelho(carro, dt);
    this.renderer.render(this.scene, cam);
  }

  // ---------- retrovisores ao vivo (só na cabine) ----------
  // A vista de trás de cada espelho vai para uma textura pequena. Um espelho por quadro,
  // alternando o de dentro e o do piloto: cerca de 30 imagens por segundo em cada um. Se o
  // celular não der conta (quadro médio acima de 18 ms), os espelhos passam a pular quadros.
  _prepararEspelhos(m) {
    if (!this._rtEsp) {
      const rt = (w, h) => {
        const r = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
        r.texture.repeat.set(-1, 1); r.texture.offset.set(1, 0);      // no espelho a esquerda e a direita trocam
        return r;
      };
      this._rtEsp = [rt(320, 70), rt(176, 104)];
      this._camEsp = new THREE.PerspectiveCamera(10, 1, 0.03, 220);
      this._qEsp = new THREE.Quaternion();
      this._vEsp = new THREE.Vector3();
    }
    this._espelhos = [];
    [this.cabine.espelho, m.espelhoDir].forEach((e, i) => { if (e) this._espelhos.push({ ...e, rt: this._rtEsp[i] }); });
    this._quadroEsp = 0;
  }

  _ligarEspelhos(liga) {
    for (const e of this._espelhos || []) {
      e.malha.material.map = liga ? e.rt.texture : (e.tinta || null);
      e.malha.material.needsUpdate = true;
      if (!e.tinta) e.malha.visible = liga;          // o de dentro, fora da cabine, fica com a pintura
    }
  }

  _desenharEspelho(carro, dt) {
    const lista = this._espelhos;
    if (!lista || !lista.length) return;
    // um espelho por quadro, sempre: o custo de cada quadro fica igual. (Antes o intervalo
    // mudava com a taxa de quadros e, perto do limite, alternava quadros pesados e leves:
    // era uma travadinha constante.)
    this._quadroEsp = (this._quadroEsp + 1) % lista.length;
    const i = this._quadroEsp;
    const e = lista[i], cam = this._camEsp;
    const q = this._qEsp.set(carro.q.x, carro.q.y, carro.q.z, carro.q.w);
    cam.position.copy(e.pos).applyQuaternion(q).add(carro.pos);
    cam.up.set(0, 1, 0).applyQuaternion(q);
    cam.lookAt(this._vEsp.copy(e.alvo).applyQuaternion(q).add(carro.pos));
    cam.fov = e.fov; cam.aspect = e.aspecto; cam.near = e.perto;
    cam.updateProjectionMatrix();
    // do espelho de fora aparecem rodas, vidros e lanternas, e a cabine quase não se vê
    const deFora = !!e.tinta;
    e.malha.visible = false;
    if (deFora) { for (const p of this.pecasFora) p.visible = true; this.interior.visible = this.casca.visible = false; }
    this.renderer.setRenderTarget(e.rt);
    this.renderer.render(this.scene, cam);
    this.renderer.setRenderTarget(null);
    if (deFora) { for (const p of this.pecasFora) p.visible = false; this.interior.visible = this.casca.visible = true; }
    e.malha.visible = true;
  }

  // Olhos do piloto: a cabeça é uma massa presa por mola ao banco (cerca de 4 cm
  // por g para os lados e para a frente, 2 cm por g na vertical) e o olhar
  // compensa parte da inclinação do carro, como o equilíbrio da gente faz.
  _cameraCabine(carro, dt) {
    const cam = this.camera, c = this._cab;
    this.cabine.atualizar(carro, dt);
    const q = this._q.set(carro.q.x, carro.q.y, carro.q.z, carro.q.w);
    const v = this._v.set(carro.vel.x, carro.vel.y, carro.vel.z);
    if (!c.ini || !(dt > 0)) { c.vAnt.copy(v); c.h.set(0, 0, 0); c.hv.set(0, 0, 0); c.ini = true; }
    const f = c.f.copy(v).sub(c.vAnt).divideScalar(Math.max(dt, 1e-3));
    c.vAnt.copy(v);
    f.y += 9.81;                                   // o que o corpo sente (aceleração menos gravidade)
    f.applyQuaternion(c.qi.copy(q).invert());
    f.y -= 9.81;                                   // sem o peso de quando está parado
    f.clampLength(0, 40);
    const n = Math.min(8, Math.ceil(dt / (1 / 120))), hh = dt / Math.max(1, n);
    const W = [15.1, 20.1, 15.1], Z = [0.7, 0.5, 0.7], E = ['x', 'y', 'z'];
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 3; i++) {
        const e = E[i];
        c.hv[e] += (-W[i] * W[i] * c.h[e] - 2 * Z[i] * W[i] * c.hv[e] - f[e]) * hh;
        c.h[e] += c.hv[e] * hh;
      }
    }
    c.h.x = clamp(c.h.x, -0.07, 0.07); c.h.y = clamp(c.h.y, -0.05, 0.05); c.h.z = clamp(c.h.z, -0.07, 0.07);
    const o = this.cabine.olho;
    this._v2.set(o[0] + c.h.x, o[1] + c.h.y, o[2] + c.h.z).applyQuaternion(q);
    cam.position.set(carro.pos.x + this._v2.x, carro.pos.y + this._v2.y, carro.pos.z + this._v2.z);
    // rumo inteiro do carro, 70% da inclinação (rolagem e arfagem)
    const fr = c.fr.set(1, 0, 0).applyQuaternion(q);
    c.qr.setFromAxisAngle(this._eixoY || (this._eixoY = new THREE.Vector3(0, 1, 0)), Math.atan2(-fr.z, fr.x));
    c.qt.copy(c.qr).invert().multiply(q);
    c.qt.slerp(this._qId || (this._qId = new THREE.Quaternion()), 0.3);
    cam.quaternion.copy(c.qr).multiply(c.qt).multiply(this._qy).multiply(this._qOlhar);
    // cerca de 100 graus na horizontal em qualquer formato de tela
    cam.fov = clamp(2 * Math.atan(Math.tan(50 * Math.PI / 180) / cam.aspect) * 180 / Math.PI, 48, 70);
    cam.near = 0.04;
  }

  trocarCamera() { this.modoCamera = (this.modoCamera + 1) % 3; return this.modoCamera; }
}

export const NOMES_CAMERA = ['Perseguição', 'Capô', 'Cabine'];
export { clamp };
