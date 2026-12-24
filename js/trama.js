// Texturas dos materiais da cabine: plástico granulado, flocado e camurça, tecido dos
// bancos, fita dos cintos, chapa pintada, plástico liso e borracha, kevlar e metal, mais uma
// camada de uso (manchas, riscos e poeira) que vale para todos. O desenho de cada uma segue
// as fotos dos carros de verdade (o Delta de fábrica, o Audi do museu Petersen e o Impreza
// da Prodrive); nenhuma foto entra no jogo.
//
// Custo no celular: nove camadas de 256 x 256 numa textura só (uns 3 MB na placa de vídeo),
// geradas na hora ao abrir o jogo, sem arquivo para baixar; duas leituras de textura por
// pixel no lugar do ruído calculado de antes; quatro bytes a mais por vértice; nenhuma
// chamada de desenho e nenhum triângulo a mais.
//
// Cada vértice diz o material, o plano em que a textura é projetada e quanta luz chega
// ali (a luz assada), para o relevo e o brilho sumirem na sombra. A posição da peça faz de UV.

import * as THREE from 'three';

const N = 256;
const CAMADA = { grao: 0, flocado: 1, tecido: 2, cinto: 3, pintura: 4, liso: 5, kevlar: 6, metal: 7, uso: 8 };

// lado: metros que a textura cobre; relevo: força da luz no relevo; brilho e dureza: reflexo
// da janela; pelo: claridade do pelo do tecido, mais forte de raspão; tom: contraste da cor;
// uso: manchas e riscos; poeira: no que olha para cima
const LISTA = {
  plastico: { camada: 'grao',    lado: 0.150, relevo: 0.55, brilho: 0.075, dureza: 14, pelo: 0.004, tom: 0.75, uso: 0.35, poeira: 0.14 },
  flocado:  { camada: 'flocado', lado: 0.150, relevo: 0.55, brilho: 0,     dureza: 4,  pelo: 0.022, tom: 1.00, uso: 0.4, poeira: 0.2 },
  camurca:  { camada: 'flocado', lado: 0.110, relevo: 0.45, brilho: 0,     dureza: 4,  pelo: 0.018, tom: 1.00, uso: 0.55, poeira: 0 },
  tecido:   { camada: 'tecido',  lado: 0.110, relevo: 0.60, brilho: 0,     dureza: 4,  pelo: 0.014, tom: 1.00, uso: 0.45, poeira: 0.10 },
  malha:    { camada: 'tecido',  lado: 0.075, relevo: 0.35, brilho: 0,     dureza: 4,  pelo: 0.012, tom: 0.45, uso: 0.55, poeira: 0.10 },
  cinto:    { camada: 'cinto',   lado: 0.050, relevo: 0.50, brilho: 0.020, dureza: 10, pelo: 0.004, tom: 0.80, uso: 0.35, poeira: 0 },
  pintura:  { camada: 'pintura', lado: 0.340, relevo: 0.30, brilho: 0.050, dureza: 26, pelo: 0,     tom: 0.80, uso: 0.40, poeira: 0.22 },
  liso:     { camada: 'liso',    lado: 0.140, relevo: 0.40, brilho: 0.060, dureza: 18, pelo: 0.002, tom: 0.80, uso: 0.45, poeira: 0.12 },
  kevlar:   { camada: 'kevlar',  lado: 0.080, relevo: 0.45, brilho: 0.060, dureza: 20, pelo: 0,     tom: 1.00, uso: 0.90, poeira: 0 },
  metal:    { camada: 'metal',   lado: 0.160, relevo: 0.35, brilho: 0.120, dureza: 16, pelo: 0,     tom: 0.90, uso: 0.60, poeira: 0.10 },
  painel:   { camada: 'liso',    lado: 0.140, relevo: 0.22, brilho: 0.040, dureza: 18, pelo: 0,     tom: 0.55, uso: 0.45, poeira: 0.10 },
  nada:     { camada: 'liso',    lado: 0.140, relevo: 0,    brilho: 0,     dureza: 4,  pelo: 0,     tom: 0,    uso: 0,    poeira: 0 },
};
export const TRAMA = Object.fromEntries(Object.keys(LISTA).map((k, i) => [k, i]));

