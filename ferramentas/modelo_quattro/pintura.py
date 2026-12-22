"""Pintura do Audi Sport quattro S1 E2: atlas de 2048 x 2048 com as vistas planas
usadas pelo UV da malha (lados, topo, frente, traseira e asa).

A pintura é a da equipe de fábrica de 1985 (amarelo e branco), medida nas mesmas
fotos de estúdio que deram a forma: faixa amarela na cintura e embaixo, miolo
branco com filetes, faixa preta rebitada na beira dos para-lamas dianteiros,
alto dos para-lamas amarelo, máscara preta dos faróis, para-choque amarelo,
listras diagonais laranja, cinza e marrom nos cantos do capô e nas colunas de
trás, número 5 e os letreiros. Os nomes dos patrocinadores entram em letra
comum e o emblema da equipe é simplificado.

Como se pinta: para cada texel acha-se o ponto da carroceria que ele cobre (pela
grade do campo de distância, a 1 cm), e a cor sai de regras no espaço do carro
(em que peça o ponto está e a que altura) mais folhas de decalques projetadas de
lado, de cima, de frente e de trás. Assim a mesma tinta cai igual nas vistas que
se encontram numa quina.

Uso: python pintura.py [saida.webp]
Precisa de numpy, scipy e Pillow, e das fontes Inter e Caladea do sistema.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

import forma
import gerar

A = gerar.ATLAS
BRANCO = (236, 236, 230)
AMARELO = (245, 199, 18)
PRETO = (18, 18, 20)
LARANJA = (228, 76, 24)
CINZA = (178, 178, 180)
MARROM = (66, 46, 46)
ROSA = (224, 122, 98)
VINHO = (146, 40, 30)
VERMELHO = (202, 24, 32)
OURO = (184, 156, 96)
AZUL = (22, 72, 168)
CREME = (232, 222, 188)
JUNTA = (92, 94, 98)
PRATA = (190, 192, 196)
INTER = '/usr/share/fonts/opentype/inter/Inter-'
F_PRETA, F_PRETA_IT = INTER + 'Black.otf', INTER + 'BlackItalic.otf'
F_NEGRITO, F_NEGRITO_IT = INTER + 'Bold.otf', INTER + 'BoldItalic.otf'
F_MEDIA, F_MEDIA_IT = INTER + 'SemiBold.otf', INTER + 'MediumItalic.otf'
F_SERIFA = '/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf'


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
        'topo': primeira(sem_asa, ys, 1, True), 'asa': primeira(vol, ys, 1, True),
        'frente': primeira(vol, xs, 0, True), 'tras': primeira(vol, xs, 0, False),
    }
    SL, ST, SP = gerar.S_LADO, gerar.S_TOPO, gerar.S_PONTA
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
        else:   # asa vista de cima
            Z, X = (cc - 1200) / ST - 0.98, gerar.X_ASA - (ll - 1712) / ST
            Y = amostrar(mapas[nome], xs, zs, X, Z)
            gl, gc = np.gradient(np.nan_to_num(Y, nan=0.0))
            n = np.stack([gl * ST, np.ones_like(Y), -gc * ST])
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


def emblema(tam=900):
    """Emblema da equipe, simplificado: triângulo vermelho com filetes dourados, base oval,
    coroa e as letras. Proporção 0,50 x 0,48 (largura x altura)."""
    W, H = tam, int(tam * 0.96)
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    u = W / 0.50

    def p(x, y):
        return x * u, H - y * u

    def elip(cx, cy, rx, ry, cor):
        (a, b), (c, e) = p(cx - rx, cy + ry), p(cx + rx, cy - ry)
        d.ellipse([a, b, c, e], fill=cor)

    d.polygon([p(0.012, 0.085), p(0.488, 0.085), p(0.25, 0.415)], fill=OURO + (255,))
    d.polygon([p(0.045, 0.085), p(0.455, 0.085), p(0.25, 0.372)], fill=(244, 240, 226, 255))
    d.polygon([p(0.062, 0.085), p(0.438, 0.085), p(0.25, 0.350)], fill=VERMELHO + (255,))
    elip(0.25, 0.066, 0.25, 0.066, VERMELHO + (255,))
    elip(0.25, 0.066, 0.232, 0.052, (244, 240, 226, 255))
    elip(0.25, 0.066, 0.224, 0.046, VERMELHO + (255,))
    # coroa
    for dx, r in ((-0.045, 0.026), (0.045, 0.026), (0.0, 0.034)):
        elip(0.25 + dx, 0.430, r, r, VERMELHO + (255,))
    d.rectangle([*p(0.185, 0.412), *p(0.315, 0.394)], fill=OURO + (255,))
    elip(0.25, 0.470, 0.009, 0.009, OURO + (255,))
    # letras
    g = glifo('HB', F_SERIFA, tam=300)
    lw, lh = int(0.235 * u), int(0.170 * u)
    g = g.resize((lw, lh), Image.LANCZOS)
    borda = g.filter(ImageFilter.MaxFilter(2 * max(1, int(0.004 * u)) + 1))
    cx, cy = p(0.25, 0.212)
    for m, cor in ((borda, PRETO), (g, (248, 246, 240))):
        im.paste(Image.new('RGBA', m.size, cor + (255,)), (int(cx - lw / 2), int(cy - lh / 2)), m)
    return im


def bandeira(cores):
    """Cruz nórdica: (fundo, cruz)."""
    im = Image.new('RGBA', (180, 110), cores[0] + (255,))
    d = ImageDraw.Draw(im)
    d.rectangle([50, 0, 80, 110], fill=cores[1] + (255,))
    d.rectangle([0, 40, 180, 70], fill=cores[1] + (255,))
    return im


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


def letreiro_quattro(alt_x=110):
    """O letreiro da lateral: letras largas de cantos redondos em traço vazado (contorno
    preto, miolo amarelo), desenhadas por caminhos. Altura-x de 100 unidades."""
    u = alt_x / 100.0
    W, G, asc, desc, r = 250, 46, 22, 36, 42
    fora, dentro = 36, 18
    larguras = dict(q=W, u=W, a=W, t=176, r=176, o=W)
    txt = 'quattro'
    total = sum(larguras[c] for c in txt) + G * (len(txt) - 1)
    m = fora
    im = Image.new('RGBA', (int((total + 2 * m) * u), int((100 + asc + desc + 2 * m) * u)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    caminhos = []
    x = 0
    for c in txt:
        w = larguras[c]
        if c == 'q':
            caminhos.append(arredondar([(x, 0), (x + w, 0), (x + w, 100), (x, 100)], r, True))
            caminhos.append([(x + w, 50), (x + w, 100 + desc)])
        elif c == 'u':
            caminhos.append(arredondar([(x, 0), (x, 100), (x + w, 100), (x + w, 0)], r, False))
        elif c == 'a':
            caminhos.append(arredondar([(x, 0), (x + w, 0), (x + w, 100), (x, 100)], r, True))
            caminhos.append([(x + w, 45), (x + w, 100)])
        elif c == 't':
            caminhos.append(arredondar([(x + 58, -asc), (x + 58, 100), (x + w, 100)], r, False))
            caminhos.append([(x, 0), (x + w, 0)])
        elif c == 'r':
            caminhos.append(arredondar([(x, 100), (x, 0), (x + w, 0)], r, False))
        else:
            caminhos.append(arredondar([(x, 0), (x + w, 0), (x + w, 100), (x, 100)], r, True))
        x += w + G
    for larg, cor in ((fora, PRETO), (dentro, AMARELO)):
        for cam in caminhos:
            pts = [((px + m) * u, (py + asc + m) * u) for px, py in cam]
            d.line(pts, fill=cor + (255,), width=int(larg * u), joint='curve')
            raio = larg * u / 2
            for (cx, cy) in (pts[0], pts[-1]):
                d.ellipse([cx - raio, cy - raio, cx + raio, cy + raio], fill=cor + (255,))
    return im.crop(im.getbbox())


def tela(larg, alt, passo=9, fundo=(52, 54, 58), fio=(168, 170, 174)):
    """Tela metálica (furos escuros entre fios claros), já no tamanho da folha: o passo de
    9 mm dá uns três texels do atlas por furo, sem moiré."""
    im = Image.new('RGBA', (larg, alt), fio + (255,))
    d = ImageDraw.Draw(im)
    for j, y in enumerate(range(0, alt + passo, passo)):
        for x in range(-(passo // 2) * (j % 2), larg + passo, passo):
            d.ellipse([x + 1, y + 1, x + passo - 3, y + passo - 3], fill=fundo + (255,))
    return im


# curvas da pintura no para-lama dianteiro (medidas na foto de lado)
BANDA_BAIXO = forma.curva([(0.966, 0.285), (0.932, 0.309), (0.784, 0.416), (0.684, 0.490), (0.584, 0.579), (0.485, 0.650),
                           (0.385, 0.694), (0.291, 0.723), (0.180, 0.760), (-0.255, 0.762)])
X_FIM_BANDA = -0.245


def linha_baixo(X):
    """Alto da faixa amarela de baixo: reta até a frente da roda, depois desce até o lábio."""
    return 0.484 - 0.331 * np.maximum(X - 0.42, 0)


def folhas_de_lado():
    """Uma folha para cada lado (vista de fora: os letreiros se leem direito nos dois)."""
    saida = {}
    em = emblema()
    quattro = letreiro_quattro()
    for s in (-1, 1):
        F = Folha(-3.25, 1.02, 0.18, 1.46, s < 0, True)
        # juntas da porta
        for x in forma.X_PORTA:
            F.linha([(x, 0.392), (x, 0.947)], JUNTA, 0.004)
        F.linha([(forma.X_PORTA[0], 0.392), (forma.X_PORTA[1], 0.392)], JUNTA, 0.004)
        # maçaneta e fechadura
        F.ret(-1.607, -1.588, 0.655, 0.715, PRETO, 0.006)
        F.elipse((-1.596, 0.757), 0.009, 0.009, PRETO)
        # número e emblemas
        F.texto('5', (-0.735, 0.625), 0.132, 0.220, PRETO, F_PRETA)
        F.colar(em, (-1.300, 0.650), 0.500, 0.480)
        F.colar(em, (0.585, 0.455), 0.290, 0.278)
        # pneus, bancos, turbo, rolamentos, amortecedores
        # (um pouco acima e atrás do que na foto: as caixas de roda do modelo são maiores, para a suspensão de terra)
        F.texto('MICHELIN', (-0.305, 0.733), 0.290, 0.036, PRETO, F_PRETA, espaco=0.06)
        F.texto('MICHELIN', (-2.200, 0.767), 0.300, 0.034, PRETO, F_PRETA, espaco=0.06)
        F.texto('RECARO', (-2.760, 0.760), 0.300, 0.050, PRETO, F_MEDIA)
        F.poligono([(-2.640, 0.648), (-2.690, 0.648), (-2.665, 0.698)], PRETO)
        F.poligono([(-2.650, 0.654), (-2.680, 0.654), (-2.665, 0.685)], BRANCO)
        F.texto('Turbolader', (-2.790, 0.697), 0.165, 0.027, PRETO, F_MEDIA_IT)
        F.ret(-2.910, -2.610, 0.525, 0.615, AZUL)
        F.texto('SKF', (-2.760, 0.570), 0.235, 0.056, (240, 242, 246), F_PRETA)
        for k, letra in enumerate('BOGE'):
            # em cada folha a leitura vai da esquerda de quem olha para a direita
            x0 = (-2.625 - k * 0.069) if s < 0 else (-2.890 + k * 0.069)
            xa, xb = (x0, x0 - 0.062) if s < 0 else (x0, x0 + 0.062)
            inc = 0.008 * (-1 if s < 0 else 1)
            F.poligono([(xa + inc, 0.910), (xb + inc, 0.910), (xb - inc, 0.866), (xa - inc, 0.866)], PRETO)
            F.texto(letra, ((xa + xb) / 2, 0.888), 0.034, 0.030, (240, 240, 236), F_PRETA)
        F.colar(quattro, (-2.063, 0.872), 0.650, 0.062)
        # tampa do tanque (só à esquerda)
        if s < 0:
            F.ret(-2.596, -2.413, 0.843, 0.948, None, 0.010, JUNTA, 0.003)
        # soleira
        F.texto('BOSCH', (-0.850, 0.335), 0.240, 0.025, PRETO, F_PRETA, espaco=0.10)
        F.texto('fuel injection', (-1.280, 0.333), 0.540, 0.031, PRETO, F_PRETA_IT)
        # tripulação e bandeiras
        F.texto('Hannu Mikkola', (-0.665, 0.858), 0.290, 0.028, PRETO, F_NEGRITO_IT)
        F.texto('Arne Hertz', (-0.628, 0.813), 0.215, 0.027, PRETO, F_NEGRITO_IT)
        F.colar(bandeira(((250, 250, 250), (0, 53, 128))), (-0.447, 0.853), 0.045, 0.027)
        F.colar(bandeira(((0, 106, 167), (254, 204, 2))), (-0.447, 0.809), 0.045, 0.027)
        # rebites da faixa preta e do lábio
        for x in np.arange(0.90, -0.23, -0.108):
            F.elipse((x, float(BANDA_BAIXO(x)) + 0.013), 0.0048, 0.0048, (74, 76, 80))
        for x in np.arange(0.84, -0.23, -0.216):
            F.elipse((x, float(forma.GUIA_FORA(x)) - 0.013), 0.0048, 0.0048, (74, 76, 80))
        for x in (0.955, 0.865, 0.755, 0.645, 0.530, 0.415):
            F.elipse((x, 0.290), 0.0055, 0.0055, (60, 52, 30))
        F.linha([(0.966, 0.303), (0.400, 0.303)], (150, 120, 20), 0.003)
        # parafusos das orelhas e das placas da asa
        for p in ((-2.715, 1.268), (-2.830, 1.262), (-2.940, 1.268), (-2.995, 1.283), (-3.030, 1.312), (-3.048, 1.362)):
            F.elipse(p, 0.008, 0.008, (120, 122, 126))
        for p in ((-2.640, 1.130), (-2.800, 1.060), (-2.960, 1.040), (-3.020, 1.160), (-2.760, 1.215)):
            F.elipse(p, 0.006, 0.006, (150, 152, 156))
        saida[s] = F
    return saida


# listras diagonais do capô: X das beiras em função de |z| (medidas na foto de frente e na de lado)
def _l(z0, x0, z1, x1):
    return lambda z: x0 + (x1 - x0) * (z - z0) / (z1 - z0)


L0, L1 = _l(0.26, 0.05, 0.715, 0.37), _l(0.26, -0.05, 0.715, 0.25)
L2, L3 = _l(0.26, -0.25, 0.715, 0.03), _l(0.26, -0.39, 0.715, -0.33)


def folha_de_cima():
    F = Folha(-3.25, 1.02, -0.99, 0.99, False, False)
    zc = forma.Z_VINCO
    em = emblema()
    for s in (-1, 1):
        def q(a, za, b, zb):
            return [(a(za), s * za), (a(zb), s * zb), (b(zb), s * zb), (b(za), s * za)]
        F.poligono(q(L0, 0.255, L1, zc), LARANJA)
        F.poligono(q(L1, 0.400, L2, zc), CINZA)
        F.poligono(q(L2, 0.260, L3, zc), MARROM)
        # grelhas no pé do para-brisa
        F.ret(-0.260, -0.100, s * 0.140, s * 0.390, (150, 152, 156))
        for x in np.arange(-0.250, -0.105, 0.012):
            F.linha([(x, s * 0.146), (x, s * 0.384)], (84, 86, 90), 0.004)
        # juntas do capô
        F.linha([(0.745, s * 0.622), (0.320, s * 0.658), (-0.090, s * 0.692), (-0.415, s * 0.712)], JUNTA, 0.004)
        # telas em trapézio e emblemas
        F.malha([(0.515, s * 0.050), (0.515, s * 0.230), (0.293, s * 0.161), (0.293, s * 0.094)])
        F.colar(em, (0.400, s * 0.355), 0.190, 0.182, girar=90)
        # pinos do capô
        F.elipse((0.540, s * 0.570), 0.013, 0.013, (170, 172, 176), (60, 62, 66), 0.003)
        # alto dos para-lamas: de fora para dentro
        g = 180 if s < 0 else 0
        F.texto('Castrol', (0.530, s * 0.790), 0.250, 0.086, PRETO, F_PRETA_IT, girar=g)
        F.texto('Audi Sport', (0.150, s * 0.800), 0.310, 0.078, PRETO, F_NEGRITO, girar=g)
        # grelha de lâminas no ombro dos para-lamas traseiros
        F.ret(-2.916, -2.400, s * 0.742, s * 0.908, (44, 46, 50), 0.012, PRATA, 0.006)
        for z in np.arange(0.764, 0.900, 0.027):
            F.linha([(-2.900, s * z), (-2.416, s * z)], PRATA, 0.011)
        for x in np.arange(-2.850, -2.44, 0.066):
            F.linha([(x, s * 0.750), (x, s * 0.900)], PRATA, 0.005)
    F.linha([(-0.415, -0.712), (-0.415, 0.712)], JUNTA, 0.004)
    # telas do meio, placa, oval e a tela retangular do lado direito
    F.malha([(0.283, -0.067), (0.283, 0.067), (0.428, 0.0)])
    F.malha([(0.590, 0.215), (0.735, 0.215), (0.735, 0.420), (0.590, 0.420)])
    F.ret(0.170, 0.270, -0.258, 0.258, (244, 244, 240), 0.006, PRETO, 0.005)
    F.texto('IN-YN 31', (0.220, 0.0), 0.440, 0.068, PRETO, F_NEGRITO, girar=90, espaco=0.10)
    F.elipse((0.637, 0.0), 0.118, 0.197, VINHO)
    F.elipse((0.637, 0.0), 0.107, 0.186, None, (240, 238, 230), 0.004)
    F.texto('Audi', (0.637, 0.0), 0.255, 0.092, (244, 242, 236), F_PRETA, girar=90)
    F.elipse((0.638, 0.0), 0.013, 0.013, (170, 172, 176), (60, 62, 66), 0.003)
    # teto: oval e emblema (lidos de frente, como no capô)
    F.elipse((-1.250, 0.0), 0.105, 0.175, VINHO)
    F.elipse((-1.250, 0.0), 0.095, 0.165, None, (240, 238, 230), 0.004)
    F.texto('Audi', (-1.250, 0.0), 0.225, 0.082, (244, 242, 236), F_PRETA, girar=90)
    F.colar(em, (-1.620, 0.0), 0.220, 0.211, girar=90)
    return F


def folha_da_frente():
    F = Folha(-0.99, 0.99, 0.18, 1.46, True, True)
    F.texto('MICHELIN', (0.0, 0.398), 0.640, 0.062, PRETO, F_PRETA, espaco=0.06)
    em = emblema()
    for s in (-1, 1):
        F.colar(em, (s * 0.550, 0.395), 0.180, 0.172)
    return F


def folha_de_tras():
    F = Folha(-0.99, 0.99, 0.18, 1.46, False, True)
    # asa: filete amarelo e o nome da equipe na face de trás do plano de cima
    F.linha([(-0.640, 1.266), (0.640, 1.266)], AMARELO, 0.007)
    F.texto('HB Audi TEAM', (0.0, 1.216), 0.720, 0.052, PRETO, F_PRETA_IT)
    # caixa de baixo: placa e emblema
    F.ret(-0.580, -0.060, 0.990, 1.100, (244, 244, 240), 0.006, PRETO, 0.005)
    F.texto('IN-YN 31', (-0.320, 1.045), 0.440, 0.068, PRETO, F_NEGRITO, espaco=0.10)
    F.colar(emblema(), (0.360, 1.040), 0.150, 0.144)
    # para-choque: chapa furada e os dois fechos
    F.malha([(-0.585, 0.535), (0.585, 0.535), (0.585, 0.631), (-0.585, 0.631)], passo=11, fundo=(70, 72, 76), fio=(186, 188, 192))
    for z in (-0.110, 0.110):
        F.ret(z - 0.034, z + 0.034, 0.634, 0.656, PRETO, 0.005)
    return F


# ---------- regras de cor no espaço do carro ----------
def sobre(cor, m, c):
    a = np.asarray(m, np.float32)[..., None]
    cor *= 1 - a
    cor += a * np.asarray(c, np.float32)


def acima(v, v0, px):
    return np.clip((v - v0) / px + 0.5, 0, 1)


def entre(v, v0, v1, px):
    return acima(v, v0, px) * (1 - acima(v, v1, px))


def faixas_lado(cor, Y, m, px, alto, baixo):
    """Lateral onde m: amarelo acima de `alto` e abaixo de `baixo`, com os filetes."""
    sobre(cor, m * acima(Y, alto, px), AMARELO)
    sobre(cor, m * entre(Y, alto - 0.009, alto - 0.005, px), ROSA)
    sobre(cor, m * entre(Y, alto - 0.022, alto - 0.013, px), AMARELO)
    sobre(cor, m * entre(Y, baixo + 0.013, baixo + 0.022, px), AMARELO)
    sobre(cor, m * entre(Y, baixo + 0.005, baixo + 0.009, px), ROSA)
    sobre(cor, m * (1 - acima(Y, baixo, px)), AMARELO)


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

    # para-lamas dianteiros: alto amarelo, faixa preta na beira, branco e a faixa amarela de baixo
    gf = forma.GUIA_FORA(X)
    fora = plf & (Y < gf + 0.004) & (az > forma.larg_plf(X) - 0.020)     # face de fora; o resto é o alto e a rampa
    topo = plf & ~fora
    sobre(cor, topo * acima(Y, 0.682, px), AMARELO)
    sobre(cor, topo * entre(Y, 0.671, 0.676, px), ROSA)
    sobre(cor, topo * entre(Y, 0.657, 0.666, px), AMARELO)
    atras = X < X_FIM_BANDA
    lb = linha_baixo(X)
    faixas_lado(cor, Y, fora & atras, px, 0.800, 0.484)
    faixas_lado(cor, Y, fora & ~atras, px, 9.0, lb)
    # o lábio amarelo dá a volta no canto da frente (rampa e quina do para-lama), por baixo da faixa preta
    sobre(cor, (plf & ~fora) * (1 - acima(Y, 0.303, px)), AMARELO)
    sobre(cor, (fora & ~atras) * acima(Y, BANDA_BAIXO(X), px), PRETO)

    # portas e soleira
    porta = miolo & (X < -0.47) & (X > -1.66) & (az > 0.60)
    faixas_lado(cor, Y, porta, px, 0.800, 0.484)
    sobre(cor, saia, AMARELO)

    # para-lamas traseiros: as faixas sobem 1,2 cm; o ombro (em cima) fica branco
    faixas_lado(cor, Y, plt & (Y < 0.9535), px, 0.812, 0.496)

    # bico: máscara preta dos faróis, para-choque amarelo, defletor branco e o lábio amarelo
    bico = miolo & (X > 0.60) & (Y < 0.806)
    sobre(cor, bico * entre(Y, 0.624, 0.787, px), PRETO)
    sobre(cor, bico * entre(Y, 0.578, 0.624, px), AMARELO)
    sobre(cor, bico * (1 - acima(Y, 0.303, px)), AMARELO)

    # traseira: filete amarelo no alto do painel e a saia amarela embaixo do para-choque
    tras = miolo & (X < -2.40)
    sobre(cor, (tras & (X < -2.85)) * entre(Y, 0.915, 0.958, px), AMARELO)
    sobre(cor, tras * (1 - acima(Y, 0.505, px)), AMARELO)

    # estufa: listras diagonais nas colunas de trás e os frisos pretos dos vidros
    st = X + 0.52 * Y - 0.80 * az
    col = estufa & (X < -1.90) & (Y > 0.992) & (az > 0.25)
    sobre(cor, col * entre(st, -1.896, -1.766, px), LARANJA)
    sobre(cor, col * entre(st, -2.140, -1.896, px), CINZA)
    sobre(cor, col * entre(st, -2.510, -2.140, px), MARROM)
    v = forma.vidro(X, Y, Z)
    sobre(cor, ((estufa | miolo) & (Y > 0.940) & (X < -0.36)) * (1 - acima(v, 0.022, px)), PRETO)

    # asa: borda creme das orelhas
    orelha = forma.poligono(X, Y, forma.ORELHA)
    sobre(cor, (asa & (Y > 1.20) & (np.abs(az - forma.Z_PLACA) < 0.05) & (orelha < 0.015)) * acima(orelha, -0.028, px), CREME)

    # folhas de decalques, cada uma só onde a superfície olha para o lado dela
    def colar(F, a, b, m):
        rgb, alfa = F.amostrar(a, b)
        alfa = alfa * m
        cor[:] = cor * (1 - alfa[..., None]) + rgb * 255.0 * m[..., None]

    nx, ny, nz = N
    lateral = (np.abs(nz) > 0.30) & (az > 0.60) & ~estufa
    colar(folhas['lado'][-1], X, Y, (lateral & (Z < 0)).astype(np.float32))
    colar(folhas['lado'][1], X, Y, (lateral & (Z > 0)).astype(np.float32))
    colar(folhas['cima'], X, Z, ((ny > 0.30) & ~asa).astype(np.float32))
    colar(folhas['frente'], Z, Y, ((nx > 0.35) & miolo & (X > 0.78)).astype(np.float32))
    colar(folhas['tras'], Z, Y, ((nx < -0.35) & (X < -2.90) & (miolo | asa)).astype(np.float32))

    # poeira de estrada de terra embaixo
    p = (np.clip((0.44 - Y) / 0.28, 0, 1) ** 1.5 * 0.26)[..., None]
    cor[:] = cor * (1 - p) + np.array([150, 128, 98], np.float32) * p

    img = np.clip(cor + 0.5, 0, 255).astype(np.uint8)
    # fora da silhueta: repete a cor do texel pintado mais próximo (evita emendas claras)
    if not valido.all() and valido.any():
        idx = ndimage.distance_transform_edt(~valido, return_distances=False, return_indices=True)
        img = img[idx[0], idx[1]]
    return img


def main():
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../imagens/quattro.webp'
    pts = pontos_das_regioes()
    folhas = dict(lado=folhas_de_lado(), cima=folha_de_cima(), frente=folha_da_frente(), tras=folha_de_tras())
    atlas = np.empty((A, A, 3), np.uint8)
    atlas[:] = BRANCO
    px = dict(esq=1 / gerar.S_LADO, dir=1 / gerar.S_LADO, topo=1 / gerar.S_TOPO, asa=1 / gerar.S_TOPO,
              frente=1 / gerar.S_PONTA, tras=1 / gerar.S_PONTA)
    for nome, (c0, l0, c1, l1) in gerar.REGIOES.items():
        X, Y, Z, N = pts[nome]
        atlas[l0:l1, c0:c1] = pintar(nome, X, Y, Z, N, folhas, px[nome])
    img = Image.fromarray(atlas)
    if saida.endswith('.png'):
        img.save(saida)
    else:
        img.save(saida, 'WEBP', quality=90, method=6)
    print('ok', saida)


if __name__ == '__main__':
    main()
