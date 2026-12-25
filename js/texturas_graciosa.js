// As figuras da Estrada da Graciosa são arquivos, em dados/graciosa/ (ver ferramentas/graciosa_texturas.py): plantas montadas com folhas
// escaneadas e pisos fotografados. Elas só são baixadas quando a especial é escolhida, antes de o cenário ser montado.
import * as THREE from 'three';

const PASTA = 'dados/graciosa/', PLANTAS = ['arvores', 'baixas', 'fundo'];
// os pisos, com a cor lisa que fica no lugar enquanto a figura não chega
const PISOS = { pedra: '#969188', asfalto: '#5f5c5e', folhas: '#3a3220', rocha: '#606454', muro: '#464236', portal: '#604228', telha: '#964e2c', relva: '#4e682a', copas: '#344622', pedra_n: '#8080ff', asfalto_n: '#8080ff' };
const falta = new Set([...Object.keys(PISOS), ...PLANTAS]);
let T = null, vem = null;

/** Baixa uma figura. No celular uma das dezessete pode falhar no caminho, então insiste três vezes. */
async function figura(nome) {
  for (let vez = 1; ; vez++) try {
    return await new Promise((ok, erro) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => erro(new Error(`${PASTA}${nome}.webp não abriu`)); i.src = `${PASTA}${nome}.webp`; });
  } catch (e) { if (vez === 3) throw e; await new Promise((r) => setTimeout(r, 500 * vez)); }
}

function pontos(i, w = i.width, h = i.height) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data; c.width = c.height = 0; return d;             // (o Safari demora a soltar a memória de um canvas grande)
}

/** Uma folha de plantas: a cor de um arquivo e o recorte de outro. A primeira linha da figura é v = 0. */
async function plantas(nome) {
  const [c, a] = await Promise.all([figura(nome), figura(nome + '_a')]), C = pontos(c), A = pontos(a, c.width, c.height);
  for (let k = 3; k < C.length; k += 4) C[k] = A[k - 3];
  return { data: new Uint8Array(C.buffer), width: c.width, height: c.height };
}

