# Design

Limpo e direto. O número é o protagonista, e a cor só aparece quando quer dizer alguma coisa.

## Regras

- **Cor com significado.** A interface é neutra. O vermelho e o verde são os dos anéis do alvo e marcam os duplos e os triplos na cor que têm no alvo verdadeiro.
- **O alvo é realista, sem exagero.** Medidas e cores verdadeiras, arames de aço e o nome "Triplo" em cima, em vez do logótipo de uma marca real.
- **Dardo no alvo.** O resto do alvo escurece e a zona acertada fica acesa, com um contorno branco. O ponto exato só aparece quando foi a câmara a ver o dardo. O contorno tracejado mostra para onde apontar para fechar.
- **Um tipo de letra.** Inter, com o desenho próprio para tamanhos grandes.
- **Só modo escuro,** com fundo preto.
- **Vidro só no que flutua.** Botões redondos do topo e painéis que sobem. Teclas, listas e marcador são lisos.
- **Botões grandes,** para usar com uma mão e um dardo na outra.
- **Tudo num ecrã.** Num telemóvel normal, o alvo, a pontuação, os dardos e todos os jogadores cabem sem scroll. O alvo ocupa a altura que sobra. Com mais de quatro jogadores, a classificação passa a duas colunas.
- **O teclado é um editor.** Abre ao tocar num dardo. Sem câmara, pode ficar fixo com "Meter à mão".
- **A câmara fala pouco.** Ligada, uma só linha diz o que se passa: à procura do alvo, à espera do dardo ou alguém à frente. No painel, o contorno do alvo muda de cor: verde quando está pronta, branco enquanto lê e vermelho quando está tapado. Cada dardo fica marcado onde foi visto, e um conselho a amarelo diz o que melhorar: luz, distância ou ângulo. Todos os estados estão em `/#camara`, com `npm run dev`. Um dardo duvidoso fica com contorno vermelho e um "?", e toca-se nele para confirmar ou corrigir.

## Movimento

O número desce até à nova pontuação, abana quando alguém rebenta, e no cricket as marcas desenham-se como a giz.

As jogadas grandes mudam a cor de toda a interface, cada uma com a sua animação. As mais comuns são as mais curtas, e cada degrau de pontos é mais forte do que o anterior.

| Jogada | O que é | Animação |
| --- | --- | --- |
| Pequeno-almoço | 20, 5 e 1 simples, 26 pontos | Um ovo estrelado espreita no canto |
| Mais de cem | 100 a 119 | Os anéis do alvo a abrir, na cor do sisal |
| Grande ronda | 120 a 139 | Degraus a subir, em amarelo |
| Que ronda | 140 a 159 | Calor a subir com faíscas, em laranja |
| Quase o máximo | 160 a 179 | Os feixes do 180, mas o último fica curto, em magenta |
| Máximo | 180 | Três feixes vermelhos que batem à vez, um clarão, as fatias a rodar e confetes |
| Três no mesmo sítio | O mesmo duplo ou triplo três vezes | Três camadas que caem, em roxo |
| Hat-trick | Três dardos no centro | O centro do alvo a crescer |
| Shanghai | Simples, duplo e triplo do mesmo número | Três anéis que se acendem |
| White Horse | No cricket, três triplos diferentes e nove marcas | Três riscos a galope, em branco |
| Vitória | Fechar o jogo | As fatias do alvo a rodar, em verde |
| Grande fecho | Fechar com 100 ou mais | Anéis a partir da pontuação |
| Big Fish | Fechar com 170, o máximo possível | O mar sobe e passa um peixe |
| Nove dardos | Fechar 501 em nove dardos | Dourado, com nove luzes |

Só festeja um dardo acabado de lançar. Corrigir, anular ou recarregar não repete a festa. Com o movimento reduzido no aparelho, ficam só as mudanças de cor.

Para as ver todas, toca em "Ver animações" no ecrã inicial.
