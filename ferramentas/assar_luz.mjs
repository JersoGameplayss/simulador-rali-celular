// Calcula a luz da cabine de um carro e grava dados/luz/<carro>.bin.
//
//   node ferramentas/assar_luz.mjs <carro> [ganho]        (carro: impreza_s3 ou audi_s1_e2)
//
// O jogo não tem como calcular sombra dentro do carro a cada quadro no celular, então a luz
// é calculada aqui uma vez e fica guardada nos vértices da cabine (um byte por canal). É a
// luz de um dia nublado: de cada vértice saem raios para todos os lados; o que escapa pelas
// janelas traz a luz do céu (ou do chão, se desce) e o que bate em outra peça traz a luz que
// essa peça rebate, com a cor dela, em várias voltas. Sai daí o escuro embaixo do painel e
// dos bancos, a sombra suave dos tubos da gaiola e o tom que a pintura dá ao resto.
//
// Precisa do playwright (para montar o carro como o jogo monta) e, sem internet, de uma
// cópia do three em THREE_LOCAL (pasta build). Rode de novo sempre que a malha da cabine
// mudar: o jogo confere o número de vértices e, se não bater, volta para a luz simples.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';

const RAIOS = 256;               // raios por vértice
const VOLTAS = 5;                // vezes que a luz rebate
const CHAO = [0.20, 0.19, 0.17]; // luz que sobe do chão, como fração da do céu
const LUZ_MAX = 3;               // igual a js/cabine.js
const DEGRAU = +process.env.DEGRAU || 0.08;             // diferença de luz entre dois vértices vizinhos que pede malha fina

// ---------- árvore de caixas e raio ----------
function arvore(tri) {           // tri: Float32Array, 9 números por triângulo
  const n = tri.length / 9, ordem = new Uint32Array(n), cen = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { ordem[i] = i; for (let k = 0; k < 3; k++) cen[i * 3 + k] = (tri[i * 9 + k] + tri[i * 9 + 3 + k] + tri[i * 9 + 6 + k]) / 3; }
  const nos = [];                // [min3, max3, esq, dir | ini, n]
  const caixas = [], filhos = [];
  const fazer = (ini, fim) => {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], cmn = [1e9, 1e9, 1e9], cmx = [-1e9, -1e9, -1e9];
    for (let j = ini; j < fim; j++) {
      const t = ordem[j] * 9;
      for (let v = 0; v < 9; v++) { const k = v % 3, x = tri[t + v]; if (x < mn[k]) mn[k] = x; if (x > mx[k]) mx[k] = x; }
      for (let k = 0; k < 3; k++) { const x = cen[ordem[j] * 3 + k]; if (x < cmn[k]) cmn[k] = x; if (x > cmx[k]) cmx[k] = x; }
    }
    const id = caixas.length / 6; caixas.push(...mn, ...mx); filhos.push(0, 0);
    if (fim - ini <= 4) { filhos[id * 2] = -(ini + 1); filhos[id * 2 + 1] = fim - ini; return id; }
    let e = 0; for (let k = 1; k < 3; k++) if (cmx[k] - cmn[k] > cmx[e] - cmn[e]) e = k;
    const meio = (cmn[e] + cmx[e]) / 2; let i = ini, j = fim - 1;
    while (i <= j) { if (cen[ordem[i] * 3 + e] < meio) i++; else { const t = ordem[i]; ordem[i] = ordem[j]; ordem[j] = t; j--; } }
    if (i === ini || i === fim) i = (ini + fim) >> 1;
    const a = fazer(ini, i), b = fazer(i, fim); filhos[id * 2] = a; filhos[id * 2 + 1] = b; return id;
  };
  fazer(0, n);
  return { caixas: Float32Array.from(caixas), filhos: Int32Array.from(filhos), ordem };
}

