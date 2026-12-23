"""
Monta um estágio do jogo a partir de uma estrada de verdade.

Fontes (as duas abertas, com atribuição):
  - traçado: OpenStreetMap, lido do Overture Maps (tema transportation), © colaboradores
    do OpenStreetMap, ODbL 1.0
  - relevo: Copernicus DEM GLO-30 (30 m), © DLR e.V. 2010-2014 e © Airbus Defence and
    Space GmbH 2014-2018, fornecido pelo programa COPERNICUS da União Europeia e da ESA

  - lombadas de Ouninpohja: ArcticDEM v4.1 (2 m), Polar Geospatial Center, CC BY 4.0

Uso (precisa de requests, numpy, scipy, pyarrow, shapely, tifffile, imagecodecs, pyproj):
  python ferramentas/estagio_real.py loutraki elatia cwmbiga bidno ouninpohja condor
Na primeira vez baixa as estradas da área (uns 4 MB por área) e os quadrados do relevo
(30 a 40 MB cada) para ferramentas/geo_dados/ (ou para a pasta da variável GEO).
O resultado vai para dados/estagios/<id>.json, que fica sob a ODbL 1.0 (derivado do
OpenStreetMap).

Coordenadas do jogo: x = leste, z = sul, y = altura (m). Passo de 1 m na linha central.
"""
import sys, json, math, heapq, base64, os
import numpy as np
from scipy.interpolate import splprep, splev
from scipy.ndimage import gaussian_filter1d, median_filter, minimum_filter1d, maximum_filter1d

AQUI = os.path.dirname(os.path.abspath(__file__))
GEO = os.environ.get('GEO', os.path.join(AQUI, 'geo_dados'))
sys.path.insert(0, AQUI)
from geo import DEM, Proj, carregar, grafo, baixar_vias, baixar_mata, arctic_dem  # noqa: E402

TERRA = {'unpaved', 'gravel', 'dirt', 'compacted', 'fine_gravel', 'ground'}

