// Inteligência social: interpretação → decisão → efeitos → execução.
// Sem LLM e sem armazenamento: o modelo só escreve a fala.
import { interpretPlayerIntent } from "./playerIntent.js";
import { cancelInteraction, requestInteraction } from "./interactionFlow.js";
import { validateSemanticProposal } from "./narrativeState.js";
import { setPath } from "./steering.js";
import { ACTIVITY_LABELS } from "./affordances.js";

const clean = (t) => String(t || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,;:!]/g, " ").replace(/\s+/g, " ").trim();
export const KIND_LABELS = { question: "pergunta", comment: "comentário", suggestion: "sugestão", request: "pedido", order: "ordem", invitation: "convite", emotional: "declaração emocional", promise: "promessa", plan: "plano futuro", farewell: "despedida", confirm: "aceitação de proposta" };
export const actionLabel = (a) => !a ? "nenhuma" : ({ walk: "dar um passeio", follow: "acompanhar o jogador", wait: "esperar aqui", stop: "parar e retomar a rotina" })[a] || ({ relax: "ir à praça", read: "ler um livro", watch_tv: "assistir TV", eat: "comer", cook: "cozinhar", rest: "descansar", sleep: "dormir", exercise: "treinar", shower: "tomar banho", computer: "usar o computador" })[a] || a;

const ACTIVITIES = [
  ["walk", /\b(dar uma volta|passear|passeio|caminhar|caminhada|sair (um pouco|juntos))\b/], ["relax", /\b(praca|parque)\b/],
  ["read", /\b(ler|leia|lendo|leitura|livro)\b/], ["watch_tv", /\b(tv|televisao)\b/], ["cook", /\b(cozinhar|cozinhe)\b/], ["eat", /\b(comer|coma|comendo|lanche|lanchar|almocar|jantar)\b/],
  ["sleep", /\b(dormir|durma|dorme|cochilo|cochilar|soneca)\b/], ["rest", /\b(descansar|descanse|descansa|deitar|deite|deita|repousar)\b/], ["exercise", /\b(treinar|treine|academia|exercicios?)\b/], ["shower", /\b(banho)\b/], ["computer", /\bcomputador\b/],
];

const activityIn = (v) => ACTIVITIES.find(([, re]) => re.test(v))?.[0] || null;
const sentences = (text) => String(text || "").match(/[^.!?…]+[.!?…]*/g) || [];
const FILLER = /^(boa|entao|ok|okay|ta|ta bom|beleza|isso|ah|olha|sim|claro|agora|por favor|e|mas|vai la)\s+/;
const IMPERATIVE = /^(se )?(deite|deita|durma|dorme|descanse|descansa|leia|coma|cozinhe|assista|assiste|treine|tome|vai|va|venha|fique|fica|espere|espera|pare|para de)\b/;
// Ordem em qualquer oração, não só no começo da mensagem.
const imperative = (text) => String(text).split(/[.!?;,]| e (?=se )/).some((part) => {
  let v = clean(part);
  while (FILLER.test(v)) v = v.replace(FILLER, "");
  return IMPERATIVE.test(v);
});

