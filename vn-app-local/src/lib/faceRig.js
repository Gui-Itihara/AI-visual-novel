// Posições padrão (normalizadas 0..1 sobre a imagem) — só um chute inicial
// para um retrato de busto. O usuário ajusta no editor.
export const DEFAULT_FACE = {
  eyeL: { x: 0.38, y: 0.36 },
  eyeR: { x: 0.62, y: 0.36 },
  mouthL: { x: 0.43, y: 0.52 },
  mouthR: { x: 0.57, y: 0.52 },
  eyeScale: 1, // 0.5..2.5 — tamanho do olho (foto ≈ 1, anime de olhão ≈ 1.6+)
  intensity: 0.8, // 0..1.5 — quanto as expressões deformam o rosto
  headMotion: 1, // 0..1.5 — quanto a cabeça gira/balança (0 = parada)
};

// Alvos de cada emoção. brow: sobrancelhas sobem(+)/descem(-);
// tilt: ponta interna sobe(+, triste) / desce(-, bravo); eye: arregala(+)
// / aperta(-); smile: sorriso(+) / boca pra baixo(-); blush: bochechas
// rosadas; headTilt: inclinação (rad); headY: cabeça baixa(+)/alta(-).
export const EMOTION_PRESETS = {
  neutro: { brow: 0, tilt: 0, eye: 0, smile: 0, blush: 0, headTilt: 0, headY: 0, headYaw: 0, headPitch: 0 },
  feliz: { brow: 0.25, tilt: 0.1, eye: -0.35, smile: 0.9, blush: 0.15, headTilt: 0.02, headY: -0.03, headYaw: 0, headPitch: -0.03 },
  triste: { brow: -0.1, tilt: 0.9, eye: -0.15, smile: -0.7, blush: 0, headTilt: -0.03, headY: 0.06, headYaw: -0.04, headPitch: 0.1 },
  bravo: { brow: -0.35, tilt: -0.9, eye: 0.1, smile: -0.35, blush: 0, headTilt: 0, headY: 0.02, headYaw: 0, headPitch: 0.05 },
  surpreso: { brow: 1.0, tilt: 0.1, eye: 0.9, smile: 0, blush: 0, headTilt: 0, headY: -0.06, headYaw: 0, headPitch: -0.08 },
  // desvia o rosto, como quem está sem graça
  envergonhado: { brow: 0.1, tilt: 0.5, eye: -0.2, smile: 0.35, blush: 1.0, headTilt: 0.05, headY: 0.05, headYaw: 0.16, headPitch: 0.08 },
};

export const EMOTION_LABELS = {
  neutro: "Neutro",
  feliz: "Feliz",
  triste: "Triste",
  bravo: "Bravo",
  surpreso: "Surpreso",
  envergonhado: "Envergonhado",
};

const isPt = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);

export function isValidFace(face) {
  return !!face && isPt(face.eyeL) && isPt(face.eyeR) && isPt(face.mouthL) && isPt(face.mouthR);
}

/** Garante a ordem esquerda/direita (menor x = esquerda) e devolve uma cópia. */
export function normalizeFace(face) {
  const f = isValidFace(face) ? face : DEFAULT_FACE;
  const [eyeL, eyeR] = f.eyeL.x <= f.eyeR.x ? [f.eyeL, f.eyeR] : [f.eyeR, f.eyeL];
  const [mouthL, mouthR] = f.mouthL.x <= f.mouthR.x ? [f.mouthL, f.mouthR] : [f.mouthR, f.mouthL];
  const num = (v, def, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
  return {
    eyeL, eyeR, mouthL, mouthR,
    eyeScale: num(f.eyeScale, 1, 0.5, 2.5),
    intensity: num(f.intensity, 0.8, 0, 1.5),
    headMotion: num(f.headMotion, 1, 0, 1.5),
  };
}
