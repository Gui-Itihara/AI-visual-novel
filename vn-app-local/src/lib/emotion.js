// Emoção da resposta do personagem: o modelo é instruído a começar com uma
// tag [emoção]; se não vier (modelos pequenos às vezes esquecem), cai num
// palpite por palavras-chave.

export const EMOTION_KEYS = ["neutro", "feliz", "triste", "bravo", "surpreso", "envergonhado"];

const ALIASES = {
  neutro: "neutro", calmo: "neutro", normal: "neutro", serio: "neutro",
  feliz: "feliz", alegre: "feliz", animado: "feliz", contente: "feliz", empolgado: "feliz", sorrindo: "feliz", divertido: "feliz",
  triste: "triste", chateado: "triste", melancolico: "triste", desanimado: "triste", magoado: "triste",
  bravo: "bravo", irritado: "bravo", raiva: "bravo", zangado: "bravo", furioso: "bravo", nervoso: "bravo",
  surpreso: "surpreso", surpresa: "surpreso", chocado: "surpreso", assustado: "surpreso", espantado: "surpreso",
  envergonhado: "envergonhado", timido: "envergonhado", constrangido: "envergonhado", corado: "envergonhado", vergonha: "envergonhado",
};

const strip = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function normalizeEmotion(word) {
  return ALIASES[strip(word || "")] || null;
}

/**
 * Separa a tag de emoção do texto, mesmo com a resposta chegando aos pedaços.
 * @returns {{ emotion: string|null, text: string, pending: boolean }}
 *   pending = true quando a tag ainda está chegando (não mostrar nada ainda).
 */
export function parseEmotionReply(raw) {
  const m = raw.match(/^\s*[\[(<*]\s*([A-Za-zÀ-ÿ]+)\s*[\])>*]\s*[:\-–]?\s*/);
  if (m) {
    const emotion = normalizeEmotion(m[1]);
    if (emotion) return { emotion, text: raw.slice(m[0].length), pending: false };
    return { emotion: null, text: raw.trimStart(), pending: false };
  }
  if (/^\s*[\[(<*][^\])>*]{0,20}$/.test(raw)) return { emotion: null, text: "", pending: true };
  return { emotion: null, text: raw.trimStart(), pending: false };
}

const RULES = [
  ["envergonhado", /(vergonha|corad|ruboriz|ai,? para|n[aã]o me olhe assim|bobo)/i],
  ["surpreso", /(\bnossa\b|\buau\b|o qu[eê]\?|s[eé]rio\?|\?!|n[aã]o acredito|que susto)/i],
  ["bravo", /(raiva|irrit|absurdo|como ousa|que saco|chega!|n[aã]o aceito)/i],
  ["triste", /(triste|saudade|sinto muito|infelizmente|chorar|desculp|sozinh)/i],
  ["feliz", /(haha|hehe|kkk|que bom|adorei|feliz|obrigad|maravilh|😊|😄)/i],
];

export function guessEmotion(text) {
  for (const [emotion, re] of RULES) if (re.test(text || "")) return emotion;
  return "neutro";
}
