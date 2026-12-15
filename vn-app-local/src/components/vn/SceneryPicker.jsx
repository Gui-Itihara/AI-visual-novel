import React, { useState } from "react";
import { Image } from "@/components/ui/image";
import { Loader2, Upload } from "lucide-react";
import { fileToDataUrl } from "@/lib/fileToDataUrl";

// Cenários prontos (imagens públicas do Unsplash — não dependem de nada
// pago). Sem geração por IA aqui: se quiser um cenário customizado, use o
// upload manual abaixo.
export const SCENES = [
  { name: "Sala de aula ao pôr do sol", url: "https://images.unsplash.com/photo-1580582932707-520aed937b7b?w=1600&q=80" },
  { name: "Rua de Tóquio à noite", url: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=1600&q=80" },
  { name: "Floresta enevoada", url: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=1600&q=80" },
  { name: "Café aconchegante", url: "https://images.unsplash.com/photo-1521017432531-fbd92d768814?w=1600&q=80" },
  { name: "Praia ao amanhecer", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&q=80" },
  { name: "Biblioteca antiga", url: "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=1600&q=80" },
];

export default function SceneryPicker({ value, onChange }) {
  const [loading, setLoading] = useState(false);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const url = await fileToDataUrl(file);
      onChange({ url, name: file.name });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SCENES.map((s) => (
          <button
            key={s.url}
            type="button"
            onClick={() => onChange({ url: s.url, name: s.name })}
            className={`overflow-hidden rounded-2xl ring-1 transition ${
              value?.url === s.url ? "ring-2 ring-white" : "ring-white/10 hover:ring-white/40"
            }`}
          >
            <img src={s.url} alt={s.name} className="h-20 w-full object-cover" />
            <span className="block px-2 py-2 text-[11px] text-white/60">{s.name}</span>
          </button>
        ))}
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-white/5 px-4 py-2 text-sm text-white/70 ring-1 ring-white/10 hover:bg-white/10">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        Enviar cenário próprio
        <input type="file" accept="image/*" onChange={upload} className="hidden" />
      </label>

      {value?.url && !SCENES.some((s) => s.url === value.url) && (
        <Image src={value.url} alt="Cenário" className="h-28 rounded-2xl" fittingType="fill" />
      )}
    </div>
  );
}
