// Estágios da Grécia, do País de Gales, da Finlândia, da Argentina, da Nova Zelândia, do Colorado, de Portugal, da Islândia, da Suécia, da França e do Brasil. Os das estradas de verdade (dados/estagios/*.json) carregam rápido, têm o
// comprimento e a altitude da estrada real, terreno contínuo, e o piloto automático
// completa os dois sentidos; os gerados são só de terra. Rode com `node --test testes/*.test.js`
import test from 'node:test';
import assert from 'node:assert/strict';
import { novoCarro, ler } from './util.js';
import { criarPiloto } from './piloto.js';
import { Estagio } from '../js/estagio.js';
import { gerarNotas } from '../js/copiloto.js';
import { Visada } from '../js/visada.js';

const ESPERADO = {
  // comprimento (km) e faixa de altitude (m) das estradas reais
  loutraki: { km: 10.34, min: 270, max: 584 },
  elatia: { km: 11.55, min: 240, max: 721 },
  // aos 8,2 km a descida forte de pedra solta logo depois do alto pede entrar mais devagar que a conta do piloto
  cwmbiga: { km: 10.99, min: 306, max: 499, tema: 'gales', degrau: 1.4, piloto: { muTerra: 0.39 } },
  bidno: { km: 4.41, min: 314, max: 444, tema: 'gales' },
  ouninpohja: { km: 12.94, min: 120, max: 183, tema: 'gales' },
  condor: { degrau: 1.3, km: 15.97, min: 1442, max: 2151 },
  // relevo a laser: os barrancos medidos são mais em pé que os inventados
  whaanga: { km: 17.36, min: 9, max: 240, degrau: 1.4 },
  motu: { km: 14.81, min: 362, max: 641, degrau: 1.6 },
  pikes: { km: 19.62, min: 2859, max: 4289, degrau: 1.4 },
  fafe: { km: 11.15, min: 462, max: 740, degrau: 1.2 },
  // cristas cegas emendadas em curva: o piloto do teste, que não as vê, precisa de folga
  djupavatn: { km: 23.4, min: 27, max: 230, degrau: 1.4, piloto: { muTerra: 0.34, vMax: 30 } },
  // neve: o banco da beira conta como degrau
  vargasen: { km: 14.2, min: 188, max: 376, degrau: 1.35 },
  // paredão de calcário quase em pé e muros de arrimo
  orme: { km: 7.98, min: 5, max: 129, degrau: 9 },
  // garganta com viaduto, pontes de 25 m de altura e túnel; os grampos mais fechados são os de La Bollène e de Camp de Millo
  turini: { km: 15.5, min: 535, max: 1607, degrau: 60, raio: 5.4, piloto: { aFreio: 2 } },
  // serra de paralelepípedo e asfalto; o degrau é o da beira das pontes
  graciosa: { km: 16.74, min: 159, max: 904, degrau: 5.5 },
};

for (const [id, esp] of Object.entries(ESPERADO)) {
  test(`${id}: carrega, comprimento e altitude da estrada real, terreno contínuo`, async () => {
    const sup = await ler('dados/superficies.json');
    const D = await ler(`dados/estagios/${id}.json`);
    for (const invertido of [false, true]) {
      const t0 = performance.now();
      const est = new Estagio(0, sup, { real: D, invertido });
      assert.ok(performance.now() - t0 < 400, 'demorou para carregar');
      assert.ok(est.real && est.tema === (esp.tema || 'grecia'));
      const km = (est.fim - est.inicio) / 1000;
      assert.ok(Math.abs(km - esp.km) < 0.15, `${km} km`);
      let lo = Infinity, hi = -Infinity, rampa = 0, kmax = 0;
      for (let i = est.inicio; i <= est.fim; i++) {
        lo = Math.min(lo, est.py[i]); hi = Math.max(hi, est.py[i]);
        rampa = Math.max(rampa, Math.abs(est.py[i + 1] - est.py[i]));
        kmax = Math.max(kmax, Math.abs(est.kap[i]));
      }
      assert.ok(Math.abs(est.altitudeLargada + lo - esp.min) < 8, `mínima ${est.altitudeLargada + lo}`);
      assert.ok(Math.abs(est.altitudeLargada + hi - esp.max) < 8, `máxima ${est.altitudeLargada + hi}`);
      assert.ok(rampa < 0.19, `rampa ${rampa}`);
      assert.ok(1 / kmax > (esp.raio || 6.5), `raio ${1 / kmax}`);
      // terreno sem degraus: de 0,5 em 0,5 m para fora, dos dois lados
      let salto = 0;
      for (let i = est.inicio; i < est.fim; i += 37) {
        for (const lado of [-1, 1]) {
          let ant = est.alturaSD(i, 0, 0, false);
          for (let d = 0.5; d < 120; d += 0.5) {
            const y = est.alturaSD(i, 0, lado * d, false);
            salto = Math.max(salto, Math.abs(y - ant)); ant = y;
          }
        }
      }
      assert.ok(salto < (esp.degrau || 0.9), `degrau de ${salto} m em 0,5 m`);
      // pista: cascalho no meio, altura igual à da linha central
      const p = est.pontoCentral(est.inicio + 300, 0), out = {};
      est.consulta(p.x, p.z, { i: est.inicio + 300 }, out);
      assert.ok(est.inverno ? /^(asfalto|neve_pisada|paralelepipedo)/.test(out.sup) : est.piso ? out.sup === est.piso : out.sup === 'cascalho' || out.sup === 'cascalho_solto', out.sup);
      assert.ok(Math.abs(out.y - est.py[est.inicio + 300]) < 0.1);
    }
  });
}

