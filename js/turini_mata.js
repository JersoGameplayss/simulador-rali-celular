// Col de Turini: a mata de janeiro. Cada árvore está onde o laser a viu, com a altura dela; a espécie vem do mapa florestal e da cor da
// foto aérea (ver `arvores` em ferramentas/turini.py). Embaixo, carvalhos e faias sem folha; no meio, pinheiro-silvestre; em cima, abetos
// e píceas, com mais neve nos galhos quanto mais alto e mais na sombra.
import { smoothstep } from './fisica/vetor.js';
import { ruido2 } from './estagio.js';
import { sorteio } from './beira.js';
import { neveNoChao, altitude } from './turini.js';

const FAIA = 0, CARVALHO = 1, PINHEIRO = 2, ABETO = 3, ABETO_NEVE = 4, PICEA_NEVE = 5, PINHEIRO_NEVE = 6, VARAS = 7;
const TOPO = [0.905, 0.84, 0.96, 0.99, 0.99, 0.99, 0.96, 0.37];         // que parte da coluna do atlas a planta ocupa
const [FOLHOSA, DE_CARVALHO, SILVESTRE, DE_ABETO, LARICO] = [1, 2, 3, 4, 5];

export function mata(im, est) {
  const r = sorteio(est.semente * 31 + 19), esp = Array.from({ length: 8 }, () => []), capim = [], pedras = [], giro = () => r() * Math.PI, A = est.arvores;
  // as copas não passam por cima do Pont du Véséou, que fica 25 m acima do fundo da garganta, nem invadem a pista
  const [pa, pb] = est.invertido ? est.veseou.map((s) => est.n - 1 - s).reverse() : est.veseou, noAr = (i, d, tipo) => (i > pa - 6 && i < pb + 6 && Math.abs(d) < 8) || (tipo >= SILVESTRE && tipo <= DE_ABETO && Math.abs(d) < est.larg[i] / 2 + 1.9);
  const planta = (tipo, h, x, z, y, sombra) => {
    const frio = neveNoChao(est, x, z, y, sombra), q = r(); let e;
    if (tipo === SILVESTRE) e = q < frio * smoothstep(1380, 1560, altitude(est, y)) ? PINHEIRO_NEVE : PINHEIRO;
    else if (tipo === DE_ABETO) { const n = frio * smoothstep(1330, 1540, altitude(est, y)); e = q < n * 0.55 ? PICEA_NEVE : q < 1.1 * n ? ABETO_NEVE : ABETO; }
    else e = h < 3.4 ? VARAS : tipo === DE_CARVALHO ? CARVALHO : FAIA;
    return [e, h * (0.94 + 0.12 * r()) / TOPO[e], e === VARAS ? h * 0.3 : tipo === DE_ABETO ? Math.min(2.4, 0.4 + 0.13 * h) : e === PINHEIRO ? 1.1 : 0.7];
  };
  // dentro de uma casa ou encostada nela não há árvore (o laser às vezes toma um beiral por copa)
  const casas = est.predios.map((q) => { const P = []; for (let k = 4; k < q.length; k += 2) P.push([q[k], q[k + 1]]); const x = P.reduce((v, p) => v + p[0], 0) / P.length, z = P.reduce((v, p) => v + p[1], 0) / P.length; return [x, z, Math.max(...P.map((p) => Math.hypot(p[0] - x, p[1] - z))) + 2, P]; });
  const naCasa = (x, z, f) => casas.some(([cx, cz, raio, P]) => {
    if (Math.hypot(x - cx, z - cz) > raio) return false; let dentro = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[j], [bx, bz] = P[i], ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(x - ax - t * ux, z - az - t * uz) < f) return true; if (bz > z !== az > z && x < (ax - bx) * (z - bz) / (az - bz) + bx) dentro = !dentro; }
    return dentro;
  });
  const R = est.relevo;
  im._plantar(est, r, esp, (h, x, z, fora, y, i, d, q) => {
    if (naCasa(x, z, Math.min(1.9, 0.9 + 0.08 * h))) return null;
    if (i !== undefined) { const q = Math.abs(est.alturaVista(i, 0, d + 0.9) - est.alturaVista(i, 0, d - 0.9)) / 1.8; if (q > 2.2 && (h > 5 || q > 3)) return null; }       // na rocha a pique o tronco ficaria no ar
    if (i !== undefined && est.tunel) { const antes = est.invertido ? i - est.tunel.b : est.tunel.a - i, lado = est.invertido ? -d : d; if (antes > -2 && antes < 13 && lado > 2 && lado < 10) return null; }       // ali o laser viu o pilar e a rocha
    if (i === undefined) {                       // na mata de longe, a classe do mapa florestal
      const c = +R.classe[Math.round((z - R.z0) / R.passo) * R.nx + Math.round((x - R.x0) / R.passo)] || 1, conifera = r() < [0.5, 0.1, 0.06, 0.92, 0.93, 0.5, 0.42, 0.5][c], alto = altitude(est, y);
      return planta(conifera ? (c === 3 || (c !== 4 && alto < 1250) ? SILVESTRE : DE_ABETO) : alto < 900 ? DE_CARVALHO : FOLHOSA, conifera ? h * 1.15 : h * 0.9, x, z, y, 0.5);
    }
    const W = d > 0 ? est.muro.d : est.muro.e; if ((W.t[i] && Math.abs(d) < W.o[i] + 0.7) || noAr(i, d, A.tipo[q])) return null;
    return planta(A.tipo[q], h, x, z, y, smoothstep(0, 4, est.sombraEm(i, d)));
  });
  // o que cresce e o que caiu na beira: capim seco, varas e lascas de calcário
  const pos = (lista, s, d, ...resto) => { const y = im._alturaEm(est, s, d); if (y === null) return; const p = est.pontoCentral(s, d); lista.push([p.x, y, p.z, ...resto, est.sombraEm(s, d)]); };
  for (let s = 3; s < est.n - 5; s++) {
    const i = Math.floor(s), hw = est.larg[i] / 2, neve = est.inverno.beira[i]; if (est.tunel && i > est.tunel.a - 14 && i < est.tunel.b + 14) continue;
    for (const lado of [-1, 1]) {
      const M = lado > 0 ? est.muro.d : est.muro.e, atras = M.t[i] ? M.o[i] + 0.5 : hw + 0.35, lim = est.folgaLado(i, lado) - 1, sobe = est.alturaSD(i, 0, lado * (atras + 2.5), false) - est.alturaSD(i, 0, lado * (atras + 0.2), false);
      if (r() < 0.5 * (1 - neve)) pos(capim, s + r(), lado * (atras + r() * r() * 5), 0.22 + r() * 0.42, giro());
      if (!M.t[i] && r() < 0.4 * (1 - neve)) pos(capim, s + r(), lado * (hw + 0.2 + r() * 0.5), 0.16 + r() * 0.26, giro());
      if (Math.abs(sobe) < 3.5 && r() < 0.17 - 0.11 * neve) { const d = atras + 0.4 + r() * r() * 12, h = 0.8 + r() * 1.5; if (d < lim) pos(esp[VARAS], s + r(), lado * d, h / TOPO[VARAS], giro(), r(), h * 0.3); }
      // no pé do paredão, as lascas que o gelo solta
      const monte = smoothstep(-0.2, 0.5, ruido2(s / 23, lado * 5, 163)); if (sobe > 1.8 && !M.t[i] && r() < 0.55 * monte) pos(pedras, s + r(), lado * (hw + 0.15 + r() * r() * 1.6), 0.04 + r() * r() * 0.22, r());
      const d = atras + 1 + r() * r() * 40; if (r() < 0.19 * monte && d < lim && Math.abs(sobe) < 6) pos(pedras, s + r(), lado * d, 0.14 + r() * r() * r() * 1.2, r());
    }
  }
  const pinho = [0.4, 1, 0.97], abeto = [0.86, 0.12];
  return im._malhasPlantas(esp, capim, pedras, { colunas: 8, celula: 560, baixas: [VARAS], larg: [0.5, 0.52, 0.55, 0.48, 0.48, 0.48, 0.55, 0.5], recorte: [[0.55, 1, 0.92], [0.5, 1, 0.86], pinho, abeto, abeto, abeto, pinho, [0.72, 1, 0.38]], tom: [1.02, 1, 0.95] });
}
