"""
Dados abertos para ferramentas/estagio_real.py: baixa e lê as estradas e o relevo.

- Estradas: Overture Maps, tema transportation (segmentos do OpenStreetMap,
  © colaboradores do OpenStreetMap, ODbL 1.0), lidas direto dos arquivos Parquet
  públicos no S3 por pedidos de intervalo (só os grupos de linhas que cobrem a área).
- Relevo: Copernicus DEM GLO-30 (quadrados de 1° em GeoTIFF), © DLR e.V. 2010-2014 e
  © Airbus Defence and Space GmbH 2014-2018, programa COPERNICUS (UE e ESA).

- Relevo a laser de 1 m (chão nu, sem árvores): Nova Zelândia, LINZ e conselhos regionais,
  CC BY 4.0; Estados Unidos, USGS 3DEP, domínio público;
  País de Gales, Welsh Government (DataMapWales), OGL v3.0; Finlândia (2 m), Maanmittauslaitos, CC BY 4.0.
- Islândia: ArcticDEM v4.1 (2 m, satélite), Polar Geospatial Center, CC BY 4.0.

Precisa de: requests, numpy, pyarrow, shapely, tifffile, imagecodecs (e pyproj, para o laser).
"""
import io, os, re, math, json, concurrent.futures as cf
import numpy as np

OVERTURE = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
COPERNICUS = 'https://copernicus-dem-30m.s3.amazonaws.com/'
LINZ = 'https://nz-elevation.s3.ap-southeast-2.amazonaws.com/'
GALES = 'https://datamap.gov.wales/geoserver/ows'
MML = 'https://www.nic.funet.fi/index/geodata/mml/dem2m/'
USGS = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/'
ARTICO = 'https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/2m/'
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


def baixar_agua(area, caixa, pasta, versao=None):
    """Grava <pasta>/agua_<area>.json com os contornos de lagos e lagoas do OpenStreetMap: [nome, WKB em hexadecimal]."""
    from shapely import wkb
    tb, versao = _ler_caixa('theme=base/type=water', ['subtype', 'names', 'geometry', 'bbox'], caixa, versao)
    out = [[(r['names'] or {}).get('primary'), r['geometry'].hex()] for r in tb.to_pylist()
           if r['subtype'] in ('lake', 'pond', 'water', 'reservoir') and wkb.loads(r['geometry']).geom_type in ('Polygon', 'MultiPolygon')]
    os.makedirs(pasta, exist_ok=True)
    with open(os.path.join(pasta, f'agua_{area}.json'), 'w') as f: json.dump(out, f)
    print(f'{area}: {len(out)} lagos e lagoas (Overture {versao})')


def baixar_objetos(area, caixa, pasta, versao=None):
    """Grava <pasta>/objetos_<area>.json com os muros (linhas) e as eólicas (pontos) do OpenStreetMap: [tipo, [[lon, lat], ...]]."""
    from shapely import wkb
    tb, versao = _ler_caixa('theme=base/type=infrastructure', ['subtype', 'class', 'geometry', 'bbox'], caixa, versao); out = []
    for r in tb.to_pylist():
        tipo = {('barrier', 'wall'): 'muro', ('power', 'generator'): 'eolica'}.get((r['subtype'], r['class'])); g = wkb.loads(r['geometry'])
        if tipo == 'eolica': out.append([tipo, [[g.centroid.x, g.centroid.y]]])
        elif tipo: out += [[tipo, [list(c[:2]) for c in (l.exterior if l.geom_type == 'Polygon' else l).coords]] for l in getattr(g, 'geoms', [g])]
    os.makedirs(pasta, exist_ok=True)
    with open(os.path.join(pasta, f'objetos_{area}.json'), 'w') as f: json.dump(out, f)
    print(f'{area}: {len(out)} muros e eólicas (Overture {versao})')


