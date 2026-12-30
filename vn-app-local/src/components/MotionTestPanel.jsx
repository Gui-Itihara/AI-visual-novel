import React from "react";

const CLIPS = [["idle", "Parado"], ["walk", "Andar"], ["run", "Correr"]];
const TOGGLES = [["helpers", "Ossos auxiliares"], ["terrain", "Degrau sob o pé esquerdo"], ["hand", "Mão direita alcança o alvo"]];

/** Controles de teste do rig no preview. Nada aqui é salvo no personagem. */
export default function MotionTestPanel({ value, onChange }) {
  return <details className="absolute right-4 top-20 w-52 rounded-xl border border-white/10 bg-black/55 text-xs text-white/80 backdrop-blur">
    <summary className="cursor-pointer px-3 py-2">Testar movimento</summary>
    <div className="space-y-3 px-3 pb-3">
      <div className="flex gap-1">{CLIPS.map(([id, label]) => <button key={id} type="button" aria-pressed={value.clip === id} onClick={() => onChange({ ...value, clip: id })} className={`flex-1 rounded-lg py-1.5 ${value.clip === id ? "bg-fuchsia-200 text-slate-950" : "bg-white/10"}`}>{label}</button>)}</div>
      {TOGGLES.map(([id, label]) => <label key={id} className="flex items-center gap-2"><input type="checkbox" checked={value[id]} onChange={(e) => onChange({ ...value, [id]: e.target.checked })} className="accent-fuchsia-300" />{label}</label>)}
    </div>
  </details>;
}
