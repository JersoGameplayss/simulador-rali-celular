// Entrada: controle Bluetooth (mapeamento padrão do navegador), teclado e toque.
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

const BOTAO = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, CIMA: 12, BAIXO: 13, ESQ: 14, DIR: 15 };

export class Entrada {
  constructor(opcoes = {}) {
    this.op = { ...OPCOES_PADRAO, ...opcoes };
    this.saida = { direcao: 0, acelerador: 0, freio: 0, freioMao: 0 };
    this.eventos = []; // 'subir', 'descer', 'camera', 'pausa', 'recolocar', 'telemetria'
    this.teclas = new Set();
    this.toque = { direcao: null, acelerador: 0, freio: 0, freioMao: 0 };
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

  // Liga os controles de toque aos elementos da tela.
  ligarToque(el) {
    const t = this.toque;
    const ativos = new Map(); // id do dedo -> papel
    const valorPedal = (alvo, y) => {
      const r = alvo.getBoundingClientRect();
      // embaixo do pedal = 35%, em cima = 100%
      return clamp(0.35 + 0.65 * (r.bottom - y) / r.height, 0.35, 1);
    };
    const inicio = (e) => {
      for (const d of e.changedTouches) {
        const alvo = document.elementFromPoint(d.clientX, d.clientY);
        const papel = alvo?.closest('[data-toque]')?.dataset.toque;
        if (!papel) continue;
        e.preventDefault();
        this.fonte = 'toque';
        const botao = alvo.closest('[data-toque]');
        if (papel === 'volante') {
          ativos.set(d.identifier, { papel, x0: d.clientX, botao });
          t.direcao = 0;
        } else if (papel === 'acelerador' || papel === 'freio') {
          ativos.set(d.identifier, { papel, botao });
          t[papel] = valorPedal(botao, d.clientY);
          botao.classList.add('ativo');
        } else if (papel === 'freioMao') {
          ativos.set(d.identifier, { papel, botao });
          t.freioMao = 1; botao.classList.add('ativo');
        } else {
          this.eventos.push(papel);
          botao.classList.add('ativo');
          setTimeout(() => botao.classList.remove('ativo'), 120);
        }
      }
    };
    const mover = (e) => {
      for (const d of e.changedTouches) {
        const a = ativos.get(d.identifier);
        if (!a) continue;
        e.preventDefault();
        if (a.papel === 'volante') {
          const curso = Math.min(innerWidth * 0.16, 140);
          t.direcao = clamp((d.clientX - a.x0) / curso, -1, 1);
          a.botao.style.setProperty('--dir', t.direcao.toFixed(3));
        } else if (a.papel === 'acelerador' || a.papel === 'freio') {
          t[a.papel] = valorPedal(a.botao, d.clientY);
        }
      }
    };
    const fim = (e) => {
      for (const d of e.changedTouches) {
        const a = ativos.get(d.identifier);
        if (!a) continue;
        ativos.delete(d.identifier);
        if (a.papel === 'volante') { t.direcao = null; a.botao.style.setProperty('--dir', '0'); }
        else if (a.papel === 'acelerador' || a.papel === 'freio') { t[a.papel] = 0; a.botao.classList.remove('ativo'); }
        else if (a.papel === 'freioMao') { t.freioMao = 0; a.botao.classList.remove('ativo'); }
      }
    };
    el.addEventListener('touchstart', inicio, { passive: false });
    el.addEventListener('touchmove', mover, { passive: false });
    el.addEventListener('touchend', fim);
    el.addEventListener('touchcancel', fim);
  }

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
    let usouControle = false;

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
      const alvo = t.direcao === null ? 0 : this._curvaDirecao(t.direcao);
      const taxa = op.velocidadeVolante * 1.5 * dt;
      this.volanteTeclado += clamp(alvo - this.volanteTeclado, -taxa, taxa);
      dir = this.volanteTeclado;
      acel = t.acelerador; freio = Math.pow(t.freio, op.curvaFreio); mao = t.freioMao;
    }

    // Redução do esterço com a velocidade (como a opção do ACR)
    const kmh = Math.abs(vel) * 3.6;
    const red = 1 - op.reducaoVelocidade * clamp((kmh - 20) / 120, 0, 1);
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