// ---------- desenho das camadas (todas emendam nas quatro bordas) ----------
function semente(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const mod = (a, n) => ((a % n) + n) % n;

// ruído suave com fx por fy células na textura
function ruido(rng, fx, fy = fx) {
  const v = Float32Array.from({ length: fx * fy }, rng), r = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const b = y * fy / N, j = Math.floor(b), t = b - j, sy = t * t * (3 - 2 * t), j0 = j * fx, j1 = ((j + 1) % fy) * fx;
    for (let x = 0; x < N; x++) {
      const a = x * fx / N, i = Math.floor(a), u = a - i, sx = u * u * (3 - 2 * u), i1 = (i + 1) % fx;
      r[y * N + x] = (v[j0 + i] * (1 - sx) + v[j0 + i1] * sx) * (1 - sy) + (v[j1 + i] * (1 - sx) + v[j1 + i1] * sx) * sy;
    }
  }
  return r;
}
// soma de oitavas, de 0 a 1 com média perto de 0,5
function nuvem(rng, f, oitavas = 4) {
  const r = new Float32Array(N * N); let peso = 0;
  for (let o = 0, p = 1; o < oitavas; o++, p *= 0.55, f *= 2) { const c = ruido(rng, f); peso += p; for (let i = 0; i < r.length; i++) r[i] += c[i] * p; }
  for (let i = 0; i < r.length; i++) r[i] /= peso;
  return r;
}
// células do grão de couro: distância até a divisa entre as duas sementes mais próximas
function celulas(rng, f) {
  const px = Float32Array.from({ length: f * f }, rng), py = Float32Array.from({ length: f * f }, rng), r = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x * f / N, b = y * f / N, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9;
    for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) {
      const k = mod(j + m, f) * f + mod(i + n, f), dx = i + n + px[k] - a, dy = j + m + py[k] - b, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    r[y * N + x] = Math.min(1, (d2 - d1) * 2.2);
  }
  return r;
}
// riscos finos: soma valor ao longo de linhas quase retas
function riscar(alvo, rng, n, comp, valor, dirige = null) {
  for (let k = 0; k < n; k++) {
    let x = rng() * N, y = rng() * N, a = dirige === null ? rng() * 6.283 : dirige + (rng() - 0.5) * 0.12;
    const l = comp * (0.3 + rng()), curva = (rng() - 0.5) * 0.02, f = valor * (0.3 + 0.7 * rng());
    for (let t = 0; t < l; t++) {
      const i = mod(Math.floor(y), N) * N + mod(Math.floor(x), N), forca = f * Math.sin(Math.PI * t / l);
      if (Math.abs(alvo[i]) < Math.abs(forca)) alvo[i] = forca;
      x += Math.cos(a); y += Math.sin(a); a += curva;
    }
  }
}

