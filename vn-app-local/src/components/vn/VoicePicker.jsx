import React from "react";

export const VOICES = [
  { id: "river", label: "River", desc: "Calma e neutra" },
  { id: "honey", label: "Honey", desc: "Quente e suave" },
  { id: "sunny", label: "Sunny", desc: "Alegre e animada" },
  { id: "storm", label: "Storm", desc: "Séria e imponente" },
  { id: "spark", label: "Spark", desc: "Energética e rápida" },
];

export default function VoicePicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {VOICES.map((v) => (
        <button
          key={v.id}
          type="button"
          onClick={() => onChange(v.id)}
          className={`rounded-2xl px-4 py-3 text-left transition ring-1 ${
            value === v.id
              ? "bg-white text-slate-900 ring-white"
              : "bg-white/5 text-white/80 ring-white/10 hover:bg-white/10"
          }`}
        >
          <span className="block text-sm font-medium">{v.label}</span>
          <span className={`text-[11px] ${value === v.id ? "text-slate-500" : "text-white/40"}`}>{v.desc}</span>
        </button>
      ))}
    </div>
  );
}
