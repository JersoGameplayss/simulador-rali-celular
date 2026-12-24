// Afloramentos de granito (as "peñas" de El Cóndor): a altura da rocha sobre o terreno, numa grade
// que ferramentas/penas.py tira da foto aérea. Três malhas: 1 m junto da estrada, 2,5 m até uns
// 100 m e 6 m até 300 m. A física usa as duas primeiras; o desenho é montado aos pedaços, só em
// volta da câmera.
const LADO = 64;   // células por pedaço
// até onde (m) cada malha é desenhada
export const ALCANCE_PENAS = [420, 700, 1100];

export class Penas {
  constructor(D) {
    this.niveis = D.niveis.map((N) => {
      const b = atob(N.d), pedacos = new Map();
      for (let q = 0, k = 0; k < N.n; k++) {
        const tx = b.charCodeAt(q++), tz = b.charCodeAt(q++), h = new Uint8Array(LADO * LADO);
        for (let i = 0; i < h.length;) {
          const v = b.charCodeAt(q++);
          if (v) h[i++] = v; else i += b.charCodeAt(q++);
        }
        pedacos.set(tz * 256 + tx, h);
      }
      return { passo: N.passo, x0: N.x0, z0: N.z0, pedacos };
    });
    this.u = D.u;
  }

  // Altura (m) no ponto (i, j) da grade de um nível
  _em(N, i, j) {
    if (i < 0 || j < 0) return 0;
    const p = N.pedacos.get((j >> 6) * 256 + (i >> 6));
    return p ? p[(j & 63) * LADO + (i & 63)] * this.u : 0;
  }

  _nivel(N, x, z) {
    const fx = (x - N.x0) / N.passo, fz = (z - N.z0) / N.passo, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
    const p = N.pedacos.get((j >> 6) * 256 + (i >> 6));
    if (!p && (i & 63) !== 63 && (j & 63) !== 63) return 0;
    return (this._em(N, i, j) * (1 - a) + this._em(N, i + 1, j) * a) * (1 - b) + (this._em(N, i, j + 1) * (1 - a) + this._em(N, i + 1, j + 1) * a) * b;
  }

  /** Altura da rocha sobre o terreno em (x, z), em m; 0 onde não há rocha. */
  altura(x, z) {
    return Math.max(this._nivel(this.niveis[0], x, z), this._nivel(this.niveis[1], x, z));
  }

  /** Pontos e triângulos de um pedaço. chao(x, z): altura do terreno. */
  malha(nivel, chave, chao) {
    const N = this.niveis[nivel], tx = chave & 255, tz = chave >> 8, i0 = tx * LADO, j0 = tz * LADO, n = LADO + 1;
    const H = new Float32Array((n + 1) * (n + 1));                // uma volta de vizinhos antes do pedaço
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = this._em(N, i0 + i - 1, j0 + j - 1);
    const id = new Int32Array((n + 1) * (n + 1)).fill(-1), pos = [], alt = [], tri = [];
    const ponto = (i, j) => {
      const k = j * (n + 1) + i;
      if (id[k] >= 0) return id[k];
      const gi = i0 + i - 1, gj = j0 + j - 1, h = H[k];
      // fora do alinhamento da grade, sempre igual para o mesmo ponto
      const s = Math.sin(gi * 12.9898 + gj * 78.233) * 43758.5453, t = Math.sin(gi * 39.346 + gj * 11.135) * 24634.6345;
      const x = N.x0 + (gi + 0.5 * (s - Math.floor(s)) - 0.25) * N.passo, z = N.z0 + (gj + 0.5 * (t - Math.floor(t)) - 0.25) * N.passo;
      pos.push(x, chao(x, z) + (h > 0 ? h : -0.5), z); alt.push(h);
      return (id[k] = alt.length - 1);
    };
    // cada pedaço fica com os quadrados que terminam nele, mais a beirada se o vizinho está vazio
    const viz = (a, b) => N.pedacos.has((tz + b) * 256 + tx + a);
    const iMax = viz(1, 0) ? n - 1 : n, jMax = viz(0, 1) ? n - 1 : n;
    for (let j = 0; j < jMax; j++) for (let i = 0; i < iMax; i++) {
      const a = H[j * (n + 1) + i], b = H[j * (n + 1) + i + 1], c = H[(j + 1) * (n + 1) + i], d = H[(j + 1) * (n + 1) + i + 1];
      if (!(a || b || c || d)) continue;
      const A = ponto(i, j), B = ponto(i + 1, j), C = ponto(i, j + 1), E = ponto(i + 1, j + 1);
      if (Math.abs(a - d) < Math.abs(b - c)) tri.push(A, C, E, A, E, B); else tri.push(A, C, B, B, C, E);
    }
    return { pos: new Float32Array(pos), alt: new Float32Array(alt), tri: new Uint16Array(tri) };
  }
}
