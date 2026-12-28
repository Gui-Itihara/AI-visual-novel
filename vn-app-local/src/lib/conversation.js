// Prompt de conversa compartilhado pelo jogo (Novel) e pelo laboratório.
export function buildChatPrompt({ character, place, narrativePrompt, history, directive = "" }) {
  return `Você é ${character.name}, um personagem de visual novel. Personalidade: ${character.persona}
Cenário atual: ${place || character.scene_name || "indefinido"}.
Contexto social e narrativo persistente (use apenas quando for relevante; preserve a voz e personalidade descritas acima):
${narrativePrompt}
Regras da resposta:
1. Comece SEMPRE com UMA tag de emoção entre colchetes, escolhendo exatamente uma destas: [neutro] [feliz] [triste] [bravo] [surpreso] [envergonhado]. A tag deve refletir a reação do personagem ao que o Jogador acabou de dizer.
2. Depois da tag, responda em português, em primeira pessoa, com 1 a 3 frases naturais e imersivas, mantendo sempre o personagem. Não use asteriscos nem descrições narrativas longas.
Exemplo: [envergonhado] Ah... você acha mesmo isso de mim?
${directive ? `\n${directive}\n` : ""}
Conversa até agora:
${history}

${character.name}:`;
}
