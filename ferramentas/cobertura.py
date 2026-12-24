"""
O que cobre o chão das estradas de verdade, posto no lugar em que está:

  python ferramentas/cobertura.py condor ouninpohja ...

Acrescenta a dados/estagios/<id>.json (que já tem de existir):
- `arvores`: cada árvore a até 125 m da estrada, com a altura, tirada do mapa de altura de
  copa de 1,2 m (CHM v2, Meta e World Resources Institute, CC BY 4.0): os topos de copa;
- `rochas`: pedras e lajes nos lugares em que o satélite mostra rocha à vista, só nos
  estágios que têm `rocha` na tabela abaixo (as de El Cóndor são do penas.py). A mancha é real (10 m); cada pedra é sorteada nela;
- `relevo.mata`: onde a copa fecha;
- `satelite`: a foto do Sentinel-2 (10 m, dados Copernicus Sentinel) que dá a cor do chão,
  gravada em dados/estagios/<id>.jpg, já nos eixos do jogo.
"""
import base64, json, math, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter, uniform_filter
from scipy.spatial import cKDTree
from PIL import Image
from geo import baixar_copa, baixar_satelite
from estagio_real import ESTAGIOS, GEO, AQUI, Proj

CENA = 'sentinel-s2-l2a-cogs/'
# cena sem nuvem na época do rali (ou no verão) e fuso UTM; rocha: fartura de pedra; cinza: brilho mínimo da rocha;
# pasto e mata: quanto a cor do capim e a da mata mudam do que o satélite vê de cima para o que se vê da estrada
SATELITE = {
    'condor': dict(cena='20/J/LL/2024/4/S2A_20JLL_20240416_0_L2A/', epsg=32720),
    'ouninpohja': dict(cena='35/V/LJ/2024/6/S2B_35VLJ_20240625_0_L2A/', epsg=32635),
    'loutraki': dict(cena='34/S/FH/2024/7/S2B_34SFH_20240716_0_L2A/', epsg=32634, rocha=0.22),
    'elatia': dict(cena='34/S/FH/2024/7/S2B_34SFH_20240716_0_L2A/', epsg=32634, rocha=0.22),
    'cwmbiga': dict(cena='30/U/VD/2023/6/S2B_30UVD_20230601_0_L2A/', epsg=32630),
    'bidno': dict(cena='30/U/VD/2023/6/S2B_30UVD_20230601_0_L2A/', epsg=32630),
    'whaanga': dict(cena='60/H/UD/2024/3/S2A_60HUD_20240318_0_L2A/', epsg=32760, pasto=[0.8, 1.1, 0.7], mata=[0.88, 0.92, 0.95]),
    'motu': dict(cena='60/H/WC/2024/2/S2A_60HWC_20240204_0_L2A/', epsg=32760),
    'pikes': dict(cena='13/S/DD/2024/7/S2B_13SDD_20240729_0_L2A/', epsg=32613, rocha=0.55),
}
LADO = 125.0        # m para cada lado da estrada


def empacotar(x, z, v, passo_v, ordem):
    """x e z em quartos de metro a partir de um canto, v em um byte: 5 bytes por ponto, na ordem da estrada."""
    x0, z0 = math.floor(x.min()), math.floor(z.min()); a = np.empty((len(x), 5), np.uint8)
    for c, q in ((0, x - x0), (2, z - z0)):
        u = np.round(q * 4).astype(np.uint16); a[:, c] = u & 255; a[:, c + 1] = u >> 8
    a[:, 4] = np.clip(np.round(v / passo_v), 1, 255)
    return {'x0': x0, 'z0': z0, 'n': len(x), 'v': passo_v, 'd': base64.b64encode(a[ordem].tobytes()).decode('ascii')}


