"""
Estrada da Graciosa (PR-410, Paraná): do pé da serra, em Morretes, ao Portal, em Quatro Barras.

  GEO=pasta python ferramentas/graciosa.py     baixa o que faltar (uns 200 MB) e grava graciosa.json e graciosa.jpg

Não existe relevo a laser aberto da Serra do Mar. O que é medido: o traçado, as pontes, os recantos e em que trecho o piso é de
paralelepípedo (OpenStreetMap); a altura do chão, a cada 30 m (ANADEM, que tira a mata do Copernicus); a altura das árvores, a cada
1 m (Meta e WRI), que também mostra o vão que a estrada abre na mata, e é por ele que cada curva foi posta no lugar; e a cor de
longe (Sentinel-2). O que é modelado pelas fotos e vídeos do lugar: o corte do barranco, a canaleta, os muros de pedra e as defensas.
No jogo x é o leste, z é o sul e y a altura sobre a largada, em metros.
"""
import base64, json, math, os, sys, time
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import binary_closing, binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter
from scipy.spatial import cKDTree
import geo
from cobertura import empacotar
from estagio_real import curvatura, limitar_curvatura, limitar_vertical, suavizar_linha, suavizar_rumo, tirar_degraus
from modelado import ruido

AQUI = os.path.dirname(os.path.abspath(__file__)); GEO = os.environ.get('GEO') or os.path.join(AQUI, 'geo_dados')
PASTA = os.path.join(GEO, 'graciosa'); DESTINO = os.path.join(AQUI, '..', 'dados', 'estagios', 'graciosa')
CAIXA = (-48.965, -25.402, -48.838, -25.285)          # lon0, lat0, lon1, lat1 do mapa de copa e das construções
CAIXA_SAT = (-49.03, -25.46, -48.78, -25.24); CAIXA_NORTE = (-49.03, -25.33, -48.78, -25.24); CENAS = ('2026/1/S2B_22JGS_20260103_0_L2A/', '2025/1/S2A_22JGS_20250103_0_L2A/', '2026/12/S2C_22JGS_20261224_0_L2A/')
ANADEM = 'https://metadados.snirh.gov.br/files/anadem_v1_tiles/anadem_v1_22J.tif'
P = geo.Proj(-25.35, -48.90); MERC = 20037508.342789244
b64 = lambda a, t: base64.b64encode(np.asarray(a).astype(t).tobytes()).decode('ascii')
suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
trechos = lambda v: (lambda c: list(zip(c[::2].tolist(), c[1::2].tolist())))(np.flatnonzero(np.diff(np.r_[0, np.asarray(v, int), 0])))
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
base36 = lambda v: ''.join(B36[int(round(float(c) * 35))] for c in np.clip(v, 0, 1))


# ---------- os dados ----------

def baixar():
    os.makedirs(PASTA, exist_ok=True); tem = lambda n, pasta=GEO: os.path.exists(os.path.join(pasta, n))
    if not tem('vias_graciosa.parquet', PASTA): geo.baixar_vias('graciosa', CAIXA, PASTA)
    if not tem('casas_graciosa.json'): geo.baixar_casas('graciosa', CAIXA, GEO)
    if not tem('agua.json', PASTA):              # rios e regatos do mapa
        from shapely import wkb
        tb, _ = geo._ler_caixa('theme=base/type=water', ['subtype', 'geometry', 'bbox'], CAIXA, None); G = [wkb.loads(r['geometry']) for r in tb.to_pylist()]; json.dump([{'tipo': g.geom_type, 'wkt': g.wkt} for g in G], open(os.path.join(PASTA, 'agua.json'), 'w'))
    geo.baixar_dem([(-26, -49), (-26, -50)], GEO); geo.baixar_copa('graciosa', CAIXA, GEO)
    for k in range(len(CENAS)): cena(k)
    if not tem('anadem.npz', PASTA):
        import requests, tifffile
        s = requests.Session(); f = geo.HttpFile(ANADEM, s, bloco=1 << 18); p = tifffile.TiffFile(f).pages[0]; sx, sy = p.tags['ModelPixelScaleTag'].value[:2]; x0, y0 = p.tags['ModelTiepointTag'].value[3:5]
        a, b, c, d = -49.12, -25.56, -48.62, -25.15; c0, c1 = int((a - x0) / sx), int((c - x0) / sx) + 1; l0, l1 = int((y0 - d) / sy), int((y0 - b) / sy) + 1
        np.savez_compressed(os.path.join(PASTA, 'anadem.npz'), z=geo._janela(p, f, l0, l1, c0, c1).astype(np.float32), lon0=x0 + c0 * sx, lat1=y0 - l0 * sy, dx=sx, dy=sy)


_g = {}
def chao30(x, y, ordem=3):
    """A altura do chão sem a mata (ANADEM, 30 m); fora da área dele, a do Copernicus."""
    if 'ana' not in _g: z = np.load(os.path.join(PASTA, 'anadem.npz')); _g['ana'] = (gaussian_filter(z['z'], 0.7), float(z['lat1']), float(z['lon0']), float(z['dy']), float(z['dx']))
    Z, la1, lo0, dy, dx = _g['ana']; la, lo = P.ll(x, y); return map_coordinates(Z, [(la1 - la) / dy - 0.5, (lo - lo0) / dx - 0.5], order=ordem, mode='nearest')


def copernicus(x, y):
    if 'cop' not in _g: _g['cop'] = geo.DEM([(-26, -49), (-26, -50)], GEO)
    la, lo = P.ll(x, y); return _g['cop'].alt(np.clip(la, -25.9999, -25.0001), np.clip(lo, -49.9999, -48.0001))


def copa(x, y, larga=0):
    """Altura das árvores, em m, no mapa de 1 m; `larga`: média em volta, com esse raio em pontos."""
    k = f'copa{larga}'
    if k not in _g: H, x0, y0, p = geo.baixar_copa('graciosa', CAIXA, GEO); _g[k] = (gaussian_filter(H, larga) if larga else H, x0, y0, p)
    H, x0, y0, p = _g[k]; la, lo = P.ll(x, y); return map_coordinates(H, [(y0 - np.arcsinh(np.tan(np.radians(la))) / math.pi * MERC) / p - 0.5, (lo / 180 * MERC - x0) / p - 0.5], order=1, mode='constant', cval=-1)


# ---------- o traçado ----------

def rota():
    """A estrada do mapa, da junção de São João da Graciosa à rotatória da BR-116: pontos e distância; e os trechos calçados de pedra."""
    segs = [s for s in geo.carregar('graciosa', PASTA) if s['nome'] and 'Estrada da Graciosa' in s['nome'] and s['classe'] == 'primary']; maior = max(segs, key=lambda s: len(s['ll'])); L, resto = [(maior, 1)], [s for s in segs if s is not maior]; fim = maior['ll'][-1]
    while True:
        c = [(np.hypot(*(s['ll'][0] - fim)), k, 1) for k, s in enumerate(resto)] + [(np.hypot(*(s['ll'][-1] - fim)), k, -1) for k, s in enumerate(resto)]
        if not c or min(c)[0] > 1e-6: break
        _, k, v = min(c); s = resto.pop(k); L.append((s, v)); fim = s['ll'][::v][-1]
    pts, pedra, d0 = [], [], 0.0
    for s, v in L:
        x, y = P.xy(s['ll'][::v][:, 1], s['ll'][::v][:, 0]); c = float(np.hypot(np.diff(x), np.diff(y)).sum())
        for r in s['sups']:
            a, b = r.get('between') or (0, 1); a, b = (a, b) if v > 0 else (1 - b, 1 - a)
            if r['value'] == 'paving_stones': pedra.append((d0 + a * c, d0 + b * c))
        pts += list(zip(x, y))[1 if pts else 0:]; d0 += c
    return np.array(pts), sorted(pedra)


def lateral(X, Y): a = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); return np.sin(a), -np.cos(a)


