// Testes de coerência da física: leis de conservação, simetria, estática e
// consistência entre motor, câmbio, rodas e pneus. Rode com
// `node --test testes/*.test.js`. Cada teste compara a simulação com uma conta
// independente (de livro), não com um número tirado da própria simulação.
import test from 'node:test';
import assert from 'node:assert/strict';
import { novoCarro, EstradaPlana, EstradaLateral, rodar, finito } from './util.js';

const G = 9.81;
const GRAUS = 180 / Math.PI;

// ---------- vetores simples ----------
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function rot(q, v) {
  const { x, y, z, w } = q;
  const ix = w * v.x + y * v.z - z * v.y, iy = w * v.y + z * v.x - x * v.z;
  const iz = w * v.z + x * v.y - y * v.x, iw = -x * v.x - y * v.y - z * v.z;
  return { x: ix * w + iw * -x + iy * -z - iz * -y, y: iy * w + iw * -y + iz * -x - ix * -z,
    z: iz * w + iw * -z + ix * -y - iy * -x };
}

function lancar(carro, kmh, marcha) {
  const v0 = kmh / 3.6;
  carro.vel.x = v0;
  for (const r of carro.rodas) r.omega = v0 / carro.p.R;
  carro.caixa.marcha = marcha; carro.caixa.travada = true; carro.caixa.emb = 1;
  carro.motor.omega = v0 / carro.p.R * carro._relacao(marcha);
}

async function carroNo(est, s = 0, d = 0) {
  const { carro, params, dados } = await novoCarro();
  carro.colocar(est, s, d);
  rodar(carro, est, 1);
  return { carro, params, dados };
}

// Segura a velocidade com o acelerador (controle proporcional simples).
const manter = (kmh, ganho = 0.5) => (c) => Math.max(0, Math.min(1, 0.3 + (kmh / 3.6 - c.velFrente) * ganho));
// Aceleração lateral (no eixo z do carro) e longitudinal, sem a gravidade.
const aLat = (c) => dot(c.accW, c.ez);
const aLong = (c) => dot(c.accW, c.ex);
// Rolagem (positiva = topo para a direita) e arfagem (positiva = nariz para cima), em graus.
const rolagem = (c) => Math.asin(Math.max(-1, Math.min(1, c.ez.y))) * -GRAUS;
const arfagem = (c) => Math.asin(Math.max(-1, Math.min(1, c.ex.y))) * GRAUS;

