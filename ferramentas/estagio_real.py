"""
Monta um estágio do jogo a partir de uma estrada de verdade.

Fontes (as duas abertas, com atribuição):
  - traçado: OpenStreetMap, lido do Overture Maps (tema transportation), © colaboradores
    do OpenStreetMap, ODbL 1.0
  - relevo: Copernicus DEM GLO-30 (30 m), © DLR e.V. 2010-2014 e © Airbus Defence and
    Space GmbH 2014-2018, fornecido pelo programa COPERNICUS da União Europeia e da ESA

  - relevo a laser de 1 m (só o chão, sem árvores): LINZ e conselhos regionais da Nova
    Zelândia, CC BY 4.0; USGS 3DEP, domínio público
  - relevo a laser do País de Gales (1 m): Welsh Government, DataMapWales, OGL v3.0
  - relevo a laser da Finlândia (2 m): Maanmittauslaitos, pelo espelho do Paituli (CSC), CC BY 4.0
  - relevo da Islândia (2 m, por satélite): ArcticDEM v4.1, Polar Geospatial Center, CC BY 4.0

Uso (precisa de requests, numpy, scipy, pyarrow, shapely, tifffile, imagecodecs, pyproj):
  python ferramentas/estagio_real.py loutraki elatia cwmbiga bidno ouninpohja condor whaanga motu pikes fafe djupavatn
  python ferramentas/estagio_real.py --casas bidno    (só põe as construções num estágio pronto)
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
from geo import DEM, Proj, carregar, grafo, baixar_vias, baixar_mata, baixar_casas, baixar_objetos, Laser, Lagos  # noqa: E402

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
        caixa=(-3.80, 52.41, -3.54, 52.55), tiles=[(52, -4)], tema='gales', so_terra=True, largura=4.7, laser=('gales', ['2020-2023']),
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
        caixa=(-3.80, 52.41, -3.54, 52.55), tiles=[(52, -4)], tema='gales', so_terra=True, largura=4.7, laser=('gales', ['2020-2023']),
        # do rio Bidno, por cima do morro, até a ponte do Severn em Rhyd-y-benwch
        pontos=[(52.44925, -3.70132), (52.44825, -3.68642), (52.44724, -3.68191), (52.45313, -3.68550),
                (52.45501, -3.68440), (52.46100, -3.68595), (52.46392, -3.68398), (52.46484, -3.68824),
                (52.46537, -3.68850), (52.46706, -3.68684), (52.46895, -3.68391)],
        corrigir=[[(214, 800), (214, 825), (213, 845), (214, 862), (218, 872), (226, 880), (237, 886), (250, 889),
                   (265, 890), (280, 893), (292, 898), (302, 905), (306, 914), (306, 925)],
                  [(308, 950), (309, 960), (313, 967), (320, 971), (330, 974.5), (340, 978), (350, 981), (370, 985), (390, 987), (400, 987.7)]],
        fixar=[1],   # em cima do aterro estreito a busca do eixo escorrega para o campo ao lado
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
        largura=6.3, laser=('fi', ['mml']), mata_satelite=True, crista_min=1 / 220,
        pontos=[(61.74250, 25.08010), (61.74130, 25.00230), (61.76440, 24.97490), (61.76670, 24.93910), (61.72280, 24.89070)],
        inicio_no=0, recuo=-75, comprimento=13000, nome_invertido='Ouninpohja (invertido)',
        vegetacao={'abetos': 0.7, 'mudas': 0.35, 'samambaias': 0, 'capim': 1.0, 'betulas': 0.22},
        descricao='A estrada mais famosa do Rali da Finlândia: larga, muito rápida, uma lombada atrás da outra na floresta.',
        descricao_invertida='A estrada mais famosa do Rali da Finlândia, de oeste para leste: larga, muito rápida, uma lombada atrás da outra.'),
    # A estrada velha das Altas Cumbres (RP 14) entre o alto do Cóndor e Copina
    'condor': dict(
        nome='El Cóndor–Copina', local='Córdoba, Argentina', area='condor', centro=(-31.58, -64.72),
        caixa=(-64.95, -31.70, -64.60, -31.50), tiles=[(-32, -65)], largura=5.6, visual='condor',
        pontes=[[11877, 11900], [12032, 12052], [12662, 12679], [13118, 13133]],   # pênseis: lugar do mapa, pontas da foto aérea
        pontos=[(-31.6113, -64.7682), (-31.5513, -64.6803)],
        inicio_no=0, recuo=-75, comprimento=16400, nome_invertido='Copina–El Cóndor',
        vegetacao={'pinheiros': 0, 'oliveiras': 0, 'arbustos': 0.12, 'ciprestes': 0, 'pedras': 2.5, 'cercas': 0.6, 'tufos': 2},
        descricao='Desce das Altas Cumbres pela estrada velha: pedra dos dois lados, curvas emendadas e precipício.',
        descricao_invertida='Sobe as Altas Cumbres pela estrada velha: pedra dos dois lados, curvas emendadas e precipício.'),
}

ESTAGIOS.update({
    # Nova Zelândia: relevo a laser de 1 m, então as lombadas, a inclinação da pista, as valetas e
    # os barrancos são os da estrada
    'whaanga': dict(
        nome='Whaanga Coast', local='Raglan, Nova Zelândia', area='raglan', centro=(-37.865, 174.775),
        caixa=(174.72, -38.05, 175.02, -37.76), tiles=[(-38, 174)], visual='whaanga', largura=5.2,
        laser=('nz', ['waikato/waikato_2024', 'waikato/waikato_2021']), so_nome='Whaanga Road', mata_satelite=True,
        pontos=[(-37.90401, 174.7846), (-37.8572, 174.76491), (-37.82425, 174.80402)],
        inicio_no=0, recuo=-75, comprimento=17400, nome_invertido='Whaanga Coast (invertido)',
        vegetacao={'mata': 1, 'fetos': 1, 'capim': 1, 'cercas': 1},
        descricao='A estrada mais famosa do Rali da Nova Zelândia: curva atrás de curva, inclinada para dentro, entre o morro e o mar.',
        descricao_invertida='A estrada mais famosa do Rali da Nova Zelândia, de norte para sul: curva atrás de curva, entre o morro e o mar.'),
    # A Motu Road tem 48 km de cascalho; aqui vão 15 km do miolo, na mata
    'motu': dict(
        nome='Motu', local='Gisborne e Bay of Plenty, Nova Zelândia', area='motu', centro=(-38.13, 177.505),
        caixa=(177.35, -38.35, 177.70, -37.95), tiles=[(-39, 177), (-38, 177)], visual='zelandia', largura=4.6,
        laser=('nz', ['bay-of-plenty/bay-of-plenty_2024', 'bay-of-plenty/bay-of-plenty_2019-2022',
                      'gisborne/gisborne_2023', 'gisborne/gisborne_2018-2020']), so_nome='Motu Road', mata_satelite=True,
        pontos=[(-38.2561, 177.54779), (-38.17354, 177.51148), (-38.01194, 177.41275)],
        corrigir=[[(620, -4704), (590, -4718), (572, -4738), (572, -4760), (585, -4780), (600, -4800), (600, -4812)],
                  [(258, -1990), (283, -1998), (288, -2010), (285, -2030), (300, -2040), (302, -2050), (292, -2062), (270, -2073)]],
        inicio_no=1, comprimento=15000, nome_invertido='Motu (invertido)',
        vegetacao={'mata': 1, 'fetos': 1.6, 'capim': 0.8, 'cercas': 0.6},
        descricao='A estrada velha da serra de Motu: estreita, na mata fechada, com o barranco sempre do lado.',
        descricao_invertida='A estrada velha da serra de Motu, no sentido do mar para o interior: estreita, na mata fechada, com o barranco do lado.'),
    # A estrada hoje é de asfalto (obra de 2002 a 2011); aqui ela volta a ser de terra, como em 1987
    'pikes': dict(
        nome='Pikes Peak 1987', local='Colorado, Estados Unidos', area='pikes', centro=(38.88, -105.05),
        caixa=(-105.12, 38.80, -104.88, 38.95), tiles=[(38, -106), (38, -105)], visual='pikes', largura=7.0,
        laser=('us', ['CO_ArapahoRooseveltPikeNF_D23', 'CO_EasternColorado_2018_A18', 'CO_CONMGaps_D24'], 13),
        so_nome='Pikes Peak Highway', mata_satelite=True, linha_arvores=3560,
        pontos=[(38.90111, -104.97323), (38.8937, -105.06776), (38.83995, -105.04393)],
        inicio_no=0, do_fim=19950, comprimento=19800, nome_invertido='Pikes Peak 1987 (descida)',
        vegetacao={'mata': 1, 'capim': 0.6, 'pedras': 2.5},
        descricao='A subida das nuvens com a estrada ainda de terra: do pinhal ao topo, a 4.300 m, sem guard-rail.',
        descricao_invertida='A montanha das nuvens de cima para baixo, com a estrada ainda de terra: do topo, a 4.300 m, até o pinhal.'),
    # O trecho mais conhecido do Rali de Portugal (11,18 km na ficha; aqui 11,1). Não há laser aberto da região: o
    # relevo é o do satélite, com a beira da pista modelada (modelado.py). `saltos`: a crista de cada um está no
    # satélite, no lugar que o mapa e a foto aérea mostram; as rampas saem dele, o arredondado vem dos vídeos.
    'fafe': dict(
        nome='Fafe', local='Fafe, Portugal', area='fafe', centro=(41.48, -8.085),
        caixa=(-8.16, 41.43, -8.02, 41.53), tiles=[(41, -9)], visual='fafe', largura=5.9, mata_satelite=True, asfalto=True, objetos=True,
        marcos={'casa_do_penedo': (41.48816, -8.06779)},
        modelo=dict(copa=[(41.4590, -8.1160, 900, 0.75)],
                    saltos=[dict(lugar=(41.48473, -8.06596), alto=1.7, raio=40, antes=27, depois=30, barranco=0.7),
                            dict(lugar=(41.48852, -8.06698), alto=0.8, raio=72, antes=40, depois=40, barranco=0.9),
                            dict(lugar=(41.50381, -8.08832), alto=2.0, raio=38, antes=55, depois=55, barranco=1.7)]),
        pontos=[(41.45787, -8.12133), (41.45825, -8.11991), (41.47111, -8.086), (41.46946, -8.08405), (41.48262, -8.06642), (41.48468, -8.06605),
                (41.4894, -8.06789), (41.49738, -8.07733), (41.50319, -8.08685), (41.50721, -8.09055), (41.50925, -8.09042)],
        inicio_no=1, fim_no=9, nome_invertido='Fafe (invertido)',
        vegetacao={'mata': 1, 'fetos': 1, 'capim': 1, 'pedras': 1.4, 'moitas': 1},
        descricao='O trecho mais famoso do Rali de Portugal: serra acima até as eólicas, o asfalto do Confurco e o salto da Pedra Sentada.',
        descricao_invertida='Fafe de trás para frente: o salto pela descida, o asfalto do Confurco, a Casa do Penedo e a serra até o vale.'),
    # A estrada 428 inteira, do Rali de Reykjavík. A malha de 2 m do ArcticDEM mostra a encosta e a lava, mas não a
    # pista: o traçado é o do mapa (eixo_mapa), acertado pela foto de satélite, porque em alguns trechos ele erra
    # mais de 10 m, e o perfil é alisado por cima do ruído da malha (alisar, em m; na encosta íngreme, alisar_encosta).
    # 66,3 m é a altura do elipsoide sobre o mar ali: a mediana da diferença para o Copernicus na estrada, e o mar dá zero.
    'djupavatn': dict(
        nome='Djúpavatn', local='Reykjanes, Islândia', area='djupavatn', centro=(63.91, -22.08),
        caixa=(-22.40, 63.81, -21.86, 64.04), tiles=[(63, -23), (63, -22)], visual='islandia', largura=5.6,
        laser=('artico', ['v4.1'], None, 66.3), eixo_mapa=True, alisar=7.0, alisar_encosta=16.0, lagos=True, so_nome='Vigdísarvallavegur',
        eixo_foto=dict(epsg=32627, cenas=[f'27/V/VL/{c}_L2A/' for c in ('2025/7/S2A_27VVL_20250714_1', '2023/8/S2B_27VVL_20230820_0', '2023/8/S2A_27VVL_20230822_0',
                                                                       '2024/7/S2A_27VVL_20240720_0', '2023/7/S2B_27VVL_20230718_0', '2023/7/S2B_27VVL_20230711_0')]),
        pontos=[(63.97147, -21.95177), (63.84918, -22.20946)],
        inicio_no=0, recuo=-75, comprimento=23500, nome_invertido='Djúpavatn (invertido)',
        vegetacao={'musgo': 1, 'capim': 1, 'pedras': 2.5},
        descricao='Estrada de escória vulcânica no meio da lava: o paredão de Sveifluháls, o lago Djúpavatn e a descida para o mar.',
        descricao_invertida='Do mar para dentro da lava: a subida de Núpshlíðarháls, o lago Djúpavatn e o paredão de Sveifluháls.'),
    # Vargåsen, do Rali da Suécia, no traçado de 2017 a 2019 (14,27 km): de Vargåsvägen, a leste, até Lövstaholm. Não há
    # laser aberto da Suécia: o chão sai de dois relevos de satélite menos a altura das árvores (modelo.mata), e o meio
    # da pista, do corredor que o mapa de copa de 1 m mostra entre as árvores (eixo_copa: o mapa erra até 14 m aqui).
    # A crista do Colin's Crest não aparece inteira por satélite: as rampas dela saem do recorde de lá, 45 m a 165 km/h,
    # que pede uma quebra de 11% na inclinação.
    'vargasen': dict(
        nome='Vargåsen', local='Värmland, Suécia', area='vargasen', centro=(60.03, 13.34),
        caixa=(13.10, 59.95, 13.56, 60.13), tiles=[(60, 13), (59, 13)], visual='suecia', largura=5.6, piso='neve', eixo_copa=True, lagos='gelo', mata_satelite=True,
        marcos={'colins_crest': (60.00406, 13.29222)},
        modelo=dict(mata=dict(artico=0.95, copernicus=0.55, geoide=32.3), afundado=(0.0, 0.25), liso=22, ondas=0.5, miudo=0.6, rampa=0.1,
                    saltos=[dict(lugar=(60.00406, 13.29222), raio=75, barranco=0.0, perfil=[(-170, 0), (-62, -0.6), (0, 3.7), (92, 0)])]),
        pontos=[(60.05745, 13.4315), (60.0592, 13.38781), (60.05188, 13.35093), (60.04006, 13.31351), (60.03236, 13.30913), (60.01905, 13.30179), (60.00526, 13.29316), (59.99328, 13.28788)],
        inicio_no=0, recuo=-130, comprimento=14270, nome_invertido='Vargåsen (invertido)',
        vegetacao={'mata': 1},
        descricao="O clássico do Rali da Suécia: gelo e neve na mata fechada, bancos de neve dos dois lados e o salto Colin's Crest.",
        descricao_invertida="Vargåsen de trás para frente: o Colin's Crest logo no começo e a subida pela mata até o alto da serra."),
})

ESTAGIOS.update({
    # A volta do Great Orme pela Marine Drive, como no Rali de Gales de 2018: sai de West Shore, contorna o morro na encosta sobre o
    # mar e termina nas ruas de Llandudno, com o gancho na segunda rotatória da Gloddaeth Street. A rua de mão dupla é larga: ida
    # e volta correm em pistas separadas, a uns 6 m do meio dela, e o desenho da cidade é o do mapa, deslocado para isso.
    'orme': dict(
        nome='Great Orme', local='Llandudno, País de Gales', area='orme', centro=(53.330, -3.845),
        caixa=(-3.905, 53.300, -3.795, 53.352), tiles=[(53, -4)], visual='orme', largura=5.2, eixo_muro=True, laser=('gales', ['2020-2023']), piso='asfalto',
        pontos=[(53.32043, -3.84442), (53.32191, -3.84729), (53.32823, -3.85989), (53.33816, -3.84694), (53.32838, -3.82931), (53.32561, -3.82957), (53.3233, -3.82359)],
        # as ruas da cidade: vértices e raio da concordância
        ruas=[[(959.8, -237.2, 0), (937.2, -256.6, 22), (934.1, -279.2, 30), (918.6, -306.6, 45), (919.7, -341.5, 150), (926.8, -399.3, 110), (922.1, -428.9, 45), (894.6, -464.9, 50), (866.6, -479.3,
              13), (856.3, -499.3, 15), (835.6, -515.0, 60), (808.9, -535.7, 200), (788.7, -551.8, 40), (762.0, -560.0, 9.6), (760.5, -580.6, 9.6), (781.9, -580.5, 9.6), (791.0, -563.3, 26), (821.1,
              -539.6, 60), (855.3, -512.5, 60), (875.3, -506.0, 16), (884.3, -489.4, 18), (905.3, -471.1, 60), (921.3, -453.0, 60), (933.6, -430.2, 16), (959.1, -430.9, 45), (980.8, -443.3, 60),
              (1024.5, -490.2, 200), (1044.9, -510.9, 0)]],
        inicio_no=1, comprimento=8030, chegada_em=(53.32584, -3.82991), fim_em=(53.32447, -3.82733), nome_invertido='Great Orme (invertido)',
        passo_sec=2, ofs=[3.2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17.5, 19, 21, 23, 25.5, 28, 31, 35, 40, 46, 53, 62, 73, 88, 108, 134, 165],
        vegetacao={},
        descricao='A volta do Great Orme no asfalto: paredão de calcário de um lado, muro de pedra e o mar do outro, e o final nas ruas de Llandudno.',
        descricao_invertida='Das ruas de Llandudno para a encosta do Great Orme: o mar à direita, o paredão de calcário à esquerda.'),
})

def peso(e, so_terra=False, so_nome=None):
    s = e['seg']
    if so_nome: return 1.0 if s['nome'] == so_nome else 0
    if so_terra and (s['classe'] not in ('track', 'service', 'unknown') or s['sup'] in ('paved', 'asphalt')): return 0
    if s['classe'] in ('footway', 'path', 'steps', 'cycleway', 'pedestrian', 'bridleway', 'motorway', 'trunk'):
        return 0
    if s['sup'] in TERRA: return 1.0
    if s['classe'] in ('unclassified', 'tertiary'): return 0.6
    if s['classe'] == 'track': return 0.4
    return 0.15

def rota(cfg, proj, nos, arestas, adj):
    uteis = [c for c in nos if any(peso(arestas[k], cfg.get('so_terra'), cfg.get('so_nome')) > 0 for k, _ in adj.get(c, []))]
    def perto(la, lo):
        x, y = proj.xy(la, lo)
        return min(uteis, key=lambda c: (nos[c][0] - x) ** 2 + (nos[c][1] - y) ** 2)
    def dijkstra(a, b, proib):
        custo = {a: 0.0}; pai = {a: None}; fila = [(0.0, a)]
        while fila:
            cu, n = heapq.heappop(fila)
            if n == b: break
            if cu > custo[n] + 1e-9: continue
            for k, v in adj.get(n, []):
                w = peso(arestas[k], cfg.get('so_terra'), cfg.get('so_nome'))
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

def arcos(vertices, sigma=3.0):
    """Linha com um ponto por metro pelos vértices (x, y, raio), com cada canto arredondado por um arco do raio dado e o rumo
    alisado (`sigma` em m), que faz a entrada e a saída da curva."""
    V = [(np.array(v[:2], float), v[2]) for v in vertices]; Q = [V[0][0]]
    for (A, _), (B, R), (C, _) in zip(V, V[1:], V[2:]):
        u, w = (A - B) / np.linalg.norm(A - B), (C - B) / np.linalg.norm(C - B); meio = math.acos(float(np.clip(u @ w, -1, 1))) / 2
        t = R / math.tan(meio); O = B + (u + w) / np.linalg.norm(u + w) * R / math.sin(meio)
        if np.linalg.norm(Q[-1] - B) < t - 0.05: raise ValueError(f'o arco não cabe no vértice {B}')
        a0, a1 = (math.atan2(*(B + v * t - O)[::-1]) for v in (u, w)); da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        Q += [O + R * np.array([math.cos(a0 + da * k), math.sin(a0 + da * k)]) for k in np.linspace(0, 1, max(3, int(abs(da) * R) + 2))]
    Q = np.array(Q + [V[-1][0]]); L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]; k = np.r_[True, np.diff(L) > 1e-6]
    s = np.arange(0, L[-1], 1.0); x, y = np.interp(s, L[k], Q[k, 0]), np.interp(s, L[k], Q[k, 1])
    return suavizar_rumo(x, y, sigma=sigma, sigma_corr=30.0)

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

def achar_eixo(laser, proj, X, Y, meia, ate):
    """Leva o traçado do mapa (que erra alguns metros) para o meio da pista que o laser mostra: em
    cada estação procura, até `ate` m para cada lado, a faixa mais lisa e menos inclinada (com folga dos dois lados), por um
    caminho sem saltos (programação dinâmica). Devolve o desvio para a direita, em m."""
    psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); est = np.arange(0, len(X), 3)
    R = ate + 6; o = np.arange(-R, R + 0.01, 0.5)
    la, lo = proj.ll(X[est, None] + o * np.sin(psi[est])[:, None], Y[est, None] - o * np.cos(psi[est])[:, None])
    H = laser.alt(la, lo)
    H = np.where(np.isnan(H), np.nanmedian(H, axis=1, keepdims=True), H)
    c = np.arange(-ate, ate + 0.01, 0.5)
    custo = np.empty((len(est), len(c)))
    for j, cj in enumerate(c):
        custo[:, j] = 0.012 * abs(cj); i0 = int(round((cj + R) / 0.5))
        for meia_, peso_ in ((meia + 0.3, 1.0), (meia + 1.5, 0.15)):
            w = int(round(meia_ / 0.5)); u = np.arange(-w, w + 1) * 0.5
            h = H[:, i0 - w:i0 + w + 1]; h = h - h.mean(1, keepdims=True); incl = (h * u).sum(1) / (u * u).sum()
            liso = np.minimum(np.sqrt(((h - incl[:, None] * u) ** 2).mean(1)), 0.6)
            custo[:, j] += peso_ * (liso + 0.5 * np.clip(np.abs(incl) - 0.08, 0, 1))
    if laser.passo > 1:
        # na malha de 2 m a pista não aparece lisa, mas o abaulado dela entre as duas valetas
        # aparece: a média do meio menos a média dos dois lados, juntando uns 20 m de estrada
        # (e a pista continua sendo a faixa menos inclinada, senão a beira do morro engana)
        G = gaussian_filter1d(H, 4, axis=0, mode='nearest'); custo_liso = 1.5 * gaussian_filter1d(custo, 3, axis=0, mode='nearest')
        for j, cj in enumerate(c):
            i0 = int(round((cj + R) / 0.5)); a, b0, b1 = (int(round(v / 0.5)) for v in (meia - 1, meia, meia + 1.5))
            beira = (G[:, i0 - b1:i0 - b0 + 1].mean(1) + G[:, i0 + b0:i0 + b1 + 1].mean(1)) / 2
            custo[:, j] = custo_liso[:, j] + 0.015 * abs(cj) - np.clip(G[:, i0 - a:i0 + a + 1].mean(1) - beira, -0.25, 0.25)
    pen = (0.03 if laser.passo > 1 else 0.08) * np.abs(c[:, None] - c[None, :]) / 0.5; pen[np.abs(c[:, None] - c[None, :]) > 1.01] = 9
    acc = custo[0]; volta = np.zeros(custo.shape, int)
    for i in range(1, len(est)):
        t = acc[None, :] + pen; volta[i] = t.argmin(1); acc = t.min(1) + custo[i]
    j = np.empty(len(est), int); j[-1] = acc.argmin()
    for i in range(len(est) - 1, 0, -1): j[i - 1] = volta[i, j[i]]
    return gaussian_filter1d(np.interp(np.arange(len(X)), est, c[j]), 4, mode='nearest')

def eixo_na_foto(cfg, proj, X, Y):
    """Onde o mapa erra uns metros e o relevo não mostra a pista, leva o traçado para o meio da que aparece nas fotos
    do Sentinel-2 (pixel de 10 m). A primeira cena é a que pinta o chão do jogo, e assim a estrada desenhada cai em
    cima da que se vê nela; as outras, que podem estar até 15 m fora do lugar, são casadas com ela em fração de pixel,
    e a média de várias mostra o que uma só não mostra. Primeiro procura a faixa mais clara e com menos verde que as beiras;
    depois, com o eixo já perto, acha em cada trecho de uns 500 m a combinação de cores que mais separa a pista das
    beiras (na lava ela é mais parda, no capim mais clara) e acerta o resto. Sempre por um caminho sem saltos
    (programação dinâmica). Medido na foto aérea de Djúpavatn, o erro médio caiu
    de 4,8 m (o do mapa) para 1,9 m."""
    from scipy.ndimage import map_coordinates, spline_filter, gaussian_filter, shift
    from pyproj import Transformer
    from geo import baixar_satelite
    F = cfg['eixo_foto']; T = Transformer.from_crs(4326, F['epsg'], always_xy=True); bandas = ('blue', 'green', 'red', 'nir'); o = np.arange(-30, 30.1, 1.0)
    la, lo = proj.ll(X, Y); caixa = (float(lo.min()) - .004, float(la.min()) - .002, float(lo.max()) + .004, float(la.max()) + .002)
    ref, cenas = None, []
    fino = lambda q: np.nan_to_num(gaussian_filter(np.log(q + .02), 1) - gaussian_filter(np.log(q + .02), 5))
    for cena in F['cenas']:
        B, x0, y0, _ = baixar_satelite('eixo4_' + cena.split('/')[-2], 'sentinel-s2-l2a-cogs/' + cena, F['epsg'], caixa, GEO, bandas=bandas)
        M = np.stack([B[b] for b in bandas])
        if ref is None: ref, ox, oy = fino(M[2]), x0, y0
        else:
            d = np.zeros(2)
            for _ in range(4):       # mínimos quadrados sobre o gradiente: o deslocamento que anula a diferença
                a = fino(shift(M[2], d, order=3, mode='nearest')); gy, gx = np.gradient(a); bom = (np.abs(ref) < .5) & (np.abs(a) < .5) & (np.abs(ref - a) < .15)
                bom[:12] = bom[-12:] = False; bom[:, :12] = bom[:, -12:] = False
                d -= np.linalg.lstsq(np.stack([gy[bom], gx[bom]], 1), (ref - a)[bom], rcond=None)[0]
            M = np.stack([shift(q, d, order=3, mode='nearest') for q in M]); print(f"  {cena.split('/')[-2]}: casada com a primeira, {10 * d[1]:+.1f} m leste, {-10 * d[0]:+.1f} m norte")
        cenas.append([spline_filter(q, order=3) for q in M])
    for ate, junta, cores in ((16, 30, False), (8, 16, True), (5, 16, True)):        # procura larga e depois fina; `junta`: quantos metros de estrada entram em cada medida
        psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); est = np.arange(0, len(X), 3)
        la, lo = proj.ll(X[est, None] + o * np.sin(psi[est])[:, None], Y[est, None] - o * np.cos(psi[est])[:, None]); e, n = T.transform(lo, la); ij = [(oy - n) / 10 - .5, (e - ox) / 10 - .5]
        V = [np.stack([map_coordinates(q, ij, order=3, prefilter=False) for q in f], -1) for f in cenas]
        L = np.log(np.maximum(np.mean([v / np.median(v, axis=(0, 1)) for v in V], 0), .05)); lado = (np.abs(o) >= 10) & (np.abs(o) <= 17)
        L = L - gaussian_filter1d(L[:, 6:-6].mean(1, keepdims=True), 20, axis=0, mode='nearest')
        fundo = L[:, lado] - L[:, lado].mean(1, keepdims=True); S = gaussian_filter1d(np.einsum('sob,soc->sbc', fundo, fundo) / lado.sum(), 60, axis=0) + np.eye(4) * 2e-4
        unit = lambda w: w / np.sqrt(np.einsum('sb,sbc,sc->s', w, S, w))[:, None]
        if cores: W = unit(np.linalg.solve(S, gaussian_filter1d(L[:, np.abs(o) <= 2.5].mean(1) - L[:, lado].mean(1), 60, axis=0)[..., None])[..., 0])
        else: W = unit(np.tile([0, 0, 1.0, -1.0], (len(est), 1))) + 0.5 * unit(np.tile([1.0, 1.0, 1.0, 0], (len(est), 1)))
        P = np.einsum('sob,sb->so', L, W); c = np.arange(-ate, ate + .1, 1.0); R = np.zeros((len(est), len(c)))
        for j, cj in enumerate(c):                 # a pista de 6 m vista pelo pixel de 10 m: um calombo de uns 5 m de desvio-padrão
            q = np.abs(o - cj) <= 15; t = np.exp(-(o[q] - cj) ** 2 / (2 * 5.2 ** 2)); t -= t.mean(); R[:, j] = (P[:, q] * t).sum(1) / (t * t).sum()
        R = gaussian_filter1d(R, junta / 3, axis=0, mode='nearest'); custo = 0.02 * np.abs(c) - np.clip(R, -1, 5); passo = np.abs(c[:, None] - c[None, :]); pen = 0.35 * passo + 0.5 * passo ** 2
        acc = custo[0]; volta = np.zeros(custo.shape, int)
        for i in range(1, len(est)): t = acc[None, :] + pen; volta[i] = t.argmin(1); acc = t.min(1) + custo[i]
        j = np.empty(len(est), int); j[-1] = acc.argmin()
        for i in range(len(est) - 1, 0, -1): j[i - 1] = volta[i, j[i]]
        k = np.clip(j, 1, len(c) - 2); q = np.arange(len(est)); a, b, z = R[q, k - 1], R[q, k], R[q, k + 1]; f = np.where(2 * b - a - z > 1e-3, (z - a) / (2 * (2 * b - a - z) + 1e-9), 0)      # vértice da parábola
        d = np.interp(np.arange(len(X)), est, gaussian_filter1d(c[k] + np.clip(f, -.8, .8), junta / 3 * .8, mode='nearest')); print(f'  eixo pela foto: desvio médio {np.abs(d).mean():.1f} m, máx {np.abs(d).max():.1f} m')
        X, Y = limitar_curvatura(*suavizar_rumo(X + d * np.sin(psi), Y - d * np.cos(psi)))
    return X, Y

def eixo_na_copa(cfg, proj, X, Y):
    """Numa estrada de mata fechada, leva o traçado para o meio do corredor sem árvores que o mapa de altura de copa (1 m)
    mostra: em cada estação procura a faixa de 5 m com a copa mais baixa, de preferência com árvore dos dois lados, por um
    caminho sem saltos (programação dinâmica). Onde não há mata em volta, fica perto do mapa. Em Vargåsen o mapa errava
    5,2 m em média; com isso a copa média em cima da pista cai de 3,9 m para 0,6 m."""
    from scipy.ndimage import map_coordinates
    from geo import baixar_copa
    la, lo = proj.ll(X, Y); H, x0, y0, p = baixar_copa(cfg['area'] + '_larga', (float(lo.min()) - .05, float(la.min()) - .025, float(lo.max()) + .05, float(la.max()) + .025), GEO); Rm = 20037508.342789244
    def copa(x, y):
        la, lo = proj.ll(x, y); return map_coordinates(H, [(y0 - np.arcsinh(np.tan(np.radians(la))) / math.pi * Rm) / p - .5, (lo / 180 * Rm - x0) / p - .5], order=1, mode='nearest')
    for ate, junta in ((14, 12), (8, 8), (4, 6)):      # procura larga e depois fina; `junta`: quantos metros de estrada entram em cada medida
        psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); est = np.arange(0, len(X), 3); o = np.arange(-ate - 9, ate + 9.01, .5)
        V = np.minimum(copa(X[est, None] + o * np.sin(psi[est])[:, None], Y[est, None] - o * np.cos(psi[est])[:, None]), 8) / 8
        V = gaussian_filter1d(V, junta / 3, axis=0, mode='nearest'); c = np.arange(-ate, ate + .01, .5); custo = np.empty((len(est), len(c)))
        for j, cj in enumerate(c):
            i = int(round((cj - o[0]) / .5)); faixa = lambda a, b: V[:, i + int(a / .5):i + int(b / .5) + 1].mean(1)
            custo[:, j] = faixa(-2.5, 2.5) - .35 * np.minimum((faixa(-7, -4.5) + faixa(4.5, 7)) / 2, .8) + .006 * abs(cj)
        q = np.abs(c[:, None] - c[None, :]); pen = .1 * q + .25 * q ** 2; acc = custo[0]; volta = np.zeros(custo.shape, int)
        for i in range(1, len(est)): t = acc[None, :] + pen; volta[i] = t.argmin(1); acc = t.min(1) + custo[i]
        j = np.empty(len(est), int); j[-1] = acc.argmin()
        for i in range(len(est) - 1, 0, -1): j[i - 1] = volta[i, j[i]]
        d = gaussian_filter1d(np.interp(np.arange(len(X)), est, c[j]), 5, mode='nearest'); print(f'  eixo pela copa: desvio médio {np.abs(d).mean():.1f} m, máx {np.abs(d).max():.1f} m')
        X, Y = limitar_curvatura(*suavizar_rumo(X + d * np.sin(psi), Y - d * np.cos(psi), sigma=3.0))
    return X, Y

def perfil_laser(laser, proj, X, Y, meia, alisar=2.5, encosta=None):
    """Altura no eixo e inclinação lateral (positiva = lado direito mais baixo), medidas em toda a
    largura da pista. Onde a estrada passa numa ponte ou bueiro o laser mostra o fundo: buraco
    com menos de 24 m de comprimento é tapado. `encosta`: com o traçado tirado da foto (erra uns 2 m de lado), na
    encosta íngreme o erro vira calombo que não existe, e lá o perfil é alisado por mais metros."""
    psi = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X))); u = np.linspace(-(meia - 0.4), meia - 0.4, 2 * int(round((meia - 0.4) / 0.4)) + 1)
    la, lo = proj.ll(X[:, None] + u * np.sin(psi)[:, None], Y[:, None] - u * np.cos(psi)[:, None])
    H = laser.alt(la, lo); bom = ~np.isnan(H).any(1)
    print(f'  laser: sem dado em {100 * (~bom).mean():.1f}% da pista')
    i = np.arange(len(X)); z = np.interp(i, i[bom], H[bom].mean(1))
    incl = np.interp(i, i[bom], -((H[bom] - H[bom].mean(1, keepdims=True)) * u).sum(1) / (u * u).sum())
    tapado = minimum_filter1d(maximum_filter1d(z, 25, mode='nearest'), 25, mode='nearest')
    ponte = gaussian_filter1d((tapado - z > 0.9).astype(float), 4) > 0.02
    z = np.where(ponte, tapado, z); incl = np.where(ponte, 0, incl)
    ruim = np.abs(np.gradient(gaussian_filter1d(z, 4))) > 0.18
    print(f'  laser: rampa acima de 18% em {ruim.sum()} m', np.unique(np.nonzero(ruim)[0] // 20 * 20)[:40])
    z = tirar_degraus(z, 0.18, 0.5)
    liso = gaussian_filter1d(z, alisar, mode='nearest')
    if encosta: liso += np.clip((gaussian_filter1d(np.abs(incl), 15) - 0.06) / 0.14, 0, 1) * (gaussian_filter1d(z, encosta, mode='nearest') - liso)
    z = limitar_vertical(liso, crista=1 / 35, vale=1 / 30)
    return z, np.clip(gaussian_filter1d(incl, 2 * alisar, mode='nearest'), -0.13, 0.13)

def casas_perto(cfg, proj, x0, y0, px, pz, larg):
    """Construções do mapa a até 160 m da estrada, em coordenadas do jogo: [x, z, rumo, comprimento,
    largura, altura]. O que cai em cima da pista (erro do mapa) fica de fora."""
    from scipy.spatial import cKDTree
    arq = os.path.join(GEO, f"casas_{cfg['area']}.json")
    if not os.path.exists(arq): baixar_casas(cfg['area'], cfg['caixa'], GEO)
    arv = cKDTree(np.stack([px, pz], 1)); out = []
    for lo, la, rumo, c, l, h in json.load(open(arq)):
        e, n = proj.xy(la, lo); x, z = float(e) - x0, y0 - float(n); d, i = arv.query([x, z])
        if d > 160 or d < larg[i] / 2 + 1.5 + math.hypot(c, l) / 2: continue
        out.append([round(x, 1), round(z, 1), round(math.radians(-rumo), 2), round(c, 1), round(l, 1), round(h, 1)])
    return out

def objetos_perto(cfg, proj, x0, y0, z0, px, pz, larg, chao):
    """Muros a até 125 m da estrada ([x, z, x, z...] cada um, sem o que cairia na pista) e eólicas a até 4 km ([x, z, y do pé])."""
    from scipy.spatial import cKDTree
    arq = os.path.join(GEO, f"objetos_{cfg['area']}.json")
    if not os.path.exists(arq): baixar_objetos(cfg['area'], cfg['caixa'], GEO)
    arv = cKDTree(np.stack([px, pz], 1)); muros, eolicas = [], []
    for tipo, c in json.load(open(arq)):
        c = np.array(c); e, n = proj.xy(c[:, 1], c[:, 0]); x, z = e - x0, y0 - n
        if tipo == 'eolica':
            if arv.query([x[0], z[0]])[0] < 4000: eolicas.append([round(float(x[0]), 1), round(float(z[0]), 1), round(float(chao(*proj.ll(e, n))[0]) - z0, 1)])
            continue
        d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]
        if d[-1] < 4: continue
        s = np.linspace(0, d[-1], max(2, int(d[-1] / 4) + 1)); x, z = np.interp(s, d, x), np.interp(s, d, z); q, i = arv.query(np.stack([x, z], 1)); bom = (q < 125) & (q > larg[i] / 2 + 1.2)
        for g in np.split(np.arange(len(x)), np.flatnonzero(np.diff(bom.astype(int))) + 1):
            if bom[g[0]] and len(g) > 1: muros.append([round(float(v), 1) for k in g for v in (x[k], z[k])])
    return muros, eolicas

def so_casas(ident):
    """Acrescenta as construções a um estágio já montado, sem mexer no resto."""
    caminho = os.path.join(AQUI, '..', 'dados', 'estagios', f'{ident}.json')
    D = json.load(open(caminho, encoding='utf-8')); cfg = ESTAGIOS[ident]; proj = Proj(*cfg['centro'])
    x0, y0 = proj.xy(*D['origem_latlon'])
    D['casas'] = casas_perto(cfg, proj, float(x0), float(y0), np.array(D['px']), np.array(D['pz']), np.array(D['larg']))
    with open(caminho, 'w', encoding='utf-8') as f: json.dump(D, f, ensure_ascii=False, separators=(',', ':'))
    print(ident, len(D['casas']), 'construções')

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
    s_ini = d[-1] - cfg['do_fim'] if 'do_fim' in cfg else marcos[cfg['inicio_no']] - cfg.get('recuo', 0)
    comp = marcos[cfg['fim_no']] - s_ini if 'fim_no' in cfg else cfg['comprimento']
    PRE, POS = 70.0, 150.0
    a = max(0.0, s_ini - PRE); b = min(d[-1], s_ini + comp + POS)
    print(f"rota {d[-1]:.0f} m; corte {a:.0f}..{b:.0f} (largada em {s_ini:.0f})")
    m = (d >= a) & (d <= b)
    xs_ = np.r_[np.interp(a, d, xy[:, 0]), xy[m, 0], np.interp(b, d, xy[:, 0])]
    ys_ = np.r_[np.interp(a, d, xy[:, 1]), xy[m, 1], np.interp(b, d, xy[:, 1])]
    cls_ = [atr[max(0, np.searchsorted(d, a) - 1)]] + [atr[i] for i in np.nonzero(m)[0]] + [atr[min(len(atr) - 1, np.searchsorted(d, b))]]
    laser = Laser(cfg['laser'][0], cfg['laser'][1], GEO, *cfg['laser'][2:]) if 'laser' in cfg else None
    for troca in cfg.get('corrigir', []):   # onde o mapa erra demais: pontos lidos na sombra do laser
        t_ = np.array(troca, float); i0, i1 = (int(np.hypot(xs_ - p[0], ys_ - p[1]).argmin()) for p in (t_[0], t_[-1]))
        if i0 > i1: t_, i0, i1 = t_[::-1], i1, i0
        xs_ = np.r_[xs_[:i0], t_[:, 0], xs_[i1 + 1:]]; ys_ = np.r_[ys_[:i0], t_[:, 1], ys_[i1 + 1:]]; cls_ = cls_[:i0] + [cls_[i0]] * len(t_) + cls_[i1 + 1:]
    dcorte = np.r_[0, np.cumsum(np.hypot(np.diff(xs_), np.diff(ys_)))]
    X, Y = suavizar_linha(np.stack([xs_, ys_], 1), 0.8 if 'laser' in cfg or 'modelo' in cfg else 1.6)
    X, Y = limitar_curvatura(X, Y)
    X0, Y0 = X.copy(), Y.copy()
    if not laser or cfg.get('eixo_mapa'):
        X, Y = suavizar_rumo(X, Y)
        X, Y = limitar_curvatura(X, Y)
    if 'eixo_foto' in cfg: X, Y = eixo_na_foto(cfg, proj, X, Y)
    if cfg.get('eixo_copa'): X, Y = eixo_na_copa(cfg, proj, X, Y)
    if laser and not cfg.get('eixo_mapa'):
        for volta, ate in enumerate((5, 2, 1, 1) if laser.passo > 1 else (8, 6, 4, 4)):
            desv = achar_eixo(laser, proj, X, Y, cfg['largura'] / 2, ate)
            for k_ in cfg.get('fixar', []):
                f_ = np.array(cfg['corrigir'][k_], float); L_ = np.r_[0, np.cumsum(np.hypot(*np.diff(f_, axis=0).T))]; q_ = np.arange(0, L_[-1], 2.0)
                f_ = np.stack([np.interp(q_, L_, f_[:, 0]), np.interp(q_, L_, f_[:, 1])], 1)
                desv = desv * np.clip((np.hypot(X[:, None] - f_[:, 0], Y[:, None] - f_[:, 1]).min(1) - 3) / 12, 0, 1)
            psi_ = np.unwrap(np.arctan2(np.gradient(Y), np.gradient(X)))
            X, Y = suavizar_rumo(X + desv * np.sin(psi_), Y - desv * np.cos(psi_), sigma=2.5)
            X, Y = limitar_curvatura(X, Y, kmax=1 / 7.5)
            print(f'  eixo pelo laser, volta {volta + 1}: desvio médio {np.abs(desv).mean():.2f} m, máx {np.abs(desv).max():.2f} m')
    if cfg.get('eixo_muro'):
        from orme import eixo_no_muro
        X, Y = limitar_curvatura(*eixo_no_muro(proj, X, Y), kmax=1 / 9)
    for V in cfg.get('ruas', []):   # trechos desenhados: entram no eixo sem alisar de novo, com 30 m de transição em cada ponta
        qx, qy = arcos(V); i0, i1 = (int(np.hypot(X - qx[k], Y - qy[k]).argmin()) for k in (0, -1)); f = np.clip(1 - np.arange(len(qx)) / 30, 0, 1)
        qx, qy = qx + (X[i0] - qx[0]) * f + (X[i1] - qx[-1]) * f[::-1], qy + (Y[i0] - qy[0]) * f + (Y[i1] - qy[-1]) * f[::-1]
        X, Y = np.r_[X[:i0], qx, X[i1 + 1:]], np.r_[Y[:i0], qy, Y[i1 + 1:]]
        L_ = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; q_ = np.arange(0, L_[-1], 1.0); X, Y = np.interp(q_, L_, X), np.interp(q_, L_, Y)
    if 'fim_em' in cfg: c_ = proj.xy(*cfg['fim_em']); i_ = int(np.hypot(X - c_[0], Y - c_[1]).argmin()) + 1; X, Y = X[:i_], Y[:i_]
    if 'modelo' in cfg:
        from modelado import Modelado
        laser = Modelado(cfg['area'], cfg, proj, dem, GEO, X, Y)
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
    if 'modelo' in cfg:
        duro = np.array([1.0 if (v and v not in TERRA and v != 'None') or c == 'tertiary' else 0.0 for c, v in zip(classe, supo)])
        z, banco = laser.perfil(X, Y, curvatura(X, -Y)[1], gaussian_filter1d(duro, 12, mode='nearest'))
    elif laser:
        z, banco = perfil_laser(laser, proj, X, Y, cfg['largura'] / 2, cfg.get('alisar', 2.5), cfg.get('alisar_encosta'))
    elif 'rampa_max' in cfg:
        # floresta plantada: o relevo do satélite inclui a copa das árvores, e na beira de um
        # talhão cortado ele dá um degrau de 10 a 15 m que a estrada não tem
        z = tirar_degraus(gaussian_filter1d(median_filter(zraw, size=61, mode='nearest'), 22, mode='nearest'), cfg['rampa_max'])
    else:
        z = gaussian_filter1d(median_filter(zraw, size=31, mode='nearest'), 18, mode='nearest')
    g = np.diff(z); gmax = 0.17
    z2 = np.r_[z[0], z[0] + np.cumsum(np.clip(g, -gmax, gmax))]
    z2 += (z - z2).mean()  # corrige a deriva do corte de rampa
    zc = z if laser else gaussian_filter1d(z2, 6, mode='nearest')
    y0 = float(zc[int(PRE)])
    # direção e curvatura
    # a spline encolhe um pouco o comprimento: a chegada fica na mesma fração da estrada
    fr_cheg = (s_ini + comp - a) / (b - a)
    psi, kap = curvatura(X, -Y)          # jogo: z = sul (= -norte); kap > 0 vira à direita
    tx, tz = np.cos(psi), np.sin(psi)
    px, pz = X - X[int(PRE)], -(Y - Y[int(PRE)])
    # seções transversais do relevo: altura do terreno natural em relação à pista
    OFS = np.array([5, 8, 12, 17, 23, 30, 38, 48, 60, 75, 95, 125, 160], float)
    if laser: OFS = np.array(cfg.get('ofs', [3.5, 4.5, 5.5, 6.5, 8, 10, 12.5, 16, 21, 28, 38, 50, 65, 85, 110, 135, 160]), float)
    PASSO_SEC = cfg.get('passo_sec', 4)
    est = np.arange(0, n, PASSO_SEC)
    secD = np.zeros((len(est), len(OFS))); secE = np.zeros((len(est), len(OFS)))
    lagos = Lagos(cfg['area'], cfg['caixa'], GEO, proj, laser, gelo=cfg['lagos'] == 'gelo') if cfg.get('lagos') else None
    # direita no jogo = (-tz, tx) em (x, z); em (leste, norte) = (-tz, -tx)
    for col, o in enumerate(OFS):
        for lado, dest in ((1, secD), (-1, secE)):
            ex = X[est] + lado * o * (-tz[est]); ny = Y[est] + lado * o * (-tx[est])
            la2, lo2 = proj.ll(ex, ny)
            nat = dem.alt(la2, lo2)
            if laser:
                lz = laser.alt(la2, lo2)
                nat = np.where(np.isnan(lz), nat + np.median(zc - zraw), lz)
            if lagos: nat = lagos.ajustar(la2, lo2, nat)
            dest[:, col] = nat - zc[est]
            if 'rampa_max' in cfg:
                # a estrada foi alisada por cima dos degraus da copa: perto dela o terreno se
                # mede a partir do relevo no eixo, senão ela ficaria num corredor de barrancos
                p = np.clip((o - 25) / 75, 0, 1)
                dest[:, col] = nat - (zraw[est] * (1 - p) + zc[est] * p)
    if 'modelo' in cfg: secD, secE = laser.beira(secD, est, 1, OFS), laser.beira(secE, est, -1, OFS)
    # suaviza as seções ao longo do estágio (o DEM tem 30 m)
    sg = 0.6 if laser else 1.5
    secD = gaussian_filter1d(secD, sg, axis=0, mode='nearest'); secE = gaussian_filter1d(secE, sg, axis=0, mode='nearest')
    # largura: a classe que mais aparece no estágio dá a base (a estrada do rali é uma só;
    # o OSM às vezes marca pedaços dela como 'track'), com variação lenta e alargamento
    # nas curvas fechadas
    LARG = {'tertiary': 6.4, 'secondary': 7.0, 'unclassified': 5.8, 'track': 5.0, 'residential': 5.4, 'service': 4.8}
    from collections import Counter
    base = cfg.get('largura') or LARG.get(Counter(classe[int(PRE):]).most_common(1)[0][0], 5.6)
    rv = np.random.default_rng(7 + sum(map(ord, ident)))
    ruido = gaussian_filter1d(rv.normal(0, 1, n), 120, mode='nearest'); ruido /= (np.abs(ruido).max() + 1e-9)
    larg = base + (0.25 if laser else 0.45) * ruido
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
    if 'modelo' in cfg:
        H = laser.longe(la3, lo3, H)
        if lagos: H = lagos.ajustar(la3, lo3, H)
    elif laser: H = np.where(H > 0.5, H + np.median(zc - zraw), H)   # mesma referência de altura do laser
    grade = np.clip(np.round((H - y0) * 10), -32000, 32000).astype('<i2')
    nivel_mar = -y0
    largada = int(PRE)
    chegada = min(int(round(fr_cheg * (n - 1))), n - 60)
    if 'chegada_em' in cfg: c_ = proj.xy(*cfg['chegada_em']); chegada = int(np.hypot(X - c_[0], Y - c_[1]).argmin())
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
    casas_dec = 2 if laser else 1
    r2 = lambda v, k=2: [round(float(t), k) for t in v]
    saida = {
        'versao': 1, 'id': ident, 'nome': cfg['nome'], 'local': cfg['local'], 'descricao': cfg['descricao'], 'descricao_invertida': cfg['descricao_invertida'],
        'fonte': 'Traçado: © colaboradores do OpenStreetMap (ODbL 1.0), via Overture Maps. Relevo: Copernicus DEM GLO-30 '
                 '© DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, programa COPERNICUS (UE e ESA).'
                 + ({'nz': ' Relevo da estrada: laser de 1 m, LINZ e conselhos regionais (CC BY 4.0).',
                     'us': ' Relevo da estrada: laser de 1 m, USGS 3DEP.',
                     'gales': ' Relevo da estrada: laser de 1 m, Welsh Government, DataMapWales (OGL v3.0).',
                     'fi': ' Relevo da estrada: modelo de 2 m a laser, Maanmittauslaitos (CC BY 4.0).',
                     'artico': ' Relevo da estrada: ArcticDEM v4.1 de 2 m, Polar Geospatial Center, com verba da NSF (CC BY 4.0).',
                     'modelo': ' Beira da estrada, saltos e chão miúdo: modelados por fotos e vídeos.'}[cfg['laser'][0] if 'laser' in cfg else 'modelo'] + (' Mata: ESA WorldCover (CC BY 4.0).' if cfg.get('mata_satelite') else '') if laser else ''),
        'nome_invertido': cfg['nome_invertido'], 'tema': cfg.get('tema', 'grecia'), 'vegetacao': cfg['vegetacao'],
        'origem_latlon': [round(float(la[largada]), 6), round(float(lo[largada]), 6)],
        'altitude_largada': round(y0), 'largada': largada, 'chegada': chegada, 'nivel_mar': round(nivel_mar, 1),
        'cristas': cristas,
        'px': r2(px, 3), 'pz': r2(pz, 3), 'py': r2(zc - y0), 'larg': r2(larg, 2),
        'sup': ''.join(str(int(v)) for v in sup),
        'secoes': {'passo': PASSO_SEC, 'ofs': OFS.tolist(), 'dir': [r2(l, casas_dec) for l in secD], 'esq': [r2(l, casas_dec) for l in secE],
                   'folgaD': r2(folgaD, 1), 'folgaE': r2(folgaE, 1)},
        'relevo': {'x0': round(gx0, 1), 'z0': round(gz0, 1), 'passo': PG, 'nx': nx_, 'nz': nz_,
                   'dm': base64.b64encode(grade.tobytes()).decode('ascii')},
    }
    if cfg.get('asfalto'):      # trechos em que o asfalto fica asfalto: [começo, fim] em m do traçado
        v = np.array([1 if (q and q not in TERRA and q != 'None') or c == 'tertiary' else 0 for c, q in zip(classe, supo)]); v[largada:largada + 40] = 0
        c = np.flatnonzero(np.diff(np.r_[0, v, 0])); saida['asfalto'] = [[int(p), int(q)] for p, q in zip(c[::2], c[1::2]) if q - p > 30]
    if 'modelo' in cfg:
        saida['saltos'] = laser.saltos; saida['cristas'] = [c for c in cristas if min(abs(c - j) for j in laser.saltos) > 60]
    if 'marcos' in cfg: saida['marcos'] = {k: [round(float(E_ - X[int(PRE)]), 1), round(float(Y[int(PRE)] - N_), 1)] for k, (E_, N_) in ((k, proj.xy(*v)) for k, v in cfg['marcos'].items())}
    if 'visual' in cfg: saida['visual'] = cfg['visual']
    if 'pontes' in cfg: saida['pontes'] = cfg['pontes']
    if 'piso' in cfg: saida['piso'] = cfg['piso']      # 'neve': a pista inteira é de neve batida, com banco de neve nas beiras
    if laser: saida['laser'] = 1; saida['banco'] = r2(banco, 3)
    if 'linha_arvores' in cfg: saida['linha_arvores'] = cfg['linha_arvores'] - y0
    if lagos and not lagos.gelo:
        rua = KD(np.stack([px[::10], pz[::10]], 1)); saida['lagos'] = lagos.saida(X[int(PRE)], Y[int(PRE)], y0, lambda x, z: rua.query(np.stack([x, z], 1))[0].min() < 1500)
    saida['casas'] = casas_perto(cfg, proj, X[int(PRE)], Y[int(PRE)], px, pz, larg)
    if cfg.get('objetos'): saida['muros'], saida['eolicas'] = objetos_perto(cfg, proj, X[int(PRE)], Y[int(PRE)], y0, px, pz, larg, laser.alt)
    if cfg.get('tema') == 'gales' or cfg.get('mata_satelite'):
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
    args = sys.argv[1:]; fazer = so_casas if '--casas' in args else main
    for ident in ([a for a in args if a != '--casas'] or ESTAGIOS):
        fazer(ident)
