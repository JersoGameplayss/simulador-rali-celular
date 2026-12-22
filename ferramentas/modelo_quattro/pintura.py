"""Pintura do Audi Sport quattro S1 E2: atlas de 2048 x 2048 com as vistas planas
usadas pelo UV da malha (lados, topo, frente, traseira).

Para cada texel acha-se o ponto da carroceria que ele cobre (pela grade do campo
de distância, a 1 cm) e a cor sai de camadas: base branca, frisos pretos em volta
dos vidros (pelo campo dos vidros), juntas das portas, capô e tampa, faixas
vermelha, dourada e preta nas laterais, faixa preta dos faróis, bocas do
defletor, painel preto entre as lanternas; depois os letreiros e as lentes.

A pintura segue o estilo branco da equipe de fábrica da Audi Sport em 1985, mas é
uma interpretação (sem patrocinadores).

Uso: python pintura.py [saida.webp]
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import forma
import gerar

A = gerar.ATLAS
BRANCO = (238, 238, 233)
PRETO = (15, 15, 17)
JUNTA = (70, 72, 76)
VERMELHO = (190, 16, 34)
OURO = (196, 154, 48)
PRATA = (196, 199, 204)
FONTE_IT = '/usr/share/fonts/truetype/freefont/FreeSansBoldOblique.ttf'
FONTE = '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'


# ---------- onde cada texel cai na carroceria ----------
def primeira(vol, coords, eixo, reverso):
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
    xs, ys, zs, vol = gerar.campo_grade()
    mapas = {
        'esq': primeira(vol, zs, 2, False), 'dir': primeira(vol, zs, 2, True),
        'topo': primeira(vol, ys, 1, True),
        'frente': primeira(vol, xs, 0, True), 'tras': primeira(vol, xs, 0, False),
    }
    pts = {}
    for nome, (c0, l0, c1, l1) in gerar.REGIOES.items():
        cc, ll = np.meshgrid(np.arange(c0, c1) + 0.5, np.arange(l0, l1) + 0.5)
        if nome == 'esq':
            X, Y = 1.10 - cc / gerar.S_LADO, 1.40 - ll / gerar.S_LADO
            Z = amostrar(mapas['esq'], xs, ys, X, Y)
        elif nome == 'dir':
            X, Y = cc / gerar.S_LADO - 3.30, 1.40 - (ll - 520) / gerar.S_LADO
            Z = amostrar(mapas['dir'], xs, ys, X, Y)
        elif nome == 'topo':
            X, Z = cc / gerar.S_TOPO - 3.30, (ll - 1040) / gerar.S_TOPO - 0.98
            Y = amostrar(mapas['topo'], xs, zs, X, Z)
        elif nome == 'frente':
            Z, Y = 0.98 - cc / gerar.S_PONTA, 0.80 - (ll - 1712) / gerar.S_PONTA
            X = amostrar(mapas['frente'], ys, zs, Y, Z)
        elif nome == 'tras':
            Z, Y = (cc - 600) / gerar.S_PONTA - 0.98, 1.25 - (ll - 1712) / gerar.S_PONTA
            X = amostrar(mapas['tras'], ys, zs, Y, Z)
        else:   # asa vista de cima
            X, Z = -2.70 - (ll - 1712) / gerar.S_TOPO, (cc - 1200) / gerar.S_TOPO - 0.98
            Y = amostrar(mapas['topo'], xs, zs, X, Z)
        pts[nome] = (X, Y, Z)
    return pts


# ---------- camadas de cor ----------
def faixa(img, m, cor):
    img[m] = cor


def linha(v, alvo, meia=0.0016):
    return np.abs(v - alvo) < meia


def pintar_regiao(nome, X, Y, Z):
    h, w = X.shape
    img = np.empty((h, w, 3), np.uint8)
    img[:] = BRANCO
    valido = ~(np.isnan(X) | np.isnan(Y) | np.isnan(Z))
    X = np.nan_to_num(X, nan=9.0)
    Y = np.nan_to_num(Y, nan=9.0)
    Z = np.nan_to_num(Z, nan=9.0)
    az = np.abs(Z)
    lado = nome in ('esq', 'dir')
    if lado:
        # faixas da lateral (de baixo para cima: preta, vermelha, dourada), do bico à traseira
        faixa(img, (Y > 0.452) & (Y < 0.462), PRETO)
        faixa(img, (Y > 0.468) & (Y < 0.540), VERMELHO)
        faixa(img, (Y > 0.548) & (Y < 0.562), OURO)
        # saias pretas e soleira
        faixa(img, (Y < 0.304) & (X < -0.52) & (X > -1.70), PRETO)
        # juntas da porta e maçaneta
        faixa(img, linha(X, -0.523) & (Y > 0.30) & (Y < 0.945), JUNTA)
        faixa(img, linha(X, -1.716) & (Y > 0.30) & (Y < 0.958), JUNTA)
        faixa(img, (X > -1.575) & (X < -1.455) & (Y > 0.862) & (Y < 0.884), PRETO)
        faixa(img, (X > -1.570) & (X < -1.460) & (Y > 0.879) & (Y < 0.882), (120, 122, 126))
        # coluna do meio preta
        faixa(img, (X < -1.736) & (X > -1.814) & (Y > 0.950) & (Y < 1.300), PRETO)
        # bocal de combustível no para-lama de trás (lado direito)
        if nome == 'dir':
            faixa(img, (X + 2.80) ** 2 + (Y - 0.80) ** 2 < 0.045 ** 2, (205, 206, 204))
            faixa(img, np.abs(np.hypot(X + 2.80, Y - 0.80) - 0.045) < 0.0018, JUNTA)
    if nome == 'topo':
        # juntas do capô e da tampa do porta-malas
        faixa(img, linha(az, 0.780) & (X > -0.49) & (X < 0.935), JUNTA)
        faixa(img, linha(X, -0.490) & (az < 0.780), JUNTA)
        faixa(img, linha(az, 0.705) & (X < -2.64) & (X > -3.15), JUNTA)
        faixa(img, linha(X, -2.640) & (az < 0.705), JUNTA)
        # entrada de ar dos radiadores na tampa, sob a asa
        faixa(img, (X < -2.74) & (X > -2.98) & (az < 0.62), (24, 24, 26))
        for k in range(12):
            faixa(img, linha(X, -2.75 - k * 0.02, 0.003) & (az < 0.60), (58, 59, 62))
        # placa do rali no capô
        faixa(img, (X > 0.48) & (X < 0.80) & (az < 0.25), (250, 250, 248))
        borda = ((X > 0.48) & (X < 0.80) & (az < 0.25)) & ~((X > 0.495) & (X < 0.785) & (az < 0.235))
        faixa(img, borda, VERMELHO)
    if nome == 'frente':
        # faixa preta dos faróis e da grade
        faixa(img, (Y > 0.508) & (Y < 0.712) & (az < 0.79), PRETO)
        # bocas do defletor: fundo preto com tela
        for zc, hz, yc, hy in forma.BOCAS:
            m = (np.abs(Z - zc) < hz - 0.004) & (np.abs(Y - yc) < hy - 0.004)
            faixa(img, m, (12, 12, 13))
            tela = m & ((np.mod(Z * 90 + Y * 90, 1) < 0.22) | (np.mod(Z * 90 - Y * 90, 1) < 0.22))
            faixa(img, tela, (44, 45, 48))
        faixa(img, Y < 0.168, PRETO)
    if nome == 'tras':
        # painel preto entre as lanternas, para-choque de baixo e junta da tampa
        faixa(img, (Y > 0.722) & (Y < 0.918) & (az < 0.345), PRETO)
        for k in range(8):
            faixa(img, linha(Y, 0.738 + k * 0.022, 0.0035) & (az < 0.33), (44, 45, 48))
        faixa(img, (Y < 0.330), PRETO)
        faixa(img, linha(Y, 0.928) & (az < 0.705), JUNTA)
        # faixas continuam na traseira, cortadas pela placa
        placa = (az < 0.26) & (Y > 0.40) & (Y < 0.53)
        faixa(img, (Y > 0.452) & (Y < 0.462) & ~placa, PRETO)
        faixa(img, (Y > 0.468) & (Y < 0.540) & ~placa, VERMELHO)
        faixa(img, (Y > 0.548) & (Y < 0.562) & ~placa, OURO)
        faixa(img, placa, (248, 248, 246))
        faixa(img, placa & ~((az < 0.25) & (Y > 0.41) & (Y < 0.52)), PRETO)
    if nome == 'asa':
        faixa(img, X < -3.250, PRETO)                     # borda de fuga
        faixa(img, (X < -2.875) & (X > -2.882), VERMELHO)
        img[~valido] = BRANCO
        return img
    # frisos pretos em volta dos vidros (o vidro mesmo é outra peça)
    v = forma.vidro(X, Y, Z)
    faixa(img, (v < 0.015) & (Y > 0.93) & (Y < 1.33), PRETO)
    # poeira de estrada de terra embaixo
    if nome != 'topo':
        p = np.clip((0.42 - Y) / 0.30, 0, 1) ** 1.5 * 0.30
        img[:] = (img * (1 - p[..., None]) + np.array([150, 128, 98]) * p[..., None]).astype(np.uint8)
    img[~valido] = BRANCO
    return img


# ---------- letreiros e lentes (desenhados por cima) ----------
def texto(img, txt, centro, alt, cor, fonte=FONTE_IT, girar=0, esticar=1.0):
    f = ImageFont.truetype(fonte, int(alt * 1.35))
    x0, y0, x1, y1 = f.getbbox(txt)
    cam = Image.new('L', (x1 - x0 + 8, y1 - y0 + 8), 0)
    ImageDraw.Draw(cam).text((4 - x0, 4 - y0), txt, font=f, fill=255)
    if esticar != 1.0:
        cam = cam.resize((int(cam.width * esticar), cam.height), Image.LANCZOS)
    if girar:
        cam = cam.rotate(girar, expand=True, resample=Image.BICUBIC)
    cx, cy = centro
    img.paste(Image.new('RGB', cam.size, cor), (int(cx - cam.width / 2), int(cy - cam.height / 2)), cam)


def argolas(d, cx, cy, r, cor, larg):
    """As quatro argolas (desenho simples)."""
    passo = r * 1.42
    for k in range(4):
        x = cx + (k - 1.5) * passo
        d.ellipse([x - r, cy - r, x + r, cy + r], outline=cor, width=larg)


def px_esq(X, Y):
    return (1.10 - X) * gerar.S_LADO, (1.40 - Y) * gerar.S_LADO


def px_dir(X, Y):
    return (X + 3.30) * gerar.S_LADO, 520 + (1.40 - Y) * gerar.S_LADO


def px_frente(Z, Y):
    return (0.98 - Z) * gerar.S_PONTA, 1712 + (0.80 - Y) * gerar.S_PONTA


def px_tras(Z, Y):
    return 600 + (Z + 0.98) * gerar.S_PONTA, 1712 + (1.25 - Y) * gerar.S_PONTA


def px_topo(X, Z):
    return (X + 3.30) * gerar.S_TOPO, 1040 + (Z + 0.98) * gerar.S_TOPO


def detalhes(img):
    d = ImageDraw.Draw(img)
    S = gerar.S_LADO
    for px in (px_esq, px_dir):
        texto(img, 'quattro', px(-1.11, 0.655), 0.095 * S, PRETO, esticar=1.05)
        texto(img, 'AUDI SPORT', px(-2.90, 0.665), 0.050 * S, PRETO, FONTE)
        texto(img, 'quattro', px(-3.07, 1.160), 0.060 * S, VERMELHO)   # placa da asa
        cx, cy = px(0.66, 0.640)
        argolas(d, cx, cy, 0.022 * S, PRETO, 3)
    # frente: argolas na grade, letreiro no defletor
    cx, cy = px_frente(0.0, 0.615)
    argolas(d, cx, cy, 0.034 * gerar.S_PONTA, PRATA, 3)
    texto(img, 'AUDI SPORT', px_frente(0.0, 0.428), 0.040 * gerar.S_PONTA, PRETO, FONTE)
    # traseira: argolas no painel preto e letreiro
    cx, cy = px_tras(0.0, 0.822)
    argolas(d, cx, cy, 0.036 * gerar.S_PONTA, PRATA, 3)
    texto(img, 'quattro', px_tras(0.0, 0.640), 0.075 * gerar.S_PONTA, PRETO)
    texto(img, 'AUDI SPORT', px_tras(0.0, 0.468), 0.036 * gerar.S_PONTA, PRETO, FONTE)
    # placa do capô (lida de frente para o carro)
    texto(img, 'RALI', px_topo(0.70, 0.0), 0.070 * gerar.S_TOPO, VERMELHO, FONTE, girar=90)
    texto(img, '1', px_topo(0.57, 0.0), 0.095 * gerar.S_TOPO, PRETO, FONTE, girar=90)
    # asa: letreiro em cima do plano, lido de trás
    texto(img, 'AUDI SPORT', (1200 + 0.98 * gerar.S_TOPO, 1712 + 0.36 * gerar.S_TOPO), 0.10 * gerar.S_TOPO, PRETO, FONTE)
    # faróis: refletores retangulares com lente estriada
    for s in (-1, 1):
        for z0, z1 in ((0.255, 0.475), (0.500, 0.770)):
            c0, l0 = px_frente(s * z1 if s > 0 else -z0, 0.688)
            c1, l1 = px_frente(s * z0 if s > 0 else -z1, 0.552)
            c0, c1 = min(c0, c1), max(c0, c1)
            d.rectangle([c0, l0, c1, l1], fill=(150, 154, 160))
            m = 5
            d.rectangle([c0 + m, l0 + m, c1 - m, l1 - m], fill=(222, 226, 230))
            cx, cy, rr = (c0 + c1) / 2, (l0 + l1) / 2, min(c1 - c0, l1 - l0) * 0.32
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(250, 250, 246))
            d.ellipse([cx - rr * 0.35, cy - rr * 0.35, cx + rr * 0.35, cy + rr * 0.35], fill=(170, 172, 176))
            for k in range(int(c0) + 8, int(c1) - 4, 7):
                d.line([k, l0 + m, k, l1 - m], fill=(196, 200, 206), width=1)
    # lanternas: lente vermelha estriada, pisca âmbar por fora, ré branca por dentro
    for s in (-1, 1):
        c0, l0 = px_tras(s * 0.335 if s > 0 else -0.835, 0.905)
        c1, l1 = px_tras(s * 0.835 if s > 0 else -0.335, 0.735)
        d.rectangle([c0, l0, c1, l1], fill=(120, 8, 12))
        larg = c1 - c0
        if s > 0:
            ambar, branca = (c1 - larg * 0.24, c1), (c0, c0 + larg * 0.12)
        else:
            ambar, branca = (c0, c0 + larg * 0.24), (c1 - larg * 0.12, c1)
        d.rectangle([ambar[0], l0, ambar[1], l1], fill=(196, 104, 14))
        d.rectangle([branca[0], l0, branca[1], l1], fill=(214, 214, 210))
        for k in range(int(l0) + 4, int(l1), 6):
            d.line([c0, k, c1, k], fill=(0, 0, 0), width=1)
        d.rectangle([c0, l0, c1, l1], outline=(30, 30, 32), width=2)


def main():
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../imagens/quattro.webp'
    pts = pontos_das_regioes()
    atlas = np.empty((A, A, 3), np.uint8)
    atlas[:] = BRANCO
    for nome, (c0, l0, c1, l1) in gerar.REGIOES.items():
        X, Y, Z = pts[nome]
        atlas[l0:l1, c0:c1] = pintar_regiao(nome, X, Y, Z)
    img = Image.fromarray(atlas)
    detalhes(img)
    img = img.filter(ImageFilter.SMOOTH)
    img.save(saida, 'WEBP', quality=90, method=6)
    print('ok', saida)


if __name__ == '__main__':
    main()