export function interpretMessage(text, { proposal = null, topic = null } = {}) {
  const v = clean(text), question = String(text).includes("?");
  const together = /\b(juntos|juntas|comigo)\b/.test(v);
  const out = (kind, action = null, extra = {}) => ({ kind, action, question, together, ...extra });
  if (proposal && /^(sim|claro|pode ser|vamos|bora|ta bom|combinado|ok|beleza)\b/.test(v)) return out("confirm", proposal);
  if (/^(tchau|ate mais|ate logo|preciso ir|vou indo)\b/.test(v)) return out("farewell");
  if (/\b(nao precisa mais|deixa pra la|esquece|cancela)\b|\bnao (va |precisa )?(dormir|durma|descansar|descanse|comer|coma|ler|leia)\b/.test(v) && !question) return out("cancel");
  const activity = activityIn(v);
  // "Vai lá", "faz isso": a ação é a que está em assunto.
  if (topic && !question && /^((entao|isso|sim|ta) )?(vai la|pode ir|faca? isso|faz isso|manda ver|vai sim)\b/.test(v)) return out("order", topic);
  const hedge = /\b(talvez|quem sabe|um dia|se eu|acho que)\b/.test(v);
  if (/\b(prometo|prometi que vou|pode deixar que eu)\b/.test(v)) return out("promise");
  if (!hedge && /\b(amanha|mais tarde|depois|semana que vem|fim de semana)\b/.test(v) && /\b(vamos|podemos|podiamos|quer|que tal)\b/.test(v)) return out("plan", null, { topic: activity });
  if (/\bvoce (parece|esta|ta) (muito )?(cansad|exaust|com sono)/.test(v)) return out("comment", null, { topic: "tired" });
  if (/\b(fiquei|estou|me senti|to) (muito |bem )?(chatead|triste|magoad|irritad|feliz|content)|\b(gostei|adorei|amei|odeio|desculpa|desculpas|obrigad[oa]|idiota|saudade)\b/.test(v)) return out("emotional");
  const intent = interpretPlayerIntent(text);
  const mapped = intent && ({ follow: "follow", stop_follow: "stop", resume_routine: "stop", stand: "stop", wait: "wait", sit_together: "relax", go_home: "rest" })[intent.type];
  const action = mapped || activity;
  const polite = /^(voce )?(pode|poderia|consegue)\b|\bpor favor\b/.test(v);
  if (!question && !hedge && action && imperative(text)) return out("order", action);
  if (action && /\b(e )?melhor (voce )?(\w+ )?(descansar|dormir|deitar|comer|ler)\b/.test(v)) return out("suggestion", action);
  if (/\b(voce deveria|deveria|podiamos|poderiamos|podemos|que tal|por que (voce )?nao)\b/.test(v)) return out("suggestion", action);
  if (action && polite) return out("request", action);
  if (action && /^(vamos|bora|quer|voce quer|topa|aceita|te convido|venha comigo|vem comigo)\b|\b(quer|vem|venha) .*\bcomigo\b/.test(v)) return out("invitation", action);
  if (!question && action && mapped) return out("order", action);
  return out(question ? "question" : "comment");
}

const PHYSICAL = ["walk", "relax", "exercise", "follow"], SOCIAL = ["walk", "relax", "follow", "watch_tv"];

