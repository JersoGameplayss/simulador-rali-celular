"""
O que cobre o chão das estradas de verdade, posto no lugar em que está:

  python ferramentas/cobertura.py condor ouninpohja ...

Acrescenta a dados/estagios/<id>.json (que já tem de existir):
- `arvores`: cada árvore a até 125 m da estrada, com a altura, tirada do mapa de altura de
  copa de 1,2 m (CHM v2, Meta e World Resources Institute, CC BY 4.0): os topos de copa;
- `rochas`: pedras e lajes nos lugares em que o satélite mostra rocha à vista, só nos
  estágios que têm `rocha` na tabela abaixo (as de El Cóndor são do penas.py). A mancha é real (10 m); cada pedra é sorteada nela.
  Com `blocos` (Pikes Peak) as pedras saem do relevo a laser de 1 m: ver `pedras_do_laser`;
- `relevo.mata`: onde a copa fecha;
- `sombra` (só com sol baixo, Vargåsen): até que altura vai a sombra das árvores ao longo da estrada;
- `satelite`: a foto do Sentinel-2 (10 m, dados Copernicus Sentinel) que dá a cor do chão,
  gravada em dados/estagios/<id>.jpg, já nos eixos do jogo.
"""
import base64, json, math, os, sys
import numpy as np
from scipy import ndimage as rotulos
from scipy.ndimage import gaussian_filter, label, map_coordinates, maximum_filter, uniform_filter
from scipy.spatial import cKDTree
from PIL import Image
from geo import baixar_copa, baixar_satelite
from estagio_real import ESTAGIOS, GEO, AQUI, Proj

CENA = 'sentinel-s2-l2a-cogs/'
# cena sem nuvem na época do rali (ou no verão) e fuso UTM; rocha: fartura de pedra; cinza: brilho mínimo da rocha;
# pasto e mata: quanto a cor do capim e a da mata mudam do que o satélite vê de cima para o que se vê da estrada
# (ndvi: de quanto a quanto de verde a planta conta; claro: refletância do verde que separa a mata, escura, do capim);
# copa: por quanto multiplicar a altura do mapa de copa, medido contra o laser; blocos: pedras do relevo a laser;
# neve: separa a neve da foto num mapa da fração coberta; espaco: distância entre as árvores em cada faixa (de, até, m);
# sombra: azimute e altura do sol, em graus, para a sombra da mata na pista; tom: ver o fim de `fazer`
LADO = 125.0        # m para cada lado da estrada
SATELITE = {
    'condor': dict(cena='20/J/LL/2024/4/S2A_20JLL_20240416_0_L2A/', epsg=32720),
    'ouninpohja': dict(cena='35/V/LJ/2024/6/S2B_35VLJ_20240625_0_L2A/', epsg=32635),
    'loutraki': dict(cena='34/S/FH/2024/7/S2B_34SFH_20240716_0_L2A/', epsg=32634, rocha=0.22),
    'elatia': dict(cena='34/S/FH/2024/7/S2B_34SFH_20240716_0_L2A/', epsg=32634, rocha=0.22),
    'cwmbiga': dict(cena='30/U/VD/2023/6/S2B_30UVD_20230601_0_L2A/', epsg=32630),
    'bidno': dict(cena='30/U/VD/2023/6/S2B_30UVD_20230601_0_L2A/', epsg=32630),
    'whaanga': dict(cena='60/H/UD/2024/3/S2A_60HUD_20240318_0_L2A/', epsg=32760, pasto=[0.8, 1.1, 0.7], mata=[0.88, 0.92, 0.95]),
    'motu': dict(cena='60/H/WC/2024/2/S2A_60HWC_20240204_0_L2A/', epsg=32760),
    # Cena de 21 de junho de 2025, véspera da corrida daquele ano: a neve que sobra no alto é a da foto.
    # copa: nos ladrilhos de mata que o laser do USGS (El Paso, 2018) cobre no lado leste da montanha, de 3190 a
    # 3480 m, os topos de copa medem de 1,7 a 2,6 vezes o que o mapa de copa diz (mediana de 8 a 18 m contra 5 a 8 m).
    'pikes': dict(cena='13/S/DD/2025/6/S2B_13SDD_20250621_0_L2A/', epsg=32613, rocha=0.55, blocos=0.12, copa=2.2, neve=True,
                  pasto=[0.8, 1.0, 0.62], mata=[0.36, 0.52, 0.43], ndvi=(0.25, 0.55), ndvi_mata=(0.45, 0.62), claro=(0.075, 0.1)),
    # 14 de julho de 2025, sem nuvem: o verão, quando o musgo e o capim estão no mais verde. Não há árvore para procurar.
    # chao: o que cobre o chão perto da estrada, em duas medidas de 0 a 1 (ver `chao_perto`)
    'djupavatn': dict(cena='27/V/VL/2025/7/S2A_27VVL_20250714_1_L2A/', epsg=32627, arvores=False, chao=('musgo', 'capim'),
                      pasto=[1.16, 0.98, 0.74], ndvi=(0.48, 0.7), claro=(0.03, 0.05)),         # no fim do verão, na época do rali, o capim já está dourando
    # 19 de maio de 2023, na semana depois do rali daquele ano
    'fafe': dict(cena='29/T/NF/2023/5/S2B_29TNF_20230519_0_L2A/', epsg=32629, rocha=0.34, longe_de_casa=22, chao=('mato', 'pasto'),
                 pasto=[0.8, 1.05, 0.56], mata=[0.72, 0.9, 0.62], ndvi=(0.3, 0.6), claro=(0.04, 0.06)),
    # 7 de março de 2024, sem nuvem e com neve em tudo. A mata é fechada: longe da pista só se veem as árvores mais altas.
    # sombra: o sol de meio-dia em meados de fevereiro, a época do rali: a 17 graus de altura, a mata sombreia quase toda a pista
    'vargasen': dict(cena='33/V/VG/2024/3/S2A_33VVG_20240307_0_L2A/', epsg=32633, chao=('conifera', 'aberto'), tom=(2.4, 1.9), qualidade=66,
                     espaco=((0, 20, 2.6), (20, 45, 3.8), (45, 80, 5.5), (80, LADO, 8.0)), sombra=(190, 17.5)),
}


