// Testes do pneu sozinho: pico que muda com a carga, arado na freada, temperatura.
// Rode com `node --test testes/`
import test from 'node:test';
import assert from 'node:assert/strict';
import { ler, novoCarro, EstradaPlana, rodar, finito } from './util.js';
import { prepararPneu, novoEstadoPneu, forcasPneu, fatorTermico } from '../js/fisica/pneu.js';

const GRAUS = Math.PI / 180;

async function pneuDe(nome, mudar) {
  const pneus = await ler('dados/pneus.json');
  const def = JSON.parse(JSON.stringify(pneus[nome]));
  if (mudar) mudar(def);
  return prepararPneu(def);
}

// Força em regime (deformação já assentada) com velocidade e escorregamento fixos.
function regime(pneu, sup, supInfo, Fz, vx, vy, wR) {
  const e = novoEstadoPneu(pneu);
  for (let k = 0; k < 3000; k++) {
    if (pneu.termico) e.T = pneu.termico.ideal; // aqui só interessa a curva
    forcasPneu(pneu, pneu.sup[sup], supInfo, 1, Fz, vx, vy, wR, e, 0.001);
  }
  return e;
}

test('pico da deriva muda com a carga: (carga / nominal) ^ expoente', async (t) => {
  const pneu = await pneuDe('terra_pirelli_205_65_15', (d) => { delete d.termico; });
  const supInfo = (await ler('dados/superficies.json')).cascalho;
  const picos = {};
  for (const Fz of [1500, 3000, 6000]) {
    let melhor = 0, aPico = 0;
    for (let a = 2; a <= 25; a += 0.05) {
      const e = regime(pneu, 'cascalho', { ...supInfo, arado: 0, arado_long: 0 }, Fz, 20, 20 * Math.tan(a * GRAUS), 20);
      if (Math.abs(e.Fy) > melhor) { melhor = Math.abs(e.Fy); aPico = a; }
    }
    picos[Fz] = aPico;
  }
  t.diagnostic(`pico: 1,5 kN ${picos[1500].toFixed(2)}°, 3 kN ${picos[3000].toFixed(2)}°, 6 kN ${picos[6000].toFixed(2)}°`);
  const tan3 = Math.tan(picos[3000] * GRAUS);
  for (const Fz of [1500, 6000]) {
    const esperado = tan3 * Math.pow(Fz / 3000, pneu.ePicoY);
    const medido = Math.tan(picos[Fz] * GRAUS);
    assert.ok(Math.abs(medido / esperado - 1) < 0.03, `carga ${Fz}: ${medido} vs ${esperado}`);
  }
  assert.ok(Math.abs(picos[3000] - 11) < 0.3, `pico na carga nominal ${picos[3000]}`);
});

test('arado no cascalho: roda travada freia mais que só o atrito', async (t) => {
  const pneu = await pneuDe('terra_pirelli_205_65_15', (d) => { delete d.termico; });
  const supInfo = (await ler('dados/superficies.json')).cascalho;
  const Fz = 3000;
  const com = regime(pneu, 'cascalho', supInfo, Fz, 15, 0, 0);
  const sem = regime(pneu, 'cascalho', { ...supInfo, arado_long: 0 }, Fz, 15, 0, 0);
  t.diagnostic(`roda travada a 54 km/h: ${(-com.Fx / Fz).toFixed(3)} x carga com arado, ${(-sem.Fx / Fz).toFixed(3)} sem`);
  assert.ok(com.Fx < 0 && sem.Fx < 0, 'roda travada tem que frear');
  assert.ok(Math.abs((sem.Fx - com.Fx) / Fz - supInfo.arado_long) < 0.002, `diferença ${(sem.Fx - com.Fx) / Fz}`);
  // no asfalto não há arado
  const asf = (await ler('dados/superficies.json')).asfalto;
  const a1 = regime(pneu, 'asfalto', asf, Fz, 15, 0, 0);
  const a2 = regime(pneu, 'asfalto', { ...asf, arado: 0, arado_long: 0 }, Fz, 15, 0, 0);
  assert.equal(a1.Fx, a2.Fx);
});

