// Modelo de pneu: escorregamento com atraso (relaxação), curva em S do tipo
// Pacejka com corte após a saturação, sensibilidade à carga, pico que muda com a
// carga, combinação entre frear/acelerar e virar, arado nas superfícies soltas
// (de lado e na freada/arrancada) e temperatura do núcleo. É a estrutura do pneu
// do ACR descrita nas notas das atualizações 0.4 a 0.6; os números saem da
// telemetria do jogo (ferramentas/telemetria). Ver aba "Física detalhada" do plano.

import { clamp, smoothstep } from './vetor.js';

const GRAUS = Math.PI / 180;

// Pré-calcula as constantes da curva para um pneu numa superfície.
// queda = força em escorregamento alto / força de pico  ->  define C
// pico em rho = 1 (escorregamento normalizado)         ->  define B
export function prepararCurva(p) {
  const C = 2 - (2 / Math.PI) * Math.asin(clamp(p.queda, 0.05, 0.999));
  const B = Math.tan(Math.PI / (2 * C));
  // queda própria na freada/arrancada (opcional; sem ela, a mesma de lado)
  const Cx = p.queda_long === undefined ? C : 2 - (2 / Math.PI) * Math.asin(clamp(p.queda_long, 0.05, 0.999));
  return {
    mu: p.mu,
    tanPico: Math.tan(p.pico_graus * GRAUS),
    picoLong: p.pico_long,
    C, B,
    CB: C * B,
    Cx,
    // valores próprios deste pneu nesta superfície (opcionais; sem eles, os da superfície)
    fLong: p.fator_longitudinal, arado: p.arado, aradoLong: p.arado_long, rolamento: p.rolamento,
  };
}

// Prepara o modelo térmico (opcional). Sem ele o pneu fica sempre na temperatura ideal.
function prepararTermico(t) {
  if (!t) return null;
  return {
    ideal: t.temperatura_ideal_c,
    janela: t.janela_c,
    perda: t.perda_na_janela,
    perdaMax: t.perda_max,
    inicial: t.temperatura_inicial_c ?? t.temperatura_ideal_c,
    ambiente: t.temperatura_ambiente_c ?? 20,
    // °C/s por kW de trabalho de escorregamento no contato
    aEsc: t.aquecimento_escorregamento ?? 0,
    // °C/s por kN de carga x m/s de rolagem (deformação do pneu girando)
    aRol: t.aquecimento_rolagem ?? 0,
    // perda de calor para o ar: (r0 + r1 * velocidade) * (T - ambiente), em 1/s
    r0: t.resfriamento ?? 0,
    r1: t.resfriamento_por_m_s ?? 0,
  };
}

// Prepara todas as superfícies de um pneu.
export function prepararPneu(def) {
  const sup = {};
  for (const [nome, p] of Object.entries(def.superficies)) sup[nome] = prepararCurva(p);
  return {
    nome: def.nome,
    Fz0: def.carga_nominal_n,
    kCarga: def.sensibilidade_carga,
    fLong: def.fator_longitudinal ?? 1,
    // direção da força: em escorregamento pequeno, a da deformação do pneu; escorregando,
    // contra o deslizamento de verdade. Metade do caminho neste escorregamento normalizado
    // (0 = sempre a da deformação).
    dDir2: (def.direcao_deslizamento ?? 0) ** 2,
    sigmaX: def.relaxacao_longitudinal_m,
    sigmaY: def.relaxacao_lateral_m,
    // pico na carga Fz = pico * (Fz / Fz0) ^ expoente
    ePicoY: def.pico_expoente_carga ?? 0,
    ePicoX: def.pico_long_expoente_carga ?? 0,
    termico: prepararTermico(def.termico),
    sup,
  };
}

export function novoEstadoPneu(pneu) {
  const T = pneu && pneu.termico ? pneu.termico.inicial : 0;
  return { sx: 0, sy: 0, Fx: 0, Fy: 0, Frr: 0, rho: 0, T, fT: 1 };
}

