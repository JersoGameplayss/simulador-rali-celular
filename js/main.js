// Laço principal: lê a entrada uma vez por quadro, roda a física em passos
// fixos de 1 ms (cerca de 17 por quadro a 60 quadros/s), desenha e atualiza o
// painel. Também cuida das telas (menu, contagem, pausa, chegada).

import { carregarTudo, carregarCarro, CARROS } from './dados.js';
import { montarParametros, Carro } from './fisica/carro.js';
import { Estagio } from './estagio.js';
import { Imagem, NOMES_CAMERA } from './imagem.js';
import { Entrada } from './entrada.js';
import { Som } from './som.js';
import { Telemetria } from './telemetria.js';
import { gerarNotas, Copiloto } from './copiloto.js';
import { Giro } from './giro.js';

{
  const $ = (id) => document.getElementById(id);
  const DT = 0.001;
  const CHAVE = 'rali-ajustes-v1';
  const PADRAO = {
    cambio: 'manual', direcao: 'giro', camera: 0, voz: 1, antecedencia: 4.5, zona: 0.06, linear: 1.4, reducao: 0.45,
    escorregamento: 1, telemetria: 0, qualidade: 1.5, volume: 0.8, semente: 1, regiao: 'misto',
    estrada: 'loutraki', invertido: 0, nivelar: 1, pedal: 'altura', sensibilidade: 1, carro: 'impreza_s3',
  };
  const temToque = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  let aj = { ...PADRAO };
  let dados = null, params = null, imagem = null, downloads = null;
  const entrada = new Entrada();
  const giro = new Giro();
  entrada.giro = giro;
  const som = new Som();
  const telemetria = new Telemetria();
  const jogo = {
    estado: 'carregando', est: null, carro: null, notas: [], copiloto: null,
    tempo: 0, acumulador: 0, passos: 0, recolocacoes: 0, contagem: 0, s: 0, d: 0, dica: { i: 0 },
    preso: 0, antes: 0, msFisica: 0, fps: 60, hudT: 0, notasChave: '', chegadaT: 0, tempoFinal: 0,
    velMax: 0,
  };

  const erro = (msg) => { const e = $('erro'); e.hidden = false; e.textContent = msg; };
  addEventListener('error', (e) => erro('Erro: ' + (e.message || e.error)));
  addEventListener('unhandledrejection', (e) => erro('Erro: ' + (e.reason?.message || e.reason)));

  // ---------- ajustes ----------
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(aj)); } catch { /* sem armazenamento */ }
  }
  function carregarAjustes(hot) {
    let guardado = {};
    try { guardado = JSON.parse(localStorage.getItem(CHAVE) || '{}'); } catch { guardado = {}; }
    aj = { ...PADRAO, ...guardado, ...(hot?.aj || {}) };
    // a força do dedo (o iPhone não mede) virou o pedal deslizando
    if (aj.pedal === 'forca') aj.pedal = 'deslizar';
    if (aj.pedal !== 'deslizar') aj.pedal = 'altura';
    for (const k of ['forcaMin', 'forcaMax', 'forcaAperto', 'forcaApertoV']) delete aj[k];
  }
  const CAMPOS_AJ = {
    'op-cambio': ['cambio', String], 'op-direcao': ['direcao', String], 'op-pedal': ['pedal', String],
    'op-sensibilidade': ['sensibilidade', Number],
    'op-camera': ['camera', Number], 'op-voz': ['voz', Number],
    'op-antecedencia': ['antecedencia', Number], 'op-zona': ['zona', Number], 'op-linear': ['linear', Number],
    'op-reducao': ['reducao', Number], 'op-escorregamento': ['escorregamento', Number],
    'op-telemetria': ['telemetria', Number], 'op-qualidade': ['qualidade', Number], 'op-volume': ['volume', Number],
  };
  function mostrarAjustes() {
    for (const [id, [k]] of Object.entries(CAMPOS_AJ)) $(id).value = String(aj[k]);
    $('semente').value = String(aj.semente);
  }
  function aplicarAjustes() {
    entrada.op.zonaMorta = aj.zona;
    entrada.op.linearidade = aj.linear;
    entrada.op.reducaoVelocidade = aj.reducao;
    entrada.modoDirecao = aj.direcao;
    entrada.pedal = aj.pedal;
    entrada.sensibilidadeGiro = aj.sensibilidade;
    for (const b of document.querySelectorAll('[data-deslizar]')) b.setAttribute('aria-pressed', String(aj.pedal === 'deslizar'));
    $('b-marchas').hidden = aj.cambio === 'auto';
    if (jogo.carro) jogo.carro.blipNaReducao = aj.cambio === 'auto';
    for (const b of document.querySelectorAll('[data-cambio]')) b.setAttribute('aria-checked', String(b.dataset.cambio === aj.cambio));
    for (const b of document.querySelectorAll('[data-regiao]')) b.setAttribute('aria-checked', String(b.dataset.regiao === aj.regiao));
    for (const b of document.querySelectorAll('[data-carro]')) b.setAttribute('aria-checked', String(b.dataset.carro === aj.carro));
    for (const b of document.querySelectorAll('[data-estrada]')) b.setAttribute('aria-checked', String(b.dataset.estrada === aj.estrada));
    for (const b of document.querySelectorAll('[data-nivelar]')) b.setAttribute('aria-pressed', String(!!aj.nivelar));
    $('invertido').checked = !!aj.invertido;
    $('linha-estrada').hidden = aj.regiao !== 'grecia';
    $('invertido').parentElement.hidden = aj.estrada === 'gerado';
    $('linha-semente').hidden = aj.regiao === 'grecia' && aj.estrada !== 'gerado';
    $('b-centro').hidden = aj.direcao !== 'giro' && !aj.nivelar;
    som.definirVolume(aj.volume);
    if (imagem) { imagem.modoCamera = aj.camera; imagem.definirQualidade(aj.qualidade); }
    document.body.classList.toggle('cabine', aj.camera === 2);
    if (jogo.copiloto) { jogo.copiloto.voz = !!aj.voz; jogo.copiloto.antecedencia = aj.antecedencia; }
    $('escorregamento').hidden = !aj.escorregamento;
    $('telemetria-tela').hidden = !aj.telemetria;
  }
  for (const [id, [k, tipo]] of Object.entries(CAMPOS_AJ)) {
    $(id).addEventListener('change', () => { aj[k] = tipo($(id).value); aplicarAjustes(); salvar(); });
    $(id).addEventListener('input', () => { aj[k] = tipo($(id).value); aplicarAjustes(); });
  }
  // pedal deslizando liga e desliga (menu e pausa); desligado, vale a altura do dedo
  for (const b of document.querySelectorAll('[data-deslizar]')) {
    b.addEventListener('click', () => {
      aj.pedal = aj.pedal === 'deslizar' ? 'altura' : 'deslizar';
      mostrarAjustes(); aplicarAjustes(); salvar();
    });
  }

  // ---------- estágio ----------
  const fmtKm = (m) => (m / 1000).toFixed(1).replace('.', ',') + ' km';
  let timerEstagio = 0;
  const ehReal = () => aj.regiao === 'grecia' && aj.estrada !== 'gerado';
  function pedirEstagio() {
    salvar();
    $('largar').disabled = true;
    $('info-estagio').textContent = ehReal() ? 'Carregando a estrada…' : 'Gerando o estágio…';
    clearTimeout(timerEstagio);
    timerEstagio = setTimeout(() => montarEstagio(), 250);
  }
  function trocarSemente(n) {
    n = Math.max(1, Math.min(99999, Math.round(Number(n) || 1)));
    aj.semente = n; $('semente').value = String(n);
    pedirEstagio();
  }
  // Estradas de verdade (dados/estagios/*.json): baixadas uma vez por sessão
  const estradas = new Map();
  function lerEstrada(id) {
    if (!estradas.has(id)) {
      estradas.set(id, fetch(`dados/estagios/${id}.json`).then((r) => {
        if (!r.ok) throw new Error(`não achei a estrada ${id}`);
        return r.json();
      }));
    }
    return estradas.get(id);
  }
  let pedidoEstagio = 0;
  async function montarEstagio() {
    const meu = ++pedidoEstagio;
    let est, falhou = false;
    if (ehReal()) {
      try {
        const D = await lerEstrada(aj.estrada);
        if (meu !== pedidoEstagio) return;
        est = new Estagio(0, dados.superficies, { real: D, invertido: !!aj.invertido });
      } catch {
        estradas.delete(aj.estrada);
        if (meu !== pedidoEstagio) return;
        falhou = true;
      }
    }
    if (!est) est = new Estagio(aj.semente, dados.superficies, { tema: aj.regiao });
    jogo.est = est;
    jogo.notas = gerarNotas(est);
    jogo.copiloto = new Copiloto(jogo.notas);
    imagem.montarEstagio(est);
    colocarNaLargada();
    const total = est.fim - est.inicio;
    const asf = Math.max(0, est.sT - est.inicio);
    const curvas = jogo.notas.filter((x) => x.tipoNota === 'curva').length;
    $('fonte-estagio').hidden = !est.real;
    if (est.real) {
      const grampos = jogo.notas.filter((x) => x.tipo === 'hairpin').length;
      let lo = Infinity, hi = -Infinity;
      for (let i = est.inicio; i <= est.fim; i++) { lo = Math.min(lo, est.py[i]); hi = Math.max(hi, est.py[i]); }
      $('info-estagio').textContent = `${est.nome}, ${est.local}: ${fmtKm(total)} de terra pela estrada de verdade, ${grampos} grampos, ` +
        `${curvas} curvas, de ${Math.round(est.altitudeLargada + lo)} a ${Math.round(est.altitudeLargada + hi)} m de altitude. ${est.descricao}`;
      $('fonte-estagio').textContent = 'Traçado: © colaboradores do OpenStreetMap (ODbL). Relevo: Copernicus DEM GLO-30 (UE e ESA).';
    } else if (est.tema === 'grecia') {
      const grampos = jogo.notas.filter((x) => x.tipo === 'hairpin').length;
      let subida = 0;
      for (let i = est.inicio + 1; i <= est.fim; i++) subida += Math.max(0, est.py[i] - est.py[i - 1]);
      $('info-estagio').textContent = `${est.nome}: ${fmtKm(total)} de cascalho de montanha, ${grampos} grampos, ${curvas} curvas, ` +
        `${Math.round(subida)} m de subida. Estrada estreita, pedra solta, barranco de um lado.` +
        (falhou ? ' (A estrada de verdade não carregou, sem internet? Este é um estágio gerado.)' : '');
    } else {
      $('info-estagio').textContent = `${fmtKm(total)}: ${fmtKm(asf)} de asfalto e ${fmtKm(total - asf)} de cascalho, ${curvas} curvas` +
        (est.sSalto > 0 ? ', um salto (bom a uns 75 km/h).' : '.');
    }
    $('largar').disabled = false; $('largar').textContent = 'Largar';
    aplicarAjustes();
  }
  function colocarNaLargada() {
    const est = jogo.est;
    jogo.carro.colocar(est, est.inicio - 12, 0);
    jogo.dica.i = est.inicio - 12;
    jogo.s = est.inicio - 12;
    imagem.cam.iniciada = false;
  }

  // ---------- corrida ----------
  // Dentro do visualizador do Claude o jogo roda numa moldura de outro site, e a
  // moldura não tem a permissão de acelerômetro e giroscópio: o navegador não
  // entrega o movimento do celular ao jogo (o Safari exige essa permissão em
  // molduras). Aberto direto no navegador (o site do jogo), o giro funciona.
  const emMoldura = (() => { try { return window.self !== window.top; } catch { return true; } })();
  let avisoGiro = false;
  function ligarGiro() {
    if (!temToque || (aj.direcao !== 'giro' && !aj.nivelar)) return;
    giro.ligar();
    // sem dados do sensor: esterça arrastando o dedo
    setTimeout(() => {
      if (!giro.recebendo && !avisoGiro && aj.direcao === 'giro') {
        avisoGiro = true;
        aviso(emMoldura
          ? 'Dentro do Claude o giro do celular não chega ao jogo. Esterce arrastando o dedo; no Safari, em jersogameplayss.github.io/simulador-rali-celular, o giro funciona.'
          : 'O sensor de movimento não respondeu: esterce arrastando o dedo. Para usar o giro, toque em Permitir quando o Safari perguntar.', 6);
      }
    }, 1500);
  }
  function largar() {
    ligarGiro();
    som.iniciar();
    som.pausar(false);
    if (jogo.copiloto && 'speechSynthesis' in window && aj.voz) {
      // destrava a voz no iOS: precisa começar dentro do toque
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* sem voz */ }
    }
    colocarNaLargada();
    telemetria.limpar();
    jogo.tempo = 0; jogo.recolocacoes = 0; jogo.velMax = 0; jogo.acumulador = 0; jogo.preso = 0;
    jogo.copiloto.reiniciar(jogo.s);
    jogo.estado = 'contagem'; jogo.contagem = 3.6;
    mostrarTela(null);
    aplicarAjustes();
  }
  function mostrarTela(qual) {
    $('menu').hidden = qual !== 'menu';
    $('pausa').hidden = qual !== 'pausa';
    $('chegada').hidden = qual !== 'chegada';
    $('hud').hidden = qual === 'menu';
  }
  function pausar() {
    if (jogo.estado !== 'correndo' && jogo.estado !== 'contagem') return;
    jogo.estadoAntes = jogo.estado; jogo.estado = 'pausa';
    som.pausar(true);
    try { speechSynthesis?.cancel(); } catch { /* sem voz */ }
    mostrarTela('pausa');
    $('continuar').focus();
  }
  function continuar() {
    if (jogo.estado !== 'pausa') return;
    jogo.estado = jogo.estadoAntes || 'correndo'; jogo.acumulador = 0;
    som.pausar(false);
    mostrarTela(null);
  }
  function irMenu() {
    jogo.estado = 'menu';
    som.pausar(true);
    try { speechSynthesis?.cancel(); } catch { /* sem voz */ }
    colocarNaLargada();
    mostrarTela('menu');
  }
  function recolocar(automatico) {
    if (jogo.estado !== 'correndo' && jogo.estado !== 'pausa') return;
    const est = jogo.est;
    const s = Math.max(est.inicio - 10, Math.min(jogo.s - 5, est.fim - 5));
    jogo.carro.colocar(est, s, 0);
    jogo.dica.i = Math.floor(s); jogo.s = s;
    jogo.recolocacoes++; jogo.preso = 0;
    jogo.copiloto.reiniciar(s);
    imagem.cam.iniciada = false;
    aviso(automatico ? 'Carro preso: de volta à estrada' : 'De volta à estrada');
  }
  let avisoT = 0;
  function aviso(txt, seg = 1.8) {
    const a = $('aviso'); a.textContent = txt; a.hidden = false;
    clearTimeout(avisoT); avisoT = setTimeout(() => { a.hidden = true; }, seg * 1000);
  }
  function chegar() {
    jogo.estado = 'chegada';
    jogo.tempoFinal = jogo.tempo;
    jogo.chegadaT = 0;
    const est = jogo.est;
    const media = (est.fim - est.inicio) / jogo.tempoFinal * 3.6;
    $('tempo-final').textContent = fmtTempo(jogo.tempoFinal);
    $('resumo-final').textContent = `${est.real ? est.nome : est.nome ? est.nome + ' (Grécia ' + aj.semente + ')' : 'Estágio ' + aj.semente} · média ${media.toFixed(1).replace('.', ',')} km/h · máxima ${Math.round(jogo.velMax)} km/h` +
      (jogo.recolocacoes ? ` · ${jogo.recolocacoes} volta(s) à estrada` : '');
    $('c-aviso').textContent = '';
  }
  const fmtTempo = (t) => {
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
  };

  // ---------- telemetria ----------
  function dataLocal() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }
  async function baixarTelemetria(saida) {
    if (!telemetria.linhas) { saida.textContent = 'Ainda não há telemetria gravada.'; return; }
    const blob = new Blob([telemetria.csv()], { type: 'text/csv' });
    const est = jogo.est;
    const qual = est.real ? `${est.id}${est.invertido ? '_invertido' : ''}` : `${aj.regiao === 'grecia' ? 'grecia' : 'estagio'}${aj.semente}`;
    const nome = `rali_${dados?.idCarro === 'audi_s1_e2' ? 'quattro' : 'impreza'}_${qual}_${dataLocal()}.csv`;
    if (downloads) {
      try {
        await downloads.save({ filename: nome, data: blob });
        saida.textContent = 'Telemetria salva.';
      } catch (e) {
        saida.textContent = e?.code === 'declined' ? 'Download cancelado.' : 'Não foi possível salvar aqui. Abra pelo navegador para baixar.';
      }
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      saida.textContent = 'Download iniciado.';
    }
  }
  function mostrarBotoesBaixar(sim) {
    for (const b of document.querySelectorAll('.baixar')) b.hidden = !sim;
  }

  // ---------- eventos da entrada ----------
  function tratarEventos(lista) {
    for (const ev of lista) {
      const c = jogo.carro;
      if (ev === 'pausa') { if (jogo.estado === 'pausa') continuar(); else pausar(); }
      else if (ev === 'camera') { aj.camera = imagem.trocarCamera(); $('op-camera').value = String(aj.camera); salvar(); document.body.classList.toggle('cabine', aj.camera === 2); if (jogo.estado !== 'menu') aviso('Câmera: ' + NOMES_CAMERA[aj.camera], 1); }
      else if (ev === 'centro') { giro.calibrar(); aviso(aj.nivelar ? 'Volante e imagem centralizados' : 'Volante centralizado', 1); }
      else if (ev === 'telemetria') { aj.telemetria = aj.telemetria ? 0 : 1; $('op-telemetria').value = String(aj.telemetria); aplicarAjustes(); salvar(); }
      else if (jogo.estado === 'correndo' || jogo.estado === 'contagem' || jogo.estado === 'chegada') {
        if (ev === 'subir') c.subirMarcha();
        else if (ev === 'descer') c.descerMarcha();
        else if (ev === 'recolocar') recolocar(false);
      }
    }
  }

  // ---------- câmbio automático ----------
  // Parado, segurar o freio sem acelerar por meio segundo engata a ré; na ré o freio
  // faz o carro andar para trás e o acelerador freia; acelerar parado volta à 1ª.
  let tempoRe = 0;
  function cambioAuto(c, ent, e) {
    const parado = Math.abs(c.velFrente) < 0.6;
    if (c.caixa.marcha < 0) {
      e.acelerador = ent.freio; e.freio = ent.acelerador;
      if (parado && ent.acelerador > 0.1 && ent.freio < 0.05) c.engatar(1);
      return;
    }
    if (parado && ent.freio > 0.5 && ent.acelerador < 0.05 && ent.freioMao < 0.5) {
      tempoRe += DT;
      if (tempoRe > 0.5) { tempoRe = 0; c.engatar(-1); e.acelerador = 0; e.freio = 0; avisoRe = true; }
    } else tempoRe = 0;
    if (c.caixa.marcha === 0) c.engatar(1);
    c.autoCambio();
  }
  let avisoRe = false;

  // ---------- passo de física ----------
  function passo(ent) {
    const c = jogo.carro, e = c.entrada, est = jogo.est;
    if (jogo.estado === 'contagem' || jogo.estado === 'menu') {
      e.acelerador = jogo.estado === 'menu' ? 0 : ent.acelerador;
      e.freio = 1; e.freioMao = 1; e.direcao = ent.direcao;
      c.segurarEmbreagem = true;
    } else if (jogo.estado === 'chegada') {
      e.acelerador = 0; e.freio = c.velFrente > 1 ? 0.35 : 0.2; e.freioMao = 0; e.direcao = ent.direcao * 0.5;
      c.segurarEmbreagem = false;
    } else {
      e.acelerador = ent.acelerador; e.freio = ent.freio; e.freioMao = ent.freioMao; e.direcao = ent.direcao;
      c.segurarEmbreagem = false;
      if (aj.cambio === 'auto') cambioAuto(c, ent, e);
    }
    c.passo(DT, est);
    jogo.passos++;
    if (jogo.estado === 'correndo') {
      jogo.tempo += DT;
      if (jogo.passos % 3 === 0) telemetria.gravar(jogo.tempo, c, jogo.s);
      if (jogo.s > est.fim - 60) {
        const p = est.progresso(c.pos.x, c.pos.z, jogo.dica);
        jogo.s = p.s;
        if (p.s >= est.fim) chegar();
      }
    }
  }

  // ---------- painel ----------
  const elNotas = $('notas'), elGiro = $('giro-barra'), barras = [...document.querySelectorAll('#escorregamento i')];
  const NOME_MARCHA = (m) => (m < 0 ? 'R' : m === 0 ? 'N' : String(m));
  const SUP_CURTA = { asfalto: 'asf', cascalho: 'casc', cascalho_solto: 'solto', grama: 'grama' };
  function atualizarHud(dt) {
    const c = jogo.carro, est = jogo.est;
    elGiro.style.transform = `scaleX(${Math.min(1, c.rpm / 8000).toFixed(3)})`;
    jogo.hudT += dt;
    if (jogo.hudT < 1 / 15) return;
    jogo.hudT = 0;
    const kmh = Math.abs(c.velFrente) * 3.6;
    $('vel').textContent = String(Math.round(kmh));
    $('marcha').textContent = NOME_MARCHA(c.caixa.marcha);
    $('giro-num').textContent = `${Math.round(c.rpm / 10) * 10} rpm · turbo ${Math.round(c.motor.boost * 100)}%`;
    const t = jogo.estado === 'chegada' ? jogo.tempoFinal : jogo.tempo;
    $('cronometro').textContent = fmtTempo(t);
    const prog = Math.max(0, Math.min(1, (jogo.s - est.inicio) / (est.fim - est.inicio)));
    $('progresso-barra').style.width = (prog * 100).toFixed(1) + '%';
    $('restante').textContent = `faltam ${fmtKm(Math.max(0, est.fim - jogo.s))} · ${SUP_CURTA[c.rodas[0].sup] || ''}`;
    if (aj.escorregamento) {
      c.rodas.forEach((r, i) => {
        const v = Math.min(1.5, r.contato ? r.e.rho : 0);
        barras[i].style.setProperty('--v', (v / 1.5).toFixed(2));
        barras[i].style.setProperty('--c', v < 0.8 ? '#7fd36b' : v < 1.1 ? '#f2c200' : '#e0262b');
      });
    }
    if (aj.telemetria) {
      const pad = (x, n = 6) => String(x).padStart(n);
      const ln = [
        `vel ${pad(kmh.toFixed(0), 4)} km/h  rpm ${pad(c.rpm.toFixed(0), 5)}  marcha ${NOME_MARCHA(c.caixa.marcha)}`,
        `acel ${pad((c.entrada.acelerador * 100).toFixed(0), 3)}%  freio ${pad((c.entrada.freio * 100).toFixed(0), 3)}%  emb ${pad(((1 - c.caixa.emb) * 100).toFixed(0), 3)}%`,
        `direção ${pad((c.entrada.direcao * 100).toFixed(0), 4)}%  FM ${c.entrada.freioMao ? 'sim' : 'não'}`,
        `g lat ${pad((telemetria.ultimo[17] || 0).toFixed(2), 5)}  g long ${pad((telemetria.ultimo[19] || 0).toFixed(2), 5)}`,
        '      carga kN  escorr  deriva°  susp mm  pneu °C',
        ...c.rodas.map((r) => `${r.nome}  ${pad((r.Fz / 1000).toFixed(2), 7)}  ${pad(r.e.sx.toFixed(2), 6)}  ${pad((Math.atan(r.e.sy) * 57.3).toFixed(1), 7)}  ${pad((r.x * 1000).toFixed(0), 6)}  ${pad(r.e.T.toFixed(0), 7)}`),
        `física ${jogo.msFisica.toFixed(2)} ms/quadro · ${jogo.fps.toFixed(0)} q/s`,
      ];
      $('telemetria-tela').textContent = ln.join('\n');
    }
    // notas do copiloto
    const mostrar = jogo.copiloto.atualizar(jogo.s, c.velFrente);
    const chave = mostrar.map((n) => n.s0).join(',');
    if (chave !== jogo.notasChave) {
      jogo.notasChave = chave;
      elNotas.replaceChildren(...mostrar.map((n) => {
        const d = document.createElement('div');
        d.className = 'nota' + (n.tipoNota === 'jump' || n.tipo === 'hairpin' || n.tipo === 'square' || n.n <= 2 ? ' perigo' : '');
        const b = document.createElement('b'); b.textContent = n.texto;
        const sm = document.createElement('small'); sm.textContent = n.liga || ' ';
        d.append(b, sm);
        return d;
      }));
    }
    // contagem
    const cont = $('contagem');
    if (jogo.estado === 'contagem') {
      cont.hidden = false;
      cont.textContent = jogo.contagem > 3 ? '' : String(Math.ceil(jogo.contagem));
    } else if (jogo.estado === 'correndo' && jogo.tempo < 0.8) {
      cont.hidden = false; cont.textContent = 'JÁ!';
    } else cont.hidden = true;
    // controles de toque
    const usarToque = temToque && entrada.fonte !== 'controle';
    $('toque').hidden = !(usarToque && (jogo.estado === 'correndo' || jogo.estado === 'contagem' || jogo.estado === 'chegada'));
  }

  // ---------- laço ----------
  function quadro(tms) {
    requestAnimationFrame(quadro);
    const dt = Math.min(0.1, Math.max(0, (tms - jogo.antes) / 1000));
    jogo.antes = tms;
    if (!jogo.carro || !jogo.est || jogo.estado === 'carregando') return;
    if (dt > 0) jogo.fps += (1 / dt - jogo.fps) * 0.05;
    const c = jogo.carro;
    // window.__piloto e window.__acelerar existem só para os testes automáticos
    const ent = window.__piloto ? window.__piloto(jogo) : entrada.ler(dt, c.velFrente);
    tratarEventos(entrada.pegarEventos());
    const t0 = performance.now();
    if (jogo.estado !== 'pausa') {
      const ac = window.__acelerar || 1;
      jogo.acumulador += dt * ac;
      let n = 0;
      while (jogo.acumulador >= DT && n < 120 * ac) { passo(ent); jogo.acumulador -= DT; n++; }
      if (n >= 120 * ac) jogo.acumulador = 0;
      if (jogo.estado !== 'menu' && jogo.estado !== 'pausa') {
        const p = jogo.est.progresso(c.pos.x, c.pos.z, jogo.dica);
        jogo.s = p.s; jogo.d = p.d;
      }
    }
    jogo.msFisica += (performance.now() - t0 - jogo.msFisica) * 0.05;

    if (jogo.estado === 'contagem') {
      giro.calibrar();   // a posição em que o celular está na contagem é o volante reto
      jogo.contagem -= dt;
      if (jogo.contagem <= 0) { jogo.estado = 'correndo'; jogo.tempo = 0; }
    } else if (jogo.estado === 'correndo') {
      jogo.velMax = Math.max(jogo.velMax, Math.abs(c.velFrente) * 3.6);
      // preso de cabeça para baixo ou muito longe da estrada: volta sozinho
      const longe = Math.abs(jogo.d) > jogo.est.larg[Math.floor(Math.max(0, Math.min(jogo.est.n - 1, jogo.s)))] / 2 + 28;
      if (c.ey.y < 0.3 || longe) jogo.preso += dt; else jogo.preso = 0;
      if (jogo.preso > 3) recolocar(true);
    } else if (jogo.estado === 'chegada') {
      jogo.chegadaT += dt;
      if (jogo.chegadaT > 1.2 && $('chegada').hidden) { mostrarTela('chegada'); $('c-repetir').focus(); }
    }
    if (avisoRe) { avisoRe = false; aviso('Ré: o freio anda para trás, o acelerador volta à 1ª', 2.2); }
    orientar();
    imagem.rolagem = rolagemTela();
    imagem.desenhar(c, dt);
    if (jogo.estado !== 'pausa' && jogo.estado !== 'menu') som.atualizar(c);
    if (jogo.estado !== 'menu') atualizarHud(dt);
    if (jogo.estado === 'menu') statusControle(dt);
  }
  // ---------- tela travada em retrato ----------
  // Com a rotação da tela travada, o iPhone mostra a página em pé mesmo com o
  // celular deitado: no toque, o jogo se deita sozinho sempre que a página está
  // em pé. O lado é o último em que o sistema mostrou a página deitada (guardado)
  // e, com o sensor, o lado para onde o celular está deitado. Durante o estágio o
  // lado fica fixo, para a imagem não virar quando o celular é girado como volante.
  const CHAVE_LADO = 'rali-lado';
  let rotacao = 0, larguraAntes = 0, alturaAntes = 0;
  // +1 com o topo do celular para a esquerda, -1 com o topo para a direita
  let lado = (() => { try { return Number(localStorage.getItem(CHAVE_LADO)) === -1 ? -1 : 1; } catch { return 1; } })();
  const ladoDoSistema = () => {
    const o = typeof window.orientation === 'number' ? window.orientation : (screen.orientation?.angle ?? 0);
    return o === 90 ? 1 : (o === -90 || o === 270) ? -1 : 0;
  };
  // Imagem nivelada: quanto o celular está girado (sentido horário, rad) em relação à
  // paisagem em pé, pela gravidade no plano da tela. A câmera gira junto, então a
  // pista fica reta no mundo enquanto se esterça girando o aparelho.
  function rolagemTela() {
    if (!aj.nivelar || !giro.recebendo) return 0;
    // depois de centralizar (⊙ ou contagem) a imagem fica reta na posição marcada,
    // a mesma do volante reto; antes disso, reta pela gravidade
    if (giro.nivel !== null) return giro.nivel - giro.angulo;
    // deitado pelo sistema: o lado que ele informa; deitado pelo jogo: o lado do jogo
    const L = rotacao === 0 ? ladoDoSistema() || giro.ladoPaisagem(0) : lado;
    return L ? L * Math.PI / 2 - giro.angulo : 0;
  }

  function orientar() {
    const retrato = innerHeight > innerWidth;
    const emEstagio = jogo.estado === 'contagem' || jogo.estado === 'correndo' || jogo.estado === 'pausa' || jogo.estado === 'chegada';
    let novo = lado;
    if (!retrato) novo = ladoDoSistema() || lado;
    else if (!emEstagio) novo = giro.ladoPaisagem(lado) || lado;
    if (novo !== lado) {
      lado = novo;
      try { localStorage.setItem(CHAVE_LADO, String(lado)); } catch { /* sem armazenamento */ }
    }
    const nova = temToque && retrato ? (lado > 0 ? 90 : -90) : 0;
    if (nova === rotacao && innerWidth === larguraAntes && innerHeight === alturaAntes) return;
    rotacao = nova; larguraAntes = innerWidth; alturaAntes = innerHeight;
    const app = $('app'), W = innerWidth, H = innerHeight;
    if (rotacao === 0) { app.style.width = '100%'; app.style.height = '100%'; app.style.transform = 'translate(0, 0)'; }
    else {
      app.style.width = H + 'px'; app.style.height = W + 'px';
      app.style.transform = rotacao === 90 ? `translateX(${W}px) rotate(90deg)` : `translateY(${H}px) rotate(-90deg)`;
    }
    // as margens seguras (entalhe e barra de início) mudam de lado com a tela girada
    document.body.dataset.rotacao = String(rotacao);
    entrada.rotacao = rotacao;
    entrada.soltarToques();
    imagem?.redimensionar();
  }

  let statusT = 0;
  function statusControle(dt) {
    statusT += dt;
    if (statusT < 0.5) return;
    statusT = 0;
    $('status-controle').textContent = entrada.controle
      ? `Controle: ${entrada.controle.replace(/\s*\(.*\)$/, '')}. Pronto para usar.`
      : (temToque ? (aj.direcao === 'giro'
        ? (giro.recebendo ? 'Sem controle: metade direita da tela acelera, a esquerda freia; gire o celular para esterçar (sensor ok).'
          : emMoldura ? 'Sem controle: metade direita da tela acelera, a esquerda freia. Dentro do Claude o giro do celular não chega ao jogo: arraste o dedo para os lados para esterçar. No Safari, em jersogameplayss.github.io/simulador-rali-celular, o giro funciona.'
            : 'Sem controle: metade direita da tela acelera, a esquerda freia; gire o celular para esterçar (toque na tela e permita o movimento).')
        : 'Sem controle: metade direita da tela acelera, a esquerda freia; arraste o dedo para os lados para esterçar.')
        : 'Controle: não encontrado. Ligue o controle e aperte um botão; sem ele, use o teclado.');
  }

  // ---------- tela cheia ----------
  // Android, iPad e computador: API de tela cheia do navegador (e trava em paisagem
  // onde dá). iPhone: o Safari não deixa uma página ocupar a tela toda; aberto pela
  // Tela de Início (app web) o jogo ocupa a tela inteira, então o botão explica como.
  const ENDERECO = 'https://jersogameplayss.github.io/simulador-rali-celular/';
  const raiz = document.documentElement;
  const apiTelaCheia = !!(raiz.requestFullscreen || raiz.webkitRequestFullscreen);
  const ehIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const comoApp = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const emTelaCheia = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function atualizarBotoesTela() {
    for (const b of document.querySelectorAll('[data-tela-cheia]')) {
      b.hidden = comoApp;   // aberto pela Tela de Início já ocupa a tela toda
      b.textContent = emTelaCheia() ? 'Sair da tela cheia' : 'Tela cheia';
    }
  }
  async function alternarTelaCheia() {
    if (emTelaCheia()) {
      try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { /* já saiu */ }
      return;
    }
    if (apiTelaCheia) {
      try {
        if (raiz.requestFullscreen) await raiz.requestFullscreen({ navigationUI: 'hide' });
        else raiz.webkitRequestFullscreen();
        try { await screen.orientation?.lock?.('landscape'); } catch { /* nem todo aparelho deixa travar */ }
        return;
      } catch { /* sem permissão (dentro de outra página, por exemplo): explica abaixo */ }
    }
    mostrarAjudaTela();
  }
  function mostrarAjudaTela() {
    const foraDoSafari = emMoldura || !ehIOS;
    $('passo-safari').hidden = !foraDoSafari;
    $('ajuda-copiar').hidden = !foraDoSafari;
    $('ajuda-copiar').textContent = 'Copiar o endereço';
    $('ajuda-tela-titulo').textContent = ehIOS ? 'Tela cheia no iPhone' : 'Tela cheia';
    $('ajuda-tela').hidden = false;
    $('ajuda-tela').querySelector('.cartao').scrollTop = 0;
    $('ajuda-fechar').focus({ preventScroll: true });
  }
  document.addEventListener('fullscreenchange', () => { atualizarBotoesTela(); larguraAntes = 0; });
  document.addEventListener('webkitfullscreenchange', () => { atualizarBotoesTela(); larguraAntes = 0; });
  atualizarBotoesTela();

  // ---------- botões ----------
  $('largar').addEventListener('click', largar);
  $('sem-menos').addEventListener('click', () => trocarSemente(aj.semente - 1));
  $('sem-mais').addEventListener('click', () => trocarSemente(aj.semente + 1));
  $('sorteio').addEventListener('click', () => trocarSemente(1 + Math.floor(Math.random() * 9999)));
  $('semente').addEventListener('change', () => trocarSemente($('semente').value));
  $('botao-pausa').addEventListener('click', pausar);
  $('continuar').addEventListener('click', continuar);
  $('p-recolocar').addEventListener('click', () => { continuar(); recolocar(false); });
  $('p-reiniciar').addEventListener('click', largar);
  $('p-menu').addEventListener('click', irMenu);
  $('c-repetir').addEventListener('click', largar);
  // próximo: nas estradas de verdade, o sentido invertido e depois a outra estrada
  $('c-proximo').addEventListener('click', () => {
    if (ehReal()) {
      if (!aj.invertido) aj.invertido = 1;
      else { aj.invertido = 0; aj.estrada = aj.estrada === 'loutraki' ? 'elatia' : 'loutraki'; }
      aplicarAjustes(); pedirEstagio();
    } else trocarSemente(aj.semente + 1);
    irMenu();
  });
  $('c-menu').addEventListener('click', irMenu);
  $('p-telemetria').addEventListener('click', () => baixarTelemetria({ set textContent(t) { aviso(t); } }));
  $('c-telemetria').addEventListener('click', () => baixarTelemetria($('c-aviso')));
  for (const b of document.querySelectorAll('[data-cambio]')) {
    b.addEventListener('click', () => {
      aj.cambio = b.dataset.cambio; $('op-cambio').value = aj.cambio;
      aplicarAjustes(); salvar();
      if (jogo.carro && aj.cambio === 'manual' && jogo.carro.caixa.marcha < 0 && Math.abs(jogo.carro.velFrente) < 0.6) jogo.carro.engatar(1);
    });
  }
  for (const b of document.querySelectorAll('[data-tela-cheia]')) b.addEventListener('click', alternarTelaCheia);
  for (const b of document.querySelectorAll('[data-carro]')) {
    b.addEventListener('click', () => trocarCarro(b.dataset.carro));
  }
  for (const b of document.querySelectorAll('[data-regiao]')) {
    b.addEventListener('click', () => {
      if (aj.regiao === b.dataset.regiao) return;
      aj.regiao = b.dataset.regiao;
      aplicarAjustes(); pedirEstagio();
    });
  }
  for (const b of document.querySelectorAll('[data-estrada]')) {
    b.addEventListener('click', () => {
      if (aj.estrada === b.dataset.estrada) return;
      aj.estrada = b.dataset.estrada;
      aplicarAjustes(); pedirEstagio();
    });
  }
  $('invertido').addEventListener('change', () => { aj.invertido = $('invertido').checked ? 1 : 0; aplicarAjustes(); pedirEstagio(); });
  for (const b of document.querySelectorAll('[data-nivelar]')) {
    b.addEventListener('click', () => {
      aj.nivelar = aj.nivelar ? 0 : 1;
      if (aj.nivelar && temToque) giro.ligar();
      aplicarAjustes(); salvar();
    });
  }
  $('ajuda-fechar').addEventListener('click', () => { $('ajuda-tela').hidden = true; });
  $('ajuda-copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(ENDERECO); $('ajuda-copiar').textContent = 'Endereço copiado'; }
    catch { $('ajuda-copiar').textContent = 'Não deu para copiar: digite o endereço no Safari'; }
  });
  addEventListener('resize', () => { larguraAntes = 0; orientar(); imagem?.redimensionar(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });

  // ---------- carro ----------
  const ler = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`não achei ${p}`); return r.json(); };
  function mostrarCarro() {
    $('sub-carro').textContent = `${(CARROS[aj.carro] || CARROS.impreza_s3).sub} · fase 1`;
    for (const b of document.querySelectorAll('[data-carro]')) b.setAttribute('aria-checked', String(b.dataset.carro === aj.carro));
  }
  // troca no menu: dados, física e modelo do outro carro, que volta para a largada
  let pedidoCarro = 0;
  async function trocarCarro(id) {
    if (!CARROS[id] || !dados || (id === dados.idCarro && id === aj.carro)) return;
    const meu = ++pedidoCarro;
    aj.carro = id; salvar(); mostrarCarro();
    $('largar').disabled = true; $('largar').textContent = 'Carregando o carro…';
    try {
      const arq = await carregarCarro(ler, `dados/carros/${id}`);
      const p = montarParametros(arq, dados.pneus, dados.superficies);
      const carro = new Carro(p);
      if (meu !== pedidoCarro) return;
      await imagem.montarCarro(carro, id);
      if (meu !== pedidoCarro) return;
      dados = { ...dados, arq, idCarro: id };
      params = p;
      entrada.volanteMax = params.relacaoVolante * params.direcaoMax;
      jogo.carro = carro;
      if (jogo.est) colocarNaLargada();
      aplicarAjustes();
    } catch (e) {
      erro('Não consegui carregar o carro: ' + (e?.message || e));
      aj.carro = dados.idCarro; salvar(); mostrarCarro();
    }
    if (meu === pedidoCarro) { $('largar').disabled = false; $('largar').textContent = 'Largar'; }
  }

  // ---------- início ----------
  async function iniciar(hot) {
    carregarAjustes(hot);
    mostrarAjustes();
    window.claude?.hot?.snapshot?.(() => ({ aj }));
    imagem = new Imagem($('tela'), aj.qualidade);
    if (window.__rali) window.__rali.imagem = imagem;
    entrada.ligarToque($('toque'), { freio: $('barra-freio'), acelerador: $('barra-acel') });
    // o sensor de movimento só pode ser pedido dentro de um toque (iOS e Chrome
    // novos): pede no primeiro toque em qualquer lugar; onde não precisa, já liga
    const pedirSensor = () => { if (temToque && (aj.direcao === 'giro' || aj.nivelar)) giro.ligar(); };
    document.addEventListener('touchend', pedirSensor, { passive: true });
    document.addEventListener('click', pedirSensor);
    if (temToque && (aj.direcao === 'giro' || aj.nivelar) && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') giro.ligar();
    dados = await carregarTudo(ler, 'dados', aj.carro);
    aj.carro = dados.idCarro;
    params = montarParametros(dados.arq, dados.pneus, dados.superficies);
    entrada.volanteMax = params.relacaoVolante * params.direcaoMax;  // no batente: Impreza 6,5 x 37,4° = 243°, Audi 195°
    jogo.carro = new Carro(params);
    await imagem.montarCarro(jogo.carro, dados.idCarro);
    mostrarCarro();
    await montarEstagio();
    jogo.estado = 'menu';
    mostrarTela('menu');
    requestAnimationFrame(quadro);
    // download da telemetria: pelo Claude, ou link comum fora dele
    if (window.claude?.use) {
      try { downloads = await window.claude.use('downloads'); } catch { downloads = null; }
      mostrarBotoesBaixar(!!downloads);
    } else mostrarBotoesBaixar(true);
  }
  window.__rali = { jogo, telemetria, giro, entrada };
  const hot = window.claude?.hot;
  if (hot?.ready) hot.ready((d) => iniciar(d)); else iniciar(hot?.data ?? {});
}
