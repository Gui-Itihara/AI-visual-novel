// Substitui base44.entities.* usando localStorage.
// Mesma "forma" de API (list/get/create/update/delete/filter) usada nas
// páginas originais, então Home/Editor/Novel quase não mudam de lógica.

import { isLegacyCreatorId, normalizeCustomization } from "@/lib/avatarCustomization";

export const CHARACTERS_STORAGE_KEY = "vn_local_characters";
const KEY_MESSAGES = "vn_local_messages";

function readAll(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeAll(key, arr) {
  localStorage.setItem(key, JSON.stringify(arr));
  if (key === CHARACTERS_STORAGE_KEY && typeof window !== "undefined") window.dispatchEvent(new Event("vn-characters-updated"));
}

function genId() {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

function migrateLegacyAvatar(character) {
  if (!isLegacyCreatorId(character?.avatar_customization?.modelId)) return character;
  return { ...character, avatar_customization: normalizeCustomization({ ...character.avatar_customization, characterId: character.id }) };
}

export const Character = {
  async list(sort) {
    let items = readAll(CHARACTERS_STORAGE_KEY);
    const migrated = items.map(migrateLegacyAvatar);
    if (migrated.some((item, index) => item !== items[index])) {
      items = migrated;
      writeAll(CHARACTERS_STORAGE_KEY, items);
    }
    if (sort === "-created_date") {
      items = [...items].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
    }
    return items;
  },
  async get(id) {
    const items = readAll(CHARACTERS_STORAGE_KEY);
    const index = items.findIndex((c) => c.id === id);
    const item = index < 0 ? null : migrateLegacyAvatar(items[index]);
    if (!item) throw new Error("Personagem não encontrado");
    if (items[index] !== item) { items[index] = item; writeAll(CHARACTERS_STORAGE_KEY, items); }
    return item;
  },
  async create(data) {
    const items = readAll(CHARACTERS_STORAGE_KEY);
    const item = { id: genId(), created_date: new Date().toISOString(), ...data };
    items.push(item);
    writeAll(CHARACTERS_STORAGE_KEY, items);
    return item;
  },
  async update(id, data) {
    const items = readAll(CHARACTERS_STORAGE_KEY);
    const idx = items.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Personagem não encontrado");
    items[idx] = { ...items[idx], ...data };
    writeAll(CHARACTERS_STORAGE_KEY, items);
    return items[idx];
  },
  async delete(id) {
    writeAll(CHARACTERS_STORAGE_KEY, readAll(CHARACTERS_STORAGE_KEY).filter((c) => c.id !== id));
    // Apaga também o histórico de mensagens desse personagem.
    writeAll(KEY_MESSAGES, readAll(KEY_MESSAGES).filter((m) => m.character_id !== id));
    return true;
  },
};

export const Message = {
  async filter(query = {}, sort) {
    let items = readAll(KEY_MESSAGES);
    if (query.character_id) {
      items = items.filter((m) => m.character_id === query.character_id);
    }
    if (sort === "created_date") {
      items = [...items].sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
    }
    return items;
  },
  async create(data) {
    const items = readAll(KEY_MESSAGES);
    const item = { id: genId(), created_date: new Date().toISOString(), ...data };
    items.push(item);
    writeAll(KEY_MESSAGES, items);
    return item;
  },
};
