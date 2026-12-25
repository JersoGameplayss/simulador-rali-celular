// Estágio: estrada gerada por semente (traçado com transições suaves, perfil
// com lombadas, cristas e um salto, inclinação lateral, valetas) e consulta de
// altura, normal e superfície para a física. A mesma geometria alimenta a imagem.
// Três temas: "misto" (asfalto e depois cascalho, entre barrancos e mata), "grecia" (só
// cascalho: estrada estreita de montanha, grampos, subidas fortes, pedra solta, corte na
// rocha de um lado e barranco do outro) e "gales" (estrada florestal de cascalho com
// valeta dos dois lados; só em estágios de verdade). Os estágios de verdade vêm do
// OpenStreetMap; os sorteados são originais. Nenhum copia traçado de jogo.
// As pistas de treino usam o visual da Grécia num terreno quase plano e só têm curvas de
// raio escolhido, emendadas uma na outra sem reta no meio.

import { clamp, smoothstep } from './fisica/vetor.js';
import { Penas } from './penas.js';

// Gerador pseudoaleatório determinístico (mulberry32)
export function rng(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, s) {
  let h = (ix * 374761393 + iy * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967296) * 2 - 1; // [-1, 1]
}
const suave = (t) => t * t * (3 - 2 * t);

// Ruído de valor 1D e 2D, contínuo e suave, em [-1, 1]
export function ruido1(x, s = 0) {
  const i = Math.floor(x), f = x - i;
  return hash2(i, 0, s) + (hash2(i + 1, 0, s) - hash2(i, 0, s)) * suave(f);
}
export function ruido2(x, y, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = suave(x - ix), fy = suave(y - iy);
  const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s);
  const c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

const SUP_ASFALTO = 0, SUP_CASCALHO = 1, SUP_SOLTO = 2, SUP_NEVE = 3, SUP_PEDRA = 4;
export const NOMES_SUP = ['asfalto', 'cascalho', 'cascalho_solto', 'neve', 'paralelepipedo'];
// Estrada nevada: profundidade (m) da neve da mata ao lado da pista, quanto o carro afunda nela e que parte da altura
// do banco a roda sente (o resto ela corta)
const NEVE_FUNDA = 0.36, NEVE_AFUNDA = 0.17, NEVE_FIRME = 0.55;

const LARG_PONTE = 3.4, ALT_GUIA = 0.25;   // m de piso nas pontes pênseis
export const TEMAS = {
  misto: { comprimento: 4000, parteAsfalto: 0.42 },
  grecia: { comprimento: 4600, parteAsfalto: 0, irregularidade: 1.3, detritos: 0.26 },
  // estrada florestal do País de Gales: cascalho de ardósia compactado e nivelado para os
  // caminhões de madeira, mais liso que o grego, com valeta de drenagem dos dois lados
  gales: { irregularidade: 1, detritos: 0.2, vala: { largura: 1.7, fundo: 0.38 }, corte: 0.95 },
};

// Pistas de treino: que curvas têm, na escala do copiloto (3 = raio de 35 a 55 m, 4 = 55 a
// 85 m), na ordem em que se repetem. Rumo: quanto a estrada vira para cada lado, em graus.
export const TREINOS = {
  treino3: { nome: 'Treino: curvas 3', curvas: [3] },
  treino4: { nome: 'Treino: curvas 4', curvas: [4] },
  treino34: { nome: 'Treino: 3 e 4', curvas: [3, 4] },
};
const CURVA_TREINO = {
  3: { raio: [39, 50], rumo: [38, 66] },
  4: { raio: [61, 78], rumo: [30, 50] },
};

// Nomes dos estágios da Grécia (palavras gregas comuns: olival, morro de pedra,
// moinho, pinhal...), um por número de estágio
const NOMES_GRECIA = ['Elaiónas', 'Petrólofos', 'Anemómylos', 'Kalamiá', 'Pefkiás', 'Lithári', 'Vrachiá', 'Skoniá',
  'Asprópetra', 'Thymári', 'Kokkinóchoma', 'Spartiá', 'Agriólefka', 'Melíssi', 'Kyparíssi', 'Rodákino'];
export function nomeEstagio(tema, semente) {
  if (tema !== 'grecia') return '';
  const k = Math.max(0, Math.round(semente) - 1);
  const volta = Math.floor(k / NOMES_GRECIA.length);
  return NOMES_GRECIA[k % NOMES_GRECIA.length] + (volta ? ' ' + (volta + 1) : '');
}

export class Estagio {
  /**
   * @param semente    número inteiro; a mesma semente gera o mesmo estágio
   * @param superficies dados de superficies.json
   * @param opcoes     { comprimento (m), parteAsfalto (0..1), tema, treino (chave de TREINOS) }
   */
  constructor(semente, superficies, opcoes = {}) {
    this.superficies = superficies;
    if (opcoes.real) { this._carregarReal(opcoes.real, !!opcoes.invertido); return; }
    this.real = false; this.muro = null;
    this.treino = TREINOS[opcoes.treino] ? opcoes.treino : null;
    this.tema = opcoes.tema === 'grecia' || this.treino ? 'grecia' : 'misto';
    const T = TEMAS[this.tema];
    this.comprimentoAlvo = opcoes.comprimento ?? (this.treino ? 3300 : T.comprimento);
    this.parteAsfalto = opcoes.parteAsfalto ?? T.parteAsfalto;
    this.fatorIrreg = this.treino ? 1 : T.irregularidade ?? 1;
    this.detritos = T.detritos ?? null;
    this.nome = this.treino ? TREINOS[this.treino].nome : nomeEstagio(this.tema, semente);
    // no treino, só mato baixo: dá para ver a curva inteira e a que vem depois
    if (this.treino) this.vegetacao = { pinheiros: 0.12, oliveiras: 0.12, arbustos: 0.5, ciprestes: 0 };
    // Se a estrada passar perto dela mesma, tenta de novo com uma variação da
    // semente; cada semente pedida continua gerando sempre o mesmo estágio.
    const tentativas = this.tema === 'grecia' ? 300 : 60;
    for (let tent = 0; tent < tentativas; tent++) {
      if (this._gerar(((semente >>> 0) * 7919 + tent * 104729) >>> 0)) break;
    }
    this.semente = semente;
    this.inicio = 40;
    this.fim = this.n - 70;
  }

  // Curvatura das pistas de treino: uma curva para cada lado, e o volante passa direto de
  // uma para a outra (rampa de +k a -k). A estrada balança em torno de um rumo que muda
  // devagar; o arco tem o comprimento que leva ao rumo sorteado para aquela curva.
  _curvasTreino(kap, r, L) {
    const { curvas } = TREINOS[this.treino], sorte = ([a, b]) => a + r() * (b - a);
    const rampa = (k0, k1, len) => { for (let i = 0; i < len; i++) kap.push(k0 + (k1 - k0) * (i + 0.5) / len); };
    let lado = r() < 0.5 ? -1 : 1, rumo = 0, k0 = 0;
    const fase = r() * 6.28;
    for (let c = 0; kap.length < L - 120; c++) {
      // na metade repete uma: no treino de 3 e 4, a 3 que era para um lado passa para o outro
      const C = CURVA_TREINO[curvas[(c + (kap.length > L / 2 ? 1 : 0)) % curvas.length]], k1 = lado / sorte(C.raio);
      const trans = k0 ? 28 : 18, saida = 28;
      const alvo = lado * sorte(C.rumo) * Math.PI / 180 + 0.3 * Math.sin(kap.length / 520 + fase);
      const i0 = kap.length;
      rampa(k0, k1, trans);
      for (let i = i0; i < kap.length; i++) rumo += kap[i];
      const arco = Math.max(35, Math.round((alvo - rumo) / k1 - saida / 4));
      for (let i = 0; i < arco; i++) kap.push(k1);
      rumo += k1 * arco;
      k0 = k1; lado = -lado;
    }
    rampa(k0, 0, 18);
  }

