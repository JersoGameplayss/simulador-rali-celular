// Utilidades dos testes: estradas simples e carregamento dos dados pelo disco.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarTudo } from '../js/dados.js';
import { montarParametros, Carro } from '../js/fisica/carro.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ler = async (p) => JSON.parse(fs.readFileSync(path.join(raiz, p), 'utf8'));

export async function novoCarro(nomePneu, idCarro = 'impreza_s3') {
  const d = await carregarTudo(ler, 'dados', idCarro);
  const params = montarParametros(d.arq, d.pneus, d.superficies, nomePneu);
  return { carro: new Carro(params), dados: d, params };
}

// Plano inclinado: y = inclinacao * x (sobe para +x). Superfície fixa.
export class EstradaPlana {
  constructor(sup = 'asfalto', inclinacao = 0) {
    this.sup = sup; this.inc = inclinacao;
    const l = Math.hypot(inclinacao, 1);
    this.n = { x: -inclinacao / l, y: 1 / l, z: 0 };
  }
  altura(x) { return this.inc * x; }
  consulta(x, z, dica, out) {
    out.y = this.inc * x; out.nx = this.n.x; out.ny = this.n.y; out.nz = this.n.z;
    out.sup = this.sup; out.grip = 1; out.s = x; out.d = z;
    return out;
  }
  pontoCentral(s, d = 0) {
    return { x: s, z: d, y: this.inc * s, tx: 1, tz: 0, i: 0 };
  }
}

// Inclinação lateral: y = inclinacao * z (sobe para a direita do carro, que anda em +x).
export class EstradaLateral extends EstradaPlana {
  constructor(sup = 'asfalto', inclinacao = 0) {
    super(sup, 0);
    this.incZ = inclinacao;
    const l = Math.hypot(inclinacao, 1);
    this.n = { x: 0, y: 1 / l, z: -inclinacao / l };
  }
  altura(x, z) { return this.incZ * z; }
  consulta(x, z, dica, out) {
    super.consulta(x, z, dica, out);
    out.y = this.incZ * z;
    return out;
  }
  pontoCentral(s, d = 0) {
    return { x: s, z: d, y: this.incZ * d, tx: 1, tz: 0, i: 0 };
  }
}

// Roda a simulação por `seg` segundos a 1 kHz (ou no passo dado); entrada(t, carro)
// ajusta carro.entrada.
export function rodar(carro, estrada, seg, entrada, aCada, dt = 0.001) {
  const n = Math.round(seg / dt);
  for (let k = 0; k < n; k++) {
    if (entrada) entrada(k * dt, carro);
    carro.passo(dt, estrada);
    if (aCada) aCada(k * dt, carro, dt);
  }
}

export const finito = (c) => [c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.w.x, c.w.y, c.w.z]
  .every(Number.isFinite);

// Anda em círculo de raio R (positivo = para a direita) como um piloto: mira num ponto do
// círculo à frente, corrige pelo giro que falta ou sobra e segura a velocidade no
// acelerador. Volante e acelerador parados não servem de teste: com tração nas quatro e
// pneu de terra o carro acaba rodando depois de alguns segundos, como no ACR.
export function pilotoCirculo(R, vAlvo, x0 = 0) {
  const s = Math.sign(R), Ra = Math.abs(R);
  return (tt, c) => {
    const v = Math.max(1, c.velFrente), la = 3 + 0.4 * v;
    const dx = c.pos.x - x0, dz = c.pos.z - R;               // a partir do centro
    const ang = Math.atan2(dz * -s, dx) - la / Ra;           // ângulo do ponto mirado
    const ax = x0 + Ra * Math.cos(ang) - c.pos.x, az = R - s * Ra * Math.sin(ang) - c.pos.z;
    const alfa = Math.atan2(ax * -c.ex.z + az * c.ex.x, ax * c.ex.x + az * c.ex.z);
    const delta = Math.atan2(2 * (c.p.lf + c.p.lr) * Math.sin(alfa), la);
    const alvo = vAlvo(tt);
    const corr = 0.3 * (2 * v * Math.sin(alfa) / la + c.w.y) + 0.2 * v * v / R / 9.81;
    c.entrada.direcao = Math.max(-1, Math.min(1, (delta + corr) / c.p.direcaoMax));
    c.entrada.acelerador = Math.max(0, Math.min(1, 0.25 + (alvo - v) * 0.5));
    c.entrada.freio = v > alvo + 1.5 ? 0.2 : 0;
  };
}
// quanto o carro está fora do círculo (m, positivo = para fora)
export const foraDoCirculo = (c, R, x0 = 0) => Math.hypot(c.pos.x - x0, c.pos.z - R) - Math.abs(R);
