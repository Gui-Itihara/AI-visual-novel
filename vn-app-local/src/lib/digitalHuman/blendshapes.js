// Traduz um quadro do animador para os 52 nomes no padrão ARKit, usados por
// malhas 3D com morph targets. Left/Right são do personagem: o lado esquerdo
// dele aparece à DIREITA da tela (canal smileR).
const up = (v) => Math.max(0, Math.min(1, v));

export function toBlendshapes({ channels: c, blink }) {
  const out = {};
  const both = (name, left, right = left) => { out[`${name}Left`] = up(left); out[`${name}Right`] = up(right); };
  both("eyeBlink", blink + Math.max(0, -c.lidWide) * .5);
  both("eyeWide", c.lidWide * (1 - blink));
  both("eyeSquint", c.squint);
  both("cheekSquint", c.cheek);
  both("mouthSmile", c.smileR, c.smileL);
  both("mouthFrown", c.frown);
  both("mouthPress", c.lipPress);
  both("mouthStretch", c.stretch);
  both("noseSneer", c.noseWrinkle);
  both("browDown", c.browDown);
  both("browOuterUp", c.browOuter);
  out.browInnerUp = up(c.browInner);
  out.jawOpen = up(c.lipsPart * .45);
  out.mouthPucker = up(c.pucker);
  // Cada olho tem seus próprios alvos: gazeX > 0 é a direita da tela.
  const right = up(c.gazeX), left = up(-c.gazeX);
  out.eyeLookOutLeft = right; out.eyeLookInRight = right;
  out.eyeLookInLeft = left; out.eyeLookOutRight = left;
  both("eyeLookDown", c.gazeY);
  both("eyeLookUp", -c.gazeY);
  return out;
}