for (const [id, invertido] of Object.keys(ESPERADO).flatMap((id) => [[id, false], [id, true]])) {
  test(`${id}${invertido ? ' invertido' : ''}: o piloto automático completa sem sair da estrada`, async () => {
    const sup = await ler('dados/superficies.json');
    const est = new Estagio(0, sup, { real: await ler(`dados/estagios/${id}.json`), invertido });
    const { carro } = await novoCarro();
    carro.colocar(est, est.inicio, 0);
    // até 119 km/h: as retas daqui passam disso, e o piloto de teste é simples
    // (freia reto e não corrige a traseira) para frear a 140 km/h em curva de terra
    const piloto = criarPiloto(est, { vMax: 33, ...ESPERADO[id].piloto });
    let fora = 0, terminou = false, k = 0;
    for (; k < 1500000; k++) {
      const p = piloto(carro);
      carro.passo(0.001, est);
      if (Math.abs(p.d) > est.larg[Math.floor(p.s)] / 2) fora++;
      if (p.s > est.fim) { terminou = true; break; }
    }
    assert.ok(terminou, `não terminou (parou em ${carro.pos.x.toFixed(0)}, ${carro.pos.z.toFixed(0)})`);
    assert.ok(fora < 1500, `fora ${fora} ms`);
    const media = (est.fim - est.inicio) / (k / 1000) * 3.6;
    assert.ok(media > 40, `média ${media} km/h`);
  });
}

test('relevo a laser: a inclinação medida da pista é a mesma nos dois sentidos, e as curvas são inclinadas para dentro', async () => {
  const sup = await ler('dados/superficies.json');
  for (const id of ['whaanga', 'motu', 'pikes']) {
    const D = await ler(`dados/estagios/${id}.json`);
    const ida = new Estagio(0, sup, { real: D }), volta = new Estagio(0, sup, { real: D, invertido: true });
    assert.ok(ida.laser && ida.casas.length > 0);
    let dentro = 0, curvas = 0;
    for (let i = ida.inicio; i < ida.fim; i += 7) {
      for (const d of [-2, 2]) assert.ok(Math.abs(ida.alturaSD(i, 0, d, false) - volta.alturaSD(volta.n - 1 - i, 0, -d, false)) < 1e-6);
      if (Math.abs(ida.kap[i]) > 1 / 60) { curvas++; if (ida.banco[i] * ida.kap[i] > 0) dentro++; }
    }
    assert.ok(dentro / curvas > 0.6, `${id}: ${dentro} de ${curvas} pontos de curva inclinados para dentro`);
  }
});

test('árvores e pedras do mapa: ficam perto da estrada e fora da pista', async () => {
  const sup = await ler('dados/superficies.json');
  for (const id of Object.keys(ESPERADO)) {
    const D = await ler(`dados/estagios/${id}.json`);
    for (const invertido of [false, true]) {
      const est = new Estagio(0, sup, { real: D, invertido });
      assert.ok(est.satelite.w > 5000 && (id === 'djupavatn' || est.arvores.n > 1000));       // (na península da Islândia não há árvore)
      for (const P of [est.arvores, est.rochas].filter(Boolean)) {
        const dica = { i: 0 };
        for (let q = 0; q < P.n; q += 13) {
          const { i, d } = est._localizar(P.x[q], P.z[q], dica);
          assert.ok(Math.abs(d) > est.larg[i] / 2 && Math.abs(d) < 160, `${id}: ponto ${q} a ${d} m do eixo`);
          assert.ok(P.v[q] > 0 && P.v[q] < 52);
        }
      }
    }
  }
});

