// Carro: chassi (corpo rígido), suspensão com massa não suspensa, contato da
// roda como disco, pneus, motor com turbo, embreagem automática, câmbio,
// diferenciais autoblocantes e freios resolvidos juntos.
// Ordem de cálculo a cada passo: ver aba "Física detalhada" do plano.

import {
  v3, q4, set, copy, add, sub, scale, addScaled, dot, cross, normalize,
  rotate, rotateInv, integrateQ, fromYaw, clamp, smoothstep, tabela,
} from './vetor.js';
import { prepararPneu, novoEstadoPneu, reiniciarPneu, forcasPneu } from './pneu.js';

const G = 9.81;
const RPM = 60 / (2 * Math.PI);
const AMOSTRAS_RODA = [-0.6, -0.3, 0, 0.3, 0.6];
const NOMES_RODA = ['fl', 'fr', 'rl', 'rr'];

// Monta os parâmetros a partir dos arquivos de dados do carro.
export function montarParametros(arq, pneus, superficies, nomePneu) {
  const c = arq.carro, rd = arq.rodas, mt = arq.motor, mc = arq.marchas;
  const m = c.massa_kg;
  const mu = rd.massa_nao_suspensa_kg;
  const ms = m - 4 * mu;
  const R = rd.raio_m;
  // A origem do corpo é o CG da massa suspensa. As massas não suspensas ficam
  // nos eixos, então o CG suspenso fica um pouco mais à frente e mais alto
  // que o CG total, para que a distribuição total de peso seja a da ficha.
  const L = c.entre_eixos_m;
  const frenteSusp = (m * c.distribuicao_frente - 2 * mu) / ms;
  const lf = L * (1 - frenteSusp);
  const lr = L * frenteSusp;
  const hcgTotal = c.cg_altura_m;
  const hcg = (m * hcgTotal - 4 * mu * R) / ms;
  const suspensoes = [arq.suspensao_dianteira, arq.suspensao_traseira].map((s, eixo) => {
    // Perna McPherson medida (opcional): a mola e o amortecedor trabalham no curso do
    // amortecedor, e a roda anda a + b*curso metros por metro dele. Com b < 0 a suspensão
    // vai ficando mais firme na roda conforme afunda. Sem isso, a razão é constante.
    const g = s.perna;
    const perna = g ? {
      k: s.mola_n_m, a: g.roda_por_amortecedor, b: g.roda_por_amortecedor_por_m,
      w2: (g.roda_por_amortecedor + g.roda_por_amortecedor_por_m * g.curso_pendurada_m) ** 2,
    } : null;
    let MR = s.razao_alavanca, kw = s.mola_n_m * MR * MR;
    const cantoSusp = (m * (eixo === 0 ? c.distribuicao_frente : 1 - c.distribuicao_frente) - 2 * mu) / 2;
    const cantoTotal = cantoSusp + mu;
    const pre = s.pre_carga_n || 0; // força da mola (na roda) com a suspensão toda estendida
    let xs = (cantoSusp * G - pre) / kw; // compressão estática
    if (perna) {
      const W = cantoSusp * G, l = W * perna.a / (perna.k - W * perna.b); // k*l/(a + b*l) = W
      const w = perna.a + perna.b * l;
      xs = (w * w - perna.w2) / (2 * perna.b);
      MR = 1 / w; kw = perna.k * perna.a / w ** 3; // equivalentes na roda com o carro parado (só para consulta)
    }
    const deflPneu = cantoTotal * G / rd.rigidez_vertical_n_m;
    const yEstatico = (R - deflPneu) - hcg; // centro da roda em relação ao CG suspenso, parado
    return {
      kw, pre, perna, MR, curso: s.curso_m, xs,
      yDroop: yEstatico - xs,
      xBatente: s.curso_m - s.batente_inicio_antes_do_fim_m,
      kBatente: s.batente_rigidez_n_m2,
      amort: s.amortecedor,
      kBarra: s.barra_n_m,
      yRC: s.centro_rolagem_m - hcg,
      hRC: s.centro_rolagem_m, // altura do centro de rolagem acima do chão, na altura parada
      dRC: s.centro_rolagem_por_curso || 0, // quanto ela muda por metro de curso (McPherson: desce ao afundar)
      anti: s.anti_longitudinal || 0, // N de carga por N de força longitudinal do pneu, pelos braços
      dAnti: s.anti_longitudinal_por_m || 0, // e quanto muda por metro de curso
    };
  });
  const dif = c.diferenciais;
  return {
    nome: c.nome,
    m, ms, mu, hcg, hcgTotal, lf, lr, R,
    I: { x: c.inercia_kgm2.rolagem, y: c.inercia_kgm2.guinada, z: c.inercia_kgm2.arfagem },
    dims: c.dimensoes_m,
    bitolas: [c.bitola_dianteira_m, c.bitola_traseira_m],
    aero: c.aero,
    suspensoes,
    rodas: {
      R, I: rd.inercia_kgm2, kt: rd.rigidez_vertical_n_m, ct: rd.amortecimento_vertical_ns_m,
      giro: rd.efeito_giroscopico ?? 1, // 0: as rodas girando não puxam a carroceria na curva (como no ACR)
    },
    pneu: prepararPneu(pneus[nomePneu || rd.pneu_padrao]),
    superficies,
    direcaoMax: c.direcao.angulo_max_graus * Math.PI / 180,
    relacaoVolante: c.direcao.relacao_volante || 6.5,
    freios: {
      total: c.freios.torque_max_total_nm,
      frente: c.freios.distribuicao_frente,
      mao: c.freios.freio_de_mao_por_roda_nm,
    },
    freioDeMaoAbreCentral: !!c.freio_de_mao_abre_central,
    dif: {
      kf: dif.central.divisao_frente,
      // o eixo da frente ligado mais curto que o de trás: o bloqueio busca wr = razao * wf
      razao: dif.central.razao_frente_tras || 1,
      central: dif.central, dianteiro: dif.dianteiro, traseiro: dif.traseiro,
    },
    motor: {
      curva: mt.curva_torque_nm, s: mt.parte_turbo, I: mt.inercia_kgm2,
      lenta: mt.marcha_lenta_rpm, limitador: mt.limitador_rpm,
      atritoBase: mt.atrito_base_nm, atritoRpm: mt.atrito_por_rpm_nm,
      turbo: mt.turbo, embreagem: mt.embreagem_torque_max_nm,
      dEmb: mt.embreagem_deslocamento_rpm || 0, // marcha lenta alta: a embreagem solta e pega mais acima
      cilindros: mt.cilindros || 4, torqueMax: Math.max(...mt.curva_torque_nm.map((p) => p[1])),
    },
    marchas: { relacoes: mc.relacoes, re: mc.re, final: mc.final, troca: mc.tempo_troca_s, reducao: mc.tempo_reducao_s ?? mc.tempo_troca_s },
  };
}

