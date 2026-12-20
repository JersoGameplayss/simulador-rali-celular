// Modelo de pneu: escorregamento com atraso (relaxação), curva em S do tipo
// Pacejka com corte após a saturação, sensibilidade à carga e combinação
// entre frear/acelerar e virar. Ver aba "Física detalhada" do plano.

import { clamp, smoothstep } from './vetor.js';

const GRAUS = Math.PI / 180;

// Pré-calcula as constantes da curva para um pneu numa superfície.
// queda = força em escorregamento alto / força de pico  ->  define C
// pico em rho = 1 (escorregamento normalizado)         ->  define B
export function prepararCurva(p) {
  const C = 2 - (2 / Math.PI) * Math.asin(clamp(p.queda, 0.05, 0.999));
  const B = Math.tan(Math.PI / (2 * C));
  return {
    mu: p.mu,
    tanPico: Math.tan(p.pico_graus * GRAUS),
    picoLong: p.pico_long,
    C, B,
    CB: C * B,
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
    sigmaX: def.relaxacao_longitudinal_m,
    sigmaY: def.relaxacao_lateral_m,
    sup,
  };
}

export function novoEstadoPneu() {
  return { sx: 0, sy: 0, Fx: 0, Fy: 0, Frr: 0, rho: 0 };
}

const LIM_DEF = 3; // limite do estado de deformação (|tan| ~ 72 graus)
const V_BAIXA = 2.5; // m/s: abaixo disso entra o amortecimento de baixa velocidade
const C_BAIXA_X = 1500; // N.s/m por carga nominal
const C_BAIXA_Y = 3000;

/**
 * Atualiza o estado do pneu e calcula as forças no plano do chão.
 * @param pneu    pneu preparado (prepararPneu)
 * @param curva   curva da superfície atual (pneu.sup[nome])
 * @param supInfo dados da superfície (rolamento, arado)
 * @param grip    multiplicador de aderência (detritos)
 * @param Fz      carga normal (N), >= 0
 * @param vx      velocidade do ponto de contato na direção da roda (m/s)
 * @param vy      velocidade lateral do ponto de contato (m/s, + para a direita)
 * @param wR      velocidade periférica da roda (omega * raio, m/s)
 * @param e       estado do pneu (sx, sy), atualizado aqui
 * @param dt      passo (s)
 * Resultado em e.Fx (para a frente) e e.Fy (para a direita), e em e.Frr a resistência
 * ao rolamento como força equivalente no raio (o momento na roda é -Frr * raio).
 */
export function forcasPneu(pneu, curva, supInfo, grip, Fz, vx, vy, wR, e, dt) {
  const vxa = Math.abs(vx);

  if (Fz <= 0) {
    // No ar: a deformação some rapidamente e não há força
    e.sx *= 0.9; e.sy *= 0.9;
    e.Fx = 0; e.Fy = 0; e.Frr = 0; e.rho = 0;
    return e;
  }

  // 1) Escorregamento com atraso. Semi-implícito no termo de decaimento
  //    para ficar estável em qualquer velocidade.
  //    sigma * dsx/dt = (wR - vx) - |vx| sx      (em equilíbrio: sx = (wR - vx)/|vx|)
  //    sigma * dsy/dt = vy - |vx| sy             (em equilíbrio: sy = vy/|vx| = tan(deriva))
  const ax = dt / pneu.sigmaX, ay = dt / pneu.sigmaY;
  e.sx = clamp((e.sx + ax * (wR - vx)) / (1 + ax * vxa), -LIM_DEF, LIM_DEF);
  e.sy = clamp((e.sy + ay * vy) / (1 + ay * vxa), -LIM_DEF, LIM_DEF);

  // 2) Escorregamento normalizado pelo pico e combinado como vetor
  const nx = e.sx / curva.picoLong;
  const ny = e.sy / curva.tanPico;
  const rho = Math.sqrt(nx * nx + ny * ny);

  // 3) Curva em S normalizada (pico em rho = 1), com o limite em rho -> 0
  const g = rho > 1e-6 ? Math.sin(curva.C * Math.atan(curva.B * rho)) / rho : curva.CB;

  // 4) Sensibilidade à carga
  const fc = clamp(1 - pneu.kCarga * (Fz - pneu.Fz0) / pneu.Fz0, 0.55, 1.3);
  const muF = curva.mu * grip * fc * Fz;

  let Fx = muF * pneu.fLong * g * nx;
  let Fy = -muF * g * ny;

  // 5) Arado (superfícies soltas): força lateral extra entre 1x e 2x o ângulo de pico
  if (supInfo.arado > 0) {
    const ex = smoothstep(1, 2, Math.abs(ny));
    Fy -= Math.sign(e.sy) * supInfo.arado * Fz * ex;
  }

  // 6) Resistência ao rolamento: a pressão no contato se desloca para a frente e faz
  //    um momento contra o giro da roda (Frr * raio), que some suavemente perto de
  //    parar. Não entra em Fx: em rolagem livre é o escorregamento que equilibra a
  //    roda, e o chão empurra o carro para trás com rolamento * Fz.
  e.Frr = Math.sign(wR) * supInfo.rolamento * Fz * Math.min(1, Math.abs(wR) / 0.5);

  // 7) Amortecimento de baixa velocidade (evita tremor ao parar e ao arrancar)
  const w = 1 - vxa / V_BAIXA;
  if (w > 0) {
    const kz = Fz / pneu.Fz0;
    Fx += C_BAIXA_X * kz * w * (wR - vx);
    Fy -= C_BAIXA_Y * kz * w * vy;
  }

  // 8) Nunca passa da aderência disponível
  const lim = curva.mu * grip * fc * Fz * 1.12;
  const F = Math.sqrt(Fx * Fx + Fy * Fy);
  if (F > lim) { const s = lim / F; Fx *= s; Fy *= s; }

  e.Fx = Fx; e.Fy = Fy; e.rho = rho;
  return e;
}
