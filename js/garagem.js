// Garagem do menu: o carro escolhido parado numa oficina, meio de lado, com piso de
// concreto polido que reflete o carro. É uma cena à parte da do estágio (os dois
// nunca são desenhados juntos) e usa o mesmo modelo do jogo. Medidas em metros: o
// carro fica na origem, com as rodas em y = 0, e a câmera olha para -z.
//
// Quadro: 1) o que o piso reflete, visto por uma câmera espelhada, numa textura
// pequena; 2) a cena com suavização de bordas; 3) a cópia para a tela.

import * as THREE from 'three';

const FUNDO = 0x090c12;
const Z_PAREDE = -4.6;
const FOV = 24;
const GIRO_INICIAL = 214 * Math.PI / 180;      // frente para a esquerda de quem olha, um pouco virada para a câmera
const OLHAR_Y = 0.60;                          // altura do ponto para onde a câmera olha
const ESTERCO = 0.30;                          // rodas da frente viradas para a câmera (rad)
const BRILHO = 1.7;                            // a sala é mais escura que o céu: reflete mais forte

// O que a lataria e os vidros refletem: sala escura com calhas de luz compridas
function reflexoGaragem(renderer) {
  const cena = new THREE.Scene();
  const caixa = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 16), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  const P = caixa.geometry.attributes.position, cores = [];
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i) / 12;
    const v = y < 0 ? 0.050 : 0.055 + 0.05 * y;
    cores.push(v * 0.92, v, v * 1.16);
  }
  caixa.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  cena.add(caixa);
  const calha = (x, y, z, larg, alt, luz) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(larg, alt), new THREE.MeshBasicMaterial({ color: new THREE.Color(...luz), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0);
    cena.add(m);
  };
  // a lateral que se vê reflete o lado direito da sala; capô e teto, o fundo; os vidros, o teto
  calha(9.5, 1.0, 3.8, 8, 3.4, [1.7, 1.75, 1.9]);    // parede da direita, clara
  calha(9.3, 3.5, 3.7, 8, 0.42, [22, 21.5, 20.5]);   // calhas dela: riscos ao longo das portas
  calha(9.3, 1.1, 3.7, 8, 0.16, [13, 13, 13]);
  calha(0, 2.2, -9.4, 15, 3.0, [1.5, 1.6, 1.85]);    // fundo iluminado
  calha(0, 3.3, -9.2, 13, 0.40, [20, 20, 20.5]);
  calha(-3.0, 7.6, 2.6, 9, 0.8, [15, 14.6, 14]);     // teto
  calha(2.0, 8.0, -2.4, 9, 0.6, [15, 15, 15]);
  calha(-8.5, 2.4, 4.6, 5, 2.6, [3.2, 3.1, 2.9]);    // difusor na frente do carro: grade e faróis
  const pm = new THREE.PMREMGenerator(renderer);
  const alvo = pm.fromScene(cena, 0.012);
  pm.dispose();
  cena.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return alvo.texture;
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function sorteio(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Concreto polido: manchas largas, poros e juntas. Vermelho a azul: cor; alfa não é usado.
function texPiso() {
  const n = 512, cv = canvas(n, n), g = cv.getContext('2d'), r = sorteio(91);
  g.fillStyle = '#5b5e63'; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 170; k++) {
    const x = r() * n, y = r() * n, R = 24 + r() * 90, claro = r() > 0.5;
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      if (x + dx + R < 0 || x + dx - R > n || y + dy + R < 0 || y + dy - R > n) continue;
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R);
      gr.addColorStop(0, claro ? 'rgba(150,152,156,0.10)' : 'rgba(24,26,30,0.13)'); gr.addColorStop(1, 'rgba(90,92,96,0)');
      g.fillStyle = gr; g.fillRect(x + dx - R, y + dy - R, 2 * R, 2 * R);
    }
  }
  for (let k = 0; k < 5200; k++) { g.fillStyle = r() > 0.6 ? 'rgba(190,192,196,0.16)' : 'rgba(10,12,16,0.20)'; g.fillRect(r() * n, r() * n, 1 + r() * 1.4, 1); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// Parede do fundo, 24 x 4,8 m: chapa ondulada com a luz da calha escorrendo de cima, rodapé
// pintado e o grupo do carro em letras de oficina, desbotadas.
const PAREDE = { larg: 24, alt: 4.8, w: 2048, h: 410 };
function pintarParede(cv, letreiro) {
  const { w, h, larg, alt } = PAREDE, g = cv.getContext('2d'), px = w / larg, r = sorteio(17);
  const Y = (m) => h - m * (h / alt);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#5d6a86'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#343f58'; g.fillRect(0, Y(1.05), w, h - Y(1.05));
  g.font = `800 ${Math.round(0.98 * h / alt)}px "Saira Condensed", "Arial Narrow", sans-serif`;
  g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  g.fillStyle = 'rgba(226,232,244,0.42)';
  if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText(letreiro, larg / 2 * px, Y(1.46));
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  // ondas da chapa, a cada 12 cm
  for (let x = 0; x < larg; x += 0.12) {
    g.fillStyle = 'rgba(8,12,22,0.30)'; g.fillRect(x * px, 0, 0.035 * px, h);
    g.fillStyle = 'rgba(200,212,235,0.07)'; g.fillRect((x + 0.05) * px, 0, 0.03 * px, h);
  }
  // emendas das chapas e parafusos
  for (let x = 0; x < larg; x += 2.4) {
    g.fillStyle = 'rgba(5,8,16,0.55)'; g.fillRect(x * px, 0, 1.5, h);
    for (let y = 0.35; y < alt; y += 0.7) { g.fillStyle = 'rgba(10,14,24,0.7)'; g.fillRect((x + 0.06) * px, Y(y), 2, 2); }
  }
  g.fillStyle = 'rgba(6,9,16,0.75)'; g.fillRect(0, Y(1.08), w, 2);
  g.fillStyle = 'rgba(180,192,215,0.20)'; g.fillRect(0, Y(1.10), w, 1);
  for (let k = 0; k < 90; k++) {                       // escorridos e arranhões
    const x = r() * w, y = Y(0.1 + r() * 1.5), c = 6 + r() * 46;
    g.fillStyle = r() > 0.4 ? 'rgba(10,12,18,0.16)' : 'rgba(170,180,200,0.07)'; g.fillRect(x, y, 1, c);
  }
  // a luz: forte no alto, junto da calha, e sumindo para o chão e para as pontas
  g.globalCompositeOperation = 'multiply';
  let gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#d9dce4'); gr.addColorStop(0.18, '#ffffff'); gr.addColorStop(0.55, '#c9ced8'); gr.addColorStop(0.80, '#7d8391'); gr.addColorStop(1, '#3a3e48');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, '#0d1017'); gr.addColorStop(0.24, '#5d6370'); gr.addColorStop(0.44, '#ffffff'); gr.addColorStop(0.60, '#ffffff'); gr.addColorStop(0.82, '#626875'); gr.addColorStop(1, '#0d1017');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}

const PISO_VERT = `
varying vec3 vP;
void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PISO_FRAG = `
uniform sampler2D reflexo, piso;
uniform vec2 tela, meia, centro;
uniform vec3 olho, fundo;
uniform float giro;
uniform vec2 rodas[ 4 ];
varying vec3 vP;
void main() {
  vec2 p = vP.xz;
  vec3 base = texture2D( piso, p * 0.21 ).rgb;
  float mancha = texture2D( piso, p * 0.047 + 0.3 ).g;
  // juntas de dilatação a cada 3 m
  vec2 j = abs( fract( p / 3.0 + vec2( 0.5, 0.18 ) ) - 0.5 ) * 3.0;
  base *= 1.0 - 0.45 * ( 1.0 - smoothstep( 0.006, 0.020, min( j.x, j.y ) ) );
  // plataforma giratória: aro fino no concreto
  float raio = length( p );
  base *= 1.0 - 0.55 * ( 1.0 - smoothstep( 0.010, 0.026, abs( raio - 2.75 ) ) );
  // luz das calhas: clareia em volta do carro e some para os lados
  float luz = 0.05 + 0.95 * exp( - dot( p * vec2( 0.17, 0.25 ), p * vec2( 0.17, 0.25 ) ) );
  // sombra do carro (caixa arredondada) e das quatro rodas
  float c = cos( giro ), s = sin( giro );
  vec2 q = vec2( c * p.x - s * p.y, s * p.x + c * p.y );
  vec2 d = abs( q - centro ) - meia + 0.35;
  float dist = length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ) - 0.35;
  float sombra = 1.0 - 0.90 * ( 1.0 - smoothstep( -0.50, 0.42, dist ) );
  for ( int k = 0; k < 4; k ++ ) { vec2 r = ( q - rodas[ k ] ) * vec2( 3.4, 5.2 ); sombra *= 1.0 - 0.75 * exp( - dot( r, r ) ); }
  // reflexo: a câmera espelhada vê a mesma cena de cabeça para baixo; o polimento
  // gasto espalha a imagem mais na vertical
  vec2 uv = gl_FragCoord.xy / tela; uv.y = 1.0 - uv.y;
  vec3 refl = vec3( 0.0 ); float soma = 0.0;
  float esp = 0.007 + 0.010 * mancha;
  for ( int a = -4; a <= 4; a ++ ) for ( int b = -1; b <= 1; b ++ ) {
    float w = exp( - float( a * a ) * 0.13 - float( b * b ) * 0.6 );
    vec3 r = texture2D( reflexo, uv + vec2( float( b ) * esp * 0.28, float( a ) * esp ) ).rgb;
    if ( ! ( r.r + r.g + r.b >= 0.0 ) ) continue;       // ponto sem cor válida (normal nula numa quina da malha)
    refl += w * min( r, vec3( 1.6 ) );
    soma += w;
  }
  refl /= max( soma, 0.001 );
  vec3 v = normalize( olho - vP );
  float fr = 0.07 + 0.60 * pow( 1.0 - v.y, 5.0 );
  vec3 cor = base * luz * sombra * 0.95 + refl * fr * ( 1.05 + 0.9 * mancha );
  cor = mix( cor, fundo, smoothstep( 6.0, 12.0, abs( p.x ) ) * 0.85 );
  gl_FragColor = vec4( cor, 1.0 );
}`;

// cópia para a tela: luz geral (apaga e acende na troca de carro), cantos mais escuros,
// realces sem estourar e um grão mínimo contra faixas no escuro
const TELA_FRAG = `
uniform sampler2D imagem; uniform float luz; uniform vec2 tela;
varying vec2 vUv;
// Numa quina da malha a normal pode dar zero e o ponto sai sem cor válida (não é número).
// Aqui ele viraria um pontinho preto: usa a média dos vizinhos.
bool vale( vec3 c ) { return c.r + c.g + c.b >= 0.0; }
void main() {
  vec3 c = texture2D( imagem, vUv ).rgb;
  if ( ! vale( c ) ) {
    c = vec3( 0.0 ); float n = 0.0;
    for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) {
      vec3 v = texture2D( imagem, vUv + vec2( float( i ), float( j ) ) * 1.5 / tela ).rgb;
      if ( vale( v ) ) { c += v; n += 1.0; }
    }
    c /= max( n, 1.0 );
  }
  c *= luz;
  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.55 * smoothstep( 0.30, 0.95, length( q * vec2( 1.15, 1.0 ) ) );
  vec3 alto = max( c - 0.72, 0.0 );
  c = min( c, 0.72 ) + 0.28 * ( 1.0 - exp( - alto / 0.28 ) );
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
  float gr = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
  gl_FragColor.rgb += gr / 170.0;
}`;

export class Garagem {
  constructor(renderer) {
    this.renderer = renderer;
    const cena = this.cena = new THREE.Scene();
    cena.background = new THREE.Color(FUNDO);
    // mesma conta de luzes e névoa da cena do estágio: os materiais do carro não precisam
    // de outro programa na placa de vídeo quando ele passa de uma cena para a outra
    cena.fog = new THREE.Fog(FUNDO, 60, 90);
    cena.add(new THREE.HemisphereLight(0xc8d4e8, 0x24272d, 1.05));
    const luz = new THREE.DirectionalLight(0xfff6ea, 2.0);
    luz.position.set(-3.2, 6.5, 5.2);
    cena.add(luz);
    this.env = reflexoGaragem(renderer);
    this.base = new THREE.Group();
    cena.add(this.base);

    this.cvParede = canvas(PAREDE.w, PAREDE.h);
    this.texParede = new THREE.CanvasTexture(this.cvParede);
    this.texParede.colorSpace = THREE.SRGBColorSpace; this.texParede.anisotropy = 8;
    const parede = new THREE.Mesh(new THREE.PlaneGeometry(PAREDE.larg, PAREDE.alt), new THREE.MeshBasicMaterial({ map: this.texParede }));
    parede.position.set(0, PAREDE.alt / 2, Z_PAREDE);
    cena.add(parede);
    // calhas acesas no alto da parede, com o halo delas
    const halo = canvas(256, 64), gh = halo.getContext('2d');
    for (let y = 0; y < 64; y++) { gh.fillStyle = `rgba(214,226,255,${(0.55 * Math.exp(-(((y - 32) / 11) ** 2))).toFixed(3)})`; gh.fillRect(0, y, 256, 1); }
    gh.globalCompositeOperation = 'destination-in';
    const mh = gh.createLinearGradient(0, 0, 256, 0);
    mh.addColorStop(0, 'rgba(0,0,0,0)'); mh.addColorStop(0.12, '#000'); mh.addColorStop(0.88, '#000'); mh.addColorStop(1, 'rgba(0,0,0,0)');
    gh.fillStyle = mh; gh.fillRect(0, 0, 256, 64);
    const texHalo = new THREE.CanvasTexture(halo); texHalo.colorSpace = THREE.SRGBColorSpace;
    const matTubo = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 2.9) });
    const matHalo = new THREE.MeshBasicMaterial({ map: texHalo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const x of [-4.1, 0.35, 4.8]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.045, 0.06), matTubo);
      t.position.set(x, 3.95, Z_PAREDE + 0.16); cena.add(t);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.5), matHalo);
      m.position.set(x, 3.95, Z_PAREDE + 0.20); m.renderOrder = 5; cena.add(m);
    }

    this.uPiso = {
      reflexo: { value: null }, piso: { value: texPiso() }, tela: { value: new THREE.Vector2(1, 1) },
      meia: { value: new THREE.Vector2(2.1, 0.85) }, centro: { value: new THREE.Vector2() }, giro: { value: 0 },
      olho: { value: new THREE.Vector3() }, fundo: { value: new THREE.Color(FUNDO) },
      rodas: { value: [0, 1, 2, 3].map(() => new THREE.Vector2()) },
    };
    this.piso = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), new THREE.ShaderMaterial({ uniforms: this.uPiso, vertexShader: PISO_VERT, fragmentShader: PISO_FRAG }));
    this.piso.rotation.x = -Math.PI / 2;
    this.piso.position.set(0, 0, Z_PAREDE + 10);
    cena.add(this.piso);

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
    this.camera.layers.enable(1);            // a camada do interior do carro (ver Imagem.montarCarro)
    this.camReflexo = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
    this.rtReflexo = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
    this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 });
    this.uPiso.reflexo.value = this.rtReflexo.texture;
    this.uTela = { imagem: { value: this.rt.texture }, luz: { value: 0 }, tela: { value: new THREE.Vector2(1, 1) } };
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const copia = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: this.uTela, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: TELA_FRAG }));
    copia.frustumCulled = false;
    this.cenaTela = new THREE.Scene(); this.cenaTela.add(copia);
    this.camTela = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.reduzir = matchMedia('(prefers-reduced-motion: reduce)');
    this.giro = GIRO_INICIAL; this.giroV = 0; this.altura = 0.115; this.alturaV = 0;   // altura: inclinação da câmera (rad)
    this.mexido = false; this.preso = false; this.tempo = 0;
    this.luz = 0; this.luzAlvo = 1;
    this.quadro = { d: 0, x: 0, y: 0 }; this.alvo = { d: 9, x: 0, y: 0 };
    this.area = null; this.larg = 0; this.alt = 0;
    this.letreiro = '';
    this.materiais = [];
  }

  // Põe o carro parado e nivelado no meio: rodas na altura estática da suspensão
  por(grupo, rodasMesh, p, letreiro) {
    this.base.add(grupo);
    grupo.position.set(0, p.hcg, 0);
    grupo.quaternion.identity();
    const c = p.dims, xc = (p.lf - p.lr) / 2;
    grupo.position.x = -xc;                       // gira pelo meio do entre-eixos, não pelo CG
    rodasMesh.forEach((m, k) => {
      const s = p.suspensoes[k < 2 ? 0 : 1], x = k < 2 ? p.lf : -p.lr, z = (k % 2 ? 1 : -1) * p.bitolas[k < 2 ? 0 : 1] / 2;
      m.suporte.position.set(x, s.yDroop + s.xs, z);
      m.suporte.rotation.y = k < 2 ? ESTERCO : 0;
      m.roda.rotation.z = 0.4 * k;
      this.uPiso.rodas.value[k].set(x - xc, z);
    });
    this.uPiso.meia.value.set(c.comprimento / 2 - 0.12, c.largura / 2 - 0.06);
    // troca o céu do estágio pelas calhas em tudo o que reflete
    this.materiais.length = 0;
    const vistos = new Set();
    grupo.traverse((o) => {
      for (const m of [o.material].flat()) if (m?.envMap && m.envMap !== this.env && !vistos.has(m)) { vistos.add(m); this.materiais.push([m, m.envMap, m.envMapIntensity]); m.envMap = this.env; m.envMapIntensity *= BRILHO; }
    });
    if (letreiro !== this.letreiro) { this.letreiro = letreiro; this.pintar(); }
  }

  tirar() {
    for (const [m, env, i] of this.materiais) { m.envMap = env; m.envMapIntensity = i; }
    this.materiais.length = 0;
    this.rt.dispose(); this.rtReflexo.dispose();   // no estágio essa memória faz falta; aqui ela é refeita
  }

  pintar() { pintarParede(this.cvParede, this.letreiro); this.texParede.needsUpdate = true; }

  // Onde o carro cabe na tela, em pixels da página: { x, y, w, h }
  enquadrar(area, larg, alt) {
    this.area = area; this.larg = larg; this.alt = alt;
    const F = alt / 2 / Math.tan(FOV * Math.PI / 360);
    const d = Math.min(19, Math.max(6.2, F * 4.75 / area.w, F * 2.0 / area.h));
    this.alvo = { d, x: larg / 2 - (area.x + area.w / 2), y: alt / 2 - (area.y + area.h / 2) };
    if (!this.quadro.d) this.quadro = { ...this.alvo };
  }

  // Dedo ou mouse arrastando, em pixels
  pegar() { this.preso = true; this.mexido = true; this.giroV = 0; this.alturaV = 0; }
  arrastar(dx, dy, dt) {
    const k = 0.0085;
    this.giro += dx * k; this.altura = Math.min(0.55, Math.max(0.03, this.altura + dy * k * 0.5));
    if (dt > 0) this.giroV = 0.6 * this.giroV + 0.4 * (dx * k / dt);
  }
  soltar() { this.preso = false; this.giroV = Math.min(6, Math.max(-6, this.giroV)); }

  // Falta algo mudar na imagem? (parada e coberta por um painel, não precisa redesenhar)
  get quieta() {
    const q = this.quadro, a = this.alvo;
    return Math.abs(this.luz - this.luzAlvo) < 0.004 && Math.abs(q.d - a.d) + Math.abs(q.x - a.x) * 0.01 + Math.abs(q.y - a.y) * 0.01 < 0.01 && Math.abs(this.giroV) < 0.002 && !this.preso;
  }

  desenhar(dt) {
    const R = this.renderer, parado = this.reduzir.matches;
    dt = Math.min(dt, 0.05);
    this.tempo += dt;
    const f = parado ? 1 : 1 - Math.exp(-dt * 6);
    const q = this.quadro;
    for (const k of ['d', 'x', 'y']) q[k] += (this.alvo[k] - q[k]) * f;
    this.luz += (this.luzAlvo - this.luz) * (parado ? 1 : 1 - Math.exp(-dt * (this.luzAlvo < this.luz ? 16 : 5)));
    if (!this.preso) {
      this.giro += this.giroV * dt;
      this.giroV *= Math.exp(-dt * 2.6);
    }
    // sem ninguém mexer, um balanço lento mostra o volume do carro
    const balanco = this.mexido || parado ? 0 : 0.085 * Math.sin(this.tempo * 0.35);
    this.base.rotation.y = this.giro + balanco;

    const tam = R.getDrawingBufferSize(this._t || (this._t = new THREE.Vector2()));
    if (this.rt.width !== tam.x || this.rt.height !== tam.y) {
      this.rt.setSize(tam.x, tam.y);
      const k = Math.min(0.4, 260 / tam.y);           // pequeno de propósito: o piso é fosco e borra a imagem
      this.rtReflexo.setSize(Math.max(8, Math.round(tam.x * k)), Math.max(8, Math.round(tam.y * k)));
    }
    const W = this.larg || R.domElement.clientWidth, H = this.alt || R.domElement.clientHeight;
    const cam = this.camera, cr = this.camReflexo, sy = Math.sin(this.altura), cy = Math.cos(this.altura);
    cam.position.set(0, OLHAR_Y + q.d * sy, q.d * cy);
    cam.lookAt(0, OLHAR_Y, 0);
    cam.aspect = W / H; cam.setViewOffset(W, H, q.x, q.y, W, H);
    cr.position.set(0, -cam.position.y, cam.position.z);
    cr.lookAt(0, -OLHAR_Y, 0);
    cr.aspect = W / H; cr.setViewOffset(W, H, q.x, -q.y, W, H);

    this.uPiso.giro.value = this.base.rotation.y;
    this.uPiso.olho.value.copy(cam.position);
    this.uPiso.tela.value.copy(tam); this.uTela.tela.value.copy(tam);
    this.piso.visible = false;
    R.setRenderTarget(this.rtReflexo); R.render(this.cena, cr);
    this.piso.visible = true;
    R.setRenderTarget(this.rt); R.render(this.cena, cam);
    R.setRenderTarget(null);
    this.uTela.luz.value = this.luz;
    R.render(this.cenaTela, this.camTela);
  }
}
