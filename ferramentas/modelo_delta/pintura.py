"""Pintura do Lancia Delta HF Integrale Evoluzione: atlas de 2048 x 2048 com as vistas
planas usadas pelo UV da malha (lados, topo, frente, traseira e as duas faces do aerofólio).

A pintura é a da equipe de fábrica de 1992 (branco com as faixas azul-marinho, azul-claras
e vermelha), medida nas fotos do carro número 3: a faixa nasce no canto do bico, corre pelo
alto do para-lama dianteiro, segue embaixo das janelas e desce em leque até a roda de trás;
da coluna traseira descem as diagonais até o para-choque, e a mesma faixa atravessa o teto.
Os adesivos entram em letra comum e o emblema redondo da porta é simplificado.

Como se pinta: para cada texel acha-se o ponto da carroceria que ele cobre (pela grade do
campo de distância, a 1 cm), e a cor sai de regras no espaço do carro (em que peça o ponto
está, a que altura e para onde olha) mais folhas de decalques projetadas de lado, de cima,
de frente e de trás. Assim a mesma tinta cai igual nas vistas que se encontram numa quina.

Uso: python pintura.py [saida.webp]
Precisa de numpy, scipy e Pillow, e das fontes Inter do sistema.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

import forma
import gerar

A = gerar.ATLAS
DY = forma.DY
BRANCO = (238, 238, 232)
MARINHO = (22, 30, 64)
CLARO = (86, 172, 224)
VERMELHO = (220, 36, 28)
PRETO = (18, 18, 20)
AMARELO = (240, 206, 30)
AZUL = (28, 56, 150)
LARANJA = (236, 120, 16)
JUNTA = (96, 98, 102)
PRATA = (190, 192, 196)
INTER = '/usr/share/fonts/opentype/inter/Inter-'
F_PRETA, F_PRETA_IT = INTER + 'Black.otf', INTER + 'BlackItalic.otf'
F_NEGRITO, F_NEGRITO_IT = INTER + 'Bold.otf', INTER + 'BoldItalic.otf'
F_MEDIA, F_MEDIA_IT = INTER + 'SemiBold.otf', INTER + 'MediumItalic.otf'


# ---------- onde cada texel cai na carroceria ----------
def primeira(vol, coords, eixo, reverso):
    """Primeira travessia da superfície ao longo de um eixo da grade (vista de fora)."""
    v = np.moveaxis(vol, eixo, -1)
    c = coords
    if reverso:
        v = v[..., ::-1]
        c = coords[::-1]
    neg = v < 0
    tem = neg.any(-1)
    k = np.clip(np.argmax(neg, -1), 1, v.shape[-1] - 1)
    a = np.take_along_axis(v, (k - 1)[..., None], -1)[..., 0]
    b = np.take_along_axis(v, k[..., None], -1)[..., 0]
    t = a / np.where(a - b == 0, 1, a - b)
    pos = c[k - 1] + (c[k] - c[k - 1]) * t
    return np.where(tem, pos, np.nan)


def amostrar(mapa, g0, g1, q0, q1):
    """Bilinear em um mapa na grade (g0, g1); NaN onde falta vizinho."""
    f0 = (q0 - g0[0]) / (g0[1] - g0[0])
    f1 = (q1 - g1[0]) / (g1[1] - g1[0])
    i0 = np.clip(np.floor(f0).astype(int), 0, len(g0) - 2)
    i1 = np.clip(np.floor(f1).astype(int), 0, len(g1) - 2)
    t0 = np.clip(f0 - i0, 0, 1)
    t1 = np.clip(f1 - i1, 0, 1)
    a, b = mapa[i0, i1], mapa[i0 + 1, i1]
    c, d = mapa[i0, i1 + 1], mapa[i0 + 1, i1 + 1]
    r = (a * (1 - t0) + b * t0) * (1 - t1) + (c * (1 - t0) + d * t0) * t1
    # perto da silhueta: o vizinho mais próximo que existir
    viz = np.stack([a, b, c, d])
    perto = np.nanmax(np.where(np.isnan(viz), -np.inf, viz), axis=0)
    perto = np.where(np.isinf(perto), np.nan, perto)
    return np.where(np.isnan(r), perto, r)


def pontos_das_regioes():
    """Para cada região do atlas: X, Y, Z do ponto visto por cada texel e a normal aproximada."""
    xs, ys, zs, vol = gerar.campo_grade()
    _, _, _, sem_asa = gerar.campo_grade(com_asa=False)
    mapas = {
        'esq': primeira(vol, zs, 2, False), 'dir': primeira(vol, zs, 2, True),
        'topo': primeira(sem_asa, ys, 1, True),
        'frente': primeira(vol, xs, 0, True), 'tras': primeira(vol, xs, 0, False),
    }
    SL, ST, SP, SA = gerar.S_LADO, gerar.S_TOPO, gerar.S_PONTA, gerar.S_ASA
    pts = {}
    for nome, (c0, l0, c1, l1) in gerar.REGIOES.items():
        cc, ll = np.meshgrid(np.arange(c0, c1) + 0.5, np.arange(l0, l1) + 0.5)
        if nome == 'esq':
            X, Y = gerar.X_LADO - cc / SL, gerar.Y_LADO - ll / SL
            Z = amostrar(mapas[nome], xs, ys, X, Y)
            gl, gc = np.gradient(np.nan_to_num(Z, nan=0.0))
            n = np.stack([-gc * SL, -gl * SL, -np.ones_like(Z)])          # z = f(x, y), de fora (z < 0)
        elif nome == 'dir':
            X, Y = (cc - 1760) / SL + gerar.X_LADO, gerar.Y_LADO - (ll - 520) / SL
            Z = amostrar(mapas[nome], xs, ys, X, Y)
            gl, gc = np.gradient(np.nan_to_num(Z, nan=0.0))
            n = np.stack([-gc * SL, gl * SL, np.ones_like(Z)])
        elif nome == 'topo':
            X, Z = cc / ST + gerar.X_TOPO, (ll - 1040) / ST - 0.98
            Y = amostrar(mapas[nome], xs, zs, X, Z)
            gl, gc = np.gradient(np.nan_to_num(Y, nan=0.0))
            n = np.stack([-gc * ST, np.ones_like(Y), -gl * ST])
        elif nome == 'frente':
            Z, Y = 0.98 - cc / SP, gerar.Y_FRENTE - (ll - 1712) / SP
            X = amostrar(mapas[nome], ys, zs, Y, Z)
            gl, gc = np.gradient(np.nan_to_num(X, nan=0.0))
            n = np.stack([np.ones_like(X), gl * SP, gc * SP])
        elif nome == 'tras':
            Z, Y = (cc - 600) / SP - 0.98, gerar.Y_TRAS - (ll - 1712) / SP
            X = amostrar(mapas[nome], ys, zs, Y, Z)
            gl, gc = np.gradient(np.nan_to_num(X, nan=0.0))
            n = np.stack([-np.ones_like(X), -gl * SP, gc * SP])
        else:
            continue    # as faces do aerofólio são pintadas direto no atlas (ver pintar_asa)
        n = n / np.linalg.norm(n, axis=0)
        pts[nome] = (X, Y, Z, n)
    return pts


# ---------- folhas de decalques ----------
RF = 1000.0   # px por metro das folhas


def glifo(txt, fonte, tam=220, espaco=0.0):
    """Máscara do texto recortada na tinta. espaco: folga entre letras (fração do corpo)."""
    f = ImageFont.truetype(fonte, tam)
    larg = int(sum(f.getlength(c) for c in txt) + espaco * tam * len(txt) + tam)
    im = Image.new('L', (larg, int(tam * 1.7)), 0)
    d = ImageDraw.Draw(im)
    x = tam * 0.3
    for c in txt:
        d.text((x, tam * 0.25), c, font=f, fill=255)
        x += f.getlength(c) + espaco * tam
    return im.crop(im.getbbox())


def tinta(mascara, cor):
    im = Image.new('RGBA', mascara.size, tuple(cor) + (0,))
    im.putalpha(mascara)
    return im


class Folha:
    """Desenho num plano do carro: a é a coordenada horizontal e b a vertical (em metros)."""

    def __init__(self, a0, a1, b0, b1, inv_a, inv_b):
        self.a0, self.a1, self.b0, self.b1, self.inv_a, self.inv_b = a0, a1, b0, b1, inv_a, inv_b
        self.img = Image.new('RGBA', (int(round((a1 - a0) * RF)), int(round((b1 - b0) * RF))), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)
        self._pronta = None

    def px(self, a, b):
        c = (self.a1 - a) * RF if self.inv_a else (a - self.a0) * RF
        l = (self.b1 - b) * RF if self.inv_b else (b - self.b0) * RF
        return c, l

    def _pts(self, pts):
        return [self.px(a, b) for a, b in pts]

    def poligono(self, pts, cor):
        self.d.polygon(self._pts(pts), fill=tuple(cor) + (255,))

    def linha(self, pts, cor, larg):
        self.d.line(self._pts(pts), fill=tuple(cor) + (255,), width=max(1, int(round(larg * RF))), joint='curve')

    def elipse(self, centro, ra, rb, cor, contorno=None, larg=0.0):
        c, l = self.px(*centro)
        self.d.ellipse([c - ra * RF, l - rb * RF, c + ra * RF, l + rb * RF], fill=tuple(cor) + (255,) if cor else None,
                       outline=tuple(contorno) + (255,) if contorno else None, width=max(1, int(round(larg * RF))))

    def ret(self, a0, a1, b0, b1, cor, raio=0.0, contorno=None, larg=0.0):
        (c0, l0), (c1, l1) = self.px(a0, b0), self.px(a1, b1)
        self.d.rounded_rectangle([min(c0, c1), min(l0, l1), max(c0, c1), max(l0, l1)], radius=raio * RF,
                                 fill=tuple(cor) + (255,) if cor else None,
                                 outline=tuple(contorno) + (255,) if contorno else None, width=max(1, int(round(larg * RF))))

    def malha(self, pts, **kw):
        """Polígono preenchido com tela metálica."""
        P = self._pts(pts)
        x0, y0 = int(min(p[0] for p in P)), int(min(p[1] for p in P))
        x1, y1 = int(max(p[0] for p in P)) + 1, int(max(p[1] for p in P)) + 1
        m = Image.new('L', (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(m).polygon([(x - x0, y - y0) for x, y in P], fill=255)
        t = tela(x1 - x0, y1 - y0, **kw)
        t.putalpha(m)
        self.img.alpha_composite(t, (x0, y0))

    def colar(self, im, centro, larg, alt, girar=0):
        """Cola uma imagem RGBA de pé, com largura e altura em metros, girada (anti-horário)."""
        im = im.resize((max(2, int(round(larg * RF))), max(2, int(round(alt * RF)))), Image.LANCZOS)
        if girar:
            im = im.rotate(girar, expand=True, resample=Image.BICUBIC)
        c, l = self.px(*centro)
        self.img.alpha_composite(im, (int(round(c - im.width / 2)), int(round(l - im.height / 2))))

    def texto(self, txt, centro, larg, alt, cor, fonte, girar=0, espaco=0.0):
        """Texto esticado para caber na caixa larg x alt (medida da tinta nas fotos)."""
        self.colar(tinta(glifo(txt, fonte, espaco=espaco), cor), centro, larg, alt, girar)

    def amostrar(self, a, b):
        """RGB pré-multiplicado e alfa da folha nos pontos (a, b)."""
        if self._pronta is None:
            arr = np.asarray(self.img.filter(ImageFilter.GaussianBlur(0.9)), np.float32) / 255.0
            arr[..., :3] *= arr[..., 3:]
            self._pronta = arr
        c, l = self.px(a, b)
        coords = np.stack([np.ravel(l) - 0.5, np.ravel(c) - 0.5])
        out = [ndimage.map_coordinates(self._pronta[..., k], coords, order=1, mode='constant', cval=0.0) for k in range(4)]
        forma_ = np.shape(a)
        return np.stack([o.reshape(forma_) for o in out[:3]], -1), out[3].reshape(forma_)


def arredondar(pts, r, fechado):
    """Linha quebrada com os cantos em arco (curva de Bézier quadrática em cada canto)."""
    n = len(pts)
    saida = []
    for i in range(n):
        p = np.array(pts[i], float)
        if not fechado and (i == 0 or i == n - 1):
            saida.append(tuple(p))
            continue
        a, b = np.array(pts[(i - 1) % n], float), np.array(pts[(i + 1) % n], float)
        ta, tb = (a - p), (b - p)
        ra, rb = min(r, np.linalg.norm(ta) / 2), min(r, np.linalg.norm(tb) / 2)
        pa, pb = p + ta / np.linalg.norm(ta) * ra, p + tb / np.linalg.norm(tb) * rb
        for t in np.linspace(0, 1, 9):
            saida.append(tuple((1 - t) ** 2 * pa + 2 * t * (1 - t) * p + t * t * pb))
    if fechado:
        saida.append(saida[0])
    return saida


def tela(larg, alt, passo=9, fundo=(52, 54, 58), fio=(168, 170, 174)):
    """Tela metálica (furos escuros entre fios claros), já no tamanho da folha: o passo de
    9 mm dá uns três texels do atlas por furo, sem moiré."""
    im = Image.new('RGBA', (larg, alt), fio + (255,))
    d = ImageDraw.Draw(im)
    for j, y in enumerate(range(0, alt + passo, passo)):
        for x in range(-(passo // 2) * (j % 2), larg + passo, passo):
            d.ellipse([x + 1, y + 1, x + passo - 3, y + passo - 3], fill=fundo + (255,))
    return im


# ---------- regras de cor no espaço do carro ----------
def sobre(cor, m, c):
    a = np.asarray(m, np.float32)[..., None]
    cor *= 1 - a
    cor += a * np.asarray(c, np.float32)


def acima(v, v0, px):
    return np.clip((v - v0) / px + 0.5, 0, 1)


def entre(v, v0, v1, px):
    return acima(v, v0, px) * (1 - acima(v, v1, px))


def ry(y):
    """Altura medida no carro de rua -> no carro de terra (a carroceria anda DY mais alta)."""
    return y + DY


def bola_e_barra(tam=600):
    """Marca da equipe, simplificada: bola vermelha atrás de uma barra preta com o nome em branco.
    Proporção 3,1 : 1 (largura x altura)."""
    W, H = tam, int(tam / 3.1)
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rb = H * 0.50
    d.ellipse([W / 2 - rb, H / 2 - rb, W / 2 + rb, H / 2 + rb], fill=VERMELHO + (255,))
    b0, b1 = H * 0.27, H * 0.73
    d.rectangle([0, b0, W, b1], fill=(244, 240, 226, 255))
    d.rectangle([W * 0.008, b0 + H * 0.035, W * 0.992, b1 - H * 0.035], fill=PRETO + (255,))
    g = glifo('MARTINI', F_PRETA, tam=300, espaco=0.05)
    lw, lh = int(W * 0.90), int((b1 - b0) * 0.62)
    g = g.resize((lw, lh), Image.LANCZOS)
    im.paste(Image.new('RGBA', g.size, (248, 246, 240, 255)), (int(W / 2 - lw / 2), int(H / 2 - lh / 2)), g)
    return im


def emblema_porta(tam=1100):
    """Emblema da porta, simplificado: cinta azul em elipse com o nome de cima em arco, a bola e
    a barra no meio e a fivela embaixo. Proporção 0,555 x 0,42 (largura x altura)."""
    W, H = tam, int(tam * 0.42 / 0.555)
    u = W / 0.555
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = W / 2, 0.190 * u
    ra, rb = 0.2775 * u, 0.185 * u
    ia, ib = 0.205 * u, 0.120 * u
    d.ellipse([cx - ra, cy - rb, cx + ra, cy + rb], fill=AZUL + (255,))
    d.ellipse([cx - ia, cy - ib, cx + ia, cy + ib], fill=BRANCO + (255,))
    # ponta da cinta embaixo, os três furos e a fivela
    d.polygon([(cx - 0.035 * u, cy + rb - 0.010 * u), (cx + 0.035 * u, cy + rb - 0.010 * u), (cx + 0.035 * u, cy + rb + 0.018 * u),
               (cx, cy + rb + 0.040 * u), (cx - 0.035 * u, cy + rb + 0.018 * u)], fill=AZUL + (255,))
    ma, mb = (ra + ia) / 2, (rb + ib) / 2
    for a in (78, 90, 102):
        t = np.radians(a)
        px, py = cx + ma * np.cos(t), cy + mb * np.sin(t)
        d.ellipse([px - 0.008 * u, py - 0.008 * u, px + 0.008 * u, py + 0.008 * u], outline=(244, 244, 240, 255), width=max(2, int(0.003 * u)))
    fx, fy = cx - 0.118 * u, cy + 0.150 * u
    fiv = Image.new('RGBA', (int(0.062 * u), int(0.100 * u)), (0, 0, 0, 0))
    df = ImageDraw.Draw(fiv)
    df.rounded_rectangle([2, 2, fiv.width - 3, fiv.height - 3], radius=0.012 * u, fill=BRANCO + (255,), outline=AZUL + (255,), width=max(3, int(0.006 * u)))
    df.line([(fiv.width / 2, fiv.height * 0.22), (fiv.width / 2, fiv.height * 0.78)], fill=AZUL + (255,), width=max(3, int(0.006 * u)))
    fiv = fiv.rotate(-24, expand=True, resample=Image.BICUBIC)
    im.alpha_composite(fiv, (int(fx - fiv.width / 2), int(fy - fiv.height / 2)))
    # nome de cima, letra por letra sobre a cinta
    txt = 'SPORTLINE'
    for k, c in enumerate(txt):
        a = np.radians(-90 + (k - (len(txt) - 1) / 2) * 11.5)
        px, py = cx + ma * np.cos(a), cy + mb * np.sin(a)
        tang = np.degrees(np.arctan2(mb * np.cos(a), -ma * np.sin(a)))
        g = glifo(c, F_PRETA, tam=200)
        alt = int(0.050 * u)
        g = g.resize((max(2, int(g.width * alt / g.height)), alt), Image.LANCZOS)
        t = tinta(g, (246, 246, 242)).rotate(-tang, expand=True, resample=Image.BICUBIC)
        im.alpha_composite(t, (int(px - t.width / 2), int(py - t.height / 2)))
    bb = bola_e_barra(int(0.330 * u))
    im.alpha_composite(bb, (int(cx - bb.width / 2), int(cy - bb.height / 2)))
    return im


def tricolor():
    im = Image.new('RGBA', (90, 110), (244, 244, 240, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 30, 110], fill=(26, 52, 150, 255))
    d.rectangle([60, 0, 90, 110], fill=(214, 34, 32, 255))
    return im


# ---------- as faixas, medidas na foto de lado do carro número 3 (alturas do carro de rua) ----------
# seis curvas, do bico à roda de trás: acima da primeira é vermelho; entre elas, azul-marinho,
# azul-claro, marinho, claro e marinho. Correm pela lateral do para-lama dianteiro, sobem até
# ficar embaixo das janelas e descem em leque até a caixa da roda traseira.
XB = [0.70, 0.665, 0.436, 0.172, -0.004, -0.181, -0.313, -0.445, -0.82, -1.493, -1.722, -1.899, -2.075, -2.251, -2.427, -2.604, -2.75]
BS = [
    [.714, .714, .717, .717, .723, .744, .768, .794, .833, .851, .846, .834, .808, .768, .721, .632, .549],
    [.708, .708, .709, .708, .714, .737, .761, .788, .822, .840, .832, .819, .791, .746, .668, .572, .489],
    [.697, .697, .697, .695, .699, .720, .745, .772, .806, .824, .814, .799, .764, .701, .607, .502, .409],
    [.685, .685, .683, .679, .684, .704, .731, .758, .793, .811, .801, .786, .747, .671, .563, .452, .359],
    [.670, .670, .664, .660, .664, .667, .702, .733, .776, .794, .781, .764, .716, .622, .501, .387, .289],
    [.659, .659, .650, .644, .647, .642, .684, .720, .762, .780, .763, .745, .689, .578, .448, .327, .229],
]
FAIXAS = [forma.curva([(x, ry(y)) for x, y in zip(XB, b)]) for b in BS]
COR_FAIXA = (MARINHO, CLARO, MARINHO, CLARO, MARINHO)


def diag(Y):
    """Beira de trás do vermelho na coluna traseira: diagonal paralela à beira da janela."""
    return -2.515 + 0.78 * (Y - ry(0.869))


def passo_diag(Y):
    """Largura (na horizontal) de cada faixa da coluna: fina no teto, abrindo até o para-choque."""
    return 0.022 + 0.063 * np.clip((ry(1.34) - Y) / 0.69, 0.0, 1.15)


LARG_VERM_COLUNA = 0.105       # largura do vermelho na coluna e no teto
Z_JUNTA_CAPO = 0.675           # junta do capô com o para-lama: daí para fora o alto é vermelho


def borda_capo(X):
    """Beira de dentro das faixas do capô (|z|): largas no pé do para-brisa, fechando para o canto do bico."""
    return Z_JUNTA_CAPO - (0.085 + 0.190 * np.clip((0.62 - X) / 1.0, 0, 1) ** 1.3)


def folhas_de_lado():
    """Uma folha para cada lado (vista de fora: os letreiros se leem direito nos dois)."""
    saida = {}
    emb = emblema_porta()
    branco = (246, 246, 242)
    for s in (-1, 1):
        F = Folha(-3.25, 0.82, 0.18, 1.62, s < 0, True)
        # juntas das portas e da soleira
        for x in forma.X_PORTA:
            F.linha([(x, ry(0.300)), (x, ry(0.893))], JUNTA, 0.004)
        F.linha([(forma.X_PORTA[0], ry(0.300)), (-2.14, ry(0.300))], JUNTA, 0.004)
        # maçanetas pretas embutidas
        for x0, x1, y0, y1 in ((-1.270, -1.450, 0.752, 0.820), (-2.200, -2.380, 0.787, 0.858)):
            F.ret(x0, x1, ry(y0), ry(y1), PRETO, 0.012)
            F.ret(x0 - 0.012, x0 - 0.075, ry(y0 + 0.014), ry(y1 - 0.014), (40, 41, 44), 0.006)
            F.ret(x0 - 0.090, x1 + 0.012, ry(y0 + 0.014), ry(y1 - 0.014), (6, 6, 7), 0.006)
        # para-lama dianteiro: pneus, tripulação, pisca lateral e a saída de ar
        F.texto('MICHELIN', (0.455, ry(0.590)), 0.390, 0.064, PRETO, F_PRETA, espaco=0.04)
        F.colar(tricolor(), (0.232, ry(0.765)), 0.040, 0.050)
        F.texto('D. AURIOL', (0.085, ry(0.782)), 0.200, 0.026, branco, F_PRETA, espaco=0.04)
        F.texto('B. OCCELLI', (0.078, ry(0.748)), 0.214, 0.026, branco, F_PRETA, espaco=0.04)
        F.elipse((-0.340, ry(0.738)), 0.014, 0.014, LARANJA, (120, 60, 10), 0.002)
        F.ret(-0.404, -0.418, ry(0.544), ry(0.644), PRETO, 0.005)
        F.texto('SKF', (-0.305, ry(0.620)), 0.110, 0.030, AZUL, F_PRETA_IT)
        F.texto('BILSTEIN', (-0.305, ry(0.562)), 0.135, 0.026, AZUL, F_NEGRITO)
        for p in ((-0.395, 0.375), (-0.400, 0.318)):
            F.elipse((p[0], ry(p[1])), 0.016, 0.016, AMARELO, (60, 50, 10), 0.002)
        # canto do para-choque: ignição, carburação e óleo
        F.ret(0.425, 0.623, ry(0.390), ry(0.496), None, 0.008, AZUL, 0.003)
        F.texto('MAGNETI', (0.524, ry(0.467)), 0.165, 0.032, AZUL, F_PRETA)
        F.texto('MARELLI', (0.524, ry(0.420)), 0.165, 0.032, AZUL, F_PRETA)
        F.ret(0.432, 0.618, ry(0.321), ry(0.374), None, 0.006, AZUL, 0.003)
        F.texto('WEBER', (0.525, ry(0.3475)), 0.150, 0.030, AZUL, F_PRETA)
        F.ret(0.436, 0.612, ry(0.226), ry(0.306), None, 0.006, AZUL, 0.003)
        F.texto('SELENIA', (0.524, ry(0.266)), 0.150, 0.042, AZUL, F_PRETA_IT)
        # porta dianteira: grupo, patrocinadores técnicos e a placa do rali com o número
        F.ret(-0.500, -0.627, ry(0.731), ry(0.808), branco, 0.004, PRETO, 0.003)
        F.texto('A 8', (-0.5635, ry(0.765)), 0.086, 0.040, PRETO, F_NEGRITO)
        F.ret(-0.486, -0.650, ry(0.648), ry(0.714), AZUL, 0.005)
        F.texto('ERG', (-0.568, ry(0.681)), 0.100, 0.040, branco, F_PRETA_IT)
        for txt, y, larg, alt, fonte in (('CECOMP', 0.610, 0.150, 0.030, F_NEGRITO), ('SELENIA', 0.552, 0.112, 0.030, F_PRETA_IT),
                                          ('sparco', 0.494, 0.150, 0.034, F_NEGRITO), ('brembo', 0.436, 0.150, 0.034, F_PRETA),
                                          ('TRW Sabelt', 0.381, 0.150, 0.028, F_NEGRITO), ('CHAMPION', 0.327, 0.126, 0.022, F_NEGRITO)):
            F.ret(-0.488, -0.668, ry(y - 0.024), ry(y + 0.024), None, 0.006, (150, 156, 176), 0.002)
            F.texto(txt, (-0.578, ry(y)), larg, alt, AZUL, fonte)
        F.ret(-0.727, -1.243, ry(0.300), ry(0.806), branco, 0.0, PRETO, 0.007)
        F.ret(-0.734, -1.236, ry(0.735), ry(0.799), VERMELHO)
        F.texto('RALLYE', (-0.985, ry(0.767)), 0.200, 0.040, branco, F_PRETA_IT)
        F.texto('TOUR DE CORSE', (-0.985, ry(0.682)), 0.420, 0.040, PRETO, F_PRETA_IT)
        F.texto('3', (-0.985, ry(0.492)), 0.134, 0.275, PRETO, F_PRETA)
        # porta traseira: o emblema grande
        F.colar(emb, (-1.643, ry(0.545)), 0.555, 0.420)
        # tampa do tanque (só à direita)
        if s > 0:
            F.ret(-2.560, -2.690, ry(0.742), ry(0.858), None, 0.016, (120, 30, 26), 0.003)
        saida[s] = F
    return saida


def folha_de_cima():
    F = Folha(-3.25, 0.82, -0.99, 0.99, False, False)
    emb = emblema_porta()
    for s in (-1, 1):
        # junta do capô com o para-lama
        F.linha([(0.645, s * Z_JUNTA_CAPO), (-0.385, s * Z_JUNTA_CAPO)], JUNTA, 0.004)
        # lâminas de saída de ar nos flancos do ressalto
        for k in range(6):
            x = -0.055 - 0.046 * k
            F.linha([(x, s * 0.205), (x - 0.010, s * 0.330)], (46, 48, 52), 0.011)
        F.texto('MICHELIN', (0.560, s * 0.440), 0.290, 0.044, PRETO, F_PRETA, girar=90, espaco=0.04)
        # pinos do capô
        for x in (0.540, -0.300):
            F.elipse((x, s * 0.585), 0.014, 0.014, (176, 178, 182), (60, 62, 66), 0.003)
    F.colar(emb, (0.170, 0.0), 0.500, 0.378, girar=90)
    F.colar(emb, (-1.480, 0.0), 0.620, 0.469, girar=90)
    return F


def folha_da_frente():
    F = Folha(-0.99, 0.99, 0.18, 1.62, True, True)
    F.texto('Fiat Lubrificanti', (0.0, ry(0.214)), 0.520, 0.030, PRETO, F_PRETA_IT)
    return F


def folha_de_tras():
    F = Folha(-0.99, 0.99, 0.18, 1.62, False, True)
    bb = bola_e_barra()
    emb = emblema_porta()
    for s in (-1, 1):
        F.texto('MICHELIN', (s * 0.410, ry(0.492)), 0.400, 0.056, PRETO, F_PRETA, espaco=0.04)
        F.colar(bb, (s * 0.420, ry(0.856)), 0.290, 0.0935)
        F.colar(emb, (s * 0.450, ry(0.728)), 0.160, 0.121)
    F.ret(-0.050, 0.050, ry(0.640), ry(0.668), PRETO, 0.006)
    return F


def pintar(nome, X, Y, Z, N, folhas, px):
    valido = ~(np.isnan(X) | np.isnan(Y) | np.isnan(Z))
    X = np.nan_to_num(X, nan=9.0)
    Y = np.nan_to_num(Y, nan=9.0)
    Z = np.nan_to_num(Z, nan=9.0)
    az = np.abs(Z)
    cor = np.empty(X.shape + (3,), np.float32)
    cor[:] = BRANCO
    peca = forma.peca_de(X, Y, Z)
    miolo, estufa, plf, plt, saia, asa = (peca == k for k in range(6))
    nx, ny, nz = N
    lado = (np.abs(nz) > 0.38) & (az > 0.60) & ~estufa & ~asa

    # capô e alto dos para-lamas dianteiros: vermelho da junta do capô para fora; para dentro
    # dela as faixas, largas no pé do para-brisa e fechando para o canto do bico
    cima = (ny > 0.30) & ~estufa & ~asa & (X > forma.X_CAPO - 0.05) & (X < 0.70) & (az > 0.30) & (Y > forma.Y_PCH[1] + 0.03)
    sobre(cor, cima * acima(az, Z_JUNTA_CAPO, px), VERMELHO)
    u = (Z_JUNTA_CAPO - az) / np.maximum(Z_JUNTA_CAPO - borda_capo(X), 1e-3)     # 0 na junta, 1 na beira de dentro
    pu = px / 0.12
    for (u0, u1), c in zip(((0.0, 0.30), (0.30, 0.47), (0.47, 0.60), (0.60, 0.90), (0.90, 1.0)), COR_FAIXA):
        sobre(cor, cima * entre(u, u0, u1, pu), c)

    # lateral: vermelho acima da primeira curva (até a cintura) e as cinco faixas abaixo dela
    yb = [f(X) for f in FAIXAS]
    fx = lado & (X < 0.70) & (X > -2.63)
    sobre(cor, fx * acima(Y, yb[0], px), VERMELHO)
    for k, c in enumerate(COR_FAIXA):
        sobre(cor, fx * entre(Y, yb[k + 1], yb[k], px), c)

    # coluna traseira e lateral atrás da porta: diagonais que descem do teto até o para-choque
    Yc = np.minimum(Y, ry(1.34))
    d0, w = diag(Yc), passo_diag(Yc)
    sd = (d0 - X) / w
    atras = ((lado & (X < forma.X_PORTA[2])) | (estufa & (X < -1.90))) & (Y > forma.Y_PCHT[1] + 0.004)
    psd = px / np.maximum(w, 1e-3)
    sobre(cor, atras * acima(sd, 0.0, psd), BRANCO)
    for k, c in enumerate(COR_FAIXA):
        sobre(cor, atras * entre(sd, k, k + 1.0, psd), c)
    # na estufa o vermelho tem largura certa (coluna e teto) e à frente dele vêm outras cinco faixas (só no teto)
    na_estufa = estufa & (X < -1.90)
    fr = (X - d0 - LARG_VERM_COLUNA) / 0.022
    sobre(cor, na_estufa * entre(X - d0, 0.0, LARG_VERM_COLUNA, px), VERMELHO)
    for k, c in enumerate(COR_FAIXA):
        sobre(cor, (na_estufa & (ny > 0.55)) * entre(fr, k, k + 1.0, px / 0.022), c)
    # frestas da saída de ar da coluna, por cima do vermelho
    for k in range(3):
        sobre(cor, (na_estufa & (np.abs(nz) > 0.5) & (Y > ry(1.00)) & (Y < ry(1.17))) * entre(X - d0, 0.030 + 0.020 * k, 0.036 + 0.020 * k, px), (96, 16, 14))

    # para-choque traseiro e soleiras brancos
    sobre(cor, (plt & (Y < forma.Y_PCHT[1] + 0.004) & (X < -2.80)) | saia, BRANCO)

    # frisos pretos em volta dos vidros: quadros das portas e coluna do meio, borracha do
    # para-brisa e do vidro de trás
    v = forma.vidro(X, Y, Z)
    de_lado = (az > 0.50) & (X < -0.50) & (X > -2.45)
    quadro = estufa | (miolo & (Y > forma.CINTURA - 0.02))
    sobre(cor, (quadro & de_lado) * (1 - acima(v, 0.026, px)), PRETO)
    sobre(cor, (quadro & ~de_lado) * (1 - acima(v, 0.012, px)), PRETO)
    sobre(cor, (estufa & de_lado & (np.abs(nz) > 0.5) & (Y > forma.CINTURA) & (Y < ry(1.262))) * entre(X, -1.562, -1.430, px), PRETO)

    # folhas de decalques, cada uma só onde a superfície olha para o lado dela
    def colar(F, a, b, m):
        rgb, alfa = F.amostrar(a, b)
        alfa = alfa * m
        cor[:] = cor * (1 - alfa[..., None]) + rgb * 255.0 * m[..., None]

    lateral = (np.abs(nz) > 0.30) & (az > 0.60) & ~estufa
    colar(folhas['lado'][-1], X, Y, (lateral & (Z < 0)).astype(np.float32))
    colar(folhas['lado'][1], X, Y, (lateral & (Z > 0)).astype(np.float32))
    colar(folhas['cima'], X, Z, ((ny > 0.30) & ~asa).astype(np.float32))
    colar(folhas['frente'], Z, Y, ((nx > 0.35) & (X > 0.60)).astype(np.float32))
    colar(folhas['tras'], Z, Y, ((nx < -0.35) & (X < -2.90) & ~estufa).astype(np.float32))

    # poeira de estrada de terra embaixo
    p = (np.clip((ry(0.40) - Y) / 0.28, 0, 1) ** 1.5 * 0.26)[..., None]
    cor[:] = cor * (1 - p) + np.array([150, 128, 98], np.float32) * p

    img = np.clip(cor + 0.5, 0, 255).astype(np.uint8)
    # fora da silhueta: repete a cor do texel pintado mais próximo (evita emendas claras)
    if not valido.all() and valido.any():
        idx = ndimage.distance_transform_edt(~valido, return_distances=False, return_indices=True)
        img = img[idx[0], idx[1]]
    return img


def pintar_asa(atlas):
    """As duas faces do aerofólio: brancas com o nome da equipe em azul-marinho. No atlas a ponta
    de trás da lâmina fica em cima; a face de cima se lê pela frente do carro e a de baixo, por trás."""
    S = gerar.S_ASA
    g = glifo('MARTINI RACING', F_PRETA_IT, tam=260, espaco=0.02)
    lw, lh = int(1.02 * S), int(0.105 * S)
    g = g.resize((lw, lh), Image.LANCZOS)
    for nome in ('asa', 'asa2'):
        c0, l0, c1, l1 = gerar.REGIOES[nome]
        reg = Image.new('RGB', (c1 - c0, l1 - l0), BRANCO)
        cx = (c1 - c0) / 2
        cl = (0.20 - forma.ASA_CORDA * 0.52) * S          # meio da corda
        reg.paste(Image.new('RGB', g.size, MARINHO), (int(cx - lw / 2), int(cl - lh / 2)), g)
        atlas[l0:l1, c0:c1] = np.asarray(reg)


def main():
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../imagens/delta.webp'
    pts = pontos_das_regioes()
    folhas = dict(lado=folhas_de_lado(), cima=folha_de_cima(), frente=folha_da_frente(), tras=folha_de_tras())
    atlas = np.empty((A, A, 3), np.uint8)
    atlas[:] = BRANCO
    px = dict(esq=1 / gerar.S_LADO, dir=1 / gerar.S_LADO, topo=1 / gerar.S_TOPO, frente=1 / gerar.S_PONTA, tras=1 / gerar.S_PONTA)
    for nome, (c0, l0, c1, l1) in gerar.REGIOES.items():
        if nome not in pts:
            continue
        X, Y, Z, N = pts[nome]
        atlas[l0:l1, c0:c1] = pintar(nome, X, Y, Z, N, folhas, px[nome])
    pintar_asa(atlas)
    img = Image.fromarray(atlas)
    if saida.endswith('.png'):
        img.save(saida)
    else:
        img.save(saida, 'WEBP', quality=90, method=6)
    print('ok', saida)


if __name__ == '__main__':
    main()
