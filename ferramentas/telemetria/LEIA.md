# Telemetria do ACR

Ferramentas para medir a física do Assetto Corsa Rally pela memória compartilhada
(formato do ACC: `acpmf_physics`, `acpmf_graphics`, `acpmf_static`) e comparar com o simulador.
Nada aqui lê ou copia arquivos do jogo; só a telemetria que ele publica enquanto roda.

- `rali-analisar.ps1`: lê as gravações `acr_*.bin.gz` (formato RALITEL1, abaixo) e escreve um
  relatório: canais vivos, convenções de sinal, geometria, cargas paradas, raio, marchas, motor,
  freada/tração, pneus (curva lateral e longitudinal ajustadas ao modelo do simulador, combinado,
  atraso de resposta), suspensão e direção. PowerShell 7, sem nada para instalar.
  Uso: `pwsh -File rali-analisar.ps1 -Pasta <pasta das gravações>` ou `-Arquivos a.bin.gz,b.bin.gz`.
  Desconta a gravidade em subidas, descidas e inclinações laterais (pelos pontos de contato), descobre
  se o accG inclui a gravidade e se é medido na carroceria, desconta a força das normais inclinadas pelas
  ondulações e deixa de fora saltos e pancadas. Várias passadas na mesma especial se juntam.
  Na suspensão, ajusta roda a roda a carga do pneu como mola + barra + parte geométrica da rolagem
  (centro de rolagem, pela força lateral de cada roda) + amortecedor de duas inclinações (compressão e
  retorno, com joelho) + batente + massa não suspensa vezes a aceleração do curso (e a da carroceria).
  Também mede o curso usado e o fim de curso, a cambagem pelo curso e pelo volante, as alturas da
  carroceria e do CG (e por elas a rigidez do pneu), a rolagem e a arfagem por g, a altura do CG pela
  transferência de carga, quanto da transferência passa pelas molas (anti-mergulho/agachamento) e as
  frequências, e escreve os valores no formato dos arquivos `suspensao_*.json` do simulador. Nas sessões
  sintéticas, molas e massa não suspensa saem com 1 a 3% de erro, barras com 4 a 9%, centro de rolagem,
  batente e rigidez do pneu perto do certo; as inclinações do amortecedor, com uns 15%: para acertar o
  amortecedor, compare a tabela de força por velocidade com a do mesmo analisador numa sessão sintética.
- `rali-pneus.ps1`: análise roda a roda, com a força que o ACR publica em cada pneu (força lateral,
  longitudinal e momento de alinhamento nos offsets 592/608/624 da página de física, mais carga,
  deriva, escorregamento e pontos de contato). Descobre sozinho qual offset é qual e os sinais, confere a
  soma das quatro forças contra massa × aceleração do carro (canal que não acompanha fica fora) e, por
  especial: ajusta as curvas lateral e longitudinal (μ, pico, queda, sensibilidade à carga, arado),
  μ tracionando/freando, dianteiras/traseiras, por faixa de carga e de velocidade, tabelas de força por
  deriva e por escorregamento, escorregamento combinado contra o modelo do simulador, rastro pneumático
  e momento de alinhamento das dianteiras, raio efetivo pela carga, resistência ao rolamento no ponto
  morto e o atraso do escorregamento (comprimento de relaxação) pela cinemática dos pontos de contato.
  Também mede o que o ACR passou a ter nas versões 0.5 e 0.6: o pico que muda com a carga (expoente
  varrido pelo menor erro), o arado na freada/arrancada (livre quando os dados separam, senão igual ao
  de lado), a aderência pela temperatura do núcleo (só desconta quando isso explica os dados) e o calor
  do pneu (aquecimento pelo escorregamento e pela rolagem, resfriamento pelo ar e pela velocidade).
  Para não errar na terra: a curva longitudinal usa só amostras com deriva até 1 grau (com mais, os
  ajustes de lado e de freada se puxam para um ponto errado, os dois picos baixos); pico, queda e
  sensibilidade saem de um simplex de Nelder-Mead (eles andam juntos num vale estreito); e cada trecho
  de 8 m ganha um fator de aderência comum às quatro rodas, porque o carro escorrega mais onde o chão
  tem menos aderência e isso puxaria o pico para baixo. Nas sessões sintéticas (lisa, com ondulação e
  manchas de ±5%, com pneu esquentando) o cascalho sai com o pico de lado entre 11,00° e 11,12° para
  11° de verdade. Leva perto de 1 minuto por gravação de 4 minutos.
  Mesmo uso do `rali-analisar.ps1`; o relatório sai como `pneus_<data>.txt` na pasta das gravações.
