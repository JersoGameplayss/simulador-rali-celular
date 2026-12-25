// Peças de planta: separa folhas soltas dos modelos escaneados (Poly Haven, CC0) e monta com elas as plantas da Serra do Mar.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const V3 = THREE.Vector3;
window.sorteio = (s) => { s = (Math.abs(Math.floor(s)) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
// geometria de um mesh já no lugar do modelo, só com posição, normal e uv
const limpa = (o) => { const g = o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(o.matrixWorld); return g; };
window.partes = async (nome, re) => { const g = await modelo(nome), out = []; g.updateMatrixWorld(true); g.traverse((o) => { if (o.isMesh && (!re || re.test(o.name) || re.test(o.parent?.name || ''))) out.push(o); }); return out; };
// planta escolhida pelo nome da peça, com o pé na origem
window.planta = async (nome, re, { escala = 1 } = {}) => {
  const G = new THREE.Group(); for (const o of await partes(nome, re)) { const m = new THREE.Mesh(limpa(o), o.material); m.castShadow = m.receiveShadow = true; G.add(m); }
  if (!G.children.length) throw new Error('nada em ' + nome + ' ' + re);
  const B = new THREE.Box3().setFromObject(G), c = B.getCenter(new V3()); for (const m of G.children) { m.geometry.translate(-c.x, -B.min.y, -c.z); m.geometry.scale(escala, escala, escala); } return G;
};
// os pedaços soltos (folhas, flores) de uma malha: cada um com a geometria e o tamanho
window.ilhas = (geo, minimo = 4) => {
  let g = geo; if (!g.index) g = mergeVertices(g); const I = g.index.array, n = g.attributes.position.count, P = new Int32Array(n).map((_, i) => i), acha = (a) => { while (P[a] !== a) { P[a] = P[P[a]]; a = P[a]; } return a; };
  // vértices no mesmo lugar contam como ligados (as costuras do uv separam os índices)
  const pos = g.attributes.position, mapa = new Map(); for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`; const j = mapa.get(k); if (j === undefined) mapa.set(k, i); else P[acha(i)] = acha(j); }
  for (let t = 0; t < I.length; t += 3) { const a = acha(I[t]), b = acha(I[t + 1]); if (a !== b) P[a] = b; const c = acha(I[t + 2]), d = acha(I[t]); if (c !== d) P[c] = d; }
  const L = new Map(); for (let t = 0; t < I.length; t += 3) { const a = acha(I[t]); if (!L.has(a)) L.set(a, []); L.get(a).push(I[t], I[t + 1], I[t + 2]); }
  return [...L.values()].filter((l) => l.length >= minimo * 3).map((l) => {
    const novo = new Map(), idx = [], q = { position: [], normal: [], uv: [] }; for (const v of l) { if (!novo.has(v)) { novo.set(v, novo.size); for (const k in q) { const A = g.attributes[k]; for (let c = 0; c < A.itemSize; c++) q[k].push(A.array[v * A.itemSize + c]); } } idx.push(novo.get(v)); }
    const o = new THREE.BufferGeometry(); for (const k in q) o.setAttribute(k, new THREE.Float32BufferAttribute(q[k], k === 'uv' ? 2 : 3)); o.setIndex(idx); o.computeBoundingBox(); const s = o.boundingBox.getSize(new V3()); let u0 = 9, u1 = -9, v0 = 9, v1 = -9; for (let i = 0; i < q.uv.length; i += 2) { u0 = Math.min(u0, q.uv[i]); u1 = Math.max(u1, q.uv[i]); v0 = Math.min(v0, q.uv[i + 1]); v1 = Math.max(v1, q.uv[i + 1]); }
    return { geo: o, tam: Math.max(s.x, s.y, s.z), tri: l.length / 3, uv: [u0, v0, u1, v1] };
  });
};
// põe uma folha solta em pé padrão: base na origem, comprimento 1 ao longo de +y, face para +z. `pe`: ponto do uv onde fica o cabo
window.endireita = (I, pe) => {
  const g = I.geo.clone(), p = g.attributes.position, uv = g.attributes.uv, n = p.count; let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(uv.getX(i) - pe[0], uv.getY(i) - pe[1]); if (d < bd) { bd = d; b = i; } }
  const o = new V3().fromBufferAttribute(p, b), c = new V3(), t = new V3(); let longe = 0, dl = -1; for (let i = 0; i < n; i++) { t.fromBufferAttribute(p, i); c.add(t); const d = t.distanceTo(o); if (d > dl) { dl = d; longe = i; } } c.divideScalar(n);
  const Y = new V3().fromBufferAttribute(p, longe).sub(o).normalize(), N = new V3(), nn = g.attributes.normal; for (let i = 0; i < n; i++) N.add(t.fromBufferAttribute(nn, i)); N.addScaledVector(Y, -N.dot(Y)).normalize(); const X = new V3().crossVectors(Y, N);
  const M = new THREE.Matrix4().makeBasis(X, Y, N).invert(); g.translate(-o.x, -o.y, -o.z); g.applyMatrix4(M); g.scale(1 / dl, 1 / dl, 1 / dl); g.computeBoundingBox(); return g;
};
// verga ao longo do comprimento (y): a ponta desce `q` radianos para trás (−z), em arco
window.verga = (geo, q) => { const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), a = q * Math.max(0, y), r = q ? 1 / q : 0; const Y = q ? Math.sin(a) * r : y, Z = q ? -(1 - Math.cos(a)) * r : 0; p.setXYZ(i, p.getX(i), Y + z * Math.sin(a), Z + z * Math.cos(a)); const ny = n.getY(i), nz = n.getZ(i); n.setXYZ(i, n.getX(i), ny * Math.cos(a) + nz * Math.sin(a), -ny * Math.sin(a) + nz * Math.cos(a)); } return g; };
// junta muitas cópias de poucas peças numa malha só por material: lista de [geo, Matrix4, brilho]
window.junta = (lista, mat, cor = null) => {
  let nv = 0, ni = 0; for (const [g] of lista) { nv += g.attributes.position.count; ni += (g.index ? g.index.count : g.attributes.position.count); }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), X = new Uint32Array(ni), v = new V3(), nm = new THREE.Matrix3(); let a = 0, b = 0;
  for (const [g, M, k = 1, c = [1, 1, 1]] of lista) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, q = p.count; nm.getNormalMatrix(M); for (let i = 0; i < q; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); P.set([v.x, v.y, v.z], 3 * (a + i)); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], 3 * (a + i)); U.set([u.getX(i), u.getY(i)], 2 * (a + i)); C.set([k * c[0], k * c[1], k * c[2]], 3 * (a + i)); } const I = g.index?.array; const m = I ? I.length : q; for (let i = 0; i < m; i++) X[b + i] = a + (I ? I[i] : i); a += q; b += m; }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setIndex(new THREE.BufferAttribute(X, 1)); const m = mat.clone(); m.onBeforeCompile = mat.onBeforeCompile; m.vertexColors = true; m.shadowSide = THREE.DoubleSide; const o = new THREE.Mesh(G, m); o.castShadow = o.receiveShadow = true; return o;
};
window.matriz = (x, y, z, dir, giro, esc, larg = 1) => { // leva +y para `dir`, gira em volta dele e aumenta
  const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), dir.clone().normalize()), r = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), giro); return new THREE.Matrix4().compose(new V3(x, y, z), q.multiply(r), new V3(esc * larg, esc, esc * larg)); };
// folha que sai de um ponto para fora: rumo `a` (em volta), `e` acima do horizonte, com a face de cima para o céu
window.folhaEm = (x, y, z, a, e, esc, larg = 1, rola = 0) => { const Y = new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), N = new V3(-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)), X = new V3().crossVectors(Y, N); const M = new THREE.Matrix4().makeBasis(X, Y, N); if (rola) M.multiply(new THREE.Matrix4().makeRotationY(rola)); M.scale(new V3(esc * larg, esc, esc)); M.setPosition(x, y, z); return M; };
window.tubo = (pts, r0, r1, lados = 7, rep = 1) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), n = Math.max(6, pts.length * 5), g = new THREE.TubeGeometry(c, n, 1, lados, false), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength(); for (let i = 0; i <= n; i++) { const m = c.getPointAt(i / n), r = r0 + (r1 - r0) * i / n; for (let j = 0; j <= lados; j++) { const k = i * (lados + 1) + j; p.setXYZ(k, m.x + (p.getX(k) - m.x) * r, m.y + (p.getY(k) - m.y) * r, m.z + (p.getZ(k) - m.z) * r); uv.setXY(k, j / lados * rep, i / n * L / 1.2); } } return g; };
const TL = new THREE.TextureLoader(); window.textura = async (u, srgb = true) => { const t = await TL.loadAsync(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
window.madeira = (map, cor = [1, 1, 1]) => folha(map, { corte: 0, passa: [0, 0, 0], cor, dupla: false });
window.tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
window.mats = mergeGeometries; window.plantas = true;
