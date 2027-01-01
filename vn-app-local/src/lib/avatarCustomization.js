import { normalizeShape } from "./faceShape.js";
import { FOUNDATION, seedFace, visibleFace } from "./araFoundation.js";
import { BLENDER_MESH, loadBlenderData, swapToBlender, usesBlenderMesh } from "./blenderHuman.js";

export const PLAYER_KEY = "vn_player_avatar_customization_v1";

export const APPEARANCE_COLORS = [
  { id: "hair", label: "Cabelo", color: "#68422f" },
  { id: "beard", label: "Barba", color: "#68422f" },
  { id: "mustache", label: "Bigode", color: "#68422f" },
  { id: "skin", label: "Pele", color: "#c99473" },
  { id: "eyes", label: "Olhos", color: "#6b836e" },
  { id: "upper", label: "Parte de cima", color: "#bd668e" },
  { id: "lower", label: "Calças", color: "#426f99" },
  { id: "shoes", label: "Calçados", color: "#423128" },
];

export const AVATAR_MORPHS = [
  { id: "eyeGrow", label: "Aumentar olhos", targets: ["Grow"] },
  { id: "smile", label: "Sorriso", targets: ["C_LipsSmile.L", "C_LipsSmile.R"] },
  { id: "noseSneer", label: "Franzir o nariz", targets: ["B_Nose_Sneer.L", "B_Nose_Sneer.R"] },
  { id: "browRaise", label: "Elevar sobrancelhas", targets: ["A_EyebrowRaise_Inner.L", "A_EyebrowRaise_Inner.R"] },
  { id: "squint", label: "Olhos semicerrados", targets: ["F_Squint.L", "F_Squint.R"] },
  { id: "lookLeft", label: "Olhar à esquerda", targets: ["HeadLookLeft"] },
  { id: "lookRight", label: "Olhar à direita", targets: ["HeadLookRight"] },
];

export const DEFAULT_CUSTOMIZATION = Object.freeze({
  version: 1,
  characterId: "player",
  modelId: "production",
  scale: 1,
  colors: {},
  morphs: {},
  parts: {},
  body: { height: 1, width: 1, depth: 1 },
  skinRoughness: null,
  ara: null,
});

export const ARA3D_DEFAULTS = Object.freeze({
  "ara3d-male": {
    faceSeed: 17,
    params: { name: "Novo personagem", age: 0.54, gender: 1, height: 0.55, muscle: 0.55, weight: 0.48, proportions: 0.72, african: 0.3, asian: 0.08, caucasian: 0.62, hair: "short02", hairTint: "#ffffff", hairColor: "#2a1e16", facialHair: "stubble", beardColor: "#2a1e16", eyebrows: "eyebrow001", earrings: "none", eyes: "brown", outfit: "none", top: "suit_shirt_tie", jacket: "suit_jacket", bottom: "suit_trousers", shoes: "oxfords", accessories: [], garmentStyles: {} },
    preset: "The Soldier",
  },
  "ara3d-female": {
    faceSeed: 29,
    params: { name: "Novo personagem", age: 0.52, gender: 0, height: 0.55, muscle: 0.42, weight: 0.45, proportions: 0.76, african: 0.22, asian: 0.1, caucasian: 0.68, hair: "bob02", hairTint: "#ffffff", hairColor: "#38251b", facialHair: "none", beardColor: "#38251b", eyebrows: "eyebrow001", earrings: "none", eyes: "green", outfit: "none", top: "silk_blouse", jacket: "suit_jacket", bottom: "suit_trousers", shoes: "heels", accessories: [], garmentStyles: {} },
    preset: "The Female Executive",
  },
});

const LEGACY_CREATOR_IDS = new Set(["einar", "einar-v5", "realistic-character", "hsrd100", "modular", "modular-human", "human-modular-prototype", "customizable", "customizable-human", "human-prototype"]);
export const isLegacyCreatorId = (modelId) => LEGACY_CREATOR_IDS.has(modelId);
const validColor = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export function ara3dInput(value, name) {
  const modelId = value?.modelId === "ara3d-female" ? "ara3d-female" : "ara3d-male";
  const defaults = ARA3D_DEFAULTS[modelId];
  const params = { ...defaults.params, ...(value?.ara?.params || {}), name: name || value?.ara?.params?.name || defaults.params.name };
  // O formato base só vale sobre um rosto já materializado na receita.
  if (value?.ara?.foundation === FOUNDATION) params.modifiers ||= seedFace(value.ara.faceSeed ?? defaults.faceSeed, modelId);
  if (value?.ara?.shape && params.modifiers) params.modifiers = visibleFace(params.modifiers, value.ara);
  return { preset: defaults.preset, newFace: Number(value?.ara?.faceSeed) || defaults.faceSeed, params };
}