// ---------- balanço de Newton-Euler do carro inteiro ----------
function centroRoda(c, r) { return add(c.pos, rot(c.q, { x: r.px, y: r.s.yDroop + r.x, z: r.pz })); }
function cgTotal(c) {
  const P = c.p;
  let cg = mul(c.pos, P.ms);
  for (const r of c.rodas) cg = add(cg, mul(centroRoda(c, r), P.mu));
  return mul(cg, 1 / P.m);
}
// Momento angular total em torno do CG total: corpo, massas não suspensas,
// giro das rodas (em -z do corpo) e do motor (em -x).
function momentoAngular(c) {
  const P = c.p, cg = cgTotal(c);
  let L = add(rot(c.q, { x: P.I.x * c.w.x, y: P.I.y * c.w.y, z: P.I.z * c.w.z }),
    mul(cross(sub(c.pos, cg), c.vel), P.ms));
  const wW = rot(c.q, c.w), ey = rot(c.q, { x: 0, y: 1, z: 0 });
  for (const r of c.rodas) {
    const W = centroRoda(c, r);
    const vW = add(add(c.vel, cross(wW, sub(W, c.pos))), mul(ey, r.xv));
    L = add(L, mul(cross(sub(W, cg), vW), P.mu));
    L = add(L, mul(c.ez, -P.rodas.I * r.omega));
  }
  return add(L, mul(c.ex, -P.motor.I * c.motor.omega));
}
// Momento das forças externas em torno do CG total (chão plano em y = 0).
function momentoExterno(c) {
  const P = c.p, cg = cgTotal(c);
  let M = { x: 0, y: 0, z: 0 };
  for (const r of c.rodas) {
    if (!r.contato) continue;
    const W = centroRoda(c, r);
    const C = { x: W.x, y: 0, z: W.z }; // contato embaixo do centro da roda
    M = add(M, cross(sub(C, cg), rot(c.q, { x: r.FgX, y: r.FgY, z: r.FgZ })));
    // normal deslocada para a frente pela resistência ao rolamento
    const h = Math.hypot(r.fW.x, r.fW.z), tf = { x: r.fW.x / h, y: 0, z: r.fW.z / h };
    M = add(M, mul(cross(tf, { x: 0, y: 1, z: 0 }), r.e.Frr * P.R));
  }
  const a = P.aero, v = c.vel, vm = Math.hypot(v.x, v.y, v.z);
  M = add(M, cross(sub(c.pos, cg), mul(v, -0.5 * a.densidade_ar * a.cxa_m2 * vm)));
  const vx = dot(v, c.ex), down = 0.5 * a.densidade_ar * a.cza_m2 * vx * vx;
  M = add(M, cross(sub(add(c.pos, mul(c.ex, P.lf)), cg), mul(c.ey, -down * a.parte_frente)));
  M = add(M, cross(sub(add(c.pos, mul(c.ex, -P.lr)), cg), mul(c.ey, -down * (1 - a.parte_frente))));
  return M;
}
async function balanco(prep, entrada, t1, t2) {
  const est = new EstradaPlana('asfalto');
  const { carro: c } = await carroNo(est);
  prep(c);
  let L1 = null, tL1 = 0, M = { x: 0, y: 0, z: 0 }, n = 0, a = 0;
  rodar(c, est, t2 + 0.001, entrada, (t, cc) => {
    if (t >= t1 && L1 === null) { L1 = momentoAngular(cc); tL1 = t; }
    if (t >= t1 && t <= t2) { M = add(M, momentoExterno(cc)); n++; a += Math.hypot(aLat(cc), aLong(cc)); }
  });
  const dL = mul(sub(momentoAngular(c), L1), 1 / (t2 - tL1));
  const res = sub(mul(M, 1 / n), dL);
  const ref = c.p.m * (a / n) * c.p.hcgTotal; // momento típico da transferência de carga
  return { rol: dot(res, c.ex) / ref, guin: dot(res, c.ey) / ref, arf: dot(res, c.ez) / ref, aG: a / n / G };
}

test('Newton-Euler do carro inteiro: momentos das forças do chão = variação do momento angular', async (t) => {
  const casos = {
    'curva a 60 km/h': [(c) => lancar(c, 60, 3), (tt, c) => {
      c.entrada.direcao = 0.2 * Math.min(1, tt / 0.5); c.entrada.acelerador = manter(60)(c);
    }, 7, 9],
    'frenagem forte': [(c) => lancar(c, 100, 4), (tt, c) => { c.entrada.freio = 0.5; c.autoCambio(); }, 0.8, 1.8],
    'aceleração total em 2ª': [(c) => lancar(c, 40, 2), (tt, c) => { c.entrada.acelerador = 1; }, 0.6, 1.4],
    'aceleração total em 4ª': [(c) => lancar(c, 80, 4), (tt, c) => { c.entrada.acelerador = 1; }, 1.5, 2.5],
    'embalo com embreagem aberta': [(c) => lancar(c, 80, 4), (tt, c) => { c.segurarEmbreagem = true; }, 1, 2],
  };
  for (const [nome, args] of Object.entries(casos)) {
    const r = await balanco(...args);
    t.diagnostic(`${nome}: ${r.aG.toFixed(2)} g, sobra rolagem ${(r.rol * 100).toFixed(2)}%, ` +
      `arfagem ${(r.arf * 100).toFixed(2)}%, guinada ${(r.guin * 100).toFixed(2)}%`);
    // em embalo a aceleração é pequena e a referência quase zero: compara em N.m
    const tol = nome.startsWith('embalo') ? 0.2 : 0.01;
    assert.ok(Math.abs(r.rol) < tol, `${nome}: rolagem ${r.rol}`);
    assert.ok(Math.abs(r.arf) < tol, `${nome}: arfagem ${r.arf}`);
    assert.ok(Math.abs(r.guin) < tol, `${nome}: guinada ${r.guin}`);
  }
});

