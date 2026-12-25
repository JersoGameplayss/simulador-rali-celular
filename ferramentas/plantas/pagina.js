// Assa plantas de muitos polígonos em figuras com luz de céu e de sol já dentro (várias luzes com sombra, somadas).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const R = window.R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.setClearColor(0, 0);
window.THREE = THREE; const L = new GLTFLoader(); const guarda = new Map();
// folha: a luz que chega por trás atravessa, mais verde-amarela
const CHAO = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/,
  'float nl = dot( geometryNormal, directLight.direction ); vec3 irradiance = ( vec3( max( nl, 0.0 ) ) + passa * max( - nl, 0.0 ) ) * directLight.color;');
if (CHAO === THREE.ShaderChunk.lights_lambert_pars_fragment) throw new Error('chunk mudou');
export function folha(map, { corte = 0.5, passa = [0.42, 0.55, 0.12], cor = [1, 1, 1], normal = null, dupla = true } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: corte, side: dupla ? THREE.DoubleSide : THREE.FrontSide, normalMap: normal, color: new THREE.Color(...cor) });
  m.onBeforeCompile = (s) => { s.uniforms.passa = { value: new THREE.Vector3(...passa) }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 passa;').replace('#include <lights_lambert_pars_fragment>', CHAO); };
  m.shadowSide = THREE.DoubleSide; return m;
}
window.folha = folha;
window.modelo = async (nome, res = '1k') => {
  if (guarda.has(nome)) return guarda.get(nome).clone();
  const g = (await L.loadAsync(`/ph/m/${nome}/${nome}_${res}.gltf`)).scene; g.updateMatrixWorld(true);
  const mats = new Set(); g.traverse((o) => o.isMesh && mats.add(o.material.name)); let R = null; try { R = await new THREE.TextureLoader().loadAsync(`/ph/m/${nome}/folha.png`); R.flipY = false; R.colorSpace = THREE.SRGBColorSpace; R.wrapS = R.wrapT = THREE.RepeatWrapping; R.anisotropy = 8; } catch {}
  g.traverse((o) => { if (!o.isMesh) return; const deFolha = R && (mats.size === 1 || /leaves/.test(o.material.name)); if (deFolha) { o.castShadow = o.receiveShadow = true; o.material = folha(R, { corte: 0.42, normal: o.material.normalMap }); return; } o.castShadow = o.receiveShadow = true; const a = o.material, f = !!(a.alphaTest || a.transparent || /leaf|leaves|plant|fern|flower|grass|shrub/i.test(a.name)); if (a.map) { a.map.anisotropy = 8; } o.material = folha(a.map, { corte: a.alphaTest || (a.transparent ? 0.4 : 0.0), normal: a.normalMap, passa: f ? [0.42, 0.55, 0.12] : [0, 0, 0] }); });
  guarda.set(nome, g); return g.clone();
};
const rad = Math.PI / 180;
// luzes: uma lista de [azimute, altura, peso, [r, g, b]]; o céu é mais forte no alto
window.ceuESol = (n = 20, sol = [35, 55, 1.15]) => {
  const V = []; let soma = 0;
  for (let k = 0; k < n; k++) { const h = Math.asin((k + 0.5) / n), a = k * 2.399963, w = Math.sin(h) * (1 + 2 * Math.sin(h)) / 3 ; V.push([a / rad, h / rad, w, [0.92, 1.0, 1.1]]); soma += w * Math.sin(h); }
  for (const v of V) v[2] *= 0.8 / soma; if (sol) V.push([...sol, [1.06, 1.0, 0.86]]); return V;
};
// desenha a cena vista por `cam`, somando as luzes; devolve o PNG com alfa (cor em sRGB)
window.assa = async (cena, cam, w, h, luzes, { raio = 6, centro = [0, 1, 0], mapa = 2048, ganho = 1, minimo = 0.03, viés = 0.02 } = {}) => {
  R.setPixelRatio(1); R.setSize(w, h, false); const alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, samples: 4, colorSpace: THREE.NoColorSpace });
  const soma = new Float32Array(w * h * 4), px = new Float32Array(w * h * 4), S = new THREE.DirectionalLight(0xffffff, Math.PI); S.castShadow = true; S.shadow.mapSize.set(mapa, mapa); S.shadow.bias = -0.0006; S.shadow.normalBias = viés; S.shadow.radius = 1.5;
  Object.assign(S.shadow.camera, { left: -raio, right: raio, top: raio, bottom: -raio, near: 0.1, far: raio * 4 }); S.shadow.camera.updateProjectionMatrix(); S.target.position.set(...centro); cena.add(S, S.target);
  for (const [a, e, p, c] of luzes) {
    const d = new THREE.Vector3(Math.sin(a * rad) * Math.cos(e * rad), Math.sin(e * rad), Math.cos(a * rad) * Math.cos(e * rad)); S.position.copy(S.target.position).addScaledVector(d, raio * 2); S.color.setRGB(...c);
    R.setRenderTarget(alvo); R.clear(); R.render(cena, cam); R.readRenderTargetPixels(alvo, 0, 0, w, h, px); for (let k = 0; k < px.length; k += 4) { soma[k] += p * px[k]; soma[k + 1] += p * px[k + 1]; soma[k + 2] += p * px[k + 2]; soma[k + 3] = px[k + 3]; }
    await new Promise((r) => setTimeout(r));
  }
  R.setRenderTarget(null); alvo.dispose(); cena.remove(S, S.target); S.shadow.map?.dispose();
  const C = document.createElement('canvas'); C.width = w; C.height = h; const g = C.getContext('2d'), I = g.createImageData(w, h), sr = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = 4 * ((h - 1 - y) * w + x), q = 4 * (y * w + x), a = Math.min(1, soma[o + 3]); for (let c = 0; c < 3; c++) I.data[q + c] = 255 * sr(Math.min(1, Math.max(0, ganho * soma[o + c] / Math.max(a, 1e-3)))); I.data[q + 3] = 255 * a; }
  g.putImageData(I, 0, 0); return C.toDataURL('image/png');
};
window.pronto = true;
