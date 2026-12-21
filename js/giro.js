// Volante pelo giro do celular. O ângulo vem da direção da gravidade no plano
// da tela (acelerômetro com gravidade), então girar o aparelho como um volante
// muda o ângulo 1 para 1, em qualquer posição em que ele esteja sendo segurado.
// O ângulo é contínuo (passa de 180°), porque o volante do Impreza vai até 195°
// para cada lado.
//
// Sinais: a norma diz que, com o aparelho deitado de tela para cima, z = +9,8
// (a reação do apoio, para cima). O iOS entrega o contrário. O sinal é
// corrigido e, quando a tela está deitada sem trava, conferido com a
// orientação que o sistema informa (e guardado).

const CHAVE = 'rali-giro-sinal';
const ehIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export class Giro {
  constructor() {
    this.g = { x: 0, y: 9.8, z: 0 };   // gravidade filtrada, convenção da norma (aponta para cima)
    this.angulo = 0;                  // ângulo contínuo da gravidade no plano da tela (rad)
    this.zero = 0;                    // ângulo com o volante reto
    this.nivel = null;                // ângulo com a imagem nivelada reta (null: pela gravidade)
    this.ligado = false;              // permissão pedida e ouvindo
    this._ang = 0; this._ok = false; this._t = 0; this._ultimo = -1e9;
    let guardado = 0;
    try { guardado = Number(localStorage.getItem(CHAVE)) || 0; } catch { guardado = 0; }
    this.sinal = guardado === 1 || guardado === -1 ? guardado : (ehIOS ? -1 : 1);
    this._ouvir = (e) => this._evento(e);
  }

  // Precisa ser chamado dentro de um toque (o iOS só pergunta assim).
  // Devolve uma promessa: true se a permissão foi dada (ou não é pedida).
  ligar() {
    if (this.ligado) return Promise.resolve(true);
    if (this._pedido) return this._pedido;
    if (typeof DeviceMotionEvent === 'undefined') return Promise.resolve(false);
    const ouvir = () => {
      if (!this.ligado) { addEventListener('devicemotion', this._ouvir); this.ligado = true; }
      return true;
    };
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        this._pedido = DeviceMotionEvent.requestPermission().then((r) => (r === 'granted' ? ouvir() : false), () => false)
          .finally(() => { this._pedido = null; });
        return this._pedido;
      } catch { return Promise.resolve(false); }
    }
    return Promise.resolve(ouvir());
  }

  _evento(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null) return;
    const agora = performance.now() / 1000;
    const dt = this._t ? Math.min(0.1, Math.max(0.002, agora - this._t)) : 0.016;
    this._t = agora;
    const s = this.sinal, gx = a.x * s, gy = a.y * s, gz = (a.z || 0) * s;
    const g = this.g;
    if (!this._ok) { g.x = gx; g.y = gy; g.z = gz; } else {
      // filtro curto: tira o tremor da mão sem atrasar o volante
      const k = 1 - Math.exp(-dt / 0.035);
      g.x += (gx - g.x) * k; g.y += (gy - g.y) * k; g.z += (gz - g.z) * k;
    }
    const ang = Math.atan2(g.x, g.y);
    if (!this._ok) { this.angulo = ang; this.zero = ang; this._ok = true; } else {
      let d = ang - this._ang;
      d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      // com o aparelho quase deitado o ângulo fica instável: ignora saltos
      if (Math.hypot(g.x, g.y) > 3) this.angulo += d;
    }
    this._ang = ang;
    this._ultimo = performance.now();
    this._conferirSinal();
  }

  // Tela deitada e sem trava: o sistema diz para que lado o aparelho girou.
  // 90 = girado no sentido anti-horário (topo para a esquerda): x da norma para cima.
  _conferirSinal() {
    if (innerWidth <= innerHeight) return;
    let o = typeof window.orientation === 'number' ? window.orientation : null;
    if (o === null && screen.orientation && typeof screen.orientation.angle === 'number') o = screen.orientation.angle;
    if (o !== 90 && o !== -90 && o !== 270) return;
    const esperado = o === 90 ? 1 : -1;
    if (Math.abs(this.g.x) < 7) return;
    if (Math.sign(this.g.x) !== esperado) {
      this.sinal = -this.sinal;
      this.g.x = -this.g.x; this.g.y = -this.g.y; this.g.z = -this.g.z;
      this._ang = Math.atan2(this.g.x, this.g.y);
      this.angulo += Math.PI; this.zero += Math.PI;
      if (this.nivel !== null) this.nivel += Math.PI;
      try { localStorage.setItem(CHAVE, String(this.sinal)); } catch { /* sem armazenamento */ }
    }
  }

  get recebendo() { return this._ok && performance.now() - this._ultimo < 600; }
  // Marca a posição atual como volante reto e, junto, como imagem nivelada reta
  // (botão ⊙ e contagem). Sem o sensor, a imagem volta a se nivelar pela gravidade.
  calibrar() { this.zero = this.angulo; this.nivel = this.recebendo ? this.angulo : null; }
  // ângulo do volante em radianos: positivo = girado no sentido horário (para a direita)
  get volante() { return this.zero - this.angulo; }

  // Para que lado o aparelho está deitado: +1 com o topo para a esquerda,
  // -1 com o topo para a direita, 0 em pé ou deitado na mesa. Com folga para
  // não ficar trocando perto de 45°.
  ladoPaisagem(antes = 0) {
    if (!this.recebendo) return 0;
    const g = this.g, n = Math.hypot(g.x, g.y);
    if (n < 4) return antes;
    const c = g.x / n;
    if (antes !== 0 && Math.sign(c) === antes && Math.abs(c) > 0.5) return antes;
    if (c > 0.8) return 1;
    if (c < -0.8) return -1;
    return Math.abs(c) < 0.5 ? 0 : antes;
  }
}
