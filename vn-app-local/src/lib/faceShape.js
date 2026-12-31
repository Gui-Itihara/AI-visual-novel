// Composição de rosto e anatomia sobre os morphs CC0 (MakeHuman) que o Ara já traz.
// A ideia de "formato base aplicado por região" vem do Character Kit do s&box; a
// implementação e os formatos são próprios. Ver docs/SBOX.md.

const same = (id) => [id];
const both = (id, suffix) => [id, `${id}:${suffix}`]; // o par antigo, ver controlKeys

export const REGIONS = [
  ["head", "Formato"], ["jaw", "Mandíbula e queixo"], ["cheeks", "Bochechas"], ["eyes", "Olhos e testa"], ["nose", "Nariz"],
  ["mouth", "Boca"], ["ears", "Orelhas"], ["torso", "Pescoço e tronco"], ["limbs", "Braços e pernas"],
];
export const BODY_REGIONS = new Set(["torso", "limbs"]);

const control = (id, region, label, keys = same(id), oneSided = false) => ({ id, region, label, keys, min: oneSided ? 0 : -1, max: 1 });
const shape = (name, label) => control(`head/head-${name}`, "head", label, undefined, true);

export const CONTROLS = [
  shape("oval", "Rosto oval"), shape("round", "Rosto redondo"), shape("square", "Rosto quadrado"), shape("rectangular", "Rosto retangular"),
  shape("triangular", "Rosto triangular"), shape("invertedtriangular", "Rosto em coração"), shape("diamond", "Rosto em losango"),
  control("head/head-scale-horiz", "head", "Largura do rosto"), control("head/head-scale-vert", "head", "Altura do rosto"),
  control("head/head-fat", "head", "Gordura no rosto"),

  control("chin/chin-bones", "jaw", "Mandíbula marcada"), control("chin/chin-width", "jaw", "Largura do queixo"),
  control("chin/chin-height", "jaw", "Altura do queixo"), control("chin/chin-prominent", "jaw", "Projeção do queixo"),
  control("chin/chin-prognathism", "jaw", "Avanço da mandíbula"), control("chin/chin-cleft", "jaw", "Covinha no queixo"),

  control("cheek/cheek-bones", "cheeks", "Maçãs do rosto", both("cheek/cheek-bones", "decr|incr")),
  control("cheek/cheek-volume", "cheeks", "Volume das bochechas", both("cheek/cheek-volume", "decr|incr")),
  control("cheek/cheek-inner", "cheeks", "Bochecha interna", both("cheek/cheek-inner", "decr|incr")),

  control("eyes/eye-scale", "eyes", "Tamanho dos olhos", both("eyes/eye-scale", "decr|incr")),
  control("eyes/eye-height2", "eyes", "Abertura dos olhos", both("eyes/eye-height2", "decr|incr")),
  control("eyes/eye-trans", "eyes", "Distância dos olhos", both("eyes/eye-trans", "in|out")),
  control("eyes/eye-corner2", "eyes", "Canto externo dos olhos", both("eyes/eye-corner2", "down|up")),
  control("eyes/eye-eyefold", "eyes", "Dobra da pálpebra", both("eyes/eye-eyefold", "concave|convex")),
  control("eyes/eye-bag", "eyes", "Bolsas sob os olhos", both("eyes/eye-bag", "decr|incr")),
  control("eyebrows/eyebrows-trans:down|up", "eyes", "Altura das sobrancelhas"),
  control("eyebrows/eyebrows-angle", "eyes", "Inclinação das sobrancelhas"),
  control("forehead/forehead-scale-vert", "eyes", "Altura da testa"), control("forehead/forehead-temple", "eyes", "Têmporas"),

  control("nose/nose-scale-horiz", "nose", "Largura do nariz"), control("nose/nose-scale-vert", "nose", "Comprimento do nariz"),
  control("nose/nose-scale-depth", "nose", "Projeção do nariz"), control("nose/nose-nostrils-width", "nose", "Largura das narinas"),
  control("nose/nose-hump", "nose", "Dorso do nariz"), control("nose/nose-point", "nose", "Ponta do nariz"),
  control("nose/nose-curve", "nose", "Curva do nariz"),

  control("mouth/mouth-scale-horiz", "mouth", "Largura da boca"), control("mouth/mouth-upperlip-volume", "mouth", "Lábio superior"),
  control("mouth/mouth-lowerlip-volume", "mouth", "Lábio inferior"), control("mouth/mouth-angles", "mouth", "Cantos da boca"),
  control("mouth/mouth-cupidsbow", "mouth", "Arco do lábio"), control("mouth/mouth-trans:down|up", "mouth", "Posição da boca"),

  control("ears/ear-scale", "ears", "Tamanho das orelhas", both("ears/ear-scale", "decr|incr")),
  control("ears/ear-wing", "ears", "Orelhas de abano", both("ears/ear-wing", "decr|incr")),
  control("ears/ear-lobe", "ears", "Lóbulos", both("ears/ear-lobe", "decr|incr")),

  control("neck/neck-scale-horiz", "torso", "Espessura do pescoço"), control("neck/neck-scale-vert", "torso", "Comprimento do pescoço"),
  control("armslegs/upperarm-shoulder-muscle", "torso", "Volume dos ombros", both("armslegs/upperarm-shoulder-muscle", "decr|incr")),
  control("torso/torso-vshape", "torso", "Tronco em V"), control("torso/torso-scale-horiz", "torso", "Largura do tronco"),
  control("torso/torso-muscle-pectoral", "torso", "Volume do peitoral"), control("torso/torso-muscle-dorsi", "torso", "Músculos das costas"),
  control("hip/hip-scale-horiz", "torso", "Largura do quadril"), control("hip/hip-waist", "torso", "Altura da cintura"),
  control("stomach/stomach-tone", "torso", "Definição do abdômen"), control("buttocks/buttocks-volume", "torso", "Glúteos"),

  control("armslegs/upperarm-muscle", "limbs", "Músculos do braço", both("armslegs/upperarm-muscle", "decr|incr")),
  control("armslegs/lowerarm-muscle", "limbs", "Músculos do antebraço", both("armslegs/lowerarm-muscle", "decr|incr")),
  control("armslegs/upperleg-muscle", "limbs", "Músculos da coxa", both("armslegs/upperleg-muscle", "decr|incr")),
  control("armslegs/lowerleg-muscle", "limbs", "Músculos da panturrilha", both("armslegs/lowerleg-muscle", "decr|incr")),
  control("armslegs/upperlegs-height", "limbs", "Comprimento das coxas"), control("armslegs/lowerlegs-height", "limbs", "Comprimento das canelas"),
];
export const CONTROL = Object.fromEntries(CONTROLS.map((c) => [c.id, c]));

