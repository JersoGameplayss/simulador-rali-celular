// Estágio: estrada gerada por semente (traçado com transições suaves, perfil
// com lombadas, cristas e um salto, inclinação lateral, valetas) e consulta de
// altura, normal e superfície para a física. A mesma geometria alimenta a imagem.

import { clamp, smoothstep } from './fisica/vetor.js';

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

const SUP_ASFALTO = 0, SUP_CASCALHO = 1;
export const NOMES_SUP = ['asfalto', 'cascalho'];

export class Estagio {
  /**
   * @param semente    número inteiro; a mesma semente gera o mesmo estágio
   * @param superficies dados de superficies.json
   * @param opcoes     { comprimento (m), parteAsfalto (0..1) }
   */
  constructor(semente, superficies, opcoes = {}) {
    this.superficies = superficies;
    this.comprimentoAlvo = opcoes.comprimento ?? 4000;
    this.parteAsfalto = opcoes.parteAsfalto ?? 0.42;
    // Se a estrada passar perto dela mesma, tenta de novo com uma variação da
    // semente; cada semente pedida continua gerando sempre o mesmo estágio.
    for (let tent = 0; tent < 60; tent++) {
      if (this._gerar(((semente >>> 0) * 7919 + tent * 104729) >>> 0)) break;
    }
    this.semente = semente;
    this.inicio = 40;
    this.fim = this.n - 70;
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
    while (kap.length < L - 120) {
      const p = r();
      if (p > 0.4) addConst(0, Math.round(12 + Math.pow(r(), 1.8) * 170));
      // escolhe a curva
      const t = r();
      let R, ang;
      if (t < 0.08) { R = 14 + r() * 8; ang = (140 + r() * 35) * Math.PI / 180; }
      else if (t < 0.32) { R = 22 + r() * 20; ang = (50 + r() * 55) * Math.PI / 180; }
      else if (t < 0.68) { R = 42 + r() * 50; ang = (30 + r() * 55) * Math.PI / 180; }
      else { R = 92 + r() * 120; ang = (15 + r() * 35) * Math.PI / 180; }
      let lado = r() < 0.5 ? -1 : 1;
      // mantém o rumo geral para a estrada não voltar sobre si mesma
      if (Math.abs(rumo) > Math.PI * 0.45) lado = -Math.sign(rumo);
      const k = lado / R;
      const trans = Math.round(clamp(R * 0.4, 10, 35));
      const arco = Math.max(4, Math.round(R * ang - trans));
      const i0 = kap.length;
      addRampa(0, k, trans);
      addConst(k, arco);
      addRampa(k, 0, trans);
      rumo += k * (arco + trans);
      if (r() < 0.12) contraCamber.push([i0, kap.length]);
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
      py[i] = 14 * ruido1(i / 700, sr) + 5 * ruido1(i / 230, sr + 1) + 1.3 * ruido1(i / 70, sr + 2);
    }
    let maxRampa = 0;
    for (let i = 1; i < n; i++) maxRampa = Math.max(maxRampa, Math.abs(py[i] - py[i - 1]));
    if (maxRampa > 0.08) { const f = 0.08 / maxRampa; for (let i = 0; i < n; i++) py[i] *= f; }
    const sT = Math.round(n * this.parteAsfalto);
    // cristas
    const nCristas = 4;
    const cristas = [];
    for (let c = 0; c < nCristas; c++) {
      const s0 = 200 + r() * (n - 400), h = 0.8 + r() * 1.0, w = 16 + r() * 12;
      cristas.push(Math.round(s0));
      for (let i = Math.max(0, Math.floor(s0 - 3 * w)); i < Math.min(n, s0 + 3 * w); i++) {
        py[i] += h * Math.exp(-(((i - s0) / w) ** 2));
      }
    }
    // salto no cascalho, numa reta
    let sSalto = -1;
    for (let tent = 0; tent < 200 && sSalto < 0; tent++) {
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
      larg[i] = 6.2 + (5.4 - 6.2) * smoothstep(sT - 20, sT + 20, i);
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

    // Segmentos pré-calculados para a busca rápida
    const segX = new Float64Array(n), segZ = new Float64Array(n), segInvL2 = new Float64Array(n), segInvL = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) {
      segX[i] = px[i + 1] - px[i]; segZ[i] = pz[i + 1] - pz[i];
      const l2 = segX[i] * segX[i] + segZ[i] * segZ[i];
      segInvL2[i] = 1 / l2; segInvL[i] = 1 / Math.sqrt(l2);
    }
    Object.assign(this, {
      n, kap: Float64Array.from(kap), px, pz, tx, tz, py, banco, larg, sup, sT,
      talE, talD, altTal, segX, segZ, segInvL2, segInvL,
    });
    return true;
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
    let u = 0;
    for (let it = 0; it < 80; it++) {
      u = ((x - px[i]) * segX[i] + (z - pz[i]) * segZ[i]) * this.segInvL2[i];
      if (u < 0 && i > 0) { i--; continue; }
      if (u > 1 && i < n - 2) { i++; continue; }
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
        const amp = supRoad === SUP_ASFALTO ? this.superficies.asfalto.irregularidade_m : this.superficies.cascalho.irregularidade_m;
        const taper = 1 - smoothstep(hw - 0.3, hw, ad);
        y += amp * taper * (0.65 * ruido2(s / 3.0, d / 1.6, 7) + 0.35 * ruido2(s / 0.9, d / 0.7, 11));
      }
      return y;
    }
    const lado = Math.sign(d);
    const e = ad - hw;
    const yEdge = yc - b * lado * hw;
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

  altura(x, z, dica) {
    const L = this._localizar(x, z, dica);
    return this.alturaSD(L.i, L.u, L.d, true);
  }

  // Preenche out = { y, nx, ny, nz, sup, grip }
  consulta(x, z, dica, out) {
    const L = this._localizar(x, z, dica);
    const i = L.i, u = L.u, d = L.d;
    out.y = this.alturaSD(i, u, d, true);
    const e = 0.05;
    const hx1 = this.altura(x + e, z, dica);
    const hz1 = this.altura(x, z + e, dica);
    const nx = -(hx1 - out.y) / e, nz = -(hz1 - out.y) / e, ny = 1;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    out.nx = nx / l; out.ny = ny / l; out.nz = nz / l;
    const w = this.larg[i] / 2;
    const ad = Math.abs(d);
    if (ad <= w) {
      const nome = NOMES_SUP[this.sup[i]];
      out.sup = nome;
      const det = this.superficies[nome].detritos_borda || 0;
      out.grip = 1 - det * smoothstep(w - 1.0, w, ad);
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

Estagio.prototype._loc = { i: 0, u: 0, s: 0, d: 0 };
