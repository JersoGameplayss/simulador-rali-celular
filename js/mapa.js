// Mapa do menu de pistas: relevo com sombra e curvas de nível (nas estradas de verdade,
// a mesma grade do Copernicus DEM que faz as montanhas do jogo), o traçado, largada,
// chegada e o perfil de altitude. Norte para cima: no jogo x é leste e z é sul.

const TERRA = '#f2c200', ASFALTO = '#e9edf5', TINTA = '#f4f6fb', SUAVE = '#b9c4dd';
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const metros = (v) => Math.round(v).toLocaleString('pt-BR') + ' m';

// Imagem do relevo, um ponto por ponto da grade: cor pela altitude e sombra com o sol a noroeste
const relevos = new WeakMap();
function imagemRelevo(est) {
  const R = est.relevo;
  if (relevos.has(R)) return relevos.get(R);
  const { nx, nz, passo, dm } = R, cv = document.createElement('canvas');
  cv.width = nx; cv.height = nz;
  const g = cv.getContext('2d'), im = g.createImageData(nx, nz);
  let lo = Infinity, hi = -Infinity;
  for (const v of dm) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const H = (i, j) => dm[limitar(j, 0, nz - 1) * nx + limitar(i, 0, nx - 1)] / 10;
  // Gales é verde até o alto; na Grécia a serra seca vai para o ocre
  const faixas = est.nevado ? [[62, 82, 94], [104, 126, 138], [152, 170, 182], [200, 212, 222]] : est.visual === 'islandia' ? [[58, 66, 56], [86, 92, 74], [94, 80, 66], [118, 98, 80]] : est.visual === 'pikes' ? [[36, 58, 50], [70, 82, 62], [122, 108, 82], [172, 156, 138]] : est.tema === 'gales' || est.visual === 'zelandia' || est.visual === 'whaanga' || est.visual === 'fafe' ? [[34, 54, 46], [54, 78, 54], [86, 102, 66], [126, 128, 92]] : [[30, 50, 46], [62, 72, 54], [104, 96, 70], [150, 134, 104]];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const h = H(i, j), k = (j * nx + i) * 4;
    let c;
    if (h <= est.nivelMar + 0.6) c = [24, 52, 84];
    else {
      const dx = (H(i + 1, j) - H(i - 1, j)) / (2 * passo), dz = (H(i, j + 1) - H(i, j - 1)) / (2 * passo);
      const l = Math.hypot(dx, dz, 1), luz = limitar((dx * 0.52 + dz * 0.52 + 0.68) / l, 0, 1.25);
      const t = limitar((h * 10 - lo) / (hi - lo || 1), 0, 1) * (faixas.length - 1), a = Math.min(faixas.length - 2, Math.floor(t)), f = t - a;
      c = faixas[a].map((v, q) => (v + (faixas[a + 1][q] - v) * f) * (0.26 + 1.02 * luz));
    }
    im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const r = { cv, H, lo: lo / 10, hi: hi / 10 };
  relevos.set(R, r);
  return r;
}

// Curvas de nível a cada `eq` metros (segmentos por célula da grade)
function curvas(g, est, X, Z, eq) {
  const { x0, z0, passo, nx, nz } = est.relevo, { H } = imagemRelevo(est);
  g.beginPath();
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [H(i, j), H(i + 1, j), H(i + 1, j + 1), H(i, j + 1)];
    if (Math.max(...v) <= est.nivelMar + 0.6) continue;
    const base = est.altitudeLargada || 0;             // curvas em altitudes redondas acima do mar
    const n0 = Math.ceil((Math.min(...v) + base) / eq), n1 = Math.floor((Math.max(...v) + base) / eq);
    for (let n = n0; n <= n1; n++) {
      const h = n * eq - base, P = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if ((a < h) === (b < h)) continue;
        const t = (h - a) / (b - a), A = [[0, 0], [1, 0], [1, 1], [0, 1]][e], B = [[1, 0], [1, 1], [0, 1], [0, 0]][e];
        P.push([X(x0 + (i + A[0] + (B[0] - A[0]) * t) * passo), Z(z0 + (j + A[1] + (B[1] - A[1]) * t) * passo)]);
      }
      for (let k = 0; k + 1 < P.length; k += 2) { g.moveTo(...P[k]); g.lineTo(...P[k + 1]); }
    }
  }
  g.stroke();
}

