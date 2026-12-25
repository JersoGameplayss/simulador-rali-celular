// Estrada da Graciosa: a Mata Atlântica. Cada árvore está onde o mapa de copa (1 m) a mostra, com a altura dela; o sub-bosque, as
// hortênsias e as flores da beira são postos por regra, como nos vídeos da estrada. Tudo são figuras em pé, viradas para a câmera, com dois
// triângulos cada uma: a folhagem é a das plantas escaneadas (ver ferramentas/graciosa_texturas.py). Atrás delas corre um pano com o
// fundo escuro da mata e, onde a copa fecha a estrada, há galhos por cima da pista.
import * as THREE from 'three';
import { clamp, smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { sorteio } from './beira.js';
import { ARVORES, BAIXAS } from './graciosa_atlas.js';
import { SOL, PLANALTO, noTracado, ateAPista } from './graciosa.js';
import { depois } from './suecia.js';
import { Visada } from './visada.js';
import { PANOS } from './graciosa_vila.js';

const PLANO = [0, 0], CELA = 150, N = 14;            // m de lado de cada monte de figuras e números por figura
const ARAUCARIA = 4, PINHEIRO = 5;   // tipos de ferramentas/graciosa.py
const TRONCO = { alta1: 0.42, alta2: 0.46, ilha1: 0.40, ilha2: 0.62, embauba: 0.66, embauba2: 0.62, jucara: 0.78, jucara2: 0.74, arauc: 0.64, jaca: 0.12, quares: 0.12 };      // a parte de baixo que é só tronco

/** Figuras de uma folha, juntadas por lugar: cada monte é uma chamada de desenho. */
class Monte {
  constructor(folha, visada) { this.folha = folha; this.visada = visada; this.m = new Map(); this.n = 0; this.baixadas = this.fora = 0; }
  /** Que altura a planta pode ter em `onde` ([i, d] na estrada) sem tampar a pista de quem vem. */
  cabe(nome, onde, y, alt) { const [, , , , w, h, p] = this.folha[nome]; return this.visada.cabe(onde[0], onde[1], y, alt, 0.8 * Math.max(p, 1 - p) * w / h, TRONCO[nome] || 0); }
  /** `onde`: onde ela está na estrada, para ser baixada se tampar a pista (e nem entrar, se tiver de encolher demais); `alt`: altura em m; `de`: que parte de baixo da figura fica de fora; `sombra`: até que altura, a partir do pé, o sol não bate; `tom`: 0 a 1; `rampa`: quanto o chão sobe para x e para z. */
  poe(nome, x, y, z, alt, { onde, espelha = false, sombra = 0, tom = 0.5, de = 0, larg = 1, rampa = PLANO } = {}) {
    if (onde) { const c = this.cabe(nome, onde, y, alt); if (c < alt - 0.02) { if (c < Math.max(0.2, alt * 0.38)) { this.fora++; return; } alt = c; this.baixadas++; } }
    const [a, v0, b, v1, w, h, p] = this.folha[nome], k = Math.floor(x / CELA) * 65536 + Math.floor(z / CELA), base = v0 + (v1 - v0) * de;
    let L = this.m.get(k); if (!L) this.m.set(k, L = []);
    L.push(x, y + alt * de, z, alt * (1 - de), espelha ? b : a, 1 - base, espelha ? a : b, 1 - v1, alt / h * w * larg, espelha ? 1 - p : p, sombra - alt * de, tom, rampa[0], rampa[1]); this.n++;
  }
  malhas(mat, alcance, nome, camada = 0) {
    const Q = new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3), I = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), M = [];
    for (const L of this.m.values()) {
      const g = new THREE.InstancedBufferGeometry(), B = new THREE.InstancedInterleavedBuffer(new Float32Array(L), N), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      g.setAttribute('position', Q); g.setIndex(I); g.instanceCount = L.length / N;
      ['lugar', 'figura', 'modo', 'rampa'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(B, k < 3 ? 4 : 2, 4 * k)));
      for (let k = 0; k < L.length; k += N) { const r = L[k + 8] * 0.7; for (const [c, e, d] of [[0, r, r], [1, 0, L[k + 3]], [2, r, r]]) { lo[c] = Math.min(lo[c], L[k + c] - e); hi[c] = Math.max(hi[c], L[k + c] + d); } }
      const c = lo.map((v, k) => (v + hi[k]) / 2); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c), Math.hypot(hi[0] - c[0], hi[1] - c[1], hi[2] - c[2]));
      const m = new THREE.Mesh(g, mat); m.name = nome; m.userData.alcance = alcance; m.layers.set(camada); M.push(m);
    }
    return M;
  }
}