// ---------- curva constante ----------
async function curva(sup, dir, kmh = 55, seg = 12, dt = 0.001) {
  const est = new EstradaPlana(sup);
  const { carro: c } = await carroNo(est);
  lancar(c, kmh, 2);
  const m = { ay: 0, rol: 0, guin: 0, n: 0, dN: [0, 0], beta: 0 };
  rodar(c, est, seg, (tt, cc) => {
    cc.entrada.direcao = dir * Math.min(1, tt / 0.5); cc.entrada.acelerador = manter(kmh)(cc);
  }, (tt, cc) => {
    if (tt <= seg - 3) return;
    m.ay += aLat(cc); m.rol += rolagem(cc); m.guin += cc.w.y; m.n++;
    for (let e = 0; e < 2; e++) m.dN[e] += cc.rodas[2 * e].Fz - cc.rodas[2 * e + 1].Fz;
  }, dt);
  assert.ok(finito(c));
  const n = m.n;
  return { c, ay: m.ay / n, rol: m.rol / n, guin: m.guin / n, dN: m.dN.map((x) => x / n) };
}

test('simetria: a curva para a esquerda é o espelho da curva para a direita', async (t) => {
  const d = await curva('asfalto', 0.2);
  const e = await curva('asfalto', -0.2);
  t.diagnostic(`direita: ay ${d.ay.toFixed(3)} m/s², rolagem ${d.rol.toFixed(3)}°, guinada ${d.guin.toFixed(4)} rad/s; ` +
    `esquerda: ${e.ay.toFixed(3)}, ${e.rol.toFixed(3)}°, ${e.guin.toFixed(4)}`);
  for (const k of ['ay', 'rol', 'guin']) {
    assert.ok(Math.abs(d[k] + e[k]) < 0.005 * Math.abs(d[k]), `${k}: ${d[k]} vs ${e[k]}`);
  }
});

test('transferência lateral de carga bate com a estática (m·ay·h / bitola)', async (t) => {
  const r = await curva('asfalto', 0.25);
  const P = r.c.p;
  // momento das cargas verticais em torno do eixo do carro, contra m·ay·h
  const momentoCargas = Math.abs(r.dN[0] * P.bitolas[0] / 2 + r.dN[1] * P.bitolas[1] / 2);
  const estatico = P.m * Math.abs(r.ay) * P.hcgTotal;
  const razao = momentoCargas / estatico;
  t.diagnostic(`ay ${(Math.abs(r.ay) / G).toFixed(2)} g, momento das cargas ${momentoCargas.toFixed(0)} N·m, ` +
    `estática ${estatico.toFixed(0)} N·m, razão ${razao.toFixed(3)}`);
  // um pouco acima de 1: a rolagem desloca o CG para fora e o giro das rodas soma (~2%)
  assert.ok(razao > 1.0 && razao < 1.1, `razão ${razao}`);
});

test('rolagem e arfagem na faixa de um Grupo A de rali', async (t) => {
  const r = await curva('asfalto', 0.25);
  const gradRol = Math.abs(r.rol) / (Math.abs(r.ay) / G);
  // frenagem forte em linha reta
  const est = new EstradaPlana('asfalto');
  const { carro: c } = await carroNo(est);
  lancar(c, 100, 4);
  let arf = 0, ax = 0, n = 0;
  rodar(c, est, 1.5, (tt, cc) => { cc.entrada.freio = 0.6; cc.autoCambio(); }, (tt, cc) => {
    if (tt > 0.7 && tt < 1.3) { arf += arfagem(cc); ax += aLong(cc); n++; }
  });
  const gradArf = Math.abs(arf / n) / (Math.abs(ax / n) / G);
  t.diagnostic(`rolagem ${gradRol.toFixed(2)} °/g; arfagem na frenagem ${gradArf.toFixed(2)} °/g ` +
    `(${(arf / n).toFixed(2)}° a ${(Math.abs(ax / n) / G).toFixed(2)} g)`);
  assert.ok(gradRol > 1.5 && gradRol < 5, `rolagem ${gradRol} °/g`);
  assert.ok(gradArf > 0.4 && gradArf < 3, `arfagem ${gradArf} °/g`);
  assert.ok(arf < 0, 'na frenagem o nariz tem que baixar');
});