test('El Cóndor: as formações de granito beiram a estrada, deixam a pista livre e param o carro', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/condor.json');
  for (const invertido of [false, true]) {
    const est = new Estagio(0, sup, { real: D, invertido });
    let comRocha = 0, total = 0;
    const batidas = [];
    for (let s = est.inicio; s < est.fim; s += 5) {
      const meia = est.larg[s] / 2;
      for (let d = -meia; d <= meia; d += 0.5) { const p = est.pontoCentral(s, d); assert.ok(est.penas.altura(p.x, p.z) < 0.1, `rocha na pista em ${s}`); }
      let perto = 0;
      for (const lado of [-1, 1]) for (let d = meia + 1; d < 15; d++) {
        const p = est.pontoCentral(s, lado * d);
        if (est.penas.altura(p.x, p.z) > 1) { if (d < 8 && !perto) batidas.push([s, lado]); perto = 1; }
      }
      comRocha += perto; total++;
    }
    assert.ok(comRocha / total > 0.25, `rocha à beira em ${comRocha} de ${total} pontos`);
    for (let k = 0; k < 6; k++) {
      const [s, lado] = batidas[Math.floor((k + 0.5) / 6 * batidas.length)], { carro } = await novoCarro();
      carro.colocar(est, s - 6, 0);
      const a = Math.atan2(est.tz[s], est.tx[s]) + lado * 0.6;
      carro.vel.x = Math.cos(a) * 25; carro.vel.z = Math.sin(a) * 25; carro.entrada.freio = 0.5;
      for (let q = 0; q < 3000; q++) {
        carro.passo(0.001, est);
        assert.ok(Number.isFinite(carro.pos.x) && carro.velocidade < 32, `batida em ${s}: ${carro.velocidade} m/s`);
        const y = est.altura(carro.pos.x, carro.pos.z, { i: s });
        assert.ok(carro.pos.y > y - 0.6 && carro.pos.y < y + 9, `batida em ${s}: carro a ${carro.pos.y - y} m do chão`);
      }
    }
  }
});

test('El Cóndor: as pontes são estreitas, têm o arroio embaixo e a torre de pedra para o carro', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/condor.json');
  for (const invertido of [false, true]) {
    const est = new Estagio(0, sup, { real: D, invertido });
    assert.equal(est.pontes.length, 4);
    for (const [a, b] of est.pontes) {
      const s = Math.round((a + b) / 2), meia = est.larg[s] / 2;
      assert.ok(meia > 1.6 && meia < 1.9, `piso de ${2 * meia} m`);
      assert.ok(est.larg[a - 16] > 5, 'a estrada volta à largura de antes');
      for (const lado of [1, -1]) {
        const p = est.pontoCentral(s, lado * (meia + 6));
        assert.ok(est.alturaSD(s, 0, lado * (meia + 6), false) < est.py[s] - 2.5, 'o arroio fica embaixo');
        const { carro } = await novoCarro();
        carro.colocar(est, a - 9, lado * (meia + 0.5));
        carro.vel.x = est.tx[a - 9] * 18; carro.vel.z = est.tz[a - 9] * 18;
        for (let q = 0; q < 2500; q++) {
          carro.passo(0.001, est);
          assert.ok(Number.isFinite(carro.pos.x) && carro.velocidade < 26, `torre em ${a}: ${carro.velocidade} m/s`);
        }
        assert.ok(p && carro.velocidade < 13, `a torre em ${a} não segurou: ${carro.velocidade} m/s`);
        // sair de lado no meio do vão: passa a guia e cai no arroio, sem ganhar velocidade do nada
        const c2 = (await novoCarro()).carro, rumo = Math.atan2(est.tz[a + 3], est.tx[a + 3]) + lado * 0.25;
        c2.colocar(est, a + 3, 0); c2.vel.x = Math.cos(rumo) * 22; c2.vel.z = Math.sin(rumo) * 22;
        for (let q = 0; q < 2500; q++) { c2.passo(0.001, est); assert.ok(Number.isFinite(c2.pos.x) && c2.velocidade < 24 && c2.vel.y < 8, `queda em ${a}: ${c2.velocidade} m/s, ${c2.vel.y} m/s para cima`); }
      }
    }
  }
});

test('Gales e Finlândia: a valeta medida pelo laser está lá, e a mata do mapa em volta da estrada', async () => {
  const sup = await ler('dados/superficies.json');
  for (const id of ['cwmbiga', 'bidno', 'ouninpohja']) {
    const est = new Estagio(0, sup, { real: await ler(`dados/estagios/${id}.json`) });
    let comVala = 0, mata = 0, total = 0;
    for (let i = est.inicio; i < est.fim; i += 10) {
      for (const lado of [-1, 1]) {
        const borda = est.larg[i] / 2 + est.acost[i], f = (lado > 0 ? est.valaD : est.valaE)[i];
        const h = (e) => est.alturaSD(i, 0, lado * (borda + e), false), fundo = h(4.5) - Math.min(h(1), h(2));
        if (f > 0.95) { comVala++; assert.ok(fundo > 0.05, `valeta de ${fundo} m em ${i}`); }
        const x = est.px[i] - est.tz[i] * lado * 60, z = est.pz[i] + est.tx[i] * lado * 60;
        if (est.naMata(x, z)) mata++;
        total++;
      }
    }
    assert.ok(est.vala.medida && comVala / total > 0.2, `valeta em ${comVala} de ${total}`);
    assert.ok(mata / total > 0.25, `mata em ${mata} de ${total}`);   // o mapa de copa mostra os talhões cortados
  }
});

