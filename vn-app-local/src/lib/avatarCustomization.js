const PLAYER_KEY = "vn_player_avatar_customization_v1";

export const APPEARANCE_COLORS = [
  { id: "hair", label: "Cabelo", color: "#68422f" },
  { id: "skin", label: "Pele", color: "#c99473" },
  { id: "eyes", label: "Olhos", color: "#6b836e" },
  { id: "upper", label: "Parte de cima", color: "#bd668e" },
  { id: "lower", label: "Calças", color: "#426f99" },
  { id: "shoes", label: "Calçados", color: "#423128" },
];

export const EINAR_MORPHS = [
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
});

const validColor = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export function normalizeCustomization(value, fallbackModel = "production") {
  const source = value && typeof value === "object" ? value : {};
  const colors = {};
  for (const { id } of APPEARANCE_COLORS) if (validColor(source.colors?.[id])) colors[id] = source.colors[id];
  const morphs = {};
  for (const { id } of EINAR_MORPHS) {
    const amount = Number(source.morphs?.[id]);
    if (Number.isFinite(amount)) morphs[id] = Math.min(1, Math.max(0, amount));
  }
  const parts = {};
  for (const id of ["hat", "satchel"]) if (typeof source.parts?.[id] === "boolean") parts[id] = source.parts[id];
  const scale = Number(source.scale);
  return {
    version: 1,
    characterId: typeof source.characterId === "string" ? source.characterId : "player",
    modelId: ["einar", "vrm"].includes(source.modelId) ? source.modelId : fallbackModel,
    scale: Number.isFinite(scale) ? Math.min(1.12, Math.max(0.88, scale)) : 1,
    colors,
    morphs,
    parts,
  };
}

export function loadPlayerCustomization() {
  try {
    const value = normalizeCustomization(JSON.parse(localStorage.getItem(PLAYER_KEY) || "null"));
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
  if (/hair|groom|beard/.test(text)) return "hair";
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
  let hasHat = false;
  let hasSatchel = false;
  root?.traverse((object) => {
    if (/einar_hat/i.test(object.name || "")) hasHat = true;
    if (/satchel/i.test(object.name || "")) hasSatchel = true;
    if (object.morphTargetDictionary) {
      for (const option of EINAR_MORPHS) if (option.targets.every((name) => object.morphTargetDictionary[name] !== undefined)) morphs.add(option.id);
    }
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      const slot = materialSlot(object, material);
      if (slot) {
        colors.add(slot);
        if (material?.color && !colorDefaults[slot]) colorDefaults[slot] = material.userData.avatarBaseColor || `#${material.color.getHexString()}`;
      }
    }
  });
  return {
    modelId,
    colors: [...colors],
    colorDefaults,
    morphs: [...morphs],
    parts: [...(hasHat ? ["hat"] : []), ...(hasSatchel ? ["satchel"] : [])],
  };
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
      const color = appearance.colors[slot] || original.userData.avatarBaseColor;
      original.color.set(color);
      changed = true;
      return original;
    });
    if (changed) object.material = Array.isArray(object.material) ? customized : customized[0];
    if (object.morphTargetDictionary && object.morphTargetInfluences) {
      for (const option of EINAR_MORPHS) {
        if (!capabilities.morphs.includes(option.id)) continue;
        const amount = appearance.morphs[option.id] ?? 0;
        for (const target of option.targets) object.morphTargetInfluences[object.morphTargetDictionary[target]] = amount;
      }
    }
    if (/einar_hat/i.test(object.name || "")) {
      object.userData.avatarBaseVisible ??= object.visible;
      object.visible = appearance.parts.hat ?? object.userData.avatarBaseVisible;
    }
    if (/satchel/i.test(object.name || "")) {
      object.userData.avatarBaseVisible ??= object.visible;
      object.visible = appearance.parts.satchel ?? object.userData.avatarBaseVisible;
    }
  });
  return capabilities;
}
