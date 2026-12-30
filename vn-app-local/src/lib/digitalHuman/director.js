// Máquina de estados visuais. Recebe acontecimentos da conversa e devolve, a
// cada quadro, os canais faciais desejados. Não usa React, DOM nem LLM.
import { blendChannels, expressionChannels, personaStyle } from "./expressions.js";
import { moodExpression, personaTraits } from "./appraisal.js";
import { createReaction, eventFor, sampleReaction } from "./reactions.js";
import { createIdleGestures } from "./idle.js";

export const STATES = ["repouso", "recebendo", "lendo", "pensando", "reagindo", "respondendo", "retornando"];

const RETURN_MS = 4200;
const MIN_REACTION_MS = 1800; // a tag do modelo não corta a reação inicial
const AFTERGLOW = .55; // quanto da reação permanece enquanto a resposta não chega

export function createDirector({ random = Math.random } = {}) {
  let phase = "repouso";
  let since = 0;
  let reaction = null;   // sequência em andamento
  let pending = null;    // reação da resposta que chegou durante a leitura
  let residue = null;    // última camada mostrada, para ressaca emocional
  let appraisal = null;
  let felt = null;       // emoção atual, já combinada com a resposta
  let mood = { expression: "neutro", intensity: 0 };
  let typing = false;
  let readMs = 0;
  let holdMs = 0;
  let previousIndex = -1;
  let glance = null;
  let nextGlance = 0;
  let style = {};
  const idle = createIdleGestures(random);
  const events = [];

  const emit = (name, now) => { events.push({ name, at: now }); if (events.length > 30) events.shift(); };
  const go = (next, now) => { phase = next; since = now; };

  function react(event, intensity, now) {
    reaction = createReaction(event, intensity, { random, previousIndex });
    previousIndex = reaction.index;
    emit(event, now);
    go("reagindo", now);
  }

  function think(now) {
    go("pensando", now);
    emit("thinking_started", now);
    glance = null;
    nextGlance = now + 1200 + random() * 1800;
  }

  function advance(now) {
    const elapsed = now - since;
    // A reação à mensagem vem logo, sem esperar o modelo responder.
    if (phase === "lendo" && elapsed >= readMs) {
      if (pending) { felt = pending; pending = null; react(eventFor(appraisal), felt.intensity, now); }
      else react(eventFor(appraisal), appraisal?.intensity ?? .5, now);
    } else if (phase === "reagindo" && pending && elapsed >= MIN_REACTION_MS) {
      felt = pending; pending = null; reaction = createFollowUp(felt); go("reagindo", now);
    } else if (phase === "reagindo" && elapsed >= reaction.duration) {
      if (holdMs > 0) go("respondendo", now);
      else think(now);
    } else if (phase === "respondendo" && elapsed >= holdMs) go("retornando", now);
    else if (phase === "retornando" && elapsed >= RETURN_MS) {
      reaction = null; felt = null; residue = null; idle.reset(now); go("repouso", now);
    }
    if (phase === "repouso" && typing) go("recebendo", now);
    else if (phase === "recebendo" && !typing) go("repouso", now);
  }

  /** A resposta pode mudar a emoção; se concordar, a reação segue sem reiniciar. */
  function apply(next, now) {
    if (!next) return;
    if (phase === "lendo") { pending = next; return; }
    const changed = next.expression !== (felt || appraisal)?.expression && next.expression !== "atento";
    if (changed && phase === "reagindo" && reaction.event !== "reply_emotion" && now - since < MIN_REACTION_MS) {
      pending = next;
      return;
    }
    felt = next;
    if (changed) {
      reaction = createFollowUp(next);
      go("reagindo", now);
    }
  }

  function createFollowUp(next) {
    const strength = Math.min(1, .5 + next.intensity * .55);
    const layer = expressionChannels(next.expression, strength);
    return {
      event: "reply_emotion", index: -1, duration: 2600 + random() * 900,
      beats: [{ at: 0, expression: next.expression, channels: layer },
        { at: 1300 + random() * 600, expression: next.expression, channels: expressionChannels(next.expression, strength * .8) }],
    };
  }

  return {
    events,
    setPersona(persona) { style = personaStyle(personaTraits(persona)); },
    setMood(emotions) { mood = moodExpression(emotions); },
    setTyping(value, now) {
      typing = Boolean(value);
      if (typing && phase === "respondendo") go("retornando", now);
    },
    userMessage(next, text, now) {
      appraisal = next;
      felt = null; pending = null; holdMs = 0; typing = false;
      // `residue` é mantido: a nova reação parte do rosto anterior.
      readMs = Math.min(750, 300 + String(text || "").length * 6);
      emit("message_received", now);
      go("lendo", now);
    },
    reply(next, now) {
      advance(now);
      if (phase === "lendo" || phase === "pensando" || phase === "reagindo") apply(next, now);
    },
    replyComplete(next, text, now) {
      advance(now);
      apply(next, now);
      holdMs = Math.min(9000, 2500 + String(text || "").length * 40);
      emit("response_completed", now);
      if (phase === "pensando") go("respondendo", now);
    },
    /** Análise semântica chega depois; só reforça ou preenche um rosto neutro. */
    refine(next, now) {
      if (!next || !["respondendo", "retornando", "repouso"].includes(phase)) return;
      const current = felt || appraisal;
      if (current && !["atento", "neutro"].includes(current.expression) && current.expression !== next.expression) return;
      felt = next;
      reaction = createFollowUp(next);
      holdMs = 2500;
      go("reagindo", now);
    },
    fail(now) { pending = null; holdMs = 0; go("retornando", now); },
    sample(now) {
      advance(now);
      const elapsed = now - since;
      const base = expressionChannels(mood.expression, mood.intensity);
      let layer = {};
      let expression = mood.expression;
      let intensity = mood.intensity;

      if (phase === "recebendo") {
        layer = blendChannels(expressionChannels("atento", .8), { gazeY: .45, headPitch: .02 });
        expression = "atento"; intensity = .8;
      } else if (phase === "lendo") {
        // Parte do que já estava no rosto e baixa os olhos para "ler".
        layer = blendChannels(scale(residue, .5), expressionChannels("concentracao", .6), { gazeY: .5, gazeX: -.25 + (elapsed / readMs) * .5 });
        expression = "concentracao"; intensity = .6;
      } else if (phase === "reagindo") {
        const beat = sampleReaction(reaction, elapsed);
        layer = beat.channels;
        residue = layer;
        expression = beat.expression;
        intensity = (felt || appraisal)?.intensity ?? .5;
      } else if (phase === "pensando") {
        // Calmo: mantém o que sentiu e desvia o olhar só de vez em quando.
        if (now >= nextGlance) {
          if (glance) { glance = null; nextGlance = now + 3000 + random() * 6000; }
          else {
            glance = { gazeX: (random() < .5 ? -1 : 1) * (.3 + random() * .35), gazeY: -(.2 + random() * .4), headRoll: (random() - .5) * .04, browInner: .15 };
            nextGlance = now + 800 + random() * 1600;
          }
        }
        const emotional = appraisal && !["atento", "neutro"].includes(appraisal.expression);
        const afterglow = emotional ? expressionChannels(appraisal.expression, AFTERGLOW * (.6 + appraisal.intensity * .5)) : expressionChannels("concentracao", .55);
        layer = blendChannels(afterglow, glance);
        residue = layer;
        expression = emotional ? appraisal.expression : "concentracao";
        intensity = AFTERGLOW;
      } else if (phase === "respondendo") {
        const current = felt || appraisal;
        layer = current ? expressionChannels(current.expression, Math.min(1, .35 + current.intensity * .5)) : {};
        residue = layer;
        expression = current?.expression || expression; intensity = current?.intensity ?? intensity;
      } else if (phase === "retornando") {
        layer = scale(residue, Math.max(0, 1 - elapsed / RETURN_MS));
        expression = (felt || appraisal)?.expression || expression;
      }

      // Repouso nunca compete com uma reação: gestos só quando não há conversa.
      const resting = phase === "repouso";
      const channels = blendChannels(resting || phase === "recebendo" ? base : {}, layer, resting ? idle.update(now) : {});
      for (const name of Object.keys(style)) channels[name] = Math.max(-1, Math.min(1, channels[name] * style[name]));
      return { state: phase, expression, intensity, channels };
    },
  };

  function scale(layer, k) {
    return Object.fromEntries(Object.entries(layer || {}).map(([key, value]) => [key, value * k]));
  }
}
