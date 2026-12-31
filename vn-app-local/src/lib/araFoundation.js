// Fundação 2 do Ara: a mesma malha base CC0 (MakeHuman), sem morphs somados em dobro,
// rosto por semente dentro de limites anatômicos e aparência inicial coerente.
// Receita sem `foundation` é antiga e continua gerando exatamente o que gerava.
// Ver docs/FUNDACAO.md.
import { CONTROLS, composeModifiers } from "./faceShape.js";

export const FOUNDATION = 2;

// [controle, centro feminino, centro masculino, variação]
const FACE = [
  ["head/head-scale-horiz", -.05, .05, .25], ["head/head-scale-vert", 0, 0, .2],
  ["forehead/forehead-scale-vert", 0, 0, .2], ["forehead/forehead-temple", 0, 0, .15],
  ["chin/chin-bones", -.25, .2, .2], ["chin/chin-width", -.25, .15, .2],
  ["chin/chin-height", -.1, .05, .15], ["chin/chin-prominent", -.1, .08, .18],
  ["cheek/cheek-bones", .2, .1, .2], ["cheek/cheek-volume", .08, -.05, .18],
  ["eyes/eye-scale", .12, 0, .15], ["eyes/eye-height2", .08, -.05, .18],
  ["eyes/eye-trans", 0, 0, .18], ["eyes/eye-corner2", .1, 0, .2],
  ["eyebrows/eyebrows-angle", .05, 0, .2], ["eyebrows/eyebrows-trans:down|up", .08, -.08, .2],
  ["nose/nose-scale-horiz", -.18, .02, .2], ["nose/nose-scale-vert", -.05, .03, .25],
  ["nose/nose-scale-depth", -.08, .05, .2], ["nose/nose-hump", -.08, .05, .25],
  ["nose/nose-point", .08, 0, .25], ["nose/nose-curve", 0, 0, .2],
  ["mouth/mouth-scale-horiz", 0, 0, .18], ["mouth/mouth-upperlip-volume", .2, -.05, .2],
  ["mouth/mouth-lowerlip-volume", .2, -.02, .2], ["mouth/mouth-cupidsbow", .12, 0, .2],
  ["ears/ear-scale", -.08, 0, .15],
];

const stream = (seed) => () => { // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Feições determinísticas da semente, concentradas perto do centro de cada sexo. */
export function seedFace(faceSeed, modelId) {
  const random = stream(Math.trunc(Number(faceSeed)) || 0);
  const female = modelId === "ara3d-female";
  return Object.fromEntries(FACE.map(([id, f, m, spread]) =>
    [id, Math.round(((female ? f : m) + (random() - random()) * spread) * 1000) / 1000]));
}

const NAVY = { pattern: "solid", color: "#2b3244", color2: "#232938" };
const NEW_LOOK = {
  "ara3d-female": { hair: "long01", eyebrows: "eyebrow010", garmentStyles: { suit_jacket: NAVY, suit_trousers: NAVY, silk_blouse: { pattern: "solid", color: "#e8e4dc" }, heels: { pattern: "patent", color: "#1c1b20" } } },
  "ara3d-male": { facialHair: "none", garmentStyles: { suit_jacket: NAVY, suit_trousers: NAVY } },
};

/** Ajusta os parâmetros iniciais (ARA3D_DEFAULTS) de um personagem criado agora. */
export function newParams(modelId, params) {
  const look = NEW_LOOK[modelId] || NEW_LOOK["ara3d-male"];
  // hairTint é o que colore a malha do cabelo; hairColor só pinta o couro cabeludo.
  return { ...params, ...look, garmentStyles: { ...look.garmentStyles }, hairTint: params.hairColor, carry: "none", weapon: "none" };
}

export function newAraRecipe(modelId, defaults, faceSeed, name) {
  return { foundation: FOUNDATION, faceSeed, preset: defaults.preset, params: { ...newParams(modelId, defaults.params), name: name || defaults.params.name }, colors: {} };
}

/** Avatar do jogador no mapa: sem receita Ara salva, nasce na fundação 2; com receita, ela vale. */
export function playerRecipe(appearance, modelId, defaults) {
  return { ...appearance, modelId, ara: appearance.ara || newAraRecipe(modelId, defaults, defaults.faceSeed) };
}

/**
 * Conversão explícita de uma receita antiga: cada par "controle + gêmeo" vira um só valor.
 * A receita original fica em `previous`, para voltar.
 * `baseModifiers` são as feições geradas pela semente, quando a receita não as guardou.
 */
export function upgradeRecipe(ara, baseModifiers = null) {
  if (!ara || ara.foundation === FOUNDATION) return ara;
  const source = ara.params?.modifiers || baseModifiers;
  if (!source) return ara;
  const modifiers = { ...source };
  for (const { id, keys } of CONTROLS) {
    const twin = keys[1];
    if (!twin || modifiers[twin] === undefined) continue;
    modifiers[id] ??= modifiers[twin];
    delete modifiers[twin];
  }
  return { ...ara, foundation: FOUNDATION, previous: ara, params: { ...ara.params, modifiers } };
}

export const revertRecipe = (ara) => ara?.previous || ara;

/** Rosto que o editor mostra: feições da receita mais o formato por região. */
export const visibleFace = (modifiers, ara) => composeModifiers(modifiers, ara?.shape, ara?.foundation);