  _gerar(semente) {
    this.sementeInterna = semente;
    const r = rng(semente);
    const L = this.comprimentoAlvo;
    // 1) Programa de curvatura: retas e curvas com transições (clotoides)
    const kap = [];
    const addConst = (k, len) => { for (let i = 0; i < len; i++) kap.push(k); };
    const addRampa = (k0, k1, len) => { for (let i = 0; i < len; i++) kap.push(k0 + (k1 - k0) * (i + 0.5) / len); };
    addConst(0, 90);
    let rumo = 0; // soma do ângulo de rumo
    const contraCamber = [];
    const grecia = this.tema === 'grecia';
    if (this.treino) this._curvasTreino(kap, r, L);
    let depoisDoGrampo = 0;   // lado da curva obrigatória depois de um grampo (Grécia)
    while (!this.treino && kap.length < L - 120) {
      const p = r();
      // escolhe a curva
      const t = r();
      let R, ang, ladoForcado = 0;
      if (grecia && depoisDoGrampo) {
        // logo depois de um grampo, uma curva para o outro lado afasta a estrada
        // do trecho de antes (senão as duas pernas correm lado a lado)
        addConst(0, Math.round(r() * 22));
        R = 18 + r() * 24; ang = (80 + r() * 40) * Math.PI / 180; ladoForcado = depoisDoGrampo;
        depoisDoGrampo = 0;
      } else if (grecia) {
        // montanha: poucas retas e curtas, grampos, esquinas e curvas médias emendadas
        if (p > 0.55) addConst(0, Math.round(8 + Math.pow(r(), 2.2) * 130));
        if (t < 0.13) { R = 9 + r() * 6; ang = (150 + r() * 32) * Math.PI / 180; }
        else if (t < 0.3) { R = 15 + r() * 9; ang = (70 + r() * 35) * Math.PI / 180; }
        else if (t < 0.72) { R = 24 + r() * 32; ang = (35 + r() * 60) * Math.PI / 180; }
        else { R = 56 + r() * 80; ang = (18 + r() * 40) * Math.PI / 180; }
      } else {
        if (p > 0.4) addConst(0, Math.round(12 + Math.pow(r(), 1.8) * 170));
        if (t < 0.08) { R = 14 + r() * 8; ang = (140 + r() * 35) * Math.PI / 180; }
        else if (t < 0.32) { R = 22 + r() * 20; ang = (50 + r() * 55) * Math.PI / 180; }
        else if (t < 0.68) { R = 42 + r() * 50; ang = (30 + r() * 55) * Math.PI / 180; }
        else { R = 92 + r() * 120; ang = (15 + r() * 35) * Math.PI / 180; }
      }
      let lado = r() < 0.5 ? -1 : 1;
      // mantém o rumo geral para a estrada não voltar sobre si mesma; na montanha,
      // com tanta curva, segura mais e puxa de leve de volta para o rumo
      const limRumo = Math.PI * (grecia ? 0.33 : 0.45);
      if (grecia && rumo !== 0 && r() < 0.35 * Math.min(1, Math.abs(rumo) / limRumo)) lado = -Math.sign(rumo);
      if (Math.abs(rumo) > limRumo) lado = -Math.sign(rumo);
      if (ladoForcado) lado = ladoForcado;
      if (grecia && ang > 2.5) depoisDoGrampo = -lado;
      const k = lado / R;
      const trans = Math.round(clamp(R * 0.4, 10, 35));
      const arco = Math.max(4, Math.round(R * ang - trans));
      const i0 = kap.length;
      addRampa(0, k, trans);
      addConst(k, arco);
      addRampa(k, 0, trans);
      rumo += k * (arco + trans);
      if (r() < (grecia ? 0.18 : 0.12)) contraCamber.push([i0, kap.length]);
    }
    addConst(0, 120);
    const n = kap.length;

    // 2) Integra rumo e posição (passo de 1 m)
    const px = new Float64Array(n), pz = new Float64Array(n);
    const tx = new Float64Array(n), tz = new Float64Array(n);
    let psi = 0, x = 0, z = 0;
    for (let i = 0; i < n; i++) {
      tx[i] = Math.cos(psi); tz[i] = Math.sin(psi);
      px[i] = x; pz[i] = z;
      psi += kap[i];
      x += Math.cos(psi - kap[i] / 2);
      z += Math.sin(psi - kap[i] / 2);
    }
    // 3) Verifica se a estrada passa perto dela mesma
    const cel = new Map();
    const chave = (a, b) => `${Math.floor(a / 50)},${Math.floor(b / 50)}`;
    for (let i = 0; i < n; i += 5) {
      const k = chave(px[i], pz[i]);
      if (!cel.has(k)) cel.set(k, []);
      cel.get(k).push(i);
    }
    for (let i = 0; i < n; i += 5) {
      const cx = Math.floor(px[i] / 50), cz = Math.floor(pz[i] / 50);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const lista = cel.get(`${cx + a},${cz + b}`);
        if (!lista) continue;
        for (const j of lista) {
          if (Math.abs(j - i) < 200) continue;
          if (Math.hypot(px[i] - px[j], pz[i] - pz[j]) < 70) return false;
        }
      }
    }

    // 4) Perfil de altura: ruído em três escalas, limite de rampa, cristas e um salto
    const py = new Float64Array(n);
    const sr = semente % 1000;
    for (let i = 0; i < n; i++) {
      py[i] = this.treino ? 9 * ruido1(i / 700, sr) + 2.5 * ruido1(i / 230, sr + 1)
        : grecia
        ? 85 * ruido1(i / 1100, sr) + 24 * ruido1(i / 380, sr + 1) + 2.5 * ruido1(i / 90, sr + 2)
        : 14 * ruido1(i / 700, sr) + 5 * ruido1(i / 230, sr + 1) + 1.3 * ruido1(i / 70, sr + 2);
    }
    // rampa máxima: 8% no misto (escala o perfil todo); na montanha corta só onde
    // passa de 10%, para ficar com subidas e descidas longas e fortes
    const rampaMax = grecia ? 0.10 : 0.08;
    if (grecia) {
      const alvo = Float64Array.from(py);
      for (let i = 1; i < n; i++) py[i] = py[i - 1] + clamp(alvo[i] - alvo[i - 1], -rampaMax, rampaMax);
    } else {
      let maxRampa = 0;
      for (let i = 1; i < n; i++) maxRampa = Math.max(maxRampa, Math.abs(py[i] - py[i - 1]));
      if (maxRampa > rampaMax) { const f = rampaMax / maxRampa; for (let i = 0; i < n; i++) py[i] *= f; }
    }
    const sT = Math.round(n * this.parteAsfalto);
    // cristas
    const nCristas = this.treino ? 0 : grecia ? 5 : 4;
    const cristas = [];
    for (let c = 0; c < nCristas; c++) {
      const s0 = 200 + r() * (n - 400), h = grecia ? 0.5 + r() * 0.7 : 0.8 + r() * 1.0, w = (grecia ? 20 : 16) + r() * 12;
      cristas.push(Math.round(s0));
      for (let i = Math.max(0, Math.floor(s0 - 3 * w)); i < Math.min(n, s0 + 3 * w); i++) {
        py[i] += h * Math.exp(-(((i - s0) / w) ** 2));
      }
    }
    // salto no cascalho, numa reta
    let sSalto = -1;
    for (let tent = 0; tent < (grecia ? 0 : 200) && sSalto < 0; tent++) {
      const s0 = Math.floor(sT + 150 + r() * (n - sT - 400));
      let reto = true;
      for (let i = s0 - 30; i < s0 + 50; i++) if (Math.abs(kap[i]) > 1 / 250) { reto = false; break; }
      if (reto) sSalto = s0;
    }
    // suaviza o perfil (média móvel de 5 m)
    const tmp = Float64Array.from(py);
    for (let i = 2; i < n - 2; i++) py[i] = (tmp[i - 2] + tmp[i - 1] + tmp[i] + tmp[i + 1] + tmp[i + 2]) / 5;
    this.sSalto = sSalto;
    this.cristas = cristas.sort((a, b) => a - b);
    // Salto: rampa de 7% com borda viva e descida de 13% para a aterrissagem.
    // Velocidade boa perto de 75 km/h; rápido demais, o carro passa da descida.
    if (sSalto > 0) {
      let off = 0;
      for (let i = sSalto - 20; i < n; i++) {
        const q = i - sSalto;
        let g = 0;
        if (q < -12) g = 0.07 * (q + 20) / 8;
        else if (q < 0) g = 0.07;
        else if (q < 3) g = 0;
        else if (q < 24) g = -0.13 * smoothstep(3, 7, q);
        else if (q < 34) g = -0.13 * (1 - smoothstep(24, 34, q));
        off += g;
        py[i] += off;
      }
    }