// Sem figura, o piso fica liso e a planta fica transparente.
function vazias() {
  const S = {};
  for (const [n, cor] of Object.entries(PISOS)) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 4; x.fillStyle = cor; x.fillRect(0, 0, 4, 4);
    const t = S[n] = new THREE.Texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (!n.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace;
  }
  for (const n of PLANTAS) {
    const t = S[n] = new THREE.DataTexture(new Uint8Array(64), 4, 4, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; if (n === 'fundo') t.wrapS = THREE.RepeatWrapping;
  }
  for (const t of Object.values(S)) t.needsUpdate = true;
  return S;
}

/** Baixa o que falta, para dentro das mesmas texturas. O que não vier é pedido de novo na próxima vez que a especial for escolhida. */
export function prepararGraciosa() {
  T ||= vazias();
  return (vem ||= Promise.all([...falta].map(async (n) => {
    try { const i = await (PISOS[n] ? figura(n) : plantas(n)), t = T[n]; t.dispose(); t.image = i; t.needsUpdate = true; falta.delete(n); } catch (e) { console.warn('Graciosa:', e.message); }
  })).then(() => { vem = null; }));
}

/** As texturas no formato que imagem.js espera de um lugar, mais as daqui. */
export function texturasGraciosa() {
  const Q = T ||= vazias(); Q.pedra.normal = Q.pedra_n; Q.asfalto.normal = Q.asfalto_n;
  return { grama: Q.relva, terra: Q.folhas, cascalho: Q.pedra, betume: Q.asfalto, arvores: Q.arvores, capim: Q.baixas, rocha: Q.rocha, baixas: Q.baixas, fundo: Q.fundo, copas: Q.copas, muro: Q.muro, portal: Q.portal, telha: Q.telha };
}

/** Solta a memória da placa de vídeo quando o jogo vai para outro lugar; ao voltar, as figuras sobem de novo. */
export function soltarGraciosa() { for (const t of Object.values(T || {})) t.dispose(); }

// ---------- desenhadas aqui: placas e fachadas ----------

const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const sorteador = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const pronta = (c, aniso = 4) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
// sujeira de serra: escorridos escuros e limo nos cantos
function suja(x, r, a, b, w, h, forca = 1) {
  for (let k = 0; k < 26; k++) { const X = a + r() * w, Y = b + r() * r() * h * 0.6, l = (0.1 + 0.5 * r()) * h, g = x.createLinearGradient(0, Y, 0, Y + l); g.addColorStop(0, `rgba(30,34,22,${0.16 * forca * r()})`); g.addColorStop(1, 'rgba(30,34,22,0)'); x.fillStyle = g; x.fillRect(X, Y, 1 + 5 * r(), l); }
  const g = x.createLinearGradient(0, b + h, 0, b + h * 0.7); g.addColorStop(0, `rgba(52,66,30,${0.32 * forca})`); g.addColorStop(1, 'rgba(52,66,30,0)'); x.fillStyle = g; x.fillRect(a, b + h * 0.7, w, h * 0.3);
}

export const RECANTOS = ['RECANTO|MÃE CATIRA', 'RECANTO|CURVA DA FERRADURA', 'RECANTO|BELA VISTA', 'RECANTO|GROTA FUNDA', 'RECANTO|RIO CASCATA', 'RECANTO|ENG. LACERDA', 'PORTAL|DA GRACIOSA', 'RIO MÃE CATIRA|PR-410'];

/** Folha de 4 x 4 quadros. 0 curva à direita; 1 divisa; 2 placa marrom da estrada; 3 largada, chegada e relógio, um quarto do quadro cada; 4 bandeira do Brasil; 5 tábua de avisos; 6 limite de 40; 7 totem do Rio Cascata; 8 a 11 os nomes dos recantos (dois por quadro); 12 fita, balizador e branco liso; 13 lona azul e branca; 14 painel do Portal; 15 mapa do parque. */
export function texPlacasGraciosa(q = 256) {
  const [c, x] = tela(4 * q, 4 * q), r = sorteador(410), letra = (t, X, Y, W, tam, cor = '#fff', peso = 700) => { x.fillStyle = cor; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = tam; do x.font = `${peso} ${s--}px "Arial Narrow", Arial, sans-serif`; while (x.measureText(t).width > W && s > 8); x.fillText(t, X, Y); };
  const em = (k, f) => { x.save(); x.translate((k % 4) * q, Math.floor(k / 4) * q); x.beginPath(); x.rect(0, 0, q, q); x.clip(); f(); x.restore(); }, fundo = (cor, X = 0, Y = 0, W = q, H = q) => { x.fillStyle = cor; x.fillRect(X, Y, W, H); }, canto = (X, Y, W, H, R) => { x.beginPath(); x.roundRect(X, Y, W, H, R); };
  em(0, () => { fundo('#e8a50c'); x.strokeStyle = '#16140f'; x.lineWidth = 7; canto(10, 10, q - 20, q - 20, 16); x.stroke(); x.save(); x.translate(q / 2, q / 2); x.rotate(Math.PI / 4); x.lineWidth = 24; x.beginPath(); x.moveTo(-26, 78); x.lineTo(-26, -12); x.quadraticCurveTo(-26, -40, 2, -40); x.lineTo(30, -40); x.stroke(); x.fillStyle = '#16140f'; x.beginPath(); x.moveTo(26, -76); x.lineTo(76, -40); x.lineTo(26, -4); x.fill(); x.restore(); suja(x, r, 0, 0, q, q, 0.7); });       // (o quadro é girado 45° ao ser posto no poste)
  em(1, () => { fundo('#eeb111'); x.fillStyle = '#14130f'; x.beginPath(); x.moveTo(70, 18); x.lineTo(130, 18); x.lineTo(206, 128); x.lineTo(130, 238); x.lineTo(70, 238); x.lineTo(146, 128); x.fill(); suja(x, r, 0, 0, q, q, 0.8); });
  em(2, () => { fundo('#5a3018'); x.strokeStyle = '#efece4'; x.lineWidth = 5; canto(7, 7, q - 14, q - 14, 12); x.stroke(); letra('ESTRADA DA', q / 2, 52, 216, 40); letra('GRACIOSA', q / 2, 98, 216, 52); fundo('#efece4', 24, 132, q - 48, 4); for (let k = 0; k < 4; k++) { fundo('#efece4', 26 + 53 * k, 152, 44, 44); x.fillStyle = '#5a3018'; x.beginPath(); const X = 48 + 53 * k; if (k === 0) { x.moveTo(X - 16, 190); x.lineTo(X, 158); x.lineTo(X + 16, 190); } else if (k === 1) { x.arc(X, 168, 6, 0, 7); x.rect(X - 5, 175, 10, 16); } else if (k === 2) { x.rect(X - 16, 170, 32, 6); x.rect(X - 11, 176, 5, 14); x.rect(X + 6, 176, 5, 14); } else { x.arc(X, 174, 14, 0, 7); } x.fill(); } letra('SERRA DO MAR  PARANÁ', q / 2, 222, 216, 24); suja(x, r, 0, 0, q, q); });
  // placas de prova: fundo amarelo no aviso, vermelho na linha
  const prova = (k, cor, f) => em(3, () => { x.translate((k % 2) * q / 2, (k >> 1) * q / 2); x.scale(0.5, 0.5); x.beginPath(); x.rect(0, 0, q, q); x.clip(); fundo(cor); x.strokeStyle = '#16140f'; x.lineWidth = 6; x.strokeRect(6, 6, q - 12, q - 12); x.strokeStyle = x.fillStyle = '#16140f'; f(); });
  prova(0, '#c5211f', () => { x.lineWidth = 12; x.strokeStyle = '#f2f0ea'; x.beginPath(); x.moveTo(96, 214); x.lineTo(96, 44); x.stroke(); x.fillStyle = '#f2f0ea'; x.beginPath(); x.moveTo(96, 44); x.lineTo(190, 78); x.lineTo(96, 118); x.fill(); });
  prova(1, '#c5211f', () => { x.lineWidth = 10; x.strokeStyle = '#f2f0ea'; x.beginPath(); x.moveTo(66, 220); x.lineTo(66, 42); x.stroke(); for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) fundo((a + b) % 2 ? '#141414' : '#f2f0ea', 71 + 26 * a, 42 + 24 * b, 26, 24); });
  prova(2, '#eec21a', () => { x.lineWidth = 12; x.beginPath(); x.arc(128, 128, 78, 0, 7); x.stroke(); x.beginPath(); x.moveTo(128, 78); x.lineTo(128, 130); x.lineTo(166, 152); x.stroke(); });
  em(4, () => { fundo('#0b7a37'); x.fillStyle = '#f3c813'; x.beginPath(); x.moveTo(22, 90); x.lineTo(128, 16); x.lineTo(234, 90); x.lineTo(128, 164); x.fill(); x.fillStyle = '#15296f'; x.beginPath(); x.arc(128, 90, 45, 0, 7); x.fill(); x.save(); x.clip(); x.strokeStyle = '#f2f2ee'; x.lineWidth = 8; x.beginPath(); x.arc(108, 172, 92, -2.4, -0.7); x.stroke(); x.fillStyle = '#f2f2ee'; for (let k = 0; k < 16; k++) x.fillRect(96 + 64 * r(), 88 + 40 * r(), 2, 2); x.restore(); for (let k = 0; k < 5; k++) { const g = x.createLinearGradient(k * 51, 0, k * 51 + 51, 0); g.addColorStop(0, 'rgba(0,0,0,0.20)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.20)'); x.fillStyle = g; x.fillRect(k * 51, 0, 52, 180); } });
  em(5, () => { fundo('#6b5136'); fundo('#e6e0cc', 14, 14, 228, 228); for (let k = 0; k < 9; k++) fundo('rgba(60,50,36,0.55)', 30, 74 + 18 * k, 100 + 90 * r(), 6); letra('AVISO', 128, 44, 160, 38, '#7a2a18'); suja(x, r, 0, 0, q, q); });
  em(6, () => { fundo('#8d9093'); x.fillStyle = '#c8201e'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.fillStyle = '#f0efe9'; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.fill(); letra('40', 128, 112, 150, 112, '#141414'); letra('km/h', 128, 180, 120, 34, '#141414'); suja(x, r, 0, 0, q, q, 0.6); });
  em(7, () => { fundo('#1d4e93'); fundo('#eeeee8', 0, 0, q, 36); fundo('#eeeee8', 0, 196, q, 60); x.save(); x.translate(q / 2, 116); letra('RECANTO', 0, -46, 230, 44); letra('RIO CASCATA', 0, 4, 236, 52); x.restore(); letra('PR-410', q / 2, 226, 200, 46, '#1d4e93'); suja(x, r, 0, 0, q, q); });
  RECANTOS.forEach((t, k) => { const [a, b] = t.split('|'), Q = 8 + (k >> 1), y0 = k % 2 ? q / 2 : 0; em(Q, () => { fundo('#5a3018', 0, y0, q, q / 2); x.strokeStyle = '#efece4'; x.lineWidth = 4; canto(6, y0 + 6, q - 12, q / 2 - 12, 8); x.stroke(); letra(a, q / 2, y0 + 40, 220, k === 7 ? 34 : 30); letra(b, q / 2, y0 + 84, 224, k === 7 ? 30 : 40); suja(x, r, 0, y0, q, q / 2); }); });
  em(12, () => { fundo('#f1f0ec'); for (let k = -1; k < 9; k++) { x.fillStyle = '#cf2420'; x.beginPath(); x.moveTo(k * 32, 0); x.lineTo(k * 32 + 16, 0); x.lineTo(k * 32 + 40, 48); x.lineTo(k * 32 + 24, 48); x.fill(); } fundo('#e3a90e', 0, 64, 64, 192); fundo('#c22a1d', 0, 84, 64, 26); fundo('#eceae2', 0, 110, 64, 10); suja(x, r, 0, 64, 64, 192, 1.2); fundo('#5b4632', 80, 64, 60, 192); for (let k = 0; k < 30; k++) fundo(`rgba(${r() < 0.5 ? '20,14,8' : '160,130,96'},${0.25 * r()})`, 80 + 60 * r(), 64, 1 + 2 * r(), 192); });
  em(13, () => { for (let k = 0; k < 8; k++) fundo(k % 2 ? '#2a63b8' : '#2f6ec6', k * 32, 0, 32, 128); fundo('#e9e8e2', 0, 128, q, 128); for (let k = 0; k < 60; k++) fundo(`rgba(20,26,40,${0.10 * r()})`, r() * q, r() * q, 2 + 40 * r(), 2); });
  em(14, () => { fundo('#c79a80'); for (let a = 0; a < 22; a++) for (let b = 0; b < 12; b++) fundo(`rgba(${r() < 0.5 ? '120,74,52' : '226,190,166'},${0.05 + 0.18 * r()})`, b * 22 - (a % 2) * 11, a * 12, 21, 11); fundo('#6b4a35', 0, 0, q, 6); fundo('#6b4a35', 0, q - 10, q, 10); suja(x, r, 0, 0, q, q, 1.3); });
  em(15, () => { fundo('#ece6d4'); x.strokeStyle = '#6a3a1c'; x.lineWidth = 12; x.strokeRect(6, 6, q - 12, q - 12); fundo('#7f9c62', 20, 56, q - 40, 172); x.strokeStyle = '#f6f3ea'; x.lineWidth = 7; x.beginPath(); x.moveTo(40, 214); for (let k = 0; k < 9; k++) x.quadraticCurveTo(44 + 20 * k + (k % 2 ? 40 : -10), 200 - 16 * k, 60 + 19 * k, 190 - 16 * k); x.stroke(); x.strokeStyle = '#3f7fb0'; x.lineWidth = 4; x.beginPath(); x.moveTo(30, 90); x.quadraticCurveTo(120, 110, 220, 220); x.stroke(); letra('PARQUE ESTADUAL DA GRACIOSA', q / 2, 34, 220, 22, '#4a2a14'); });
  return pronta(c);
}