def fazer(ident):
    cfg, S = ESTAGIOS[ident], SATELITE[ident]; proj = Proj(*cfg['centro'])
    caminho = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.json')
    D = json.load(open(caminho, encoding='utf-8')); R = D['relevo']
    e0, n0 = proj.xy(*D['origem_latlon']); px, pz, larg = (np.array(D[k]) for k in ('px', 'pz', 'larg'))
    ll = lambda x, z: proj.ll(np.asarray(x) + float(e0), float(n0) - np.asarray(z))
    estrada = cKDTree(np.stack([px, pz], 1)); meio = lambda i: (i > 1) & (i < len(px) - 2)   # não além das pontas da estrada
    caixa = lambda x0, x1, z0, z1: (float(ll(x0, z0)[1]), float(ll(x0, z1)[0]), float(ll(x1, z0)[1]), float(ll(x0, z0)[0]))

    # ---- árvores ----
    os.makedirs(GEO, exist_ok=True)
    H, X0, Y0, passo = baixar_copa(ident, caixa(px.min() - 400, px.max() + 400, pz.min() - 400, pz.max() + 400), GEO)
    Rm = 20037508.342789244
    def para_mapa(x, z):
        la, lo = ll(x, z); return (Y0 - np.arcsinh(np.tan(np.radians(la))) / math.pi * Rm) / passo - 0.5, (np.asarray(lo) / 180 * Rm - X0) / passo - 0.5
    # do pixel para o jogo: o mapa é quase plano aqui, uma transformação linear por mínimos quadrados basta
    gx, gz = np.meshgrid(np.linspace(px.min(), px.max(), 30), np.linspace(pz.min(), pz.max(), 30)); li, co = para_mapa(gx.ravel(), gz.ravel())
    M, *_ = np.linalg.lstsq(np.stack([co, li, co * li, li * li, np.ones_like(li)], 1), np.stack([gx.ravel(), gz.ravel()], 1), rcond=None)
    solo = passo * math.cos(math.radians(D['origem_latlon'][0])); G = gaussian_filter(H, 0.7)
    X, Z, A, I = [], [], [], []
    for d0, d1, esp in ((0, 30, 3.0), (30, 65, 4.6), (65, LADO, 7.0)):
        t = 2 * max(1, int(round(esp / 2 / solo))) + 1
        l, c = np.nonzero((G == maximum_filter(G, t)) & (G > 1.3)); q = np.stack([c, l, c * l, l * l, np.ones(len(c))], 1).astype(float) @ M
        d, i = estrada.query(q, distance_upper_bound=LADO + 1); ok = (d >= d0) & (d < d1); ok[ok] &= (d[ok] > larg[i[ok]] / 2 + 1.4) & meio(i[ok])
        h = np.maximum(G[l, c], H[l, c]) * 1.05; X.append(q[ok, 0]); Z.append(q[ok, 1]); A.append(h[ok]); I.append(i[ok])
    X, Z, A, I = map(np.concatenate, (X, Z, A, I)); D['arvores'] = empacotar(X, Z, A, 0.2, np.argsort(I, kind='stable'))
    # mata: copa de mais de 2,5 m em pelo menos um terço da célula
    x = R['x0'] + R['passo'] * np.arange(R['nx']); z = R['z0'] + R['passo'] * np.arange(R['nz']); GX, GZ = np.meshgrid(x, z)
    cob = uniform_filter((H > 2.5).astype(np.float32), int(R['passo'] / solo)); li, co = para_mapa(GX, GZ)
    mata = map_coordinates(cob, [li, co], order=1, cval=0) > 0.33
    R['mata'] = base64.b64encode(np.packbits(mata.ravel(), bitorder='little').tobytes()).decode('ascii')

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
        planta = suave(0.45, 0.75, (P['nir'] - P['red']) / (P['nir'] + P['red'] + 1e-3)); claro = suave(0.034, 0.052, P['green'])
        cor = cor * (1 + (np.array(S['pasto']) - 1) * (planta * claro)[..., None] + (np.array(S.get('mata', [1, 1, 1])) - 1) * (planta * (1 - claro))[..., None])
    cinza = cor.mean(-1, keepdims=True)
    cor = np.clip((cinza + (cor - cinza) * 1.02) * 2.6 * np.array([1.06, 0.98, 0.94]), 0, 1)
    srgb = np.where(cor <= 0.0031308, cor * 12.92, 1.055 * cor ** (1 / 2.4) - 0.055)
    jpg = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.jpg'); Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(jpg, quality=78)
    D['satelite'] = {'x0': round(float(x[0]), 1), 'z0': round(float(z[0]), 1), 'w': nc * 10, 'h': nl * 10}

    # ---- rocha à vista ----
    D.pop('rochas', None); nr = 0
    if S.get('rocha'):
        ndvi = (P['nir'] - P['red']) / (P['nir'] + P['red'] + 1e-3); brilho = cinza[..., 0]
        lo_, hi_ = np.percentile(ndvi, [4, 60]); f = np.clip((hi_ - ndvi) / (hi_ - lo_), 0, 1) * np.clip((brilho - np.percentile(brilho, 25)) / 0.04, 0, 1)
        rs = np.random.default_rng(int.from_bytes(ident.encode(), 'little') % 2 ** 32)
        l, c = np.nonzero(f > 0.12); d, _ = estrada.query(np.stack([xi[l, c], zi[l, c]], 1), distance_upper_bound=LADO); ok = np.isfinite(d); l, c, d = l[ok], c[ok], d[ok]
        n = rs.poisson(f[l, c] * S['rocha'] * np.where(d < 45, 2.6, 1.1)); k = np.repeat(np.arange(len(l)), n)
        qx = xi[l[k], c[k]] + rs.uniform(-5, 5, len(k)); qz = zi[l[k], c[k]] + rs.uniform(-5, 5, len(k))
        t = np.clip(0.42 * np.exp(rs.normal(0, 0.75, len(k))) * (0.7 + 0.8 * f[l[k], c[k]]) * np.where(d[k] < 45, 1, 1.7), 0.25, 5.5)
        # as grandes vêm em grupo: matacões encostados uns nos outros
        g = np.repeat(np.nonzero(t > 1.3)[0], rs.integers(1, 4, (t > 1.3).sum())); a = rs.uniform(0, 2 * math.pi, len(g)); q = t[g] * rs.uniform(0.35, 0.8, len(g))
        qx = np.r_[qx, qx[g] + np.cos(a) * (t[g] * 0.8 + q * 0.5)]; qz = np.r_[qz, qz[g] + np.sin(a) * (t[g] * 0.8 + q * 0.5)]; t = np.r_[t, q]
        d, i = estrada.query(np.stack([qx, qz], 1)); ok = (d > larg[i] / 2 + 0.9 + t * 1.15) & meio(i); qx, qz, t, i = qx[ok], qz[ok], t[ok], i[ok]; nr = len(t)
        D['rochas'] = empacotar(qx, qz, t, 0.025, np.argsort(i, kind='stable'))
    fonte = ' Árvores: mapa de altura de copa v2, Meta e World Resources Institute (CC BY 4.0). Cor do chão: contém dados Copernicus Sentinel-2.'
    if fonte not in D['fonte']: D['fonte'] = D['fonte'].replace(' Mata: ESA WorldCover (CC BY 4.0).', '') + fonte
    with open(caminho, 'w', encoding='utf-8') as g: json.dump(D, g, ensure_ascii=False, separators=(',', ':'))
    print(f'{ident}: {len(X)} árvores (média {A.mean():.1f} m), {nr} pedras, mata em {mata.mean() * 100:.0f}% da grade, foto {nc}x{nl} {os.path.getsize(jpg) // 1024} KB, json {os.path.getsize(caminho) // 1024} KB')


if __name__ == '__main__':
    for ident in sys.argv[1:] or SATELITE: fazer(ident)