// Volta o pneu ao estado de largada (deformação zerada, temperatura inicial).
export function reiniciarPneu(pneu, e) {
  e.sx = 0; e.sy = 0; e.Fx = 0; e.Fy = 0; e.Frr = 0; e.rho = 0;
  e.T = pneu.termico ? pneu.termico.inicial : 0;
  e.fT = 1;
}

// Fator de aderência pela temperatura do núcleo: 1 na ideal, perde "perda" na
// borda da janela (ideal +- janela), nunca mais que "perdaMax".
export function fatorTermico(tm, T) {
  const d = (T - tm.ideal) / tm.janela;
  return Math.max(1 - tm.perdaMax, 1 - tm.perda * d * d);
}

const LIM_DEF = 3; // limite do estado de deformação (|tan| ~ 72 graus)
const V_BAIXA = 2.5; // m/s: abaixo disso entra o amortecimento de baixa velocidade
const C_BAIXA_X = 1500; // N.s/m por carga nominal
const C_BAIXA_Y = 3000;

/**
 * Atualiza o estado do pneu e calcula as forças no plano do chão.
 * @param pneu    pneu preparado (prepararPneu)
 * @param curva   curva da superfície atual (pneu.sup[nome])
 * @param supInfo dados da superfície (rolamento, arado, arado_long)
 * @param grip    multiplicador de aderência (detritos)
 * @param Fz      carga normal (N), >= 0
 * @param vx      velocidade do ponto de contato na direção da roda (m/s)
 * @param vy      velocidade lateral do ponto de contato (m/s, + para a direita)
 * @param wR      velocidade periférica da roda (omega * raio, m/s)
 * @param e       estado do pneu (sx, sy, T), atualizado aqui
 * @param dt      passo (s)
 * Resultado em e.Fx (para a frente) e e.Fy (para a direita), e em e.Frr a resistência
 * ao rolamento como força equivalente no raio (o momento na roda é -Frr * raio).
 */
