import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Character, Message } from "@/lib/localdb";
import { invokeLLM, invokeLLMStream, warmUpModel } from "@/lib/ollama";
import { speak, stopSpeaking } from "@/lib/speech";
import { buildChatPrompt } from "@/lib/conversation";
import { parseEmotionReply, guessEmotion } from "@/lib/emotion";
import { Image } from "@/components/ui/image";
import DialogueBox from "@/components/vn/DialogueBox";
import AnimatedCharacter from "@/components/vn/AnimatedCharacter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Pencil, Send, Loader2 } from "lucide-react";
import { applyValidatedTurn, buildNarrativeContext, loadSocialWorld, saveSocialWorld, semanticAnalysisPrompt, validateRawProposalJson, validateSemanticProposal, decayEmotions } from "@/lib/npcSimulation/narrativeState";
import { actionAcknowledgement, interpretPlayerIntent } from "@/lib/npcSimulation/playerIntent";
import DigitalHumanPortrait from "@/components/vn/DigitalHumanPortrait";
import { createDirector } from "@/lib/digitalHuman/director";
import { appraiseMessage, reactionForReply, reactionFromEmotions } from "@/lib/digitalHuman/appraisal";
import { isValidFace } from "@/lib/faceRig";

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
  const [isTalking, setIsTalking] = useState(false);
  const [emotion, setEmotion] = useState("neutro");
  const [error, setError] = useState("");
  // Estado visual do personagem: fora do React, lido a cada quadro pelo canvas.
  const directorRef = useRef(null);
  if (!directorRef.current) directorRef.current = createDirector();
  const appraisalRef = useRef(null);
  const turnRef = useRef(0);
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
    directorRef.current=createDirector();appraisalRef.current=null;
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

  useEffect(() => { directorRef.current.setMood(socialWorld.characters?.[id]?.emotions); }, [socialWorld, id]);
  useEffect(() => { directorRef.current.setTyping(Boolean(input.trim()), performance.now()); }, [input]);

  const last = messages.filter((m) => m.role === "character").slice(-1)[0];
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
    const director=directorRef.current;
    const turn=++turnRef.current;
    const before=loadSocialWorld();
    const appraisal=appraiseMessage(text,{persona:character.persona,relation:before.relationships?.[id],mood:before.characters?.[id]?.emotions,previous:appraisalRef.current});
    appraisalRef.current=appraisal;
    director.userMessage(appraisal,text,performance.now());
    let userMsg;
    try { userMsg = await Message.create({ character_id: id, role: "user", content: text }); }
    catch (err) { setError(err.message || "Não foi possível salvar sua mensagem."); director.fail(performance.now()); setThinking(false); return; }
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
        buildChatPrompt({ character, place: fromMap ? place : "", narrativePrompt: narrative.prompt, history }),
        (_chunk, fullSoFar) => {
          const parsed = parseEmotionReply(fullSoFar);
          if(activeIdRef.current===id){if (parsed.emotion) {setEmotion(parsed.emotion);if(!intent)director.reply(reactionForReply(parsed.emotion,appraisal),performance.now());}setMessages((m) => m.map((msg) => (msg.id === tempId ? { ...msg, content: parsed.text } : msg)));}
        }
      );

      const parsed = parseEmotionReply(reply);
      const text = parsed.text.trim();
      if (!text) throw new Error("O modelo não devolveu nenhuma fala. Tente de novo.");
      const finalEmotion = parsed.emotion || guessEmotion(text);
      if(activeIdRef.current===id)setEmotion(finalEmotion);
      // Sem tag do modelo, vale a interpretação local da mensagem do jogador.
      director.replyComplete(reactionForReply(parsed.emotion || (intent ? "neutro" : finalEmotion), appraisal), text, performance.now());

      const charMsg = await Message.create({ character_id: id, role: "character", content: text, emotion: finalEmotion });
      if(activeIdRef.current===id)setMessages((m) => m.map((msg) => (msg.id === tempId ? charMsg : msg)));
      if(activeIdRef.current===id&&!intent)speakLine(text);
      const turnId = `${userMsg.id}:${charMsg.id}`;
      const analysisPrompt = semanticAnalysisPrompt(character.name, character.persona, narrative.prompt, userMsg.content, text, history);
      void invokeLLM(analysisPrompt).then((rawText) => {
        const proposal = validateRawProposalJson(rawText);
        const validated = validateSemanticProposal(proposal, userMsg.content, text, Date.now(), narrative.state.sharedEvents || []);
        const result = applyValidatedTurn(loadSocialWorld(), id, turnId, validated);
        if(turn===turnRef.current)director.refine(reactionFromEmotions(validated.emotionChanges),performance.now());
        if (result.applied) { socialWorldRef.current = result.world; setSocialWorld(result.world); saveSocialWorld(result.world); }
      }).catch((reason) => {
        // Extração semântica é auxiliar; falha do Ollama não altera a conversa salva.
        console.warn("Falha ao registrar consequências narrativas", reason);
      });
    } catch (err) {
      director.fail(performance.now());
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
  const classicPortrait = (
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
  const calibrated = isValidFace(character.avatar_face);
  const portrait = (
    <DigitalHumanPortrait
      src={character.avatar_url}
      face={character.avatar_face}
      name={character.name}
      director={directorRef.current}
      talkMode={talkMode}
      enabled={Boolean(character.avatar_url) && calibrated}
      fallback={classicPortrait}
    />
  );
  const calibrationHint = character.avatar_url && !calibrated
    ? <Link to={`/editor?id=${id}`} className="text-xs text-amber-200 underline">Marque olhos e boca para ativar as expressões</Link>
    : null;

  if(embedded){
    const chat=viewMode==="chat";
    return <section className={chat?"absolute bottom-5 right-5 z-50 flex max-h-[min(70vh,620px)] w-[min(92vw,390px)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/90 text-white shadow-2xl backdrop-blur-xl":"fixed inset-0 z-[60] overflow-hidden bg-[#080711] text-white"} aria-label={`Conversa com ${character.name}`}>
            {!chat&&mapScene&&<img src={mapScene} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35"/>}
      {!chat&&<div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/35"/>}
      {chat?<>
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{character.name}</p><p className="text-[10px] text-white/45">Chat Livre</p></div><div className="flex gap-1"><button onClick={()=>switchMode("visual")} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs hover:bg-white/20">Visual Novel</button><button aria-label="Minimizar conversa" onClick={onMinimize} className="rounded-lg px-2 py-1 text-white/65 hover:bg-white/10">—</button><button aria-label="Encerrar conversa" onClick={onClose} className="rounded-lg px-2 py-1 text-white/65 hover:bg-white/10">×</button></div></header>
        <div className="min-h-24 flex-1 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite">{messages.length===0&&<p className="py-4 text-center text-xs text-white/45">Diga algo para começar.</p>}{messages.map((m)=><div key={m.id} className={`flex ${m.role==="user"?"justify-end":"justify-start"}`}><p className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role==="user"?"rounded-br-md bg-violet-500/80":"rounded-bl-md bg-white/10"}`}>{m.content||<span className="text-white/45">…</span>}</p></div>)}{thinking&&<p className="text-[11px] text-white/50">{character.name} está respondendo…</p>}</div>
        {error&&<p role="status" className="mx-3 mb-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">{error}</p>}
        <form onSubmit={(e)=>{e.preventDefault();send();}} className="flex shrink-0 gap-2 border-t border-white/10 p-3"><Input value={input} onChange={(e)=>setInput(e.target.value)} disabled={thinking||renderingVideo} placeholder="Escreva uma mensagem…" className="h-10 min-w-0 rounded-xl border-white/15 bg-white/5 text-sm text-white placeholder:text-white/35"/><Button type="submit" disabled={thinking||renderingVideo||!input.trim()} aria-label="Enviar mensagem" className="h-10 w-10 shrink-0 rounded-xl bg-violet-400 p-0 text-slate-950 hover:bg-violet-300">{thinking?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}</Button></form>
      </>:<div className="relative z-10 flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 px-5 py-3 sm:px-9"><div className="min-w-0"><p className="truncate text-xl font-semibold drop-shadow-lg">{character.name}</p>{narrativeStatus&&<p className="text-xs text-white/65">{narrativeStatus.stage}{primaryEmotion&&primaryEmotion[1].intensity>=18?` · ${emotionLabels[primaryEmotion[0]]||"emocionado"}`:""}</p>}{calibrationHint}</div><div className="flex gap-2"><button onClick={()=>switchMode("chat")} className="rounded-full bg-black/55 px-4 py-2 text-sm backdrop-blur hover:bg-black/75">Chat Livre</button><button aria-label="Minimizar conversa" onClick={onMinimize} className="rounded-full bg-black/55 px-3 py-2 text-white/80">—</button><button aria-label="Encerrar conversa" onClick={onClose} className="rounded-full bg-black/55 px-3 py-2 text-white/80">×</button></div></header>
        <div className="vn-stage relative min-h-0 flex-1" data-testid="stage">{portrait}</div>
        <div className="mx-auto w-full max-w-3xl shrink-0 space-y-2 px-4 pb-4">
          {error&&<p role="status" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">{error}</p>}
          <DialogueBox speaker={character.name} text={line} typing={thinking&&!line} />
          <form onSubmit={(e)=>{e.preventDefault();send();}} className="flex gap-2"><Input value={input} onChange={(e)=>setInput(e.target.value)} disabled={thinking||renderingVideo} placeholder="O que você diz?" className="h-12 rounded-full border-white/15 bg-black/60 px-5 text-white backdrop-blur"/><Button type="submit" disabled={thinking||renderingVideo||!input.trim()} aria-label="Enviar mensagem" className="h-12 w-12 shrink-0 rounded-full bg-white p-0 text-slate-900">{thinking?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}</Button></form>
        </div>
      </div>}
    </section>;
  }

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-[#080711]">
      {/* Background scene */}
      {sceneImage && (
        <Image src={sceneImage} alt={fromMap && place ? place : character.scene_name} className="absolute inset-0 h-full w-full" fittingType="fill" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/30" />

        {/* Top bar */}
        <div className="relative z-20 flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link to={fromMap ? "/mapa" : "/"} className="inline-flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-sm text-white/70 backdrop-blur hover:text-white">
            <ArrowLeft className="h-4 w-4" /> {fromMap ? "Mapa" : "Galeria"}
          </Link>
          <div className="min-w-0 text-center text-xs text-white/70">
            {narrativeStatus && <p className="truncate">{[narrativeStatus.stage, primaryEmotion && primaryEmotion[1].intensity >= 18 ? emotionLabels[primaryEmotion[0]] || "sentindo algo" : "", narrativeStatus.state.sharedEvents?.some((event) => ["pending", "scheduled", "in_progress"].includes(event.status)) ? "assunto pendente" : ""].filter(Boolean).join(", ")}</p>}
            {calibrationHint}
          </div>
          <div className="flex gap-2">
            <Link to={`/editor?id=${id}`} className="rounded-full bg-black/40 p-2.5 text-white/70 backdrop-blur hover:text-white">
              <Pencil className="h-4 w-4" />
            </Link>
          </div>
        </div>


      <div className="vn-stage relative min-h-0 flex-1" data-testid="stage">
      {/* Animated character — sits above the dialogue bar */}
      {talkingVideoUrl ? (
        <div className="absolute left-1/2 z-10 h-[min(72vh,560px)] w-[min(46vh,340px)] -translate-x-1/2 select-none">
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

      </div>

        {/* Dialogue box — always at the bottom, never overlapping the character */}
        <div className="relative z-20 mx-auto w-full max-w-3xl shrink-0 space-y-2 px-4 pb-4">
          {error && (
            <p className="rounded-2xl bg-red-500/10 px-4 py-2 text-xs text-red-300">{error}</p>
          )}
          {renderingVideo && (
            <p className="rounded-2xl bg-black/55 px-4 py-2 text-xs text-white/65 backdrop-blur">
              Gerando o vídeo falante localmente. Em CPU, isso pode demorar alguns minutos.
            </p>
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
            <Button onClick={send} disabled={thinking || renderingVideo} aria-label="Enviar mensagem" className="h-12 w-12 shrink-0 rounded-full bg-white p-0 text-slate-900 hover:bg-white/85">
              {thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
    </div>
  );
}
