"""
Relevo ao redor da estrada e árvores tirados do laser, no lugar do satélite de 30 m e do mapa
mundial de copa:

  python ferramentas/relevo_laser.py whaanga pikes djupavatn fafe vargasen     (depois do estagio_real.py e do cobertura.py)

O Copernicus de 30 m alisa as falésias e as grotas do litoral, e a altura dele não bate com a
do laser na beira da faixa detalhada. Aqui a grade de 60 m do estágio é refeita com o modelo
de 1 m do LINZ (lido nas visões reduzidas do próprio arquivo, de 8 e 16 m) e os quadros de
960 m por onde a estrada passa ganham também uma grade de 20 m (`relevo.fino`), que o jogo
só desenha de perto. O mar é o que o laser deixou sem altura ou abaixo de 0,3 m.

Troca também `arvores` e `relevo.mata` pelos do laser (ver `copas`) e guarda `mar`: a cor do
mar aberto, tirada da borda da foto do Sentinel-2, para o mar continuar além da foto.

Em Pikes Peak o laser é o do USGS (3DEP, quadrados de 10 km com visões reduzidas de 8 e 16 m):
só o relevo muda. O USGS publica o chão e não a superfície com as copas, e por isso as árvores
continuam as do cobertura.py; onde nenhum levantamento chega fica o Copernicus que já estava.

Em Djúpavatn a malha é a do ArcticDEM (2 m, lido nas visões de 8 e 16 m), o mar é o do Copernicus (altura
zero) e os lagos são os do mapa. Em Fafe e em Vargåsen não há laser: a grade de 20 m sai do chão alisado
do modelado.py, para a encosta perto da estrada não ter as facetas dos 60 m.
"""
import base64, json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
import concurrent.futures as cf
from geo import DEM, HttpFile, Lagos, Laser
from estagio_real import ESTAGIOS, GEO, AQUI, Proj

# levantamentos (o seguinte tapa os buracos do anterior), sistema de coordenadas e até que
# distância da estrada (m) um quadro ganha a grade fina
AREAS = {
    'whaanga': dict(levs=['waikato/waikato_2021'], epsg=2193, perto=900),
    'pikes': dict(pais='us', levs=['CO_ArapahoRooseveltPikeNF_D23', 'CO_EasternColorado_2018_A18', 'CO_CONMGaps_D24'], fuso=13, epsg=26913, perto=900),
}
AREAS['djupavatn'] = dict(pais='artico', levs=['v4.1'], geoide=66.3, epsg=3413, perto=900)
AREAS['fafe'] = dict(pais='modelo', epsg=32629, perto=700)
AREAS['vargasen'] = dict(pais='modelo', epsg=32633, perto=700)
FINO, QUADRO, Q = 20.0, 16, 0.5      # passo da grade fina (m), células de 60 m por quadro, degrau de altura (m)


def _pagina(lev, cx, cy, k, tipo='dem'):
    """Visão reduzida k (2**k m por ponto) de um quadrado de 4,8 x 7,2 km do LINZ; vazio onde não há arquivo.
    tipo 'dem' é o chão, 'dsm' a superfície com as copas e os telhados."""
    import requests, tifffile
    L = Laser.__new__(Laser); L.pais = 'nz'; url = L._url(lev, cx, cy).replace('/dem_1m/', f'/{tipo}_1m/')
    pasta = os.path.join(GEO, 'laser_ov'); os.makedirs(pasta, exist_ok=True)
    arq = os.path.join(pasta, f"{url.split('/')[-1]}_{lev.replace('/', '_')}_{k}{'' if tipo == 'dem' else '_' + tipo}.npy")
    if os.path.exists(arq): return np.load(arq)
    s = requests.Session(); r = s.head(url, timeout=60)
    if r.status_code in (403, 404): a = np.zeros((0, 0), np.float32)
    else:
        t = tifffile.TiffFile(HttpFile(url, s, int(r.headers['Content-Length']), bloco=1 << 20))
        a = t.pages[k].asarray().astype(np.float32); a[a < -500] = np.nan
    np.save(arq, a); return a


