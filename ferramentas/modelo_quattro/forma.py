"""Forma do Audi Sport quattro S1 E2 (1985) como campo de distância.

Coordenadas de perfil do jogo: X a partir do eixo dianteiro (frente +), Y do chão,
Z para a direita, em metros.

As medidas saem de fotos de estúdio do carro de 1985 (lado, frente e traseira),
calibradas pelas rodas: o entre-eixos de 2,224 m dá a escala da foto de lado e o
teto fica em 1,344 m (a altura da ficha, que aqui vale para o carro de terra; na
foto ele está em trim de asfalto, 7 cm mais baixo). Largura de 1,86 m nos
para-lamas de trás e 1,78 m nos da frente.

O que dá a cara do carro:
- bico curto e quadrado: máscara preta dos faróis, para-choque, defletor
  inclinado para a frente e o lábio embaixo;
- para-lamas dianteiros em caixa, cortados em rampa na frente (a rampa sobe do
  canto do lábio até o alto do para-lama);
- estufa do Audi 80 com para-brisa a 36 graus e a traseira em rampa do teto até a
  ponta do carro;
- para-lamas traseiros em caixa da porta até a traseira, com a boca de entrada de
  ar virada para a frente e a saída no fim;
- asa: duas placas apoiadas na rampa traseira, cada uma com uma "orelha" em cima,
  um plano em cunha entre elas e uma caixa embaixo, sobre a tampa;
- saias laterais entre as rodas.

Funções vetorizadas: recebem arrays x, y, z (que se combinam por broadcast) e
devolvem a distância (negativa dentro).
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

ENTRE_EIXOS = 2.224
R_RODA = 0.34
FRENTE, TRAS = 0.970, -3.130         # lábio do defletor e ponta das orelhas da asa
TETO = 1.344
TOPO = 1.425                          # ponta das orelhas
CINTURA = 0.953                       # base das janelas
LARG_PLF = 0.890                      # meia largura nos para-lamas da frente
LARG_PL = 0.930                       # meia largura nos para-lamas de trás (1,86 m)
LARG_PORTA = 0.790                    # meia largura na porta
Z_VINCO = 0.715                       # onde o capô vira para-lama (lateral do bico)
X_PORTA = (-0.482, -1.626)            # juntas da porta
Y_ARCO, R_ARCO = 0.375, 0.365         # caixas de roda
X_ARCO = (0.0, -2.210)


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


def retangulo2(px, py, x0, x1, y0, y1, r):
    """Retângulo de cantos redondos no plano (negativo dentro)."""
    cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - r, (y1 - y0) / 2 - r
    qx, qy = np.abs(px - cx) - hx, np.abs(py - cy) - hy
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - r


def campo_altura(fn, x, y, az, h=0.004):
    """Distância (aproximada) a uma superfície dada pela altura fn(x, |z|): negativa embaixo."""
    a = fn(x, az)
    gx = (fn(x + h, az) - fn(x - h, az)) / (2 * h)
    gz = (fn(x, az + h) - fn(x, az - h)) / (2 * h)
    return (y - a) / np.sqrt(1 + gx * gx + gz * gz)


# ---------- miolo: perfil no meio do carro ----------
# de frente para trás por baixo: lábio, defletor, para-choque, máscara dos faróis; em cima
# quem manda é o campo de altura (capô e cintura); atrás, painel, para-choque e saia
PERFIL = [
    (0.968, 0.236), (0.968, 0.296), (0.952, 0.303),                    # lábio
    (0.826, 0.480),                                                    # defletor inclinado
    (0.824, 0.500), (0.824, 0.612), (0.816, 0.622),                    # para-choque
    (0.782, 0.626), (0.776, 0.800),                                    # máscara dos faróis
    (0.770, 1.050), (-2.937, 1.050),
    (-2.937, 0.668), (-2.965, 0.660), (-2.965, 0.512), (-2.955, 0.500), (-2.940, 0.486),   # painel e para-choque
    (-2.900, 0.441), (-2.800, 0.396), (-2.700, 0.365), (-2.600, 0.360), (-2.450, 0.330),   # saia de trás sobe
    (-1.860, 0.285), (-0.360, 0.285), (0.400, 0.245), (0.900, 0.236),
]
MASCARA = (0.80359, -0.03448)         # face da máscara: x = a + b.y
X_PARACHOQUE = 0.824
X_PAINEL, X_PARACHOQUE_T = -2.937, -2.965

# capô: linha do meio (a mais alta) e o vinco onde ele vira para-lama
CAPO = curva([(0.775, 0.800), (0.585, 0.850), (0.385, 0.884), (0.15, 0.912), (-0.013, 0.924), (-0.21, 0.936), (-0.47, CINTURA)])
VINCO = curva([(-0.47, 0.900), (-0.212, 0.879), (-0.033, 0.864), (0.172, 0.855), (0.365, 0.826), (0.485, 0.802), (0.64, 0.790), (0.78, 0.785)])


def topo_capo(x, az):
    queda = (CAPO(x) - VINCO(x)) * degrau((x + 0.47) / 0.22)       # o abaulado some no pé do para-brisa
    return CAPO(x) - queda * (az / Z_VINCO) ** 3


def topo_miolo(x, az):
    return np.where(x > -0.47, topo_capo(x, az), CINTURA)


def larg_miolo(x, y):
    """Meia largura do miolo: 0,73 no bico, 0,79 na porta, 0,78 na traseira; a lateral
    entra na cintura e na soleira."""
    w = 0.730 + 0.045 * degrau((0.55 - x) / 0.55) + 0.015 * degrau(-x / 0.47)
    w = w - 0.010 * degrau((-x - 2.30) / 0.65)
    cintura = 0.050 * np.clip((y - 0.70) / 0.253, 0, 1) ** 2
    soleira = 0.020 * np.clip((0.45 - y) / 0.15, 0, 1) ** 2
    return w - cintura - soleira


# ---------- estufa ----------
# para-brisa a 36 graus (no meio; nos cantos o vidro recua), teto e a rampa de trás até a ponta
LATERAL_CIMA = [
    (-0.380, 0.900), (-0.392, 0.955), (-0.935, 1.326), (-1.000, 1.339), (-1.45, TETO), (-1.90, 1.342),
    (-2.020, 1.338), (-2.136, 1.312), (-2.317, 1.246), (-2.400, 1.214), (-2.551, 1.155), (-2.638, 1.113),
    (-2.800, 1.040), (-2.898, 1.003), (-2.937, 0.990), (-2.937, 0.900),
]
BASE_ESTUFA = curva([(-0.38, 0.652), (-0.47, 0.665), (-1.0, 0.700), (-1.6, 0.715), (-2.3, 0.705), (-2.95, 0.690)])


def meia_largura_estufa(x, y):
    t = np.clip((y - CINTURA) / (TETO - CINTURA), 0, 1)
    return BASE_ESTUFA(x) - 0.155 * t - 0.020 * t * t               # janelas caem para dentro


def recuo_parabrisa(x, az):
    """Quanto o para-brisa recua do meio para os cantos (vidro curvo na planta)."""
    return 0.075 * (az / 0.62) ** 2 * degrau((x + 1.45) / 0.45)


# ---------- para-lamas dianteiros ----------
# altura de cima do para-lama junto ao bico (guia de dentro) e na face de fora (guia de
# fora, que é a beira de cima da faixa preta nas fotos): do vinco do capô até o lábio
GUIA_DENTRO = curva([(-0.47, 0.900), (-0.212, 0.879), (-0.033, 0.864), (0.172, 0.855), (0.365, 0.826), (0.485, 0.802),
                     (0.64, 0.790), (0.672, 0.772), (0.692, 0.690), (0.750, 0.580), (0.822, 0.480), (0.952, 0.303), (0.975, 0.230)])
GUIA_FORA = curva([(-0.47, 0.824), (0.0, 0.824), (0.182, 0.818), (0.290, 0.791), (0.384, 0.765), (0.483, 0.715), (0.582, 0.647),
                   (0.669, 0.579), (0.739, 0.526), (0.853, 0.442), (0.950, 0.366), (0.966, 0.300), (0.975, 0.220)])
PL_FRENTE = [(0.966, 0.232), (0.966, 1.0), (-0.465, 1.0), (-0.465, 0.285), (0.42, 0.232)]


def larg_plf(x):
    return LARG_PLF - 0.040 * degrau((x - 0.35) / 0.62)            # afina para o lábio (0,85)


def topo_plf(x, az):
    t = np.clip((az - Z_VINCO) / (larg_plf(x) - Z_VINCO), 0, 1)
    gi, go = GUIA_DENTRO(x), GUIA_FORA(x)
    return gi + (go - gi) * t ** 2.0


# ---------- para-lamas traseiros ----------
PL_TRAS = [(-1.55, 0.300), (-1.55, 1.05), (-2.968, 1.05), (-2.968, 0.512), (-2.955, 0.500), (-2.940, 0.486), (-2.900, 0.441),
           (-2.800, 0.396), (-2.700, 0.365), (-2.600, 0.360), (-2.450, 0.330), (-1.860, 0.290)]
X_FIM_PL = -2.968
ENTRADA = (-1.626, LARG_PORTA, 0.700, 0.714)      # ponto na junta da porta e a normal (x, |z|) da face da boca


def topo_plt(x, az):
    """Ombro do para-lama de trás: sobe da face de fora até o pé da estufa (onde fica a grelha)."""
    return 0.990 - 0.042 * np.clip((az - 0.70) / 0.23, 0, 1) ** 1.4


def plano_entrada(x, az):
    x0, z0, nx, nz = ENTRADA
    return nx * (x - x0) + nz * (az - z0)


def uv_entrada(x, az):
    """Coordenada ao longo da face da boca (0 na porta, 0,2 na beira de fora)."""
    x0, z0, nx, nz = ENTRADA
    return -nz * (x - x0) + nx * (az - z0)


def cilindro_roda(x, y, z, xc):
    """Caixa de roda: cilindro em volta da roda, só do lado de fora (|z| > 0,43)."""
    cil = np.sqrt((x - xc) ** 2 + (y - Y_ARCO) ** 2) - R_ARCO
    return smax(cil, 0.43 - np.abs(z), 0.01)


# ---------- asa ----------
Z_PLACA = 0.686
PLACA_ASA = [(-2.551, 1.161), (-2.572, 1.199), (-2.609, 1.235), (-2.651, 1.256), (-2.685, 1.267), (-3.055, 1.272),
             (-3.050, 1.199), (-3.029, 1.125), (-3.000, 1.047), (-2.969, 0.990), (-2.900, 0.970), (-2.600, 1.090)]
ORELHA = [(-2.688, 1.262), (-2.700, 1.296), (-2.714, 1.311), (-2.798, 1.335), (-2.898, 1.340), (-2.977, 1.361), (-3.029, 1.387),
          (-3.066, 1.413), (-3.097, 1.419), (-3.126, 1.400), (-3.118, 1.372), (-3.097, 1.324), (-3.055, 1.277), (-3.003, 1.246),
          (-2.924, 1.225), (-2.819, 1.214), (-2.740, 1.220), (-2.693, 1.246)]
ASA_CIMA = [(-2.600, 1.180), (-3.035, 1.287), (-3.030, 1.165), (-2.700, 1.165)]        # cunha: fina na frente, 12 cm atrás
ASA_BAIXO = [(-2.740, 1.125), (-2.985, 1.125), (-2.950, 0.940), (-2.700, 0.940)]       # caixa sobre a tampa (leva a placa)
LARG_CAIXA_ASA = 0.655


def asa(x, y, z):
    az = np.abs(z)
    placa = smax(poligono(x, y, PLACA_ASA), np.abs(az - Z_PLACA) - 0.011, 0.005)
    orelha = smax(poligono(x, y, ORELHA), np.abs(az - Z_PLACA) - 0.020, 0.012)
    cima = smax(poligono(x, y, ASA_CIMA), az - Z_PLACA, 0.006)
    baixo = smax(poligono(x, y, ASA_BAIXO), az - LARG_CAIXA_ASA, 0.012)
    return np.minimum(np.minimum(placa, orelha), np.minimum(cima, baixo))


# ---------- rebaixos: faróis, grade, bocas, saídas de ar ----------
# O campo cava estes vãos (fundo escuro); no jogo entram neles as peças com profundidade
# (js/detalhes_quattro.js), com estas mesmas medidas.
FAROL = (0.514, 0.673, 0.647, 0.753)         # |z| de dentro e de fora, y de baixo e de cima
GRADE = (0.445, 0.640, 0.760)                # meia largura, y de baixo e de cima
BOCA = (0.600, 0.497, 0.578)                 # boca do para-choque dianteiro
PISCA = (0.622, 0.716, 0.499, 0.581)
SAIDA = (0.012, 0.540, 0.722, 0.920)         # saídas de ar do painel traseiro
SAIDA_PL = (0.800, 0.915, 0.455, 0.870)      # saída no fim de cada para-lama traseiro
BOCA_PL = (0.016, 0.186, 0.411, 0.605, 0.622, 0.856, 0.27)   # boca do para-lama: u de dentro e de fora, y' de cada vão, inclinação
FUNDO_FAROL, FUNDO_GRADE, FUNDO_BOCA, FUNDO_PISCA, FUNDO_SAIDA, FUNDO_BOCA_PL = 0.075, 0.035, 0.050, 0.018, 0.052, 0.050
# peças montadas por cima da malha (não cavam nada): lanternas fumê nos cantos da traseira,
# na face do fim dos para-lamas (|z| de dentro e de fora, y de baixo e de cima) e quanto saltam;
# pinos do capô (x, z)
LANTERNA = (0.600, 0.785, 0.709, 0.924)
SALTO_LANTERNA = 0.032
PINOS_CAPO = [(0.638, 0.0), (0.540, -0.570), (0.540, 0.570)]


def _vao(x, y, az, x0, x1, z0, z1, y0, y1, r):
    return caixa(x, y, az, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), r)


def rebaixos(x, y, z):
    """União dos vãos (negativo dentro)."""
    az = np.abs(z)
    xm = MASCARA[0] + MASCARA[1] * 0.70
    v = _vao(x, y, az, xm - FUNDO_FAROL, 0.86, FAROL[0], FAROL[1], FAROL[2], FAROL[3], 0.008)
    v = np.minimum(v, _vao(x, y, az, xm - FUNDO_GRADE, 0.86, -GRADE[0], GRADE[0], GRADE[1], GRADE[2], 0.008))
    v = np.minimum(v, _vao(x, y, az, X_PARACHOQUE - FUNDO_BOCA, 0.86, -BOCA[0], BOCA[0], BOCA[1], BOCA[2], 0.010))
    v = np.minimum(v, _vao(x, y, az, X_PARACHOQUE - FUNDO_PISCA, 0.86, PISCA[0], PISCA[1], PISCA[2], PISCA[3], 0.006))
    v = np.minimum(v, _vao(x, y, az, -3.02, X_PAINEL + FUNDO_SAIDA, SAIDA[0], SAIDA[1], SAIDA[2], SAIDA[3], 0.028))
    v = np.minimum(v, _vao(x, y, az, -3.02, X_FIM_PL + FUNDO_SAIDA, SAIDA_PL[0], SAIDA_PL[1], SAIDA_PL[2], SAIDA_PL[3], 0.012))
    # boca do para-lama traseiro: dois vãos na face inclinada, de cima e de baixo
    s, u = plano_entrada(x, az), uv_entrada(x, az)
    u0, u1, a0, a1, b0, b1, incl = BOCA_PL
    yl = y + incl * u
    for y0, y1 in ((a0, a1), (b0, b1)):
        v = np.minimum(v, caixa(s, yl, u, (-FUNDO_BOCA_PL / 2 + 0.02, (y0 + y1) / 2, (u0 + u1) / 2),
                                (FUNDO_BOCA_PL / 2 + 0.02, (y1 - y0) / 2, (u1 - u0) / 2), 0.012))
    return v


def pecas(x, y, z):
    """Campos das peças antes de juntar: miolo, estufa, para-lamas dianteiros, traseiros e saias."""
    az = np.abs(z)
    # miolo: perfil do meio puxado até a meia largura, com o capô abaulado por cima
    miolo = smax(poligono(x, y, PERFIL), az - larg_miolo(x, y), 0.030)
    miolo = smax(miolo, campo_altura(topo_miolo, x, y, az), 0.020)
    # estufa
    cima = smax(poligono(x + recuo_parabrisa(x, az), y, LATERAL_CIMA), az - meia_largura_estufa(x, y), 0.045)
    # para-lama dianteiro: caixa até a meia largura, cortada pela rampa
    plf = smax(poligono(x, y, PL_FRENTE), az - larg_plf(x), 0.014)
    plf = smax(plf, campo_altura(topo_plf, x, y, az), 0.016)
    canto = np.sqrt(np.maximum(x - (0.966 - 0.07), 0) ** 2 + np.maximum(az - (larg_plf(x) - 0.07), 0) ** 2) - 0.07
    plf = np.maximum(smax(plf, canto, 0.01), 0.60 - az)
    # para-lama traseiro: caixa da boca de entrada até a traseira, com o ombro em cima
    plt = smax(poligono(x, y, PL_TRAS), az - LARG_PL, 0.014)
    plt = smax(plt, campo_altura(topo_plt, x, y, az), 0.014)
    plt = np.maximum(smax(plt, plano_entrada(x, az), 0.010), 0.60 - az)
    # saia lateral entre as rodas: frente afilada e o alto caindo para fora
    saia = caixa(x, y, z, (-1.100, 0.335, 0.0), (0.740, 0.050, 0.860), 0.014)
    saia = smax(saia, 0.508 * (x + 0.36) + 0.861 * (y - 0.320), 0.010)
    saia = smax(saia, (y - 0.385) + 0.36 * (az - LARG_PORTA), 0.010)
    return miolo, cima, plf, plt, saia


def carroceria(x, y, z, com_asa=True, com_rebaixos=True):
    miolo, cima, plf, plt, saia = pecas(x, y, z)
    corpo = smin(miolo, cima, 0.012)
    corpo = smin(corpo, np.minimum(plf, plt), 0.008)
    corpo = smin(corpo, saia, 0.010)
    # caixas de roda
    for xc in X_ARCO:
        corpo = smax(corpo, -cilindro_roda(x, y, z, xc), 0.010)
    if com_rebaixos:
        corpo = smax(corpo, -rebaixos(x, y, z), 0.004)
    if com_asa:
        corpo = smin(corpo, asa(x, y, z), 0.006)
    return corpo


def peca_de(x, y, z):
    """Peça em que cada ponto da superfície está (a de campo menor): 0 miolo, 1 estufa,
    2 para-lama dianteiro, 3 para-lama traseiro, 4 saia, 5 asa. Serve à pintura."""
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


# janela da porta: a beira da frente corre paralela à coluna (na foto de lado o vidro começa em
# X -0,85 com Y 1,12 e em X -1,02 com Y 1,26); embaixo, o canto fica atrás do espelho
JANELA_PORTA = [(-0.800, 0.968), (-1.580, 0.968), (-1.580, 1.277), (-1.046, 1.277), (-0.812, 1.090)]
JANELA_TRAS = [(-1.682, 0.982), (-2.238, 0.982), (-1.908, 1.272), (-1.682, 1.272)]
PARABRISA = (0.030, 0.972, 1.300)             # moldura, y de baixo e de cima
VIDRO_TRAS = (0.105, 1.150, 1.300)


def vidro(x, y, z):
    az = np.abs(z)
    lado = np.minimum(_poli_convexo(x, y, JANELA_PORTA[::-1], 0.016), _poli_convexo(x, y, JANELA_TRAS[::-1], 0.014))
    lado = np.maximum(lado, 0.45 - az)
    w = meia_largura_estufa(x, y)
    frente = _suave_max([az - (w - PARABRISA[0]), y - PARABRISA[2], PARABRISA[1] - y, -1.25 - x], 0.012)
    tras = _suave_max([az - (w - VIDRO_TRAS[0]), y - VIDRO_TRAS[2], VIDRO_TRAS[1] - y, x + 2.05, -2.62 - x], 0.012)
    return np.minimum(lado, np.minimum(frente, tras))


def escuro(x, y, z):
    """Fundo dos rebaixos (negativo nas paredes e no fundo de cada vão, a partir de 3 mm da boca)."""
    return np.maximum(rebaixos(x, y, z) - 0.005, carroceria(x, y, z, com_asa=False, com_rebaixos=False) + 0.003)


def fundo(x, y, z, n):
    """Peças escuras: assoalho, caixas de roda e o fim aberto do para-lama dianteiro (por triângulo)."""
    az = np.abs(z)
    baixo = (n[:, 1] < -0.35) & (y < 0.33)
    roda = np.zeros(len(x), bool)
    for xc in X_ARCO:
        roda |= (np.abs(cilindro_roda(x, y, z, xc)) < 0.010) & (az > 0.425) & (az < LARG_PL - 0.004)
    fim_plf = (np.abs(x + 0.465) < 0.012) & (n[:, 0] < -0.6) & (az > LARG_PORTA + 0.004) & (y > 0.40)
    return baixo | roda | fim_plf
