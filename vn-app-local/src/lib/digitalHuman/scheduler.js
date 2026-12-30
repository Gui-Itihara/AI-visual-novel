// Decide se vale a pena redesenhar. Parado, o personagem quase não gasta CPU.
export function createFrameGate() {
  let lastDraw = -Infinity;
  let previous = null;
  return {
    /** Intervalo entre atualizações do controlador, em ms. */
    interval(frame) {
      if (!frame) return 33;
      if (frame.blinking) return 30;
      // Enquanto o modelo gera a resposta, sobra mais CPU para o Ollama.
      if (frame.state === "pensando") return 66;
      return frame.state === "repouso" || frame.state === "recebendo" ? 50 : 33;
    },
    shouldDraw(frame, now, size = "") {
      const values = [...Object.values(frame.channels), frame.blink, frame.head.yaw * 5, frame.head.pitch * 5, frame.head.roll * 5];
      const moved = !previous || previous.size !== size || values.some((v, i) => Math.abs(v - previous.values[i]) > .006);
      // Só a respiração: poucos quadros por segundo bastam.
      if (!moved && now - lastDraw < 160) return false;
      previous = { values, size };
      lastDraw = now;
      return true;
    },
  };
}

/** ?visual=pausado desenha um quadro e para (serve para comparar o Ollama). */
export const visualPaused = () => typeof location !== "undefined" && new URLSearchParams(location.search).get("visual") === "pausado";
