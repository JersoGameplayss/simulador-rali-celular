"""
Great Orme: o que só essa especial tem, medido no laser de 1 m do País de Gales (chão e superfície).

  python ferramentas/orme.py            (depois do estagio_real.py orme)

A Marine Drive é uma prateleira de uns 7 m aberta na falésia: de um lado o muro de pedra e o mar, do outro o
paredão. A diferença entre a superfície e o chão mostra o muro como uma crista estreita, e é por ela que o
estagio_real.py acerta o eixo (`eixo_no_muro`). Este arquivo depois mede o que falta.
"""
import base64, json, math, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from geo import Laser

AQUI = os.path.dirname(os.path.abspath(__file__))
GEO = os.environ.get('GEO') or os.path.join(AQUI, 'geo_dados')
MEIA, GUIA, PASSEIO, MURO = 2.6, 0.12, (0.9, 2.2), 0.45      # m: meia pista, guia, largura do passeio e espessura do muro
TRECHO = (235, 7150)                                         # começo e fim da Marine Drive, em m do traçado de ida


class Superficie(Laser):
    """O mesmo levantamento, mas o que o laser vê de cima: muros, telhados e copas."""
    def _url(self, lev, cx, cy):
        u = super()._url(lev, cx, cy); return u and u.replace('/dtm/', '/dsm/').replace('dtm.tif', 'dsm.tif')


def lasers():
    q = ('gales', ['2020-2023'], GEO); return Laser(*q), Superficie(*q)


def faixa(chao, sup, proj, X, Y, o):
    """Altura do chão e a do que está em pé sobre ele, a `o` m do eixo (para a direita), em cada metro da estrada."""
    tx, ty = gaussian_filter1d(np.gradient(X), 3), gaussian_filter1d(np.gradient(Y), 3); l = np.hypot(tx, ty)
    la, lo = proj.ll(X[:, None] + o * (ty / l)[:, None], Y[:, None] - o * (tx / l)[:, None])
    T = np.nan_to_num(chao.alt(la, lo), nan=-3.0); return T, np.nan_to_num(sup.alt(la, lo), nan=-3.0) - T


def caminho(custo, pen=0.1):
    """Coluna de menor custo em cada linha, mudando no máximo uma coluna por linha (programação dinâmica)."""
    acc = custo[0].copy(); volta = np.zeros(custo.shape, np.int16); i_ = np.arange(custo.shape[1])
    for i in range(1, len(custo)):
        op = np.array([acc, np.r_[9e9, acc[:-1]] + pen, np.r_[acc[1:], 9e9] + pen]); b = op.argmin(0)
        volta[i] = i_ + np.array([0, -1, 1])[b]; acc = op.min(0) + custo[i]
    j = np.empty(len(custo), int); j[-1] = acc.argmin()
    for i in range(len(custo) - 1, 0, -1): j[i - 1] = volta[i, j[i]]
    return j


def muro(T, D, o, z):
    """Onde está o muro do lado do mar (m do eixo, negativo) e o pé do barranco do outro lado. O muro é a crista de 0,3 m ou
    mais entre 2,5 e 6,5 m, com o chão liso e nada em pé dela até a pista."""
    T = T - z[:, None]; S = gaussian_filter1d(D, 2, axis=0); c = o[(o >= -6.5) & (o <= -2.5)]; col = lambda v: np.searchsorted(o, v)
    dentro = np.stack([np.clip(S[:, col(q + 0.9):col(q + 2.6) + 1], 0, 1).mean(1) for q in c], 1)
    degrau = np.stack([np.abs(T[:, col(q + 0.5):col(q + 2.5) + 1]).max(1) for q in c], 1)
    crista = np.clip(S[:, col(-6.5):col(-2.5) + 1], 0, 0.7)
    j = caminho(-crista + 1.2 * dentro + 0.6 * np.clip(degrau - 0.35, 0, 1) + 0.02 * np.abs(c + 3.5))
    p = np.where(np.abs(o - c[j][:, None]) <= 0.8, np.clip(S - 0.12, 0, 1.2), 0); soma = p.sum(1)
    M = gaussian_filter1d(np.where(soma > 0.15, (p * o).sum(1) / np.maximum(soma, 1e-6), c[j]), 4)
    alto = gaussian_filter1d(T, 3, axis=0) > 0.35; alto[:, o < 1.5] = False
    pe = np.where(alto.any(1), o[alto.argmax(1)], 9.0); return M, gaussian_filter1d(np.minimum(pe, 9), 4)


def eixo_no_muro(proj, X, Y):
    """Põe o eixo no meio da pista de verdade, medindo a partir do muro: muro, passeio, guia e os 5,2 m de asfalto."""
    from estagio_real import suavizar_rumo
    chao, sup = lasers(); o = np.arange(-12, 14.01, 0.25)
    for volta, liso in enumerate((14, 10)):
        T, D = faixa(chao, sup, proj, X, Y, o); M, pe = muro(T, D, o, T[:, np.abs(o) < 2].mean(1)); s = np.arange(len(X))
        passeio = np.clip(gaussian_filter1d(pe - M, 25) - (MURO / 2 + GUIA + 2 * MEIA + 0.25), *PASSEIO)
        peso = np.clip((s - TRECHO[0] - 10) / 50, 0, 1) * np.clip((TRECHO[1] - 10 - s) / 50, 0, 1)
        d = gaussian_filter1d((M + MURO / 2 + passeio + GUIA + MEIA) * peso, liso, mode='nearest')
        psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); print(f'  eixo pelo muro: desvio médio {np.abs(d).mean():.2f} m, máx {np.abs(d).max():.2f} m')
        X, Y = suavizar_rumo(X + d * np.sin(psi), Y - d * np.cos(psi), sigma=3.5)
    return X, Y


# ---------- o mosaico inteiro: 7 x 5 km a 1 m ----------

CANTO, TAM = (274000, 385000), (5000, 7000)         # canto noroeste (grade britânica) e pontos (linhas, colunas)
MAR = 0.6                                           # altura do mar no jogo, sobre o zero do mapa: maré média, com as pedras da beira à vista
SOL = (195.0, 40.0)                                 # rumo e altura do sol, em graus: meio-dia de setembro


