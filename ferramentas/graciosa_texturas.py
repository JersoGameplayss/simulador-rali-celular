"""
As figuras da Estrada da Graciosa, em dados/graciosa/: as plantas da mata, o fundo dela, as copas vistas de cima e os pisos.

  ASSADO=pasta PH=pasta python ferramentas/graciosa_texturas.py

As plantas são montadas em 3D com folhas, cascas e galhos escaneados do Poly Haven (CC0) e fotografadas com a luz do céu e a do sol por
ferramentas/plantas/ (é o que está em ASSADO). Aqui elas são ajustadas, juntadas em touceiras e bordas de mata e postas em duas folhas:
a cor (.webp) e o recorte (_a.webp), em arquivos separados porque alguns navegadores apagam a cor de onde a figura é transparente.
Os pisos, as pedras e as telhas são fotos do Poly Haven, em PH. O lugar de cada planta na folha vai para js/graciosa_atlas.js.
"""
import json, math, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

AQUI = os.path.dirname(os.path.abspath(__file__)); ASSADO, PH = os.environ['ASSADO'], os.environ['PH']; DESTINO = os.path.join(AQUI, '..', 'dados', 'graciosa'); os.makedirs(DESTINO, exist_ok=True)
KB = lambda n: os.path.getsize(os.path.join(DESTINO, n)) // 1024


# ---------- figuras com recorte (cor já multiplicada pelo recorte, de 0 a 1) ----------

_s = {}
def planta(nome, ganho=1.0, gama=1.0, sat=1.0, tom=(1, 1, 1)):
    """A figura de uma planta e quantos pontos ela tem por metro."""
    k = (nome, ganho, gama, sat, tom)
    if k not in _s:
        a = np.asarray(Image.open(os.path.join(ASSADO, nome + '.png')).convert('RGBA')).astype(np.float32) / 255; c, m = a[..., :3], a[..., 3:]; c = np.clip(c, 0, 1) ** gama * ganho; l = c @ np.array([0.3, 0.59, 0.11], np.float32); c = np.clip((l[..., None] + (c - l[..., None]) * sat) * np.array(tom, np.float32), 0, 1)
        _s[k] = (np.concatenate([c * m, m], -1).astype(np.float32), json.load(open(os.path.join(ASSADO, nome + '.json')))['pxm'])
    return _s[k]


def muda(f, esc=1.0, espelha=False, luz=1.0, corta=None):
    """Reduz a figura (média de área), espelha, escurece; `corta`: (alto, baixo) em partes da altura."""
    if corta: f = f[int(corta[0] * len(f)):int(corta[1] * len(f))]
    if espelha: f = f[:, ::-1]
    h, w = max(1, round(f.shape[0] * esc)), max(1, round(f.shape[1] * esc))
    if (h, w) != f.shape[:2]: f = np.stack([np.asarray(Image.fromarray(f[..., c]).resize((w, h), Image.BOX if esc < 0.5 else Image.BICUBIC)) for c in range(4)], -1); f = np.clip(f, 0, 1); f[..., :3] = np.minimum(f[..., :3], f[..., 3:])
    if luz != 1.0: f = f.copy(); f[..., :3] *= luz
    return f


class Tela:
    def __init__(t, w, h, volta=False): t.f = np.zeros((h, w, 4), np.float32); t.volta = volta
    def poe(t, f, x, y):
        """Põe a figura por cima, com o pé no meio em (x, y); se a tela não emenda, nenhuma folha passa do lado dela, senão ele sai cortado reto."""
        H, W = t.f.shape[:2]
        if not t.volta:
            if f.shape[1] > W - 4: f = muda(f, (W - 4) / f.shape[1])
            x = float(np.clip(x, f.shape[1] / 2 + 2, W - f.shape[1] / 2 - 2))
        h, w = f.shape[:2]; x0, y0 = int(round(x - w / 2)), int(round(y - h))
        for d in (-W, 0, W) if t.volta else (0,):
            a, b = max(0, x0 + d), min(W, x0 + d + w); c, e = max(0, y0), min(H, y0 + h)
            if a >= b or c >= e: continue
            g = f[c - y0:e - y0, a - x0 - d:b - x0 - d]; t.f[c:e, a:b] = g + t.f[c:e, a:b] * (1 - g[..., 3:])
    def escurece(t, k): t.f[..., :3] *= k


