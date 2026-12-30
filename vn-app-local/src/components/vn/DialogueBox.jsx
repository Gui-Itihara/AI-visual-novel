import React, { useEffect, useRef, useState } from "react";

// Caixa única com a última fala do personagem. Rola por dentro quando a fala é
// longa, para nunca avançar sobre o rosto.
export default function DialogueBox({ speaker, text, typing }) {
  const [shown, setShown] = useState(text || "");
  // Guarda quanto já foi "digitado" entre re-renders. Assim, quando o texto
  // cresce aos poucos (streaming do Ollama), a animação continua de onde
  // parou em vez de reiniciar do zero a cada pedaço novo.
  const shownRef = useRef(text || "");
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!text) {
      shownRef.current = "";
      setShown("");
      return;
    }
    if (!text.startsWith(shownRef.current)) shownRef.current = "";
    const t = setInterval(() => {
      if (shownRef.current.length >= text.length) {
        clearInterval(t);
        return;
      }
      shownRef.current = text.slice(0, shownRef.current.length + 4);
      setShown(shownRef.current);
    }, 40); // menos re-renderizações por segundo enquanto o modelo gera
    return () => clearInterval(t);
  }, [text]);

  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = shown.length < (text || "").length ? box.scrollHeight : box.scrollTop;
  }, [shown, text]);

  return (
    <div data-testid="dialogue" aria-live="polite" className="rounded-2xl border border-white/15 bg-black/65 px-5 py-3 backdrop-blur-xl">
      <p className="text-sm font-semibold text-violet-200">{speaker}</p>
      <div ref={scrollRef} className="mt-1 max-h-[18dvh] min-h-[1.75rem] overflow-y-auto whitespace-pre-wrap text-base leading-relaxed text-white sm:text-lg">
        {typing ? <span className="text-white/45">…</span> : shown}
      </div>
    </div>
  );
}
