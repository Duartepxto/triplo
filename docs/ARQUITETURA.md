# Arquitetura

O jogo, os ecrãs, a deteção e a ligação à câmara já existem, mas a câmara só foi testada com vídeo simulado. O servidor ainda é uma proposta, e cada escolha confirma-se na fase em que faz falta.

## Código

React, TypeScript e Vite.

| Sítio | O que tem |
| --- | --- |
| `src/game/` | Regras, fecho e testes. Não sabe nada de ecrãs |
| `src/vision/` | Da imagem à pontuação. Não sabe nada do jogo nem dos ecrãs |
| `src/camera/` | Liga a câmara e lê o vídeo à parte, para o ecrã não prender |
| `treino/` | O treino do modelo, em Python. Não vai para a aplicação |
| `public/modelo/` | O modelo treinado (0,7 MB) |
| `src/lab/` | Só para desenvolver: treino, modelo a reagir, câmara simulada e teste na garagem |
| `garagem/` | O endereço seguro para o telemóvel e a medição com fotografias verdadeiras |
| `sim/` | O simulador de fotografias e de vídeo. Não vai para a aplicação |
| `src/ui/` | Os ecrãs e o alvo |
| `src/store.ts` | O jogo a decorrer e a partilha entre janelas. É aqui que entra o servidor |
| `src/style.css` | Cores, letra e movimento |

Um jogo é só a lista dos dardos lançados. A pontuação é sempre calculada a partir dela, por isso corrigir um dardo antigo acerta tudo o que veio depois. A câmara chama `throwDart`, como os botões, e `takeDarts` quando os dardos saem do alvo.

O jogo a decorrer e os últimos 100 jogos acabados ficam no navegador de quem gere o jogo. Um jogo entra no histórico quando alguém ganha. Se for terminado a meio, perde-se.

Hoje a vista dos amigos é só de leitura no ecrã. A garantia no servidor vem com a fase 4.

## Como as peças se vão ligar

Uma aplicação web em TypeScript. O mesmo código abre no portátil e no telemóvel, e os amigos entram por uma ligação, sem instalar nada.

    câmara -> deteção -> regras do jogo -> servidor -> ecrãs dos amigos

| Peça | O que faz | Onde corre |
| --- | --- | --- |
| Deteção | Descobre onde o dardo ficou e quanto vale | No aparelho que tem a câmara |
| Regras do jogo | Pontuação, vez de cada um e fecho | No aparelho que gere o jogo |
| Servidor | Guarda os jogos e passa cada dardo aos amigos | Por decidir |
| Ecrãs | Marcador, rondas, estatísticas e 3D | No navegador de cada um |

O vídeo não sai do aparelho. Para o servidor vai só o resultado de cada dardo.

## Da fotografia à pontuação

1. **Calibrar.** Com pontos conhecidos do alvo, corrigir a perspetiva para o ver de frente.
2. **Encontrar o dardo.** Comparar a imagem antes e depois do lançamento.
3. **Encontrar a ponta.** É a ponta que conta, não o corpo do dardo.
4. **Pontuar.** O ângulo dá o número e a distância ao centro dá simples, duplo, triplo ou centro.

O mais difícil é a ponta tapada por outro dardo e os dardos encostados aos arames.

`calibrate` encontra o alvo pelas cores dos anéis e acerta-o pelos arames. Depois, `see` usa o modelo treinado para comparar a fotografia de antes com a de depois e dizer onde ficou a ponta. Devolve a confiança e a distância ao arame mais próximo, para se saber quando vale a pena pedir confirmação.

## Do vídeo ao jogo

`src/vision/watcher.ts` recebe as imagens da câmara e diz o que aconteceu. Só faz contas pesadas quando a imagem mudou e voltou a ficar parada.

1. **Procurar o alvo.** Tem de o encontrar duas vezes no mesmo sítio. O alvo deve começar sem dardos.
2. **Esperar.** Enquanto algo se mexe, não decide nada. Um tremor do telemóvel, uma mudança de luz ou uma lâmpada a piscar são descontados e não contam como movimento.
3. **Juntar imagens.** Soma três ou mais imagens paradas, para tirar o grão. Com pouca luz, junta mais e clareia o resultado.
4. **Comparar.** Se quase tudo voltou ao alvo vazio, os dardos foram retirados. Se mudou demasiado, está alguém à frente. No resto dos casos, o modelo procura um dardo.
5. **Confirmar.** Com pouca certeza, só conta se continuar parado mais um a dois segundos e meio, porque um braço pode parecer um dardo. Se entretanto chegar outro dardo e o primeiro ainda lá estiver, contam os dois.

Se alguém empurrar o telemóvel, volta a procurar o alvo e continua o jogo.

Retirar os dardos passa a vez. Se a câmara viu menos de três, os que faltam contam como fora. Um dardo duvidoso entra na mesma, assinalado, até alguém o confirmar ou corrigir.

