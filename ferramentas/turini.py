"""
Col de Turini: a especial inteira sai dos levantamentos abertos do IGN, da França (Licence Ouverte 2.0).

  python ferramentas/turini.py            baixa o que faltar (uns 2,3 GB) e grava turini.json, turini.jpg e turini_perto.jpg

O laser (LiDAR HD) dá duas alturas por ponto, a do chão e a de cima: a estrada é a prateleira plana aberta na encosta,
o parapeito é a crista fina na beira dela e cada copa é um pico. O mapa vetorial (BD TOPO) dá a ordem das estradas, as
pontes, o túnel, as casas e os marcos de quilômetro; a foto aérea (BD ORTHO), a cor; o mapa florestal, a espécie.
Tudo em Lambert-93, em metros; no jogo x é o leste, z é o sul e y a altura sobre a largada.
"""
import base64, collections, heapq, json, math, os, sys, time
import numpy as np
from scipy.interpolate import splev, splprep
from scipy.linalg import solveh_banded
from scipy.ndimage import binary_closing, binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree
from estagio_real import curvatura, limitar_vertical, suavizar_rumo, tirar_degraus

AQUI = os.path.dirname(os.path.abspath(__file__))
GEO = os.path.join(os.environ.get('GEO') or os.path.join(AQUI, 'geo_dados'), 'turini'); DESTINO = os.path.join(AQUI, '..', 'dados', 'estagios', 'turini')
b64 = lambda a, t: base64.b64encode(np.asarray(a).astype(t).tobytes()).decode('ascii')
suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


# ---------- os arquivos do IGN ----------

CAMADA = {'MNT': 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', 'MNS': 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'}
VETORES = ('BDTOPO_V3:troncon_de_route BDTOPO_V3:batiment BDTOPO_V3:construction_lineaire BDTOPO_V3:construction_ponctuelle BDTOPO_V3:point_de_repere BDTOPO_V3:toponymie '
           'BDTOPO_V3:surface_hydrographique BDTOPO_V3:pylone BDTOPO_V3:cimetiere LANDCOVER.FORESTINVENTORY.V2:formation_vegetale').split()


