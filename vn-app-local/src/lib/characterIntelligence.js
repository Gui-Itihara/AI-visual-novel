// Character Intelligence: texto em português → mudanças validadas na receita do Ara.
// Puro (sem rede): o Ollama é opcional e passa pelo mesmo filtro.
import { ARA3D_DEFAULTS } from "./avatarCustomization.js";

const L = (entries) => Object.fromEntries(entries.split(" "). map((e) => [e, e]));
export const ENUMS = {
  hair: Object.keys(L("none buzz short01 short02 short03 short04 mohawk cornrows afro01 toigo_blunt_bob toigo_blunt_bob_with_bangs toigo_curled_under_bob toigo_curled_under_bob_with_bangs toigo_inverted_bob toigo_inverted_bob_with_bangs bob01 bob02 braid01 elvs_double_mh_braid elvs_french_braid_variation elvs_reverse_french_braid_bun rehmanpolanski_hair_bun_brown box_braids ponytail01 culturalibre_hair_01 culturalibre_hair_02 culturalibre_hair_05 long01")),
  facialHair: "none stubble mustache mustache_stubble goatee short_beard full_beard long_beard".split(" "),
  eyes: "blue bluegreen brown darkbrown blackbrown brownlight deepblue green grey ice lightblue".split(" "),
  eyebrows: ["none", ...Array.from({ length: 12 }, (_, i) => `eyebrow${String(i + 1).padStart(3, "0")}`)],
  top: "none tank_top singlet fatigue_shirt uniform_shirt techwear_jacket tunic oversized_tee silk_blouse camp_shirt tropical_short_shirt scrub_top suit_shirt_tie".split(" "),
  jacket: "none racing_jacket biker_vest suit_jacket overcoat".split(" "),
  bottom: "none cargo_shorts resort_shorts fatigue_pants cargo_pants trousers baggy_jeans suit_trousers pencil_skirt_midi".split(" "),
  shoes: "none sandals combat_boots shoes01 shoes02 sneakers heels tall_boots loafers oxfords".split(" "),
  earrings: "none studs pearl_drops small_hoops big_hoops".split(" "),
};
const NUMBERS = { height: "Altura", muscle: "Musculatura", weight: "Peso", age: "Idade", proportions: "Proporções" };
const COLORS = { hairColor: "Cor do cabelo", beardColor: "Cor da barba", skinTint: "Tom de pele", "color:top": "Cor da parte de cima", "color:jacket": "Cor do casaco", "color:bottom": "Cor da parte de baixo" };
// Alguns controles têm um par para o outro lado do rosto.
const PAIRS = { "cheek/cheek-bones": "cheek/cheek-bones:decr|incr", "eyes/eye-scale": "eyes/eye-scale:decr|incr", "eyes/eye-trans": "eyes/eye-trans:in|out", "ears/ear-scale": "ears/ear-scale:decr|incr", "cheek/cheek-volume": "cheek/cheek-volume:decr|incr" };
const ONE_SIDED = ["head/head-oval", "head/head-round", "head/head-square"];
export const MODIFIERS = {
  "head/head-scale-horiz": "Largura do rosto", "head/head-oval": "Rosto oval", "head/head-round": "Rosto redondo", "head/head-square": "Rosto quadrado",
  "chin/chin-width": "Largura do queixo", "chin/chin-prominent": "Projeção do queixo", "cheek/cheek-bones": "Maçãs do rosto", "cheek/cheek-volume": "Bochechas",
  "nose/nose-scale-horiz": "Largura do nariz", "nose/nose-scale-vert": "Comprimento do nariz", "mouth/mouth-scale-horiz": "Largura da boca",
  "mouth/mouth-upperlip-volume": "Lábio superior", "mouth/mouth-lowerlip-volume": "Lábio inferior", "eyes/eye-scale": "Tamanho dos olhos",
  "forehead/forehead-scale-vert": "Altura da testa", "ears/ear-scale": "Tamanho das orelhas",
};
// Controles de tronco do Ara, conferidos na geometria gerada (mudam nos dois sentidos).
const BODY_MODIFIERS = {
  "torso/torso-scale-horiz": "Largura do tronco", "torso/torso-muscle-pectoral": "Volume do peitoral",
  "armslegs/upperarm-shoulder-muscle": "Volume dos ombros",
};
Object.assign(MODIFIERS, BODY_MODIFIERS);
const MIN_AGE = .34; // somente adultos