ESTAGIOS = {
    'loutraki': dict(
        nome='Loutraki', local='Coríntia, Grécia', area='loutraki', centro=(37.97, 23.06),
        caixa=(22.93, 37.88, 23.22, 38.08),
        tiles=[(37, 22), (37, 23), (38, 22), (38, 23)],
        # do fim do asfalto, logo depois de Kallithea, serra acima até o entroncamento de Nea Politia
        pontos=[(37.9611, 23.0236), (37.9601, 23.0344), (37.9845, 23.1020), (37.9890, 23.1012)],
        inicio_no=1, fim_no=2, nome_invertido='Loutraki (invertido)',
        vegetacao={'pinheiros': 0.75, 'oliveiras': 0.25, 'arbustos': 0.9, 'ciprestes': 0.02},
        descricao='Sai de Kallithea, na beira de Loutraki, e sobe a serra Gerania até Nea Politia: '
                  'retas rápidas, curvas largas, pedra na beira e poeira.',
        descricao_invertida='Desce a serra Gerania de Nea Politia até Kallithea, na beira de Loutraki: '
                            'retas rápidas, curvas largas, pedra na beira e poeira.'),
    'elatia': dict(
        nome='Elatia–Zeli', local='Ftiótida, Grécia', area='elatia', centro=(38.64, 22.82),
        caixa=(22.60, 38.52, 23.00, 38.80),
        tiles=[(38, 22)],
        # estrada Elateias-Zeliou: do fim do asfalto de Elatia, morro acima, até Zeli
        pontos=[(38.62375, 22.78821), (38.62815, 22.79292), (38.65172, 22.84599), (38.66071, 22.85950),
                (38.66331, 22.87126), (38.65928, 22.87522)],
        inicio_no=1, comprimento=11650, nome_invertido='Zeli–Elatia',
        vegetacao={'pinheiros': 0.12, 'oliveiras': 0.35, 'arbustos': 1.2, 'ciprestes': 0.03},
        descricao='Liga Elatia a Zeli pela estrada de terra que corta o morro: larga, rápida, '
                  'com sulcos e pedra exposta.',
        descricao_invertida='Liga Zeli a Elatia pela estrada de terra que corta o morro: larga, rápida, '
                            'com sulcos e pedra exposta.'),
    # Floresta Hafren, País de Gales. Os nomes e os comprimentos são os dos trechos usados em
    # rali ali; o caminho é o que os liga só por estrada florestal.
    'cwmbiga': dict(
        nome='Cwmbiga–Afon Biga', local='Floresta Hafren, País de Gales', area='hafren', centro=(52.48, -3.69),
        caixa=(-3.80, 52.41, -3.54, 52.55), tiles=[(52, -4)], tema='gales', so_terra=True, largura=4.7, rampa_max=0.12,
        # sai da ponte de Cwmbiga, dá a volta no morro Fuches e desce o vale do rio Biga até a mesma ponte
        pontos=[(52.48698, -3.68084), (52.48361, -3.68164), (52.47244, -3.68977), (52.47419, -3.69497),
                (52.48421, -3.69922), (52.48788, -3.71211), (52.48769, -3.68106)],
        inicio_no=0, recuo=-75, comprimento=11030, nome_invertido='Afon Biga–Cwmbiga',
        vegetacao={'abetos': 1.0, 'mudas': 0.5, 'samambaias': 0.8, 'capim': 1.0},
        descricao='Sai da ponte de Cwmbiga e sobe pela floresta Hafren: primeira metade travada, com grampos, '
                  'e segunda metade rápida, descendo o vale do rio Biga.',
        descricao_invertida='Sobe o vale do rio Biga em alta velocidade e desce a floresta Hafren até Cwmbiga: '
                            'começa rápido e termina travado, com grampos.'),
    'bidno': dict(
        nome='Afon Bidno–Severn', local='Floresta Hafren, País de Gales', area='hafren', centro=(52.46, -3.69),
        caixa=(-3.80, 52.41, -3.54, 52.55), tiles=[(52, -4)], tema='gales', so_terra=True, largura=4.7, rampa_max=0.12,
        # do rio Bidno, por cima do morro, até a ponte do Severn em Rhyd-y-benwch
        pontos=[(52.44925, -3.70132), (52.44825, -3.68642), (52.44724, -3.68191), (52.45313, -3.68550),
                (52.45501, -3.68440), (52.46100, -3.68595), (52.46392, -3.68398), (52.46484, -3.68824),
                (52.46537, -3.68850), (52.46706, -3.68684), (52.46895, -3.68391)],
        inicio_no=0, recuo=-75, comprimento=4430, nome_invertido='Severn–Afon Bidno',
        vegetacao={'abetos': 0.9, 'mudas': 0.5, 'samambaias': 0.8, 'capim': 1.0},
        descricao='Vai do rio Bidno ao Severn por cima do morro: metade de pé embaixo na estrada larga da floresta, '
                  'metade travada, com cruzamentos e grampos.',
        descricao_invertida='Vai do Severn ao rio Bidno por cima do morro: começa travado, com cruzamentos e grampos, '
                            'e termina de pé embaixo.'),
    # A estrada Ouninpohjantie inteira tem 17,4 km de cascalho; aqui vão os 13 km do lado leste.
    'ouninpohja': dict(
        nome='Ouninpohja', local='Jämsä, Finlândia', area='ouninpohja', centro=(61.745, 24.985),
        caixa=(24.85, 61.60, 25.40, 61.90), tiles=[(61, 24), (61, 25)], tema='gales', visual='finlandia',
        largura=6.3, rampa_max=0.12, arctic='30_70_1_1', mata_satelite=True, crista_min=1 / 220,
        pontos=[(61.74250, 25.08010), (61.74130, 25.00230), (61.76440, 24.97490), (61.76670, 24.93910), (61.72280, 24.89070)],
        inicio_no=0, recuo=-75, comprimento=13000, nome_invertido='Ouninpohja (invertido)',
        vegetacao={'abetos': 0.7, 'mudas': 0.35, 'samambaias': 0, 'capim': 1.0, 'betulas': 0.22},
        descricao='A estrada mais famosa do Rali da Finlândia: larga, muito rápida, uma lombada atrás da outra na floresta.',
        descricao_invertida='A estrada mais famosa do Rali da Finlândia, de oeste para leste: larga, muito rápida, uma lombada atrás da outra.'),
    # A estrada velha das Altas Cumbres (RP 14) entre o alto do Cóndor e Copina
    'condor': dict(
        nome='El Cóndor–Copina', local='Córdoba, Argentina', area='condor', centro=(-31.58, -64.72),
        caixa=(-64.95, -31.70, -64.60, -31.50), tiles=[(-32, -65)], largura=5.6,
        pontos=[(-31.6113, -64.7682), (-31.5513, -64.6803)],
        inicio_no=0, recuo=-75, comprimento=16400, nome_invertido='Copina–El Cóndor',
        vegetacao={'pinheiros': 0, 'oliveiras': 0, 'arbustos': 0.45, 'ciprestes': 0, 'pedras': 2.5},
        descricao='Desce das Altas Cumbres pela estrada velha: pedra dos dois lados, curvas emendadas e precipício.',
        descricao_invertida='Sobe as Altas Cumbres pela estrada velha: pedra dos dois lados, curvas emendadas e precipício.'),
}

