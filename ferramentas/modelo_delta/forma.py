"""Forma do Lancia Delta HF Integrale Evoluzione (1992, Grupo A) como campo de distância.

Coordenadas de perfil do jogo: X a partir do eixo dianteiro (frente +), Y do chão,
Z para a direita, em metros.

Medidas da ficha de homologação A-5448 da FIA (1/1/1992): comprimento 3,900 m,
largura 1,770 m nos para-lamas da frente e 1,735 m nos de trás, entre-eixos
2,480 m, balanços de 765 mm na frente e 655 mm atrás. O perfil saiu de uma foto
de lado do carro de rua, com a escala dada pelo entre-eixos e a perspectiva
corrigida (câmera a 8,3 m, na altura de 0,62 m: o que está no meio do carro
aparece 9% menor do que o que está no plano das rodas; com essa correção o teto
dá 1,365 m, a altura de catálogo). O carro de terra anda 4,5 cm mais alto que o
de rua: o teto fica a 1,41 m.

O que dá a cara do carro:
- carroceria de dois volumes desenhada à régua: capô em cunha, para-brisa a 36
  graus, teto quase reto e a tampa traseira caindo a 31 graus da vertical;
- para-lamas em caixa: o da frente vai do para-choque até a porta, onde acaba
  numa face reta com a saída de ar; o de trás nasce numa rampa na porta traseira
  e vai até o para-choque;
- capô com o ressalto no meio, mais largo atrás;
- bico reto: grade no meio e dois faróis redondos de cada lado num vão preto;
- para-choque dianteiro alto, com a boca grande no meio e as grelhas embaixo;
- aerofólio no alto da tampa, levantado;
- saias entre as rodas.

Funções vetorizadas: recebem arrays x, y, z (que se combinam por broadcast) e
devolvem a distância (negativa dentro).
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

ENTRE_EIXOS = 2.480
R_RODA = 0.315
DY = 0.045                            # o carro de terra sobre o de rua (as alturas abaixo são as do de rua + DY)
FRENTE, TRAS = 0.765, -3.135
TETO = 1.365 + DY
TOPO = 1.485 + DY                     # ponta do aerofólio levantado
CINTURA = 0.905 + DY                  # base das janelas
LARG_PLF = 0.885                      # meia largura nos para-lamas da frente (1,77 m)
LARG_PL = 0.8675                      # meia largura nos para-lamas de trás (1,735 m)
LARG_PORTA = 0.805                    # meia largura na porta
Z_VINCO = 0.745                       # onde o capô vira para-lama
X_PORTA = (-0.455, -1.490, -2.455)    # juntas das portas (frente, coluna do meio, trás)
Y_ARCO, R_ARCO = 0.295 + DY, 0.352    # caixas de roda
X_ARCO = (0.0, -ENTRE_EIXOS)
X_CAPO = -0.400                       # pé do para-brisa nos cantos (fim do capô)


def r(y):
    return y + DY


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def degrau(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def curva(pts):
    """Curva suave e sem ondas (monótona entre os pontos) y(x); fora dos pontos repete a ponta."""
    pts = sorted(pts)
    xs = [p[0] for p in pts]
    f = PchipInterpolator(xs, [p[1] for p in pts])
    return lambda x: f(np.clip(x, xs[0], xs[-1]))


def poligono(px, py, pts):
    """Distância com sinal a um polígono fechado [(x, y), ...] (negativa dentro)."""
    pts = np.asarray(pts, dtype=np.float64)
    forma = np.broadcast(px, py).shape
    d = np.full(forma, np.inf)
    s = np.ones(forma)
    n = len(pts)
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        wx, wy = px - ax, py - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        dx, dy = wx - ex * t, wy - ey * t
        d = np.minimum(d, dx * dx + dy * dy)
        c1 = py >= ay
        c2 = py < by
        c3 = ex * wy > ey * wx
        m = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
        s = np.where(m, -s, s)
    return s * np.sqrt(d)


def caixa(x, y, z, c, h, r=0.0):
    qx = np.abs(x - c[0]) - (h[0] - r)
    qy = np.abs(y - c[1]) - (h[1] - r)
    qz = np.abs(z - c[2]) - (h[2] - r)
    fora = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
    dentro = np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0)
    return fora + dentro - r


def campo_altura(fn, x, y, az, h=0.004):
    """Distância (aproximada) a uma superfície dada pela altura fn(x, |z|): negativa embaixo."""
    a = fn(x, az)
    gx = (fn(x + h, az) - fn(x - h, az)) / (2 * h)
    gz = (fn(x, az + h) - fn(x, np.abs(az - h))) / (2 * h)
    return (y - a) / np.sqrt(1 + gx * gx + gz * gz)


def campo_frente(fn, x, y, az, h=0.004):
    """Distância (aproximada) a uma face dada por x = fn(y, |z|): negativa atrás dela."""
    a = fn(y, az)
    gy = (fn(y + h, az) - fn(y - h, az)) / (2 * h)
    gz = (fn(y, az + h) - fn(y, np.abs(az - h))) / (2 * h)
    return (x - a) / np.sqrt(1 + gy * gy + gz * gz)


# ---------- miolo: perfil no meio do carro ----------
# por baixo, de frente para trás: saia do para-choque, para-choque, degrau até o bico, bico; em
# cima manda o campo de altura (capô e cintura); atrás, o painel, o para-choque e o fundo
X_BICO = 0.672                        # face do bico (grade e faróis) no meio do carro, no pé
INCL_BICO = 0.050                     # o bico deita para trás: x = X_BICO - INCL_BICO * (y - pé)
RECUO_BICO, RECUO_PCH = 0.055, 0.060  # quanto o bico e o para-choque recuam do meio até |z| = 0,80 (planta abaulada)
Y_BICO = (r(0.520), r(0.700))         # pé e alto do bico
Y_PCH = (r(0.190), r(0.520))          # para-choque dianteiro
X_PAINEL, X_PARACHOQUE_T = -3.030, TRAS
Y_PCHT = (r(0.300), r(0.600))         # para-choque traseiro
PERFIL = [
    (0.700, r(0.190)), (0.752, r(0.215)), (FRENTE, r(0.262)), (FRENTE, r(0.500)), (0.748, r(0.520)),
    (X_BICO + 0.012, r(0.522)), (X_BICO, r(0.545)), (X_BICO - INCL_BICO * 0.18, r(0.700)),
    (0.640, r(1.10)), (-3.020, r(1.10)),
    (X_PAINEL, r(0.905)), (X_PAINEL, r(0.612)), (-3.050, r(0.600)), (TRAS - 0.004, r(0.592)), (TRAS, r(0.570)),
    (TRAS, r(0.385)), (-3.105, r(0.320)), (-3.02, r(0.295)),
    (-2.80, r(0.250)), (-2.20, r(0.205)), (-0.40, r(0.190)), (0.45, r(0.190)),
]

# capô: linha do meio da base (sem o ressalto), o vinco onde ele vira para-lama e o ressalto
# (o capô é abaulado de perfil: quase plano do para-brisa até o eixo e caindo cada vez mais para o bico;
# alturas da silhueta da foto de lado do carro de rua, corrigidas da perspectiva)
CAPO = curva([(0.70, r(0.696)), (0.665, r(0.698)), (0.60, r(0.708)), (0.50, r(0.730)), (0.40, r(0.763)), (0.30, r(0.794)), (0.20, r(0.818)),
              (0.10, r(0.835)), (0.0, r(0.848)), (-0.10, r(0.856)), (-0.20, r(0.862)), (-0.30, r(0.864)), (X_CAPO, r(0.864))])
VINCO = curva([(0.70, r(0.690)), (0.665, r(0.692)), (0.60, r(0.700)), (0.50, r(0.722)), (0.40, r(0.756)), (0.30, r(0.786)), (0.20, r(0.808)),
               (0.10, r(0.824)), (0.0, r(0.837)), (-0.10, r(0.845)), (-0.20, r(0.851)), (-0.30, r(0.853)), (X_CAPO, r(0.853)), (-0.47, r(0.858))])
RESSALTO = 0.024                      # altura do ressalto do capô
LARG_RESSALTO = curva([(0.64, 0.250), (0.30, 0.300), (-0.10, 0.345), (-0.36, 0.365)])   # meia largura dele


def topo_capo(x, az):
    base = VINCO(x) + (CAPO(x) - VINCO(x)) * (1 - np.clip(az / Z_VINCO, 0, 1) ** 2.2)
    res = RESSALTO * degrau((LARG_RESSALTO(x) - az) / 0.050 + 0.5) * degrau((0.655 - x) / 0.10) * degrau((x - X_CAPO + 0.02) / 0.06 + 0.4)
    return base + res


def topo_miolo(x, az):
    """Alto do miolo: capô na frente; daí para trás a cintura, com o ombro caindo um pouco para fora."""
    ombro = CINTURA - 0.012 * np.clip((az - 0.70) / 0.105, 0, 1) ** 2
    t = degrau((X_CAPO - x) / 0.07)
    return topo_capo(x, az) * (1 - t) + ombro * t


def larg_miolo(x, y):
    """Meia largura do miolo: 0,805 nas portas, afinando um pouco para o bico e para a traseira;
    a lateral entra na soleira."""
    w = LARG_PORTA - 0.028 * degrau((x + 0.05) / 0.70) - 0.020 * degrau((-x - 2.45) / 0.60)
    soleira = 0.030 * np.clip((r(0.34) - y) / 0.15, 0, 1) ** 2
    return w - soleira


def face_bico(y, az):
    """Face do bico: deita para trás e recua para os cantos (bico abaulado na planta)."""
    return X_BICO - INCL_BICO * (y - Y_BICO[0]) / (Y_BICO[1] - Y_BICO[0]) * 0.18 - RECUO_BICO * (az / 0.80) ** 2


def face_traseira(y, az):
    return X_PAINEL + 0.030 * (az / 0.80) ** 2.5


# ---------- estufa ----------
# perfil no meio do carro: para-brisa a 36 graus, teto e a tampa traseira
X_PB = (-0.345, -0.985)               # pé e alto do para-brisa no meio
Y_PB = (r(0.870), r(1.325))
X_TAMPA = (-2.317, -3.027)            # alto (dobradiça) e pé da tampa traseira
Y_TAMPA = (r(1.343), r(0.914))
LATERAL_CIMA = [
    (-0.300, r(0.800)), (X_PB[0], Y_PB[0]), (X_PB[1], Y_PB[1]), (-1.030, r(1.340)), (-1.100, r(1.349)), (-1.50, r(1.361)),
    (-1.95, TETO), (-2.20, r(1.360)), (-2.290, r(1.352)), (X_TAMPA[0], Y_TAMPA[0]),
    (X_TAMPA[1], Y_TAMPA[1]), (X_PAINEL, r(0.905)), (X_PAINEL, r(0.800)),
]
BASE_ESTUFA = curva([(-0.30, 0.740), (-0.47, 0.762), (-1.0, 0.776), (-1.6, 0.778), (-2.3, 0.772), (-2.8, 0.760), (-3.05, 0.748)])
QUEDA_ESTUFA = (0.150, 0.012)         # quanto a janela cai para dentro da cintura ao teto (linear e ao quadrado)
ABAULADO_TETO = 0.045                 # o teto é mais alto no meio do que nas calhas


def meia_largura_estufa(x, y):
    t = np.clip((y - CINTURA) / (TETO - CINTURA), 0, 1)
    return BASE_ESTUFA(x) - QUEDA_ESTUFA[0] * t - QUEDA_ESTUFA[1] * t * t


RECUO_PB, Z_RECUO = 0.085, 0.66


def recuo_parabrisa(x, az):
    """Quanto o para-brisa recua do meio para os cantos (vidro curvo na planta)."""
    return RECUO_PB * (az / Z_RECUO) ** 2 * degrau((x + 1.60) / 0.50)


def recuo_tampa(x, az):
    """A tampa traseira é um pouco abaulada na planta: os cantos ficam 2 cm à frente do meio."""
    return -0.020 * (az / 0.66) ** 2 * degrau((-x - 2.10) / 0.25)


def queda_teto(x, az):
    """O teto cai do meio para as calhas."""
    return ABAULADO_TETO * (az / 0.615) ** 2 * degrau((-x - 0.95) / 0.20) * degrau((x + 2.42) / 0.12)


# ---------- para-lamas dianteiros ----------
# caixa do para-choque até a porta; por cima, a altura vai do vinco do capô (guia de dentro)
# à beira de fora (guia de fora)
# (a quina de fora do ombro, lida na mesma foto: 3 a 4 cm abaixo do vinco do capô, sumindo no bico)
GUIA_FORA = curva([(-0.47, r(0.836)), (-0.30, r(0.822)), (-0.20, r(0.814)), (0.0, r(0.804)), (0.20, r(0.788)), (0.30, r(0.770)), (0.40, r(0.748)),
                   (0.50, r(0.718)), (0.62, r(0.690)), (0.70, r(0.675))])
X_FIM_PLF = -0.432                    # face de trás do para-lama dianteiro (a saída de ar fica nela)
PL_FRENTE = [(0.760, r(0.190)), (0.760, r(1.0)), (X_FIM_PLF, r(1.0)), (X_FIM_PLF, r(0.200)), (0.42, r(0.190))]


# Na planta, o para-lama e o para-choque afinam do arco da roda para a frente. Na foto do carro de
# fábrica visto de frente, a lateral do para-lama (com o adesivo grande) aparece mesmo do lado
# oposto ao da câmera; pela grade (77 cm de largura), o canto do para-choque fica a 0,75 m do meio
# do carro e o canto do bico, na altura dos faróis, a 0,71 m.
X_AFINA = (0.345, 0.725)
Z_CANTO_PCH, Z_CANTO_BICO = 0.752, 0.710
COS_AFINA = 0.93                      # deixa o campo da lateral inclinada perto de uma distância


def larg_frente(x, y):
    """Meia largura do para-lama dianteiro e do para-choque em cada X (acima do para-choque afina mais)."""
    t = np.clip((x - X_AFINA[0]) / (X_AFINA[1] - X_AFINA[0]), 0, 1.3)
    zc = Z_CANTO_PCH + (Z_CANTO_BICO - Z_CANTO_PCH) * degrau((y - Y_PCH[1]) / 0.016)
    return LARG_PLF - (LARG_PLF - zc) * t


def topo_plf(x, az):
    lf = larg_frente(x, 10.0)
    zv = np.minimum(Z_VINCO, lf - 0.050)            # o vinco do ombro fecha junto com o para-lama
    t = np.clip((az - zv) / (lf - zv), 0, 1)
    gi, go = VINCO(x), GUIA_FORA(x)
    return gi + (go - gi) * t ** 1.7


def planta_frente(x, az, y=0.0):
    """Contorno do para-choque visto de cima: a face abaulada e a lateral que afina, com o canto
    arredondado (negativo dentro)."""
    xf = FRENTE - RECUO_PCH * (az / 0.80) ** 2
    return smax(x - xf, (az - larg_frente(x, y)) * COS_AFINA, 0.050)


def planta_bico(x, y, az):
    """Ponta do para-lama acima do para-choque: acompanha a face do bico e dobra para a lateral
    que afina (negativo dentro)."""
    xf = face_bico(y, np.minimum(az, 0.80))
    return smax(x - xf, (az - larg_frente(x, y)) * COS_AFINA, 0.035)


# ---------- para-lamas traseiros ----------
X_RAMPA = (-2.030, -2.150)            # a caixa nasce numa rampa na porta de trás
PL_TRAS = [(-1.95, r(0.200)), (-1.95, r(1.0)), (-3.115, r(1.0)), (-3.115, r(0.385)), (-3.085, r(0.320)), (-3.00, r(0.295)), (-2.80, r(0.250)), (-2.20, r(0.205))]
Y_OMBRO_T = r(0.722)


def topo_plt(x, az):
    """Alto da caixa de trás: quase plano, caindo um pouco para fora; atrás da roda desce até o
    alto do para-choque (as lanternas ficam livres no canto, acima dele)."""
    fim = (Y_OMBRO_T - Y_PCHT[1] - 0.004) * degrau((-2.80 - x) / 0.16)
    return Y_OMBRO_T - fim - 0.018 * np.clip((az - LARG_PORTA + 0.02) / 0.08, 0, 1) ** 1.5


def rampa_plt(x, az):
    """Plano inclinado onde a caixa de trás nasce (negativo atrás dele)."""
    return (x - X_RAMPA[0]) + (az - LARG_PORTA) * (X_RAMPA[0] - X_RAMPA[1]) / (LARG_PL - LARG_PORTA)


def planta_tras(x, az):
    xt = TRAS + 0.034 * (az / 0.80) ** 2
    rc = 0.10
    qx, qz = (xt + rc) - x, az - (LARG_PL - rc)
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(qx, qz), 0) - rc


def cilindro_roda(x, y, z, xc):
    """Caixa de roda: cilindro em volta da roda, só do lado de fora (|z| > 0,46)."""
    cil = np.sqrt((x - xc) ** 2 + (y - Y_ARCO) ** 2) - R_ARCO
    return smax(cil, 0.46 - np.abs(z), 0.01)


# ---------- aerofólio ----------
# lâmina levantada no alto da tampa, presa na dobradiça, com dois apoios
Z_ASA = 0.585
# Aerofólio regulável do Evoluzione, na posição levantada dos carros de fábrica: uma lâmina de
# 19 cm de corda presa pela frente na beira do teto e erguida a 42 graus, com dois apoios em
# triângulo por baixo, perto das pontas. As duas faces levam "MARTINI RACING".
ASA_P0 = (-2.296, r(1.358))            # beira da frente da face de cima
ASA_U = (-0.743, 0.669)                # direção da corda (para trás e para cima)
ASA_CORDA = 0.190
LAMINA = [(-2.290, r(1.340)), ASA_P0, (ASA_P0[0] + ASA_U[0] * ASA_CORDA, ASA_P0[1] + ASA_U[1] * ASA_CORDA),
          (-2.447, r(1.474)), (-2.336, r(1.336))]
APOIO = [(-2.340, r(1.330)), (-2.430, r(1.455)), (-2.478, r(1.240))]
Z_APOIO = (0.500, 0.011)              # onde ficam os apoios e a meia espessura deles


def asa(x, y, z):
    az = np.abs(z)
    lam = smax(poligono(x, y, LAMINA), az - Z_ASA, 0.008)
    ap = smax(poligono(x, y, APOIO), np.abs(az - Z_APOIO[0]) - Z_APOIO[1], 0.006)
    return np.minimum(lam, ap)


# ---------- rebaixos: faróis, grade, bocas do para-choque ----------
# O campo cava estes vãos (fundo escuro); no jogo entram neles as peças com profundidade
# (js/modelo_delta.js), com estas mesmas medidas.
# (larguras e alturas lidas na foto do carro de fábrica visto de frente, com a grade de 77 cm como régua)
FAROL = (0.392, 0.690, r(0.526), r(0.686))    # |z| de dentro e de fora, y de baixo e de cima do vão dos faróis
GRADE = (0.385, r(0.522), r(0.680))           # meia largura, y de baixo e de cima
BOCA = (0.345, r(0.356), r(0.470))            # boca grande do para-choque
GRELHA = (0.465, r(0.242), r(0.326))          # grelhas de baixo
BOCA_LADO = (0.390, 0.728, r(0.420), r(0.500))   # vãos do pisca e do farol auxiliar
TELA_CANTO = (0.480, 0.612, r(0.262), r(0.368))  # telas dos cantos de baixo
PLACA_T = (0.270, r(0.685), r(0.815))         # rebaixo da placa traseira
FUNDO_FAROL, FUNDO_GRADE, FUNDO_BOCA, FUNDO_GRELHA, FUNDO_LADO, FUNDO_TELA, FUNDO_PLACA = 0.070, 0.035, 0.060, 0.030, 0.035, 0.020, 0.012
# peças montadas por cima da malha: lanternas (|z| de dentro e de fora, y de baixo e de cima)
LANTERNA = (0.625, 0.800, r(0.622), r(0.880))
SALTO_LANTERNA = 0.006
SAIDA_PLF = (r(0.535), r(0.640))              # saída de ar preta na face de trás do para-lama dianteiro


def _vao(x, y, az, x0, x1, z0, z1, y0, y1, rr):
    return caixa(x, y, az, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), rr)


def rebaixos(x, y, z):
    """União dos vãos (negativo dentro)."""
    az = np.abs(z)
    xb = face_bico(y, az)
    xp = FRENTE - RECUO_PCH * (az / 0.80) ** 2
    v = _vao(x - xb, y, az, -FUNDO_FAROL, 0.3, FAROL[0], FAROL[1], FAROL[2], FAROL[3], 0.010)
    v = np.minimum(v, _vao(x - xb, y, az, -FUNDO_GRADE, 0.3, -GRADE[0], GRADE[0], GRADE[1], GRADE[2], 0.008))
    v = np.minimum(v, _vao(x - xp, y, az, -FUNDO_BOCA, 0.3, -BOCA[0], BOCA[0], BOCA[1], BOCA[2], 0.010))
    v = np.minimum(v, _vao(x - xp, y, az, -FUNDO_GRELHA, 0.3, -GRELHA[0], GRELHA[0], GRELHA[1], GRELHA[2], 0.010))
    v = np.minimum(v, _vao(x - xp, y, az, -FUNDO_LADO, 0.3, BOCA_LADO[0], BOCA_LADO[1], BOCA_LADO[2], BOCA_LADO[3], 0.008))
    v = np.minimum(v, _vao(x - xp, y, az, -FUNDO_TELA, 0.3, TELA_CANTO[0], TELA_CANTO[1], TELA_CANTO[2], TELA_CANTO[3], 0.006))
    xt = face_traseira(y, az)
    v = np.minimum(v, _vao(xt - x, y, az, -FUNDO_PLACA, 0.3, -PLACA_T[0], PLACA_T[0], PLACA_T[1], PLACA_T[2], 0.010))
    return v


def pecas(x, y, z):
    """Campos das peças antes de juntar: miolo, estufa, para-lamas dianteiros, traseiros e saias."""
    az = np.abs(z)
    # miolo: perfil do meio puxado até a meia largura, com o capô por cima, o bico e o painel
    # traseiro abaulados na planta e os cantos redondos
    miolo = smax(poligono(x, y, PERFIL), az - larg_miolo(x, y), 0.035)
    miolo = smax(miolo, campo_altura(topo_miolo, x, y, az), 0.022)
    acima_pch = degrau((y - Y_PCH[1]) / 0.012)
    miolo = smax(miolo, np.where(acima_pch > 0, campo_frente(face_bico, x, y, az) * acima_pch + (x - 5) * (1 - acima_pch), x - 5), 0.012)
    acima_pcht = degrau((y - Y_PCHT[1] - 0.004) / 0.012)
    miolo = smax(miolo, np.where(acima_pcht > 0, -campo_frente(face_traseira, x, y, az) * acima_pcht + (-5 - x) * (1 - acima_pcht), -5 - x), 0.012)
    miolo = smax(miolo, planta_frente(x, az + (LARG_PLF - LARG_PORTA) + 0.022), 0.02)
    miolo = smax(miolo, planta_tras(x, az + (LARG_PL - LARG_PORTA) + 0.018), 0.02)
    # estufa
    xe = x + recuo_parabrisa(x, az) + recuo_tampa(x, az)
    cima = smax(poligono(xe, y + queda_teto(x, az), LATERAL_CIMA), az - meia_largura_estufa(x, y), 0.040)
    # para-lama dianteiro: caixa até a meia largura, com o alto caindo do vinco para fora, e o
    # para-choque, que faz parte dela (os cantos são redondos na planta)
    plf = smax(poligono(x, y, PL_FRENTE), (az - larg_frente(x, y)) * COS_AFINA, 0.028)
    plf = smax(plf, campo_altura(topo_plf, x, y, az), 0.026)
    plf = smax(plf, planta_bico(x, y, az), 0.012)
    plf = np.maximum(plf, 0.62 - az)
    pch = smax(poligono(x, y, [(0.50, Y_PCH[0]), (0.50, Y_PCH[1]), (0.80, Y_PCH[1]), (0.80, Y_PCH[0])]), planta_frente(x, az), 0.022)
    plf = np.minimum(plf, pch)
    # para-lama traseiro: caixa que nasce na rampa da porta e vai até o para-choque
    plt = smax(poligono(x, y, PL_TRAS), az - LARG_PL, 0.024)
    plt = smax(plt, campo_altura(topo_plt, x, y, az), 0.022)
    plt = smax(plt, rampa_plt(x, az), 0.020)
    plt = smax(plt, planta_tras(x, az), 0.02)
    plt = np.maximum(plt, 0.62 - az)
    pcht = smax(poligono(x, y, [(-2.92, Y_PCHT[0] - 0.01), (-2.92, Y_PCHT[1]), (-3.20, Y_PCHT[1]), (-3.20, r(0.385)), (-3.105, r(0.320)), (-3.02, r(0.295))]),
                planta_tras(x, az), 0.020)
    plt = np.minimum(plt, pcht)
    # saia lateral entre as rodas
    saia = caixa(x, y, z, (-1.240, r(0.243), 0.0), (0.880, 0.056, 0.846), 0.016)
    saia = smax(saia, (y - r(0.292)) + 0.5 * (az - 0.830), 0.010)
    return miolo, cima, plf, plt, saia


def carroceria(x, y, z, com_asa=True, com_rebaixos=True):
    miolo, cima, plf, plt, saia = pecas(x, y, z)
    corpo = smin(miolo, cima, 0.014)
    corpo = smin(corpo, np.minimum(plf, plt), 0.010)
    corpo = smin(corpo, saia, 0.010)
    for xc in X_ARCO:
        corpo = smax(corpo, -cilindro_roda(x, y, z, xc), 0.012)
    if com_rebaixos:
        corpo = smax(corpo, -rebaixos(x, y, z), 0.004)
    if com_asa:
        corpo = smin(corpo, asa(x, y, z), 0.004)
    return corpo


def peca_de(x, y, z):
    """Peça em que cada ponto da superfície está (a de campo menor): 0 miolo, 1 estufa,
    2 para-lama dianteiro, 3 para-lama traseiro, 4 saia, 5 aerofólio. Serve à pintura."""
    campos = np.broadcast_arrays(*pecas(x, y, z), asa(x, y, z))
    return np.argmin(np.stack(campos), axis=0)


# ---------- regiões das peças (negativo dentro), avaliadas na superfície ----------
def _suave_max(ds, k=0.012):
    m = np.maximum.reduce(ds)
    return m + k * np.log(sum(np.exp((d - m) / k) for d in ds))


def _poli_convexo(px, py, pts, k=0.02):
    """Polígono convexo (sentido anti-horário) de cantos arredondados pelo máximo suave."""
    ds = []
    n = len(pts)
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        L = np.hypot(ex, ey)
        ds.append(((px - ax) * ey - (py - ay) * ex) / L)
    return _suave_max(ds, k)


# janelas das portas (a beira da frente corre junto da coluna; atrás, paralela à tampa)
JANELA_PORTA = [(-0.640, r(0.918)), (-1.452, r(0.918)), (-1.452, r(1.240)), (-1.040, r(1.240))]
JANELA_TRAS = [(-1.540, r(0.918)), (-2.372, r(0.918)), (-2.118, r(1.252)), (-1.540, r(1.252))]
PARABRISA = (0.045, r(0.905), r(1.300))       # moldura, y de baixo e de cima
VIDRO_TRAS = (0.075, r(0.975), r(1.285))


def vidro(x, y, z):
    az = np.abs(z)
    lado = np.minimum(_poli_convexo(x, y, JANELA_PORTA[::-1], 0.014), _poli_convexo(x, y, JANELA_TRAS[::-1], 0.014))
    lado = np.maximum(lado, 0.50 - az)
    w = meia_largura_estufa(x, y)
    frente = _suave_max([az - (w - PARABRISA[0]), y - PARABRISA[2], PARABRISA[1] - y, -1.30 - x], 0.012)
    tras = _suave_max([az - (w - VIDRO_TRAS[0]), y - VIDRO_TRAS[2], VIDRO_TRAS[1] - y, x + 2.22], 0.012)
    return np.minimum(lado, np.minimum(frente, tras))


def escuro(x, y, z):
    """Fundo dos rebaixos (negativo nas paredes e no fundo de cada vão, a partir de 3 mm da boca)."""
    return np.maximum(rebaixos(x, y, z) - 0.005, carroceria(x, y, z, com_asa=False, com_rebaixos=False) + 0.003)


def fundo(x, y, z, n):
    """Peças escuras: assoalho, caixas de roda e a face de trás do para-lama dianteiro (por triângulo)."""
    az = np.abs(z)
    baixo = (n[:, 1] < -0.35) & (y < r(0.24))
    roda = np.zeros(len(x), bool)
    for xc in X_ARCO:
        roda |= (np.abs(cilindro_roda(x, y, z, xc)) < 0.010) & (az > 0.455) & (az < LARG_PL - 0.006)
    return baixo | roda