class Lagos:
    """Os lagos da caixa: o relevo os mostra como chão. Aqui o fundo desce um pouco abaixo do nível da água
    (que é o do próprio relevo) e a margem fica um pouco acima dele, para a água do jogo ter onde encostar.
    Com `gelo` o lago está congelado e coberto de neve: é só chão plano, no nível da água."""
    def __init__(self, area, caixa, pasta, proj, relevo, minimo=1500, gelo=False):
        from shapely import wkb, prepare
        from shapely.affinity import affine_transform
        from shapely.ops import unary_union
        arq = os.path.join(pasta, f'agua_{area}.json')
        if not os.path.exists(arq): baixar_agua(area, caixa, pasta)
        self.proj, self.lagos, self.gelo = proj, [], gelo
        for nome, h in json.load(open(arq)):
            g = wkb.loads(bytes.fromhex(h)); g = affine_transform(g, [proj.kx, 0, 0, proj.ky, -proj.lon0 * proj.kx, -proj.lat0 * proj.ky])
            for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
                if p.area < minimo: continue
                x0, y0, x1, y1 = p.bounds; gx, gy = np.meshgrid(np.linspace(x0, x1, 25), np.linspace(y0, y1, 25)); d = p.buffer(-0.1 * math.sqrt(p.area)); prepare(d)
                from shapely import contains_xy
                m = contains_xy(d, gx, gy); la, lo = proj.ll(gx[m], gy[m]); nivel = float(np.nanmedian(relevo.alt(la, lo)))
                self.lagos.append(dict(nome=nome, forma=p, nivel=nivel))

    def ajustar(self, la, lo, z):
        """Alturas z com o fundo dos lagos e as margens no lugar."""
        from shapely import contains_xy, prepare, distance, points
        x, y = self.proj.xy(la, lo); z = np.array(z, float)
        for g in self.lagos:
            p = g['forma']; x0, y0, x1, y1 = p.bounds; m = (x > x0 - 30) & (x < x1 + 30) & (y > y0 - 30) & (y < y1 + 30)
            if not m.any(): continue
            prepare(p); q = points(x[m], y[m]); dentro = contains_xy(p, x[m], y[m]); d = distance(p.exterior, q); v = z[m]
            v = np.where(dentro, g['nivel'] - (0 if self.gelo else 0.25 + np.minimum(d * 0.12, 2.2)), np.where(d < 30, np.maximum(v, g['nivel'] + 0.12 + d * 0.02), v)); z[m] = v
        return z

    def saida(self, x0, y0, z0, perto):
        """[{nome, nivel, p: [x, z, x, z...]}] no jogo, com 6 m de sobra para dentro da margem. perto(x, z) diz se o lago interessa."""
        out = []
        for g in self.lagos:
            c = np.array(g['forma'].buffer(6).simplify(1.5).exterior.coords)[:-1]; x, z = c[:, 0] - x0, y0 - c[:, 1]
            if perto(x, z): out.append({'nome': g['nome'], 'nivel': round(g['nivel'] - z0, 2), 'p': [round(float(v), 1) for q in zip(x, z) for v in q]})
        return out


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