test('Whaanga: costa do laser, com a grade de 20 m colada na de 60 m, o mar a oeste e a mata no lugar', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/whaanga.json');
  const est = new Estagio(0, sup, { real: D }), R = est.relevo, F = R.fino, mar = est.nivelMar;
  assert.ok(F && F.passo === 20 && F.blocos.length > 30 && F.blocos.length < 60, `${F?.blocos.length} quadros finos`);
  assert.ok(D.visual === 'whaanga' && est.mar.fundo.every((c) => c > 0 && c < 0.5), 'cor do mar aberto');
  // a grade fina cobre a estrada toda e, nos pontos que divide com a de 60 m, as duas quase concordam
  for (let i = est.inicio; i < est.fim; i += 50) assert.ok(!Number.isNaN(est.alturaFina(est.px[i], est.pz[i])), `sem grade fina em ${i}`);
  let soma = 0, n = 0, pior = 0;
  const r = Math.round(R.passo / F.passo);
  for (const b of F.blocos) for (let l = 0; l <= F.quadro; l++) for (let c = 0; c <= F.quadro; c++) {
    const y60 = R.dm[(b.bz * F.quadro + l) * R.nx + b.bx * F.quadro + c] / 10, y20 = b.h[l * r * (F.lado + 1) + c * r];
    if (y60 <= mar + 0.5 || y20 <= mar + 0.5) continue;
    soma += Math.abs(y60 - y20); n++; pior = Math.max(pior, Math.abs(y60 - y20));
  }
  assert.ok(n > 5000 && soma / n < 3 && pior < 30, `diferença média ${soma / n} m, pior ${pior} m`);
  // longe da pista a faixa detalhada segue a grade fina: não sobra parede na emenda
  let emenda = 0;
  for (let i = est.inicio; i < est.fim; i += 41) for (const d of [-110, -70, 70, 110]) {
    const p = est.pontoCentral(i, d);
    emenda = Math.max(emenda, Math.abs(est.alturaSD(i, 0, d, false) - est.alturaFina(p.x, p.z)));
  }
  assert.ok(emenda < 0.5, `emenda de ${emenda} m entre a faixa e o relevo`);
  // o mar de Tasman fica a oeste: 2 km para lá do meio do percurso é água, para o outro lado é o Karioi
  const m = Math.round((est.inicio + est.fim) / 2), h = (x, z) => R.dm[Math.round((z - R.z0) / R.passo) * R.nx + Math.round((x - R.x0) / R.passo)] / 10;
  assert.ok(h(est.px[m] - 2000, est.pz[m]) <= mar + 0.5, 'devia ser mar a oeste');
  assert.ok(h(est.px[m] + 2500, est.pz[m]) > est.py[m] + 100, 'devia ser o monte a leste');
  // árvores do laser: muitas, a maioria em mata fechada, de altura plausível
  let naMata = 0, alt = 0;
  for (let q = 0; q < est.arvores.n; q++) { alt += est.arvores.v[q]; if (est.naMata(est.arvores.x[q], est.arvores.z[q])) naMata++; }
  assert.ok(est.arvores.n > 30000 && est.arvores.n < 60000, `${est.arvores.n} árvores`);
  assert.ok(naMata / est.arvores.n > 0.6 && alt / est.arvores.n > 5 && alt / est.arvores.n < 14, `${naMata / est.arvores.n} na mata, média ${alt / est.arvores.n} m`);
  for (const [x, z] of [[est.px[m], est.pz[m]], [est.px[m] - 3000, est.pz[m]]]) { const v = est.mataSuave(x, z); assert.ok(v >= 0 && v <= 1); }
});

test('Pikes Peak: relevo ao redor do laser, mata alta embaixo e a neve de junho só no alto', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/pikes.json');
  const ida = new Estagio(0, sup, { real: D }), volta = new Estagio(0, sup, { real: D, invertido: true }), F = ida.relevo.fino, N = ida.neve;
  assert.ok(/laser do USGS/.test(D.fonte) && !/Copernicus DEM/.test(D.fonte), D.fonte);
  // a grade fina cobre a estrada toda e a faixa detalhada emenda nela
  assert.ok(F && F.passo === 20 && F.blocos.length > 30 && F.blocos.length < 70, `${F?.blocos.length} quadros finos`);
  let emenda = 0;
  for (let i = ida.inicio; i < ida.fim; i += 41) {
    assert.ok(!Number.isNaN(ida.alturaFina(ida.px[i], ida.pz[i])), `sem grade fina em ${i}`);
    for (const d of [-110, -70, 70, 110]) { const p = ida.pontoCentral(i, d); emenda = Math.max(emenda, Math.abs(ida.alturaSD(i, 0, d, false) - ida.alturaFina(p.x, p.z))); }
  }
  assert.ok(emenda < 0.5, `emenda de ${emenda} m entre a faixa e o relevo`);
  // árvores com a altura do mapa de copa acertada pelo laser: mata de uns 12 m, não de 5
  let alt = 0;
  for (let q = 0; q < ida.arvores.n; q++) alt += ida.arvores.v[q];
  assert.ok(alt / ida.arvores.n > 9 && alt / ida.arvores.n < 16, `média ${alt / ida.arvores.n} m`);
  // neve: o mapa abre inteiro, vale igual nos dois sentidos, e junto da estrada só há neve acima dos 3.600 m
  assert.ok(N && N.passo === 10 && N.g.length === N.nc * N.nl && N.g.some((v) => v > 200));
  let baixo = 0, alto = 0;
  for (let i = ida.inicio; i < ida.fim; i += 5) for (const d of [-40, -15, 15, 40]) {
    const p = ida.pontoCentral(i, d), v = ida.neveEm(p.x, p.z);
    assert.equal(v, volta.neveEm(p.x, p.z));
    if (v > 0.3) { if (ida.altitudeLargada + ida.py[i] < 3600) baixo++; else alto++; }
  }
  assert.ok(baixo === 0 && alto > 30, `${baixo} pontos de neve abaixo de 3.600 m, ${alto} acima`);
  assert.equal(new Estagio(0, sup, { real: await ler('dados/estagios/whaanga.json') }).neveEm(0, 0), 0);
});