def peso(e, so_terra=False):
    s = e['seg']
    if so_terra and (s['classe'] not in ('track', 'service', 'unknown') or s['sup'] in ('paved', 'asphalt')): return 0
    if s['classe'] in ('footway', 'path', 'steps', 'cycleway', 'pedestrian', 'bridleway', 'motorway', 'trunk'):
        return 0
    if s['sup'] in TERRA: return 1.0
    if s['classe'] in ('unclassified', 'tertiary'): return 0.6
    if s['classe'] == 'track': return 0.4
    return 0.15

def rota(cfg, proj, nos, arestas, adj):
    def perto(la, lo):
        x, y = proj.xy(la, lo)
        return min(nos, key=lambda c: (nos[c][0] - x) ** 2 + (nos[c][1] - y) ** 2)
    def dijkstra(a, b, proib):
        custo = {a: 0.0}; pai = {a: None}; fila = [(0.0, a)]
        while fila:
            cu, n = heapq.heappop(fila)
            if n == b: break
            if cu > custo[n] + 1e-9: continue
            for k, v in adj.get(n, []):
                w = peso(arestas[k], cfg.get('so_terra'))
                if w <= 0 or k in proib: continue
                nc = cu + arestas[k]['L'] / w
                if nc < custo.get(v, 1e18): custo[v] = nc; pai[v] = (n, k); heapq.heappush(fila, (nc, v))
        cam = []; n = b
        while pai[n] is not None: n0, k = pai[n]; cam.append((k, n0)); n = n0
        return cam[::-1]
    nosv = [perto(*p) for p in cfg['pontos']]
    cam = []; marcos = [0.0]
    pts = []; atr = []
    for a, b in zip(nosv[:-1], nosv[1:]):
        parte = dijkstra(a, b, {c[0] for c in cam})
        cam += parte
        for k, n0 in parte:
            e = arestas[k]; p = e['xy'] if e['a'] == n0 else e['xy'][::-1]
            if pts: p = p[1:]
            pts += list(p); atr += [(e['seg']['classe'], e['seg']['sup'])] * len(p)
        xy = np.array(pts); d = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
        marcos.append(d[-1])
    xy = np.array(pts)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
    return xy, d, atr, marcos

