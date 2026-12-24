"""Gera a malha do Lancia Delta HF Integrale Evoluzione para o jogo (js/malha_delta.js).

Passos: campo de distância (forma.py) -> marching cubes a 1 cm -> recorte exato
dos vidros e do fundo escuro dos rebaixos (faróis, grade e bocas do para-choque)
pelas curvas de nível dos campos de cada peça -> redução por quádricas, peça por
peça, sem mexer nas bordas entre elas (as emendas continuam fechadas) -> normais
com quinas vivas acima de 40 graus -> UV por vistas planas (lados, topo, frente,
traseira e aerofólio) -> oclusão de ambiente pelo próprio campo -> base64 no mesmo
formato da malha do Impreza.

Uso: python gerar.py [saida.js] [previa.json]
Precisa de numpy, scikit-image e pyfqmr.
"""
import base64
import json
import sys
import time

import numpy as np
import pyfqmr
from skimage.measure import marching_cubes

import forma

H = 0.010
X0, X1 = forma.TRAS - 0.05, forma.FRENTE + 0.05
Y0, Y1 = 0.10, forma.TOPO + 0.04
Z0, Z1 = -0.99, 0.99

ALVO = {'corpo': 36000, 'vidros': 1600}
ROTULOS = ['corpo', 'vidros', 'fundo']

# ---------- atlas da pintura (2048 x 2048) ----------
ATLAS = 2048
S_LADO, S_TOPO, S_PONTA, S_ASA = 385.0, 340.0, 300.0, 500.0
X_LADO, Y_LADO = 0.80, 1.55          # canto de cima e da frente das vistas de lado
X_TOPO = -3.25                        # traseira da vista de cima
Y_FRENTE, Y_TRAS = 0.90, 1.40         # alto das vistas de frente e de trás
Z_ASA_UV = 0.666                      # meia largura das vistas das duas faces do aerofólio
REGIOES = {   # px: [col0, lin0, col1, lin1] (para a pintura)
    'esq': [0, 0, 1760, 520], 'dir': [0, 520, 1760, 1040], 'topo': [0, 1040, 1496, 1706],
    'frente': [0, 1712, 588, 1922], 'tras': [600, 1712, 1188, 2042],
    'asa': [1200, 1712, 1866, 1812], 'asa2': [1200, 1814, 1866, 1914],   # face de cima (vista da frente) e de baixo (vista de trás)
}


def mapa_uv(regiao, X, Y, Z):
    """Coluna e linha no atlas (px) para um ponto da carroceria vista de um lado."""
    Zc = np.clip(Z, -0.98, 0.98)
    if regiao == 'esq':
        c, l = (X_LADO - X) * S_LADO, (Y_LADO - np.clip(Y, 0.20, Y_LADO)) * S_LADO
    elif regiao == 'dir':
        c, l = (X - X_LADO) * S_LADO + 1760, 520 + (Y_LADO - np.clip(Y, 0.20, Y_LADO)) * S_LADO
    elif regiao == 'topo':
        c, l = (X - X_TOPO) * S_TOPO, 1040 + (Zc + 0.98) * S_TOPO
    elif regiao == 'frente':
        c, l = (0.98 - Zc) * S_PONTA, 1712 + (Y_FRENTE - np.clip(Y, 0.20, Y_FRENTE)) * S_PONTA
    elif regiao == 'tras':
        c, l = 600 + (Zc + 0.98) * S_PONTA, 1712 + (Y_TRAS - np.clip(Y, 0.30, Y_TRAS)) * S_PONTA
    else:   # faces do aerofólio, desdobradas pela corda: a ponta de trás fica em cima no atlas
        s = np.clip((X - forma.ASA_P0[0]) * forma.ASA_U[0] + (Y - forma.ASA_P0[1]) * forma.ASA_U[1], 0.0, 0.20)
        za = np.clip(Z, -Z_ASA_UV, Z_ASA_UV)
        if regiao == 'asa':     # de cima, lida pela frente do carro
            c, l = 1200 + (Z_ASA_UV - za) * S_ASA, 1712 + (0.20 - s) * S_ASA
        else:                   # de baixo, lida por trás
            c, l = 1200 + (za + Z_ASA_UV) * S_ASA, 1814 + (0.20 - s) * S_ASA
    return c, l