export function decide(msg, context) {
  return { ...evaluate(msg, context), asked: msg.action };
}
function evaluate(msg, { needs = {}, personality = {}, relation = {}, emotions = {}, hour = 12, busy = null, command = null, interest = null }) {
  const trait = (k) => ((personality[k] ?? 50) - 50) / 100, factors = [];
  const add = (points, why) => { if (Math.round(points)) factors.push({ points: Math.round(points), why }); };
  let { action, kind } = msg;
  // Comentário sobre cansaço não é ordem: só vira descanso se o próprio corpo pedir.
  if (msg.topic === "tired") return (needs.energy ?? 70) < 40 ? { outcome: "accept", action: "rest", reason: "reconheceu o próprio cansaço e escolheu descansar", factors: [] } : { outcome: "none", action: null, reason: "não se sente cansado", factors: [] };
  const plan = kind === "plan";
  if (!action && !plan) return { outcome: "none", action: null, reason: "não há ação pedida", factors };
  add((relation.affinity || 0) * .25 + (relation.trust || 0) * .15, "boa relação com o jogador");
  add(-(relation.resentment || 0) * .5 - (relation.tension || 0) * .25, "ressentimento com o jogador");
  add(-(emotions.anger?.intensity || 0) * .4, "está irritado");
  if (plan || msg.together || SOCIAL.includes(action)) add(trait("sociability") * 50, trait("sociability") > 0 ? "gosta de companhia" : "prefere ficar sozinho");
  if (plan) add(trait("organization") * 15, "gosta de coisas planejadas");
  else {
    const energy = needs.energy ?? 70, hunger = needs.hunger ?? 70;
    if (interest === action) add(12, "já tinha ficado com vontade");
    if (action === "wait" || action === "stop") add(35, "pedido simples");
    if (PHYSICAL.includes(action) && energy < 30) add(-50, "está cansado");
    if (["rest", "sleep"].includes(action) && interest !== action) add(energy < 50 ? 30 : energy > 75 ? -30 : 0, energy < 50 ? "precisa descansar" : "não está cansado");
    if (["eat", "cook"].includes(action)) add(hunger < 60 ? 25 : hunger > 85 ? -30 : 0, hunger < 60 ? "está com fome" : "não está com fome");
    else if (hunger < 15 && action !== "wait") add(-30, "está com muita fome");
    if (PHYSICAL.includes(action) && action !== "follow" && (hour >= 22 || hour < 6)) add(-30, "está tarde");
    if (["walk", "relax", "read"].includes(action)) add(trait("curiosity") * 40, trait("curiosity") > 0 ? "ficou curioso" : "não tem curiosidade por isso");
    if (action === "exercise") add(trait("activity") * 50, trait("activity") > 0 ? "gosta de se mexer" : "não gosta de esforço");
    if (busy === "sleep") add(-35, "está dormindo");
    else if (busy && kind !== "order") add(-8 - Math.max(0, trait("organization")) * 20, "já está ocupado");
    if (command?.type === "wait" && action !== "stop") add(-5, "tinha combinado de esperar");
  }
  const score = 50 + (kind === "request" ? 5 : kind === "order" || kind === "suggestion" ? -5 : 0) + factors.reduce((s, f) => s + f.points, 0);
  const sorted = [...factors].sort((a, b) => a.points - b.points);
  if (score >= 45) return { outcome: "accept", action: plan ? null : action, score, factors, reason: sorted.at(-1)?.points > 0 ? sorted.at(-1).why : "não vê motivo para recusar" };
  const reason = sorted[0]?.points < 0 ? sorted[0].why : "não está com vontade";
  const alternative = plan || (relation.resentment || 0) > 30 ? null : (needs.energy ?? 70) < 30 ? "rest" : (needs.hunger ?? 70) < 15 ? "eat" : action === "read" ? "watch_tv" : "read";
  return { outcome: alternative ? "alternative" : "decline", action: null, alternative, score, factors, reason };
}

export function directiveFor(msg, decision, execution) {
  const rule = "Nunca diga que já fez algo nem prometa ação física além do indicado aqui.";
  let line = "Nenhuma ação física será feita agora: apenas converse.";
  if (msg.kind === "plan") line = decision.outcome === "accept" ? "Você ACEITOU o plano para depois. Ele ainda não aconteceu." : `Você NÃO aceitou o plano porque ${decision.reason}. Explique com naturalidade.`;
  else if (execution?.status === "impossible") line = `Você queria ${actionLabel(decision.action)}, mas é IMPOSSÍVEL agora: ${execution.detail} Explique isso.`;
  else if (decision.outcome === "accept") line = `Você ACEITOU ${actionLabel(decision.action)} porque ${decision.reason}. Você está começando agora.`;
  else if (decision.outcome === "alternative") line = `Você RECUSOU ${actionLabel(msg.action)} porque ${decision.reason}. Explique e proponha ${actionLabel(decision.alternative)}, sem começar ainda.`;
  else if (decision.outcome === "decline") line = `Você RECUSOU ${actionLabel(msg.action)} porque ${decision.reason}.`;
  return `DECISÃO JÁ TOMADA (obedeça): ${line} ${rule}`;
}