// primeiro triângulo no caminho do raio; devolve o índice (ou -1) e deixa o lado em raio.lado
function tracador(tri, { caixas, filhos, ordem }) {
  const pilha = new Int32Array(128);
  const r = { lado: 1 };
  r.tracar = (ox, oy, oz, dx, dy, dz) => {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let perto = 1e9, achou = -1, topo = 0; pilha[topo++] = 0;
    while (topo) {
      const no = pilha[--topo], c = no * 6;
      let t0 = (caixas[c] - ox) * ix, t1 = (caixas[c + 3] - ox) * ix; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
      let a = (caixas[c + 1] - oy) * iy, b = (caixas[c + 4] - oy) * iy; if (a > b) { const t = a; a = b; b = t; }
      if (a > t0) t0 = a; if (b < t1) t1 = b;
      a = (caixas[c + 2] - oz) * iz; b = (caixas[c + 5] - oz) * iz; if (a > b) { const t = a; a = b; b = t; }
      if (a > t0) t0 = a; if (b < t1) t1 = b;
      if (t1 < 0 || t0 > t1 || t0 > perto) continue;
      const f = filhos[no * 2];
      if (f >= 0) { pilha[topo++] = f; pilha[topo++] = filhos[no * 2 + 1]; continue; }
      const ini = -f - 1, fim = ini + filhos[no * 2 + 1];
      for (let j = ini; j < fim; j++) {
        const t = ordem[j] * 9;
        const e1x = tri[t + 3] - tri[t], e1y = tri[t + 4] - tri[t + 1], e1z = tri[t + 5] - tri[t + 2];
        const e2x = tri[t + 6] - tri[t], e2y = tri[t + 7] - tri[t + 1], e2z = tri[t + 8] - tri[t + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det, sx = ox - tri[t], sy = oy - tri[t + 1], sz = oz - tri[t + 2];
        const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (d > 1e-5 && d < perto) { perto = d; achou = ordem[j]; r.lado = det > 0 ? 1 : -1; }
      }
    }
    return achou;
  };
  return r;
}

// direções no hemisfério com peso de cosseno (as mesmas para todos os pontos: sem ruído)
function hemisferio(n) {
  const d = new Float32Array(n * 3), ouro = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n), a = i * ouro; d[i * 3] = r * Math.cos(a); d[i * 3 + 1] = r * Math.sin(a); d[i * 3 + 2] = Math.sqrt(1 - r * r); }
  return d;
}

// ---------- trabalhador: uma faixa de pontos ----------
if (!isMainThread) {
  const { tri, arv, pontos, ini, fim, raios } = workerData;
  const T = tracador(tri, arv), dir = hemisferio(raios);
  const acertos = new Int32Array((fim - ini) * raios);   // triângulo*2 + (1 se bateu por trás); -1 céu; -2 chão
  const alturas = new Float32Array((fim - ini) * raios); // componente para cima do raio que escapou
  for (let i = ini; i < fim; i++) {
    const ox = pontos[i * 6], oy = pontos[i * 6 + 1], oz = pontos[i * 6 + 2], nx = pontos[i * 6 + 3], ny = pontos[i * 6 + 4], nz = pontos[i * 6 + 5];
    // base em torno da normal
    let tx, ty, tz; if (Math.abs(ny) < 0.9) { tx = nz; ty = 0; tz = -nx; } else { tx = 0; ty = -nz; tz = ny; }
    const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    for (let k = 0; k < raios; k++) {
      const a = dir[k * 3], b = dir[k * 3 + 1], c = dir[k * 3 + 2];
      const dx = a * tx + b * bx + c * nx || 1e-9, dy = a * ty + b * by + c * ny || 1e-9, dz = a * tz + b * bz + c * nz || 1e-9;
      const h = T.tracar(ox, oy, oz, dx, dy, dz), j = (i - ini) * raios + k;
      if (h < 0) { acertos[j] = dy >= 0 ? -1 : -2; alturas[j] = dy; } else acertos[j] = h * 2 + (T.lado > 0 ? 1 : 0);
    }
  }
  parentPort.postMessage({ acertos, alturas }, [acertos.buffer, alturas.buffer]);
}