test('Fafe: asfalto só no Confurco, na aldeia e na largada, e o carro voa nos três saltos e cai de pé', async (t) => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/fafe.json');
  for (const invertido of [false, true]) {
    const est = new Estagio(0, sup, { real: D, invertido });
    const troca = (s) => (invertido ? est.n - 1 - s : s);
    let asfalto = 0;
    for (let i = est.inicio; i < est.fim; i++) if (est.sup[i] === 0) { asfalto++; const s = troca(i); assert.ok(D.asfalto.some(([a, b]) => s >= a - 2 && s <= b + 2), `asfalto em ${s}`); }
    assert.ok(asfalto > 320 && asfalto < 380, `${asfalto} m de asfalto`);
    assert.equal(est.saltos.length, 3);
    for (const s of est.saltos) {
      assert.ok(!(est.cristas || []).some((c) => Math.abs(c - s) < 60), 'o salto não é também uma crista');
      const { carro } = await novoCarro(); carro.colocar(est, s - 170, 0);
      const i = s - 170; carro.vel.x = est.tx[i] * 22; carro.vel.z = est.tz[i] * 22;
      const piloto = criarPiloto(est, { vMax: 100 / 3.6 });
      let noAr = 0, maior = 0;
      for (let k = 0; k < 14000; k++) {
        const p = piloto(carro); carro.passo(0.001, est);
        noAr = carro.rodas.some((r) => r.contato) ? 0 : noAr + 1; maior = Math.max(maior, noAr);
        assert.ok(carro.ey.y > 0.5, `tombou depois do salto em ${s}`);
        if (p.s > s + 90) break;
      }
      t.diagnostic(`${invertido ? 'volta' : 'ida'}, salto em ${s}: ${maior} ms no ar`);
      assert.ok(maior > 150, `salto em ${s}: só ${maior} ms no ar`);
    }
  }
});

test('Djúpavatn: os lagos no nível medido, com o chão do fundo abaixo da água, o mar ao sul e o musgo do satélite', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/djupavatn.json');
  for (const invertido of [false, true]) {
    const est = new Estagio(0, sup, { real: D, invertido });
    assert.equal(est.lagos.length, D.lagos.length);
    const dentro = (x, z, p) => { let c = false; for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) if ((p[k + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[k]) * (z - p[k + 1]) / (p[j + 1] - p[k + 1]) + p[k]) c = !c; return c; };
    let molhados = 0, secos = 0;       // (a margem do mapa passa um pouco por cima do aterro: ali o chão tapa a água)
    for (let i = est.inicio; i < est.fim; i += 11) {
      const c = est.pontoCentral(i, 0); assert.ok(!est.lagos.some((L) => dentro(c.x, c.z, L.p)), `estrada dentro do lago em ${i}`);
      for (const lado of [-1, 1]) for (let d = 6; d < Math.min(70, est.folgaLado(i, lado)); d += 4) {
        const q = est.pontoCentral(i, lado * d), L = est.lagos.find((l) => dentro(q.x, q.z, l.p));
        if (!L) continue;
        assert.ok(L.nivel < est.py[i] - 0.5, `água na altura da estrada em ${i}`);
        if (est.alturaSD(i, 0, lado * d, false) < L.nivel) molhados++; else secos++;
      }
    }
    assert.ok(molhados > 100 && secos < 0.3 * molhados, `lago perto da estrada: ${molhados} pontos com água, ${secos} secos`);
    // cobertura do chão: musgo e capim em boa parte, e sempre entre 0 e 1
    let musgo = 0, verde = 0, n = 0;
    for (let i = est.inicio; i < est.fim; i += 23) for (const d of [-40, -15, 15, 40]) { const [a, b] = est.cobre(i, d); assert.ok(a >= 0 && b >= 0 && a <= 1 && b <= 1); musgo += a; verde += b; n++; }
    assert.ok(musgo / n > 0.2 && verde / n > 0.1 && (musgo + verde) / n < 0.95, `musgo ${musgo / n}, capim ${verde / n}`);
    // o mar fica do lado do sul (z cresce para o sul), abaixo de tudo
    const R = est.relevo; let sul = 0, norte = 0;
    for (let gx = 0; gx < R.nx; gx++) { if (R.dm[(R.nz - 1) * R.nx + gx] / 10 <= est.nivelMar + 0.5) sul++; if (R.dm[gx] / 10 <= est.nivelMar + 0.5) norte++; }
    assert.ok(sul > R.nx * 0.5 && norte < R.nx * 0.1, `mar: ${sul} pontos ao sul, ${norte} ao norte`);
  }
});

