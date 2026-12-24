"""
As grandes formações de granito da beira da estrada, uma a uma, achadas em foto aérea:

  python ferramentas/penas.py condor      # depois do estagio_real.py e do cobertura.py

Acrescenta `penas` a dados/estagios/<id>.json: uma grade com a altura da rocha acima do chão,
de 1 m até 26 m da estrada, 2,5 m até 100 m e 6 m até 300 m (js/penas.js lê e monta).

- O contorno vem da cor: na foto (Esri World Imagery, uns 0,5 m por ponto) o granito é cinza e o
  capim e a terra são amarelados. A foto serve só para achar a rocha e não vai para o jogo.
- A altura é estimada: comprimento da sombra (sol a uns 45 graus), largura da formação e
  aspereza. As bancadas e o miúdo da superfície são inventados.
"""
import base64, concurrent.futures as cf, json, os, sys
import numpy as np, requests
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from estagio_real import ESTAGIOS, GEO, AQUI, Proj

QUADRO = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
ZOOM, ALCANCE = 18, 300
SOMBRA = {'condor': 230}            # para onde a sombra cai na foto, em graus a partir do norte
NIVEIS = ((1.0, 0, 26), (2.5, 22, 100), (6.0, 92, ALCANCE))   # passo, de, até (m da estrada)
CREDITO = ' Contorno das formações de granito: traçado sobre Esri World Imagery (Esri, Maxar, Earthstar Geographics e a comunidade GIS).'
U = 0.06                            # m por unidade de altura


