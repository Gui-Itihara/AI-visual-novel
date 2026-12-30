// Interpretação local e determinística, sem chamada ao LLM. Serve para a reação
// imediata (antes da resposta) e como alternativa quando o modelo não manda a
// tag de emoção. A tag e a análise semântica existentes têm prioridade depois.
const strip = (text) => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const NEGATION = /\b(nao|nunca|nem|jamais)\b(?:\s+\w+){0,2}\s*$/;

/** Verdadeiro se algum trecho casa e não está negado. */
function affirmed(clauses, pattern) {
  return clauses.some((clause) => {
    const match = clause.match(pattern);
    return Boolean(match) && !NEGATION.test(clause.slice(0, match.index));
  });
}

function negated(clauses, pattern) {
  return clauses.some((clause) => {
    const match = clause.match(pattern);
    return Boolean(match) && NEGATION.test(clause.slice(0, match.index));
  });
}

const DEGREE = "(?:(?:muito|tao|bem|super|meio|um pouco|bastante)\\s+)?";
const SELF = "\\b(?:estou|to|tou|ando|fiquei|me sinto|me senti|eu estava)\\s+";
const GOOD = "(?:feliz|animad[oa]|contente|otim[oa]|empolgad[oa]|alegre)\\b";
const BAD = "(?:trist\\w*|mal|sozinh[oa]|ansios[oa]|cansad[oa]|arrasad[oa]|pessim[oa]|deprimid[oa]|chatead[oa]|frustrad[oa]|preocupad[oa]|com medo|desanimad[oa])\\b";

const CUES = {
  hostility: /\b(?:(?:te )?odeio(?: voce)?|voce (?:e|eh) (?:um |uma )?(?:idiota|chat[oa]|inutil|burr[oa]|ridicul[oa]|horrivel|pessim[oa])|cala (?:a )?boca|me deixa em paz|vai embora|nao (?:gosto de|suporto|aguento) voce|some daqui)\b/,
  distress: new RegExp(`${SELF}${DEGREE}${BAD}|\\b(?:perdi (?:meu|minha)|morreu|faleceu|chorei|chorando|terminou comigo|fui demitid[oa]|(?:dia|semana) (?:horrivel|pessim[oa]|dificil|ruim)|nao aguento mais|deu tudo errado)\\b`),
  joy: new RegExp(`${SELF}${DEGREE}${GOOD}|\\b(?:consegui|passei (?:na|no|de)|ganhei|fui promovid[oa]|deu certo|que dia (?:bom|otimo|incrivel))\\b`),
  reunion: /\b(?:(?:feliz|bom|otimo|que alegria) (?:em )?(?:te ver|te encontrar|rever voce|ver voce)|senti (?:sua falta|saudades?)|saudades? (?:de voce|sua)|quanto tempo)\b/,
  compliment: /\b(?:(?:voce (?:e|eh|esta|ta|ficou|fica|parece)|vc (?:e|eh|ta)|que) (?:(?:muito|tao|super|mais|uma? pessoa) )*(?:linda?|bonit[oa]|gat[oa]|incrivel|fof[oa]|maravilhos[oa]|inteligente|especial|charmos[oa])|(?:adoro|amo|gosto d[oa]) (?:o )?(?:seus?|suas?|teu|tua) (?:sorriso|olhos?|jeito|voz|cabelo)|voce (?:e|eh) demais|que sorriso)\b/,
  affection: /\b(?:te amo|te adoro|gosto (?:muito )?de voce|queria (?:um abraco|te abracar|estar com voce)|apaixonad[oa] por voce|pensei (?:muito )?em voce|voce e importante)\b/,
  anger: /\b(?:(?:estou|to|fiquei|ando) (?:(?:muito|tao|super|bem|um pouco) )?(?:brav[oa]|irritad[oa]|com raiva|furios[oa]|chatead[oa] com voce|puto|puta)|voce me (?:deixou|deixa) (?:(?:muito|tao|bem) )?(?:brav[oa]|irritad[oa]|com raiva|chatead[oa]|magoad[oa])|que raiva)\b/,
  apology: /\b(?:me desculpa|desculpa|me perdoa|foi mal|peco desculpas)\b/,
  thanks: /\b(?:obrigad[oa]|valeu|agradeco)\b/,
  laughter: /\b(?:k{3,}|(?:ha){2,}h?|(?:he){2,}|rsrs+)\b/,
  surprise: /\b(?:voce nao (?:vai acreditar|imagina)|adivinha|aconteceu uma coisa|que susto|meu deus)\b/,
  fear: /\b(?:socorro|tem alguem (?:aqui|ali|atras)|ouvi um barulho|perigo)\b/,
};

export function personaTraits(persona = "") {
  const text = strip(persona);
  return {
    shy: /timid|reservad|envergonhad|introvertid/.test(text),
    cold: /\bfri[oa]\b|seri[oa]\b|distante|indiferente|sarcastic|estoic/.test(text),
    lively: /alegre|animad|expressiv|extrovertid|energic|brincalh/.test(text),
    warm: /carinhos|gentil|empatic|doce|atencios|afetuos|amoros/.test(text),
  };
}

const dominant = (emotions = {}) => Object.entries(emotions)
  .map(([name, item]) => [name, Number(item?.intensity ?? item) || 0])
  .sort((a, b) => b[1] - a[1])[0];

const GAZE = { pensando: { x: .65, y: -.6 }, tristeza: { x: 0, y: .55 }, magoa: { x: -.55, y: .4 }, constrangimento: { x: -.7, y: .65 } };

