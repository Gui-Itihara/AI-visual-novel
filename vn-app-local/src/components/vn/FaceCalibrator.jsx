import React, { useEffect, useRef, useState } from "react";
import LiveAvatar from "@/components/vn/LiveAvatar";
import { DEFAULT_FACE, EMOTION_LABELS } from "@/lib/faceRig";

const HANDLES = [
  { key: "eyeL", label: "Olho esq.", color: "#60a5fa" },
  { key: "eyeR", label: "Olho dir.", color: "#34d399" },
  { key: "mouthL", label: "Boca esq.", color: "#f472b6" },
  { key: "mouthR", label: "Boca dir.", color: "#fbbf24" },
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));

function Slider({ label, hint, value, min, max, step, onChange }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-xs text-white/60">
        {label}
        <span className="text-white/30">{value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-1 w-full accent-white"
      />
      <span className="text-[10px] text-white/30">{hint}</span>
    </label>
  );
}

export default function FaceCalibrator({ src, face, onChange }) {
  const boxRef = useRef(null);
  const [emotion, setEmotion] = useState("neutro");
  const [talking, setTalking] = useState(false);
  const [yawTest, setYawTest] = useState(null); // null = movimento automático
  const [unsupported, setUnsupported] = useState(false);
  const current = face || DEFAULT_FACE;

  // Persiste o chute inicial para o personagem já nascer com animação.
  useEffect(() => {
    if (!face) onChange(DEFAULT_FACE);
  }, [face, onChange]);

  const move = (key) => (e) => {
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
    const r = boxRef.current.getBoundingClientRect();
    onChange({
      ...current,
      [key]: { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height) },
    });
  };

  return (
    <div className="space-y-4 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
      <p className="text-xs leading-relaxed text-white/50">
        Arraste os 4 pontos: o <b>centro de cada olho</b> e <b>cada canto da boca</b>. Funciona com foto ou desenho.
        Use uma imagem de frente, de preferência com a boca fechada.
      </p>

      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="w-full max-w-[300px] shrink-0">
          <div ref={boxRef} className="relative select-none overflow-hidden rounded-xl ring-1 ring-white/10">
            <img src={src} alt="Marcar rosto" draggable={false} className="block w-full" />
            {HANDLES.map((h) => (
              <div
                key={h.key}
                title={h.label}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={move(h.key)}
                className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white shadow-lg active:cursor-grabbing"
                style={{
                  left: `${current[h.key].x * 100}%`,
                  top: `${current[h.key].y * 100}%`,
                  background: h.color,
                  touchAction: "none",
                }}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {HANDLES.map((h) => (
              <span key={h.key} className="inline-flex items-center gap-1 text-[10px] text-white/40">
                <span className="h-2 w-2 rounded-full" style={{ background: h.color }} /> {h.label}
              </span>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-3">
          <div className="h-64 w-full overflow-hidden rounded-xl bg-black/30 ring-1 ring-white/10">
            {unsupported ? (
              <p className="p-4 text-xs text-white/50">
                Seu navegador não conseguiu iniciar o WebGL, então o avatar animado não está disponível.
              </p>
            ) : (
              <LiveAvatar
                src={src}
                face={current}
                emotion={emotion}
                talkMode={talking ? "synthetic" : "off"}
                manualYaw={yawTest}
                onUnsupported={() => setUnsupported(true)}
              />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(EMOTION_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEmotion(key)}
                className={`rounded-full px-3 py-1 text-xs ring-1 transition ${
                  emotion === key
                    ? "bg-white text-slate-900 ring-white"
                    : "bg-white/5 text-white/70 ring-white/10 hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Slider
            label="Tamanho dos olhos"
            hint="foto ≈ 1 · desenho de olhos grandes: aumente"
            value={current.eyeScale ?? 1}
            min={0.5}
            max={2.5}
            step={0.05}
            onChange={(eyeScale) => onChange({ ...current, eyeScale })}
          />
          <Slider
            label="Intensidade das expressões"
            hint="se o rosto deformar demais, diminua"
            value={current.intensity ?? 0.8}
            min={0}
            max={1.5}
            step={0.05}
            onChange={(intensity) => onChange({ ...current, intensity })}
          />
          <Slider
            label="Movimento da cabeça"
            hint="giro, inclinação e olhares de lado · 0 deixa a cabeça parada"
            value={current.headMotion ?? 1}
            min={0}
            max={1.5}
            step={0.05}
            onChange={(headMotion) => onChange({ ...current, headMotion })}
          />
          <div>
            <Slider
              label="Testar giro da cabeça"
              hint={yawTest === null ? "automático — arraste para ver o limite do giro" : "manual"}
              value={yawTest ?? 0}
              min={-0.3}
              max={0.3}
              step={0.01}
              onChange={setYawTest}
            />
            {yawTest !== null && (
              <button type="button" onClick={() => setYawTest(null)} className="mt-1 text-[11px] text-white/50 underline">
                voltar ao automático
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTalking((v) => !v)}
            className={`rounded-full px-3 py-1 text-xs ring-1 transition ${
              talking ? "bg-white text-slate-900 ring-white" : "bg-white/5 text-white/70 ring-white/10 hover:bg-white/10"
            }`}
          >
            {talking ? "Parar de falar" : "Testar fala"}
          </button>
        </div>
      </div>
    </div>
  );
}