// Junta a análise do modelo aos critérios de validação do jogo.
export function turnEffects({ text, reply = "", msg, decision, analysis = {}, existingEvents = [], now = Date.now() }) {
  // O modelo pode devolver null, texto ou campos com o tipo errado.
  const raw = { ...(analysis && typeof analysis === "object" ? analysis : {}) };
  for (const key of ["memories", "events", "emotions", "preferences", "eventTransitions", "futureIntentions"]) raw[key] = Array.isArray(raw[key]) ? raw[key].filter((item) => item && typeof item === "object") : [];
  if (msg.kind === "promise" && !raw.events.some((e) => e.type === "promise")) raw.events.push({ type: "promise", confidence: .9, description: `O jogador prometeu: ${text}` });
  const result = validateSemanticProposal(raw, text, reply, now, existingEvents);
  // Convites só viram compromisso quando o NPC aceita um plano futuro.
  result.events = result.events.filter((e) => !["invitation", "meeting"].includes(e.type) || e.source === "npc");
  result.memories = result.memories.filter((m) => m.type !== "invitation");
  if (msg.kind === "plan" && decision.outcome === "accept") {
    const soft = /amanh/i.test(text) ? new Date(now + 36 * 3_600_000).toISOString() : null;
    const id = `event-${now}-plan`, description = `Combinado com o jogador: ${text}`;
    result.events.push({ id, type: "meeting", description, participants: ["player"], createdAt: now, dueAt: null, softDueAt: soft, status: "scheduled", processedTransitionIds: [] });
    result.memories.push({ id: `memory-${now}-plan`, type: "invitation", summary: description, at: now, importance: 70, relevance: 85, eventId: id });
  }
  if (!Object.values(result.relationChanges).some(Boolean)) {
    const v = clean(text);
    if (/\b(gostei|adorei|amei)\b/.test(v) && !/\bnao (gostei|adorei|amei)\b/.test(v)) { result.relationChanges = { affinity: .7, familiarity: .4 }; result.emotionChanges.push({ emotion: "happiness", intensity: 14, source: "elogio" }); }
    else if (/\b(chatead|magoad|irritad)\w* (com voce|contigo)\b|\bnao gostei\b/.test(v)) { result.relationChanges = { tension: 1, trust: -.6 }; result.emotionChanges.push({ emotion: "sadness", intensity: 16, source: "queixa do jogador" }); }
  }
  return result;
}

// Vontade que o NPC manifestou na própria fala: pesa num convite, mas não inicia nada.
export function expressedInterest(reply) {
  const v = clean(reply);
  if (/\b(nao (quero|estou com fome|tenho fome|vou)|sem fome)\b/.test(v)) return null;
  return /\b(comer|comida|fome|lanche)\b/.test(v) ? "eat" : null;
}

export function wantsToTalk(person, relation = {}) {
  if (person.command || person.playerConversationActive || person.interaction?.action === "sleep") return false;
  return (100 - (person.needs.social ?? 70)) + ((person.personality.sociability ?? 50) - 50) + (relation.affinity || 0) * .3 - (relation.resentment || 0) > 55;
}

// ---- O que a fala do NPC assume ----
// accepted: decidiu fazer; possibility: cogitou; declined: recusou.
export function replyStance(reply, onTable = null) {
  let possibility = null, declined = null, accepted = null, affirmed = false;
  for (const sentence of sentences(reply)) {
    const v = clean(sentence.replace(/\[[^\]]*\]/g, " ")), action = activityIn(v);
    if (/\bnao (vou|quero|posso|consigo|estou com vontade)\b|\b(melhor|agora) nao\b/.test(v)) declined = action || onTable;
    else if (/\b(talvez|quem sabe|sera que|poderia|deveria|acho que preciso|pensando em)\b/.test(v) || sentence.includes("?")) possibility ||= action;
    else {
      if (/^(ah )?(sim|claro|combinado|pode deixar|boa ideia|aceito|vamos la)\b|\b(exatamente o que (eu )?preciso)\b/.test(v)) affirmed = true;
      if (action && /\b(vou|irei|vamos|estou indo|to indo|exatamente o que (eu )?preciso)\b/.test(v)) accepted = action;
    }
  }
  if (declined) return { stance: "declined", action: declined };
  if (accepted) return { stance: "accepted", action: accepted };
  if (affirmed && onTable) return { stance: "accepted", action: onTable };
  return possibility ? { stance: "possibility", action: possibility } : { stance: "none", action: null };
}

