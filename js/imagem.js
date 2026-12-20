// Imagem: estrada, terreno, árvores, marcos, largada e chegada, carro e câmeras.
// Gráficos simples de propósito: o esforço do aparelho vai para a física.

import * as THREE from 'three';
import { clamp } from './fisica/vetor.js';

const COR = {
  ceu: 0xbfd3e6, asfalto: [0.20, 0.205, 0.215], cascalho: [0.55, 0.47, 0.36],
  borda: [0.45, 0.40, 0.33], grama: [0.30, 0.42, 0.20], grama2: [0.24, 0.36, 0.17],
  barranco: [0.36, 0.33, 0.22], azul: 0x1747a6, amarelo: 0xf2c200, dourado: 0xc9a227,
};

export class Imagem {
  constructor(canvas, qualidade = 1.5) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualidade));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COR.ceu);
    this.scene.fog = new THREE.Fog(COR.ceu, 90, 460);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 520);
    this.scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x4a4030, 1.25));
    const sol = new THREE.DirectionalLight(0xfff2dd, 1.6);
    sol.position.set(0.4, 1, 0.3);
    this.scene.add(sol);
    this.modoCamera = 0; // 0 perseguição, 1 capô, 2 cabine
    this.cam = { pos: new THREE.Vector3(), alvo: new THREE.Vector3(), rumo: new THREE.Vector3(1, 0, 0), iniciada: false };
    this._q = new THREE.Quaternion();
    this._qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this.estagioGrupo = null;
    this._poeira();
    this.redimensionar();
  }

  definirQualidade(q) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q));
    this.redimensionar();
  }

  redimensionar() {
    const w = this.renderer.domElement.clientWidth || innerWidth;
    const h = this.renderer.domElement.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Estágio ----------
  montarEstagio(est) {
    if (this.estagioGrupo) {
      this.scene.remove(this.estagioGrupo);
      this.estagioGrupo.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    const g = new THREE.Group();
    this.estagioGrupo = g;
    const passo = 2;
    const estacoes = [];
    for (let s = 0; s < est.n - 1; s += passo) estacoes.push(s);
    estacoes.push(est.n - 1);

    // Raio mínimo nas redondezas, para o terreno de dentro das curvas não se dobrar
    const raioMin = new Float64Array(est.n);
    for (let i = 0; i < est.n; i++) {
      let k = 0;
      for (let j = Math.max(0, i - 30); j <= Math.min(est.n - 1, i + 30); j += 3) {
        if (Math.sign(est.kap[j]) === Math.sign(est.kap[i]) || est.kap[i] === 0) k = Math.max(k, Math.abs(est.kap[j]));
      }
      raioMin[i] = k > 1e-6 ? 1 / k : 1e6;
    }
    this.raioMin = raioMin;

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const POR_PEDACO = 60;
    for (let c = 0; c < estacoes.length - 1; c += POR_PEDACO) {
      const lista = estacoes.slice(c, Math.min(estacoes.length, c + POR_PEDACO + 1));
      g.add(new THREE.Mesh(this._pedaco(est, lista), mat));
    }
    g.add(this._faixaCentral(est));
    g.add(this._marcos(est));
    g.add(this._arvores(est));
    g.add(this._portico(est, est.inicio, 0x1d4ed8, 'LARGADA'));
    g.add(this._portico(est, est.fim, 0xc81e1e, 'CHEGADA'));
    this.scene.add(g);
  }

  _perfil(est, i) {
    // deslocamentos laterais (d) e tipo de cada ponto da seção, da esquerda para a direita
    const hw = est.larg[i] / 2;
    const k = est.kap[i];
    const limDentro = Math.max(hw + 3, this.raioMin[i] * 0.85);
    const lado = (sinal, tal) => {
      const dentro = (sinal > 0 && k > 0) || (sinal < 0 && k < 0);
      const lim = dentro ? limDentro : 1e9;
      const pts = [
        [hw, 'borda'], [hw + 0.45, 'vala'], [hw + 0.9, 'vala'], [hw + 1.35, 'vala'], [hw + 1.8, 'grama'],
        [hw + 1.8 + tal * 0.5, 'grama'], [hw + 1.8 + tal, 'grama'], [hw + 1.8 + tal + 1.5, 'barranco'],
        [hw + 1.8 + tal + 3, 'barranco'], [hw + 1.8 + tal + 4.5, 'grama2'], [hw + 1.8 + tal + 14, 'grama2'],
        [hw + 1.8 + tal + 34, 'grama2'],
      ];
      return pts.map(([d, t]) => [sinal * Math.min(d, lim), t]);
    };
    const esq = lado(-1, est.talE[i]).reverse();
    const meio = [[-hw, 'pista'], [-hw / 2, 'pista'], [0, 'pista'], [hw / 2, 'pista'], [hw, 'pista']];
    const dir = lado(1, est.talD[i]);
    return [...esq, ...meio, ...dir];
  }

  _pedaco(est, lista) {
    const pos = [], cor = [], idx = [];
    let nPorLinha = 0;
    for (let a = 0; a < lista.length; a++) {
      const i = Math.min(lista[a], est.n - 2);
      const perfil = this._perfil(est, i);
      nPorLinha = perfil.length;
      const x0 = est.px[i], z0 = est.pz[i], tx = est.tx[i], tz = est.tz[i];
      const asf = est.sup[i] === 0;
      for (const [d, tipo] of perfil) {
        const y = est.alturaSD(i, 0, d, false);
        pos.push(x0 - tz * d, y, z0 + tx * d);
        let c;
        if (tipo === 'pista') c = asf ? COR.asfalto : COR.cascalho;
        else if (tipo === 'borda') c = COR.borda;
        else if (tipo === 'vala') c = asf ? COR.grama : COR.borda;
        else if (tipo === 'barranco') c = COR.barranco;
        else if (tipo === 'grama2') c = COR.grama2;
        else c = COR.grama;
        // variação leve de tom para dar textura
        const v = 0.92 + 0.08 * Math.sin(i * 0.37 + d * 1.7) * Math.cos(i * 0.11 - d * 0.6);
        // cores escritas em sRGB; o Three.js espera cores de vértice lineares
        cor.push((c[0] * v) ** 2.2, (c[1] * v) ** 2.2, (c[2] * v) ** 2.2);
      }
    }
    for (let a = 0; a < lista.length - 1; a++) {
      for (let j = 0; j < nPorLinha - 1; j++) {
        const p = a * nPorLinha + j, q = p + nPorLinha;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  _faixaCentral(est) {
    const pos = [], idx = [];
    let n = 0;
    for (let s = est.inicio - 30; s < est.sT - 10; s += 9) {
      const quads = [];
      for (let k = 0; k <= 3; k++) {
        const p = est.pontoCentral(s + k, 0);
        quads.push(p);
      }
      for (const p of quads) {
        const w = 0.07;
        pos.push(p.x + p.tz * w, p.y + 0.015, p.z - p.tx * w, p.x - p.tz * w, p.y + 0.015, p.z + p.tx * w);
      }
      for (let k = 0; k < 3; k++) { const b = n + k * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      n += 8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe8e4d8, side: THREE.DoubleSide }));
  }

  _marcos(est) {
    const geo = new THREE.BoxGeometry(0.12, 1.0, 0.12);
    geo.translate(0, 0.5, 0);
    const lista = [];
    for (let s = est.inicio; s < est.fim; s += 25) for (const lado of [-1, 1]) lista.push([s, lado]);
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), lista.length);
    const o = new THREE.Object3D();
    lista.forEach(([s, lado], k) => {
      const hw = est.larg[Math.floor(s)] / 2;
      const p = est.pontoCentral(s, lado * (hw + 2.3));
      o.position.set(p.x, est.altura(p.x, p.z, { i: p.i }), p.z);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    });
    return m;
  }

  _arvores(est) {
    const geo = new THREE.ConeGeometry(1.7, 7, 7);
    geo.translate(0, 4.2, 0);
    const tronco = new THREE.CylinderGeometry(0.18, 0.22, 1.2, 5);
    tronco.translate(0, 0.6, 0);
    const pos = [];
    let semente = 12345;
    const r = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
    for (let s = 0; s < est.n - 1; s += 5) {
      for (const lado of [-1, 1]) {
        if (r() < 0.25) continue;
        const i = Math.floor(s);
        const hw = est.larg[i] / 2;
        const tal = lado > 0 ? est.talD[i] : est.talE[i];
        const k = est.kap[i];
        const dentro = (lado > 0 && k > 0) || (lado < 0 && k < 0);
        let d = hw + 1.8 + tal + 5 + r() * 22;
        if (dentro && d > this.raioMin[i] * 0.8) continue;
        const p = est.pontoCentral(s + r() * 4, lado * d);
        pos.push([p.x, est.altura(p.x, p.z, { i: p.i }) - 0.2, p.z, 0.7 + r() * 0.7]);
      }
    }
    const grupo = new THREE.Group();
    const copa = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x24452a }), pos.length);
    const tr = new THREE.InstancedMesh(tronco, new THREE.MeshLambertMaterial({ color: 0x4a3524 }), pos.length);
    const o = new THREE.Object3D();
    pos.forEach(([x, y, z, e], k) => {
      o.position.set(x, y, z); o.scale.set(e, e * (0.9 + 0.2 * Math.sin(k)), e); o.updateMatrix();
      copa.setMatrixAt(k, o.matrix); tr.setMatrixAt(k, o.matrix);
    });
    grupo.add(copa, tr);
    return grupo;
  }

  _portico(est, s, cor, texto) {
    const g = new THREE.Group();
    const p = est.pontoCentral(s, 0);
    const hw = est.larg[Math.floor(s)] / 2 + 0.8;
    const matP = new THREE.MeshLambertMaterial({ color: 0x333333 });
    for (const lado of [-1, 1]) {
      const poste = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 0.3), matP);
      poste.position.set(-p.tz * hw * lado, 2.5, p.tx * hw * lado);
      g.add(poste);
    }
    // faixa com o texto desenhado num canvas
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 96;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#' + cor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(texto, 256, 50);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const faixa = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, hw * 2 + 0.3), [
      new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex }),
      matP, matP, matP, matP,
    ]);
    faixa.position.set(0, 4.6, 0);
    g.add(faixa);
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = -Math.atan2(p.tz, p.tx);
    return g;
  }

  // ---------- Carro ----------
  montarCarro(carro) {
    if (this.carroGrupo) this.scene.remove(this.carroGrupo);
    const P = carro.p;
    const g = new THREE.Group();
    const h = P.hcg;
    const azul = new THREE.MeshLambertMaterial({ color: COR.azul });
    const amarelo = new THREE.MeshLambertMaterial({ color: COR.amarelo });
    const vidro = new THREE.MeshLambertMaterial({ color: 0x1c2733 });
    const preto = new THREE.MeshLambertMaterial({ color: 0x151515 });
    const caixa = (w, hh, d, x, y, z, m) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m);
      b.position.set(x, y, z); g.add(b); return b;
    };
    const L = P.dims.comprimento, W = P.dims.largura;
    const xc = (P.lf - P.lr) / 2; // centro geométrico em relação ao CG
    const fora = []; // peças escondidas nas câmeras de capô e cabine
    fora.push(caixa(L, 0.46, W, xc, 0.47 - h, 0, azul));               // carroceria
    caixa(L * 0.34, 0.08, W * 0.96, xc + L * 0.31, 0.72 - h, 0, azul);  // capô
    fora.push(caixa(L * 0.2, 0.08, W * 0.96, xc - L * 0.4, 0.72 - h, 0, azul)); // tampa traseira
    fora.push(caixa(1.25, 0.5, W * 0.84, xc - 0.45, 0.99 - h, 0, vidro));      // cabine
    fora.push(caixa(1.3, 0.05, W * 0.86, xc - 0.47, 1.26 - h, 0, azul));       // teto
    const para = caixa(0.62, 0.05, W * 0.84, xc + 0.42, 0.99 - h, 0, vidro);   // para-brisa inclinado
    para.rotation.z = -0.95; fora.push(para);
    const vigia = caixa(0.5, 0.05, W * 0.84, xc - 1.24, 0.98 - h, 0, vidro);   // vidro traseiro
    vigia.rotation.z = 0.9; fora.push(vigia);
    fora.push(caixa(L * 0.62, 0.11, 0.02, xc - 0.1, 0.52 - h, W / 2 + 0.005, amarelo)); // faixas
    fora.push(caixa(L * 0.62, 0.11, 0.02, xc - 0.1, 0.52 - h, -W / 2 - 0.005, amarelo));
    fora.push(caixa(0.3, 0.05, W * 0.92, xc - L / 2 + 0.2, 0.93 - h, 0, azul));  // aerofólio
    fora.push(caixa(0.08, 0.2, 0.05, xc - L / 2 + 0.25, 0.83 - h, W * 0.35, preto));
    fora.push(caixa(0.08, 0.2, 0.05, xc - L / 2 + 0.25, 0.83 - h, -W * 0.35, preto));
    caixa(0.06, 0.2, W * 1.0, xc + L / 2, 0.32 - h, 0, preto);          // para-choque
    caixa(0.42, 0.07, 0.42, xc + 1.05, 0.79 - h, 0, preto);            // tomada de ar do capô
    this.pecasFora = fora;
    // faróis auxiliares
    for (const z of [-0.45, -0.15, 0.15, 0.45]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), new THREE.MeshBasicMaterial({ color: 0xfff8d0 }));
      f.rotation.z = Math.PI / 2; f.position.set(xc + L / 2 + 0.03, 0.55 - h, z); g.add(f);
    }
    this.rodasMesh = carro.rodas.map((r) => {
      const suporte = new THREE.Group();
      const roda = new THREE.Group();
      const pneu = new THREE.Mesh(new THREE.CylinderGeometry(P.R, P.R, 0.205, 18), preto);
      pneu.rotation.x = Math.PI / 2;
      const aro = new THREE.Mesh(new THREE.CylinderGeometry(P.R * 0.62, P.R * 0.62, 0.215, 12), new THREE.MeshLambertMaterial({ color: COR.dourado }));
      aro.rotation.x = Math.PI / 2;
      const raio = new THREE.Mesh(new THREE.BoxGeometry(P.R * 1.1, 0.06, 0.22), new THREE.MeshLambertMaterial({ color: 0x9a7a1a }));
      roda.add(pneu, aro, raio);
      suporte.add(roda);
      g.add(suporte);
      fora.push(suporte);
      return { suporte, roda };
    });
    this.carroGrupo = g;
    this.scene.add(g);
  }

  // ---------- Poeira ----------
  _poeira() {
    const N = 260;
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(N * 3);
    this.pVel = new Float32Array(N * 3);
    this.pVida = new Float32Array(N);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xb59f7f, size: 1.6, transparent: true, opacity: 0.45, depthWrite: false });
    this.poeira = new THREE.Points(geo, mat);
    this.poeira.frustumCulled = false;
    this.pProx = 0;
    this.scene.add(this.poeira);
  }

  _atualizarPoeira(carro, dt) {
    const N = this.pVida.length;
    const v = carro.velocidade;
    for (const r of [carro.rodas[2], carro.rodas[3], carro.rodas[0], carro.rodas[1]]) {
      if (!r.contato || (r.sup !== 'cascalho' && r.sup !== 'grama')) continue;
      const taxa = (v * 0.6 + Math.abs(r.e.sx) * 40 + Math.abs(r.e.sy) * 30) * dt;
      let n = Math.floor(taxa + Math.random());
      while (n-- > 0) {
        const k = this.pProx; this.pProx = (this.pProx + 1) % N;
        this.pPos[k * 3] = r.W.x + (Math.random() - 0.5) * 0.4;
        this.pPos[k * 3 + 1] = r.W.y - 0.2;
        this.pPos[k * 3 + 2] = r.W.z + (Math.random() - 0.5) * 0.4;
        this.pVel[k * 3] = carro.vel.x * 0.25 + (Math.random() - 0.5) * 2;
        this.pVel[k * 3 + 1] = 0.6 + Math.random() * 1.2;
        this.pVel[k * 3 + 2] = carro.vel.z * 0.25 + (Math.random() - 0.5) * 2;
        this.pVida[k] = 1.6;
      }
    }
    for (let k = 0; k < N; k++) {
      if (this.pVida[k] <= 0) { this.pPos[k * 3 + 1] = -1e4; continue; }
      this.pVida[k] -= dt;
      this.pPos[k * 3] += this.pVel[k * 3] * dt;
      this.pPos[k * 3 + 1] += this.pVel[k * 3 + 1] * dt;
      this.pPos[k * 3 + 2] += this.pVel[k * 3 + 2] * dt;
      this.pVel[k * 3] *= 0.97; this.pVel[k * 3 + 2] *= 0.97; this.pVel[k * 3 + 1] *= 0.985;
    }
    this.poeira.geometry.attributes.position.needsUpdate = true;
  }

  // ---------- Quadro ----------
  desenhar(carro, dt) {
    const g = this.carroGrupo;
    g.position.set(carro.pos.x, carro.pos.y, carro.pos.z);
    g.quaternion.set(carro.q.x, carro.q.y, carro.q.z, carro.q.w);
    carro.rodas.forEach((r, k) => {
      const m = this.rodasMesh[k];
      m.suporte.position.set(r.px, r.s.yDroop + r.x, r.pz);
      m.suporte.rotation.y = -r.steer;
      m.roda.rotation.z = -r.ang;
    });
    this._atualizarPoeira(carro, dt);

    const cam = this.camera;
    const dentro = this.modoCamera !== 0;
    if (this._dentro !== dentro) { this._dentro = dentro; for (const p of this.pecasFora) p.visible = !dentro; }
    if (this.modoCamera === 0) {
      // perseguição: segue o rumo do carro com atraso
      const ex = carro.ex;
      this._v.set(ex.x, 0, ex.z);
      if (this._v.lengthSq() < 1e-4) this._v.set(1, 0, 0);
      this._v.normalize();
      const c = this.cam;
      const f = 1 - Math.exp(-dt * 5);
      if (!c.iniciada) { c.rumo.copy(this._v); }
      c.rumo.lerp(this._v, f).normalize();
      const desejo = this._v2.set(carro.pos.x, carro.pos.y + 1.75, carro.pos.z).addScaledVector(c.rumo, -5.6);
      if (!c.iniciada) { c.pos.copy(desejo); c.iniciada = true; }
      c.pos.lerp(desejo, 1 - Math.exp(-dt * 10));
      cam.position.copy(c.pos);
      c.alvo.set(carro.pos.x, carro.pos.y + 0.55, carro.pos.z).addScaledVector(c.rumo, 2.5);
      cam.up.set(0, 1, 0);
      cam.lookAt(c.alvo);
      cam.fov = 62;
    } else {
      const local = this.modoCamera === 1 ? [0.85, 0.98 - carro.p.hcg, 0] : [-0.25, 1.1 - carro.p.hcg, -0.36];
      this._q.set(carro.q.x, carro.q.y, carro.q.z, carro.q.w);
      this._v.set(local[0], local[1], local[2]).applyQuaternion(this._q);
      cam.position.set(carro.pos.x + this._v.x, carro.pos.y + this._v.y, carro.pos.z + this._v.z);
      cam.quaternion.copy(this._q).multiply(this._qy);
      cam.fov = this.modoCamera === 1 ? 70 : 75;
      this.cam.iniciada = false;
    }
    cam.updateProjectionMatrix();
    this.renderer.render(this.scene, cam);
  }

  trocarCamera() { this.modoCamera = (this.modoCamera + 1) % 3; return this.modoCamera; }
}

export const NOMES_CAMERA = ['Perseguição', 'Capô', 'Cabine'];
export { clamp };
