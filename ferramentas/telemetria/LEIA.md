# Telemetria do ACR

Ferramentas para medir a física do Assetto Corsa Rally pela memória compartilhada
(formato do ACC: `acpmf_physics`, `acpmf_graphics`, `acpmf_static`) e comparar com o simulador.
Nada aqui lê ou copia arquivos do jogo; só a telemetria que ele publica enquanto roda.

- `rali-analisar.ps1`: lê as gravações `acr_*.bin.gz` (formato RALITEL1, abaixo) e escreve um
  relatório: canais vivos, convenções de sinal, geometria, cargas paradas, raio, marchas, motor,
  freada/tração, pneus (curva lateral e longitudinal ajustadas ao modelo do simulador, combinado,
  atraso de resposta), suspensão e direção. PowerShell 7, sem nada para instalar.
  Uso: `pwsh -File rali-analisar.ps1 -Pasta <pasta das gravações>` ou `-Arquivos a.bin.gz,b.bin.gz`.
- `gerar-sintetico.mjs`: grava uma sessão sintética com a física do simulador no mesmo formato,
  para conferir o analisador (`node gerar-sintetico.mjs saida.bin.gz`).

Formato RALITEL1 (gzip, little-endian): cabeçalho `RALITEL1`, int64 frequência do relógio,
int64 início (ticks UTC), int32 P, G, S (bytes gravados de cada página); depois registros
`byte tipo (1 física, 2 gráfico, 3 estático)`, `int64 relógio`, e P, G ou S bytes.

As gravações e os relatórios ficam só no PC de quem joga; não vão para este repositório.