// Para casos ambíguos, o modelo classifica a própria fala (chamado pelo painel).
export const activitiesOnTable = (text, reply) => [...new Set([activityIn(clean(text)), activityIn(clean(reply))].filter(Boolean))];
export const commitmentPrompt = (text, reply, actions) => `Classifique se o personagem DECIDIU fazer uma atividade agora. Possibilidade, dúvida ou conversa casual não contam.
Jogador: ${text}
Personagem: ${reply}
Responda somente JSON: {"aceitou": true ou false, "acao": uma de ${JSON.stringify(actions)} ou null}`;

// Fecha o turno: a fala concordando vira ação real.
export function concludeTurn(person, env, { decision, execution, reply, classified = null }) {
  if (execution || !reply) return { decision, execution };
  const onTable = decision.outcome === "none" ? null : decision.asked;
  let { stance, action } = replyStance(reply, onTable);
  if (stance === "none" && classified) ({ stance, action } = { stance: "accepted", action: classified });
  // Depois de uma recusa do sistema, só a mesma ação dita com clareza muda o resultado.
  if (stance !== "accepted" || (decision.asked && action !== decision.asked)) return { decision: { ...decision, stance }, execution: null };
  const next = { ...decision, stance, outcome: "accept", action, reason: decision.outcome === "none" ? "o NPC decidiu isso na própria fala" : "a fala concordou; vale o que o NPC disse" };
  return { decision: next, execution: startAction(person, action, env, "self") };
}

// ---- Execução no mundo. env: { nav, ctx, destinations, playerPos() } ----
const walkTo = (person, env, point) => {
  const path = env.nav.findPath(person.pos, point);
  if (!path.length) return false;
  person.target = { x: point.x, z: point.z }; person.activity = "walk"; setPath(person, path); return true;
};
const remember = (person) => {
  const i = person.interaction;
  if (i?.phase && !person.command) person.resumeLater = { place: i.place, action: i.action };
};
const CLOSED = ["completed", "cancelled", "impossible"];
export const openIntent = (person) => Boolean(person.socialRun && !CLOSED.includes(person.socialRun.status));

export function cancelIntent(person, reason) {
  if (!openIntent(person)) return;
  Object.assign(person.socialRun, { status: "cancelled", detail: reason });
  (person.socialEvents ||= []).push({ run: person.socialRun });
  person.command = null;
}

// Tenta usar um objeto que ofereça a ação; deitar tem preferência para descansar.
function useObject(person, type, env) {
  const options = env.destinations.filter((d) => d.actions?.includes(type)).sort((a, b) => (b.use?.posture === "lie") - (a.use?.posture === "lie"));
  let failure = "Não existe objeto para isso no laboratório.";
  const ok = options.some((d) => { const r = requestInteraction(person, d, type, env.ctx); failure = r.message; return r.ok; });
  if (ok) person.command = { type: "go_to" };
  return ok ? null : failure;
}

export function startAction(person, type, env, source = "player") {
  cancelIntent(person, "substituída por uma nova decisão");
  const run = { type, source, status: "accepted", detail: "", tries: 0 };
  const impossible = (detail) => Object.assign(run, { status: "impossible", detail });
  const begin = (command, then) => { remember(person); person.command = command; cancelInteraction(person, env.ctx, then); };
  if (type === "wait") begin({ type: "wait" }, () => { person.target = { ...person.pos }; });
  else if (type === "stop") begin(null);
  else if (type === "follow") begin({ type: "follow" });
  else if (type === "walk") {
    run.spots = [[30, 24], [37, 12], [20, 16], [21, 26]].map(([x, z]) => env.nav.nearestFree({ x, z })).filter((p) => p && env.nav.findPath(person.pos, p).length && Math.hypot(p.x - person.pos.x, p.z - person.pos.z) > 2).slice(0, 3);
    if (!run.spots.length) return impossible("Não há caminho para passear.");
    begin({ type: "tour", spots: run.spots }, () => {});
  } else {
    remember(person);
    let failure = useObject(person, type, env);
    // Sem cama livre, descansar é a alternativa coerente para dormir.
    if (failure && type === "sleep" && !useObject(person, "rest", env)) { run.type = "rest"; run.detail = `Não consigo dormir (${failure}) Vou descansar.`; failure = null; }
    if (failure) return impossible(failure);
  }
  person.socialRun = run;
  return run;
}