function amortecedor(a, v) {
  // v > 0: compressão; v < 0: retorno
  const lento = v >= 0 ? a.compressao_lenta : a.retorno_lento;
  const rapido = v >= 0 ? a.compressao_rapida : a.retorno_rapido;
  const k = a.joelho_m_s;
  const av = Math.abs(v);
  if (av <= k) return lento * v;
  return Math.sign(v) * (lento * k + rapido * (av - k));
}

// Pequeno resolvedor iterativo de travas com torque máximo (sobre 5 rotações:
// motor e as 4 rodas). Cada trava tenta igualar J·u = 0 com impulso limitado.
class Trava {
  constructor() {
    this.J = new Float64Array(5);
    this.MJ = new Float64Array(5);
    this.meff = 0; this.lim = 0; this.lam = 0; this.ativa = false;
  }
}

export class Carro {
  constructor(params) {
    this.p = params;
    this.pos = v3(); this.vel = v3(); this.q = q4(); this.w = v3();
    this.accW = v3(); this.alfaB = v3();
    this.ex = v3(); this.ey = v3(); this.ez = v3(); this.wW = v3();
    const P = params;
    this.rodas = [0, 1, 2, 3].map((i) => {
      const eixo = i < 2 ? 0 : 1;
      const lado = i % 2 === 0 ? -1 : 1; // esquerda -1 (z negativo), direita +1
      const s = P.suspensoes[eixo];
      return {
        i, eixo, lado, nome: NOMES_RODA[i],
        px: eixo === 0 ? P.lf : -P.lr,
        pz: lado * P.bitolas[eixo] / 2,
        s,
        x: s.xs, xv: 0, xacc: 0,
        omega: 0, ang: 0, steer: 0,
        pen: 0, penPrev: 0, Fz: 0, contato: false,
        sup: 'asfalto', grip: 1,
        e: novoEstadoPneu(P.pneu),
        vx: 0, vy: 0,
        FgX: 0, FgY: 0, FgZ: 0, FnX: 0, FnZ: 0, Fsusp: 0, Va: 0, Ttyre: 0, V: 0, hRC: s.hRC, Mrr: v3(),
        dica: { i: 0 },
        W: v3(), fW: v3(),
      };
    });
    this.motor = { omega: P.motor.lenta / RPM, boost: 0, corte: false, torque: 0 };
    this.caixa = { marcha: 1, troca: 0, emb: 0, subindo: false, travada: false, desde: -1e9, subiu: false };
    this.travas = Array.from({ length: 8 }, () => new Trava());
    this.u = new Float64Array(5);
    this.invM = new Float64Array([1 / P.motor.I, 1 / P.rodas.I, 1 / P.rodas.I, 1 / P.rodas.I, 1 / P.rodas.I]);
    this.dir = 0;
    this.entrada = { acelerador: 0, freio: 0, freioMao: 0, direcao: 0 };
    this.segurarEmbreagem = false;
    this.blipNaReducao = false;   // punta-taco nas reduções (o câmbio automático liga)
    this.tempo = 0;
    // pontos de contato da carroceria (corpo, relativos ao CG)
    const h = P.hcg;
    this.pontosCarroceria = [
      [2.02, 0.25 - h, -0.78], [2.02, 0.25 - h, 0.78],
      [-2.22, 0.28 - h, -0.78], [-2.22, 0.28 - h, 0.78],
      [0.4, 0.18 - h, 0], [-0.8, 0.18 - h, 0],
      [0.0, P.dims.altura - h, -0.62], [0.0, P.dims.altura - h, 0.62],
      [-1.1, P.dims.altura - h, -0.62], [-1.1, P.dims.altura - h, 0.62],
      [0.9, 0.82 - h, -0.84], [0.9, 0.82 - h, 0.84],
      [-1.6, 0.82 - h, -0.84], [-1.6, 0.82 - h, 0.84],
    ].map(([x, y, z]) => ({ b: v3(x, y, z), dica: { i: 0 } }));
    this._t = { a: v3(), b: v3(), c: v3(), d: v3(), f: v3(), n: v3(), tf: v3(), tr: v3(), F: v3(), T: v3(), FB: v3(), r: v3() };
    this._q = { y: 0, nx: 0, ny: 1, nz: 0, sup: 'asfalto', grip: 1 };
    this.colisao = 0;
  }

