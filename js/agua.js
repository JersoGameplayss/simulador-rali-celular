// Água parada: os lagos do mapa (est.lagos) e as poças da estrada, com o céu refletido conforme o ângulo do
// olhar, e o respingo de quando a roda passa por uma poça. Só enfeite: nada disso entra na física.
import * as THREE from 'three';
import { ruido2 } from './estagio.js';
import { smoothstep } from './fisica/vetor.js';

function sorteio(semente) {
  let s = (Math.abs(Math.floor(semente)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// `ondas`: inclinação das marolas (perto de zero numa poça); `morro`: até que altura (seno do ângulo) o que se
// reflete é a encosta em volta, e não o céu. A cor do fundo e a transparência vêm nos vértices.
function materialAgua(im, V, { ondas, morro, corMorro, transparente = false }) {
  const c = (h) => new THREE.Color(h);
  return new THREE.ShaderMaterial({
    fog: true, transparent: transparente, defines: transparente ? { POCA: 1 } : {}, depthWrite: !transparente, vertexColors: true,        // (só de cima: por baixo, o lago do alto do morro aparecia riscado na encosta)
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: transparente ? -4 : -8,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      ondas: { value: ondas }, morro: { value: morro }, corMorro: { value: c(corMorro) }, horizonte: { value: c(V.horizonte) },
      alto: { value: c(V.zenite).lerp(c(0xffffff), 0.3) }, tempo: { value: 0 }, mapaRuido: { value: null },
    }]),
    vertexShader: `
      attribute float alfa; varying vec3 vMundo; varying vec3 vFundo; varying float vAlfa;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vMundo = position; vFundo = color; vAlfa = alfa;
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D mapaRuido; uniform float tempo, ondas, morro; uniform vec3 corMorro, horizonte, alto;
      varying vec3 vMundo; varying vec3 vFundo; varying float vAlfa;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec3 olhar = vMundo - cameraPosition; float dist = length( olhar ); olhar /= dist;
        vec2 a = texture2D( mapaRuido, vMundo.xz * 0.0043 + tempo * vec2( 0.0018, 0.0011 ) ).rg - 0.5;      // rajadas
        // três marolas em ângulos e tamanhos que não casam: alinhadas, a repetição da textura vira quadriculado
        vec2 b = texture2D( mapaRuido, mat2( 0.82, 0.57, -0.57, 0.82 ) * vMundo.xz * 0.117 + tempo * vec2( -0.031, 0.024 ) ).gr - 0.5;
        vec2 c = texture2D( mapaRuido, mat2( 0.34, -0.94, 0.94, 0.34 ) * vMundo.xz * 0.47 + tempo * vec2( 0.07, 0.05 ) ).rb - 0.5;
        vec2 e = texture2D( mapaRuido, mat2( -0.62, 0.78, -0.78, -0.62 ) * vMundo.xz * 0.043 + tempo * vec2( 0.012, -0.015 ) ).bg - 0.5;
        vec2 inc = ( b * 0.75 + c * 0.7 + e * 0.6 ) * ondas * ( 1.0 + 1.2 * a.x ) / ( 1.0 + dist * 0.012 );
        vec3 n = normalize( vec3( inc.x, 1.0, inc.y ) ), r = reflect( olhar, n );
        // de longe não se vê cada marola: as que olham para nós refletem o céu mais alto, e não a beira do horizonte
        float ry = sqrt( r.y * r.y + 0.35 * ondas * ondas ), reflete = 0.03 + ( 0.97 - ondas ) * pow( 1.0 - clamp( dot( -olhar, n ), 0.0, 1.0 ), 4.0 );
        vec3 ceu = mix( horizonte, alto, sqrt( ry ) );
        ceu = mix( corMorro, ceu, smoothstep( morro * 0.4, morro * 1.5, ry + b.y * ondas * 0.3 ) );
        gl_FragColor = vec4( mix( vFundo * ( 1.0 + 1.1 * a.y ), ceu, reflete ), 1.0 );
        #ifdef POCA
          // a beira é roída pelas pedrinhas, e em volta da água o chão fica escuro de molhado
          float roi = vAlfa + ( texture2D( mapaRuido, vMundo.xz * 0.9 ).g - 0.5 ) * 0.55 + ( texture2D( mapaRuido, vMundo.zx * 3.1 ).r - 0.5 ) * 0.4, agua = smoothstep( 0.46, 0.56, roi );
          gl_FragColor = vec4( mix( vFundo * 0.4, gl_FragColor.rgb, agua ), max( agua * 0.97, 0.62 * smoothstep( 0.12, 0.46, roi ) ) );
        #endif
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function malha(pos, cor, alfa, idx, mat) {
  const g = new THREE.BufferGeometry();
  for (const [n, a, t] of [['position', pos, 3], ['color', cor, 3], ['alfa', alfa, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, t));
  for (let k = 0; k < idx.length; k += 3) {        // todos os triângulos virados para cima
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3];
    if ((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) < 0) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  }
  g.setIndex(idx); g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}

/** Os lagos do mapa, um plano para cada, na altura medida da água (o fundo do terreno já fica abaixo dela). */
export function lagos(im, est, V, { cor, corMorro }) {
  if (!est.lagos?.length) return [];
  const mat = materialAgua(im, V, { ondas: 0.36, morro: 0.13, corMorro });
  mat.uniforms.mapaRuido.value = im.tex.macro;
  im.animado.push((dt) => { mat.uniforms.tempo.value += dt; });
  return est.lagos.map(({ p, nivel }) => {
    const P = []; for (let k = 0; k < p.length; k += 2) P.push(new THREE.Vector2(p[k], p[k + 1]));
    const m = malha(P.flatMap((q) => [q.x, nivel, q.y]), P.flatMap(() => cor), P.map(() => 1), THREE.ShapeUtils.triangulateShape(P, []).flat(), mat);
    m.renderOrder = 2; m.layers.set(1); m.name = 'lago';        // depois da terra, como o mar
    return m;
  });
}

/**
 * Poças nas trilhas das rodas, onde a estrada é quase plana: manchas compridas de água barrenta. Devolve as
 * malhas; os lugares ficam em `im.pocas` (células de 4 m), para o respingo.
 */
export function pocas(im, est, V, { cor, corMorro, quantas = 1 }) {
  const r = sorteio(est.semente * 7 + 91), celulas = new Map(), onde = new Map();
  const mat = materialAgua(im, V, { ondas: 0.012, morro: 0.05, corMorro, transparente: true });
  mat.uniforms.mapaRuido.value = im.tex.macro;
  for (let s = est.inicio + 40; s < est.fim - 10; s += 5) {
    const i = Math.floor(s), rampa = Math.abs(est.py[Math.min(est.n - 1, i + 8)] - est.py[Math.max(0, i - 8)]) / 16;
    const zona = smoothstep(0.05, 0.4, ruido2(s / 170, 5, 91)) * (1 - smoothstep(0.012, 0.03, rampa)) * (est.sup[i] === 0 ? 0 : 1);
    if (r() > zona * 0.5 * quantas) continue;
    const grande = r() < 0.16, comp = grande ? 1.6 + r() * 2 : 0.8 + r() * 1.9, meia = grande ? 0.6 + r() * 0.7 : 0.2 + r() * 0.28;
    const d = (r() < 0.5 ? -1 : 1) * est.larg[i] * (0.21 + (r() - 0.5) * 0.06), N = 16, fase = r() * 6, pos = [], cr = [], al = [], idx = [];
    const poe = (ds, dd, a) => {
      const y = im._alturaEm(est, s + ds, d + dd); if (y === null) return false;
      const q = est.pontoCentral(s + ds, d + dd); pos.push(q.x, y + 0.012, q.z); cr.push(...cor); al.push(a); return true;
    };
    let ok = poe(0, 0, 1);
    for (const [f, a] of [[0.72, 0.85], [1.35, 0]]) for (let k = 0; k < N && ok; k++) {
      const t = k / N * 2 * Math.PI, raio = f * (1 + 0.2 * Math.sin(2 * t + fase) + 0.13 * Math.sin(5 * t + 2 * fase));
      ok = poe(Math.cos(t) * comp * raio, Math.sin(t) * meia * raio, a);
    }
    if (!ok) continue;
    for (let k = 0; k < N; k++) { const q = (k + 1) % N; idx.push(0, 1 + q, 1 + k, 1 + k, 1 + q, 1 + N + k, 1 + q, 1 + N + q, 1 + N + k); }
    const chave = Math.floor(pos[0] / 300) * 65536 + Math.floor(pos[2] / 300);
    if (!celulas.has(chave)) celulas.set(chave, { pos: [], cor: [], alfa: [], idx: [] });
    const C = celulas.get(chave), b = C.pos.length / 3;
    C.pos.push(...pos); C.cor.push(...cr); C.alfa.push(...al); C.idx.push(...idx.map((q) => q + b));
    for (let ds = -comp; ds <= comp; ds += 0.8) {
      const q = est.pontoCentral(s + ds, d), k = Math.floor(q.x / 4) * 65536 + Math.floor(q.z / 4);
      if (!onde.has(k)) onde.set(k, []);
      onde.get(k).push([q.x, q.z, meia + 0.15]);
    }
  }
  im.pocas = onde;
  im.animado.push(respingo(im));
  return [...celulas.values()].map((C) => {
    const m = malha(C.pos, C.cor, C.alfa, C.idx, mat); m.userData.alcance = 260; m.layers.set(1); m.renderOrder = 3;
    return m;
  });
}

// Água barrenta que a roda joga para cima e para os lados ao cruzar uma poça
function respingo(im) {
  const N = 150, pos = new Float32Array(N * 3).fill(-1e4), vel = new Float32Array(N * 3), vida = new Float32Array(N);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: im.tex.poeira, color: 0x9c8468, size: 0.75, transparent: true, opacity: 0.6, depthWrite: false }));
  p.frustumCulled = false; im.estagioGrupo.add(p);
  let prox = 0, vivas = 0;
  return (dt, carro) => {
    const v = carro ? carro.velocidade : 0;
    if (v > 3) for (const r of carro.rodas) {
      if (!r.contato) continue;
      const L = im.pocas.get(Math.floor(r.W.x / 4) * 65536 + Math.floor(r.W.z / 4));
      if (!L || !L.some(([x, z, raio]) => (x - r.W.x) ** 2 + (z - r.W.z) ** 2 < raio * raio)) continue;
      const forca = Math.min(1, v / 25), ux = carro.vel.x / v, uz = carro.vel.z / v;
      for (let n = Math.floor(v * dt * 9 + Math.random()); n > 0; n--) {
        const k = prox * 3, lado = Math.random() < 0.5 ? -1 : 1, l = (1.2 + Math.random() * 3.4) * forca * lado; prox = (prox + 1) % N;
        pos[k] = r.W.x; pos[k + 1] = r.W.y - 0.22; pos[k + 2] = r.W.z;
        vel[k] = carro.vel.x * 0.45 - uz * l; vel[k + 1] = (1.4 + Math.random() * 3.6) * (0.4 + forca); vel[k + 2] = carro.vel.z * 0.45 + ux * l;
        vida[k / 3] = 0.55 + Math.random() * 0.35; vivas = 1;
      }
    }
    if (!vivas) return;
    vivas = 0;
    for (let q = 0, k = 0; q < N; q++, k += 3) {
      if (vida[q] <= 0) { pos[k + 1] = -1e4; continue; }
      vida[q] -= dt; vivas = 1; vel[k + 1] -= 9.8 * dt;
      for (let c = 0; c < 3; c++) pos[k + c] += vel[k + c] * dt;
    }
    g.attributes.position.needsUpdate = true;
  };
}
