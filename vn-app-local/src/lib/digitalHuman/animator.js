// Controlador de animação, comum a qualquer representação (2.5D ou 3D):
// suaviza os canais do diretor e acrescenta piscadas, respiração e cabeça.
import { CHANNELS } from "./expressions.js";
import { createBlinker } from "../avatarMotion.js";

// Olhos e sobrancelhas lideram; boca vem depois; cabeça e rubor são lentos.
const RATES = { gazeX: 18, gazeY: 18, lidWide: 12, squint: 9, browInner: 9, browOuter: 10, browDown: 9, browKnit: 8,
  smileL: 6, smileR: 6, cheek: 5, blush: 1.6, headYaw: 3, headPitch: 3.2, headRoll: 2.6, lean: 2.2 };

export function createFaceAnimator({ calm = 1, blinker = createBlinker() } = {}) {
  const state = Object.fromEntries(CHANNELS.map((c) => [c, 0]));
  let last = null;
  let jawVoice = 0;
  return {
    update(director, now, voiceLevel = 0) {
      const dt = last === null ? 0 : Math.min(.05, Math.max(0, (now - last) / 1000));
      last = now;
      const sample = director.sample(now);
      for (const c of CHANNELS) state[c] += (sample.channels[c] - state[c]) * (1 - Math.exp(-(RATES[c] || 7.5) * dt));
      jawVoice += (voiceLevel * .8 - jawVoice) * (1 - Math.exp(-20 * dt));
      const t = now / 1000;
      return {
        state: sample.state,
        expression: sample.expression,
        channels: { ...state, lipsPart: Math.min(1, state.lipsPart + jawVoice) },
        blink: blinker.update(now),
        breath: Math.sin(t * 1.45) * calm,
        head: {
          yaw: (state.headYaw + .022 * Math.sin(t * .31) + .012 * Math.sin(t * .77 + 1)) * calm,
          pitch: (state.headPitch + .012 * Math.sin(t * .43 + .5) + .004 * Math.sin(t * 1.45)) * calm,
          roll: (state.headRoll + .009 * Math.sin(t * .7) + .004 * Math.sin(t * 1.9 + 1.3)) * calm,
          lean: state.lean * calm,
        },
      };
    },
  };
}