test('temperatura: aderência máxima na ideal, perde fora da janela e nunca mais que o limite', async () => {
  const pneu = await pneuDe('terra_pirelli_205_65_15');
  const tm = pneu.termico;
  assert.equal(fatorTermico(tm, tm.ideal), 1);
  assert.ok(Math.abs(fatorTermico(tm, tm.ideal + tm.janela) - (1 - tm.perda)) < 1e-12);
  assert.ok(Math.abs(fatorTermico(tm, tm.ideal - tm.janela) - (1 - tm.perda)) < 1e-12);
  assert.ok(Math.abs(fatorTermico(tm, -200) - (1 - tm.perdaMax)) < 1e-12);
  assert.ok(fatorTermico(tm, tm.ideal - 10) < 1 && fatorTermico(tm, tm.ideal + 10) < 1);
});

test('temperatura: escorregando esquenta na taxa do modelo; no ar esfria para o ambiente', async (t) => {
  const pneu = await pneuDe('terra_pirelli_205_65_15');
  const tm = pneu.termico;
  const supInfo = (await ler('dados/superficies.json')).cascalho;
  // escorregando de lado a 15°: assenta a deformação e mede a taxa num passo
  const e = novoEstadoPneu(pneu);
  const vx = 20, vy = 20 * Math.tan(15 * GRAUS), Fz = 3000, dt = 0.001;
  for (let k = 0; k < 500; k++) forcasPneu(pneu, pneu.sup.cascalho, supInfo, 1, Fz, vx, vy, vx, e, dt);
  const T0 = e.T;
  forcasPneu(pneu, pneu.sup.cascalho, supInfo, 1, Fz, vx, vy, vx, e, dt);
  const taxa = (e.T - T0) / dt;
  const esperado = tm.aEsc * Math.abs(e.Fy * vy) / 1000 + tm.aRol * Fz / 1000 * vx - (tm.r0 + tm.r1 * vx) * (T0 - tm.ambiente);
  t.diagnostic(`escorregando a 15° e 72 km/h: ${taxa.toFixed(3)} °C/s (modelo ${esperado.toFixed(3)}), ${(Math.abs(e.Fy * vy) / 1000).toFixed(1)} kW no contato`);
  assert.ok(taxa > 0.3, `taxa ${taxa}`);
  assert.ok(Math.abs(taxa - esperado) < 1e-6 + 1e-3 * Math.abs(esperado), `${taxa} vs ${esperado}`);
  // no ar a 20 m/s: decai com exp(-(r0 + r1 v) t)
  const quente = novoEstadoPneu(pneu); quente.T = 90;
  for (let k = 0; k < 10000; k++) forcasPneu(pneu, pneu.sup.cascalho, supInfo, 1, 0, 20, 0, 20, quente, dt);
  const prev = tm.ambiente + (90 - tm.ambiente) * Math.exp(-(tm.r0 + tm.r1 * 20) * 10);
  assert.ok(Math.abs(quente.T - prev) < 0.01, `${quente.T} vs ${prev}`);
});

test('carro: forçando na curva os pneus esquentam, e a largada volta à temperatura inicial', async (t) => {
  const { carro, params } = await novoCarro();
  const est = new EstradaPlana('cascalho');
  carro.colocar(est, 0, 0);
  const v0 = 60 / 3.6;
  carro.vel.x = v0;
  for (const r of carro.rodas) r.omega = v0 / params.R;
  carro.caixa.marcha = 2; carro.caixa.travada = true; carro.caixa.emb = 1;
  carro.motor.omega = v0 / params.R * carro._relacao(2);
  const T0 = params.pneu.termico.inicial;
  rodar(carro, est, 40, (tt, c) => {
    c.entrada.direcao = 0.45;
    c.entrada.acelerador = Math.max(0, Math.min(1, 0.4 + (60 / 3.6 - c.velFrente) * 0.5));
  });
  assert.ok(finito(carro));
  const Ts = carro.rodas.map((r) => r.e.T);
  t.diagnostic(`depois de 40 s no limite: ${Ts.map((x) => x.toFixed(1)).join(' / ')} °C (largou com ${T0} °C)`);
  // o pneu de fora da frente trabalha mais e esquenta mais; o de dentro de trás quase não trabalha
  // e fica perto da temperatura de largada (perde calor para o ar a 20 °C)
  const media = Ts.reduce((a, b) => a + b, 0) / 4;
  assert.ok(Math.max(...Ts) > T0 + 10 && media > T0 + 4, JSON.stringify(Ts));
  assert.ok(Ts.every((x) => x > params.pneu.termico.ambiente && x < 150), JSON.stringify(Ts));
  carro.colocar(est, 0, 0);
  assert.ok(carro.rodas.every((r) => r.e.T === T0 && r.e.sx === 0 && r.e.sy === 0));
});
