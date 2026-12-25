# Simulador de rali

- Antes de todo commit que mude o jogo, rode `node ferramentas/offline.mjs` e inclua `offline.json`. Quem baixou o jogo para jogar sem
  internet só recebe a mudança se essa lista mudar.
- O jogo não pode carregar nada de outro site (bibliotecas, letras, imagens): ele roda sem internet. Bibliotecas ficam em `js/terceiros/`.
- Testes: `node --test testes/*.test.js`.
- `main` é o site (GitHub Pages).
