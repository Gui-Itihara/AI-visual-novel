// Substitui base44.entities.* usando localStorage.
// Mesma "forma" de API (list/get/create/update/delete/filter) usada nas
// páginas originais, então Home/Editor/Novel quase não mudam de lógica.

const KEY_CHARACTERS = "vn_local_characters";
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
}

function genId() {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

export const Character = {
  async list(sort) {
    let items = readAll(KEY_CHARACTERS);
    if (sort === "-created_date") {
      items = [...items].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
    }
    return items;
  },
  async get(id) {
    const item = readAll(KEY_CHARACTERS).find((c) => c.id === id);
    if (!item) throw new Error("Personagem não encontrado");
    return item;
  },
  async create(data) {
    const items = readAll(KEY_CHARACTERS);
    const item = { id: genId(), created_date: new Date().toISOString(), ...data };
    items.push(item);
    writeAll(KEY_CHARACTERS, items);
    return item;
  },
  async update(id, data) {
    const items = readAll(KEY_CHARACTERS);
    const idx = items.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Personagem não encontrado");
    items[idx] = { ...items[idx], ...data };
    writeAll(KEY_CHARACTERS, items);
    return items[idx];
  },
  async delete(id) {
    writeAll(KEY_CHARACTERS, readAll(KEY_CHARACTERS).filter((c) => c.id !== id));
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
