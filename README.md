# Triplo

Um marcador automático de dardos com câmara, para jogar com amigos. Atiro, a câmara vê onde o dardo ficou e a pontuação aparece num ecrã bonito e vivo, como numa transmissão de televisão.

Cada amigo abre o jogo no próprio telemóvel e acompanha tudo em direto, sem poder alterar nada.

**Estado:** já dá para jogar 301, 501, 701, 901 e cricket com os dardos metidos à mão ou vistos pela câmara. A câmara só foi testada com vídeo simulado, nunca num alvo verdadeiro, e a vista dos amigos só funciona noutra janela do mesmo navegador.

<p align="center">
  <img src="docs/imagens/180.gif" width="300" alt="Três triplos 20 seguidos: o ecrã enche-se de vermelho, o 180 cresce e caem confetes">
</p>

## Os ecrãs

| Novo jogo | Dica para fechar | Cricket | Todas as rondas |
| :---: | :---: | :---: | :---: |
| <img src="docs/imagens/inicio.jpg" width="200" alt="Ecrã inicial com os jogos 301, 501, 701, 901 e cricket"> | <img src="docs/imagens/fechar.jpg" width="200" alt="Faltam 100 pontos e a aplicação sugere triplo 20 e duplo 20"> | <img src="docs/imagens/cricket.jpg" width="200" alt="Tabela do cricket com as marcas de cada jogador"> | <img src="docs/imagens/rondas.jpg" width="200" alt="Lista de todas as rondas, com os dardos e os pontos de cada jogador"> |

## As animações

De 100 pontos para cima, todas as rondas têm festa nos jogos de 301 a 901, e quanto maior a ronda, maior a festa.

| 100 | 101 a 139 | 140 a 159 |
| :---: | :---: | :---: |
| <img src="docs/imagens/100.gif" width="220" alt="Animação dos 100 pontos: anéis a abrir em creme"> | <img src="docs/imagens/101-139.gif" width="220" alt="Animação de 135 pontos: degraus amarelos a subir"> | <img src="docs/imagens/140-159.gif" width="220" alt="Animação de 140 pontos: calor laranja e faíscas"> |

| 160 a 179 | Shanghai | Ganhar |
| :---: | :---: | :---: |
| <img src="docs/imagens/160-179.gif" width="220" alt="Animação de 177 pontos: três feixes, o último mais curto"> | <img src="docs/imagens/shanghai.gif" width="220" alt="Animação do Shanghai: simples, duplo e triplo do mesmo número"> | <img src="docs/imagens/ganhar.gif" width="220" alt="Animação de vitória: raios verdes atrás do alvo"> |

Há mais, como o hat-trick, o fecho de 170 e o jogo perfeito de nove dardos. Na aplicação, toca em "Ver animações" no ecrã inicial.

*Imagens tiradas da própria aplicação, com jogadores e jogadas de exemplo.*

## A câmara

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

`npm run visao`, ou dois cliques em `visao.cmd`, abre uma janela no computador com a câmara e o que o modelo reconhece. `npm run apk` constrói a aplicação para Android, com o Android Studio instalado. `npm run telemovel` abre-o no telemóvel, na mesma rede Wi-Fi. `npm run gravar` volta a tirar as fotografias e os GIFs desta página, com o Chrome e o ffmpeg instalados. `npm test` corre os testes das regras e da deteção.

## Onde está cada coisa

| Ficheiro | O que tem |
| --- | --- |
| [`docs/PRODUTO.md`](docs/PRODUTO.md) | Para quem é, como se usa e que decisões seguem daí |
| [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) | Como as peças se ligam e o que está por decidir, incluindo o servidor |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Cores, letra, movimento e regras dos ecrãs |
| [`docs/PLANO.md`](docs/PLANO.md) | As fases, o que está feito e o que falta |
| [`docs/GARAGEM.md`](docs/GARAGEM.md) | Como testar a câmara no alvo verdadeiro |
| [`CHANGELOG.md`](CHANGELOG.md) | O que mudou em cada versão |