test('aderência na curva: asfalto > cascalho > grama', async (t) => {
  const v = {};
  for (const sup of ['asfalto', 'cascalho', 'grama']) v[sup] = Math.abs((await curva(sup, 0.35, 50)).ay) / G;
  t.diagnostic(`curva no limite: asfalto ${v.asfalto.toFixed(2)} g, cascalho ${v.cascalho.toFixed(2)} g, grama ${v.grama.toFixed(2)} g`);
  assert.ok(v.asfalto > v.cascalho && v.cascalho > v.grama, JSON.stringify(v));
  assert.ok(v.grama > 0.3, `grama ${v.grama}`);
});

// ---------- motor, câmbio, rodas ----------
test('motor, câmbio e rodas giram juntos em todas as marchas (embreagem travada)', async (t) => {
  const est = new EstradaPlana('asfalto');
  const linhas = [];
  for (let marcha = 1; marcha <= 5; marcha++) {
    const { carro: c } = await carroNo(est);
    const kmh = 4000 / (60 / (2 * Math.PI)) / c._relacao(marcha) * c.p.R * 3.6; // ~4000 rpm
    lancar(c, kmh, marcha);
    rodar(c, est, 2, (tt, cc) => { cc.entrada.acelerador = manter(kmh)(cc); });
    const wCaixa = c._omegaRodasCaixa();
    const erroMotor = Math.abs(c.motor.omega - c._relacao(marcha) * wCaixa) / c.motor.omega;
    const wMedio = c.rodas.reduce((s, r) => s + r.omega, 0) / 4;
    const erroRoda = Math.abs(wMedio * c.p.R - c.velFrente) / c.velFrente;
    linhas.push(`${marcha}ª ${kmh.toFixed(0)} km/h: ${c.rpm.toFixed(0)} rpm, motor/caixa ${(erroMotor * 100).toFixed(2)}%, roda·R/v ${(erroRoda * 100).toFixed(2)}%`);
    assert.ok(erroMotor < 0.01, `${marcha}ª: motor ${erroMotor}`);
    assert.ok(erroRoda < 0.02, `${marcha}ª: roda ${erroRoda}`);
  }
  t.diagnostic(linhas.join('; '));
});

test('velocidade máxima: para no limitador da 5ª, como dá a conta das relações', async (t) => {
  const est = new EstradaPlana('asfalto');
  const { carro: c } = await carroNo(est);
  const P = c.p, RPM = 60 / (2 * Math.PI);
  let vMax = 0, rpmMin = 1e9, rpmMax = 0, escMax = 0;
  rodar(c, est, 60, (tt, cc) => { cc.entrada.acelerador = 1; cc.autoCambio(); }, (tt, cc) => {
    if (tt < 50) return;
    vMax = Math.max(vMax, cc.velFrente);
    rpmMin = Math.min(rpmMin, cc.rpm); rpmMax = Math.max(rpmMax, cc.rpm);
    // velocidade que as relações dão para a rotação do motor, contra a real
    const vConta = cc.motor.omega / cc._relacao(cc.caixa.marcha) * P.R;
    escMax = Math.max(escMax, Math.abs(vConta - cc.velFrente) / cc.velFrente);
  });
  const vLim = P.motor.limitador / RPM / c._relacao(5) * P.R * 3.6;
  t.diagnostic(`máxima ${(vMax * 3.6).toFixed(1)} km/h em ${c.caixa.marcha}ª, rotação entre ${rpmMin.toFixed(0)} e ` +
    `${rpmMax.toFixed(0)} rpm; conta no limitador ${vLim.toFixed(1)} km/h; diferença motor/rodas até ${(escMax * 100).toFixed(2)}%`);
  assert.equal(c.caixa.marcha, 5);
  assert.ok(rpmMax < P.motor.limitador * 1.01 && rpmMin > P.motor.limitador - 300, `rpm ${rpmMin}..${rpmMax}`);
  assert.ok(Math.abs(vMax * 3.6 - vLim) / vLim < 0.02, `${vMax * 3.6} vs ${vLim}`);
  assert.ok(escMax < 0.02, `escorregamento ${escMax}`);
});

