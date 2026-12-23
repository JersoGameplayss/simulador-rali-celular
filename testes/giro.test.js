// Volante pelo giro do celular: nos giros rápidos o giroscópio corrige o erro que a
// aceleração da mão põe na gravidade medida. Simula o aparelho girando como volante.
import test from 'node:test';
import assert from 'node:assert/strict';

let agora = 0;
globalThis.performance.now = () => agora;
globalThis.innerWidth = 0; globalThis.innerHeight = 1;
const { Giro } = await import('../js/giro.js');

// ângulo do volante no tempo: o piloto dirigindo e, aos 8 s, um pêndulo: 50° para um
// lado e 50° para o outro em seis décimos de segundo
const dirigindo = (t) => 0.5 * Math.sin(t * 1.3) + 0.2 * Math.sin(t * 3.1);
function volante(t) {
  if (t < 8) return dirigindo(t);
  const u = t - 8;
  return dirigindo(8) + (u < 0.6 ? -0.87 * Math.sin(2 * Math.PI * u / 0.6) : 0);
}

// eixos: [componente que carrega o giro em torno da tela, sinal], como muda entre sistemas
function rodar({ eixo, sinal, comGiroscopio = true, bracoMao = 0.05 }) {
  agora = 0;
  const g = new Giro();
  g.sinal = 1;
  const dt = 1 / 60;
  let erroMax = 0, erroMaxLento = 0, antes = volante(0), antesV = 0;
  for (let k = 1; k < 60 * 9.2; k++) {
    const t = k * dt; agora = t * 1000;
    const a = volante(t), vel = (a - antes) / dt, ace = (vel - antesV) / dt;
    antes = a; antesV = vel;
    // gravidade no plano da tela, mais a aceleração do sensor fora do centro do giro
    // (centrípeta = velocidade² x braço num eixo da tela; tangencial = aceleração x braço no outro)
    const ax = 9.8 * Math.sin(-a) - bracoMao * vel * vel;
    const ay = 9.8 * Math.cos(-a) - bracoMao * ace;
    const taxa = [0.3, -0.2, 0.1].map((r) => r * Math.sin(t * 7));
    taxa[eixo] = sinal * vel * 180 / Math.PI;
    g._evento({ accelerationIncludingGravity: { x: ax, y: ay, z: 0.5 },
      rotationRate: comGiroscopio ? { alpha: taxa[0], beta: taxa[1], gamma: taxa[2] } : null });
    const erro = Math.abs(g.volante - a) * 180 / Math.PI;
    if (t > 8 && t < 8.6) erroMax = Math.max(erroMax, erro);
    if (t > 4 && t < 8) erroMaxLento = Math.max(erroMaxLento, erro);
  }
  return { g, erroMax, erroMaxLento };
}

test('giroscópio: acha o eixo e o sinal sozinho, em qualquer convenção', () => {
  for (const eixo of [0, 2]) for (const sinal of [1, -1]) {
    const { g, erroMaxLento } = rodar({ eixo, sinal });
    assert.equal(g.eixo, eixo, `eixo ${eixo} sinal ${sinal}`);
    assert.ok(erroMaxLento < 4, `dirigindo devagar o volante segue a mão (erro ${erroMaxLento.toFixed(1)}°)`);
  }
});

test('giroscópio: no pêndulo o volante erra bem menos do que só com a gravidade', () => {
  const so = rodar({ eixo: 2, sinal: 1, comGiroscopio: false });
  const com = rodar({ eixo: 2, sinal: 1 });
  assert.equal(so.g.eixo, -1);
  if (process.env.VER) console.log(`erro no pêndulo: só gravidade ${so.erroMax.toFixed(1)}°, com giroscópio ${com.erroMax.toFixed(1)}°; dirigindo: ${so.erroMaxLento.toFixed(1)}° e ${com.erroMaxLento.toFixed(1)}°`);
  assert.ok(so.erroMax > 12, `só com a gravidade o erro no pêndulo é grande (${so.erroMax.toFixed(1)}°)`);
  assert.ok(com.erroMax < 5, `com o giroscópio fica pequeno (${com.erroMax.toFixed(1)}°)`);
});

test('giroscópio que não bate com a gravidade não entra', () => {
  agora = 0;
  const g = new Giro(); g.sinal = 1;
  for (let k = 1; k < 600; k++) {
    const t = k / 60; agora = t * 1000; const a = 0.5 * Math.sin(t * 1.3);
    g._evento({ accelerationIncludingGravity: { x: 9.8 * Math.sin(-a), y: 9.8 * Math.cos(-a), z: 0 },
      rotationRate: { alpha: 40 * Math.sin(t * 9), beta: 25 * Math.cos(t * 5), gamma: 30 * Math.sin(t * 2.2) } });
  }
  assert.equal(g.eixo, -1);
  assert.ok(Math.abs(g.volante - 0.5 * Math.sin(599 / 60 * 1.3)) < 0.05);
});
