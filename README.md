# Triplo

Um marcador automático de dardos com câmara, para jogar com amigos. Atiro, a câmara vê onde o dardo ficou e a pontuação aparece num ecrã bonito e vivo, como numa transmissão de televisão.

Cada amigo abre o jogo no próprio telemóvel e acompanha tudo em direto, sem poder alterar nada.

**Estado:** já dá para jogar 301, 501, 701, 901 e cricket com os dardos metidos à mão ou vistos pela câmara. A câmara só foi testada com vídeo simulado, nunca num alvo verdadeiro, e a vista dos amigos só funciona noutra janela do mesmo navegador.

## A seguir

Experimentar a câmara no meu alvo, medir quantos dardos acerta, e ver se dá para seguir o voo no vídeo.

## Correr o código

Precisas do Node.js 24.

```bash
npm install
npm run dev
```

`npm run telemovel` abre-o no telemóvel, na mesma rede Wi-Fi. `npm test` corre os testes das regras e da deteção.

## Onde está cada coisa

| Ficheiro | O que tem |
| --- | --- |
| [`docs/PRODUTO.md`](docs/PRODUTO.md) | Para quem é, como se usa e que decisões seguem daí |
| [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) | Como as peças se ligam e o que está por decidir, incluindo o servidor |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Cores, letra, movimento e regras dos ecrãs |
| [`docs/PLANO.md`](docs/PLANO.md) | As fases, o que está feito e o que falta |
| [`docs/GARAGEM.md`](docs/GARAGEM.md) | Como testar a câmara no alvo verdadeiro |
| [`CHANGELOG.md`](CHANGELOG.md) | O que mudou em cada versão |
