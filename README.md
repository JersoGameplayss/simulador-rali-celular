# Simulador de rali

Simulador de rali para o navegador, feito para o iPhone: Subaru Impreza 555 de
Grupo A (1995-96), física a 1 ms por passo, estágios de asfalto e cascalho
gerados por número, pistas de treino, estradas de verdade de trechos de rali, de terra, de cascalho e
de neve, notas do copiloto e cabine do carro de rali.

Projeto pessoal, sem fins comerciais. O Impreza foi medido na telemetria de uma
sessão no Assetto Corsa Rally (Impreza S3, cascalho, Cwmbiga): massa, suspensão,
pneu, motor, câmbio, diferenciais e direção. Seguem estimados a 5ª marcha, os freios
(o ABS estava ligado na gravação) e a aderência no asfalto, no cascalho solto e na
grama. O Audi e o Lancia Delta usam valores provisórios, de fichas públicas (no Delta, o
câmbio de seis marchas é o da ficha de homologação). Nada aqui vem dos arquivos do jogo.

## Jogar no iPhone

1. Abra https://jersogameplayss.github.io/simulador-rali-celular/ no Safari.
2. Para usar o celular como volante, trave a rotação da tela em retrato
   (Central de Controle). Com a página em pé, o jogo se deita sozinho, do lado
   em que o celular estava deitado (ou, com o sensor, do lado para onde ele está
   deitado), e a tela não troca de lado quando você esterça. Se a imagem ficar de
   cabeça para baixo, vire o celular.
   Com **Imagem nivelada** ligada (menu e pausa), a imagem gira ao contrário do
   celular pelo sensor de movimento: o horizonte fica parado e a estrada continua
   reta na sua frente enquanto você vira o volante. A imagem fica reta na
   posição do volante reto (marcada na contagem e no ⊙). Desligada, a imagem
   gira junto com o celular.
3. Toque em **Largar** e permita o acesso a "Movimento e orientação".
4. Segure o celular deitado na posição de volante reto durante a contagem: essa
   posição vira o centro (do volante e da imagem nivelada). O botão ⊙
   recentraliza os dois a qualquer momento.