/** Material das figuras: sem a conta de luz do three, porque a folhagem já foi fotografada com luz; aqui só entram o sol, a sombra e a contraluz. */
export function materialFigura(im, folha, chave, em = 2048) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { folha: { value: folha }, mapaMacro: { value: im.tex.macro }, mapaFolhas: im.uGraciosa.mapaFolhas, tempo: im.uGraciosa.tempo, solH: { value: new THREE.Vector2(SOL[0], SOL[2]).normalize() } });
    sh.vertexShader = depois(sh.vertexShader, 'common', 'attribute vec4 lugar; attribute vec4 figura; attribute vec4 modo; attribute vec2 rampa; uniform float tempo; uniform vec2 solH; varying vec2 vFig; varying vec3 vModo; varying vec2 vMetro;')
      .replace('#include <begin_vertex>', `vec2 ver = cameraPosition.xz - lugar.xz; ver /= max( length( ver ), 0.01 );
        float py = position.y * lugar.w, vento = ( sin( tempo * 1.1 + lugar.x * 0.13 + lugar.z * 0.11 ) * 0.011 + sin( tempo * 2.9 + lugar.x * 0.9 ) * 0.005 ) * py * position.y;
        vec3 lado = vec3( ver.y, 0.0, - ver.x ); lado.y = dot( lado.xz, rampa ) * ( 1.0 - 0.8 * position.y );       // na encosta, a base da figura acompanha o chão
        vec3 transformed = lugar.xyz + lado * ( ( position.x - modo.y ) * modo.x ) + vec3( ver.y, 0.0, - ver.x ) * vento + vec3( 0.0, py, 0.0 );
        vFig = mix( figura.xy, figura.zw, position.xy ); vModo = vec3( py - modo.z, modo.w, dot( ver, solH ) ); vMetro = vec2( position.x * modo.x + lugar.x, py );`);
    sh.fragmentShader = depois(sh.fragmentShader, 'common', 'uniform sampler2D folha; uniform sampler2D mapaMacro; uniform sampler2D mapaFolhas; varying vec2 vFig; varying vec3 vModo; varying vec2 vMetro;')
      .replace('#include <map_fragment>', `vec2 tx = vFig * ${em}.0, ta = dFdx( tx ), tb = dFdy( tx ); float nivel = 0.5 * log2( max( dot( ta, ta ), dot( tb, tb ) ) );
        vec4 f = texture2D( folha, vFig ); f.a *= 1.0 + 0.32 * max( nivel, 0.0 );       // reduzida, a folhagem rala não pode sumir
        // ampliada, faltam pontos na figura: entra o desenho miúdo de folha por cima dela
        float miudo = smoothstep( 0.3, 2.2, - nivel );
        if ( miudo > 0.0 ) { float q = dot( texture2D( mapaFolhas, vMetro / ${chave === 'alta' ? '2.6' : '1.1'} ).rgb, vec3( 6.0, 9.0, 4.0 ) ); f.rgb *= mix( 1.0, 0.45 + 0.65 * min( q, 2.6 ), miudo * ${chave === 'alta' ? '0.85' : '0.35'} ); f.a += ( q - 0.9 ) * 0.28 * miudo * ${chave === 'alta' ? '1.0' : '0.0'}; }
        if ( f.a < 0.5 ) discard;
        float mancha = texture2D( mapaMacro, vFig * 9.0 ).r - 0.5, sol = smoothstep( -0.9, 1.3, vModo.x + mancha * 4.0 );
        vec3 tom = mix( vec3( 1.10, 1.0, 0.80 ), vec3( 0.88, 1.0, 1.04 ), fract( vModo.y * 7.31 ) ) * ( 0.80 + 0.40 * vModo.y );
        // de costas para o sol a copa fica escura e a folha acende um pouco, amarelada
        vec3 deSol = mix( vec3( 0.62, 0.66, 0.34 ), vec3( 1.28, 1.14, 0.86 ), smoothstep( -0.9, 0.7, vModo.z ) );
        diffuseColor.rgb = f.rgb * tom * ( vec3( 0.34, 0.40, 0.42 ) + deSol * sol${chave === 'baixa' ? ' * vec3( 0.70, 0.74, 0.78 )' : ''} );`);
  };
  m.customProgramCacheKey = () => 'graciosa-figura-' + chave; return m;
}

