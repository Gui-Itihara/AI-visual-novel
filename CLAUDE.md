# AI Visual Novel — guia curto

App em `vn-app-local/` (React + Vite + three; chat no Ollama, voz no Kokoro/Flask).
Comandos (dentro de `vn-app-local`): `npm run dev`, `npm test`, `npm run build`.

## Arquitetura
- `src/pages/Mapa.jsx`: mundo 3D e laço dos NPCs (linhas muito longas; busque antes de ler).
- `src/pages/Novel.jsx`: conversa (Chat Livre sem retrato; Visual Novel com retrato).
- `src/lib/npcSimulation/`: `needs`, `personality`, `schedule`, `affordances` (objetos/lugares),
  `utility` (escolha), `behavior` (espontâneo, ritmo, destinos), `navigation` (grade
  0,5 m + A*), `steering` (movimento e recuperação), `brain` (hierarquia), `social` (NPC x NPC), `memory`,
  `narrativeState` (mundo persistente e prompt), `persistence`, `playerIntent`.

- `src/lib/worldProps.js` e `worldNavigation.js`: obstáculos usados pela cena e pela navegação.

## Regras
- Objeto novo que bloqueia passagem entra em `outdoorObstacles()`, nunca só na cena.
- Só `stepAgent` move NPCs; orientação via `heading` (não use `lookAt`).
- Fonte única: `localStorage["vn_social_simulation_v1"]`. Nunca salve uma cópia antiga:
  leia, altere e grave (`commitSocial`). A simulação não sobrescreve memórias nem emoções.
- Memórias: só em `characters[id].memories`; fofoca só com `shareable` (nunca segredos).
- Hierarquia: ordem do jogador > conversa > atividade compartilhada > urgência > rotina.
- Romance entre NPCs exige `adult: true` nos dois.
- Sem LLM no laço da simulação. Sem dependências novas, sem operações git destrutivas.
