import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ArrowLeft, Copy, LoaderCircle, Plus, RotateCcw, Save, Trash2, UserRound, Users } from "lucide-react";
import { Character } from "@/lib/localdb";
import { getVrm } from "@/lib/vrmStore";
import {
  APPEARANCE_COLORS, AVATAR_MORPHS, applyCustomization, inspectCustomizationCapabilities,
  ARA3D_DEFAULTS, generateAra3DAvatar, loadPlayerCustomization, normalizeCustomization, savePlayerCustomization,
} from "@/lib/avatarCustomization";
import CharacterAIPanel from "@/components/CharacterAIPanel";
import MotionTestPanel from "@/components/MotionTestPanel";
import ShapeEditor from "@/components/ShapeEditor";
import { setRegionShape } from "@/lib/faceShape";
import { newAraRecipe, revertRecipe, upgradeRecipe, visibleFace } from "@/lib/araFoundation";
import { setupStudioLights } from "@/lib/araStudio";
import { BLENDER_MESH, MIN_AGE } from "@/lib/blenderHuman";
import { createAraRig } from "@/lib/araRig";
import { finishAraLook } from "@/lib/araLook";
import { mergeFace } from "@/lib/characterIntelligence";

const CATEGORIES = [
  { id: "face", label: "Rosto" },
  { id: "skin", label: "Pele e olhos" },
  { id: "hair", label: "Cabelo" },
  { id: "body", label: "Corpo" },
  { id: "clothing", label: "Roupas" },
  { id: "accessories", label: "Acessórios" },
];
const COLOR_MAP = Object.fromEntries(APPEARANCE_COLORS.map((item) => [item.id, item]));
const ARA_TOPS = ["none", "tank_top", "singlet", "fatigue_shirt", "uniform_shirt", "techwear_jacket", "tunic", "oversized_tee", "silk_blouse", "camp_shirt", "tropical_short_shirt", "scrub_top", "suit_shirt_tie"];
const ARA_JACKETS = ["none", "racing_jacket", "biker_vest", "suit_jacket", "overcoat"];
const ARA_BOTTOMS = ["none", "cargo_shorts", "resort_shorts", "fatigue_pants", "cargo_pants", "trousers", "baggy_jeans", "suit_trousers", "pencil_skirt_midi"];
const ARA_SHOES = ["none", "sandals", "combat_boots", "shoes01", "shoes02", "sneakers", "heels", "tall_boots", "loafers", "oxfords"];
const ARA_HAIR = ["none", "afro01", "bob01", "bob02", "braid01", "culturalibre_hair_01", "culturalibre_hair_02", "culturalibre_hair_05", "long01", "ponytail01", "short01", "short02", "short03", "short04", "buzz", "mohawk", "cornrows", "box_braids"];
const ARA_BEARDS = ["none", "stubble", "mustache", "mustache_stubble", "goatee", "short_beard", "full_beard", "long_beard"];
const ARA_EYES = ["blue", "bluegreen", "brown", "darkbrown", "blackbrown", "brownlight", "deepblue", "green", "grey", "ice", "lightblue"];
const ARA_BROWS = ["none", "eyebrow001", "eyebrow002", "eyebrow003", "eyebrow004", "eyebrow005", "eyebrow006", "eyebrow007", "eyebrow008", "eyebrow009", "eyebrow010", "eyebrow011", "eyebrow012"];

const SPEEDS = { idle: 0, walk: 1.2, run: 3 };
const STEP = { x0: 0.05, x1: 0.55, z0: -0.25, z1: 0.4, height: 0.12 };
const testGround = (terrain) => (p) => ({ height: terrain && p.x > STEP.x0 && p.x < STEP.x1 && p.z > STEP.z0 && p.z < STEP.z1 ? STEP.height : 0 });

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
  { ...character.avatar_customization, characterId: character.id, modelId: character.map_vrm_id || character.vrm_id ? "vrm" : ["ara3d-male", "ara3d-female"].includes(character.avatar_customization?.modelId) ? character.avatar_customization.modelId : "ara3d-male" },
  character.map_vrm_id || character.vrm_id ? "vrm" : "ara3d-male",
);

