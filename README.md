# Simulador de rali

Simulador de rali para o navegador, feito para o iPhone: Subaru Impreza 555 de
Grupo A (1995-96), física a 1 ms por passo, estágios de asfalto e cascalho
gerados por número, notas do copiloto e cabine do carro de rali.

Projeto pessoal, sem fins comerciais. Os valores do carro são provisórios, de
fichas públicas; nada aqui vem dos arquivos do Assetto Corsa Rally.

## Jogar no iPhone

1. Abra https://jersogameplayss.github.io/simulador-rali-celular/ no Safari.
2. Para usar o celular como volante, trave a rotação da tela em retrato
   (Central de Controle). O jogo se vira sozinho quando o celular fica deitado,
   e a imagem não gira quando você esterça.
3. Toque em **Largar** e permita o acesso a "Movimento e orientação".
4. Segure o celular deitado na posição de volante reto durante a contagem: essa
   posição vira o centro. O botão ⊙ recentraliza a qualquer momento.
5. Para abrir em tela cheia, use Compartilhar → Adicionar à Tela de Início.

## Comandos no toque

- **Acelerador:** dedo na metade direita da tela. Quanto mais alto o dedo, mais
  acelera (de 12% embaixo a 100% a um quinto do alto).
- **Freio:** dedo na metade esquerda, do mesmo jeito.
- **Direção:** girar o celular como um volante, no mesmo ângulo do volante do
  carro (relação total de 6,5:1, 195° até o batente). Sem o sensor (por
  exemplo, dentro do visualizador do Claude), arrastar o dedo para os lados.
- **FM:** freio de mão. **+ e −:** marchas (somem no câmbio automático).
- **◎** troca a câmera (perseguição, capô, cabine), **↺** volta à estrada,
  **II** pausa.

Também funciona com controle Bluetooth (RT/LT, analógico esquerdo) e teclado
(setas ou WASD, espaço, E/Q, C, R, Esc).

## Testes da física

```
node --test testes/*.test.js
```

Equilíbrio de forças e momentos do carro inteiro, simetria, transferência de
carga, rolagem e arfagem, aderência por superfície, marchas, velocidade máxima,
desaceleração livre, freio de mão, queda livre, círculo de atrito, convergência
do passo de tempo, pista inclinada e energia.
