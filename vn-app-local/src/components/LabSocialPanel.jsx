import React, { useEffect, useRef, useState } from "react";
import { invokeLLM, invokeLLMStream, warmUpModel } from "@/lib/ollama";
import { parseEmotionReply } from "@/lib/emotion";
import { buildChatPrompt } from "@/lib/conversation";
import { applyValidatedTurn, buildNarrativeContext, loadSocialWorld, relationshipFor, relevantMemories, semanticAnalysisPrompt, validateRawProposalJson } from "@/lib/npcSimulation/narrativeState";
import { relationshipKey } from "@/lib/npcSimulation/relationships";
import { KIND_LABELS, actionLabel, decide, directiveFor, expressedInterest, interpretMessage, setConversation, startAction, turnEffects, wantsToTalk, activitiesOnTable, cancelIntent, commitmentPrompt, concludeTurn, replyStance } from "@/lib/npcSimulation/socialBrain";
import { backgroundAnalysis, withDeadline } from "@/lib/npcSimulation/labTurn";

const STATUS = { accepted: "aceita", started: "iniciada", suspended: "suspensa", completed: "concluída", cancelled: "cancelada", impossible: "impossível" };
const STANCE = { accepted: "aceita", declined: "recusada", possibility: "só uma possibilidade" };
const OUTCOME = { accept: "aceitou", decline: "recusou", alternative: "recusou e propôs outra coisa", none: "só conversar" };

