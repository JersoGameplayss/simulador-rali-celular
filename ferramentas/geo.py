"""
Dados abertos para ferramentas/estagio_real.py: baixa e lê as estradas e o relevo.

- Estradas: Overture Maps, tema transportation (segmentos do OpenStreetMap,
  © colaboradores do OpenStreetMap, ODbL 1.0), lidas direto dos arquivos Parquet
  públicos no S3 por pedidos de intervalo (só os grupos de linhas que cobrem a área).
- Relevo: Copernicus DEM GLO-30 (quadrados de 1° em GeoTIFF), © DLR e.V. 2010-2014 e
  © Airbus Defence and Space GmbH 2014-2018, programa COPERNICUS (UE e ESA).

- Perfil da pista na Finlândia: ArcticDEM v4.1 (2 m), Polar Geospatial Center, CC BY 4.0.

Precisa de: requests, numpy, pyarrow, shapely, tifffile, imagecodecs (e pyproj, para o ArcticDEM).
"""
import io, os, re, math, json, concurrent.futures as cf
import numpy as np

OVERTURE = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
COPERNICUS = 'https://copernicus-dem-30m.s3.amazonaws.com/'
ARCTICDEM = 'https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/2m/'
R_TERRA = 6371008.8


class HttpFile(io.RawIOBase):
    """Arquivo só de leitura por pedidos HTTP de intervalo, com cache de blocos."""
    def __init__(self, url, sessao, tamanho=None, bloco=1 << 20):
        self.url, self.s, self.pos, self.bloco = url, sessao, 0, bloco
        if tamanho is None:
            r = self.s.head(url, timeout=60); r.raise_for_status()
            tamanho = int(r.headers['Content-Length'])
        self.size = tamanho
        self.cache = {}

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos

    def _bloco(self, i):
        if i not in self.cache:
            a = i * self.bloco; b = min(self.size, a + self.bloco) - 1
            for tent in range(5):
                try:
                    r = self.s.get(self.url, headers={'Range': f'bytes={a}-{b}'}, timeout=120)
                    r.raise_for_status(); break
                except Exception:
                    if tent == 4: raise
            self.cache[i] = r.content
        return self.cache[i]

    def read(self, n=-1):
        if n is None or n < 0: n = self.size - self.pos
        n = max(0, min(n, self.size - self.pos))
        out = bytearray()
        while n > 0:
            blk = self._bloco(self.pos // self.bloco)
            parte = blk[self.pos % self.bloco:self.pos % self.bloco + n]
            if not parte: break
            out += parte; self.pos += len(parte); n -= len(parte)
        return bytes(out)

    def readinto(self, b):
        d = self.read(len(b)); b[:len(d)] = d; return len(d)


def _listar(sessao, prefixo, delimitador=None):
    """Chaves (e tamanhos) ou subpastas de um prefixo do S3 público."""
    chaves, pastas, token = [], [], None
    while True:
        q = f'?list-type=2&prefix={prefixo}&max-keys=1000' + (f'&delimiter={delimitador}' if delimitador else '')
        if token: q += '&continuation-token=' + __import__('urllib.parse').parse.quote(token)
        t = sessao.get(OVERTURE + q, timeout=60).text
        chaves += list(zip(re.findall(r'<Key>([^<]+)</Key>', t), map(int, re.findall(r'<Size>([^<]+)</Size>', t))))
        pastas += re.findall(r'<Prefix>([^<]+/)</Prefix>', t)
        m = re.search(r'<NextContinuationToken>([^<]+)</NextContinuationToken>', t)
        if not m: return chaves, pastas
        token = m.group(1)


def ultima_versao(sessao):
    """A versão mais nova do Overture (as antigas saem do ar depois de alguns meses)."""
    _, pastas = _listar(sessao, 'release/', '/')
    versoes = sorted(p.split('/')[1] for p in pastas if re.match(r'release/\d{4}-\d{2}-\d{2}', p))
    if not versoes: raise RuntimeError('não achei versões do Overture')
    return versoes[-1]


def _ler_caixa(tema, colunas, caixa, versao=None):
    """Lê do Overture só os grupos de linhas que tocam a caixa (lon0, lat0, lon1, lat1)."""
    import requests, pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc
    s = requests.Session()
    versao = versao or ultima_versao(s)
    arquivos, _ = _listar(s, f'release/{versao}/{tema}/')
    a, b, c, d = caixa

    def faixa(rg, nome):
        for j in range(rg.num_columns):
            col = rg.column(j)
            if col.path_in_schema == nome and col.statistics is not None:
                return col.statistics.min, col.statistics.max
        return None

    def examinar(arg):
        chave, tam = arg
        pf = pq.ParquetFile(HttpFile(OVERTURE + chave, requests.Session(), tam, bloco=1 << 18))
        grupos = []
        for i in range(pf.metadata.num_row_groups):
            rg = pf.metadata.row_group(i)
            f = [faixa(rg, 'bbox.' + k) for k in ('xmin', 'xmax', 'ymin', 'ymax')]
            if all(f) and f[0][0] <= c and f[1][1] >= a and f[2][0] <= d and f[3][1] >= b:
                grupos.append(i)
        return chave, tam, grupos

    tabelas = []
    with cf.ThreadPoolExecutor(6) as ex:
        for chave, tam, grupos in ex.map(examinar, [x for x in arquivos if x[0].endswith('.parquet') or 'part-' in x[0]]):
            if not grupos: continue
            pf = pq.ParquetFile(HttpFile(OVERTURE + chave, s, tam))
            for i in grupos:
                tb = pf.read_row_group(i, columns=colunas)
                bb = tb.column('bbox')
                m = pc.and_(pc.and_(pc.less_equal(pc.struct_field(bb, 'xmin'), c), pc.greater_equal(pc.struct_field(bb, 'xmax'), a)),
                            pc.and_(pc.less_equal(pc.struct_field(bb, 'ymin'), d), pc.greater_equal(pc.struct_field(bb, 'ymax'), b)))
                tabelas.append(tb.filter(m))
    if not tabelas: raise RuntimeError(f'nada de {tema} na caixa {caixa}')
    return pa.concat_tables(tabelas), versao


def baixar_vias(area, caixa, pasta, versao=None):
    """Grava <pasta>/vias_<area>.parquet com as ruas e estradas da caixa (lon0, lat0, lon1, lat1)."""
    import pyarrow.parquet as pq, pyarrow.compute as pc
    tb, versao = _ler_caixa('theme=transportation/type=segment',
                            ['id', 'names', 'subtype', 'class', 'subclass', 'connectors', 'road_surface', 'width_rules', 'geometry', 'bbox'], caixa, versao)
    tb = tb.filter(pc.equal(tb.column('subtype'), 'road'))
    if not tb.num_rows: raise RuntimeError(f'nenhuma estrada na caixa {caixa}')
    os.makedirs(pasta, exist_ok=True)
    pq.write_table(tb, os.path.join(pasta, f'vias_{area}.parquet'))
    with open(os.path.join(pasta, f'vias_{area}.json'), 'w') as f:
        json.dump({'overture': versao, 'caixa': caixa, 'segmentos': tb.num_rows}, f)
    print(f'{area}: {tb.num_rows} segmentos (Overture {versao})')


def baixar_mata(area, caixa, pasta, versao=None, satelite=False):
    """Grava <pasta>/mata_<area>.json com os contornos de mata (WKB em hexadecimal): os do
    OpenStreetMap ou, onde ninguém desenhou a mata no mapa, os do ESA WorldCover (satélite)."""
    from shapely import wkb
    tb, versao = _ler_caixa('theme=base/type=land_cover' if satelite else 'theme=base/type=land', ['subtype', 'geometry', 'bbox'] + (['cartography'] if satelite else []), caixa, versao)
    # o do satélite vem também numa versão grosseira, para mapa afastado
    geos = [r['geometry'] for r in tb.to_pylist() if r['subtype'] == 'forest' and not (satelite and r['cartography']['max_zoom'] < 10)]
    geos = [g.hex() for g in geos if wkb.loads(g).geom_type in ('Polygon', 'MultiPolygon')]
    os.makedirs(pasta, exist_ok=True)
    with open(os.path.join(pasta, f'mata_{area}.json'), 'w') as f: json.dump(geos, f)
    print(f'{area}: {len(geos)} contornos de mata (Overture {versao})')


def nome_dem(lat0, lon0):
    ns, ew = ('N' if lat0 >= 0 else 'S'), ('E' if lon0 >= 0 else 'W')
    return f'Copernicus_DSM_COG_10_{ns}{abs(lat0):02d}_00_{ew}{abs(lon0):03d}_00_DEM'


def baixar_dem(tiles, pasta):
    """Baixa os quadrados de 1° do Copernicus DEM que faltam. No mar não há arquivo."""
    import requests
    os.makedirs(os.path.join(pasta, 'dem'), exist_ok=True)
    s = requests.Session()
    for lat0, lon0 in tiles:
        destino = os.path.join(pasta, 'dem', nome_dem(lat0, lon0) + '.tif')
        if os.path.exists(destino) or os.path.exists(destino + '.mar'): continue
        r = s.get(f'{COPERNICUS}{nome_dem(lat0, lon0)}/{nome_dem(lat0, lon0)}.tif', timeout=600)
        if r.status_code in (403, 404):
            open(destino + '.mar', 'w').close(); continue
        r.raise_for_status()
        with open(destino, 'wb') as f: f.write(r.content)
        print('relevo', nome_dem(lat0, lon0), len(r.content) // 1024, 'KB')


class DEM:
    """Altitude (m) por interpolação bilinear. Fora dos quadrados (mar): NaN."""
    def __init__(self, tiles, pasta):
        import tifffile
        baixar_dem(tiles, pasta)
        self.t = {}
        for lat0, lon0 in tiles:
            nome = os.path.join(pasta, 'dem', nome_dem(lat0, lon0) + '.tif')
            if os.path.exists(nome): self.t[(lat0, lon0)] = tifffile.imread(nome)

    def alt(self, lat, lon):
        lat = np.asarray(lat, float); lon = np.asarray(lon, float)
        out = np.full(lat.shape, np.nan)
        for (lat0, lon0), a in self.t.items():
            m = (lat >= lat0) & (lat < lat0 + 1) & (lon >= lon0) & (lon < lon0 + 1)
            if not m.any(): continue
            # PixelIsPoint: linha r no centro em lat0+1 - r/ny, coluna c em lon0 + c/nx
            # (3600 x 3600 até 50° de latitude; mais ao norte, menos colunas)
            ny, nx = a.shape
            r = (lat0 + 1 - lat[m]) * ny; c = (lon[m] - lon0) * nx
            r0 = np.clip(np.floor(r).astype(int), 0, ny - 2); c0 = np.clip(np.floor(c).astype(int), 0, nx - 2)
            fr = r - r0; fc = c - c0
            out[m] = (a[r0, c0] * (1 - fr) * (1 - fc) + a[r0, c0 + 1] * (1 - fr) * fc +
                      a[r0 + 1, c0] * fr * (1 - fc) + a[r0 + 1, c0 + 1] * fr * fc)
        return out


def arctic_dem(quadrado, lat, lon):
    """Altitude (m, elipsoidal) do ArcticDEM de 2 m, ponto mais próximo, lendo só os blocos do
    arquivo que cobrem os pontos (cada quadrado tem mais de 1 GB)."""
    import requests, tifffile
    from pyproj import Transformer
    url = f"{ARCTICDEM}{quadrado[:5]}/{quadrado}_2m_v4.1_dem.tif"
    pg = tifffile.TiffFile(HttpFile(url, requests.Session(), bloco=1 << 18)).pages[0]
    x0, y0 = pg.tags[33922].value[3:5]; passo = pg.tags[33550].value[0]
    gx, gy = Transformer.from_crs(4326, 3413, always_xy=True).transform(np.asarray(lon), np.asarray(lat))
    c = np.floor((gx - x0) / passo).astype(int); r = np.floor((y0 - gy) / passo).astype(int)
    if c.min() < 0 or r.min() < 0 or c.max() >= pg.shape[1] or r.max() >= pg.shape[0]:
        raise ValueError(f'pontos fora do quadrado {quadrado} do ArcticDEM')
    B = pg.tilewidth; bloco = (r // B) * -(-pg.shape[1] // B) + c // B

    def ler(k):
        a, n = pg.dataoffsets[k], pg.databytecounts[k]
        q = requests.get(url, headers={'Range': f'bytes={a}-{a + n - 1}'}, timeout=120); q.raise_for_status()
        return k, np.squeeze(pg.decode(q.content, k)[0])

    out = np.full(c.shape, np.nan)
    with cf.ThreadPoolExecutor(6) as ex:
        for k, a in ex.map(ler, np.unique(bloco)):
            m = bloco == k; out[m] = a[r[m] % B, c[m] % B]
    out[out < -1000] = np.nan
    return out


class Proj:
    """Projeção equirretangular local (metros) em volta de um ponto. x leste, y norte."""
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        self.kx = math.radians(1) * R_TERRA * math.cos(math.radians(lat0)); self.ky = math.radians(1) * R_TERRA

    def xy(self, lat, lon):
        return (np.asarray(lon) - self.lon0) * self.kx, (np.asarray(lat) - self.lat0) * self.ky

    def ll(self, x, y):
        return self.lat0 + np.asarray(y) / self.ky, self.lon0 + np.asarray(x) / self.kx


def superficie(linha, frac=0.5):
    for r in linha.get('road_surface') or []:
        b = r.get('between')
        if b is None or b[0] <= frac <= b[1]:
            return r['value']
    return None


def carregar(area, pasta):
    import pyarrow.parquet as pq
    from shapely import wkb
    segs = []
    for r in pq.read_table(os.path.join(pasta, f'vias_{area}.parquet')).to_pylist():
        g = wkb.loads(r['geometry'])
        if g.geom_type != 'LineString': continue
        segs.append({'id': r['id'], 'classe': r['class'], 'sub': r['subclass'], 'sup': superficie(r),
                     'sups': r.get('road_surface') or [], 'nome': (r['names'] or {}).get('primary'),
                     'con': sorted([(c['at'], c['connector_id']) for c in (r['connectors'] or [])]),
                     'll': np.array(g.coords)})  # lon, lat
    return segs


def grafo(segs, proj):
    """Arestas entre conectores. Devolve nós {id: (x, y)}, lista de arestas e adjacência."""
    nos, arestas, adj = {}, [], {}
    for s in segs:
        x, y = proj.xy(s['ll'][:, 1], s['ll'][:, 0])
        xy = np.stack([x, y], 1)
        d = np.r_[0, np.cumsum(np.hypot(np.diff(xy[:, 0]), np.diff(xy[:, 1])))]
        L = d[-1]
        if L <= 0 or not s['con']: continue
        s['xy'] = xy; s['d'] = d
        for (a0, c0), (a1, c1) in zip(s['con'][:-1], s['con'][1:]):
            t0, t1 = a0 * L, a1 * L
            m = (d > t0) & (d < t1)
            p0 = np.array([np.interp(t0, d, xy[:, 0]), np.interp(t0, d, xy[:, 1])])
            p1 = np.array([np.interp(t1, d, xy[:, 0]), np.interp(t1, d, xy[:, 1])])
            k = len(arestas)
            arestas.append({'a': c0, 'b': c1, 'xy': np.vstack([p0, xy[m], p1]), 'L': t1 - t0, 'seg': s, 'f0': a0, 'f1': a1})
            nos.setdefault(c0, p0); nos.setdefault(c1, p1)
            adj.setdefault(c0, []).append((k, c1)); adj.setdefault(c1, []).append((k, c0))
    return nos, arestas, adj