// o pano do fundo da mata: o mesmo recorte, parado, com a luz que chega lá dentro em cada ponto
function materialFundo(im, folha) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.folha = { value: folha }; sh.uniforms.mapaMacro = { value: im.tex.macro };
    sh.vertexShader = depois(depois(sh.vertexShader, 'common', 'attribute vec2 uv; varying vec2 vFig;'), 'begin_vertex', 'vFig = uv;').replace('attribute vec2 uv; varying', 'varying');
    sh.fragmentShader = depois(sh.fragmentShader, 'common', 'uniform sampler2D folha; uniform sampler2D mapaMacro; varying vec2 vFig;').replace('#include <map_fragment>', `vec4 f = texture2D( folha, vFig );
        // o alto dele é recortado em copas, para nunca aparecer reto contra o céu
        float copas = 0.62 * texture2D( mapaMacro, vec2( vFig.x * 2.3, 0.37 ) ).r + 0.30 * texture2D( mapaMacro, vec2( vFig.x * 9.0, vFig.y * 1.5 ) ).g + 0.16 * texture2D( mapaMacro, vec2( vFig.x * 41.0, vFig.y * 6.0 ) ).b;
        if ( f.a < 0.5 || vFig.y < copas - 0.22 ) discard; diffuseColor.rgb = f.rgb * ( 1.0 + 0.7 * smoothstep( 0.30, 0.0, vFig.y - copas + 0.22 ) );`);
  };
  m.customProgramCacheKey = () => 'graciosa-fundo'; return m;
}

const COPAS = [['alta1', 0.51], ['alta2', 0.50], ['ilha1', 0.50], ['alta1', 0.55], ['jaca', 0.34], ['ilha2', 0.69]];      // e a parte de baixo que sai quando só interessa a copa

