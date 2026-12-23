// Pistas de treino: só as curvas pedidas, na escala do copiloto, emendadas e para os dois
// lados, e o copiloto dita poucas de cada vez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { novoCarro, ler } from './util.js';
import { criarPiloto } from './piloto.js';
import { Estagio } from '../js/estagio.js';
import { gerarNotas, Copiloto } from '../js/copiloto.js';

const PISTAS = { treino3: [3], treino4: [4], treino34: [3, 4] };
const sup = await ler('dados/superficies.json');

for (const [treino, numeros] of Object.entries(PISTAS)) {
  test(`${treino}: só curvas ${numeros.join(' e ')}, todas emendadas, de cascalho`, () => {
    for (let semente = 1; semente <= 40; semente++) {
      const est = new Estagio(semente, sup, { treino });
      const notas = gerarNotas(est), curvas = notas.filter((x) => x.tipoNota === 'curva');
      assert.equal(notas.length, curvas.length + 1, 'só curvas e a chegada');
      assert.ok(curvas.length > 24, `${curvas.length} curvas`);
      let repetidas = 0;
      curvas.forEach((c, k) => {
        const qual = `semente ${semente}, curva ${k + 1}: ${c.texto}`;
        assert.ok(c.tipo === 'num' && numeros.includes(c.n), qual);
        assert.ok(c.s1 - c.s0 >= 35 && c.s1 - c.s0 < 190, `${qual}, ${c.s1 - c.s0} m`);
        if (!k) return;
        assert.notEqual(c.lado, curvas[k - 1].lado, qual);
        assert.ok(c.s0 - curvas[k - 1].s1 < 15, `${qual}: reta antes dela`);
        if (c.n === curvas[k - 1].n) repetidas++;
      });
      if (numeros.length > 1) {
        assert.ok(repetidas <= 1, `semente ${semente}: ${repetidas} repetidas`);
        assert.equal(new Set(curvas.map((c) => c.lado + c.n)).size, 4, 'cada curva para os dois lados');
      }
      for (let i = est.inicio; i < est.fim; i++) assert.equal(est.sup[i], 1);
    }
  });

  test(`${treino}: o piloto automático completa sem sair da estrada`, async () => {
    const est = new Estagio(1, sup, { treino });
    const { carro } = await novoCarro();
    carro.colocar(est, est.inicio, 0);
    const piloto = criarPiloto(est);
    let fora = 0, terminou = false;
    for (let k = 0; k < 600000; k++) {
      const p = piloto(carro);
      carro.passo(0.001, est);
      if (Math.abs(p.d) > est.larg[Math.floor(p.s)] / 2) fora++;
      if (p.s > est.fim) { terminou = true; break; }
    }
    assert.ok(terminou, 'não terminou');
    assert.ok(fora < 500, `fora ${fora} ms`);
  });
}

test('copiloto: numa sequência emendada dita no máximo três curvas por vez, sem pular nenhuma', () => {
  const notas = gerarNotas(new Estagio(1, sup, { treino: 'treino3' }));
  const cop = new Copiloto(notas), falas = [];
  cop._falar = (t) => falas.push(t);
  for (let s = 0; s < 3400; s += 1) cop.atualizar(s, 14);
  const ditas = falas.map((t) => t.split(/left|right|finish/).length - 1);
  assert.ok(Math.max(...ditas) <= 3, falas[0]);
  assert.equal(ditas.reduce((a, b) => a + b, 0), notas.length);
});
