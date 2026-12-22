// Carrega os arquivos de dados do carro. `ler(caminho)` devolve o JSON já
// interpretado (fetch no navegador, fs nos testes).
export const CARROS = {
  impreza_s3: { nome: 'Subaru Impreza S3', sub: 'Subaru Impreza S3 Grupo A, 1993' },
  audi_s1_e2: { nome: 'Audi Sport quattro S1 E2', sub: 'Audi Sport quattro S1 E2 Grupo B, 1985' },
};

export async function carregarCarro(ler, pasta) {
  const carro = await ler(`${pasta}/carro.json`);
  const arq = { carro };
  for (const [chave, nome] of Object.entries(carro.arquivos)) {
    arq[chave] = await ler(`${pasta}/${nome}`);
  }
  return arq;
}

export async function carregarTudo(ler, base = 'dados', idCarro = 'impreza_s3') {
  if (!CARROS[idCarro]) idCarro = 'impreza_s3';
  const [arq, pneus, superficies] = await Promise.all([
    carregarCarro(ler, `${base}/carros/${idCarro}`),
    ler(`${base}/pneus.json`),
    ler(`${base}/superficies.json`),
  ]);
  return { arq, pneus, superficies, idCarro };
}
