// Entrada: controle Bluetooth (mapeamento padrão do navegador), teclado, toque
// e o giro do celular como volante.
// Devolve sempre os mesmos campos, já tratados (zona morta, curva, filtros).

import { clamp } from './fisica/vetor.js';

export const OPCOES_PADRAO = {
  zonaMorta: 0.06,       // fração do curso do analógico ignorada no centro
  linearidade: 1.4,      // 1 = linear; maior = mais suave no centro
  reducaoVelocidade: 0.45, // quanto o esterço máximo cai a 140 km/h (0 = nada)
  velocidadeVolante: 4.0,  // fração do curso por segundo no teclado e no toque
  curvaAcelerador: 1.0,
  curvaFreio: 1.3,
};

// Raio (px) da área do dedo encostado na tela; 0 se o navegador não informa.
// No iPhone vem do raio do toque do sistema (desde o iOS 10), mas em degraus de
// uns 13 px: a ponta do dedo dá 25 e o dedo achatado 38, sem nada no meio.
export const raioToque = (d) => Math.max(d.radiusX || 0, d.radiusY || 0);

// O quanto o dedo apertou desde que encostou, em px: apertando, o dedo achata e a
// área cresce para o lado da palma, então o ponto do toque (o centro da área) anda
// alguns milímetros, aos poucos. Isso é contínuo; a área entra com peso pequeno,
// porque vem em degraus (cada degrau vira um pulo). Com soVertical conta só o que
// o toque andou para cima ou para baixo: sem o giro, arrastar para os lados esterça
// e não pode virar aperto.
export const PESO_RAIO = 0.25;
export function apertoToque(x0, y0, r0, x, y, r, soVertical = false) {
  const andou = soVertical ? Math.abs(y - y0) : Math.hypot(x - x0, y - y0);
  return andou + PESO_RAIO * Math.max(0, r - r0);
}

const BOTAO = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, CIMA: 12, BAIXO: 13, ESQ: 14, DIR: 15 };

export class Entrada {
  constructor(opcoes = {}) {
    this.op = { ...OPCOES_PADRAO, ...opcoes };
    this.saida = { direcao: 0, acelerador: 0, freio: 0, freioMao: 0 };
    this.eventos = []; // 'subir', 'descer', 'camera', 'pausa', 'recolocar', 'telemetria'
    this.teclas = new Set();
    this.toque = { direcao: null, acelerador: 0, freio: 0, freioMao: 0 };
    this.rotacao = 0;          // 0, 90 ou -90: tela girada pelo jogo
    this.giro = null;          // sensor (giro.js), quando ligado
    this.modoDirecao = 'giro'; // 'giro' ou 'arrastar' (no toque)
    this.pedal = 'altura';     // 'altura' (posição do dedo) ou 'forca' (área do dedo encostado)
    this.forca = null;         // calibração da força: raio na ponta e achatado { min, max }, aperto e apertoV (px)
    this.pedalSuave = { acelerador: 0, freio: 0 };
    this.volanteMax = 195 * Math.PI / 180; // ângulo do volante no batente
    this.controle = null;      // nome do controle conectado
    this.fonte = 'teclado';    // última fonte usada
    this.botoesAntes = [];
    this.volanteTeclado = 0;
    this._ligarTeclado();
    addEventListener('gamepadconnected', (e) => { this.controle = e.gamepad.id; this.fonte = 'controle'; });
    addEventListener('gamepaddisconnected', () => { this.controle = null; });
  }