def suavizar_linha(xy, tol=1.6):
    """Spline de suavização pela polilinha do OSM (desvio médio ~tol m), amostrada a cada 1 m."""
    # tira pontos repetidos e densifica a cada ~5 m (o OSM tem vértices muito espaçados nas retas)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
    ok = np.r_[True, np.diff(d) > 0.05]
    xy, d = xy[ok], d[ok]
    s_ = np.arange(0, d[-1], 4.0)
    x = np.interp(s_, d, xy[:, 0]); y = np.interp(s_, d, xy[:, 1])
    tck, _ = splprep([x, y], s=len(x) * tol * tol, k=3)
    # amostra fina e reparametriza por comprimento de arco
    t = np.linspace(0, 1, int(d[-1] * 4))
    xs, ys = splev(t, tck)
    dd = np.r_[0, np.cumsum(np.hypot(np.diff(xs), np.diff(ys)))]
    L = dd[-1]
    s1 = np.arange(0, L, 1.0)
    return np.interp(s1, dd, xs), np.interp(s1, dd, ys)

def curvatura(x, y):
    dx = np.gradient(x); dy = np.gradient(y)
    psi = np.unwrap(np.arctan2(dy, dx))
    return psi, np.gradient(psi)

def limitar_curvatura(x, y, kmax=1 / 8.5, it=40):
    """Onde a spline ainda faz um cotovelo mais fechado que R 8,5 m, suaviza mais ali."""
    for _ in range(it):
        psi, k = curvatura(x, y)
        ruim = np.abs(k) > kmax
        if not ruim.any(): break
        m = gaussian_filter1d(ruim.astype(float), 6) > 0.01
        xs = gaussian_filter1d(x, 2.0); ys = gaussian_filter1d(y, 2.0)
        x = np.where(m, xs, x); y = np.where(m, ys, y)
    return x, y

def suavizar_rumo(x, y, sigma=4.0, sigma_corr=40.0):
    """Tira as ondulações curtas da curvatura (a spline ainda deixa um zigue-zague de ~10 m
    nos grampos desenhados com poucos pontos): suaviza o rumo, integra de novo e corrige a
    deriva devagar (só em escala de ~40 m), para a estrada continuar no lugar."""
    psi = np.unwrap(np.arctan2(np.gradient(y), np.gradient(x)))
    ps = gaussian_filter1d(psi, sigma, mode='nearest')
    meio = (ps[:-1] + ps[1:]) / 2
    passo = np.hypot(np.diff(x), np.diff(y))
    xi = x[0] + np.r_[0, np.cumsum(np.cos(meio) * passo)]
    yi = y[0] + np.r_[0, np.cumsum(np.sin(meio) * passo)]
    ex = gaussian_filter1d(x - xi, sigma_corr, mode='nearest'); ey = gaussian_filter1d(y - yi, sigma_corr, mode='nearest')
    x2, y2 = xi + ex, yi + ey
    d = np.r_[0, np.cumsum(np.hypot(np.diff(x2), np.diff(y2)))]
    s1 = np.arange(0, d[-1], 1.0)
    return np.interp(s1, d, x2), np.interp(s1, d, y2)

def tirar_degraus(z, gmax, peso_baixo=0.65):
    """Limita a rampa sem deriva: média entre a envoltória de baixo e a de cima com
    inclinação gmax (a de baixo pesa mais, porque a árvore só soma altura)."""
    lo, hi = z.copy(), z.copy()
    for a, b in ((range(1, len(z)), -1), (range(len(z) - 2, -1, -1), 1)):
        for i in a:
            lo[i] = min(lo[i], lo[i + b] + gmax); hi[i] = max(hi[i], hi[i + b] - gmax)
    return peso_baixo * lo + (1 - peso_baixo) * hi

def limitar_vertical(z, crista=1 / 120, vale=1 / 90, it=400):
    """Alisa só onde o perfil dobra mais que o raio vertical dado (crista ou vale)."""
    for _ in range(it):
        c = np.gradient(np.gradient(z))
        ruim = (c < -crista) | (c > vale)
        if not ruim.any(): break
        m = np.clip(gaussian_filter1d(ruim.astype(float), 5) * 4, 0, 1)
        z = z + m * (gaussian_filter1d(z, 3, mode='nearest') - z)
    return z

