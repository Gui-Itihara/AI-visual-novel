// "Rig" de calibração: onde estão as partes do rosto na imagem (0..1). Vem do
// MediaPipe ou, como reserva, dos 4 pontos marcados no editor. Landmarks são só
// posições; quem cria expressões é o controlador.
export const RIG_STORAGE_KEY = "vn_face_rig_v1";

const mean = (...points) => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
});
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// [canto externo, canto interno, pálpebra sup., pálpebra inf., íris, borda da íris]
const EYES = [[33, 133, 159, 145, 468, 469], [263, 362, 386, 374, 473, 474]];
const BROWS = [[[107, 55], [70, 46]], [[336, 285], [300, 276]]]; // [interna, externa]

/** @returns rig ou null se o rosto não serve (perfil, muito inclinado, implausível). */
export function rigFromLandmarks(points, blendshapes = {}, width = 1, height = 1) {
  if (!Array.isArray(points) || points.length < 478) return null;
  const aspect = height / width;
  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * aspect);
  const at = (i) => points[i];

  const eyes = EYES.map(([outer, inner, top, bottom, iris, edge]) => ({
    ...mean(at(outer), at(inner)),
    hw: dist(at(outer), at(inner)) / 2,
    hh: Math.abs(at(bottom).y - at(top).y) / 2,
    irisX: at(iris).x, irisY: at(iris).y, irisR: dist(at(iris), at(edge)),
  }));
  const d = dist(eyes[0], eyes[1]);
  const mid = mean(eyes[0], eyes[1]);
  const mouth = { left: { ...at(61) }, right: { ...at(291) }, seam: (at(13).y + at(14).y) / 2 };
  const nose = { ...at(1) };
  const yaw = (nose.x - mid.x) / d;
  const roll = Math.atan2((eyes[1].y - eyes[0].y) * aspect, eyes[1].x - eyes[0].x);
  const drop = ((mouth.seam - mid.y) * aspect) / d;
  const ratio = eyes[0].hw / eyes[1].hw;
  if (!(d > .06) || Math.abs(yaw) > .35 || Math.abs(roll) > .35 || drop < .6 || drop > 1.8 || ratio < .65 || ratio > 1.55) return null;

  // Simetriza tamanhos (não posições) para um olho não deformar mais que o outro.
  for (const key of ["hw", "hh", "irisR"]) {
    const value = (eyes[0][key] + eyes[1][key]) / 2;
    eyes[0][key] = value;
    eyes[1][key] = value;
  }
  const pair = (a, b) => (((blendshapes[a] || 0) + (blendshapes[b] || 0)) / 2);
  return {
    source: "mediapipe",
    eyes,
    brows: BROWS.map(([inner, outer]) => ({ inner: mean(...inner.map(at)), outer: mean(...outer.map(at)) })),
    mouth,
    nose,
    chin: { ...at(152) },
    yaw, roll,
    // Expressão que a própria foto já tem: o controlador não a soma de novo.
    rest: { smile: pair("mouthSmileLeft", "mouthSmileRight"), jaw: blendshapes.jawOpen || 0 },
  };
}

export function rigFromManual(face, width = 1, height = 1) {
  const aspect = height / width;
  const [eyeL, eyeR] = [face.eyeL, face.eyeR].sort((a, b) => a.x - b.x);
  const [mouthL, mouthR] = [face.mouthL, face.mouthR].sort((a, b) => a.x - b.x);
  const d = Math.hypot(eyeR.x - eyeL.x, (eyeR.y - eyeL.y) * aspect);
  const scale = face.eyeScale || 1;
  const eye = (p) => ({ x: p.x, y: p.y, hw: .21 * d * scale, hh: (.072 * d * scale) / aspect, irisX: p.x, irisY: p.y, irisR: .085 * d * scale });
  const brow = (p, side) => ({
    inner: { x: p.x - side * .22 * d, y: p.y - (.3 * d) / aspect },
    outer: { x: p.x + side * .27 * d, y: p.y - (.3 * d) / aspect },
  });
  const mid = mean(eyeL, eyeR), lips = mean(mouthL, mouthR);
  return {
    source: "manual",
    eyes: [eye(eyeL), eye(eyeR)],
    brows: [brow(eyeL, -1), brow(eyeR, 1)],
    mouth: { left: mouthL, right: mouthR, seam: lips.y },
    nose: { x: mid.x, y: mid.y + .6 * (lips.y - mid.y) },
    chin: { x: lips.x, y: lips.y + (.62 * d) / aspect },
    yaw: 0, roll: 0, rest: { smile: 0, jaw: 0 },
  };
}

/** Ajustes do editor valem também para a calibração automática. */
export function withPreferences(rig, face) {
  return {
    ...rig,
    intensity: clamp(Number.isFinite(face?.intensity) ? face.intensity : .8, 0, 1.5),
    headMotion: clamp(Number.isFinite(face?.headMotion) ? face.headMotion : 1, 0, 1.5),
  };
}

export function imageKey(src) {
  let hash = 2166136261;
  for (let i = 0; i < src.length; i++) hash = Math.imul(hash ^ src.charCodeAt(i), 16777619);
  return `${src.length}:${hash >>> 0}`;
}

export function loadRig(id, src, storage = globalThis.localStorage) {
  try {
    const entry = JSON.parse(storage.getItem(RIG_STORAGE_KEY) || "{}")[id];
    return entry?.image === imageKey(src) ? entry.rig || (entry.rejected ? { rejected: true } : null) : null;
  } catch { return null; }
}

export function saveRig(id, src, rig, storage = globalThis.localStorage) {
  try {
    const all = JSON.parse(storage.getItem(RIG_STORAGE_KEY) || "{}");
    all[id] = rig ? { image: imageKey(src), rig } : { image: imageKey(src), rejected: true };
    storage.setItem(RIG_STORAGE_KEY, JSON.stringify(all));
  } catch { /* sem espaço: detecta de novo na próxima vez */ }
}