  get velocidade() { return Math.hypot(this.vel.x, this.vel.y, this.vel.z); }
  get velFrente() { return dot(this.vel, this.ex); }
  get rpm() { return this.motor.omega * RPM; }

  // Põe o carro parado sobre a estrada, no ponto s (m), alinhado com ela.
  colocar(estrada, s, d = 0) {
    const ponto = estrada.pontoCentral(s, d);
    fromYaw(this.q, -Math.atan2(ponto.tz, ponto.tx));
    // altura do CG estático acima do chão
    set(this.pos, ponto.x, ponto.y + this.p.hcg + 0.02, ponto.z);
    set(this.vel, 0, 0, 0); set(this.w, 0, 0, 0);
    set(this.accW, 0, 0, 0); set(this.alfaB, 0, 0, 0);
    for (const r of this.rodas) {
      r.x = r.s.xs; r.xv = 0; r.omega = 0; r.penPrev = 0;
      reiniciarPneu(this.p.pneu, r.e); r.dica.i = ponto.i;
    }
    for (const pc of this.pontosCarroceria) pc.dica.i = ponto.i;
    this.motor.omega = this.p.motor.lenta / RPM; this.motor.boost = 0;
    this.caixa.marcha = 1; this.caixa.troca = 0; this.caixa.emb = 0; this.caixa.travada = false; this.caixa.desde = -1e9;
    for (const t of this.travas) t.lam = 0;
  }

  subirMarcha() {
    const c = this.caixa;
    if (c.marcha < this.p.marchas.relacoes.length) {
      c.marcha++; c.troca = this.p.marchas.troca; c.subindo = true; c.travada = false; c.desde = this.tempo; c.subiu = true;
    }
  }

  descerMarcha() {
    const c = this.caixa;
    if (c.marcha <= -1) return;
    const nova = c.marcha - 1;
    if (nova >= 1) {
      // protege contra rotação excessiva ao reduzir (pela roda ou pelo chão, o que
      // for maior: com as rodas travadas na freada elas param, o carro não)
      const rpmNova = this._giroPorRelacao() * this._relacao(nova);
      if (rpmNova > this.p.motor.limitador + 700) return;
    }
    if (nova === -1 && this.velFrente > 1.5) return; // ré só quase parado
    c.marcha = nova; c.troca = this.p.marchas.reducao; c.subindo = false; c.travada = false; c.desde = this.tempo; c.subiu = false;
  }

  // Engata uma marcha direto (o automático usa para a ré e para sair do ponto morto).
  engatar(m) {
    const c = this.caixa;
    if (m === c.marcha) return;
    c.marcha = m; c.troca = this.p.marchas.troca; c.subindo = false; c.travada = false; c.desde = this.tempo; c.subiu = false;
  }

  // Câmbio automático (opção do menu). Sobe quando a marcha de cima passa a dar mais
  // força na roda: é o cruzamento das curvas de torque a plena carga (no Impreza, 6140
  // rpm da 1ª para a 2ª e 5700 a 5900 nas outras; no ACR são uns 6200). Com pouco
  // acelerador sobe mais cedo; com o volante muito virado segura a marcha até perto
  // do limitador, para não perder força no meio da curva. Reduz freando (freio-motor
  // e a marcha certa para a saída), na retomada com o pé embaixo abaixo do giro do
  // turbo, e embalando abaixo de 2800 rpm. As reduções da freada olham a velocidade
  // do carro e não só a das rodas: com as rodas travadas ele não desce até a 1ª a
  // 90 km/h. Depois de cada troca espera a embreagem pegar, e não volta logo à marcha
  // de antes (sem ficar trocando sem parar com as rodas patinando).
  autoCambio() {
    const c = this.caixa, e = this.entrada, pm = this.p.motor;
    if (c.troca > 0 || c.marcha < 1) return;
    const naMarcha = this.tempo - c.desde;
    if (naMarcha < 0.25) return;
    const sobe = this._sobeAuto || (this._sobeAuto = this._pontosDeTroca());
    const n = this.p.marchas.relacoes.length;
    const acel = clamp(e.acelerador, 0, 1), freio = clamp(e.freio, 0, 1);
    const G = this._relacao(c.marcha);
    // giro do motor: o real com a embreagem fechada, senão o das rodas (solto na troca, o
    // motor dispara e não diz nada sobre a marcha)
    const rpm = c.emb > 0.9 ? this.rpm : Math.abs(this._omegaRodasCaixa()) * RPM * G;
    if (c.marcha < n && acel > 0.1) {
      let alvo = sobe[c.marcha - 1];
      if (Math.abs(e.direcao) > 0.35) alvo = Math.max(alvo, pm.limitador - 150);
      else alvo = 4600 + (alvo - 4600) * smoothstep(0.25, 0.8, acel);
      if (!c.subiu && naMarcha < 0.8) alvo = Math.max(alvo, pm.limitador - 200);
      if (rpm > alvo) { this.subirMarcha(); return; }
    }
    if (c.marcha > 1) {
      const G1 = this._relacao(c.marcha - 1);
      const abaixo = this._giroPorRelacao() * G1;   // pelo chão ou pelas rodas, o maior
      const teto = sobe[c.marcha - 2] - 500;         // para não subir de novo logo em seguida
      let reduz;
      if (freio > 0.15) reduz = abaixo < pm.limitador - 1500;
      else if (acel > 0.6) reduz = rpm < 4000 && rpm * G1 / G < teto && abaixo < teto && (!c.subiu || naMarcha > 1);
      else reduz = rpm < 2800 && abaixo < teto;
      if (reduz) this.descerMarcha();
    }
  }

