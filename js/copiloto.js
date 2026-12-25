// Copiloto: lê a geometria do estágio e monta as notas no padrão do ACR
// (1 = curva mais fechada, 6 = mais aberta; hairpin, square, into, and,
// distâncias, crest e jump). Mostra na tela e pode falar em inglês.

const MAX_JUNTAS = 3;  // curvas emendadas ditas de uma vez (numa sequência longa, dita aos poucos)
const R_LIMITE = 230; // acima disso não vira nota

function severidade(R, angulo) {
  const graus = angulo * 180 / Math.PI;
  if (graus > 135 && R < 32) return { tipo: 'hairpin', n: 0 };
  if (graus > 70 && graus < 115 && R < 24) return { tipo: 'square', n: 0 };
  const n = R < 22 ? 1 : R < 35 ? 2 : R < 55 ? 3 : R < 85 ? 4 : R < 130 ? 5 : 6;
  return { tipo: 'num', n };
}

export function gerarNotas(est) {
  const k = est.kap, n = est.n;
  const curvas = [];
  let i = 0;
  while (i < n) {
    if (Math.abs(k[i]) < 1 / R_LIMITE) { i++; continue; }
    const sinal = Math.sign(k[i]);
    const s0 = i;
    let s1 = i, kmax = 0, ang = 0;
    while (i < n) {
      if (Math.abs(k[i]) >= 1 / R_LIMITE && Math.sign(k[i]) === sinal) {
        kmax = Math.max(kmax, Math.abs(k[i])); ang += Math.abs(k[i]); s1 = i; i++;
      } else {
        // junta pedaços do mesmo lado separados por menos de 8 m
        let j = i;
        while (j < n && j - s1 < 8 && !(Math.abs(k[j]) >= 1 / R_LIMITE && Math.sign(k[j]) === sinal)) j++;
        if (j < n && j - s1 < 8) { i = j; continue; }
        break;
      }
    }
    if (ang > 0.12) curvas.push({ s0, s1, lado: sinal > 0 ? 'right' : 'left', R: 1 / kmax, ang });
  }
  const notas = curvas.map((c) => ({ ...c, ...severidade(c.R, c.ang), tipoNota: 'curva' }));
  for (const s of est.cristas || []) if (s > est.inicio && s < est.fim) notas.push({ s0: s - 10, s1: s + 10, tipoNota: 'crest' });
  for (const s of est.saltos || []) notas.push({ s0: s - 12, s1: s + 20, tipoNota: 'jump' });
  if (est.sSalto > 0) notas.push({ s0: est.sSalto - 12, s1: est.sSalto + 20, tipoNota: 'jump' });
  if (est.sT > est.inicio && est.sT < est.fim) notas.push({ s0: est.sT, s1: est.sT + 1, tipoNota: 'superficie' });
  // calçamento de pedra e asfalto que se alternam: só os trechos que duram
  const pedra = est.pedra?.length > 0, dura = pedra ? est.pedra.filter(([a, b]) => b - a > 60).reduce((L, [a, b]) => { const u = L[L.length - 1]; if (u && a - u[1] < 60) u[1] = b; else L.push([a, b]); return L; }, []) : [];
  for (const [a, b] of dura) for (const [s, como] of [[a, 'pedra'], [b, 'asfalto']]) if (s > est.inicio + 5 && s < est.fim - 60) notas.push({ s0: s, s1: s + 1, tipoNota: 'superficie', como });
  if (!pedra) for (const [a, b] of est.asfalto || []) for (const [s, asfalto] of [[a, true], [b, false]]) if (s > est.inicio + 5 && s < est.fim) notas.push({ s0: s, s1: s + 1, tipoNota: 'superficie', asfalto });
  if (est.inverno?.neve) for (const [s, como] of trechosDeInverno(est)) notas.push({ s0: s, s1: s + 1, tipoNota: 'superficie', como });
  notas.push({ s0: est.fim, s1: est.fim + 1, tipoNota: 'chegada' });
  notas.sort((a, b) => a.s0 - b.s0);

  // ligações: into / and / distância até a próxima
  for (let a = 0; a < notas.length; a++) {
    const nota = notas[a], prox = notas[a + 1];
    if (!prox) { nota.liga = ''; continue; }
    const gap = prox.s0 - nota.s1;
    if (gap < 15) nota.liga = 'into';
    else if (gap < 35) nota.liga = 'and';
    else if (gap < 70) nota.liga = '';
    else nota.liga = String(gap < 125 ? Math.round(gap / 10) * 10 : Math.round(gap / 50) * 50);
    if (nota.tipoNota === 'curva' && nota.tipo === 'num' && nota.n >= 5 && nota.ang > 1.9) nota.longa = true;
  }
  for (const nota of notas) { nota.texto = textoNota(nota); nota.fala = falaNota(nota); }
  return notas;
}

