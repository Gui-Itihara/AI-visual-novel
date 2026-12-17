import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import FaceMesh3D from "@/components/vn/FaceMesh3D";

function Control({ label, value, min, max, step = 0.01, onChange }) {
  return <label className="block text-xs text-white/60">
    <span className="flex justify-between">{label}<span>{Number(value).toFixed(2)}</span></span>
    <input className="mt-1 w-full accent-indigo-300" type="range" min={min} max={max} step={step} value={value}
      onChange={(e) => onChange(Number(e.target.value))} />
  </label>;
}

export default function Avatar3DTest() {
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [open, setOpen] = useState(0);
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    if (!talking) return;
    let raf = 0, lastUpdate = 0;
    const start = performance.now();
    const animate = (now) => {
      if (now - lastUpdate > 45) {
        const t = (now - start) / 1000;
        const syllable = Math.max(0, Math.sin(t * 5.2 + Math.sin(t * 1.3)));
        setOpen(0.08 + syllable * 0.62);
        lastUpdate = now;
      }
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [talking]);
  return <main className="min-h-screen bg-[#080711] px-6 py-10 text-white">
    <div className="mx-auto max-w-5xl">
      <Link to="/" className="text-sm text-white/50 hover:text-white">&larr; Inicio</Link>
      <h1 className="mt-5 text-3xl font-semibold">Teste 3D</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/50">
        Malha facial reconstruida com landmarks extraidos dos videos; o retrato fornece a textura.
        Use os controles para examinar o giro, a inclinacao e a articulacao da boca.
      </p>
      <div className="mt-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="h-[min(72vh,760px)] min-h-[440px] overflow-hidden rounded-3xl bg-[#171622] ring-1 ring-white/10">
          <FaceMesh3D src="/avatars/test-3d-cutout.png" yaw={yaw} pitch={pitch} mouth={open} />
        </div>
        <aside className="h-fit space-y-5 rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
          <Control label="Giro horizontal" value={yaw} min={-0.5} max={0.5} onChange={setYaw} />
          <Control label="Inclinacao" value={pitch} min={-0.35} max={0.35} onChange={setPitch} />
          <Control label="Abertura da boca" value={open} min={0} max={1} onChange={setOpen} />
          <button type="button" onClick={() => { setTalking((v) => !v); setOpen(0); }}
            className="w-full rounded-xl bg-white px-4 py-3 text-sm font-medium text-slate-900 hover:bg-white/85">
            {talking ? "Parar animacao de fala" : "Testar animacao de fala"}
          </button>
          <p className="text-[11px] leading-relaxed text-white/35">A malha facial usa 478 landmarks alinhados em 31 quadros neutros dos videos. A mandibula foi medida em mais 8 quadros com a boca aberta. O retrato fornece a textura; cranio, orelhas e torso ainda sao volumes estimados.</p>
        </aside>
      </div>
    </div>
  </main>;
}
