"""Forma do Audi Sport quattro S1 E2 (1985) como campo de distância.

Coordenadas de perfil do jogo: X a partir do eixo dianteiro (frente +), Y do chão,
Z para a direita, em metros. Medidas da ficha: 4,24 x 1,86 x 1,344 m, entre-eixos
2,224 m, bitolas 1,465 / 1,502 m, pneus 18/68-16 (raio 0,34 m).

O que dá a cara do carro:
- para-lamas quadrados (o desenho do quattro) que vão do para-choque até a porta
  na frente e da porta até a traseira atrás, com a face de fora reta e um degrau
  em cima;
- estufa alta com para-brisa mais em pé que o do quattro comum, teto curto e
  coluna de trás larga (o Sport tem 32 cm a menos de entre-eixos, tirados na
  coluna do meio);
- bico do E2 comprido, com o defletor largo até os para-lamas e três bocas;
- asa traseira grande sobre a tampa do porta-malas, com placas laterais que
  descem até a carroceria (os radiadores ficam no porta-malas);
- saias laterais entre as rodas.

Funções vetorizadas: recebem arrays x, y, z (que se combinam por broadcast) e
devolvem a distância (negativa dentro).
"""
import numpy as np

ENTRE_EIXOS = 2.224
R_RODA = 0.34
FRENTE, TRAS = 1.065, -3.27          # bico do defletor e ponta da asa
TETO = 1.344
CINTURA = 0.945                       # base das janelas
LARG_PL = 0.930                       # meia largura nos para-lamas (1,86 m)
LARG_PORTA = 0.862                    # meia largura na porta


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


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


def retangulo2(px, py, x0, x1, y0, y1, r):
    """Retângulo de cantos redondos no plano (negativo dentro)."""
    cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - r, (y1 - y0) / 2 - r
    qx, qy = np.abs(px - cx) - hx, np.abs(py - cy) - hy
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - r


# ---------- vista lateral ----------
# parte de baixo: bico, capô, cintura, tampa do porta-malas, traseira e soleira
LATERAL_BAIXO = [
    (1.058, 0.150), (1.066, 0.300), (1.040, 0.455), (0.996, 0.500),   # defletor
    (0.978, 0.715), (0.940, 0.742),                                    # faixa dos faróis e beira do capô
    (0.50, 0.784), (0.0, 0.824), (-0.40, 0.858), (-0.545, 0.878),      # capô
    (-0.590, 0.900), (-0.640, CINTURA),                                # base do para-brisa
    (-2.55, CINTURA + 0.010), (-2.70, 0.992), (-3.06, 1.004),          # cintura e tampa do porta-malas
    (-3.150, 0.990), (-3.188, 0.930), (-3.198, 0.560), (-3.185, 0.270),  # traseira
    (-3.080, 0.232), (-2.60, 0.250), (-1.80, 0.245), (-0.45, 0.245),   # soleira
    (0.45, 0.225), (0.90, 0.170),
]
# estufa: para-brisa a 44 graus, teto curto, vidro de trás inclinado
LATERAL_CIMA = [
    (-0.565, 0.875), (-0.598, 0.912), (-1.005, 1.312), (-1.085, 1.336), (-1.45, TETO),
    (-1.860, 1.337), (-1.945, 1.316), (-2.620, 1.010), (-2.680, 0.900),
]

# para-lamas: contorno de lado (o degrau de cima fica em Y_topo)
PL_FRENTE = [(0.955, 0.205), (0.968, 0.700), (0.935, 0.752), (-0.435, 0.800), (-0.495, 0.792), (-0.510, 0.225)]
PL_TRAS = [(-1.700, 0.245), (-1.685, 0.840), (-1.645, 0.868), (-3.050, 0.890), (-3.150, 0.875), (-3.180, 0.800), (-3.188, 0.275)]


def meia_largura_planta(x):
    """Meia largura da carroceria sem os para-lamas, vista de cima."""
    w = np.full(np.shape(x), LARG_PORTA)
    w = w - 0.085 * np.clip((x - 0.70) / 0.30, 0, 1) ** 2          # bico arredonda
    w = w - 0.060 * np.clip((-x - 2.95) / 0.25, 0, 1) ** 2         # traseira arredonda
    return w


