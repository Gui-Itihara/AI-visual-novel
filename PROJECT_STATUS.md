# Status

## Feito
- Necessidades, personalidade, rotina individual, preferências por lugar e por companhia.
- Casas (dormir, cozinhar, banho, descanso, TV, computador) e vários pontos de uso por local.
- Conversas, fofoca, conflito, pazes, romance (adultos), convites com encontro; vida na ausência.
- Pedidos (seguir, esperar, sentar, ir, casa) e lembranças do que foi feito junto.
- Retrato PNG no modo Visual Novel.
- Visual Novel: retrato calibrado vira personagem 2.5D expressivo (`src/lib/digitalHuman/` +
  `DigitalHumanAvatar.jsx`); sem calibração ou sem WebGL, volta ao retrato anterior. Uma só caixa
  com a última fala; o histórico continua salvo. Calibração automática com MediaPipe Face Landmarker
  (`@mediapipe/tasks-vision` 0.10.35 fixo, Apache 2.0; a 1.x envia métricas ao Google). Rodar
  `npm run setup:face` uma vez. Cabeça 3D ARKit opcional via `VITE_FACE_MODEL_URL` (teste:
  `tools/human3d/ict_to_glb.py`, ICT-FaceKit, MIT). Sem outro código de terceiros (Realtime_human,
  OpenTalking e LiveTalking avaliados: animação por áudio/GPU, nada reaproveitado).
- Navegação fina com rotas suavizadas, giro e aceleração graduais, desvio e recuperação.
- Exploração, vitrines, fonte, bancos; personalidade pesa em destino, ritmo e rotina.

## Pendências
- NPCs não entram nos prédios comerciais (usam a fachada); em casa ficam ocultos.
- Sem animações de sentar, ler, comer ou gesticular (só postura deslocada e balanço).
- Encontros entre NPCs são pouco frequentes; calibrar após jogar.
- Retrato não tem expressão por emoção sem calibração facial.
- Digital Human: reações por evento (`reactions.js`), piscada e repouso aleatórios (`idle.js`),
  desenho sob demanda (`scheduler.js`); `?visual=pausado` compara o Ollama sem animação.
  Pendências de desempenho já existentes: o mapa renderiza atrás da conversa visual e a análise
  semântica ocupa o Ollama após cada resposta.
- Personagem digital ainda não é fotorrealista: deforma uma única imagem. Falta testar com Ollama
  real, medir FPS na HD 520 e avaliar o visual com os retratos do jogo.
- `Mapa.jsx` precisa ser dividido quando for alterado de novo.

- NPCs não entram na escola nem nos interiores; ao seguir, esperam do lado de fora.
- Qualidade visual das animações ainda não avaliada por uma pessoa.

## Testes
`npm test` e `npm run build`. Verificado em Chrome headless sem Ollama/Kokoro.