def passo1(A): d = np.r_[0, np.cumsum(np.hypot(*np.diff(A, axis=0).T))]; s = np.arange(0, d[-1], 1.0); return np.c_[np.interp(s, d, A[:, 0]), np.interp(s, d, A[:, 1])]


def alisa(A, s): g = lambda v: np.c_[gaussian_filter1d(v[:, 0], s, mode='nearest'), gaussian_filter1d(v[:, 1], s, mode='nearest')]; q = g(A); return passo1(2 * q - g(q))        # sem encolher as curvas


def no_vao(X, Y, alcance, janela, passo=20, preso=0.006, liso=0.05):
    """Empurra cada trecho da linha, em qualquer direção, para onde o vão sem árvores casa melhor com ela (programação dinâmica ao longo da estrada)."""
    nx, ny = lateral(X, Y); c = np.arange(0, len(X), passo); u = np.arange(-alcance, alcance + 0.1, 1.0); D = np.stack(np.meshgrid(u, u), -1).reshape(-1, 2); K = np.arange(-janela, janela + 1, 4); w = np.exp(-0.5 * (K / (janela * 0.6)) ** 2); C = np.empty((len(c), len(D)), np.float32)
    baixa = lambda x, y: np.minimum(copa(x, y), 9)
    for i, s in enumerate(c):
        k = np.clip(s + K, 0, len(X) - 1); em = lambda o: baixa((X[k, None] + np.array(o) * nx[k, None])[..., None] + D[:, 0], (Y[k, None] + np.array(o) * ny[k, None])[..., None] + D[:, 1]); C[i] = ((em([-2, -1, 0, 1, 2]).mean(1) - 0.45 * np.minimum(em([-7, -5.5, 5.5, 7]), 7).mean(1)) * w[:, None]).sum(0) / w.sum() / 9
    C += preso * np.hypot(D[:, 0], D[:, 1]); T = liso * ((D[:, None] - D[None]) ** 2).sum(-1); acc, volta = C[0], []
    for i in range(1, len(c)): t = acc[None] + T; v = t.argmin(1); volta.append(v); acc = t[np.arange(len(D)), v] + C[i]
    j = [int(acc.argmin())]
    for v in volta[::-1]: j.append(int(v[j[-1]]))
    E = D[np.array(j[::-1])]; return X + gaussian_filter1d(np.interp(np.arange(len(X)), c, E[:, 0]), passo * 1.1, mode='nearest'), Y + gaussian_filter1d(np.interp(np.arange(len(X)), c, E[:, 1]), passo * 1.1, mode='nearest')


def de_lado(X, Y, ate, sg):
    """O acerto fino: só para os lados, até o meio do vão. Nos cotovelos fica o que já está."""
    psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); est = np.arange(0, len(X), 3); of = np.arange(-ate - 9, ate + 9.01, 0.5); V = np.minimum(copa(X[est, None] + of * np.sin(psi[est])[:, None], Y[est, None] - of * np.cos(psi[est])[:, None]), 9) / 9
    V = gaussian_filter1d(V, 8 / 3, axis=0, mode='nearest'); c = np.arange(-ate, ate + 0.01, 0.5); custo = np.empty((len(est), len(c)))
    for j, cj in enumerate(c): i = int(round((cj - of[0]) / 0.5)); f = lambda a, b: V[:, i + int(a / 0.5):i + int(b / 0.5) + 1].mean(1); custo[:, j] = f(-3, 3) - 0.3 * (np.minimum(f(-7.5, -5), 0.6) + np.minimum(f(5, 7.5), 0.6)) / 2 + 0.010 * abs(cj)
    q = np.abs(c[:, None] - c[None, :]); pen = 0.06 * q + 0.5 * q ** 2; acc = custo[0]; volta = np.zeros(custo.shape, int)
    for i in range(1, len(est)): t = acc[None, :] + pen; volta[i] = t.argmin(1); acc = t.min(1) + custo[i]
    j = np.empty(len(est), int); j[-1] = acc.argmin()
    for i in range(len(est) - 1, 0, -1): j[i - 1] = volta[i, j[i]]
    d = gaussian_filter1d(np.interp(np.arange(len(X)), est, c[j]), sg, mode='nearest') * np.clip(1.6 - np.abs(gaussian_filter1d(curvatura(X, Y)[1], 6)) * 16, 0, 1); return alisa(np.c_[X + d * np.sin(psi), Y - d * np.cos(psi)], 2.0).T


# dois cotovelos em que a volta do mapa é mais apertada que a de verdade: pontos marcados à mão no meio do vão da mata, em m da projeção local
COTOVELOS = [[(1411.5, 344.5), (1402.5, 356.5), (1393, 367), (1384.5, 375.6), (1377, 381.6), (1369.6, 384.2), (1362.4, 381.6), (1359.2, 374.6), (1362, 367), (1369.5, 360), (1380, 353), (1390.5, 345), (1398.5, 335.5)],
             [(242, 2099.4), (231.5, 2103.4), (221, 2106.8), (211.5, 2109), (202.6, 2111.6), (195.4, 2117), (193.0, 2125), (197.4, 2132), (206.5, 2135), (216, 2134.8), (226, 2134.6), (234, 2136.4)]]
# depois do Portal, a alça de acesso à BR-116 serve de área de freada
ALCA = [(-4598.8, 4964.3), (-4598.8, 4990.3), (-4595.8, 5002.3), (-4586.8, 5016.3), (-4568.8, 5032.3), (-4542.8, 5046.3), (-4506.8, 5072.3)]


def eixo():
    """A linha do meio da estrada, de metro em metro, já no vão da mata; e o mapa para as distâncias de lá."""
    arq = os.path.join(PASTA, 'eixo.npz'); M, pedra = rota()
    if os.path.exists(arq): z = np.load(arq); return z['X'], z['Y'], M, pedra
    X, Y = suavizar_linha(M, tol=0.5); X, Y = no_vao(X, Y, 10, 64); X, Y = no_vao(X, Y, 4, 28, passo=10, preso=0.012, liso=0.12); X, Y = suavizar_rumo(X, Y, sigma=3.0, sigma_corr=22.0); X, Y = limitar_curvatura(X, Y, kmax=1 / 9.0, it=80); X, Y = suavizar_rumo(X, Y, sigma=1.5, sigma_corr=22.0)
    def cotovelos(A):
        for pts in COTOVELOS:
            a, b = (int(np.hypot(A[:, 0] - q[0], A[:, 1] - q[1]).argmin()) for q in (pts[0], pts[-1])); p = np.r_[[A[a - k] for k in (56, 44, 32, 22)], np.array(pts, float), [A[b + k] for k in (22, 32, 44, 56)]]; t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; A = np.r_[A[:a - 56], passo1(CubicSpline(t, p)(np.linspace(0, t[-1], 6000))), A[b + 57:]]
        return passo1(A)
    X, Y = alisa(cotovelos(np.c_[X, Y]), 2.2).T; X, Y = de_lado(X, Y, 5, 9); X, Y = de_lado(X, Y, 3, 7); A = alisa(cotovelos(np.c_[X, Y]), 2.2)
    p = np.r_[A[-60:-9:12], np.array(ALCA)]; t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; A = alisa(passo1(np.r_[A[:-61], CubicSpline(t, p)(np.linspace(0, t[-1], 5000))]), 2.2)
    k = np.abs(gaussian_filter1d(curvatura(*A.T)[1], 2)); print(f'  eixo: {len(A)} m, raio mínimo {1 / k.max():.1f} m em {int(k.argmax())}; copa em cima da linha: {np.minimum(copa(*M.T), 9).mean():.1f} m no mapa, {np.minimum(copa(*A.T), 9).mean():.1f} m aqui')
    np.savez(arq, X=A[:, 0], Y=A[:, 1]); return A[:, 0], A[:, 1], M, pedra