// Necessidade crítica que a ação em curso não resolve.
const competing = (p, type) => ((p.needs.hunger ?? 100) < 8 && !["eat", "cook"].includes(type)) || ((p.needs.energy ?? 100) < 8 && !["sleep", "rest"].includes(type));
const obsolete = (p, type) => (["sleep", "rest"].includes(type) && p.needs.energy > 95) || (["eat", "cook"].includes(type) && p.needs.hunger > 97);

// Mantém a intenção até concluir, cancelar ou ficar impossível.
function advance(person, env, run) {
  const i = person.interaction;
  if (competing(person, run.type)) {
    if (run.status !== "suspended") { Object.assign(run, { status: "suspended", detail: "necessidade urgente primeiro" }); person.command = null; if (i?.action === run.type) cancelInteraction(person, env.ctx); }
    return;
  }
  if (run.type === "walk") {
    if (person.command?.type === "tour" && (i || person.path.length)) return;
    if (person.command?.type !== "tour") { if (i) return; person.command = { type: "tour", spots: run.spots }; run.detail = ""; }
    const next = run.spots[0];
    if (run.heading && Math.hypot(person.pos.x - run.heading.x, person.pos.z - run.heading.z) < .6) { run.spots.shift(); run.heading = null; return; }
    if (!next) { run.status = "completed"; person.command = null; person.activity = "idle"; }
    else if (walkTo(person, env, next)) { run.heading = next; run.status = "started"; }
    else { run.spots.shift(); run.detail = "um trecho estava bloqueado"; }
  } else if (run.type === "follow" || run.type === "wait") {
    run.status = "started"; person.command ||= { type: run.type };
  } else if (run.type === "stop") run.status = "completed";
  else if (run.ref && run.ref === i) return;
  else if (run.ref?.completed) { run.status = "completed"; run.detail = ""; if (person.command?.type === "go_to") person.command = null; }
  else if (i?.action === run.type) { run.ref = i; run.status = "started"; person.command ||= { type: "go_to" }; }
  else if (!i) {
    if (obsolete(person, run.type)) return cancelIntent(person, "a necessidade já foi resolvida");
    const failure = ++run.tries > 3 ? "o caminho ou o objeto continuou indisponível" : useObject(person, run.type, env);
    if (failure) Object.assign(run, { status: "impossible", detail: failure });
    else Object.assign(run, { status: "accepted", detail: "tentando de novo" });
    if (failure) person.command = null;
  }
}

// Chamada a cada passo do mundo.
export function tickAction(person, env) {
  const run = person.socialRun, before = run?.status;
  if (openIntent(person) && !person.pending) advance(person, env, run);
  if (person.resumeLater && !openIntent(person) && !person.command && !person.interaction && !person.pending && !person.playerConversationActive) {
    const { place, action } = person.resumeLater; person.resumeLater = null;
    const d = env.destinations.find((item) => item.buildingId === place);
    if (d && requestInteraction(person, d, action, env.ctx).ok) return { resumed: ACTIVITY_LABELS[action] };
  }
  return run && run.status !== before && run.status !== "cancelled" ? { run } : null;
}

export function setConversation(person, env, active) {
  person.playerConversationActive = active;
  // Quem estava andando por conta própria para e depois retoma; quem usa um objeto continua.
  if (active && !person.command && person.interaction?.phase === "approach") { remember(person); cancelInteraction(person, env.ctx); }
}