def foto(D, proj):
    """A foto na grade do jogo, 1 m por ponto, e a distância de cada ponto até a estrada."""
    px, pz = np.array(D['px']), np.array(D['pz']); e0, n0 = map(float, proj.xy(*D['origem_latlon']))
    x0, z0 = np.floor(px.min() - ALCANCE), np.floor(pz.min() - ALCANCE)
    nx, nz = int(px.max() + ALCANCE - x0), int(pz.max() + ALCANCE - z0)
    livre = np.ones((nz, nx), bool); s = np.linspace(0, len(px) - 1, len(px) * 2); k = np.arange(len(px))
    livre[(np.interp(s, k, pz) - z0).astype(int), (np.interp(s, k, px) - x0).astype(int)] = False
    dist = nd.distance_transform_edt(livre).astype(np.float32)
    la, _ = proj.ll(np.zeros(nz) + e0, n0 - (np.arange(nz) + z0 + 0.5)); _, lo = proj.ll(e0 + np.arange(nx) + x0 + 0.5, np.zeros(nx) + n0)
    n = 256 * 2 ** ZOOM; u = (lo + 180) / 360 * n; v = (1 - np.arcsinh(np.tan(np.radians(la))) / np.pi) / 2 * n
    qx, qy = (u // 256).astype(int), (v // 256).astype(int); l, c = np.nonzero(dist[::20, ::20] < ALCANCE)
    quadros = np.unique(np.stack([qy[::20][l], qx[::20][c]], 1), axis=0)
    pasta = os.path.join(GEO, 'aereo'); os.makedirs(pasta, exist_ok=True); S = requests.Session()

    def quadro(q):
        arq = os.path.join(pasta, f'{ZOOM}_{q[1]}_{q[0]}.jpg')
        if not os.path.exists(arq):
            r = S.get(QUADRO.format(z=ZOOM, y=q[0], x=q[1]), timeout=60); r.raise_for_status(); open(arq, 'wb').write(r.content)
        return Image.open(arq).convert('RGB')
    rgb = np.zeros((nz, nx, 3), np.uint8)
    with cf.ThreadPoolExecutor(4) as ex:
        for (ty, tx), im in zip(quadros, ex.map(quadro, quadros)):
            a = nd.uniform_filter(np.asarray(im).astype(np.float32), (2, 2, 1)); iz, ix = np.nonzero(qy == ty)[0], np.nonzero(qx == tx)[0]
            rgb[iz[0]:iz[-1] + 1, ix[0]:ix[-1] + 1] = a[(v[iz] - ty * 256).astype(int)[:, None], (u[ix] - tx * 256).astype(int)[None]]
    return rgb, dist, x0, z0


def alturas(D, rgb, dist, x0, z0, rumo):
    """Altura da rocha acima do chão em cada metro quadrado; zero onde não há rocha."""
    r, g, b = (nd.gaussian_filter(rgb[..., i].astype(np.float32), 0.7) for i in range(3)); rb = r / np.maximum(b, 1)
    val = (rgb.sum(-1) > 0) & (dist < ALCANCE)
    po = (r > 198) | ((r / np.maximum(g, 1) > 1.15) & (rb < 1.5) & (r > 150))       # terra clara e estrada
    nota = np.clip((1.64 - rb) / 0.12, 0, 1) * np.clip((r - 85) / 25, 0, 1) * (~po) * val
    rocha = nd.gaussian_filter(nota.astype(np.float32), 0.8) > 0.45
    po = nd.binary_opening(po)
    # o capim cercado de pedra sobe junto, e a face na sombra encostada na pedra também é pedra
    bolsao = nd.binary_closing(np.pad(rocha, 4), iterations=3)[4:-4, 4:-4] & ~rocha & ~po
    corpo = nd.binary_opening(rocha | bolsao)
    corpo |= (r < 95) & (rb < 1.75) & nd.binary_dilation(corpo, iterations=2) & ~po & val
    di = nd.distance_transform_edt(corpo).astype(np.float32); borda = corpo & (di <= 2.5)
    # sombra: anda para o rumo dela a partir da borda; o comprimento dá a altura
    a = np.radians(rumo); ux, uz = np.sin(a), -np.cos(a); escuro = (r < 72) & val & ~rocha
    comp = np.zeros_like(r); vivo = borda.copy(); viu = np.zeros_like(corpo)
    for k in range(1, 16):
        q = np.roll(escuro, (-round(k * uz), -round(k * ux)), (0, 1)); viu |= q & vivo; comp += q & vivo; vivo &= ~(viu & ~q)
    alt = np.clip(comp * 0.95, 0, 10); peso = borda * (1 + alt)
    sombra = nd.gaussian_filter(alt * peso, 5) / (nd.gaussian_filter(peso, 5) + 0.02) * 1.15
    meia = nd.gaussian_filter(nd.grey_dilation(nd.minimum_filter(di, 1), size=(9, 9)), 3)
    media = nd.gaussian_filter(r, 2.5); aspera = np.sqrt(np.maximum(nd.gaussian_filter((r - media) ** 2, 4), 0))
    C = np.clip(0.45 + 0.17 * np.minimum(meia, 14) + sombra + 0.09 * np.clip(aspera - 7, 0, 22), 0.5, 10)
    onda = nd.gaussian_filter(np.random.default_rng(5).normal(size=r.shape).astype(np.float32), 2.2); onda /= onda.std()
    h = C * (1 - np.exp(-di / 1.5)) * (1 + 0.13 * np.clip(onda, -2, 2)) + np.clip((r - media) / 14, -1.6, 1.2) * np.minimum(0.5, 0.16 * C)
    # degraus: o granito quebra em bancadas
    banca = np.maximum(0.9, C / 3.5); t = h / banca
    h = 0.45 * h + 0.55 * banca * (np.floor(t) + np.clip((t - np.floor(t) - 0.3) / 0.4, 0, 1)); h[bolsao] -= 0.25
    # livra a pista e o acostamento
    l, c = np.nonzero(corpo & (dist < 14)); d, i = cKDTree(np.c_[D['px'], D['pz']]).query(np.c_[c + x0 + 0.5, l + z0 + 0.5])
    fora = d < np.array(D['larg'])[i] / 2 + 1.3; corpo[l[fora], c[fora]] = False
    h = sem_agulhas(np.where(corpo, np.maximum(h, 0.15), 0).astype(np.float32), 0.35)
    grupo, _ = nd.label(corpo); h[np.bincount(grupo.ravel())[grupo] < 4] = 0
    return h


def sem_agulhas(h, folga):
    """Corta o que passa muito dos sete vizinhos mais altos: bloco de granito tem topo, não ponta."""
    return np.minimum(h, nd.rank_filter(h, -8, size=5) + folga)


def empacotar(h, dist, x0, z0):
    """Pedaços de 64 x 64: dois bytes de lugar e um byte por altura; zero vem seguido de quantos zeros."""
    niveis = []
    for passo, r0, r1 in NIVEIS:
        q = np.where((dist >= r0) & (dist < r1), h, 0); nx, nz = int(h.shape[1] / passo), int(h.shape[0] / passo)
        if passo > 1:
            k = int(np.ceil(passo)); tem = nd.uniform_filter((q > 0).astype(np.float32), k)
            q = np.where(tem > 0.45, 0.5 * nd.uniform_filter(q, k) / np.maximum(tem, 0.01) + 0.5 * nd.maximum_filter(q, k), 0)
            lin, col = (np.round((np.arange(m) + 0.5) * passo - 0.5).astype(int) for m in (nz, nx)); q = sem_agulhas(q[lin][:, col], 0.3 * passo)
        b = np.clip(np.round(q / U), 0, 255).astype(np.uint8); saida = bytearray(); n = 0
        for tz in range(0, nz, 64):
            for tx in range(0, nx, 64):
                p = np.zeros((64, 64), np.uint8); s = b[tz:tz + 64, tx:tx + 64]; p[:s.shape[0], :s.shape[1]] = s
                if not p.any(): continue
                n += 1; saida += bytes([tx // 64, tz // 64]); f = p.ravel(); i = 0
                while i < 4096:
                    j = i + 1
                    if f[i]: saida.append(int(f[i]))
                    else:
                        while j < 4096 and f[j] == 0 and j - i < 255: j += 1
                        saida += bytes([0, j - i])
                    i = j
        niveis.append(dict(passo=passo, x0=float(x0 + passo / 2), z0=float(z0 + passo / 2), n=n, d=base64.b64encode(bytes(saida)).decode('ascii')))
        print(f'  {passo} m: {n} pedaços, {int((b > 0).sum())} pontos de rocha, {len(saida) // 1024} KB')
    return {'u': U, 'niveis': niveis}


def fazer(ident):
    caminho = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.json'); D = json.load(open(caminho, encoding='utf-8'))
    rgb, dist, x0, z0 = foto(D, Proj(*ESTAGIOS[ident]['centro'])); h = alturas(D, rgb, dist, x0, z0, SOMBRA[ident])
    print(ident, 'altura perto da estrada (metade, 90%, 99%):', np.percentile(h[(h > 0) & (dist < 40)], [50, 90, 99]).round(1))
    D.pop('rochas', None); D['penas'] = empacotar(h, dist, x0, z0)
    if CREDITO not in D['fonte']: D['fonte'] += CREDITO
    json.dump(D, open(caminho, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    for ident in sys.argv[1:]: fazer(ident)