def borra(v, esc, rs, w, h, volta=True):
    """Ruído liso de 0 a 1, em manchas de `esc` pontos."""
    n = gaussian_filter(rs.random((h, w)), esc, mode='wrap' if volta else 'nearest'); return np.clip((n - n.mean()) / (n.std() * 5) + 0.5, 0, 1) * v


# ajustes de cada planta: umas saíram escuras do estúdio, e o verde da serra é mais vivo
AJ = {'u_caete': dict(ganho=1.25, gama=0.72, sat=1.05), 'u_caete2': dict(ganho=1.2, gama=0.7, sat=1.05), 'u_feto': dict(ganho=1.02, sat=1.1), 'u_feto2': dict(ganho=0.98, sat=1.12), 'u_samam': dict(ganho=1.1, sat=1.1), 'u_samam2': dict(ganho=1.1, sat=1.1), 'u_folhagem': dict(ganho=1.1, sat=1.1),
      'u_hort': dict(ganho=1.12, gama=0.86, sat=1.15), 'u_hort2': dict(ganho=1.12, gama=0.86, sat=1.25), 'u_taioba': dict(ganho=1.0, sat=1.0), 'u_taioba2': dict(ganho=1.0, sat=1.0), 'u_pachira': dict(ganho=1.25, gama=0.85), 'u_pachira2': dict(ganho=1.25, gama=0.85), 'u_flor': dict(ganho=1.05, gama=0.9),
      'u_capim': dict(ganho=1.1, gama=0.85, sat=1.15), 'u_ervas': dict(ganho=1.05, gama=0.9), 'a_alta1': dict(ganho=1.15, gama=0.85, sat=0.95, tom=(1.05, 1, 0.86)), 'a_alta2': dict(ganho=1.15, gama=0.85, sat=0.95, tom=(1.05, 1, 0.86)), 'a_ilha1': dict(ganho=1.15, gama=0.84, tom=(0.94, 1.03, 0.92)), 'a_ilha2': dict(ganho=1.15, gama=0.84, tom=(0.94, 1.03, 0.92)),
      'a_embauba': dict(ganho=1.2, gama=0.85), 'a_embauba2': dict(ganho=1.2, gama=0.85), 'a_jucara': dict(ganho=0.95, sat=0.95), 'a_jucara2': dict(ganho=0.95, sat=0.95), 'a_arauc': dict(ganho=1.35, gama=0.88), 'a_bambu': dict(ganho=1.0), 'a_jaca': dict(ganho=1.05, gama=0.9), 'a_quares': dict(ganho=1.1, gama=0.88)}
P = lambda n: planta(n, **AJ.get(n, {}))      # a planta n já ajustada


def em_metros(n, pxm, altura=None, **k):
    """A planta n com `pxm` pontos por metro; `altura`: a altura que ela deve ter, em m."""
    f, e = P(n); m = f.shape[0] / e; return muda(f, pxm / e * ((altura / m) if altura else 1), **k)


def folhagem(t, rs, pxm, plantas, n, faixa, luz, altura, larg=None):
    """Espalha `n` plantas pela tela: pés em `faixa` (m acima da base), brilho e altura sorteados entre dois valores."""
    H, W = t.f.shape[:2]
    for i in np.argsort(-rs.random(n)):
        nome = plantas[rs.integers(len(plantas))]; a = rs.uniform(*altura); y = rs.uniform(*faixa); x = rs.uniform(*(larg or (0, 1))) * W; t.poe(em_metros(nome, pxm, a, espelha=rs.random() < 0.5, luz=rs.uniform(*luz)), x, H - y * pxm)


COPAS = ['a_alta1', 'a_alta2', 'a_ilha1', 'a_ilha2']; CHAO = ['u_feto', 'u_feto2', 'u_caete', 'u_caete2', 'u_samam', 'u_samam2', 'u_folhagem', 'u_pachira2', 'u_taioba']


def so_copa(n): return {'a_alta1': (0, 0.66), 'a_alta2': (0, 0.68), 'a_ilha1': (0, 0.55), 'a_ilha2': (0, 0.37), 'a_jaca': (0, 0.7), 'a_embauba': (0, 0.42)}[n]