5. Tela cheia: o Safari do iPhone não deixa um site ocupar a tela toda. Toque em
   ••• ao lado do endereço, Compartilhar, Adicionar à Tela de Início (com "Abrir
   como App Web" ligado) e jogue pelo ícone Rali. No Android, iPad e computador,
   o botão Tela cheia do menu e da pausa já resolve.
   Para jogar **sem internet**, abra pelo ícone Rali ainda com internet e toque em **Baixar para jogar sem internet**
   (46 MB, melhor no wi-fi). Ver [Sem internet](#sem-internet).
6. Câmbio: Manual ou Automático em Ajustes (e na pausa).

## Menu

Na tela inicial o carro escolhido aparece em 3D numa garagem, com os botões à
esquerda e o Largar à direita. **Garagem** troca de carro (arraste para girar) e
mostra a ficha do carro de verdade; **Pistas** mostra o mapa, com o relevo real nas
estradas de verdade, e o perfil de altitude; **Ajustes** e **Comandos** têm o resto.
A cena da garagem está em `js/garagem.js` e o mapa em `js/mapa.js`.

## Estágios

- **Treino (cascalho):** uns 3,2 km de curvas emendadas, sem reta no meio, para os dois lados,
  em terreno quase plano e sem barranco. O número muda o desenho.
  - **Só curvas 3:** raio de 39 a 50 m.
  - **Só curvas 4:** raio de 61 a 78 m.
  - **Alternando 3 e 4:** uma de cada; na metade repete uma, para a 3 passar para o outro lado.
- **Brasil (asfalto e paralelepípedo): Estrada da Graciosa**, 16,7 km no Paraná, do Rio Mãe Catira ao Portal, de 159 a 904 m: a subida da Serra
  do Mar debaixo da Mata Atlântica, com 7,3 km de paralelepípedo, muretas de pedra, hortênsias, a Ponte de Ferro e os recantos com público. A pedra
  segura menos que o asfalto, faz o carro tremer e, molhada, escorrega. A especial do Rally da Graciosa de 2024 tinha 25,1 km e começava antes, na baixada.
- **Monte Carlo (asfalto e neve): Col de Turini**, 15,5 km nos Alpes Marítimos franceses, de 535 a 1.607 m, no traçado do Rali de Monte
  Carlo de 2023: caminhos estreitos de Camp de Millo a La Bollène-Vésubie, o túnel na rocha e os grampos da M70 até o passo. Em janeiro:
  seco embaixo, molhado no meio e neve pisada em cima, e cada um segura de um jeito.
- **País de Gales (asfalto): Great Orme**, 8,0 km em volta do morro de calcário de Llandudno, o traçado do Rali da Grã-Bretanha
  de 2018, de 5 a 129 m: a Marine Drive, com o paredão de um lado e o muro de pedra e o mar do outro, e o final nas ruas da
  cidade, entre grades, blocos de concreto e público. Toda de asfalto seco.
- **Suécia (neve): Vargåsen**, 14,2 km de estrada de floresta em Värmland, do Rali da Suécia, de 188 a 376 m, com o
  salto Colin's Crest a 1,5 km da chegada. É a única toda de neve: pista batida, com os pneus valendo como os de prego, e neve
  funda fora dela, que segura e afunda o carro.
- **Portugal (cascalho): Fafe**, 11,1 km de serra, de 462 a 740 m: as eólicas, a Casa do Penedo, o asfalto do
  Confurco e o salto da Pedra Sentada, do Rali de Portugal.
- **Islândia (cascalho): Djúpavatn**, 23,4 km da estrada 428, do Rali de Reykjavík, de 27 a 230 m: escória escura entre a
  lava com musgo e o paredão de Sveifluháls, o lago Djúpavatn e a descida até perto do mar.
- **Nova Zelândia (cascalho), com relevo a laser de 1 m:**
  - **Whaanga Coast**, 17,4 km pela Whaanga Road e vizinhas, ao sul de Raglan, de 9 a 240 m,
    entre o monte Karioi e o mar de Tasman.
  - **Motu**, 14,8 km da Motu Road (a estrada inteira tem 48 km), de 362 a 641 m.
- **Estados Unidos: Pikes Peak 1987**, 19,6 km, de 2859 a 4289 m, com relevo a laser de 1 m.
  Hoje a estrada é de asfalto; aqui ela é de cascalho, como em 1987 (o asfalto veio entre 2002 e 2011).
- **Finlândia (cascalho): Ouninpohja**, 13,0 km, com relevo a laser de 2 m. Os 13 km do lado leste da estrada
  Ouninpohjantie (a estrada inteira tem 17,4 km), de 120 a 179 m.
- **Argentina (cascalho): El Cóndor–Copina**, 16,0 km pela estrada velha das Altas Cumbres
  (RP 14), de 2151 a 1442 m. O caminho é o da estrada; a largada e a chegada exatas do rali
  não estão no mapa.
- **Asfalto e terra:** estágio gerado pelo número (o mesmo número dá sempre o
  mesmo estágio), começa no asfalto e passa para o cascalho.
- **Grécia (terra):**
  - **Loutraki** (Coríntia): 10,3 km de Kallithea, na beira de Loutraki, até
    Nea Politia, subindo a serra Gerania de 270 a 584 m.
  - **Elatia–Zeli** (Ftiótida): 11,5 km pela estrada de terra Elatia–Zeli, de
    240 a 721 m.
  - **Invertido:** as duas no sentido contrário.
  - **Serra sorteada:** estágio grego gerado pelo número, só de terra, com grampos,
    corte na rocha de um lado e barranco do outro.

- **País de Gales (cascalho), floresta Hafren, com relevo a laser de 1 m:**
  - **Cwmbiga–Afon Biga:** 11,0 km, da ponte de Cwmbiga em volta do morro Fuches e
    de volta pelo vale do rio Biga, de 306 a 499 m. Primeira metade travada, segunda
    rápida.
  - **Afon Bidno–Severn:** 4,4 km, do rio Bidno até a ponte do Severn em
    Rhyd-y-benwch, de 314 a 444 m.
  - **Invertido:** as duas no sentido contrário.

Os nomes e os comprimentos de Gales são os dos trechos de rali usados ali. Nenhuma
lista pública dá as coordenadas: o caminho foi achado no mapa, seguindo só estrada
florestal entre os lugares do nome. No trecho maior o comprimento bate com o
divulgado; no menor é a melhor combinação, sem confirmação.

Nas seis estradas com laser (Whaanga, Motu, Pikes Peak, Ouninpohja, Cwmbiga e Bidno), a altura e a inclinação da pista, as valetas e os barrancos são os
medidos, sem árvores. O traçado do mapa foi encaixado no leito da estrada que o laser mostra. A
largada e a chegada foram escolhidas aqui: as do rali, em Whaanga e Motu, não estão no mapa.

Em **Djúpavatn** o relevo é o do ArcticDEM, uma malha de 2 m medida por satélite. Ela mostra a encosta, a lava e as
crateras, mas não a pista, e o mapa erra o lugar da estrada em 4,8 m na média. O traçado foi levado para o meio da estrada
que aparece em seis fotos do Sentinel-2, alinhadas entre si; medido numa foto aérea, o erro médio ficou em 1,9 m. O
perfil é o da malha, alisado, e mais ainda onde a estrada corta encosta íngreme, porque lá uns metros de lado viram
altura: as cristas e as descidas são as de verdade, a ondulação miúda não.

**Fafe** não tem laser aberto. Os morros, as subidas e a crista dos três saltos são os do relevo de 30 m do Copernicus; o
que ele não mostra (os barrancos, a pista afundada, a rampa e o arredondado de cada salto, o chão miúdo) é modelado por
fotos e vídeos do trecho (`ferramentas/modelado.py`). O traçado do mapa cai em cima da estrada da foto aérea, com uns 2 m
de diferença. O asfalto da largada, da aldeia e do Confurco está onde o mapa diz.

**Col de Turini** vem quase todo do IGN, o instituto geográfico francês, que tem laser de 0,5 m do país (LiDAR HD). O eixo é o meio da pista que
o laser mostra, e dele também saem a altura, a inclinação para os lados, a largura (de 3,2 a 8,8 m), os parapeitos e arrimos, as paredes de apoio, os
arcos do viaduto, as bocas do túnel, o relevo de 10 m em volta, 32.699 árvores e a forma dos telhados de 172 casas; as outras 1.237 vêm do mapa, com a
altura dele. O começo e o fim da especial são os do mapa oficial de 2023. O laser não mostra, e foi feito por vídeos ou escolhido: em que lances a
beira tem metal ou madeira no lugar da pedra, o desenho dos arcos das pontes, o pilar e a janela da boca de baixo do túnel, a cor das fachadas, e onde a pista está
molhada ou com neve, que segue a altitude, a sombra do morro e das árvores e os regatos. O quanto cada piso segura foi escolhido, não medido. No tabuleiro do Pont du Véséou a
pista ocupa todo o vão entre as grades. Os dois grampos mais fechados dos caminhos de baixo não são exatos: em La Bollène os dois lados da curva ficam a menos
de 6 m um do outro, e os carros viram usando o largo da rua. No jogo a curva é mais aberta, até uns 6 m para fora da de verdade ali e 3 m no outro grampo, e a casa
da esquina perdeu o canto que cairia na pista (`ferramentas/turini.py`).

**Estrada da Graciosa** não tem laser aberto (`ferramentas/graciosa.py`). O traçado do mapa foi levado para o meio do vão que a estrada abre na mata, no mapa de
altura de copa de 1 m; as subidas são as do ANADEM, o relevo brasileiro de 30 m já sem a altura das árvores, alisadas para a estrada não ter degrau. Onde há
paralelepípedo, as pontes, os rios, os recantos e as construções são os do mapa. A posição e a altura de 33 mil árvores vêm do mapa de copa, que funde copas
vizinhas da mata fechada: 13 mil são picos que ele mostra, e as outras preenchem o que há entre eles. Por dentro das curvas, a planta que taparia a pista de
quem vem é baixada até a linha de visão do piloto ou dá lugar a uma de tronco limpo (`js/visada.js`): ali a altura não é a medida. Modelados por fotos e vídeos:
o corte do barranco, em que lances há mureta ou defensa, as placas, o Portal, os quiosques e as casas. A largura (de 6,2 a 7,1 m) e o quanto a pedra segura,
seca e molhada, foram estimados; onde a pista está úmida segue a sombra das copas e os regatos.

**Great Orme** é a mais medida depois dele. O laser de 1 m do governo de Gales tem o chão e o que está em cima dele, e a
diferença entre os dois mostra o muro de pedra do lado do mar: é por ele que o traçado do mapa foi levado para o meio da pista (1,3 m na
média, até 6 m; `ferramentas/orme.py`). Do laser também vêm o paredão, em seções a cada 2 m, a altura do muro, a dos prédios, as moitas e árvores, os
postes e o píer. Não são medidos: a largura da pista (5,2 m na Marine Drive e 7 m na cidade), a do passeio, o arrimo baixo do pé das
encostas e o lugar exato das grades e dos blocos, que seguem fotos e vídeos do rali. Quem bate no muro raspa nele e volta para a pista.

**Vargåsen** também não tem laser aberto. O chão é a média de dois relevos de satélite (ArcticDEM de 2 m e Copernicus de
30 m) menos a altura das copas, que os dois contam como chão; depois disso eles ainda diferem em 2,6 m. O traçado do mapa
errava 5 m na média (até 14 m) e foi levado para o meio do corredor entre as árvores. A subida e a descida longas são as do
satélite. A ondulação, os bancos de neve (de 5 a 70 cm) e a crista do Colin's Crest são modelados: o satélite não mostra a
crista, e ela tem 3,7 m e uma mudança de rampa de 11%, a conta que dá o recorde de lá, 45 m a 165 km/h. A aderência na
neve foi escolhida para o tempo do piloto de teste ficar perto do dos carros do rali (90 a 105 km/h de média), não medida.

O que cobre o chão também é do lugar, posto por `ferramentas/cobertura.py`:

- **Árvores:** cada uma a até 125 m da estrada, na posição e com a altura do mapa de altura de copa
  de 1,2 m (Meta e World Resources Institute). A espécie é escolhida pela região e pela altura.
- **Granito de El Cóndor** (`ferramentas/penas.py`, `js/penas.js`): as formações da beira da estrada são
  as de verdade, com o lugar e o contorno achados em foto aérea (grade de 1 m perto da estrada, até 300 m
  dela). A altura é estimada pela sombra, pela largura e pela aspereza, e a superfície é inventada.
  O carro bate nelas.
- **Pontes de El Cóndor:** as quatro pontes pênseis perto de Copina estão no lugar e com o vão do mapa e da
  foto aérea (15 a 23 m), com piso de 3,4 m. O desenho segue fotos de turismo e do rali: torres de pedra lavrada em obelisco,
  cabo de aço, guarda-corpo de ferro em X, vigas com treliça, guias de madeira e capim-dos-pampas nas pontas. Não deu para
  saber qual foto é de qual ponte, fora a segunda a partir de Copina (a de zarcão); a pintura das outras é escolhida.
  A fundura do arroio é inventada. As torres param o carro e quem sai de lado cai no arroio (o guarda-corpo é só desenho).
- **Costa de Whaanga** (`ferramentas/relevo_laser.py`): o relevo ao redor (o Karioi, as falésias, as grotas e
  a praia) é o do laser, numa grade de 60 m e, até 900 m da estrada, numa de 20 m que o jogo só desenha de
  perto. As árvores também são as do laser (superfície menos chão): umas 33 mil copas, cada uma no lugar e
  com a altura medida, mais juntas perto da pista. A espécie é escolhida pela altura e pelo lugar (mata
  fechada, kānuka, feto arbóreo, árvore-repolho, linho), não é a de cada árvore. O mar tem a cor da foto do
  Sentinel-2 e a linha da costa do laser; a espuma, a ondulação e o reflexo do céu são desenhados. O barro
  ocre no pé dos barrancos e a rocha escura nas falésias seguem o que a foto aérea mostra, mas o lugar de
  cada mancha é sorteado. O horizonte do lado do mar é só mar. As cores foram conferidas com quadros de
  vídeos gravados no trecho (ralis de 2010, 2017, 2018 e 2022 e o campeonato neozelandês): o capim, que o
  satélite vê de cima e mostra cáqui, foi puxado para o verde que se vê da estrada (só onde o
  infravermelho diz que é capim); a estrada tem duas trilhas de barro batido bege, com brita cinza miúda
  solta no meio e nas beiras; o céu tem cúmulos de base reta. Quanto puxar o verde foi acertado a olho
  pelos quadros, não medido.
- **Pikes Peak** (`ferramentas/cobertura.py`, `ferramentas/relevo_laser.py`): o relevo ao redor é o do laser
  do USGS (grade de 60 m e, até 900 m da estrada, de 20 m), no lugar do relevo Copernicus de 30 m, que
  contava as copas como chão. O mapa de altura de copa dá o lugar de cada árvore, mas lê baixo na mata
  fechada da montanha: em nove quadros de mata do levantamento a laser El Paso 2018, no lado leste do
  maciço (de 3.190 a 3.480 m), os topos das copas medem de 1,7 a 2,6 vezes o que o mapa diz, e a altura de
  todas as árvores foi multiplicada por 2,2. Esse laser não cobre a mata da própria estrada: a correção é
  a dos quadros vizinhos, não medida árvore a árvore. O mapa também junta copas encostadas, e o jogo põe
  uma ou duas vizinhas sorteadas ao lado de cada árvore da mata. A espécie (espruce, abeto, pinheiro,
  álamo) é escolhida pela altitude e pela altura. Os blocos de granito a partir de 4 m² são os que o laser
  de 1 m mostra, no lugar e com o tamanho medido; as pedras menores são sorteadas, mais onde o laser mostra
  chão áspero. A foto do chão é de 21 de junho de 2025, véspera da corrida daquele ano, e a neve vem dela:
  a parte de cada quadro de 10 m coberta de neve (pela mistura de rocha e neve no visível e no
  infravermelho) vai num mapa à parte, são 45 ha, e o jogo recorta manchas de borda viva. O contorno de
  cada mancha dentro do quadro é sorteado. Junto da estrada só há neve do km 13 em diante. As cores da
  estrada (terra batida clara de granito), do barranco, da tundra e do céu seguem a foto aérea e
  miniaturas de vídeos do trecho (as subidas de 1987 e 1988, ainda na terra, e gravações atuais) e foram
  acertadas a olho.
- **Estrada da Graciosa** (`js/graciosa.js`, `js/graciosa_mata.js`, `js/graciosa_obras.js`, `js/graciosa_vila.js`, `js/texturas_graciosa.js`): as plantas (figueira,
  jacatirão, embaúba, juçara, araucária, samambaiaçu, caeté, bambu, hortênsia) são montadas em 3D com folhas, cascas e galhos escaneados do Poly Haven e viram figuras
  com a luz já dentro (`ferramentas/plantas/`, `ferramentas/graciosa_texturas.py`); as espécies são escolhidas pela altura de cada árvore e pela altitude, não
  medidas. No jogo cada uma é um retângulo virado para quem passa, juntado aos vizinhos num desenho só. A mais de uns 40 m da estrada a mata é uma superfície na
  altura das copas, com a cor do Sentinel-2. O sol que passa entre as folhas, a mureta com musgo, a faixa amarela gasta e as folhas caídas são desenhados. O ponto
  exato de cada pessoa, carro parado e bandeira é inventado, e as faixas só têm nomes de lugar.
- **Col de Turini** (`js/turini.js`, `js/turini_mata.js`, `js/turini_muros.js`, `js/turini_vila.js`, `js/turini_rua.js`): as árvores são as que o laser vê, com a
  altura medida; a espécie (faia, carvalho, pinheiro-silvestre, abeto, pícea) vem do mapa florestal do IGN e da cor da foto aérea. A foto é de verão: a cor
  dela foi levada para o inverno, com as folhosas sem folha, e a neve entra por cima conforme a altitude, a inclinação e a sombra. As casas têm o contorno do mapa e o telhado
  do laser, com a cor de telha da foto; janelas, persianas, varandas e a cor das paredes são desenhos genéricos da região. Placas, marcos de quilômetro (na posição do
  mapa), divisas, varas de neve, o monumento e as setas do passo seguem fotos e vídeos do lugar. O público fica nas zonas oficiais de 2023 e nos grampos; o ponto
  exato de cada pessoa, bandeira e carro parado é inventado, e as faixas só têm nomes de lugar.
- **Great Orme** (`js/orme.js`, `js/orme_detalhes.js`, `js/llandudno.js`, `js/llandudno_rua.js`): as 18 mil moitas e árvores são as que o
  laser vê; a espécie (samambaia, tojo, espinheiro, sicômoro, azinheira) é escolhida pela altura, pela inclinação e por talhões. A cor do
  chão vem do Sentinel-2 e do mapa de vegetação do País de Gales, com a rocha onde o laser mostra parede. Os prédios têm o contorno do
  mapa e a altura do laser, com o desenho genérico das casas vitorianas da cidade (bay windows, platibanda, água-furtada, lojas embaixo); a
  cor de cada um é sorteada. A portaria de pedra, o farol, o obelisco e o píer estão no lugar certo, redesenhados por fotos. As grades, as faixas (só
  nomes de lugar), as balas de feno, o telão, o público, as cabras da Caxemira, os bancos, as placas e o ARAF/SLOW do chão seguem fotos e
  vídeos do lugar e do rali, mas o ponto exato de cada um é inventado.
- **Vargåsen** (`js/suecia.js`): as 33 mil árvores são as do mapa de altura de copa. O jogo calcula a sombra de cada uma com o
  sol do meio-dia de fevereiro (17,5° acima do horizonte, ao sul): ela tapa 85% da pista, e o sol só entra nas falhas da
  mata. A espécie (espruce, pinheiro, bétula) é sorteada em talhões, com mais bétula onde o satélite vê menos copa verde. A
  foto do chão é a do Sentinel-2 de 7 de março de 2024; os campos já sem neve e o gelo dos lagos foram pintados de branco.
  As casas estão no lugar do mapa, com o desenho genérico de madeira vermelha. O público, o arco, as tendas, as faixas (só
  nomes de lugar), as fogueiras e as plaquinhas de distância do Colin's Crest seguem fotos do rali, mas o lugar exato de
  cada coisa é inventado.
- **Fafe** (`js/lugares.js`): as árvores são as do mapa de altura de copa; a espécie (eucalipto, pinheiro-bravo, carvalho)
  é escolhida pela altura e por talhões sorteados. Os penedos de granito são os que o satélite mostra. As casas, os muros
  de pedra e as 52 eólicas estão no lugar do mapa; as eólicas têm o rotor de 87 m do parque, e os 78 m de torre são
  suposição. A Casa do Penedo foi desenhada por fotos, no lugar certo. O público, as faixas, o guarda-corpo e o pórtico
  do salto ficam onde ficam no rali, mas o desenho é inventado, e as faixas só têm nome de lugar. A giesta em flor, a
  urze, os fetos e o capim são sorteados nas manchas de mato e de pasto que o satélite separa.
- **Djúpavatn** (`js/lugares.js`, `js/agua.js`): musgo, capim e escória nua vêm da foto do Sentinel-2 de 14 de julho de
  2025. Os lagos são os do mapa, no nível medido pelo ArcticDEM. A cor da estrada muda por trecho (cinza, castanha,
  alaranjada), como na foto aérea. Os blocos de lava, as poças e os postes amarelos da beira são sorteados.
- **Pedras soltas** (Grécia): as manchas de rocha são as que o satélite mostra
  (10 m). O tamanho e o lugar de cada pedra dentro da mancha são sorteados.
- **Cor do chão:** foto do Sentinel-2 (10 m) por cima do relevo, com a textura dando só o grão.

O relevo de longe é desenhado depois do resto do chão e das árvores: quase todo ele fica atrás deles, e
assim a placa de vídeo descarta esses pixels pela profundidade em vez de pintar duas vezes.

Na beira das estradas de verdade ficam as casas do mapa (posição e tamanho reais, desenho
genérico), cercas onde não é mata, placas nas curvas fechadas e público atrás da fita. Em El Cóndor o público é maior, em figuras 2D, também em cima das pedras,
com bandeiras, barracas e muretas de pedra na beira do barranco. As cercas, as placas, as muretas e o público são inventados e nada disso entra na física (`js/beira.js`).

As estradas são as estradas reais, ponto a ponto: o traçado vem
do OpenStreetMap e a altitude do laser, do ArcticDEM (Djúpavatn e Vargåsen) ou, em El Cóndor, Loutraki, Elatia e Fafe, do relevo Copernicus (30 m). As curvas e o perfil
foram só suavizados (o mapa é uma linha de pontos e o relevo tem um ponto a cada
30 m). O terreno dos dois lados e os morros e o mar ao redor vêm do mesmo relevo.

Fontes e licenças:

- Traçado: © colaboradores do OpenStreetMap, lido do Overture Maps (tema
  transportation; em Gales, também os contornos de mata do tema base). Os arquivos `dados/estagios/*.json` são derivados do
  OpenStreetMap e ficam sob a [ODbL 1.0](https://www.openstreetmap.org/copyright).
- Relevo: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 e © Airbus Defence and
  Space GmbH 2014-2018, fornecido pelo programa COPERNICUS da União Europeia e
  da ESA.
- Relevo a laser de Ouninpohja: modelo de elevação de 2 m do Maanmittauslaitos (National Land Survey
  of Finland), pelo Paituli (CSC), CC BY 4.0.
- Relevo a laser de Cwmbiga, Bidno e Great Orme (este também com a superfície): © Welsh Government, DataMapWales, Open Government Licence v3.0.
- Relevo da Estrada da Graciosa: ANADEM v1, UFRGS e ANA, e, nas montanhas de longe, o Copernicus. Folhas, cascas, pedras e pisos: Poly Haven, CC0.
- Col de Turini: © IGN, LiDAR HD, RGE ALTI, BD TOPO, BD ORTHO e BD Forêt, Licence Ouverte Etalab 2.0, adaptados (a foto aérea foi levada do verão para o
  inverno). O trecho segue o mapa oficial do Rali de Monte Carlo de 2023.
- Vegetação de Great Orme: mapa Phase 1, Open Government Licence v3.0. "Contains Natural Resources Wales information © Natural Resources Wales
  and Database Right. All rights reserved. Contains Ordnance Survey Data. Ordnance Survey Licence number AC0000849444. Crown Copyright and Database Right."
- Relevo a laser de Whaanga e Motu: LINZ (Toitū Te Whenua) e os conselhos regionais da Nova
  Zelândia, CC BY 4.0. Em Whaanga, também o relevo ao redor, a mata e as árvores (levantamento
  Waikato 2021, modelos de chão e de superfície de 1 m). De Pikes Peak: USGS 3DEP, domínio público
  (modelos de 1 m da estrada e do relevo ao redor e a nuvem de pontos El Paso 2018, usada só para
  acertar a altura das árvores).
- Relevo de Djúpavatn e, com o Copernicus, de Vargåsen: ArcticDEM v4.1, mosaico de 2 m, CC BY 4.0. "DEMs provided by the Polar Geospatial Center under
  NSF-OPP awards 1043681, 1559691, 1542736, 1810976, and 2129685" ([doi:10.7910/DVN/3VDC4W](https://doi.org/10.7910/DVN/3VDC4W)).
- Mata em volta de Ouninpohja, Motu, Pikes Peak e Fafe: ESA WorldCover, via Overture Maps, CC BY 4.0.
- Árvores (menos as de Whaanga, Great Orme e Col de Turini): mapa de altura de copa v2, Meta e World Resources Institute, CC BY 4.0.
- Cor do chão, rocha à vista e neve: contém dados Copernicus Sentinel-2 modificados (2023 a 2025).
- Granito de El Cóndor: contornos traçados sobre Esri World Imagery (Esri, Maxar, Earthstar Geographics e
  a comunidade GIS). A foto não faz parte do jogo. Em Whaanga a mesma foto serviu só de referência para
  conferir as cores e a posição das árvores, e quadros de vídeos do trecho no YouTube, para as cores do
  capim, da estrada e do céu. Em Pikes Peak, a foto aérea e miniaturas de vídeos do trecho serviram do
  mesmo jeito, só de referência, e em Fafe, Djúpavatn, Vargåsen, Great Orme, Col de Turini e Estrada da Graciosa também. Nada desses vídeos faz parte do jogo.
- Construções, eólicas, muros e lagos: Overture Maps (temas buildings e base), com dados do OpenStreetMap, ODbL 1.0.

Para montar de novo ou acrescentar outra estrada (Python com requests, numpy,
scipy, pyarrow, shapely, tifffile, imagecodecs e pyproj):

```
python ferramentas/estagio_real.py loutraki elatia cwmbiga bidno ouninpohja condor whaanga motu pikes fafe djupavatn vargasen orme
python ferramentas/estagio_real.py --casas loutraki      # só refaz as construções
python ferramentas/cobertura.py loutraki                  # árvores, pedras e foto do chão (depois do outro)
python ferramentas/penas.py condor                        # granito da beira da estrada (por último)
python ferramentas/relevo_laser.py whaanga pikes fafe djupavatn vargasen   # relevo ao redor mais fino (em Whaanga, também árvores e mar; depois do cobertura.py)
python ferramentas/orme.py                               # Great Orme: muros, seções, prédios, plantas e fotos do chão (depois do estagio_real.py orme)
python ferramentas/turini.py                             # Col de Turini: tudo (baixa uns 2 GB do IGN)
python ferramentas/graciosa.py                           # Estrada da Graciosa: tudo, menos as figuras
ASSADO=... PH=... python ferramentas/graciosa_texturas.py  # as figuras das plantas e os pisos (ver ferramentas/plantas/assa.mjs)
```

Na primeira vez baixa as estradas da área (uns 4 MB) e os quadrados do relevo
(30 a 40 MB cada) para `ferramentas/geo_dados/`. Uma estrada nova é uma entrada
em `ESTAGIOS`, com os pontos por onde ela passa.

## Luz da cabine

A sombra dentro do carro não é calculada no celular. `ferramentas/assar_luz.mjs` monta o
carro como o jogo monta, solta raios de cada vértice da cabine (céu nublado entrando pelas
janelas, sombras e várias voltas de luz rebatida, com a cor de cada peça) e grava o
resultado em `dados/luz/<carro>.bin`, um byte por canal e por vértice. O jogo só lê o
arquivo e pinta os vértices. Onde a luz muda depressa a malha da cabine é partida mais
fina, para a sombra ter onde cair.

```
node ferramentas/assar_luz.mjs impreza_s3
node ferramentas/assar_luz.mjs audi_s1_e2
node ferramentas/assar_luz.mjs delta_integrale
```

Precisa do playwright. Rode de novo sempre que a cabine de um carro mudar: se o número de
vértices não bater com o arquivo, o jogo avisa no console e usa a luz simples de antes.

## Texturas da cabine

`js/trama.js` desenha, na hora de abrir o jogo, nove camadas de 256 x 256 que emendam nas bordas:
plástico granulado, flocado, tecido, cinto, chapa pintada, plástico liso, kevlar, metal e uma de uso
(manchas, riscos e poeira). Cada cor de peça tem o seu material na tabela `TRAMAS` de cada cabine, e
`TRAMAS_BRILHO` nas peças brilhantes; a força do relevo, do brilho e do desgaste fica em `LISTA`.
A luz assada continua valendo, porque a malha não muda. O desenho foi acertado a olho por fotos dos
carros (Delta de fábrica, Audi do museu Petersen, Impreza da Prodrive), que não fazem parte do jogo.

## Comandos no toque

- **Acelerador:** dedo na metade direita da tela. Quanto mais alto o dedo, mais
  acelera (de 12% embaixo a 100% a um quinto do alto).
- **Freio:** dedo na metade esquerda, do mesmo jeito.
- **Deslizar para cima** (botão abaixo do Largar, na pausa e nos Ajustes): o dedo
  apoiado em qualquer lugar é 0% e, quanto mais ele sobe dali, mais freia ou
  acelera (100% com um pouco mais de um quarto da altura da tela). Descendo, o
  ponto de apoio desce junto. O iPhone sem 3D Touch não mede a força do dedo: o
  sistema só passa um ponto e um raio arredondado em degraus (a ponta dá 25 px, o
  dedo achatado 38, nada no meio).
- **Direção:** girar o celular como um volante, no mesmo ângulo do volante do
  carro (relação total de 6,5:1; até o batente, 243° no Impreza, 195° no Audi e 228° no Delta). Em **Sensibilidade do giro**
  (Ajustes) o volante pode girar até 4 vezes o celular (61° e 49° até o batente). Sem o sensor (por
  exemplo, dentro do visualizador do Claude), arrastar o dedo para os lados.
- **FM:** freio de mão. **+ e −:** marchas (somem no câmbio automático).
- **Câmbio automático:** sobe onde a marcha de cima passa a dar mais força na
  roda (no Impreza, 6140 rpm da 1ª para a 2ª, 5700 a 5900 nas outras), reduz freando com
  punta-taco e segura a marcha com o volante muito virado. Ré: parado, segure o
  freio por meio segundo; na ré o freio anda para trás e o acelerador volta à 1ª.
- **◎** troca a câmera (perseguição, capô, cabine), **↺** volta à estrada,
  **II** pausa.

Também funciona com controle Bluetooth (RT/LT, analógico esquerdo) e teclado
(setas ou WASD, espaço, E/Q, C, R, Esc).

## Sem internet

O botão **Baixar para jogar sem internet**, na tela inicial, guarda o jogo inteiro no aparelho: carros, pistas, o motor 3D
(`js/terceiros/`, three.js 0.170) e as letras (`fontes/`). No iPhone, o que o Safari guarda não vale para o ícone da Tela de
Início, por isso o download é feito pelo ícone. Se a conexão cair, ele continua de onde parou; durante a corrida, espera.
Ajustes mostra o estado da cópia e tem **Apagar a cópia**.

Com internet, o jogo confere a versão do site ao abrir. Se saiu uma nova, abre a do site e baixa para a cópia só os arquivos que
mudaram. Sem internet, ou se o site não responde em 2,5 s, abre a cópia. As duas nunca se misturam (`sw.js` e `js/offline.js`).

**Antes de publicar qualquer mudança**, rode `node ferramentas/offline.mjs`: ele refaz `offline.json`, a lista de arquivos com
o resumo de cada um. Sem isso, quem baixou o jogo continua na versão antiga, mesmo com internet. `testes/offline.test.js` acusa
a lista vencida. O jogo não pode buscar nada em outro site.

## Testes da física

```
node --test testes/*.test.js
```

Equilíbrio de forças e momentos do carro inteiro, simetria, transferência de
carga, rolagem e arfagem, aderência por superfície, marchas, velocidade máxima,
desaceleração livre, freio de mão, queda livre, círculo de atrito, convergência
do passo de tempo, pista inclinada e energia. Nas estradas de
verdade: comprimento e altitude das estradas reais, terreno sem degraus, valetas, e o piloto automático de teste
completa os dois sentidos sem sair da estrada.