    // 5) Inclinação lateral (positiva = lado direito mais baixo), largura e superfície
    const banco = new Float64Array(n), larg = new Float64Array(n), sup = new Uint8Array(n);
    for (let i = 0; i < n; i++) banco[i] = clamp(kap[i] * 5, -0.07, 0.07);
    for (const [a, b] of contraCamber) for (let i = a; i < b; i++) banco[i] = -banco[i] * 0.8;
    const tb = Float64Array.from(banco);
    for (let i = 0; i < n; i++) {
      let soma = 0, cnt = 0;
      for (let j = Math.max(0, i - 10); j <= Math.min(n - 1, i + 10); j++) { soma += tb[j]; cnt++; }
      banco[i] = soma / cnt;
      sup[i] = i < sT ? SUP_ASFALTO : SUP_CASCALHO;
      larg[i] = grecia
        // treino: 6 a 6,8 m; montanha: estreita (5,1 a 5,9 m) e mais larga nos grampos, como nas estradas de montanha
        ? (this.treino ? 6 : 5.1) + 0.8 * (0.5 + 0.5 * ruido1(i / 150, sr + 6))
        : 6.2 + (5.4 - 6.2) * smoothstep(sT - 20, sT + 20, i);
    }
    if (grecia) {
      // alargamento nos grampos, pela curvatura suavizada
      const ks = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let j = Math.max(0, i - 15); j <= Math.min(n - 1, i + 15); j++) m = Math.max(m, Math.abs(kap[j]));
        ks[i] = m;
      }
      for (let i = 0; i < n; i++) larg[i] += 1.6 * smoothstep(1 / 32, 1 / 11, ks[i]);
      // trechos de pedra solta (cascalho solto) de 40 a 150 m, uns 20% do estágio
      let i = 60;
      while (i < n && !this.treino) {
        if (r() < 0.32) { const len = Math.round(40 + r() * 110); for (let j = i; j < Math.min(n, i + len); j++) sup[j] = SUP_SOLTO; i += len; }
        else i += Math.round(80 + r() * 240);
      }
    }

    // Barrancos dos dois lados: começam de 6 a 16 m depois da valeta (mais perto
    // por dentro das curvas fechadas) e sobem de 2,5 a 5 m. Seguram o carro perto
    // da estrada, como a mata e os barrancos de um estágio de verdade.
    const talE = new Float64Array(n), talD = new Float64Array(n), altTal = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const base = 6 + 10 * (0.5 + 0.5 * ruido1(i / 90, sr + 3));
      const R = Math.abs(kap[i]) > 1e-6 ? 1 / Math.abs(kap[i]) : 1e6;
      const dentro = Math.max(2.5, R - larg[i] / 2 - 4);
      talD[i] = kap[i] > 0 ? Math.min(base, dentro) : base;
      talE[i] = kap[i] < 0 ? Math.min(base, dentro) : base;
      altTal[i] = 2.5 + 2.5 * (0.5 + 0.5 * ruido1(i / 70, sr + 4));
    }
    const suaviza = (a) => {
      const t = Float64Array.from(a);
      for (let i = 0; i < n; i++) {
        let m = Infinity;
        for (let j = Math.max(0, i - 25); j <= Math.min(n - 1, i + 25); j++) m = Math.min(m, t[j]);
        a[i] = m;
      }
      const u = Float64Array.from(a);
      for (let i = 0; i < n; i++) {
        let soma = 0, c = 0;
        for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++) { soma += u[j]; c++; }
        a[i] = soma / c;
      }
    };
    suaviza(talE); suaviza(talD);

    // Grécia: encosta. Positivo = o morro sobe à direita (corte na rocha) e o terreno
    // cai à esquerda (barranco); negativo, o contrário. Troca de lado devagar ao longo
    // do estágio e fica neutro nos grampos.
    const encosta = new Float64Array(n), parede = new Float64Array(n), queda = new Float64Array(n), acost = new Float64Array(n);
    if (grecia) {   // no treino não há morro nem barranco: errar custa só a grama
      const ks = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let j = Math.max(0, i - 20); j <= Math.min(n - 1, i + 20); j += 2) m = Math.max(m, Math.abs(kap[j]));
        ks[i] = m;
      }
      for (let i = 0; i < n; i++) {
        encosta[i] = this.treino ? 0 : clamp(2.4 * ruido1(i / 430, sr + 7), -1, 1) * (1 - smoothstep(1 / 45, 1 / 24, ks[i]));
        parede[i] = 2.5 + 4.5 * (0.5 + 0.5 * ruido1(i / 120, sr + 8));
        queda[i] = 4 + 11 * (0.5 + 0.5 * ruido1(i / 160, sr + 9));
        acost[i] = 0.4 + 0.8 * (0.5 + 0.5 * ruido1(i / 60, sr + 10));
      }
      const t = Float64Array.from(encosta);
      for (let i = 0; i < n; i++) {
        let soma = 0, c = 0;
        for (let j = Math.max(0, i - 20); j <= Math.min(n - 1, i + 20); j++) { soma += t[j]; c++; }
        encosta[i] = soma / c;
      }
    }

    // Segmentos pré-calculados para a busca rápida
    const segX = new Float64Array(n), segZ = new Float64Array(n), segInvL2 = new Float64Array(n), segInvL = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) {
      segX[i] = px[i + 1] - px[i]; segZ[i] = pz[i + 1] - pz[i];
      const l2 = segX[i] * segX[i] + segZ[i] * segZ[i];
      segInvL2[i] = 1 / l2; segInvL[i] = 1 / Math.sqrt(l2);
    }
    Object.assign(this, {
      n, kap: Float64Array.from(kap), px, pz, tx, tz, py, banco, larg, sup, sT,
      talE, talD, altTal, encosta, parede, queda, acost, segX, segZ, segInvL2, segInvL,
    });
    return true;
  }

  // ---------- Estrada de verdade ----------
  // dados/estagios/<id>.json, montado por ferramentas/estagio_real.py: traçado do
  // OpenStreetMap e relevo do Copernicus DEM. Linha central a cada 1 m, seções do
  // terreno natural a cada 4 m (altura em relação à pista, dos dois lados) e uma
  // grade do relevo ao redor para as montanhas e o mar.
  _carregarReal(D, inv) {
    this.tema = TEMAS[D.tema] ? D.tema : 'grecia';
    const T = TEMAS[this.tema];
    this.real = true; this.invertido = inv; this.id = D.id; this.visual = D.visual || this.tema;
    this.fatorIrreg = T.irregularidade; this.detritos = T.detritos;
    this.nome = inv ? (D.nome_invertido || `${D.nome} (invertido)`) : D.nome;
    this.local = D.local; this.fonte = D.fonte;
    this.descricao = inv && D.descricao_invertida ? D.descricao_invertida : D.descricao;
    this.vegetacao = D.vegetacao || {};
    // relevo de perto detalhado (medido a laser ou, em Fafe, modelado pelas fotos): o barranco, a valeta
    // e a inclinação da pista já vêm nas seções, então quase nada precisa ser inventado
    this.laser = !!D.laser;
    if (this.laser) this.fatorIrreg = 1;
    this.arvores = desempacotar(D.arvores, inv);        // cada árvore e pedra no lugar em que está
    if (D.arvores?.codigo) {                            // a espécie nos três bits de cima, e a altura (de 1,2 m para cima, de 12,5% em 12,5%) nos cinco de baixo
      const A = this.arvores; A.tipo = Uint8Array.from(A.v, (v) => v >> 5); A.v = Float32Array.from(A.v, (v) => 1.2 * 1.125 ** (v & 31));
    }
    this.rochas = desempacotar(D.rochas, inv);
    this.penas = D.penas ? new Penas(D.penas) : null;   // paredões de granito, com colisão
    this.satelite = D.satelite || null;                 // foto do chão: canto e tamanho em m
    // neve no chão, como na foto: a fração coberta de cada quadro de 10 m (0 a 255), com os zeros em sequência
    // guardados como um 0 e a contagem
    this.neve = null;
    if (D.neve) {
      const N = D.neve, b = atob(N.d), g = new Uint8Array(N.nc * N.nl);
      for (let i = 0, o = 0; i < b.length; i++) { const v = b.charCodeAt(i); if (v) g[o++] = v; else o += b.charCodeAt(++i); }
      this.neve = { x0: N.x0, z0: N.z0, passo: N.passo, nc: N.nc, nl: N.nl, g };
    }
    this.casas = D.casas || [];                         // [x, z, rumo, comprimento, largura, altura]
    // do mapa: muros de pedra, eólicas [x, z, y], lagos e lugares marcados [x, z]
    this.muros = D.muros || []; this.eolicas = D.eolicas || []; this.lagos = D.lagos || []; this.marcos = D.marcos || {};
    this.chao = D.chao ? { ...D.chao, inv } : null;     // o que cobre o chão perto da estrada (ver `cobre`)
    this.rugas = this.visual === 'islandia' ? 1 : 0;    // campo de lava: o chão coberto de musgo é todo de calombos
    this.piso = D.piso || '';                           // de que é a pista, quando não é de terra ou cascalho
    this.nevado = D.piso === 'neve';                    // pista de neve batida, com banco de neve nas beiras
    this.muro = D.muro ? abrirMuros(D.muro, D.px.length, inv) : null;       // muros de pedra na beira, com guia e passeio (Great Orme) ou de vários tipos (Col de Turini)
    // túnel: [começo, fim] em m do traçado e a que altura do eixo fica o morro por cima dele, a cada 2 m
    this.tunel = null;
    if (D.tunel) { const { a, b, alto } = D.tunel, N = D.px.length; this.tunel = inv ? { a: N - 1 - b, b: N - 1 - a, alto: [...alto].reverse() } : { a, b, alto }; }
    // aberturas em arco debaixo da estrada (pontes de pedra e o viaduto): { lado, a, b, vazado, vaos: [[meio, meia largura, quanto o alto fica abaixo da pista]] }
    this.arcos = (D.arcos || []).map(([lado, a, b, vazado, ...vaos]) => { const N = D.px.length - 1; return inv ? { lado: -lado, a: N - b, b: N - a, vazado, vaos: vaos.map(([m, w, t]) => [N - m, w, t]).reverse() } : { lado, a, b, vazado, vaos }; });
    this.marcosKm = (D.quilometros || []).map(([s, k]) => [inv ? D.px.length - 1 - s : s, k]);
    // o que há por cima do asfalto no inverno: a cada `passo` m, quanto ele está molhado, quanta neve há na pista e quanta na beira, de 0 a 1
    this.inverno = null;
    if (D.inverno) {
      const N = D.px.length, W = D.inverno, le = (txt) => Float32Array.from({ length: N }, (_, i) => {
        const q = Math.min((inv ? N - 1 - i : i) / W.passo, txt.length - 1.001), k = Math.floor(q), v = (j) => parseInt(txt[j], 36) / 35;
        return v(k) + (v(k + 1) - v(k)) * (q - k);
      });
      // `neve`: falso na serra úmida, onde a água é a que não seca debaixo da mata
      this.inverno = { umido: le(W.umido), pista: le(W.pista), beira: le(W.beira), neve: /[^0]/.test(W.pista + W.beira) };
    }
    const inteiros = (T, k) => (T ? { ...T, [k]: new Int16Array(bytes(T[k]).buffer) } : null);
    this.rios = D.rios || [];                           // [{ nome, w (largura), p: [x, y da água, z, …] de 4 em 4 m }]
    this.predios = D.predios || []; this.telhados = D.telhados || null; this.vias = D.vias || []; this.veseou = D.pontes_pedra?.[0] || null; this.postes = D.postes || []; this.caixas = inteiros(D.caixas, 'b'); this.longe = inteiros(D.longe, 'h'); this.fotoPerto = D.foto_perto || null;
    // até que altura vai a sombra da mata ao longo da estrada (ver `sombraEm`)
    this.sombra = D.sombra ? { ...D.sombra, inv, m: D.sombra.dist.length, h: Float32Array.from(D.sombra.d, (c) => parseInt(c, 36) * (D.sombra.q || 1)) } : null;
    this.fechada = D.fechada ? { ...D.fechada, inv, v: Float32Array.from(D.fechada.d, (c) => parseInt(c, 36) / 35) } : null;       // quanto a copa fecha por cima da pista (ver `fechadaEm`)
    this.linhaArvores = D.linha_arvores ?? Infinity;    // altura (sobre a largada) onde a mata acaba
    this.nivelMar = D.nivel_mar; this.altitudeLargada = D.altitude_largada;
    const n = D.px.length;
    const ordem = (a) => (inv ? Array.from(a).reverse() : Array.from(a));
    const px = Float64Array.from(ordem(D.px)), pz = Float64Array.from(ordem(D.pz)), py = Float64Array.from(ordem(D.py));
    const larg = Float64Array.from(ordem(D.larg));
    // pontes estreitas: [começo, fim] em m do traçado
    this.pontes = (D.pontes || []).map(([a, b]) => (inv ? [n - 1 - b, n - 1 - a] : [a, b]));
    for (const [a, b] of this.pontes) for (let i = a - 14; i <= b + 14; i++) {
      larg[i] += (LARG_PONTE - larg[i]) * (1 - smoothstep(2, 14, Math.max(a - i, i - b)));
    }
    // o mapa diz se é terra ou asfalto; no estágio fica tudo de terra, menos os trechos em que o
    // rali passa mesmo pelo asfalto: [começo, fim] em m do traçado
    const sup = Uint8Array.from(ordem(D.sup), (c) => (this.nevado ? SUP_NEVE : +c === 2 ? SUP_SOLTO : SUP_CASCALHO));
    this.asfalto = (D.asfalto || []).map(([a, b]) => (inv ? [n - 1 - b, n - 1 - a] : [a, b])).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of this.asfalto) sup.fill(SUP_ASFALTO, Math.max(0, a), Math.min(n, b + 1));
    // calçamento de pedra: [começo, fim]
    this.pedra = (D.pedra || []).map(([a, b]) => (inv ? [n - 1 - b, n - 1 - a] : [a, b])).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of this.pedra) sup.fill(SUP_PEDRA, Math.max(0, a), Math.min(n, b + 1));
    // direção (diferença central) e curvatura (variação do rumo, média de ±3 m)
    const tx = new Float64Array(n), tz = new Float64Array(n), psi = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1;
      tx[i] = dx / l; tz[i] = dz / l;
      let ang = Math.atan2(tz[i], tx[i]);
      if (i > 0) {
        while (ang - psi[i - 1] > Math.PI) ang -= 2 * Math.PI;
        while (ang - psi[i - 1] < -Math.PI) ang += 2 * Math.PI;
      }
      psi[i] = ang;
    }
    const k0 = new Float64Array(n), kap = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); k0[i] = (psi[b] - psi[a]) / (b - a); }
    for (let i = 0; i < n; i++) {
      let soma = 0, c = 0;
      for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { soma += k0[j]; c++; }
      kap[i] = soma / c;
    }
    const banco = D.banco ? Float64Array.from(ordem(D.banco), (b) => (inv ? -b : b)) : new Float64Array(n);
    if (!D.banco) for (let i = 0; i < n; i++) {
      let soma = 0, c = 0;
      for (let j = Math.max(0, i - 10); j <= Math.min(n - 1, i + 10); j++) { soma += clamp(kap[j] * 5, -0.07, 0.07); c++; }
      banco[i] = soma / c;
    }
    // seções: no sentido invertido, reamostra de trás para frente e troca os lados
    const S = D.secoes.b ? abrirSecoes(D.secoes) : D.secoes, no = S.ofs.length, ne = S.dir.length, passo = S.passo;
    const nE = Math.floor((n - 1) / passo) + 1;
    const dir = new Float32Array(nE * no), esq = new Float32Array(nE * no);
    const folgaD = new Float32Array(nE), folgaE = new Float32Array(nE);
    const [A, B, FA, FB] = inv ? [S.esq, S.dir, S.folgaE, S.folgaD] : [S.dir, S.esq, S.folgaD, S.folgaE];
    for (let k = 0; k < nE; k++) {
      const so = inv ? n - 1 - k * passo : k * passo;
      const q = so / passo, a = clamp(Math.floor(q), 0, ne - 2), t = clamp(q - a, 0, 1);
      for (let j = 0; j < no; j++) {
        dir[k * no + j] = A[a][j] * (1 - t) + A[a + 1][j] * t;
        esq[k * no + j] = B[a][j] * (1 - t) + B[a + 1][j] * t;
      }
      folgaD[k] = Math.min(FA[a], FA[a + 1]); folgaE[k] = Math.min(FB[a], FB[a + 1]);
    }
    this.secoes = { passo, ofs: Float32Array.from(S.ofs), no, nE, dir, esq, folgaD, folgaE };
    // relevo ao redor: alturas em decímetros (Int16, little-endian, em base64)
    const R = D.relevo, bin = atob(R.dm), dm = new Int16Array(bin.length >> 1);
    for (let i = 0; i < dm.length; i++) {
      const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
      dm[i] = v >= 32768 ? v - 65536 : v;
    }
    this.relevo = { x0: R.x0, z0: R.z0, passo: R.passo, nx: R.nx, nz: R.nz, dm };
    if (R.mata) this.relevo.mata = bytes(R.mata);   // um bit por ponto da grade
    if (R.classe) this.relevo.classe = R.classe;        // que mata é, um algarismo por ponto (Col de Turini)
    if (R.fino) {
      // grade fina (20 m) dos quadros perto da estrada: em cada linha a primeira altura e as diferenças até a última
      const F = R.fino, lado = F.quadro * Math.round(R.passo / F.passo), bf = atob(F.d), por = lado + 1;
      this.relevo.fino = { passo: F.passo, quadro: F.quadro, lado, blocos: F.blocos.map(([bx, bz], k) => {
        const h = new Float32Array(por * por); let o = k * por * (lado + 2);
        for (let l = 0; l < por; l++) {
          let v = bf.charCodeAt(o) | (bf.charCodeAt(o + 1) << 8); if (v >= 32768) v -= 65536; o += 2;
          h[l * por] = v * F.q;
          for (let c = 1; c < por; c++) { const d = bf.charCodeAt(o++); v += d >= 128 ? d - 256 : d; h[l * por + c] = v * F.q; }
        }
        return { bx, bz, h };
      }) };
      // em que bloco fino cai cada quadro da grade (-1: nenhum)
      const G = this.relevo.fino, qx = Math.ceil((R.nx - 1) / F.quadro), qz = Math.ceil((R.nz - 1) / F.quadro);
      G.qx = qx; G.indice = new Int16Array(qx * qz).fill(-1);
      G.blocos.forEach((b, k) => { G.indice[b.bz * qx + b.bx] = k; });
    }
    this.mar = D.mar || null;                            // cor do mar aberto, tirada da foto
    const acost = new Float64Array(n);
    for (let i = 0; i < n; i++) acost[i] = this.muro || this.nevado ? 0.12 : (T.vala ? 0.3 : this.laser ? 0.2 : 0.4) + (T.vala || this.laser ? 0.4 : 0.8) * (0.5 + 0.5 * ruido1(i / 60, 10));
    const zeros = () => new Float64Array(n);
    const segX = new Float64Array(n), segZ = new Float64Array(n), segInvL2 = new Float64Array(n), segInvL = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) {
      segX[i] = px[i + 1] - px[i]; segZ[i] = pz[i + 1] - pz[i];
      const l2 = segX[i] * segX[i] + segZ[i] * segZ[i] || 1e-6;
      segInvL2[i] = 1 / l2; segInvL[i] = 1 / Math.sqrt(l2);
    }
    let semente = 0;
    for (const c of D.id) semente = (semente * 31 + c.charCodeAt(0)) >>> 0;
    semente = (semente % 9000) + 1 + (inv ? 4500 : 0);
    Object.assign(this, {
      n, kap, px, pz, tx, tz, py, banco, larg, sup, sT: 0, acost,
      talE: zeros(), talD: zeros(), altTal: zeros(), encosta: zeros(), parede: zeros(), queda: zeros(),
      segX, segZ, segInvL2, segInvL, semente, sementeInterna: semente, sSalto: -1,
      comprimentoAlvo: D.chegada - D.largada,
    });
    this.cristas = (D.cristas || []).map((c) => (inv ? n - 1 - c : c)).sort((a, b) => a - b);
    this.saltos = (D.saltos || []).map((c) => (inv ? n - 1 - c : c)).sort((a, b) => a - b);
    this.inicio = inv ? n - 1 - D.chegada : D.largada;
    this.fim = inv ? n - 1 - D.largada : D.chegada;
    // valeta de drenagem (0 a 1): some onde o terreno já cai para longe da pista
    this.corte = this.nevado ? 1 : this.laser ? 2.2 : T.corte ?? 1.35;      // (a neve não para em pé no barranco)
    this.aterro = this.laser ? 1.5 : 0.8;
    if (this.muro) this.corte = this.aterro = 14;       // seções de 1 em 1 m: o paredão e o arrimo são os medidos
    if (T.vala) {
      // no relevo a laser a valeta é a medida: aqui só se marca onde ela está, para pintar o barro
      this.vala = this.laser ? { largura: 2.6, fundo: 0, medida: true } : T.vala;
      const bruta = (lado) => Float32Array.from({ length: n }, (_, i) => {
        if (!this.laser) return smoothstep(-0.32, -0.12, this._secao(i, lado, 8) / 8);
        const a = larg[i] / 2 + acost[i], fora = this._secao(i, lado, a + 4.5);
        return smoothstep(0.06, 0.22, fora - Math.min(this._secao(i, lado, a + 1), this._secao(i, lado, a + 2)));
      });
      const media = (a) => a.map((_, i) => { let q = 0, c = 0; for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j += 2) { q += a[j]; c++; } return q / c; });
      this.valaD = media(bruta(1)); this.valaE = media(bruta(-1));
    }
    // talude de cada lado (corte > 0 ou aterro < 0, largura em m), para pintar e espalhar a vegetação
    const taludeD = new Float32Array(n), taludeE = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      for (const lado of [1, -1]) {
        let w = 0, tipo = 0;
        for (let ee = 0.25; ee < 30; ee += 0.5) {
          const t = this._tipoFora(i, lado * (larg[i] / 2 + acost[i] + ee));
          if (t === 0 && !(this.laser && tipo === 0 && ee < 2)) break;   // no laser, antes do barranco vem a valeta
          if (t === 4 || t === 0) continue;
          if (tipo && t !== tipo) break;
          tipo = t; w = ee;
        }
        (lado > 0 ? taludeD : taludeE)[i] = tipo === 1 ? w : -w;
      }
    }
    this.taludeD = taludeD; this.taludeE = taludeE;
    if (this.nevado || this.inverno?.neve) {
      this.bancoD = Float32Array.from({ length: n }, (_, i) => this._bancoDeNeve(i, 1));
      this.bancoE = Float32Array.from({ length: n }, (_, i) => this._bancoDeNeve(i, -1));
    }
  }

  // Altura do banco de neve acima da neve da mata: a máquina joga mais de um lado que do outro; por fora das curvas ele é
  // alto e por dentro está gasto, porque os carros cortam
  _bancoDeNeve(i, lado) {
    const q = lado > 0 ? 71 : 72, s = this.invertido ? this.n - 1 - i : i, dentro = this.kap[i] * lado;
    const h = 0.13 + 0.34 * smoothstep(-0.55, 0.6, ruido1(s / 43, q)) + 0.11 * ruido1(s / 7, q + 2) + 0.07 * ruido1(s / 2.3, q + 4);
    return clamp(h * (1 - 0.62 * smoothstep(0.004, 0.02, dentro) + 0.4 * smoothstep(0.004, 0.02, -dentro)), 0.05, 0.72);
  }

  // O que a neve põe por cima do terreno a `e` m do acostamento: o banco e, atrás dele, a neve da mata. Para a roda
  // (`firme`) ela cede: o banco vale pouco mais da metade e o carro afunda no campo.
  _alturaNeve(i, u, d, lado, e, firme) {
    const B = lado > 0 ? this.bancoD : this.bancoE, j = Math.min(i + 1, this.n - 1), h = B[i] + (B[j] - B[i]) * u;
    const campo = (NEVE_FUNDA - (firme ? NEVE_AFUNDA : 0)) * smoothstep(0.04, 0.95, e);
    const banco = h * (firme ? NEVE_FIRME : 1) * smoothstep(0.02, 0.62, e) * (1 - smoothstep(0.9, 3.1, e));
    // neve de vento: ondas largas e baixas no campo
    return campo + banco + 0.07 * smoothstep(2, 7, e) * ruido2((this.px[i] - this.tz[i] * d) / 5.2, (this.pz[i] + this.tx[i] * d) / 3.1, 74);
  }

  /** Até que altura do chão (m) vai a sombra das árvores em s, a d m do eixo; 0 onde bate sol. */
  sombraEm(s, d) {
    const S = this.sombra;
    if (!S) return 0;
    const q = clamp((S.inv ? this.n - 1 - s : s) / S.passo, 0, S.n - 1.001), k = Math.floor(q), t = q - k, e = clamp(S.inv ? -d : d, S.dist[0], S.dist[S.m - 1]);
    let j = 0;
    while (j < S.m - 2 && e > S.dist[j + 1]) j++;
    const f = (e - S.dist[j]) / (S.dist[j + 1] - S.dist[j]), a = k * S.m + j, b = a + S.m;
    return (S.h[a] * (1 - f) + S.h[a + 1] * f) * (1 - t) + (S.h[b] * (1 - f) + S.h[b + 1] * f) * t;
  }

  /** Quanto as copas das árvores fecham por cima da pista em s, de 0 (céu aberto) a 1. */
  fechadaEm(s) {
    const F = this.fechada; if (!F) return 0;
    const q = clamp((F.inv ? this.n - 1 - s : s) / F.passo, 0, F.v.length - 1.001), k = Math.floor(q); return F.v[k] + (F.v[k + 1] - F.v[k]) * (q - k);
  }

  // Altura do terreno natural (relevo) no lado 'lado' a 'o' metros do eixo, em relação ao eixo
  _secao(s, lado, o) {
    const S = this.secoes, no = S.no, ofs = S.ofs;
    const q = s / S.passo, k0 = clamp(Math.floor(q), 0, S.nE - 2), t = clamp(q - k0, 0, 1);
    const tab = lado > 0 ? S.dir : S.esq;
    const a = k0 * no, b = a + no;
    if (o <= ofs[0]) return (tab[a] * (1 - t) + tab[b] * t) * o / ofs[0];
    let j = 0;
    while (j < no - 2 && o > ofs[j + 1]) j++;
    const f = clamp((o - ofs[j]) / (ofs[j + 1] - ofs[j]), 0, 1);
    const h0 = tab[a + j] * (1 - f) + tab[a + j + 1] * f, h1 = tab[b + j] * (1 - f) + tab[b + j + 1] * f;
    return h0 * (1 - t) + h1 * t;
  }

  // Fora da pista numa estrada de verdade: acostamento de pedra solta (e a valeta, onde
  // tem) e depois o terreno do relevo, mas com o corte no morro (até ~53° na rocha da
  // Grécia, ~44° no barro de Gales, ~65° onde o relevo é a laser) onde ele sobe e o aterro (~39°) onde ele cai, como a
  // estrada aberta na encosta.
  _foraReal(i, u, s, d, lado, e, yEdge, comRuido) {
    const j = Math.min(i + 1, this.n - 1);
    const ac = this.acost[i] + (this.acost[j] - this.acost[i]) * u;
    const yS = yEdge - 0.04 * Math.min(e, ac);
    if (e <= ac) return yS;
    const ee = e - ac;
    const yc = this.py[i] + (this.py[j] - this.py[i]) * u;
    if (this.muro) {
      const p = this.passeio(i, u, lado, e);
      if (p > 0) return yEdge + 0.09 * smoothstep(0, 0.12, e) + 0.012 * e;        // a guia e o passeio, até o muro
      if (e < this.degrau(i, u, lado)) return yS + 0.02 * Math.min(1, ee) + (this.inverno?.neve ? this.inverno.beira[i] * this._alturaNeve(i, u, d, lado, ee, comRuido) : 0);       // o acostamento até a parede, que esconde o degrau do terreno
    }
    let nat = yc + this._secao(s, lado, Math.abs(d));
    const [f0, f1] = this.muro ? [70, 130] : [22, 50];
    if (this.relevo.fino && e > f0) {
      // Longe da pista as seções têm um ponto a cada 15 a 25 m, e dois trechos vizinhos (ou a
      // seção e o relevo ao redor) davam alturas diferentes para o mesmo lugar: sobrava parede
      // na emenda. Ali passa a valer a grade de 20 m do laser, uma superfície só para todos.
      const hr = this.alturaFina(this.px[i] + (this.px[j] - this.px[i]) * u - this.tz[i] * d, this.pz[i] + (this.pz[j] - this.pz[i]) * u + this.tx[i] * d);
      if (hr === hr) nat += (hr - nat) * smoothstep(f0, f1, e);
    }
    // (no Great Orme o paredão começa depois de uma beira estreita de capim, que a malha de 1 m do laser não separa dele)
    const beira = this.muro ? (this.muro.tipos ? [0.1, 0.12] : this.arrimo(i, lado) > 0 ? [0.08, 1.16] : [0.22, 0.75]) : null;
    let y = Math.min(yS + (beira ? beira[0] * ee + this.corte * Math.max(0, ee - beira[1]) : this.corte * ee), Math.max(yS - this.aterro * ee, nat));
    if (this.vala && !this.vala.medida) {
      const V = lado > 0 ? this.valaD : this.valaE, f = V[i] + (V[j] - V[i]) * u, L = this.vala.largura, e2 = ee - L;
      if (f > 0) y += f * ((e2 < 0 ? yS - this.vala.fundo * Math.sin(Math.PI * ee / L) : Math.min(yS + this.corte * e2, Math.max(yS - this.aterro * e2, nat))) - y);
    }
    if (comRuido) y += 0.06 * ruido2(s / 1.5, d / 1.5, 13) * Math.min(1, ee);
    if (this.nevado) y += this._alturaNeve(i, u, d, lado, ee, comRuido);
    else if (this.inverno && this.inverno.beira[i] > 0.02) y += this.inverno.beira[i] * this._alturaNeve(i, u, d, lado, ee, comRuido);
    if (this.rugas && ee > 0.5) y += this._lava(i, u, s, d, ee);
    if (!this.laser) y += 0.5 * ruido2(s / 25, d / 25, 17) * Math.min(1, ee / 8) * (1 - smoothstep(30, 90, ee));
    // o arroio debaixo da ponte: o relevo do mapa, de 30 m, não o mostra
    if (this.pontes.length) {
      const q = this.naPonte(s);
      if (q > 0) y -= (3.2 + clamp(y - yEdge, 0, 2.5)) * smoothstep(0, 4, q) * smoothstep(0, 2.6, ee) * (1 - smoothstep(7, 19, ee));
    }
    return y;
  }

  // Calombos do campo de lava, maiores para dentro dele; o relevo de 2 m só mostra os grandes
  _lava(i, u, s, d, ee) {
    const m = this.cobre(s, d)[0];
    if (m < 0.05) return 0;
    const x = this.px[i] - this.tz[i] * d + this.tx[i] * u, z = this.pz[i] + this.tx[i] * d + this.tz[i] * u;
    return m * smoothstep(0.5, 7, ee) * (1 - smoothstep(45, 100, ee)) * (0.68 * ruido2(x / 9.5, z / 9.5, 31) + 0.4 * (1 - smoothstep(9, 18, ee)) * ruido2(x / 4.1, z / 4.1, 32) + 0.1);
  }

  /** O que cobre o chão em s, a d m do eixo: as duas medidas de 0 a 1 gravadas por ferramentas/cobertura.py
   *  (Islândia: musgo em cima da lava e capim; Fafe: mato e pasto). O que falta para 1 é chão nu. */
  cobre(s, d) {
    const C = this.chao, out = this._cobre;
    if (!C) { out[0] = out[1] = 0; return out; }
    const lado = (d > 0) !== C.inv ? 'dir' : 'esq', q = clamp((C.inv ? this.n - 1 - s : s) / C.passo, 0, C.n - 1.001), k = Math.floor(q), t = q - k;
    const e = clamp(Math.abs(d) - this.larg[clamp(Math.round(s), 0, this.n - 1)] / 2, C.dist[0], C.dist[C.dist.length - 1]), m = C.dist.length;
    let j = 0;
    while (j < m - 2 && e > C.dist[j + 1]) j++;
    const f = (e - C.dist[j]) / (C.dist[j + 1] - C.dist[j]);
    for (let c = 0; c < 2; c++) {
      const txt = C[c ? lado + '_b' : lado + '_a'], v = (kk, jj) => txt.charCodeAt(kk * m + jj) - 48;
      out[c] = ((v(k, j) * (1 - f) + v(k, j + 1) * f) * (1 - t) + (v(k + 1, j) * (1 - f) + v(k + 1, j + 1) * f) * t) / 9;
    }
    return out;
  }

  /** Altura do relevo de 20 m no ponto (x, z), pelos mesmos triângulos que o desenham; NaN fora dos quadros finos. */
  alturaFina(x, z) {
    const R = this.relevo, F = R.fino, L = F.lado, fx = (x - R.x0) / F.passo, fz = (z - R.z0) / F.passo;
    const bx = Math.floor(fx / L), bz = Math.floor(fz / L);
    if (bx < 0 || bz < 0 || bx >= F.qx) return NaN;
    const k = F.indice[bz * F.qx + bx];
    if (!(k >= 0)) return NaN;
    const h = F.blocos[k].h, i = Math.min(L - 1, Math.floor(fx - bx * L)), j = Math.min(L - 1, Math.floor(fz - bz * L));
    const u = fx - bx * L - i, v = fz - bz * L - j, a = j * (L + 1) + i;
    return u + v <= 1 ? h[a] * (1 - u - v) + h[a + 1] * u + h[a + L + 1] * v : h[a + L + 2] * (u + v - 1) + h[a + L + 1] * (1 - u) + h[a + 1] * (1 - v);
  }

  /** Quanto falta, em m, para o fim do calçamento a e m da beira da pista: o passeio vai até trás do muro; sem muro, não há (0). */
  passeio(i, u, lado, e) {
    const M = lado > 0 ? this.muro.d : this.muro.e, j = Math.min(i + 1, this.n - 1);
    if (!(M.h[i] > 0 && M.h[j] > 0 && M.g[i])) return 0;
    return Math.max(0, M.o[i] + (M.o[j] - M.o[i]) * u + 0.27 - (this.larg[i] + (this.larg[j] - this.larg[i]) * u) / 2 - e);
  }

  // Altura do arrimo baixo de pedra seca que segura a encosta de capim, nesta estação e deste lado (0 onde não há)
  arrimo(i, lado) { if (this.muro.tipos) return 0; const h = (lado > 0 ? this.muro.d : this.muro.e).h[i]; return h > 0 && h < 0.65 ? h : 0; }

  /** Col de Turini: a que distância da beira da pista fica o degrau do terreno atrás da parede (0 onde não há parede nem parapeito). */
  degrau(i, u, lado) {
    if (!this.muro.tipos) return 0;
    const M = lado > 0 ? this.muro.d : this.muro.e, j = Math.min(i + 1, this.n - 1);
    if (!M.t[i] || !M.t[j]) return 0;
    return Math.max(0.2, M.o[i] + (M.o[j] - M.o[i]) * u + 0.12 - (this.larg[i] + (this.larg[j] - this.larg[i]) * u) / 2);
  }

  /** O chão que se vê: o mesmo da estrada, mas por cima do túnel é o morro. */
  alturaVista(i, u, d) {
    const T = this.tunel;
    if (!T || i < T.a || i > T.b) return this.alturaSD(i, u, d, false);
    const S = this.secoes, j = Math.min(i + 1, this.n - 1), s = i + u, ad = Math.abs(d), o0 = S.ofs[0], q = clamp((s - T.a) / 2, 0, T.alto.length - 1.001), k = Math.floor(q), alto = T.alto[k] + (T.alto[k + 1] - T.alto[k]) * (q - k);
    return this.py[i] + (this.py[j] - this.py[i]) * u + (ad < o0 ? alto + (this._secao(s, Math.sign(d) || 1, o0) - alto) * ad / o0 : this._secao(s, Math.sign(d), ad));
  }

  /** Neve em cima do asfalto em s, a d m do eixo (0 a 1): fora dos dois sulcos que os carros limpam; onde há muita, cobre tudo. */
  neveNaPista(i, d) {
    const a = this.inverno.pista[i];
    if (a < 0.02) return 0;
    const c = clamp(this.kap[i] * 14, -0.5, 0.5), t = Math.min(Math.abs(d - c - 0.8), Math.abs(d - c + 0.8));
    return clamp((a - 0.42 - 0.5 * (1 - smoothstep(0.18, 0.5, t)) * (1 - smoothstep(0.8, 0.98, a)) + 0.3 * smoothstep(0.9, 2.2, Math.abs(d - c)) + 0.32 * ruido2(i / 6, d * 1.4, 91)) * 5 + 0.5, 0, 1);
  }

  // O muro, para quem bate nele: uma cunha que sobe a partir da face de dentro. Assim o empurrão é sempre para o lado da
  // pista, por mais que a lataria entre; um degrau de verdade jogaria o carro para cima ao passar da face.
  _alturaMuro(L, e) {
    const M = L.d > 0 ? this.muro.d : this.muro.e, i = L.i, j = Math.min(i + 1, this.n - 1);
    if (!(M.h[i] > 0 && M.h[j] > 0)) return 0;
    const f = Math.abs(L.d) - (M.o[i] + (M.o[j] - M.o[i]) * L.u) + 0.22;
    return f > 0 && f < 1.5 ? Math.min(14 * f, 3.7 + f) : 0;       // (sobe sempre um pouco: num patamar, a lataria que entrou seria jogada para o alto)
  }

  naPonte(s) {
    for (const [a, b] of this.pontes) if (s > a && s < b) return Math.min(s - a, b - s);
    return 0;
  }

  // Parte dura da ponte: o guarda-corpo de ferro e as torres de pedra nas pontas
  _alturaPonte(s, e) {
    for (const [a, b] of this.pontes) {
      if (s < a - 1 || s > b + 1) continue;
      // sem degrau seco, que a física devolveria como mola: a torre é uma pirâmide e a guia tem rampa
      const torre = 1 - Math.max(Math.min(Math.abs(s - a), Math.abs(s - b)) / 0.85, Math.abs(e - 0.87) / 0.8);
      if (torre > 0) return 3.3 * Math.min(1, 2.2 * torre);
      if (s > a && s < b) return ALT_GUIA * smoothstep(0, 0.18, e) * (1 - smoothstep(0.3, 0.5, e));   // guia de madeira; o guarda-corpo fino não segura um carro
    }
    return 0;
  }

  // 0 terreno natural, 1 corte no morro, 2 aterro, 3 acostamento, 4 valeta (sem ruído)
  _tipoFora(i, d) {
    const hw = this.larg[i] / 2, ad = Math.abs(d), e = ad - hw, ac = this.acost[i];
    if (e <= ac) return 3;
    const lado = Math.sign(d);
    let ee = e - ac;
    if (this.laser) {   // o barranco está no próprio relevo: vale a inclinação medida
      const q = this._secao(i, lado, ad + 0.6) - this._secao(i, lado, ad - 0.6);
      return q > 0.66 ? 1 : q < -0.66 ? 2 : 0;
    }
    if (this.vala && (lado > 0 ? this.valaD : this.valaE)[i] > 0.5) {
      if (ee < this.vala.largura) return 4;
      ee -= this.vala.largura;
    }
    const yS = this.py[i] - this.banco[i] * lado * hw - 0.04 * ac;
    const nat = this.py[i] + this._secao(i, lado, ad);
    if (nat > yS + this.corte * ee) return 1;
    if (nat < yS - this.aterro * ee) return 2;
    return 0;
  }

  // Talude de cada lado, para pintar o terreno e espalhar a vegetação: enc > 0 corte
  // que sobe, enc < 0 barranco que desce; W = largura dele a partir do acostamento.
  taludeLado(i, lado) {
    if (this.real) {
      const t = (lado > 0 ? this.taludeD : this.taludeE)[i];
      if (t > 0.3) return { enc: Math.min(1, 0.35 + t / 5), W: t };
      if (t < -0.3) return { enc: -Math.min(1, 0.35 - t / 8), W: -t };
      return { enc: 0, W: 0 };
    }
    const enc = this.encosta[i] * lado;
    return { enc, W: enc > 0 ? 1.25 * this.parede[i] * enc + 0.5 : enc < 0 ? 4 + 0.9 * this.queda[i] * -enc : 0 };
  }

  // Fração do chão coberta de neve em (x, z), de 0 a 1 (0 nos estágios sem neve)
  neveEm(x, z) {
    const N = this.neve;
    if (!N) return 0;
    const c = Math.floor((x - N.x0) / N.passo), l = Math.floor((z - N.z0) / N.passo);
    return c < 0 || l < 0 || c >= N.nc || l >= N.nl ? 0 : N.g[l * N.nc + c] / 255;
  }

  // É mata no mapa? (só nos estágios com a máscara de mata do OpenStreetMap)
  naMata(x, z) {
    const R = this.relevo;
    if (!R || !R.mata) return true;
    const a = Math.round((x - R.x0) / R.passo), b = Math.round((z - R.z0) / R.passo);
    if (a < 0 || b < 0 || a >= R.nx || b >= R.nz) return false;
    const k = b * R.nx + a;
    return ((R.mata[k >> 3] >> (k & 7)) & 1) === 1;
  }

  // O mesmo de 0 a 1, interpolado entre os pontos da grade: a borda da mata sem degraus
  mataSuave(x, z) {
    const R = this.relevo;
    if (!R || !R.mata) return 1;
    const fx = (x - R.x0) / R.passo, fz = (z - R.z0) / R.passo, a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b;
    if (a < 0 || b < 0 || a >= R.nx - 1 || b >= R.nz - 1) return 0;
    const bit = (k) => (R.mata[k >> 3] >> (k & 7)) & 1, k = b * R.nx + a;
    return (bit(k) * (1 - u) + bit(k + 1) * u) * (1 - v) + (bit(k + R.nx) * (1 - u) + bit(k + R.nx + 1) * u) * v;
  }

  // Até onde o terreno do lado 'lado' da estação i pode ir (m do eixo) sem cobrir outro
  // trecho da estrada. Nos estágios de verdade vale também a folga medida no mapa.
  folgaLado(i, lado) {
    if (!this._folgas) this._folgas = this._calcularFolgas();
    const F = this._folgas, k = clamp(Math.round(i / F.passo), 0, F.d.length - 1);
    let f = (lado > 0 ? F.d : F.e)[k];
    if (this.real) {
      const S = this.secoes, ks = clamp(Math.round(i / S.passo), 0, S.nE - 1);
      f = Math.min(f, (lado > 0 ? S.folgaD : S.folgaE)[ks]);
    }
    return f;
  }

  // Pontos da estrada a cada 2 m em células de 20 m, para achar outro trecho por perto
  _indexar() {
    if (this._celulas) return this._celulas;
    const cel = new Map();
    for (let j = 0; j < this.n; j += 2) {
      const k = Math.floor(this.px[j] / 20) * 65536 + Math.floor(this.pz[j] / 20);
      if (!cel.has(k)) cel.set(k, []);
      cel.get(k).push(j);
    }
    return (this._celulas = cel);
  }

  // Nos zigue-zagues e grampos, a faixa de terreno de um trecho chegava por cima do
  // outro trecho (até 15 m acima da pista), e a estrada sumia no chão. Sondando a
  // normal de cada estação (a cada 2 m), o terreno para no meio do caminho entre a
  // beira desta pista e a do outro trecho (mais 1 m, para as duas faixas se
  // encontrarem) e nunca a menos de 1,5 m da outra pista. A folga muda devagar ao
  // longo da estrada (1,5 m por metro), senão os triângulos entre duas estações
  // passariam por cima do outro trecho. Outro trecho: a mais de 40 m pela estrada e
  // bem mais perto em linha reta (a estrada foi e voltou).
  _calcularFolgas() {
    const { n, px, pz, tx, tz, larg } = this, PASSO = 2, MAX = 140;
    const cel = this._indexar(), nE = Math.floor((n - 1) / PASSO) + 1;
    const d = new Float32Array(nE).fill(MAX), e = new Float32Array(nE).fill(MAX);
    for (let k = 0; k < nE; k++) {
      const i = Math.min(k * PASSO, n - 1), hw = larg[i] / 2;
      for (const lado of [1, -1]) {
        for (let o = hw + 1; o <= MAX; o += 2) {
          const qx = px[i] - lado * o * tz[i], qz = pz[i] + lado * o * tx[i];
          const cx = Math.floor(qx / 20), cz = Math.floor(qz / 20);
          let borda = Infinity;
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
            const lista = cel.get((cx + a) * 65536 + cz + b);
            if (!lista) continue;
            for (const j of lista) {
              const dx = px[j] - qx, dz = pz[j] - qz;
              if (dx * dx + dz * dz > 36) continue;
              const sep = Math.abs(j - i);
              if (sep < 40 || Math.hypot(px[j] - px[i], pz[j] - pz[i]) > 0.75 * sep) continue;
              // onde a beira do outro trecho cruza a normal desta estação
              borda = Math.min(borda, lado * (-tz[i] * (px[j] - px[i]) + tx[i] * (pz[j] - pz[i])) - larg[j] / 2);
            }
          }
          if (borda < Infinity) {
            (lado > 0 ? d : e)[k] = Math.max(hw + 0.6, Math.min(hw + (borda - hw) / 2 + 1, borda - 1.5));
            break;
          }
        }
      }
    }
    for (const f of [d, e]) {
      for (let k = 1; k < nE; k++) f[k] = Math.min(f[k], f[k - 1] + 1.5 * PASSO);
      for (let k = nE - 2; k >= 0; k--) f[k] = Math.min(f[k], f[k + 1] + 1.5 * PASSO);
    }
    return { passo: PASSO, d, e };
  }

  // Verdadeiro se (x, z) cai a menos de 'margem' m da beira de outro trecho da estrada
  // (longe do trecho i, onde o objeto foi posto a 'd' m do eixo)
  pertoDeOutroTrecho(x, z, i, d, margem) {
    this._indexar();
    const cx = Math.floor(x / 20), cz = Math.floor(z / 20), janela = 30 + 2.5 * Math.abs(d);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const lista = this._celulas.get((cx + a) * 65536 + cz + b);
      if (!lista) continue;
      for (const j of lista) {
        if (Math.abs(j - i) < janela) continue;
        const lim = this.larg[j] / 2 + margem;
        if ((x - this.px[j]) ** 2 + (z - this.pz[j]) ** 2 < lim * lim) return true;
      }
    }
    return false;
  }

  // Localiza (x, z) na estrada: índice, fração, distância ao longo (s) e lateral (d).
  _localizar(x, z, dica) {
    const n = this.n, px = this.px, pz = this.pz;
    let i = clamp(dica.i | 0, 0, n - 2);
    // se estiver muito longe, refaz a busca grossa
    const ddx = x - px[i], ddz = z - pz[i];
    if (ddx * ddx + ddz * ddz > 3600) {
      let melhor = 1e18;
      for (let j = 0; j < n - 1; j += 4) {
        const dd = (x - px[j]) ** 2 + (z - pz[j]) ** 2;
        if (dd < melhor) { melhor = dd; i = j; }
      }
      i = clamp(i, 0, n - 2);
    }
    const segX = this.segX, segZ = this.segZ;
    // Do lado de fora de uma curva, perto de cada vértice, há uma cunha onde o ponto
    // passa do fim de um segmento e fica antes do começo do seguinte: ali o ponto vai
    // para o vértice (sem isso a busca ia e voltava e usava o u do outro segmento,
    // um degrau do tamanho da rampa em 1 m, que fazia as rodas pularem).
    let u = 0, sentido = 0;
    for (let it = 0; it < 80; it++) {
      u = ((x - px[i]) * segX[i] + (z - pz[i]) * segZ[i]) * this.segInvL2[i];
      if (u < 0 && i > 0) {
        if (sentido > 0) { u = 0; break; }
        sentido = -1; i--; continue;
      }
      if (u > 1 && i < n - 2) {
        if (sentido < 0) { u = 1; break; }
        sentido = 1; i++; continue;
      }
      break;
    }
    dica.i = i;
    u = clamp(u, 0, 1);
    const sx = segX[i], sz = segZ[i], il = this.segInvL[i];
    const cx = px[i] + sx * u, cz = pz[i] + sz * u;
    // direita = (-tz, tx)
    const d = ((x - cx) * -sz + (z - cz) * sx) * il;
    this._loc.i = i; this._loc.u = u; this._loc.s = i + u; this._loc.d = d;
    return this._loc;
  }

  // Altura no ponto (s, d) da estrada. comRuido = irregularidades finas.
  alturaSD(i, u, d, comRuido = true) {
    const py = this.py, banco = this.banco, larg = this.larg;
    const j = Math.min(i + 1, this.n - 1);
    const yc = py[i] + (py[j] - py[i]) * u;
    const b = banco[i] + (banco[j] - banco[i]) * u;
    const w = larg[i] + (larg[j] - larg[i]) * u;
    const hw = w / 2;
    const ad = Math.abs(d);
    const s = i + u;
    const supRoad = this.sup[i];
    if (ad <= hw) {
      let y = yc - b * d;
      if (comRuido) {
        const amp = this.superficies[NOMES_SUP[supRoad]].irregularidade_m * (supRoad === SUP_ASFALTO || supRoad === SUP_PEDRA ? 1 : this.fatorIrreg);
        const taper = 1 - smoothstep(hw - 0.3, hw, ad);
        y += amp * taper * (0.65 * ruido2(s / 3.0, d / 1.6, 7) + 0.35 * ruido2(s / 0.9, d / 0.7, 11));
      }
      return y;
    }
    const lado = Math.sign(d);
    const e = ad - hw;
    const yEdge = yc - b * lado * hw;
    if (this.real) return this._foraReal(i, u, s, d, lado, e, yEdge, comRuido);
    if (this.tema === 'grecia') return this._foraGrecia(i, u, s, d, lado, e, yEdge, comRuido);
    const valaL = 1.8, valaP = supRoad === SUP_ASFALTO ? 0.22 : 0.35;
    if (e < valaL) return yEdge - valaP * Math.sin(Math.PI * e / valaL);
    const inclin = 0.12 * ruido1(s / 260 + (lado > 0 ? 40 : 90), 5); // sobe ou desce de leve
    const ee = e - valaL;
    let y = yEdge + clamp(ee * inclin, -1.5, 1.5);
    if (comRuido) y += 0.05 * ruido2(s / 1.5, d / 1.5, 13) * Math.min(1, ee);
    y += 0.6 * ruido2(s / 25, d / 25, 17) * Math.min(1, ee / 8);
    // barranco
    const tal = (lado > 0 ? this.talD[i] : this.talE[i]);
    if (ee > tal) y += this.altTal[i] * smoothstep(tal, tal + 4.5, ee) + 0.15 * (ee - tal);
    return y;
  }

  // Grécia, fora da pista: acostamento de pedra solta; do lado do morro um corte na
  // rocha que sobe rápido (até uns 50°) e depois a encosta; do outro, o barranco que
  // cai forte e segue descendo. Nos trechos neutros (grampos), ondulação leve.
  _foraGrecia(i, u, s, d, lado, e, yEdge, comRuido) {
    const j = Math.min(i + 1, this.n - 1);
    const lerp = (a) => a[i] + (a[j] - a[i]) * u;
    const enc = lerp(this.encosta) * lado;   // > 0: este lado sobe; < 0: desce
    const ac = lerp(this.acost);
    let y = yEdge - 0.04 * Math.min(e, ac);
    if (e <= ac) return y;
    const ee = e - ac;
    if (enc > 0) {
      const h = lerp(this.parede) * enc, W = 1.25 * h + 0.5;
      y += h * smoothstep(0, W, ee) + 0.22 * enc * Math.max(0, ee - W);
    } else if (enc < 0) {
      const q = lerp(this.queda) * -enc, W = 4 + 0.9 * q;
      y -= q * smoothstep(0, W, ee) + 0.18 * -enc * Math.max(0, ee - W);
    }
    const neutro = 1 - Math.abs(enc);
    if (neutro > 0) y += neutro * clamp(ee * 0.12 * ruido1(s / 200 + (lado > 0 ? 40 : 90), 5), -1.5, 1.5);
    if (comRuido) y += 0.06 * ruido2(s / 1.5, d / 1.5, 13) * Math.min(1, ee);
    y += 0.7 * ruido2(s / 25, d / 25, 17) * Math.min(1, ee / 8);
    return y;
  }

  // `roda`: o chão que uma roda sente. O muro não conta: quem bate nele é a lataria; o pneu, que nem sobe
  // por uma parede em pé, só seria jogado para o alto pela cunha
  altura(x, z, dica, roda = false) {
    const L = this._localizar(x, z, dica);
    const y = this.alturaSD(L.i, L.u, L.d, true), e = Math.abs(L.d) - this.larg[L.i] / 2;
    return e > 0 && this.real ? y + this._duro(L, e, x, z, roda) : y;
  }

  // Preenche out = { y, nx, ny, nz, sup, grip }
  // o que fica em cima do chão e para o carro: o granito e as pontes
  _duro(L, e, x, z, roda) {
    return (this.penas ? this.penas.altura(x, z) : 0) + (this.pontes.length ? this._alturaPonte(L.i + L.u, e) : 0) + (this.muro && !roda ? this._alturaMuro(L, e) : 0);
  }

  consulta(x, z, dica, out, roda = false) {
    const L = this._localizar(x, z, dica);
    const i = L.i, u = L.u, d = L.d, L0 = _aqui; L0.i = i; L0.u = u; L0.d = d;       // (`_localizar` devolve sempre o mesmo objeto)
    out.y = this.alturaSD(i, u, d, true);
    if (this.real && Math.abs(d) > this.larg[i] / 2) out.y += this._duro(L, Math.abs(d) - this.larg[i] / 2, x, z, roda);
    const e = 0.05;
    const hx1 = this.altura(x + e, z, dica, roda);
    const hz1 = this.altura(x, z + e, dica, roda);
    const naPedra = !roda && this.muro !== null && this.real && this._alturaMuro(L0, Math.abs(d) - this.larg[i] / 2) > 0;
    const nx = -(hx1 - out.y) / e, nz = -(hz1 - out.y) / e, ny = naPedra ? 0.1 : 1;       // (o muro empurra só de lado)
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    out.nx = nx / l; out.ny = ny / l; out.nz = nz / l;
    const w = this.larg[i] / 2;
    const ad = Math.abs(d);
    if (ad <= w) {
      let nome = NOMES_SUP[this.sup[i]];
      if (this.inverno) nome = this.neveNaPista(i, d) > 0.5 ? 'neve_pisada' : this.inverno.umido[i] + 0.35 * ruido2((i + u) / 23, d / 3, 92) > 0.5 ? nome + '_molhado' : nome;
      out.sup = nome;
      const det = nome === 'cascalho' && this.detritos !== null ? this.detritos : (this.superficies[nome].detritos_borda || 0);
      out.grip = 1 - det * smoothstep(w - 1.0, w, ad);
    } else if (this.nevado) {
      // rente à pista, neve solta; no banco e atrás dele, neve funda, que segura o carro
      out.sup = ad <= w + 0.3 ? 'neve' : 'neve_funda';
      out.grip = ad <= w + 0.3 ? 0.85 : 1;
    } else if (this.inverno) {
      // o acostamento é o mesmo asfalto velho com terra por cima; em cima, neve solta e, atrás dela, a neve da mata
      const b = this.inverno.beira[i], fora = ad - w;
      out.sup = b > 0.5 && fora > 0.35 ? 'neve_funda' : b > 0.3 ? 'neve_pisada' : fora < this.degrau(i, u, Math.sign(d)) ? 'asfalto' : 'grama';
      out.grip = naPedra ? 0.25 : fora < 0.6 ? 0.85 : 1;
    } else if (this.muro && this.passeio(i, u, Math.sign(d), ad - w) > 0) {
      out.sup = 'asfalto'; out.grip = naPedra ? 0.25 : 0.94;       // passeio; o flanco do pneu raspa na pedra sem subir por ela
    } else if (this.tema !== 'misto' && ad <= w + this.acost[i]) {
      out.sup = this.muro ? 'grama' : 'cascalho_solto';   // acostamento de pedra solta
      out.grip = 0.85;
    } else {
      out.sup = 'grama';
      out.grip = 1;
    }
    out.s = i + u; out.d = d;
    return out;
  }

  // Ponto da linha central (ou deslocado d metros para a direita) em s
  pontoCentral(s, d = 0) {
    const i = clamp(Math.floor(s), 0, this.n - 2), u = clamp(s - i, 0, 1);
    const x = this.px[i] + (this.px[i + 1] - this.px[i]) * u;
    const z = this.pz[i] + (this.pz[i + 1] - this.pz[i]) * u;
    const tx = this.tx[i], tz = this.tz[i];
    const xx = x - tz * d, zz = z + tx * d;
    return { x: xx, z: zz, y: this.alturaSD(i, u, d, false), tx, tz, i };
  }

  // Progresso ao longo do estágio (s) e distância lateral para um ponto
  progresso(x, z, dica) {
    const L = this._localizar(x, z, dica);
    return { s: L.s, d: L.d };
  }
}

