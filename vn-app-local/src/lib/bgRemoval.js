// Recorte do fundo via servidor local (voice-server, endpoint /remove-bg).
import { resizeImageFile } from "@/lib/fileToDataUrl";

const VOICE_URL = import.meta.env.VITE_VOICE_URL || "http://localhost:5055";

/** Recebe uma data URL e devolve outra, com o fundo transparente (WebP). */
export async function removeBackground(dataUrl) {
  let res;
  try {
    res = await fetch(`${VOICE_URL}/remove-bg`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl }),
    });
  } catch {
    throw new Error(`Não consegui falar com o servidor local em ${VOICE_URL}. O voice-server está rodando?`);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `O servidor respondeu ${res.status}`);
  }
  // Recodifica em WebP (menor) mantendo a transparência e as proporções.
  return resizeImageFile(await res.blob(), 1024);
}
