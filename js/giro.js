// Volante pelo giro do celular. O ângulo vem da direção da gravidade no plano
// da tela (acelerômetro com gravidade), então girar o aparelho como um volante
// muda o ângulo 1 para 1, em qualquer posição em que ele esteja sendo segurado.
// Nos giros rápidos (um pêndulo escandinavo) quem manda é o giroscópio, porque a
// mão acelera o aparelho e tira a gravidade medida do lugar.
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
    // Giroscópio: nos giros rápidos a mão acelera o aparelho e a gravidade medida sai do
    // lugar; a velocidade de giro não sofre com isso. O eixo e o sinal mudam de sistema
    // para sistema, então são achados comparando com a própria gravidade (ver _giroscopio).
    this.anguloG = 0;                 // ângulo só pela gravidade (contínuo)
    this.eixo = -1; this.ganho = 0;   // componente da velocidade de giro que é o volante, e o sinal
    this._sxx = [0, 0, 0]; this._sxy = [0, 0, 0]; this._syy = 0;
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
    if (!this._ok) { this.angulo = this.anguloG = ang; this.zero = ang; this._ok = true; } else {
      let d = ang - this._ang;
      d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      // com o aparelho quase deitado o ângulo fica instável: ignora saltos
      const firme = Math.hypot(g.x, g.y) > 3;
      if (firme) this.anguloG += d;
      // mão parada: o que o sensor mede é só a gravidade (9,8 m/s²)
      const calmo = firme && Math.abs(Math.hypot(a.x, a.y, a.z || 0) - 9.81) < 1.2;
      this._giroscopio(e.rotationRate, firme ? d : 0, dt, calmo);
    }
    this._ang = ang;
    this._ultimo = performance.now();
    this._conferirSinal();
  }

  // Junta o giroscópio com a gravidade. O ângulo anda pela velocidade de giro (sem atraso e
  // sem sofrer com a aceleração da mão) e é puxado devagar para o da gravidade, que não
  // deriva. Qual das três componentes é o giro em torno da tela, e com que sinal, sai da
  // comparação com a variação do ângulo da gravidade, feita só com a mão calma (medida perto
  // de 9,8 m/s²): só entra depois de bater bem com ela, e sai se deixar de bater. Sem
  // giroscópio, fica só a gravidade, como antes.
  _giroscopio(rr, d, dt, calmo) {
    const v = rr ? [rr.alpha, rr.beta, rr.gamma] : null;
    if (!v || v.some((x) => typeof x !== 'number' || !Number.isFinite(x))) {
      this.eixo = -1; this.angulo = this.anguloG; return;
    }
    // a comparação só conta com a mão calma: num giro brusco a gravidade medida não presta
    const K = Math.PI / 180 * dt, esq = calmo ? Math.exp(-dt / 12) : 1, pd = calmo ? d : 0;
    this._syy = this._syy * esq + pd * pd;
    let melhor = -1, forca = 0;
    for (let i = 0; i < 3; i++) {
      const x = calmo ? v[i] * K : 0;
      this._sxx[i] = this._sxx[i] * esq + x * x;
      this._sxy[i] = this._sxy[i] * esq + x * pd;
      const c = this._sxx[i] > 0.004 && this._syy > 0.004 ? this._sxy[i] / Math.sqrt(this._sxx[i] * this._syy) : 0;
      if (Math.abs(c) > Math.abs(forca)) { forca = c; melhor = i; }
    }
    if (this.eixo < 0) {
      // entra: bate bem com a gravidade e na mesma escala (graus por segundo)
      const incl = melhor >= 0 ? Math.abs(this._sxy[melhor]) / this._sxx[melhor] : 0;
      if (Math.abs(forca) > 0.8 && incl > 0.6 && incl < 1.6) { this.eixo = melhor; this.ganho = Math.sign(forca); }
    } else {
      const i = this.eixo;
      const c = this._sxx[i] > 0.004 && this._syy > 0.004 ? this._sxy[i] / Math.sqrt(this._sxx[i] * this._syy) : this.ganho;
      if (c * this.ganho < 0.3) this.eixo = -1;
    }
    if (this.eixo < 0) {
      // sem giroscópio confiável: volta para a gravidade sem dar tranco
      this.angulo += d;
      this.angulo += (this.anguloG - this.angulo) * Math.min(1, dt / 0.15);
      return;
    }
    this.angulo += this.ganho * v[this.eixo] * K;
    if (calmo) this.angulo += (this.anguloG - this.angulo) * (1 - Math.exp(-dt / 0.7));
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
      this.angulo += Math.PI; this.anguloG += Math.PI; this.zero += Math.PI;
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
