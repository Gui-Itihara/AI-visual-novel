import React, { useState } from "react";
import { BODY_REGIONS, CONTROLS, FACE_REGIONS, PRESETS, REGIONS } from "@/lib/faceShape";

/** Edição por região. `values` é o rosto visível (base + formato) e `shape` a camada salva. */
export default function ShapeEditor({ body = false, values, shape, onControl, onShape }) {
  const regions = REGIONS.filter(([id]) => BODY_REGIONS.has(id) === body);
  const [selected, setSelected] = useState(regions[0][0]);
  const region = regions.some(([id]) => id === selected) ? selected : regions[0][0];
  if (!values) return <p className="text-xs text-white/45">Carregando as feições deste personagem…</p>;

  const entry = shape?.regions?.[region];
  const select = "w-full rounded-xl border border-white/10 bg-[#181722] px-3 py-2 text-sm text-white";
  const presetOptions = Object.entries(PRESETS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>);
  return <div className="space-y-4">
    {!body && <label className="block text-sm text-white/75"><span className="mb-2 block">Formato base do rosto inteiro</span>
      <select aria-label="Formato base do rosto inteiro" className={select} value="" onChange={(e) => onShape("all", e.target.value === "none" ? "" : e.target.value)}>
        <option value="" disabled>Escolher…</option><option value="none">Rosto original do personagem</option>{presetOptions}
      </select></label>}
    <div className="flex flex-wrap gap-1">{regions.map(([id, label]) => <button key={id} type="button" aria-pressed={region === id} onClick={() => setSelected(id)} className={`rounded-full px-3 py-1.5 text-xs ${region === id ? "bg-fuchsia-200 text-slate-950" : "bg-white/10 text-white/70"}`}>{label}</button>)}</div>
    {!body && FACE_REGIONS.some(([id]) => id === region) && <div className="space-y-2 rounded-xl border border-white/10 p-3">
      <select aria-label="Formato desta região" className={select} value={entry?.preset || ""} onChange={(e) => onShape(region, e.target.value, entry?.amount || 1)}>
        <option value="">Sem formato base nesta região</option>{presetOptions}
      </select>
      {entry && <label className="block text-xs text-white/55">Intensidade {Math.round(entry.amount * 100)}%
        <input aria-label="Intensidade do formato" type="range" min="0.05" max="1" step="0.05" value={entry.amount} onChange={(e) => onShape(region, entry.preset, Number(e.target.value))} className="w-full accent-fuchsia-300" /></label>}
    </div>}
    {CONTROLS.filter((c) => c.region === region).map((c) => <label key={c.id} className="block text-sm text-white/75">
      <span className="mb-2 flex justify-between"><span>{c.label}</span><span className="text-white/40">{Math.round((values[c.id] || 0) * 100)}%</span></span>
      <input aria-label={c.label} type="range" min={c.min} max={c.max} step="0.05" value={values[c.id] || 0} onChange={(e) => onControl(c.id, e.target.value)} className="w-full accent-fuchsia-300" />
    </label>)}
  </div>;
}
