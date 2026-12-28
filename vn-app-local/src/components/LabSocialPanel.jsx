import React, { useEffect, useRef, useState } from "react";
import { invokeLLM, invokeLLMStream, warmUpModel } from "@/lib/ollama";
import { parseEmotionReply } from "@/lib/emotion";
import { buildChatPrompt } from "@/lib/conversation";
import { applyValidatedTurn, buildNarrativeContext, loadSocialWorld, relationshipFor, relevantMemories, semanticAnalysisPrompt, validateRawProposalJson } from "@/lib/npcSimulation/narrativeState";
import { relationshipKey } from "@/lib/npcSimulation/relationships";
import { KIND_LABELS, actionLabel, decide, directiveFor, interpretMessage, setConversation, startAction, turnEffects, wantsToTalk } from "@/lib/npcSimulation/socialBrain";

const STATUS = { accepted: "aceita", started: "iniciada", completed: "concluída", interrupted: "interrompida", impossible: "impossível" };
const OUTCOME = { accept: "aceitou", decline: "recusou", alternative: "recusou e propôs outra coisa", none: "só conversar" };

// Tudo aqui vive em memória: o mundo salvo é apenas copiado, nunca gravado.
export default function LabSocialPanel({ character, lab }) {
  const [world] = useState(() => ({ current: structuredClone(loadSocialWorld()) }));
  const [messages, setMessages] = useState([]);
  const [log, setLog] = useState([]);
  const [input, setInput] = useState("");
  const [talking, setTalking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("chat");
  const [last, setLast] = useState({});
  const [initiative, setInitiative] = useState(false);
  const [, refresh] = useState(0);
  const proposal = useRef(null), cooldown = useRef(Date.now() + 30000), end = useRef(null), live = useRef({});
  const id = character.id;
  const note = (line) => setLog((l) => [...l, line].slice(-60));
  const say = (role, content) => { const key = crypto.randomUUID?.() || String(Math.random()); setMessages((m) => [...m, { key, role, content }]); return key; };

  const toggle = (active) => {
    const api = lab.current?.social;
    if (!api) return;
    setConversation(api.person, api.env, active); setTalking(active);
    if (!active) { proposal.current = null; cooldown.current = Date.now() + 60000; say("system", "Conversa encerrada."); }
  };

  const speak = async (directive, history) => {
    const narrative = buildNarrativeContext(world.current, id, character.name);
    const key = say("npc", "…");
    const set = (content) => setMessages((m) => m.map((x) => (x.key === key ? { ...x, content } : x)));
    try {
      const reply = parseEmotionReply(await invokeLLMStream(buildChatPrompt({ character, place: "Laboratório", narrativePrompt: narrative.prompt, history, directive }), (_, full) => set(parseEmotionReply(full).text))).text.trim();
      set(reply);
      return { reply, narrative };
    } catch (error) {
      setMessages((m) => m.filter((x) => x.key !== key));
      say("system", `Sem resposta do modelo: ${error.message}`);
      return { reply: "", narrative };
    }
  };
  const history = (extra = []) => [...messages.filter((m) => m.role !== "system"), ...extra].slice(-12).map((m) => `${m.role === "user" ? "Jogador" : character.name}: ${m.content}`).join("\n");

  const approach = async () => {
    const api = lab.current?.social;
    if (!api || busy) return;
    setBusy(true); toggle(true); api.approach();
    note("Iniciativa do NPC: vai até o jogador");
    await speak("Você tomou a iniciativa de puxar conversa. Cumprimente ou retome um assunto lembrado. Nenhuma ação além de se aproximar.", history());
    setBusy(false);
  };

  const send = async (event) => {
    event.preventDefault();
    const text = input.trim(), api = lab.current?.social;
    if (!text || busy || !api) return;
    setInput(""); setBusy(true);
    if (!talking) toggle(true);
    say("user", text);
    const { person, env } = api;
    const msg = interpretMessage(text, { proposal: proposal.current });
    const state = world.current.characters[id] || {};
    const context = buildNarrativeContext(world.current, id, character.name);
    const decision = msg.kind === "confirm" ? { outcome: "accept", action: msg.action, reason: "o jogador topou a proposta dele", factors: [] }
      : decide(msg, { needs: person.needs, personality: person.personality, relation: context.relation, emotions: context.emotions, hour: env.hour(), busy: person.interaction?.action, command: person.command });
    proposal.current = decision.alternative || null;
    // A ação começa antes da fala, para a fala saber se ela é possível.
    const execution = decision.action ? startAction(person, decision.action, env) : null;
    const memories = relevantMemories(state, 5).map((m) => m.summary);
    setLast({ msg, decision, execution, memories });
    note(`Mensagem: “${text}”`);
    note(`Interpretação: ${KIND_LABELS[msg.kind]}; ação pedida: ${actionLabel(msg.action)}`);
    note(`Contexto: energia ${Math.round(person.needs.energy)}, afinidade ${Math.round(context.relation.affinity)}; ${decision.factors.map((f) => `${f.why} (${f.points > 0 ? "+" : ""}${f.points})`).join(", ") || "sem fatores"}`);
    note(`Decisão: ${OUTCOME[decision.outcome]}, ${decision.reason}`);
    if (execution) { note(`Execução: ${actionLabel(execution.type)} ${STATUS[execution.status]} ${execution.detail}`); if (execution.status === "impossible") say("system", execution.detail); }
    const talk = history([{ role: "user", content: text }]);
    const { reply, narrative } = await speak(directiveFor(msg, decision, execution), talk);
    let analysis = {};
    if (reply) {
      try { analysis = validateRawProposalJson(await invokeLLM(semanticAnalysisPrompt(character.name, character.persona, narrative.prompt, text, reply, talk))); }
      catch { note("Análise do modelo falhou: usando só as regras locais"); }
    }
    const effects = turnEffects({ text, reply, msg, decision, analysis, existingEvents: state.sharedEvents || [] });
    // A personalidade do experimento também modula os efeitos.
    world.current.characters[id] = { ...world.current.characters[id], personality: person.personality };
    world.current = applyValidatedTurn(world.current, id, `lab:${Date.now()}`, effects).world;
    person.emotions = world.current.characters[id].emotions;
    note(`Resultado: ${effects.memories.length} memória(s), ${effects.events.length} compromisso(s), relação ${JSON.stringify(effects.relationChanges)}`);
    if (msg.kind === "farewell") toggle(false);
    setBusy(false);
  };

  live.current = { talking, busy, initiative, approach };
  useEffect(() => { warmUpModel(); }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      const person = lab.current?.social?.person;
      if (!person) return;
      for (const e of person.socialEvents?.splice(0) || []) {
        const line = e.resumed ? `Retomou a atividade: ${e.resumed}` : `Ação ${STATUS[e.run.status]}: ${actionLabel(e.run.type)}`;
        note(line); say("system", line);
      }
      const now = live.current;
      if (now.initiative && !now.talking && !now.busy && Date.now() > cooldown.current && wantsToTalk(person, relationshipFor(world.current, id))) { cooldown.current = Date.now() + 90000; now.approach(); }
      refresh((n) => n + 1);
    }, 500);
    return () => { clearInterval(timer); const api = lab.current?.social; if (api) api.person.playerConversationActive = false; };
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
          <div ref={end} />
        </> : <>
          <dl>
            {row("Intenção", last.msg ? KIND_LABELS[last.msg.kind] : "nenhuma")}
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
        <button className={button} disabled={busy || !input.trim()}>{busy ? "Aguarde" : "Enviar"}</button>
      </form>
    </section>
  );
}