/** Paredes das casas do planalto, 3 m de altura por 4 m de largura cada uma: tábuas em pé com mata-junta, com porta, com janela e lisa; reboco, com porta, com janela e liso. */
export function texCasasGraciosa(w = 256, h = 192) {
  const [c, x] = tela(4 * w, 2 * h), r = sorteador(1873), R = (cor, a, b, l, e) => { x.fillStyle = cor; x.fillRect(a, b, l, e); };
  for (let k = 0; k < 8; k++) {
    const X = (k % 4) * w, Y = Math.floor(k / 4) * h, tabua = k < 4, tipo = k % 4; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); R(tabua ? '#d9d5cb' : '#e9e6de', X, Y, w, h);
    if (tabua) for (let a = 0; a < 18; a++) { const v = 205 + Math.floor(26 * r()); R(`rgb(${v},${v - 4},${v - 13})`, X + a * 14.3, Y, 13, h); R('rgba(40,34,26,0.40)', X + a * 14.3 + 11, Y, 1.4, h); R('rgba(255,255,255,0.35)', X + a * 14.3 + 12.4, Y, 1.4, h); for (let j = 0; j < 3; j++) R(`rgba(90,78,60,${0.12 * r()})`, X + a * 14.3 + 10 * r(), Y + h * r() * 0.7, 1, h * 0.4); }
    else for (let a = 0; a < 240; a++) R(`rgba(${r() < 0.5 ? '110,100,84' : '255,255,255'},${0.05 * r()})`, X + r() * w, Y + r() * h, 6 + 40 * r(), 3 + 14 * r());
    const vao = (a, b, l, e, porta) => {
      R('#f1efe8', X + a - 5, Y + b - 5, l + 10, e + 10); R('rgba(0,0,0,0.35)', X + a - 5, Y + b + e + 4, l + 10, 2);
      if (porta) { R('#5a4030', X + a, Y + b, l, e); for (let j = 1; j < 4; j++) R('rgba(20,12,6,0.5)', X + a + l * j / 4, Y + b, 1.5, e); R('#c9b27a', X + a + l - 8, Y + b + e / 2, 3, 6); }
      else { const g = x.createLinearGradient(X + a, Y + b, X + a + l, Y + b + e); g.addColorStop(0, '#7d93a1'); g.addColorStop(0.45, '#3a4954'); g.addColorStop(1, '#1f292f'); x.fillStyle = g; x.fillRect(X + a, Y + b, l, e); R('#f1efe8', X + a + l / 2 - 2, Y + b, 4, e); R('#f1efe8', X + a, Y + b + e * 0.45, l, 3); if (tabua) for (const s of [-1, 1]) { const A = s < 0 ? X + a - 5 - l * 0.42 : X + a + l + 5; R('#3e6b57', A, Y + b - 3, l * 0.42, e + 6); for (let j = 1; j < 9; j++) R('rgba(10,24,18,0.45)', A + 2, Y + b + (e * j) / 9, l * 0.42 - 4, 2); } }
    };
    if (tipo === 0) vao(98, 48, 58, 144, true); if (tipo === 1) vao(88, 52, 78, 70, false); if (tipo === 2) { vao(36, 48, 54, 144, true); vao(144, 56, 66, 62, false); }
    suja(x, r, X, Y, w, h, 1.1); R('rgba(70,58,40,0.30)', X, Y + h - 12, w, 12); x.restore();
  }
  return pronta(c);
}
