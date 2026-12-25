// Escreve offline.json: a lista de todos os arquivos que o jogo usa, com o resumo (hash) e o tamanho de cada um.
// É por ela que a cópia guardada no celular sabe o que baixar e que saiu versão nova (ver js/offline.js e sw.js).
// Rode antes de publicar QUALQUER mudança no jogo:   node ferramentas/offline.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const SOLTOS = ['index.html', 'estilo.css', 'manifest.webmanifest'];
const PASTAS = { js: /\.js$/, dados: /\.(json|jpg|webp|png|bin)$/, fontes: /\.woff2$/, icones: /\.png$/, imagens: /\.webp$/ };
const resumo = (b) => createHash('sha256').update(b).digest('hex').slice(0, 20);

export function montarLista() {
  const nomes = [...SOLTOS];
  for (const [p, serve] of Object.entries(PASTAS)) {
    for (const f of readdirSync(RAIZ + p, { recursive: true, withFileTypes: true })) {
      if (f.isFile() && serve.test(f.name)) nomes.push(resolve(f.parentPath, f.name).slice(resolve(RAIZ).length + 1).replaceAll('\\', '/'));
    }
  }
  const arquivos = {};
  for (const n of nomes.sort()) { const b = readFileSync(RAIZ + n); arquivos[n] = [resumo(b), b.length]; }
  return { versao: resumo(JSON.stringify(arquivos)), arquivos };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const L = montarLista(), v = Object.values(L.arquivos);
  writeFileSync(RAIZ + 'offline.json', JSON.stringify(L, null, 1) + '\n');
  console.log(`offline.json: versão ${L.versao}, ${v.length} arquivos, ${(v.reduce((s, a) => s + a[1], 0) / 1e6).toFixed(1)} MB`);
}