/** Formatos base próprios. Cada um diz só o que muda; o resto da região volta ao neutro. */
export const PRESETS = {
  angular: { label: "Anguloso", values: { "head/head-square": .5, "chin/chin-bones": .8, "chin/chin-width": .35, "chin/chin-prominent": .3, "cheek/cheek-bones": .6, "cheek/cheek-volume": -.25, "eyes/eye-height2": -.25, "eyebrows/eyebrows-trans:down|up": -.25, "nose/nose-hump": .3, "mouth/mouth-upperlip-volume": -.2 } },
  soft: { label: "Suave", values: { "head/head-oval": .6, "chin/chin-bones": -.6, "chin/chin-width": -.2, "cheek/cheek-volume": .45, "eyes/eye-scale": .25, "nose/nose-scale-horiz": -.15, "nose/nose-point": .2, "mouth/mouth-lowerlip-volume": .3, "mouth/mouth-angles": .2 } },
  broad: { label: "Largo", values: { "head/head-round": .35, "head/head-scale-horiz": .45, "chin/chin-width": .5, "cheek/cheek-bones": .35, "eyes/eye-trans": .25, "nose/nose-scale-horiz": .55, "nose/nose-nostrils-width": .4, "mouth/mouth-scale-horiz": .35, "mouth/mouth-lowerlip-volume": .35 } },
  slender: { label: "Alongado", values: { "head/head-rectangular": .45, "head/head-scale-vert": .35, "head/head-scale-horiz": -.3, "chin/chin-height": .35, "cheek/cheek-volume": -.35, "nose/nose-scale-vert": .35, "nose/nose-scale-horiz": -.3, "forehead/forehead-scale-vert": .3, "ears/ear-scale": .15 } },
  heart: { label: "Delicado", values: { "head/head-invertedtriangular": .6, "chin/chin-width": -.45, "chin/chin-prominent": -.15, "cheek/cheek-bones": .45, "eyes/eye-scale": .4, "eyes/eye-corner2": .3, "nose/nose-scale-horiz": -.35, "nose/nose-scale-depth": -.2, "mouth/mouth-scale-horiz": -.2, "mouth/mouth-cupidsbow": .4 } },
};
export const FACE_REGIONS = REGIONS.filter(([id]) => !BODY_REGIONS.has(id));

const unit = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const round = (v) => Math.round(v * 1000) / 1000;

/** Sanitiza a camada salva; devolve null quando não há nada ativo. */
export function normalizeShape(value) {
  const regions = {};
  for (const [region] of FACE_REGIONS) {
    const entry = value?.regions?.[region];
    if (PRESETS[entry?.preset] && unit(entry.amount) > 0) regions[region] = { preset: entry.preset, amount: unit(entry.amount) };
  }
  if (!Object.keys(regions).length) return null;
  const pinned = Array.isArray(value.pinned) ? [...new Set(value.pinned.filter((id) => CONTROL[id]))] : [];
  return { regions, pinned };
}

/** Rosto final = base da receita, puxada para o formato de cada região. Ajustes explícitos (pinned) não mudam. */
// Cada ID simples do Ara já move os dois lados; o gêmeo repete o mesmo morph (efeito em dobro).
// Só receitas antigas (sem foundation) continuam usando os dois.
export const controlKeys = (c, foundation) => foundation >= 2 ? c.keys.slice(0, 1) : c.keys;

export function composeModifiers(base, value, foundation) {
  const layer = normalizeShape(value);
  if (!layer) return base;
  const out = { ...base };
  for (const c of CONTROLS) {
    const entry = layer.regions[c.region];
    if (!entry || layer.pinned.includes(c.id)) continue;
    const target = PRESETS[entry.preset].values[c.id] ?? 0;
    for (const key of controlKeys(c, foundation)) {
      const value = round((base[key] || 0) * (1 - entry.amount) + target * entry.amount);
      if (value !== 0 || key in out) out[key] = value;
    }
  }
  return out;
}

/** Aplica um formato a uma região (ou a todas, com region = "all"). preset vazio remove. */
export function setRegionShape(value, region, preset, amount = 1) {
  const ids = region === "all" ? FACE_REGIONS.map(([id]) => id) : [region];
  const regions = { ...value?.regions };
  for (const id of ids) {
    if (preset) regions[id] = { preset, amount }; else delete regions[id];
  }
  // Escolher um formato é um pedido novo para a região: ele volta a valer sobre os ajustes dela.
  const pinned = (value?.pinned || []).filter((id) => !ids.includes(CONTROL[id]?.region));
  return normalizeShape({ regions, pinned });
}