const norm = (t) => String(t || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const AREAS = {
  face: /\b(rosto|face|queixo|maxilar|bochecha|macas|nariz|boca|labios?|testa|orelhas?|feicoes|sobrancelhas?|idade|anos|jovem|velh\w+|idos\w+)\b/,
  eyes: /\b(olhos?)\b/, hair: /\b(cabelos?|penteado|franja|careca|raspad\w+|tranca\w*|coque|rabo de cavalo|moicano|black power)\b/,
  beard: /\b(barba|bigode|cavanhaque|barbead\w+)\b/, skin: /\b(pele|bronzead\w+)\b/,
  body: /\b(corpo|porte|altura|alt[oa]|baix[oa]|peso|magr\w+|gord\w+|muscul\w+|atletic\w+|fort\w+|esbelt\w+|robust\w+|proporcoes|ombros?|peitoral|tronco)\b/,
  clothes: /\b(roupas?|vestid\w+|camisa|camiseta|blusa|jaqueta|casaco|paleto|terno|calcas?|saia|shorts?|bermuda|sapatos?|botas?|tenis|sandalias?|saltos?|brincos?|social|casual|esportiv\w+)\b/,
};
const areaOf = (field) => field.startsWith("mod:") && field.slice(4) in BODY_MODIFIERS ? "body" : field.startsWith("mod:") || ["age", "eyebrows"].includes(field) ? "face" : ["height", "muscle", "weight", "proportions"].includes(field) ? "body"
  : ["hair", "hairColor"].includes(field) ? "hair" : ["facialHair", "beardColor"].includes(field) ? "beard" : field === "skinTint" ? "skin" : field === "eyes" ? "eyes" : "clothes";
const areasIn = (text) => Object.keys(AREAS).filter((a) => AREAS[a].test(text));

const HAIR_COLORS = [["castanhos? escuros?", "#2a1e16"], ["castanhos? claros?", "#7a5436"], ["castanh\\w+", "#4a2f1f"], ["pret\\w+", "#14100e"], ["loir\\w+|dourad\\w+", "#c9a35f"], ["ruiv\\w+", "#8a3b1c"], ["grisalh\\w+", "#8f8a86"], ["branc\\w+|platinad\\w+", "#e8e4de"], ["azu\\w+", "#2f4f8f"], ["ros\\w+", "#c25a86"], ["rox\\w+", "#5d3a78"], ["verde\\w*", "#3d6b45"], ["vermelh\\w+", "#8e1f22"]];
const EYE_COLORS = [["castanhos claros|mel", "brownlight"], ["castanhos escuros|escuros", "darkbrown"], ["castanhos", "brown"], ["pretos", "blackbrown"], ["azuis claros", "lightblue"], ["azuis escuros", "deepblue"], ["azuis", "blue"], ["verde azulados?", "bluegreen"], ["verdes", "green"], ["cinzas?|cinzentos", "grey"]];
const CLOTH_COLORS = [["pret\\w+", "#17171a"], ["branc\\w+", "#ececec"], ["cinza\\w*", "#6b6d72"], ["azul marinho|marinho", "#1f2c4d"], ["azu\\w+", "#3a5f9e"], ["vermelh\\w+", "#9a2a2e"], ["verde\\w*", "#3f6b4a"], ["rosa\\w*", "#c46a8e"], ["bege", "#c3ae8c"], ["marrom", "#6a4a32"]];
const colorIn = (table, v) => table.find(([re]) => new RegExp(`\\b(${re})\\b`).test(v))?.[1];
// Escala de cortes; penteados presos contam pelo comprimento, mas não são destino de um corte.
const lengthOf = (hair) => hair === "none" ? 0 : hair === "buzz" ? 1 : /^(short|mohawk|cornrows|afro)/.test(hair) ? 2 : /bob/.test(hair) ? 3 : 4;
const cut = (level, female) => ["none", "buzz", female ? "short04" : "short02", "bob02", "long01"][Math.min(4, Math.max(1, level))];
const UNSUPPORTED = [[/\boculos\b/, "óculos"], [/\b(chapeu|bone)\b/, "chapéu"], [/\btatuage\w+/, "tatuagem"], [/\bsardas\b/, "sardas"], [/\bcicatri\w+/, "cicatriz"], [/\bpiercing\b/, "piercing"], [/\bmaquiagem|batom\b/, "maquiagem"], [/\bondulad\w+/, "cabelo ondulado (o Ara não tem controle de ondulação)"], [/\b(asas|cauda|chifres)\b/, "partes não humanas"], [/\bvoz\b/, "voz"]];

function clauses(text) {
  const parts = [];
  for (const piece of norm(text).split(/[.;,:!?]+|\bmas\b|\be (?=(?:mude|modifique|altere|ajuste|troque|deixe|aumente|diminua|mantenha)\b)/)) {
    // " e " só separa quando começa outro assunto.
    for (const sub of piece.split(/\be (?=(?:\w+ )?(?:olhos|rosto|cabelos?|barba|pele|roupas?|corpo|ombros?|peitoral|tronco|nariz|boca|labios|queixo|orelhas|testa|musculatura|porte)\b)/)) if (sub.trim()) parts.push(sub.trim());
  }
  return parts;
}

export const isCreation = (text) => /^(por favor )?(crie|criar|gere|gerar|faca uma? (personagem|mulher|homem)|quero uma? (personagem|mulher|homem)|uma? (nov[oa] )?(personagem|mulher|homem))\b/.test(norm(text));

export function interpretDescription(text, { modelId = "ara3d-male", params = {}, create = isCreation(text) } = {}) {
  const changes = new Map(), unsupported = new Set(), uncovered = [], locked = new Set(), notes = [];
  let only = null, gender = null;
  const all = norm(text);
  if (create || /\b(transforme|mude) (em|para) (um |uma )?(homem|mulher)\b/.test(all)) {
    if (/\b(mulher|feminin\w+|garota|senhora|moca)\b/.test(all)) gender = "ara3d-female";
    else if (/\b(homem|masculin\w+|rapaz|senhor)\b/.test(all)) gender = "ara3d-male";
  }
  const female = (gender || modelId) === "ara3d-female";
  const base = create ? ARA3D_DEFAULTS[gender || modelId].params : params;
  const set = (field, value) => changes.set(field, { field, value });
  const list = [];
  for (const c of clauses(text)) {
    if (/\b(mantenha|mantendo|preserve|sem (mudar|alterar|mexer)|nao (mude|altere|mexa))\b/.test(c)) { areasIn(c).forEach((a) => locked.add(a)); continue; }
    const restrict = c.match(/\b(?:apenas|somente|so) (.*)/);
    if (restrict && /\b(mud|modifi|alter|ajust)/.test(c) && areasIn(restrict[1]).length) only = new Set(areasIn(restrict[1]));
    list.push(c);
  }
  if (locked.has("face")) ["eyes", "skin"].forEach((a) => locked.add(a));

  for (const c of list) {
    const before = changes.size + unsupported.size;
    const size = /\b(um pouco|levemente|ligeiramente|pouquinho)\b/.test(c) ? .5 : /\b(muito|bem|bastante)\b/.test(c) ? 1.7 : 1;
    const down = /\b(diminua|reduza|menos|menor|curt\w+|fin[oa]s?|estreit\w+)\b/.test(c);
    const relative = down || /\b(aumente|mais|maior|alongue|larg\w+)\b/.test(c);
    const number = (field, absolute, direction) => {
      if (!relative || create) return set(field, absolute);
      const current = base[field] ?? .5;
      set(field, Math.round(Math.min(1, Math.max(field === "age" ? MIN_AGE : 0, current + direction * .14 * size)) * 100) / 100);
    };
    for (const [re, label] of UNSUPPORTED) if (re.test(c)) unsupported.add(label);

    // Corpo e idade
    if (/\b(alt[oa]|alturas?)\b/.test(c) && !/\b(testa|rosto|salto|botas?)\b/.test(c)) number("height", size > 1 ? .9 : .75, down ? -1 : 1);
    else if (/\bbaix[oa]\b/.test(c)) number("height", .28, -1);
    if (/\b(muscul\w+|atletic\w+|fort[ea])\b/.test(c)) number("muscle", /muscul(os|ad)/.test(c) ? .85 : .68, down ? -1 : 1);
    if (/\b(magr[oa]\w*|esbelt\w+)\b/.test(c)) number("weight", .3, -1);
    else if (/\b(gord\w+|robust\w+|acima do peso|corpulent\w+)\b/.test(c)) number("weight", .76, 1);
    else if (/\bpeso\b/.test(c) && relative) number("weight", .5, down ? -1 : 1);
    const years = c.match(/\b(\d{2}) anos\b/);
    if (years) { const y = Math.max(18, Number(years[1])); if (Number(years[1]) < 18) notes.push("Só crio personagens adultos; usei 18 anos."); set("age", Math.round((y <= 25 ? .1875 + (y - 11) / 14 * .3125 : .5 + Math.min(65, y - 25) / 65 * .5) * 100) / 100); }
    else if (/\b(idos\w+|velh\w+)\b/.test(c)) number("age", .85, 1);
    else if (/\b(meia idade|madur\w+)\b/.test(c)) number("age", .66, 1);
    else if (/\b(jovem|nov[oa])\b/.test(c) && (/\bjovem\b/.test(c) || relative)) number("age", .42, -1);
    else if (/\badult[oa]\b/.test(c)) set("age", .52);

    // Cabelo
    const hairSubject = AREAS.hair.test(c);
    if (hairSubject) {
      const color = colorIn(HAIR_COLORS, c);
      if (color) set("hairColor", color);
      const style = /\b(careca|sem cabelo)\b/.test(c) ? "none" : /\braspad/.test(c) ? "buzz" : /\bmoicano\b/.test(c) ? "mohawk" : /\bbox braids\b/.test(c) ? "box_braids" : /\bcoque\b/.test(c) ? "rehmanpolanski_hair_bun_brown"
        : /\brabo de cavalo\b/.test(c) ? "ponytail01" : /\btranca/.test(c) ? "braid01" : /\b(cachead\w+|cresp\w+|black power)\b/.test(c) ? "afro01" : /\bchanel\b|\bbob\b/.test(c) ? "bob02"
        : /\bmais curt|\bencurt|\bcorte\b/.test(c) ? cut(lengthOf(base.hair) - 1, female) : /\bmais (long|compr)|\balongue/.test(c) ? cut(lengthOf(base.hair) + 1, female)
        : /\b(long\w+|comprid\w+)\b/.test(c) ? "long01" : /\bmedi[oa]\w*\b/.test(c) ? "bob01" : /\bcurt\w+/.test(c) ? (female ? "short04" : "short02") : null;
      if (style) set("hair", style);
    }
    // Olhos
    if (AREAS.eyes.test(c)) { const eye = colorIn(EYE_COLORS, c); if (eye) set("eyes", eye); }
    // Barba
    if (AREAS.beard.test(c)) {
      const beard = /\b(sem (barba|bigode)|barbead|tire|remova)\b/.test(c) ? "none" : /\bcavanhaque\b/.test(c) ? "goatee" : /\bpor fazer\b/.test(c) ? "stubble" : /\bbigode\b/.test(c) ? "mustache" : /\blonga\b/.test(c) ? "long_beard" : /\b(cheia|grande)\b/.test(c) ? "full_beard" : /\bbarba\b/.test(c) ? "short_beard" : null;
      const color = colorIn(HAIR_COLORS, c);
      if (beard && !female) set("facialHair", beard); else if (beard && beard !== "none") unsupported.add("barba no corpo feminino");
      if (color) set("beardColor", color);
    }
    // Pele
    if (AREAS.skin.test(c)) {
      const tint = /\bmais clar/.test(c) || /\bpele (muito )?(clara|branca|palida)\b/.test(c) ? "#ffffff" : /\b(negra|muito escura|retinta)\b/.test(c) ? "#8a5f48" : /\b(morena|bronzead|parda|mais escura)\b/.test(c) ? "#c99b7c" : /\bescura\b/.test(c) ? "#a9765a" : null;
      if (tint) set("skinTint", tint);
    }
    // Rosto
    const face = (id, value, direction = Math.sign(value)) => {
      if (relative && !create) set(`mod:${id}`, { delta: direction * .3 * size }); else set(`mod:${id}`, Math.max(-1, Math.min(1, value * size)));
    };
    const wide = /\b(larg\w+|mais chei\w+)\b/.test(c);
    if (/\brosto\b/.test(c)) {
      if (/\boval\b/.test(c)) face("head/head-oval", .6);
      if (/\bredondo\b/.test(c)) face("head/head-round", .6);
      if (/\bquadrado\b/.test(c)) face("head/head-square", .6);
      if (/\b(fino|estreito|afinado)\b|afine/.test(c)) face("head/head-scale-horiz", -.45);
      else if (wide) face("head/head-scale-horiz", .45);
    }
    const feature = (re, id, big, small) => { if (re.test(c)) { if (big.test(c)) face(id, .5); else if (small.test(c)) face(id, -.5); } };
    const BIG = /\b(grande|maior|larg\w+|grosso|carnud\w+|proeminent\w+|alt[oa]s?|marcad\w+|aumente)\b/, SMALL = /\b(pequen\w+|menor|fin[oa]s?|estreit\w+|delicad\w+|baix[oa]|diminua|reduza)\b/;
    feature(/\bqueixo\b/, "chin/chin-width", /\blargo\b/, /\bfino\b/);
    feature(/\bqueixo\b/, "chin/chin-prominent", /\b(proeminent\w+|marcad\w+|forte)\b/, /\b(recuad\w+|discreto)\b/);
    feature(/\b(macas do rosto)\b/, "cheek/cheek-bones", BIG, SMALL);
    feature(/\bnariz\b/, /\b(compr\w+|long\w+|curt\w+)\b/.test(c) ? "nose/nose-scale-vert" : "nose/nose-scale-horiz", /\b(grande|maior|larg\w+|compr\w+|long\w+)\b/, /\b(pequen\w+|menor|fino|curt\w+|delicad\w+)\b/);
    feature(/\bboca\b/, "mouth/mouth-scale-horiz", BIG, SMALL);
    feature(/\blabios\b/, "mouth/mouth-upperlip-volume", BIG, SMALL);
    feature(/\blabios\b/, "mouth/mouth-lowerlip-volume", BIG, SMALL);
    feature(/\bolhos\b/, "eyes/eye-scale", /\b(grandes?|maiores)\b/, /\b(pequenos|menores)\b/);
    feature(/\btesta\b/, "forehead/forehead-scale-vert", BIG, SMALL);
    feature(/\borelhas\b/, "ears/ear-scale", BIG, SMALL);

    // Tronco
    feature(/\bombros\b/, "armslegs/upperarm-shoulder-muscle", BIG, SMALL);
    feature(/\bpeitoral\b/, "torso/torso-muscle-pectoral", BIG, SMALL);
    feature(/\btronco\b/, "torso/torso-scale-horiz", BIG, SMALL);

    // Roupas
    const outfit = (top, jacket, bottom, shoes) => { set("top", top); set("jacket", jacket); set("bottom", bottom); set("shoes", shoes); };
    if (/\b(socia\w+|formal|formais|executiv\w+|terno)\b/.test(c)) female ? outfit("silk_blouse", "suit_jacket", /\bsaia\b/.test(c) ? "pencil_skirt_midi" : "suit_trousers", "loafers") : outfit("suit_shirt_tie", "suit_jacket", "suit_trousers", "oxfords");
    if (/\bdiscret\w+|\bsobri\w+/.test(c)) { set("color:top", "#e6e2da"); set("color:jacket", "#262b38"); set("color:bottom", "#262b38"); }
    else if (/\b(casua\w+|informal|informais)\b/.test(c)) outfit("oversized_tee", "none", "baggy_jeans", "sneakers");
    else if (/\b(esportiv\w+|academia|treino)\b/.test(c) && AREAS.clothes.test(c)) outfit("tank_top", "none", "cargo_shorts", "sneakers");
    const piece = [[/\b(camiseta)\b/, "top", "oversized_tee"], [/\bregata\b/, "top", "tank_top"], [/\bblusa\b/, "top", "silk_blouse"], [/\bcamisa\b/, "top", "camp_shirt"], [/\bsobretudo\b/, "jacket", "overcoat"], [/\bjaqueta\b/, "jacket", "racing_jacket"], [/\b(paleto|blazer)\b/, "jacket", "suit_jacket"], [/\bjeans\b/, "bottom", "baggy_jeans"], [/\bsaia\b/, "bottom", "pencil_skirt_midi"], [/\b(shorts?|bermuda)\b/, "bottom", "resort_shorts"], [/\bcalcas?\b/, "bottom", "trousers"], [/\btenis\b/, "shoes", "sneakers"], [/\bsaltos?\b/, "shoes", "heels"], [/\bbotas?\b/, "shoes", "tall_boots"], [/\bsandalias?\b/, "shoes", "sandals"], [/\bbrincos?\b/, "earrings", "studs"]];
    for (const [re, field, id] of piece) if (re.test(c)) {
      const removing = /\b(sem|tire|remova)\b/.test(c), color = colorIn(CLOTH_COLORS, c);
      if (removing) set(field, "none"); else if (!changes.has(field) && !(color && !create && base[field] !== "none")) set(field, id);
      if (color && ["top", "jacket", "bottom"].includes(field)) set(`color:${field}`, color);
    }
    if (changes.size + unsupported.size === before && !/^(por favor )?(crie|gere|quero|faca|deixe|mude|uma?)$/.test(c)) uncovered.push(c);
  }
  return { create, gender, changes: [...changes.values()].filter(({ field }) => !locked.has(areaOf(field)) && (!only || only.has(areaOf(field)))), unsupported: [...unsupported], uncovered, locked: [...locked], only: only && [...only], notes };
}

// ---- Ollama: só para o que as regras não cobriram ----
export const llmPrompt = (text) => `Você configura um personagem 3D. Converta o pedido em JSON usando SOMENTE os campos e valores abaixo. Não invente. Não altere o que não foi pedido.
Números de 0 a 1: height, muscle, weight, age.
Listas: ${Object.entries(ENUMS).map(([k, v]) => `${k}=[${v.join(",")}]`).join("; ")}.
Cores "#rrggbb": hairColor, beardColor, skinTint.
Rosto e tronco (de -1 a 1): ${Object.entries(MODIFIERS).map(([k, v]) => `"mod:${k}" (${v})`).join(", ")}.
Pedido: ${text}
Responda somente: {"campos": {...}, "nao_suportado": ["..."]}`;

// Aceita do modelo apenas campos válidos, citados no texto, livres e ainda não resolvidos.
export function acceptModelAnswer(answer, text, result) {
  let data = null;
  try { data = JSON.parse(String(answer).match(/\{[\s\S]*\}/)?.[0]); } catch { return result; }
  const mentioned = new Set(areasIn(norm(text)));
  const done = new Set(result.changes.map((c) => c.field));
  const changes = [...result.changes];
  for (const [field, value] of Object.entries(data?.campos || {})) {
    const area = areaOf(field);
    if (done.has(field) || !mentioned.has(area) || result.locked.includes(area) || (result.only && !result.only.includes(area))) continue;
    const id = field.slice(4);
    const ok = field in NUMBERS ? typeof value === "number" && value >= (field === "age" ? MIN_AGE : 0) && value <= 1
      : ENUMS[field] ? ENUMS[field].includes(value)
        : ["hairColor", "beardColor", "skinTint"].includes(field) ? /^#[0-9a-f]{6}$/i.test(value)
          : field.startsWith("mod:") && id in MODIFIERS && typeof value === "number" && Math.abs(value) <= 1;
    if (ok) changes.push({ field, value });
  }
  const unsupported = [...new Set([...result.unsupported, ...(Array.isArray(data?.nao_suportado) ? data.nao_suportado.filter((s) => typeof s === "string").slice(0, 5) : [])])];
  return { ...result, changes, unsupported };
}

export const describeChange = ({ field, value }) => {
  const name = NUMBERS[field] || COLORS[field] || (field.startsWith("mod:") ? MODIFIERS[field.slice(4)] : { hair: "Cabelo", facialHair: "Barba", eyes: "Olhos", eyebrows: "Sobrancelhas", top: "Parte de cima", jacket: "Casaco", bottom: "Parte de baixo", shoes: "Calçado", earrings: "Brincos" }[field]) || field;
  return `${name}: ${value?.delta !== undefined ? (value.delta > 0 ? "aumentar" : "diminuir") : value}`;
};

const faceEdits = (edits, current) => {
  const out = { ...current };
  for (const [id, value] of Object.entries(edits)) {
    const min = ONE_SIDED.includes(id) ? 0 : -1;
    for (const key of [id, PAIRS[id]].filter(Boolean)) out[key] = Math.round(Math.max(min, Math.min(1, value?.delta !== undefined ? (current[key] || 0) + value.delta : value)) * 100) / 100;
  }
  return out;
};

// O Ara substitui TODOS os modifiers do rosto quando recebe algum; por isso
// os ajustes são somados às feições geradas pela semente (baseModifiers).
export function mergeFace(ara, edits, baseModifiers) {
  const current = ara.params.modifiers || baseModifiers;
  if (!current) return { ...ara, pendingModifiers: { ...ara.pendingModifiers, ...edits } };
  return { ...ara, pendingModifiers: undefined, params: { ...ara.params, modifiers: faceEdits(edits, current) } };
}

export function applyChanges(draft, result, { prompt = "", baseModifiers = null, seed = () => 1 + Math.floor(Math.random() * 999999), now = Date.now() } = {}) {
  const modelId = result.gender || draft.modelId;
  const fresh = result.create || modelId !== draft.modelId;
  const defaults = ARA3D_DEFAULTS[modelId];
  let ara = fresh
    ? { faceSeed: seed(), preset: defaults.preset, params: { ...defaults.params, name: draft.ara?.params?.name || defaults.params.name, carry: "none", weapon: "none" }, colors: {} }
    : { ...draft.ara, params: { ...defaults.params, ...draft.ara?.params }, colors: { ...draft.ara?.colors } };
  const edits = {};
  for (const { field, value } of result.changes) {
    if (field.startsWith("mod:")) edits[field.slice(4)] = value;
    else if (field.startsWith("color:")) {
      const piece = ara.params[field.slice(6)];
      if (piece && piece !== "none") ara.params.garmentStyles = { ...ara.params.garmentStyles, [piece]: { ...ara.params.garmentStyles?.[piece], color: value } };
    } else {
      ara.params[field] = value;
      if (field === "hairColor") ara.params.hairTint = value;
    }
  }
  if (Object.keys(edits).length) ara = mergeFace(ara, edits, fresh ? null : baseModifiers);
  const history = [...(draft.history || []), { at: now, prompt, before: { modelId: draft.modelId, ara: draft.ara } }].slice(-10);
  return { ...draft, modelId, ara, history };
}

export function undoChange(draft) {
  const last = draft.history?.at(-1);
  return last ? { ...draft, ...last.before, history: draft.history.slice(0, -1) } : draft;
}
