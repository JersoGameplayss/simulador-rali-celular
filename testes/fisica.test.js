// Testes da física: rode com `node --test testes/`
import test from 'node:test';
import assert from 'node:assert/strict';
import { novoCarro, EstradaPlana, rodar, finito, ler, pilotoCirculo, foraDoCirculo } from './util.js';
import { criarPiloto } from './piloto.js';
import { Estagio } from '../js/estagio.js';

function lancar(carro, kmh, marcha) {
  const v0 = kmh / 3.6;
  carro.vel.x = v0;
  for (const r of carro.rodas) r.omega = v0 / carro.p.R;
  carro.caixa.marcha = marcha; carro.caixa.travada = true; carro.caixa.emb = 1;
  carro.motor.omega = v0 / carro.p.R * carro._relacao(marcha);
}

test('parado no plano: não anda, peso e distribuição da ficha', async () => {
  const { carro, params, dados } = await novoCarro();
  const est = new EstradaPlana('asfalto');
  carro.colocar(est, 0, 0);
  rodar(carro, est, 2);
  const x0 = carro.pos.x, z0 = carro.pos.z;
  rodar(carro, est, 10);
  assert.ok(Math.hypot(carro.pos.x - x0, carro.pos.z - z0) < 0.01, 'andou parado');
  const Fz = carro.rodas.map((r) => r.Fz);
  const total = Fz.reduce((a, b) => a + b);
  assert.ok(Math.abs(total - params.m * 9.81) / (params.m * 9.81) < 0.01, `peso ${total}`);
  assert.ok(Math.abs((Fz[0] + Fz[1]) / total - dados.arq.carro.distribuicao_frente) < 0.01, 'distribuição');
});

test('rampa de 10% com freio de mão: menos de 5 cm em 10 s', async () => {
  const { carro } = await novoCarro();
  const est = new EstradaPlana('asfalto', 0.10);
  carro.colocar(est, 0, 0);
  carro.entrada.freioMao = 1;
  rodar(carro, est, 1);
  const x0 = carro.pos.x;
  rodar(carro, est, 10);
  assert.ok(Math.abs(carro.pos.x - x0) < 0.05, `desceu ${carro.pos.x - x0}`);
});

test('queda de 1 m: estável e volta ao repouso', async () => {
  const { carro } = await novoCarro();
  const est = new EstradaPlana('asfalto');
  carro.colocar(est, 0, 0);
  const y0 = carro.pos.y;
  carro.pos.y += 1;
  rodar(carro, est, 4);
  assert.ok(finito(carro));
  assert.ok(Math.abs(carro.vel.y) < 0.01);
  assert.ok(Math.abs(carro.pos.y - (y0 - 0.02)) < 0.02, `altura final ${carro.pos.y}`);
});

async function zeroCem(sup) {
  const { carro } = await novoCarro();
  const est = new EstradaPlana(sup);
  carro.colocar(est, 0, 0);
  rodar(carro, est, 1);
  let t100 = null;
  rodar(carro, est, 10, (t, c) => { c.entrada.acelerador = 1; c.autoCambio(); }, (t, c) => {
    if (t100 === null && c.velFrente * 3.6 >= 100) t100 = t;
  });
  return t100;
}

test('0 a 100 km/h coerente com um Grupo A (asfalto mais rápido que cascalho)', async () => {
  const asf = await zeroCem('asfalto');
  const cas = await zeroCem('cascalho');
  assert.ok(asf > 3.3 && asf < 5.5, `asfalto ${asf}`);
  assert.ok(cas > asf, `cascalho ${cas} vs asfalto ${asf}`);
});

test('frenagem de 100 a 0 no asfalto sem travar: 38 a 52 m', async () => {
  const { carro } = await novoCarro();
  const est = new EstradaPlana('asfalto');
  carro.colocar(est, 0, 0);
  lancar(carro, 100, 4);
  rodar(carro, est, 0.2);
  const x0 = carro.pos.x, v0 = carro.velFrente;
  rodar(carro, est, 8, (t, c) => { c.entrada.freio = 0.6; c.autoCambio(); });
  const d = (carro.pos.x - x0) * (100 / 3.6 / v0) ** 2;
  assert.ok(d > 38 && d < 52, `distância ${d}`);
});