  // rpm em que a marcha seguinte passa a dar mais força na roda (torque a plena carga)
  _pontosDeTroca() {
    const P = this.p, G = P.marchas.relacoes, lim = P.motor.limitador - 150, out = [];
    for (let k = 0; k + 1 < G.length; k++) {
      const q = G[k + 1] / G[k];
      let r = 3500;
      while (r < lim && tabela(P.motor.curva, r * q) * G[k + 1] < tabela(P.motor.curva, r) * G[k]) r += 10;
      out.push(Math.min(r, lim));
    }
    return out;
  }

  // rpm do motor por unidade de relação total, pela roda ou pelo chão (o maior)
  _giroPorRelacao() {
    const pelasRodas = Math.abs(this._omegaRodasCaixa());
    const peloChao = Math.abs(this.velFrente) / this.p.rodas.R;
    return Math.max(pelasRodas, peloChao) * RPM;
  }

  _relacao(marcha) {
    const mc = this.p.marchas;
    if (marcha === 0) return 0;
    if (marcha < 0) return mc.re * mc.final;
    return mc.relacoes[marcha - 1] * mc.final;
  }

  _omegaRodasCaixa() {
    const kf = this.p.dif.kf, r = this.rodas;
    return kf * (r[0].omega + r[1].omega) / 2 + (1 - kf) * (r[2].omega + r[3].omega) / 2;
  }