def campo_grade(com_asa=True):
    xs = np.arange(X0, X1 + H, H)
    ys = np.arange(Y0, Y1 + H, H)
    zs = np.arange(Z0, Z1 + H, H)
    vol = np.empty((len(xs), len(ys), len(zs)), dtype=np.float32)
    y = ys[None, :, None]
    z = zs[None, None, :]
    for i in range(0, len(xs), 16):
        vol[i:i + 16] = forma.carroceria(xs[i:i + 16][:, None, None], y, z, com_asa=com_asa)
    return xs, ys, zs, vol


def superficie(alvo=260000):
    """Marching cubes a 1 cm, sem triângulos degenerados, já reduzida a ~260 mil
    triângulos (malha fechada: a redução não tem bordas para respeitar)."""
    xs, ys, zs, vol = campo_grade()
    v, f, _, _ = marching_cubes(vol, level=0.0)
    # vértice a menos de 1 mm de um nó da grade vai para o nó: some a fileira de
    # triângulos-agulha que aparece quando um plano corre quase em diagonal na grade
    # (planos inclinados como o para-brisa e a tampa)
    v = v.astype(np.float64)
    r = np.round(v)
    v = np.where(np.abs(v - r) < 0.1, r, v)
    v = v * H + np.array([xs[0], ys[0], zs[0]])
    v, f = soldar(v, f.astype(np.int64), 1e6)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    v, f = limpar(v, f)
    s = pyfqmr.Simplify()
    s.setMesh(v, f)
    s.simplify_mesh(target_count=int(alvo), aggressiveness=5, preserve_border=False, verbose=False)
    vv, ff, _ = s.getMesh()
    return np.asarray(vv, np.float64), np.ascontiguousarray(np.asarray(ff, np.int64))


def cortar(v, f, s):
    """Corta os triângulos pela curva s = 0 (s nos vértices, interpolação linear).
    Devolve vértices e triângulos novos; cada triângulo fica todo de um lado."""
    s = np.where(np.abs(s) < 1e-9, 1e-9, s)
    dentro = s < 0
    n_in = dentro[f].sum(1)
    inteiros = f[(n_in == 0) | (n_in == 3)]
    mist = f[(n_in == 1) | (n_in == 2)]
    if len(mist) == 0:
        return v, f
    di = dentro[mist]
    # vértice solitário: o que difere dos outros dois
    sol = np.where(di.sum(1) == 1, np.argmax(di, 1), np.argmin(di, 1))
    idx = np.arange(len(mist))
    l = mist[idx, sol]
    p = mist[idx, (sol + 1) % 3]
    q = mist[idx, (sol + 2) % 3]
    # pontos nas arestas l-p e l-q, sem repetir entre triângulos vizinhos
    arestas = np.concatenate([np.stack([l, p], 1), np.stack([l, q], 1)])
    chave = np.sort(arestas, 1)
    uniq, inv = np.unique(chave, axis=0, return_inverse=True)
    inv = inv.ravel()
    a, b = uniq[:, 0], uniq[:, 1]
    t = s[a] / (s[a] - s[b])
    novos = v[a] + (v[b] - v[a]) * t[:, None]
    # ponto de corte colado num vértice: usa o próprio vértice (evita triângulos sem área)
    ids = len(v) + np.arange(len(uniq))
    ids = np.where(t < 0.08, a, np.where(t > 0.92, b, ids))
    x1 = ids[inv[:len(mist)]]
    x2 = ids[inv[len(mist):]]
    tris = np.concatenate([np.stack([l, x1, x2], 1), np.stack([x1, p, q], 1), np.stack([x1, q, x2], 1)])
    ok = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])
    return np.concatenate([v, novos]), np.concatenate([inteiros, tris[ok]])