def perfil_arctic(quadrado, proj, X, Y, zraw):
    """Perfil da pista pelo ArcticDEM de 2 m, que enxerga as lombadas entre as árvores: em cada
    metro o ponto mais baixo a até 8 m do eixo (a copa só soma altura). Árvore por cima da
    estrada vira um calombo curto: o que tem menos de 60 m de comprimento fica com no máximo
    1,2 m, e a rampa com no máximo 10%. A altitude média vem do Copernicus."""
    psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X)))
    o = np.arange(-8, 9, 2.0)
    la, lo = proj.ll(X[:, None] + o * np.sin(psi)[:, None], Y[:, None] - o * np.cos(psi)[:, None])
    z = np.nanmin(arctic_dem(quadrado, la, lo), axis=1)
    base = maximum_filter1d(minimum_filter1d(z, 61, mode='nearest'), 61, mode='nearest')
    z = tirar_degraus(np.minimum(z, base + 1.2), 0.10, peso_baixo=1.0)
    z = limitar_vertical(gaussian_filter1d(z, 6, mode='nearest'))
    return z - np.median(z - zraw)

def mascara_mata(cfg, proj, E, N):
    """Onde é mata no OpenStreetMap (natural=wood, landuse=forest) ou no satélite, um bit por ponto da grade."""
    from shapely import wkb, prepare, contains_xy
    arq = os.path.join(GEO, f"mata_{cfg['area']}.json")
    if not os.path.exists(arq): baixar_mata(cfg['area'], cfg['caixa'], GEO, satelite=cfg.get('mata_satelite', False))
    la, lo = proj.ll(E, N); m = np.zeros(E.shape, bool)
    for h in json.load(open(arq)):
        g = wkb.loads(bytes.fromhex(h)); prepare(g); m |= contains_xy(g, lo, la)
    return m