def mosaico():
    """(chão, superfície) em metros, linha 0 ao norte; NaN no mar. Os quadrados de 1 km vêm do catálogo do levantamento."""
    import requests, tifffile, concurrent.futures as cf
    pasta = os.path.join(GEO, 'laser_orme'); os.makedirs(pasta, exist_ok=True); out = []; chao = lasers()[0]
    for tipo in ('dtm', 'dsm'):
        arq = os.path.join(pasta, tipo + '.npy')
        if not os.path.exists(arq):
            M = np.full(TAM, np.nan, np.float32)
            def um(q):
                u = chao._url('', *q); f = u and os.path.join(pasta, u.split('/')[-1].replace('dtm.tif', tipo + '.tif'))
                if not u: return
                if not os.path.exists(f):
                    r = requests.get(u.replace('/dtm/', f'/{tipo}/').replace('dtm.tif', tipo + '.tif'), timeout=120)
                    if r.status_code != 200: return
                    open(f, 'wb').write(r.content)
                t = tifffile.TiffFile(f).pages[0]; a = t.asarray().astype(np.float32); a[a < -100] = np.nan; x, y = t.tags[33922].value[3:5]
                v = M[int(round(CANTO[1] - y)):, int(round(x - CANTO[0])):][:a.shape[0], :a.shape[1]]; m = np.isnan(v); v[m] = a[m]
            with cf.ThreadPoolExecutor(6) as ex: list(ex.map(um, [(274 + i, 380 + j) for i in range(7) for j in range(5)]))
            np.save(arq, M)
        out.append(np.load(arq))
    return out


class Mapa:
    """Contas entre os eixos do jogo (x para leste, z para o sul, y sobre a largada), a grade britânica e a latitude."""
    def __init__(self, D):
        from pyproj import Transformer
        from estagio_real import ESTAGIOS, Proj
        self.D, self.y0 = D, 0.0; self.proj = Proj(*ESTAGIOS['orme']['centro']); self.e0, self.n0 = map(float, self.proj.xy(*D['origem_latlon']))
        self.ida = Transformer.from_crs(4326, 27700, always_xy=True); self.volta = Transformer.from_crs(27700, 4326, always_xy=True)
        self.px, self.pz, self.py = (np.array(D[k], float) for k in ('px', 'pz', 'py')); n = len(self.px)
        tx, tz = gaussian_filter1d(np.gradient(self.px), 3), gaussian_filter1d(np.gradient(self.pz), 3); l = np.hypot(tx, tz); self.tx, self.tz = tx / l, tz / l
        self.chao, self.sup = mosaico(); self.s = np.arange(n)
    def ll(self, x, z): return self.proj.ll(np.asarray(x) + self.e0, self.n0 - np.asarray(z))
    def bng(self, x, z): la, lo = self.ll(x, z); return self.ida.transform(lo, la)
    def jogo(self, e, n):
        lo, la = self.volta.transform(e, n); x, y = self.proj.xy(la, lo); return np.asarray(x) - self.e0, self.n0 - np.asarray(y)
    def pixel(self, x, z): e, n = self.bng(x, z); return [CANTO[1] - np.asarray(n) - 0.5, np.asarray(e) - CANTO[0] - 0.5]
    def ler(self, M, x, z, ordem=1): return map_coordinates(M, self.pixel(x, z), order=ordem, mode='constant', cval=0.0)
    def ao_lado(self, d, i=slice(None)):
        """(x, z) a d m para a direita das estações i."""
        d = np.asarray(d, float); return self.px[i][:, None] - self.tz[i][:, None] * d, self.pz[i][:, None] + self.tx[i][:, None] * d


b64 = lambda a, t: base64.b64encode(np.asarray(a).astype(t).tobytes()).decode('ascii')
suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def larguras(m):
    """5,2 m na Marine Drive; na cidade e na praia, a faixa entre os carros estacionados, que o laser mostra."""
    s = m.s; cid = suave(7160, 7230, s); praia = 1 - suave(215, 260, s); k = np.abs(gaussian_filter1d(np.gradient(np.unwrap(np.arctan2(m.tz, m.tx))), 3))
    return 2 * MEIA + 1.8 * cid + 1.2 * praia + 1.4 * gaussian_filter1d(suave(1 / 26, 1 / 12, k), 8) * cid


