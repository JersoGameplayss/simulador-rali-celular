// Som sintetizado: motor boxer com turbo e anti-lag, pneus (o aviso do limite,
// já que o iPhone não vibra), cascalho, vento e pancadas. Tudo em Web Audio.

import { clamp, smoothstep } from './fisica/vetor.js';

export class Som {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.ativo = false;
  }

  // Precisa ser chamado dentro de um toque ou clique (exigência do iOS).
  iniciar() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    this.master = master;

    // ruído branco reaproveitado
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let marrom = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; marrom = (marrom + 0.02 * w) / 1.02; d[i] = w * 0.6 + marrom * 3; }
    this.ruidoBuf = buf;
    const ruido = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

    // Motor: dente de serra no ritmo das explosões + subharmônico do boxer
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    this.oscC = ctx.createOscillator(); this.oscC.type = 'triangle';
    const gA = ctx.createGain(); gA.gain.value = 0.32;
    const gB = ctx.createGain(); gB.gain.value = 0.22;
    const gC = ctx.createGain(); gC.gain.value = 0.25;
    this.filtroMotor = ctx.createBiquadFilter(); this.filtroMotor.type = 'lowpass'; this.filtroMotor.Q.value = 2.5;
    const forma = ctx.createWaveShaper();
    const curva = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curva[i] = Math.tanh(2.2 * x); }
    forma.curve = curva;
    this.ganhoMotor = ctx.createGain(); this.ganhoMotor.gain.value = 0;
    this.oscA.connect(gA).connect(this.filtroMotor);
    this.oscB.connect(gB).connect(this.filtroMotor);
    this.oscC.connect(gC).connect(this.filtroMotor);
    this.filtroMotor.connect(forma).connect(this.ganhoMotor).connect(master);
    this.oscA.start(); this.oscB.start(); this.oscC.start();

    // Turbo: assobio
    this.oscTurbo = ctx.createOscillator(); this.oscTurbo.type = 'sine';
    this.ganhoTurbo = ctx.createGain(); this.ganhoTurbo.gain.value = 0;
    this.oscTurbo.connect(this.ganhoTurbo).connect(master); this.oscTurbo.start();

    // Pneus no asfalto: chiado (ruído em banda estreita)
    this.fChiado = ctx.createBiquadFilter(); this.fChiado.type = 'bandpass'; this.fChiado.Q.value = 9;
    this.gChiado = ctx.createGain(); this.gChiado.gain.value = 0;
    ruido().connect(this.fChiado).connect(this.gChiado).connect(master);

    // Cascalho: ruído grave e áspero
    this.fCasc = ctx.createBiquadFilter(); this.fCasc.type = 'lowpass'; this.fCasc.frequency.value = 900;
    this.gCasc = ctx.createGain(); this.gCasc.gain.value = 0;
    ruido().connect(this.fCasc).connect(this.gCasc).connect(master);

    // Rolagem no asfalto e vento
    this.fRola = ctx.createBiquadFilter(); this.fRola.type = 'lowpass'; this.fRola.frequency.value = 400;
    this.gRola = ctx.createGain(); this.gRola.gain.value = 0;
    ruido().connect(this.fRola).connect(this.gRola).connect(master);
    // paralelepípedo: a rolagem treme na batida das juntas (uma a cada 12 cm)
    this.oscPedra = ctx.createOscillator(); this.oscPedra.type = 'triangle';
    this.gPedra = ctx.createGain(); this.gPedra.gain.value = 0;
    this.oscPedra.connect(this.gPedra).connect(this.gRola.gain); this.oscPedra.start();
    this.fVento = ctx.createBiquadFilter(); this.fVento.type = 'bandpass'; this.fVento.frequency.value = 600; this.fVento.Q.value = 0.5;
    this.gVento = ctx.createGain(); this.gVento.gain.value = 0;
    ruido().connect(this.fVento).connect(this.gVento).connect(master);

    this.ultimoEstalo = 0;
    this.ultimaPancada = 0;
    this.aceleradorAntes = 0;
    this.ativo = true;
  }

  definirVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  pausar(p) {
    if (!this.ctx) return;
    if (p) this.ctx.suspend?.(); else this.ctx.resume?.();
  }

  _estalo(intenso) {
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.ruidoBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700 + Math.random() * 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * intenso, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + 0.12);
  }

  _pancada(forca) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(clamp(forca, 0.05, 1), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.32);
  }

  // Chamado uma vez por quadro
  atualizar(carro) {
    if (!this.ativo || !this.ctx) return;
    const t = this.ctx.currentTime;
    const rp = (p, v, tau = 0.03) => p.setTargetAtTime(v, t, tau);
    const rpm = carro.rpm;
    const acel = carro.entrada.acelerador;
    const pm = carro.p.motor, cil = pm.cilindros || 4;
    const carga = clamp(carro.motor.torque / (pm.torqueMax || 440), 0, 1);
    const f = Math.max(rpm, 300) / 60 * cil / 2; // explosões por segundo (4 tempos)
    rp(this.oscA.frequency, f);
    // boxer de 4: ronco na metade da frequência; 5 em linha: o "warble" na 1ª ordem (f x 0,4)
    rp(this.oscB.frequency, cil === 5 ? f * 0.4 : f / 2);
    rp(this.oscC.frequency, f * 1.5);
    rp(this.filtroMotor.frequency, 350 + f * 2.2 + 2600 * carga);
    rp(this.ganhoMotor.gain, 0.16 + 0.22 * carga + 0.08 * (rpm / (pm.limitador || 7500)));

    const boost = carro.motor.boost;
    rp(this.oscTurbo.frequency, 1800 + 5200 * boost);
    rp(this.ganhoTurbo.gain, 0.025 * boost * boost);

    // anti-lag: estalos ao aliviar o pé em giro alto
    if (acel < 0.1 && rpm > 3500 && t - this.ultimoEstalo > 0.06 + Math.random() * 0.12) {
      if (this.aceleradorAntes > 0.5 || Math.random() < 0.35) this._estalo(0.25 + 0.5 * Math.random());
      this.ultimoEstalo = t;
    }
    if (carro.caixa.troca > 0 && carro.caixa.subindo && t - this.ultimoEstalo > 0.05) { this._estalo(0.6); this.ultimoEstalo = t; }
    this.aceleradorAntes = acel;

    // Pneus: quanto passa do pico (rho > 1 = além do pico)
    let chiado = 0, casc = 0, rola = 0, neve = 0, pedra = 0;
    const v = carro.velocidade;
    for (const r of carro.rodas) {
      if (!r.contato) continue;
      const alem = smoothstep(0.75, 1.35, r.e.rho) * clamp(r.Fz / 3000, 0, 1.5);
      if (r.sup === 'asfalto') { chiado += alem * clamp(v / 4, 0, 1); rola += clamp(v / 30, 0, 1); }
      else if (r.sup === 'asfalto_molhado') { chiado += 0.3 * alem * clamp(v / 4, 0, 1); rola += 1.7 * clamp(v / 30, 0, 1); }        // no molhado o pneu quase não canta e a água chia
      else if (r.sup.startsWith('paralelepipedo')) { chiado += (r.sup === 'paralelepipedo' ? 0.55 : 0.2) * alem * clamp(v / 4, 0, 1); pedra += 0.25 * clamp(v / 14, 0, 1.3); }
      else if (r.sup.startsWith('neve')) { neve += 0.25; casc += clamp(v / 25, 0, 1.2) * (r.sup === 'neve_funda' ? 0.9 : 0.36 + 0.6 * alem); }   // a neve abafa: sem pedra batendo no fundo
      else { casc += clamp(v / 25, 0, 1.2) * (0.5 + alem); }
    }
    rp(this.gChiado.gain, 0.05 * chiado, 0.02);
    rp(this.fChiado.frequency, 750 + 350 * clamp(chiado / 2, 0, 1));
    rp(this.gCasc.gain, 0.06 * casc, 0.03);
    rp(this.fCasc.frequency, (500 + 900 * clamp(casc / 3, 0, 1)) * (1 - 0.42 * neve));
    rp(this.gRola.gain, 0.03 * rola + 0.11 * pedra);
    rp(this.gPedra.gain, 0.10 * pedra);
    rp(this.oscPedra.frequency, clamp(v / 0.12, 8, 420));
    rp(this.gVento.gain, 0.12 * clamp(v / 50, 0, 1) ** 2);
    rp(this.fVento.frequency, 300 + v * 15);

    if (carro.colisao > 20000 && t - this.ultimaPancada > 0.25) {
      this._pancada(carro.colisao / 150000);
      this.ultimaPancada = t;
    }
  }
}
