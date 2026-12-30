// Reações a acontecimentos da conversa. Cada uma é uma pequena sequência de
// "tempos" (expressão -> variação -> acomodação), sorteada dentro de limites.
import { blendChannels, expressionChannels } from "./expressions.js";

const between = (random, lo, hi) => lo + random() * (hi - lo);

// Tempo: [início em ms, expressão, força, ajustes]. "side" espelha o desvio.
const VARIANTS = {
  compliment_shy: [
    [[0, "surpresa", .5], [420, "constrangimento", 1], [1900, "constrangimento", .75, { gazeX: .5, gazeY: -.5, smileL: .25, smileR: .25 }], [3100, "carinho", .7, { blush: .6 }]],
    [[0, "curiosidade", .6], [380, "constrangimento", 1, { headPitch: .03 }], [2000, "carinho", .8, { blush: .8 }]],
  ],
  compliment_received: [
    [[0, "surpresa", .55], [380, "alegria", .9, { blush: .5 }], [1700, "carinho", .9, { gazeX: .4, gazeY: .35 }], [2700, "carinho", .8]],
    [[0, "reconhecimento", .7], [600, "carinho", 1, { blush: .5 }], [2100, "alegria", .65, { headRoll: .03 }]],
  ],
  affection_received: [
    [[0, "reconhecimento", 1], [800, "carinho", 1, { lean: .4 }], [2400, "alegria", .65]],
    [[0, "surpresa", .4], [350, "alegria", 1], [1700, "carinho", 1, { lidWide: -.25, lean: .3 }]],
  ],
  sadness_detected: [
    [[0, "preocupacao", .7], [500, "preocupacao", 1, { lean: .25 }], [2300, "empatia", 1]],
    [[0, "curiosidade", .45], [450, "preocupacao", 1, { headRoll: .05 }], [2500, "empatia", .95, { gazeY: .15 }]],
  ],
  anger_detected: [
    [[0, "surpresa", .5], [330, "preocupacao", .9, { lean: -1, lipPress: .35, browKnit: .4, browDown: .25 }], [2100, "preocupacao", .75, { gazeY: .1, lean: -.7, browKnit: .2 }]],
  ],
  hostility_hurt: [
    [[0, "surpresa", .65], [350, "magoa", 1], [2400, "tristeza", .65, { lipPress: .4 }]],
  ],
  hostility_angry: [
    [[0, "surpresa", .5], [300, "irritacao", 1, { lean: -.4 }], [2200, "irritacao", .75]],
  ],
  surprise_detected: [
    [[0, "surpresa", 1], [900, "curiosidade", 1], [2400, "curiosidade", .7]],
  ],
  fear_detected: [
    [[0, "surpresa", .8], [300, "medo", 1], [1900, "preocupacao", .9]],
  ],
  joy_detected: [
    [[0, "reconhecimento", .8], [500, "alegria", 1], [2000, "alegria", .7, { headRoll: .025 }]],
  ],
  question_received: [
    [[0, "curiosidade", .9], [1300, "concentracao", .8], [2300, "curiosidade", .5]],
  ],
  message_received: [
    [[0, "atento", 1], [900, "concentracao", .8]],
    [[0, "curiosidade", .6], [800, "atento", .9]],
  ],
};

export function eventFor(appraisal) {
  const { cue, expression } = appraisal || {};
  if (cue === "compliment") return expression === "constrangimento" ? "compliment_shy" : "compliment_received";
  if (cue === "hostility") return expression === "irritacao" ? "hostility_angry" : "hostility_hurt";
  return ({
    affection: "affection_received", reunion: expression === "reconhecimento" ? "affection_received" : "question_received",
    distress: "sadness_detected", anger: "anger_detected", surprise: "surprise_detected", fear: "fear_detected",
    joy: "joy_detected", laughter: "joy_detected", thanks: "affection_received", apology: "affection_received",
    question: "question_received",
  })[cue] || "message_received";
}

/** Cria uma reação concreta; `previousIndex` evita repetir a mesma variante. */
export function createReaction(event, intensity, { random = Math.random, previousIndex = -1 } = {}) {
  const list = VARIANTS[event] || VARIANTS.message_received;
  let index = Math.floor(random() * list.length);
  if (index === previousIndex && list.length > 1) index = (index + 1) % list.length;
  const side = random() < .5 ? -1 : 1;
  const stretch = between(random, .85, 1.2);
  const strength = Math.min(1, (.55 + .5 * intensity) * between(random, .92, 1.08));
  const beats = list[index].map(([at, expression, force, extra = {}], i) => {
    const layer = blendChannels(expressionChannels(expression, force * strength), extra);
    layer.gazeX *= side;
    layer.headYaw *= side;
    layer.headRoll *= side;
    return { at: i === 0 ? 0 : at * stretch * between(random, .9, 1.1), expression, channels: layer };
  });
  return { event, index, beats, duration: beats[beats.length - 1].at + 1300 * stretch };
}

export function sampleReaction(reaction, elapsed) {
  let beat = reaction.beats[0];
  for (const next of reaction.beats) if (next.at <= elapsed) beat = next;
  return beat;
}
