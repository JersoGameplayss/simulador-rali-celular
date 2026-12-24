// Carrega os arquivos de dados do carro. `ler(caminho)` devolve o JSON já
// interpretado (fetch no navegador, fs nos testes).
// Os números são da ficha do carro de verdade (Ultimatecarpage), para o menu; o que o
// jogo usa na física está em dados/carros.
export const CARROS = {
  impreza_s3: { nome: 'Subaru Impreza S3', curto: 'Impreza', grupo: 'Grupo A', sub: 'Grupo A, 1993', letreiro: 'GRUPO A',
    motor: 'Boxer 2.0 turbo, 5 marchas, 4x4', numeros: [['329 cv', 'potência'], ['440 Nm', 'torque'], ['1.230 kg', 'peso']] },
  audi_s1_e2: { nome: 'Audi Sport quattro S1 E2', curto: 'Audi', grupo: 'Grupo B', sub: 'Grupo B, 1985', letreiro: 'GRUPO B',
    motor: '5 cilindros 2.1 turbo, 6 marchas, 4x4', numeros: [['547 cv', 'potência'], ['590 Nm', 'torque'], ['1.090 kg', 'peso']] },
  delta_integrale: { nome: 'Lancia Delta HF Integrale Evo', curto: 'Delta', grupo: 'Grupo A', sub: 'Grupo A, 1992', letreiro: 'GRUPO A',
    motor: '4 cilindros 2.0 turbo 16V, 6 marchas, 4x4', numeros: [['330 cv', 'potência'], ['535 Nm', 'torque'], ['1.100 kg', 'peso']] },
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