// Joga o carro contra a parede de um lado: até onde o meio dele passa da face (negativo: ficou do lado da pista) e a que altura chega
async function bate(est, S, lado, v, ang) {
  const { carro: c } = await novoCarro(); c.colocar(est, S, 0);
  const h = lado * ang * Math.PI / 180, cy = Math.cos(-h / 2), sy = Math.sin(-h / 2), q = { ...c.q }, tx = est.tx[S], tz = est.tz[S], ch = Math.cos(h), sh = Math.sin(h);
  Object.assign(c.q, { x: q.x * cy - q.z * sy, y: q.w * sy + q.y * cy, z: q.x * sy + q.z * cy, w: q.w * cy - q.y * sy });
  c.vel.x = v * (tx * ch - tz * sh); c.vel.z = v * (tz * ch + tx * sh); for (const r of c.rodas) r.omega = v / 0.32;
  const M = lado > 0 ? est.muro.d : est.muro.e, dc = { i: S }; let entrou = -9, alto = 0;
  for (let k = 0; k < 2500; k++) {
    c.passo(0.001, est); const L = est._localizar(c.pos.x, c.pos.z, dc);
    if (M.h[L.i] > 0) entrou = Math.max(entrou, lado * L.d - M.o[L.i]);
    alto = Math.max(alto, c.pos.y - est.alturaSD(L.i, L.u, L.d, false));
  }
  return { entrou, alto };
}

test('Great Orme: o muro, as grades e os blocos seguram o carro sem jogá-lo para o alto, e o mar fica do lado certo', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/orme.json');
  assert.ok(/Welsh Government/.test(D.fonte) && /Natural Resources Wales/.test(D.fonte), D.fonte);
  const ida = new Estagio(0, sup, { real: D }), volta = new Estagio(0, sup, { real: D, invertido: true });
  assert.equal(ida.piso, 'asfalto');
  // na Marine Drive o chão cai para o mar à esquerda e sobe no paredão à direita; na volta, o contrário
  let certos = 0, total = 0;
  for (let S = 1200; S < 6600; S += 50) for (const [est, i, l] of [[ida, S, 1], [volta, volta.n - 1 - S, -1]]) {
    total++; if (est.alturaSD(i, 0, 30 * l, false) > est.alturaSD(i, 0, -30 * l, false) + 5) certos++;
  }
  assert.ok(certos / total > 0.95, `${certos} de ${total}`);
  // os prédios ficam fora da pista e do muro
  const dica = { i: 0 };
  for (const q of ida.predios) for (let k = 4; k < q.length; k += 2) {
    const L = ida._localizar(q[k], q[k + 1], dica); assert.ok(Math.abs(L.d) > ida.larg[L.i] / 2 + 0.1, `prédio a ${L.d} m do eixo em ${L.i}`);
  }
  // batidas de lado: Marine Drive, arrimo baixo, grade da praia, balas de feno e blocos de concreto
  for (const [S, lado, v, ang] of [[2000, -1, 35, 12], [4600, -1, 30, 25], [2900, 1, 25, 8], [7350, -1, 35, 12], [7745, 1, 35, 12], [7850, 1, 35, 12], [8000, -1, 30, 25]]) {
    const { entrou, alto } = await bate(ida, S, lado, v, ang);
    assert.ok(entrou < -0.3 && alto < 2.6, `em ${S} (${lado}) o meio do carro chegou a ${entrou.toFixed(2)} m do muro e a ${alto.toFixed(1)} m de altura`);
  }
});