export function describeReaction(expression, intensity, { cue = "neutral", mentalState = "atento", source = "local" } = {}) {
  const value = Math.round(Math.max(0, Math.min(1, intensity)) * 100) / 100;
  const emotion = ({ empatia: "preocupacao", reconhecimento: "alegria", carinho: "afeto" })[expression] || expression;
  return {
    emotion, expression, intensity: value, mentalState, cue, source,
    gaze: GAZE[expression] || { x: 0, y: 0 },
    durationMs: Math.round(1800 + value * 2600),
  };
}

/**
 * @param {string} text mensagem do jogador
 * @param {{persona?:string, relation?:object, mood?:object, previous?:object}} context
 */
export function appraiseMessage(text, context = {}) {
  const plain = strip(text);
  const clauses = plain.split(/[.!?;,\n]+|\bmas\b|\bporem\b/).map((c) => c.trim()).filter(Boolean);
  const has = (name) => affirmed(clauses, CUES[name]);
  const traits = personaTraits(context.persona);
  const affinity = Number(context.relation?.affinity) || 0;
  const close = affinity >= 25;
  const [moodName, moodValue] = dominant(context.mood) || ["", 0];
  const resentful = (moodName === "anger" || moodName === "sadness") && moodValue >= 22;

  let expression = "atento";
  let intensity = .45;
  let cue = "neutral";
  const set = (nextCue, nextExpression, nextIntensity) => { cue = nextCue; expression = nextExpression; intensity = nextIntensity; };

  const unhappy = negated(clauses, new RegExp(`${GOOD}`));
  if (has("hostility")) set("hostility", traits.shy || traits.warm || close ? "magoa" : "irritacao", .85);
  else if (has("fear")) set("fear", "medo", .7);
  else if (has("anger")) set("anger", "preocupacao", .85);
  else if (has("distress") || unhappy) set("distress", close || traits.warm ? "preocupacao" : "empatia", close ? .9 : .72);
  else if (has("reunion")) set("reunion", resentful ? "curiosidade" : "reconhecimento", resentful ? .45 : .92);
  else if (has("compliment")) set("compliment", traits.shy || affinity < 10 ? "constrangimento" : "carinho", .85);
  else if (has("affection")) set("affection", traits.shy && affinity < 25 ? "constrangimento" : "carinho", .85);
  else if (has("joy")) set("joy", "alegria", .82);
  else if (has("apology")) set("apology", resentful ? "magoa" : "carinho", resentful ? .4 : .6);
  else if (has("surprise")) set("surprise", "surpresa", .75);
  else if (has("thanks")) set("thanks", "carinho", .55);
  else if (has("laughter")) set("laughter", "alegria", .65);
  else if (/\?\s*$/.test(plain)) set("question", "curiosidade", .55);
  else if (context.previous && ["distress", "hostility", "anger"].includes(context.previous.cue) && plain.split(/\s+/).length <= 5) {
    // Resposta curta ("pois é", "sim") não apaga o clima da fala anterior.
    set(context.previous.cue, context.previous.expression, context.previous.intensity * .7);
  }

  if (traits.cold) intensity *= .65;
  else if (traits.lively) intensity *= 1.15;
  if (resentful && ["joy", "laughter", "thanks"].includes(cue)) intensity *= .55;
  if (/!/.test(plain) && cue !== "neutral") intensity += .06;
  return describeReaction(expression, intensity, { cue });
}

/** Junta a tag da resposta (decisão do LLM) com o que o jogador disse. */
export function reactionForReply(tag, appraisal) {
  const cue = appraisal?.cue || "neutral";
  const base = appraisal?.intensity ?? .5;
  const pick = (expression, intensity) => describeReaction(expression, intensity, { cue, mentalState: "reagindo", source: "reply-tag" });
  const strong = Math.max(.65, base);
  switch (tag) {
    case "feliz":
      if (cue === "distress") return pick("empatia", strong);
      if (cue === "reunion") return pick("reconhecimento", strong);
      if (cue === "affection" || cue === "compliment" || cue === "apology") return pick("carinho", strong);
      if (cue === "anger") return pick("preocupacao", strong);
      return pick("alegria", strong);
    case "triste":
      if (cue === "distress") return pick("preocupacao", strong);
      if (cue === "hostility") return pick("magoa", strong);
      if (cue === "anger") return pick("preocupacao", strong);
      return pick("tristeza", strong);
    case "bravo": return pick("irritacao", strong);
    case "surpreso": return pick("surpresa", strong);
    case "envergonhado": return pick("constrangimento", strong);
    default:
      // "neutro" não apaga uma reação forte ao que foi dito.
      return pick(appraisal?.expression || "atento", base * .7);
  }
}

const SEMANTIC = {
  happiness: "alegria", sadness: "tristeza", anger: "irritacao", fear: "medo", anxiety: "preocupacao",
  shame: "constrangimento", embarrassment: "constrangimento", affection: "carinho", jealousy: "magoa",
  longing: "tristeza", gratitude: "carinho",
};

/** Converte emoções da análise semântica (0..100) já validada pelo jogo. */
export function reactionFromEmotions(changes = []) {
  const best = [...changes].filter((c) => SEMANTIC[c?.emotion]).sort((a, b) => b.intensity - a.intensity)[0];
  if (!best) return null;
  return describeReaction(SEMANTIC[best.emotion], Math.min(1, best.intensity / 35), { mentalState: "reagindo", source: "semantic" });
}

/** Humor persistente: base suave para onde o rosto volta no repouso. */
export function moodExpression(emotions = {}) {
  const [name, value] = dominant(emotions) || ["", 0];
  if (!SEMANTIC[name] || value < 18) return { expression: "neutro", intensity: 0 };
  return { expression: SEMANTIC[name], intensity: Math.min(.45, value / 160) };
}