# lugares, em m do mapa (da junção de São João): largada, chegada (logo depois do Portal) e as pontes
LARGADA, PORTAL, CHEGADA, ANTES, FREADA = 2450, 19218, 19243, 95, 235
PONTES = {'maecatira': (3083, 3110), 'grota1': (11094, 11105), 'grota2': (11194, 11206), 'cascata': (12095, 12103), 'corvo': (14786, 14819), 'baixada': (18020, 18042)}


class Mapa:
    """O eixo do jogo e tudo o que se mede ao longo dele, em cada metro."""
    def __init__(m):
        X, Y, M, pedra = eixo(); d = np.r_[0, np.cumsum(np.hypot(*np.diff(M, axis=0).T))]; K = cKDTree(np.c_[X, Y]); m.em = lambda s: int(K.query((np.interp(s, d, M[:, 0]), np.interp(s, d, M[:, 1])))[1]) - m.i0
        m.i0 = 0; m.i0 = m.em(LARGADA) - ANTES; fim = min(len(X), m.em(CHEGADA) + m.i0 + FREADA); m.X, m.Y = X[m.i0:fim], Y[m.i0:fim]; m.n = len(m.X); m.s = np.arange(m.n); m.largada, m.chegada, m.portal = ANTES, m.em(CHEGADA), m.em(PORTAL)
        m.e0, m.n0 = m.X[m.largada], m.Y[m.largada]; m.px, m.pz = m.X - m.e0, m.n0 - m.Y; m.kap = curvatura(m.px, m.pz)[1]      # kap > 0 vira à direita
        tx, tz = gaussian_filter1d(np.gradient(m.px), 1.5), gaussian_filter1d(np.gradient(m.pz), 1.5); l = np.hypot(tx, tz); m.tx, m.tz = tx / l, tz / l; m.rua = cKDTree(np.c_[m.px, m.pz])
        m.pontes = {k: (m.em(a), m.em(b)) for k, (a, b) in PONTES.items()}; m.pedra = np.zeros(m.n, bool)
        for a, b in pedra: m.pedra[max(0, m.em(a)):max(0, m.em(b)) + 1] = True
        print(f'  da largada à chegada: {m.chegada - m.largada} m, {m.pedra[m.largada:m.chegada].sum()} m calçados de pedra em {len(trechos(m.pedra))} trechos; portal em {m.portal}; pontes {m.pontes}')
    def en(m, x, z): return np.asarray(x) + m.e0, m.n0 - np.asarray(z)
    def ao_lado(m, d, i=slice(None)):
        """(x, z) a d m para a direita das estações i."""
        d = np.asarray(d, float); return m.px[i][:, None] - m.tz[i][:, None] * d, m.pz[i][:, None] + m.tx[i][:, None] * d


# clareiras com chão nivelado ao lado da estrada, em m do mapa: [começo, fim, lado (1 direita), largura além da beira, nome]
RECANTOS = [(3187, 3243, 1, 17, 'estacionamento'), (3329, 3412, -1, 27, 'maecatira'), (3368, 3398, 1, 18, 'estacionamento'), (5990, 6060, -1, 24, 'ferradura'), (9405, 9470, 1, 20, 'belavista'), (9425, 9450, -1, 7, 'mirante'), (11125, 11190, 1, 17, 'grota'), (12022, 12052, -1, 9, 'mirante'), (12044, 12082, -1, 17, 'cascata'),
            (13325, 13385, -1, 30, 'lacerda'), (16985, 17060, 1, 12, ''), (18960, 19060, -1, 22, 'posto'), (19060, 19160, -1, 24, ''), (19060, 19130, 1, 16, ''), (19160, 19330, -1, 24, 'portal'), (19160, 19300, 1, 20, 'portal')]


def perfil(m):
    """Altura no eixo, inclinação lateral e largura da pista."""
    a = chao30(m.X, m.Y); serra = suave(13300, 12700, m.s + m.i0); z = gaussian_filter1d(a, 60, mode='nearest') * serra + gaussian_filter1d(a, 42, mode='nearest') * (1 - serra); z = gaussian_filter1d(tirar_degraus(z, 0.102, 0.5), 22, mode='nearest')
    for p, q in m.pontes.values():               # o tabuleiro é reto, sem lombada
        k = np.arange(p - 3, q + 4); w = suave(28, 4, np.maximum(p - m.s, m.s - q)); reta = np.interp(m.s, [p, q], [z[p], z[q]]); g = (z[q] - z[p]) / (q - p); reta = z[p] + g * (m.s - p); z = z * (1 - w) + reta * w
    m.z = limitar_vertical(gaussian_filter1d(z, 5, mode='nearest'), crista=1 / 70, vale=1 / 60); m.dif = m.z - a
    k = np.abs(gaussian_filter1d(m.kap, 4)); m.banco = np.clip(gaussian_filter1d(m.kap, 7, mode='nearest') * np.where(m.pedra, 1.6, 2.4), -0.06, 0.06)
    larg = np.where(m.pedra, 6.4, 6.9) + np.clip((k - 1 / 45) * 42, 0, 1.9) + 0.25 * ruido(m.s / 61, np.zeros(m.n), 21)
    for nome, (p, q) in m.pontes.items(): w = suave(16, 2, np.maximum(p - m.s, m.s - q)); larg = larg * (1 - w) + (7.2 if nome in ('maecatira', 'corvo', 'baixada') else 6.4) * w
    w = suave(22, 6, np.abs(m.s - m.portal)); larg = larg * (1 - w) + 5.0 * w; m.larg = gaussian_filter1d(larg, 4, mode='nearest'); c = slice(m.largada, m.chegada + 1); g = np.gradient(m.z)
    print(f'  perfil: {m.z[c].min():.0f} a {m.z[c].max():.0f} m de altitude, rampa máxima {np.abs(g[c]).max() * 100:.1f}%, média {np.abs(g[c]).mean() * 100:.1f}%; o relevo de 30 m fica a {np.abs(m.dif).mean():.1f} m do perfil (máx {np.abs(m.dif).max():.1f}); largura {np.percentile(m.larg, [5, 50, 95]).round(1)}')


# ---------- o chão em volta ----------

def beiras(m):
    """De cada lado, em cada metro: quanto de chão plano há depois do asfalto, a inclinação do corte e a do aterro, e quanto o barranco sobe ou desce além do morro."""
    m.b = {}; e, n = m.X, m.Y; z0 = np.zeros(m.n); nx, ny = lateral(m.X, m.Y)
    for l in (1, -1):
        r = lambda esc, k: ruido(m.s / esc, z0, k + (0 if l > 0 else 50)); sobe = np.mean([chao30(e + l * nx * o, n + l * ny * o) - chao30(e, n) for o in (14, 22, 32)], 0) / 22; sobe = gaussian_filter1d(sobe, 14, mode='nearest')
        plano = 1.25 + 0.45 * r(47, 31) + 0.3 * r(19, 32) + 0.7 * suave(0.05, -0.1, sobe); plano = np.where(m.s + m.i0 > 14300, plano + 1.3, plano)
        for a, b, lado, larg, nome in RECANTOS:
            if lado == l: a, b = m.em(a), m.em(b); w = suave(9, 0, np.maximum(a - m.s, m.s - b)); plano = np.maximum(plano, plano * (1 - w) + larg * w)
        dentro = np.where(m.kap * l > 0, 1 / np.maximum(np.abs(m.kap), 1e-6), 1e6); plano = np.minimum(plano, np.maximum(0.6, 0.62 * dentro - m.larg / 2))      # por dentro da curva, sem passar do centro dela
        alto = np.where(sobe > 0, suave(0.03, 0.42, sobe) * (2.1 + 1.1 * r(83, 33) + 0.7 * r(31, 34)) + 0.5 * suave(0.0, 0.1, sobe), -suave(-0.03, -0.4, sobe) * (1.3 + 0.8 * r(71, 35))); alto = gaussian_filter1d(np.where(plano > 6, 0.35 * alto, alto), 5)
        corte = np.tan(np.radians(56 + 11 * r(29, 36) + 7 * r(11, 37))); aterro = np.tan(np.radians(37 + 6 * r(37, 38))); vala = suave(0.02, 0.09, sobe) * suave(5, 3, plano) * (0.6 + 0.4 * r(90, 39)); m.b[l] = dict(sobe=sobe, plano=gaussian_filter1d(plano, 2.5), alto=alto, corte=corte, aterro=aterro, vala=np.clip(vala, 0, 1), muro=z0.copy())