// cada camada devolve altura (h), tom da cor (c, 0 = neutro) e brilho (b, de 0 a 1)
const DESENHO = {
  // vinil e plástico moldado: grão de couro miúdo, brilho no alto dos grãos
  grao(rng) {
    const cel = celulas(rng, 56), n = nuvem(rng, 8), f = ruido(rng, 128);
    return (i) => { const g = Math.min(1, cel[i] * 1.5); return { h: g * 1.1 + f[i] * 0.45, c: (g - 0.72) * 0.45 + (n[i] - 0.5) * 0.5, b: 0.25 + 0.75 * g }; };
  },
  // flocado e camurça: pelo curto, com áreas penteadas para lados diferentes
  flocado(rng) {
    const a = ruido(rng, 128), b = ruido(rng, 64, 128), n = nuvem(rng, 6, 4), m = nuvem(rng, 3, 3);
    return (i) => { const p = a[i] * 0.6 + b[i] * 0.4; return { h: p * 1.5, c: (p - 0.5) * 1.5 + (n[i] - 0.5) * 0.65 + (m[i] - 0.5) * 0.25, b: 0.5 }; };
  },
  // tecido canelado dos bancos: fileiras de pontos, com fio claro e escuro misturados
  tecido(rng) {
    const fio = ruido(rng, 64, 128), n = nuvem(rng, 5, 3), LIN = 32, PTO = 64;
    return (i) => {
      const x = i % N, y = (i / N) | 0, l = y * LIN / N, fy = l - Math.floor(l), lin = Math.floor(l);
      const p = x * PTO / N + (lin % 2) * 0.5 + fy * 0.6, fx = p - Math.floor(p);
      const alto = Math.pow(Math.sin(Math.PI * fy), 0.7), ponto = 0.55 + 0.45 * Math.sin(Math.PI * fx);
      const h = alto * ponto;
      return { h: h * 1.9, c: (h - 0.55) * 1.25 + (fio[i] - 0.5) * 1.0 + (n[i] - 0.5) * 0.35, b: 0.3 };
    };
  },
  // fita do cinto: espinha de peixe apertada
  cinto(rng) {
    const f = ruido(rng, 128);
    return (i) => {
      const x = i % N, y = (i / N) | 0, m = x % 32, d = (m < 16 ? m : 32 - m) + y * 0.5, t = d / 8, k = 0.5 + 0.5 * Math.sin(2 * Math.PI * t);
      return { h: k * 1.2, c: (k - 0.5) * 0.7 + (f[i] - 0.5) * 0.35 - (m < 1 || Math.abs(m - 16) < 1 ? 0.12 : 0), b: 0.4 + 0.5 * k };
    };
  },
  // chapa pintada: casca de laranja, encardido e riscos do uso
  pintura(rng) {
    const casca = ruido(rng, 64), n = nuvem(rng, 4, 5), r = new Float32Array(N * N);
    riscar(r, rng, 26, 70, 0.30); riscar(r, rng, 14, 9, 0.8);
    return (i) => ({ h: casca[i] * 0.35 - r[i] * 0.7, c: (n[i] - 0.5) * 0.28 - r[i] * 0.45, b: 0.8 - r[i] * 0.5 });
  },
  // plástico liso, tinta a pó e borracha: pontilhado fino e riscos
  liso(rng) {
    const p = ruido(rng, 128), n = nuvem(rng, 5, 4), r = new Float32Array(N * N);
    riscar(r, rng, 22, 60, 0.55);
    return (i) => ({ h: p[i] * 0.75 - r[i], c: (p[i] - 0.5) * 0.55 + (n[i] - 0.5) * 0.55 + r[i] * 0.55, b: 0.55 + 0.45 * n[i] });
  },
  // kevlar com resina: tela de fios cruzados e resina escorrida
  kevlar(rng) {
    const n = nuvem(rng, 4, 4), f = ruido(rng, 128), F = 32;
    return (i) => {
      const x = (i % N) * F / N, y = ((i / N) | 0) * F / N, cima = (Math.floor(x) + Math.floor(y)) % 2 === 0;
      const u = x - Math.floor(x), v = y - Math.floor(y), k = cima ? Math.sin(Math.PI * v) : Math.sin(Math.PI * u);
      return { h: k * 1.1, c: (cima ? 0.16 : -0.16) + (k - 0.64) * 0.55 + (n[i] - 0.5) * 1.5 + (f[i] - 0.5) * 0.2, b: 0.4 + 0.6 * n[i] };
    };
  },
  // alumínio e aço: escovado num sentido só, com riscos e marcas de mão
  metal(rng) {
    const e = ruido(rng, 4, 128), e2 = ruido(rng, 16, 256), n = nuvem(rng, 4, 4), r = new Float32Array(N * N);
    riscar(r, rng, 40, 60, 0.6);
    return (i) => { const l = e[i] * 0.55 + e2[i] * 0.45; return { h: l * 0.5 - r[i] * 0.6, c: (l - 0.5) * 0.55 + (n[i] - 0.5) * 0.45 - r[i] * 0.25, b: 0.4 + 0.6 * n[i] }; };
  },
};

