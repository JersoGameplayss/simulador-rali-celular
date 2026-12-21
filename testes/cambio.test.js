// Testes do câmbio automático: troca onde a marcha de cima passa a dar mais força
// na roda, não fica trocando sem parar com as rodas patinando, e as reduções da
// freada olham a velocidade do carro (rodas travadas não levam o câmbio à 1ª).
import test from 'node:test';
import assert from 'node:assert/strict';
import { novoCarro, EstradaPlana, rodar } from './util.js';

function lancar(carro, kmh, marcha) {
  const v0 = kmh / 3.6;
  carro.vel.x = v0;
  for (const r of carro.rodas) r.omega = v0 / carro.p.R;
  carro.caixa.marcha = marcha; carro.caixa.travada = true; carro.caixa.emb = 1;
  carro.motor.omega = v0 / carro.p.R * carro._relacao(marcha);
}

// Conta de livro: força na roda ~ torque(rpm) x relação; troca onde a de cima empata.
function cruzamentos(params) {
  const cur = params.motor.curva;
  const T = (r) => {
    if (r <= cur[0][0]) return cur[0][1];
    for (let i = 1; i < cur.length; i++) {
      if (r <= cur[i][0]) {
        const [a, ta] = cur[i - 1], [b, tb] = cur[i];
        return ta + (tb - ta) * (r - a) / (b - a);
      }
    }
    return cur[cur.length - 1][1];
  };
  const G = params.marchas.relacoes, out = [];
  for (let k = 0; k + 1 < G.length; k++) {
    let r = 3500;
    while (T(r * G[k + 1] / G[k]) * G[k + 1] < T(r) * G[k]) r += 1;
    out.push(r);
  }
  return out;
}

test('automático: sobe no cruzamento das curvas de força, uma vez por marcha, no asfalto e no cascalho', async (t) => {
  for (const sup of ['asfalto', 'cascalho']) {
    const { carro, params } = await novoCarro();
    const est = new EstradaPlana(sup);
    carro.colocar(est, 0, 0);
    rodar(carro, est, 1);
    const conta = cruzamentos(params);
    const trocas = [];
    let m = carro.caixa.marcha, rpmAntes = carro.rpm;
    rodar(carro, est, 16, (tt, c) => { c.entrada.acelerador = 1; c.autoCambio(); }, (tt, c) => {
      if (c.caixa.marcha !== m) { trocas.push({ de: m, para: c.caixa.marcha, rpm: rpmAntes }); m = c.caixa.marcha; }
      rpmAntes = c.rpm;
    });
    t.diagnostic(`${sup}: ${trocas.map((x) => `${x.de}>${x.para} a ${Math.round(x.rpm)} rpm`).join(', ')}; conta ${conta.join(', ')}`);
    assert.deepEqual(trocas.map((x) => x.para), [2, 3, 4, 5], `${sup}: trocas ${JSON.stringify(trocas)}`);
    // da 2ª em diante a roda não patina: o giro da troca é o da conta
    for (const x of trocas.slice(1)) assert.ok(Math.abs(x.rpm - conta[x.de - 1]) < 120, `${sup}: ${x.de}>${x.para} a ${x.rpm}, conta ${conta[x.de - 1]}`);
  }
});

test('automático: freando com as rodas travadas no cascalho, reduz pela velocidade do carro', async () => {
  const { carro, params } = await novoCarro();
  const est = new EstradaPlana('cascalho');
  carro.colocar(est, 0, 0);
  lancar(carro, 100, 4);
  rodar(carro, est, 0.3);
  const lim = params.motor.limitador;
  let pior = 0;
  rodar(carro, est, 6, (tt, c) => { c.entrada.acelerador = 0; c.entrada.freio = c.velFrente > 0.5 ? 1 : 0; c.autoCambio(); }, (tt, c) => {
    // giro que o motor teria com a marcha engatada e as rodas rolando na velocidade do carro
    if (c.caixa.marcha > 0) pior = Math.max(pior, c.velFrente / c.p.R * c._relacao(c.caixa.marcha) * 60 / (2 * Math.PI));
  });
  assert.ok(pior < lim - 1000, `com a marcha engatada o motor iria a ${Math.round(pior)} rpm ao soltar o freio`);
  assert.equal(carro.caixa.marcha, 1);
});

test('automático: com o pé embaixo na retomada reduz uma marcha e não volta logo para cima', async () => {
  const { carro } = await novoCarro();
  const est = new EstradaPlana('asfalto');
  carro.colocar(est, 0, 0);
  lancar(carro, 70, 4);            // 4ª a 70 km/h: uns 3300 rpm, abaixo do turbo
  rodar(carro, est, 0.3);
  const marchas = [carro.caixa.marcha];
  rodar(carro, est, 1.5, (tt, c) => { c.entrada.acelerador = 1; c.autoCambio(); }, (tt, c) => {
    if (marchas[marchas.length - 1] !== c.caixa.marcha) marchas.push(c.caixa.marcha);
  });
  assert.deepEqual(marchas.slice(0, 2), [4, 3], `marchas ${marchas}`);
  assert.ok(!marchas.slice(2).includes(4), `voltou para a 4ª logo depois: ${marchas}`);
});