const bytes = (t) => { const b = atob(t), v = new Uint8Array(b.length); for (let i = 0; i < v.length; i++) v[i] = b.charCodeAt(i); return v; };

// Seções em centímetros, em inteiros de 16 bits (Great Orme, que tem uma a cada 2 m): todas as da direita e depois as da esquerda
function abrirSecoes(S) {
  const v = new Int16Array(bytes(S.b).buffer), no = S.ofs.length, m = new Float32Array(v.length); for (let i = 0; i < v.length; i++) m[i] = v[i] / 100;
  const linha = (k) => m.subarray(k * no, (k + 1) * no);
  return { ...S, dir: Array.from({ length: S.n }, (_, k) => linha(k)), esq: Array.from({ length: S.n }, (_, k) => linha(S.n + k)) };
}

// Muros ao longo da estrada: em cada metro dela a distância do eixo ao meio do muro e a altura dele (0 onde não há), à
// direita (`d`) e à esquerda (`e`) de quem anda neste sentido
function abrirMuros(M, n, inv) {
  const tipos = !!M.td, ph = tipos ? 0.04 : 0.02;
  const lado = (o, h) => {
    const O = bytes(M[o]), H = bytes(M[h]), S = { o: new Float32Array(n), h: new Float32Array(n), g: new Uint8Array(n).fill(tipos ? 0 : 1), c: new Uint8Array(n) };
    // Col de Turini: o que é (1 parapeito, 2 arrimo, 3 defensa de metal, 4 de madeira, 5 túnel, 6 grade de ponte, 7 casa) e quanto a pedra desce por fora
    if (tipos) { const T = M['t' + o], F = bytes(M['f' + o]); S.t = new Uint8Array(n); S.f = new Float32Array(n); for (let i = 0; i < n; i++) { const k = Math.min(Math.round((inv ? n - 1 - i : i) / M.passo), M.n - 1); S.t[i] = +T[k]; S.f[i] = F[k] * 0.1; } }
    for (let i = 0; i < n; i++) {
      const q = Math.min((inv ? n - 1 - i : i) / M.passo, M.n - 1.001), k = Math.floor(q), t = q - k;
      S.o[i] = (O[k] * (1 - t) + O[k + 1] * t) * 0.05; S.h[i] = H[k] && H[k + 1] ? (H[k] * (1 - t) + H[k + 1] * t) * ph : 0; if (S.h[i] < 0.65) S.g[i] = 0;       // ao pé do arrimo baixo não há passeio
    }
    return S;
  };
  const e = lado('e', 'he'), d = lado('d', 'hd');
  const marca = (lista, k, v) => { for (const [a, b, l] of lista || []) (l < 0 ? e : d)[k].fill(v, inv ? n - 1 - b : a, (inv ? n - 1 - a : b) + 1); };
  marca(M.sem_guia, 'g', 0); marca(M.em_casa, 'c', 1);       // no meio do cruzamento não há guia nem passeio; rente a uma casa, quem para o carro é a parede dela
  return inv ? { d: e, e: d, tipos } : { d, e, tipos };
}

// Pontos gravados por ferramentas/cobertura.py: x e z em quartos de metro e um valor (altura
// da árvore ou tamanho da pedra), 5 bytes cada, na ordem da estrada
function desempacotar(P, inv) {
  if (!P) return null;
  const b = atob(P.d), n = P.n, x = new Float32Array(n), z = new Float32Array(n), v = new Float32Array(n);
  const bs = P.s ? atob(P.s) : null, s = bs && new Float32Array(n);      // até que altura cada árvore está na sombra das outras, em m
  for (let k = 0; k < n; k++) {
    const q = 5 * k, j = inv ? n - 1 - k : k;
    x[j] = P.x0 + (b.charCodeAt(q) | (b.charCodeAt(q + 1) << 8)) / 4;
    z[j] = P.z0 + (b.charCodeAt(q + 2) | (b.charCodeAt(q + 3) << 8)) / 4;
    v[j] = b.charCodeAt(q + 4) * P.v;
    if (s) s[j] = bs.charCodeAt(k) / 6;
  }
  return { n, x, z, v, s };
}

const _aqui = { i: 0, u: 0, d: 0 };
Estagio.prototype._loc = { i: 0, u: 0, s: 0, d: 0 };
Estagio.prototype._cobre = [0, 0];