O vídeo não é gravado nem sai do aparelho. Em memória ficam só a última imagem do alvo e a do alvo vazio.

Com `npm run dev`, o painel da câmara tem também "Usar vídeo simulado". Passa pelo mesmo caminho que uma câmara verdadeira e escreve na consola o que atirou.

Prova a 28 de dezembro de 2026, com 24 vídeos simulados de duas rondas, que não serviram para afinar nem para treinar. Têm braços a tirar os dardos e pessoas a passar:

| O quê | Resultado |
| --- | --- |
| Dardos certos | 141 em 144 (98%) |
| Dardos não vistos | 0 |
| Dardos com a pontuação errada | 3 |
| Dardos inventados | 3 em 48 rondas |
| Retiradas do alvo percebidas | 48 em 48 |
| Pedidos de confirmação | 19, dos quais 2 errados ou inventados |

A versão anterior tinha 138 certos, 5 inventados e 46 retiradas nos mesmos vídeos, com uma contagem um pouco mais severa para os dardos vistos com atraso.

No navegador, com o portátil a desenhar o vídeo e a lê-lo, um dardo apareceu na pontuação 1,1 a 1,5 s depois de entrar no alvo. Falta medir num telemóvel e com um alvo verdadeiro.

As mesmas 8 garagens novas, com duas rondas cada, em nove situações (28 de dezembro de 2026). As garagens não serviram para afinar, mas as situações sim: foi com elas que se descobriram os problemas.

| Situação | Certos em 48 | Não vistos | Trocados | Inventados | Retiradas em 16 |
| --- | --- | --- | --- | --- | --- |
| Normal | 45 | 1 | 2 | 2 | 16 |
| Tripé a tremer cerca de um pixel | 43 | 3 | 2 | 2 | 15 |
| Telemóvel empurrado a meio | 46 | 0 | 2 | 2 | 16 |
| Pouca luz | 42 | 4 | 2 | 0 | 15 |
| Luz a mudar devagar | 46 | 0 | 2 | 3 | 15, e uma a mais |
| Lâmpada a piscar | 44 | 2 | 2 | 2 | 16 |
| Dardos com um segundo de intervalo | 45 | 1 | 2 | 0 | 16 |
| Dardos que batem e caem | 45 | 1 | 2 | 2 | 16 |
| Telemóvel que demora 2 s a ler | 46 | 0 | 2 | 0 | 16 |

Antes desta correção, com o tripé a tremer ou a lâmpada a piscar, não via nenhum dardo nos vídeos de afinar.

## No telemóvel, em casa

`npm run telemovel` abre a aplicação à rede de casa em HTTPS, porque os navegadores só dão a câmara a endereços seguros. O certificado é feito neste computador e fica em `.cert/`, fora do repositório. Serve para testar. Não substitui o servidor da fase 4: qualquer pessoa na mesma rede consegue abrir a página.

O modo de teste, em `#garagem`, está explicado em [`GARAGEM.md`](GARAGEM.md).

## O simulador

Desenha fotografias de um alvo com as medidas verdadeiras, visto por uma câmara de telemóvel, com sombras, desfoque, grão e dardos de vários tamanhos. Como cada imagem é inventada, sabe-se a resposta certa ao milímetro.

```bash
npm run sim:ver -- 7            # desenha a garagem 7 e marca o que o programa viu
npm run sim:medir -- 40 afinar  # mede com as garagens de afinar e lista os erros
npm run sim:medir -- 100        # mede com garagens que nunca serviram para afinar
npm run sim:medir -- 100 provar 40 modelo  # o mesmo, com o modelo treinado
npm run sim:video -- 8 afinar   # rondas inteiras em vídeo, com braços e pessoas à frente
npm run sim:video -- 4 afinar tudo  # o mesmo, com tremores, pouca luz e outras dificuldades
```

Serve para encontrar erros e comparar versões. **Não prova que funciona no alvo verdadeiro:** não tem buracos no sisal, arames gastos, reflexos, pessoas a passar nem luz a piscar.

## O modelo treinado

Duas redes pequenas, com 330 mil pesos ao todo. As duas recebem o alvo já endireitado por `calibrate`: a fotografia de agora e o que mudou desde a anterior. A primeira olha para o alvo inteiro e diz mais ou menos onde está a ponta. A segunda olha para um quadrado de 77 mm à volta e diz o sítio exato. `src/vision/model.ts` corre-as no navegador, sem bibliotecas. A conta que leva quase todo o tempo está em WebAssembly (`src/vision/fast.ts`), que faz quatro somas de cada vez: passou de 0,44 s para 0,13 s por dardo no portátil, com as mesmas respostas. Num navegador sem isso, corre a versão simples.

Treinou 25 minutos no processador do portátil, com 7200 lançamentos simulados. Para repetir:

```bash
pip install -r treino/requirements.txt
node treino/dados.ts treino/dados 2400 treino 2000000   # cerca de 15 min e 4 GB
node treino/dados.ts treino/dados 100 prova 3000000
python treino/treinar.py treino/dados 25
```

O treino vê-se ao vivo em `#treino`, e `#modelo` atira dardos simulados ao modelo mais recente. As duas páginas só existem com `npm run dev`. Um treino novo só passa a contar depois de copiar `modelo.json` e `modelo.bin` de `treino/dados/corrida` para `public/modelo`.

A mesma prova, a 28 de dezembro de 2026, com as mesmas 100 garagens simuladas (300 dardos), que não serviram para treinar nem para afinar:

| O quê | Modelo treinado | Regras à mão |
| --- | --- | --- |
| Pontuação certa | 291 em 300 (97%) | 246 em 300 (82%) |
| Câmara a menos de 15 graus de frente | 36 em 39 (92%) | 26 em 39 (67%) |
| Câmara a 15 graus ou mais | 255 em 261 (98%) | 220 em 261 (84%) |
| Erro da ponta em metade dos dardos | até 0,3 mm | até 1,0 mm |
| Erro da ponta em 90% dos dardos | até 0,9 mm | até 12,9 mm |
| Dardos inventados sem ninguém atirar | 0 em 100 | 0 em 100 |

O modelo treinou com imagens do mesmo simulador que faz a prova, por isso com fotografias verdadeiras o resultado deve ser pior. Quanto, só se sabe depois de as ter.

Ainda pede confirmação a mais: teria dúvidas em 135 dos 300 dardos, e quase todos estavam certos. Demora 1,6 s por dardo com o computador ocupado. Falta medir num telemóvel.

## As regras escritas à mão

Foram a primeira versão (`src/vision/detect.ts`) e servem de comparação. Medição a 28 de dezembro de 2026, com 100 garagens simuladas que não serviram para afinar (300 dardos):

| O quê | Resultado |
| --- | --- |
| Pontuação certa | 246 em 300 (82%) |
| Câmara a menos de 15 graus de frente | 26 em 39 (67%) |
| Câmara a 15 graus ou mais | 220 em 261 (84%) |
| Erro da ponta | metade até 1,0 mm, 90% até 12,9 mm |
| Quando o programa não tem dúvidas | 184 em 199 (92%) |
| Dardos inventados sem ninguém atirar | 0 em 100 |

O programa tem dúvidas quando a ponta fica a menos de 2,5 mm de um arame ou a silhueta não encaixa bem. Falha sobretudo com a ponta tapada, com aço cinzento sobre creme à sombra e com o dardo visto quase de frente. Por isso, a câmara deve ficar um pouco de lado.

## Trajetória a partir do vídeo

O programa encontra o dardo em cada imagem do vídeo, enquanto ele voa, e desenha o caminho que fez.

1. **Ver o voo.** A câmara fica de lado, a apanhar o alvo e parte do caminho do dardo. Só de frente para o alvo, quase não se vê o arco.
2. **Seguir o dardo.** Comparar imagens seguidas dá a posição do dardo em cada uma.
3. **Passar a 3D.** O sítio do impacto, as medidas do alvo e a gravidade permitem calcular o arco no espaço com uma só câmara. Falta provar com que precisão.

O dardo voa menos de meio segundo, por isso contam muito as imagens por segundo e a luz. Com pouca luz fica um risco desfocado.

A parte do voo que a câmara não apanhou é calculada e aparece identificada como estimada. Uma segunda câmara só entra se uma não chegar.

## Android

O APK leva a aplicação já construída dentro e mostra-a num WebView (`android/src/app/triplo/Main.java`). Não usa bibliotecas nem Gradle: `android/montar.ts` chama as ferramentas do Android SDK. O endereço interno é o que o Android reserva para isto, o que dá acesso à câmara sem servidor. A aplicação não pede permissão de internet.

É assinado com a chave de desenvolvimento do meu computador, que fica fora do repositório. Uma atualização só instala por cima se vier assinada com a mesma chave.

## Por decidir

- **Servidor:** qual e onde fica alojado. Só é preciso na fase 4. O navegador do telemóvel só dá acesso à câmara em páginas seguras (HTTPS), o que favorece um servidor na internet em vez de só o portátil na rede de casa.
- **Entrada dos amigos:** só com a ligação ou com nome guardado, para as estatísticas serem de cada um.
- **Câmara:** que modelo comprar e onde a prender. Decide-se depois de testar com o telemóvel.
- **Posição da câmara:** se uma só serve para a pontuação e para o voo.
- **Página web ou app no telemóvel:** depende de o navegador dar imagens por segundo suficientes para seguir o dardo.
- **Deteção:** no simulador, o modelo treinado ganhou às regras escritas à mão. Falta confirmar com as fotografias da fase 1.
- **iPhone:** a aplicação instalável só existe para Android.
- **Regras de casa:** se é obrigatório fechar com um duplo e que variante de cricket jogamos.
