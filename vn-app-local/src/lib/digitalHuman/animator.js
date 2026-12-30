// Controlador de animação, comum a qualquer representação (2.5D ou 3D):
// suaviza os canais do diretor e acrescenta piscadas, respiração e cabeça.
import { CHANNELS } from "./expressions.js";
import { createNaturalBlinker } from "./idle.js";

// Olhos e sobrancelhas lideram; boca vem depois; cabeça e rubor são lentos.
const RATES = { gazeX: 18, gazeY: 18, lidWide: 12, squint: 9, browInner: 9, browOuter: 10, browDown: 9, browKnit: 8,
  smileL: 6, smileR: 6, cheek: 5, blush: 1.6, headYaw: 3, headPitch: 3.2, headRoll: 2.6, lean: 2.2 };

export function createFaceAnimator({ calm = 1, blinker = createNaturalBlinker(), random = Math.random } = {}) {
  const state = Object.fromEntries(CHANNELS.map((c) => [c, 0]));
  let last = null;
  let jawVoice = 0;
  // Respiração com ciclo de duração variável (3,6 a 5,4 s).
  let breathPhase = 0;
  let breathPeriod = 4.4;
  return {
    update(director, now, voiceLevel = 0) {
      const dt = last === null ? 0 : Math.min(.12, Math.max(0, (now - last) / 1000));
      last = now;
      const sample = director.sample(now);
      for (const c of CHANNELS) state[c] += (sample.channels[c] - state[c]) * (1 - Math.exp(-(RATES[c] || 7.5) * dt));
      jawVoice += (voiceLevel * .8 - jawVoice) * (1 - Math.exp(-20 * dt));
      breathPhase += dt / breathPeriod;
      if (breathPhase >= 1) { breathPhase %= 1; breathPeriod = 3.6 + random() * 1.8; }
      return {
        state: sample.state,
        expression: sample.expression,
        channels: { ...state, lipsPart: Math.min(1, state.lipsPart + jawVoice) },
        blink: blinker.update(now),
        blinking: Boolean(blinker.active),
        breath: Math.sin(breathPhase * Math.PI * 2) * calm,
        // Sem oscilação própria: a cabeça só se move por reação ou gesto.
        head: { yaw: state.headYaw * calm, pitch: state.headPitch * calm, roll: state.headRoll * calm, lean: state.lean * calm },
      };
    },
  };
}
