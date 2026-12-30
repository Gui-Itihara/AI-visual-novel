import React, { Suspense, lazy, useEffect, useState } from "react";
import DigitalHumanAvatar from "@/components/vn/DigitalHumanAvatar";
import { isValidFace } from "@/lib/faceRig";
import { detectFace } from "@/lib/digitalHuman/faceDetector";
import { loadRig, rigFromLandmarks, rigFromManual, saveRig, withPreferences } from "@/lib/digitalHuman/calibration";

const Human3DAvatar = lazy(() => import("@/components/vn/Human3DAvatar"));

class RenderGuard extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Calibração: salva > MediaPipe > 4 pontos do editor > nenhuma (retrato clássico). */
function useCalibration(characterId, src, face) {
  const [result, setResult] = useState({ src: null, rig: null, note: "" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!src) return undefined;
    let alive = true;
    const cached = attempt === 0 ? loadRig(characterId, src) : null;
    if (cached && !cached.rejected) { setResult({ src, rig: cached, note: "" }); return undefined; }
    setResult({ src, rig: null, note: "Calibrando o rosto…" });
    (async () => {
      let rig = null;
      let reason = "Rosto não reconhecido (use uma imagem de frente).";
      // Retrato já recusado: não roda o detector de novo a cada abertura.
      if (!cached?.rejected) try {
        const found = await detectFace(src);
        rig = rigFromLandmarks(found.landmarks, found.blendshapes, found.width, found.height);
        if (!rig) saveRig(characterId, src, null);
      } catch (error) {
        reason = error.message;
        console.warn("Calibração facial:", error);
      }
      if (rig) saveRig(characterId, src, rig);
      else if (isValidFace(face)) {
        const image = new Image();
        image.src = src;
        await image.decode().catch(() => {});
        rig = rigFromManual(face, image.naturalWidth || 1, image.naturalHeight || 1);
      }
      if (alive) setResult({ src, rig, note: rig?.source === "mediapipe" ? "" : `${reason} ${rig ? "Reações ativas com os pontos do editor." : "Reações faciais desativadas."}` });
    })();
    return () => { alive = false; };
  }, [characterId, src, face, attempt]);
  const current = result.src === src ? result : { rig: null, note: "" };
  return { ...current, recalibrate: () => setAttempt((n) => n + 1) };
}

export default function DigitalHumanPortrait({ characterId, src, face, name, director, talkMode, modelUrl, fallback }) {
  const [failed, setFailed] = useState({});
  const { rig, note, recalibrate } = useCalibration(characterId, modelUrl && !failed[modelUrl] ? null : src, face);
  const fail = (key) => setFailed((all) => ({ ...all, [key]: true }));

  let avatar = null;
  if (modelUrl && !failed[modelUrl]) {
    avatar = <Suspense fallback={null}><Human3DAvatar url={modelUrl} director={director} talkMode={talkMode} label={name} onUnsupported={() => fail(modelUrl)} /></Suspense>;
  } else if (rig && !failed[src]) {
    avatar = <DigitalHumanAvatar src={src} rig={withPreferences(rig, face)} director={director} talkMode={talkMode} label={name} onUnsupported={() => fail(src)} />;
  }
  return (
    <>
      {avatar
        ? <RenderGuard key={modelUrl || src} fallback={fallback}><div className="pointer-events-none absolute inset-0 select-none">{avatar}</div></RenderGuard>
        : fallback}
      {src && !modelUrl && (
        // o "!" impede a regra do palco de esticar este aviso
        <div className="absolute !top-auto !bottom-1 right-3 z-20 !h-auto max-w-[45%] text-right text-[11px] text-white/55">
          {note && <p role="status">{note}</p>}
          {avatar && <p data-testid="face-status">Reações faciais ativas{rig?.source === "mediapipe" ? " (MediaPipe)" : ""}</p>}
          <button type="button" onClick={recalibrate} className="underline hover:text-white">Recalibrar rosto</button>
        </div>
      )}
    </>
  );
}