def normais_face(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    area = np.linalg.norm(n, axis=1)
    return n / np.maximum(area, 1e-20)[:, None], area * 0.5


def rotular(v, f):
    c = v[f].mean(1)
    n, _ = normais_face(v, f)
    x, y, z = c[:, 0], c[:, 1], c[:, 2]
    r = np.zeros(len(f), np.int64)
    r[forma.fundo(x, y, z, n) | (forma.escuro(x, y, z) < 0)] = 2
    r[forma.vidro(x, y, z) < 0] = 1
    return r


def limpar(v, f):
    usados = np.unique(f)
    novo = -np.ones(len(v), np.int64)
    novo[usados] = np.arange(len(usados))
    return v[usados], novo[f]


def reduzir(v, f, alvo):
    v, f = limpar(v, f)
    if len(f) <= alvo:
        return v, f
    s = pyfqmr.Simplify()
    s.setMesh(v, f)
    s.simplify_mesh(target_count=int(alvo), aggressiveness=5, preserve_border=True, verbose=False)
    vv, ff, _ = s.getMesh()
    return np.asarray(vv, np.float64), np.asarray(ff, np.int64)


def soldar(v, f, escala=1e6):
    """Junta vértices na mesma posição (as bordas preservadas ficam idênticas)."""
    q = np.round(v * escala).astype(np.int64)
    _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return v[idx], inv.ravel()[f]


def normais_quina(v, f, graus=40.0):
    """Normal por canto de triângulo: média (por área) das faces vizinhas no mesmo
    vértice cuja normal difere menos que `graus` da face."""
    nf, area = normais_face(v, f)
    nv = len(v)
    cantos_v = f.ravel()
    cantos_f = np.repeat(np.arange(len(f)), 3)
    ordem = np.argsort(cantos_v, kind='stable')
    vs, fs = cantos_v[ordem], cantos_f[ordem]
    inicio = np.searchsorted(vs, np.arange(nv))
    fim = np.searchsorted(vs, np.arange(nv), side='right')
    val = fim - inicio
    # pares (canto, face vizinha)
    rep = val[cantos_v]
    c_idx = np.repeat(np.arange(len(cantos_v)), rep)
    desloc = np.arange(len(c_idx)) - np.repeat(np.cumsum(rep) - rep, rep)
    viz = fs[inicio[cantos_v][c_idx] + desloc]
    dots = np.einsum('ij,ij->i', nf[cantos_f[c_idx]], nf[viz])
    ok = dots >= np.cos(np.radians(graus))
    soma = np.zeros((len(cantos_v), 3))
    np.add.at(soma, c_idx[ok], nf[viz[ok]] * area[viz[ok], None])
    soma /= np.maximum(np.linalg.norm(soma, axis=1), 1e-20)[:, None]
    return soma.reshape(len(f), 3, 3), nf


def gradiente(p, h=0.002):
    """Normal exata do campo de distância (diferenças centrais)."""
    g = np.zeros_like(p)
    for k in range(3):
        d = np.zeros(3)
        d[k] = h
        a, b = p + d, p - d
        g[:, k] = forma.carroceria(a[:, 0], a[:, 1], a[:, 2]) - forma.carroceria(b[:, 0], b[:, 1], b[:, 2])
    return g / np.maximum(np.linalg.norm(g, axis=1), 1e-12)[:, None]


def oclusao(p, n):
    """Oclusão de ambiente pelo campo de distância (carroceria + chão)."""
    occ = np.zeros(len(p))
    peso = 1.0
    for d in (0.015, 0.04, 0.08, 0.14, 0.24, 0.38):
        q = p + n * d
        sd = np.minimum(forma.carroceria(q[:, 0], q[:, 1], q[:, 2]), q[:, 1] + 0.12)
        occ += peso * np.maximum(0, d - sd) / d
        peso *= 0.62
    return np.clip(1.0 - 0.40 * occ, 0.30, 1.0)


def regiao_da_face(nf, cen):
    ax, ay, az = np.abs(nf[:, 0]), np.abs(nf[:, 1]), np.abs(nf[:, 2])
    reg = np.where(nf[:, 0] > 0, 3, 4)                        # frente / traseira
    reg = np.where((ay >= ax) & (ay >= az * 0.95), 2, reg)    # topo (e baixo)
    reg = np.where((az > ay * 1.05) & (az >= ax * 0.95), np.where(nf[:, 2] < 0, 0, 1), reg)  # lados
    # o aerofólio tem região própria para cada face: a de cima (olha para a frente) e a de baixo (olha para trás)
    x, y, z = cen[:, 0], cen[:, 1], cen[:, 2]
    na_asa = (forma.asa(x, y, z) < 0.010) & (reg >= 2) & (y > forma.ASA_P0[1] - 0.012)
    de_cima = nf[:, 0] * forma.ASA_U[1] - nf[:, 1] * forma.ASA_U[0] >= 0      # normal da face de cima: (0,669; 0,743)
    return np.where(na_asa, np.where(de_cima, 5, 6), reg)


NOMES_REG = ['esq', 'dir', 'topo', 'frente', 'tras', 'asa', 'asa2']


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def contorno_na_planta(y, xc, zc, a0, a1, n):
    """Pontos [x, z] da casca (sem os vãos) num corte horizontal, achados em raios que saem de
    (xc, zc): do ângulo a0 ao a1 em graus, 0 para a frente e 90 para o lado."""
    pts = []
    ts = np.linspace(0.0, 0.45, 451)
    for a in np.linspace(a0, a1, n):
        dx, dz = np.cos(np.radians(a)), np.sin(np.radians(a))
        d = forma.carroceria(xc + ts * dx, np.full_like(ts, y), zc + ts * dz, com_asa=False, com_rebaixos=False)
        k = int(np.argmax(d > 0))
        if k == 0:
            continue
        tt = ts[k - 1] + (ts[k] - ts[k - 1]) * (-d[k - 1]) / (d[k] - d[k - 1])
        pts.append([round(float(xc + tt * dx), 4), round(float(zc + tt * dz), 4)])
    return pts


def exportar_peca(v, f, ncanto, nf, cor_v, com_uv, cor_base):
    """Desdobra os vértices por (vértice, normal, região do UV) e empacota."""
    cantos_v = f.ravel()
    nc = ncanto.reshape(-1, 3)
    if com_uv:
        reg = np.repeat(regiao_da_face(nf, v[f].mean(1)), 3)
    else:
        reg = np.zeros(len(cantos_v), np.int64)
    qn = np.round(nc * 127).astype(np.int64)
    chave = np.stack([cantos_v, qn[:, 0], qn[:, 1], qn[:, 2], reg], 1)
    uniq, idx, inv = np.unique(chave, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    pv = v[uniq[:, 0]]
    nv = nc[idx]
    nv /= np.maximum(np.linalg.norm(nv, axis=1), 1e-9)[:, None]
    d = {
        'p': b64(np.round(pv * 8000).astype(np.int16)),
        'n': b64(np.clip(np.round(nv * 127), -127, 127).astype(np.int8)),
        'i': b64(inv.astype(np.uint16)),
    }
    assert len(pv) < 65536, len(pv)
    if com_uv:
        uv = np.zeros((len(pv), 2))
        rr = uniq[:, 4]
        for k, nome in enumerate(NOMES_REG):
            m = rr == k
            if m.any():
                c, l = mapa_uv(nome, pv[m, 0], pv[m, 1], pv[m, 2])
                uv[m, 0] = c / ATLAS
                uv[m, 1] = 1 - l / ATLAS
        d['uv'] = b64(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16))
    cor = np.clip(np.asarray(cor_base)[None, :] * cor_v[uniq[:, 0], None], 0, 1)
    d['c'] = b64(np.round(255 * cor ** (1 / 2.2)).astype(np.uint8))
    return d, len(pv), len(inv) // 3


def main():
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../js/malha_delta.js'
    previa = sys.argv[2] if len(sys.argv) > 2 else None
    t0 = time.time()
    v, f = superficie()
    print(f'marching cubes: {len(v)} vértices, {len(f)} triângulos ({time.time() - t0:.1f} s)')
    for nome, fn in (('vidro', forma.vidro), ('escuro', forma.escuro)):
        v, f = cortar(v, f, fn(v[:, 0], v[:, 1], v[:, 2]))
    print(f'recortes: {len(f)} triângulos ({time.time() - t0:.1f} s)')
    r = rotular(v, f)
    grupos = {'corpo': f[r == 0], 'fundo': f[r == 2], 'vidros': f[r == 1]}
    alvos = {'corpo': ALVO['corpo'] * 0.74, 'fundo': ALVO['corpo'] * 0.26, 'vidros': ALVO['vidros']}
    pv, pf = [], []
    base = 0
    for nome, ff in grupos.items():
        vv, fr = reduzir(v, ff, alvos[nome])
        print(f'  {nome}: {len(ff)} -> {len(fr)} triângulos')
        pv.append(vv)
        pf.append(fr + base)
        base += len(vv)
    v2, f2 = soldar(np.concatenate(pv), np.concatenate(pf))
    r2 = rotular(v2, f2)
    ncanto, nf = normais_quina(v2, f2)
    # onde a superfície é lisa, a normal exata do campo (as faces da malha reduzida são
    # compridas e a média delas ondulava nas portas); nas quinas fica a das faces
    grad = gradiente(v2)
    gc = grad[f2]
    perto = np.einsum('ijk,ijk->ij', gc, ncanto) > np.cos(np.radians(22))
    ncanto = np.where(perto[..., None], gc, ncanto)
    ao = oclusao(v2, grad)
    print(f'total: {len(v2)} vértices, {len(f2)} triângulos ({time.time() - t0:.1f} s)')
    bases = {'corpo': (1, 1, 1), 'vidros': (1, 1, 1), 'fundo': (0.075, 0.076, 0.08)}
    partes = {}
    for k, nome in enumerate(ROTULOS):
        m = r2 == k
        if not m.any():
            continue
        d, nv_, nt = exportar_peca(v2, f2[m], ncanto[m], nf[m], ao, nome == 'corpo', bases[nome])
        partes[nome] = d
        print(f'  exporta {nome}: {nv_} vértices, {nt} triângulos')
    # medidas para as peças montadas no jogo (js/modelo_delta.js e js/cabine_delta.js)
    F = forma
    canto_pch = contorno_na_planta((F.BOCA_LADO[2] + F.BOCA_LADO[3]) / 2, 0.58, 0.60, -8, 122, 44)
    xs_e = [round(-0.30 - 0.05 * i, 2) for i in range(56)]
    medidas = dict(
        dy=F.DY, frente=F.FRENTE, tras=F.TRAS, teto=F.TETO, cintura=F.CINTURA,
        bico=dict(x=F.X_BICO, incl=F.INCL_BICO * 0.18 / (F.Y_BICO[1] - F.Y_BICO[0]), y=F.Y_BICO, recuo=F.RECUO_BICO, zRecuo=0.80),
        pch=dict(recuo=F.RECUO_PCH, zRecuo=0.80, y=F.Y_PCH), painel=dict(x=F.X_PAINEL, recuo=0.030, zRecuo=0.80, exp=2.5), pcht=dict(recuo=0.034, y=F.Y_PCHT),
        farol=F.FAROL, grade=F.GRADE, boca=F.BOCA, grelha=F.GRELHA, bocaLado=F.BOCA_LADO, telaCanto=F.TELA_CANTO, placaT=F.PLACA_T,
        fundos=dict(farol=F.FUNDO_FAROL, grade=F.FUNDO_GRADE, boca=F.FUNDO_BOCA, grelha=F.FUNDO_GRELHA, lado=F.FUNDO_LADO, tela=F.FUNDO_TELA, placa=F.FUNDO_PLACA),
        lanterna=F.LANTERNA, saltoLanterna=F.SALTO_LANTERNA, saidaPlf=dict(x=F.X_FIM_PLF, y=F.SAIDA_PLF),
        largPl=F.LARG_PL, largPlf=F.LARG_PLF, largPorta=F.LARG_PORTA, zVinco=F.Z_VINCO,
        afina=dict(x=F.X_AFINA, zPch=F.Z_CANTO_PCH, zBico=F.Z_CANTO_BICO),
        # contorno do canto do para-choque na planta ([x, z] da face até a lateral), na altura do pisca
        cantoPch=canto_pch,
        arcos=dict(x=F.X_ARCO, y=F.Y_ARCO, r=F.R_ARCO), porta=F.X_PORTA,
        parabrisa=dict(p0=[F.X_PB[0], F.Y_PB[0]], p1=[F.X_PB[1], F.Y_PB[1]], recuo=F.RECUO_PB, zRecuo=F.Z_RECUO, moldura=F.PARABRISA),
        tampa=dict(p0=[F.X_TAMPA[0], F.Y_TAMPA[0]], p1=[F.X_TAMPA[1], F.Y_TAMPA[1]], vidro=F.VIDRO_TRAS),
        asa=dict(z=F.Z_ASA, lamina=F.LAMINA, p0=F.ASA_P0, u=F.ASA_U, corda=F.ASA_CORDA),
        janelaPorta=F.JANELA_PORTA, janelaTras=F.JANELA_TRAS,
        # alto do capô (meio e vinco) e a beira de fora do para-lama, de 5 em 5 cm a partir do bico
        capo=dict(x=[round(0.65 - 0.05 * i, 2) for i in range(22)],
                  meio=[round(float(F.topo_capo(np.float64(0.65 - 0.05 * i), np.float64(0.0))), 4) for i in range(22)],
                  vinco=[round(float(F.VINCO(0.65 - 0.05 * i)), 4) for i in range(22)]),
        # meia largura da estufa: base(X) na cintura, caindo para dentro até o teto (ver meia_largura_estufa)
        estufa=dict(x=xs_e, base=[round(float(F.BASE_ESTUFA(x)), 4) for x in xs_e],
                    cintura=F.CINTURA, teto=F.TETO, a=F.QUEDA_ESTUFA[0], b=F.QUEDA_ESTUFA[1], abaulado=F.ABAULADO_TETO),
    )
    with open(saida, 'w') as arq:
        arq.write('// Malha do Lancia Delta HF Integrale Evoluzione gerada por ferramentas/modelo_delta/gerar.py\n')
        arq.write('// (campo de distância -> marching cubes -> redução). Posições em 1/8000 m no perfil do carro.\n')
        arq.write('export const PARTES_DELTA = ' + json.dumps(partes, separators=(',', ':')) + ';\n')
        arq.write('// Medidas de forma.py para as peças montadas no jogo: faróis, grade, bocas, lanternas, vidros\n')
        arq.write('export const MEDIDAS_DELTA = ' + json.dumps(medidas, separators=(',', ':')) + ';\n')
    print('ok', saida, f'({time.time() - t0:.1f} s)')
    if previa:
        cores = np.array([[0.93, 0.93, 0.92], [0.15, 0.25, 0.35], [0.08, 0.08, 0.09]])
        # previa sem desdobrar: cor por vértice do rótulo da primeira face
        cv = np.ones((len(v2), 3))
        cv[f2[:, 0]] = cores[r2]
        cv[f2[:, 1]] = cores[r2]
        cv[f2[:, 2]] = cores[r2]
        cv *= ao[:, None]
        json.dump({'p': np.round(v2, 4).ravel().tolist(), 'i': f2.ravel().tolist(), 'c': np.round(cv, 3).ravel().tolist()}, open(previa, 'w'))


if __name__ == '__main__':
    main()
