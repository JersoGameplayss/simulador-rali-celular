// A visão do piloto: as linhas que vão dos olhos dele até a pista adiante, do capô, da cabine e da câmera de trás do carro. Por dentro das
// curvas elas passam por cima da beira, e ali planta nenhuma pode ficar na frente. Quem planta pergunta aqui que altura cabe em cada ponto.
import { clamp } from './fisica/vetor.js';

const FAIXAS = 26, PASSO = 2;                           // m além da borda da pista, de 1 em 1, e m ao longo dela
const OLHOS = [[0, 1.08, 90], [5.6, 2.2, 130]];         // quanto atrás do carro, a que altura da pista e até que distância adiante

export class Visada {
  constructor(est) {
    const { n, px, py, pz, tx, tz, kap, larg } = est, m = (Math.ceil(n / PASSO) + 1) * FAIXAS, K = new Int32Array(80), Y = new Float32Array(80), L = new Uint8Array(80);
    this.est = est; this.baixo = [new Float32Array(m).fill(1e9), new Float32Array(m).fill(1e9)]; this.alto = [new Float32Array(m).fill(-1e9), new Float32Array(m).fill(-1e9)];
    // a altura do barranco, guardada de metro em metro: cada ponto da beira é cruzado por muitas linhas
    const chao = [new Float32Array(m).fill(NaN), new Float32Array(m).fill(NaN)], altura = (l, q, f) => { const k = q * FAIXAS + f, h = chao[l][k]; if (h === h) return h; const j = Math.min(n - 2, q * PASSO); return (chao[l][k] = est.alturaVista(j, 0, (l ? -1 : 1) * (larg[j] / 2 + f))); };
    for (let s = 6; s < n - 12; s += 4) for (const [tras, h, ate] of OLHOS) {
      const ex = px[s] - tx[s] * tras, ez = pz[s] - tz[s] * tras, ey = py[s] + h;
      for (let a = s + 9; a <= s + ate && a < n - 2; a += a < s + 50 ? 5 : 9) {
        // o alvo: a metade da pista que fica do lado de dentro da curva
        const o = clamp(kap[(s + a) >> 1] * 150, -1, 1) * 0.25 * larg[a], vx = px[a] - tz[a] * o - ex, vz = pz[a] + tx[a] * o - ez, vy = py[a] + 0.3 - ey, c = Math.hypot(vx, vz);
        if (vx * tx[s] + vz * tz[s] < 0.54 * c) break;                                             // já fora do quadro
        let q = 0, tapada = false;
        for (let j = s + 3; j < a - 1; j += PASSO) {
          const v = vx * tx[j] + vz * tz[j]; if (v < 0.2 * c) { tapada = true; break; }
          const t = ((px[j] - ex) * tx[j] + (pz[j] - ez) * tz[j]) / v; if (t <= 0 || t >= 1) continue;
          const d = (pz[j] - ez - vz * t) * -tx[j] + (px[j] - ex - vx * t) * tz[j], fora = Math.abs(d) - larg[j] / 2; if (fora < -0.3) continue;
          const y = ey + vy * t, l = d > 0 ? 0 : 1, f = Math.max(0, Math.floor(fora)), k = (j / PASSO) | 0, u = fora - f;
          if (f >= FAIXAS - 1 || (u > 0 && altura(l, k, f) * (1 - u) + altura(l, k, f + 1) * u > y)) { tapada = true; break; }      // o próprio barranco esconde
          K[q] = k * FAIXAS + f; Y[q] = y; L[q++] = l;
        }
        if (!tapada) for (let k = 0; k < q; k++) { const B = this.baixo[L[k]], A = this.alto[L[k]]; if (Y[k] < B[K[k]]) B[K[k]] = Y[k]; if (Y[k] > A[K[k]]) A[K[k]] = Y[k]; }
      }
    }
  }

  /** Que altura pode ter uma planta de `alt` m em (i, d), com o pé em y: a pedida, se ela não tampa a pista, ou a que cabe por baixo das
   *  linhas (até negativa). `meia`: quanto ela abre para o lado, por m de altura; `copa`: a parte de baixo que é só tronco. */
  cabe(i, d, y, alt, meia, copa = 0) {
    const l = d > 0 ? 0 : 1, fora = Math.abs(d) - this.est.larg[i] / 2, B = this.baixo[l], A = this.alto[l], chao = this.est.py[i], q9 = B.length / FAIXAS - 1;
    // por cima da pista só passa copa alta
    if (meia * alt > fora + 0.3 && y + alt > chao + 0.3 && y + alt * copa < chao + 3.4) alt = Math.max(0, fora + 0.3) / meia;
    for (let vez = 0; vez < 3; vez++) {
      const w = meia * alt; let lo = 1e9, hi = -1e9;
      for (let q = Math.max(0, Math.floor((i - w - 1) / PASSO)), q1 = Math.min(q9, Math.floor((i + w + 1) / PASSO)); q <= q1; q++) for (let f = Math.max(0, Math.floor(fora - w)), f1 = Math.min(FAIXAS - 1, Math.floor(fora + w)); f <= f1; f++) {
        const k = q * FAIXAS + f; if (B[k] < lo) lo = B[k]; if (A[k] > hi) hi = A[k];
      }
      if (y + alt <= lo + 0.03 || y + alt * copa >= hi + 0.1) return alt;
      if (lo <= y) return lo - y;
      alt = Math.min(alt, lo - y);
    }
    return alt;
  }
}