def baixar():
    """O que ainda não está em geo_dados/turini: grades de altura (float de 32 bits, linha 0 ao norte), fotos e vetores."""
    import concurrent.futures as cf, requests
    S = requests.Session(); S.headers['User-Agent'] = 'python'; BIL = 'image/x-bil;bits=32'
    def imagem(p):
        arq, camada, cx, n, fmt = p; arq = os.path.join(GEO, arq)
        if os.path.exists(arq) and os.path.getsize(arq) > 1000: return
        for t in range(6):
            r = S.get('https://data.geopf.fr/wms-r/wms', timeout=110, params=dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS=camada, STYLES='normal', CRS='EPSG:2154', BBOX=','.join(map(str, cx)), WIDTH=n, HEIGHT=n, FORMAT=fmt))
            if r.status_code == 200 and (len(r.content) == n * n * 4 if 'bil' in fmt else r.content[:2] == b'\xff\xd8'): open(arq, 'wb').write(r.content); return
            time.sleep(3 * (t + 1))
        raise IOError(f'{arq}: {r.status_code}')
    def vetor_(k):
        arq = os.path.join(GEO, 'vet', k.split(':')[1] + '.json'); F = []
        if os.path.exists(arq): return
        while not F or len(F) % 5000 == 0:
            r = S.get('https://data.geopf.fr/wfs/ows', timeout=110, params=dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES=k, SRSNAME='EPSG:2154', BBOX='1044500,6324500,1056500,6335500,EPSG:2154', OUTPUTFORMAT='application/json', COUNT=5000, STARTINDEX=len(F))); r.raise_for_status()
            f = r.json()['features']; F += f
            if not f: break
        json.dump(F, open(arq, 'w'))
    for d in ('m1', 'm05', 'orto', 'longe', 'vet'): os.makedirs(os.path.join(GEO, d), exist_ok=True)
    quad = lambda x, y, t: (x * t, y * t, x * t + t, y * t + t)
    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(vetor_, VETORES)); C, _, _ = rota()
        perto = sorted({(int(a // 500), int(b // 500)) for px, py in C[:, :2] for a in (px - 120, px, px + 120) for b in (py - 120, py, py + 120)})
        P = [(f'm1/{k}_{x}_{y}.bil', CAMADA[k], quad(x, y, 1000), 1000, BIL) for x in range(1045, 1056) for y in range(6325, 6334) for k in CAMADA]
        P += [(f'm05/{k}_{x}_{y}.bil', CAMADA[k], quad(x, y, 500), 1000, BIL) for x, y in perto for k in CAMADA]
        P += [(f'orto/f_{x}_{y}.jpg', 'HR.ORTHOIMAGERY.ORTHOPHOTOS', quad(x, y, 500), 2500, 'image/jpeg') for x, y in perto]
        P += [(f'longe/orto_{x}_{y}.jpg', 'ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO', (x * 1000, y * 1000, x * 1000 + 5000, y * 1000 + 5000), 2500, 'image/jpeg') for x in range(1040, 1062, 5) for y in range(6320, 6340, 5)]
        P += [('longe/mnt25.bil', 'ELEVATION.ELEVATIONGRIDCOVERAGE', (1010000, 6290000, 1090000, 6370000), 3200, BIL), ('longe/mnt10.bil', 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', (1038000, 6316000, 1064000, 6342000), 2600, BIL)]
        list(ex.map(imagem, P))


def vetor(k): return json.load(open(os.path.join(GEO, 'vet', k + '.json')))


CAIXA = {'m1': (1045000, 6326000, 10000, 7500, 1.0), 'm05': (1047000, 6328500, 14000, 6000, 0.5)}      # canto sudoeste, colunas, linhas e passo
_grades = {}


def grade(k, r):
    """O mosaico de uma das duas alturas (MNT, o chão; MNS, o que se vê de cima) na malha de 1 m ou de 0,5 m; NaN onde falta."""
    if (k, r) in _grades: return _grades[k, r]
    arq = os.path.join(GEO, f'{k}_{r}.npy'); x0, y0, nc, nl, p = CAIXA[r]; T = int(1000 * p)
    if not os.path.exists(arq):
        M = np.full((nl, nc), np.nan, np.float32)
        for a in range(nc // 1000):
            for b in range(math.ceil(nl / 1000)):
                f = os.path.join(GEO, r, f'{k}_{x0 // T + a}_{y0 // T + b}.bil')
                if not os.path.exists(f): continue
                q = np.fromfile(f, '<f4').reshape(1000, 1000); fim = nl - b * 1000; ini = max(0, fim - 1000); M[ini:fim, a * 1000:a * 1000 + 1000] = q[1000 - (fim - ini):]
        M[M < -100] = np.nan; np.save(arq, M)
    _grades[k, r] = np.load(arq, mmap_mode='r'); return _grades[k, r]


def alt(k, E, N, fino=True):
    """Altura (k = MNT ou MNS) em cada ponto, interpolada; da malha de 0,5 m onde ela existe."""
    E, N = np.asarray(E, float), np.asarray(N, float); out = np.full(E.shape, np.nan)
    for r in ('m05', 'm1') if fino else ('m1',):
        x0, y0, nc, nl, p = CAIXA[r]; falta = np.isnan(out)
        if not falta.any(): break
        M = grade(k, r); c, l = (E[falta] - x0) / p - 0.5, nl - (N[falta] - y0) / p - 0.5; ok = (c >= 0) & (l >= 0) & (c < nc - 1) & (l < nl - 1); v = np.full(c.shape, np.nan)
        if ok.any():
            c, l = c[ok], l[ok]; c0, l0 = np.floor(c).astype(int), np.floor(l).astype(int); fc, fl = c - c0, l - l0
            v[ok] = (M[l0, c0] * (1 - fc) + M[l0, c0 + 1] * fc) * (1 - fl) + (M[l0 + 1, c0] * (1 - fc) + M[l0 + 1, c0 + 1] * fc) * fl
        out[falta] = v
    return out


# ---------- a estrada ----------

# o mapa oficial de 2023 (ES 16 e 18, La Bollène-Vésubie / Col de Turini, 15,12 km): Camp de Millo, os caminhos estreitos do Fort de Flaut e do Vésou, La Bollène,
# a M70 e o passo, com a chegada logo depois do cruzamento, na estrada de Peïra-Cava
PASSA = [(1046560, 6330890), (1046860, 6331060), (1047250, 6331560), (1048000, 6331780), (1048050, 6331600), (1047430, 6330900), (1052198, 6329641), (1051860, 6329395)]
CORTE, LARGADA, CHEGADA = (296.0, 16250.0), (1046836.7, 6331034.9), (1052141.2, 6329538.2)


def rota():
    """O caminho pelos trechos do mapa: pontos [leste, norte, altura], metros até cada um e os trechos em ponte (+1) ou túnel (-1)."""
    F = vetor('troncon_de_route'); G = collections.defaultdict(list); no = lambda c: (round(c[0], 1), round(c[1], 1))
    for i, f in enumerate(F):
        p = f['properties']
        if p.get('importance') not in ('3', '4', '5') or p['nature'] in ('Sentier', 'Escalier', 'Chemin', 'Route empierrée'): continue
        c = np.array(f['geometry']['coordinates']); L = np.hypot(*np.diff(c[:, :2], axis=0).T).sum() * (1 if p.get('cpx_numero') == 'M70' else 1.6); a, b = no(c[0]), no(c[-1]); G[a].append((b, L, i, 0)); G[b].append((a, L, i, 1))
    N = np.array(list(G)); nos = [tuple(N[np.hypot(*(N - np.array(p)).T).argmin()]) for p in PASSA]; C = []
    for a, b in zip(nos, nos[1:]):
        D, pai, fila, passo = {a: 0}, {}, [(0, a)], []
        while fila:
            d, n = heapq.heappop(fila)
            if n == b: break
            for m, L, i, r in G[n] if d <= D[n] else ():
                if d + L < D.get(m, 9e9): D[m] = d + L; pai[m] = (n, i, r); heapq.heappush(fila, (d + L, m))
        while n != a: n, i, r = pai[n]; passo.append((i, r))
        for i, r in passo[::-1]: c = np.array(F[i]['geometry']['coordinates'])[:, :3]; c = c[::-1] if r else c; C.append(c[1:] if C else c)
    C = np.concatenate(C); d = np.r_[0, np.cumsum(np.hypot(*np.diff(C[:, :2], axis=0).T))]; arv = cKDTree(C[:, :2]); vazios = []
    for f in F:
        pos = f['properties'].get('position_par_rapport_au_sol')
        if pos in (None, '0'): continue
        q, i = arv.query(np.array(f['geometry']['coordinates'])[:, :2])
        if q.max() < 1: vazios.append((float(d[i].min()), float(d[i].max()), int(pos)))
    return C, d, sorted(vazios)


# desenhados à mão sobre o relevo sombreado do laser, em metros a partir de (1040000, 6320000): os dois retornos em que o rali volta por cima de si, a quina
# da casa em que a estrada passa colada, e onde o mapa anda até 10 m ao lado da prateleira que o laser mostra
RETORNOS = [[(7175.0, 11660.5), (7170.6, 11653.2), (7167.6, 11646.6), (7166.3, 11640.5), (7165.6, 11635.2), (7163.0, 11630.6), (7158.6, 11628.6), (7154.4, 11630.6), (7152.9, 11635.2), (7154.4, 11640.4), (7157.2, 11645.2), (7160.4, 11650.4), (7164.0, 11656.2), (7167.7, 11662.0)],
            [(7407.0, 10913.0), (7399.0, 10907.4), (7391.0, 10903.0), (7383.5, 10900.2), (7377.6, 10898.6), (7373.6, 10894.6), (7374.0, 10889.4), (7378.4, 10886.8), (7384.0, 10888.0), (7391.0, 10890.6), (7399.0, 10893.4), (7407.5, 10896.6)],
            [(7443.8, 10982.4), (7443.8, 10970.6), (7442.8, 10962.2), (7441.1, 10954.7), (7438.8, 10948.5), (7435.1, 10943.8), (7428.4, 10937.9)]]
FORA_DO_MAPA = [[(7615.4, 11181.0), (7610.8, 11176.3), (7603.3, 11175.3), (7596.7, 11174.7), (7590.0, 11173.7), (7584.2, 11172.2), (7579.2, 11168.3), (7574.2, 11163.3), (7568.3, 11159.2), (7562.5, 11154.7), (7556.7, 11149.2), (7551.7, 11144.2), (7547.5, 11139.2), (7543.3, 11134.2), (7539.2, 11129.7), (7534.2, 11125.0), (7530.0, 11121.7)]]


def reamostra(X, Y, p=1.0):
    q = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; u = np.arange(0, q[-1], p); return np.interp(u, q, X), np.interp(u, q, Y)


def eixo(C, D, vazios):
    """O meio da pista, de metro em metro: uma linha elástica que se afasta das duas beiras da prateleira plana. Nos ganchos ela vai mais para fora, como a
    pista alargada; nas pontes e no túnel, onde o laser não vê a pista, segue o mapa."""
    arq = os.path.join(GEO, 'eixo.npz')
    if os.path.exists(arq): q = np.load(arq); return q['X'], q['Y'], q['S']
    x0, y0, x1, y1, p = 1046450.0, 6328950.0, 1052450.0, 6332000.0, 0.5; nc, nl = int((x1 - x0) / p), int((y1 - y0) / p); s = np.arange(*CORTE); X, Y = np.interp(s, D, C[:, 0]), np.interp(s, D, C[:, 1])
    perto = np.zeros((nl, nc), bool); perto[((y1 - Y) / p).astype(int), ((X - x0) / p).astype(int)] = True; perto = distance_transform_edt(~perto) * p < 24; li, co = np.nonzero(perto)
    M = np.full((nl, nc), np.nan, np.float32); M[li, co] = alt('MNT', x0 + (co + 0.5) * p, y1 - (li + 0.5) * p); W = ~np.isnan(M)
    gy, gx = np.gradient(gaussian_filter(np.where(W, M, 0), 1.1) / np.maximum(gaussian_filter(W.astype(np.float32), 1.1), 1e-3), p); plano = (np.hypot(gx, gy) < 0.27) & perto
    for a, b, _ in vazios:
        q = np.arange(a - 4, b + 4, 0.4); l, c = ((y1 - np.interp(q, D, C[:, 1])) / p).astype(int), ((np.interp(q, D, C[:, 0]) - x0) / p).astype(int); i0, j0 = l.min() - 12, c.min() - 12; sub = np.ones((l.max() + 12 - i0, c.max() + 12 - j0), bool); sub[l - i0, c - j0] = False
        r = distance_transform_edt(sub) * p; A = plano[i0:i0 + sub.shape[0], j0:j0 + sub.shape[1]]; A[r < 6] = (r < (1.9 if b < 3900 else 2.7))[r < 6]
    plano = binary_opening(plano, np.ones((3, 3))); dist = np.minimum(distance_transform_edt(plano) * p, 9); dist = np.where(plano, dist, -np.minimum(distance_transform_edt(~plano) * p, 7)).astype(np.float32)
    beira = lambda X, Y: map_coordinates(dist, [(y1 - Y) / p - 0.5, (X - x0) / p - 0.5], order=1, mode='nearest')
    def cobra(X, Y, rigidez, voltas, teto, puxa=None):
        """`teto`: a quantos metros da beira ela para de empurrar; `puxa`: (x, y, peso) da linha de partida, onde não há prateleira"""
        for v in range(voltas):
            n = len(X); psi, k = curvatura(X, Y); nx, ny = -np.sin(psi), np.cos(psi)
            if v % 4 == 0: t0 = teto(X, Y); w = puxa(X, Y) if puxa else None
            gancho = np.clip(3 * gaussian_filter1d((np.abs(gaussian_filter1d(k, 4)) > 1 / 14).astype(float), 4), 0, 1) if puxa else 0.0; t = t0 + (5.2 - t0) * gancho; h = 0.5; f = lambda dx, dy: np.minimum(np.maximum(beira(X + dx, Y + dy), -9 if puxa else 0), t)
            q = ((f(h, 0) - f(-h, 0)) * nx + (f(0, h) - f(0, -h)) * ny) * (1 + 1.6 * gancho)
            if puxa: q = (1 - w[2]) * q + w[2] * 0.8 * ((w[0] - X) * nx + (w[1] - Y) * ny)
            q = gaussian_filter1d(q, 1.2 if puxa else 1.0); dt = 0.35; ab = np.zeros((3, n)); d0, d1 = np.full(n, 6 * rigidez), np.full(n, -4 * rigidez); d0[[0, -1]] = rigidez; d0[[1, -2]] = 5 * rigidez; d1[[1, -1]] = -2 * rigidez
            ab[2] = 1 + dt * d0; ab[1, 1:] = dt * d1[1:]; ab[0, 2:] = dt * rigidez; X, Y = solveh_banded(ab, X + dt * q * nx), solveh_banded(ab, Y + dt * q * ny)
            if v % 4 == 3: X, Y = reamostra(X, Y)
        return X, Y
    for r, v in ((3.0, 200), (8.0, 260), (16.0, 200)): X, Y = cobra(X, Y, r, v, lambda X, Y: 3.0)
    def densa(P): t, _ = splprep((np.array(P) + [1040000, 6320000]).T, s=0, k=3); return np.stack(reamostra(*splev(np.linspace(0, 1, 2000), t)), 1)
    DR = [densa(P) for P in RETORNOS]
    for u in DR + [densa(P) for P in FORA_DO_MAPA]: i0, i1 = (int(np.hypot(X - u[k, 0], Y - u[k, 1]).argmin()) for k in (0, -1)); X, Y = np.r_[X[:i0 - 1], u[:, 0], X[i1 + 2:]], np.r_[Y[:i0 - 1], u[:, 1], Y[i1 + 2:]]
    X, Y = reamostra(X, Y); R = np.stack([X, Y], 1); arv = cKDTree(R); q = np.arange(0, D[-1], 1.0); mapa = cKDTree(np.stack([np.interp(q, D, C[:, 0]), np.interp(q, D, C[:, 1])], 1)); sr = mapa.query(R)[1]
    cego = (beira(X, Y) < 0.45) | (np.min([cKDTree(u).query(R)[0] for u in DR], 0) < 0.8)
    for a, b, _ in vazios: cego |= (sr > a - 2) & (sr < b + 2)
    cego = gaussian_filter1d(binary_dilation(binary_closing(cego, iterations=5), iterations=2).astype(float), 1.5)
    perto_ = lambda X, Y: arv.query(np.stack([X, Y], 1))[1]; puxa = lambda X, Y: (lambda i: (R[i, 0], R[i, 1], cego[i]))(perto_(X, Y)); teto = lambda X, Y: np.where(sr[perto_(X, Y)] < 3889, 2.1, 3.0)      # (as vias do começo são estreitas)
    for r, v in ((3.0, 120), (8.0, 160), (14.0, 120)): X, Y = cobra(X, Y, r, v, teto, puxa)
    X, Y = suavizar_rumo(X, Y, sigma=2.0, sigma_corr=22.0); X, Y = reamostra(X, Y); S = mapa.query(np.stack([X, Y], 1))[1].astype(float); db = beira(X, Y)
    print(f'  eixo: {len(X)} m, raio mínimo {1 / np.abs(curvatura(X, -Y)[1]).max():.1f} m, meio da pista a {np.median(db):.1f} m da beira'); np.savez(arq, X=X, Y=Y, S=S); return X, Y, S


O = np.arange(-20, 20.01, 0.25)             # afastamentos do eixo em que a estrada é desenrolada; positivo = direita


class Mapa:
    """O eixo e tudo o que se mede ao longo dele, em cada metro."""
    def __init__(m):
        C, D, vazios = rota(); m.X, m.Y, m.S = eixo(C, D, vazios); m.n = len(m.X); K = cKDTree(np.stack([m.X, m.Y], 1)); m.largada, m.chegada = (int(K.query(p)[1]) for p in (LARGADA, CHEGADA))
        m.e0, m.n0 = m.X[m.largada], m.Y[m.largada]; m.px, m.pz = m.X - m.e0, m.n0 - m.Y; m.s = np.arange(m.n); m.kap = curvatura(m.px, m.pz)[1]      # kap > 0 vira à direita
        tx, tz = gaussian_filter1d(np.gradient(m.px), 1.5), gaussian_filter1d(np.gradient(m.pz), 1.5); l = np.hypot(tx, tz); m.tx, m.tz = tx / l, tz / l
        q = lambda d: int(np.searchsorted(m.S, d)); m.pontes = [(q(a), q(b)) for a, b, p in vazios if p > 0 and q(b) - q(a) > 4 and q(b) < m.n - 5]; m.tunel = next((q(a), q(b)) for a, b, p in vazios if p < 0)
        m.vias = q(3889)                     # até aqui os caminhos estreitos; daqui em diante a M70
        X, Z = m.ao_lado(O); m.T = m.ler('MNT', X, Z); m.C = m.ler('MNS', X, Z) - m.T; m.rua = cKDTree(np.stack([m.px, m.pz], 1))
    def l93(m, x, z): return np.asarray(x) + m.e0, m.n0 - np.asarray(z)
    def jogo(m, E, N): return np.asarray(E) - m.e0, m.n0 - np.asarray(N)
    def ler(m, k, x, z): return alt(k, *m.l93(x, z))
    def ao_lado(m, d, i=slice(None)):
        """(x, z) a d m para a direita das estações i."""
        d = np.asarray(d, float); return m.px[i][:, None] - m.tz[i][:, None] * d, m.pz[i][:, None] + m.tx[i][:, None] * d


def corrida(v, f=np.max, q=5):
    """Máximo, mínimo ou mediana de q em q vizinhos ao longo da estrada."""
    from numpy.lib.stride_tricks import sliding_window_view
    return f(sliding_window_view(np.pad(v, q // 2, mode='edge'), q), axis=-1)


def perfil(m):
    """Altura no eixo, inclinação lateral (positiva: a direita mais baixa) e a que distância fica cada beira da prateleira."""
    n = m.n; vazio = np.zeros(n, bool)
    for a, b in m.pontes + [m.tunel]: vazio[max(0, a - 3):b + 4] = True
    centro = np.abs(O) <= 1.26; z = np.median(m.T[:, centro], 1); vazio |= np.abs(z - np.interp(m.s, m.s[~vazio], corrida(z, np.median, 41)[~vazio])) > 6
    # um bueiro ou ponte que o mapa não tem aparece como buraco curto no meio da pista
    z = np.interp(m.s, m.s[~vazio], z[~vazio]); fundo = np.minimum(corrida(z, np.max, 25)[:], 1e9); fundo = corrida(fundo, np.min, 25); buraco = binary_dilation(fundo - z > 0.9, iterations=3); vazio |= buraco; z = np.interp(m.s, m.s[~vazio], z[~vazio])
    meia = np.where(m.s < m.vias, 1.5, 2.4); inc = np.zeros(n)
    for w in (1.5, 2.4):
        L = meia == w; f = np.abs(O) <= w; u, h = O[f], m.T[L][:, f] - z[L][:, None]; i = np.zeros(L.sum())
        for _ in range(3): r = h - i[:, None] * u; p = np.abs(r - np.median(r, 1, keepdims=True)) < 0.18; i = (p * u * (h - (p * h).sum(1, keepdims=True) / np.maximum(p.sum(1, keepdims=True), 1))).sum(1) / np.maximum((p * u * u).sum(1), 1e-3)
        inc[L] = i
    inc = np.interp(m.s, m.s[~vazio], np.clip(corrida(inc, np.median, 9), -0.16, 0.16)[~vazio]); m.vazio = vazio
    z = tirar_degraus(z, 0.125, 0.5); z = gaussian_filter1d(corrida(z, np.median, 3), 2.2, mode='nearest'); m.z = limitar_vertical(z, crista=1 / 30, vale=1 / 26); m.banco = -gaussian_filter1d(inc, 4, mode='nearest')
    m.beira = {}
    for l in (1, -1):
        o = O[O * l >= 0.99] if l > 0 else O[O * l >= 0.99][::-1]; j = [int(round((v + 20) / 0.25)) for v in o]; r = np.abs(m.T[:, j] - m.z[:, None] + m.banco[:, None] * o); fora = (r > 0.3) & (np.roll(r, -1, 1) > 0.3); fora[:, -1] = True
        b = np.abs(o)[fora.argmax(1)]; b = np.interp(m.s, m.s[~vazio], b[~vazio]); m.beira[l] = gaussian_filter1d(corrida(b, np.median, 7), 1.5)
    # o tabuleiro do Pont du Véséou: 4,2 m entre as grades (no modelo de superfície ele tem de 3,5 a 4)
    a, c = m.pontes[0]; j = np.clip(1 - np.maximum(a - m.s, m.s - c) / 7.0, 0, 1); j = j * j * (3 - 2 * j)
    for l in (1, -1): m.beira[l] = m.beira[l] * (1 - j) + 2.1 * j
    lado = np.minimum(m.beira[1] - 0.3, m.beira[-1] - 0.45); via = m.s < m.vias; lado = corrida(lado, np.median, 9); lado = np.where(via, np.clip(lado, 1.6, 2.3), np.clip(lado, 2.6, 4.4)); m.larg = 2 * gaussian_filter1d(lado, 4)
    ks = corrida(np.abs(gaussian_filter1d(m.kap, 2)), np.max, 9); m.larg = np.minimum(m.larg, 2 * np.maximum(1.75, np.minimum(4.4, 0.8 / np.maximum(ks, 1e-3))))       # (a pista não passa do centro da curva)
    # nos dois grampos dos caminhos, o largo plano que o laser mostra (o de La Bollène é a esquina com a M70)
    for c, reta, meia in ((1272, 3, 3.0), (3604, 3, 2.95)): f = np.clip((np.abs(m.s - c) - reta) / 7, 0, 1); m.larg = np.maximum(m.larg, 2 * meia * (1 - f * f * (3 - 2 * f)))
    ss = slice(m.largada, m.chegada + 1); g = np.gradient(m.z)
    print(f'  perfil: {m.chegada - m.largada} m, {m.z[ss].min():.0f} a {m.z[ss].max():.0f} m de altitude, rampa máxima {np.abs(g[ss]).max() * 100:.0f}%, média {np.abs(g[ss]).mean() * 100:.1f}%, largura {np.median(m.larg[m.largada:m.vias]):.1f} e {np.median(m.larg[m.vias:]):.1f} m, inclinação lateral p95 {np.percentile(np.abs(m.banco), 95) * 100:.0f}%')


# o que há na beira da pista
NADA, PARAPEITO, ARRIMO, METAL, MADEIRA, TUNEL, GRADE, CASA = range(8)
trechos = lambda v: (lambda c: list(zip(c[::2].tolist(), c[1::2].tolist())))(np.flatnonzero(np.diff(np.r_[0, np.asarray(v, int), 0])))


def face(m, l):
    """A primeira face em pé depois da beira, de um lado: altura (negativa: a estrada é que está em cima), distância da beira até o fim dela, o quanto é
    a prumo e a inclinação do terreno logo depois."""
    b = m.beira[l]; k = np.arange(-0.5, 11.01, 0.25); j = np.clip((l * (b[:, None] + k) + 20) / 0.25, 0, len(O) - 1.001); a = j.astype(int); f = j - a; i = m.s[:, None]
    h = m.T[i, a] * (1 - f) + m.T[i, a + 1] * f - (m.z - m.banco * l * b)[:, None]; g = np.gradient(h, 0.25, axis=1) * np.sign(np.median(h[:, 8:13], 1))[:, None]; g = gaussian_filter1d(g, 0.8, axis=1)
    pe = g > 1.0; pe[:, :3] = True; fim = np.where(pe.all(1), len(k) - 9, np.minimum((~pe).argmax(1), len(k) - 9)); H = h[m.s, fim]; w = np.maximum(k[fim] + 0.25, 0.25); depois = (h[m.s, fim + 8] - H) / 2
    return H, w, np.abs(H) / np.maximum(w, 0.4), depois


def muros(m):
    """De cada lado, em cada metro: o que há na beira, a que distância do eixo, a altura acima da pista e quanto a parede de pedra desce por fora."""
    # a carta marca o túnel alguns metros além das bocas: fica o trecho em que o morro passa por cima da estrada inteira
    a, c = m.tunel; k = np.arange(a, c + 1); X, Z = m.ao_lado(np.linspace(-3.6, 3.6, 7), k); k = k[m.ler('MNT', X, Z).min(1) - m.z[k] > 5.6]; m.tunel = (int(k[0]), int(k[-1])); print(f'  túnel: {m.tunel}')
    m.muro = {}; baixo = m.z < 1250; via = m.s < m.vias
    for l in (1, -1):
        b = m.beira[l]; H, w, prumo, depois = face(m, l); m.muro[l] = M = dict(H=H, w=w, depois=depois); aberto = ~m.vazio
        regular = (corrida(H, np.std, 15) < 0.27 * np.abs(H) + 0.18) & (corrida(b, np.std, 15) < 0.4)
        arrimo = binary_opening(binary_closing((H > 0.9) & (H < 6.5) & (prumo > 1.35) & regular & aberto, np.ones(11)), np.ones(12)); apoio = binary_opening(binary_closing((H < -1.0) & (prumo > 1.3), np.ones(9)), np.ones(8))
        # o parapeito: uma crista de 0,2 a 1,3 m na beira, onde as copas deixam ver; debaixo delas vale o que se vê mais perto, até 90 m
        col = lambda d: np.clip(((l * d + 20) / 0.25).round().astype(int), 0, len(O) - 1); C = np.stack([m.C[m.s, col(b + e)] for e in (-0.5, -0.25, 0, 0.25, 0.5, 0.75)], 1); desce = np.stack([m.T[m.s, col(b + e)] for e in (2.0, 3.0)], 1).min(1) - m.z < -0.8
        dentro = np.nanmax(np.stack([m.C[m.s, col(b - e)] for e in (0.75, 1.0)], 1), 1) < 0.25; ve = dentro & (C.max(1) < 1.4) & aberto; crista = ve & (C.max(1) > 0.22); crista = binary_closing(crista, np.ones(5))
        vi = np.flatnonzero(ve); j = vi[np.clip(np.searchsorted(vi, m.s), 0, len(vi) - 1)]; j0 = vi[np.clip(np.searchsorted(vi, m.s) - 1, 0, len(vi) - 1)]; j = np.where(np.abs(j0 - m.s) < np.abs(j - m.s), j0, j); perto = np.abs(j - m.s) <= 90
        tem = np.where(ve, crista, np.where(perto, crista[j], baixo & ~via)) & desce & ~arrimo; tem |= apoio & (H < -2.2) & ~via; tem = np.where(via, apoio & (H < -1.6), tem); tem = binary_opening(binary_closing(tem, np.ones(9)), np.ones(12))
        alt_ = np.where(crista, C.max(1), np.nan); vi = np.flatnonzero(np.isfinite(alt_)); alt_ = np.interp(m.s, vi, corrida(alt_[vi], np.median, 21))
        tipo = np.zeros(m.n, int); tipo[tem] = PARAPEITO; tipo[arrimo] = ARRIMO
        # em alguns lances, mais em cima, há defensa de metal ou de madeira no lugar da pedra (quais, o laser não diz)
        rs = np.random.default_rng(41 + l)
        for a, c in trechos(tipo == PARAPEITO):
            if rs.random() < (0.45 if m.z[(a + c) // 2] > 1150 else 0.16): tipo[a:c] = MADEIRA if m.z[a] > 1150 and rs.random() < 0.5 else METAL
        for a, c in m.pontes: tipo[max(0, a - 3):c + 4] = PARAPEITO
        a, c = m.pontes[0]; tipo[a:c + 1] = GRADE      # o Pont du Véséou: grades brancas dos dois lados (vídeos)
        a, c = m.tunel; tipo[a:c + 1] = TUNEL; j = np.flatnonzero(tipo[a - 16:a] == PARAPEITO); boca = slice(a - 16 + (j[-1] if len(j) else 16), a); tipo[boca] = PARAPEITO        # (o parapeito encosta na boca de baixo)
        h = np.where(tipo == ARRIMO, gaussian_filter1d(np.clip(H, 0.9, 8), 3), np.where(tipo == PARAPEITO, np.clip(gaussian_filter1d(alt_, 8) * 1.1 + 0.08, 0.5, 0.8), np.where(tipo == GRADE, 1.05, np.where(tipo == TUNEL, 4.5, 0.75)))); h[tipo == NADA] = 0
        o = b + np.where(tipo == ARRIMO, 0.25, 0.0); o = np.maximum(o, m.larg / 2 + np.where(tipo == TUNEL, 0.3, 0.32)); a, c = m.tunel; o[a:c + 1] = m.larg[a:c + 1] / 2 + 0.35
        if boca.stop - boca.start > 1: o[boca] = np.linspace(o[boca.start], m.larg[a] / 2 + 1.15, boca.stop - boca.start)
        # as pontas soltas abrem para fora, para ninguém bater de frente nelas
        for t in (PARAPEITO, METAL, MADEIRA):
            for a, c in trechos(tipo == t):
                for longe, viz in ((np.arange(c - a), a - 1), (np.arange(c - a)[::-1], c)):
                    if tipo[viz] == NADA: o[a:c] += 0.55 * np.clip(1 - longe / 6, 0, 1) ** 2
        fundo = np.where((apoio | m.vazio) & (tipo != NADA), np.clip(-H, 0, 25), 0.0)
        for a, c in m.pontes:         # por baixo da ponte a parede desce até o leito
            p = slice(max(0, a - 3), c + 4); chao = np.stack([m.T[m.s, col(b + e)] for e in (1.0, 2.0)], 1).min(1); fundo[p] = np.clip(m.z - chao, 0, 25)[p]
        M.update(tipo=tipo, o=gaussian_filter1d(o, 1.0), h=h, fundo=gaussian_filter1d(fundo, 1.0) * (fundo > 0)); L = m.s >= m.vias
        print(f'  beira {"direita" if l > 0 else "esquerda"}: ' + ', '.join(f'{nome} {np.mean(tipo[L] == k) * 100:.0f}%' for k, nome in ((1, 'parapeito'), (2, 'arrimo'), (3, 'metal'), (4, 'madeira'))) + f' da M70; parede de apoio {np.mean(fundo[L] > 1) * 100:.0f}%; vias: parapeito {np.mean(tipo[~L] == 1) * 100:.0f}%, arrimo {np.mean(tipo[~L] == 2) * 100:.0f}%')


OFS = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 11, 12.5, 14, 16, 18, 21, 24, 28, 33, 39, 46, 55, 66, 80, 97, 115, 134]


def secoes(m):
    """Altura do terreno em relação ao eixo, a cada 2 m, já sem o borrão das paredes: entre a beira e o fim da face vale o terreno de cima (ou o de baixo)."""
    k = np.arange(0, m.n, 2); ofs = np.array(OFS); m.sec = {}
    a0, c0 = m.tunel; tunel = (k >= a0) & (k <= c0)
    for l in (1, -1):
        X, Z = m.ao_lado(l * ofs, k); h = m.ler('MNT', X, Z); assert not np.isnan(h).any(); h = h - m.z[k][:, None]; M = m.muro[l]; b, w, H, g, tipo = (v[k][:, None] for v in (m.beira[l], M['w'], M['H'], M['depois'], M['tipo'])); fundo = M['fundo'][k][:, None]
        plano = -m.banco[k][:, None] * l * ofs; dentro = ofs <= b + 0.05; chato = np.where(dentro, plano + np.clip(h - plano, -0.12, 0.2), h)
        fim = b + w; reto = H - np.clip(g, -0.7, 0.7) * (fim - ofs) + 0 * ofs; borda = -m.banco[k][:, None] * l * b
        parede = ((tipo == ARRIMO) | ((fundo > 1) & (H < -1))) & (ofs > b) & (ofs < fim); chato = np.where(parede, borda + reto, chato); m.sec[l] = np.where(tunel[:, None], h, chato)
    m.k2 = k; m.alto = m.T[k, 80] - m.z[k]


def folgas(m):
    """Até onde o terreno de cada lado pode ir sem cobrir outro trecho da estrada: encontra o do outro no meio do caminho."""
    a = np.arange(0, m.n, 2); arv = cKDTree(np.stack([m.px[a], m.pz[a]], 1)); m.folga = {}
    for l in (1, -1):
        F = np.full(len(m.k2), 160.0); falta = np.ones(len(F), bool)
        for o in np.arange(4.0, 161.0, 3.0):
            X, Z = m.ao_lado(np.array([l * o]), m.k2); viz = arv.query_ball_point(np.stack([X[:, 0], Z[:, 0]], 1), 7.0)
            for i in np.flatnonzero(falta):
                if any(abs(a[v] - m.k2[i]) > max(60, 2.5 * o) for v in viz[i]): F[i] = max(m.larg[m.k2[i]] / 2 + 1.5, (o + 6) / 2); falta[i] = False
        m.folga[l] = F


SOL = (190.0, 26.0)                         # rumo e altura do sol, em graus: perto do meio-dia de 22 de janeiro
CONV = 3.16                                 # o norte da malha Lambert-93 fica isto a leste do norte verdadeiro


def sombra(m):
    """Até que altura do chão vai a sombra do morro, das casas e das árvores (0: ali bate sol), em meios metros. A mata sem folha deixa passar metade da luz: conta
    só a parte de baixo da copa."""
    a, sobe = math.radians(SOL[0] - CONV), math.tan(math.radians(SOL[1])); dist = [-110, -60, -34, -20, -12, -8, -5.5, -4, -2.6, -1.3, 0, 1.3, 2.6, 4, 5.5, 8, 12, 20, 34, 60, 110]; k = np.arange(0, m.n, 4)
    X, Z = m.ao_lado(np.array(dist, float), k); y = np.nan_to_num(m.ler('MNT', X, Z)); y = np.where(np.abs(np.array(dist)) < 3, m.z[k][:, None], y); h = np.zeros(X.shape); hm = np.zeros(X.shape); E, N = m.l93(X, Z); H10, c10 = longe10()
    for t in np.r_[np.arange(2.5, 60, 1.25), np.arange(60, 420, 4.0)]:
        e, n = E + math.sin(a) * t, N + math.cos(a) * t; c = np.nan_to_num(alt('MNT', e, n, fino=False), nan=-99); s = np.nan_to_num(alt('MNS', e, n, fino=False), nan=-99); h = np.maximum(h, c - y - t * sobe); hm = np.maximum(hm, c + 0.72 * (s - c) - y - t * sobe)
    for t in np.arange(420, 6500, 30.0): h = np.maximum(h, c10(E + math.sin(a) * t, N + math.cos(a) * t) - y - t * sobe)
    h = np.maximum(h, hm); m.sol = h; print(f'  sombra: sol em {np.mean(h[:, 10] < 0.3) * 100:.0f}% da pista')
    return {'passo': 4, 'dist': dist, 'n': len(k), 'q': 0.5, 'azimute': SOL[0] - CONV, 'altura': SOL[1], 'd': ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[int(t)] for t in np.clip(np.round(h * 2), 0, 35).ravel())}


def longe10():
    """A grade de 10 m em volta (26 x 26 km) e a função que a lê em Lambert-93."""
    if 'l10' not in _grades: H = np.fromfile(os.path.join(GEO, 'longe', 'mnt10.bil'), '<f4').reshape(2600, 2600); H[H < -100] = 0; _grades['l10'] = H
    H = _grades['l10']; return H, lambda e, n: map_coordinates(H, [(6342000 - np.asarray(n)) / 10 - 0.5, (np.asarray(e) - 1038000) / 10 - 0.5], order=1, mode='nearest')


def relevo(m):
    """A grade de 60 m até 5 km da estrada e, nos quadros a até 520 m dela, a de 10 m do laser."""
    P, MARG = 60.0, 5000.0; x0, z0 = m.px.min() - MARG, m.pz.min() - MARG; nx, nz = int((m.px.max() + MARG - x0) / P) + 1, int((m.pz.max() + MARG - z0) / P) + 1; H10, _ = longe10(); y0 = m.z[m.largada]
    ler = lambda G, x, z: (lambda e, n: map_coordinates(G, [(6342000 - n) / 10 - 0.5, (e - 1038000) / 10 - 0.5], order=1, mode='nearest'))(*m.l93(x, z)); GX, GZ = np.meshgrid(x0 + P * np.arange(nx), z0 + P * np.arange(nz)); H = ler(gaussian_filter(H10, 1.8), GX, GZ)
    R = {'x0': round(x0, 1), 'z0': round(z0, 1), 'passo': P, 'nx': nx, 'nz': nz, 'dm': b64(np.clip(np.round((H - y0) * 10), -32000, 32000), '<i2')}; fino, quadro, q = 10.0, 8, 0.5; lado = quadro * int(P / fino); L = quadro * P; blocos, dados = [], []
    for bz in range((nz - 1) // quadro):
        for bx in range((nx - 1) // quadro):
            xa, za = x0 + bx * L, z0 + bz * L; c = np.stack(np.meshgrid(np.linspace(xa, xa + L, 7), np.linspace(za, za + L, 7)), -1).reshape(-1, 2)
            if m.rua.query(c)[0].min() > 520: continue
            fx, fz = np.meshgrid(xa + fino * np.arange(lado + 1), za + fino * np.arange(lado + 1)); h = np.mean([m.ler('MNT', fx + a, fz + b) for a in (-2.5, 0, 2.5) for b in (-2.5, 0, 2.5)], 0); h = np.where(np.isnan(h), ler(H10, fx, fz), h)
            v = np.round((h - y0) / q).astype(int); d = np.clip(np.diff(v, axis=1), -127, 127); v = np.concatenate([v[:, :1], v[:, :1] + np.cumsum(d, 1)], 1); blocos.append([bx, bz]); dados.append(b''.join(v[l, :1].astype('<i2').tobytes() + d[l].astype('i1').tobytes() for l in range(lado + 1)))
    R['fino'] = {'passo': fino, 'quadro': quadro, 'q': q, 'blocos': blocos, 'd': base64.b64encode(b''.join(dados)).decode('ascii')}; m.R = R; print(f'  relevo: {nx} x {nz} pontos de 60 m e {len(blocos)} quadros de 10 m, {sum(map(len, dados)) // 1024} KB'); return R


def montanhas(m):
    """Além da grade: o Mercantour ao norte e os morros até o mar ao sul, em anéis em volta da estrada, já com a curvatura da Terra."""
    H25 = np.fromfile(os.path.join(GEO, 'longe', 'mnt25.bil'), '<f4').reshape(3200, 3200); H25[H25 < -100] = 0; naz, r = 480, [5600, 6600, 7800, 9200, 11000, 13000, 15500, 18500, 22000, 26000, 31000, 36000]; cx, cz = float(m.px.mean()), float(m.pz.mean()); a = np.arange(naz) / naz * 2 * np.pi; H = np.full((len(r), naz), -9.0)
    for k, d in enumerate(r):               # em cada anel, o ponto mais alto da fatia até o anel seguinte, para a crista não sumir entre dois
        fim = r[k + 1] if k + 1 < len(r) else d * 1.08
        for dd in np.linspace(d, fim, 9)[:-1]:
            for da in (-0.33, 0, 0.33): e, n = m.l93(cx + dd * np.cos(a + da * 2 * np.pi / naz), cz + dd * np.sin(a + da * 2 * np.pi / naz)); H[k] = np.maximum(H[k], map_coordinates(H25, [(6370000 - n) / 25 - 0.5, (e - 1010000) / 25 - 0.5], order=1, mode='nearest'))
    H = H - (np.array(r)[:, None] ** 2) * 0.87 / (2 * 6371000.0); print(f'  montanhas: até {H.max():.0f} m'); return {'cx': round(cx, 1), 'cz': round(cz, 1), 'naz': naz, 'r': r, 'h': b64(np.round(H - m.z[m.largada]), '<i2')}


def salvar(m, extra):
    r2 = lambda v, k=2: [round(float(t), k) for t in v]; y0 = float(m.z[m.largada]); no = len(OFS); S = {}
    for l in (1, -1):       # além da folga a seção não aparece: repete o último valor, que assim quase não ocupa lugar
        h = np.round(m.sec[l] * 100); f = np.minimum(np.searchsorted(OFS, m.folga[l] + 12), no - 1); S[l] = np.where(np.arange(no) > f[:, None], h[np.arange(len(h)), f][:, None], h)
    from pyproj import Transformer
    lo, la = Transformer.from_crs(2154, 4326, always_xy=True).transform(m.e0, m.n0); u8 = lambda v, p: b64(np.clip(np.round(np.asarray(v)[::2] / p), 0, 255), 'u1'); tipo = lambda l: ''.join(str(int(v)) for v in m.muro[l]['tipo'][::2]); a, b = m.tunel; D, E = m.muro[1], m.muro[-1]; k = slice((a + 1) // 2, b // 2 + 1)
    saida = {'versao': 1, 'id': 'turini', 'origem_latlon': [round(la, 6), round(lo, 6)], 'altitude_largada': round(y0), 'largada': m.largada, 'chegada': m.chegada, 'nivel_mar': round(-y0, 1), 'laser': 1, 'tema': 'zelandia', 'visual': 'turini', 'vegetacao': {}, 'cristas': [], 'casas': [], 'asfalto': [[0, m.n - 1]], 'sup': '1' * m.n,
             'px': r2(m.px, 3), 'pz': r2(m.pz, 3), 'py': r2(m.z - y0), 'larg': r2(m.larg), 'banco': r2(m.banco, 3),
             'secoes': {'passo': 2, 'ofs': OFS, 'n': len(m.k2), 'b': b64(np.clip(np.r_[S[1], S[-1]], -32000, 32000), '<i2'), 'folgaD': r2(m.folga[1], 1), 'folgaE': r2(m.folga[-1], 1)},
             'muro': {'passo': 2, 'n': len(D['o'][::2]), 'd': u8(D['o'], 0.05), 'hd': u8(D['h'], 0.04), 'td': tipo(1), 'fd': u8(D['fundo'], 0.1), 'e': u8(E['o'], 0.05), 'he': u8(E['h'], 0.04), 'te': tipo(-1), 'fe': u8(E['fundo'], 0.1)},
             'tunel': {'a': int(m.k2[k][0]), 'b': int(m.k2[k][-1]), 'alto': r2(m.alto[k], 1)}, 'pontes_pedra': [[int(p), int(q)] for p, q in m.pontes], **extra}
    json.dump(saida, open(DESTINO + '.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(os.path.getsize(DESTINO + '.json') // 1024, 'KB', {k: len(json.dumps(v)) // 1024 for k, v in saida.items() if len(json.dumps(v)) > 30000})


# ---------- a mata ----------

CAMPO, FOLHOSAS, CARVALHO, PINHEIRO, ABETO, LARICO, MISTA, LANDE = range(8)
CLASSE = {'FF1G01-01': CARVALHO, 'FF2-52-52': PINHEIRO, 'FF2G61-61': ABETO, 'FF2-63-63': LARICO, 'FF31': MISTA, 'FF32': MISTA, 'FO3': MISTA, 'LA4': LANDE, 'LA6': CAMPO, 'FO0': LANDE, 'FF0': LANDE, 'FF2-90-90': ABETO, 'FF2-00-00': ABETO, 'FF2G53-53': PINHEIRO, 'FF2-80-80': PINHEIRO, 'FO2': PINHEIRO}
CONIFERA = np.array([0.5, 0.1, 0.06, 0.92, 0.93, 0.7, 0.42, 0.5])            # quanto se espera achar de conífera em cada classe, antes de olhar a foto
ABERTA = ('FO1', 'FO2', 'FO3', 'LA4', 'LA6', 'FO0', 'FF0')


def formacoes(m, x0, z0, nc, nl, p):
    """O mapa florestal desenhado numa malha do jogo: a classe de cada ponto."""
    from PIL import Image, ImageDraw
    im = Image.new('L', (nc, nl), 0); des = ImageDraw.Draw(im); P = lambda c: [((a - m.e0 - x0) / p, (m.n0 - b - z0) / p) for a, b, *_ in c]
    for f in vetor('formation_vegetale'):
        cod = f['properties']['code_tfv']; k = CLASSE.get(cod, FOLHOSAS if cod.startswith(('FF1', 'FO1')) else ABETO if cod.startswith('FF2') else CAMPO); g = f['geometry']
        for pol in g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]:
            des.polygon(P(pol[0]), fill=k)
            for b in pol[1:]: des.polygon(P(b), fill=CAMPO)
    return np.asarray(im)


def orto(E0, E1, N0, N1):
    """A foto aérea de 2 m entre dois cantos (múltiplos de 10 m): linhas de norte para sul, cor de 0 a 1 em sRGB."""
    from PIL import Image
    M = np.zeros((int((N1 - N0) / 2), int((E1 - E0) / 2), 3), np.uint8)
    for a in range(int(E0 // 5000), int((E1 - 1) // 5000) + 1):
        for b in range(int(N0 // 5000), int((N1 - 1) // 5000) + 1):
            arq = os.path.join(GEO, 'longe', f'orto_{a * 5}_{b * 5}.jpg')
            if not os.path.exists(arq): continue
            e, n = max(E0, a * 5000), min(N1, b * 5000 + 5000); q = np.asarray(Image.open(arq).convert('RGB')); c0, l0 = int((e - a * 5000) / 2), int((b * 5000 + 5000 - n) / 2); C, L = int((e - E0) / 2), int((N1 - n) / 2)
            q = q[l0:l0 + M.shape[0] - L, c0:c0 + M.shape[1] - C]; M[L:L + q.shape[0], C:C + q.shape[1]] = q
    return M


def coniferas(cor, classe, p):
    """Chance de cada ponto da foto ser de conífera: de cima ela é menos verde que a folhosa, e o mapa florestal diz o que esperar ali."""
    c = cor.astype(np.float32); gr = gaussian_filter(c[..., 1] - c[..., 0], 13.0 / p); lum = c.sum(-1) + 6; rel = np.log(gaussian_filter(lum, 2.5 / p) / gaussian_filter(lum, 26.0 / p))       # (a cor do JPEG vem em blocos de 32 m)
    e = gaussian_filter(CONIFERA[classe], 5.0 / p); return 1 / (1 + np.exp(-(np.log(e / (1 - e)) + (5.4 - gr) * 1.1 - 2.6 * rel)))


def casas(m):
    """Contornos das construções a até 1,6 km da estrada, já nos eixos do jogo."""
    from shapely import force_2d
    from shapely.affinity import affine_transform
    from shapely.geometry import shape
    if hasattr(m, '_casas'): return m._casas
    out = []
    for f in vetor('batiment'):
        g = force_2d(shape(f['geometry'])); g = max(getattr(g, 'geoms', [g]), key=lambda q: q.area)
        if g.area < 12 or f['properties']['etat_de_l_objet'] not in (None, 'En service'): continue
        g = affine_transform(g, [1, 0, 0, -1, -m.e0, m.n0]); c = g.centroid; d, i = m.rua.query((c.x, c.y))
        if d < 1600: out.append((g.buffer(0), f['properties'], float(d), int(i)))
    m._casas = out; return out


def arvores(m):
    """Cada copa que o laser vê a até 125 m da estrada, com a altura e o tipo: 1 folhosa, 2 carvalho, 3 pinheiro-silvestre, 4 abeto ou pícea, 5 lariço."""
    from cobertura import empacotar
    from PIL import Image, ImageDraw
    from scipy.ndimage import maximum_filter
    x0, z0 = math.floor(m.px.min() - 130), math.floor(m.pz.min() - 130); nc, nl = int(m.px.max() + 130 - x0), int(m.pz.max() + 130 - z0); perto = distance_transform_edt(~_linha(m, x0, z0, nc, nl, 1.0)) < 127
    li, co = np.nonzero(perto); C = np.zeros((nl, nc), np.float32)
    for k in range(0, len(li), 2000000): s = slice(k, k + 2000000); X, Z = x0 + co[s] + 0.5, z0 + li[s] + 0.5; e, n = m.l93(X, Z); C[li[s], co[s]] = np.nan_to_num(alt('MNS', e, n, fino=False) - alt('MNT', e, n, fino=False))
    casa = Image.new('L', (nc, nl), 0); des = ImageDraw.Draw(casa)
    for g, *_ in casas(m): des.polygon([(a - x0, b - z0) for a, b in g.buffer(1.5).exterior.coords], fill=1)
    C[np.asarray(casa) > 0] = 0; C = np.where(C > 42, 0, C); pico = (C > 1.2) & (C == maximum_filter(C, 3)); li, co = np.nonzero(pico); h = C[li, co]; x, z = x0 + co + 0.5, z0 + li + 0.5; d, i = m.rua.query(np.stack([x, z], 1))
    ok = (d < 125) & (d > m.larg[i] / 2 + 1.1); x, z, h, d, i = (v[ok] for v in (x, z, h, d, i)); print(f'  copas: {len(x)}', end='')
    ordem = np.argsort(-h); usado = {}; fica = []                             # da mais alta para a mais baixa, com espaço entre elas
    for k in ordem:
        r = max(2.3 if d[k] < 13 else 3.4 if d[k] < 28 else 5.2 if d[k] < 55 else 7.6, 0.2 * h[k]); c = (int(x[k] // 8), int(z[k] // 8))
        if h[k] < 2.2 and d[k] > 40: continue
        if any((x[k] - x[j]) ** 2 + (z[k] - z[j]) ** 2 < r * r for a in (-1, 0, 1) for b in (-1, 0, 1) for j in usado.get((c[0] + a, c[1] + b), ())): continue
        usado.setdefault(c, []).append(k); fica.append(k)
    k = np.array(fica); x, z, h, i = x[k], z[k], h[k], i[k]
    # a espécie: a classe do mapa florestal, a cor da foto e a altitude
    E, N = m.l93(x, z); E0, N0 = (E.min() - 40) // 10 * 10, (N.min() - 40) // 10 * 10; E1, N1 = (E.max() + 50) // 10 * 10, (N.max() + 50) // 10 * 10; F = orto(E0, E1, N0, N1); cl = formacoes(m, E0 - m.e0, m.n0 - N1, F.shape[1], F.shape[0], 2.0); P = coniferas(F, cl, 2.0)
    a, b = ((N1 - N) / 2).astype(int), ((E - E0) / 2).astype(int); rs = np.random.default_rng(29); con = rs.random(len(x)) < P[a, b]; c = cl[a, b]; y = m.ler('MNT', x, z)
    tipo = np.where(con, np.where(c == LARICO, 5, np.where((c == ABETO) | ((c != PINHEIRO) & (y > 1250 + 90 * rs.normal(size=len(x)))), 4, 3)), np.where((c == CARVALHO) | (y < 900 + 80 * rs.normal(size=len(x))), 2, 1))
    q = np.clip(np.round(np.log(np.maximum(h, 1.2) / 1.2) / math.log(1.125)), 0, 31).astype(int); o = np.argsort(i, kind='stable'); A = empacotar(x, z, (tipo * 32 + q).astype(float), 1, o); m.arv = (x, z, h, tipo)
    print(f' vistas, {len(x)} plantadas: ' + ', '.join(f'{n} {np.mean(tipo == t) * 100:.0f}%' for t, n in ((1, 'folhosas'), (2, 'carvalhos'), (3, 'pinheiros'), (4, 'abetos'), (5, 'lariços'))) + f'; altura mediana {np.median(h):.1f} m'); A['codigo'] = 1; return A


def _linha(m, x0, z0, nc, nl, p):
    M = np.zeros((nl, nc), bool); M[((m.pz - z0) / p).astype(int).clip(0, nl - 1), ((m.px - x0) / p).astype(int).clip(0, nc - 1)] = True; return M


def floresta(m):
    """A classe da mata em cada ponto da grade de 60 m do relevo, um algarismo por ponto; e, num bit, onde há mata."""
    R = m.R; nx, nz, p = R['nx'], R['nz'], R['passo']; f = 6; c = formacoes(m, R['x0'] - p / 2, R['z0'] - p / 2, nx * f, nz * f, p / f).reshape(nz, f, nx, f).transpose(0, 2, 1, 3).reshape(nz, nx, f * f)
    n = np.stack([(c == k).sum(-1) for k in range(8)], -1); g = n.argmax(-1); mata = np.isin(g, (1, 2, 3, 4, 5, 6)); R['mata'] = base64.b64encode(np.packbits(mata.ravel(), bitorder='little').tobytes()).decode('ascii'); R['classe'] = ''.join(map(str, g.ravel())); print(f'  mata: {mata.mean() * 100:.0f}% da grade')


# ---------- as fotos do chão ----------

srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
linear = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
rgb = lambda *c: linear(np.array(c, np.float32) / 255).astype(np.float32)
# a mata em janeiro, vista de longe e do chão dela: galhos nus, folhas secas do carvalho, pinheiro, abeto e lariço sem agulha
COPA = np.stack([rgb(124, 117, 88), rgb(108, 102, 87), rgb(112, 102, 84), rgb(74, 80, 58), rgb(50, 59, 45), rgb(122, 110, 86), rgb(101, 96, 79), rgb(124, 115, 90)])
SOLO = np.stack([rgb(138, 129, 96), rgb(122, 111, 92), rgb(125, 112, 89), rgb(110, 101, 80), rgb(94, 87, 70), rgb(128, 116, 90), rgb(118, 107, 86), rgb(130, 119, 94)])


def inverno_na_foto(F, cl, p, perto=None):
    """A foto de verão levada para janeiro: onde há mata, a cor da espécie com a luz e a sombra das copas da foto; no aberto, o capim seco. `perto`
    (0 a 1): onde o jogo planta as árvores uma a uma, fica só o chão."""
    borra = lambda a, s: gaussian_filter(a, s / p); lin = linear(F.astype(np.float32) / 255).astype(np.float32); lum = lin.mean(-1); con = coniferas(F, cl, p)
    mata = borra(np.isin(cl, (FOLHOSAS, CARVALHO, PINHEIRO, ABETO, LARICO, MISTA)).astype(np.float32), 4); clara = suave(0.10, 0.2, borra(lum, 2)); mata = mata * (1 - 0.85 * clara)        # (clareiras, pedreiras e estradas dentro da mata)
    escura = (1 - suave(0.045, 0.085, borra(lum, 2.5))) * (1 - mata); arvore = np.clip(mata + escura, 0, 1)                    # árvores soltas no pasto
    rs = np.random.default_rng(53); ruido = lambda q: (lambda a: a / a.std())(borra(rs.normal(size=lum.shape).astype(np.float32), q)); rel = np.clip(lum / np.maximum(borra(lum, 14), 0.012) * (1 + 0.17 * ruido(max(2.2, 0.8 * p))), 0.35, 2.4)       # (na sombra a foto não mostra as copas)
    fol = COPA[np.where(np.isin(cl, (PINHEIRO, ABETO, MISTA, CAMPO, LANDE)), FOLHOSAS, cl)]; agu = COPA[np.where(cl == PINHEIRO, PINHEIRO, ABETO)]; fol, agu = (np.stack([borra(q[..., k], 5) for k in range(3)], -1) for q in (fol, agu))
    copa = fol * (1 - con[..., None]) * (rel ** 0.75)[..., None] + agu * con[..., None] * (rel ** 1.05)[..., None]
    seco = lin * np.array([1.10, 0.98, 0.76]); cinza = seco.mean(-1, keepdims=True); seco = cinza + (seco - cinza) * 1.25; final = seco * (1 - arvore[..., None]) + copa * arvore[..., None]
    if perto is not None:
        chao = SOLO[cl]; chao = np.stack([borra(chao[..., k], 6) for k in range(3)], -1); chao = chao * (1 - con[..., None] * 0.28); chao = chao * (1 + 0.10 * ruido(3) + 0.10 * ruido(9) + 0.05 * ruido(26))[..., None]
        w = (perto * arvore)[..., None]; final = final * (1 - w) + chao * w
    return np.clip(final, 0, 1)


def fotos(m):
    """Duas fotos do chão, da BD ORTHO do IGN levada para o inverno: a de longe com 10 m por ponto e a de perto com 2,5 m."""
    from PIL import Image
    R = m.R; x0, z0 = R['x0'], R['z0']; w, h = int(R['passo'] * (R['nx'] - 1)), int(R['passo'] * (R['nz'] - 1)); F = _amostra(m, x0, z0, w, h, 5.0); cl = formacoes(m, x0, z0, F.shape[1], F.shape[0], 5.0)
    g = inverno_na_foto(F, cl, 5.0); g = g[:h // 10 * 2, :w // 10 * 2].reshape(h // 10, 2, w // 10, 2, 3).mean((1, 3)); Image.fromarray((srgb(g) * 255 + 0.5).astype(np.uint8)).save(DESTINO + '.jpg', quality=78); S = {'x0': float(x0), 'z0': float(z0), 'w': w // 10 * 10, 'h': h // 10 * 10}
    p = 2.5; bx, bz = math.floor(m.px.min()) - 420, math.floor(m.pz.min()) - 420; bw, bh = math.ceil((m.px.max() - bx + 420) / 80) * 80, math.ceil((m.pz.max() - bz + 420) / 80) * 80; F = _amostra(m, bx, bz, bw, bh, p); cl = formacoes(m, bx, bz, F.shape[1], F.shape[0], p)
    d = distance_transform_edt(~_linha(m, bx, bz, F.shape[1], F.shape[0], p)) * p; g = inverno_na_foto(F, cl, p, 1 - suave(92, 128, d)); Image.fromarray((srgb(g) * 255 + 0.5).astype(np.uint8)).save(DESTINO + '_perto.jpg', quality=74)
    print(f"  fotos: {os.path.getsize(DESTINO + '.jpg') // 1024} KB ({w // 10}x{h // 10}) e {os.path.getsize(DESTINO + '_perto.jpg') // 1024} KB ({F.shape[1]}x{F.shape[0]})"); return S, {'x0': bx, 'z0': bz, 'w': bw, 'h': bh}


def _amostra(m, x0, z0, w, h, p):
    """A foto aérea na malha do jogo, com p m por ponto."""
    from PIL import Image
    E0, N1 = m.e0 + x0, m.n0 - z0; e0, n1 = E0 // 10 * 10 - 10, N1 // 10 * 10 + 20; e1, n0 = (E0 + w) // 10 * 10 + 20, (N1 - h) // 10 * 10 - 10; F = Image.fromarray(orto(e0, e1, n0, n1))
    return np.asarray(F.resize((int(w / p), int(h / p)), Image.BOX if p > 2 else Image.BILINEAR, box=((E0 - e0) / 2, (n1 - N1) / 2, (E0 - e0 + w) / 2, (n1 - N1 + h) / 2)))


# ---------- casas, inverno e o resto ----------

def ajusta(u, v, h, A, B):
    """O telhado que melhor explica as alturas `h` nos pontos (u, v), medidos do meio de um retângulo de 2A por 2B: (erro, tipo, eixo 0 = u ou 1 = v, desvio da
    cumeeira em fração da meia largura, beiral, cumeeira). Tipos: 0, quatro águas; 1, duas águas; 2, uma água (o eixo é o da subida, desvio -1 se ela é ao contrário);
    3, laje."""
    nota = lambda d: np.median(d) + 0.25 * np.mean(np.minimum(d, 1.5)); reto = float(np.median(h)); M = [(nota(np.abs(h - reto)) - 0.1, 3, 0, 0.0, reto, reto)]
    def reta(x):
        g = np.ones(len(h), bool)
        for _ in range(3): (z, p), *_ = np.linalg.lstsq(np.stack([np.ones(g.sum()), x[g]], 1), h[g], rcond=None); d = np.abs(z + p * x - h); g = d < max(0.35, 2.5 * np.median(d))
        return nota(d), z, p
    for eixo, w, W in ((0, v, B), (1, u, A)):
        for f in np.arange(-0.5, 0.51, 0.1):
            n, z, p = reta(-np.abs(w - f * W))
            if 0.12 < p < 1.6: M.append((n + 0.04 * abs(f), 1, eixo, float(f), z - p * W * (1 + abs(f)), z))
        n, z, p = reta(w)
        if 0.04 < abs(p) < 0.9: M.append((n + 0.02, 2, 1 - eixo, 1.0 if p > 0 else -1.0, z - abs(p) * W, z + abs(p) * W))
    n, z, p = reta(np.minimum(B - np.abs(v), A - np.abs(u)))
    if 0.12 < p < 1.6: M.append((n + 0.03, 0, 0, 0.0, z, z + p * B))
    return min(M)


def eixos(g):
    """Meio, direções e meias medidas do retângulo que contém a construção; a primeira direção é a do lado comprido."""
    r = np.array(g.minimum_rotated_rectangle.exterior.coords); a, b = r[1] - r[0], r[2] - r[1]; a, b = (a, b) if np.hypot(*a) >= np.hypot(*b) else (b, a); A, B = np.hypot(*a) / 2, np.hypot(*b) / 2
    return r[:4].mean(0), a / (2 * A), b / (2 * B), A, B


def alturas(m, g, chao, folga=-0.4):
    """Pontos de meio em meio metro em cima da construção, com a altura do laser acima do chão dela."""
    from shapely import contains_xy
    a, b, c, e = g.bounds; xs, zs = np.meshgrid(np.arange(a + 0.25, c, 0.5), np.arange(b + 0.25, e, 0.5)); d = g.buffer(folga); f = contains_xy(d if d.area > 4 else g, xs, zs)
    h = m.ler('MNS', xs[f], zs[f]) - chao; ok = np.isfinite(h) & (h < 32); return xs[f][ok], zs[f][ok], h[ok]


def telhado(m, g, chao):
    """O feitio do telhado que o laser vê de cima: (erro, tipo, rumo da cumeeira ou da subida em graus, desvio, beiral, cumeeira)."""
    xs, zs, h = alturas(m, g, chao); f = h > 1.5; xs, zs, h = xs[f], zs[f], h[f]
    if len(h) < 14: return None
    C, a, b, A, B = eixos(g); q = np.stack([xs, zs], 1) - C; n, tipo, eixo, desvio, y0, y1 = ajusta(q @ a, q @ b, h, A, B); w = (a, b)[eixo] * (-1 if desvio < -0.9 else 1)
    if tipo == 1: desvio *= 1 if np.array([-w[1], w[0]]) @ (a, b)[1 - eixo] > 0 else -1             # (para a direita de quem olha ao longo da cumeeira)
    return n, tipo, math.degrees(math.atan2(w[1], w[0])) % 360, desvio, y0, y1


def acerta(m, g, chao):
    """O contorno do mapa às vezes está até 2 m fora do lugar: vai para onde o laser vê a construção."""
    from shapely.affinity import translate
    r = g.buffer(1.6).difference(g.buffer(0.2)); P = np.arange(-2, 2.1, 0.5)
    def nota(dx, dz):
        d, f = alturas(m, translate(g, dx, dz), chao, -0.2)[2], alturas(m, translate(r, dx, dz), chao, 0)[2]; return (np.mean(d > 1.9) if len(d) else 0) - (np.mean(np.clip(f / 2, 0, 1)) if len(f) else 0)
    n, dx, dz = max((nota(x, z) - 0.03 * math.hypot(x, z), x, z) for x in P for z in P); return translate(g, dx, dz) if n > nota(0, 0) + 0.05 else g


def divide(m, g, chao, nivel=0):
    """Uma construção com partes de alturas diferentes vira uma peça para cada parte."""
    from shapely.geometry import Polygon
    T = telhado(m, g, chao)
    if T is None or T[0] < 0.4 or g.area < 45 or nivel > 2: return [g]
    C, a, b, A, B = eixos(g); xs, zs, h = alturas(m, g, chao); q = np.stack([xs, zs], 1) - C; u, v = q @ a, q @ b; melhor = None
    for w, x, W in ((0, u, A), (1, v, B)):
        for t in np.arange(-W + 2.5, W - 2.4, 0.5):
            if min((x < t).sum(), (x >= t).sum()) < 60: continue
            n = 0
            for f, meio, meia in ((x < t, (t - W) / 2, (t + W) / 2), (x >= t, (t + W) / 2, (W - t) / 2)): n += f.mean() * max(0, (ajusta(u[f] - meio, v[f], h[f], meia, B) if w == 0 else ajusta(u[f], v[f] - meio, h[f], A, meia))[0])
            if melhor is None or n < melhor[0]: melhor = (n, w, t)
    if melhor is None or melhor[0] > 0.62 * T[0]: return [g]
    _, w, t = melhor; e, f = (a, b) if w == 0 else (b, a); L = 200; out = []
    for s in (-1, 1):
        p = g.intersection(Polygon([C + e * t + f * L, C + e * t - f * L, C + e * (t + s * L) - f * L, C + e * (t + s * L) + f * L])); p = max(getattr(p, 'geoms', [p]), key=lambda q: q.area)
        if p.geom_type == 'Polygon' and p.area > 8: out += divide(m, p, chao, nivel + 1)
    return out or [g]


def recua(m, g, folga=0.5):
    """A casa sem o canto que cairia na pista do jogo (nos grampos ela é mais larga que a de verdade): um corte reto, paralelo à beira. None se sobraria pouco."""
    from shapely.geometry import Polygon
    todo = g.area
    for _ in range(6):
        b = g.exterior; V = np.array([b.interpolate(v).coords[0] for v in np.arange(0, b.length, 0.25)]); d, i = m.rua.query(V); e = d - m.larg[i] / 2 - folga; q = int(e.argmin())
        if e[q] > -0.03: return g
        j = int(np.clip(i[q], 1, m.n - 2)); n = np.array([-(m.pz[j + 1] - m.pz[j - 1]), m.px[j + 1] - m.px[j - 1]]); n /= np.hypot(*n); c = np.array([m.px[j], m.pz[j]]); n *= np.sign(n @ (np.array([g.centroid.x, g.centroid.y]) - c)); t = np.array([-n[1], n[0]]); c = c + n * (m.larg[j] / 2 + folga + 0.01)
        g = g.intersection(Polygon([c - 60 * t, c + 60 * t, c + 60 * t + 60 * n, c - 60 * t + 60 * n])); g = max(getattr(g, 'geoms', [g]), key=lambda v: v.area)
        if g.geom_type != 'Polygon' or g.area < max(6, 0.4 * todo): return None
    return g


def predios(m):
    """Construções com a altura do laser. Perto da estrada, o contorno: [chão, beiral, cumeeira, paredes à vista (bits), x, z, x, z...] e, na cadeia `telhados`, oito
    letras de cada uma: o tipo do telhado, o rumo dele em meios graus (três em base 16), o desvio da cumeeira (0 a f, 8 = no meio) e a cor na foto aérea (três). As outras são a caixa que as contém, em sete inteiros de
    16 bits: x e z (25 cm), chão e altura (10 cm), rumo (miliésimos de radiano), comprimento e largura (10 cm), com a cor do telhado."""
    from shapely import contains_xy
    from shapely.affinity import translate
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    y0 = m.z[m.largada]; L = []
    for g, p, d, i in casas(m):
        if m.rua.query(np.array(g.exterior.coords))[0].min() > 70: L.append((g, p, d, i)); continue
        chao = float(np.nanpercentile(m.ler('MNT', *np.array(g.buffer(1.5).exterior.coords).T), 25)); g = acerta(m, g, chao); L += [(q, p, d, i) for q in (recua(m, v) for v in divide(m, g, chao)) if q is not None]
    G = [g for g, *_ in L]; arv = STRtree(G); perto, longe, alto, med, tel, cor = [], [], {}, [], '', ''
    e0, e1 = (int(v // 10 * 10) for v in (m.e0 + min(g.bounds[0] for g in G) - 10, m.e0 + max(g.bounds[2] for g in G) + 20)); n0, n1 = (int(v // 10 * 10) for v in (m.n0 - max(g.bounds[3] for g in G) - 10, m.n0 - min(g.bounds[1] for g in G) + 20)); foto = orto(e0, e1, n0, n1).astype(float)
    def tinta(g):
        d = g.buffer(-0.8); d = d if d.area > 6 else g; a, b, c, e = d.bounds; xs, zs = np.meshgrid(np.arange(a, c + 0.5, 1.0), np.arange(b, e + 0.5, 1.0)); f = contains_xy(d, xs, zs); xs, zs = (xs[f], zs[f]) if f.any() else ([g.centroid.x], [g.centroid.y])
        q = foto[((n1 - (m.n0 - np.asarray(zs))) / 2).astype(int), ((np.asarray(xs) + m.e0 - e0) / 2).astype(int)]; l = q.mean(1); q = q[(l >= np.percentile(l, 45)) & (l <= np.percentile(l, 92))].mean(0); return ''.join('%x' % int(np.clip(round(v / 17), 0, 15)) for v in q)
    for k, (g, p, d, i) in enumerate(L):
        q = None
        if d < 420:
            a, b, c, e = g.bounds; xs, zs = np.meshgrid(np.arange(a + 0.5, c, 1.0), np.arange(b + 0.5, e, 1.0)); f = contains_xy(g, xs, zs); xs, zs = xs[f], zs[f]
            if len(xs) > 5:
                t, s = m.ler('MNT', xs, zs), m.ler('MNS', xs, zs); ok = np.isfinite(t) & np.isfinite(s); h = (s - t)[ok]; h = h[(h > 1.8) & (h < 30)]
                if len(h) > 5: q = (float(np.percentile(t[ok], 25)), float(np.percentile(h, 25)), float(np.percentile(h, 93)))
        if q is None:
            z = p['altitude_minimale_sol']; z = float(z) if z else float(longe10()[1](*m.l93([g.centroid.x], [g.centroid.y]))[0]); h = float(p['hauteur'] or 4.5); q = (z, max(2.2, h), max(2.8, h + 1.4))
        T = telhado(m, g, q[0]) if d < 420 and m.rua.query(np.array(g.exterior.coords))[0].min() < 90 else None; med.append((*q, T)); alto[k] = T[4] if T else q[1]
    for k, (g, p, _, _) in enumerate(L):
        z, b, c, T = med[k]; V = np.array(g.exterior.coords); d, i = m.rua.query(V); q = int(d.argmin())
        if d[q] < 70:
            falta = m.larg[i[q]] / 2 + 0.35 - d[q]                      # nunca dentro da pista
            if falta > 2.5: continue
            tel += '%x%03x%x' % ((T[1], round(T[2] * 2) % 720, int(np.clip(round(8 + 8 * T[3]), 0, 15))) if T else (0, 0, 8)) + tinta(g)
            if T: b, c = max(1.9, T[4]), max(2.1, T[5])
            if falta > 0: v = np.array([g.centroid.x - m.px[i[q]], g.centroid.y - m.pz[i[q]]]); v /= np.hypot(*v); g = translate(g, *(v * falta))
            P = np.array(g.simplify(0.4).exterior.coords)[:-1]; vis = 0
            if not Polygon(P).exterior.is_ccw: P = P[::-1]
            for e, (u, v) in enumerate(zip(P, np.roll(P, -1, 0))):       # parede encostada na do vizinho não aparece
                w = v - u; l = math.hypot(*w)
                if l < 0.3: continue
                fora = Point(*((u + v) / 2 + 0.7 * np.array([w[1], -w[0]]) / l)); viz = [j for j in arv.query(fora) if j != k and G[j].contains(fora)]
                if not viz or max(alto[j] + med[j][0] for j in viz) < z + c - 0.8: vis |= 1 << e
            perto.append([round(z - y0, 1), round(b, 1), round(max(c, b), 1), vis] + [round(float(t), 1) for a in P for t in a])
        else:
            r = np.array(g.minimum_rotated_rectangle.exterior.coords); a, bb = r[1] - r[0], r[2] - r[1]; la, lb = np.hypot(*a), np.hypot(*bb)
            if la < lb: a, la, lb = bb, lb, la
            f = min(1.0, g.area / (la * lb)); cor += tinta(g); longe.append([round(r[:4, 0].mean() * 4), round(r[:4, 1].mean() * 4), round((z - y0) * 10), round(max(2.4, (b + c) / 2) * 10), round(math.atan2(a[1], a[0]) * 1000), round(la * 10 * math.sqrt(f)), round(lb * 10 * math.sqrt(f))])
    print(f'  construções: {len(perto)} com o contorno (telhados: ' + ', '.join(f'{sum(t == str(k) for t in tel[::8])} {n}' for k, n in enumerate(('de quatro águas', 'de duas', 'de uma', 'lajes'))) + f'), {len(longe)} em caixa')
    return perto, {'n': len(longe), 'b': b64(np.clip(longe, -32000, 32000), '<i2'), 'cor': cor}, tel


def inverno(m):
    """A cada 10 m, o que há em cima do asfalto numa manhã de janeiro: quanto ele está molhado, a neve na pista e a neve na beira, de 0 a 1. A altitude e a
    sombra são as medidas; as manchas são sorteadas."""
    k = np.arange(0, m.n, 10); a = m.z[k]; sol = gaussian_filter1d((m.sol[np.minimum(k // 4, len(m.sol) - 1), 10] < 0.3).astype(float), 2.0); rs = np.random.default_rng(67); r = lambda q: (lambda v: v / v.std())(gaussian_filter1d(rs.normal(size=len(k) + 40), q)[20:-20])
    pista = suave(1360, 1580, a + 26 * r(5) + 20 * r(2) + 55 * (0.5 - sol)); pista = np.where(a < 1300, 0, pista); pista[a > 1500] = np.maximum(pista[a > 1500], 0.42 + 0.1 * r(3)[a > 1500])
    agua = np.zeros(m.n)
    for p, q in m.pontes: agua[max(0, p - 25):q + 25] = 1                # nos regatos, água que corre da encosta
    umido = np.clip(0.55 * suave(820, 1250, a) + 0.36 * (1 - sol) * suave(560, 900, a) - 0.18 + 0.17 * r(4) + 0.3 * gaussian_filter1d(agua, 8)[k] + 0.4 * suave(1230, 1400, a), 0, 1); beira = suave(1230, 1480, a + 22 * r(6) + 60 * (0.5 - sol)); ini, fim = m.tunel; t = (k > ini + 4) & (k < fim - 4); umido[t] = np.maximum(umido[t], 0.4)
    q = lambda v: ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[int(round(float(c) * 35))] for c in np.clip(v, 0, 1)); L = slice(m.largada // 10, m.chegada // 10)
    print(f'  inverno: {np.mean(umido[L] > 0.5) * 100:.0f}% molhada, {np.mean(pista[L] > 0.3) * 100:.0f}% com neve na pista, {np.mean(beira[L] > 0.3) * 100:.0f}% com neve na beira'); return {'passo': 10, 'umido': q(umido), 'pista': q(pista), 'beira': q(beira)}


ARCADA = (5208, 5251, 8)                     # o viaduto em arcos antes do túnel, do lado do vale: começo, fim e quantos vãos (dos vídeos; o laser dá o lugar e a altura)


def arcos(m):
    """As aberturas em arco debaixo da estrada: [lado, começo, fim, vazado de um lado ao outro, [meio, meia largura, quanto o alto fica abaixo da pista]...]. O laser
    mede a altura de cada ponte; o feitio do arco, que ele não vê, é o das pontes de pedra da estrada."""
    out = []; a, b, n = ARCADA; v = (b - a) / n; out.append([1, a, b, 0] + [[round(a + v * (k + 0.5), 1), round(v * 0.355, 2), 1.7] for k in range(n)])
    for a, c in m.pontes:
        n = len(out)
        for l in (1, -1):
            k = np.arange(a, c + 1); X, Z = m.ao_lado(np.array([l * d for d in (0.8, 1.4, 2.0)]) + l * m.muro[l]['o'][k].mean(), k); f = m.z[k] - m.ler('MNT', X, Z).min(1); f = gaussian_filter1d(f, 1.5); j = int(f[2:-2].argmax()) + 2; D = float(f[j])
            if D < 2.6: continue
            w = min(0.34 * (c - a) / 2 + 0.5, 0.62 * (D - 1.1), 7.5); j = min(max(j, int(w) + 1), len(k) - 2 - int(w)); out.append([l, a - 2, c + 2, 1, [int(k[j]), round(w, 2), round(1.1 + 0.05 * w, 2)]])
        if len(out) == n + 1: out[-1][3] = 0              # (do outro lado o chão está na altura da pista: o vão não atravessa)
    print(f'  arcos: {len(ARCADA) and ARCADA[2]} vãos no viaduto e {len(out) - 1} faces de ponte'); return out


def marcos(m):
    """Os marcos de quilômetro da M70, no lugar que o mapa dá: [metro do traçado, número]."""
    out = []
    for f in vetor('point_de_repere'):
        p = f['properties']
        if p['route'] != 'M70' or not str(p['numero']).isdigit(): continue
        c = f['geometry']['coordinates']; c = c[0] if isinstance(c[0], list) else c; d, i = m.rua.query(m.jogo(c[0], c[1]))
        if d < 20: out.append([int(i), int(p['numero'])])
    return sorted(out)


def vizinhas(m):
    """O que encosta na estrada: ruas (tipo 0), caminhos de terra (1) e regatos (2), a até 90 m dela: [largura em dm, tipo, x, z, x, z...], em dm."""
    from shapely import force_2d
    from shapely.geometry import shape
    out = []
    for k, f in [('via', f) for f in vetor('troncon_de_route')] + [('agua', f) for f in vetor('troncon_hydrographique')]:
        p = f['properties']; n = p.get('nature') or ''; tipo = 2 if k == 'agua' else 0 if n.startswith('Route à') or n == 'Rond-point' else 1 if n in ('Route empierrée', 'Chemin') else None; g = force_2d(shape(f['geometry']))
        if tipo is None or (tipo == 2 and p.get('persistance') == 'Intermittent'): continue
        larg = 1.6 if tipo == 2 else min(6.0, float(p.get('largeur_de_chaussee') or 3.0))
        for l in getattr(g, 'geoms', [g]):
            c = np.array(l.coords); x, z = m.jogo(c[:, 0], c[:, 1]); d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]; q = np.arange(0, d[-1] + 0.01, 3.0); P = np.stack([np.interp(q, d, x), np.interp(q, d, z)], 1); e, i = m.rua.query(P)
            if tipo != 2 and np.mean(e < 3.5) > 0.6: continue                  # é a própria estrada
            for a, b in trechos((e < 90) & (e > (0 if tipo == 2 else m.larg[i] / 2 - 0.6))):
                if b - a < 4: continue
                v = P[a:b]; v = v[np.r_[0, 1 + np.flatnonzero(np.hypot(*(v[2:] + v[:-2] - 2 * v[1:-1]).T) > 0.03), len(v) - 1]] if len(v) > 3 else v; out.append([round(larg * 10), tipo] + [round(float(t) * 10) for q2 in v for t in q2])
    print(f'  encostam na estrada: {sum(v[1] == 0 for v in out)} ruas, {sum(v[1] == 1 for v in out)} caminhos, {sum(v[1] == 2 for v in out)} regatos'); return out


TEXTOS = {
    'nome': 'Col de Turini', 'nome_invertido': 'Col de Turini (invertido)', 'local': 'Alpes Marítimos, França',
    'descricao': 'A subida mais famosa do rali de Monte Carlo, no traçado de 2023: caminhos estreitos de Camp de Millo a La Bollène-Vésubie, o túnel na rocha e os grampos da M70 até o passo, a 1.607 m. Asfalto seco embaixo, molhado no meio e neve pisada em cima.',
    'descricao_invertida': 'O Col de Turini ao contrário: a largada é na neve do passo e a descida, de 1.607 a 535 m, passa pelos grampos da M70, pelo túnel e por La Bollène-Vésubie até os caminhos estreitos de Camp de Millo.',
    'fonte': 'Relevo, estrada, casas, foto aérea e mapa florestal: IGN, LiDAR HD, RGE ALTI, BD TOPO, BD ORTHO e BD Forêt (Licence Ouverte Etalab 2.0), adaptados: a cor de verão da foto foi levada para o inverno. Trecho: mapa oficial do rali de Monte Carlo de 2023.'}


if __name__ == '__main__':
    baixar(); t0 = time.time(); m = Mapa(); perfil(m); muros(m); secoes(m); folgas(m); extra = {'sombra': sombra(m), 'relevo': relevo(m), 'longe': montanhas(m)}; floresta(m)
    extra['arvores'] = arvores(m); extra['satelite'], extra['foto_perto'] = fotos(m); extra['predios'], extra['caixas'], extra['telhados'] = predios(m); extra['inverno'] = inverno(m); extra['quilometros'] = marcos(m); extra['arcos'] = arcos(m); extra['vias'] = vizinhas(m)
    salvar(m, {**TEXTOS, 'piso': 'asfalto', **extra}); print(f'{time.time() - t0:.0f} s')