def muros(m):
    """Os dois muros ao longo da estrada, a cada 2 m: distância do eixo e altura (0 onde não há)."""
    o = np.arange(-12, 14.01, 0.25); X, Z = m.ao_lado(o); T = m.ler(m.chao, X, Z); D = m.ler(m.sup, X, Z) - T; z = T[:, np.abs(o) < 2].mean(1); s = m.s
    M, _ = muro(T, D, o, z); alto = np.where(np.abs(o - M[:, None]) <= 1.0, gaussian_filter1d(D, 1.5, axis=0), 0).max(1)
    # a malha de 1 m espalha um muro de 45 cm: medido nela, o de 1,1 m aparece com uns 0,7 m
    he = np.clip(gaussian_filter1d(np.minimum(alto, 1.5), 12) * 1.25 + 0.2, 0.95, 1.25) * ((s > TRECHO[0]) & (s < TRECHO[1]))
    # do outro lado: muros de jardim da praia e o arrimo do Happy Valley, onde há uma crista seguida
    lado = (o >= 2.5) & (o <= 7.5); S = np.clip(gaussian_filter1d(D, 3, axis=0)[:, lado], 0, 1.6); c = o[lado]
    j = caminho(-S + 0.03 * np.abs(c - 3.8)); R = gaussian_filter1d(c[j], 5); hd = np.take_along_axis(S, j[:, None], 1)[:, 0]
    from scipy.ndimage import binary_closing, binary_opening
    trechos = [(95, 292), (318, 520), (6990, 7300)]; dentro = np.zeros(len(s), bool)
    for a, b in trechos: dentro[a:b] = True
    hd = np.where(dentro, np.clip(gaussian_filter1d(hd, 6) * 1.25, 0.7, 2.2), 0); M = -M
    # no pé das encostas de capim, o arrimo baixo de pedra seca que se vê nos vídeos: onde o chão sobe logo depois da beira sem ser paredão
    sobe = gaussian_filter1d((T[:, np.argmin(np.abs(o - 6.75))] - T[:, np.argmin(np.abs(o - 3.5))]) / 3.25, 5); baixo = (sobe > 0.32) & (sobe < 1.15) & (gaussian_filter1d(T[:, np.argmin(np.abs(o - 4.75))] - T[:, np.argmin(np.abs(o - 3.5))], 3) < 0.95) & (s > 545) & (s < 6960) & ~dentro
    baixo = binary_opening(binary_closing(baixo, np.ones(15)), np.ones(26)); R = np.where(baixo, np.array(m.D['larg']) / 2 + 0.95, R); hd = np.where(baixo, 0.5 + 0.07 * np.sin(s / 17) * np.sin(s / 41 + 1), hd); print(f'  arrimo baixo em {baixo.mean() * 100:.0f}% da estrada')
    # nas ruas da cidade, as grades e os blocos que fecham a especial, rente à guia; eles contornam as ilhas das duas rotatórias
    larg = np.array(m.D['larg']) / 2; e = larg + 0.55; d = larg + 0.55 + 1.9 * suave(7700, 7722, s) * (1 - suave(7768, 7790, s))
    for (x, y), raio, faixas in (((987.7, 452.2), 3.4, [(7712, 7778)]), ((1087.1, 525.9), 4.2, [(7582, 7632), (7866, 7914)])):
        cx, cz = m.jogo(277000 + x, 382000 + y); c = np.hypot(m.px - cx, m.pz - cz) - raio
        for a, b in faixas: e = np.where((s >= a) & (s <= b), np.clip(c, larg + 0.5, 12), e)
    e, d = gaussian_filter1d(e, 1.5), gaussian_filter1d(d, 1.5); rua_e, rua_d = s >= TRECHO[1] + 2, s > 7302
    e, he, d, hd = np.where(rua_e, e, M), np.where(rua_e, 1.05, he), np.where(rua_d, d, R), np.where(rua_d, 1.05, hd)
    # casa rente à pista: o muro passa por dentro da parede dela, que assim também para o carro
    m.em_casa = []
    for a, i, l in m.rente:
        o, h = (d, hd) if l > 0 else (e, he); ks = []
        for k in range(int(i.min()), int(i.max()) + 1):
            b = a[np.abs(i - k) <= 1]
            if len(b) and b.min() + 0.4 < (o[k] if h[k] > 0 else 5.0): o[k], h[k] = b.min() + 0.4, max(h[k], 1.0); ks.append(k)
        if ks: m.em_casa.append([ks[0], ks[-1], l])
    return e, he, d, hd


def secoes(m):
    S = m.D['secoes']; dir_, esq = np.array(S['dir']), np.array(S['esq'])
    m.D['secoes'] = {'passo': S['passo'], 'ofs': S['ofs'], 'n': len(dir_), 'b': b64(np.clip(np.round(np.r_[dir_, esq] * 100), -32000, 32000), '<i2'), 'folgaD': S['folgaD'], 'folgaE': S['folgaE']}


def sombra(m):
    """Até que altura do chão vai a sombra do paredão, dos prédios e das árvores (0: ali bate sol), como a da mata em Vargåsen, em meios metros."""
    a, sobe = math.radians(SOL[0]), math.tan(math.radians(SOL[1])); dist = [-110, -60, -34, -20, -12, -8, -5.5, -4, -2.6, -1.3, 0, 1.3, 2.6, 4, 5.5, 8, 12, 20, 34, 60, 110]; k = np.arange(0, len(m.px), 4)
    X, Z = m.ao_lado(np.array(dist, float), k); T = np.nan_to_num(m.chao, nan=0.0); C = np.nan_to_num(m.sup, nan=0.0); y = m.ler(T, X, Z); h = np.zeros(X.shape)
    for t in np.r_[np.arange(2.5, 60, 1.25), np.arange(60, 420, 3.0)]: h = np.maximum(h, m.ler(C, X + math.sin(a) * t, Z - math.cos(a) * t) - y - t * sobe)
    m.sol = h; print(f'  sombra: sol em {np.mean(h[:, 10] < 0.3) * 100:.0f}% da pista')
    m.D['sombra'] = {'passo': 4, 'dist': dist, 'n': len(k), 'q': 0.5, 'azimute': SOL[0], 'altura': SOL[1], 'd': ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[int(t)] for t in np.clip(np.round(h * 2), 0, 35).ravel())}