def empacotar(x, z, v, passo_v, ordem):
    """x e z em quartos de metro a partir de um canto, v em um byte: 5 bytes por ponto, na ordem da estrada."""
    x0, z0 = math.floor(x.min()), math.floor(z.min()); a = np.empty((len(x), 5), np.uint8)
    for c, q in ((0, x - x0), (2, z - z0)):
        u = np.round(q * 4).astype(np.uint16); a[:, c] = u & 255; a[:, c + 1] = u >> 8
    a[:, 4] = np.clip(np.round(v / passo_v), 1, 255)
    return {'x0': x0, 'z0': z0, 'n': len(x), 'v': passo_v, 'd': base64.b64encode(a[ordem].tobytes()).decode('ascii')}


def pedras_do_laser(D, cfg, proj, rs, fartura, chao_nu):
    """Pedras tiradas do relevo a laser de 1 m, a até 125 m da estrada: (x, z, tamanho, quantas são blocos medidos).
    O que sobra do chão quando se tira dele o relevo liso (abertura morfológica de 7 m) é pedra. Cada mancha
    com mais de 0,8 m de altura e 4 m² vira um bloco, no lugar e com o tamanho que tem. As menores, que o
    laser de 1 m não separa uma da outra, são sorteadas com a fartura que a aspereza do chão mostra em cada
    ponto: a cascalheira é real, cada pedra dela não. Onde o satélite mostra chão nu (`chao_nu`, de 0 a 1)
    vai mais uma ou outra solta. A beira da estrada fica de fora: ali a aspereza é a do próprio corte."""
    from scipy import ndimage as nd
    from geo import Laser
    px, pz, larg = (np.array(D[k]) for k in ('px', 'pz', 'larg')); e0, n0 = map(float, proj.xy(*D['origem_latlon']))
    L = Laser(*cfg['laser'][:2], GEO, fuso=cfg['laser'][2] if len(cfg['laser']) > 2 else None)
    x0, z0 = np.floor(px.min() - LADO - 22), np.floor(pz.min() - LADO - 22); nx, nz = int(px.max() + LADO + 22 - x0), int(pz.max() + LADO + 22 - z0)
    livre = np.ones((nz, nx), bool); s = np.linspace(0, len(px) - 1, len(px) * 3); k = np.arange(len(px))
    livre[(np.interp(s, k, pz) - z0).astype(int), (np.interp(s, k, px) - x0).astype(int)] = False
    dist = nd.distance_transform_edt(livre).astype(np.float32); zz, xx = np.nonzero(dist < LADO + 10)
    la, lo = proj.ll(e0 + x0 + xx + 0.5, n0 - (z0 + zz + 0.5)); e, n = L.T.transform(lo, la)
    H = np.full((nz, nx), np.nan, np.float32); H[zz, xx] = L._perto(np.asarray(e), np.asarray(n))
    ok = ~np.isnan(H); jl, jc = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    Hs = nd.gaussian_filter(H[jl, jc], 0.6); T = Hs - nd.grey_opening(Hs, size=(7, 7)); T[~ok] = 0
    longe = larg.max() / 2 + 5; T[dist < longe] = 0                        # cordão e valeta da própria estrada
    asp = nd.uniform_filter(np.clip(T, 0, 1.0), 9)                         # aspereza: média do que sobra, em 9 m
    rot, nb = nd.label(T > 0.8); idx = np.arange(1, nb + 1); area = nd.sum(np.ones_like(T), rot, idx)
    cm = np.array(nd.center_of_mass(T, rot, idx)).reshape(-1, 2); g = area >= 4
    bx, bz, bt = cm[g, 1] + x0 + 0.5, cm[g, 0] + z0 + 0.5, np.clip(np.sqrt(area[g] / math.pi) * 1.15, 1.2, 6.3)
    lam = fartura * np.clip((asp - 0.025) / 0.1, 0, 1) * np.where(dist < 45, 1.0, 0.45); lam[(dist > LADO) | ~ok] = 0
    l, c = np.nonzero(lam > 0); k = np.repeat(np.arange(len(l)), rs.poisson(lam[l, c]))
    qx = c[k] + x0 + rs.uniform(0, 1, len(k)); qz = l[k] + z0 + rs.uniform(0, 1, len(k))
    t = np.clip(0.55 * np.exp(rs.normal(0, 0.6, len(k))) * (0.75 + 2.5 * asp[l[k], c[k]]), 0.25, 2.4)
    # soltas no chão nu, de 10 em 10 m
    l, c = np.nonzero((dist[5::10, 5::10] < LADO) & ok[5::10, 5::10]); sx, sz = c * 10 + 5.5 + x0, l * 10 + 5.5 + z0
    k = np.repeat(np.arange(len(l)), rs.poisson(0.9 * chao_nu(sx, sz)))
    ex = sx[k] + rs.uniform(-5, 5, len(k)); ez = sz[k] + rs.uniform(-5, 5, len(k)); et = np.clip(0.38 * np.exp(rs.normal(0, 0.65, len(k))), 0.25, 1.8)
    return np.r_[bx, qx, ex], np.r_[bz, qz, ez], np.r_[bt, t, et], len(bx)