def leito(x, y):
    """A distância de cada ponto ao meio do rio mais perto, a largura e a altura da água lá."""
    R = _g['rios']; d, i = R['k'].query(np.c_[np.ravel(x), np.ravel(y)], distance_upper_bound=26); ok = np.isfinite(d); i = np.where(ok, i, 0); return np.where(ok, d, 99.0), np.where(ok, R['w'][i], 1.0), np.where(ok, R['z'][i], 1e9)


def chao(m, E, N, micro=True):
    """Altura do chão (sem a mata) em qualquer ponto: o relevo de 30 m, levado para a altura da estrada perto dela, com o corte, o aterro, as clareiras e os rios."""
    E, N = np.asarray(E, float), np.asarray(N, float); forma = E.shape; e, n = E.ravel(), N.ravel(); G = np.empty(len(e)); K5 = _g.setdefault('k5', cKDTree(np.c_[m.X[::5], m.Y[::5]])); K2 = _g.setdefault('k2', cKDTree(np.c_[m.X[::2], m.Y[::2]])); nx, ny = lateral(m.X, m.Y); rampa = np.gradient(m.z)
    for q in range(0, len(e), 120000):
        s = slice(q, q + 120000); x, y = e[s], n[s]; d, i = K5.query(np.c_[x, y], k=24); perto = d[:, :1]; w = np.exp(-(d / np.maximum(9, 0.55 * perto + 7)) ** 2 + (perto / np.maximum(9, 0.55 * perto + 7)) ** 2); c = (w * m.dif[::5][i]).sum(1) / w.sum(1); g = chao30(x, y) + c * suave(230, 70, d[:, 0])
        dr, wr, zr = leito(x, y); r = dr + 1.1 * ruido(x / 9, y / 9, 11) * suave(1, 5, dr); fundo = np.maximum(zr - 0.8 + np.maximum(0, r - wr * 0.5) * (0.5 + 0.03 * r), g - 7); e2 = np.clip(0.5 + (g - fundo) / 3.0, 0, 1); g = np.where(dr < 25, g * (1 - e2) + fundo * e2 - 0.75 * e2 * (1 - e2), g)
        if micro: r = suave(3, 14, d[:, 0]); g = g + r * (0.55 * ruido(x / 17, y / 17, 6) + 0.3 * ruido(x / 7.3, y / 7.3, 7) + 0.16 * ruido(x / 3.1, y / 3.1, 8))
        d, i = K2.query(np.c_[x, y], k=70, distance_upper_bound=60); i = np.where(np.isfinite(d), i, 0) * 2; outra = np.where(np.abs(i - i[:, :1]) > 30, d, np.inf); j = outra.argmin(1); L = np.arange(len(x)); B = None
        for dist, k in ((outra[L, j], i[L, j]), (d[:, 0], i[:, 0])):              # primeiro o outro trecho da estrada, por último o mais perto, que manda
            tem = np.isfinite(dist)
            if not tem.any(): continue
            k = np.where(tem, k, 0); dist = np.where(tem, dist, 1e3); lado = np.where((x - m.X[k]) * nx[k] + (y - m.Y[k]) * ny[k] > 0, 1, -1); v = {c: np.where(lado > 0, m.b[1][c][k], m.b[-1][c][k]) for c in ('plano', 'alto', 'corte', 'aterro', 'vala', 'muro')}
            f = dist - m.larg[k] / 2; fora = f - v['plano']; p = m.z[k] + rampa[k] * np.clip((y - m.Y[k]) * nx[k] - (x - m.X[k]) * ny[k], -1.2, 1.2) - m.banco[k] * lado * np.minimum(dist, m.larg[k] / 2 + 1.0) * suave(5, 1, f); alvo = g + v['alto'] * suave(42, 7, dist) * suave(0, 2.5, fora)
            irr = 0.22 * ruido(x / 2.7, y / 2.7, 9) * suave(0.2, 2, fora) if micro else 0; cima = p + v['corte'] * np.maximum(0, fora) + irr; baixo = p - v['muro'] * suave(0.72, 0.95, f) - v['aterro'] * np.maximum(0, np.where(v['muro'] > 0, f - 0.9, fora)) + irr
            novo = np.clip(alvo, baixo, np.maximum(cima, baixo))
            if B:                                # entre dois braços da estrada, perto demais para o corte de um e o aterro do outro: uma encosta só, de um acostamento ao outro
                reta = p + (B[0] - p) * np.maximum(fora, 0) / np.maximum(np.maximum(fora, 0) + np.maximum(B[1], 0), 0.3); novo = np.where(B[4] & (novo < B[2]), np.maximum(novo, np.minimum(reta, B[2])), novo); novo = np.where(B[4] & (novo > B[3]), np.minimum(novo, np.maximum(reta, B[3])), novo)
            B = (p, fora, baixo, cima, tem & (dist < 40)); vala = 0.17 * v['vala'] * np.exp(-((f - 0.5) / 0.2) ** 2); g = np.where(tem & (dist < 60), np.where(f < 0, p, novo - vala), g)
        G[s] = g
    return G.reshape(forma)


def rios(m):
    """Os rios e regatos que passam a até 130 m da estrada: linha, largura e altura da água, que só desce; debaixo de cada ponte, abaixo do tabuleiro."""
    from shapely import wkt
    L = []; pts = {k: (a + b) / 2 for k, (a, b) in m.pontes.items()}; fora = {'maecatira': (15.0, 5.2), 'corvo': (6.0, 4.6), 'baixada': (4.0, 2.6), 'cascata': (3.6, 3.6), 'grota1': (3.0, 3.4), 'grota2': (3.0, 3.4)}
    for a in json.load(open(os.path.join(PASTA, 'agua.json'))):
        if not a['tipo'].endswith('LineString'): continue
        for g in getattr(wkt.loads(a['wkt']), 'geoms', [wkt.loads(a['wkt'])]):
            c = np.array(g.coords); x, y = P.xy(c[:, 1], c[:, 0]); d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
            if d[-1] < 20: continue
            q = np.arange(0, d[-1], 1.0); x, y = gaussian_filter1d(np.interp(q, d, x), 9, mode='nearest'), gaussian_filter1d(np.interp(q, d, y), 9, mode='nearest'); e, i = m.rua.query(np.c_[x - m.e0, m.n0 - y])
            for p, f in trechos(e < 130):
                if f - p < 16: continue
                X, Y, I, D = x[p:f], y[p:f], i[p:f], e[p:f]; j = int(D.argmin()); nome = min(pts, key=lambda k: abs(pts[k] - I[j]))
                if D[j] > 6 or abs(pts[nome] - I[j]) > 30: continue           # só os que passam por baixo de uma ponte
                larg, vao = fora[nome]; z = gaussian_filter1d(chao30(X, Y), 20, mode='nearest'); z = z - z[j] + m.z[int(round(pts[nome]))] - vao; desce = 1 if z[-1] < z[0] else -1; Z = z[::desce].copy(); jj = j if desce > 0 else len(z) - 1 - j
                Z[jj:] = np.minimum.accumulate(Z[jj:] - 0.012 * np.arange(len(Z) - jj)); Z[:jj + 1] = np.maximum.accumulate((Z[:jj + 1] + 0.02 * np.arange(jj, -1, -1))[::-1])[::-1]; L.append(dict(nome=nome, X=X[::desce], Y=Y[::desce], z=Z, w=np.full(len(Z), larg)))
    k = [np.concatenate([r[c] for r in L]) for c in ('X', 'Y', 'z', 'w')]; _g['rios'] = dict(k=cKDTree(np.c_[k[0], k[1]]), z=k[2], w=k[3]); m.rios = L; print('  rios:', ', '.join(f"{r['nome']} {len(r['z'])} m, cai {r['z'][0] - r['z'][-1]:.0f} m" for r in L))