  passo(dt, estrada) {
    const P = this.p, t = this._t, Q = this._q;
    const ent = this.entrada;
    this.tempo += dt;

    // Base do corpo no mundo e velocidade angular no mundo
    rotate(this.ex, this.q, set(t.a, 1, 0, 0));
    rotate(this.ey, this.q, set(t.a, 0, 1, 0));
    rotate(this.ez, this.q, set(t.a, 0, 0, 1));
    rotate(this.wW, this.q, this.w);

    this.dir = clamp(ent.direcao, -1, 1) * P.direcaoMax;

    // Aceleração do corpo no passo anterior, no corpo (para a massa não suspensa)
    const aB = rotateInv(t.d, this.q, this.accW);

    // 1) Rodas: contato, pneu
    const R = P.rodas.R;
    for (const r of this.rodas) {
      r.steer = r.eixo === 0 ? this.dir : 0;
      // centro da roda no corpo e no mundo
      set(t.b, r.px, r.s.yDroop + r.x, r.pz);
      rotate(t.c, this.q, t.b);
      add(r.W, this.pos, t.c);
      // direção da roda
      set(t.f, Math.cos(r.steer), 0, Math.sin(r.steer));
      rotate(r.fW, this.q, t.f);
      // amostra o chão ao longo da roda (disco)
      let hx = r.fW.x, hz = r.fW.z;
      const hl = Math.sqrt(hx * hx + hz * hz) || 1; hx /= hl; hz /= hl;
      let melhor = -1e9, bx = r.W.x, bz = r.W.z;
      for (let k = 0; k < AMOSTRAS_RODA.length; k++) {
        const off = AMOSTRAS_RODA[k] * R;
        const sx = r.W.x + hx * off, sz = r.W.z + hz * off;
        const g = estrada.altura(sx, sz, r.dica, true);
        const pen = g - (r.W.y - Math.sqrt(R * R - off * off));
        if (pen > melhor) { melhor = pen; bx = sx; bz = sz; }
      }
      r.pen = melhor;
      let N = 0;
      if (melhor > 0) {
        estrada.consulta(bx, bz, r.dica, Q, true);
        set(t.n, Q.nx, Q.ny, Q.nz);
        r.sup = Q.sup; r.grip = Q.grip;
        const taxa = clamp((melhor - r.penPrev) / dt, -6, 6);
        N = clamp(P.rodas.kt * Math.min(melhor, 0.12) + P.rodas.ct * taxa, 0, 60000);
        r.penPrev = melhor;
        r.contato = true;
      } else {
        set(t.n, 0, 1, 0);
        r.penPrev = 0;
        r.contato = false;
      }
      r.Fz = N;
      // referencial do contato
      addScaled(t.tf, r.fW, t.n, -dot(r.fW, t.n));
      normalize(t.tf, t.tf);
      cross(t.tr, t.tf, t.n);
      // velocidade do ponto: v + w x (W - pos) + eixo_y * xv
      sub(t.r, r.W, this.pos);
      cross(t.a, this.wW, t.r);
      add(t.a, t.a, this.vel);
      addScaled(t.a, t.a, this.ey, r.xv);
      r.vx = dot(t.a, t.tf);
      r.vy = dot(t.a, t.tr);
      const curva = P.pneu.sup[r.sup] || P.pneu.sup.asfalto;
      const supInfo = P.superficies[r.sup] || P.superficies.asfalto;
      forcasPneu(P.pneu, curva, supInfo, r.grip, N, r.vx, r.vy, r.omega * R, r.e, dt);
      // força do chão na roda (mundo) -> corpo. A normal passa pelo centro da roda
      // (roda redonda); guarda a parte dela no plano do corpo à parte, para o momento.
      scale(t.F, t.n, N);
      rotateInv(t.FB, this.q, t.F);
      r.FnX = t.FB.x; r.FnZ = t.FB.z;
      addScaled(t.F, t.F, t.tf, r.e.Fx);
      addScaled(t.F, t.F, t.tr, r.e.Fy);
      rotateInv(t.FB, this.q, t.F);
      r.FgX = t.FB.x; r.FgY = t.FB.y; r.FgZ = t.FB.z;
      // resistência ao rolamento: momento contra o giro na roda, e o mesmo momento
      // (da normal deslocada para a frente) passa ao corpo pelo cubo
      r.Ttyre = -(r.e.Fx + r.e.Frr) * R;
      rotateInv(r.Mrr, this.q, t.tr);
      scale(r.Mrr, r.Mrr, r.e.Frr * R);
    }

    // 2) Suspensão (precisa das quatro compressões por causa da barra)
    for (let eixo = 0; eixo < 2; eixo++) {
      const esq = this.rodas[eixo * 2], dirR = this.rodas[eixo * 2 + 1];
      const barra = esq.s.kBarra * (esq.x - dirR.x);
      for (const r of [esq, dirR]) {
        const s = r.s;
        let F;
        if (s.perna) {
          const g = s.perna, w = Math.sqrt(Math.max(0.04, g.w2 + 2 * g.b * r.x)); // m de roda por m de amortecedor
          F = (g.k * (w - g.a) / g.b + amortecedor(s.amort, r.xv / w)) / w;
        } else F = s.pre + s.kw * r.x + amortecedor(s.amort, r.xv * s.MR) * s.MR;
        if (r.x > s.xBatente) { const e = r.x - s.xBatente; F += s.kBatente * e * e; }
        if (r.x > s.curso) F += 4e5 * (r.x - s.curso) + 4e3 * Math.max(0, r.xv);
        if (r.x < 0) F += 2e5 * r.x + 3e3 * Math.min(0, r.xv);
        F += r.lado < 0 ? barra : -barra;
        r.Fsusp = F;
        // Força de levantamento pelos braços (parte geométrica da transferência de carga):
        // a força lateral passa do contato ao centro de rolagem, no meio do carro, então
        // tem componente vertical V = -Fz_lateral * hRC / pz (empurra o corpo, a roda recebe -V).
        // O centro de rolagem de cada roda muda com o curso dela: na McPherson ele desce quando
        // a suspensão afunda, então a roda de fora levanta menos o carro que a de dentro o segura.
        const dx = r.x - s.xs;
        r.hRC = s.hRC + s.dRC * dx;
        r.V = -(r.FgZ - r.FnZ) * r.hRC / r.pz;
        // e a parte da força longitudinal que os braços levam (anti-agachamento), no plano da roda
        r.Va = (r.FgX - r.FnX) * (s.anti + s.dAnti * dx);
      }
    }
    // massa não suspensa: aceleração ao longo do eixo da suspensão
    const gyB = -G * this.ey.y;
    for (const r of this.rodas) {
      set(t.b, r.px, r.s.yDroop + r.x, r.pz);
      // aceleração do ponto: a + alfa x r + w x (w x r), componente y no corpo
      cross(t.a, this.alfaB, t.b);
      cross(t.c, this.w, t.b);
      cross(t.c, this.w, t.c);
      const aPy = aB.y + t.a.y + t.c.y;
      r.xacc = (r.FgY - r.Fsusp - r.V - r.Va) / P.mu + gyB - aPy;
    }

    // 3) Motor, embreagem, diferenciais e freios
    const omegaAntes = this._omegaAntes || (this._omegaAntes = new Float64Array(5));
    omegaAntes[0] = this.motor.omega;
    for (let i = 0; i < 4; i++) omegaAntes[i + 1] = this.rodas[i].omega;
    this._transmissao(dt);

    // 4) Forças e torques no chassi (corpo)
    const FB = set(t.FB, 0, 0, 0);
    const TB = set(t.T, 0, 0, 0);
    for (const r of this.rodas) {
      // suspensão empurra o corpo para cima no ponto da roda
      const Fv = r.Fsusp + r.Va;
      FB.y += Fv;
      TB.x += -r.pz * Fv;
      TB.z += r.px * Fv;
      // Força lateral do pneu entra no corpo pelo centro de rolagem (com o levantamento V
      // no eixo); a longitudinal no contato, no raio carregado (freio na roda e diferencial
      // preso ao corpo); a parte da normal no plano do corpo passa pelo centro da roda.
      const fx = r.FgX, fz = r.FgZ, ftx = fx - r.FnX, ftz = fz - r.FnZ;
      // o centro de rolagem acompanha o contato da roda (hRC acima dele)
      const yw = r.s.yDroop + r.x, yc = yw - (R - Math.max(0, r.pen)), ry = yc + r.hRC;
      FB.x += fx; FB.z += fz;
      FB.y += r.V;
      // r x F: lateral do pneu em (px, ry, pz), longitudinal em (px, yc, pz),
      // normal em (px, yw, pz), V em (px, ry, 0)
      TB.x += ry * ftz + yw * r.FnZ;
      TB.y += r.pz * fx - r.px * fz;
      TB.z += -yc * ftx - yw * r.FnX + r.px * r.V;
      TB.x += r.Mrr.x; TB.y += r.Mrr.y; TB.z += r.Mrr.z;
    }
    // Aerodinâmica
    const a = P.aero;
    const vB = rotateInv(t.a, this.q, this.vel);
    const v2 = vB.x * vB.x + vB.y * vB.y + vB.z * vB.z;
    const vm = Math.sqrt(v2);
    const kd = 0.5 * a.densidade_ar * a.cxa_m2 * vm;
    FB.x -= kd * vB.x; FB.y -= kd * vB.y; FB.z -= kd * vB.z;
    const down = 0.5 * a.densidade_ar * a.cza_m2 * vB.x * vB.x;
    const dF = down * a.parte_frente, dT = down - dF;
    FB.y -= down;
    TB.z += -P.lf * dF + P.lr * dT;

    // Contato da carroceria com o chão (capotagem, raspadas)
    this.colisao = 0;
    for (const pc of this.pontosCarroceria) {
      rotate(t.c, this.q, pc.b);
      add(t.b, this.pos, t.c);
      const gy = estrada.altura(t.b.x, t.b.z, pc.dica);
      const pen = gy - t.b.y;
      if (pen <= 0) continue;
      estrada.consulta(t.b.x, t.b.z, pc.dica, Q);
      set(t.n, Q.nx, Q.ny, Q.nz);
      cross(t.r, this.wW, t.c);
      add(t.r, t.r, this.vel);
      const vn = dot(t.r, t.n);
      // neve funda cede em vez de bater: a lataria entra nela, e só o chão debaixo é duro
      const mole = P.superficies[Q.sup]?.maciez ?? 1;
      let Fn = mole < 1 ? clamp(3e5 * (mole * Math.min(pen, 0.8) + Math.max(0, Math.min(pen, 0.8) - 0.45)) - 1.5e4 * 0.3 * clamp(vn, -8, 8), 0, 2.5e5)
        : clamp(3e5 * Math.min(pen, 0.3) - 1.5e4 * clamp(vn, -8, 8), 0, 2.5e5);
      // atrito
      addScaled(t.f, t.r, t.n, -vn);
      const vt = Math.sqrt(t.f.x * t.f.x + t.f.y * t.f.y + t.f.z * t.f.z);
      scale(t.F, t.n, Fn);
      if (vt > 1e-4) addScaled(t.F, t.F, t.f, -0.5 * Fn * Math.min(1, vt / 0.5) / vt);
      rotateInv(t.f, this.q, t.F);
      FB.x += t.f.x; FB.y += t.f.y; FB.z += t.f.z;
      cross(t.r, pc.b, t.f);
      TB.x += t.r.x; TB.y += t.r.y; TB.z += t.r.z;
      this.colisao = Math.max(this.colisao, Fn);
    }

    // Reação do giro das rodas: o diferencial (preso ao corpo) e as pinças de freio
    // empurram o corpo com o torque que acelera cada roda; a força no contato já
    // conta a parte R*Fx, falta a que muda o giro (I*dω/dt). E o motor longitudinal,
    // ao mudar de rotação, gira o corpo para o lado oposto (sentido horário visto de frente).
    // Mais o efeito giroscópico: o corpo é quem vira o eixo das rodas (em -z) e do
    // motor (em -x) quando gira, e recebe a reação (rodas: mais rolagem para fora na
    // curva; motor: arfagem na curva).
    {
      const w = this.w, Iw = P.rodas.I, Ie = P.motor.I, gi = P.rodas.giro;
      let dOmega = 0, soma = 0;
      for (let i = 0; i < 4; i++) { dOmega += this.rodas[i].omega - omegaAntes[i + 1]; soma += this.rodas[i].omega; }
      TB.z += Iw * dOmega / dt;
      TB.x += Ie * (this.motor.omega - omegaAntes[0]) / dt;
      TB.x += Iw * soma * w.y * gi;
      TB.y += -Iw * soma * w.x * gi + Ie * this.motor.omega * w.z;
      TB.z += -Ie * this.motor.omega * w.y;
    }

    // A inércia horizontal das massas não suspensas age no centro das rodas, não no
    // CG suspenso: corrige o momento (sem isso a transferência de carga sai ~5% maior).
    {
      const axE = FB.x / P.m, azE = FB.z / P.m; // aceleração sem a gravidade, no corpo
      for (const r of this.rodas) {
        const yw = r.s.yDroop + r.x;
        TB.x += -P.mu * azE * yw;
        TB.y += -P.mu * (r.pz * axE - r.px * azE);
        TB.z += P.mu * axE * yw;
      }
    }

    // 5) Integração. No corpo: massa total no plano da suspensão, massa
    //    suspensa ao longo do eixo da suspensão (as rodas têm a sua).
    const gx = -G * this.ex.y, gz = -G * this.ez.y;
    set(t.c, FB.x / P.m + gx, FB.y / P.ms + gyB, FB.z / P.m + gz);
    rotate(this.accW, this.q, t.c);
    addScaled(this.vel, this.vel, this.accW, dt);
    addScaled(this.pos, this.pos, this.vel, dt);

    const I = P.I, w = this.w;
    // dw = I^-1 (T - w x Iw)
    const Lx = I.x * w.x, Ly = I.y * w.y, Lz = I.z * w.z;
    const gxT = w.y * Lz - w.z * Ly, gyT = w.z * Lx - w.x * Lz, gzT = w.x * Ly - w.y * Lx;
    set(this.alfaB, (TB.x - gxT) / I.x, (TB.y - gyT) / I.y, (TB.z - gzT) / I.z);
    addScaled(w, w, this.alfaB, dt);
    integrateQ(this.q, w.x, w.y, w.z, dt);

    for (const r of this.rodas) {
      r.xv += r.xacc * dt;
      r.x += r.xv * dt;
      r.ang += r.omega * dt;
    }
  }

