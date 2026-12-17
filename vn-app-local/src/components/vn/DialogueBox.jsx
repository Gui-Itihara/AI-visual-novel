import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

export default function DialogueBox({ speaker, text, typing }) {
  const [shown, setShown] = useState(text || "");
  // Guarda quanto já foi "digitado" entre re-renders. Assim, quando o texto
  // cresce aos poucos (streaming do Ollama), a animação continua de onde
  // parou em vez de reiniciar do zero a cada pedaço novo.
  const shownRef = useRef(text || "");

  useEffect(() => {
    if (!text) {
      shownRef.current = "";
      setShown("");
      return;
    }
    // Só reinicia do zero se o texto novo não for uma continuação do atual
    // (ex: trocou de fala/personagem no meio).
    if (!text.startsWith(shownRef.current)) {
      shownRef.current = "";
    }
    const t = setInterval(() => {
      if (shownRef.current.length >= text.length) {
        clearInterval(t);
        return;
      }
      shownRef.current = text.slice(0, shownRef.current.length + 2);
      setShown(shownRef.current);
    }, 18);
    return () => clearInterval(t);
  }, [text]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl border border-white/15 bg-black/55 p-6 backdrop-blur-xl"
    >
      <p className="font-display text-sm uppercase tracking-[0.25em] text-white/50">{speaker}</p>
      <p className="mt-3 min-h-[3.5rem] text-lg leading-relaxed text-white">
        {typing ? <span className="text-white/40">…</span> : shown}
      </p>
    </motion.div>
  );
}
