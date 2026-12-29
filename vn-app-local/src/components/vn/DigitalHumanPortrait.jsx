import React, { useState } from "react";
import DigitalHumanAvatar from "@/components/vn/DigitalHumanAvatar";

class RenderGuard extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Personagem digital quando há retrato calibrado; senão, o retrato atual. */
export default function DigitalHumanPortrait({ src, face, name, director, talkMode, enabled, fallback }) {
  // Guarda qual retrato falhou. Um efeito de "reset" no pai rodaria depois do
  // efeito do canvas e apagaria a falha já na montagem.
  const [failedSrc, setFailedSrc] = useState(null);
  if (!enabled || failedSrc === src) return fallback;
  return (
    <RenderGuard key={src} fallback={fallback}>
      <div className="pointer-events-none absolute inset-0 select-none">
        <DigitalHumanAvatar src={src} face={face} director={director} talkMode={talkMode} label={name} onUnsupported={() => setFailedSrc(src)} />
      </div>
    </RenderGuard>
  );
}
