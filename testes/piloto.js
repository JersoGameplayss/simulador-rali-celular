// Piloto automático simples para os testes: segue a linha central e escolhe a
// velocidade pelas curvas à frente (só para validar a física no estágio).
export function criarPiloto(est, opc = {}) {
  const muAsf = opc.muAsfalto ?? 0.6, muTerra = opc.muTerra ?? 0.42, aFreio = opc.aFreio ?? 3.5;
  const dica = { i: est.inicio }, solto = (i) => est.sup[i] !== 0 && est.sup[i] !== 4;        // (o paralelepípedo, 4, segura quase como o asfalto)
  return (carro) => {
    const p = est.progresso(carro.pos.x, carro.pos.z, dica);
    const v = Math.max(carro.velFrente, 1);
    const la = 4 + v * 0.45;
    const alvo = est.pontoCentral(p.s + la, 0);
    const dx = alvo.x - carro.pos.x, dz = alvo.z - carro.pos.z;
    const fx = carro.ex.x, fz = carro.ex.z;
    const lat = dx * -fz + dz * fx, lon = dx * fx + dz * fz;
    const alfa = Math.atan2(lat, lon);
    const delta = Math.atan2(2 * 2.52 * Math.sin(alfa), la);
    // corrige pelo giro que falta ou sobra (o pneu de terra anda sempre com deriva, e a conta
    // geométrica não sabe disso): vira mais quando o carro sai de frente e contra-esterça quando sai de traseira
    const giroAlvo = 2 * v * Math.sin(alfa) / la, giro = -carro.w.y;
    let corr = (opc.ganhoGiro ?? 0.3) * (giroAlvo - giro);
    // e antecipa: na terra o pneu só faz força lateral com bastante ângulo, então começa a virar
    // antes da curva, na medida da aceleração lateral que ela vai pedir
    const iA = Math.min(est.n - 1, Math.floor(p.s + v * 0.4));
    if (solto(iA)) corr += (opc.antecipa ?? 0.2) * v * v * est.kap[iA] / 9.81;
    carro.entrada.direcao = Math.max(-1, Math.min(1, (delta + corr) / carro.p.direcaoMax));
    let vMax = opc.vMax ?? 50;
    const i0 = Math.floor(p.s);
    for (let j = 0; j < 150; j += 3) {
      const ii = Math.min(est.n - 1, i0 + j);
      // no asfalto de inverno, conforme o que há em cima dele ali: neve, água ou nada
      const mu = solto(ii) ? muTerra : !est.inverno ? muAsf : (est.sup[ii] === 4 ? 0.9 : 1) * muAsf * (est.inverno.pista[ii] > 0.3 ? 0.5 : est.inverno.umido[ii] > 0.35 ? 0.72 : 0.92);
      const k = Math.abs(est.kap[ii]);
      const vj = Math.sqrt(mu * 9.81 / Math.max(k, 1e-4));
      vMax = Math.min(vMax, Math.sqrt(vj * vj + 2 * aFreio * j));
    }
    // salto: chega na velocidade boa (opc.vSalto, padrão 75 km/h)
    if (est.sSalto > 0) {
      const dist = est.sSalto - 5 - p.s;
      const vS = (opc.vSalto ?? 75) / 3.6;
      if (dist > -40 && dist < 200) vMax = Math.min(vMax, dist > 0 ? Math.sqrt(vS * vS + 2 * aFreio * dist) : vS);
    }
    const err = vMax - carro.velFrente;
    carro.entrada.acelerador = err > 0 ? Math.min(1, err * 0.35) : 0;
    // opc.dosar: alivia o acelerador com o volante virado, como o piloto faz na terra
    // (acelerador cheio em marcha baixa faz as rodas da frente patinarem e o carro sai reto)
    if (opc.dosar) carro.entrada.acelerador = Math.min(carro.entrada.acelerador, Math.max(0.2, 1 - 1.3 * Math.abs(carro.entrada.direcao)));
    carro.entrada.freio = err < -0.3 ? Math.min(0.62, -err * 0.3) : 0;
    carro.autoCambio();
    return p;
  };
}