// Estrada de montanha no inverno: [estação, 'seco' | 'molhado' | 'neve'] onde a pista muda. Vale o que predomina em 160 m, e só o que dura
function trechosDeInverno(est) {
  const P = 10, m = Math.floor((est.fim - est.inicio) / P), S = Array.from({ length: m }, (_, k) => est.inicio + k * P);
  const neve = S.map((i) => ([-1.4, 0, 1.4].filter((d) => est.neveNaPista(i, d) > 0.5).length > 1 ? 1 : 0)), agua = S.map((i) => (est.inverno.umido[i] > 0.5 ? 1 : 0));
  const media = (V, k) => { let v = 0, n = 0; for (let j = Math.max(0, k - 8); j <= Math.min(m - 1, k + 8); j++) { v += V[j]; n++; } return v / n; };
  const como = S.map((_, k) => { const n = media(neve, k), a = media(agua, k); return n > 0.45 ? 'neve' : a + n > 0.5 ? 'molhado' : 'seco'; }), trechos = [];
  for (let a = 0, b; a < m; a = b) { for (b = a + 1; b < m && como[b] === como[a];) b++; trechos.push([S[a], como[a], (b - a) * P]); }
  const out = []; for (const [s, c, dura] of trechos) if ((dura >= 250 || !out.length) && out[out.length - 1]?.[1] !== c) out.push([s, c]);
  return out.slice(out[0][1] === 'seco' ? 1 : 0).map(([s, c]) => [Math.max(s, est.inicio + 6), c]);
}

const NUM_FALA = ['', 'one', 'two', 'three', 'four', 'five', 'six'];

function textoNota(n) {
  if (n.tipoNota === 'crest') return 'CREST';
  if (n.tipoNota === 'jump') return 'JUMP!';
  if (n.tipoNota === 'superficie') return n.como ? { seco: 'DRY', molhado: 'WET', neve: 'SNOW', pedra: 'COBBLES', asfalto: 'TARMAC' }[n.como] : n.asfalto ? 'TARMAC' : 'GRAVEL';
  if (n.tipoNota === 'chegada') return 'FINISH';
  const L = n.lado === 'left' ? 'L' : 'R';
  if (n.tipo === 'hairpin') return `HAIRPIN ${L}`;
  if (n.tipo === 'square') return `SQUARE ${L}`;
  return `${L}${n.n}${n.longa ? ' LONG' : ''}`;
}

function falaNota(n) {
  let t;
  if (n.tipoNota === 'crest') t = 'over crest';
  else if (n.tipoNota === 'jump') t = 'caution, jump';
  else if (n.tipoNota === 'superficie') t = n.como ? { seco: 'dry tarmac', molhado: 'wet tarmac', neve: 'onto snow', pedra: 'onto cobbles', asfalto: 'onto tarmac' }[n.como] : n.asfalto ? 'onto tarmac' : 'onto gravel';
  else if (n.tipoNota === 'chegada') t = 'flying finish';
  else if (n.tipo === 'hairpin') t = `hairpin ${n.lado}`;
  else if (n.tipo === 'square') t = `square ${n.lado}`;
  else t = `${n.lado} ${NUM_FALA[n.n]}${n.longa ? ' long' : ''}`;
  if (n.liga === 'into' || n.liga === 'and') t += ` ${n.liga}`;
  else if (n.liga) t += `, ${n.liga}`;
  return t;
}

export class Copiloto {
  constructor(notas) {
    this.notas = notas;
    this.prox = 0;          // próxima nota a chamar
    this.voz = true;
    this.antecedencia = 4.5; // segundos (perto 3, médio 4,5, longe 6)
    this.fala = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    this.vozEscolhida = null;
  }

  reiniciar(s = 0) {
    this.prox = 0;
    while (this.prox < this.notas.length && this.notas[this.prox].s0 < s) this.prox++;
    try { this.fala?.cancel(); } catch { /* sem voz */ }
  }

  _falar(texto) {
    if (!this.voz || !this.fala) return;
    try {
      const u = new SpeechSynthesisUtterance(texto);
      if (!this.vozEscolhida) {
        const vozes = this.fala.getVoices();
        this.vozEscolhida = vozes.find((v) => /en-GB/i.test(v.lang)) || vozes.find((v) => /^en/i.test(v.lang)) || null;
      }
      if (this.vozEscolhida) u.voice = this.vozEscolhida;
      u.lang = this.vozEscolhida?.lang || 'en-GB';
      u.rate = 1.25;
      this.fala.speak(u);
    } catch { /* sem voz */ }
  }

  // Chamar a cada quadro: devolve as notas a mostrar (já chamadas e ainda à frente)
  atualizar(s, v) {
    const alcance = Math.max(70, Math.abs(v) * this.antecedencia);
    while (this.prox < this.notas.length && this.notas[this.prox].s0 - s < alcance) {
      const nota = this.notas[this.prox];
      // junta a próxima na mesma fala quando vem "into"/"and"
      let texto = nota.fala;
      let j = this.prox;
      while (j - this.prox < MAX_JUNTAS - 1 && this.notas[j] && (this.notas[j].liga === 'into' || this.notas[j].liga === 'and') && this.notas[j + 1]) {
        j++; texto += ' ' + this.notas[j].fala;
      }
      this._falar(texto);
      this.prox = j + 1;
    }
    const mostrar = [];
    for (let a = Math.max(0, this.prox - 3); a < this.prox && a < this.notas.length; a++) {
      if (this.notas[a].s1 > s - 5) mostrar.push(this.notas[a]);
    }
    return mostrar;
  }
}