def borda(seed, w=9.0, h=12.0, pxm=60, alta=True):
    """Um pedaço da borda da mata, de w x h m: escuro no miolo, copas em camadas, cipós, e fetos e caetés no pé."""
    rs = np.random.default_rng(seed); W, H = int(w * pxm), int(h * pxm); t = Tela(W, H); meio = lambda m: (m / w, 1 - m / w)
    for camada, luz, n in ((0, 0.22, 13), (1, 0.42, 12), (2, 0.72, 8), (3, 1.0, 5)):
        for k in range(n):                                     # copas soltas, mais fechadas embaixo do que em cima
            c = COPAS[rs.integers(4)]; f, e = P(c); topo = (0.97 - 0.10 * camada) * h; y = rs.uniform(0.24 * h, topo) if camada < 3 else rs.uniform(0.34 * h, 0.9 * h); a = rs.uniform(2.9, 4.4) * (1 - 0.06 * camada); x = 0.5 + (rs.random() - 0.5) * (1 - 0.45 * max(0, y / h - 0.5) / 0.5)
            g = muda(f, 1, corta=so_copa(c)); t.poe(muda(g, a * pxm / g.shape[0], espelha=rs.random() < 0.5, luz=luz * rs.uniform(0.82, 1.12)), x * W, H - (y - a) * pxm if y - a > 0 else H)
        if camada == 1:
            for k in range(2): t.poe(em_metros(['a_alta1', 'a_ilha1'][rs.integers(2)], pxm, rs.uniform(0.72, 0.9) * h, espelha=rs.random() < 0.5, luz=0.62), rs.uniform(0.2, 0.8) * W, H)
        folhagem(t, rs, pxm, CHAO, 3 + 2 * camada, (0.0, 0.25 * (3 - camada)), (luz * 0.8, luz * 1.05), (1.6, 3.2 - 0.4 * camada), meio(2.1))
    return t.f


def florida():
    """A quaresmeira: as flores escaneadas somem de longe; o roxo toma também a ponta dos galhos, em manchas, como na foto de uma árvore florida."""
    f, e = P('a_quares'); rs = np.random.default_rng(6); h, w = f.shape[:2]; n = borra(1, 22, rs, w, h, False) * 0.6 + borra(1, 7, rs, w, h, False) * 0.4; c = f[..., :3] / np.maximum(f[..., 3:], 0.05); l = c @ np.array([0.3, 0.59, 0.11]); casca = np.clip((c[..., 0] - c[..., 1]) * 14, 0, 1); y = np.arange(h)[:, None] / h
    q = np.clip((n - 0.45) * 9, 0, 1) * np.clip((l - 0.12) * 6, 0, 1) * (1 - casca) * np.clip((0.78 - y) * 8, 0, 1); roxo = np.clip(l[..., None] * 1.5, 0, 1) * np.array([1.05, 0.42, 1.28]) + np.array([0.05, 0.0, 0.08]); c = np.clip(c * (1 - q[..., None]) + roxo * q[..., None], 0, 1); return np.concatenate([c * f[..., 3:], f[..., 3:]], -1).astype(np.float32)


def touceira(seed, w=5.0, h=3.6, pxm=110):
    """Touceira do sub-bosque: caetés, fetos, taiobas e samambaias, com o miolo escuro."""
    rs = np.random.default_rng(seed); W, H = int(w * pxm), int(h * pxm); t = Tela(W, H); lado = lambda m: (m / w, 1 - m / w)
    for luz, n, alt, m in ((0.3, 7, (2.0, 3.4), 1.7), (0.6, 5, (1.7, 3.0), 1.6), (1.0, 3, (1.4, 2.6), 1.5)): folhagem(t, rs, pxm, ['u_caete', 'u_caete2', 'u_feto2', 'u_feto', 'u_pachira2', 'u_taioba'], n, (0, 0.05), (luz * 0.85, luz * 1.05), alt, lado(m))
    folhagem(t, rs, pxm, ['u_samam', 'u_samam2', 'u_folhagem'], 6, (0, 0.02), (0.8, 1.05), (0.7, 1.2), lado(1.1)); return t.f


