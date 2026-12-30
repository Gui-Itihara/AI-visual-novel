// Máquina de estados visuais. Recebe eventos da conversa e devolve, a cada
// quadro, os canais faciais desejados. Não usa React, DOM nem LLM.
import { blendChannels, expressionChannels, personaStyle } from "./expressions.js";
import { moodExpression, personaTraits } from "./appraisal.js";

export const STATES = ["repouso", "recebendo", "lendo", "pensando", "reagindo", "respondendo", "retornando"];

const REACT_MS = 2200;
const RETURN_MS = 3200;

export function createDirector({ random = Math.random } = {}) {
  let phase = "repouso";
  let since = 0;
  let reaction = null;
  let appraisal = null;
  let mood = { expression: "neutro", intensity: 0 };
  let typing = false;
  let holdMs = 0;
  let saccade = { x: 0, y: 0 };
  let nextSaccade = 0;
  let style = {};

  const go = (next, now) => { phase = next; since = now; };

  function advance(now) {
    const elapsed = now - since;
    // Leitura mais longa para mensagens maiores; depois, pensamento.
    if (phase === "lendo" && elapsed >= holdMs) go("pensando", now);
    else if (phase === "reagindo" && elapsed >= REACT_MS) go("respondendo", now);
    else if (phase === "respondendo" && holdMs > 0 && elapsed >= holdMs) go("retornando", now);
    else if (phase === "retornando" && elapsed >= RETURN_MS) { reaction = null; go("repouso", now); }
    if (phase === "repouso" && typing) go("recebendo", now);
    else if (phase === "recebendo" && !typing) go("repouso", now);
  }

  return {
    setPersona(persona) { style = personaStyle(personaTraits(persona)); },
    setMood(emotions) { mood = moodExpression(emotions); },
    setTyping(value, now) {
      typing = Boolean(value);
      // Começar a digitar encurta a expressão da resposta anterior.
      if (typing && phase === "respondendo" && holdMs > 0) go("retornando", now);
    },
    userMessage(next, text, now) {
      appraisal = next;
      reaction = null;
      typing = false;
      holdMs = Math.min(1800, 650 + String(text || "").length * 14);
      go("lendo", now);
    },
    /** Primeira reação definida pela resposta. Chamadas repetidas são ignoradas. */
    reply(next, now) {
      if (phase !== "lendo" && phase !== "pensando") return;
      reaction = next;
      holdMs = 0;
      go("reagindo", now);
    },
    replyComplete(next, text, now) {
      if (phase === "lendo" || phase === "pensando") { reaction = next; go("reagindo", now); }
      else reaction = next;
      holdMs = Math.min(9000, 2000 + String(text || "").length * 40);
    },
    /** Análise semântica chega depois; só ajusta se a conversa não avançou. */
    refine(next, now) {
      if (!next || (phase !== "reagindo" && phase !== "respondendo" && phase !== "retornando" && phase !== "repouso")) return;
      // Não contradiz a reação já mostrada: só reforça ou preenche um rosto neutro.
      if (reaction && reaction.expression !== "atento" && reaction.expression !== next.expression) return;
      reaction = next;
      holdMs = 3000;
      go("respondendo", now);
    },
    fail(now) { reaction = null; go("retornando", now); },
    sample(now) {
      advance(now);
      if (now >= nextSaccade) {
        // Microssacadas: os olhos nunca ficam perfeitamente parados.
        saccade = { x: (random() - .5) * .28, y: (random() - .5) * .16 };
        nextSaccade = now + 500 + random() * 1700;
      }
      const elapsed = now - since;
      const base = expressionChannels(mood.expression, mood.intensity);
      const felt = reaction || appraisal;
      let layer = {};
      let expression = mood.expression;
      let intensity = mood.intensity;
      const use = (name, value) => { expression = name; intensity = value; return expressionChannels(name, value); };

      if (phase === "recebendo") {
        layer = blendChannels(use("atento", .8), { gazeY: .5, headPitch: .025 });
      } else if (phase === "lendo") {
        const sweep = ((elapsed % 700) / 700) * 2 - 1; // olhos varrendo as linhas
        const hint = elapsed > 320 && appraisal ? expressionChannels(appraisal.expression, appraisal.intensity * .55) : {};
        layer = blendChannels(use("concentracao", .9), hint, { gazeX: sweep * .45, gazeY: .55 });
      } else if (phase === "pensando") {
        const hint = appraisal ? expressionChannels(appraisal.expression, appraisal.intensity * .4) : {};
        const side = Math.floor(elapsed / 2600) % 2 === 0 ? 1 : -.6;
        const think = use("pensando", .8);
        layer = blendChannels({ ...think, gazeX: think.gazeX * side, headYaw: think.headYaw * side }, hint);
      } else if (phase === "reagindo" && felt) {
        // Ataque rápido, como uma expressão espontânea.
        layer = use(felt.expression, felt.intensity * Math.min(1, .45 + elapsed / 500));
        // Mistura: o que o jogador disse continua presente sob a emoção da resposta.
        if (appraisal && appraisal.cue !== "neutral" && appraisal.expression !== felt.expression) {
          layer = blendChannels(layer, expressionChannels(appraisal.expression, appraisal.intensity * .25));
        }
      } else if (phase === "respondendo" && felt) {
        layer = use(felt.expression, felt.intensity * .72);
      } else if (phase === "retornando" && felt) {
        const left = Math.max(0, 1 - elapsed / RETURN_MS);
        layer = use(felt.expression, felt.intensity * .72 * left);
      }

      // Humor de fundo perde espaço quando há uma reação ativa.
      const busy = phase === "reagindo" || phase === "respondendo";
      const channels = blendChannels(busy ? {} : base, layer);
      const averted = Math.abs(channels.gazeX) + Math.abs(channels.gazeY) > .5;
      channels.gazeX = Math.max(-1, Math.min(1, channels.gazeX + saccade.x * (averted ? .4 : 1)));
      channels.gazeY = Math.max(-1, Math.min(1, channels.gazeY + saccade.y * (averted ? .4 : 1)));
      for (const name of Object.keys(style)) channels[name] = Math.max(-1, Math.min(1, channels[name] * style[name]));
      return { state: phase, expression, intensity, channels };
    },
  };
}
