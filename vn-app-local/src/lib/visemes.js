// Sincronia labial: transforma o TEXTO falado (português) + o tempo de cada
// palavra (vem do edge-tts) em uma linha do tempo de formas da boca.
//
// Por que isso é melhor que seguir só o volume do áudio: o volume sozinho
// faz a boca "bater palmas" (abre e fecha a cada sílaba, sempre igual). Aqui
// cada som tem a sua forma — "a" abre bem, "i/e" espalha os lábios, "o/u"
// arredondam, "m/b/p" FECHAM os lábios, "f/v" ficam entre os dentes — e
// isso é o que o olho reconhece como fala natural.

// open: abertura da boca (0..1) · wid: -1 arredondada (o/u) … +1 espalhada (i/e)
export const SHAPES = {
  sil: { open: 0.0, wid: 0.0 },
  A: { open: 0.78, wid: 0.05 },
  E: { open: 0.46, wid: 0.6 },
  I: { open: 0.2, wid: 0.9 },
  O: { open: 0.48, wid: -0.6 },
  U: { open: 0.18, wid: -0.95 },
  M: { open: 0.0, wid: -0.15 }, // m, b, p: lábios fechados
  F: { open: 0.08, wid: 0.3 }, // f, v
  S: { open: 0.1, wid: 0.55 }, // s, z, ç
  T: { open: 0.2, wid: 0.15 }, // t, d, n, l, r, k, g...
  CH: { open: 0.14, wid: -0.4 }, // ch, j, x
};

const isVowelChar = (c) => "aáàâãeéêiíoóôõuúü".includes(c);

/** Quebra uma palavra em unidades de som: [{ shape, weight, scale }]. */
export function wordToUnits(word) {
  const w = word.toLowerCase().replace(/[^a-záàâãéêíóôõúüç]/g, "");
  const units = [];
  const push = (shape, weight, scale = 1) => units.push({ shape, weight, scale });

  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const n = w[i + 1] || "";
    const prev = w[i - 1] || "";

    // dígrafos
    if (c === "c" && n === "h") { push("CH", 0.6); i++; continue; }
    if (c === "l" && n === "h") { push("I", 0.5, 0.7); i++; continue; }
    if (c === "n" && n === "h") { push("I", 0.5, 0.6); i++; continue; }
    if ((c === "r" && n === "r") || (c === "s" && n === "s")) { push(c === "s" ? "S" : "T", 0.55); i++; continue; }
    if ((c === "q" || c === "g") && n === "u" && "eéêiíè".includes(w[i + 2] || "")) { push("T", 0.4); i++; continue; } // o "u" é mudo

    switch (c) {
      case "a": case "á": case "à": case "â": push("A", 1); break;
      case "ã": push("A", 1, 0.8); break;
      case "e": case "é": case "ê": push("E", 1, c === "ê" ? 0.85 : 1); break;
      case "i": case "í": push("I", 1); break;
      case "o": case "ó": case "ô": push("O", 1); break;
      case "õ": push("O", 1, 0.8); break;
      case "u": case "ú": case "ü": push("U", 1); break;
      case "b": case "p": push("M", 0.5); break;
      case "m":
      case "n":
        // m/n depois de vogal e antes de consoante/fim só nasalizam a vogal
        // ("bem", "tanto"): não fecham os lábios.
        if (isVowelChar(prev) && (!n || !isVowelChar(n))) {
          if (units.length) units[units.length - 1].weight += 0.3;
        } else push(c === "m" ? "M" : "T", 0.5);
        break;
      case "f": case "v": push("F", 0.5); break;
      case "s": case "z": case "ç": push("S", 0.45); break;
      case "c": push("eéêiíè".includes(n) ? "S" : "T", 0.45); break;
      case "g": push("eéêiíè".includes(n) ? "CH" : "T", 0.45); break;
      case "j": case "x": push("CH", 0.5); break;
      case "w": push("U", 0.6); break;
      case "y": push("I", 0.6); break;
      case "h": break; // mudo
      default: push("T", 0.45); // t d l r k q ...
    }
  }
  return units;
}

/**
 * @param {{t:number, d:number, w:string}[]} words tempo (s) de início, duração e texto de cada palavra
 * @returns {{ keys: {t:number, open:number, wid:number}[], duration: number }}
 */
export function buildVisemeTimeline(words) {
  const keys = [];
  const sil = (t) => keys.push({ t, ...SHAPES.sil });
  if (!words.length) return { keys: [{ t: 0, ...SHAPES.sil }], duration: 0 };

  sil(0);
  let prevEnd = 0;
  words.forEach((word, idx) => {
    const start = word.t;
    const end = word.t + Math.max(0.05, word.d);
    // pausa longa entre palavras: lábios fecham; pausa curta: só continua
    if (start - prevEnd > 0.14) {
      sil(prevEnd + 0.04);
      sil(Math.max(prevEnd + 0.05, start - 0.05));
    } else if (idx === 0) {
      sil(Math.max(0, start - 0.05));
    }

    const units = wordToUnits(word.w);
    const total = units.reduce((s, u) => s + u.weight, 0) || 1;
    let acc = 0;
    for (const u of units) {
      const shape = SHAPES[u.shape];
      const centre = start + ((acc + u.weight / 2) / total) * (end - start);
      keys.push({ t: centre, open: shape.open * u.scale, wid: shape.wid * u.scale });
      acc += u.weight;
    }
    prevEnd = end;
  });
  sil(prevEnd + 0.06);

  keys.sort((a, b) => a.t - b.t);
  return { keys, duration: prevEnd + 0.06 };
}

const smooth = (u) => u * u * (3 - 2 * u);

/** Forma da boca no instante t (segundos). */
export function sampleVisemes(timeline, t) {
  const k = timeline.keys;
  if (!k.length) return { open: 0, wid: 0 };
  if (t <= k[0].t) return { open: k[0].open, wid: k[0].wid };
  if (t >= k[k.length - 1].t) return { open: k[k.length - 1].open, wid: k[k.length - 1].wid };
  let lo = 0;
  let hi = k.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (k[mid].t <= t) lo = mid; else hi = mid;
  }
  const a = k[lo];
  const b = k[hi];
  const u = smooth((t - a.t) / Math.max(1e-4, b.t - a.t));
  return { open: a.open + (b.open - a.open) * u, wid: a.wid + (b.wid - a.wid) * u };
}

/** Tempo estimado por palavra quando não há áudio (voz desligada / prévia). */
export function estimateWords(text, charsPerSec = 14) {
  const words = [];
  let t = 0.1;
  for (const raw of (text || "").split(/\s+/).filter(Boolean)) {
    const d = Math.max(0.14, raw.replace(/[^\p{L}]/gu, "").length / charsPerSec + 0.04);
    words.push({ t, d, w: raw });
    t += d + 0.05 + (/[,;:]$/.test(raw) ? 0.18 : /[.!?…]$/.test(raw) ? 0.4 : 0);
  }
  return words;
}
