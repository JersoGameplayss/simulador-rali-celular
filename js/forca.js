// Calibração da força do dedo. No modo força, o quanto freia e acelera vem do quanto
// o dedo aperta a tela. O navegador não mede força nos iPhones sem 3D Touch, só o
// raio da área encostada (Touch.radiusX e radiusY), e o iPhone entrega esse raio em
// degraus de uns 13 px: a ponta do dedo dá 25 e o dedo achatado 38, sem nada no
// meio. O que muda aos poucos é o ponto do toque: apertando, o dedo achata, a área
// cresce para o lado da palma e o centro dela anda alguns milímetros. A calibração
// é um gesto só: a ponta do dedo de leve e, sem tirar, apertar até achatar.

import { raioToque, apertoToque } from './entrada.js';

const LEVE = 1.0;      // s segurando a ponta de leve
const APERTAR = 2.6;   // s para ir apertando até achatar
const fmt = (v) => v.toFixed(0);

function quantil(lista, q) {
  const s = [...lista].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.round(q * (s.length - 1)))];
}

// Mostra a tela de calibração e devolve { min, max, aperto, apertoV, niveis } ou null.
// ponto(x, y) passa o toque para as coordenadas do jogo (a tela pode estar girada).
export function calibrarForca($, ponto = (x, y) => ({ x, y })) {
  return new Promise((terminar) => {
    const tela = $('forca-tela'), alvo = $('forca-alvo'), passo = $('forca-passo');
    const enchendo = $('forca-progresso'), leitura = $('forca-valor'), barra = $('forca-medidor');
    const resultado = $('forca-resultado'), usar = $('forca-usar'), refazer = $('forca-refazer'), cancelar = $('forca-cancelar');
    const TEXTO = {
      leve: '1. Com o dedo que você usa para dirigir, encoste só a ponta, de leve, no quadrado e segure.',
      apertar: '2. Agora, sem tirar o dedo, vá apertando devagar até o dedo ficar achatado, e segure assim.',
    };
    // apertos: o aperto (andou e cresceu); apertosV: o mesmo só na vertical; andou: só o que o ponto andou
    let fase, dedo, t0, leve, base, apertos, apertosV, andou, rMax, quadro = 0, medida = null, ultimo = null;

    const comecar = () => {
      fase = 'leve'; dedo = null; medida = null; leve = []; base = null; apertos = []; apertosV = []; andou = []; rMax = 0;
      ultimo = null;
      passo.textContent = TEXTO.leve; resultado.textContent = ''; usar.disabled = true;
      leitura.textContent = 'encoste aqui'; enchendo.style.transform = 'scaleX(0)'; barra.style.transform = 'scaleX(0)';
    };
    // a leitura ao vivo: a área (em degraus) e quanto o toque andou desde a ponta
    const mostrar = (d) => {
      const r = raioToque(d), q = ponto(d.clientX, d.clientY);
      if (!base) { leitura.textContent = r > 0 ? `área ${fmt(r)} px` : 'encostado'; return; }
      const g = apertoToque(base.x, base.y, base.r, q.x, q.y, r);
      leitura.textContent = `área ${fmt(r)} px · andou ${fmt(Math.hypot(q.x - base.x, q.y - base.y))} px`;
      barra.style.transform = `scaleX(${Math.min(1, g / Math.max(12, ...apertos, g)).toFixed(3)})`;
    };
    const anotar = (d) => {
      mostrar(d);
      if (d.identifier !== dedo) return;
      ultimo = d;
      const r = raioToque(d), q = ponto(d.clientX, d.clientY);
      if (fase === 'leve') leve.push({ x: q.x, y: q.y, r });
      else if (fase === 'apertar') {
        apertos.push(apertoToque(base.x, base.y, base.r, q.x, q.y, r));
        apertosV.push(apertoToque(base.x, base.y, base.r, q.x, q.y, r, true));
        andou.push([Math.hypot(q.x - base.x, q.y - base.y), Math.abs(q.y - base.y)]);
        rMax = Math.max(rMax, r);
      }
    };
    const concluir = () => {
      fase = 'fim';
      const q95 = (lista) => (lista.length ? quantil(lista, 0.95) : 0);
      const aperto = q95(apertos), anda = q95(andou.map((a) => a[0])), andaV = q95(andou.map((a) => a[1]));
      // a área sozinha só dá dois níveis (ponta e achatado): precisa que o ponto do toque ande
      if (anda < 4) {
        passo.textContent = `O ponto do toque quase não andou (${fmt(anda)} px; a área foi de ${fmt(base.r)} a ${fmt(rMax)} px). ` +
          'Refaça começando só com a ponta e terminando com o dedo deitado, bem achatado.';
        return;
      }
      const niveis = new Set(apertos.filter((g) => g <= aperto).map((g) => Math.round(g))).size;
      // sem o giro (arrastar para os lados esterça) conta só a vertical, se ela andou o bastante
      const apertoV = andaV >= 4 ? q95(apertosV) : 0;
      medida = { min: base.r, max: Math.max(base.r, rMax), aperto, apertoV, niveis };
      passo.textContent = 'Pronto. Toque em Usar para correr assim.';
      resultado.textContent = `Ponta ${fmt(base.r)} px, achatado ${fmt(medida.max)} px; o toque andou e cresceu ${fmt(aperto)} px ` +
        `aos poucos: ${niveis} níveis de força.`;
      usar.disabled = false;
    };
    const atualizar = () => {
      quadro = requestAnimationFrame(atualizar);
      if (dedo === null || (fase !== 'leve' && fase !== 'apertar')) return;
      const dur = fase === 'leve' ? LEVE : APERTAR;
      const f = Math.min(1, (performance.now() - t0) / 1000 / dur);
      enchendo.style.transform = `scaleX(${f.toFixed(3)})`;
      if (f < 1) return;
      if (fase === 'leve') {
        if (!leve.length && ultimo) leve.push({ ...ponto(ultimo.clientX, ultimo.clientY), r: raioToque(ultimo) });
        const med = (k) => quantil(leve.map((a) => a[k]), 0.5);
        base = { x: med('x'), y: med('y'), r: med('r') };
        fase = 'apertar'; t0 = performance.now(); apertos = [0]; apertosV = [0]; andou = [[0, 0]]; rMax = base.r;
        passo.textContent = TEXTO.apertar; enchendo.style.transform = 'scaleX(0)';
      } else {
        dedo = null; enchendo.style.transform = 'scaleX(0)';
        concluir();
      }
    };
    const inicio = (e) => {
      e.preventDefault();
      const d = e.changedTouches[0];
      if (dedo !== null || fase === 'fim') { mostrar(d); return; }
      comecar();
      dedo = d.identifier; t0 = performance.now();
      anotar(d);
    };
    const mover = (e) => {
      e.preventDefault();
      for (const d of e.changedTouches) anotar(d);
    };
    const fim = (e) => {
      for (const d of e.changedTouches) {
        if (d.identifier !== dedo) continue;
        const antes = fase;
        comecar();
        passo.textContent = (antes === 'apertar' ? 'Tirou o dedo antes de encher. ' : '') + TEXTO.leve;
      }
    };
    const fechar = (valor) => {
      cancelAnimationFrame(quadro);
      alvo.removeEventListener('touchstart', inicio);
      alvo.removeEventListener('touchmove', mover);
      alvo.removeEventListener('touchend', fim);
      alvo.removeEventListener('touchcancel', fim);
      usar.onclick = refazer.onclick = cancelar.onclick = null;
      tela.hidden = true;
      terminar(valor);
    };
    alvo.addEventListener('touchstart', inicio, { passive: false });
    alvo.addEventListener('touchmove', mover, { passive: false });
    alvo.addEventListener('touchend', fim);
    alvo.addEventListener('touchcancel', fim);
    usar.onclick = () => fechar(medida);
    refazer.onclick = comecar;
    cancelar.onclick = () => fechar(null);
    comecar();
    tela.hidden = false;
    quadro = requestAnimationFrame(atualizar);
  });
}