let _textura = null;
export function texturaTrama() {
  if (_textura) return _textura;
  const nomes = Object.keys(CAMADA), px = new Uint8Array(N * N * 4 * nomes.length), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (const nome of nomes) {
    const rng = semente(7001 + CAMADA[nome] * 977), ini = CAMADA[nome] * N * N * 4;
    if (nome === 'uso') {
      // R: mancha larga; G: riscos; B: encardido; A: poeira
      const a = nuvem(rng, 3, 5), b = nuvem(rng, 5, 5), p = nuvem(rng, 4, 6), r = new Float32Array(N * N);
      riscar(r, rng, 34, 46, 0.9); riscar(r, rng, 60, 10, 0.7);
      for (let i = 0; i < N * N; i++) {
        px[ini + i * 4] = byte(0.5 + (a[i] - 0.5) * 1.6); px[ini + i * 4 + 1] = byte(r[i]);
        px[ini + i * 4 + 2] = byte(0.5 + (b[i] - 0.5) * 1.6); px[ini + i * 4 + 3] = byte((p[i] - 0.36) * 2.6);
      }
      continue;
    }
    const f = DESENHO[nome](rng), h = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { const o = f(i); h[i] = o.h; px[ini + i * 4 + 2] = byte(0.5 + 0.5 * o.c); px[ini + i * 4 + 3] = byte(o.b); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      px[ini + i * 4] = byte(0.5 - 0.5 * dx); px[ini + i * 4 + 1] = byte(0.5 - 0.5 * dy);
    }
  }
  const t = new THREE.DataArrayTexture(px, N, N, nomes.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  return (_textura = t);
}

// ---------- vértices ----------
// Um atributo de quatro bytes por vértice: material, plano da projeção (0: de frente para X;
// 1: para Y; 2: para Z; 3: banco, que segue a curva do encosto sem emenda), luz que chega ali
// (raiz de 0 a luzMax em um byte) e um byte livre.
export function atributoTrama(pos, mats, luzes, luzMax) {
  const nv = mats.length, a = new Uint8Array(nv * 4);
  for (let t = 0; t < nv; t += 3) {
    const i = t * 3, ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2];
    const vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
    const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
    const banco = mats[t] === TRAMA.tecido || mats[t] === TRAMA.malha;
    const plano = banco && nz < 1.4 * Math.hypot(nx, ny) ? 3 : nx > ny * 1.001 && nx > nz ? 0 : ny > nz ? 1 : 2;
    for (let k = 0; k < 3; k++) { const j = (t + k) * 4; a[j] = mats[t + k]; a[j + 1] = plano; a[j + 2] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, luzes[t + k]) / luzMax))); }
  }
  return new THREE.BufferAttribute(a, 4, false);
}

// ---------- material ----------
const num = (v) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };
const lista = (f) => Object.values(LISTA).map((m) => `vec4(${f(m).map(num).join(', ')})`).join(', ');
const QTD = Object.keys(LISTA).length;