test('embalo em ponto morto: desaceleração = arrasto + resistência ao rolamento', async (t) => {
  const est = new EstradaPlana('asfalto');
  const { carro: c, dados } = await carroNo(est);
  lancar(c, 100, 4);
  c.segurarEmbreagem = true; // motor desligado das rodas
  rodar(c, est, 1);
  const P = c.p, a = P.aero, crr = dados.superficies.asfalto.rolamento;
  let erroMax = 0, txt = '';
  const mEf = P.m + 4 * P.rodas.I / (P.R * P.R); // as rodas também perdem giro
  for (let k = 0; k < 4; k++) {
    let sim = 0, conta = 0, n = 0;
    rodar(c, est, 1, null, (tt, cc) => {
      const v = cc.velFrente, down = 0.5 * a.densidade_ar * a.cza_m2 * v * v;
      conta += (0.5 * a.densidade_ar * a.cxa_m2 * v * v + crr * (P.m * G + down)) / mEf;
      sim -= aLong(cc); n++;
    });
    const v = c.velFrente;
    sim /= n; conta /= n;
    erroMax = Math.max(erroMax, Math.abs(sim - conta) / conta);
    txt += `${(v * 3.6).toFixed(0)} km/h: ${sim.toFixed(3)} vs ${conta.toFixed(3)} m/s²; `;
  }
  t.diagnostic(txt + `erro máx ${(erroMax * 100).toFixed(1)}%`);
  assert.ok(erroMax < 0.01, `erro ${erroMax}`);
});

test('rolagem livre: o pneu quase não escorrega e a roda acompanha o chão', async (t) => {
  const est = new EstradaPlana('asfalto');
  const { carro: c } = await carroNo(est);
  lancar(c, 80, 4);
  c.segurarEmbreagem = true;
  rodar(c, est, 1.5);
  const sx = Math.max(...c.rodas.map((r) => Math.abs(r.e.sx)));
  const sy = Math.max(...c.rodas.map((r) => Math.abs(r.e.sy)));
  t.diagnostic(`maior escorregamento longitudinal ${sx.toExponential(2)}, lateral ${sy.toExponential(2)}`);
  assert.ok(sx < 0.002 && sy < 0.001, `sx ${sx} sy ${sy}`);
});

test('freio de mão trava as traseiras e as dianteiras seguem rolando', async (t) => {
  const est = new EstradaPlana('cascalho');
  const { carro: c } = await carroNo(est);
  lancar(c, 60, 3);
  rodar(c, est, 0.4, (tt, cc) => { cc.entrada.freioMao = 1; });
  const v = c.velFrente, R = c.p.R;
  const tras = Math.max(Math.abs(c.rodas[2].omega), Math.abs(c.rodas[3].omega)) * R;
  const frente = Math.min(c.rodas[0].omega, c.rodas[1].omega) * R;
  t.diagnostic(`v ${(v * 3.6).toFixed(1)} km/h, traseiras ${(tras * 3.6).toFixed(2)} km/h, dianteiras ${(frente * 3.6).toFixed(1)} km/h`);
  assert.ok(tras < 0.3, `traseiras ${tras}`);
  assert.ok(frente > 0.85 * v, `dianteiras ${frente} vs ${v}`);
});

