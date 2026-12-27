const clean = (value) => String(value || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[!?.,;:]/g, " ").replace(/\s+/g, " ").trim();

/** Local, conservative intent detection for world actions. Unknown text stays conversational. */
export function interpretPlayerIntent(text) {
  const raw=String(text||"");const value = clean(raw);
  if (!value) return null;
  if (/\b(por que|porque|como|quando|onde)\b/.test(value) && /\b(segui|acompanha|espera|senta|vai|volta)\b/.test(value)) return null;
  if(raw.includes("?")&&!/\b(poderia|poderia|pode|queria)\b/.test(value))return null;
  if (/\b(nao (quero que voce|quero que tu) me siga|nao me siga|pare de me seguir|pare de seguir|para de me seguir|nao me acompanhe)\b/.test(value)) return { type: "stop_follow" };
  if (/\b(me siga|siga me|me seguir|me acompanhe|me acompanhar|venha comigo|vem comigo|me segue|pode vir comigo|vamos juntos)\b/.test(value)) return { type: "follow" };
  if (/\b(me espere|espera aqui|espere aqui|aguarde aqui|fica aqui|fique aqui)\b/.test(value)) return { type: "wait" };
  if (/\b(pode ir para casa|va para casa|volte para casa|volta para casa|retorne para casa)\b/.test(value)) return { type: "go_home" };
  if (/\b(sente aqui comigo|senta aqui comigo|vamos sentar|sente comigo)\b/.test(value)) return { type: "sit_together" };
  if (/\b(levante|levanta|pode levantar)\b/.test(value)) return { type: "stand" };
  if (/\b(volte a sua rotina|volta pra sua rotina|volte para sua rotina|pode voltar para sua rotina|pode ir|va em frente)\b/.test(value)) return { type: "resume_routine" };
  if (/\b(vamos ate|vamos para|me acompanhe ate|vamos ao|vamos a)\b/.test(value)) {
    const destination = /cafeteria|cafe|lanchonete/.test(value) ? "cafe" : /restaurante/.test(value) ? "restaurant" : /biblioteca|livraria|livro/.test(value) ? "bookshop" : /academia|treinar/.test(value) ? "gym" : /parque/.test(value) ? "park" : /mercado|loja/.test(value) ? "market" : null;
    return destination ? { type: "go_to", destination } : null;
  }
  return null;
}

export function commandPriority(command) {
  if (!command) return 0;
  return command.type === "follow" || command.type === "wait" || command.type === "go_to" || command.type === "go_home" ? 3 : 1;
}

export function mayRunAutonomy({ command, playerConversationActive, urgentNeed = false }) {
  if (urgentNeed) return !command || command.type !== "wait";
  return !command && !playerConversationActive;
}

export function actionAcknowledgement(intent, result, npcName) {
  if (!result?.ok) return result?.message || `${npcName} não conseguiu fazer isso agora.`;
  return ({
    follow: `Claro, vou com você.`, stop_follow: `Tudo bem, vou parar de acompanhar você.`,
    wait: `Certo, vou esperar aqui.`, go_to: `Vamos até lá.`, go_home: `Vou voltar para casa.`,
    sit_together: `Vou procurar um lugar para sentar perto de você.`, stand: `Pronto, já me levantei.`,
    resume_routine: `Tudo bem, vou retomar minha rotina.`,
  })[intent.type] || `${npcName} entendeu o pedido.`;
}