export async function generateAra3DAvatar(value, name, onProgress, { lod = 1 } = {}) {
  const { createCharacter } = await import("ara3d");
  const input = ara3dInput(value, name);
  const colors = value?.ara?.colors || {};
  const options = { animations: ["idle", "walk", "run"], detail: "medium", colors, onProgress };
  if (!usesBlenderMesh(value)) return createCharacter(input, options);
  // Malha nova: o Ara gera só esqueleto, clipes e cabelo; roupa e acessórios dele não vestem este corpo.
  const bare = { ...input, params: { ...input.params, outfit: "none", shoes: "none", hat: "none", earrings: "none", facialHair: "none", carry: "none", weapon: "none", accessories: [] } };
  const [data, generated] = await Promise.all([loadBlenderData(value.modelId), createCharacter(bare, { ...options, colors: {} })]);
  const release = swapToBlender(generated.scene, data, { params: input.params, colors, lod });
  const dispose = generated.dispose.bind(generated);
  generated.dispose = () => { release(); dispose(); };
  return generated;
}

export function normalizeCustomization(value, fallbackModel = "production") {
  const source = value && typeof value === "object" ? value : {};
  const fallback = ["production", "vrm", "ara3d-male", "ara3d-female"].includes(fallbackModel) ? fallbackModel : "production";
  const modelId = LEGACY_CREATOR_IDS.has(source.modelId)
    ? "ara3d-male"
    : ["production", "vrm", "ara3d-male", "ara3d-female"].includes(source.modelId) ? source.modelId : fallback;
  const colors = {};
  for (const { id } of APPEARANCE_COLORS) if (validColor(source.colors?.[id])) colors[id] = source.colors[id];
  const morphs = {};
  for (const { id } of AVATAR_MORPHS) {
    const amount = Number(source.morphs?.[id]);
    if (Number.isFinite(amount)) morphs[id] = Math.min(1, Math.max(0, amount));
  }
  const clamp = (value, fallbackValue) => Number.isFinite(Number(value)) ? Math.min(1.16, Math.max(0.84, Number(value))) : fallbackValue;
  const body = {
    height: clamp(source.body?.height, 1),
    width: clamp(source.body?.width, 1),
    depth: clamp(source.body?.depth, 1),
  };
  const roughness = source.skinRoughness == null ? null : Number(source.skinRoughness);
  const araDefaults = ARA3D_DEFAULTS[modelId];
  const ara = araDefaults ? {
    faceSeed: Number.isInteger(Number(source.ara?.faceSeed)) ? Math.min(1000000000, Math.max(0, Number(source.ara.faceSeed))) : araDefaults.faceSeed,
    params: { ...araDefaults.params, ...(source.ara?.params && typeof source.ara.params === "object" ? source.ara.params : {}) },
    colors: source.ara?.colors && typeof source.ara.colors === "object" ? { ...source.ara.colors } : {},
    ...(source.ara?.foundation === FOUNDATION && { foundation: FOUNDATION }),
    ...(source.ara?.previous && { previous: source.ara.previous }),
    ...(source.ara?.mesh === BLENDER_MESH && { mesh: BLENDER_MESH }),
    ...(normalizeShape(source.ara?.shape) && { shape: normalizeShape(source.ara.shape) }),
    ...(source.ara?.pendingModifiers && { pendingModifiers: source.ara.pendingModifiers }),
  } : null;
  return {
    version: 1,
    characterId: typeof source.characterId === "string" ? source.characterId : "player",
    modelId,
    scale: Number.isFinite(Number(source.scale)) ? Math.min(1.12, Math.max(0.88, Number(source.scale))) : 1,
    colors,
    morphs,
    parts: {},
    history: Array.isArray(source.history) ? source.history.slice(-10) : [],
    body,
    skinRoughness: roughness !== null && Number.isFinite(roughness) ? Math.min(1, Math.max(0.25, roughness)) : null,
    ara,
  };
}

