import React, { useState } from "react";
import { Image } from "@/components/ui/image";
import { Eraser, Loader2, Undo2, Upload } from "lucide-react";
import { resizeImageFile } from "@/lib/fileToDataUrl";
import { removeBackground } from "@/lib/bgRemoval";
import FaceCalibrator from "@/components/vn/FaceCalibrator";

// Envia a imagem do personagem e marca olhos/boca para animá-lo.
// `face` guarda as 4 marcações (normalizadas 0..1) — veja FaceCalibrator.
export default function AvatarGenerator({ value, face, onChange, onFaceChange }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  // Imagem antes do recorte, para poder desfazer (só enquanto o editor está aberto).
  const [originalUrl, setOriginalUrl] = useState(null);

  const cutout = async () => {
    setError("");
    setRemoving(true);
    try {
      const url = await removeBackground(value);
      setOriginalUrl((prev) => prev || value);
      // keepFace: o recorte mantém as proporções, então as marcações continuam valendo.
      onChange({ url, prompt: "recorte", keepFace: true });
    } catch (err) {
      setError(err.message || "Falha ao remover o fundo");
    } finally {
      setRemoving(false);
    }
  };

  const restore = () => {
    onChange({ url: originalUrl, prompt: "original", keepFace: true });
    setOriginalUrl(null);
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setLoading(true);
    try {
      const url = await resizeImageFile(file, 1024);
      setOriginalUrl(null);
      onChange({ url, prompt: file.name });
    } catch (err) {
      setError(err.message || "Falha ao carregar a imagem");
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="relative h-44 w-36 shrink-0 overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10">
          {value ? (
            <Image src={value} alt="Rosto" fittingType="fill" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-white/30">sem rosto</div>
          )}
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
            </div>
          )}
        </div>
        <div className="flex-1 space-y-3">
          <p className="text-xs text-white/40">
            Escolha uma imagem do seu computador. Depois marque os olhos e a boca para o personagem ganhar vida.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-white/5 px-4 py-2 text-sm text-white/70 ring-1 ring-white/10 hover:bg-white/10">
            <Upload className="h-4 w-4" /> Enviar imagem
            <input type="file" accept="image/*" onChange={upload} className="hidden" />
          </label>
          {value && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={cutout}
                disabled={removing}
                className="inline-flex items-center gap-2 rounded-md bg-white/5 px-4 py-2 text-sm text-white/70 ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-50"
              >
                {removing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eraser className="h-4 w-4" />}
                {removing ? "Removendo fundo…" : "Remover fundo"}
              </button>
              {originalUrl && !removing && (
                <button
                  type="button"
                  onClick={restore}
                  className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm text-white/50 hover:text-white"
                >
                  <Undo2 className="h-4 w-4" /> Restaurar original
                </button>
              )}
            </div>
          )}
          {removing && (
            <p className="text-xs text-white/40">Na primeira vez o modelo (~180 MB) é baixado, então demora mais.</p>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}
        </div>
      </div>

      {value && <FaceCalibrator src={value} face={face} onChange={onFaceChange} />}
    </div>
  );
}