def main(ident):
    cfg = ESTAGIOS[ident]
    if not os.path.exists(os.path.join(GEO, f"vias_{cfg['area']}.parquet")):
        baixar_vias(cfg['area'], cfg['caixa'], GEO)
    segs = carregar(cfg['area'], GEO)
    proj = Proj(*cfg['centro'])
    dem = DEM(cfg['tiles'], GEO)
    nos, arestas, adj = grafo(segs, proj)
    xy, d, atr, marcos = rota(cfg, proj, nos, arestas, adj)
    s_ini = marcos[cfg['inicio_no']] - cfg.get('recuo', 0)
    comp = marcos[cfg['fim_no']] - s_ini if 'fim_no' in cfg else cfg['comprimento']
    PRE, POS = 70.0, 150.0
    a = max(0.0, s_ini - PRE); b = min(d[-1], s_ini + comp + POS)
    print(f"rota {d[-1]:.0f} m; corte {a:.0f}..{b:.0f} (largada em {s_ini:.0f})")
    m = (d >= a) & (d <= b)
    xs_ = np.r_[np.interp(a, d, xy[:, 0]), xy[m, 0], np.interp(b, d, xy[:, 0])]
    ys_ = np.r_[np.interp(a, d, xy[:, 1]), xy[m, 1], np.interp(b, d, xy[:, 1])]
    cls_ = [atr[max(0, np.searchsorted(d, a) - 1)]] + [atr[i] for i in np.nonzero(m)[0]] + [atr[min(len(atr) - 1, np.searchsorted(d, b))]]
    dcorte = np.r_[0, np.cumsum(np.hypot(np.diff(xs_), np.diff(ys_)))]
    X, Y = suavizar_linha(np.stack([xs_, ys_], 1))
    X, Y = limitar_curvatura(X, Y)
    X0, Y0 = X.copy(), Y.copy()
    X, Y = suavizar_rumo(X, Y)
    X, Y = limitar_curvatura(X, Y)
    from scipy.spatial import cKDTree as _KD
    desvio, _ = _KD(np.stack([X0, Y0], 1)).query(np.stack([X, Y], 1))
    print(f"  suavização do rumo: desvio médio {desvio.mean():.2f} m, máx {desvio.max():.2f} m")
    n = len(X)
    # atributos do OSM para cada metro (pelo ponto mais próximo da polilinha original)
    from scipy.spatial import cKDTree
    arv = cKDTree(np.stack([xs_, ys_], 1))
    dens = np.stack([np.interp(np.arange(0, dcorte[-1], 2.0), dcorte, xs_), np.interp(np.arange(0, dcorte[-1], 2.0), dcorte, ys_)], 1)
    idx_d = np.searchsorted(dcorte, np.arange(0, dcorte[-1], 2.0), side='right') - 1
    arv2 = cKDTree(dens)
    _, j = arv2.query(np.stack([X, Y], 1))
    k_orig = np.clip(idx_d[j], 0, len(cls_) - 1)
    classe = [cls_[i][0] for i in k_orig]; supo = [cls_[i][1] for i in k_orig]
    # altura: DEM na linha suavizada, filtrado
    la, lo = proj.ll(X, Y)
    zraw = dem.alt(la, lo)
    if 'arctic' in cfg:
        z = perfil_arctic(cfg['arctic'], proj, X, Y, zraw)
    elif 'rampa_max' in cfg:
        # floresta plantada: o relevo do satélite inclui a copa das árvores, e na beira de um
        # talhão cortado ele dá um degrau de 10 a 15 m que a estrada não tem
        z = tirar_degraus(gaussian_filter1d(median_filter(zraw, size=61, mode='nearest'), 22, mode='nearest'), cfg['rampa_max'])
    else:
        z = gaussian_filter1d(median_filter(zraw, size=31, mode='nearest'), 18, mode='nearest')
    g = np.diff(z); gmax = 0.17
    z2 = np.r_[z[0], z[0] + np.cumsum(np.clip(g, -gmax, gmax))]
    z2 += (z - z2).mean()  # corrige a deriva do corte de rampa
    zc = z if 'arctic' in cfg else gaussian_filter1d(z2, 6, mode='nearest')
    y0 = float(zc[int(PRE)])
    # direção e curvatura
    # a spline encolhe um pouco o comprimento: a chegada fica na mesma fração da estrada
    fr_cheg = (s_ini + comp - a) / (b - a)
    psi, kap = curvatura(X, -Y)          # jogo: z = sul (= -norte); kap > 0 vira à direita
    tx, tz = np.cos(psi), np.sin(psi)
    px, pz = X - X[int(PRE)], -(Y - Y[int(PRE)])
    # seções transversais do relevo: altura do terreno natural em relação à pista
    OFS = np.array([5, 8, 12, 17, 23, 30, 38, 48, 60, 75, 95, 125, 160], float)
    PASSO_SEC = 4
    est = np.arange(0, n, PASSO_SEC)
    secD = np.zeros((len(est), len(OFS))); secE = np.zeros((len(est), len(OFS)))
    # direita no jogo = (-tz, tx) em (x, z); em (leste, norte) = (-tz, -tx)
    for col, o in enumerate(OFS):
        for lado, dest in ((1, secD), (-1, secE)):
            ex = X[est] + lado * o * (-tz[est]); ny = Y[est] + lado * o * (-tx[est])
            la2, lo2 = proj.ll(ex, ny)
            nat = dem.alt(la2, lo2)
            dest[:, col] = nat - zc[est]
            if 'rampa_max' in cfg:
                # a estrada foi alisada por cima dos degraus da copa: perto dela o terreno se
                # mede a partir do relevo no eixo, senão ela ficaria num corredor de barrancos
                p = np.clip((o - 25) / 75, 0, 1)
                dest[:, col] = nat - (zraw[est] * (1 - p) + zc[est] * p)
    # suaviza as seções ao longo do estágio (o DEM tem 30 m)
    secD = gaussian_filter1d(secD, 1.5, axis=0, mode='nearest'); secE = gaussian_filter1d(secE, 1.5, axis=0, mode='nearest')
    # largura: a classe que mais aparece no estágio dá a base (a estrada do rali é uma só;
    # o OSM às vezes marca pedaços dela como 'track'), com variação lenta e alargamento
    # nas curvas fechadas
    LARG = {'tertiary': 6.4, 'secondary': 7.0, 'unclassified': 5.8, 'track': 5.0, 'residential': 5.4, 'service': 4.8}
    from collections import Counter
    base = cfg.get('largura') or LARG.get(Counter(classe[int(PRE):]).most_common(1)[0][0], 5.6)
    rv = np.random.default_rng(7 + sum(map(ord, ident)))
    ruido = gaussian_filter1d(rv.normal(0, 1, n), 120, mode='nearest'); ruido /= (np.abs(ruido).max() + 1e-9)
    larg = base + 0.45 * ruido
    ks = np.array([np.abs(kap[max(0, i - 15):i + 16]).max() for i in range(n)])
    sm = lambda e0, e1, v: np.clip((v - e0) / (e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((v - e0) / (e1 - e0), 0, 1))
    larg = larg + 1.6 * sm(1 / 32, 1 / 11, ks)
    sup = np.array([0 if (s and s not in TERRA and s != 'None') else 1 for s in supo], np.uint8)
    # asfalto curtinho (< 40 m) do mapa vira terra; trechos de pedra solta determinísticos
    rs = np.random.default_rng(sum(map(ord, ident)))
    i = 80
    while i < n:
        if rs.random() < 0.28:
            L = int(40 + rs.random() * 100); sup[i:i + L] = np.where(sup[i:i + L] == 1, 2, sup[i:i + L]); i += L
        else:
            i += int(90 + rs.random() * 260)
    # relevo ao redor (grade regular, 60 m), para as montanhas e o mar de verdade
    MARG, PG = 5000.0, 60.0
    gx0, gx1 = px.min() - MARG, px.max() + MARG; gz0, gz1 = pz.min() - MARG, pz.max() + MARG
    nx_ = int((gx1 - gx0) / PG) + 1; nz_ = int((gz1 - gz0) / PG) + 1
    GX, GZ = np.meshgrid(gx0 + PG * np.arange(nx_), gz0 + PG * np.arange(nz_))
    E = GX + X[int(PRE)]; N = -GZ + Y[int(PRE)]
    la3, lo3 = proj.ll(E, N)
    tiles_ok = {(int(math.floor(a_)), int(math.floor(b_))) for a_, b_ in zip(la3.ravel()[::97], lo3.ravel()[::97])}
    dem2 = DEM(sorted(tiles_ok | set(cfg['tiles'])), GEO)
    H = dem2.alt(la3, lo3)
    H = np.where(np.isnan(H), 0, H)
    grade = np.clip(np.round((H - y0) * 10), -32000, 32000).astype('<i2')
    nivel_mar = -y0
    largada = int(PRE)
    chegada = min(int(round(fr_cheg * (n - 1))), n - 60)
    # folga lateral: até onde o terreno de cada lado pode ir sem cobrir outro trecho da
    # estrada (encontra o do outro trecho no meio do caminho)
    from scipy.spatial import cKDTree as KD
    amostra = np.arange(0, n, 2)
    arvR = KD(np.stack([px[amostra], pz[amostra]], 1))
    folgaD = np.full(len(est), 160.0); folgaE = np.full(len(est), 160.0)
    for kk, i0 in enumerate(est):
        for lado, dest in ((1, folgaD), (-1, folgaE)):
            for o in np.arange(4.0, 161.0, 3.0):
                qx = px[i0] + lado * o * (-tz[i0]); qz = pz[i0] + lado * o * tx[i0]
                viz = arvR.query_ball_point([qx, qz], 7.0)
                hit = [amostra[v] for v in viz if abs(amostra[v] - i0) > max(60, 2.5 * o)]
                if hit:
                    dest[kk] = max(larg[i0] / 2 + 1.5, (o + 6.0) / 2); break
    # cristas: onde o perfil vira de subida para descida num raio vertical curto
    yv = gaussian_filter1d(zc, 8, mode='nearest'); curv = np.gradient(np.gradient(yv))
    cristas = []; cmin = cfg.get('crista_min', 1 / 350)
    for i in range(largada + 30, chegada - 30):
        if curv[i] < -cmin and curv[i] == curv[max(0, i - 40):i + 41].min() and (not cristas or i - cristas[-1] > 80):
            cristas.append(int(i))
    r2 = lambda v, k=2: [round(float(t), k) for t in v]
    saida = {
        'versao': 1, 'id': ident, 'nome': cfg['nome'], 'local': cfg['local'], 'descricao': cfg['descricao'], 'descricao_invertida': cfg['descricao_invertida'],
        'fonte': 'Traçado: © colaboradores do OpenStreetMap (ODbL 1.0), via Overture Maps. Relevo: Copernicus DEM GLO-30 '
                 '© DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, programa COPERNICUS (UE e ESA).'
                 + (' Perfil da pista: ArcticDEM v4.1, Polar Geospatial Center (CC BY 4.0). Mata: ESA WorldCover (CC BY 4.0).' if 'arctic' in cfg else ''),
        'nome_invertido': cfg['nome_invertido'], 'tema': cfg.get('tema', 'grecia'), 'vegetacao': cfg['vegetacao'],
        'origem_latlon': [round(float(la[largada]), 6), round(float(lo[largada]), 6)],
        'altitude_largada': round(y0), 'largada': largada, 'chegada': chegada, 'nivel_mar': round(nivel_mar, 1),
        'cristas': cristas,
        'px': r2(px, 3), 'pz': r2(pz, 3), 'py': r2(zc - y0), 'larg': r2(larg, 2),
        'sup': ''.join(str(int(v)) for v in sup),
        'secoes': {'passo': PASSO_SEC, 'ofs': OFS.tolist(), 'dir': [r2(l, 1) for l in secD], 'esq': [r2(l, 1) for l in secE],
                   'folgaD': r2(folgaD, 1), 'folgaE': r2(folgaE, 1)},
        'relevo': {'x0': round(gx0, 1), 'z0': round(gz0, 1), 'passo': PG, 'nx': nx_, 'nz': nz_,
                   'dm': base64.b64encode(grade.tobytes()).decode('ascii')},
    }
    if 'visual' in cfg: saida['visual'] = cfg['visual']
    if cfg.get('tema') == 'gales':
        bits = np.packbits(mascara_mata(cfg, proj, E, N).ravel(), bitorder='little')
        saida['relevo']['mata'] = base64.b64encode(bits.tobytes()).decode('ascii')
    # resumo
    pyv = zc - y0
    ss = slice(largada, chegada + 1)
    subida = np.clip(np.diff(pyv[ss]), 0, None).sum()
    print(f"{cfg['nome']}: {chegada - largada} m, altitude {zc[ss].min():.0f}..{zc[ss].max():.0f} m, subida total {subida:.0f} m, "
          f"raio mín {1 / np.abs(kap[ss]).max():.1f} m, rampa máx {np.abs(np.diff(pyv[ss])).max() * 100:.1f}%, grade {nx_}x{nz_}, "
          f"{len(cristas)} cristas, folga<40 m em {np.mean(np.r_[folgaD, folgaE] < 40) * 100:.0f}% das seções")
    os.makedirs(os.path.join(AQUI, '..', 'dados', 'estagios'), exist_ok=True)
    caminho = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.json')
    with open(caminho, 'w', encoding='utf-8') as f:
        json.dump(saida, f, ensure_ascii=False, separators=(',', ':'))
    print('gravado', caminho, os.path.getsize(caminho) // 1024, 'KB')
    # para conferência (mapa do traçado sobre o relevo)
    np.savez(os.path.join(GEO, f'conf_{ident}.npz'), X=X, Y=Y, xs=xs_, ys=ys_, zraw=zraw, zc=zc, kap=kap, la=la, lo=lo)

if __name__ == '__main__':
    for ident in (sys.argv[1:] or ESTAGIOS):
        main(ident)
