# Changelog

O que mudou em cada versão, da mais recente para a mais antiga.

## Por publicar

- Na imagem da câmara, cada dardo é marcado só com um anel, para se ver a ponta.

## 0.1.2

- Corrigido: a câmara não encontrava alvos com um painel vermelho à volta, nem alvos em que o verde aparece azulado.
- O README mostra os ecrãs e as animações, gravados da própria aplicação com `npm run gravar`.

## 0.1.1

- As animações podem ver-se todas na aplicação, a partir do ecrã inicial.
- Animações por degraus: 100, 101 a 139, 140 a 159, 160 a 179 e 180, cada uma mais forte do que a anterior, mesmo que um dos dardos falhe o alvo. O 180 é agora a maior das rondas.
- Corrigido: a animação de uma grande jogada não aparecia quando a câmara entregava dois dardos de seguida, e parava se os dardos fossem logo tirados.
- Nos jogos de 301 a 901, o ecrã diz que o número grande são os pontos por fazer e quantos fizeste na ronda.

## 0.1.0

- Aplicação para Android, que funciona sem internet e sem o portátil.
- Janela da visão: a câmara em direto com o alvo, os arames e os dardos que o modelo reconhece, e o que ele próprio vê.
- Ao criar o jogo dá para escolher um limite de rondas, de 1 a 50.
- O número da ronda aparece no topo do jogo.
- Corrigido: no cricket a jogar sozinho, um número fechado não dava pontos.
- A câmara mostra quando está a ler, marca cada dardo no vídeo e diz se falta luz, distância ou ângulo.
- Leitura de cada dardo mais de três vezes mais rápida.
- Ensaio sem dardos: o telemóvel filma um alvo simulado no ecrã do portátil.
- Abrir no telemóvel pela rede de casa, com `npm run telemovel`, e modo de teste na garagem que mede os acertos e guarda uma fotografia por dardo. Ensaiado com vídeo simulado, ainda não num telemóvel.
- A câmara aguenta tremores, pouca luz, lâmpadas a piscar e empurrões no telemóvel. Só testado com vídeo simulado.
- Câmara ligada ao jogo: encontra o alvo, mete os dardos e passa a vez quando são retirados. Os dardos duvidosos ficam assinalados. Só testada com vídeo simulado.
- Modelo treinado para encontrar a ponta do dardo, pequeno o suficiente para correr no telemóvel, e páginas para ver o treino e o modelo a reagir. Ainda só testado com imagens simuladas.
- Simulador de fotografias do alvo e primeira deteção: endireita o alvo, encontra a ponta e dá a pontuação. Ainda só testada com imagens simuladas.
- Jogos de 301, 501, 701, 901 e cricket, até oito jogadores, com os dardos metidos à mão.
- Sugestões para fechar, com ou sem duplo obrigatório.
- Corrigir qualquer dardo, anular o último, voltar ao jogador anterior e marcar um dardo fora.
- Vista dos amigos, só para ver, no mesmo navegador.
- Rondas de cada jogador por ordem, e o jogo inteiro ronda a ronda.
- Histórico dos jogos acabados, neste navegador.
- Escolher quem aparece em grande: quem está a jogar ou sempre a mesma pessoa.
- Animação própria para doze jogadas grandes.
- Tudo cabe no ecrã de um telemóvel normal, até oito jogadores.
- Alvo realista, com as cores verdadeiras, arames e a zona acertada acesa.
- Só modo escuro, com vidro nos botões do topo e nos painéis.
- Documentação de base: produto, arquitetura, plano e regras de trabalho.