test('Col de Turini: seco embaixo, neve em cima, túnel por dentro do morro, casas fora da pista, e as paredes seguram o carro', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/turini.json');
  assert.ok(/IGN/.test(D.fonte) && /Licence Ouverte/.test(D.fonte), D.fonte);
  const ida = new Estagio(0, sup, { real: D }), volta = new Estagio(0, sup, { real: D, invertido: true });
  // o piso muda com a altitude e é o mesmo nos dois sentidos
  const conta = (est, a, b, espelho) => { const C = {}; let n = 0; for (let S = a; S < b; S += 5) for (const d of [-1.5, 0, 1.5]) { const i = espelho ? est.n - 1 - S : S, p = est.pontoCentral(i, espelho ? -d : d), o = {}; est.consulta(p.x, p.z, { i }, o); C[o.sup] = (C[o.sup] || 0) + 1; n++; } return Object.fromEntries(Object.entries(C).map(([k, v]) => [k, v / n])); };
  for (const [est, espelho] of [[ida, false], [volta, true]]) {
    const baixo = conta(est, 200, 2500, espelho), meio = conta(est, 10200, 12800, espelho), alto = conta(est, 14600, 15600, espelho);
    assert.ok(baixo.asfalto > 0.9, JSON.stringify(baixo)); assert.ok(meio.asfalto_molhado > 0.7, JSON.stringify(meio)); assert.ok(alto.neve_pisada > 0.8, JSON.stringify(alto));
  }
  const avisos = gerarNotas(ida).filter((n) => n.tipoNota === 'superficie').map((n) => n.texto), naVolta = gerarNotas(volta).filter((n) => n.tipoNota === 'superficie').map((n) => n.texto);
  assert.ok(avisos[0] === 'WET' && avisos[avisos.length - 1] === 'SNOW' && naVolta[0] === 'SNOW' && naVolta[naVolta.length - 1] === 'DRY', `${avisos} / ${naVolta}`);
  // no túnel a roda anda na pista e o morro passa por cima
  for (const est of [ida, volta]) { const i = Math.round((est.tunel.a + est.tunel.b) / 2); assert.ok(Math.abs(est.alturaSD(i, 0, 0, false) - est.py[i]) < 0.1 && est.alturaVista(i, 0, 0) > est.py[i] + 8, 'túnel'); }
  assert.ok(ida.predios.length > 150 && ida.telhados.length === 8 * ida.predios.length);
  for (const q of ida.predios) for (let k = 4; k < q.length; k += 2) {
    let perto = 1e9, onde = 0; for (let i = 0; i < ida.n; i++) { const d = Math.hypot(ida.px[i] - q[k], ida.pz[i] - q[k + 1]); if (d < perto) { perto = d; onde = i; } }
    assert.ok(perto > ida.larg[onde] / 2 + 0.1, `casa a ${perto.toFixed(1)} m do eixo em ${onde}`);
  }
  // batidas de lado: parapeito, defensas de metal e de madeira, arrimo, túnel e a grade do Pont du Véséou
  for (const [S, lado, v, ang] of [[5700, 1, 30, 25], [6500, 1, 35, 12], [7900, -1, 30, 25], [11100, -1, 30, 25], [5420, -1, 30, 25], [5285, 1, 25, 8], [5285, -1, 30, 25], [2225, 1, 12, 30]]) {
    const r = await bate(ida, S, lado, v, ang); assert.ok(r.entrou < -0.3 && r.alto < 2.6, `em ${S} (${lado}) o meio do carro chegou a ${r.entrou.toFixed(2)} m da parede e a ${r.alto.toFixed(1)} m de altura`);
  }
});

test('Estrada da Graciosa: paralelepípedo e asfalto no lugar, seco e molhado, rios por baixo das pontes, muretas que seguram o carro', async () => {
  const sup = await ler('dados/superficies.json'), pneus = await ler('dados/pneus.json'), D = await ler('dados/estagios/graciosa.json');
  assert.ok(/Meta e World Resources Institute/.test(D.fonte) && /ANADEM/.test(D.fonte) && /Copernicus/.test(D.fonte), D.fonte);
  const ida = new Estagio(0, sup, { real: D }), volta = new Estagio(0, sup, { real: D, invertido: true }), vistos = new Set();
  for (const est of [ida, volta]) for (let S = 20; S < est.n - 20; S += 7) for (const d of [-1.8, 0, 1.8]) {
    const i = est === volta ? est.n - 1 - S : S, p = est.pontoCentral(i, d), o = {}; est.consulta(p.x, p.z, { i }, o); vistos.add(o.sup);
    if (D.pedra.some(([a, b]) => S > a + 3 && S < b - 3)) assert.ok(/^paralelepipedo/.test(o.sup), `${o.sup} em ${S}`); else if (!D.pedra.some(([a, b]) => S > a - 3 && S < b + 3)) assert.ok(/^asfalto/.test(o.sup), `${o.sup} em ${S}`);
  }
  assert.deepEqual([...vistos].sort(), ['asfalto', 'asfalto_molhado', 'paralelepipedo', 'paralelepipedo_molhado']);
  // cada piso existe na física, para todos os pneus, e a pedra segura menos que o asfalto, ainda mais molhada
  for (const nome of vistos) { assert.ok(sup[nome], nome); for (const [id, P] of Object.entries(pneus).filter(([, P]) => P?.superficies)) assert.ok(P.superficies[nome], `${id} não conhece ${nome}`); }
  // o copiloto avisa a troca de piso, na ordem de quem passa, e não fala de neve
  for (const est of [ida, volta]) assert.deepEqual(gerarNotas(est).filter((n) => n.tipoNota === 'superficie').map((n) => n.texto), ['COBBLES', 'TARMAC', 'COBBLES', 'TARMAC']);
  // sobe do pé da serra ao planalto
  assert.ok(ida.py[ida.fim] - ida.py[ida.inicio] > 650);
  // debaixo de cada ponte o rio corre abaixo da pista, e o chão ao lado dela também
  const { portal, pontes } = D.marcos; assert.equal(Object.keys(pontes).length, 6); assert.ok(portal > ida.inicio && portal < ida.fim && ida.larg[portal] > 4.6);
  for (const [nome, [a, b]] of Object.entries(pontes)) {
    const m = Math.round((a + b) / 2), rio = D.rios.find((r) => r.nome === nome); let agua = Infinity, perto = 1e9; for (let k = 0; k < rio.p.length; k += 3) { const d = Math.hypot(rio.p[k] - ida.px[m], rio.p[k + 2] - ida.pz[m]); if (d < perto) { perto = d; agua = rio.p[k + 1]; } }
    assert.ok(perto < 12 && agua < ida.py[m] - 1.8, `${nome}: água a ${(ida.py[m] - agua).toFixed(1)} m da pista, a ${perto.toFixed(0)} m`);
    const vao = [1, -1].map((lado) => ida.py[m] - ida.alturaSD(m, 0, lado * (ida.larg[m] / 2 + 1), false)); assert.ok(Math.max(...vao) > 2 && (b - a < 12 || Math.min(...vao) > 2), `${nome}: vão de ${vao.map((v) => v.toFixed(1))} m`);        // (nos grotões a água chega pela encosta)
  }
  // batidas de lado: muretas de pedra e defensas de metal
  for (const [S, lado, v, ang] of [[4300, 1, 25, 25], [4900, 1, 30, 15], [6000, -1, 25, 25], [3400, -1, 25, 20], [8430, 1, 30, 20], [8870, 1, 25, 25]]) {
    const r = await bate(ida, S, lado, v, ang); assert.ok(r.entrou > -9 && r.entrou < -0.3 && r.alto < 2.6, `em ${S} (${lado}) o meio do carro chegou a ${r.entrou.toFixed(2)} m da mureta e a ${r.alto.toFixed(1)} m de altura`);
  }
});