export function loadPlayerCustomization() {
  try {
    const raw = JSON.parse(localStorage.getItem(PLAYER_KEY) || "null");
    const value = normalizeCustomization(raw);
    if (raw && isLegacyCreatorId(raw.modelId)) {
      try { localStorage.setItem(PLAYER_KEY, JSON.stringify(value)); } catch { /* use the in-memory migrated recipe */ }
    }
    if (value.modelId === "vrm") value.modelId = "production";
    return value;
  }
  catch { return normalizeCustomization(null); }
}

export function savePlayerCustomization(value) {
  const normalized = normalizeCustomization(value);
  if (normalized.modelId === "vrm") normalized.modelId = "production";
  localStorage.setItem(PLAYER_KEY, JSON.stringify(normalized));
  return normalized;
}

function materialSlot(object, material) {
  const explicit = material?.userData?.appearanceSlot;
  if (explicit) return explicit;
  const text = `${object?.name || ""} ${material?.name || ""}`.toLowerCase();
  if (/eye|iris|cornea/.test(text)) return "eyes";
  if (/mustache|moustache/.test(text)) return "mustache";
  if (/beard/.test(text)) return "beard";
  if (/hair|groom/.test(text)) return "hair";
  if (/skin|face|head/.test(text)) return "skin";
  if (/jean|pant|trouser/.test(text)) return "lower";
  if (/shoe|boot|sole|footwear/.test(text)) return "shoes";
  if (/sweater|shirt|jacket|coat|upper/.test(text)) return "upper";
  return null;
}

export function inspectCustomizationCapabilities(root, modelId = "production") {
  const colors = new Set();
  const colorDefaults = {};
  const morphs = new Set();
  let skinRoughnessDefault = null;
  root?.traverse((object) => {
    if (object.morphTargetDictionary) {
      for (const option of AVATAR_MORPHS) if (option.targets.every((name) => object.morphTargetDictionary[name] !== undefined)) morphs.add(option.id);
    }
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      const slot = materialSlot(object, material);
      if (!slot) continue;
      colors.add(slot);
      if (material?.color && !colorDefaults[slot]) colorDefaults[slot] = material.userData.avatarBaseColor || `#${material.color.getHexString()}`;
      if (slot === "skin" && Number.isFinite(material?.roughness) && skinRoughnessDefault === null) skinRoughnessDefault = material.roughness;
    }
  });
  return { modelId, colors: [...colors], colorDefaults, skinRoughnessDefault, morphs: [...morphs], parts: [] };
}

export function applyCustomization(root, value, modelId = "production") {
  if (!root) return { colors: [], morphs: [], parts: [] };
  const appearance = normalizeCustomization(value, modelId);
  const capabilities = inspectCustomizationCapabilities(root, modelId);
  const colorSlots = new Set(capabilities.colors);
  root.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    let changed = false;
    const customized = materials.map((original) => {
      const slot = materialSlot(object, original);
      if (!slot || !colorSlots.has(slot) || !original?.color) return original;
      original.userData.avatarBaseColor ??= `#${original.color.getHexString()}`;
      original.color.set(appearance.colors[slot] || original.userData.avatarBaseColor);
      changed = true;
      return original;
    });
    if (changed) object.material = Array.isArray(object.material) ? customized : customized[0];
    if (object.morphTargetDictionary && object.morphTargetInfluences) {
      for (const option of AVATAR_MORPHS) {
        if (!capabilities.morphs.includes(option.id)) continue;
        const amount = appearance.morphs[option.id] ?? 0;
        for (const target of option.targets) object.morphTargetInfluences[object.morphTargetDictionary[target]] = amount;
      }
    }
    for (const material of materials) if (materialSlot(object, material) === "skin" && "roughness" in material) {
      material.userData.avatarBaseRoughness ??= material.roughness;
      material.roughness = appearance.skinRoughness ?? material.userData.avatarBaseRoughness;
    }
  });
  return capabilities;
}