def relevo(m):
    """A grade de 60 m com o laser onde ele chega e uma de 10 m, para as falésias, nos quadros a até 600 m da estrada."""
    from scipy.spatial import cKDTree
    R = m.D['relevo']; nx, nz, P = R['nx'], R['nz'], R['passo']; y0 = m.y0; mar = np.isnan(m.chao); T = np.where(mar, -4.0, m.chao)
    antes = np.frombuffer(base64.b64decode(R['dm']), '<i2').reshape(nz, nx) / 10 + m.y0antigo; GX, GZ = np.meshgrid(R['x0'] + P * np.arange(nx), R['z0'] + P * np.arange(nz))
    li, co = m.pixel(GX, GZ); dentro = (li > 40) & (co > 40) & (li < TAM[0] - 40) & (co < TAM[1] - 40)
    H = np.where(dentro, map_coordinates(gaussian_filter(T, 16), [li, co], order=1, mode='nearest'), np.where(antes > 0.5, antes, -4.0)); R['dm'] = b64(np.clip(np.round((H - y0) * 10), -32000, 32000), '<i2')
    fino, quadro, q = 10.0, 8, 0.5; lado = quadro * int(P / fino); L = quadro * P; rua = cKDTree(np.stack([m.px[::5], m.pz[::5]], 1)); blocos, dados = [], []; Tl = gaussian_filter(T, 1.6)
    for bz in range((nz - 1) // quadro):
        for bx in range((nx - 1) // quadro):
            xa, za = R['x0'] + bx * L, R['z0'] + bz * L; c = np.stack(np.meshgrid(np.linspace(xa, xa + L, 7), np.linspace(za, za + L, 7)), -1).reshape(-1, 2)
            if rua.query(c)[0].min() > 600: continue
            fx, fz = np.meshgrid(xa + fino * np.arange(lado + 1), za + fino * np.arange(lado + 1)); h = map_coordinates(Tl, m.pixel(fx, fz), order=1, mode='nearest')
            if (h < MAR - 0.3).all(): continue
            v = np.round((h - y0) / q).astype(int); d = np.clip(np.diff(v, axis=1), -127, 127); v = np.concatenate([v[:, :1], v[:, :1] + np.cumsum(d, 1)], 1)
            blocos.append([bx, bz]); dados.append(b''.join(v[l, :1].astype('<i2').tobytes() + d[l].astype('i1').tobytes() for l in range(lado + 1)))
    R['fino'] = {'passo': fino, 'quadro': quadro, 'q': q, 'blocos': blocos, 'd': base64.b64encode(b''.join(dados)).decode('ascii')}
    print(f'  relevo: {len(blocos)} quadros de 10 m, {sum(map(len, dados)) // 1024} KB')


def montanhas(m):
    """O que se vê além da grade: Snowdonia, Anglesey e o Little Orme, em anéis em volta do morro (Copernicus), já com a curvatura da Terra."""
    from geo import DEM
    dem = DEM([(53, -4), (53, -5), (52, -4), (52, -5)], GEO); naz, r = 480, [5200, 6200, 7400, 8800, 10500, 12500, 15000, 18000, 21500, 25500, 30000, 35000, 41000]
    cx, cz = float(m.px.mean()), float(m.pz.mean()); a = np.arange(naz) / naz * 2 * np.pi; H = np.full((len(r), naz), -9.0)
    for k, d in enumerate(r):       # em cada anel, o ponto mais alto da fatia até o anel seguinte, para a crista não sumir entre dois
        fim = r[k + 1] if k + 1 < len(r) else d * 1.17
        for dd in np.linspace(d, fim, 9)[:-1]:
            for da in (-0.33, 0, 0.33): la, lo = m.ll(cx + dd * np.cos(a + da * 2 * np.pi / naz), cz + dd * np.sin(a + da * 2 * np.pi / naz)); H[k] = np.maximum(H[k], np.nan_to_num(dem.alt(la, lo), nan=-9))
    H = np.where(H > 1.0, H, -9.0) - (np.array(r)[:, None] ** 2) * 0.87 / (2 * 6371000.0)
    m.D['longe'] = {'cx': round(cx, 1), 'cz': round(cz, 1), 'naz': naz, 'r': r, 'h': b64(np.round(H - m.y0), '<i2')}; print(f'  montanhas: até {H.max():.0f} m')


def poligonos():
    """Contornos das construções do Overture, em metros da grade britânica (guardados em construcoes_orme.json)."""
    arq = os.path.join(GEO, 'construcoes_orme.json')
    if not os.path.exists(arq):
        from pyproj import Transformer
        from shapely import wkb
        from geo import _ler_caixa
        from estagio_real import ESTAGIOS
        T = Transformer.from_crs(4326, 27700, always_xy=True); tb, _ = _ler_caixa('theme=buildings/type=building', ['geometry', 'bbox'], ESTAGIOS['orme']['caixa'], None); out = []
        for r in tb.to_pylist():
            g = wkb.loads(r['geometry'])
            for p in getattr(g, 'geoms', [g]): e, n = T.transform(*np.array(p.exterior.coords)[:, :2].T); out.append([[round(float(a), 2), round(float(b), 2)] for a, b in zip(e, n)])
        json.dump(out, open(arq, 'w'))
    return json.load(open(arq))


# m: quanto o mapa (WGS84 levado para a grade britânica pela fórmula, sem a grade de correção OSTN15) fica fora do laser, medido por
# correlação dos 4 mil telhados; e o contorno do mapa que não é casa (um recuo com carro parado na foto aérea)
DATUM, SEM_CASA = (0.5, -2.0), (-672, -373)


def casas_no_laser(m):
    """As construções do mapa, em metros da grade britânica. Rente à Marine Drive, onde um ou dois metros põem uma casa dentro da pista, cada
    uma vai para onde o laser vê o telhado dela, sem passar da beira."""
    from shapely import contains_xy
    from shapely.affinity import translate
    from shapely.geometry import Polygon
    from scipy.spatial import cKDTree
    G = [Polygon(p).buffer(0) for p in poligonos()]; G = [g for g in (max(getattr(g, 'geoms', [g]), key=lambda q: q.area) for g in G if not g.is_empty) if g.area > 14]
    alto = np.nan_to_num(m.sup - m.chao, nan=0.0) > 2.2; rua = cKDTree(np.stack([m.px, m.pz], 1)); larg = np.array(m.D['larg']) / 2; fica = []; m.rente = []
    def lados(g):
        X, Z = m.jogo(*np.array(g.segmentize(0.5).exterior.coords).T); _, i = rua.query(np.stack([X, Z], 1)); return (X - m.px[i]) * -m.tz[i] + (Z - m.pz[i]) * m.tx[i], i
    def nota(g, v):
        q = translate(g, *v); x0, y0, x1, y1 = q.buffer(2).bounds; xs, ys = np.meshgrid(np.arange(math.floor(x0) + 0.5, x1), np.arange(math.floor(y0) + 0.5, y1))
        a = contains_xy(q, xs, ys); r = contains_xy(q.buffer(1.6), xs, ys) & ~a; h = alto[(CANTO[1] - ys).astype(int), (xs - CANTO[0]).astype(int)]
        return h[a].mean() - 0.6 * h[r].mean() - 0.02 * math.hypot(v[0] - DATUM[0], v[1] - DATUM[1]) if a.any() else -9
    for g in G:
        d, i = lados(g); k = int(np.abs(d).argmin()); X, Z = m.jogo(g.centroid.x, g.centroid.y)
        if math.hypot(X - SEM_CASA[0], Z - SEM_CASA[1]) < 8: continue
        if abs(d[k]) > 32 or not TRECHO[0] < i[k] < TRECHO[1]: fica.append(g); continue
        g = translate(g, *max(((DATUM[0] + a / 2, DATUM[1] + b / 2) for a in range(-8, 9) for b in range(-8, 9)), key=lambda v: nota(g, v))); d, i = lados(g); k = int(np.abs(d).argmin())
        falta = larg[i[k]] + 0.2 - abs(d[k])
        if falta > 2.5: continue
        if falta > 0: l = np.sign(np.median(d)); g = translate(g, -m.tz[i[k]] * l * falta, -m.tx[i[k]] * l * falta); d, i = lados(g)
        fica.append(g)
        k = int(np.abs(d).argmin()); x, y = g.centroid.x, g.centroid.y
        if abs(d[k]) < 9 and m.sup[int(CANTO[1] - y), int(x - CANTO[0])] > m.ler(m.chao, m.px[i[k:k + 1]], m.pz[i[k:k + 1]])[0] + 1.5: m.rente.append((np.abs(d), i, int(np.sign(np.median(d)))))       # (e mais alta que a pista)
    m.casas = fica; print(f'  casas: {len(fica)} de {len(G)}, {len(m.rente)} rente à Marine Drive')


def predios(m):
    """Construções com a altura do laser. Perto da estrada, o contorno: [chão, beiral, cumeeira, paredes à vista (bits), x, z, x, z...]; as outras,
    a caixa que as contém, em sete inteiros de 16 bits: x e z (25 cm), chão e altura (10 cm), rumo (miliésimos de radiano), comprimento e largura (10 cm)."""
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    from scipy.spatial import cKDTree
    rua = cKDTree(np.stack([m.px, m.pz], 1)); C = np.nan_to_num(m.sup - m.chao, nan=0.0); T = np.nan_to_num(m.chao, nan=0.0); G = m.casas; arv = STRtree(G); dados = []
    def medir(g):
        x0, y0, x1, y1 = g.bounds; xs, ys = np.meshgrid(np.arange(math.floor(x0) + 0.5, x1, 1), np.arange(math.floor(y0) + 0.5, y1, 1)); from shapely import contains_xy
        d = contains_xy(g, xs, ys); li, co = (CANTO[1] - ys[d]).astype(int), (xs[d] - CANTO[0]).astype(int); ok = (li >= 0) & (co >= 0) & (li < TAM[0]) & (co < TAM[1]); li, co = li[ok], co[ok]
        if len(li) < 6: return None
        h = C[li, co]; h = h[h > 1.8]; return None if len(h) < 6 else (float(np.percentile(T[li, co], 20)), float(np.percentile(h, 35)), float(np.percentile(h, 96)), h)
    alto = {}; perto, longe = [], []
    for k, g in enumerate(G): dados.append(medir(g)); alto[k] = dados[-1][2] if dados[-1] else 0
    for k, g in enumerate(G):
        if not dados[k]: continue
        z, b, c, _ = dados[k]; X, Z = m.jogo(*np.array(g.exterior.coords).T); d, i = rua.query(np.stack([X, Z], 1)); q = int(d.argmin())
        if d[q] < 60 and (i[q] > 7100 or i[q] < 330) or d[q] < 32:
            p = g.simplify(0.45); p = np.array(p.exterior.coords)[:-1]
            if Polygon(p).exterior.is_ccw: p = p[::-1]
            vis = 0
            for e, (u, v) in enumerate(zip(p, np.roll(p, -1, 0))):       # parede encostada na do vizinho não aparece
                w = v - u; L = math.hypot(*w)
                if L < 0.3: continue
                fora = Point(*((u + v) / 2 + 0.8 * np.array([-w[1], w[0]]) / L)); viz = [j for j in arv.query(fora) if j != k and G[j].contains(fora)]
                if not viz or max(alto[j] for j in viz) < c - 2.5: vis |= 1 << e
            X, Z = m.jogo(*p.T); perto.append([round(z - m.y0, 1), round(b, 1), round(c, 1), vis] + [round(float(t), 1) for a in zip(X, Z) for t in a])
        elif d[q] < 1500 and not no_pier(*[np.mean(v) for v in m.jogo(*np.array(g.exterior.coords).T)]):
            r = np.array(g.minimum_rotated_rectangle.exterior.coords); a, bb = r[1] - r[0], r[2] - r[1]; la, lb = np.hypot(*a), np.hypot(*bb)
            if la < lb: a, la, lb = bb, lb, la
            f = min(1.0, g.area / (la * lb)); X, Z = m.jogo(r[:4, 0].mean(), r[:4, 1].mean()); X2, Z2 = m.jogo(r[:4, 0].mean() + a[0], r[:4, 1].mean() + a[1])
            longe.append([round(float(X) * 4), round(float(Z) * 4), round((z - m.y0) * 10), round(max(2.2, (b + c) / 2) * 10), round(math.atan2(float(Z2 - Z), float(X2 - X)) * 1000), round(la * 10 * math.sqrt(f)), round(lb * 10 * math.sqrt(f))])
    m.D['predios'] = perto; m.D['caixas'] = {'n': len(longe), 'b': b64(np.clip(longe, -32000, 32000), '<i2')}; m.D['casas'] = []
    print(f'  construções: {len(perto)} com o contorno, {len(longe)} em caixa')


# o píer (metros do jogo): o que o laser vê em cima dele não é árvore nem casa; o jogo o desenha à parte
PIER = [(1130, -609), (1152, -634), (1185, -659), (1226, -688), (1252, -717), (1267, -742), (1277, -772), (1286, -811), (1294, -840), (1467, -1054), (1495, -1082)]


def no_pier(x, z):
    from shapely import contains_xy
    from shapely.geometry import LineString
    return contains_xy(LineString(PIER[8:]).buffer(12).union(LineString(PIER[9:]).buffer(48)).union(LineString(PIER[:9]).buffer(7)), x, z)


def arvores(m):
    """Moitas e árvores: os topos da superfície acima do chão, fora das construções, das ruas e dos muros. Nas ruas da cidade, o que encosta em prédio é
    toldo e o que é baixo é carro parado, que no dia do rali não estão lá; o que é alto e fino é poste, e vai à parte: [x, z, altura]."""
    from cobertura import empacotar
    from geo import carregar
    from PIL import Image, ImageDraw
    from scipy.ndimage import distance_transform_edt, maximum_filter
    from scipy.spatial import cKDTree
    C = np.nan_to_num(m.sup - m.chao, nan=0.0); mapa = Image.new('L', TAM[::-1], 0); des = ImageDraw.Draw(mapa); P = lambda e, n: list(zip(np.asarray(e) - CANTO[0], CANTO[1] - np.asarray(n)))
    for g in m.casas: p = P(*np.array(g.buffer(1.6).exterior.coords).T); des.polygon(p, fill=255)
    ruas = Image.new('L', TAM[::-1], 0); dr = ImageDraw.Draw(ruas); LR = dict(secondary=10, tertiary=9, residential=9, unclassified=8, primary=11, service=5, living_street=7)
    for s in carregar('orme', GEO):
        if s['classe'] not in LR: continue
        lo, la = np.array(s['xy'] if 'xy' in s else s['ll']).T; p = P(*m.ida.transform(lo, la)); dr.line(p, fill=LR[s['classe']] * 10, width=LR[s['classe']])
    casa, rua_ = np.asarray(mapa) > 0, np.asarray(ruas) > 0; m.mapa_casa, m.mapa_rua = casa, np.asarray(ruas)
    H = np.where(casa | (rua_ & (C < 3.2)), 0, C); pico = (H > 1.1) & (H == maximum_filter(H, 3)) & (H < 26); li, co = np.nonzero(pico); h = H[li, co]
    x, z = m.jogo(co + CANTO[0] + 0.5, CANTO[1] - li - 0.5); rua = cKDTree(np.stack([m.px, m.pz], 1)); d, i = rua.query(np.stack([x, z], 1), distance_upper_bound=158); ok = np.isfinite(d) & (d > 4.6) & ~no_pier(x, z); x, z, h, d, i = (v[ok] for v in (x, z, h, d, i))
    ao_lado = (x - m.px[i]) * -m.tz[i] + (z - m.pz[i]) * m.tx[i]; ok = np.abs(ao_lado) > 4.6; x, z, h, d, i, ao_lado = (v[ok] for v in (x, z, h, d, i, ao_lado))       # (nem na rua que segue depois do fim)
    lado = np.where(ao_lado > 0, 1, -1); ok = ~((lado < 0) & (d < m.muro[0][i] + 1.2) & (m.muro[1][i] > 0)); x, z, h, d, i = (v[ok] for v in (x, z, h, d, i))
    li, co = np.floor(m.pixel(x, z)[0] + 0.5).astype(int), np.floor(m.pixel(x, z)[1] + 0.5).astype(int); parede = distance_transform_edt(~casa)[li, co]; cheio = np.array([(C[a - 2:a + 3, b - 2:b + 3] > 0.5 * t).sum() for a, b, t in zip(li, co, h)])
    cidade = i > 7290; fino = cidade & (cheio <= 4) & (h > 2.6) & (parede > 1.5) & (d < 75); m.D['postes'] = [[round(float(a), 1), round(float(b), 1), round(float(c), 1)] for a, b, c in zip(x[fino], z[fino], h[fino])]
    ok = ~cidade | ((cheio > 6) & (h > 1.1) & (parede > 4) & ((h > 2.7) | (d > 60) | (cheio > 18))); x, z, h, d, i = (v[ok] for v in (x, z, h, d, i))
    ordem = np.argsort(-h); usado = {}; fica = []                             # da mais alta para a mais baixa, com espaço entre elas
    for k in ordem:
        r = max((1.7 if d[k] < 30 else 2.6 if d[k] < 70 else 4.2), 0.34 * h[k]); c = (int(x[k] // 5), int(z[k] // 5))
        if any((x[k] - x[j]) ** 2 + (z[k] - z[j]) ** 2 < r * r for a in (-1, 0, 1) for b in (-1, 0, 1) for j in usado.get((c[0] + a, c[1] + b), ())): continue
        usado.setdefault(c, []).append(k); fica.append(k)
    k = np.array(fica); o = np.argsort(i[k], kind='stable'); m.D['arvores'] = empacotar(x[k], z[k], h[k], 0.12, o); print(f"  plantas: {len(k)}, {np.mean(h[k] > 3) * 100:.0f}% com mais de 3 m; {len(m.D['postes'])} postes")


# cor (sRGB) de cada vegetação do mapa da NRW, como se vê nos vídeos: capim ralo, samambaia seca, urze, tojo
HABITAT = {'D.7': (124, 118, 76), 'B.4': (104, 128, 62), 'B.3.1': (122, 124, 72), 'C.1.1': (124, 94, 58), 'A.2.1': (70, 82, 46), 'D.1.1': (98, 84, 60), 'I.1.3': (152, 150, 140), 'I.1.2.2': (142, 138, 128),
           'I.1.4.2': (146, 142, 132), 'A.1.1.1': (62, 80, 42), 'I.2.2': (136, 122, 100), 'H.8.1': (118, 116, 92), 'H.8.4': (112, 118, 70)}


def habitats(m):
    import requests
    arq = os.path.join(GEO, 'gales', 'nrw_phase1_vegetation_voronoi.json'); os.makedirs(os.path.dirname(arq), exist_ok=True)
    if not os.path.exists(arq):
        q = requests.get('https://datamap.gov.wales/geoserver/ows', timeout=120, params=dict(service='WFS', version='2.0.0', request='GetFeature', typeNames='geonode:nrw_phase1_vegetation_voronoi', outputFormat='application/json',
                         srsName='EPSG:27700', bbox='274500,381500,278800,384500,EPSG:27700', count=3000)); q.raise_for_status(); json.dump(q.json()['features'], open(arq, 'w'))
    return json.load(open(arq))


CENA = 'sentinel-s2-l2a-cogs/30/U/VE/2023/9/S2A_30UVE_20230904_0_L2A/'        # 4 de setembro de 2023, 2% de nuvem, maré alta
SOL_CENA = (163.0, 43.0)


def fotos(m):
    """Duas fotos do chão: a de longe é a do Sentinel-2 (10 m por ponto); a de perto, do morro e da cidade, tem 2,5 m por ponto e é montada aqui:
    a cor é a do satélite, sem a sombra das encostas, e o miúdo (rocha, moitas, ruas, telhados, areia) vem do laser e do mapa de vegetação."""
    from geo import baixar_satelite, carregar
    from pyproj import Transformer
    from PIL import Image, ImageDraw
    from scipy.ndimage import zoom
    R = m.D['relevo']; destino = os.path.join(AQUI, '..', 'dados', 'estagios', 'orme'); x0, z0 = R['x0'], R['z0']; w, h = R['passo'] * (R['nx'] - 1), R['passo'] * (R['nz'] - 1)
    la, lo = m.ll([x0 - 80, x0 + w + 80], [z0 + h + 80, z0 - 80]); B, sx, sy, _ = baixar_satelite('orme', CENA, 32630, (lo[0], la[0], lo[1], la[1]), GEO, bandas=('blue', 'green', 'red', 'nir')); T = Transformer.from_crs(4326, 32630, always_xy=True)
    def satelite(X, Z):
        la, lo = m.ll(X, Z); e, n = T.transform(lo, la); return np.stack([map_coordinates(B[b], [(sy - n) / 10 - 0.5, (e - sx) / 10 - 0.5], order=1, mode='nearest') for b in ('red', 'green', 'blue')], -1)
    tom = lambda c: np.clip((lambda g: g + (c - g) * 0.98)(c.mean(-1, keepdims=True)) * 2.5 * np.array([1.06, 0.98, 0.92]), 0, 1)
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055); linear = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    grade = lambda x0, z0, w, h, p: np.meshgrid(x0 + p * (np.arange(int(w / p)) + 0.5), z0 + p * (np.arange(int(h / p)) + 0.5))
    X, Z = grade(x0, z0, w, h, 10.0); Image.fromarray((srgb(tom(satelite(X, Z))) * 255 + 0.5).astype(np.uint8)).save(destino + '.jpg', quality=80); m.D['satelite'] = {'x0': x0, 'z0': z0, 'w': X.shape[1] * 10, 'h': X.shape[0] * 10}
    # ---- a de perto ----
    p = 2.5; bx0, bz0 = math.floor(m.px.min()) - 520, math.floor(m.pz.min()) - 520; bw, bh = math.ceil((m.px.max() - bx0 + 640) / 80) * 80, math.ceil((m.pz.max() - bz0 + 480) / 80) * 80; X, Z = grade(bx0, bz0, bw, bh, p)
    mar = np.isnan(m.chao); Tm = np.where(mar, -2.0, m.chao); Hm = np.nan_to_num(m.sup - m.chao, nan=0.0); media = lambda M: map_coordinates(gaussian_filter(M.astype(np.float32), 1.05), m.pixel(X, Z), order=1, mode='nearest')
    alt = media(Tm); planta = media(np.where(m.mapa_casa, 0, np.clip(Hm, 0, 12))); casa = media(m.mapa_casa); agua = media(mar | (Tm < MAR + 0.1)); rua = map_coordinates(m.mapa_rua.astype(np.float32), m.pixel(X, Z), order=1, mode='nearest') / 100
    gz, gx = np.gradient(gaussian_filter(alt, 0.5), p); incl = np.hypot(gx, gz); n_ = 1 / np.sqrt(1 + incl ** 2); az, el = np.radians(SOL_CENA[0]), np.radians(SOL_CENA[1]); suavizar = lambda a, q: gaussian_filter(a, q / p)
    luz = np.clip((np.cos(el) * (-gx * np.sin(az) + gz * np.cos(az)) + np.sin(el)) * n_ / np.sin(el), 0, 1.7); sombra_ = np.zeros(alt.shape)      # quanto sol a encosta recebia na hora da foto
    for t in np.arange(8, 260, 6.0): sombra_ = np.maximum(sombra_, map_coordinates(Tm, m.pixel(X + np.sin(az) * t, Z - np.cos(az) * t), order=0, mode='nearest') - alt - t * np.tan(el))
    luz = suavizar(np.where(sombra_ > 0.5, 0, luz), 9); cor = tom(satelite(X, Z)); terra = 1 - agua
    cor = np.where((agua < 0.5)[..., None], np.clip(cor / np.clip(0.3 + 0.7 * luz, 0.56, 1.4)[..., None], 0, 1), cor)
    verde = suave(0.0, 0.10, cor[..., 1] - np.maximum(cor[..., 0], cor[..., 2]))[..., None] * terra[..., None]; cor = cor * (1 + (np.array([1.16, 0.90, 0.80]) - 1) * verde)     # visto de cima o pasto é mais verde que da estrada
    # o miúdo: a vegetação do mapa, mais escura onde o laser vê moita; rocha onde é íngreme; caminhos; telhados
    rs = np.random.default_rng(53); ruido = lambda q: (lambda a: a / a.std())(gaussian_filter(rs.normal(size=alt.shape).astype(np.float32), q / p)); r1, r2, r3 = ruido(3), ruido(9), ruido(28)
    hab = Image.new('RGB', X.shape[::-1], (118, 120, 74)); des = ImageDraw.Draw(hab); base = np.array(HABITAT['D.7'])
    for f in habitats(m):
        cod = next((str(v) for v in f['properties'].values() if isinstance(v, str) and any(str(v).startswith(k) for k in HABITAT)), None)
        if not cod: continue
        c = HABITAT[max((k for k in HABITAT if cod.startswith(k)), key=len)]
        for pol in (f['geometry']['coordinates'] if f['geometry']['type'] == 'MultiPolygon' else [f['geometry']['coordinates']]):
            gx_, gz_ = m.jogo(*np.array(pol[0])[:, :2].T); des.polygon([((a - bx0) / p, (b - bz0) / p) for a, b in zip(gx_, gz_)], fill=c)
    det = linear(np.asarray(hab, np.float32) / 255); det = np.stack([suavizar(det[..., k], 3) for k in range(3)], -1) * (1 + 0.10 * r1 + 0.09 * r2 + 0.05 * r3)[..., None]
    moita = suave(0.45, 1.6, planta)[..., None]; det = det * (1 - moita) + linear(np.array([64, 76, 42]) / 255) * (1 + 0.18 * r1)[..., None] * moita
    rocha = suave(0.95, 1.55, incl + 0.10 * r1 + 0.06 * r2)[..., None]; pedra = linear(np.array([168, 164, 153]) / 255) * (1 + 0.14 * r1 + 0.08 * r2)[..., None]; det = det * (1 - rocha) + pedra * rocha
    mistura = lambda a, b, f: a * (1 - f) + b * f
    media10 = np.stack([suavizar(det[..., k], 11) for k in range(3)], -1); final = np.clip(cor * np.clip(det / np.maximum(media10, 1e-3), 0.45, 2.2), 0, 1)    # o miúdo entra como razão: a média de 10 m continua a do satélite
    final = mistura(final, det, 0.30 * terra[..., None]); final = mistura(final, pedra, 0.72 * rocha)
    rua_ = (suave(0.35, 0.65, np.minimum(rua, 1)) * (1 - casa))[..., None]; final = mistura(final, linear(np.array([122, 121, 119]) / 255) * (1 + 0.04 * r2)[..., None], rua_ * 0.9)
    caminhos = Image.new('L', X.shape[::-1], 0); dc = ImageDraw.Draw(caminhos)
    for s in carregar('orme', GEO):
        if s['classe'] not in ('footway', 'path', 'track', 'bridleway', 'steps'): continue
        la, lo = s['ll'][:, 1], s['ll'][:, 0]; q, y_ = m.proj.xy(la, lo); dc.line([((a - m.e0 - bx0) / p, (m.n0 - b - bz0) / p) for a, b in zip(q, y_)], fill=255 if s['classe'] == 'track' else 170, width=1)
    cam = suavizar(np.asarray(caminhos, np.float32) / 255, 1.2)[..., None] * (1 - rua_) * terra[..., None]; final = mistura(final, linear(np.array([168, 158, 132]) / 255), np.clip(cam, 0, 0.75))
    telhado = Image.new('RGB', X.shape[::-1], (0, 0, 0)); dt = ImageDraw.Draw(telhado); TOM = [(78, 80, 86), (70, 72, 78), (92, 90, 90), (120, 82, 64), (132, 92, 72)]
    for k, g in enumerate(m.casas):
        gx_, gz_ = m.jogo(*np.array(g.exterior.coords).T); dt.polygon([((a - bx0) / p, (b - bz0) / p) for a, b in zip(gx_, gz_)], fill=TOM[(k * 7919) % 5] if g.area < 900 else (150, 150, 150))
    f = suave(0.3, 0.7, casa)[..., None]; final = mistura(final, linear(np.asarray(telhado, np.float32) / 255) * 0.55 + cor * 0.45, f * 0.85)
    # mar: a cor da foto, alisada; rente à terra, a pedra molhada da maré
    vale = (suavizar(agua, 6) > 0.97) & (cor.mean(-1) < 1.25 * np.median(cor.mean(-1)[agua > 0.99])); peso_ = np.maximum(suavizar(vale.astype(np.float32), 32), 1e-4)       # sem o píer, os barcos e a beira clara
    lisa = np.stack([suavizar(cor[..., k] * vale, 32) for k in range(3)], -1) / peso_[..., None]; longe_ = (suavizar(vale.astype(np.float32), 32) < 0.02)[..., None]; lisa = np.where(longe_, np.median(cor[vale], 0), lisa); a = suave(0.35, 0.65, suavizar(agua, 5))[..., None]; final = mistura(final, lisa, a)
    molhada = ((1 - suave(MAR + 0.6, MAR + 3.2, alt)) * (1 - a[..., 0]) * suave(0.12, 0.35, incl))[..., None]; final = mistura(final, linear(np.array([74, 74, 62]) / 255), 0.65 * molhada)
    Image.fromarray((srgb(np.clip(final, 0, 1)) * 255 + 0.5).astype(np.uint8)).save(destino + '_perto.jpg', quality=76); m.D['foto_perto'] = {'x0': bx0, 'z0': bz0, 'w': bw, 'h': bh}
    mf = np.median(tom(np.stack([B[b][:120] for b in ('red', 'green', 'blue')], -1)).reshape(-1, 3), 0); m.D['mar'] = {'fundo': [round(float(c), 3) for c in srgb(mf)]}
    print(f"  fotos: {os.path.getsize(destino + '.jpg') // 1024} KB e {os.path.getsize(destino + '_perto.jpg') // 1024} KB ({X.shape[1]}x{X.shape[0]}), mar {m.D['mar']}")


if __name__ == '__main__':
    import time
    destino = os.path.join(AQUI, '..', 'dados', 'estagios', 'orme.json'); D = json.load(open(destino, encoding='utf-8')); t0 = time.time()
    if D['secoes'].get('b'): sys.exit('o orme.json já está completo: rode antes o estagio_real.py orme')
    m = Mapa(D); m.y0antigo = -D['nivel_mar']; m.y0 = m.y0antigo                 # altura da largada sobre o zero do mapa
    D['nivel_mar'] = round(MAR - m.y0, 1); D['larg'] = [round(float(v), 2) for v in larguras(m)]; D['asfalto'] = [[0, len(m.px) - 1]]; casas_no_laser(m); m.muro = muros(m); M, he, R, hd = m.muro; p2 = slice(None, None, 2)
    D['muro'] = {'passo': 2, 'n': len(M[p2]), 'e': b64(np.clip(np.round(M[p2] / 0.05), 0, 255), 'u1'), 'he': b64(np.round(he[p2] / 0.02), 'u1'), 'd': b64(np.clip(np.round(R[p2] / 0.05), 0, 255), 'u1'), 'hd': b64(np.round(hd[p2] / 0.02), 'u1'),
                 'sem_guia': [[7543, 7976, -1], [7692, 7798, 1]], 'em_casa': m.em_casa}         # no meio do cruzamento a grade fica no asfalto
    for f in (secoes, sombra, relevo, montanhas, predios, arvores, fotos): f(m); print(f'{f.__name__}: {time.time() - t0:.0f} s', flush=True)
    D['fonte'] += (' Prédios: © colaboradores do OpenStreetMap (ODbL 1.0), via Overture Maps, com a altura medida no laser. Vegetação e píer: o mesmo laser. '
                   'Cor do chão: contém dados Copernicus Sentinel-2 e o mapa de vegetação Phase 1: Contains Natural Resources Wales information © Natural Resources Wales '
                   'and Database Right. All rights reserved. Contains Ordnance Survey Data. Ordnance Survey Licence number AC0000849444. Crown Copyright and Database Right (OGL v3.0).')
    json.dump(D, open(destino, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(os.path.getsize(destino) // 1024, 'KB', {k: len(json.dumps(v)) // 1024 for k, v in D.items() if len(json.dumps(v)) > 9000})