def recuo_secao(y):
    """Quanto a lateral entra conforme a altura (ombro em cima, soleira embaixo)."""
    ombro = 0.030 * np.clip((y - 0.82) / 0.13, 0, 1) ** 2
    soleira = 0.040 * np.clip((0.36 - y) / 0.12, 0, 1) ** 2
    return ombro + soleira


def meia_largura_estufa(x, y):
    t = np.clip((y - CINTURA) / (TETO - CINTURA), 0, 1)
    w = 0.812 - 0.150 * t - 0.045 * t * t                           # janelas caem para dentro
    # cantos da estufa arredondados na planta (perto do para-brisa e do vidro de trás)
    w = w - 0.055 * np.clip((x + 0.92) / 0.40, 0, 1) * t
    w = w - 0.050 * np.clip((-x - 2.1) / 0.50, 0, 1) * t
    return w


def cilindro_roda(x, y, z, xc):
    """Caixa de roda: cilindro em volta da roda, só do lado de fora (|z| > 0,43)."""
    cil = np.sqrt((x - xc) ** 2 + (y - R_RODA) ** 2) - (R_RODA + 0.060)
    return smax(cil, 0.43 - np.abs(z), 0.01)


BOCAS = [  # (z centro, meia largura, y centro, meia altura): bocas do defletor
    (0.0, 0.36, 0.305, 0.080),
    (0.655, 0.150, 0.300, 0.070),
    (-0.655, 0.150, 0.300, 0.070),
]


def boca(x, y, z, b):
    zc, hz, yc, hy = b
    return caixa(x, y, z, (1.09, yc, zc), (0.085, hy, hz), 0.02)


def para_lama(x, y, az, contorno, larg, y_degrau):
    """Para-lama quadrado: perfil de lado puxado até `larg`, com o degrau de cima
    descendo 2,5 cm para fora (a 'prateleira' do quattro)."""
    perfil = poligono(x, y, contorno)
    fora = az - larg
    # prateleira: de |z| = larg - 0.085 (na altura do degrau) até larg (2,5 cm abaixo)
    prateleira = (y - y_degrau) + (az - (larg - 0.085)) * (0.025 / 0.085)
    dentro = 0.42 - az
    pl = smax(smax(perfil, fora, 0.018), prateleira * 0.96, 0.012)
    return smax(pl, dentro, 0.02)


def y_degrau_frente(x):
    return 0.752 + (0.795 - 0.752) * np.clip((0.93 - x) / 1.40, 0, 1)


def y_degrau_tras(x):
    return 0.868 + 0.020 * np.clip((-x - 1.65) / 1.4, 0, 1)


def carroceria(x, y, z):
    az = np.abs(z)
    # parte de baixo
    lat = poligono(x, y, LATERAL_BAIXO)
    planta = az - (meia_largura_planta(x) - recuo_secao(y))
    baixo = smax(lat, planta, 0.030)
    # estufa
    lat2 = poligono(x, y, LATERAL_CIMA)
    sec2 = az - meia_largura_estufa(x, y)
    cima = smax(lat2, sec2, 0.040)
    corpo = smin(baixo, cima, 0.015)
    # para-lamas quadrados
    plf = para_lama(x, y, az, PL_FRENTE, LARG_PL, y_degrau_frente(x))
    plt = para_lama(x, y, az, PL_TRAS, LARG_PL, y_degrau_tras(x))
    # cantos arredondados na planta (frente do para-lama dianteiro e fim do traseiro)
    plf = smax(plf, np.sqrt(np.maximum(x - 0.83, 0) ** 2 + np.maximum(az - (LARG_PL - 0.13), 0) ** 2) - 0.13, 0.01)
    plt = smax(plt, np.sqrt(np.maximum(-x - 3.06, 0) ** 2 + np.maximum(az - (LARG_PL - 0.12), 0) ** 2) - 0.12, 0.01)
    corpo = smin(corpo, np.minimum(plf, plt), 0.012)
    # defletor dianteiro do E2: largo até os para-lamas, lábio de baixo para a frente
    defl = poligono(x, y, [(1.058, 0.150), (1.066, 0.300), (1.040, 0.455), (0.996, 0.500), (0.80, 0.50), (0.80, 0.15)])
    defl = smax(defl, az - LARG_PL + 0.004, 0.02)
    defl = smax(defl, np.sqrt(np.maximum(x - 0.90, 0) ** 2 + np.maximum(az - (LARG_PL - 0.16), 0) ** 2) - 0.16, 0.01)
    corpo = smin(corpo, defl, 0.015)
    # saias laterais entre as rodas
    saia = caixa(x, y, z, (-1.105, 0.262, 0.0), (0.585, 0.040, 0.900), 0.018)
    corpo = smin(corpo, saia, 0.015)
    # caixas de roda
    for xc in (0.0, -ENTRE_EIXOS):
        corpo = smax(corpo, -cilindro_roda(x, y, z, xc), 0.010)
    # bocas do defletor (rebaixos de 7 cm)
    for b in BOCAS:
        corpo = smax(corpo, -boca(x, y, z, b), 0.008)
    # asa traseira: plano largo levemente inclinado e placas laterais até a carroceria
    t = np.clip((-x - 2.86) / 0.41, 0, 1)
    plano = caixa(x, y - 0.040 * t, z, (-3.065, 1.140, 0.0), (0.205, 0.021, 0.852), 0.012)
    placas = np.inf
    for zc in (-0.866, 0.866):
        placa = poligono(x, y, [(-2.74, 0.860), (-2.86, 1.120), (-2.95, 1.205), (-3.285, 1.215), (-3.285, 1.120), (-3.17, 0.860)])
        placa = smax(placa, np.abs(z - zc) - 0.009, 0.004)
        placas = np.minimum(placas, placa)
    corpo = smin(corpo, np.minimum(plano, placas), 0.010)
    return corpo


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