def coberturas(P):
    """Quanto de cada chão há em cada pixel, de 0 a 1, pela cor no visível e no infravermelho (medida em lugares que as
    fotos aéreas identificam). musgo: o tapete claro em cima da lava, verde no visível mas seco no infravermelho médio;
    capim: planta viva e úmida; mato: urze, tojo e feto, mais escuros que o capim. O resto é terra, escória ou pedra.
    Numa foto de inverno, conifera é a árvore que não perde a folha e aberto, a neve sem árvore em cima."""
    d = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    ndvi = (P['nir'] - P['red']) / (P['nir'] + P['red'] + 1e-3); seco = P['swir16'] / (P['nir'] + 1e-3); verde = P['green'] / (P['red'] + 1e-3)
    capim = d(0.45, 0.65, ndvi) * (1 - d(0.82, 1.0, seco)); musgo = d(0.18, 0.33, ndvi) * d(0.86, 0.96, verde) * (1 - capim)
    vivo = d(0.4, 0.62, ndvi); claro = d(0.05, 0.075, P['green'])
    return {'musgo': musgo, 'capim': capim, 'mato': vivo * (1 - claro), 'pasto': vivo * claro,
            'conifera': d(0.2, 0.5, ndvi), 'aberto': d(0.18, 0.45, P['green'])}


