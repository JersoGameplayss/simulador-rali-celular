"""
Relevo de perto para a estrada em que não existe laser aberto (Fafe, em Portugal, e Vargåsen, na Suécia).

O Copernicus de 30 m dá os morros, as subidas e até as duas cristas dos saltos, no lugar certo.
O que ele não mostra (o barranco de um ou dos dois lados, a pista afundada por anos de rali, o
chão irregular da serra) é modelado aqui a partir das fotos e dos vídeos do trecho. Ou seja: o
relevo é medido, o acabamento da beira da pista é estimado.

Em Vargåsen a mata cobre quase tudo, e o satélite mede a copa em vez do chão (`mata`): ver `_sem_mata`.

A classe responde às mesmas perguntas que a `Laser` do geo.py (altura em qualquer ponto), e por
isso o estagio_real.py e o relevo_laser.py usam uma no lugar da outra.
"""
import math, os
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, spline_filter

PASSO_B = 10.0      # m da malha do chão liso
FOLGA = 1500.0      # m além da estrada em que o chão é o modelado


def _acaso(ix, iy, s):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + s * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967295.0 * 2 - 1


def ruido(x, y, s):
    """Ruído de valor em duas dimensões, contínuo, de -1 a 1."""
    x, y = np.asarray(x, float), np.asarray(y, float); ix, iy = np.floor(x), np.floor(y); fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy); a, b, c, d = (_acaso(ix + i, iy + j, s) for j in (0, 1) for i in (0, 1))
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def degrau(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Modelado:
    passo = 1.0

    def __init__(self, area, cfg, proj, dem, pasta, x, y):
        """x, y: a estrada, em metros da projeção local."""
        from scipy.spatial import cKDTree
        self.proj, self.dem, self.cfg = proj, dem, cfg['modelo']; x, y = np.asarray(x), np.asarray(y)
        self.estrada = cKDTree(np.stack([x, y], 1)[::2]); self.meia = cfg['largura'] / 2
        self.x0, self.y1 = math.floor(x.min() - FOLGA), math.ceil(y.max() + FOLGA)
        nx, ny = int((x.max() + FOLGA - self.x0) / PASSO_B) + 1, int((self.y1 - y.min() + FOLGA) / PASSO_B) + 1
        E, N = np.meshgrid(self.x0 + PASSO_B * np.arange(nx), self.y1 - PASSO_B * np.arange(ny)); la, lo = proj.ll(E, N)
        B = self._sem_mata(area, pasta, E, N) if 'mata' in self.cfg else dem.alt(la, lo)
        # Onde a mata alta já existia quando o satélite mediu, ele viu a copa e não o chão: ali ela sai do relevo.
        # (`copa`: lugar, raio em m e que parte da altura da copa descontar.)
        for la0, lo0, raio, parte in self.cfg.get('copa', []):
            cx, cy = proj.xy(la0, lo0); d = np.hypot(E - cx, N - cy)
            B = B - self._copa(area, pasta, la, lo) * parte * (1 - degrau(0.75 * raio, raio, d))
        self.B = spline_filter(gaussian_filter(B, 1.7, mode='nearest'), order=3); self.eleva = None
        if any('perfil' in sj for sj in self.cfg.get('saltos', [])): z0 = np.zeros(len(x)); self.perfil(x, y, z0, z0, conta=False)

    def _sem_mata(self, area, pasta, E, N):
        """O chão debaixo da mata fechada. Dois relevos de satélite, feitos de jeitos diferentes, medem cada um uma parte
        da altura das árvores: o ArcticDEM (estereoscopia) quase toda, o Copernicus (radar) pouco mais da metade. As
        partes saem da própria área: é o que faz os degraus das beiras dos talhões sumirem do relevo. Tirada de cada um
        a sua parte da copa, os dois concordam em 2 a 3 m; vale a média, e onde discordam mais (um talhão cortado
        entre uma medida e a outra) vai para o mais baixo, porque árvore só soma altura."""
        from geo import Laser
        M = self.cfg['mata']; la, lo = self.proj.ll(E, N); H = self._copa(area, pasta, la, lo); L = Laser('artico', ['v4.1'], pasta, None, M['geoide'])
        A = np.median([L.alt(*self.proj.ll(E + a, N + b)) for a in (-4, 0, 4) for b in (-4, 0, 4)], axis=0)
        A = gaussian_filter(A, 1.2) - M['artico'] * gaussian_filter(H, 1.6); C = self.dem.alt(la, lo) - M['copernicus'] * gaussian_filter(H, 3.0)
        dif = A - C; dif -= np.median(dif); print(f'  chão sem a mata: os dois relevos diferem em {np.std(gaussian_filter(dif, 2)):.1f} m (desvio, a cada 40 m)')
        return C + dif / 2 - np.maximum(np.abs(dif) - 2, 0) / 2

    def _copa(self, area, pasta, la, lo):
        """Altura média das árvores (m) em volta de cada ponto, no mapa de copa de 1,2 m."""
        from geo import baixar_copa
        H, X0, Y0, p = baixar_copa(area + '_larga', (float(lo.min()), float(la.min()), float(lo.max()), float(la.max())), pasta)
        k = 12; nl, nc = H.shape[0] // k, H.shape[1] // k; C = gaussian_filter(H[:nl * k, :nc * k].reshape(nl, k, nc, k).mean((1, 3)), 1.2); R = 20037508.342789244
        li = (Y0 - np.arcsinh(np.tan(np.radians(la))) / math.pi * R) / p / k - 0.5; co = (lo / 180 * R - X0) / p / k - 0.5
        return map_coordinates(C, [li, co], order=1, mode='nearest')

    def chao(self, x, y):
        """O morro, sem a estrada: o satélite alisado e uma ondulação larga que ele não resolve."""
        c = [(self.y1 - np.asarray(y)) / PASSO_B, (np.asarray(x) - self.x0) / PASSO_B]
        return map_coordinates(self.B, c, order=3, mode='nearest', prefilter=False) + self.cfg.get('ondas', 0.8) * ruido(np.asarray(x) / 74, np.asarray(y) / 74, 5)

    def alt(self, la, lo):
        """Chão da serra (m): o morro com moitas de terra, lajes e buracos. A irregularidade nasce na beira da pista."""
        x, y = self.proj.xy(la, lo); d = self.estrada.query(np.stack([np.ravel(x), np.ravel(y)], 1))[0].reshape(np.shape(x)) - self.meia
        miudo = 0.42 * ruido(x / 31, y / 31, 6) + 0.27 * ruido(x / 13.5, y / 13.5, 7) + 0.15 * ruido(x / 6.2, y / 6.2, 8)
        return self.chao(x, y) + self._monte(x, y) + self.cfg.get('miudo', 1.0) * miudo * degrau(0.3, 6, d) * (1 - degrau(45, 110, d))

    def _monte(self, x, y):
        """Onde a crista de um salto foi levantada, o chão dos dois lados sobe junto (inteiro até 25 m, nada a 80 m)."""
        if self.eleva is None: return 0.0
        d, k = self.estrada.query(np.stack([np.ravel(x), np.ravel(y)], 1)); h = self.eleva[::2][k] * (1 - degrau(25, 80, d)); return h.reshape(np.shape(x))

    def longe(self, la, lo, H):
        """Troca as alturas H da grade grande pelo chão modelado, com a emenda suave nos últimos 400 m."""
        x, y = self.proj.xy(la, lo); ny, nx = self.B.shape
        fora = np.maximum.reduce([self.x0 - x, x - (self.x0 + PASSO_B * (nx - 1)), y - self.y1, (self.y1 - PASSO_B * (ny - 1)) - y])
        w = degrau(0, 400, -fora); return np.where(w > 0, (self.chao(x, y) + self._monte(x, y)) * w + H * (1 - w), H)

    def perfil(self, X, Y, kap, asfalto, conta=True):
        """Altura no eixo e inclinação lateral da pista. asfalto: 0 a 1 em cada metro (ali a pista é rente ao chão)."""
        from estagio_real import tirar_degraus, limitar_vertical
        n = len(X); s = np.arange(n); z = gaussian_filter1d(self.chao(X, Y), self.cfg.get('liso', 14), mode='nearest')
        # pista afundada (m): quase sempre um pouco, às vezes quase nada, em alguns trechos um corredor
        base, varia = self.cfg.get('afundado', (0.55, 1.0)); af = base + varia * (0.75 * ruido(s / 83, np.zeros(n), 11) + 0.45 * ruido(s / 37, np.zeros(n), 12))
        self.afundado = np.clip(af, -0.35, 1.9) * (1 - asfalto)
        for sj in self.cfg.get('saltos', []):       # nos saltos há barranco dos dois lados: é onde o público fica
            j = self._estacao(X, Y, sj); w = degrau(-130, -85, s - j) * (1 - degrau(70, 120, s - j)); self.afundado = self.afundado * (1 - w) + sj['barranco'] * w
        self.afundado = gaussian_filter1d(self.afundado, 6, mode='nearest'); z = z - self.afundado
        # o sobe e desce curto de estrada de terra
        z = z + (0.13 * ruido(s / 27, np.zeros(n), 13) + 0.07 * ruido(s / 14, np.zeros(n), 14)) * (1 - 0.7 * asfalto)
        z = gaussian_filter1d(z, 4, mode='nearest')
        z = limitar_vertical(tirar_degraus(z, self.cfg.get('rampa', 0.15), 0.5), crista=1 / 90, vale=1 / 70)
        # crista dos saltos: o satélite a mostra no lugar, mas arredondada por 30 m de malha. As duas rampas saem do
        # próprio relevo, de `antes` e `depois` metros até a crista, `alto` metros acima da arredondada; o `raio` as liga.
        # Com `perfil` as rampas passam pelos pontos [distância à crista, metros acima do relevo], e o chão em volta sobe junto
        self.saltos, antes = [], z.copy()
        for sj in self.cfg.get('saltos', []):
            j = self._estacao(X, Y, sj); self.saltos.append(j); d = (s - j).astype(float); r = sj['raio']
            pts = sj.get('perfil') or [(-sj['antes'], 0), (0, sj['alto']), (sj['depois'], 0)]; no = [p for p, _ in pts]; h = [z[j + p] + e for p, e in pts]; c = no.index(0); topo = h[c]
            sobe, desce = (topo - h[c - 1]) / -no[c - 1], (topo - h[c + 1]) / no[c + 1]; T = r * (sobe + desce) / 2; arco = np.abs(d) < T
            v = np.interp(d, no, h); v[arco] = topo + sobe * d[arco] - (d[arco] + T) ** 2 / (2 * r)
            z = np.where((d >= no[0]) & (d <= no[-1]), v, z); pe = np.max([np.exp(-((d - p) / 9) ** 2) for p in no if p], axis=0)
            z = z * (1 - pe) + gaussian_filter1d(z, 6, mode='nearest') * pe          # os pés das rampas sem quina
            if conta: print(f'  salto na estação {j}: sobe {100 * sobe:.1f}%, desce {100 * desce:.1f}%, raio {r} m, {topo - antes[j]:.1f} m acima do relevo')
        if any('perfil' in sj for sj in self.cfg.get('saltos', [])): self.eleva = gaussian_filter1d(z - antes, 4, mode='nearest')
        return z, np.clip(gaussian_filter1d(kap, 8, mode='nearest') * 4.0, -0.055, 0.055) * (1 - 0.4 * asfalto)

    def _estacao(self, X, Y, sj):
        x, y = self.proj.xy(*sj['lugar']); return int(np.hypot(X - x, Y - y).argmin())

    def beira(self, rel, est, lado, ofs):
        """A subida do barranco: em pé em alguns trechos, deitada em outros, com um rego raso no pé do lado do morro.
        rel: altura do chão sobre a pista em cada estação e distância do eixo."""
        s = est[:, None].astype(float); q = 21 if lado > 0 else 31; o = ofs[None, :] - self.meia
        larg = 0.7 + 3.6 * degrau(-0.35, 0.75, ruido(s / 58, np.zeros_like(s), q)); sobe = degrau(0.15, 0.15 + larg, o)
        rego = 0.2 * degrau(0.1, 0.6, ruido(s / 91, np.zeros_like(s), q + 1)) * np.exp(-((o - 0.9) / 0.55) ** 2) * degrau(0.2, 0.8, rel)
        return rel * sobe - rego
