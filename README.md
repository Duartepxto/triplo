# Triplo

Um marcador automático de dardos com câmara, para jogar com amigos. Atiro, a câmara vê onde o dardo ficou e a pontuação aparece num ecrã bonito e vivo, como numa transmissão de televisão.

Cada amigo abre o jogo no próprio telemóvel e acompanha tudo em direto, sem poder alterar nada.

**Estado:** já dá para jogar 301, 501, 701, 901 e cricket com os dardos metidos à mão ou vistos pela câmara. A câmara só foi testada com vídeo simulado, nunca num alvo verdadeiro, e a vista dos amigos só funciona noutra janela do mesmo navegador.

![A janela da visão: à esquerda o vídeo com o alvo e três dardos reconhecidos, 11, 14 e 19, cada um com a sua certeza. À direita, o alvo endireitado que o modelo recebe.](docs/imagens/visao.jpg)

*O que o modelo reconhece, com vídeo simulado.*

## Instalar no telemóvel (Android)

1. No telemóvel, abre a [última versão](https://github.com/Duartepxto/triplo/releases/latest) e descarrega `triplo.apk`. Como o repositório é privado, tens de ter sessão iniciada no GitHub.
2. Abre o ficheiro e deixa o navegador instalar aplicações desta origem.
3. Abre o Triplo e autoriza a câmara.

Funciona sem internet e sem o portátil. Não pede permissão de internet, por isso o vídeo não pode sair do telemóvel.

## A seguir

Experimentar a câmara no meu alvo, medir quantos dardos acerta, e ver se dá para seguir o voo no vídeo.

## Correr o código

Precisas do Node.js 24.

```bash
npm install
npm run dev
```

`npm run visao`, ou dois cliques em `visao.cmd`, abre uma janela no computador com a câmara e o que o modelo reconhece. `npm run apk` constrói a aplicação para Android, com o Android Studio instalado. `npm run telemovel` abre-o no telemóvel, na mesma rede Wi-Fi. `npm test` corre os testes das regras e da deteção.

## Onde está cada coisa

| Ficheiro | O que tem |
| --- | --- |
| [`docs/PRODUTO.md`](docs/PRODUTO.md) | Para quem é, como se usa e que decisões seguem daí |
| [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) | Como as peças se ligam e o que está por decidir, incluindo o servidor |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Cores, letra, movimento e regras dos ecrãs |
| [`docs/PLANO.md`](docs/PLANO.md) | As fases, o que está feito e o que falta |
| [`docs/GARAGEM.md`](docs/GARAGEM.md) | Como testar a câmara no alvo verdadeiro |
| [`CHANGELOG.md`](CHANGELOG.md) | O que mudou em cada versão |