export function forcasPneu(pneu, curva, supInfo, grip, Fz, vx, vy, wR, e, dt) {
  const vxa = Math.abs(vx);
  const tm = pneu.termico;

  if (Fz <= 0) {
    // No ar: a deformação some rapidamente e não há força; o pneu só esfria
    e.sx *= 0.9; e.sy *= 0.9;
    e.Fx = 0; e.Fy = 0; e.Frr = 0; e.rho = 0;
    if (tm) {
      e.T -= dt * (tm.r0 + tm.r1 * vxa) * (e.T - tm.ambiente);
      e.fT = fatorTermico(tm, e.T);
    }
    return e;
  }

  // 1) Escorregamento com atraso. Semi-implícito no termo de decaimento
  //    para ficar estável em qualquer velocidade.
  //    sigma * dsx/dt = (wR - vx) - |vx| sx      (em equilíbrio: sx = (wR - vx)/|vx|)
  //    sigma * dsy/dt = vy - |vx| sy             (em equilíbrio: sy = vy/|vx| = tan(deriva))
  const ax = dt / pneu.sigmaX, ay = dt / pneu.sigmaY;
  e.sx = clamp((e.sx + ax * (wR - vx)) / (1 + ax * vxa), -LIM_DEF, LIM_DEF);
  e.sy = clamp((e.sy + ay * vy) / (1 + ay * vxa), -LIM_DEF, LIM_DEF);

  // 2) Escorregamento normalizado pelo pico (que muda com a carga) e combinado como vetor
  const zc = clamp(Fz / pneu.Fz0, 0.2, 3);
  const pX = pneu.ePicoX ? curva.picoLong * Math.pow(zc, pneu.ePicoX) : curva.picoLong;
  const pY = pneu.ePicoY ? curva.tanPico * Math.pow(zc, pneu.ePicoY) : curva.tanPico;
  const nx = e.sx / pX;
  const ny = e.sy / pY;
  const rho = Math.sqrt(nx * nx + ny * ny);

  // 3) Curva em S normalizada (pico em rho = 1), com o limite em rho -> 0
  //    e a direção (ux, uy) da força
  let C = curva.C, B = curva.B, ux = 0, uy = 0;
  if (rho > 1e-6) {
    ux = nx / rho; uy = ny / rho;
    if (curva.Cx !== C) {
      const px = ux * ux;
      C = curva.Cx * px + C * (1 - px); B = Math.tan(Math.PI / (2 * C));
    }
    if (pneu.dDir2 > 0) {
      const w = rho * rho / (rho * rho + pneu.dDir2);
      const sl = Math.sqrt(e.sx * e.sx + e.sy * e.sy) || 1;
      ux += w * (e.sx / sl - ux); uy += w * (e.sy / sl - uy);
      const ul = Math.sqrt(ux * ux + uy * uy) || 1;
      ux /= ul; uy /= ul;
    }
  }
  const g = Math.sin(C * Math.atan(B * rho));

  // 4) Sensibilidade à carga e temperatura do núcleo
  const fc = clamp(1 - pneu.kCarga * (Fz - pneu.Fz0) / pneu.Fz0, 0.55, 1.3);
  const fT = tm ? fatorTermico(tm, e.T) : 1;
  const muF = curva.mu * grip * fc * fT * Fz;

  let Fx = muF * (curva.fLong ?? pneu.fLong) * g * ux;
  let Fy = -muF * g * uy;

  // 5) Arado (superfícies soltas): o pneu empurra o material solto que se acumula
  //    à frente do escorregamento. Entra entre 1x e 2x o pico, na direção do
  //    escorregamento: de lado (arado) e na freada/arrancada (arado_long).
  const aY = curva.arado ?? (supInfo.arado || 0);
  const aX = curva.aradoLong ?? supInfo.arado_long ?? aY;
  if ((aY > 0 || aX > 0) && rho > 1) {
    const ex = Fz * smoothstep(1, 2, rho);
    Fx += aX * ex * ux;
    Fy -= aY * ex * uy;
  }

  // 6) Resistência ao rolamento: a pressão no contato se desloca para a frente e faz
  //    um momento contra o giro da roda (Frr * raio), que some suavemente perto de
  //    parar. Não entra em Fx: em rolagem livre é o escorregamento que equilibra a
  //    roda, e o chão empurra o carro para trás com rolamento * Fz.
  e.Frr = Math.sign(wR) * (curva.rolamento ?? supInfo.rolamento) * Fz * Math.min(1, Math.abs(wR) / 0.5);

  // 7) Amortecimento de baixa velocidade (evita tremor ao parar e ao arrancar)
  const w = 1 - vxa / V_BAIXA;
  if (w > 0) {
    const kz = Fz / pneu.Fz0;
    Fx += C_BAIXA_X * kz * w * (wR - vx);
    Fy -= C_BAIXA_Y * kz * w * vy;
  }

  // 8) Nunca passa da aderência disponível
  const lim = curva.mu * grip * fc * fT * Fz * 1.12;
  const F = Math.sqrt(Fx * Fx + Fy * Fy);
  if (F > lim) { const s = lim / F; Fx *= s; Fy *= s; }

  // 9) Temperatura do núcleo: esquenta com o trabalho de escorregamento no contato e
  //    com a deformação rolando, esfria para o ar (mais rápido quanto mais rápido anda)
  if (tm) {
    const pEsc = Math.abs(Fx * (wR - vx)) + Math.abs(Fy * vy); // W
    e.T += dt * (tm.aEsc * pEsc * 1e-3 + tm.aRol * Fz * 1e-3 * Math.abs(wR)
      - (tm.r0 + tm.r1 * vxa) * (e.T - tm.ambiente));
  }

  e.Fx = Fx; e.Fy = Fy; e.rho = rho; e.fT = fT;
  return e;
}
