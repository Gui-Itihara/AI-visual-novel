import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Character, Message } from "@/lib/localdb";
import { invokeLLM, invokeLLMStream, warmUpModel } from "@/lib/ollama";
import { speak, stopSpeaking } from "@/lib/speech";
import { parseEmotionReply, guessEmotion } from "@/lib/emotion";
import { Image } from "@/components/ui/image";
import DialogueBox from "@/components/vn/DialogueBox";
import AnimatedCharacter from "@/components/vn/AnimatedCharacter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Pencil, Send, Loader2, History } from "lucide-react";
import { applyValidatedTurn, buildNarrativeContext, loadSocialWorld, saveSocialWorld, semanticAnalysisPrompt, validateRawProposalJson, validateSemanticProposal, decayEmotions } from "@/lib/npcSimulation/narrativeState";
import { actionAcknowledgement, interpretPlayerIntent } from "@/lib/npcSimulation/playerIntent";

// Carregado só quando o personagem tem modelo 3D.
const VrmAvatar = lazy(() => import("@/components/vn/VrmAvatar"));
const Character3DAvatar = lazy(() => import("@/components/vn/Character3DAvatar"));
const MAP_SCENE_KEY="vn_map_scene_snapshot";

export default function Novel({ embedded=false, characterId: embeddedCharacterId=null, placeName="", mapScene="", minimized=false, onMinimize=()=>{}, onClose=()=>{}, onModeChange=()=>{} }) {
  const routerLocation=useLocation();
  const params = new URLSearchParams(window.location.search);
  const id = embeddedCharacterId || params.get("id");
  const fromMap = embedded || params.get("from") === "mapa";
  const place = placeName || params.get("place") || "";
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
  const [socialWorld, setSocialWorld] = useState(() => loadSocialWorld());
  const socialWorldRef = useRef(socialWorld);
  const activeIdRef = useRef(id);
  activeIdRef.current=id;
  const [viewMode,setViewMode]=useState(embedded?"chat":"visual");
  const switchMode=(mode)=>{setViewMode(mode);onModeChange(mode);};

  // Carrega o modelo do Ollama já na abertura, para a 1ª resposta não esperar.
  useEffect(() => { warmUpModel(); }, []);

  useEffect(() => {
    if (!id) return;
    if(embedded){setViewMode("chat");onModeChange("chat");}
    setCustomAvatarFailed(false);
    setVrmFailed(false);
    if(embedded)window.__vnMapNpcConversation?.(id,true);
    setCharacter(null);setMessages([]);setInput("");setError("");setThinking(false);
    Character.get(id).then((item)=>{if(activeIdRef.current===id)setCharacter(item);});
    Message.filter({ character_id: id }, "created_date").then((ms) => {
      if(activeIdRef.current!==id)return;
      setMessages(ms);
      const lastChar = [...ms].reverse().find((m) => m.role === "character");
      setEmotion(lastChar?.emotion || "neutro");
    });
    const world = loadSocialWorld();
    const npc = world.characters[id] || {};
    const elapsed = Math.max(0, Date.now() - (npc.emotionsUpdatedAt || Date.now()));
    let changed = false;
    if (elapsed) {
      world.characters[id] = { ...npc, emotions: decayEmotions(npc.emotions || {}, elapsed), emotionsUpdatedAt: Date.now() };
      changed = true;
    }
    const openedEvents = (world.characters[id]?.sharedEvents || []).map((event) => event.source === "npc" && event.status === "pending" ? { ...event, status: "in_progress", firstViewedAt: Date.now() } : event);
    if (openedEvents.some((event, index) => event !== (world.characters[id]?.sharedEvents || [])[index])) { world.characters[id] = { ...world.characters[id], sharedEvents: openedEvents }; changed = true; }
    const strongest = Object.entries(world.characters[id]?.emotions || {}).sort((a, b) => b[1].intensity - a[1].intensity)[0];
    if (strongest && strongest[1].intensity >= 22) setEmotion(({ happiness: "feliz", sadness: "triste", anger: "bravo", embarrassment: "envergonhado", shame: "envergonhado" })[strongest[0]] || "neutro");
    if (changed) saveSocialWorld(world);
    socialWorldRef.current = world;
    setSocialWorld(world);
  }, [id, embedded]);

  useEffect(()=>{
    if(!embedded)return undefined;
    const onInterrupted=(event)=>{if(event.detail?.npcId===id)setError(event.detail.message||`${character?.name||"O personagem"} interrompeu a atividade porque precisa cuidar da ${event.detail.need}.`);};
    window.addEventListener("vn-npc-action-interrupted",onInterrupted);
    return ()=>window.removeEventListener("vn-npc-action-interrupted",onInterrupted);
  },[embedded,id,character?.name]);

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
  const narrativeStatus = character ? buildNarrativeContext(socialWorld, id, character.name) : null;
  const primaryEmotion = narrativeStatus ? Object.entries(narrativeStatus.emotions).sort((a, b) => b[1].intensity - a[1].intensity)[0] : null;
  const emotionLabels = { happiness: "feliz", sadness: "triste", anger: "irritado", fear: "com medo", anxiety: "ansioso", shame: "com vergonha", embarrassment: "constrangido", affection: "carinhoso", jealousy: "com ciúmes", longing: "com saudade", gratitude: "grato" };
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
    let userMsg;
    try { userMsg = await Message.create({ character_id: id, role: "user", content: text }); }
    catch (err) { setError(err.message || "Não foi possível salvar sua mensagem."); setThinking(false); return; }
    if(activeIdRef.current===id)setMessages((m) => [...m, userMsg]);
    const intent=interpretPlayerIntent(text);
    const actionResult=intent?(window.__vnMapNpcCommand?.(id,intent)||{ok:false,message:"Essa ação só pode ser executada enquanto o NPC está no mapa."}):null;
    if(intent&&actionResult?.ok)window.__vnMapNpcPersist?.();
    const actionReply=intent?actionAcknowledgement(intent,actionResult,character.name):"";
    if(intent&&actionResult?.ok){
      const applied=applyValidatedTurn(loadSocialWorld(),id,`world-action:${userMsg.id}`,{memories:[{id:`world-action-memory:${userMsg.id}`,type:"shared_experience",summary:`O jogador pediu: ${text}. ${actionReply}`,at:Date.now(),importance:48,relevance:48}],events:[],transitions:[],emotionChanges:[],relationChanges:{},preferences:[],futureIntentions:[]});
      if(applied.applied){socialWorldRef.current=applied.world;setSocialWorld(applied.world);saveSocialWorld(applied.world);}
    }

    const history = [...messages, userMsg]
      .slice(-12)
      .map((m) => `${m.role === "user" ? "Jogador" : character.name}: ${m.content}`)
      .join("\n");
    const narrative = buildNarrativeContext(loadSocialWorld(), id, character.name);

    // Mensagem "provisória" que vai sendo preenchida conforme o Ollama
    // manda pedaços do texto — assim a tela mostra a resposta crescendo em
    // vez de ficar travada até o final inteiro estar pronto.
    const tempId = `streaming-${Date.now()}`;
    if(activeIdRef.current===id)setMessages((m) => [...m, { id: tempId, role: "character", content: "" }]);

    try {
      const reply = intent ? `[neutro] ${actionReply}` : await invokeLLMStream(
        `Você é ${character.name}, um personagem de visual novel. Personalidade: ${character.persona}
Cenário atual: ${fromMap && place ? place : character.scene_name || "indefinido"}.
Contexto social e narrativo persistente (use apenas quando for relevante; preserve a voz e personalidade descritas acima):
${narrative.prompt}
Regras da resposta:
1. Comece SEMPRE com UMA tag de emoção entre colchetes, escolhendo exatamente uma destas: [neutro] [feliz] [triste] [bravo] [surpreso] [envergonhado]. A tag deve refletir a reação do personagem ao que o Jogador acabou de dizer.
2. Depois da tag, responda em português, em primeira pessoa, com 1 a 3 frases naturais e imersivas, mantendo sempre o personagem. Não use asteriscos nem descrições narrativas longas.
Exemplo: [envergonhado] Ah... você acha mesmo isso de mim?

Conversa até agora:
${history}

${character.name}:`,
        (_chunk, fullSoFar) => {
          const parsed = parseEmotionReply(fullSoFar);
          if(activeIdRef.current===id){if (parsed.emotion) setEmotion(parsed.emotion);setMessages((m) => m.map((msg) => (msg.id === tempId ? { ...msg, content: parsed.text } : msg)));}
        }
      );

      const parsed = parseEmotionReply(reply);
      const text = parsed.text.trim();
      if (!text) throw new Error("O modelo não devolveu nenhuma fala. Tente de novo.");
      const finalEmotion = parsed.emotion || guessEmotion(text);
      if(activeIdRef.current===id)setEmotion(finalEmotion);

      const charMsg = await Message.create({ character_id: id, role: "character", content: text, emotion: finalEmotion });
      if(activeIdRef.current===id)setMessages((m) => m.map((msg) => (msg.id === tempId ? charMsg : msg)));
      if(activeIdRef.current===id&&!intent)speakLine(text);
      const turnId = `${userMsg.id}:${charMsg.id}`;
      const analysisPrompt = semanticAnalysisPrompt(character.name, character.persona, narrative.prompt, userMsg.content, text, history);
      void invokeLLM(analysisPrompt).then((rawText) => {
        const proposal = validateRawProposalJson(rawText);
        const validated = validateSemanticProposal(proposal, userMsg.content, text, Date.now(), narrative.state.sharedEvents || []);
        const result = applyValidatedTurn(loadSocialWorld(), id, turnId, validated);
        if (result.applied) { socialWorldRef.current = result.world; setSocialWorld(result.world); saveSocialWorld(result.world); }
      }).catch((reason) => {
        // Extração semântica é auxiliar; falha do Ollama não altera a conversa salva.
        console.warn("Falha ao registrar consequências narrativas", reason);
      });
    } catch (err) {
      if(activeIdRef.current===id){setError(err.message || "Falha ao falar com o modelo de IA local.");setMessages((m) => m.filter((msg) => msg.id !== tempId));}
    } finally {
      if(activeIdRef.current===id)setThinking(false);
    }
  };

  if(minimized)return null;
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

  if(embedded){
    const chat=viewMode==="chat";
    return <section className={chat?"absolute bottom-5 right-5 z-50 flex max-h-[min(70vh,620px)] w-[min(92vw,390px)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/90 text-white shadow-2xl backdrop-blur-xl":"fixed inset-0 z-[60] overflow-hidden bg-[#080711] text-white"} aria-label={`Conversa com ${character.name}`}>
            {!chat&&mapScene&&<img src={mapScene} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35"/>}
      {!chat&&<div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/35"/>}
      {!chat&&<div className="pointer-events-none absolute inset-0">{portrait}</div>}
      {chat?<>
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{character.name}</p><p className="text-[10px] text-white/45">Chat Livre</p></div><div className="flex gap-1"><button onClick={()=>switchMode("visual")} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs hover:bg-white/20">Visual Novel</button><button aria-label="Minimizar conversa" onClick={onMinimize} className="rounded-lg px-2 py-1 text-white/65 hover:bg-white/10">—</button><button aria-label="Encerrar conversa" onClick={onClose} className="rounded-lg px-2 py-1 text-white/65 hover:bg-white/10">×</button></div></header>
        <div className="min-h-24 flex-1 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite">{messages.length===0&&<p className="py-4 text-center text-xs text-white/45">Diga algo para começar.</p>}{messages.map((m)=><div key={m.id} className={`flex ${m.role==="user"?"justify-end":"justify-start"}`}><p className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role==="user"?"rounded-br-md bg-violet-500/80":"rounded-bl-md bg-white/10"}`}>{m.content||<span className="text-white/45">…</span>}</p></div>)}{thinking&&<p className="text-[11px] text-white/50">{character.name} está respondendo…</p>}</div>
        {error&&<p role="status" className="mx-3 mb-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">{error}</p>}
        <form onSubmit={(e)=>{e.preventDefault();send();}} className="flex shrink-0 gap-2 border-t border-white/10 p-3"><Input value={input} onChange={(e)=>setInput(e.target.value)} disabled={thinking||renderingVideo} placeholder="Escreva uma mensagem…" className="h-10 min-w-0 rounded-xl border-white/15 bg-white/5 text-sm text-white placeholder:text-white/35"/><Button type="submit" disabled={thinking||renderingVideo||!input.trim()} aria-label="Enviar mensagem" className="h-10 w-10 shrink-0 rounded-xl bg-violet-400 p-0 text-slate-950 hover:bg-violet-300">{thinking?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}</Button></form>
      </>:<div className="relative z-10 flex h-full min-h-0 flex-col"><header className="flex shrink-0 items-center justify-between p-5 sm:px-9"><div><p className="text-2xl font-semibold drop-shadow-lg">{character.name}</p>{narrativeStatus&&<p className="mt-1 text-xs text-white/65">{narrativeStatus.stage}{primaryEmotion&&primaryEmotion[1].intensity>=18?` · ${emotionLabels[primaryEmotion[0]]||"emocionado"}`:""}</p>}</div><div className="flex gap-2"><button onClick={()=>switchMode("chat")} className="rounded-full bg-black/55 px-4 py-2 text-sm backdrop-blur hover:bg-black/75">Chat Livre</button><button aria-label="Minimizar conversa" onClick={onMinimize} className="rounded-full bg-black/55 px-3 py-2 text-white/80">—</button><button aria-label="Encerrar conversa" onClick={onClose} className="rounded-full bg-black/55 px-3 py-2 text-white/80">×</button></div></header><div className="flex min-h-0 flex-1 items-end justify-center gap-8 px-6 pb-3"><div className="w-full max-w-2xl rounded-3xl border border-white/15 bg-black/55 p-6 shadow-2xl backdrop-blur-xl"><p className="mb-3 text-xs font-semibold uppercase tracking-[.2em] text-violet-200">{character.name}</p><p className="max-h-32 min-h-12 overflow-y-auto whitespace-pre-wrap text-lg leading-relaxed">{line||"…"}</p></div></div><div className="shrink-0 px-5 pb-5 sm:px-9"><div className="mb-2 max-h-24 space-y-1 overflow-y-auto text-xs text-white/55">{messages.slice(-4).map((m)=><p key={m.id}><span className="text-white/80">{m.role==="user"?"Você":character.name}: </span>{m.content}</p>)}</div>{error&&<p role="status" className="mb-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">{error}</p>}<form onSubmit={(e)=>{e.preventDefault();send();}} className="flex gap-2"><Input value={input} onChange={(e)=>setInput(e.target.value)} disabled={thinking||renderingVideo} placeholder="O que você diz?" className="h-12 rounded-full border-white/15 bg-black/60 px-5 text-white backdrop-blur"/><Button type="submit" disabled={thinking||renderingVideo||!input.trim()} aria-label="Enviar mensagem" className="h-12 w-12 rounded-full bg-white p-0 text-slate-900">{thinking?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}</Button></form></div></div>}
    </section>;
  }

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
          {narrativeStatus && (narrativeStatus.stage !== "Desconhecidos" || (primaryEmotion && primaryEmotion[1].intensity >= 18) || narrativeStatus.state.sharedEvents?.some((event) => ["pending", "scheduled", "in_progress"].includes(event.status))) && <div className="flex flex-wrap items-center gap-2 px-2 text-[11px] text-white/65"><span className="rounded-full bg-black/40 px-3 py-1">{narrativeStatus.stage}</span>{primaryEmotion && primaryEmotion[1].intensity >= 18 && <span className="rounded-full bg-black/40 px-3 py-1">{character.name} está {emotionLabels[primaryEmotion[0]] || "sentindo algo"}</span>}{narrativeStatus.state.sharedEvents?.filter((event) => ["pending", "scheduled", "in_progress"].includes(event.status)).slice(0, 2).map((event) => <span key={event.id} title={event.description} className="rounded-full bg-amber-100/10 px-3 py-1">{event.type === "promise" ? "Promessa pendente" : ["invitation", "meeting"].includes(event.type) ? "Convite em aberto" : "Assunto pendente"}</span>)}</div>}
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