// ---------- leis básicas ----------
test('queda livre: o CG total cai com g e o momento angular se conserva', async (t) => {
  const est = new EstradaPlana('asfalto');
  const { carro: c } = await carroNo(est);
  c.pos.y += 5;
  // velocidade do CG total (a carroceria sozinha pode oscilar contra as rodas
  // que descem até o fim do curso, e até girar um pouco, como um gato caindo)
  const vCG = (cc) => {
    const P = cc.p, wW = rot(cc.q, cc.w), ey = rot(cc.q, { x: 0, y: 1, z: 0 });
    let v = mul(cc.vel, P.ms);
    for (const r of cc.rodas) {
      const W = centroRoda(cc, r);
      v = add(v, mul(add(add(cc.vel, cross(wW, sub(W, cc.pos))), mul(ey, r.xv)), P.mu));
    }
    return mul(v, 1 / P.m);
  };
  // o arrasto do ar (pequeno) é a única força externa além do peso: soma o impulso
  // dele e o momento dele em torno do CG total
  const a = c.p.aero;
  let v1 = null, L1 = null, t1 = 0, wMax = 0, arrasto = 0, impulsoM = { x: 0, y: 0, z: 0 };
  rodar(c, est, 0.6, null, (tt, cc, dt) => {
    if (tt >= 0.1 && !v1) { v1 = vCG(cc); L1 = momentoAngular(cc); t1 = tt + dt; return; }
    if (!v1) return;
    arrasto += 0.5 * a.densidade_ar * a.cxa_m2 * cc.vel.y * cc.vel.y * dt;
    impulsoM = add(impulsoM, mul(momentoExterno(cc), dt));
    wMax = Math.max(wMax, Math.hypot(cc.w.x, cc.w.y, cc.w.z));
  });
  assert.ok(c.rodas.every((r) => !r.contato), 'tocou o chão');
  const v2 = vCG(c), L2 = momentoAngular(c), T = 0.6 - t1;
  const ay = (v2.y - v1.y) / T, conta = -G + arrasto / T / c.p.m;
  const dL = Math.hypot(L2.x - L1.x - impulsoM.x, L2.y - L1.y - impulsoM.y, L2.z - L1.z - impulsoM.z);
  t.diagnostic(`aceleração do CG ${ay.toFixed(4)} m/s² (conta ${conta.toFixed(4)}); momento angular: ` +
    `sobra ${dL.toExponential(2)} N·m·s (impulso do arrasto ${Math.hypot(impulsoM.x, impulsoM.y, impulsoM.z).toExponential(2)}); ` +
    `giro máximo da carroceria ${wMax.toExponential(2)} rad/s`);
  assert.ok(Math.abs(ay - conta) < 1e-3 * G, `ay ${ay}`);
  assert.ok(dL < 0.01 * Math.max(1, c.p.I.z * wMax), `momento angular mudou ${dL}`);
});

test('pneu nunca passa do limite de aderência (círculo de atrito)', async (t) => {
  const est = new EstradaPlana('cascalho');
  const { carro: c, params: P } = await carroNo(est);
  lancar(c, 70, 3);
  const curvaSup = P.pneu.sup.cascalho;
  let pior = 0;
  rodar(c, est, 6, (tt, cc) => {
    // arrancadas, frenagens e esterço brusco
    cc.entrada.direcao = Math.sin(tt * 3);
    cc.entrada.acelerador = tt % 2 < 1 ? 1 : 0;
    cc.entrada.freio = tt % 2 < 1 ? 0 : 0.8;
    cc.entrada.freioMao = tt > 4 && tt < 4.5 ? 1 : 0;
  }, (tt, cc) => {
    for (const r of cc.rodas) {
      if (r.Fz <= 0) continue;
      const fc = Math.max(0.55, Math.min(1.3, 1 - P.pneu.kCarga * (r.Fz - P.pneu.Fz0) / P.pneu.Fz0));
      const lim = curvaSup.mu * fc * r.Fz * 1.12;
      pior = Math.max(pior, Math.hypot(r.e.Fx, r.e.Fy) / lim);
    }
  });
  t.diagnostic(`maior uso do limite: ${(pior * 100).toFixed(1)}%`);
  assert.ok(pior <= 1 + 1e-9, `passou do limite: ${pior}`);
  assert.ok(pior > 0.9, 'o teste nem chegou perto do limite');
});

test('passo de 0,5 ms dá o mesmo resultado que o de 1 ms', async (t) => {
  const freada = async (dt) => {
    const est = new EstradaPlana('asfalto');
    const { carro: c } = await carroNo(est);
    lancar(c, 100, 4);
    const x0 = c.pos.x;
    rodar(c, est, 6, (tt, cc) => { cc.entrada.freio = 0.6; cc.autoCambio(); }, null, dt);
    return c.pos.x - x0;
  };
  const d1 = await freada(0.001), d2 = await freada(0.0005);
  const c1 = Math.abs((await curva('asfalto', 0.25, 55, 10, 0.001)).ay);
  const c2 = Math.abs((await curva('asfalto', 0.25, 55, 10, 0.0005)).ay);
  t.diagnostic(`frenagem ${d1.toFixed(2)} m vs ${d2.toFixed(2)} m; curva ${c1.toFixed(3)} vs ${c2.toFixed(3)} m/s²`);
  assert.ok(Math.abs(d1 - d2) / d2 < 0.02, `frenagem ${d1} vs ${d2}`);
  assert.ok(Math.abs(c1 - c2) / c2 < 0.02, `curva ${c1} vs ${c2}`);
});

