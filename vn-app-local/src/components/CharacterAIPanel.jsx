import React, { useEffect, useRef, useState } from "react";
import { invokeLLM } from "@/lib/ollama";
import { withDeadline } from "@/lib/npcSimulation/labTurn";
import { acceptModelAnswer, applyChanges, describeChange, interpretDescription, llmPrompt, undoChange } from "@/lib/characterIntelligence";

export default function CharacterAIPanel({ draft, setDraft, busy, baseModifiers }) {
  const [text, setText] = useState("");
  const [log, setLog] = useState([]);
  const [working, setWorking] = useState(false);
  const controller = useRef(null);
  const latest = useRef({});
  latest.current = { draft, baseModifiers };
  useEffect(() => () => controller.current?.abort("cancelled"), []);
  const ara = draft.modelId?.startsWith("ara3d-");

  const run = async (create) => {
    const prompt = text.trim();
    if (!prompt || working) return;
    setWorking(true);
    const abort = (controller.current = new AbortController());
    const lines = [];
    try {
      let result = interpretDescription(prompt, { modelId: ara ? draft.modelId : "ara3d-female", params: draft.ara?.params, ...(create && { create: true }) });
      if (!ara && !result.create) { setLog((l) => [...l, { prompt, lines: ["Este personagem não usa o Ara. Use “Criar novo do zero” para gerar um."] }].slice(-8)); return; }
      if (result.uncovered.length) {
        try {
          const answer = await withDeadline((signal) => invokeLLM(llmPrompt(prompt), { signal, options: { num_predict: 300, temperature: 0 } }), { controller: abort, totalMs: 90000 });
          result = acceptModelAnswer(answer, prompt, result);
        } catch (error) {
          if (error.reason === "cancelled") return;
          lines.push("O modelo local não respondeu; apliquei só o que as regras entenderam.");
        }
      }
      if (abort.signal.aborted) return;
      if (result.changes.length || result.create) {
        setDraft(applyChanges(latest.current.draft, result, { prompt, baseModifiers: latest.current.baseModifiers }));
        lines.push(result.changes.length ? `Alterado → ${result.changes.map(describeChange).join("; ")}` : "Novo personagem base criado.");
        setText("");
      } else lines.push("Não reconheci nada que eu saiba alterar. Nada mudou.");
      if (result.unsupported.length) lines.push(`Não disponível no gerador: ${result.unsupported.join(", ")}.`);
      if (result.locked.length) lines.push("Mantive o que você pediu para preservar.");
      lines.push(...result.notes);
      setLog((l) => [...l, { prompt, lines }].slice(-8));
    } finally { setWorking(false); }
  };

  const button = "rounded-lg border border-white/15 px-3 py-2 text-xs text-white/80 hover:bg-white/5 disabled:opacity-40";
  return <div className="mt-4 space-y-3">
    <label className="block text-sm text-white/75">Descreva o personagem ou a mudança
      <textarea aria-label="Descrição" rows={4} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!busy) run(false); } }}
        placeholder="Crie uma mulher adulta, alta, atlética, cabelos castanhos longos…" className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white" />
    </label>
    <div className="flex flex-wrap gap-2">
      <button className={`${button} bg-fuchsia-200/20`} disabled={working || busy || !text.trim()} onClick={() => run(false)}>Aplicar</button>
      <button className={button} disabled={working || busy || !text.trim()} onClick={() => run(true)}>Criar novo do zero</button>
      <button className={button} disabled={working || busy || !draft.history?.length} onClick={() => setDraft(undoChange(draft))}>Desfazer</button>
      {working && <button className={button} onClick={() => controller.current?.abort("cancelled")}>Cancelar</button>}
    </div>
    <p role="status" className="text-xs text-fuchsia-100/70">{working ? "Interpretando…" : busy ? "Gerando o personagem 3D…" : "Revise o resultado e use Salvar."}</p>
    <ol className="space-y-2">{[...log].reverse().map((entry, i) => <li key={log.length - i} className="rounded-xl bg-white/[0.04] p-3 text-xs leading-5 text-white/60"><p className="text-white/85">“{entry.prompt}”</p>{entry.lines.map((line) => <p key={line}>{line}</p>)}</li>)}</ol>
  </div>;
}