# o que há na beira da pista (os mesmos números de turini.py)
NADA, PARAPEITO, ARRIMO, METAL, MADEIRA, TUNEL, GRADE, CASA = range(8)


def muros(m):
    """A mureta de pedra e a defensa de metal, do lado do vale: por fora das curvas e onde o barranco é alto; nas pontes, o guarda-corpo. Onde há mureta o aterro cai a prumo logo atrás."""
    m.muro = {}; rs = np.random.default_rng(410); ks = gaussian_filter1d(m.kap, 6); ponte = np.zeros(m.n, bool); clareira = np.zeros(m.n, bool)
    for a, b in m.pontes.values(): ponte[max(0, a - 4):b + 5] = True
    for l in (1, -1):
        B = m.b[l]; cai = B['sobe']; fora = -ks * l; pede = (cai < -0.10) & (fora > 1 / 95) | (cai < -0.42) & (fora > -1 / 60); pede &= B['plano'] < 4.5; pede = binary_opening(binary_closing(pede, np.ones(25)), np.ones(17)); tipo = np.zeros(m.n, int)
        for a, b in trechos(pede):
            a, b = max(0, a - rs.integers(0, 8)), min(m.n, b + rs.integers(0, 8)); pedra = m.pedra[(a + b) // 2]; s = (a + b) // 2 + m.i0
            if s > 14600 and rs.random() < 0.5: continue
            tipo[a:b] = PARAPEITO if rs.random() < (0.86 if pedra else 0.42) else METAL
        # muretas baixas em alguns lances retos calçados, como nos vídeos
        for a in range(600, m.n - 200, 170):
            if m.pedra[a:a + 60].all() and cai[a:a + 60].max() < -0.05 and not tipo[a - 8:a + 70].any() and (B['plano'][a:a + 60] < 4.5).all() and rs.random() < 0.6: tipo[a:a + int(rs.integers(28, 60))] = PARAPEITO
        tipo[ponte] = GRADE; tipo[(m.s < 12) | (m.s > m.portal - 60)] = NADA; h = np.where(tipo == PARAPEITO, 0.56 + 0.07 * ruido(m.s / 90, m.s * 0.0, 61), np.where(tipo == METAL, 0.76, np.where(tipo == GRADE, 0.95, 0)))
        o = m.larg / 2 + np.where(tipo == GRADE, 0.22, np.where(tipo == METAL, 0.75, 0.52)); fundo = np.where(tipo == PARAPEITO, np.clip(0.9 + 3.2 * -cai, 0.8, 2.6), 0.0)
        for a, b in m.pontes.values(): fundo[max(0, a - 1):b + 2] = 6.0                    # por baixo do tabuleiro, até o leito
        for t in (PARAPEITO, METAL):                                 # as pontas soltas abrem para fora
            for a, b in trechos(tipo == t):
                for longe, viz in ((np.arange(b - a), a - 1), (np.arange(b - a)[::-1], b)):
                    if 0 <= viz < m.n and tipo[viz] == NADA: o[a:b] += 0.5 * np.clip(1 - longe / 6, 0, 1) ** 2
        # os pilares do Portal, de um lado e do outro do vão
        p = m.portal; tipo[p - 1:p + 2] = CASA; o[p - 1:p + 2] = 2.6; h[p - 1:p + 2] = 5.0
        B['muro'] = gaussian_filter1d(np.where(tipo == PARAPEITO, fundo, 0), 1.2) * (tipo == PARAPEITO)
        for a, b in m.pontes.values(): B['muro'][a:b + 1] = 9.0           # o chão some debaixo do tabuleiro
        m.muro[l] = dict(tipo=tipo, o=gaussian_filter1d(o, 1.0) * (tipo != CASA) + o * (tipo == CASA), h=h, fundo=fundo); L = slice(m.largada, m.chegada)
        print(f'  beira {"direita" if l > 0 else "esquerda"}: mureta de pedra {np.mean(tipo[L] == PARAPEITO) * 100:.0f}%, defensa de metal {np.mean(tipo[L] == METAL) * 100:.0f}%; barranco do morro em {np.mean(cai[L] > 0.08) * 100:.0f}%, vale em {np.mean(cai[L] < -0.08) * 100:.0f}%')


OFS = [2.4, 2.9, 3.3, 3.6, 3.9, 4.2, 4.6, 5, 5.5, 6, 6.6, 7.2, 8, 9, 10, 11.5, 13, 15, 17, 20, 23, 27, 31, 36, 41, 47, 54, 62, 72, 84, 98, 114, 134]
PASSO = 3                                   # m entre seções


def recuo(m):
    """Onde há clareira na beira (recantos e estacionamentos) a superfície das copas começa mais longe: quantos metros, de cada lado."""
    m.recuo = {1: np.zeros(m.n), -1: np.zeros(m.n)}
    for a, b, lado, larg, nome in RECANTOS:
        if nome: m.recuo[lado] = np.maximum(m.recuo[lado], np.maximum(larg + m.larg / 2 + 14 - 33, 0) * suave(30, 0, np.maximum(np.maximum(m.em(a) - m.s, m.s - m.em(b)), 0)))


def mata_por_cima(m, E, N, x, z):
    """Além de uns 40 m a mata vira uma superfície, a das copas: quanto ela fica acima do chão."""
    d, i = m.rua.query(np.stack([x, z], -1).reshape(-1, 2)); d, i = d.reshape(x.shape), i.reshape(x.shape); i = np.minimum(i, m.n - 1); direita = (x - m.px[i]) * -m.tz[i] + (z - m.pz[i]) * m.tx[i] > 0
    a = 33 + np.where(direita, m.recuo[1][i], m.recuo[-1][i]); h = np.maximum(copa(E, N, 3), 0); return suave(0, 17, d - a) * np.where(h > 4, h * 0.94, 0)


def secoes(m):
    """Altura do terreno em relação ao eixo, a cada PASSO m; de longe, a do alto das copas."""
    m.k = np.arange(0, m.n, PASSO); ofs = np.array(OFS); m.sec = {}
    for l in (1, -1): x, z = m.ao_lado(l * ofs, m.k); e, n = m.en(x, z); m.sec[l] = chao(m, e, n) + mata_por_cima(m, e, n, x, z) - m.z[m.k][:, None]


def folgas(m):
    """Até onde o terreno de cada lado pode ir sem cobrir outro trecho da estrada: encontra o do outro no meio do caminho."""
    a = np.arange(0, m.n, 2); arv = cKDTree(np.c_[m.px[a], m.pz[a]]); m.folga = {}
    for l in (1, -1):
        F = np.full(len(m.k), 160.0); falta = np.ones(len(F), bool)
        for o in np.arange(4.0, 161.0, 3.0):
            x, z = m.ao_lado(np.array([l * o]), m.k); viz = arv.query_ball_point(np.c_[x[:, 0], z[:, 0]], 7.0)
            for i in np.flatnonzero(falta):
                if any(abs(a[v] - m.k[i]) > max(50, 2.5 * o) for v in viz[i]): F[i] = max(m.larg[m.k[i]] / 2 + 1.5, (o + 6) / 2); falta[i] = False
        m.folga[l] = F


SOL = (52.0, 47.0)                          # rumo e altura do sol, em graus: no meio da manhã, no começo do outono; aqui ele anda pelo norte


def sombra(m):
    """Até que altura do chão vai a sombra das árvores e do morro (0: ali bate sol), em meios metros, em volta da estrada."""
    a, sobe = math.radians(SOL[0]), math.tan(math.radians(SOL[1])); dist = [-60, -34, -20, -13, -9, -6.5, -5, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 5, 6.5, 9, 13, 20, 34, 60]; k = np.arange(0, m.n, 3)
    x, z = m.ao_lado(np.array(dist, float), k); E, N = m.en(x, z); y = chao(m, E, N, False); h = np.zeros(x.shape); p = 3.0; M = np.zeros((int((m.pz.max() - m.pz.min() + 240) / p), int((m.px.max() - m.px.min() + 240) / p)), bool); x0, z0 = m.px.min() - 120, m.pz.min() - 120
    M[((m.pz - z0) / p).astype(int), ((m.px - x0) / p).astype(int)] = True; li, co = np.nonzero(distance_transform_edt(~M) * p < 102); C = np.zeros(M.shape, np.float32); C[li, co] = chao(m, *m.en(x0 + co * p, z0 + li * p), False)      # o chão perto da estrada numa grade de 3 m, para não refazer a conta a cada passo do raio de sol
    for t in np.r_[np.arange(1.5, 40, 1.0), np.arange(40, 160, 4.0)]:
        dx, dz = math.sin(a) * t, -math.cos(a) * t; e, n = E + dx, N - dz; c = map_coordinates(C, [(z + dz - z0) / p, (x + dx - x0) / p], order=1) if t < 40 else chao30(e, n, 1); H = np.maximum(copa(e, n), 0); topo = c + H - y - t * sobe; h = np.maximum(h, np.where(H > 2, topo, 0))
    m.sol = h; print(f'  sombra: sol em {np.mean(h[:, 10] < 0.3) * 100:.0f}% da pista'); return {'passo': 3, 'dist': dist, 'n': len(k), 'q': 0.5, 'azimute': SOL[0], 'altura': SOL[1], 'd': ''.join(B36[int(t)] for t in np.clip(np.round(h * 2), 0, 35).ravel())}


def fechada(m):
    """Quanto a copa fecha por cima da pista, a cada 6 m, de 0 a 1: a parte da largura em que o mapa de copa vê árvore."""
    k = np.arange(0, m.n, 6); x, z = m.ao_lado(np.arange(-3.5, 3.6, 0.7), k); H = copa(*m.en(x, z)); f = np.mean(H > 4.5, 1); f = gaussian_filter1d(f, 0.8); L = slice(m.largada // 6, m.chegada // 6); print(f'  copa fechada por cima de {np.mean(f[L] > 0.5) * 100:.0f}% da estrada'); return {'passo': 6, 'd': base36(f)}


def cena(k):
    """Uma passagem: a imagem acaba logo depois do Portal, e dali para o norte entra a vizinha, do mesmo dia."""
    c = CENAS[k]; B, x0, y0, _ = geo.baixar_satelite(f'graciosa{k + 1}', 'sentinel-s2-l2a-cogs/22/J/GS/' + c, 32722, CAIXA_SAT, GEO); N, a, b, _ = geo.baixar_satelite(f'graciosa_n{k + 1}', 'sentinel-s2-l2a-cogs/22/J/GT/' + c.replace('22JGS', '22JGT'), 32722, CAIXA_NORTE, GEO); l, w = int(round((y0 - b) / 10)), int(round((a - x0) / 10))
    nl, nc = B['green'].shape; il, ic = np.arange(nl) - l, np.arange(nc) - w; il, ic = il[(il >= 0) & (il < N['green'].shape[0])], ic[(ic >= 0) & (ic < N['green'].shape[1])]; aqui, la = np.ix_(il + l, ic + w), np.ix_(il, ic); vazio = B['green'][aqui] <= 0; B = {q: v.copy() for q, v in B.items()}
    for q in B: B[q][aqui] = np.where(vazio, N[q][la], B[q][aqui])
    c = int(np.argmax((B['green'] > 0).mean(0) > 0.9)) + 2
    for q in B: B[q][:, :c] = B[q][:, c:2 * c][:, ::-1]           # (as duas acabam a oeste, já longe da estrada: dali em diante, espelhadas)
    return B, x0, y0


def satelite():
    """A cor do verão, sem nuvem: a mediana de três passagens do Sentinel-2, em reflectância, e de onde ela sai (UTM 22 S)."""
    if 'sat' not in _g:
        S = [cena(k) for k in range(len(CENAS))]; B = {b: np.median([s[0][b] for s in S], 0) for b in S[0][0]}
        # as nuvens que sobraram, longe da estrada, e a sombra delas ganham a cor da mata em volta
        nuvem = binary_opening((B['blue'] > 0.10) | (B['nir'] < 0.12), np.ones((7, 7))); nuvem = binary_dilation(nuvem, iterations=9); w = gaussian_filter((~nuvem).astype(np.float32), 25) + 1e-4
        _g['sat'] = ({b: np.where(nuvem, gaussian_filter(np.where(nuvem, 0, v), 25) / w, v) for b, v in B.items()}, S[0][1], S[0][2])
    return _g['sat']


def do_satelite(m, x, z, banda):
    from pyproj import Transformer
    if 'utm' not in _g: _g['utm'] = Transformer.from_crs(4326, 32722, always_xy=True)
    B, x0, y0 = satelite(); la, lo = P.ll(*m.en(x, z)); u, v = _g['utm'].transform(lo, la); return map_coordinates(B[banda], [(y0 - v) / 10 - 0.5, (u - x0) / 10 - 0.5], order=1, mode='reflect')


def relevo(m):
    """A grade de 60 m até 5 km da estrada e, nos quadros a até 480 m dela, a de 15 m; as duas com a altura da mata."""
    Q, MARG = 60.0, 5000.0; x0, z0 = m.px.min() - MARG, m.pz.min() - MARG; nx, nz = int((m.px.max() + MARG - x0) / Q) + 1, int((m.pz.max() + MARG - z0) / Q) + 1; y0 = m.z[m.largada]; gx, gz = np.meshgrid(x0 + Q * np.arange(nx), z0 + Q * np.arange(nz))
    verde = np.stack([do_satelite(m, gx, gz, b) for b in ('red', 'nir', 'swir16')]); ndvi = (verde[1] - verde[0]) / (verde[1] + verde[0] + 1e-4); mata = (ndvi > 0.78) & (verde[2] < 0.14); E, N = m.en(gx, gz); h = copa(E, N, 14); h = np.where(h < 0, 13.0 * mata, h); mata = np.where(copa(E, N) < 0, mata, h > 6.5)
    d = m.rua.query(np.c_[gx.ravel(), gz.ravel()])[0].reshape(gx.shape); H = np.where(d < 700, chao(m, E, N, False), chao30(E, N)) + suave(33, 50, d) * np.where(h > 4, h * 0.94, 0)
    R = {'x0': round(x0, 1), 'z0': round(z0, 1), 'passo': Q, 'nx': nx, 'nz': nz, 'dm': b64(np.clip(np.round((H - y0) * 10), -32000, 32000), '<i2'), 'mata': base64.b64encode(np.packbits(mata.ravel(), bitorder='little').tobytes()).decode('ascii')}; m.R = R
    fino, quadro, q = 15.0, 8, 0.5; lado = quadro * int(Q / fino); L = quadro * Q; blocos, dados = [], []
    for bz in range((nz - 1) // quadro):
        for bx in range((nx - 1) // quadro):
            xa, za = x0 + bx * L, z0 + bz * L; c = np.stack(np.meshgrid(np.linspace(xa, xa + L, 9), np.linspace(za, za + L, 9)), -1).reshape(-1, 2)
            if m.rua.query(c)[0].min() > 480: continue
            fx, fz = np.meshgrid(xa + fino * np.arange(lado + 1), za + fino * np.arange(lado + 1)); e, n = m.en(fx, fz); v = np.round((chao(m, e, n, False) + mata_por_cima(m, e, n, fx, fz) - y0) / q).astype(int); di = np.clip(np.diff(v, axis=1), -127, 127); v = np.concatenate([v[:, :1], v[:, :1] + np.cumsum(di, 1)], 1)
            blocos.append([bx, bz]); dados.append(b''.join(v[l, :1].astype('<i2').tobytes() + di[l].astype('i1').tobytes() for l in range(lado + 1)))
    R['fino'] = {'passo': fino, 'quadro': quadro, 'q': q, 'blocos': blocos, 'd': base64.b64encode(b''.join(dados)).decode('ascii')}; print(f'  relevo: {nx} x {nz} pontos de 60 m, {mata.mean() * 100:.0f}% de mata, e {len(blocos)} quadros de 15 m, {sum(map(len, dados)) // 1024} KB'); return R


def montanhas(m):
    """Além da grade: o Marumbi e o Ibitiraquire, a baía de Antonina e a planície, em anéis em volta da estrada, já com a curvatura da Terra."""
    naz, r = 480, [7000, 7900, 9000, 10400, 12000, 14000, 16500, 19500, 23000, 27000, 32000, 37000]; cx, cz = float(m.px.min() + m.px.max()) / 2, float(m.pz.min() + m.pz.max()) / 2; assert np.hypot(m.px - cx, m.pz - cz).max() < r[0] - 1200; a = np.arange(naz) / naz * 2 * np.pi; H = np.full((len(r), naz), -99.0)
    for k, d in enumerate(r):               # em cada anel, o ponto mais alto da fatia até o anel seguinte, para a crista não sumir entre dois
        fim = r[k + 1] if k + 1 < len(r) else d * 1.08
        for dd in np.linspace(d, fim, 9)[:-1]:
            for da in (-0.33, 0, 0.33): e, n = m.en(cx + dd * np.cos(a + da * 2 * np.pi / naz), cz + dd * np.sin(a + da * 2 * np.pi / naz)); H[k] = np.maximum(H[k], copernicus(e, n))
    H = np.maximum(H, 0) - (np.array(r)[:, None] ** 2) * 0.87 / (2 * 6371000.0); print(f'  montanhas: até {H.max():.0f} m'); return {'cx': round(cx, 1), 'cz': round(cz, 1), 'naz': naz, 'r': r, 'h': b64(np.round(H - m.z[m.largada]), '<i2')}


def foto(m):
    """A cor de longe, 10 m por ponto, sobre a área do relevo."""
    from PIL import Image
    R = m.R; w, h = (R['nx'] - 1) * 60, (R['nz'] - 1) * 60; p = 10.0; nc, nl = int(w / p), int(h / p); x, z = np.meshgrid(R['x0'] + p * (np.arange(nc) + 0.5), R['z0'] + p * (np.arange(nl) + 0.5)); C = np.stack([do_satelite(m, x, z, b) for b in ('red', 'green', 'blue')], -1)
    # a névoa do litoral deixa um fundo azulado em todas as bandas: sai o escuro da água da serra; e a cor fica entre a do satélite e a das folhas vistas de perto
    C = np.maximum(C - np.array([0.002, 0.004, 0.004]), 0.001) * np.array([3.5, 3.05, 2.6]); C = np.clip(C, 0, 0.8); s = np.where(C <= 0.0031308, C * 12.92, 1.055 * C ** (1 / 2.4) - 0.055); Image.fromarray((s * 255).astype(np.uint8)).save(DESTINO + '.jpg', quality=80); print(f'  foto: {nc} x {nl}, {os.path.getsize(DESTINO + ".jpg") // 1024} KB, cor média {(s.mean((0, 1)) * 255).round()}'); return {'x0': R['x0'], 'z0': R['z0'], 'w': w, 'h': h}


# ---------- a mata ----------

ALTA, MEDIA, BAIXA, ARAUCARIA, PINHEIRO = 1, 2, 3, 4, 5


def arvores(m):
    """Cada copa que o mapa de 1 m mostra a até 52 m da estrada, com a altura; no planalto uma parte é araucária ou pínus."""
    x0, z0 = math.floor(m.px.min() - 60), math.floor(m.pz.min() - 60); nc, nl = int(m.px.max() + 60 - x0), int(m.pz.max() + 60 - z0); M = np.zeros((nl, nc), bool); M[(m.pz - z0).astype(int), (m.px - x0).astype(int)] = True; perto = distance_transform_edt(~M) < 66; li, co = np.nonzero(perto); C = np.zeros((nl, nc), np.float32)
    x, z = x0 + co + 0.5, z0 + li + 0.5; C[li, co] = np.maximum(copa(*m.en(x, z)), 0); L = gaussian_filter(C, 0.8); pico = (C > 2.6) & (L >= maximum_filter(L, 3)); li, co = np.nonzero(pico & perto); h = C[li, co]; x, z = x0 + co + 0.5, z0 + li + 0.5; print(f'  copas vistas: {len(h)}', end='')
    # o mapa funde copas vizinhas da mata fechada: entre os picos entram pontos de uma malha de 4 m sacudida, com a altura de lá
    rs = np.random.default_rng(77); gx, gz = np.meshgrid(np.arange(0, nc, 4.0), np.arange(0, nl, 4.0)); gx = (gx + rs.random(gx.shape) * 3.6).ravel(); gz = (gz + rs.random(gz.shape) * 3.6).ravel(); ok = (gx < nc - 1) & (gz < nl - 1); gx, gz = gx[ok], gz[ok]; a, b = gz.astype(int), gx.astype(int); ok = perto[a, b] & (C[a, b] > 4.5); x = np.r_[x, x0 + gx[ok]]; z = np.r_[z, z0 + gz[ok]]; h = np.r_[h, C[a, b][ok] * (0.72 + 0.3 * rs.random(ok.sum()))]
    d, i = m.rua.query(np.c_[x, z]); lado = np.where((x - m.px[i]) * -m.tz[i] + (z - m.pz[i]) * m.tx[i] > 0, 1, -1); hw = m.larg[i] / 2; muro = np.where(lado > 0, m.muro[1]['tipo'][i] != NADA, m.muro[-1]['tipo'][i] != NADA); plano = np.where(lado > 0, m.b[1]['plano'][i], m.b[-1]['plano'][i]); ok = (d < 52 + np.where(lado > 0, m.recuo[1][i], m.recuo[-1][i])) & (d > hw + 1.7 + 0.5 * muro) & ~((plano > 5) & (d < hw + 3.2)); dr = leito(*m.en(x, z)); ok &= dr[0] > dr[1] / 2 + 0.5
    x, z, h, d, i = (v[ok] for v in (x, z, h, d, i)); ordem = np.argsort(-h + 0.25 * d); usado = {}; fica = []
    for k in ordem:
        r = 2.1 if d[k] < 11 else 2.9 if d[k] < 20 else 4.4 if d[k] < 33 else 6.4; c = (int(x[k] // 7), int(z[k] // 7))
        if any((x[k] - x[j]) ** 2 + (z[k] - z[j]) ** 2 < r * r for a in (-1, 0, 1) for b in (-1, 0, 1) for j in usado.get((c[0] + a, c[1] + b), ())): continue
        usado.setdefault(c, []).append(k); fica.append(k)
    k = np.array(fica); x, z, h, d, i = (v[k] for v in (x, z, h, d, i)); alto = (i + m.i0 > 13600) * suave(13600, 15000, i + m.i0); sorte = rs.random(len(k)); tipo = np.where(h > 13, ALTA, np.where(h > 7, MEDIA, BAIXA)); tipo = np.where((sorte < 0.13 * alto) & (h > 9), ARAUCARIA, tipo); tipo = np.where((sorte > 0.93 - 0.05 * alto) & (alto > 0.5) & (h > 11), PINHEIRO, tipo)
    q = np.clip(np.round(np.log(np.maximum(h, 1.2) / 1.2) / math.log(1.125)), 0, 31).astype(int); o = np.argsort(i, kind='stable'); A = empacotar(x, z, (tipo * 32 + q).astype(float), 1, o); A['codigo'] = 1; m.arv = (x, z, h, tipo)
    print(f', {len(x)} plantadas ({np.mean(d < 12) * 100:.0f}% a menos de 12 m do eixo); altura mediana {np.median(h):.1f} m; {np.sum(tipo == ARAUCARIA)} araucárias e {np.sum(tipo == PINHEIRO)} pínus'); return A


def casas(m):
    """Construções a até 130 m da estrada, do mapa: [x, z, rumo, comprimento, largura, altura do chão, altura]."""
    out, cantos = [], []
    for lo, la, rumo, comp, larg, alt in json.load(open(os.path.join(GEO, 'casas_graciosa.json'))):
        e, n = P.xy(la, lo); x, z = float(e - m.e0), float(m.n0 - n); d, i = m.rua.query((x, z)); r = -math.radians(rumo); g = r - math.atan2(m.tz[i], m.tx[i]); meia = (abs(math.cos(g)) * larg + abs(math.sin(g)) * comp) / 2
        if d > 130 or comp * larg < 12 or d - meia < m.larg[i] / 2 + 1.2: continue
        cantos.append([(x + a * comp / 2 * math.cos(r) - b * larg / 2 * math.sin(r), z + a * comp / 2 * math.sin(r) + b * larg / 2 * math.cos(r)) for a in (-1, 1) for b in (-1, 1)]); out.append([round(x, 1), round(z, 1), round(r, 3), round(comp, 1), round(larg, 1), 0, round(float(max(alt or 0, 2.9 + 0.012 * min(comp * larg, 160))), 1)])
    c = np.array(cantos); y = chao(m, *m.en(c[..., 0], c[..., 1]), False).min(1) - m.z[m.largada]
    for casa, v in zip(out, y): casa[5] = round(float(v), 1)
    print(f'  construções perto da estrada: {len(out)}'); return out


def umido(m):
    """Quanto o piso está úmido, de 0 a 1, a cada 10 m: na sombra fechada, onde corre água da encosta e no alto da serra ele não seca."""
    k = np.arange(0, m.n, 10); f = gaussian_filter1d((m.sol[np.minimum(k // 3, len(m.sol) - 1), 8:13].min(1) > 1).astype(float), 2.5); r = lambda e, q: ruido(k / e, k * 0.0, q); a = np.zeros(m.n)
    for p, q in m.pontes.values(): a[max(0, p - 18):q + 18] = 1
    u = np.clip(0.75 * f - 0.36 + 0.42 * r(130, 71) + 0.25 * r(47, 72) + 0.5 * gaussian_filter1d(a, 8)[k], 0, 1); L = slice(m.largada // 10, m.chegada // 10); print(f'  úmido em {np.mean(u[L] > 0.45) * 100:.0f}% da estrada'); z = '0' * len(k); return {'passo': 10, 'umido': base36(u), 'pista': z, 'beira': z}


TEXTOS = {
    'nome': 'Estrada da Graciosa', 'nome_invertido': 'Estrada da Graciosa (invertida)', 'local': 'Paraná, Brasil',
    'descricao': 'A subida da Serra do Mar que abre o Rally da Graciosa: curvas de paralelepípedo debaixo da Mata Atlântica, hortênsias, muretas de pedra e pontes, do Rio Mãe Catira, a 160 m, até o Portal, no planalto, a 850 m.',
    'descricao_invertida': 'A Estrada da Graciosa ao contrário: larga no Portal, no planalto, e desce a Serra do Mar pelos paralelepípedos, curva atrás de curva dentro da Mata Atlântica, até o pé da serra.',
    'fonte': 'Traçado, pontes, recantos e piso: © colaboradores do OpenStreetMap, ODbL 1.0, pelo Overture Maps. Altura das árvores: Meta e World Resources Institute, CC BY 4.0. Relevo: ANADEM (UFRGS e ANA) e Copernicus DEM, © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, do programa Copernicus da União Europeia e da ESA. Cor de longe: Sentinel-2, Copernicus. Folhas, cascas, pedras e pisos: Poly Haven, CC0. O corte do barranco, as muretas e as defensas são modelados por fotos e vídeos.'}


def salvar(m, extra):
    r2 = lambda v, k=2: [round(float(t), k) for t in v]; y0 = float(m.z[m.largada]); no = len(OFS); S = {}
    for l in (1, -1):       # além da folga a seção não aparece: repete o último valor, que assim quase não ocupa lugar
        h = np.round(m.sec[l] * 100); f = np.minimum(np.searchsorted(OFS, m.folga[l] + 12), no - 1); S[l] = np.where(np.arange(no) > f[:, None], h[np.arange(len(h)), f][:, None], h)
    la, lo = P.ll(m.e0, m.n0); u8 = lambda v, p: b64(np.clip(np.round(np.asarray(v)[::2] / p), 0, 255), 'u1'); tipo = lambda l: ''.join(str(int(v)) for v in m.muro[l]['tipo'][::2]); D, E = m.muro[1], m.muro[-1]; em = lambda s: round(m.em(s))
    saida = {'versao': 1, 'id': 'graciosa', 'origem_latlon': [round(float(la), 6), round(float(lo), 6)], 'altitude_largada': round(y0), 'largada': m.largada, 'chegada': m.chegada, 'nivel_mar': round(-y0, 1), 'laser': 1, 'tema': 'zelandia', 'visual': 'graciosa', 'vegetacao': {}, 'cristas': [], 'casas': [], 'piso': 'asfalto e paralelepípedo',
             'asfalto': [[a, b - 1] for a, b in trechos(~m.pedra)], 'pedra': [[a, b - 1] for a, b in trechos(m.pedra)], 'sup': '1' * m.n, 'px': r2(m.px, 3), 'pz': r2(m.pz, 3), 'py': r2(m.z - y0), 'larg': r2(m.larg), 'banco': r2(m.banco, 3),
             'secoes': {'passo': PASSO, 'ofs': OFS, 'n': len(m.k), 'b': b64(np.clip(np.r_[S[1], S[-1]], -32000, 32000), '<i2'), 'folgaD': r2(m.folga[1], 1), 'folgaE': r2(m.folga[-1], 1)},
             'muro': {'passo': 2, 'n': len(D['o'][::2]), 'd': u8(D['o'], 0.05), 'hd': u8(D['h'], 0.04), 'td': tipo(1), 'fd': u8(D['fundo'], 0.1), 'e': u8(E['o'], 0.05), 'he': u8(E['h'], 0.04), 'te': tipo(-1), 'fe': u8(E['fundo'], 0.1)},
             'marcos': {'portal': m.portal, 'pontes': {k: list(v) for k, v in m.pontes.items()}, 'recantos': [[em(a), em(b), l, w, nome] for a, b, l, w, nome in RECANTOS if nome]},
             'rios': [{'nome': r['nome'], 'w': float(r['w'][0]), 'p': [round(float(v), 1) for x, y, z in zip(*(np.r_[c[:-1:4], c[-1]] for c in (r['X'] - m.e0, r['z'] - y0, m.n0 - r['Y']))) for v in (x, y, z)]} for r in m.rios], **extra}
    json.dump(saida, open(DESTINO + '.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print('  ', os.path.getsize(DESTINO + '.json') // 1024, 'KB', {k: len(json.dumps(v)) // 1024 for k, v in saida.items() if len(json.dumps(v)) > 30000})


if __name__ == '__main__':
    baixar(); t0 = time.time(); m = Mapa(); perfil(m); beiras(m); rios(m); muros(m); recuo(m); secoes(m); folgas(m); extra = {'relevo': relevo(m), 'longe': montanhas(m), 'satelite': foto(m), 'sombra': sombra(m), 'fechada': fechada(m)}
    extra['inverno'] = umido(m); extra['arvores'] = arvores(m); extra['predios'] = casas(m); salvar(m, {**TEXTOS, **extra}); print(f'{time.time() - t0:.0f} s')
