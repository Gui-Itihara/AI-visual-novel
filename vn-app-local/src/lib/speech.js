// Voz via servidor local (voice-server/server.py), que usa o edge-tts.
// Além de tocar o áudio, mede volume/timbre em tempo real (Web Audio) para
// o avatar animado mexer a boca em sincronia (getVoiceMetrics).

const VOICE_URL = import.meta.env.VITE_VOICE_URL || "http://localhost:5055";

let currentAudio = null;
let currentUrl = null;
let currentSource = null;

let audioCtx = null;
let analyser = null;
let timeData = null;
let freqData = null;

export function isSpeechSupported() {
  return typeof Audio !== "undefined";
}

function ensureAnalyser() {
  if (audioCtx) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  audioCtx = new Ctx();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.3;
  analyser.connect(audioCtx.destination);
  timeData = new Uint8Array(analyser.fftSize);
  freqData = new Uint8Array(analyser.frequencyBinCount);
  return true;
}

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (currentSource) {
    try { currentSource.disconnect(); } catch { /* já desconectado */ }
    currentSource = null;
  }
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

/**
 * Métricas do áudio que está tocando agora.
 * level: 0..1 (quão alto) — controla a abertura da boca.
 * bright: 0..1 (0 = grave/vogais fechadas "o,u"; 1 = agudo/abertas "e,i").
 */
export function getVoiceMetrics() {
  if (!analyser || !currentAudio || currentAudio.paused) return { level: 0, bright: 0.5 };

  analyser.getByteTimeDomainData(timeData);
  let sum = 0;
  for (let i = 0; i < timeData.length; i++) {
    const v = (timeData[i] - 128) / 128;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / timeData.length);
  const level = Math.min(1, Math.max(0, (rms - 0.015) / 0.17)) ** 0.7;

  analyser.getByteFrequencyData(freqData);
  const hz = audioCtx.sampleRate / analyser.fftSize;
  const avg = (from, to) => {
    const a = Math.floor(from / hz);
    const b = Math.min(freqData.length - 1, Math.ceil(to / hz));
    let s = 0;
    for (let i = a; i <= b; i++) s += freqData[i];
    return s / Math.max(1, b - a + 1);
  };
  const lo = avg(200, 1000);
  const hi = avg(1500, 4000);
  const bright = lo + hi > 1 ? hi / (lo + hi) : 0.5;

  return { level, bright };
}

/**
 * @param {string} text
 * @param {{ voice?: string, onStart?: () => void, onEnd?: () => void }} options
 */
export async function speak(text, { voice = "river", onStart, onEnd } = {}) {
  if (!text || !isSpeechSupported()) {
    onEnd?.();
    return;
  }

  stopSpeaking();

  try {
    const res = await fetch(`${VOICE_URL}/speak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice }),
    });
    if (!res.ok) throw new Error(`Servidor de voz respondeu ${res.status}`);

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    currentUrl = url;

    // Liga o áudio ao analisador. Se falhar, o som toca normalmente — só
    // o avatar fica sem sincronia de boca.
    try {
      if (ensureAnalyser()) {
        currentSource = audioCtx.createMediaElementSource(audio);
        currentSource.connect(analyser);
        await audioCtx.resume?.();
      }
    } catch (err) {
      console.warn("Análise de áudio indisponível:", err);
    }

    audio.onplay = () => onStart?.();
    const finish = () => {
      onEnd?.();
      if (currentUrl === url) stopSpeaking();
    };
    audio.onended = finish;
    audio.onerror = finish;
    await audio.play();
  } catch (err) {
    console.error(`Falha na voz (o voice-server está rodando em ${VOICE_URL}?):`, err);
    onEnd?.();
  }
}