test('inclinação lateral de 15%: parado não escorrega e a carga vai para as rodas de baixo', async (t) => {
  const inc = 0.15;
  const est = new EstradaLateral('asfalto', inc);
  const { carro: c } = await carroNo(est);
  rodar(c, est, 2);
  const z0 = c.pos.z, x0 = c.pos.x;
  rodar(c, est, 10);
  const P = c.p, th = Math.atan(inc);
  const N = c.rodas.map((r) => r.Fz);
  const total = N.reduce((a, b) => a + b);
  // rodas da esquerda (z < 0) ficam embaixo; momento das cargas = m·g·sen·h
  const momento = (N[0] - N[1]) * P.bitolas[0] / 2 + (N[2] - N[3]) * P.bitolas[1] / 2;
  const conta = P.m * G * Math.sin(th) * P.hcgTotal;
  const desliza = Math.hypot(c.pos.x - x0, c.pos.z - z0);
  t.diagnostic(`deslizou ${(desliza * 1000).toFixed(1)} mm em 10 s; normal total ${total.toFixed(0)} N ` +
    `(conta ${(P.m * G * Math.cos(th)).toFixed(0)}); momento das cargas ${momento.toFixed(0)} vs ${conta.toFixed(0)} N·m`);
  assert.ok(desliza < 0.02, `deslizou ${desliza}`);
  assert.ok(Math.abs(total - P.m * G * Math.cos(th)) / (P.m * G) < 0.01, `normal ${total}`);
  assert.ok(momento / conta > 1.0 && momento / conta < 1.12, `momento ${momento} vs ${conta}`);
});

test('energia: solto de 4 cm acima do equilíbrio, a energia mecânica só diminui', async (t) => {
  const est = new EstradaPlana('asfalto');
  const { carro: c } = await carroNo(est);
  rodar(c, est, 3);
  const P = c.p;
  const energia = (cc) => {
    let E = 0.5 * P.ms * dot(cc.vel, cc.vel) + P.ms * G * cc.pos.y;
    E += 0.5 * (P.I.x * cc.w.x ** 2 + P.I.y * cc.w.y ** 2 + P.I.z * cc.w.z ** 2);
    const wW = rot(cc.q, cc.w), ey = rot(cc.q, { x: 0, y: 1, z: 0 });
    for (const r of cc.rodas) {
      const W = centroRoda(cc, r);
      const vW = add(add(cc.vel, cross(wW, sub(W, cc.pos))), mul(ey, r.xv));
      E += 0.5 * P.mu * dot(vW, vW) + P.mu * G * W.y + 0.5 * P.rodas.I * r.omega ** 2;
      E += 0.5 * r.s.kw * r.x ** 2; // mola (no curso normal)
      if (r.pen > 0) E += 0.5 * P.rodas.kt * r.pen ** 2; // pneu
    }
    for (let e = 0; e < 2; e++) E += 0.5 * c.rodas[2 * e].s.kBarra * (c.rodas[2 * e].x - c.rodas[2 * e + 1].x) ** 2;
    return E;
  };
  const Erep = energia(c);
  c.pos.y += 0.04;
  const E0 = energia(c);
  let subiu = 0, Emin = E0;
  rodar(c, est, 3, null, (tt, cc) => {
    const E = energia(cc);
    subiu = Math.max(subiu, E - Emin);
    Emin = Math.min(Emin, E);
  });
  const Efim = energia(c);
  t.diagnostic(`energia acima do repouso: início ${(E0 - Erep).toFixed(1)} J, fim ${(Efim - Erep).toFixed(2)} J; ` +
    `maior subida passageira ${subiu.toFixed(2)} J`);
  assert.ok(subiu < 0.02 * (E0 - Erep), `energia subiu ${subiu} J`);
  assert.ok(Efim - Erep < 0.05 * (E0 - Erep), `não dissipou: ${Efim - Erep} J`);
});