- `gerar-sintetico.mjs`: grava uma sessão sintética com a física do simulador no mesmo formato,
  para conferir os analisadores (`node gerar-sintetico.mjs saida.bin.gz [ondulada] [especifica]
  [inverter] [trocar] [semondas] [semmanchas] [verdade] [semtermico] [termicoforte] [semexpoente]
  [semaradolong]`; as quatro últimas desligam partes do pneu para conferir a análise por partes).
  Grava também a temperatura do núcleo em kelvin, como o ACR, a força de cada pneu e um
  momento de alinhamento sintético (rastro de 3,5 cm que some aos 15°); `trocar` embaralha a ordem
  desses canais para testar a identificação. Para conferir a suspensão, grava o curso máximo e o raio
  na página estática, uma cambagem sintética (o simulador não tem cambagem), a altura do CG e a do
  assoalho na frente e atrás, e imprime os valores verdadeiros de amortecedor, batente e centro de rolagem. Com
  `RALI_AJUSTE=ajuste.json`, mescla esse JSON por cima dos arquivos do carro antes de gravar (chaves
  com o nome de cada arquivo: `carro`, `suspensao_dianteira`, `suspensao_traseira`, `rodas`...), para
  passar valores candidatos pelo mesmo analisador e comparar com o ACR. Com `verdade` e `RALI_DEPURAR=1` no analisador, compara a
  força medida com a verdadeira dos pneus.
- `calibrar-suspensao.mjs`: `node calibrar-suspensao.mjs relatorio_acr.txt [--voltas 6] [--plana] [--aplicar]`
  acerta os arquivos de suspensão do simulador para que o mesmo analisador meça nele o que mediu no
  ACR: grava sessões sintéticas com valores candidatos, mede, corrige cada valor pela razão (ou pela
  diferença) e fica com a mediana das estimativas, o que cancela os vieses do método. Numa sessão
  sintética de valores conhecidos, molas e massa voltam com 1 a 3% de erro, barras 4%, amortecedor
  rápido 2%, lento na média 3% (a divisão entre compressão e retorno lentos atrás ainda erra uns 20%),
  pneu 1%, CG 1 cm. `--aplicar` grava os números nos arquivos do carro. Uns 35 s por volta.
- `compactar.py`: `python3 compactar.py [entrada.ps1] [prefixo]` gera `<entrada>.min.ps1` (só ASCII,
  sem comentários) e as partes `<prefixo>N.txt` de até 27.500 bytes para enviar.

## O que já se sabe dos canais do ACR

- `suspensionTravel` é o curso do amortecedor, não o da roda, e marca 37 mm na frente e 33 mm atrás com a
  roda pendurada. No Impreza S3, pelos pontos de contato, a roda anda 1,275 - 1,484 s metros por metro
  dele na frente e 1,230 - 1,411 s atrás (s: curso publicado, em metros), uns 10% a mais com o carro
  parado. Os analisadores daqui tratam esse canal como o da roda; o sintético grava o mesmo canal, então
  comparar um com o outro continua valendo, mas os números não vão direto para o arquivo do carro.
- O contador de pacotes (3 ms cada) pula ou repete em uns 10% das amostras, quase sempre nos trechos mais
  batidos. O tempo certo sai da distância andada dividida pela velocidade, em múltiplos de 3 ms.
- As rodas girando não inclinam a carroceria na curva (`efeito_giroscopico` 0 em `rodas.json`).
- A suspensão do Impreza em `dados/` veio de refazer o chão debaixo de cada roda (pela carga e pela posição
  da carroceria), passar por ele a suspensão do simulador com as forças horizontais gravadas e ajustar os
  valores até curso, carga, arfagem e rolagem seguirem a gravação: 2 mm e 130 N de erro mediano em 406 s,
  igual nos trechos que ficaram fora do ajuste. O `--aplicar` do `calibrar-suspensao.mjs` escreveria por
  cima desses valores.

Formato RALITEL1 (gzip, little-endian): cabeçalho `RALITEL1`, int64 frequência do relógio,
int64 início (ticks UTC), int32 P, G, S (bytes gravados de cada página); depois registros
`byte tipo (1 física, 2 gráfico, 3 estático)`, `int64 relógio`, e P, G ou S bytes.

As gravações e os relatórios ficam só no PC de quem joga; não vão para este repositório.