/**
 * Desenha o mapa no canvas inteiro, com o traçado encaixado em `area` ({x, y, w, h}, em
 * pixels da página) e o perfil de altitude no pé dela. `conta`: curvas e grampos, em texto.
 */
export function desenharMapa(cv, est, area, conta = '') {
  const W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H || area.w < 60 || area.h < 60) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  let g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#101722'; g.fillRect(0, 0, W, H);

  const comPerfil = area.h >= 150;                     // tela muito baixa: só o traçado
  const altPerfil = limitar(area.h * 0.20, 30, 84);
  const cx = { x: area.x + 14, y: area.y + 16, w: area.w - 28, h: Math.max(30, area.h - (comPerfil ? altPerfil + 66 : 30)) };
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = est.inicio; i <= est.fim; i += 5) {
    x0 = Math.min(x0, est.px[i]); x1 = Math.max(x1, est.px[i]); z0 = Math.min(z0, est.pz[i]); z1 = Math.max(z1, est.pz[i]);
  }
  const esc = Math.min(cx.w / (x1 - x0 || 1), cx.h / (z1 - z0 || 1));
  if (!(esc > 0)) return;
  const X = (x) => cx.x + cx.w / 2 + (x - (x0 + x1) / 2) * esc, Z = (z) => cx.y + cx.h / 2 + (z - (z0 + z1) / 2) * esc;

  // ---------- terreno ----------
  if (est.relevo) {
    // numa camada à parte, que some aos poucos onde a grade do relevo acaba
    const R = est.relevo, r = imagemRelevo(est), camada = document.createElement('canvas'), g0 = g;
    camada.width = cv.width; camada.height = cv.height;
    g = camada.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(r.cv, X(R.x0 - R.passo / 2), Z(R.z0 - R.passo / 2), R.nx * R.passo * esc, R.nz * R.passo * esc);
    g.fillStyle = 'rgb(24,52,84)';
    for (const { p } of est.lagos || []) { g.beginPath(); for (let k = 0; k < p.length; k += 2) g.lineTo(X(p[k]), Z(p[k + 1])); g.fill(); }
    g.lineWidth = 0.6; g.strokeStyle = 'rgba(255,244,214,0.13)'; curvas(g, est, X, Z, 50);
    g.lineWidth = 0.9; g.strokeStyle = 'rgba(255,244,214,0.20)'; curvas(g, est, X, Z, 250);
    g.globalCompositeOperation = 'destination-in';
    const bx0 = X(R.x0), bx1 = X(R.x0 + (R.nx - 1) * R.passo), bz0 = Z(R.z0), bz1 = Z(R.z0 + (R.nz - 1) * R.passo);
    for (const [a, b, d] of [[bx0, bx1, 'x'], [bz0, bz1, 'z']]) {
      const gr = d === 'x' ? g.createLinearGradient(a, 0, b, 0) : g.createLinearGradient(0, a, 0, b), m = Math.min(0.45, 90 / (b - a));
      for (const [p, o] of [[0, 0], [m * 0.4, 0.28], [m, 1], [1 - m, 1], [1 - m * 0.4, 0.28], [1, 0]]) gr.addColorStop(p, `rgba(0,0,0,${o})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    g = g0;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(camada, 0, 0); g.restore();
  } else {
    // estágio gerado: só uma malha de 500 m
    const p = 500 * esc;
    g.lineWidth = 1; g.strokeStyle = 'rgba(185,196,221,0.09)'; g.beginPath();
    for (let x = X((x0 + x1) / 2) % p; x < W; x += p) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = Z((z0 + z1) / 2) % p; y < H; y += p) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
  }

  // escurece atrás dos botões e do texto do pé; o traçado e o perfil vão por cima
  const sombra = (gr, ...p) => { for (const [k, o] of p) gr.addColorStop(k, `rgba(9,12,18,${o})`); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  if (area.x > 100) sombra(g.createLinearGradient(0, 0, area.x + 90, 0), [0, 0.95], [0.62, 0.82], [1, 0]);
  sombra(g.createLinearGradient(0, H, 0, area.y + area.h - altPerfil - 60), [0, 0.96], [(H - area.y - area.h) / (H - area.y - area.h + altPerfil + 60), 0.88], [1, 0]);

  // ---------- traçado ----------
  const linha = (a, b) => {
    g.beginPath();
    for (let i = a; i <= b; i += 4) g.lineTo(X(est.px[i]), Z(est.pz[i]));
    g.lineTo(X(est.px[b]), Z(est.pz[b]));
    g.stroke();
  };
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = 'rgba(6,10,18,0.75)'; g.lineWidth = 7.5; linha(est.inicio, est.fim);
  const meio = limitar(est.sT, est.inicio, est.fim);     // até aqui asfalto, daqui em diante terra
  g.lineWidth = 3.5;
  if (meio > est.inicio) { g.strokeStyle = ASFALTO; linha(est.inicio, meio); }
  if (meio < est.fim) { g.strokeStyle = TERRA; linha(meio, est.fim); }
  g.strokeStyle = ASFALTO; for (const [a, b] of est.asfalto || []) if (b > est.inicio && a < est.fim) linha(Math.max(a, est.inicio), Math.min(b, est.fim));
  const fonte = (peso, px) => { g.font = `${peso} ${px}px Saira, system-ui, sans-serif`; };
  // rótulo do lado para onde a estrada não vai, se couber
  const ponta = (i, cor, txt, sobe = 0) => {
    const x = X(est.px[i]), y = Z(est.pz[i]), dentro = limitar(i === est.inicio ? i + 60 / esc : i - 60 / esc, est.inicio, est.fim) | 0;
    g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fillStyle = cor; g.fill(); g.lineWidth = 2.5; g.strokeStyle = TINTA; g.stroke();
    fonte(600, 13); g.textBaseline = 'middle';
    const l = g.measureText(txt).width, cabeD = x + 14 + l < area.x + area.w, cabeE = x - 14 - l > area.x;
    const dir = cabeD && (!cabeE || X(est.px[dentro]) <= x);
    g.textAlign = dir ? 'left' : 'right';
    g.lineWidth = 4; g.strokeStyle = 'rgba(6,10,18,0.8)'; g.strokeText(txt, x + (dir ? 13 : -13), y + sobe);
    g.fillStyle = TINTA; g.fillText(txt, x + (dir ? 13 : -13), y + sobe);
  };
  // largada e chegada quase no mesmo lugar (Cwmbiga): afasta os dois nomes na vertical
  const dy = Z(est.pz[est.fim]) - Z(est.pz[est.inicio]), perto = Math.abs(dy) < 18 && Math.abs(X(est.px[est.fim]) - X(est.px[est.inicio])) < 70;
  const abre = perto ? (18 - Math.abs(dy)) / 2 * (dy > 0 ? 1 : -1) : 0;
  ponta(est.fim, '#e0262b', 'Chegada', abre); ponta(est.inicio, '#2fae5b', 'Largada', -abre);

  // ---------- perfil de altitude ----------
  if (!comPerfil) return;
  const px0 = area.x + 14, pw = area.w - 28, py1 = area.y + area.h - 8, py0 = py1 - altPerfil;
  let lo = Infinity, hi = -Infinity;
  for (let i = est.inicio; i <= est.fim; i += 3) { lo = Math.min(lo, est.py[i]); hi = Math.max(hi, est.py[i]); }
  const total = est.fim - est.inicio, faixa = Math.max(hi - lo, 40);
  const PX = (i) => px0 + (i - est.inicio) / total * pw, PY = (h) => py1 - 4 - (h - lo) / faixa * (altPerfil - 12);
  g.fillStyle = 'rgba(8,13,24,0.72)'; g.beginPath(); g.roundRect(area.x, py0 - 20, area.w, altPerfil + 28, 10); g.fill();
  const area2 = () => { g.beginPath(); for (let i = est.inicio; i <= est.fim; i += 12) g.lineTo(PX(i), PY(est.py[i])); g.lineTo(PX(est.fim), PY(est.py[est.fim])); };
  area2(); g.lineTo(px0 + pw, py1); g.lineTo(px0, py1); g.closePath(); g.fillStyle = 'rgba(242,194,0,0.22)'; g.fill();
  area2(); g.lineWidth = 2; g.strokeStyle = TERRA; g.stroke();
  const base = est.altitudeLargada || 0, real = !!est.real;
  fonte(400, 12); g.fillStyle = SUAVE; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillText(real ? `Altitude: ${metros(base + lo)} a ${metros(base + hi)}` : `Desnível: ${metros(hi - lo)}`, px0, py0 - 5);
  g.textAlign = 'right'; g.fillText((total / 1000).toFixed(1).replace('.', ',') + ' km' + (conta ? `, ${conta}` : ''), px0 + pw, py0 - 5);
}