def _pagina_us(lev, fuso, cx, cy, k):
    """Visão reduzida k de um quadrado de 10 km do USGS (10012 pontos de lado, com 6 m de sobra em cada beira)."""
    import requests, tifffile
    from geo import USGS
    url = f'{USGS}{lev}/TIFF/USGS_1M_{fuso}_x{cx}y{cy}_{lev}.tif'
    pasta = os.path.join(GEO, 'laser_ov'); os.makedirs(pasta, exist_ok=True); arq = os.path.join(pasta, f"{url.split('/')[-1]}_{k}.npy")
    if os.path.exists(arq): return np.load(arq)
    s = requests.Session(); r = s.head(url, timeout=60)
    if r.status_code in (403, 404): a = np.zeros((0, 0), np.float32)
    else:
        t = tifffile.TiffFile(HttpFile(url, s, int(r.headers['Content-Length']), bloco=1 << 20))
        a = t.pages[k].asarray().astype(np.float32); a[a < -500] = np.nan
    np.save(arq, a); return a


def mosaico_us(x0, y0, x1, y1, k, levs, fuso):
    """O mesmo que `mosaico`, com os quadrados do USGS (UTM): cada um é reamostrado para a grade comum
    de 2**k m. O levantamento seguinte só é lido onde o anterior deixou buraco."""
    p = 2 ** k; xe, yn = np.floor(x0 / p) * p, np.ceil(y1 / p) * p; nc, nl = int((x1 - xe) // p) + 1, int((yn - y0) // p) + 1
    M = np.full((nl, nc), np.nan, np.float32); E = xe + (np.arange(nc) + 0.5) * p; N = yn - (np.arange(nl) + 0.5) * p
    def quadrado(q):
        cx, cy = q; c = np.nonzero((E >= cx * 10000) & (E < cx * 10000 + 10000))[0]; l = np.nonzero((N <= cy * 10000) & (N > cy * 10000 - 10000))[0]
        if not len(c) or not len(l): return
        alvo = np.full((len(l), len(c)), np.nan, np.float32)
        for lev in levs:
            m = np.isnan(alvo)
            if not m.any(): break
            a = _pagina_us(lev, fuso, cx, cy, k)
            if a.size == 0: continue
            f = a.shape[0] / 10012                               # pontos da visão por metro
            li, co = np.meshgrid((cy * 10000 + 6 - N[l]) * f - 0.5, (E[c] - cx * 10000 + 6) * f - 0.5, indexing='ij')
            bom = np.isfinite(a); v = map_coordinates(np.where(bom, a, 0), [li, co], order=1, mode='nearest')
            v[map_coordinates(bom.astype(np.float32), [li, co], order=1, mode='nearest') < 0.999] = np.nan     # nem meio ponto sem dado
            alvo[m] = v[m]
        M[np.ix_(l, c)] = alvo
    T = [(cx, cy) for cx in range(int(x0 // 10000), int(x1 // 10000) + 1) for cy in range(int(np.ceil(y0 / 10000)), int(np.ceil(y1 / 10000)) + 1)]
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(quadrado, T))
    return M, xe, yn, p


def mosaico_artico(x0, y0, x1, y1, k, levs, geoide):
    """O mesmo com as folhas de 50 km do ArcticDEM (projeção polar): lê só os blocos da visão de 2**k m que a caixa pede."""
    import requests, tifffile
    from geo import _janela
    p = 2 ** k; xe, yn = np.floor(x0 / p) * p, np.ceil(y1 / p) * p; nc, nl = int((x1 - xe) // p) + 1, int((yn - y0) // p) + 1
    arq = os.path.join(GEO, 'laser_ov', f'artico_{int(xe)}_{int(yn)}_{nc}_{nl}_{k}.npy'); os.makedirs(os.path.dirname(arq), exist_ok=True)
    if os.path.exists(arq): return np.load(arq) - geoide, xe, yn, p
    M = np.full((nl, nc), np.nan, np.float32); L = Laser.__new__(Laser); L.pais = 'artico'; s = requests.Session()
    for cx in range(int((x0 + 4e6) // 50000), int((x1 + 4e6) // 50000) + 1):
        for cy in range(int((y0 + 4e6) // 50000), int((y1 + 4e6) // 50000) + 1):
            url = L._url(levs[0], cx, cy); r = s.head(url, timeout=60)
            if r.status_code in (403, 404): continue
            f = HttpFile(url, s, int(r.headers['Content-Length']), bloco=1 << 18); t = tifffile.TiffFile(f); pg = t.pages[k - 1]; ox, oy = t.pages[0].tags[33922].value[3:5]
            c0, l0 = int(round((xe - ox) / p)), int(round((oy - yn) / p)); i0, j0 = max(0, -l0), max(0, -c0); i1, j1 = min(nl, pg.shape[0] - l0), min(nc, pg.shape[1] - c0)
            if i1 <= i0 or j1 <= j0: continue
            a = _janela(pg, f, l0 + i0, l0 + i1, c0 + j0, c0 + j1).astype(np.float32); a[a < -500] = np.nan; v = M[i0:i1, j0:j1]; m = np.isnan(v); v[m] = a[m]
    np.save(arq, M); return M - geoide, xe, yn, p


def mosaico(x0, y0, x1, y1, k, levs, tipo='dem'):
    """Alturas na grade de 2**k m que cobre a caixa (NZTM): (H, leste do canto, norte do canto, passo); linha 0 ao norte."""
    p = 2 ** k; cxa, cxb = int((x0 - 988000) // 4800), int((x1 - 988000) // 4800)
    cya, cyb = int((6342000 - y1) // 7200), int((6342000 - y0) // 7200)
    M = np.full(((cyb - cya + 1) * 7200 // p, (cxb - cxa + 1) * 4800 // p), np.nan, np.float32)
    T = [(cx, cy) for cx in range(cxa, cxb + 1) for cy in range(cya, cyb + 1)]
    for lev in levs:
        with cf.ThreadPoolExecutor(4) as ex: R = list(ex.map(lambda q: _pagina(lev, q[0], q[1], k, tipo), T))
        for (cx, cy), a in zip(T, R):
            if a.size == 0: continue
            v = M[(cy - cya) * 7200 // p:, (cx - cxa) * 4800 // p:][:a.shape[0], :a.shape[1]]; m = np.isnan(v); v[m] = a[m]
    return M, 988000 + cxa * 4800, 6342000 - cya * 7200, p


def amostrar(M, xe, yn, p, E, N, sigma):
    """Altura alisada (sigma em pontos da grade) nos pontos (E, N) e a fração de terra em volta de cada um."""
    ok = ~np.isnan(M); peso = gaussian_filter(ok.astype(np.float32), sigma)
    H = gaussian_filter(np.where(ok, M, 0), sigma) / np.maximum(peso, 1e-6)
    c = [(yn - N) / p - 0.5, (E - xe) / p - 0.5]
    return map_coordinates(H, c, order=1, mode='nearest'), map_coordinates(peso, c, order=1, mode='nearest')


def copas(D, A, nztm, E, N):
    """As árvores a até 125 m da estrada e a máscara de mata, da altura de copa medida pelo laser
    (superfície menos chão, na visão de 2 m): onde a copa fecha fica uma árvore a cada poucos
    metros, no ponto mais alto de cada pedaço, com a altura que tem; no pasto, cada árvore
    solta no lugar. Bem mais fiel que o mapa mundial de copa, que na mata nativa quase não
    separa uma copa da outra."""
    from scipy.ndimage import distance_transform_edt, uniform_filter
    from scipy.spatial import cKDTree
    from cobertura import empacotar, LADO
    px, pz, larg = (np.array(D[k]) for k in ('px', 'pz', 'larg')); R = D['relevo']
    e, n = nztm(px, pz); caixa = (e.min() - LADO - 80, n.min() - LADO - 80, e.max() + LADO + 80, n.max() + LADO + 80)
    chao, xe, yn, p = mosaico(*caixa, 1, A['levs']); topo = mosaico(*caixa, 1, A['levs'], 'dsm')[0]
    H = np.nan_to_num(topo - chao, nan=0.0).clip(0, 60); G = gaussian_filter(H, 0.7)
    # distância de cada ponto ao eixo da estrada (m) e a estação mais próxima
    li, co = np.round((yn - n) / p - 0.5).astype(int), np.round((e - xe) / p - 0.5).astype(int)
    fora = np.ones(H.shape, bool); fora[li, co] = False; qual = np.zeros(H.shape, np.int32); qual[li, co] = np.arange(len(px))
    dist, (il, ic) = distance_transform_edt(fora, return_indices=True); dist *= p; perto = qual[il, ic]
    # do ponto da grade para o jogo: ajuste de segundo grau, que nesta área erra centímetros
    k = np.linspace(0, len(px) - 1, 400).astype(int); base = lambda a, b: np.stack([a, b, a * b, a * a, b * b, np.ones_like(a)], 1)
    M, *_ = np.linalg.lstsq(base(e[k] - xe, yn - n[k]), np.stack([px[k], pz[k]], 1), rcond=None)
    X, Z, V, I = [], [], [], []
    for d0, d1, esp in ((0, 14, 5.0), (14, 40, 7.0), (40, 80, 9.0), (80, LADO, 11.5)):   # mais ralas longe da pista: de lá as copas se tapam
        l, c = np.nonzero((dist >= d0) & (dist < d1) & (G > 1.6)); g = G[l, c]; cel = max(1, int(round(esp / p)))
        # o ponto mais alto de cada quadrado de 'esp' m
        q = (l // cel).astype(np.int64) * 100000 + c // cel; o = np.lexsort((-g, q)); o = o[np.r_[True, np.diff(q[o]) != 0]]
        l, c, g = l[o], c[o], g[o]; xz = base((c + 0.5) * p, (l + 0.5) * p) @ M
        # dois vizinhos de quadrado colados: fica o mais alto
        o = np.argsort(-g); t = cKDTree(xz[o]); fica = np.ones(len(o), bool)
        for a, b in sorted(t.query_pairs(0.55 * esp)): fica[b] &= not fica[a]
        o = o[fica]; i = perto[l[o], c[o]]; d = np.hypot(xz[o, 0] - px[i], xz[o, 1] - pz[i])
        ok = (d > larg[i] / 2 + 1.4 + np.minimum(g[o], 8) * 0.12) & (i > 1) & (i < len(px) - 2); o = o[ok]
        X.append(xz[o, 0]); Z.append(xz[o, 1]); V.append(np.maximum(g[o], H[l[o], c[o]]) * 1.05); I.append(perto[l[o], c[o]])
    X, Z, V, I = map(np.concatenate, (X, Z, V, I)); D['arvores'] = empacotar(X, Z, V, 0.2, np.argsort(I, kind='stable'))
    # mata: copa de mais de 2,5 m em pelo menos um terço da célula
    cob = uniform_filter((H > 2.5).astype(np.float32), int(R['passo'] / p))
    mata = map_coordinates(cob, [(yn - N) / p - 0.5, (E - xe) / p - 0.5], order=1, cval=0) > 0.33
    R['mata'] = base64.b64encode(np.packbits(mata.ravel(), bitorder='little').tobytes()).decode('ascii')
    return len(X), float(np.median(V[V > 2.4])), float(mata.mean())


def fazer(ident):
    from pyproj import Transformer
    cfg, A = ESTAGIOS[ident], AREAS[ident]; proj = Proj(*cfg['centro'])
    caminho = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.json')
    D = json.load(open(caminho, encoding='utf-8')); R = D['relevo']; y0 = -D['nivel_mar']
    e0, n0 = proj.xy(*D['origem_latlon']); T = Transformer.from_crs(4326, A['epsg'], always_xy=True)
    def nztm(x, z):
        la, lo = proj.ll(np.asarray(x) + float(e0), float(n0) - np.asarray(z)); return T.transform(lo, la)
    nx, nz, P = R['nx'], R['nz'], R['passo']
    x = R['x0'] + P * np.arange(nx); z = R['z0'] + P * np.arange(nz); GX, GZ = np.meshgrid(x, z); E, N = nztm(GX, GZ)
    caixa = (E.min() - 200, N.min() - 200, E.max() + 200, N.max() + 200)
    pais = A.get('pais', 'nz'); us, artico, modelo = pais == 'us', pais == 'artico', pais == 'modelo'
    mos = (lambda k: mosaico_us(*caixa, k, A['levs'], A['fuso'])) if us else (lambda k: mosaico_artico(*caixa, k, A['levs'], A['geoide'])) if artico else \
        (lambda k: None) if modelo else (lambda k: mosaico(*caixa, k, A['levs']))
    ll = lambda x, z: proj.ll(np.asarray(x) + float(e0), float(n0) - np.asarray(z)); px, pz = np.array(D['px']), np.array(D['pz'])
    if modelo:
        from modelado import Modelado
        chao = Modelado(cfg['area'], cfg, proj, DEM(cfg['tiles'], GEO), GEO, px + float(e0), float(n0) - pz)
    if artico: mapa = DEM(sorted({(int(np.floor(a)), int(np.floor(b))) for a, b in zip(*(v.ravel()[::97] for v in ll(GX, GZ)))} | set(cfg['tiles'])), GEO)
    lagos = Lagos(cfg['area'], cfg['caixa'], GEO, proj, chao if modelo else Laser(*cfg['laser'][:2], GEO, *cfg['laser'][2:]), gelo=cfg['lagos'] == 'gelo') if cfg.get('lagos') else None

    # ---- grade de 60 m ----
    antes = np.frombuffer(base64.b64decode(R['dm']), '<i2').reshape(nz, nx) / 10 + y0
    if modelo:
        H = chao.longe(*ll(GX, GZ), antes); agua = np.zeros(H.shape, bool); sem = agua
        if lagos: H = lagos.ajustar(*ll(GX, GZ), H)
    else: H, w = amostrar(*mos(4), E, N, 1.2)
    if modelo: pass
    elif artico:                              # o mar do ArcticDEM é um plano com ruído: vale o zero do Copernicus
        agua = np.nan_to_num(mapa.alt(*ll(GX, GZ)), nan=0.0) < 0.3; sem = (w < 0.5) & ~agua
        H = np.where(agua, -3.0, np.where(sem, antes, np.maximum(H, 0.7)))
        if lagos: H = lagos.ajustar(*ll(GX, GZ), H)
    elif us:                                  # sem mar: onde o laser não chega fica o que havia, com a emenda suave
        agua = np.zeros(H.shape, bool); sem = w < 0.5
        H = np.where(w > 0.98, H, np.where(w < 0.02, antes, w * H + (1 - w) * antes))
    else:
        agua = (w < 0.5) | (H < 0.3)
        sem = (w < 0.02) & (antes > 1.0)      # terra que o laser não cobriu: fica o que havia
        H = np.where(sem, antes, np.where(agua, -3.0, np.maximum(H, 0.7)))
    R['dm'] = base64.b64encode(np.clip(np.round((H - y0) * 10), -32000, 32000).astype('<i2').tobytes()).decode('ascii')
    dif = (H - antes)[~agua & ~sem] if us else (H - antes)[~agua & (antes > 1.0)]

    # ---- grade de 20 m nos quadros perto da estrada ----
    from scipy.spatial import cKDTree
    estrada = cKDTree(np.stack([px[::5], pz[::5]], 1))
    Hf, wf = None, None; blocos, dados = [], []
    M3 = mos(3); r = int(P / FINO); lado = QUADRO * r
    for bz in range(0, (nz - 1) // QUADRO):
        for bx in range(0, (nx - 1) // QUADRO):
            xa, za = x[bx * QUADRO], z[bz * QUADRO]; L = QUADRO * P
            q = np.stack(np.meshgrid(np.linspace(xa, xa + L, 9), np.linspace(za, za + L, 9)), -1).reshape(-1, 2)
            if estrada.query(q)[0].min() > A['perto']: continue
            fx, fz = np.meshgrid(xa + FINO * np.arange(lado + 1), za + FINO * np.arange(lado + 1)); e, n = nztm(fx, fz)
            if modelo: h = chao.chao(fx + float(e0), float(n0) - fz)
            else: h, wq = amostrar(*M3, e, n, 0.9)
            if modelo:
                if lagos: h = lagos.ajustar(*ll(fx, fz), h)
            elif artico:
                h = np.where(np.nan_to_num(mapa.alt(*ll(fx, fz)), nan=0.0) < 0.3, -3.0, np.maximum(h, 0.7))
                if (h < 0).all(): continue
                if lagos: h = lagos.ajustar(*ll(fx, fz), h)
            elif us:
                if wq.min() < 0.9: continue    # quadro que o laser não cobre inteiro: fica a grade de 60 m
            else:
                h = np.where((wq < 0.5) | (h < 0.3), -3.0, np.maximum(h, 0.7))
                if (h < 0).all(): continue
            v = np.round((h - y0) / Q).astype(int); d = np.diff(v, axis=1)
            if np.abs(d).max() > 127:   # degrau maior que 63 m em 20 m: não acontece, mas não pode estourar
                d = np.clip(d, -127, 127); v = np.concatenate([v[:, :1], v[:, :1] + np.cumsum(d, 1)], 1)
            blocos.append([bx, bz]); dados.append(b''.join(v[l, :1].astype('<i2').tobytes() + d[l].astype('i1').tobytes() for l in range(lado + 1)))
    R['fino'] = {'passo': FINO, 'quadro': QUADRO, 'q': Q, 'blocos': blocos, 'd': base64.b64encode(b''.join(dados)).decode('ascii')}

    # ---- cor do mar aberto ----
    jpg = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.jpg'); D.pop('mar', None)
    if os.path.exists(jpg) and D.get('satelite'):
        from PIL import Image
        S = D['satelite']; im = np.asarray(Image.open(jpg).convert('RGB'), np.float32) / 255
        li, co = np.clip(((GZ - S['z0']) / S['h'] * im.shape[0]).astype(int), 0, im.shape[0] - 1), np.clip(((GX - S['x0']) / S['w'] * im.shape[1]).astype(int), 0, im.shape[1] - 1)
        from scipy.ndimage import distance_transform_edt
        longe = agua & (distance_transform_edt(agua) * P > 2500)      # a mais de 2,5 km da costa
        if longe.sum() > 50: D['mar'] = {'fundo': [round(float(c), 3) for c in np.median(im[li[longe], co[longe]], 0)]}
    if modelo: na, alt, fm, fonte = 0, 0.0, 0.0, ''
    elif artico: na, alt, fm, fonte = 0, 0.0, 0.0, ' Relevo ao redor: ArcticDEM.'
    elif us:
        na, alt, fm = 0, 0.0, 0.0; fonte = ' Relevo ao redor: laser do USGS 3DEP.'
        if not sem.any():                     # nenhum ponto do Copernicus ficou na grade
            import re
            D['fonte'] = re.sub(r' Relevo: Copernicus DEM GLO-30[^(]*\(UE e ESA\)\.', '', D['fonte'])
    else:
        na, alt, fm = copas(D, A, nztm, E, N)
        fonte = ' Relevo ao redor e árvores: laser do LINZ (CC BY 4.0).'
        D['fonte'] = D['fonte'].replace(' Relevo ao redor: laser do LINZ (CC BY 4.0).', '').replace(' Árvores: mapa de altura de copa v2, Meta e World Resources Institute (CC BY 4.0).', '')
    if fonte not in D['fonte']: D['fonte'] += fonte
    cor = ' Cor do chão: contém dados Copernicus Sentinel-2.'
    while D['fonte'].count(cor) > 1: D['fonte'] = ''.join(D['fonte'].rsplit(cor, 1))    # fica a primeira: rodar de novo não muda o arquivo
    with open(caminho, 'w', encoding='utf-8') as g: json.dump(D, g, ensure_ascii=False, separators=(',', ':'))
    print(f"{ident}: grade de {P:.0f} m com {100 * agua.mean():.0f}% de mar, {sem.sum()} pontos sem laser, diferença para a grade que havia: média {dif.mean():+.1f} m "
          f"(desvio {dif.std():.1f} m); {len(blocos)} quadros de {FINO:.0f} m ({sum(map(len, dados)) // 1024} KB); mar {D.get('mar')}; {na} árvores (as de mais de 2,4 m: mediana {alt:.1f} m), mata em {100 * fm:.0f}% da grade; json {os.path.getsize(caminho) // 1024} KB")


if __name__ == '__main__':
    for ident in sys.argv[1:] or AREAS: fazer(ident)
