// Carrega os arquivos de dados do carro. `ler(caminho)` devolve o JSON já
// interpretado (fetch no navegador, fs nos testes).
export async function carregarCarro(ler, pasta) {
  const carro = await ler(`${pasta}/carro.json`);
  const arq = { carro };
  for (const [chave, nome] of Object.entries(carro.arquivos)) {
    arq[chave] = await ler(`${pasta}/${nome}`);
  }
  return arq;
}

export async function carregarTudo(ler, base = 'dados') {
  const [arq, pneus, superficies] = await Promise.all([
    carregarCarro(ler, `${base}/carros/impreza_s3`),
    ler(`${base}/pneus.json`),
    ler(`${base}/superficies.json`),
  ]);
  return { arq, pneus, superficies };
}
