// Unidades de ação faciais (inspiradas no FACS) e as expressões montadas com elas.
// O renderizador só conhece canais; para refinar o realismo, ajuste aqui ou
// troque o renderizador sem tocar na conversa.
export const CHANNELS = [
  "browInner", "browOuter", "browDown", "browKnit", // sobrancelhas
  "lidWide", "squint",                              // pálpebras (lidWide < 0 = caídas)
  "smileL", "smileR", "frown", "lipPress", "lipsPart", "pucker", "stretch", // boca
  "cheek", "noseWrinkle", "blush",
  "gazeX", "gazeY",                                 // -1..1 (x: direita da tela, y: baixo)
  "headYaw", "headPitch", "headRoll", "lean",       // radianos / aproximação
];

export const EXPRESSIONS = {
  neutro: {},
  atento: { browInner: .12, browOuter: .14, lidWide: .18, smileL: .06, smileR: .06, lean: .35, headPitch: .02 },
  pensando: { browInner: .18, browKnit: .3, squint: .22, lipPress: .35, smileR: .1, gazeX: .65, gazeY: -.6, headYaw: .07, headPitch: -.035, headRoll: .03 },
  alegria: { smileL: .95, smileR: .95, cheek: .85, squint: .5, browOuter: .3, lipsPart: .2, headPitch: -.035, headRoll: .015 },
  reconhecimento: { smileL: .8, smileR: .84, cheek: .65, squint: .22, lidWide: .3, browInner: .45, browOuter: .65, lipsPart: .16, lean: .7, headPitch: -.03 },
  carinho: { smileL: .5, smileR: .55, cheek: .45, squint: .35, lidWide: -.12, browInner: .18, headRoll: .06, lean: .4, blush: .25 },
  empatia: { browInner: .7, browKnit: .22, smileL: .2, smileR: .2, squint: .18, lidWide: -.08, headRoll: .06, headPitch: .045, lean: .55 },
  preocupacao: { browInner: .9, browKnit: .5, frown: .32, lipPress: .22, squint: .12, headRoll: .05, headPitch: .05, lean: .6 },
  tristeza: { browInner: .95, frown: .7, lidWide: -.4, lipPress: .15, gazeY: .55, headPitch: .11, headRoll: -.035, lean: -.2 },
  magoa: { browInner: .75, browKnit: .35, frown: .5, lipPress: .5, lidWide: -.25, gazeX: -.55, gazeY: .4, headYaw: -.11, headPitch: .06, lean: -.5 },
  irritacao: { browDown: .9, browKnit: .85, squint: .45, lidWide: .12, frown: .38, lipPress: .75, noseWrinkle: .4, headPitch: .05, lean: .2 },
  surpresa: { browInner: .9, browOuter: 1, lidWide: 1, lipsPart: .7, pucker: .15, headPitch: -.06, lean: -.3 },
  concentracao: { browKnit: .28, browDown: .12, squint: .2, lidWide: .05, lipPress: .18, lean: .45, headPitch: .025 },
  curiosidade: { browInner: .2, browOuter: .55, lidWide: .25, smileL: .12, smileR: .3, headRoll: .085, headYaw: .03, lean: .6 },
  constrangimento: { blush: 1, smileL: .48, smileR: .3, cheek: .25, lipPress: .35, browInner: .45, lidWide: -.2, gazeX: -.7, gazeY: .65, headYaw: -.12, headPitch: .09, headRoll: .045 },
  medo: { browInner: .95, browOuter: .5, browKnit: .5, lidWide: .85, frown: .25, stretch: .7, lipsPart: .3, headPitch: -.02, lean: -.6 },
};

// Temperamento muda COMO o personagem expressa, não o que ele sente.
export function personaStyle(traits = {}) {
  const scale = {};
  if (traits.cold) for (const c of CHANNELS) scale[c] = c.startsWith("gaze") ? 1 : .7;
  if (traits.lively) Object.assign(scale, { smileL: 1.15, smileR: 1.15, browOuter: 1.2, cheek: 1.15, lipsPart: 1.2 });
  if (traits.shy) Object.assign(scale, { blush: 1.3, gazeX: 1.25, gazeY: 1.25, lipsPart: .6, lean: .5 });
  if (traits.warm) Object.assign(scale, { browInner: 1.1, squint: 1.15 });
  return scale;
}

/** Canais de uma expressão com intensidade 0..1. */
export function expressionChannels(name, intensity = 1) {
  const preset = EXPRESSIONS[name] || EXPRESSIONS.neutro;
  const k = Math.max(0, Math.min(1, intensity));
  const out = {};
  for (const channel of CHANNELS) out[channel] = (preset[channel] || 0) * k;
  return out;
}

export function blendChannels(...layers) {
  const out = {};
  for (const channel of CHANNELS) {
    const sum = layers.reduce((total, layer) => total + (layer?.[channel] || 0), 0);
    out[channel] = Math.max(-1, Math.min(1, sum));
  }
  return out;
}