def fundo(w=2048, h=512, pxm=64):
    """O fundo da mata: 32 m que emendam, com 8 m de altura; troncos e folhas cada vez mais escuros. Recortado só no alto."""
    rs = np.random.default_rng(3); t = Tela(w, h, volta=True)
    for camada, luz, n in ((0, 0.16, 34), (1, 0.3, 30), (2, 0.48, 22)):
        for k in range(n):
            c = COPAS[rs.integers(4)]; f, e = P(c); a = rs.uniform(2.6, 4.6); y = rs.uniform(1.6, 7.6 - 0.5 * camada); g = muda(f, 1, corta=so_copa(c)); t.poe(muda(g, a * pxm / g.shape[0], espelha=rs.random() < 0.5, luz=luz * rs.uniform(0.75, 1.2)), rs.uniform(0, w), h - (y - a) * pxm)
        for k in range(9): t.poe(em_metros(['a_ilha1', 'a_alta1', 'a_ilha2', 'a_embauba', 'a_jucara'][rs.integers(5)], pxm, rs.uniform(9, 13), espelha=rs.random() < 0.5, luz=luz * 1.25), rs.uniform(0, w), h)
        folhagem(t, rs, pxm, CHAO, 26, (0.0, 0.5 * (2 - camada)), (luz * 0.9, luz * 1.5), (1.4, 3.2))
    f = t.f; y = np.arange(h)[::-1, None] / pxm; borda_ = 5.4 + 1.6 * borra(1, 60, rs, w, 1)[0][None] ; atras = np.clip((borda_ - y) * 2, 0, 1); escuro = np.stack([0.030 + 0.012 * y, 0.043 + 0.018 * y, 0.020 + 0.008 * y], -1) * np.ones((1, w, 1)); g = np.concatenate([escuro * atras[..., None], atras[..., None]], -1)
    return (f + g * (1 - f[..., 3:])).astype(np.float32)


# ---------- as folhas ----------

def enche(f):
    """A cor sem o recorte; onde não há planta, a média das vizinhas, em escalas cada vez maiores, para a beira não ganhar um fio escuro."""
    niveis = [(f[..., :3], f[..., 3:])]
    while min(niveis[-1][0].shape[:2]) > 2:
        c, a = niveis[-1]; h, w = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2; q = lambda v: (v[:h:2, :w:2] + v[1:h:2, :w:2] + v[:h:2, 1:w:2] + v[1:h:2, 1:w:2]) / 4; niveis.append((q(c), q(a)))
    c, a = niveis[-1]; v = c / np.maximum(a, 1e-4)
    for c, a in niveis[-2::-1]: v = np.asarray([np.asarray(Image.fromarray(v[..., k]).resize((c.shape[1], c.shape[0]), Image.BILINEAR)) for k in range(3)]).transpose(1, 2, 0); m = np.clip(a * 1.02, 0, 1); v = np.where(a > 0.02, (c + v * (1 - m) * a.clip(0.0, 0.25)) / np.maximum(a + (1 - m) * a.clip(0.0, 0.25), 1e-4), v)
    return np.clip(v, 0, 1)


def grava(nome, f, q=82, qa=80):
    u8 = lambda v: (np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8); Image.fromarray(u8(enche(f))).save(os.path.join(DESTINO, nome + '.webp'), quality=q, method=6)
    Image.fromarray(u8(f[..., 3])).save(os.path.join(DESTINO, nome + '_a.webp'), quality=qa, method=6); print(f'{nome}: {f.shape[1]} x {f.shape[0]}, {KB(nome + ".webp")} + {KB(nome + "_a.webp")} KB')


def folha(nome, linhas, larg, alto, vao=6):
    """Arruma as figuras em linhas: [(altura em pontos, [(nome, figura, metros de altura)...])]. Devolve {nome: [u0, v0, u1, v1, largura m, altura m, pé]}."""
    F = np.zeros((alto, larg, 4), np.float32); lugar = {}; y = vao // 2
    for h, L in linhas:
        x = vao // 2
        for n, f, m in L:
            g = muda(f, h / f.shape[0]); w = g.shape[1]; assert x + w + vao // 2 <= larg and y + h + vao // 2 <= alto, (nome, n, x + w, y + h); F[y:y + g.shape[0], x:x + w] = g; a = g[int(0.94 * h):, :, 3].sum(0); pe = float((a * np.arange(w)).sum() / max(a.sum(), 1e-3) / w) if m > 2.4 else 0.5
            lugar[n] = [round((x + 0.5) / larg, 5), round(1 - (y + h - 0.5) / alto, 5), round((x + w - 0.5) / larg, 5), round(1 - (y + 0.5) / alto, 5), round(m * w / h, 2), round(m, 2), round(pe, 3)]; x += w + vao
        y += h + vao
        print(f'  linha de {h}: até {x} de {larg}')
    grava(nome, F); return lugar