  _transmissao(dt) {
    const P = this.p, m = this.motor, cx = this.caixa, ent = this.entrada;
    const rodas = this.rodas;
    const rpm = m.omega * RPM;
    const pm = P.motor;

    // Motor e turbo
    if (rpm > pm.limitador) m.corte = true; else if (rpm < pm.limitador - 250) m.corte = false;
    // corte de ignição no limitador e durante a troca para cima
    let th = m.corte || (cx.troca > 0 && cx.subindo) ? 0 : clamp(ent.acelerador, 0, 1);
    // Na redução do automático o câmbio dá o punta-taco: com a embreagem aberta,
    // acelera o motor até a rotação da marcha nova, e ela engata sem tranco. Como no
    // ACR, quem manda no motor nessa hora é o câmbio, mesmo com o pé embaixo.
    if (this.blipNaReducao && cx.troca > 0 && !cx.subindo && cx.marcha > 0) {
      const alvoRpm = this._giroPorRelacao() * this._relacao(cx.marcha);
      th = m.corte ? 0 : clamp((alvoRpm - rpm) / 400, 0, 1);
    }
    th = Math.max(th, clamp((pm.lenta + 60 - rpm) / 200, 0, 0.35));
    const tb = pm.turbo;
    let alvo = th;
    if (tb.anti_lag && rpm > tb.anti_lag_rpm_min) alvo = Math.max(alvo, tb.anti_lag_reserva);
    const tau = alvo > m.boost
      ? tb.tau_enchimento_s * clamp(3500 / Math.max(rpm, 500), 0.7, 3) * (tb.anti_lag ? 0.6 : 1)
      : tb.tau_alivio_s;
    m.boost += (alvo - m.boost) * Math.min(1, dt / tau);
    const Tss = tabela(pm.curva, Math.max(rpm, 0));
    const Tcomb = th * Tss * ((1 - pm.s) + pm.s * m.boost);
    const Tat = (pm.atritoBase + pm.atritoRpm * Math.max(rpm, 0)) * (1 - th);
    const Te = Tcomb - Tat * Math.sign(m.omega);
    m.torque = Te;

    // Embreagem automática
    const Gr = this._relacao(cx.marcha);
    const omegaCaixa = this._omegaRodasCaixa();
    // Embreagem automática: na saída patina com o motor perto de uma rotação
    // que sobe com o acelerador (como um piloto segurando o giro na largada);
    // trava quando as rotações se igualam e solta perto de morrer.
    let alvoEmb = 0;
    const rpmCaixa = Math.abs(Gr * omegaCaixa) * RPM, dE = pm.dEmb;
    const acel = clamp(ent.acelerador, 0, 1);
    if (this.segurarEmbreagem) {
      // largada: o piloto segura a embreagem enquanto acelera
      cx.travada = false;
    } else if (cx.troca > 0) {
      cx.troca -= dt;
      if (cx.troca <= 0) cx.travada = rpmCaixa > 1150 + dE;
    } else if (cx.marcha !== 0) {
      if (cx.travada) {
        if (rpmCaixa < 900 + dE || (rpmCaixa < 1150 + dE && acel < 0.03)) cx.travada = false;
      } else if (acel > 0.03) {
        if (rpmCaixa > rpm - 150 && rpmCaixa > 1200 + dE) cx.travada = true;
      } else if (rpmCaixa > 1500 + dE) cx.travada = true;
      if (cx.travada) alvoEmb = 1;
      else if (acel > 0.03) alvoEmb = smoothstep(1100 + dE, 1300 + dE + (3200 - dE) * acel, rpm);
    }
    cx.emb += (alvoEmb - cx.emb) * Math.min(1, dt / (cx.travada ? 0.04 : 0.08));
    if (cx.troca > 0) cx.emb = 0;

    // Velocidades previstas com os torques externos
    const u = this.u, iM = this.invM;
    u[0] = m.omega + dt * Te * iM[0];
    for (let i = 0; i < 4; i++) u[i + 1] = rodas[i].omega + dt * rodas[i].Ttyre * iM[i + 1];

    const T = this.travas;
    const kf = P.dif.kf, kr = 1 - kf;
    const tracao = ent.acelerador > 0.05;
    // torque de entrada estimado pelo passo anterior
    const Tin = Math.abs(T[0].lam) / dt * Math.abs(Gr);

    // 0: embreagem (motor = relação x média ponderada das rodas)
    const t0 = T[0];
    const Tcl = pm.embreagem * cx.emb;
    t0.ativa = Tcl > 1 && Gr !== 0;
    if (t0.ativa) {
      t0.J[0] = 1; t0.J[1] = t0.J[2] = -Gr * kf / 2; t0.J[3] = t0.J[4] = -Gr * kr / 2;
      t0.lim = Tcl * dt;
    } else t0.lam = 0;

    // 1: diferencial central
    const d = P.dif;
    const t1 = T[1];
    t1.ativa = !(P.freioDeMaoAbreCentral && ent.freioMao > 0.1);
    if (t1.ativa) {
      t1.J[0] = 0; t1.J[1] = t1.J[2] = 0.5; t1.J[3] = t1.J[4] = -0.5 / d.razao;
      const rampa = tracao ? d.central.rampa_tracao : d.central.rampa_desaceleracao;
      t1.lim = (d.central.pre_carga_nm + rampa * Tin) / 2 * dt;
    } else t1.lam = 0;

    // 2: diferencial dianteiro, 3: traseiro
    const t2 = T[2], t3 = T[3];
    t2.ativa = true; t3.ativa = true;
    t2.J.fill(0); t2.J[1] = 1; t2.J[2] = -1;
    t3.J.fill(0); t3.J[3] = 1; t3.J[4] = -1;
    const rf = tracao ? d.dianteiro.rampa_tracao : d.dianteiro.rampa_desaceleracao;
    const rr = tracao ? d.traseiro.rampa_tracao : d.traseiro.rampa_desaceleracao;
    t2.lim = (d.dianteiro.pre_carga_nm + rf * Tin * kf) / 2 * dt;
    t3.lim = (d.traseiro.pre_carga_nm + rr * Tin * kr) / 2 * dt;

    // 4..7: freios (levam a roda a zero com torque máximo)
    const fr = P.freios;
    const pedal = clamp(ent.freio, 0, 1);
    for (let i = 0; i < 4; i++) {
      const tr = T[4 + i];
      let Tb = pedal * fr.total * (i < 2 ? fr.frente : 1 - fr.frente) / 2;
      if (i >= 2) Tb += clamp(ent.freioMao, 0, 1) * fr.mao;
      tr.ativa = Tb > 0.5;
      tr.J.fill(0); tr.J[i + 1] = 1;
      tr.lim = Tb * dt;
      if (!tr.ativa) tr.lam = 0;
    }

    // Prepara massas efetivas e aplica o início aquecido (warm start)
    for (const tr of T) {
      if (!tr.ativa) continue;
      let s = 0;
      for (let k = 0; k < 5; k++) { tr.MJ[k] = iM[k] * tr.J[k]; s += tr.J[k] * tr.MJ[k]; }
      tr.meff = s > 0 ? 1 / s : 0;
      tr.lam = clamp(tr.lam * 0.8, -tr.lim, tr.lim);
      for (let k = 0; k < 5; k++) u[k] += tr.MJ[k] * tr.lam;
    }
    // Iterações
    for (let it = 0; it < 12; it++) {
      for (const tr of T) {
        if (!tr.ativa) continue;
        let cd = 0;
        for (let k = 0; k < 5; k++) cd += tr.J[k] * u[k];
        const nl = clamp(tr.lam - tr.meff * cd, -tr.lim, tr.lim);
        const dl = nl - tr.lam;
        if (dl === 0) continue;
        tr.lam = nl;
        for (let k = 0; k < 5; k++) u[k] += tr.MJ[k] * dl;
      }
    }

    m.omega = Math.max(0, u[0]);
    for (let i = 0; i < 4; i++) rodas[i].omega = u[i + 1];
  }

  // Dados para HUD e telemetria
  amostra() {
    const vB = rotateInv(this._t.a, this.q, this.vel);
    return {
      velocidade_kmh: Math.abs(vB.x) * 3.6,
      vx: vB.x, vy: vB.y, vz: vB.z,
      rpm: this.rpm, marcha: this.caixa.marcha,
    };
  }
}

export { NOMES_RODA };