test('Estrada da Graciosa: planta nenhuma tampa a pista de quem vem, no capô e na câmera de trás', async () => {
  const sup = await ler('dados/superficies.json'), D = await ler('dados/estagios/graciosa.json');
  for (const invertido of [false, true]) {
    const est = new Estagio(0, sup, { real: D, invertido }), v = new Visada(est), dica = { i: 0 }; let linhas = 0, passam = 0, retas = 0;
    for (let s = est.inicio + 10; s < est.fim - 90; s += 7) for (const [tras, h, ate] of [[0, 1.08, 30], [5.6, 2.2, 45]]) {
      // uma linha dos olhos até o meio da pista adiante: se o barranco a deixa passar, a planta mais alta que cabe em cada ponto fica abaixo dela
      const a = s + ate, x0 = est.px[s] - est.tx[s] * tras, z0 = est.pz[s] - est.tz[s] * tras, y0 = est.py[s] + h, vx = est.px[a] - x0, vz = est.pz[a] - z0, vy = est.py[a] + 0.3 - y0, pontos = [];
      if (vx * est.tx[s] + vz * est.tz[s] < 0.75 * Math.hypot(vx, vz)) continue;
      dica.i = s; let livre = true;
      for (let t = 0.12; t < 0.9 && livre; t += 0.04) {
        const { i, u, d } = est._localizar(x0 + vx * t, z0 + vz * t, dica); if (Math.abs(d) < est.larg[i] / 2 + 0.5) continue;
        const chao = est.alturaVista(i, u, d), y = y0 + vy * t; if (chao > y - 0.15) livre = false; else pontos.push([i, d, chao, y]);
      }
      if (!livre || !pontos.length) continue;
      linhas++; if (pontos.some(([i, d, chao, y]) => chao + v.cabe(i, d, chao, 5, 0.15) > y + 0.5)) passam++;
    }
    // (sobram as que atravessam um cotovelo e olham para o outro braço dele)
    assert.ok(linhas > 150 && passam < 0.02 * linhas, `${passam} de ${linhas} linhas de visão ficam tampadas`);
    // na reta nada é baixado; e uma árvore de copa alta fica, mesmo por dentro da curva
    for (let i = est.inicio + 100; i < est.fim - 150; i += 11) {
      let k = 0; for (let j = i - 10; j < i + 140; j += 5) k = Math.max(k, Math.abs(est.kap[j])); const hw = est.larg[i] / 2;
      if (k < 1 / 1500) { retas++; for (const l of [1, -1]) assert.equal(v.cabe(i, l * (hw + 3), est.py[i], 4, 0.4), 4); }
    }
    assert.ok(retas > 5, `${retas} pontos em reta`);
    for (let i = est.inicio + 100; i < est.fim - 100; i += 53) for (const l of [1, -1]) assert.equal(v.cabe(i, l * (est.larg[i] / 2 + 4), est.py[i], 15, 0.2, 0.66), 15);
  }
});

test('Grécia gerada: só terra, uns 4,6 km, e o piloto automático termina sem sair da estrada', async () => {
  const sup = await ler('dados/superficies.json');
  for (const semente of [2, 7]) {
    const t0 = performance.now();
    const est = new Estagio(semente, sup, { tema: 'grecia' });
    assert.ok(performance.now() - t0 < 400, 'demorou para gerar');
    assert.ok(!est.real && est.tema === 'grecia');
    assert.ok(est.n > 4300 && est.n < 5000, `n ${est.n}`);
    for (let i = est.inicio; i < est.fim; i++) assert.notEqual(est.sup[i], 0, `asfalto em ${i}`);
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
    assert.ok(terminou, `semente ${semente}: não terminou`);
    assert.ok(fora < 500, `semente ${semente}: fora ${fora} ms`);
  }
});
