// Voz via servidor local (voice-server/server.py), que usa o edge-tts.
// Além de tocar o áudio, mede volume/timbre em tempo real (Web Audio) para
// o avatar animado mexer a boca em sincronia (getVoiceMetrics).

import { buildVisemeTimeline, sampleVisemes } from "@/lib/visemes";

const VOICE_URL = import.meta.env.VITE_VOICE_URL || "http://localhost:5055";

// Os lábios se mexem um pouco ANTES do som sair; adiantar ~50 ms fica natural.
const LIP_LEAD = 0.05;

let currentAudio = null;
let currentUrl = null;
let currentSource = null;
let currentTimeline = null; // formas da boca por palavra (se o servidor mandou os tempos)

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
  currentTimeline = null;
}

/**
 * Métricas do áudio que está tocando agora.
 * level: 0..1 (quão alto) — intensidade da fala.
 * bright: 0..1 (0 = grave/vogais fechadas "o,u"; 1 = agudo/abertas "e,i").
 * viseme: {open, wid} da forma da boca naquele instante (vem do texto +
 *   tempo das palavras), ou null se o servidor não mandou os tempos.
 */
export function getVoiceMetrics() {
  if (!currentAudio || currentAudio.paused) return { level: 0, bright: 0.5, viseme: null };
  const viseme = currentTimeline ? sampleVisemes(currentTimeline, currentAudio.currentTime + LIP_LEAD) : null;
  if (!analyser) return { level: 0.7, bright: 0.5, viseme };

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

  return { level, bright, viseme };
}

const post = (path, body) =>
  fetch(`${VOICE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

async function fetchTalkingVideo(audioBlob) {
  const form = new FormData();
  form.append("audio", audioBlob, audioBlob.type === "audio/wav" ? "speech.wav" : "speech.mp3");
  const res = await fetch(`${VOICE_URL}/talking-video`, { method: "POST", body: form });
  if (!res.ok) {
    let message = `Servidor de vídeo respondeu ${res.status}`;
    try { message = (await res.json()).error || message; } catch { /* resposta sem JSON */ }
    throw new Error(message);
  }
  return res.blob();
}

/** Áudio + tempo das palavras. Servidor antigo (sem /speak-sync): só o áudio. */
async function fetchSpeech(text, voice) {
  try {
    const res = await post("/speak-sync", { text, voice });
    if (res.ok) {
      const json = await res.json();
      const bin = atob(json.audio);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { blob: new Blob([bytes], { type: json.mime_type || "audio/mpeg" }), words: json.words };
    }
  } catch (err) {
    console.warn("speak-sync indisponível, usando /speak:", err);
  }
  const res = await post("/speak", { text, voice });
  if (!res.ok) throw new Error(`Servidor de voz respondeu ${res.status}`);
  return { blob: await res.blob(), words: null };
}

/**
 * @param {string} text
 * @param {{ voice?: string, onStart?: () => void, onEnd?: () => void }} options
 */
export async function speak(text, {
  voice = "river", onStart, onEnd, videoAvatar = false,
  onVideo, onVideoRendering, onError,
} = {}) {
  if (!text || !isSpeechSupported()) {
    onEnd?.();
    return;
  }

  stopSpeaking();

  try {
    const { blob, words } = await fetchSpeech(text, voice);
    if (videoAvatar) {
      onVideoRendering?.(true);
      const video = await fetchTalkingVideo(blob);
      onVideoRendering?.(false);
      onVideo?.(video);
      return;
    }
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    currentUrl = url;
    currentTimeline = words?.length ? buildVisemeTimeline(words) : null;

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
    onVideoRendering?.(false);
    onError?.(err);
    console.error(`Falha na voz (o voice-server está rodando em ${VOICE_URL}?):`, err);
    onEnd?.();
  }
}
