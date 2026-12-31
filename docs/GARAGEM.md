# Teste na garagem

Serve para saber quantos dardos a câmara acerta no alvo verdadeiro e para guardar exemplos com que melhorar. Vinte rondas já dizem muito.

## Antes, sem dardos

Um alvo simulado no ecrã do portátil, filmado pelo telemóvel, já testa a câmara, a rede e a velocidade verdadeiras.

1. Faz os passos 1 a 4 de "Preparar".
2. No portátil, abre `https://localhost:5190/#ecra`, com o brilho no máximo.
3. No telemóvel, em `#garagem`, toca em "Filmar o ensaio noutro ecrã" e aponta-o de frente para o alvo, bem preso.
4. Quando disser "Alvo encontrado", toca em "Começar a atirar" no portátil. O que foi atirado aparece ao lado do alvo, para comparares.

Se correr bem, o telemóvel serve. Não prova que acerta no alvo verdadeiro, porque o alvo e os dardos continuam a ser desenhados. Se correr mal, pode ser só do ecrã, que filmado cria riscas e reflexos.

## Preparar

1. O computador e o telemóvel têm de estar na mesma rede Wi-Fi, com sinal ao pé do alvo.
2. No computador, na pasta do projeto, corre `npm run telemovel`. Se o Windows perguntar, autoriza o Node.js só em redes privadas.
3. No telemóvel, abre o endereço que aparece e acaba em `#garagem`.
4. O navegador avisa que a ligação não é privada, porque o certificado foi feito por este computador. Confirma que o endereço é o teu e avança.
5. Prende o telemóvel, sem o segurar na mão: 20 a 35 graus ao lado do alvo, com o alvo inteiro na imagem e fora do caminho dos dardos.

Se não der com o telemóvel, dá com o portátil e a webcam em `http://localhost:5173/#garagem`, depois de `npm run dev`.

## Cada ronda

1. Começa com o alvo sem dardos e espera por "Alvo encontrado".
2. Atira três dardos.
3. Antes de os tirar, compara o ecrã com o alvo. Toca num dardo para o corrigir, ou em "Não viu um" se faltar algum.
4. Toca em "Está certo, guardar ronda" e tira os dardos.

Vale a pena atirar também para sítios difíceis: dardos juntos, encostados aos arames e fora do alvo.

## O que fica guardado

Uma fotografia do alvo por dardo e a pontuação certa, em `fotografias/`, só no computador. O que está à volta do alvo é apagado da imagem. Uma mão ou um braço à frente do alvo pode ficar, por isso a pasta nunca vai para o repositório. Não é gravado vídeo.

## Medir

```bash
npm run garagem:medir            # o que acertou no dia, e o que o modelo de agora acerta nas rondas de provar
npm run garagem:medir -- afinar  # as outras rondas, com cada erro
```

As rondas ímpares servem para afinar e as pares só para provar. Nunca se misturam.
