// Telemetria: grava a cerca de 333 Hz (um registro a cada 3 passos de 1 ms),
// com nomes de campo no estilo do gravador do ACR (acr_telemetry), para as duas
// gravações abrirem na mesma ferramenta de comparação depois.

const RODAS = ['fl', 'fr', 'rl', 'rr'];
const SUP = { asfalto: 0, cascalho: 1, cascalho_solto: 2, grama: 3, neve: 4, neve_funda: 5 };

export const CAMPOS = [
  'time', 'stage_distance', 'gas', 'brake', 'clutch', 'handbrake', 'steer_angle', 'gear', 'rpm', 'speed_kmh', 'turbo_boost',
  'local_velocity_x', 'local_velocity_y', 'local_velocity_z',
  'local_angular_vel_x', 'local_angular_vel_y', 'local_angular_vel_z',
  'g_force_x', 'g_force_y', 'g_force_z', 'heading', 'pitch', 'roll', 'pos_x', 'pos_y', 'pos_z',
  ...['wheel_slip', 'slip_ratio', 'slip_angle', 'wheel_load', 'wheel_angular_speed', 'suspension_travel', 'tyre_fx', 'tyre_fy', 'surface', 'tyre_core_temp']
    .flatMap((c) => RODAS.map((r) => `${c}_${r}`)),
];

const BLOCO = 8192;

export class Telemetria {
  constructor() {
    this.n = CAMPOS.length;
    this.limpar();
  }

  limpar() {
    this.blocos = [];
    this.linhas = 0;
    this.ultimo = new Float32Array(this.n);
  }

  // Marcha no padrão ACC/ACR: 0 = ré, 1 = neutro, 2 = primeira...
  static marchaAcc(m) { return m < 0 ? 0 : m + 1; }

  gravar(t, carro, s) {
    const b = Math.floor(this.linhas / BLOCO);
    if (b >= this.blocos.length) {
      if (this.blocos.length >= 400) return; // limite de memória (~1 h de gravação)
      this.blocos.push(new Float32Array(BLOCO * this.n));
    }
    const a = this.blocos[b];
    let k = (this.linhas % BLOCO) * this.n;
    const o = k;
    const ent = carro.entrada;
    const ex = carro.ex, ey = carro.ey, ez = carro.ez, v = carro.vel, acc = carro.accW;
    // velocidade e aceleração no carro: x lateral (direita +), y vertical, z longitudinal (frente +)
    const vx = v.x * ez.x + v.y * ez.y + v.z * ez.z;
    const vy = v.x * ey.x + v.y * ey.y + v.z * ey.z;
    const vz = v.x * ex.x + v.y * ex.y + v.z * ex.z;
    const ax = acc.x * ez.x + acc.y * ez.y + acc.z * ez.z;
    const ay = acc.x * ey.x + (acc.y + 9.81) * ey.y + acc.z * ey.z;
    const az = acc.x * ex.x + acc.y * ex.y + acc.z * ex.z;
    a[k++] = t; a[k++] = s; a[k++] = ent.acelerador; a[k++] = ent.freio; a[k++] = 1 - carro.caixa.emb;
    a[k++] = ent.freioMao; a[k++] = ent.direcao; a[k++] = Telemetria.marchaAcc(carro.caixa.marcha);
    a[k++] = carro.rpm; a[k++] = vz * 3.6; a[k++] = carro.motor.boost;
    a[k++] = vx; a[k++] = vy; a[k++] = vz;
    a[k++] = carro.w.z; a[k++] = carro.w.y; a[k++] = carro.w.x;
    a[k++] = ax / 9.81; a[k++] = ay / 9.81; a[k++] = az / 9.81;
    a[k++] = Math.atan2(ex.z, ex.x); a[k++] = Math.asin(Math.max(-1, Math.min(1, ex.y))); a[k++] = Math.asin(Math.max(-1, Math.min(1, ez.y)));
    a[k++] = carro.pos.x; a[k++] = carro.pos.y; a[k++] = carro.pos.z;
    const R = carro.rodas;
    for (let i = 0; i < 4; i++) a[k++] = R[i].e.rho;
    for (let i = 0; i < 4; i++) a[k++] = R[i].e.sx;
    for (let i = 0; i < 4; i++) a[k++] = Math.atan(R[i].e.sy) * 57.29578;
    for (let i = 0; i < 4; i++) a[k++] = R[i].Fz;
    for (let i = 0; i < 4; i++) a[k++] = R[i].omega;
    for (let i = 0; i < 4; i++) a[k++] = R[i].x;
    for (let i = 0; i < 4; i++) a[k++] = R[i].e.Fx;
    for (let i = 0; i < 4; i++) a[k++] = R[i].e.Fy;
    for (let i = 0; i < 4; i++) a[k++] = R[i].contato ? (SUP[R[i].sup] ?? 9) : -1;
    for (let i = 0; i < 4; i++) a[k++] = R[i].e.T;
    this.ultimo.set(a.subarray(o, o + this.n));
    this.linhas++;
  }

  get duracao() { return this.linhas / 333.33; }

  // Monta o CSV. Para não travar a tela, devolve partes de texto.
  csv() {
    const partes = [CAMPOS.join(',') + '\n'];
    const n = this.n;
    let linha = [];
    for (let r = 0; r < this.linhas; r++) {
      const a = this.blocos[Math.floor(r / BLOCO)];
      const o = (r % BLOCO) * n;
      const cols = new Array(n);
      for (let c = 0; c < n; c++) {
        const v = a[o + c];
        cols[c] = Number.isInteger(v) ? v : +v.toPrecision(6);
      }
      linha.push(cols.join(','));
      if (linha.length >= 2000) { partes.push(linha.join('\n') + '\n'); linha = []; }
    }
    if (linha.length) partes.push(linha.join('\n') + '\n');
    return partes.join('');
  }
}