export default function AvatarCustomization() {
  const canvasHostRef = useRef(null);
  const canvasRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const modelRootRef = useRef(null);
  const modelRef = useRef(null);
  const araAvatarRef = useRef(null);
  const mixerRef = useRef(null);
  const rigRef = useRef(null);
  const framedRef = useRef("");
  const actionRef = useRef(null);
  const propsRef = useRef(null);
  const [motion, setMotion] = useState({ clip: "idle", helpers: true, terrain: false, hand: false });
  const motionRef = useRef(motion);
  motionRef.current = motion;
  const baseGroundRef = useRef(0);
  const controlsRef = useRef(null);
  const requestRef = useRef(0);
  const savedDraftRef = useRef(null);
  const [characters, setCharacters] = useState(null);
  const [selectedKey, setSelectedKey] = useState("player");
  const [draft, setDraft] = useState(() => loadPlayerCustomization());
  const [draftName, setDraftName] = useState("");
  const [category, setCategory] = useState("face");
  const [capabilities, setCapabilities] = useState({ colors: [], morphs: [], parts: [] });
  const [loadingModel, setLoadingModel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState("manual");
  // Feições geradas pela semente do modelo atual, para ajustes não as apagarem.
  const [face, setFace] = useState(null);
  const isPlayer = selectedKey === "player";
  const selectedCharacter = useMemo(() => characters?.find((item) => item.id === selectedKey) || null, [characters, selectedKey]);
  const npcModelId = selectedCharacter ? (selectedCharacter.map_vrm_id || selectedCharacter.vrm_id ? "vrm" : selectedCharacter.avatar_customization?.modelId || "production") : "production";
  const modelId = draft.modelId || npcModelId;
  const title = isPlayer ? "Meu avatar" : draftName || selectedCharacter?.name || "Personagem";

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
      setDraftName("Meu avatar");
    } else if (characters) {
      const character = characters.find((item) => item.id === selectedKey);
      if (character) {
        const value = initialForNpc(character);
        savedDraftRef.current = value;
        setDraft(value);
        setDraftName(character.name || "Personagem");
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
    renderer.toneMappingExposure = 0.95;
    renderer.domElement.className = "h-full w-full touch-none";
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#161524");
    const disposeLights = setupStudioLights(renderer, scene);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.MeshStandardMaterial({ color: "#282638", roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.015;
    scene.add(floor);
    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100);
    camera.position.set(0, 1.15, 3.8);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.62;
    controls.maxDistance = 8;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.92;
    controlsRef.current = controls;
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
    const step = new THREE.Mesh(new THREE.BoxGeometry(STEP.x1 - STEP.x0, STEP.height, STEP.z1 - STEP.z0), new THREE.MeshStandardMaterial({ color: "#4a4666", roughness: 0.9 }));
    step.position.set((STEP.x0 + STEP.x1) / 2, STEP.height / 2 - 0.004, (STEP.z0 + STEP.z1) / 2);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), new THREE.MeshBasicMaterial({ color: "#f0abfc" }));
    target.position.set(-0.27, 1.26, 0.4);
    step.visible = target.visible = false;
    scene.add(step, target);
    propsRef.current = { step, target };
    const clock = new THREE.Clock();
    const animate = () => {
      const delta = Math.min(clock.getDelta(), 0.05);
      const test = motionRef.current;
      const rig = rigRef.current;
      rig?.restore();
      mixerRef.current?.update(delta);
      araAvatarRef.current?.update(delta);
      step.visible = Boolean(rig && test.terrain);
      target.visible = Boolean(rig && test.hand);
      if (rig) {
        rig.setHelpers(test.helpers);
        rig.update(delta, { speed: SPEEDS[test.clip], ground: testGround(test.terrain), hands: { right: test.hand ? target.position : null } });
      }
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    let frame = requestAnimationFrame(animate);
    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    canvasRef.current = renderer.domElement;
    setReady(true);
    return () => {
      setReady(false);
      resizeObserver.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      controlsRef.current = null;
      const root = modelRootRef.current;
      root?.removeFromParent();
      if (araAvatarRef.current) araAvatarRef.current.dispose(); else if (root) disposeModel(root);
      rigRef.current?.dispose();rigRef.current = null;
      modelRootRef.current = null;
      modelRef.current = null;
      mixerRef.current?.stopAllAction();mixerRef.current = null;
      araAvatarRef.current?.dispose();araAvatarRef.current = null;
      disposeModel(scene);
      disposeLights();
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
    const araModel = modelId === "ara3d-male" || modelId === "ara3d-female";
    const previous = modelRootRef.current;
    if (!araModel) {
      rigRef.current?.dispose();rigRef.current = null;
      previous?.removeFromParent();
      if (araAvatarRef.current) araAvatarRef.current.dispose(); else if (previous) disposeModel(previous);
      araAvatarRef.current = null;modelRootRef.current = null;modelRef.current = null;
    }
    rigRef.current?.restore();
    mixerRef.current?.stopAllAction();mixerRef.current = null;actionRef.current = null;
    setLoadingModel(true);
    setError("");
    setCapabilities({ colors: [], morphs: [], parts: [] });
    let generatedForCleanup = null;
    const load = async () => {
      let source, generated = null, animations = [];
      if (araModel) {
        generated = await generateAra3DAvatar(draft, draftName);
        generatedForCleanup = generated;
        source = finishAraLook(generated.scene);
        animations = generated.animations;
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
      let model = source, gltf = { animations };
      if (!araModel) {
        const [{ GLTFLoader }, { MeshoptDecoder }, vrmApi] = await Promise.all([
          import("three/examples/jsm/loaders/GLTFLoader.js"),
          import("three/examples/jsm/libs/meshopt_decoder.module.js"),
          modelId === "vrm" ? import("@pixiv/three-vrm") : Promise.resolve(null),
        ]);
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        if (vrmApi) loader.register((parser) => new vrmApi.VRMLoaderPlugin(parser));
        gltf = await loader.parseAsync(source, "");
        model = gltf.userData.vrm?.scene || gltf.scene;
      }
      if (!live || request !== requestRef.current) { if (generated) generated.dispose(); else disposeModel(model); return; }
      generatedForCleanup = null;
      model.traverse((object) => { object.frustumCulled = false; });
      const capability = inspectCustomizationCapabilities(model, modelId);
      if (!araModel) applyCustomization(model, draft, modelId);
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const height = bounds.getSize(new THREE.Vector3()).y || 1.78;
      const normalScale = 1.78 / height;
      const root = new THREE.Group();
      root.name = `customization-preview-${isPlayer ? "player" : selectedKey}`;
      model.scale.setScalar(normalScale);
      model.position.y = -bounds.min.y * normalScale;
      root.add(model);
      // O Ara já nasce de frente para a câmera; os outros modelos precisam girar.
      root.rotation.y = araModel ? 0 : Math.PI;
      root.scale.set(draft.scale * draft.body.width, draft.scale * draft.body.height, draft.scale * draft.body.depth);
      root.position.y = -bounds.min.y * normalScale * draft.scale * draft.body.height;
      root.userData.groundOffset = -bounds.min.y * normalScale;
      if (!live || request !== requestRef.current) { if (generated) generated.dispose(); else disposeModel(root); return; }
      if (previous && araModel) {
        previous.removeFromParent();
        rigRef.current?.dispose();rigRef.current = null;
        if (araAvatarRef.current) araAvatarRef.current.dispose(); else disposeModel(previous);
      }
      scene.add(root);
      modelRootRef.current = root;
      modelRef.current = model;
      araAvatarRef.current = generated;
      rigRef.current = generated ? createAraRig(model) : null;
      baseGroundRef.current = root.userData.groundOffset;
      root.updateMatrixWorld(true);
      const rootBounds = new THREE.Box3().setFromObject(root);
      const rootCenter = rootBounds.getCenter(new THREE.Vector3());
      const rootHeight = rootBounds.getSize(new THREE.Vector3()).y;
      const controls = controlsRef.current;
      const camera = cameraRef.current;
      // Regenerar o mesmo personagem (um ajuste de rosto, por exemplo) mantém a câmera onde está.
      const framing = `${selectedKey}:${modelId}`;
      if (controls && camera && framedRef.current !== framing) {
        framedRef.current = framing;
        controls.target.set(rootCenter.x, rootBounds.min.y + rootHeight * 0.38, rootCenter.z);
        camera.position.set(rootCenter.x, rootBounds.min.y + rootHeight * 0.43, rootCenter.z + rootHeight * 2.25);
        controls.update();
      }
      setCapabilities(capability);
      if (generated) {
        const modifiers = generated.params?.modifiers || {};
        setFace({ key: `${modelId}:${draft.ara?.faceSeed}`, modifiers });
        // Ajustes de rosto pedidos para um personagem novo entram depois que a base existe.
        if (draft.ara?.pendingModifiers) setDraft((current) => current.ara?.pendingModifiers ? { ...current, ara: mergeFace(current.ara, current.ara.pendingModifiers, modifiers) } : current);
      }
      if (gltf.animations?.length) {
        const mixer = new THREE.AnimationMixer(model);
        mixerRef.current = mixer;
        const idle = araModel ? generated.clip("idle") : gltf.animations.find((clip) => /idle|rest|stand/i.test(clip.name)) || gltf.animations[0];
        const clip = (araModel && generated.clip(motionRef.current.clip)) || idle;
        if (clip) { actionRef.current = mixer.clipAction(clip); actionRef.current.play(); }
      }
      setLoadingModel(false);
    };
    const runLoad = () => load().catch((reason) => {
      generatedForCleanup?.dispose();
      if (live && request === requestRef.current) {
        setLoadingModel(false);
        setError(reason?.message || "Não foi possível carregar este modelo.");
      }
    });
    const timer = araModel ? window.setTimeout(runLoad, 350) : null;
    if (!araModel) runLoad();
    return () => { live = false; if (timer) window.clearTimeout(timer); };
  // Model replacement is tied to identity and model only; appearance edits are applied below.
  }, [ready, selectedKey, modelId, modelId.startsWith("ara3d-") ? JSON.stringify(draft.ara) : "", draftName]);

  useEffect(() => {
    const clip = araAvatarRef.current?.clip(motion.clip);
    const mixer = mixerRef.current;
    if (!clip || !mixer) return;
    const next = mixer.clipAction(clip);
    if (next === actionRef.current) return;
    next.reset().play();
    actionRef.current?.crossFadeTo(next, 0.25, false);
    actionRef.current = next;
  }, [motion.clip, loadingModel]);

  useEffect(() => {
    if (!modelRef.current || loadingModel) return;
    if (modelId !== "ara3d-male" && modelId !== "ara3d-female") applyCustomization(modelRef.current, draft, modelId);
    const root = modelRootRef.current;
    if (root) {
      root.scale.set(draft.scale * draft.body.width, draft.scale * draft.body.height, draft.scale * draft.body.depth);
      root.position.y = baseGroundRef.current * draft.scale * draft.body.height;
    }
    setCapabilities(inspectCustomizationCapabilities(modelRef.current, modelId));
  }, [draft, loadingModel, modelId]);

  const updateColor = (slot, value) => setDraft((current) => ({ ...current, colors: { ...current.colors, [slot]: value } }));
  const updateAraParam = (key, value) => setDraft((current) => ({ ...current, ara: { ...current.ara, params: { ...current.ara?.params, [key]: key === "accessories" ? (value === "none" ? [] : [value]) : value } } }));
  const baseModifiers = face?.key === `${modelId}:${draft.ara?.faceSeed}` ? face.modifiers : null;
  const updateAraModifier = (key, value) => setDraft((current) => ({ ...current, ara: mergeFace({ ...current.ara, params: { ...current.ara?.params } }, { [key]: Number(value) }, baseModifiers) }));
  const updateAraShape = (region, preset, amount) => setDraft((current) => {
    const modifiers = current.ara?.params?.modifiers || baseModifiers;
    if (!modifiers) return current;
    return { ...current, ara: { ...current.ara, shape: setRegionShape(current.ara.shape, region, preset, amount), params: { ...current.ara.params, modifiers } } };
  });
  const updateMorph = (id, value) => setDraft((current) => ({ ...current, morphs: { ...current.morphs, [id]: Number(value) } }));
  const updateAraColor = (slot, value) => setDraft((current) => ({ ...current, ara: { ...current.ara, colors: { ...current.ara?.colors, [slot]: value } } }));
  const setPlayerModel = (nextModelId) => {
    const defaults = ARA3D_DEFAULTS[nextModelId];
    if (!defaults) return;
    setDraft((current) => ({ ...current, modelId: nextModelId, ara: { ...newAraRecipe(nextModelId, defaults, defaults.faceSeed, draftName || "Novo personagem"), colors: current.ara?.colors || {} } }));
  };

  const frameCamera = (mode) => {
    const root = modelRootRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!root || !camera || !controls) return;
    const bounds = new THREE.Box3().setFromObject(root);
    const center = bounds.getCenter(new THREE.Vector3());
    const height = Math.max(0.5, bounds.getSize(new THREE.Vector3()).y);
    const face = mode === "face";
    // O rosto é enquadrado pelo osso da cabeça; a caixa do corpo erra quando há cabelo, bolsa ou pose.
    let head = null;
    if (face) root.traverse((object) => { if (!head && object.isBone && /head$/i.test(object.name)) head = object.getWorldPosition(new THREE.Vector3()); });
    if (head) { center.x = head.x; center.z = head.z; }
    const targetY = head ? head.y + height * 0.03 : bounds.min.y + height * (face ? 0.87 : 0.42);
    const distance = height * (face ? 0.55 : 2.25);
    const direction = mode === "side" ? new THREE.Vector3(1, 0, 0) : mode === "quarter" ? new THREE.Vector3(1, 0, 1).normalize() : new THREE.Vector3(0, 0, 1);
    controls.target.set(center.x, targetY, center.z);
    camera.position.set(center.x + direction.x * distance, targetY + height * (face ? 0.015 : 0.04), center.z + direction.z * distance);
    controls.update();
  };

  const createCharacter = async () => {
    const customization = normalizeCustomization({ modelId: "ara3d-male", characterId: "pending", ara: newAraRecipe("ara3d-male", ARA3D_DEFAULTS["ara3d-male"], 1 + Math.floor(Math.random() * 999999), "Novo personagem") }, "ara3d-male");
    try {
      const character = await Character.create({
        name: "Novo personagem",
        persona: "Personagem criado no estúdio de personagens.",
        greeting: "Olá!",
        custom_character: true,
        avatar_customization: { ...customization, characterId: "" },
      });
      const saved = normalizeCustomization({ ...customization, characterId: character.id }, "ara3d-male");
      const updated = await Character.update(character.id, { avatar_customization: saved, custom_character: true });
      setCharacters((items) => [updated, ...(items || [])]);
      setSelectedKey(updated.id);
    } catch (reason) { setError(reason?.message || "Não foi possível criar o personagem."); }
  };

  const duplicateCharacter = async () => {
    if (!selectedCharacter) return;
    try {
      const customization = normalizeCustomization({ ...draft, characterId: "" }, modelId);
      const duplicate = await Character.create({
        name: `${draftName || selectedCharacter.name} (cópia)`,
        persona: selectedCharacter.persona || "Personagem criado no estúdio de personagens.",
        greeting: selectedCharacter.greeting || "Olá!",
        custom_character: true,
        avatar_customization: customization,
      });
      const saved = normalizeCustomization({ ...customization, characterId: duplicate.id }, modelId);
      const updated = await Character.update(duplicate.id, { avatar_customization: saved });
      setCharacters((items) => [updated, ...(items || [])]);
      setSelectedKey(updated.id);
    } catch (reason) { setError(reason?.message || "Não foi possível duplicar o personagem."); }
  };

  const deleteCharacter = async () => {
    if (!selectedCharacter?.custom_character) return;
    if (!window.confirm(`Excluir ${selectedCharacter.name}? Esta ação também remove as conversas deste personagem.`)) return;
    try {
      await Character.delete(selectedCharacter.id);
      setCharacters((items) => items.filter((item) => item.id !== selectedCharacter.id));
      setSelectedKey("player");
    } catch (reason) { setError(reason?.message || "Não foi possível excluir o personagem."); }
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
        const saved = normalizeCustomization({ ...draft, characterId: selectedCharacter.id, modelId }, modelId);
        const updated = await Character.update(selectedCharacter.id, { name: draftName.trim() || "Personagem", avatar_customization: saved, custom_character: true });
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
    if (selectedCharacter) setDraftName(selectedCharacter.name || "Personagem");
  };

  const colorEditor = (slot) => {
    if (!capabilities.colors.includes(slot)) return null;
    const option = COLOR_MAP[slot];
    return <label key={slot} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-3 text-sm text-white/80">
      <span>{option.label}</span>
      <input aria-label={option.label} type="color" value={draft.colors[slot] || capabilities.colorDefaults?.[slot] || option.color} onChange={(event) => updateColor(slot, event.target.value)} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent p-0" />
    </label>;
  };

  const renderCategoryContent = () => {
    const skinRoughness = draft.skinRoughness ?? capabilities.skinRoughnessDefault ?? 0.86;
    const isAra = modelId === "ara3d-male" || modelId === "ara3d-female";
    const araParams = draft.ara?.params || {};
    const araSlider = (label, value, onChange, min = 0, max = 1, step = 0.01) => <label key={label} className="block text-sm text-white/75"><span className="mb-2 flex justify-between"><span>{label}</span><span className="text-white/40">{Math.round(Number(value) * 100)}%</span></span><input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(event.target.value)} className="w-full accent-fuchsia-300" /></label>;
    const araSelect = (label, key, values) => <label key={label} className="block text-sm text-white/75"><span className="mb-2 block">{label}</span><select aria-label={label} value={(Array.isArray(araParams[key]) ? araParams[key][0] : araParams[key]) || values[0]} onChange={(event) => updateAraParam(key, event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#181722] px-3 py-3 text-sm text-white">{values.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>;
    const araColor = (label, value, onChange) => <label key={label} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-3 text-sm text-white/80"><span>{label}</span><input aria-label={label} type="color" value={value || "#6b584e"} onChange={(event) => onChange(event.target.value)} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent p-0" /></label>;
    const renderMorphs = (ids, heading) => {
      const options = AVATAR_MORPHS.filter((item) => ids.includes(item.id) && capabilities.morphs.includes(item.id));
      return options.length ? <div className="space-y-4"><h4 className="text-[10px] uppercase tracking-wider text-white/40">{heading}</h4>{options.map((item) => <label key={item.id} className="block text-sm text-white/75"><span className="mb-2 flex justify-between"><span>{item.label}</span><span className="text-white/40">{Math.round((draft.morphs[item.id] || 0) * 100)}%</span></span><input aria-label={item.label} type="range" min="0" max="1" step="0.01" value={draft.morphs[item.id] || 0} onChange={(event) => updateMorph(item.id, event.target.value)} className="w-full accent-fuchsia-300" /></label>)}</div> : null;
    };
    if (isAra) {
      const shownModifiers = araParams.modifiers || baseModifiers;
      const shapeEditor = (body) => <ShapeEditor body={body} values={shownModifiers && visibleFace(shownModifiers, draft.ara)} shape={draft.ara?.shape} onControl={updateAraModifier} onShape={updateAraShape} />;
      const older = draft.ara?.foundation !== 2;
      const faceVersion = older
        ? <div className="space-y-2 rounded-xl border border-white/10 p-3 text-xs leading-5 text-white/55"><p>Este personagem usa o rosto antigo, em que vários ajustes valem em dobro. A correção muda um pouco as feições e pode ser desfeita.</p><button type="button" disabled={!shownModifiers} onClick={() => setDraft((current) => ({ ...current, ara: upgradeRecipe(current.ara, baseModifiers) }))} className="rounded-full bg-fuchsia-200 px-3 py-1.5 text-slate-950 disabled:opacity-40">Corrigir o rosto</button></div>
        : draft.ara.previous && <button type="button" onClick={() => setDraft((current) => ({ ...current, ara: revertRecipe(current.ara) }))} className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/70">Voltar ao rosto antigo</button>;
      const young = Number(draft.ara?.params?.age ?? .5) < MIN_AGE;
      const meshChoice = <div className="space-y-1 rounded-xl border border-white/10 p-3 text-xs leading-5 text-white/55">
        <label className="flex items-center gap-2 text-white/80"><input type="checkbox" disabled={young} checked={draft.ara?.mesh === BLENDER_MESH} onChange={(event) => setDraft((current) => ({ ...current, ara: { ...current.ara, mesh: event.target.checked ? BLENDER_MESH : undefined } }))} /> Malha nova (experimental)</label>
        <p>{young ? "Disponível só para personagens adultos." : "Anatomia mais detalhada. Ainda sem expressões faciais, barba, acessórios e parte das roupas."}</p>
      </div>;
      if (category === "face") return <div className="space-y-4">{meshChoice}{faceVersion}{shapeEditor(false)}{araSelect("Sobrancelhas", "eyebrows", ARA_BROWS)}</div>;
      if (category === "skin") return <div className="space-y-3">{araSelect("Olhos", "eyes", ARA_EYES)}{araSelect("Textura de pele", "skin", ["auto", "young_african_female", "young_african_male", "young_asian_female", "young_asian_male", "young_caucasian_female", "young_caucasian_male", "middleage_african_female", "middleage_african_male", "middleage_asian_female", "middleage_asian_male", "middleage_caucasian_female", "middleage_caucasian_male"])}{araColor("Tom da pele", araParams.skinTint === "#ffffff" ? "#c99473" : araParams.skinTint, (value) => updateAraParam("skinTint", value))}</div>;
      if (category === "hair") return <div className="space-y-3">{araSelect("Penteado 3D", "hair", ARA_HAIR)}{araSelect("Barba / bigode", "facialHair", ARA_BEARDS)}{araColor("Cor do cabelo", araParams.hairTint, (value) => { updateAraParam("hairTint", value); updateAraParam("hairColor", value); })}{araColor("Cor da barba", araParams.beardColor, (value) => updateAraParam("beardColor", value))}</div>;
      if (category === "body") return <div className="space-y-4"><p className="text-xs leading-5 text-white/45">Proporções reconstruídas pelo gerador Ara, sem escalonar os eixos do modelo.</p>{araSlider("Altura", araParams.height ?? 0.5, (value) => updateAraParam("height", Number(value)))}{araSlider("Musculatura", araParams.muscle ?? 0.5, (value) => updateAraParam("muscle", Number(value)))}{araSlider("Massa corporal", araParams.weight ?? 0.5, (value) => updateAraParam("weight", Number(value)))}{araSlider("Proporções", araParams.proportions ?? 0.5, (value) => updateAraParam("proportions", Number(value)))}{araSlider("Largura do tronco", araParams.modifiers?.["torso/torso-scale-horiz"] ?? 0, (value) => updateAraModifier("torso/torso-scale-horiz", value), -1, 1)}{araSlider("Volume do peitoral", araParams.modifiers?.["torso/torso-muscle-pectoral"] ?? 0, (value) => updateAraModifier("torso/torso-muscle-pectoral", value), -1, 1)}{araSlider("Largura dos ombros", araParams.modifiers?.["armslegs/upperarm-shoulder-muscle"] ?? 0, (value) => updateAraModifier("armslegs/upperarm-shoulder-muscle", value), -1, 1)}{shapeEditor(true)}</div>;
      if (category === "clothing") return <div className="space-y-3">{araSelect("Parte superior", "top", ARA_TOPS)}{araSelect("Jaqueta / casaco", "jacket", ARA_JACKETS)}{araSelect("Calças / saia / shorts", "bottom", ARA_BOTTOMS)}{araSelect("Calçados", "shoes", ARA_SHOES)}{["top", "jacket", "bottom", "shoes"].map((slot) => araColor(`Cor ${slot}`, draft.ara?.colors?.[slot], (value) => updateAraColor(slot, value)))}</div>;
      return <div className="space-y-3">{araSelect("Brincos", "earrings", ["none", "studs", "pearl_drops", "small_hoops", "big_hoops"])}<p className="text-xs leading-5 text-white/45">Brincos são uma peça selecionável da receita.</p></div>;
    }
    if (category === "face") return <div className="space-y-5">{renderMorphs(["eyeGrow", "smile", "noseSneer", "browRaise", "squint", "lookLeft", "lookRight"], "Olhos, expressão e olhar") || <p className="rounded-xl bg-white/[0.04] p-3 text-sm leading-5 text-white/50">Esta base não tem morphs faciais disponíveis.</p>}</div>;
    if (category === "skin") return <div className="space-y-3">{colorEditor("skin") || <p className="rounded-xl bg-white/[0.04] p-3 text-sm text-white/50">Pele independente indisponível nesta base.</p>}{colorEditor("eyes") || <p className="rounded-xl bg-white/[0.04] p-3 text-sm text-white/50">Íris recolorível indisponível nesta base.</p>}{capabilities.colors.includes("skin") && <label className="block text-sm text-white/75"><span className="mb-2 flex justify-between"><span>Rugosidade da pele</span><span className="text-white/40">{skinRoughness.toFixed(2)}</span></span><input aria-label="Rugosidade da pele" type="range" min="0.25" max="1" step="0.01" value={skinRoughness} onChange={(event) => setDraft((current) => ({ ...current, skinRoughness: Number(event.target.value) }))} className="w-full accent-fuchsia-300" /></label>}</div>;
    if (category === "hair") return <div className="space-y-3">{colorEditor("hair")}{colorEditor("beard")}{colorEditor("mustache")}</div>;
    if (category === "body") return <p className="rounded-xl bg-white/[0.04] p-3 text-sm leading-5 text-white/50">Esta base não expõe controles anatômicos. A base Ara oferece altura, peso, musculatura e proporções.</p>;
    if (category === "clothing") return <div className="space-y-3">{["upper", "lower", "shoes"].filter((slot) => capabilities.colors.includes(slot)).map(colorEditor)}<p className="text-xs leading-5 text-white/45">A troca de peças e os estilos de roupa estão disponíveis na base Ara.</p></div>;
    return <p className="rounded-xl bg-white/[0.04] p-3 text-sm leading-5 text-white/50">Acessórios independentes estão disponíveis na base Ara.</p>;
  };
  return <div className="min-h-screen bg-[#090811] text-white">
    <header className="flex h-16 items-center justify-between border-b border-white/10 px-5 sm:px-8">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-white"><ArrowLeft className="h-4 w-4"/>Início</Link>
      <div className="text-center"><p className="text-[10px] uppercase tracking-[0.3em] text-fuchsia-200/45">Estúdio de personagens</p><h1 className="text-sm font-medium">Personalizar aparência</h1></div>
      <div className="flex gap-2">{selectedCharacter?.custom_character && <><button onClick={duplicateCharacter} className="rounded-full border border-white/15 px-3 py-2 text-xs text-white/65 hover:bg-white/5" title="Duplicar personagem"><Copy className="h-3.5 w-3.5"/></button><button onClick={deleteCharacter} className="rounded-full border border-rose-200/20 px-3 py-2 text-xs text-rose-100/75 hover:bg-rose-950/50" title="Excluir personagem"><Trash2 className="h-3.5 w-3.5"/></button></>}<button onClick={cancel} className="rounded-full border border-white/15 px-4 py-2 text-xs text-white/65 hover:bg-white/5">Descartar</button><button disabled={saving || loadingModel} onClick={save} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-900 disabled:opacity-40"><Save className="h-3.5 w-3.5"/>{saving ? "Salvando…" : "Salvar"}</button></div>
    </header>
    <main className="grid min-h-[calc(100vh-4rem)] grid-cols-1 lg:h-[calc(100vh-4rem)] lg:grid-rows-1 lg:grid-cols-[245px_minmax(350px,1fr)_340px]">
      <aside className="border-b border-white/10 bg-[#0d0c16] p-4 lg:border-b-0 lg:border-r lg:p-5 lg:min-h-0 lg:overflow-y-auto">
        <div className="mb-4 flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-white/40"><Users className="h-3.5 w-3.5"/>Personagens</div>
        <button type="button" onClick={createCharacter} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-200 px-3 py-3 text-sm font-semibold text-slate-950 hover:bg-fuchsia-100"><Plus className="h-4 w-4"/>Criar personagem</button>
        <button onClick={() => setSelectedKey("player")} className={`mb-2 flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left ${isPlayer ? "border-fuchsia-200/40 bg-fuchsia-200/10" : "border-white/8 bg-white/[0.025] hover:bg-white/[0.06]"}`}><span className="grid h-9 w-9 place-items-center rounded-lg bg-fuchsia-200/10 text-fuchsia-100"><UserRound className="h-4 w-4"/></span><span><span className="block text-sm">Meu avatar</span><span className="block text-[11px] text-white/40">Perfil do jogador</span></span></button>
        <div className="my-4 border-t border-white/8"/>
        <p className="mb-2 text-[10px] uppercase tracking-[0.18em] text-white/35">Personagens e NPCs</p>
        <div className="space-y-1">{characters === null ? <div className="flex items-center gap-2 p-3 text-xs text-white/40"><LoaderCircle className="h-4 w-4 animate-spin"/>Carregando…</div> : characters.length === 0 ? <p className="p-3 text-xs text-white/40">Nenhum NPC cadastrado.</p> : characters.map((character) => <button key={character.id} onClick={() => setSelectedKey(character.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${selectedKey === character.id ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/[0.045] hover:text-white"}`}><span className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-xs">{character.name?.slice(0, 1)?.toUpperCase() || "?"}</span><span className="min-w-0"><span className="block truncate text-sm">{character.name}</span><span className="block text-[10px] text-white/35">Perfil individual</span></span></button>)}</div>
      </aside>
      <section className="relative min-h-[54vh] overflow-hidden bg-[radial-gradient(ellipse_at_50%_40%,rgba(126,93,166,0.22),transparent_58%)] lg:min-h-0">
        <div ref={canvasHostRef} className="absolute inset-0" />
        <div className="absolute left-5 top-5"><p className="text-xs uppercase tracking-[0.22em] text-white/35">Editando</p>{isPlayer ? <h2 className="mt-1 text-2xl font-light tracking-wide">{title}</h2> : <input aria-label="Nome do personagem" value={draftName} onChange={(event) => setDraftName(event.target.value)} className="mt-1 w-full max-w-sm border-b border-white/20 bg-transparent py-1 text-2xl font-light tracking-wide text-white outline-none focus:border-fuchsia-200" />}</div>
        {(!selectedCharacter || !(selectedCharacter.map_vrm_id || selectedCharacter.vrm_id)) && <div className="absolute right-4 top-4"><label className="block text-[10px] uppercase tracking-wider text-white/45">Ara 3D Gen<select aria-label="Gênero do personagem" value={modelId} onChange={(event) => setPlayerModel(event.target.value)} className="mt-1 block rounded-xl border border-white/10 bg-[#171622] px-3 py-2 text-xs text-white"><option value="ara3d-male">Masculino</option><option value="ara3d-female">Feminino</option></select></label></div>}
        <div className="absolute bottom-16 left-1/2 flex -translate-x-1/2 flex-wrap justify-center gap-1 rounded-xl border border-white/10 bg-black/45 p-1 backdrop-blur"><button onClick={() => frameCamera("full")} className="rounded-lg px-2.5 py-2 text-[10px] text-white/75 hover:bg-white/10">Corpo</button><button onClick={() => frameCamera("face")} className="rounded-lg px-2.5 py-2 text-[10px] text-white/75 hover:bg-white/10">Rosto</button><button onClick={() => frameCamera("quarter")} className="rounded-lg px-2.5 py-2 text-[10px] text-white/75 hover:bg-white/10">3/4</button><button onClick={() => frameCamera("side")} className="rounded-lg px-2.5 py-2 text-[10px] text-white/75 hover:bg-white/10">Perfil</button></div>
        <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-black/35 px-4 py-2 text-[11px] text-white/55 backdrop-blur"><RotateCcw className="h-3 w-3"/>Arraste para girar · role para aproximar</div>
        {modelId.startsWith("ara3d-") && <MotionTestPanel value={motion} onChange={setMotion} />}
        {loadingModel && <div className="absolute inset-0 grid place-items-center bg-[#11101b]/65 backdrop-blur-sm"><div className="flex items-center gap-3 rounded-full border border-white/10 bg-black/30 px-5 py-3 text-sm text-white/75"><LoaderCircle className="h-4 w-4 animate-spin"/>Gerando personagem Ara 3D…</div></div>}
        {error && <div role="alert" className="absolute bottom-16 left-1/2 max-w-[85%] -translate-x-1/2 rounded-xl border border-rose-200/20 bg-rose-950/75 px-4 py-3 text-sm text-rose-100">{error}</div>}
      </section>
      <aside className="border-t border-white/10 bg-[#0d0c16] p-4 lg:border-l lg:border-t-0 lg:p-5 lg:min-h-0 lg:overflow-y-auto">
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.035] p-1">{[["manual", "Manual"], ["ai", "Criar com IA"]].map(([id, label]) => <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)} className={`rounded-lg py-2 text-xs ${mode === id ? "bg-fuchsia-200 text-slate-950" : "text-white/60"}`}>{label}</button>)}</div>
        {mode === "ai" && <CharacterAIPanel key={selectedKey} draft={{ ...draft, modelId }} setDraft={setDraft} busy={loadingModel} baseModifiers={baseModifiers} />}
        <div className={mode === "ai" ? "hidden" : ""}><div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.035] p-1">{CATEGORIES.map((item) => <button key={item.id} onClick={() => setCategory(item.id)} className={`rounded-lg px-1.5 py-2 text-[10px] ${category === item.id ? "bg-white/10 text-white" : "text-white/40 hover:text-white/75"}`}>{item.label}</button>)}</div>
        <div className="mt-5"><h3 className="font-display text-xl">{CATEGORIES.find((item) => item.id === category)?.label}</h3><p className="mb-4 mt-1 text-xs leading-5 text-white/40">As opções aparecem somente quando a base declara o recurso correspondente.</p>{renderCategoryContent()}</div>
        <div className="mt-6 rounded-xl border border-white/8 bg-white/[0.025] p-3"><p className="text-[10px] uppercase tracking-[0.15em] text-white/35">Criador atual</p><p className="mt-1 text-sm text-white/75">Ara 3D Gen · {modelId === "ara3d-female" ? "personagem feminino" : "personagem masculino"}</p></div>
        </div>
      </aside>
    </main>
  </div>;
}
