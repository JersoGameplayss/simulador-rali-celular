// Calibração da força do dedo. No modo força, o quanto freia e acelera vem da área
// do dedo encostado na tela: apertando, o dedo achata e encosta mais. O navegador
// informa o raio dessa área (Touch.radiusX e radiusY; no iPhone desde o iOS 10,
// em degraus). Aqui se mede o raio com o dedo encostado de leve e apertando forte;
// o jogo usa 12% no leve e 100% no forte.

import { raioToque } from './entrada.js';

const SEGURAR = 1.8;   // segundos segurando em cada passo
const fmt = (r) => r.toFixed(1).replace('.', ',');

function quantil(lista, q) {
  const s = [...lista].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.round(q * (s.length - 1)))];
}

// Mostra a tela de calibração e devolve { min, max, niveis } ou null (cancelou ou
// o aparelho não informa a área do dedo).
export function calibrarForca($) {
  return new Promise((terminar) => {
    const tela = $('forca-tela'), alvo = $('forca-alvo'), passo = $('forca-passo');
    const enchendo = $('forca-progresso'), leitura = $('forca-valor'), barra = $('forca-medidor');
    const resultado = $('forca-resultado'), usar = $('forca-usar'), refazer = $('forca-refazer'), cancelar = $('forca-cancelar');
    const TEXTO = {
      leve: '1. Encoste o dedo de leve no quadrado, como no começo de uma frenagem, e segure até encher.',
      forte: '2. Agora aperte forte, como numa frenagem de emergência, e segure até encher.',
    };
    let fase, amostras, dedo, t0, rMax = 0, quadro = 0, medida = null;

    const comecar = () => {
      fase = 'leve'; amostras = { leve: [], forte: [] }; dedo = null; medida = null; rMax = 0;
      passo.textContent = TEXTO.leve; resultado.textContent = ''; usar.disabled = true;
      leitura.textContent = 'encoste aqui'; enchendo.style.transform = 'scaleX(0)'; barra.style.transform = 'scaleX(0)';
    };
    const mostrarRaio = (r) => {
      rMax = Math.max(rMax, r, 1);
      leitura.textContent = r > 0 ? `${fmt(r)} px` : 'sem medida';
      barra.style.transform = `scaleX(${Math.min(1, r / Math.max(40, rMax * 1.1)).toFixed(3)})`;
    };
    // mostra o raio de qualquer dedo; só guarda o do dedo que está segurando no passo
    const anotar = (d) => {
      const r = raioToque(d);
      mostrarRaio(r);
      if (d.identifier === dedo && (fase === 'leve' || fase === 'forte')) amostras[fase].push(r);
    };
    const concluir = () => {
      const { leve, forte } = amostras;
      const min = quantil(leve, 0.5), max = quantil(forte, 0.8);
      if (!(min > 0) || !(max > 0)) {
        fase = 'falhou';
        passo.textContent = 'Este navegador não informa a área do dedo na tela. Fica a altura do dedo.';
        return;
      }
      if (max < min * 1.08 || max - min < 1) {
        fase = 'falhou';
        passo.textContent = `Não deu diferença entre o leve (${fmt(min)} px) e o forte (${fmt(max)} px). ` +
          'Refaça apertando mais, ou fique com a altura do dedo.';
        return;
      }
      const niveis = new Set([...leve, ...forte].filter((r) => r >= min - 0.05 && r <= max + 0.05).map((r) => r.toFixed(1))).size;
      fase = 'pronto';
      medida = { min, max, niveis };
      passo.textContent = 'Pronto. Toque em Usar para correr assim.';
      resultado.textContent = `Leve ${fmt(min)} px, forte ${fmt(max)} px: ${niveis} níveis de força entre os dois.` +
        (niveis <= 3 ? ' O aparelho mede a área em poucos degraus; o jogo suaviza a passagem de um para o outro.' : '');
      usar.disabled = false;
    };
    const atualizar = () => {
      quadro = requestAnimationFrame(atualizar);
      if (dedo === null || (fase !== 'leve' && fase !== 'forte')) return;
      const f = Math.min(1, (performance.now() - t0) / 1000 / SEGURAR);
      enchendo.style.transform = `scaleX(${f.toFixed(3)})`;
      if (f < 1) return;
      dedo = null; enchendo.style.transform = 'scaleX(0)';
      if (fase === 'leve') { fase = 'forte'; passo.textContent = 'Solte. ' + TEXTO.forte; } else concluir();
    };
    const inicio = (e) => {
      e.preventDefault();
      const d = e.changedTouches[0];
      if (dedo !== null || (fase !== 'leve' && fase !== 'forte')) { anotar(d); return; }
      dedo = d.identifier; t0 = performance.now(); amostras[fase] = [];
      passo.textContent = TEXTO[fase];
      anotar(d);
    };
    const mover = (e) => {
      e.preventDefault();
      for (const d of e.changedTouches) anotar(d);
    };
    const fim = (e) => {
      for (const d of e.changedTouches) {
        if (d.identifier !== dedo) continue;
        dedo = null; enchendo.style.transform = 'scaleX(0)';
        passo.textContent = TEXTO[fase] + ' (Soltou antes de encher: de novo.)';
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