def sombra_da_mata(D, azimute, altura, copa, relevo, arvores):
    """Até que altura do chão vai a sombra das árvores (0: ali bate sol). Em D['sombra'], a cada 4 m de estrada e em `dist`
    distâncias do eixo, à esquerda (negativas) e à direita, um algarismo de base 36 por metro; em D['arvores']['s'], um byte
    por árvore (6 por metro), sem contar a sombra dela mesma. Anda de 1,5 em 1,5 m no rumo do sol e guarda a copa que mais
    tapa (a ponta de uma conífera é fina: os 15% de cima não contam). copa e relevo: altura das árvores e do chão em
    (x, z), nos eixos do jogo; arvores: x e z delas, na ordem em que foram gravadas."""
    a, sobe = math.radians(azimute), math.tan(math.radians(altura)); dist = [-110, -60, -34, -20, -12, -7, -3.5, 0, 3.5, 7, 12, 20, 34, 60, 110]
    def tapa(x, z, comeco):
        chao = relevo(x, z); h = np.zeros(x.shape)
        for t in np.arange(comeco, 45 / sobe, 1.5):
            u, v = x + math.sin(a) * t, z - math.cos(a) * t; h = np.maximum(h, relevo(u, v) + 0.85 * copa(u, v) - chao - t * sobe)
        return h
    px, pz = np.array(D['px']), np.array(D['pz']); tx, tz = np.gradient(px), np.gradient(pz); l = np.hypot(tx, tz); k = np.arange(0, len(px), 4); o = np.array(dist, float)[None, :]
    h = np.clip(gaussian_filter(tapa(px[k, None] - (tz / l)[k, None] * o, pz[k, None] + (tx / l)[k, None] * o, 1.5), (0.7, 0)), 0, 35)
    print(f'  sombra da mata: sol em {np.mean(h[:, 7] < 0.6) * 100:.0f}% da pista, altura mediana {np.median(h[:, 7]):.0f} m')
    D['sombra'] = {'passo': 4, 'dist': dist, 'n': len(k), 'azimute': azimute, 'altura': altura,
                   'd': ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[int(t)] for t in np.round(h).ravel())}
    D['arvores']['s'] = base64.b64encode(np.clip(np.round(tapa(*arvores, 3.0) * 6), 0, 255).astype(np.uint8).tobytes()).decode('ascii')


def chao_perto(D, nomes, P, xi, zi):
    """As duas medidas de `nomes` ao longo da estrada: a cada 8 m, dos dois lados, em quatro distâncias da beira da
    pista, um algarismo de 0 a 9 cada (o jogo interpola). Perto da pista a foto de 10 m mistura a estrada com o
    chão: a primeira distância já fica fora dela."""
    C = coberturas(P); dist = [9, 22, 50, 95]; px, pz, larg = (np.array(D[k]) for k in ('px', 'pz', 'larg')); k = np.arange(0, len(px), 8)
    tx, tz = np.gradient(px), np.gradient(pz); l = np.hypot(tx, tz); tx, tz = tx / l, tz / l; out = {'passo': 8, 'dist': dist, 'n': len(k)}
    for lado, nome in ((1, 'dir'), (-1, 'esq')):
        for q, c in zip('ab', nomes):
            v = []
            for d in dist:
                o = lado * (d + larg[k] / 2); x, z = px[k] - tz[k] * o, pz[k] + tx[k] * o
                v.append(map_coordinates(gaussian_filter(C[c], 0.6), [(z - zi[0, 0]) / 10, (x - xi[0, 0]) / 10], order=1, mode='nearest'))
            out[nome + '_' + q] = ''.join(str(int(t)) for t in np.clip(np.round(np.stack(v, 1).ravel() * 9), 0, 9))
    print('  chão perto da estrada:', ', '.join(f"{c} {np.mean([int(t) for t in out['dir_' + q] + out['esq_' + q]]) / 9:.2f}" for q, c in zip('ab', nomes)))
    return out