const VERT_PARS = `#include <common>
attribute vec4 trama;
varying vec2 vTu; varying vec4 vTl; varying vec4 vTn;
flat varying vec4 vTp; flat varying vec4 vTq; flat varying float vTc;
const vec4 TP[${QTD}] = vec4[${QTD}](${lista((m) => [1 / m.lado, m.relevo, m.brilho, m.pelo])});
const vec4 TQ[${QTD}] = vec4[${QTD}](${lista((m) => [m.tom, m.uso, m.poeira, m.dureza])});
const float TC[${QTD}] = float[${QTD}](${Object.values(LISTA).map((m) => num(CAMADA[m.camada])).join(', ')});`;
// a conta é feita nos eixos da peça: L é a luz do para-brisa, H o meio entre ela e o olho
const VERT = `#include <begin_vertex>
{ int m = int(trama.x + 0.5), e = int(trama.y + 0.5);
vTp = TP[m]; vTq = TQ[m]; vTc = TC[m];
vec3 T = e == 2 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
vec3 B = e == 1 ? vec3(1.0, 0.0, 0.0) : e == 3 ? vec3(-0.7071, 0.7071, 0.0) : vec3(0.0, 1.0, 0.0);
vTu = vec2(dot(position, T), dot(position, B));
vec3 olho = normalize((cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix) - position);
const vec3 L = vec3(0.569, 0.776, 0.272);
vec3 H = normalize(L + olho);
vTl = vec4(dot(T, L), dot(B, L), dot(T, H), dot(B, H));
float q = trama.z / 255.0;
vTn = vec4(dot(normal, H), abs(dot(normal, olho)), q * q * LUZ_MAX, max(0.0, normal.y)); }`;
const FRAG_PARS = `#include <common>
uniform sampler2DArray tramas;
varying vec2 vTu; varying vec4 vTl; varying vec4 vTn;
flat varying vec4 vTp; flat varying vec4 vTq; flat varying float vTc;`;
const FRAG = `#include <color_fragment>
{ vec4 d = texture(tramas, vec3(vTu * vTp.x, vTc)), u = texture(tramas, vec3(vTu.yx * 1.9 + 0.37, ${num(CAMADA.uso)}));
vec2 r = (d.rg - 0.5) * 2.0 * vTp.y;
float tom = 1.0 + (d.b * 2.0 - 1.0) * vTq.x;
tom *= 1.0 + ((u.r + u.b - 1.0) * 0.55 + u.g * 0.35) * vTq.y;
tom *= max(0.0, 1.0 + 1.3 * dot(r, vTl.xy));
diffuseColor.rgb *= max(tom, 0.0);
float raspa = 1.0 - vTn.y; raspa *= raspa;
float reflexo = pow(clamp(vTn.x + dot(r, vTl.zw), 0.0, 1.0), vTq.w) * vTp.z * d.a * (0.6 + 0.8 * u.r);
float pelo = vTp.w * (0.25 + 1.2 * raspa) * tom;
diffuseColor.rgb += vTn.z * FORCA * (vec3(reflexo) + vec3(pelo)
  + vec3(0.082, 0.076, 0.066) * (vTq.z * u.a * vTn.w * vTn.w)); }`;

// Põe a textura num material de cabine (Basic, Lambert ou Matcap). forca: quanto entra do
// brilho, do pelo e da poeira (nos materiais que o three ainda vai iluminar, menos).
export function comTrama(material, luzMax, forca = 1) {
  const antes = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    antes?.call(material, s, r);
    s.uniforms.tramas = { value: texturaTrama() };
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <begin_vertex>', VERT.replace('LUZ_MAX', num(luzMax)));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_PARS).replace('#include <color_fragment>', FRAG.replace('FORCA', num(forca)));
  };
  material.customProgramCacheKey = () => `trama ${forca} ${antes}`;
  return material;
}

// Lado de dentro da lataria (teto e colunas): a malha é a mesma de fora, sem o atributo, então
// o plano da projeção é escolhido em cada pixel. Só a chapa pintada e o uso.
export function comPinturaPorDentro(material) {
  const L = LISTA.pintura;
  material.onBeforeCompile = (s) => {
    s.uniforms.tramas = { value: texturaTrama() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTo; varying vec3 vTm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTo = position; vTm = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray tramas;\nvarying vec3 vTo; varying vec3 vTm;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 n = abs(vTm), px = dFdx(vTo), py = dFdy(vTo); bool X = n.x > n.y && n.x > n.z, Y = n.y > n.z;
vec2 q = X ? vTo.zy : Y ? vTo.zx : vTo.xy, qx = X ? px.zy : Y ? px.zx : px.xy, qy = X ? py.zy : Y ? py.zx : py.xy;
vec4 d = textureGrad(tramas, vec3(q * ${num(1 / L.lado)}, ${num(CAMADA.pintura)}), qx * ${num(1 / L.lado)}, qy * ${num(1 / L.lado)});
vec4 u = textureGrad(tramas, vec3(q * 1.9 + 0.37, ${num(CAMADA.uso)}), qx * 1.9, qy * 1.9);
diffuseColor.rgb *= 1.0 + (d.b * 2.0 - 1.0) * 0.7 + (u.r + u.b - 1.0) * 0.30 + dot(d.rg - 0.5, vec2(0.5));
}`);
    // a claridade rebatida (emissiva) também passa pela textura
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb / max(diffuse, vec3(1e-4));');
  };
  return material;
}
