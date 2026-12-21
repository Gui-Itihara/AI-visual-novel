import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Character, Message } from "@/lib/localdb";
import { invokeLLMStream, warmUpModel } from "@/lib/ollama";
import { speak, stopSpeaking } from "@/lib/speech";
import { parseEmotionReply, guessEmotion } from "@/lib/emotion";
import { Image } from "@/components/ui/image";
import DialogueBox from "@/components/vn/DialogueBox";
import AnimatedCharacter from "@/components/vn/AnimatedCharacter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Pencil, Send, Loader2, History } from "lucide-react";

// Carregado só quando o personagem tem modelo 3D.
const VrmAvatar = lazy(() => import("@/components/vn/VrmAvatar"));
const Character3DAvatar = lazy(() => import("@/components/vn/Character3DAvatar"));
const MAP_SCENE_KEY="vn_map_scene_snapshot";

export default function Novel() {
  const routerLocation=useLocation();
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  const fromMap = params.get("from") === "mapa";
  const place = params.get("place") || "";
  const [character, setCharacter] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [emotion, setEmotion] = useState("neutro");
  const [error, setError] = useState("");
  const [talkingVideoUrl, setTalkingVideoUrl] = useState("");
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [videoNeedsClick, setVideoNeedsClick] = useState(false);
  const talkingVideoRef = useRef(null);
  const [vrmFailed, setVrmFailed] = useState(false);
  const [customAvatarFailed, setCustomAvatarFailed] = useState(false);
  const [savedMapScene]=useState(()=>{try{return sessionStorage.getItem(MAP_SCENE_KEY)||"";}catch{return "";}});

  // Carrega o modelo do Ollama já na abertura, para a 1ª resposta não esperar.
  useEffect(() => { warmUpModel(); }, []);

  useEffect(() => {
    if (!id) return;
    setCustomAvatarFailed(false);
    setVrmFailed(false);
    Character.get(id).then(setCharacter);
    Message.filter({ character_id: id }, "created_date").then((ms) => {
      setMessages(ms);
      const lastChar = [...ms].reverse().find((m) => m.role === "character");
      setEmotion(lastChar?.emotion || "neutro");
    });
  }, [id]);

  // Para a fala se sair da página no meio de uma resposta.
  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    if (!talkingVideoUrl) return undefined;
    const video = talkingVideoRef.current;
    if (!video) return undefined;
    video.play().catch(() => setVideoNeedsClick(true));
    return () => {
      video.pause();
      URL.revokeObjectURL(talkingVideoUrl);
    };
  }, [talkingVideoUrl]);

  const last = messages.filter((m) => m.role === "character").slice(-1)[0];
  const lastUser = messages.filter((m) => m.role === "user").slice(-1)[0];
  // Usa presença da mensagem (não "truthiness" do conteúdo) — durante o
  // streaming a última fala começa com content: "" e não deve cair de
  // volta pro greeting nesse instante.
  const line = last ? last.content : character?.greeting || "";
  const sceneImage = character && fromMap ? (routerLocation.state?.mapScene ?? savedMapScene) : character?.scene_url;

  // Enquanto o modelo ainda não mandou a primeira palavra, o personagem
  // fica em pose de "escutando/pensando".
  const waiting = thinking && !line;
  // Com voz: a boca segue o áudio. Sem voz: mexe a boca enquanto o texto chega.
  const talkMode = character?.voice_enabled ? (isTalking ? "audio" : "off") : thinking && line ? "synthetic" : "off";

  const speakLine = (text) => {
    if (!character?.voice_enabled) return;
    speak(text, {
      voice: character.voice || "river",
      lang: "pt-BR",
      videoAvatar: Boolean(character.talking_video_enabled),
      onStart: () => setIsTalking(true),
      onEnd: () => setIsTalking(false),
      onVideoRendering: setRenderingVideo,
      onVideo: (blob) => {
        setVideoNeedsClick(false);
        setTalkingVideoUrl(URL.createObjectURL(blob));
      },
      onError: (err) => setError(err.message || "Falha ao gerar o vídeo falante local."),
    });
  };

  const send = async () => {
    if (!input.trim() || thinking || renderingVideo) return;
    const text = input;
    setInput("");
    setThinking(true);
    setError("");
    setTalkingVideoUrl("");
    setRenderingVideo(false);
    const userMsg = await Message.create({ character_id: id, role: "user", content: text });
    setMessages((m) => [...m, userMsg]);

    const history = [...messages, userMsg]
      .slice(-12)
      .map((m) => `${m.role === "user" ? "Jogador" : character.name}: ${m.content}`)
      .join("\n");

    // Mensagem "provisória" que vai sendo preenchida conforme o Ollama
    // manda pedaços do texto — assim a tela mostra a resposta crescendo em
    // vez de ficar travada até o final inteiro estar pronto.
    const tempId = `streaming-${Date.now()}`;
    setMessages((m) => [...m, { id: tempId, role: "character", content: "" }]);

    try {
      const reply = await invokeLLMStream(
        `Você é ${character.name}, um personagem de visual novel. Personalidade: ${character.persona}
Cenário atual: ${fromMap && place ? place : character.scene_name || "indefinido"}.
Regras da resposta:
1. Comece SEMPRE com UMA tag de emoção entre colchetes, escolhendo exatamente uma destas: [neutro] [feliz] [triste] [bravo] [surpreso] [envergonhado]. A tag deve refletir a reação do personagem ao que o Jogador acabou de dizer.
2. Depois da tag, responda em português, em primeira pessoa, com 1 a 3 frases naturais e imersivas, mantendo sempre o personagem. Não use asteriscos nem descrições narrativas longas.
Exemplo: [envergonhado] Ah... você acha mesmo isso de mim?

Conversa até agora:
${history}

${character.name}:`,
        (_chunk, fullSoFar) => {
          const parsed = parseEmotionReply(fullSoFar);
          if (parsed.emotion) setEmotion(parsed.emotion);
          setMessages((m) => m.map((msg) => (msg.id === tempId ? { ...msg, content: parsed.text } : msg)));
        }
      );

      const parsed = parseEmotionReply(reply);
      const text = parsed.text.trim();
      if (!text) throw new Error("O modelo não devolveu nenhuma fala. Tente de novo.");
      const finalEmotion = parsed.emotion || guessEmotion(text);
      setEmotion(finalEmotion);

      const charMsg = await Message.create({ character_id: id, role: "character", content: text, emotion: finalEmotion });
      setMessages((m) => m.map((msg) => (msg.id === tempId ? charMsg : msg)));
      speakLine(text);
    } catch (err) {
      setError(err.message || "Falha ao falar com o modelo de IA local.");
      setMessages((m) => m.filter((msg) => msg.id !== tempId));
    } finally {
      setThinking(false);
    }
  };

  if (!character) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080711]">
        <Loader2 className="h-6 w-6 animate-spin text-white/40" />
      </div>
    );
  }

  // Preserve an existing character portrait in conversations after Ara customization.
  const portrait = (
    <AnimatedCharacter
      avatarUrl={character.avatar_url}
      name={character.name}
      isTalking={isTalking}
      face={character.avatar_face}
      emotion={emotion}
      talkMode={talkMode}
      thinking={waiting || renderingVideo}
      talkText={line}
    />
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#080711]">
      {/* Background scene */}
      {sceneImage && (
        <Image src={sceneImage} alt={fromMap && place ? place : character.scene_name} className="absolute inset-0 h-full w-full" fittingType="fill" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/30" />

      {/* Animated character — sits above the dialogue bar */}
      {talkingVideoUrl ? (
        <div className="absolute bottom-[18%] left-1/2 z-10 h-[min(72vh,560px)] w-[min(46vh,340px)] -translate-x-1/2 select-none">
          <video
            ref={talkingVideoRef}
            src={talkingVideoUrl}
            playsInline
            className="h-full w-full object-contain drop-shadow-2xl"
            onPlay={() => { setIsTalking(true); setVideoNeedsClick(false); }}
            onEnded={() => setIsTalking(false)}
            onError={() => setError("Não foi possível reproduzir o vídeo gerado.")}
          />
          {videoNeedsClick && (
            <button
              className="pointer-events-auto absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-sm text-white"
              onClick={() => talkingVideoRef.current?.play().catch(() => {})}
            >Reproduzir resposta</button>
          )}
        </div>
      ) : character.custom_character && character.avatar_url ? (
        portrait
      ) : character.custom_character && !customAvatarFailed ? (
        <Suspense fallback={null}><Character3DAvatar character={character} onError={(err) => { setCustomAvatarFailed(true);setError(err?.message || "Falha ao abrir o avatar 3D."); }} /></Suspense>
      ) : character.vrm_id && !vrmFailed ? (
        <Suspense fallback={null}>
          <VrmAvatar
            vrmId={character.vrm_id}
            emotion={emotion}
            talkMode={talkMode}
            thinking={waiting || renderingVideo}
            onError={(err) => {
              setVrmFailed(true);
              setError(err.message || "Falha ao abrir o avatar 3D.");
            }}
          />
        </Suspense>
      ) : portrait}

      {/* UI layer */}
      <div className="relative flex min-h-screen flex-col">
        {/* Top bar */}
        <div className="flex items-center justify-between p-5 sm:p-8">
          <Link to={fromMap ? "/mapa" : "/"} className="inline-flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-sm text-white/70 backdrop-blur hover:text-white">
            <ArrowLeft className="h-4 w-4" /> {fromMap ? "Mapa" : "Galeria"}
          </Link>
          <div className="flex gap-2">
            <button
              onClick={() => setShowLog((s) => !s)}
              className="rounded-full bg-black/40 p-2.5 text-white/70 backdrop-blur hover:text-white"
            >
              <History className="h-4 w-4" />
            </button>
            <Link to={`/editor?id=${id}`} className="rounded-full bg-black/40 p-2.5 text-white/70 backdrop-blur hover:text-white">
              <Pencil className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* History log */}
        {showLog && (
          <div className="mx-5 sm:mx-8 max-h-[40vh] overflow-y-auto rounded-3xl bg-black/60 p-5 backdrop-blur-xl space-y-3">
            {messages.length === 0 && <p className="text-sm text-white/40">A história ainda não começou.</p>}
            {messages.map((m) => (
              <p key={m.id} className="text-sm leading-relaxed text-white/70">
                <span className="text-white/40">{m.role === "user" ? "Você" : character.name}: </span>
                {m.content}
              </p>
            ))}
          </div>
        )}

        {/* Spacer pushes dialogue to bottom */}
        <div className="flex-1" />

        {/* Dialogue box — always at the bottom, never overlapping the character */}
        <div className="w-full px-5 pb-6 sm:px-8 sm:pb-8 space-y-3">
          {error && (
            <p className="rounded-2xl bg-red-500/10 px-4 py-2 text-xs text-red-300">{error}</p>
          )}
          {renderingVideo && (
            <p className="rounded-2xl bg-black/55 px-4 py-2 text-xs text-white/65 backdrop-blur">
              Gerando o vídeo falante localmente. Em CPU, isso pode demorar alguns minutos.
            </p>
          )}
          {lastUser && !showLog && (
            <p className="text-right text-sm text-white/50">Você: {lastUser.content}</p>
          )}
          <DialogueBox speaker={character.name} text={line} typing={thinking && !line} />
          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              disabled={thinking || renderingVideo}
              placeholder={renderingVideo ? "Renderizando resposta…" : "O que você diz?"}
              className="h-12 rounded-full border-white/15 bg-black/50 px-5 text-white backdrop-blur placeholder:text-white/30"
            />
            <Button onClick={send} disabled={thinking || renderingVideo} className="h-12 w-12 rounded-full bg-white p-0 text-slate-900 hover:bg-white/85">
              {thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
