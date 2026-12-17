// Substitui base44.integrations.Core.UploadFile: guarda a imagem como data
// URL (base64) no localStorage junto com o personagem.
export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo"));
    reader.readAsDataURL(file);
  });
}

/**
 * Redimensiona a imagem (lado maior = maxSide) e recodifica em WebP (mantém
 * transparência). Evita estourar o limite (~5 MB) do localStorage com fotos
 * grandes. Como as marcações do rosto são normalizadas (0..1), redimensionar
 * não desalinha nada.
 */
export async function resizeImageFile(file, maxSide = 1024) {
  const src = await fileToDataUrl(file);
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Não consegui abrir essa imagem"));
    i.src = src;
  });
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(img, 0, 0, w, h);
  const webp = canvas.toDataURL("image/webp", 0.92);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
}
