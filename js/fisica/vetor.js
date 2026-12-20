// Vetores e quatérnios simples, sem alocação no laço quente.
// Convenção do carro (corpo): x para a frente, y para cima, z para a direita.
// Mundo: y para cima (mesma convenção do Three.js).

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const q4 = (w = 1, x = 0, y = 0, z = 0) => ({ w, x, y, z });

export function set(o, x, y, z) { o.x = x; o.y = y; o.z = z; return o; }
export function copy(o, a) { o.x = a.x; o.y = a.y; o.z = a.z; return o; }
export function add(o, a, b) { o.x = a.x + b.x; o.y = a.y + b.y; o.z = a.z + b.z; return o; }
export function sub(o, a, b) { o.x = a.x - b.x; o.y = a.y - b.y; o.z = a.z - b.z; return o; }
export function scale(o, a, s) { o.x = a.x * s; o.y = a.y * s; o.z = a.z * s; return o; }
// o = a + b * s
export function addScaled(o, a, b, s) { o.x = a.x + b.x * s; o.y = a.y + b.y * s; o.z = a.z + b.z * s; return o; }
export function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function len(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
export function cross(o, a, b) {
  const x = a.y * b.z - a.z * b.y;
  const y = a.z * b.x - a.x * b.z;
  const z = a.x * b.y - a.y * b.x;
  o.x = x; o.y = y; o.z = z; return o;
}
export function normalize(o, a) {
  const l = len(a);
  if (l < 1e-12) { o.x = 0; o.y = 0; o.z = 0; return o; }
  return scale(o, a, 1 / l);
}

// Gira v (corpo) para o mundo: o = q v q*
export function rotate(o, q, v) {
  const { w, x, y, z } = q;
  // t = 2 * (q.xyz x v)
  const tx = 2 * (y * v.z - z * v.y);
  const ty = 2 * (z * v.x - x * v.z);
  const tz = 2 * (x * v.y - y * v.x);
  const ox = v.x + w * tx + (y * tz - z * ty);
  const oy = v.y + w * ty + (z * tx - x * tz);
  const oz = v.z + w * tz + (x * ty - y * tx);
  o.x = ox; o.y = oy; o.z = oz; return o;
}

// Gira v (mundo) para o corpo: o = q* v q
export function rotateInv(o, q, v) {
  const w = q.w, x = -q.x, y = -q.y, z = -q.z;
  const tx = 2 * (y * v.z - z * v.y);
  const ty = 2 * (z * v.x - x * v.z);
  const tz = 2 * (x * v.y - y * v.x);
  const ox = v.x + w * tx + (y * tz - z * ty);
  const oy = v.y + w * ty + (z * tx - x * tz);
  const oz = v.z + w * tz + (x * ty - y * tx);
  o.x = ox; o.y = oy; o.z = oz; return o;
}

// Integra a orientação com a velocidade angular no corpo (rad/s): q += 0.5 q (0, w) dt
export function integrateQ(q, wx, wy, wz, dt) {
  const h = 0.5 * dt;
  const qw = q.w, qx = q.x, qy = q.y, qz = q.z;
  q.w = qw + h * (-qx * wx - qy * wy - qz * wz);
  q.x = qx + h * (qw * wx + qy * wz - qz * wy);
  q.y = qy + h * (qw * wy + qz * wx - qx * wz);
  q.z = qz + h * (qw * wz + qx * wy - qy * wx);
  const l = Math.sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z);
  q.w /= l; q.x /= l; q.y /= l; q.z /= l;
  return q;
}

// Quatérnio de rotação em torno do eixo y do mundo (guinada)
export function fromYaw(q, yaw) {
  q.w = Math.cos(yaw / 2); q.x = 0; q.y = Math.sin(yaw / 2); q.z = 0; return q;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Interpolação linear numa tabela [[x, y], ...] ordenada por x
export function tabela(t, x) {
  if (x <= t[0][0]) return t[0][1];
  const n = t.length - 1;
  if (x >= t[n][0]) return t[n][1];
  let i = 1;
  while (t[i][0] < x) i++;
  const [x0, y0] = t[i - 1], [x1, y1] = t[i];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}