class Laser:
    """Relevo a laser de 1 m (2 m na Finlândia), lendo pela rede só os blocos que os pontos pedem
    e guardando-os em <pasta>/laser. Os levantamentos valem na ordem dada: o seguinte tapa os
    buracos do anterior. pais 'nz' (quadrados do LINZ 1:10 000), 'us' (USGS, fuso UTM dado),
    'fi' (Maanmittauslaitos, pelo espelho do Paituli/CSC), 'gales' (DataMapWales, quadrados de 1 km;
    a conversão para a grade britânica erra até uns 2 m sem o arquivo OSTN15) ou 'artico' (ArcticDEM: não
    é laser, é estereoscopia de satélite de 2 m, que onde não há árvore mostra o próprio chão).
    `geoide` (m) sai das alturas: o ArcticDEM as mede do elipsoide, e não do nível do mar."""
    def __init__(self, pais, levantamentos, pasta, fuso=None, geoide=0.0):
        from pyproj import Transformer
        self.pais, self.lev, self.fuso, self.geoide = pais, levantamentos, fuso, geoide
        self.T = Transformer.from_crs(4326, {'nz': 2193, 'fi': 3067, 'gales': 27700, 'artico': 3413}.get(pais) or 26900 + fuso, always_xy=True)
        self.passo = 2.0 if pais in ('fi', 'artico') else 1.0
        self.pasta = os.path.join(pasta, 'laser'); os.makedirs(self.pasta, exist_ok=True)
        if pais == 'fi': self.folhas = self._folhas_fi()
        if pais == 'gales': self.folhas = {}
        self.paginas, self.blocos = {}, {}

    def _folhas_fi(self):
        """{(coluna, linha): caminho} das folhas de 6 x 6 km, tirado do índice VRT do país inteiro."""
        import re, requests
        arq = os.path.join(self.pasta, 'dem2m.vrt')
        if not os.path.exists(arq):
            q = requests.get(MML + 'dem2m_direct.vrt', timeout=120); q.raise_for_status(); open(arq, 'wb').write(q.content)
        achados = re.findall(r'<SourceFilename[^>]*>([^<]+)</SourceFilename>.*?<DstRect xOff="(\d+)" yOff="(\d+)"', open(arq).read(), re.S)
        return {(int(x) // 3000, int(y) // 3000): f for f, x, y in achados}

    def _folha_gales(self, cx, cy):
        """Endereço do quadrado de 1 km no catálogo do levantamento de 2020 a 2023 (o voo mais novo)."""
        import requests
        if (cx, cy) not in self.folhas:
            arq = os.path.join(self.pasta, f'gales_{cx}_{cy}.json')
            if not os.path.exists(arq):
                m = 'geonode:welsh_government_lidar_tile_catalogue_2020_2023'
                q = requests.get(GALES, timeout=120, params=dict(service='WFS', version='2.0.0', request='GetFeature', typeNames=m,
                    outputFormat='application/json', srsName='EPSG:27700',
                    bbox=f'{cx * 1000 + 400},{cy * 1000 + 400},{cx * 1000 + 600},{cy * 1000 + 600},EPSG:27700'))
                q.raise_for_status(); f = sorted((a['properties'] for a in q.json()['features']), key=lambda a: a['date'].split('-')[::-1])
                json.dump(f[-1]['dtm_link'] if f else '', open(arq, 'w'))
            self.folhas[(cx, cy)] = json.load(open(arq))
        return self.folhas[(cx, cy)]

    def _quadrado(self, x, y):
        if self.pais == 'nz':
            # folhas de 24 x 36 km (BD32...), cada uma em 5 x 5 quadrados de 4,8 x 7,2 km
            cx, cy = np.floor((x - 988000) / 4800).astype(int), np.floor((6342000 - y) / 7200).astype(int)
        elif self.pais == 'gales':
            cx, cy = np.floor(x / 1000).astype(int), np.floor(y / 1000).astype(int)
        elif self.pais == 'fi':
            cx, cy = np.floor((x - 62000) / 6000).astype(int), np.floor((7782000 - y) / 6000).astype(int)
        elif self.pais == 'artico':
            # folhas de 100 km contadas do canto sudoeste da projeção, cada uma em 2 x 2 quadrados de 50 km
            cx, cy = np.floor((x + 4e6) / 50000).astype(int), np.floor((y + 4e6) / 50000).astype(int)
        else:
            cx, cy = np.floor(x / 10000).astype(int), np.ceil(y / 10000).astype(int)
        return cx, cy

    def _url(self, lev, cx, cy):
        if self.pais == 'fi':
            return MML + self.folhas.get((cx, cy), 'sem_folha.tif')
        if self.pais == 'gales':
            f = self._folha_gales(cx, cy); return 'https://' + f if f else None
        if self.pais == 'artico':
            f = f'{cy // 2 + 1}_{cx // 2 + 1}'; return f'{ARTICO}{f}/{f}_{cy % 2 + 1}_{cx % 2 + 1}_2m_v4.1_dem.tif'
        if self.pais == 'us':
            return f'{USGS}{lev}/TIFF/USGS_1M_{self.fuso}_x{cx}y{cy}_{lev}.tif'
        # letra dupla da linha de folhas (sem I nem O); AZ começa em y = 5982000
        L = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; f = L.index('Z') + cy // 5 - 10
        linha = L[f // 24] + L[f % 24]
        return f'{LINZ}{lev}/dem_1m/2193/{linha}{cx // 5:02d}_10000_{cy % 5 + 1:02d}{cx % 5 + 1:02d}.tiff'

    def _pagina(self, url):
        import requests, tifffile
        if url is None: return None
        if url not in self.paginas:
            s = requests.Session(); r = s.head(url, timeout=60)
            self.paginas[url] = None if r.status_code in (403, 404) else \
                tifffile.TiffFile(HttpFile(url, s, int(r.headers['Content-Length']), bloco=1 << 17)).pages[0]
        return self.paginas[url]

    def _bloco(self, url, k):
        import requests
        if (url, k) not in self.blocos:
            arq = os.path.join(self.pasta, f"{url.split('/')[-1]}_{'_'.join(url.split('/')[-6:-1])}_{k}.npy")
            if os.path.exists(arq): a = np.load(arq)
            else:
                pg = self._pagina(url); o, n = pg.dataoffsets[k], pg.databytecounts[k]
                if n == 0: a = np.full((pg.tilelength, pg.tilewidth), np.nan, np.float32)
                else:
                    q = requests.get(url, headers={'Range': f'bytes={o}-{o + n - 1}'}, timeout=120); q.raise_for_status()
                    a = np.squeeze(pg.decode(q.content, k)[0]).astype(np.float32); a[a < -500] = np.nan
                np.save(arq, a)
            self.blocos[(url, k)] = a
        return self.blocos[(url, k)]

    def _inteiro(self, url, pg):
        import requests, tifffile
        if (url, -1) not in self.blocos:
            arq = os.path.join(self.pasta, url.split('/')[-1] + '.npy')
            if not os.path.exists(arq):
                q = requests.get(url, timeout=300); q.raise_for_status()
                a = tifffile.TiffFile(io.BytesIO(q.content)).asarray().astype(np.float32); a[a < -500] = np.nan; np.save(arq, a)
            self.blocos[(url, -1)] = np.load(arq)
        return self.blocos[(url, -1)]

    def _perto(self, x, y):
        """Valor do ponto da grade mais próximo."""
        out = np.full(x.shape, np.nan)
        for lev in self.lev:
            falta = np.isnan(out)
            if not falta.any(): break
            cx, cy = self._quadrado(x, y)
            for qx, qy in {(a, b) for a, b in zip(cx[falta], cy[falta])}:
                url = self._url(lev, int(qx), int(qy)); pg = self._pagina(url)
                if pg is None: continue
                x0, y0 = pg.tags[33922].value[3:5]; m = falta & (cx == qx) & (cy == qy)
                c = np.floor((x[m] - x0) / self.passo).astype(int); r = np.floor((y0 - y[m]) / self.passo).astype(int)
                if not pg.is_tiled:   # arquivo pequeno em faixas: vem inteiro
                    a = self._inteiro(url, pg); out[m] = a[np.clip(r, 0, pg.shape[0] - 1), np.clip(c, 0, pg.shape[1] - 1)]; continue
                B = pg.tilewidth; bl = (r // B) * -(-pg.shape[1] // B) + c // B; v = np.empty(len(c))
                ks = np.unique(bl)
                with cf.ThreadPoolExecutor(8) as ex: list(ex.map(lambda k: self._bloco(url, int(k)), ks))
                for k in ks: q = bl == k; v[q] = self._bloco(url, int(k))[r[q] % B, c[q] % B]
                out[m] = v
        return out

    def alt(self, lat, lon):
        lat = np.asarray(lat, float); x, y = self.T.transform(np.asarray(lon, float), lat)
        p = self.passo; x, y = np.ravel(x) / p - 0.5, np.ravel(y) / p - 0.5
        x0, y0 = np.floor(x), np.floor(y); fx, fy = x - x0, y - y0
        h = [self._perto((x0 + a + 0.5) * p, (y0 + b + 0.5) * p) for b in (0, 1) for a in (0, 1)]
        z = (h[0] * (1 - fx) + h[1] * fx) * (1 - fy) + (h[2] * (1 - fx) + h[3] * fx) * fy - self.geoide
        return z.reshape(lat.shape)


class Proj:
    """Projeção equirretangular local (metros) em volta de um ponto. x leste, y norte."""
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        self.kx = math.radians(1) * R_TERRA * math.cos(math.radians(lat0)); self.ky = math.radians(1) * R_TERRA

    def xy(self, lat, lon):
        return (np.asarray(lon) - self.lon0) * self.kx, (np.asarray(lat) - self.lat0) * self.ky

    def ll(self, x, y):
        return self.lat0 + np.asarray(y) / self.ky, self.lon0 + np.asarray(x) / self.kx


def baixar_casas(area, caixa, pasta, versao=None):
    """Grava <pasta>/casas_<area>.json: [lon, lat, rumo (graus, do leste para o norte), comprimento,
    largura, altura ou 0] de cada construção do OpenStreetMap e das outras fontes do Overture."""
    from shapely import wkb
    from shapely.affinity import scale
    tb, versao = _ler_caixa('theme=buildings/type=building', ['geometry', 'height', 'bbox'], caixa, versao)
    casas = []
    for r in tb.to_pylist():
        g = wkb.loads(r['geometry']); c = g.centroid; k = math.cos(math.radians(c.y))
        ret = scale(g, k * 111195, 111195, origin=(c.x, c.y)).minimum_rotated_rectangle
        if ret.geom_type != 'Polygon': continue
        p = np.array(ret.exterior.coords); a, b = p[1] - p[0], p[2] - p[1]
        la, lb = np.hypot(*a), np.hypot(*b)
        if la < lb: a, la, lb = b, lb, la
        if lb < 2.5: continue
        casas.append([c.x, c.y, math.degrees(math.atan2(a[1], a[0])), la, lb, r['height'] or 0])
    with open(os.path.join(pasta, f'casas_{area}.json'), 'w') as f: json.dump(casas, f)
    print(f'{area}: {len(casas)} construções (Overture {versao})')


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


# ---------- o que cobre o chão: árvores (1 m) e satélite (10 m) ----------
COPA = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/'
SENTINEL = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'


def _janela(pagina, arq, l0, l1, c0, c1):
    """Recorte [l0:l1, c0:c1] de uma página de GeoTIFF em blocos, lendo só os blocos dele."""
    tl, tc = pagina.tilelength, pagina.tilewidth; nl, nc = pagina.shape[:2]
    out = np.zeros((l1 - l0, c1 - c0) + pagina.shape[2:], pagina.dtype); por = -(-nc // tc)
    for bl in range(max(0, l0) // tl, (min(nl, l1) - 1) // tl + 1):
        for bc in range(max(0, c0) // tc, (min(nc, c1) - 1) // tc + 1):
            k = bl * por + bc; n = pagina.databytecounts[k]
            if n == 0: continue
            arq.seek(pagina.dataoffsets[k]); d = np.asarray(pagina.decode(arq.read(n), k)[0])
            d = d.reshape((d.shape[-3], d.shape[-2]) + pagina.shape[2:]) if d.ndim > 2 else d
            a0, a1 = max(l0, bl * tl), min(l1, bl * tl + d.shape[0]); b0, b1 = max(c0, bc * tc), min(c1, bc * tc + d.shape[1])
            if a1 > a0 and b1 > b0: out[a0 - l0:a1 - l0, b0 - c0:b1 - c0] = d[a0 - bl * tl:a1 - bl * tl, b0 - bc * tc:b1 - bc * tc]
    return out


def baixar_copa(area, caixa, pasta):
    """Altura das árvores a cada 1,2 m (Meta e WRI, CHM v2) na caixa (lon0, lat0, lon1, lat1).
    Devolve (alturas em m, x0, y0, passo) em Web Mercator, a linha 0 no norte."""
    import requests, tifffile
    arq = os.path.join(pasta, f'copa_{area}.npz')
    if os.path.exists(arq): z = np.load(arq); return z['h'], float(z['x0']), float(z['y0']), float(z['passo'])
    R = 20037508.342789244; mx = lambda lo: lo / 180 * R; my = lambda la: math.asinh(math.tan(math.radians(la))) / math.pi * R
    a, b, c, d = mx(caixa[0]), my(caixa[1]), mx(caixa[2]), my(caixa[3]); lado = 2 * R / 2 ** 10; passo = None; pedacos = []
    s = requests.Session()
    for ty in range(int((R - d) // lado), int((R - b) // lado) + 1):
        for tx in range(int((a + R) // lado), int((c + R) // lado) + 1):
            q = ''.join(str(((tx >> i) & 1) + 2 * ((ty >> i) & 1)) for i in range(9, -1, -1))
            f = HttpFile(COPA + q + '.tif', s, bloco=1 << 18); p = tifffile.TiffFile(f).pages[0]; passo = lado / p.shape[0]
            x0, y0 = tx * lado - R, R - ty * lado
            c0, c1 = max(0, int((a - x0) / passo)), min(p.shape[1], int((c - x0) / passo) + 1)
            l0, l1 = max(0, int((y0 - d) / passo)), min(p.shape[0], int((y0 - b) / passo) + 1)
            if c1 > c0 and l1 > l0: pedacos.append((x0 + c0 * passo, y0 - l0 * passo, _janela(p, f, l0, l1, c0, c1).astype(np.float32)))
    X0 = min(p[0] for p in pedacos); Y0 = max(p[1] for p in pedacos)
    nc = max(round((p[0] - X0) / passo) + p[2].shape[1] for p in pedacos); nl = max(round((Y0 - p[1]) / passo) + p[2].shape[0] for p in pedacos)
    H = np.zeros((nl, nc), np.float32)
    for x, y, h in pedacos:
        j, i = round((x - X0) / passo), round((Y0 - y) / passo); H[i:i + h.shape[0], j:j + h.shape[1]] = h
    np.savez_compressed(arq, h=H, x0=X0, y0=Y0, passo=passo); print(f'copa {area}: {H.shape}, máx {H.max():.1f} m')
    return H, X0, Y0, passo


def baixar_satelite(area, cena, epsg, caixa, pasta, bandas=('blue', 'green', 'red', 'nir', 'swir16')):
    """Refletância do Sentinel-2 (10 m; o infravermelho médio tem 20 m) na caixa. Devolve
    ({banda: matriz}, x0, y0, 10) em UTM."""
    import requests, tifffile
    from pyproj import Transformer
    arq = os.path.join(pasta, f'sat_{area}.npz')
    if os.path.exists(arq):
        z = np.load(arq)
        if 'cena' not in z or str(z['cena']) == cena: return {b: z[b] for b in bandas}, float(z['x0']), float(z['y0']), 10.0   # outra cena: baixa de novo
    s = requests.Session(); nome = cena.rstrip('/').split('/')[-1]; J = s.get(SENTINEL + cena + nome + '.json').json()
    P = Transformer.from_crs(4326, epsg, always_xy=True); px, py = P.transform([caixa[0], caixa[2], caixa[0], caixa[2]], [caixa[1], caixa[3], caixa[3], caixa[1]])
    antigo = dict(blue='B02', green='B03', red='B04', nir='B08', swir16='B11'); out = {}
    for b in bandas:
        T = J['assets'].get(b) or J['assets'][antigo[b]]; g = T['proj:transform']; X0, Y0, res = g[2], g[5], g[0]
        f = HttpFile(SENTINEL + cena + T['href'].split('/')[-1], s, bloco=1 << 18); p = tifffile.TiffFile(f).pages[0]
        c0, l0 = int((min(px) - X0) // 20 * (20 / res)), int((Y0 - max(py)) // 20 * (20 / res))
        n = int((max(px) - min(px)) // 20 + 2) * int(20 / res); m = int((max(py) - min(py)) // 20 + 2) * int(20 / res)
        v = _janela(p, f, l0, l0 + m, c0, c0 + n).astype(np.float32)
        if res > 10: v = np.repeat(np.repeat(v, 2, 0), 2, 1)
        desl = 0 if J['properties'].get('earthsearch:boa_offset_applied', True) else 1000
        out[b] = np.clip((v - desl) / 1e4, 0, 1)
        x0, y0 = X0 + c0 * res, Y0 - l0 * res
    np.savez_compressed(arq, x0=x0, y0=y0, cena=cena, **out); print(f'satélite {area}: {out["red"].shape}')
    return out, x0, y0, 10.0