def quadrado(nome, saida, lado, q=80, ajuste=None):
    im = Image.open(os.path.join(PH, 't', nome)).convert('RGB').resize((lado, lado), Image.LANCZOS)
    if ajuste: im = Image.fromarray((np.clip(ajuste(np.asarray(im).astype(np.float32) / 255), 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(DESTINO, saida), quality=q, method=6); print(f'{saida}: {KB(saida)} KB')


# ---------- as copas vistas de cima ----------

def copas(lado=1024, metros=64.0):
    """A mata vista de cima, em `metros` que emendam: cada copa é uma cúpula, com o lado do sol claro, o outro escuro e a sombra na vizinha."""
    rs = np.random.default_rng(12); e = lado / metros; T = ['t_alta', 't_ilha1', 't_ilha2', 't_alta', 't_ilha1', 't_ilha2', 't_emb', 't_feto', 't_juc']; Z = np.full((lado, lado), -1.0, np.float32); C = np.zeros((lado, lado, 3), np.float32); C[:] = (0.05, 0.07, 0.035); pts = []
    for r0, r1, n in ((5.4, 7.2, 9), (3.8, 5.4, 34), (2.4, 3.8, 120), (1.3, 2.4, 420)):
        for k in range(n * 14):
            if n <= 0: break
            x, y, r = rs.random() * metros, rs.random() * metros, rs.uniform(r0, r1)
            if any(math.hypot((x - a + metros / 2) % metros - metros / 2, (y - b + metros / 2) % metros - metros / 2) < 0.62 * (r + c) for a, b, c in pts): continue
            pts.append((x, y, r)); n -= 1
    for x, y, r in sorted(pts, key=lambda p: p[2]):
        nome = T[rs.integers(6 if r > 2.6 else 9)]; f = planta(nome, ganho=1.25, gama=0.8)[0]; d = int(2 * r * e * 1.12); f = np.asarray(Image.fromarray((np.clip(f, 0, 1) * 255).astype(np.uint8)).resize((d, d), Image.LANCZOS).rotate(rs.integers(360), Image.BICUBIC)).astype(np.float32) / 255
        gy, gx = np.mgrid[:d, :d] / d * 2 - 1; u = np.sqrt(gx * gx + gy * gy); relevo = gaussian_filter(rs.random((d, d)), max(1.0, d / 16)); relevo = (relevo - relevo.mean()) / (relevo.std() + 1e-6); h = r * (1.15 * np.sqrt(np.clip(1 - u * u, 0, 1)) + 0.10 * relevo) + 0.75 * r; m = (u < 0.97 + 0.05 * relevo) & (f[..., 3] > 0.25) | (u < 0.72)
        cor = f[..., :3] / np.maximum(f[..., 3:], 0.05); base = cor[f[..., 3] > 0.6].mean(0) if (f[..., 3] > 0.6).any() else np.array([0.2, 0.3, 0.1]); cor = np.where(f[..., 3:] > 0.25, cor, base * 0.45); tom = np.array([rs.uniform(0.82, 1.22), rs.uniform(0.92, 1.12), rs.uniform(0.7, 1.05)]) * rs.uniform(0.82, 1.2)
        ix, iy = (np.arange(d) + int(x * e - d / 2)) % lado, (np.arange(d) + int(y * e - d / 2)) % lado; g = np.ix_(iy, ix); z = np.where(m, h, -1); sobe = z > Z[g]; Z[g] = np.where(sobe, z, Z[g]); C[g] = np.where(sobe[..., None], cor * tom, C[g])
    Zs = gaussian_filter(Z, 0.8, mode='wrap'); dy, dx = (np.roll(Zs, -1, 0) - np.roll(Zs, 1, 0)) * e / 2, (np.roll(Zs, -1, 1) - np.roll(Zs, 1, 1)) * e / 2; n = np.stack([-dx, -dy, np.full_like(dx, 1.0)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); a, h = math.radians(52), math.radians(47); s = np.array([math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)]); luz = np.clip(n @ s, 0, 1); sombra = np.zeros_like(Z)
    for k in range(1, 70):                                      # a sombra de uma copa na outra
        t = k * 1.5 / e; dx_, dy_ = int(round(math.sin(a) * math.cos(h) / math.cos(h) * k * 1.5)), int(round(-math.cos(a) * k * 1.5)); sombra = np.maximum(sombra, np.roll(Zs, (-dy_, -dx_), (0, 1)) - Zs - t * math.tan(h))
    v = 0.34 + 0.95 * luz * np.clip(1 - sombra / 0.6, 0, 1); oco = np.clip((Zs - gaussian_filter(Zs, 1.6 * e, mode='wrap')) / 4 + 0.92, 0.45, 1.15); im = np.clip(C * (v * oco)[..., None] * np.array([1.0, 1.0, 0.92]), 0, 1); im = im / im.mean((0, 1)) * np.array([0.20, 0.27, 0.125]); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(os.path.join(DESTINO, 'copas.webp'), quality=80, method=6); print(f'copas: {len(pts)} em {metros:.0f} m, {KB("copas.webp")} KB')


if __name__ == '__main__':
    import sys
    so = sys.argv[1:]; faz = lambda n: not so or n in so; arq = os.path.join(AQUI, '..', 'js', 'graciosa_atlas.js'); A = {}
    if os.path.exists(arq): A = {l.split(' = ')[0].split()[-1]: json.loads(l.split(' = ', 1)[1].rstrip(';\n')) for l in open(arq, encoding='utf-8') if l.startswith('export const')}
    metros = lambda n: P(n)[0].shape[0] / P(n)[1]; f1 = lambda n, m=None: (n[2:], P(n)[0], m or metros(n))
    if faz('arvores'):
        A['ARVORES'] = folha('arvores', [(640, [(f'borda{k}', borda(40 + k), 12.0) for k in range(3)] + [f1('a_embauba'), f1('a_embauba2')]), (600, [f1('a_alta1', 13), f1('a_alta2', 12), f1('a_ilha1'), f1('a_ilha2')]), (510, [f1('a_jucara'), f1('a_jucara2'), f1('a_arauc'), ('quares', florida(), 9), f1('a_bambu')]), (268, [f1('a_jaca', 14)])], 2048, 2048)
    if faz('baixas'):
        A['BAIXAS'] = folha('baixas', [(520, [('touceira1', touceira(1), 3.6), ('touceira2', touceira(2), 3.6), f1('u_caete', 2.8)]), (500, [f1('u_feto'), f1('u_feto2'), f1('u_taioba', 1.5)]), (316, [f1('u_samam', 1.0), f1('u_samam2', 1.1), f1('u_folhagem', 1.2)]), (330, [f1('u_hort', 1.15), f1('u_hort2', 1.2), f1('u_flor', 0.7)]), (180, [f1('u_capim', 0.5), f1('u_ervas', 0.36)])], 2048, 2048)
    if faz('fundo'): grava('fundo', fundo())
    if faz('copas'): copas()
    if faz('pisos'):
        quadrado('cobblestone_floor_08_diff_1k.jpg', 'pedra.webp', 1024, 80); quadrado('cobblestone_floor_08_nor_gl_1k.jpg', 'pedra_n.webp', 1024, 78); quadrado('asphalt_04_diff_1k.jpg', 'asfalto.webp', 1024, 74); quadrado('asphalt_04_nor_gl_1k.jpg', 'asfalto_n.webp', 512, 78)
        quadrado('forest_leaves_03_diff_1k.jpg', 'folhas.webp', 1024, 74); quadrado('mossy_rock_diff_1k.jpg', 'rocha.webp', 512, 76); quadrado('mossy_stone_wall_diff_1k.jpg', 'muro.webp', 512, 80); quadrado('rock_wall_10_diff_1k.jpg', 'portal.webp', 512, 80); quadrado('clay_roof_tiles_02_diff_1k.jpg', 'telha.webp', 512, 78)
        im = Image.open(os.path.join(ASSADO, 'c_relva.png')).convert('RGB').resize((1024, 1024), Image.LANCZOS); im.save(os.path.join(DESTINO, 'relva.webp'), quality=74, method=6); print('relva.webp:', KB('relva.webp'), 'KB')
    with open(arq, 'w', encoding='utf-8') as f:
        f.write('// Gerado por ferramentas/graciosa_texturas.py: onde está cada planta nas folhas de dados/graciosa/.\n// [u0, v0, u1, v1, largura em m, altura em m, onde fica o pé na largura]\n'); [f.write(f'export const {k} = {json.dumps(v)};\n') for k, v in A.items()]
