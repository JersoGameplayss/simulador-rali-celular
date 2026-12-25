// O público visto de perto: dezesseis pessoas de corpo inteiro, desenhadas com luz de um lado, dobras no casaco, rosto, cabelo e
// o que cada uma tem na mão. Cada uma ocupa um quadro de 0,95 x 1,9 m da folha.
import * as THREE from 'three';
import { textura } from './texturas.js';

export const GENTE = { n: 16, colunas: 8, linhas: 2, larg: 0.95, alt: 1.9 };
const W = 128, H = 256;

function sorteador(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
const tom = (c, f) => { const [r, g, b] = hex(c).map((v) => Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f)))); return `rgb(${r},${g},${b})`; };

// Pinta a figura que `traco` desenha: a cor, a luz que vem da esquerda e a sombra do lado direito
function volume(ctx, traco, cor, x0, x1, forca = 1) {
  ctx.save(); ctx.beginPath(); traco(); ctx.fillStyle = cor; ctx.fill(); ctx.clip();
  const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, `rgba(255,250,240,${0.10 * forca})`); g.addColorStop(0.22, `rgba(255,250,240,${0.20 * forca})`); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(4,6,14,${0.52 * forca})`);
  ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1) - 6, 0, Math.abs(x1 - x0) + 12, H); return () => ctx.restore();
}

// Braço ou perna: uma faixa que passa pelos pontos, de largura w0 a w1, com as juntas redondas
function membro(ctx, P, w0, w1) {
  const n = P.length, w = (k) => (w0 + (w1 - w0) * k / (n - 1)) / 2, N = P.map((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  ctx.moveTo(P[0][0] + N[0][0] * w(0), P[0][1] + N[0][1] * w(0));
  for (let k = 1; k < n; k++) { const q = P[k], p = P[k - 1]; ctx.quadraticCurveTo((p[0] + q[0]) / 2 + N[k][0] * (w(k) + 0.8), (p[1] + q[1]) / 2 + N[k][1] * (w(k) + 0.8), q[0] + N[k][0] * w(k), q[1] + N[k][1] * w(k)); }
  const f = P[n - 1], a = Math.atan2(N[n - 1][1], N[n - 1][0]); ctx.arc(f[0], f[1], w(n - 1), a, a - Math.PI, true);
  for (let k = n - 2; k >= 0; k--) { const q = P[k], p = P[k + 1]; ctx.quadraticCurveTo((p[0] + q[0]) / 2 - N[k][0] * (w(k) + 0.8), (p[1] + q[1]) / 2 - N[k][1] * (w(k) + 0.8), q[0] - N[k][0] * w(k), q[1] - N[k][1] * w(k)); }
  const b = Math.atan2(-N[0][1], -N[0][0]); ctx.arc(P[0][0], P[0][1], w(0), b, b - Math.PI, true); ctx.closePath();
}

function dobras(ctx, r, x0, x1, y0, y1, n, incl = 0) {
  ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), l = 5 + r() * 9, q = incl + (r() - 0.5) * 0.9; for (const [c, d] of [['rgba(0,0,0,0.26)', 0], ['rgba(255,255,255,0.12)', 1.6]]) { ctx.strokeStyle = c; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x - l * Math.cos(q), y - l * Math.sin(q) + d); ctx.quadraticCurveTo(x, y + 2 + d, x + l * Math.cos(q), y + l * Math.sin(q) + d); ctx.stroke(); } }
}

function pessoa(ctx, r, o) {
  const cx = 64 + (o.dx || 0), e = o.esc || 1; ctx.save(); ctx.translate(cx, H - 4); ctx.scale(e * (o.gordo || 1), e); ctx.translate(-64, -(H - 4));
  const c = 64, inclina = o.inclina || 0, omb = 25 * (o.mulher ? 0.9 : 1), topo = 60, barra = o.longo ? 156 : 140, gira = o.gira || 0;
  // pernas, com o peso mais numa delas, e os sapatos
  const m = r() < 0.5 ? 0 : 1, pe = [c - 9 - (m ? 8 : 2) * r(), c + 9 + (m ? 2 : 8) * r()], joelho = [c - 11 - (m ? 4 : 0) + 2 * r(), c + 11 + (m ? 0 : 4) - 2 * r()];
  for (const k of [1, 0]) {
    const s = k ? 1 : -1; ctx.fillStyle = o.sapato || '#1a1715'; ctx.beginPath(); ctx.ellipse(pe[k] + s * 2, 249, 8.4, 4, 0, 0, 7); ctx.fill(); ctx.fillRect(pe[k] + s * 2 - 8.4, 247, 16.8, 3.4);
    if (o.bermuda) {
      volume(ctx, () => membro(ctx, [[c + s * 9, 160], [joelho[k], 192], [pe[k], 246]], 14, 9.5), tom(o.pele, 0.94), c + s * 10 - 9, c + s * 10 + 8, 0.9)(); ctx.fillStyle = '#d9d8d2'; ctx.fillRect(pe[k] - 5.4, 236, 10.8, 9);
      const f = volume(ctx, () => membro(ctx, [[c + s * 9.5, 136], [(c + s * 9.5 + joelho[k]) / 2, 162], [joelho[k], 184]], 24, 21), o.calca, c + s * 10 - 12, c + s * 10 + 11, 0.9); dobras(ctx, r, joelho[k] - 7, joelho[k] + 7, 160, 184, 4, 0.8); f(); continue;
    }
    const fim = volume(ctx, () => membro(ctx, [[c + s * 9.5, 136], [joelho[k], 190], [pe[k], 246]], 23, 12), o.calca, c + s * 10 - 12, c + s * 10 + 11, 0.9); dobras(ctx, r, pe[k] - 6, pe[k] + 6, 184, 198, 3); dobras(ctx, r, pe[k] - 5, pe[k] + 5, 230, 243, 3); fim();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(c - 2, 146, 3.4, 46);
  const maos = [], tras = (o.bracos || []).filter((b) => b.tras), frente = (o.bracos || []).filter((b) => !b.tras);
  const braco = (b) => { const x0 = Math.min(...b.p.map((p) => p[0])) - 7, x1 = Math.max(...b.p.map((p) => p[0])) + 7; const m = b.p[b.p.length - 1]; if (!b.bolso) { ctx.fillStyle = tom(o.pele, 0.93); ctx.beginPath(); ctx.ellipse(m[0] + (b.mx || 0), m[1] + (b.my ?? 4), 4.6, 5.8, b.ma || 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(70,30,20,0.4)'; ctx.lineWidth = 0.8; for (let k = -1; k < 2; k++) { ctx.beginPath(); ctx.moveTo(m[0] + (b.mx || 0) + k * 2, m[1] + (b.my ?? 4)); ctx.lineTo(m[0] + (b.mx || 0) + k * 2.2, m[1] + (b.my ?? 4) + (b.my < 0 ? -5 : 5)); ctx.stroke(); } } 
    if (o.camiseta) {        // o braço de fora e a manga curta por cima
      const [A, B] = b.p; volume(ctx, () => membro(ctx, b.p, 11.6, 8.6), tom(o.pele, 0.97), x0, x1, 1.05)(); volume(ctx, () => membro(ctx, [A, [A[0] + (B[0] - A[0]) * 0.72, A[1] + (B[1] - A[1]) * 0.72]], 17, 16), o.casaco, x0, x1, 1.05)(); maos.push(m); return;
    }
    const fim = volume(ctx, () => membro(ctx, b.p, 16.5, 11.5), o.manga || o.casaco, x0, x1, 1.05), j = b.p[1]; dobras(ctx, r, j[0] - 5, j[0] + 5, j[1] - 7, j[1] + 7, 4, b.incl ?? 0.4); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.4; ctx.beginPath(); membro(ctx, b.p, 16.5, 11.5); ctx.stroke(); fim(); maos.push(m); };
  tras.forEach(braco);
  // capuz caído atrás do pescoço e o corpo do casaco
  if (o.capuz) { ctx.fillStyle = tom(o.casaco, 0.62); ctx.beginPath(); ctx.ellipse(c, 57, 17, 9, 0, 0, 7); ctx.fill(); }
  const corpo = () => { ctx.moveTo(c - 8, topo - 7); ctx.quadraticCurveTo(c - omb + 5, topo - 4, c - omb, topo + 7); ctx.quadraticCurveTo(c - omb - 1, 96, c - (o.mulher ? 19 : 22), 112); ctx.quadraticCurveTo(c - 24, 126, c - (o.longo ? 25 : 23.5), barra); ctx.quadraticCurveTo(c, barra + 4, c + (o.longo ? 25 : 23.5), barra); ctx.quadraticCurveTo(c + 24, 126, c + (o.mulher ? 19 : 22), 112); ctx.quadraticCurveTo(c + omb + 1, 96, c + omb, topo + 7); ctx.quadraticCurveTo(c + omb - 5, topo - 4, c + 8, topo - 7); ctx.closePath(); };
  const fim = volume(ctx, corpo, o.casaco, c - omb, c + omb);
  if (o.pala) { ctx.fillStyle = o.pala; ctx.globalAlpha = 0.92; ctx.beginPath(); ctx.moveTo(c - 32, topo - 10); ctx.lineTo(c + 32, topo - 10); ctx.lineTo(c + 32, topo + 19); ctx.quadraticCurveTo(c, topo + 28, c - 32, topo + 19); ctx.fill(); ctx.globalAlpha = 1; const g = ctx.createLinearGradient(c, 0, c + omb, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)'); ctx.fillStyle = g; ctx.fillRect(c, topo - 10, omb + 6, 40); }
  if (o.camisa) { ctx.fillStyle = o.camisa; ctx.beginPath(); ctx.moveTo(c - 6, topo - 8); ctx.lineTo(c + 6, topo - 8); ctx.lineTo(c + 5, barra + 4); ctx.lineTo(c - 7, barra + 4); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(c + 4, topo - 4, 3, barra - topo); }
  if (o.colete) { for (const y of [92, 116]) { ctx.fillStyle = '#d9dcd6'; ctx.fillRect(c - 32, y, 64, 7); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(c - 32, y + 2, 64, 2); } for (const s of [-1, 1]) { ctx.fillStyle = '#d9dcd6'; ctx.fillRect(c + s * 13 - 3, topo - 10, 6, 34); } }
  if (o.gomos) for (let y = topo + 12; y < barra; y += 10.5) { ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(c - 32, y); ctx.quadraticCurveTo(c, y + 4, c + 32, y); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c - 32, y + 4); ctx.quadraticCurveTo(c, y + 8, c + 14, y + 6); ctx.stroke(); }
  else dobras(ctx, r, c - 18, c + 18, topo + 20, barra - 6, 11, 0.25);
  if (!o.camiseta) { ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(c + gira * 5, topo - 6); ctx.quadraticCurveTo(c + gira * 7 + 1, 100, c + gira * 5, barra + 3); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(c + gira * 5 - 1.5, topo - 5); ctx.quadraticCurveTo(c + gira * 7 - 0.5, 100, c + gira * 5 - 1.5, barra + 3); ctx.stroke(); }
  if (!o.camiseta) for (const s of [-1, 1]) { ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(c + s * 9, 118); ctx.lineTo(c + s * 17, 130); ctx.stroke(); }
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(c - 30, barra - 3, 60, 5);
  if (o.mochila) for (const s of [-1, 1]) { ctx.strokeStyle = '#141518'; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(c + s * 12, topo - 5); ctx.quadraticCurveTo(c + s * 17, 78, c + s * 19, 106); ctx.stroke(); }
  if (o.bolsa) { ctx.strokeStyle = o.bolsa; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(c - 14, topo - 4); ctx.lineTo(c + 20, 128); ctx.stroke(); }
  fim();
  if (o.bolsa) { ctx.fillStyle = o.bolsa; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(c + 11, 124, 20, 23, 4) : ctx.rect(c + 11, 124, 20, 23); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(c + 11, 131, 20, 1.6); }
  // cabeça: pescoço, cabelo de trás, orelhas, rosto
  const hx = c + gira * 2.5 + inclina, hy = 33, rx = 10.4, ry = 13.6;
  if (o.longoCabelo) { const f = volume(ctx, () => { ctx.moveTo(hx - 12, hy - 4); ctx.quadraticCurveTo(hx - 16, 52, hx - 13, 74); ctx.quadraticCurveTo(hx, 80, hx + 13, 73); ctx.quadraticCurveTo(hx + 16, 52, hx + 12, hy - 4); ctx.closePath(); }, o.cabelo, hx - 14, hx + 14, 0.8); f(); }
  ctx.fillStyle = tom(o.pele, 0.6); ctx.beginPath(); ctx.moveTo(hx - 6, 40); ctx.lineTo(hx + 6, 40); ctx.lineTo(c + 7, 58); ctx.lineTo(c - 7, 58); ctx.fill();
  if (o.camiseta) { ctx.fillStyle = tom(o.pele, 0.8); ctx.beginPath(); ctx.ellipse(c, 54.5, 8.6, 5.4, 0, 0, 7); ctx.fill(); ctx.strokeStyle = tom(o.casaco, 0.7); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(c, 54.5, 9.2, 6, 0, 0.1, 3.04); ctx.stroke(); }
  else for (const s of [-1, 1]) { const f = volume(ctx, () => { ctx.moveTo(c + s * 1.5, 61); ctx.lineTo(c + s * 13, 57); ctx.quadraticCurveTo(c + s * 12, 48.5, c + s * 8.6, 47.5); ctx.quadraticCurveTo(c + s * 6, 54, c + s * 1.5, 61); ctx.closePath(); }, tom(o.pala || o.casaco, s < 0 ? 1.06 : 0.8), c - 13, c + 13, 0.8); f(); }
  for (const s of [-1, 1]) if (!(gira && s === gira)) { ctx.fillStyle = tom(o.pele, s < 0 ? 0.92 : 0.66); ctx.beginPath(); ctx.ellipse(hx + s * 10.4, hy + 1.5, 2.2, 3.8, 0, 0, 7); ctx.fill(); }
  { const f = volume(ctx, () => { ctx.moveTo(hx - rx, hy - 4); ctx.bezierCurveTo(hx - rx, hy + 8, hx - 6, hy + ry + 1, hx, hy + ry + 1); ctx.bezierCurveTo(hx + 6, hy + ry + 1, hx + rx, hy + 8, hx + rx, hy - 4); ctx.bezierCurveTo(hx + rx, hy - 18, hx - rx, hy - 18, hx - rx, hy - 4); }, o.pele, hx - 12, hx + 12, 0.95), g = gira * 3;
    ctx.fillStyle = 'rgba(70,32,22,0.30)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + g + s * 4.5, hy - 0.8, 3.1, 2.1, 0, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(28,18,14,0.9)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + g + s * 4.4, hy - 0.2, 1.35, 0.95, 0, 0, 7); ctx.fill(); }
    ctx.strokeStyle = tom(o.cabelo, 0.7); ctx.lineWidth = 1.3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(hx + g + s * 2.2, hy - 3.6); ctx.lineTo(hx + g + s * 7, hy - 4); ctx.stroke(); }
    ctx.fillStyle = 'rgba(80,36,26,0.30)'; ctx.beginPath(); ctx.moveTo(hx + g, hy - 1); ctx.lineTo(hx + g + 2.8, hy + 5.4); ctx.lineTo(hx + g - 1, hy + 5.8); ctx.fill(); ctx.fillStyle = 'rgba(255,240,225,0.28)'; ctx.fillRect(hx + g - 1.2, hy - 1, 1.3, 5);
    if (o.barba) { ctx.fillStyle = o.cabelo; ctx.globalAlpha = o.barba; ctx.beginPath(); ctx.moveTo(hx - 11, hy + 2); ctx.quadraticCurveTo(hx - 7, hy + 7, hx + g, hy + 6.4); ctx.quadraticCurveTo(hx + 7, hy + 7, hx + 11, hy + 2); ctx.lineTo(hx + 11, hy + 17); ctx.lineTo(hx - 11, hy + 17); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = o.sorri ? '#e9ddd2' : 'rgba(120,45,40,0.85)'; ctx.beginPath(); ctx.ellipse(hx + g, hy + 8.6, 3.5, o.sorri ? 1.5 : 0.9, 0, 0, 7); ctx.fill(); if (o.sorri) { ctx.strokeStyle = 'rgba(110,40,36,0.8)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(hx + g, hy + 5.4, 4.6, 0.5, 2.64); ctx.stroke(); }
    if (o.oculos) { ctx.fillStyle = o.oculos; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + g + s * 4.5, hy - 0.3, 3.6, 2.8, 0, 0, 7); ctx.fill(); } ctx.fillRect(hx - 10, hy - 1.6, 20, 1.1); }
    f(); }
  // cabelo, gorro, boné ou capuz
  const casquete = (alt, base) => { ctx.moveTo(hx - 11, base); ctx.bezierCurveTo(hx - 12.5, hy - alt, hx + 12.5, hy - alt, hx + 11, base); };
  if (o.gorro) { const f = volume(ctx, () => { casquete(25, hy - 5); ctx.closePath(); }, o.gorro, hx - 12, hx + 12); for (let x = -10; x < 11; x += 2.6) { ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(hx + x, hy - 4); ctx.lineTo(hx + x * 0.6, hy - 22); ctx.stroke(); } f(); const b = volume(ctx, () => ctx.rect(hx - 11.8, hy - 9.6, 23.6, 6), tom(o.gorro, 0.85), hx - 12, hx + 12); b(); if (o.pompom) { ctx.fillStyle = o.pompom; ctx.beginPath(); ctx.arc(hx, hy - 22, 4.4, 0, 7); ctx.fill(); } }
  else if (o.bone) { const f = volume(ctx, () => { casquete(20, hy - 5); ctx.closePath(); }, o.bone, hx - 12, hx + 12); f(); ctx.fillStyle = tom(o.bone, 0.7); ctx.beginPath(); ctx.ellipse(hx + gira * 4, hy - 5, 10.5, 2.7, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(40,20,14,0.28)'; ctx.fillRect(hx - 9, hy - 3, 18, 3); }
  else if (o.capuzCima) { const f = volume(ctx, () => { ctx.moveTo(hx - 15, hy + 20); ctx.bezierCurveTo(hx - 19, hy - 26, hx + 19, hy - 26, hx + 15, hy + 20); ctx.lineTo(hx + 8.6, hy + 15); ctx.bezierCurveTo(hx + 12, hy - 14, hx - 12, hy - 14, hx - 8.6, hy + 15); ctx.closePath(); }, o.casaco, hx - 16, hx + 16); f(); }
  else if (!o.careca) { const f = volume(ctx, () => { ctx.moveTo(hx - 11.4, hy + 1); ctx.bezierCurveTo(hx - 14, hy - 21, hx + 14, hy - 21, hx + 11.4, hy + 1); ctx.quadraticCurveTo(hx + 9.5, hy - 7, hx + 3, hy - 8.4); ctx.quadraticCurveTo(hx - 6, hy - 8.6, hx - 9.4, hy - 4); ctx.closePath(); }, o.cabelo, hx - 12, hx + 12, 0.9); f(); if (o.longoCabelo) for (const s of [-1, 1]) { const g = volume(ctx, () => membro(ctx, [[hx + s * 10.5, hy - 5], [hx + s * 12, hy + 14], [hx + s * 11, hy + 36]], 5, 8), o.cabelo, hx + s * 11 - 5, hx + s * 11 + 5, 0.7); g(); } }
  if (o.cachecol) { const f = volume(ctx, () => ctx.ellipse(c, 55, 13, 6, 0, 0, 7), o.cachecol, c - 13, c + 13); f(); const g = volume(ctx, () => membro(ctx, [[c - 5, 56], [c - 8, 76], [c - 7, 94]], 8, 9), o.cachecol, c - 13, c - 2); g(); if (o.cachecol2) { ctx.fillStyle = o.cachecol2; for (const y of [66, 78, 90]) ctx.fillRect(c - 12.5, y, 10, 4); } }
  frente.forEach(braco);
  if (o.depois) o.depois(ctx, c, maos);
  ctx.restore();
}

// Bandeira de Gales, com o dragão em silhueta; q: de 0 a 1 ao longo da largura
export function bandeiraGales(ctx, x, y, w, h, onda = 3) {
  const n = 24, Y = (t) => y + onda * Math.sin(t * 5.2); for (let k = 0; k < n; k++) { const t = k / n, s = 1 - 0.16 * Math.cos(t * 5.2); for (const [cor, a, b] of [[[238, 240, 238], 0, 0.5], [[24, 122, 60], 0.5, 1]]) { ctx.fillStyle = `rgb(${cor.map((v) => Math.round(v * s)).join(',')})`; ctx.fillRect(x + w * t, Y(t) + h * a, w / n + 0.6, h * (b - a) + 0.5); } }
  ctx.fillStyle = '#c2202a'; ctx.beginPath(); for (const [a, b] of [[7, 37], [13, 29], [20, 27], [24, 33], [30, 43], [37, 42], [31, 13], [43, 23], [51, 9], [56, 23], [66, 15], [63, 30], [58, 42], [70, 45], [80, 47], [87, 40], [85, 30], [78, 31], [85, 19], [94, 26], [91, 31], [94, 42], [86, 55], [75, 59], [79, 72], [76, 88], [66, 88], [69, 80], [61, 67], [47, 66], [44, 78], [46, 89], [35, 89], [35, 67], [27, 59], [20, 66], [13, 74], [8, 70], [17, 58], [26, 50], [20, 40], [12, 43]]) ctx.lineTo(x + w * a / 100, Y(a / 100) + h * b / 100); ctx.fill();
}

// A mesma gente no calor: camiseta, bermuda e boné; dois ficam de agasalho fino
const CAMISETAS = ['#e6e5df', '#c23b3b', '#3c5f93', '#66743f', '#26282c', '#8fa6b8', '#d65a1c', '#d79aa6', '#eccb34', '#2f7a4b', '#b9c2c8', '#45506a', '#e0a21a', '#7b3f66', '#3a3d44', '#d3d7d4'], BONES = ['#1d2536', '#7a2027', '#e4e2da', '#2f5a3c'];
const noCalor = (o, k) => ({ ...o, casaco: CAMISETAS[k], camiseta: k !== 5 && k !== 14, bermuda: [0, 1, 3, 4, 8, 9, 11, 12, 15].includes(k), calca: ['#4b5a72', '#7d735c', '#2d3340', '#5e6a52'][k % 4], bone: o.bone || o.gorro ? BONES[k % 4] : undefined, pala: undefined, gomos: false, capuz: false, capuzCima: false, gorro: undefined, cachecol: undefined, longo: false, camisa: undefined });

/** `pano`: a bandeira que um deles segura aberta na frente do corpo; `calor`: de camiseta e bermuda. */
export function texGente(semente = 2018, pano = bandeiraGales, calor = false) {
  const cv = document.createElement('canvas'); cv.width = W * GENTE.colunas; cv.height = H * GENTE.linhas; const ctx = cv.getContext('2d'), r = sorteador(semente);
  const P = ['#dca888', '#e3b899', '#cf9a7a', '#e8c2a6', '#8a5c42', '#d8a283'], C = ['#2b1d14', '#4a3322', '#6d4a2c', '#1a1512', '#8d8a86', '#a8793f'];
  const baixo = (s, x = 27, fora = 34) => ({ p: [[64 + s * 18, 69], [64 + s * fora, 101], [64 + s * x, 131]] }), bolso = (s) => ({ p: [[64 + s * 18, 69], [64 + s * 35, 100], [64 + s * 24, 126]], bolso: true });
  const celular = (ctx, c) => { ctx.fillStyle = '#0d0e10'; ctx.save(); ctx.translate(c + 1, 46); ctx.fillRect(-15, -7, 28, 14); ctx.fillStyle = '#26303c'; ctx.fillRect(-13, -5, 24, 10); ctx.restore(); ctx.fillStyle = '#d8a283'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(c + s * 15, 48, 4, 6, 0, 0, 7); ctx.fill(); } };
  const L = [
    { casaco: '#1d2536', pala: '#2f4a78', calca: '#27303d', capuz: true, bracos: [bolso(-1), bolso(1)], bone: '#20242c' },
    { casaco: '#a3222a', calca: '#22252b', capuz: true, mulher: true, longoCabelo: true, cabelo: C[2], bracos: [{ p: [[46, 69], [34, 98], [58, 104]], incl: 0 }, { p: [[82, 69], [94, 98], [70, 104]], incl: 0 }], sorri: true },
    { casaco: '#2d3136', calca: '#3a4657', bracos: [{ p: [[46, 70], [36, 92], [50, 56]], my: -6 }, { p: [[82, 70], [92, 92], [78, 56]], my: -6 }], gorro: '#3b3f46', depois: celular },
    { casaco: '#4c5a3a', pala: '#262b22', calca: '#4c4438', bracos: [{ p: [[46, 69], [37, 97], [66, 99]], incl: 0 }, { p: [[82, 69], [91, 97], [60, 94]], incl: 0 }], barba: 0.75, cabelo: C[1], mochila: true },
    { casaco: '#1a1c20', gomos: true, calca: '#2a3242', bracos: [bolso(1), { p: [[46, 68], [27, 44], [22, 15]], my: -6 }], gorro: '#a3222a', pompom: '#e6e2da', sorri: true, cabelo: C[0] },
    { casaco: '#6e7c88', pala: '#30383f', calca: '#25282d', gordo: 1.1, bracos: [baixo(-1), baixo(1)], careca: false, cabelo: C[4], oculos: 'rgba(30,36,44,0.55)', barba: 0.35 },
    { casaco: '#d65a1c', colete: true, calca: '#23262c', bracos: [baixo(-1, 25), { p: [[82, 69], [99, 90], [108, 118]], my: 4 }], gorro: '#1d2024' },
    { casaco: '#23406f', gomos: true, calca: '#1f2226', mulher: true, longoCabelo: true, cabelo: C[5], longo: true, bracos: [bolso(-1), bolso(1)], cachecol: '#a82a30', cachecol2: '#e9e6de', sorri: true },
    { casaco: '#33363c', calca: '#33404f', bracos: [{ p: [[46, 68], [28, 42], [30, 14]], my: -6 }, { p: [[82, 68], [100, 42], [98, 14]], my: -6 }], sorri: true, cabelo: C[0], camisa: '#b7242b' },
    { casaco: '#7c1f2b', calca: '#2b2e34', cabelo: C[3], bracos: [{ p: [[46, 69], [30, 88], [26, 82]], my: -2 }, { p: [[82, 69], [98, 88], [102, 82]], my: -2 }], sorri: true, depois: (x, c) => pano(x, c - 44, 80, 88, 54) },
    { casaco: '#c9ccd0', pala: '#7d858d', calca: '#30353d', capuzCima: true, bracos: [bolso(-1), bolso(1)] },
    { casaco: '#2c4a3a', calca: '#5a4c3a', gordo: 1.08, bone: '#7a2027', barba: 0.9, cabelo: C[4], bracos: [{ p: [[46, 70], [37, 94], [53, 58]], my: -5 }, { p: [[82, 70], [91, 94], [75, 58]], my: -5 }], depois: (x, c) => { x.fillStyle = '#101114'; x.fillRect(c - 12, 26, 24, 15); x.beginPath(); x.arc(c, 34, 8.4, 0, 7); x.fill(); x.fillStyle = '#39465a'; x.beginPath(); x.arc(c, 34, 5.4, 0, 7); x.fill(); x.fillStyle = 'rgba(220,235,255,0.7)'; x.beginPath(); x.arc(c - 2, 32, 1.7, 0, 7); x.fill(); } },
    { casaco: '#e0a21a', calca: '#2d3a50', esc: 0.7, bracos: [{ p: [[46, 68], [30, 44], [34, 18]], my: -6 }, baixo(1)], gorro: '#23406f', pompom: '#e0a21a', sorri: true, cabelo: C[2] },
    { casaco: '#5a2745', pala: '#2a1722', calca: '#22242a', mulher: true, bracos: [baixo(-1, 22), { p: [[82, 69], [93, 98], [74, 108]], incl: 0 }], bolsa: '#2a211c', gorro: '#8e8a84', cabelo: C[1], longoCabelo: true },
    { casaco: '#20242b', calca: '#1f2a3a', gira: 1, bracos: [baixo(-1, 24), bolso(1)], cabelo: C[1], camisa: '#9aa2aa', oculos: '#0f1114' },
    { casaco: '#8c939a', gomos: true, calca: '#262a31', gira: -1, bracos: [bolso(-1), baixo(1, 24)], gorro: '#1c6b3c', cachecol: '#1d2536', barba: 0.6, cabelo: C[0] },
  ];
  L.forEach((o, k) => { ctx.save(); ctx.translate((k % GENTE.colunas) * W, Math.floor(k / GENTE.colunas) * H); ctx.beginPath(); ctx.rect(1, 1, W - 2, H - 2); ctx.clip(); pessoa(ctx, r, { pele: P[k % P.length], cabelo: C[k % C.length], ...(calor ? noCalor(o, k) : o) }); ctx.restore(); });
  const t = textura(cv, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t;
}