// ---------- principal ----------
async function malhasDoJogo(idCarro, grade) {
  const require = createRequire(process.env.NODE_PATH ? process.env.NODE_PATH + '/' : import.meta.url);
  const { chromium } = require('playwright');
  const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
  const srv = http.createServer((req, res) => {
    const p = path.join(raiz, decodeURIComponent(req.url.split('?')[0].replace(/^\/$/, '/index.html')));
    fs.readFile(p, (err, d) => { res.writeHead(err ? 404 : 200, { 'Content-Type': tipos[path.extname(p)] || 'application/octet-stream' }); res.end(err ? '' : d); });
  });
  await new Promise((ok) => srv.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 640, height: 320 } });
  await ctx.addInitScript(([c, g]) => {
    globalThis.__assarLuz = { grade: g === true ? true : { ...g, bits: Uint8Array.from(g.bits) } };
    const k = 'rali-ajustes-v1', a = JSON.parse(localStorage.getItem(k) || '{}'); a.carro = c; localStorage.setItem(k, JSON.stringify(a));
  }, [idCarro, grade === true ? true : { ...grade, bits: [...grade.bits] }]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[página]', e.message));
  if (process.env.THREE_LOCAL) {
    await page.route('https://cdn.jsdelivr.net/npm/three@*/build/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
      body: fs.readFileSync(path.join(process.env.THREE_LOCAL, r.request().url().split('/build/')[1])) }));
  }
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => !document.getElementById('largar').disabled && window.__rali?.imagem?.interior, null, { timeout: 90000 });
  const dados = await page.evaluate(async () => {
    const THREE = await import('three');
    const im = window.__rali.imagem;
    const b64 = (f) => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    const saida = { partes: [], fecham: [] }, vistas = new Set();
    const cor = new THREE.Color();
    for (const raizGrupo of [im.interior, im.carroGrupo]) {
      const visivel = raizGrupo.visible; raizGrupo.visible = true;
      raizGrupo.updateMatrixWorld(true);
      const inv = raizGrupo.matrixWorld.clone().invert();
      raizGrupo.traverse((o) => {
        if (!o.isMesh || o.material.transparent || vistas.has(o)) return;
        vistas.add(o);
        // o que o jogo esconde na câmera de dentro (o fundo falso que se vê pelos vidros, os
        // detalhes de fora) não existe para quem está na cabine
        for (let p = o; p && p !== raizGrupo; p = p.parent) if (im.pecasFora.includes(p)) return;
        const g0 = o.geometry, g = (g0.index ? g0.toNonIndexed() : g0.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld));
        const pos = g.attributes.position.array;
        if (o.name.startsWith('luz:')) {
          saida.partes.push({ nome: o.name.slice(4), pos: b64(pos), nor: b64(g.attributes.normal.array), base: b64(g0.userData.luz.base), fixa: b64(g0.userData.luz.fixa),
            atual: b64(g0.attributes.color.array), textura: !!o.material.map });
        } else {
          if (o.material.side === THREE.BackSide) return;     // o avesso das colunas é a própria lataria
          cor.copy(o.userData.carroceria ? im.casca.material.color : o.material.color);
          if (o.material.map && !o.userData.carroceria) cor.multiplyScalar(0.4);
          saida.fecham.push({ nome: o.name || o.material.type, pos: b64(pos), cor: [cor.r, cor.g, cor.b] });
        }
      });
      raizGrupo.visible = visivel;
    }
    return saida;
  });
  await browser.close(); srv.close();
  const f32 = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); };
  for (const p of dados.partes) for (const k of ['pos', 'nor', 'base', 'fixa', 'atual']) p[k] = f32(p[k]);
  for (const p of dados.fecham) p.pos = f32(p.pos);
  return dados;
}