// Círculo de 40 m com a velocidade subindo devagar: maior aceleração lateral (média de
// 0,5 s) que o carro segura a menos de 2 m do círculo.
async function circulo(sup) {
  const { carro } = await novoCarro();
  const est = new EstradaPlana(sup);
  carro.colocar(est, 0, 0);
  rodar(carro, est, 1);
  lancar(carro, 30, 2);
  const x0 = carro.pos.x;
  let ay = 0, n = 0, melhor = 0, saiu = false;
  rodar(carro, est, 32, pilotoCirculo(40, (t) => (30 + 1.5 * t) / 3.6, x0), (t, c) => {
    ay += c.accW.x * c.ez.x + c.accW.y * c.ez.y + c.accW.z * c.ez.z;
    if (Math.abs(foraDoCirculo(c, 40, x0)) > 2) saiu = true;
    if (++n === 500) { if (!saiu) melhor = Math.max(melhor, ay / n / 9.81); ay = 0; n = 0; }
  });
  assert.ok(finito(carro));
  assert.ok(saiu, `${sup}: nem chegou ao limite`);
  return melhor;
}

test('curva constante no limite: perto de mu*g, asfalto > cascalho > grama', async (t) => {
  const asf = await circulo('asfalto'), cas = await circulo('cascalho'), gra = await circulo('grama');
  t.diagnostic(`asfalto ${asf.toFixed(2)} g, cascalho ${cas.toFixed(2)} g, grama ${gra.toFixed(2)} g`);
  assert.ok(asf > 0.7 && asf < 1.0, `asfalto ${asf}`);
  // no ACR o Impreza fez até uns 0,8 g de lado no cascalho (médias de 0,4 a 0,7 s)
  assert.ok(cas > 0.6 && cas < 0.85 && cas < asf, `cascalho ${cas}`);
  assert.ok(gra > 0.3 && gra < cas, `grama ${gra}`);
});
test('anda devagar e para sem tremer', async () => {
  const { carro } = await novoCarro();
  const est = new EstradaPlana('cascalho');
  carro.colocar(est, 0, 0);
  rodar(carro, est, 0.5);
  let maxAx = 0;
  rodar(carro, est, 12, (t, c) => {
    if (t < 6) { c.entrada.acelerador = c.velFrente < 1.5 ? 0.3 : 0; c.entrada.freio = 0; }
    else { c.entrada.acelerador = 0; c.entrada.freio = 0.3; }
  }, (t, c) => { if (t > 9) maxAx = Math.max(maxAx, Math.abs(c.accW.x)); });
  assert.ok(carro.pos.x > 2, `andou ${carro.pos.x}`);
  assert.ok(maxAx < 0.01, `tremor ${maxAx}`);
  assert.ok(Math.abs(carro.velFrente) < 0.01);
});

test('determinismo: mesma entrada, mesmo resultado', async () => {
  const sup = await ler('dados/superficies.json');
  const est = new Estagio(2, sup);
  const estado = async () => {
    const { carro } = await novoCarro();
    carro.colocar(est, est.inicio, 0);
    const piloto = criarPiloto(est);
    for (let k = 0; k < 20000; k++) { piloto(carro); carro.passo(0.001, est); }
    return [carro.pos.x, carro.pos.y, carro.pos.z, carro.q.w, carro.rpm];
  };
  assert.deepEqual(await estado(), await estado());
});

test('estágio: gera rápido, ~4 km, e o piloto automático termina sem sair da estrada', async () => {
  const sup = await ler('dados/superficies.json');
  const t0 = performance.now();
  const est = new Estagio(2, sup);
  assert.ok(performance.now() - t0 < 300);
  assert.ok(est.n > 3800 && est.n < 4600, `n ${est.n}`);
  const { carro } = await novoCarro();
  carro.colocar(est, est.inicio, 0);
  const piloto = criarPiloto(est);
  let fora = 0, terminou = false;
  const t1 = performance.now();
  let passos = 0;
  for (let k = 0; k < 300000; k++) {
    const p = piloto(carro);
    carro.passo(0.001, est); passos++;
    if (Math.abs(p.d) > est.larg[Math.floor(p.s)] / 2) fora++;
    if (p.s > est.fim) { terminou = true; break; }
  }
  const us = (performance.now() - t1) / passos * 1000;
  assert.ok(terminou, 'não terminou');
  assert.ok(fora < 500, `fora ${fora} ms`);
  assert.ok(us < 50, `passo ${us} us`);
});