JANELA_PORTA = [(-0.700, 0.968), (-1.740, 0.968), (-1.740, 1.284), (-1.075, 1.286)]
JANELA_TRAS = [(-1.810, 0.968), (-2.330, 0.968), (-1.995, 1.272), (-1.810, 1.274)]


def vidro(x, y, z):
    az = np.abs(z)
    lado = np.minimum(_poli_convexo(x, y, JANELA_PORTA[::-1], 0.018), _poli_convexo(x, y, JANELA_TRAS[::-1], 0.015))
    lado = np.maximum(lado, 0.50 - az)
    w = meia_largura_estufa(x, y)
    frente = _suave_max([az - (w - 0.080), y - 1.292, 0.930 - y, -1.6 - x], 0.012)
    tras = _suave_max([az - (w - 0.112), y - 1.296, 1.030 - y, x + 1.95, -2.585 - x], 0.012)
    return np.minimum(lado, np.minimum(frente, tras))


# Aberturas na frente e na traseira. No jogo estas faces não são desenhadas: no
# lugar entram peças com profundidade (carcaça, refletor e lente dos faróis e das
# lanternas, grade com as argolas), montadas em js/modelo_quattro.js com estas
# mesmas medidas.
FAROL = (0.245, 0.720, 0.552, 0.688)       # |z| de dentro e de fora, y de baixo e de cima
GRADE = (0.225, 0.552, 0.688)              # meia largura, y de baixo e de cima
LANTERNA = (0.340, 0.752, 0.745, 0.900)
PAINEL_TRAS = (0.318, 0.745, 0.900)


def farol(x, y, z):
    az = np.abs(z)
    f = np.minimum(retangulo2(az, y, FAROL[0], FAROL[1], FAROL[2], FAROL[3], 0.012),
                   retangulo2(az, y, -0.30, GRADE[0], GRADE[1], GRADE[2], 0.010))
    return np.maximum(f, 0.90 - x)


def lanterna(x, y, z):
    az = np.abs(z)
    f = np.minimum(retangulo2(az, y, LANTERNA[0], LANTERNA[1], LANTERNA[2], LANTERNA[3], 0.012),
                   retangulo2(az, y, -0.30, PAINEL_TRAS[0], PAINEL_TRAS[1], PAINEL_TRAS[2], 0.010))
    return np.maximum(f, x + 3.10)


def fundo(x, y, z, n):
    """Peças escuras: assoalho, caixas de roda e o fundo das bocas (por triângulo)."""
    az = np.abs(z)
    baixo = (n[:, 1] < -0.35) & (y < 0.32)
    roda = np.zeros(len(x), bool)
    for xc in (0.0, -ENTRE_EIXOS):
        roda |= (np.abs(cilindro_roda(x, y, z, xc)) < 0.010) & (az > 0.425) & (az < LARG_PL - 0.004)
    bocas = np.zeros(len(x), bool)
    for b in BOCAS:
        bocas |= (boca(x, y, z, b) < 0.006) & (x < 1.05)
    return baixo | roda | bocas