// luz em cada vértice da cabine montada com a grade dada: devolve { partes, E (3 por vértice), nv }
async function calcular(idCarro, grade, raios) {
  const { partes, fecham } = await malhasDoJogo(idCarro, grade);
  // todos os triângulos juntos; os da cabine primeiro
  let nt = 0; for (const p of [...partes, ...fecham]) nt += p.pos.length / 9;
  const tri = new Float32Array(new SharedArrayBuffer(nt * 36)), albedo = new Float32Array(nt * 3);
  let t = 0, nv = 0;
  for (const p of partes) {
    p.ini = t; tri.set(p.pos, t * 9);
    for (let i = 0; i < p.pos.length / 9; i++) for (let k = 0; k < 3; k++) albedo[(t + i) * 3 + k] = (p.base[i * 9 + k] + p.base[i * 9 + 3 + k] + p.base[i * 9 + 6 + k]) / 3 * (p.textura ? 0.35 : 1);
    t += p.pos.length / 9; nv += p.pos.length / 3;
  }
  const ntCab = t;
  for (const p of fecham) { tri.set(p.pos, t * 9); for (let i = 0; i < p.pos.length / 9; i++) albedo.set(p.cor, (t + i) * 3); t += p.pos.length / 9; }
  console.log(`  cabine ${ntCab} triângulos (${partes.map((p) => `${p.nome} ${p.pos.length / 9}`).join(', ')}), mais ${nt - ntCab} que só fazem sombra`);
  const arv = arvore(tri);
  // pontos que recebem luz: os vértices da cabine (os repetidos contam uma vez), 2 mm para
  // fora da face; depois a frente e o verso de cada triângulo, para a luz rebatida
  const lista = [], indice = new Map(), pontoDe = new Int32Array(nv);
  { let v = 0; for (const p of partes) for (let i = 0; i < p.pos.length / 3; i++, v++) {
    const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2], nx = p.nor[i * 3], ny = p.nor[i * 3 + 1], nz = p.nor[i * 3 + 2];
    const ch = `${Math.round(x * 5000)},${Math.round(y * 5000)},${Math.round(z * 5000)},${Math.round(nx * 40)},${Math.round(ny * 40)},${Math.round(nz * 40)}`;
    let j = indice.get(ch);
    if (j === undefined) { j = lista.length / 6; indice.set(ch, j); lista.push(x + nx * 0.002, y + ny * 0.002, z + nz * 0.002, nx, ny, nz); }
    pontoDe[v] = j;
  } }
  const nu = lista.length / 6, np = nu + nt * 2;
  const pontos = new Float32Array(new SharedArrayBuffer(np * 24)); pontos.set(lista);
  for (let i = 0; i < nt; i++) {
    const a = i * 9, c = [0, 1, 2].map((k) => (tri[a + k] + tri[a + 3 + k] + tri[a + 6 + k]) / 3);
    const e1 = [tri[a + 3] - tri[a], tri[a + 4] - tri[a + 1], tri[a + 5] - tri[a + 2]], e2 = [tri[a + 6] - tri[a], tri[a + 7] - tri[a + 1], tri[a + 8] - tri[a + 2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    pontos.set([c[0] + n[0] * 0.002, c[1] + n[1] * 0.002, c[2] + n[2] * 0.002, ...n], (nu + i * 2) * 6);
    pontos.set([c[0] - n[0] * 0.002, c[1] - n[1] * 0.002, c[2] - n[2] * 0.002, -n[0], -n[1], -n[2]], (nu + i * 2 + 1) * 6);
  }
  const nucleos = Math.max(1, Math.min(os.cpus().length, 8));
  const lancar = (ini, fim, raios) => {
    const passo = Math.ceil((fim - ini) / nucleos), tarefas = [];
    for (let a = ini; a < fim; a += passo) {
      tarefas.push(new Promise((ok, erro) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { tri, arv, pontos, ini: a, fim: Math.min(fim, a + passo), raios } });
        w.on('message', ok); w.on('error', erro);
      }));
    }
    return Promise.all(tarefas).then((rs) => {
      const acertos = new Int32Array((fim - ini) * raios), alturas = new Float32Array((fim - ini) * raios); let o = 0;
      for (const r of rs) { acertos.set(r.acertos, o); alturas.set(r.alturas, o); o += r.acertos.length; }
      return { acertos, alturas, raios, ini, n: fim - ini };
    });
  };
  const t0 = Date.now();
  const lotes = [await lancar(0, nu, raios), await lancar(nu, np, 48)];
  console.log(`  ${nu} pontos, ${((nu * raios + nt * 2 * 48) / 1e6).toFixed(1)} milhões de raios em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  // céu nublado (mais claro no alto) e chão; depois as voltas de luz rebatida
  const E = new Float32Array(np * 3), ceu = new Float32Array(np * 3);
  for (const L of lotes) for (let i = 0; i < L.n; i++) {
    let s = 0, c = 0;
    for (let k = 0; k < L.raios; k++) { const h = L.acertos[i * L.raios + k]; if (h === -1) s += (1 + 2 * L.alturas[i * L.raios + k]) / 3; else if (h === -2) c++; }
    for (let k = 0; k < 3; k++) ceu[(L.ini + i) * 3 + k] = (s + c * CHAO[k]) / L.raios;
  }
  E.set(ceu);
  const B = new Float32Array(nt * 6);     // o que cada triângulo rebate: frente (3) e verso (3)
  for (let volta = 0; volta < VOLTAS; volta++) {
    for (let i = 0; i < nt; i++) for (let k = 0; k < 3; k++) {
      // frente de um triângulo da cabine: média dos três vértices; nos outros, o ponto do centro
      const fr = i < ntCab ? (E[pontoDe[i * 3] * 3 + k] + E[pontoDe[i * 3 + 1] * 3 + k] + E[pontoDe[i * 3 + 2] * 3 + k]) / 3 : E[(nu + i * 2) * 3 + k];
      B[i * 6 + k] = albedo[i * 3 + k] * fr;
      B[i * 6 + 3 + k] = albedo[i * 3 + k] * (i < ntCab ? 0.6 : 1) * E[(nu + i * 2 + 1) * 3 + k];
    }
    for (const L of lotes) for (let i = 0; i < L.n; i++) {
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < L.raios; k++) { const h = L.acertos[i * L.raios + k]; if (h < 0) continue; const o = (h >> 1) * 6 + (h & 1 ? 0 : 3); r += B[o]; g += B[o + 1]; b += B[o + 2]; }
      const o = (L.ini + i) * 3; E[o] = ceu[o] + r / L.raios; E[o + 1] = ceu[o + 1] + g / L.raios; E[o + 2] = ceu[o + 2] + b / L.raios;
    }
  }
  const Ev = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) Ev[v * 3 + k] = E[pontoDe[v] * 3 + k];
  return { partes, E: Ev, nv };
}

// o que está perto do vidro não estoura: acima de 0,7 a luz sobe cada vez mais devagar
const ombro = (x) => (x < 0.7 ? x : 0.7 + (x - 0.7) / (1 + (x - 0.7) / 0.6));
const lum = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];

async function principal() {
  const idCarro = process.argv[2], ganhoPedido = +process.argv[3] || 0;
  if (!idCarro) { console.error('uso: node ferramentas/assar_luz.mjs <carro> [ganho]'); process.exit(1); }
  if (process.env.LISTAR) {       // o que entra na conta, com a caixa de cada peça
    const { partes, fecham } = await malhasDoJogo(idCarro, true);
    for (const p of [...partes, ...fecham]) {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < p.pos.length; i++) { const k = i % 3; mn[k] = Math.min(mn[k], p.pos[i]); mx[k] = Math.max(mx[k], p.pos[i]); }
      console.log(`${p.nome}: ${p.pos.length / 9} triângulos, de ${mn.map((x) => x.toFixed(2))} a ${mx.map((x) => x.toFixed(2))}`);
    }
    return;
  }
  // 1) malha toda fina, para achar onde a luz muda depressa
  console.log(`${idCarro}: procurando onde a sombra é fina`);
  const guardado = process.env.ASSAR_CACHE && path.join(os.tmpdir(), `assar_${idCarro}.json`);   // só para afinar DEGRAU sem refazer
  let fina;
  if (guardado && fs.existsSync(guardado)) { const j = JSON.parse(fs.readFileSync(guardado)); fina = { partes: j.partes.map((p) => ({ pos: Float32Array.from(p) })), E: Float32Array.from(j.E) }; }
  else {
    fina = await calcular(idCarro, true, 96);
    if (guardado) fs.writeFileSync(guardado, JSON.stringify({ partes: fina.partes.map((p) => [...p.pos]), E: [...fina.E] }));
  }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of fina.partes) for (let i = 0; i < p.pos.length; i++) { const k = i % 3; if (p.pos[i] < mn[k]) mn[k] = p.pos[i]; if (p.pos[i] > mx[k]) mx[k] = p.pos[i]; }
  const lado = 0.08, o = mn.map((x) => Math.round((x - 0.001) * 1e4) / 1e4), n = mx.map((x, k) => Math.ceil((x - o[k] + 0.001) / lado));
  const bits = new Uint8Array(Math.ceil(n[0] * n[1] * n[2] / 8));
  { let v = 0, marcadas = 0; for (const p of fina.partes) for (let t = 0; t < p.pos.length / 9; t++, v += 3) for (let e = 0; e < 3; e++) {
    const a = t * 3 + e, b = t * 3 + (e + 1) % 3, la = lum(fina.E, (v + e) * 3), lb = lum(fina.E, (v + (e + 1) % 3) * 3);
    // na escala em que a luz é gravada (raiz, com um ganho parecido com o final): é como o olho vê
    if (Math.abs(Math.sqrt(Math.min(1, la * 1.5)) - Math.sqrt(Math.min(1, lb * 1.5))) < DEGRAU) continue;
    const c = [0, 1, 2].map((k) => Math.floor(((p.pos[a * 3 + k] + p.pos[b * 3 + k]) / 2 - o[k]) / lado)), j = (c[0] * n[1] + c[1]) * n[2] + c[2];
    if (!(bits[j >> 3] >> (j & 7) & 1)) { bits[j >> 3] |= 1 << (j & 7); marcadas++; }
  } console.log(`  ${marcadas} de ${n[0] * n[1] * n[2]} células com sombra fina`); }
  if (process.env.SO_CONTAR) { await malhasDoJogo(idCarro, { o, n, lado, bits }).then(({ partes }) => console.log(partes.map((p) => `${p.nome} ${p.pos.length / 9}`).join(', '))); return; }
  // 2) malha de verdade, com a grade, e a luz final
  console.log(`${idCarro}: luz final`);
  const grade = { o, n, lado, bits };
  const { partes, E, nv } = await calcular(idCarro, grade, RAIOS);
  // exposição: o olho se acostuma com a cabine. O ganho iguala a parte clara à da luz simples
  // de antes (percentil 90 do que chega aos vértices), a não ser que venha um ganho pedido.
  const novo = [], velho = [];
  { let v = 0; for (const p of partes) for (let i = 0; i < p.pos.length / 3; i++, v++) { if (p.fixa[i] >= 0) continue; const b = lum(p.base, i * 3); if (b < 0.01) continue; novo.push(lum(E, v * 3)); velho.push(lum(p.atual, i * 3) / b); } }
  const pct = (a, f) => Float32Array.from(a).sort()[Math.floor(a.length * f)];
  const ganho = ganhoPedido || pct(velho, 0.9) / pct(novo, 0.9);
  console.log(`  luz (sem ganho): p10 ${pct(novo, 0.1).toFixed(3)}, mediana ${pct(novo, 0.5).toFixed(3)}, p90 ${pct(novo, 0.9).toFixed(3)}; antes: mediana ${pct(velho, 0.5).toFixed(2)}, p90 ${pct(velho, 0.9).toFixed(2)}; ganho ${ganho.toFixed(2)}`);
  // grava
  const cab = { v: 1, carro: idCarro, ganho: +ganho.toFixed(3), partes: {}, grade: { o, n, lado, bits: [nv * 3, bits.length] } };
  const bytes = new Uint8Array(nv * 3 + bits.length); let ini = 0, v = 0;
  for (const p of partes) {
    const q = p.pos.length / 3; cab.partes[p.nome] = [ini, q];
    for (let i = 0; i < q * 3; i++) bytes[ini + i] = Math.round(255 * Math.sqrt(Math.min(1, ombro(E[v * 3 + i] * ganho) / LUZ_MAX)));
    ini += q * 3; v += q;
  }
  bytes.set(bits, nv * 3);
  const txt = Buffer.from(JSON.stringify(cab)), tam = Buffer.alloc(4); tam.writeUInt32LE(txt.length);
  const destino = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dados', 'luz');
  fs.mkdirSync(destino, { recursive: true });
  fs.writeFileSync(path.join(destino, idCarro + '.bin'), Buffer.concat([tam, txt, Buffer.from(bytes.buffer)]));
  console.log(`gravado dados/luz/${idCarro}.bin: ${nv} vértices, ${((4 + txt.length + bytes.length) / 1024).toFixed(0)} KB`);
}
if (isMainThread) principal();