// Tudo aqui vive em memória: o mundo salvo é apenas copiado, nunca gravado.
export default function LabSocialPanel({ character, lab }) {
  const [world] = useState(() => ({ current: structuredClone(loadSocialWorld()) }));
  const [messages, setMessages] = useState([]);
  const [log, setLog] = useState([]);
  const [input, setInput] = useState("");
  const [talking, setTalking] = useState(false);
  const [since, setSince] = useState(null);
  const busy = since !== null;
  const active = useRef(null), analysis = useRef(null), interest = useRef(null);
  const [tab, setTab] = useState("chat");
  const [last, setLast] = useState({});
  const [initiative, setInitiative] = useState(false);
  const [, refresh] = useState(0);
  const proposal = useRef(null), cooldown = useRef(Date.now() + 30000), end = useRef(null), live = useRef({});
  const id = character.id;
  const note = (line) => setLog((l) => [...l, line].slice(-60));
  const say = (role, content) => { const key = crypto.randomUUID?.() || String(Math.random()); setMessages((m) => [...m, { key, role, content }]); return key; };

  const toggle = (on) => {
    const api = lab.current?.social;
    if (!api) return;
    setConversation(api.person, api.env, on); setTalking(on);
    if (!on) { active.current?.abort("cancelled"); proposal.current = null; cooldown.current = Date.now() + 60000; say("system", "Conversa encerrada."); }
  };

  const speak = async (directive, talk, controller) => {
    const narrative = buildNarrativeContext(world.current, id, character.name);
    const key = say("npc", "…");
    const set = (content) => setMessages((m) => m.map((x) => (x.key === key ? { ...x, content } : x)));
    const drop = () => setMessages((m) => m.filter((x) => x.key !== key));
    let partial = "";
    try {
      const raw = await withDeadline((signal, touch) => invokeLLMStream(
        buildChatPrompt({ character, place: "Laboratório", narrativePrompt: narrative.prompt, history: talk, directive }),
        (_, full) => { if (signal.aborted) return; touch(); partial = parseEmotionReply(full).text; set(partial); },
        { signal, options: { num_predict: 220 } },
      ), { controller, idleMs: 120000, totalMs: 300000 });
      const reply = parseEmotionReply(raw).text.trim();
      if (reply) set(reply);
      else { drop(); say("system", "O modelo não devolveu nenhuma fala. Envie outra mensagem."); }
      return { reply, narrative };
    } catch (error) {
      if (!partial) drop();
      say("system", error.reason === "cancelled" ? "Resposta cancelada. Uma ação já iniciada continua." : error.reason === "timeout" ? "O modelo demorou demais e a resposta foi interrompida." : `Sem resposta do modelo: ${error.message}`);
      return { reply: "", narrative };
    }
  };
  const history = (extra = []) => [...messages.filter((m) => m.role !== "system"), ...extra].slice(-12).map((m) => `${m.role === "user" ? "Jogador" : character.name}: ${m.content}`).join("\n");

  // Uma operação por vez; o envio é sempre liberado, mesmo com erro.
  const exclusive = async (work) => {
    if (active.current) return;
    analysis.current?.flush(); analysis.current = null;
    const controller = new AbortController();
    active.current = controller; setSince(Date.now());
    try { await work(controller); }
    catch (error) { console.warn(error); say("system", `Algo falhou: ${error.message}. Você pode continuar conversando.`); }
    finally { active.current = null; setSince(null); }
  };

  const approach = () => exclusive(async (controller) => {
    const api = lab.current?.social;
    if (!api) return;
    toggle(true); api.approach();
    note("Iniciativa do NPC: vai até o jogador");
    await speak("Você tomou a iniciativa de puxar conversa. Cumprimente ou retome um assunto lembrado. Nenhuma ação além de se aproximar.", history(), controller);
  });

  const send = (event) => {
    event.preventDefault();
    const text = input.trim(), api = lab.current?.social;
    if (!text || active.current || !api) return;
    setInput("");
    exclusive(async (controller) => {
      if (!talking) toggle(true);
      say("user", text);
      const { person, env } = api;
      const msg = interpretMessage(text, { proposal: proposal.current, topic: interest.current });
      const state = world.current.characters[id] || {};
      const context = buildNarrativeContext(world.current, id, character.name);
      if (msg.kind === "cancel") cancelIntent(person, "o jogador cancelou");
      let decision = msg.kind === "confirm" ? { outcome: "accept", action: msg.action, asked: msg.action, reason: "o jogador topou a proposta dele", factors: [] }
        : decide(msg, { needs: person.needs, personality: person.personality, relation: context.relation, emotions: context.emotions, hour: env.hour(), busy: person.interaction?.action, command: person.command, interest: interest.current });
      proposal.current = decision.alternative || null;
      // A ação começa antes da fala, para a fala saber se ela é possível.
      let execution = decision.action ? startAction(person, decision.action, env) : null;
      const memories = relevantMemories(state, 5).map((m) => m.summary);
      setLast({ msg, decision, execution, memories });
      note(`Mensagem: “${text}”`);
      note(`Interpretação: ${KIND_LABELS[msg.kind]}; ação pedida: ${actionLabel(msg.action)}`);
      note(`Contexto: energia ${Math.round(person.needs.energy)}, saciedade ${Math.round(person.needs.hunger)}, afinidade ${Math.round(context.relation.affinity)}; ${decision.factors.map((f) => `${f.why} (${f.points > 0 ? "+" : ""}${f.points})`).join(", ") || "sem fatores"}`);
      note(`Decisão: ${OUTCOME[decision.outcome]}, ${decision.reason}`);
      if (execution) { note(`Execução: ${actionLabel(execution.type)} ${STATUS[execution.status]} ${execution.detail}`); }
      const talk = history([{ role: "user", content: text }]);
      const { reply, narrative } = await speak(`${directiveFor(msg, decision, execution)}\nSeu estado físico real (não invente outro): energia ${Math.round(person.needs.energy)}/100, saciedade ${Math.round(person.needs.hunger)}/100.`, talk, controller);
      // A fala pode assumir um compromisso que as regras não viram.
      let classified = null;
      const table = activitiesOnTable(text, reply);
      if (reply && !execution && decision.outcome === "none" && table.length && replyStance(reply).stance === "none") {
        try {
          const answer = validateRawProposalJson(await withDeadline((signal) => invokeLLM(commitmentPrompt(text, reply, table), { signal, options: { num_predict: 60, temperature: 0 } }), { controller, totalMs: 20000 }));
          if (answer?.aceitou === true && table.includes(answer.acao)) classified = answer.acao;
        } catch { note("Não foi possível classificar a fala; nenhuma ação criada por ela"); }
      }
      const concluded = concludeTurn(person, env, { decision, execution, reply, classified });
      if (concluded.execution && !execution) note(`Compromisso na fala: ${actionLabel(concluded.execution.type)} ${STATUS[concluded.execution.status]}`);
      ({ decision, execution } = concluded);
      if (execution?.detail) say("system", execution.detail);
      setLast({ msg, decision, execution, memories });
      interest.current = replyStance(reply).action || expressedInterest(reply) || msg.action;
      const turn = `lab:${crypto.randomUUID?.() || Math.random()}`;
      const apply = (result) => {
        const effects = turnEffects({ text, reply, msg, decision, analysis: result, existingEvents: world.current.characters[id]?.sharedEvents || [] });
        // A personalidade do experimento também modula os efeitos.
        world.current.characters[id] = { ...world.current.characters[id], personality: person.personality };
        world.current = applyValidatedTurn(world.current, id, turn, effects).world;
        person.emotions = world.current.characters[id].emotions;
        note(`Resultado de “${text}”: ${effects.memories.length} memória(s), ${effects.events.length} compromisso(s)${result ? "" : " (só regras locais)"}`);
      };
      if (msg.kind === "farewell") toggle(false);
      if (!reply) apply(null);
      // Não bloqueia o chat: a próxima mensagem interrompe esta análise.
      else analysis.current = backgroundAnalysis((signal) => invokeLLM(semanticAnalysisPrompt(character.name, character.persona, narrative.prompt, text, reply, talk), { signal, options: { num_predict: 700 } }).then(validateRawProposalJson), apply);
    });
  };

  live.current = { talking, busy, initiative, approach };
  useEffect(() => { warmUpModel(); }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      const person = lab.current?.social?.person;
      if (!person) return;
      for (const e of person.socialEvents?.splice(0) || []) {
        const line = e.resumed ? `Retomou a atividade: ${e.resumed}` : `Ação ${STATUS[e.run.status]}: ${actionLabel(e.run.type)}${e.run.detail ? ` (${e.run.detail})` : ""}`;
        note(line); say("system", line);
      }
      const now = live.current;
      if (now.initiative && !now.talking && !now.busy && Date.now() > cooldown.current && wantsToTalk(person, relationshipFor(world.current, id))) { cooldown.current = Date.now() + 90000; now.approach(); }
      refresh((n) => n + 1);
    }, 500);
    return () => { clearInterval(timer); active.current?.abort("cancelled"); analysis.current?.flush(); const api = lab.current?.social; if (api) api.person.playerConversationActive = false; };
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages]);

  const person = lab.current?.social?.person;
  const relation = relationshipFor(world.current, id), state = world.current.characters[id] || {};
  const setRelation = (key, value) => { world.current.relationships[relationshipKey("player", id)] = { ...relation, [key]: value }; refresh((n) => n + 1); };
  const pending = (state.sharedEvents || []).filter((e) => ["pending", "scheduled", "in_progress"].includes(e.status));
  const button = "rounded border border-teal-200/30 px-2 py-1 hover:bg-teal-200/10 disabled:opacity-40";
  const row = (k, v) => <div key={k}><dt className="text-teal-200">{k}</dt><dd className="mb-1">{v}</dd></div>;

  return (
    <section aria-label="Conversa e diagnóstico social" className="absolute inset-x-0 top-14 flex h-[38%] flex-col bg-[#0d2423]/95 text-xs sm:bottom-3 sm:left-3 sm:right-auto sm:h-auto sm:w-80">
      <div className="flex gap-1 p-2">
        {[["chat", "Conversa"], ["diag", "Diagnóstico"]].map(([k, t]) => <button key={k} className={`${button} ${tab === k ? "bg-teal-200/25" : ""}`} onClick={() => setTab(k)}>{t}</button>)}
        <button className={`${button} ml-auto`} disabled={busy} onClick={() => toggle(!talking)}>{talking ? "Encerrar" : "Iniciar"}</button>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2" aria-live="polite">
        {tab === "chat" ? <>
          {!messages.length && <p>Escreva para {character.name}. Arraste o cenário para se mover: o ponto no centro da câmera é a sua posição.</p>}
          {messages.map((m) => <p key={m.key} className={m.role === "user" ? "ml-8 rounded bg-teal-700/60 p-2 text-sm" : m.role === "npc" ? "mr-8 rounded bg-white/10 p-2 text-sm" : "text-teal-200/80"}>{m.content}</p>)}
          {busy && <p role="status" className="text-teal-200/80">{character.name} está respondendo… {Math.floor((Date.now() - since) / 1000)} s</p>}
          <div ref={end} />
        </> : <>
          <dl>
            {row("Intenção", last.msg ? KIND_LABELS[last.msg.kind] || "cancelamento" : "nenhuma")}
            {row("Aceitação", last.decision ? (last.decision.outcome === "accept" ? "aceita" : STANCE[last.decision.stance] || (last.decision.outcome === "none" ? "nenhum compromisso" : "recusada")) : "nenhuma")}
            {row("Atividade associada", actionLabel(person?.socialRun?.type))}
            {row("Prioridade", person?.socialRun ? `acima da autonomia, abaixo de necessidade urgente (${person.socialRun.source === "self" ? "decisão própria" : "pedido do jogador"})` : "nenhuma")}
            {row("Motivo de falha ou cancelamento", person?.socialRun?.detail || "nenhum")}
            {row("Decisão", last.decision ? `${OUTCOME[last.decision.outcome]}: ${last.decision.reason}` : "nenhuma")}
            {row("Última ação", person?.socialRun ? `${actionLabel(person.socialRun.type)}: ${STATUS[person.socialRun.status]}` : "nenhuma")}
            {row("Emoções", Object.entries(state.emotions || {}).map(([k, v]) => `${k} ${Math.round(v.intensity)}`).join(", ") || "equilibrado")}
            {row("Relação", `afinidade ${relation.affinity.toFixed(1)}, confiança ${relation.trust.toFixed(1)}, familiaridade ${relation.familiarity.toFixed(1)}, tensão ${relation.tension.toFixed(1)}`)}
            {row("Memórias consideradas", last.memories?.join("; ") || "nenhuma")}
            {row("Compromissos", pending.map((e) => e.description).join("; ") || "nenhum")}
          </dl>
          {["affinity", "trust", "resentment"].map((k) => <label key={k} className="flex items-center gap-2"><span className="w-24">{({ affinity: "Afinidade", trust: "Confiança", resentment: "Ressentimento" })[k]}</span><input type="range" min="0" max="100" value={relation[k]} onChange={(e) => setRelation(k, Number(e.target.value))} /></label>)}
          <label className="flex gap-2"><input type="checkbox" checked={initiative} onChange={(e) => setInitiative(e.target.checked)} />NPC pode tomar a iniciativa</label>
          <button className={button} disabled={busy} onClick={approach}>Testar iniciativa agora</button>
          <ol className="space-y-0.5 border-t border-white/10 pt-2">{log.map((line, i) => <li key={i}>{line}</li>)}</ol>
        </>}
      </div>
      <form onSubmit={send} className="flex gap-2 p-2">
        <input aria-label="Mensagem" className="min-w-0 flex-1 rounded bg-[#123c3a] p-2 text-sm" placeholder="O que você diz?" value={input} onChange={(e) => setInput(e.target.value)} />
        {busy ? <button type="button" className={button} onClick={() => active.current?.abort("cancelled")}>Cancelar</button> : <button className={button} disabled={!input.trim()}>Enviar</button>}
      </form>
    </section>
  );
}