def fazer(ident):
    cfg, S = ESTAGIOS[ident], SATELITE[ident]; proj = Proj(*cfg['centro'])
    caminho = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.json')
    D = json.load(open(caminho, encoding='utf-8')); R = D['relevo']
    e0, n0 = proj.xy(*D['origem_latlon']); px, pz, larg = (np.array(D[k]) for k in ('px', 'pz', 'larg'))
    ll = lambda x, z: proj.ll(np.asarray(x) + float(e0), float(n0) - np.asarray(z))
    estrada = cKDTree(np.stack([px, pz], 1)); meio = lambda i: (i > 1) & (i < len(px) - 2)   # não além das pontas da estrada
    caixa = lambda x0, x1, z0, z1: (float(ll(x0, z0)[1]), float(ll(x0, z1)[0]), float(ll(x1, z0)[1]), float(ll(x0, z0)[0]))

    # ---- árvores ----
    x = R['x0'] + R['passo'] * np.arange(R['nx']); z = R['z0'] + R['passo'] * np.arange(R['nz']); GX, GZ = np.meshgrid(x, z); X, A, mata = [], np.zeros(1), np.zeros(1)
    os.makedirs(GEO, exist_ok=True)
    if S.get('arvores', True):
        H, X0, Y0, passo = baixar_copa(ident, caixa(px.min() - 400, px.max() + 400, pz.min() - 400, pz.max() + 400), GEO)
        Rm = 20037508.342789244
        def para_mapa(x, z):
            la, lo = ll(x, z); return (Y0 - np.arcsinh(np.tan(np.radians(la))) / math.pi * Rm) / passo - 0.5, (np.asarray(lo) / 180 * Rm - X0) / passo - 0.5
        # do pixel para o jogo: o mapa é quase plano aqui, uma transformação linear por mínimos quadrados basta
        gx, gz = np.meshgrid(np.linspace(px.min(), px.max(), 30), np.linspace(pz.min(), pz.max(), 30)); li, co = para_mapa(gx.ravel(), gz.ravel())
        M, *_ = np.linalg.lstsq(np.stack([co, li, co * li, li * li, np.ones_like(li)], 1), np.stack([gx.ravel(), gz.ravel()], 1), rcond=None)
        solo = passo * math.cos(math.radians(D['origem_latlon'][0])); G = gaussian_filter(H, 0.7)
        X, Z, A, I = [], [], [], []
        for d0, d1, esp in S.get('espaco', ((0, 30, 3.0), (30, 65, 4.6), (65, LADO, 7.0))):
            t = 2 * max(1, int(round(esp / 2 / solo))) + 1
            l, c = np.nonzero((G == maximum_filter(G, t)) & (G > 1.3)); q = np.stack([c, l, c * l, l * l, np.ones(len(c))], 1).astype(float) @ M
            d, i = estrada.query(q, distance_upper_bound=LADO + 1); ok = (d >= d0) & (d < d1); ok[ok] &= (d[ok] > larg[i[ok]] / 2 + 1.4) & meio(i[ok])
            h = np.maximum(G[l, c], H[l, c]) * 1.05 * S.get('copa', 1); X.append(q[ok, 0]); Z.append(q[ok, 1]); A.append(h[ok]); I.append(i[ok])
        X, Z, A, I = map(np.concatenate, (X, Z, A, I)); D['arvores'] = empacotar(X, Z, A, 0.2, np.argsort(I, kind='stable'))
        # mata: copa de mais de 2,5 m em pelo menos um terço da célula
        cob = uniform_filter((H > 2.5).astype(np.float32), int(R['passo'] / solo)); li, co = para_mapa(GX, GZ)
        mata = map_coordinates(cob, [li, co], order=1, cval=0) > 0.33
        R['mata'] = base64.b64encode(np.packbits(mata.ravel(), bitorder='little').tobytes()).decode('ascii')
        if 'sombra' in S:
            alt = np.frombuffer(base64.b64decode(R['dm']), '<i2').reshape(R['nz'], R['nx']) / 10.0
            ordem = np.argsort(I, kind='stable'); sombra_da_mata(D, *S['sombra'], lambda u, v: map_coordinates(G, para_mapa(u, v), order=1, cval=0) * 1.05 * S.get('copa', 1),
                                         lambda u, v: map_coordinates(alt, [(v - R['z0']) / R['passo'], (u - R['x0']) / R['passo']], order=1, mode='nearest'), (X[ordem], Z[ordem]))

    # ---- satélite ----
    x1, z1 = x[-1], z[-1]; B, sx, sy, _ = baixar_satelite(ident, CENA + S['cena'], S['epsg'], caixa(x[0] - 50, x1 + 50, z[0] - 50, z1 + 50), GEO)
    from pyproj import Transformer
    T = Transformer.from_crs(4326, S['epsg'], always_xy=True)
    nl, nc = int((z1 - z[0]) / 10), int((x1 - x[0]) / 10)
    xi, zi = np.meshgrid(x[0] + 5 + 10 * np.arange(nc), z[0] + 5 + 10 * np.arange(nl)); la, lo = ll(xi, zi); e, n = T.transform(lo, la)
    P = {b: map_coordinates(v, [(sy - n) / 10 - 0.5, (e - sx) / 10 - 0.5], order=1, mode='nearest') for b, v in B.items()}
    cor = np.stack([P['red'], P['green'], P['blue']], -1)
    if S.get('pasto'):
        # O satélite olha o pasto de cima e vê a palha e a terra entre as folhas; da estrada, quase rente
        # ao chão, só as folhas aparecem. Onde é planta clara (capim) a cor vai para o verde dos vídeos
        # gravados no trecho; onde é planta escura (mata), um pouco para a sombra do lado das copas.
        suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
        verde = (P['nir'] - P['red']) / (P['nir'] + P['red'] + 1e-3)
        planta = suave(*S.get('ndvi', (0.45, 0.75)), verde); claro = suave(*S.get('claro', (0.034, 0.052)), P['green'])
        fechada = suave(*S['ndvi_mata'], verde) if 'ndvi_mata' in S else planta      # a mata pode pedir mais verde que o capim
        cor = cor * (1 + (np.array(S['pasto']) - 1) * (planta * claro)[..., None] + (np.array(S.get('mata', [1, 1, 1])) - 1) * (fechada * (1 - claro))[..., None])
    # ---- neve ----
    # A foto de junho traz a neve que sobra no alto. Num pixel de 10 m ela quase nunca está sozinha: a cor vai da
    # rocha (escura no visível, clara no infravermelho de 1,6 µm) à neve (o contrário) conforme a parte coberta.
    # Essa fração vai à parte, num mapa de 10 m que o jogo recorta em manchas de borda viva, e a foto fica com o
    # chão sem neve, tirado dos vizinhos (senão o chão entre as manchas sairia esbranquiçado).
    D.pop('neve', None)
    if S.get('neve'):
        degrau = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
        ndsi = (P['green'] - P['swir16']) / (P['green'] + P['swir16'] + 1e-3); vis = np.minimum(np.minimum(P['red'], P['green']), P['blue'])
        fr = np.clip((vis - 0.2) / 0.5, 0, 1) * degrau(-0.05, 0.2, ndsi)
        # telhado claro não é neve: abaixo da linha das árvores cada mancha precisa de 6 pixels e de ao menos um com
        # o índice de neve acima de 0,4; acima dela valem também as manchas pequenas, que em junho estão por toda parte
        alt = map_coordinates(np.frombuffer(base64.b64decode(R['dm']), '<i2').reshape(R['nz'], R['nx']) / 10.0,
                              [(zi - R['z0']) / R['passo'], (xi - R['x0']) / R['passo']], order=1, mode='nearest')
        rot, nm = label(fr > 0.05); cada = np.arange(nm + 1); forte = np.zeros(nm + 1, bool); forte[np.unique(rot[(ndsi > 0.4) & (vis > 0.3)])] = True
        certo = (forte & (np.bincount(rot.ravel()) >= 6)) | ((rotulos.mean(alt, rot, cada) > D.get('linha_arvores', 1e9) - 60) & (rotulos.maximum(fr, rot, cada) > 0.2))
        certo[0] = False; fr[~certo[rot]] = 0
        fr[fr < 0.03] = 0
        livre = (gaussian_filter((fr > 0).astype(np.float32), 1.2) < 0.02).astype(np.float32)
        chao = None
        for dp in (4, 12, 40):                                                        # 40, 120 e 400 m: o campo de neve do cume é largo
            den = gaussian_filter(livre, dp)[..., None]; num = np.stack([gaussian_filter(cor[..., k] * livre, dp) for k in range(3)], -1)
            cand = num / np.maximum(den, 1e-6); chao = cand if chao is None else np.where(usado, chao, cand); usado = (den > 0.08) if dp == 4 else usado | (den > 0.08)
        peso = degrau(0.0, 0.1, gaussian_filter(fr, 0.8))[..., None]; cor = cor * (1 - peso) + chao * peso
        li, co = np.nonzero(fr > 0); l0, l1, c0, c1 = max(li.min() - 2, 0), min(li.max() + 3, nl), max(co.min() - 2, 0), min(co.max() + 3, nc)
        q = np.round(fr[l0:l1, c0:c1] * 255).astype(np.uint8); q[[0, -1], :] = 0; q[:, [0, -1]] = 0; v = q.ravel(); sai = bytearray(); k = 0
        while k < len(v):                                                             # zeros em sequência: um 0 e quantos são (até 255)
            if v[k]: sai.append(int(v[k])); k += 1
            else:
                m = k
                while m < len(v) and not v[m] and m - k < 255: m += 1
                sai += bytes([0, m - k]); k = m
        D['neve'] = {'x0': round(float(x[0] + 10 * c0), 1), 'z0': round(float(z[0] + 10 * l0), 1), 'passo': 10, 'nc': int(c1 - c0), 'nl': int(l1 - l0),
                     'd': base64.b64encode(bytes(sai)).decode('ascii')}
        print(f'  neve: {fr.sum() / 100:.0f} ha em {int((fr > 0).sum())} pixels, mapa de {c1 - c0}x{l1 - l0} em {len(sai) / 1024:.0f} KB')
    if S.get('chao'): D['chao'] = chao_perto(D, S['chao'], P, xi, zi)
    cinza = cor.mean(-1, keepdims=True)
    cor = np.clip((cinza + (cor - cinza) * 1.02) * 2.6 * np.array([1.06, 0.98, 0.94]), 0, 1)
    if 'tom' in S:      # paisagem de neve: ela reflete vinte vezes mais que a mata, e o ganho reto dos outros estágios a estouraria
        cor = np.stack([P['red'], P['green'], P['blue']], -1); d = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
        # em março o sol já derreteu a neve de algumas lavouras, e o gelo dos lagos está à mostra: em fevereiro tudo é branco
        campo = d(0.07, 0.13, P['green']) * (1 - d(0.3, 0.45, (P['nir'] - P['red']) / (P['nir'] + P['red'] + 1e-3)))
        cor = cor + (np.maximum(cor, [0.7, 0.75, 0.82]) - cor) * campo[..., None] * 0.85; cor = np.clip(cor * S['tom'][0] / (1 + cor * S['tom'][1]), 0, 1)
        vazio = P['red'] + P['blue'] <= 0; c0 = int(vazio.sum(1).max())          # a cena acaba a 4 km da estrada, a oeste: ali a foto se repete em espelho
        cor = np.where(vazio[..., None], cor[:, np.where(np.arange(nc) < c0, 2 * c0 - np.arange(nc), np.arange(nc))], cor) if c0 else cor
    srgb = np.where(cor <= 0.0031308, cor * 12.92, 1.055 * cor ** (1 / 2.4) - 0.055)
    jpg = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.jpg'); Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(jpg, quality=S.get('qualidade', 78))
    D['satelite'] = {'x0': round(float(x[0]), 1), 'z0': round(float(z[0]), 1), 'w': nc * 10, 'h': nl * 10}

    # ---- rocha à vista ----
    D.pop('rochas', None); nr = 0
    if S.get('rocha'):
        ndvi = (P['nir'] - P['red']) / (P['nir'] + P['red'] + 1e-3); brilho = cinza[..., 0]
        lo_, hi_ = np.percentile(ndvi, [4, 60]); f = np.clip((hi_ - ndvi) / (hi_ - lo_), 0, 1) * np.clip((brilho - np.percentile(brilho, 25)) / 0.04, 0, 1)
        rs = np.random.default_rng(int.from_bytes(ident.encode(), 'little') % 2 ** 32)
    if S.get('blocos'):
        # neve (índice de neve do satélite): nem pedra sorteada em cima dela
        f = f * ~(((P['green'] - P['swir16']) / (P['green'] + P['swir16'] + 1e-3) > 0.4) & (P['green'] > 0.25))
        nu = lambda qx, qz: f[np.clip(((qz - zi[0, 0] + 5) / 10).astype(int), 0, nl - 1), np.clip(((qx - xi[0, 0] + 5) / 10).astype(int), 0, nc - 1)]
        qx, qz, t, ng = pedras_do_laser(D, cfg, proj, rs, S['blocos'], nu)
        d, i = estrada.query(np.stack([qx, qz], 1)); ok = (d > larg[i] / 2 + 0.9 + t * 1.15) & meio(i); qx, qz, t, i = qx[ok], qz[ok], t[ok], i[ok]; nr = len(t)
        D['rochas'] = empacotar(qx, qz, t, 0.025, np.argsort(i, kind='stable'))
    elif S.get('rocha'):
        l, c = np.nonzero(f > 0.12); d, _ = estrada.query(np.stack([xi[l, c], zi[l, c]], 1), distance_upper_bound=LADO); ok = np.isfinite(d); l, c, d = l[ok], c[ok], d[ok]
        n = rs.poisson(f[l, c] * S['rocha'] * np.where(d < 45, 2.6, 1.1)); k = np.repeat(np.arange(len(l)), n)
        qx = xi[l[k], c[k]] + rs.uniform(-5, 5, len(k)); qz = zi[l[k], c[k]] + rs.uniform(-5, 5, len(k))
        t = np.clip(0.42 * np.exp(rs.normal(0, 0.75, len(k))) * (0.7 + 0.8 * f[l[k], c[k]]) * np.where(d[k] < 45, 1, 1.7), 0.25, 5.5)
        # as grandes vêm em grupo: matacões encostados uns nos outros
        g = np.repeat(np.nonzero(t > 1.3)[0], rs.integers(1, 4, (t > 1.3).sum())); a = rs.uniform(0, 2 * math.pi, len(g)); q = t[g] * rs.uniform(0.35, 0.8, len(g))
        qx = np.r_[qx, qx[g] + np.cos(a) * (t[g] * 0.8 + q * 0.5)]; qz = np.r_[qz, qz[g] + np.sin(a) * (t[g] * 0.8 + q * 0.5)]; t = np.r_[t, q]
        d, i = estrada.query(np.stack([qx, qz], 1)); ok = (d > larg[i] / 2 + 0.9 + t * 1.15) & meio(i)
        if D.get('casas'): ok &= cKDTree(np.array(D['casas'])[:, :2]).query(np.stack([qx, qz], 1))[0] > S.get('longe_de_casa', 0)      # telhado e quintal não são rocha
        qx, qz, t, i = qx[ok], qz[ok], t[ok], i[ok]; nr = len(t)
        D['rochas'] = empacotar(qx, qz, t, 0.025, np.argsort(i, kind='stable'))
    fonte = (' Árvores: mapa de altura de copa v2, Meta e World Resources Institute (CC BY 4.0).' if S.get('arvores', True) else '') + ' Cor do chão: contém dados Copernicus Sentinel-2.'
    if fonte not in D['fonte']: D['fonte'] = D['fonte'].replace(' Mata: ESA WorldCover (CC BY 4.0).', '') + fonte
    with open(caminho, 'w', encoding='utf-8') as g: json.dump(D, g, ensure_ascii=False, separators=(',', ':'))
    print(f'{ident}: {len(X)} árvores (média {A.mean():.1f} m), {nr} pedras, mata em {mata.mean() * 100:.0f}% da grade, foto {nc}x{nl} {os.path.getsize(jpg) // 1024} KB, json {os.path.getsize(caminho) // 1024} KB')


if __name__ == '__main__':
    for ident in sys.argv[1:] or SATELITE: fazer(ident)