  _ligarTeclado() {
    const mapa = {
      KeyE: 'subir', KeyQ: 'descer', KeyC: 'camera', Escape: 'pausa', KeyP: 'pausa',
      KeyR: 'recolocar', KeyT: 'telemetria',
    };
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      this.teclas.add(e.code);
      this.fonte = 'teclado';
      if (mapa[e.code]) this.eventos.push(mapa[e.code]);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.teclas.delete(e.code));
    addEventListener('blur', () => this.teclas.clear());
  }

  // Converte um ponto da tela para as coordenadas do jogo (a tela pode estar
  // girada 90° pelo próprio jogo quando o celular trava em retrato).
  _pontoJogo(cx, cy) {
    const W = innerWidth, H = innerHeight;
    if (this.rotacao === 90) return { x: cy, y: W - cx, w: H, h: W };
    if (this.rotacao === -90) return { x: H - cy, y: cx, w: H, h: W };
    return { x: cx, y: cy, w: W, h: H };
  }

  // Toque: metade esquerda da tela freia, metade direita acelera. Quanto mais
  // alto o dedo, mais forte (12% embaixo, 100% a um quinto do alto); ou, no modo
  // força, quanto mais o dedo aperta depois de encostar (achata e o toque anda
  // para o lado da palma), de 12% na ponta a 100% no achatado da calibração; o
  // dedo que já encosta achatado vale pelo tamanho da área. Os botões (freio de
  // mão, marchas, câmera, centro) ficam por cima das metades. Sem o giro do
  // celular, arrastar o último dedo para os lados esterça.
  ligarToque(el, barras = {}) {
    const t = this.toque;
    const ativos = new Map(); // id do dedo -> { papel, x0, botao, ordem }
    let ordem = 0;
    const altura = (p) => clamp(0.12 + 0.88 * (0.92 * p.h - p.y) / (0.72 * p.h), 0.12, 1);
    const valor = (a, p, d) => {
      const c = this.forca;
      if (this.pedal !== 'forca' || !c) return altura(p);
      const r = raioToque(d);
      const inicial = c.max > c.min ? clamp((a.r0 - c.min) / (c.max - c.min), 0, 1) : 0;
      const vertical = !this.usandoGiro && c.apertoV > 0; // arrastar para os lados esterça
      const aperto = apertoToque(a.x0, a.y0, a.r0, p.x, p.y, r, vertical) / (vertical ? c.apertoV : c.aperto);
      return 0.12 + 0.88 * Math.max(inicial, clamp(aperto, 0, 1));
    };
    const mostrar = () => {
      barras.freio?.style.setProperty('--v', t.freio.toFixed(3));
      barras.acelerador?.style.setProperty('--v', t.acelerador.toFixed(3));
    };
    // o valor de cada pedal é o do dedo mais recente naquela metade
    const recalcular = () => {
      let fr = null, ac = null, ult = null;
      for (const a of ativos.values()) {
        if (a.papel === 'freio' && (!fr || a.ordem > fr.ordem)) fr = a;
        if (a.papel === 'acelerador' && (!ac || a.ordem > ac.ordem)) ac = a;
        if ((a.papel === 'freio' || a.papel === 'acelerador') && (!ult || a.ordem > ult.ordem)) ult = a;
      }
      t.freio = fr ? fr.v : 0;
      t.acelerador = ac ? ac.v : 0;
      t.direcao = ult ? clamp(ult.dx / (0.17 * ult.w), -1, 1) : null;
      mostrar();
    };
    const inicio = (e) => {
      for (const d of e.changedTouches) {
        const alvo = document.elementFromPoint(d.clientX, d.clientY);
        const botao = alvo?.closest('[data-toque]');
        const papelBotao = botao && el.contains(botao) ? botao.dataset.toque : null;
        e.preventDefault();
        this.fonte = 'toque';
        const p = this._pontoJogo(d.clientX, d.clientY);
        if (papelBotao === 'freioMao') {
          ativos.set(d.identifier, { papel: 'freioMao', botao, ordem: ++ordem });
          t.freioMao = 1; botao.classList.add('ativo');
        } else if (papelBotao && papelBotao !== 'zona') {
          this.eventos.push(papelBotao);
          botao.classList.add('ativo');
          setTimeout(() => botao.classList.remove('ativo'), 140);
        } else {
          const papel = p.x < p.w / 2 ? 'freio' : 'acelerador';
          const a = { papel, x0: p.x, y0: p.y, r0: raioToque(d), dx: 0, w: p.w, v: 0, ordem: ++ordem };
          a.v = valor(a, p, d);
          ativos.set(d.identifier, a);
        }
      }
      recalcular();
    };
    const mover = (e) => {
      for (const d of e.changedTouches) {
        const a = ativos.get(d.identifier);
        if (!a) continue;
        e.preventDefault();
        if (a.papel === 'freio' || a.papel === 'acelerador') {
          const p = this._pontoJogo(d.clientX, d.clientY);
          a.v = valor(a, p, d); a.dx = p.x - a.x0; a.w = p.w;
        }
      }
      recalcular();
    };
    const fim = (e) => {
      for (const d of e.changedTouches) {
        const a = ativos.get(d.identifier);
        if (!a) continue;
        ativos.delete(d.identifier);
        if (a.papel === 'freioMao') { t.freioMao = 0; a.botao.classList.remove('ativo'); }
      }
      recalcular();
    };
    el.addEventListener('touchstart', inicio, { passive: false });
    el.addEventListener('touchmove', mover, { passive: false });
    el.addEventListener('touchend', fim);
    el.addEventListener('touchcancel', fim);
    this._soltarToques = () => { ativos.clear(); t.freioMao = 0; recalcular(); };
  }

  soltarToques() { this._soltarToques?.(); }

  get usandoGiro() { return this.modoDirecao === 'giro' && !!this.giro && this.giro.recebendo; }

  _curvaDirecao(v) {
    const op = this.op;
    const a = Math.abs(v);
    if (a < op.zonaMorta) return 0;
    const n = (a - op.zonaMorta) / (1 - op.zonaMorta);
    return Math.sign(v) * Math.pow(n, op.linearidade);
  }

  // Lê tudo uma vez por quadro. dt em segundos; vel em m/s (para a redução de esterço).
  ler(dt, vel) {
    const op = this.op, s = this.saida;
    let dir = 0, acel = 0, freio = 0, mao = 0;
    let usouControle = false, semReducao = false;
    // com o giro do celular ligado, o celular é a fonte (mesmo antes do primeiro toque)
    if (this.usandoGiro && this.fonte === 'teclado' && this.teclas.size === 0) this.fonte = 'toque';

    // Controle
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (gp) {
      this.controle = gp.id;
      const b = gp.buttons;
      const val = (i) => (b[i] ? (typeof b[i].value === 'number' ? b[i].value : (b[i].pressed ? 1 : 0)) : 0);
      const ax = gp.axes[0] || 0;
      const rt = val(BOTAO.RT), lt = val(BOTAO.LT);
      const algo = Math.abs(ax) > op.zonaMorta || rt > 0.02 || lt > 0.02 || b.some((x) => x && x.pressed);
      if (algo) { this.fonte = 'controle'; usouControle = true; }
      if (this.fonte === 'controle') {
        dir = this._curvaDirecao(ax);
        acel = Math.pow(rt, op.curvaAcelerador);
        freio = Math.pow(lt, op.curvaFreio);
        mao = val(BOTAO.A) > 0.5 || val(BOTAO.X) > 0.5 ? 1 : 0;
        // eventos na borda de subida
        const borda = (i) => (b[i]?.pressed && !this.botoesAntes[i]);
        if (borda(BOTAO.RB)) this.eventos.push('subir');
        if (borda(BOTAO.LB)) this.eventos.push('descer');
        if (borda(BOTAO.Y)) this.eventos.push('camera');
        if (borda(BOTAO.MENU)) this.eventos.push('pausa');
        if (borda(BOTAO.VIEW)) this.eventos.push('recolocar');
        if (borda(BOTAO.CIMA)) this.eventos.push('telemetria');
        this.botoesAntes = b.map((x) => !!x?.pressed);
      }
    }

    if (!usouControle && this.fonte === 'teclado') {
      const k = this.teclas;
      const esq = k.has('ArrowLeft') || k.has('KeyA');
      const dirk = k.has('ArrowRight') || k.has('KeyD');
      const alvo = (dirk ? 1 : 0) - (esq ? 1 : 0);
      const taxa = op.velocidadeVolante * dt * (alvo === 0 || Math.sign(alvo) !== Math.sign(this.volanteTeclado) ? 2 : 1);
      this.volanteTeclado += clamp(alvo - this.volanteTeclado, -taxa, taxa);
      dir = this.volanteTeclado;
      acel = k.has('ArrowUp') || k.has('KeyW') ? 1 : 0;
      freio = k.has('ArrowDown') || k.has('KeyS') ? 1 : 0;
      mao = k.has('Space') ? 1 : 0;
    } else if (!usouControle && this.fonte === 'toque') {
      const t = this.toque;
      if (this.usandoGiro) {
        // volante do carro no mesmo ângulo do celular: sem zona morta, curva ou redução
        dir = clamp(this.giro.volante / this.volanteMax, -1, 1);
        this.volanteTeclado = dir;
        semReducao = true;
      } else {
        const alvo = t.direcao === null ? 0 : this._curvaDirecao(t.direcao);
        const taxa = op.velocidadeVolante * 1.5 * dt;
        this.volanteTeclado += clamp(alvo - this.volanteTeclado, -taxa, taxa);
        dir = this.volanteTeclado;
      }
      let ac = t.acelerador, fr = t.freio;
      if (this.pedal === 'forca' && this.forca) {
        // a área do dedo vem em degraus: passa de um para o outro em ~70 ms (soltar zera na hora)
        const k = 1 - Math.exp(-dt / 0.07), ps = this.pedalSuave;
        ps.acelerador = ac > 0 ? ps.acelerador + (ac - ps.acelerador) * k : 0;
        ps.freio = fr > 0 ? ps.freio + (fr - ps.freio) * k : 0;
        ac = ps.acelerador; fr = ps.freio;
      }
      acel = ac; freio = Math.pow(fr, op.curvaFreio); mao = t.freioMao;
    }

    // Redução do esterço com a velocidade (como a opção do ACR)
    const kmh = Math.abs(vel) * 3.6;
    const red = semReducao ? 1 : 1 - op.reducaoVelocidade * clamp((kmh - 20) / 120, 0, 1);
    s.direcao = clamp(dir, -1, 1) * red;
    s.acelerador = clamp(acel, 0, 1);
    s.freio = clamp(freio, 0, 1);
    s.freioMao = clamp(mao, 0, 1);
    return s;
  }

  pegarEventos() {
    const e = this.eventos;
    this.eventos = [];
    return e;
  }
}
