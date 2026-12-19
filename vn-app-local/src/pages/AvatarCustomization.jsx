import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { ArrowLeft, Check, LoaderCircle, RotateCcw, Save, UserRound, Users } from "lucide-react";
import { Character } from "@/lib/localdb";
import { getVrm } from "@/lib/vrmStore";
import {
  APPEARANCE_COLORS, EINAR_MORPHS, applyCustomization, inspectCustomizationCapabilities,
  loadPlayerCustomization, normalizeCustomization, savePlayerCustomization,
} from "@/lib/avatarCustomization";

const CATEGORIES = [
  { id: "appearance", label: "Aparência" },
  { id: "body", label: "Corpo" },
  { id: "clothing", label: "Vestuário" },
  { id: "accessories", label: "Acessórios" },
];
const COLOR_MAP = Object.fromEntries(APPEARANCE_COLORS.map((item) => [item.id, item]));

function disposeModel(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root?.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

const initialForNpc = (character) => normalizeCustomization(
  { ...character.avatar_customization, characterId: character.id, modelId: character.map_vrm_id || character.vrm_id ? "vrm" : "production" },
  character.map_vrm_id || character.vrm_id ? "vrm" : "production",
);

export default function AvatarCustomization() {
  const navigate = useNavigate();
  const canvasHostRef = useRef(null);
  const canvasRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const modelRootRef = useRef(null);
  const modelRef = useRef(null);
  const baseGroundRef = useRef(0);
  const dragRef = useRef(null);
  const zoomRef = useRef(4.2);
  const requestRef = useRef(0);
  const savedDraftRef = useRef(null);
  const [characters, setCharacters] = useState(null);
  const [selectedKey, setSelectedKey] = useState("player");
  const [draft, setDraft] = useState(() => loadPlayerCustomization());
  const [category, setCategory] = useState("appearance");
  const [capabilities, setCapabilities] = useState({ colors: [], morphs: [], parts: [] });
  const [loadingModel, setLoadingModel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const isPlayer = selectedKey === "player";
  const selectedCharacter = useMemo(() => characters?.find((item) => item.id === selectedKey) || null, [characters, selectedKey]);
  const npcModelId = selectedCharacter ? (selectedCharacter.map_vrm_id || selectedCharacter.vrm_id ? "vrm" : "production") : "production";
  const modelId = isPlayer ? draft.modelId : npcModelId;
  const title = isPlayer ? "Meu avatar" : selectedCharacter?.name || "Personagem";

  useEffect(() => {
    let live = true;
    Character.list("-created_date").then((items) => { if (live) setCharacters(items); }).catch(() => { if (live) setCharacters([]); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (selectedKey === "player") {
      const value = loadPlayerCustomization();
      savedDraftRef.current = value;
      setDraft(value);
    } else if (characters) {
      const character = characters.find((item) => item.id === selectedKey);
      if (character) {
        const value = initialForNpc(character);
        savedDraftRef.current = value;
        setDraft(value);
      }
    }
    setError("");
  }, [selectedKey, characters]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    } catch {
      setError("Este navegador não conseguiu iniciar a pré-visualização 3D.");
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.className = "h-full w-full touch-none";
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#161524");
    scene.add(new THREE.HemisphereLight(0xe6e5ff, 0x322b3d, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffebd4, 3.1);
    keyLight.position.set(-3, 5, 4);
    scene.add(keyLight);
    const fill = new THREE.DirectionalLight(0xa9baff, 1.5);
    fill.position.set(3, 2, -4);
    scene.add(fill);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.MeshStandardMaterial({ color: "#282638", roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.015;
    scene.add(floor);
    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100);
    camera.position.set(0, 1.25, zoomRef.current);
    camera.lookAt(0, 0.9, 0);
    const resize = () => {
      const { clientWidth, clientHeight } = host;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();
    const animate = () => {
      camera.position.z = THREE.MathUtils.damp(camera.position.z, zoomRef.current, 8, 0.016);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    let frame = requestAnimationFrame(animate);
    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    canvasRef.current = renderer.domElement;
    setReady(true);
    const onWheel = (event) => { event.preventDefault(); zoomRef.current = THREE.MathUtils.clamp(zoomRef.current + Math.sign(event.deltaY) * 0.35, 2.2, 7); };
    const onDown = (event) => { dragRef.current = { x: event.clientX, yaw: modelRootRef.current?.rotation.y ?? Math.PI }; renderer.domElement.setPointerCapture(event.pointerId); };
    const onMove = (event) => {
      if (!dragRef.current || !modelRootRef.current) return;
      modelRootRef.current.rotation.y = dragRef.current.yaw + (event.clientX - dragRef.current.x) * 0.009;
    };
    const onUp = () => { dragRef.current = null; };
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    return () => {
      setReady(false);
      resizeObserver.disconnect();
      cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointercancel", onUp);
      const root = modelRootRef.current;
      root?.removeFromParent();
      if (root) disposeModel(root);
      modelRootRef.current = null;
      modelRef.current = null;
      disposeModel(scene);
      renderer.dispose();
      renderer.domElement.remove();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !sceneRef.current) return undefined;
    let live = true;
    const request = ++requestRef.current;
    const scene = sceneRef.current;
    setLoadingModel(true);
    setError("");
    setCapabilities({ colors: [], morphs: [], parts: [] });
    const load = async () => {
      let source;
      if (modelId === "einar") {
        const response = await fetch("/models/experimental/einar-baked-experimental.glb");
        if (!response.ok) throw new Error(`Falha ao carregar Einar (HTTP ${response.status}).`);
        source = await response.arrayBuffer();
      } else if (modelId === "vrm") {
        const fileId = selectedCharacter?.map_vrm_id || selectedCharacter?.vrm_id;
        const file = fileId ? await getVrm(fileId) : null;
        if (!file) throw new Error("O modelo VRM salvo para este personagem não está disponível.");
        source = await file.arrayBuffer();
      } else {
        const response = await fetch("/models/map-avatar-rigged.glb");
        if (!response.ok) throw new Error(`Falha ao carregar o modelo de produção (HTTP ${response.status}).`);
        source = await response.arrayBuffer();
      }
      const [{ GLTFLoader }, vrmApi] = await Promise.all([
        import("three/examples/jsm/loaders/GLTFLoader.js"),
        modelId === "vrm" ? import("@pixiv/three-vrm") : Promise.resolve(null),
      ]);
      const loader = new GLTFLoader();
      if (vrmApi) loader.register((parser) => new vrmApi.VRMLoaderPlugin(parser));
      const gltf = await loader.parseAsync(source, "");
      const model = gltf.userData.vrm?.scene || gltf.scene;
      if (!live || request !== requestRef.current) { disposeModel(model); return; }
      model.traverse((object) => { object.frustumCulled = false; });
      const capability = inspectCustomizationCapabilities(model, modelId);
      applyCustomization(model, draft, modelId);
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const height = bounds.getSize(new THREE.Vector3()).y || 1.78;
      const normalScale = 1.78 / height;
      const root = new THREE.Group();
      root.name = `customization-preview-${isPlayer ? "player" : selectedKey}`;
      model.scale.setScalar(normalScale);
      model.position.y = -bounds.min.y * normalScale;
      root.add(model);
      root.rotation.y = Math.PI;
      root.scale.setScalar(draft.scale);
      root.position.y = -bounds.min.y * normalScale * draft.scale;
      root.userData.groundOffset = -bounds.min.y * normalScale;
      if (!live || request !== requestRef.current) { disposeModel(root); return; }
      const previous = modelRootRef.current;
      previous?.removeFromParent();
      if (previous) disposeModel(previous);
      scene.add(root);
      modelRootRef.current = root;
      modelRef.current = model;
      baseGroundRef.current = root.userData.groundOffset;
      setCapabilities(capability);
      setLoadingModel(false);
    };
    load().catch((reason) => {
      if (live && request === requestRef.current) {
        setLoadingModel(false);
        setError(reason?.message || "Não foi possível carregar este modelo.");
      }
    });
    return () => { live = false; };
  // Model replacement is tied to identity and model only; appearance edits are applied below.
  }, [ready, selectedKey, modelId]);

  useEffect(() => {
    if (!modelRef.current || loadingModel) return;
    applyCustomization(modelRef.current, draft, modelId);
    const root = modelRootRef.current;
    if (root) {
      root.scale.setScalar(draft.scale);
      root.position.y = baseGroundRef.current * draft.scale;
    }
    setCapabilities(inspectCustomizationCapabilities(modelRef.current, modelId));
  }, [draft, loadingModel, modelId]);

  const updateColor = (slot, value) => setDraft((current) => ({ ...current, colors: { ...current.colors, [slot]: value } }));
  const updateMorph = (id, value) => setDraft((current) => ({ ...current, morphs: { ...current.morphs, [id]: Number(value) } }));
  const setPlayerModel = (nextModelId) => {
    const value = { ...draft, modelId: nextModelId };
    setDraft(value);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      if (isPlayer) {
        const saved = savePlayerCustomization({ ...draft, characterId: "player" });
        savedDraftRef.current = saved;
        setDraft(saved);
      } else if (selectedCharacter) {
        const saved = normalizeCustomization({ ...draft, characterId: selectedCharacter.id, modelId: npcModelId }, npcModelId);
        const updated = await Character.update(selectedCharacter.id, { avatar_customization: saved });
        setCharacters((items) => items.map((item) => item.id === updated.id ? updated : item));
        savedDraftRef.current = saved;
        setDraft(saved);
      }
    } catch (reason) {
      setError(reason?.message || "Não foi possível salvar a aparência.");
    } finally { setSaving(false); }
  };

  const cancel = () => {
    if (savedDraftRef.current) setDraft(savedDraftRef.current);
    navigate("/");
  };

  const colorEditor = (slot) => {
    if (!capabilities.colors.includes(slot)) return null;
    const option = COLOR_MAP[slot];
    return <label key={slot} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-3 text-sm text-white/80">
      <span>{option.label}</span>
      <input aria-label={option.label} type="color" value={draft.colors[slot] || capabilities.colorDefaults?.[slot] || option.color} onChange={(event) => updateColor(slot, event.target.value)} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent p-0" />
    </label>;
  };

  const content = () => {
    if (category === "appearance") {
      const colorSlots = ["hair", "skin", "eyes"].filter((slot) => capabilities.colors.includes(slot));
      const morphOptions = EINAR_MORPHS.filter((option) => capabilities.morphs.includes(option.id));
      return <>
        {colorSlots.length ? <div className="space-y-2">{colorSlots.map(colorEditor)}</div> : <p className="rounded-xl bg-white/[0.04] p-3 text-sm text-white/50">Este modelo não expõe cores independentes de cabelo, pele ou olhos.</p>}
        {morphOptions.length > 0 && <div className="mt-5 space-y-4"><h3 className="text-xs uppercase tracking-wider text-white/45">Expressões disponíveis no rig</h3>{morphOptions.map((option) => <label key={option.id} className="block text-sm text-white/75"><span className="mb-2 flex justify-between"><span>{option.label}</span><span className="text-white/40">{Math.round((draft.morphs[option.id] || 0) * 100)}%</span></span><input aria-label={option.label} type="range" min="0" max="1" step="0.01" value={draft.morphs[option.id] || 0} onChange={(event) => updateMorph(option.id, event.target.value)} className="w-full accent-fuchsia-300" /></label>)}</div>}
        {!morphOptions.length && <p className="mt-4 text-xs leading-5 text-white/40">Rosto, nariz, olhos e sobrancelhas não têm morph targets de formato neste modelo. São necessários assets com morphs estruturais.</p>}
        {modelId === "einar" && <p className="mt-4 text-xs leading-5 text-amber-100/55">No Einar, cabelo e barba compartilham o material de groom e recebem a mesma cor.</p>}
      </>;
    }
    if (category === "body") return <>
      <label className="block text-sm text-white/75"><span className="mb-2 flex justify-between"><span>Escala geral</span><span className="text-white/40">{Math.round(draft.scale * 100)}%</span></span><input aria-label="Escala geral" type="range" min="0.88" max="1.12" step="0.01" value={draft.scale} onChange={(event) => setDraft((current) => ({ ...current, scale: Number(event.target.value) }))} className="w-full accent-fuchsia-300" /></label>
      <p className="mt-4 rounded-xl bg-white/[0.04] p-3 text-sm leading-5 text-white/50">A escala altera o tamanho total uniformemente. Proporções, ombros e volume corporal exigem morph targets próprios; este editor não simula esses controles.</p>
    </>;
    if (category === "clothing") {
      const slots = ["upper", "lower", "shoes"].filter((slot) => capabilities.colors.includes(slot));
      return <>
        {slots.length ? <div className="space-y-2">{slots.map(colorEditor)}</div> : <p className="rounded-xl bg-white/[0.04] p-3 text-sm text-white/50">Este modelo não expõe materiais de vestuário reconhecíveis para recoloração.</p>}
        <p className="mt-4 text-xs leading-5 text-white/40">As cores alteram materiais já presentes. Não há catálogo de camisetas, jaquetas, calças ou calçados alternativos nestes assets.</p>
      </>;
    }
    const supportedParts = capabilities.parts;
    if (!supportedParts.length) return <p className="rounded-xl bg-white/[0.04] p-3 text-sm leading-5 text-white/50">Este modelo não possui acessórios independentes identificados para seleção.</p>;
    return <div className="space-y-2">{supportedParts.map((part) => <label key={part} className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.035] px-3 py-3 text-sm text-white/80"><span>{part === "hat" ? "Chapéu" : "Bolsa tiracolo"}</span><input type="checkbox" checked={draft.parts[part] ?? true} onChange={(event) => setDraft((current) => ({ ...current, parts: { ...current.parts, [part]: event.target.checked } }))} className="h-4 w-4 accent-fuchsia-300" /></label>)}</div>;
  };

  return <div className="min-h-screen bg-[#090811] text-white">
    <header className="flex h-16 items-center justify-between border-b border-white/10 px-5 sm:px-8">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-white"><ArrowLeft className="h-4 w-4"/>Início</Link>
      <div className="text-center"><p className="text-[10px] uppercase tracking-[0.3em] text-fuchsia-200/45">Estúdio de personagens</p><h1 className="text-sm font-medium">Personalizar aparência</h1></div>
      <div className="flex gap-2"><button onClick={cancel} className="rounded-full border border-white/15 px-4 py-2 text-xs text-white/65 hover:bg-white/5">Cancelar</button><button disabled={saving || loadingModel} onClick={save} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-900 disabled:opacity-40"><Save className="h-3.5 w-3.5"/>{saving ? "Salvando…" : "Salvar"}</button></div>
    </header>
    <main className="grid min-h-[calc(100vh-4rem)] grid-cols-1 lg:grid-cols-[245px_minmax(350px,1fr)_340px]">
      <aside className="border-b border-white/10 bg-[#0d0c16] p-4 lg:border-b-0 lg:border-r lg:p-5">
        <div className="mb-4 flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-white/40"><Users className="h-3.5 w-3.5"/>Personagens</div>
        <button onClick={() => setSelectedKey("player")} className={`mb-2 flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left ${isPlayer ? "border-fuchsia-200/40 bg-fuchsia-200/10" : "border-white/8 bg-white/[0.025] hover:bg-white/[0.06]"}`}><span className="grid h-9 w-9 place-items-center rounded-lg bg-fuchsia-200/10 text-fuchsia-100"><UserRound className="h-4 w-4"/></span><span><span className="block text-sm">Meu avatar</span><span className="block text-[11px] text-white/40">Perfil do jogador</span></span></button>
        <div className="my-4 border-t border-white/8"/>
        <p className="mb-2 text-[10px] uppercase tracking-[0.18em] text-white/35">NPCs</p>
        <div className="space-y-1">{characters === null ? <div className="flex items-center gap-2 p-3 text-xs text-white/40"><LoaderCircle className="h-4 w-4 animate-spin"/>Carregando…</div> : characters.length === 0 ? <p className="p-3 text-xs text-white/40">Nenhum NPC cadastrado.</p> : characters.map((character) => <button key={character.id} onClick={() => setSelectedKey(character.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${selectedKey === character.id ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/[0.045] hover:text-white"}`}><span className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-xs">{character.name?.slice(0, 1)?.toUpperCase() || "?"}</span><span className="min-w-0"><span className="block truncate text-sm">{character.name}</span><span className="block text-[10px] text-white/35">Perfil individual</span></span></button>)}</div>
      </aside>
      <section className="relative min-h-[54vh] overflow-hidden bg-[radial-gradient(ellipse_at_50%_40%,rgba(126,93,166,0.22),transparent_58%)] lg:min-h-0">
        <div ref={canvasHostRef} className="absolute inset-0" />
        <div className="pointer-events-none absolute left-5 top-5"><p className="text-xs uppercase tracking-[0.22em] text-white/35">Editando</p><h2 className="mt-1 text-2xl font-light tracking-wide">{title}</h2></div>
        {isPlayer && <div className="absolute right-4 top-4 flex rounded-full border border-white/10 bg-black/35 p-1 backdrop-blur"><button onClick={() => setPlayerModel("production")} className={`rounded-full px-3 py-1.5 text-[11px] ${modelId === "production" ? "bg-white text-slate-900" : "text-white/65"}`}>Produção</button><button onClick={() => setPlayerModel("einar")} className={`rounded-full px-3 py-1.5 text-[11px] ${modelId === "einar" ? "bg-white text-slate-900" : "text-white/65"}`}>Einar</button></div>}
        <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-black/35 px-4 py-2 text-[11px] text-white/55 backdrop-blur"><RotateCcw className="h-3 w-3"/>Arraste para girar · role para aproximar</div>
        {loadingModel && <div className="absolute inset-0 grid place-items-center bg-[#11101b]/65 backdrop-blur-sm"><div className="flex items-center gap-3 rounded-full border border-white/10 bg-black/30 px-5 py-3 text-sm text-white/75"><LoaderCircle className="h-4 w-4 animate-spin"/>Carregando modelo 3D{modelId === "einar" ? " · arquivo experimental grande" : ""}</div></div>}
        {error && <div role="alert" className="absolute bottom-16 left-1/2 max-w-[85%] -translate-x-1/2 rounded-xl border border-rose-200/20 bg-rose-950/75 px-4 py-3 text-sm text-rose-100">{error}</div>}
      </section>
      <aside className="border-t border-white/10 bg-[#0d0c16] p-4 lg:border-l lg:border-t-0 lg:p-5">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.035] p-1">{CATEGORIES.map((item) => <button key={item.id} onClick={() => setCategory(item.id)} className={`rounded-lg px-1.5 py-2 text-[10px] ${category === item.id ? "bg-white/10 text-white" : "text-white/40 hover:text-white/75"}`}>{item.label}</button>)}</div>
        <div className="mt-5"><h3 className="font-display text-xl">{CATEGORIES.find((item) => item.id === category)?.label}</h3><p className="mb-4 mt-1 text-xs leading-5 text-white/40">As opções aparecem somente quando o modelo atual declara o recurso correspondente.</p>{content()}</div>
        <div className="mt-6 rounded-xl border border-white/8 bg-white/[0.025] p-3"><p className="text-[10px] uppercase tracking-[0.15em] text-white/35">Modelo atual</p><p className="mt-1 text-sm text-white/75">{modelId === "einar" ? "Einar · Blender Studio" : modelId === "vrm" ? "VRM do personagem" : "Avatar de produção"}</p>{modelId === "einar" && <p className="mt-1 text-[10px] leading-4 text-amber-100/50">CC BY · Blender Foundation · a prévia carrega o GLB experimental de 247 MB sob demanda.</p>}</div>
      </aside>
    </main>
  </div>;
}