export function mata(im, est) {
  const T = im.texTema.graciosa, r = sorteio(est.semente * 31 + 23), A = est.arvores, visada = new Visada(est), alta = new Monte(ARVORES, visada), baixa = new Monte(BAIXAS, visada), n = est.n, PASSO = 4;
  const noAlto = (i) => smoothstep(PLANALTO - 300, PLANALTO + 1100, noTracado(est, i)), pontes = Object.values(est.marcos.pontes || {}).map(([a, b]) => (est.invertido ? [n - 1 - b, n - 1 - a] : [a, b]));
  const naPonte = (s, folga) => pontes.some(([a, b]) => s > a - folga && s < b + folga);
  // clareiras: [começo, fim, lado, largura além da beira]
  const clareiras = (est.marcos.recantos || []).map(([a, b, l, w]) => (est.invertido ? [n - 1 - b, n - 1 - a, -l, w] : [a, b, l, w])), aberto = (s, lado) => { let w = 0; for (const c of clareiras) if (c[2] === lado && s > c[0] - 6 && s < c[1] + 6) w = Math.max(w, c[3]); return w; };

  // onde o terreno começa a subir para o alto das copas (a mesma conta de `recuo`, em ferramentas/graciosa.py)
  const RECUO = [1, -1].map((lado) => Float32Array.from({ length: n }, (_, i) => { let q = 0; for (const [a, b, l, w] of clareiras) if (l === lado && i > a - 30 && i < b + 30) q = Math.max(q, Math.max(0, w + est.larg[i] / 2 + 14 - 33) * (1 - smoothstep(0, 30, Math.max(a - i, i - b, 0)))); return q; }));
  // para onde e quanto o chão sobe em (i, d), em x e em z
  const F = im.alturaFina, dica = { i: 0 };
  const ladeira = (i, d, e, max, x0, z0) => {
    if (x0 !== undefined) { const x = (F(x0 + 5, z0) - F(x0 - 5, z0)) / 10, z = (F(x0, z0 + 5) - F(x0, z0 - 5)) / 10, g = Math.hypot(x, z), k = g > max ? max / g : 1; return x * k + z * k === x * k + z * k ? [x * k, z * k] : [0, 0]; }
    const j = Math.min(i, n - 2), l = (est.alturaVista(j, 0, d + e) - est.alturaVista(j, 0, d - e)) / (2 * e), a = est.py[j + 1] - est.py[j], x = est.tx[j] * a - est.tz[j] * l, z = est.tz[j] * a + est.tx[j] * l, g = Math.hypot(x, z), k = g > max ? max / g : 1;
    return [x * k, z * k];
  };

  // ---------- as árvores do mapa ----------
  const altura = [1, -1].map(() => new Float32Array(Math.ceil(n / PASSO) + 1)), conta = [1, -1].map(() => new Uint8Array(Math.ceil(n / PASSO) + 1));      // a mata que há em cada lance, para o pano do fundo
  // a árvore que taparia a pista dá lugar a uma de tronco limpo, com a copa por cima da visão, se houver altura para isso
  const deTronco = (nome, onde, pe, alt, H, sorte) => {
    if (H < 7 || alta.cabe(nome, onde, pe, alt) >= 0.75 * alt) return null;
    const k = Math.floor(sorte * 97); for (let q = 0; q < 5; q++) { const t = ['alta1', 'embauba', 'ilha1', 'jucara', 'ilha2'][(k + q) % 5]; if (alta.cabe(t, onde, pe, H) >= H) return t; }
    return null;
  };
  const arvore = (x, y, z, h, incl, fora, i, sombra, d, q, naGrade) => {
    const inclina = (e, max) => (naGrade ? ladeira(i, d, e, max, x, z) : ladeira(i, d, e, max));
    const ad = Math.abs(d), lado = d > 0 ? 1 : -1, W = lado > 0 ? est.muro.d : est.muro.e; const alem = RECUO[lado > 0 ? 0 : 1][i]; if (ad > 47 + alem || (W.t[i] && ad < W.o[i] + 0.8) || naPonte(i, 5) && ad < 11 || fora < aberto(i, lado) + 0.8) return;
    const ss = smoothstep(33, 50, ad - alem), pe = y - ss * h * 0.9 - 0.15, alto = noAlto(i), t = A.tipo[q], sorte = r(), o = { onde: [i, d], espelha: r() < 0.5, sombra, tom: r() }, H = h * (0.95 + 0.14 * r());
    if (fora > 3 && fora < Math.max(24, aberto(i, lado) + 14) && h > 5) { const k = Math.round(i / PASSO), l = lado > 0 ? 0 : 1; altura[l][k] = Math.max(altura[l][k], h); conta[l][k]++; }
    if (t === ARAUCARIA && H > 9) return alta.poe('arauc', x, pe, z, H * 1.05, o);
    if (h < 3.2) { if (fora > 1.6) baixa.poe(['touceira1', 'touceira2', 'feto2', 'caete'][Math.floor(sorte * 4)], x, pe, z, Math.min(3.4, H), { ...o, rampa: inclina(1, 0.9) }); return; }
    // perto da pista a figura cheia, que desce até o chão, só entra se couber; senão vai uma árvore de tronco, com a copa por cima da estrada
    const cabe = 2 * (fora + 0.5), atras = fora > 15, cheia = Math.min(H, cabe / 0.75);
    if (cheia > 5.2 && sorte < (atras ? 0.74 : 0.52) * (1 - 0.35 * alto)) {
      const nome = 'borda' + Math.floor(r() * 3), outra = deTronco(nome, o.onde, pe, cheia, H, sorte);
      if (outra) return alta.poe(outra, x, pe, z, H, o);
      return alta.poe(nome, x, pe, z, cheia, { ...o, de: atras && !naGrade ? 0.34 : 0, rampa: inclina(2, 0.6) });
    }
    if (h < 6.5 || (H < 8.5 && fora < 3)) { if (sorte < 0.62) baixa.poe(sorte < 0.3 ? 'feto' : sorte < 0.45 ? 'feto2' : 'touceira1', x, pe, z, Math.min(4.6, H * 0.9), { ...o, rampa: inclina(1, 0.9) }); else if (fora > 3.4) alta.poe(sorte < 0.8 ? 'bambu' : 'quares', x, pe, z, Math.min(H, cabe / 1.3), o); return; }
    const p = r(), nome = t === PINHEIRO ? 'alta1' : p < 0.10 * (1 - alto) ? 'jucara' + (r() < 0.5 ? '' : '2') : p < 0.21 ? 'embauba' + (r() < 0.5 ? '' : '2') : p < 0.26 ? 'quares' : p < 0.48 ? 'alta1' : p < 0.64 ? 'alta2' : p < 0.84 ? 'ilha1' : p < 0.94 ? 'ilha2' : 'jaca';
    const a = nome === 'quares' ? Math.min(H, 9.5) : H, outra = deTronco(nome, o.onde, pe, a, H, sorte); if (outra) return alta.poe(outra, x, pe, z, H, o);
    alta.poe(nome, x, pe, z, a, { ...o, de: atras && nome[0] !== 'j' ? 0.2 : 0 });
  };
  im._noChao(est, A, 1.2, arvore);
  // por dentro das curvas fechadas a faixa do terreno para antes do centro, e dali em diante o chão é o da grade de 15 m: a mata entre os
  // braços dos cotovelos vai em cima dela, com as árvores do mapa e o mato entre elas
  if (F) for (let q = 0; q < A.n; q++) {
    const x = A.x[q], z = A.z[q], { i, d } = est._localizar(x, z, dica), ad = Math.abs(d); if (!(d * est.kap[i] > 0 && ad > im.raioMin[i] * 0.85) || ateAPista(est, x, z) < est.larg[i] / 2 + 1.5) continue;
    const y = F(x, z); if (y === y) arvore(x, y, z, A.v[q], 0, ad - est.larg[i] / 2, i, 3 + 0.3 * A.v[q], d, q, true);
  }

  // ---------- o pano do fundo ----------
  const pos = [], uv = [], cor = [], idx = [], malhas = [], PEDACO = 60, matFundo = (im.matFundo ||= materialFundo(im, T.fundo)); matFundo.name = 'fundo';
  const solta = () => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setIndex(idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, matFundo); m.name = 'fundo'; m.userData.alcance = 420; malhas.push(m); pos.length = uv.length = cor.length = idx.length = 0; };
  const liso = altura.map((V, l) => V.map((_, k) => { let h = 0, c = 0; for (let q = Math.max(0, k - 3); q <= Math.min(V.length - 1, k + 3); q++) { h = Math.max(h, V[q]); c += conta[l][q]; } return c > 6 ? h * (0.55 + 0.45 * smoothstep(6, 16, c)) : 0; }));      // (só onde a mata é densa)
  for (const [l, lado] of [[0, 1], [1, -1]]) {
    let ant = null, comp = 0; const vale = (k, w) => liso[l][k] >= 5 && !naPonte(k * PASSO, 9) && aberto(k * PASSO, lado) === w;
    for (let s = 0, k = 0; s < n - 2; s += PASSO, k++) {
      const hw = est.larg[s] / 2, L = im.limLado[lado > 0 ? 1 : 0][s], w = aberto(s, lado), d = Math.min(hw + Math.max(w + 2.5, 9.5 + 2.2 * ruido2(s / 37, lado * 3, 171) + 1.1 * ruido2(s / 9, lado * 3, 172)), L - 0.4), x = est.px[s] - est.tz[s] * lado * d, z = est.pz[s] + est.tx[s] * lado * d;
      if (k % PEDACO === 0 && k) { solta(); ant = null; }
      if (liso[l][k] < 5 || d < hw + 6 || naPonte(s, 9) || est.pertoDeOutroTrecho(x, z, s, d, 3)) { ant = null; continue; }
      const ponta = Math.min(...[1, 2, 3, 4].map((q) => (vale(k - q, w) && vale(k + q, w) ? 1 : (q - 1) / 4))), alto = clamp(liso[l][k] * 0.72, 4, 9) * (0.18 + 0.82 * ponta) * (0.9 + 0.2 * ruido2(s / 11, lado * 4, 178)), y = est.alturaVista(s, 0, lado * d) - 0.5, topo = Math.max(0.4, visada.cabe(s, lado * d, y, alto, 0.2)), luz = 0.62 + 0.4 * ruido2(s / 23, lado * 2, 173) * 0.5 + 0.34 * (1 - smoothstep(0, 6, est.sombraEm(s, lado * (d - 2)))), b = pos.length / 3;
      if (ant) comp += Math.hypot(x - ant.x, z - ant.z) / 32;
      pos.push(x, y, z, x, y + topo, z); uv.push(comp, 0.998, comp, 0.002); cor.push(luz, luz, luz, luz * 1.1, luz * 1.1, luz);
      if (ant) idx.push(b - 2, b, b + 1, b - 2, b + 1, b - 1);
      ant = { x, z };
    }
    solta();
  }

  if (F) for (let s = 6; s < n - 8; s += 1.6) for (const lado of [1, -1]) {
    const i = Math.floor(s), L = im.limLado[lado > 0 ? 1 : 0][i], hw = est.larg[i] / 2; if (L > 42 || naPonte(s, 12)) continue;
    for (let k = 0; k < 3; k++) {
      const ad = L - 1 + (Math.max(32, Math.min(47, L + 18)) - L) * r(), d = lado * ad, x = est.px[i] - est.tz[i] * d, z = est.pz[i] + est.tx[i] * d; if (r() > 1 - d * est.kap[i] || ad < hw + aberto(i, lado) + 2) continue;
      if (ateAPista(est, x, z) < ad - 1) continue;       // (ali já é a beira do outro braço da curva)
      const y = F(x, z), p = r(); if (y !== y) continue;
      const o = { onde: [i, d], espelha: r() < 0.5, sombra: 2 + 5 * r(), tom: r(), rampa: ladeira(i, d, 1, 0.9, x, z) };
      if (p < (ad > 24 ? 0.34 : 0.16) && ad > hw + 5) alta.poe('borda' + Math.floor(r() * 3), x, y - 0.6, z, 5 + 5 * r(), o); else baixa.poe(['feto', 'feto2', 'touceira1', 'touceira2', 'caete', 'samam', 'samam2'][Math.floor(r() * 7)], x, y - 0.25, z, 1.1 + 2.2 * r(), o);
    }
  }

  // a orla das clareiras: árvores cheias, que descem até o chão
  for (const [a, b, lado, w] of clareiras) if (w > 8) for (let s = a - 4; s < b + 4; s += 3.4) for (const e of [2.2, 6.5]) {
    const i = clamp(Math.round(s), 0, n - 3), dentro = clamp(Math.min(s - a, b - s) / Math.min(9, (b - a) / 3), 0, 1), d = lado * (est.larg[i] / 2 + Math.max(5.5, w * Math.sqrt(dentro)) + e + r() * 2.4); if (naPonte(s, 7) || Math.abs(d) > im.limLado[lado > 0 ? 1 : 0][i] - 1.5) continue;
    const x = est.px[i] - est.tz[i] * d, z = est.pz[i] + est.tx[i] * d; if (est.pertoDeOutroTrecho(x, z, i, d, 5)) continue;
    alta.poe('borda' + Math.floor(r() * 3), x, est.alturaVista(i, 0, d) - 0.2, z, e < 3 ? 5.5 + 3 * r() : 8 + 4 * r(), { onde: [i, d], espelha: r() < 0.5, sombra: est.sombraEm(s, d), tom: r(), rampa: ladeira(i, d, 2, 0.6) });
  }

  // ---------- a copa por cima da pista ----------
  for (let s = 8; s < n - 8; s += 3.2) {
    const i = Math.floor(s), f = est.fechadaEm(s); if (f < 0.35 || r() > 0.35 + f || naPonte(s, 4)) continue;
    const lado = r() < 0.5 ? 1 : -1, d = lado * (0.4 + 4.6 * r()), [nome, de] = COPAS[Math.floor(r() * COPAS.length)], a = 3.4 + 2.2 * r(), base = 5.0 + 3.4 * r() * r(), p = est.pontoCentral(s, d);
    alta.poe(nome, p.x, p.y + base - a / (1 - de) * de, p.z, a / (1 - de), { espelha: r() < 0.5, de, sombra: est.sombraEm(s, d) - base + a / (1 - de) * de, tom: 0.1 + 0.6 * r(), larg: 1.15 });
  }

  // ---------- a beira ----------
  const planta = (M, nome, s, d, alt, tom = r()) => {
    const i = Math.min(n - 3, Math.floor(s)), ad = Math.abs(d), lado = d > 0 ? 1 : -1; if (ad > im.limLado[lado > 0 ? 1 : 0][i] - 0.5) return;
    const u = s - i, x = est.px[i] + est.tx[i] * u - est.tz[i] * d, z = est.pz[i] + est.tz[i] * u + est.tx[i] * d; if (est.pertoDeOutroTrecho(x, z, i, d, 1.2)) return;
    M.poe(nome, x, est.alturaVista(i, u, d) - 0.05 * alt, z, alt, { onde: [i, d], espelha: r() < 0.5, sombra: est.sombraEm(s, d), tom, rampa: ladeira(i, d, 0.5, 1.0) });
  };
  // o mato debaixo das árvores, nas encostas que se veem da pista
  const noRio = (x, z) => est.rios.some((q) => { for (let k = 0; k < q.p.length; k += 3) if ((q.p[k] - x) ** 2 + (q.p[k + 2] - z) ** 2 < (q.w / 2 + 2.4) ** 2) return true; return false; });
  for (let s = 6; s < n - 8; s += 2.2) for (const lado of [1, -1]) {
    const i = Math.floor(s), hw = est.larg[i] / 2, w = aberto(s, lado);
    for (let e = naPonte(s, 3) ? 5 : 9; e < 42; e += 6) {
      const d = lado * (hw + e + 6 * r()), ad = Math.abs(d); if (ad < hw + w + 3 || ad > im.limLado[lado > 0 ? 1 : 0][i] - 1 || est.alturaVista(i, 0, d) < est.py[i] + 0.8) continue;
      const x = est.px[i] - est.tz[i] * d, z = est.pz[i] + est.tx[i] * d; if (est.mataSuave(x, z) < 0.22 || r() < 0.2 || noRio(x, z)) continue;
      planta(baixa, ['feto', 'feto2', 'touceira1', 'touceira2', 'caete', 'folhagem', 'samam'][Math.floor(r() * 6.4)], s, d, 1.5 + 2.1 * r(), 0.1 + 0.6 * r());
    }
  }
  for (let s = 3; s < n - 6; s += 1.15) {
    const i = Math.floor(s), hw = est.larg[i] / 2, alto = noAlto(i), S = noTracado(est, s); if (naPonte(s, 2)) continue;
    for (const lado of [1, -1]) {
      const W = lado > 0 ? est.muro.d : est.muro.e, w = aberto(s, lado), beira = w ? hw + w : W.t[i] ? W.o[i] + 0.35 : hw + 0.35, escuro = smoothstep(1, 7, est.sombraEm(s, lado * (hw + 2))), nos = lado * 7, q = (e, k) => ruido2(S / e, nos, k);
      if (r() < 0.72 * (1 - 0.45 * escuro)) planta(baixa, 'capim', s + r(), lado * (beira + 0.55 + r() * r() * (1.5 + 2.4 * alto)), 0.24 + 0.24 * r());
      if (PANOS.some(([a, b, l]) => S > a - 3 && S < b + 3 && lado === (est.invertido ? -l : l))) continue;      // (ali ficam os panos)
      if (r() < 0.24) planta(baixa, 'ervas', s + r(), lado * (beira + 0.7 + r() * 1.7), 0.24 + 0.16 * r());
      if (r() < 0.50 * (1 - 0.6 * alto)) planta(baixa, ['samam', 'samam2', 'folhagem'][Math.floor(r() * 2.6)], s + r(), lado * (beira + 0.95 + r() * 1.9), 0.62 + 0.55 * r());
      if (q(31, 174) > 0.18 && r() < 0.62 * (1 - 0.6 * alto)) planta(baixa, 'flor', s + r(), lado * (beira + 0.75 + r() * 0.9), 0.42 + 0.25 * r(), 0.45 + 0.4 * r());
      // hortênsias: cercas vivas na beira, em lances, mais no alto da serra e nos recantos
      if (Math.hypot(...ladeira(i, lado * (beira + 1.4), 0.7, 9)) < 0.9 && q(58, 175) > 0.30 - 0.22 * smoothstep(6000, 13000, S) * (1 - 0.4 * alto) - (w ? 0.3 : 0) && r() < 0.66) planta(baixa, q(140, 176) + 0.25 * r() > 0.08 ? 'hort' : 'hort2', s + r(), lado * (beira + 1.15 + r() * 0.6), 0.85 + 0.45 * r(), 0.15 + 0.4 * r());
      if (r() < 0.46 * (1 - 0.94 * alto)) planta(baixa, ['touceira1', 'touceira2', 'caete', 'feto2', 'taioba', 'feto'][Math.floor(r() * 5.6)], s + r(), lado * (beira + 2.7 + r() * 3.4), 1.7 + 1.9 * r());
      // o corte do barranco: samambaias, capim e folhagem agarrados na terra úmida, até o alto dele
      if (!w) for (let k = 0; k < 6; k++) {
        const e = 1.2 + 2.6 * k + 2.6 * r(), d = lado * (hw + e), incl = Math.hypot(...ladeira(i, d, 0.7, 9)); if (incl < 0.42 || r() > 0.95 - 0.05 * k) continue;
        const p = r() + 0.05 * k;
        if (p < 0.22 && incl < 0.8) planta(baixa, 'capim', s + r(), d, 0.34 + 0.3 * r()); else if (p < 0.70) planta(baixa, ['samam', 'samam2', 'folhagem'][Math.floor(r() * 3)], s + r(), d, 0.5 + 0.7 * r() + 0.3 * r());
        else if (p < 0.74 + 0.28 * (1 - alto)) planta(baixa, ['feto2', 'touceira1', 'touceira2'][Math.floor(r() * 3)], s + r(), d, 1.1 + 1.3 * r());
      }
      if (q(44, 177) > 0.46 && r() < 0.16 * (1 - 0.8 * alto)) planta(alta, 'bambu', s + r(), lado * (beira + 4.2 + r() * 2.5), 4.5 + 3 * r());
    }
  }
  const mA = (im.matFolhas ||= materialFigura(im, T.arvores, 'alta')), mB = (im.matBaixas ||= materialFigura(im, T.baixas, 'baixa'));
  im.contaGraciosa = { baixadas: alta.baixadas + baixa.baixadas, fora: alta.fora + baixa.fora, altas: alta.n, baixas: baixa.n, montes: alta.m.size + baixa.m.size, fundo: malhas.length };
  return [...malhas, ...alta.malhas(mA, 560, 'arvores'), ...baixa.malhas(mB, 230, 'baixas', 1)];
}
