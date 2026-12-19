import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Activity, ArrowLeft, Camera, Rotate3D, Shirt, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import {
  MODULAR_PROTOTYPE_CATEGORIES,
  MODULAR_PROTOTYPE_DEFAULTS,
  MODULAR_PROTOTYPE_MODEL,
  MODULAR_PROTOTYPE_COMPATIBILITY,
} from "@/data/avatarModularPrototypeCatalog";

function disposeRoot(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root?.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  geometries.forEach((value) => value.dispose());
  textures.forEach((value) => value.dispose());
  materials.forEach((value) => value.dispose());
}

function setPartsVisible(root, selection) {
  if (!root) return;
  const nodes = new Set(MODULAR_PROTOTYPE_CATEGORIES.flatMap((category) => category.items.map((item) => item.node)));
  root.traverse((object) => {
    if (nodes.has(object.name)) {
      const [, category, variant] = object.name.split("__");
      object.visible = selection[category] === variant;
    }
  });
}

function measure(root, clips) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  let triangles = 0;
  let vertices = 0;
  let skinnedMeshes = 0;
  root.traverse((object) => {
    if (!object.isMesh) return;
    if (object.isSkinnedMesh) skinnedMeshes += 1;
    if (object.geometry) {
      triangles += (object.geometry.index?.count || object.geometry.attributes.position?.count || 0) / 3;
      if (!geometries.has(object.geometry)) vertices += object.geometry.attributes.position?.count || 0;
      geometries.add(object.geometry);
    }
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  return { meshes: geometries.size, vertices, triangles: Math.round(triangles), skinnedMeshes, materials: materials.size, textures: textures.size, clips: clips.length };
}

export default function AvatarModularPrototype() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const rootRef = useRef(null);
  const mixerRef = useRef(null);
  const actionsRef = useRef([]);
  const rafRef = useRef(0);
  const [selection, setSelection] = useState(MODULAR_PROTOTYPE_DEFAULTS);
  const [clipName, setClipName] = useState("PrototypeIdle");
  const [clips, setClips] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [fps, setFps] = useState(0);
  const [drawCalls, setDrawCalls] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let cancelled = false;
    let renderer;
    let observer;
    let environment;
    let pmrem;
    let scene;
    let controls;
    let camera;
    let frames = 0;
    let lastMeasure = 0;
    let clock;

    try {
      scene = new THREE.Scene();
      scene.background = new THREE.Color("#101216");
      camera = new THREE.PerspectiveCamera(34, 1, 0.03, 100);
      camera.position.set(0, 1.6, 4.1);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      mount.appendChild(renderer.domElement);

      pmrem = new THREE.PMREMGenerator(renderer);
      environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = environment;
      scene.environmentIntensity = 0.7;
      scene.add(new THREE.HemisphereLight(0xe9edff, 0x433d39, 1.3));
      const key = new THREE.DirectionalLight(0xffe4d1, 2.8);
      key.position.set(-3.5, 6.5, 4);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -2;
      key.shadow.camera.right = 2;
      key.shadow.camera.top = 3;
      key.shadow.camera.bottom = -0.5;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xcbdcff, 1.1);
      fill.position.set(4, 3, 2.5);
      scene.add(fill);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: "#24272c", roughness: 0.95 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.012;
      floor.receiveShadow = true;
      scene.add(floor);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 1.02, 0);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 0.5;
      controls.maxDistance = 7;
      controls.maxPolarAngle = Math.PI * 0.48;
      controlsRef.current = controls;
      cameraRef.current = camera;
      sceneRef.current = scene;

      const resize = () => {
        const width = Math.max(1, mount.clientWidth);
        const height = Math.max(1, mount.clientHeight);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
      };
      observer = new ResizeObserver(resize);
      observer.observe(mount);
      resize();
      clock = new THREE.Clock();

      const loader = new GLTFLoader();
      loader.load(MODULAR_PROTOTYPE_MODEL, (gltf) => {
        if (cancelled) {
          disposeRoot(gltf.scene);
          return;
        }
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const initialBounds = new THREE.Box3().setFromObject(root);
        const originalHeight = Math.max(0.01, initialBounds.getSize(new THREE.Vector3()).y);
        const scale = 1.78 / originalHeight;
        root.scale.setScalar(scale);
        root.position.y = -initialBounds.min.y * scale;
        root.traverse((object) => {
          if (object.isMesh) {
            object.castShadow = true;
            object.receiveShadow = true;
            const mats = Array.isArray(object.material) ? object.material : [object.material];
            mats.forEach((material) => {
              if (material?.isMeshStandardMaterial || material?.isMeshPhysicalMaterial) material.envMapIntensity = Math.min(material.envMapIntensity ?? 1, 0.85);
            });
          }
        });
        setPartsVisible(root, selectionRef.current);
        scene.add(root);
        rootRef.current = root;
        const bounds = new THREE.Box3().setFromObject(root);
        const center = bounds.getCenter(new THREE.Vector3());
        controls.target.set(center.x, center.y + bounds.getSize(new THREE.Vector3()).y * 0.39, center.z);
        camera.position.set(center.x + 0.1, center.y + bounds.getSize(new THREE.Vector3()).y * 0.43, center.z + bounds.getSize(new THREE.Vector3()).y * 2.15);
        controls.update();
        setClips(gltf.animations);
        setMetrics(measure(root, gltf.animations));
        setLoading(false);
        if (gltf.animations.length) {
          mixerRef.current = new THREE.AnimationMixer(root);
          actionsRef.current = gltf.animations.map((clip) => mixerRef.current.clipAction(clip));
          const idle = gltf.animations.find((clip) => /idle/i.test(clip.name)) || gltf.animations[0];
          if (idle) {
            const action = mixerRef.current.clipAction(idle);
            action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
            setClipName(idle.name);
          }
        }
      }, undefined, (cause) => {
        if (!cancelled) {
          setLoading(false);
          setLoadError(cause?.message || "Não foi possível carregar o GLB modular.");
        }
      });
    } catch (cause) {
      setLoading(false);
      setLoadError(cause?.message || "WebGL não pôde inicializar neste navegador.");
    }

    const animate = (now) => {
      rafRef.current = requestAnimationFrame(animate);
      const dt = Math.min(clock?.getDelta?.() || 0, 0.05);
      controls?.update();
      mixerRef.current?.update(dt);
      renderer?.info.reset();
      if (renderer && camera && scene) renderer.render(scene, camera);
      frames += 1;
      if (now - lastMeasure > 1000) {
        if (lastMeasure) setFps(Math.round(frames * 1000 / (now - lastMeasure)));
        setDrawCalls(renderer?.info.render.calls || 0);
        frames = 0;
        lastMeasure = now;
      }
    };
    rafRef.current = requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      observer?.disconnect();
      controls?.dispose();
      mixerRef.current?.stopAllAction();
      if (rootRef.current) {
        scene?.remove(rootRef.current);
        disposeRoot(rootRef.current);
      }
      environment?.dispose();
      pmrem?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      if (renderer?.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      rootRef.current = null;
      mixerRef.current = null;
      actionsRef.current = [];
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  useEffect(() => {
    setPartsVisible(rootRef.current, selection);
  }, [selection]);

  useEffect(() => {
    const mixer = mixerRef.current;
    if (!mixer || !clips.length) return;
    mixer.stopAllAction();
    const clip = clips.find((item) => item.name === clipName) || clips[0];
    if (!clip) return;
    mixer.clipAction(clip).reset().setLoop(THREE.LoopRepeat, Infinity).play();
  }, [clipName, clips]);

  const choosePart = (category, item) => setSelection((current) => ({ ...current, [category]: item.id }));
  const setView = (mode) => {
    const root = rootRef.current;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!root || !controls || !camera) return;
    const bounds = new THREE.Box3().setFromObject(root);
    const center = bounds.getCenter(new THREE.Vector3());
    const height = bounds.getSize(new THREE.Vector3()).y;
    const zoom = mode === "face" ? 0.55 : mode === "back" ? -2.1 : 2.1;
    controls.target.set(center.x, center.y + (mode === "face" ? height * 0.37 : height * 0.03), center.z);
    camera.position.set(center.x + (mode === "profile" ? 2.1 : 0), center.y + height * (mode === "face" ? 0.42 : 0.45), center.z + zoom);
    controls.update();
  };

  const items = useMemo(() => MODULAR_PROTOTYPE_CATEGORIES.map((category) => ({ ...category, selected: category.items.find((item) => item.id === selection[category.id]) })), [selection]);

  return <main className="fixed inset-0 overflow-hidden bg-[#101216] text-white">
    <div ref={mountRef} className="absolute inset-0" />
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_43%,transparent_25%,rgba(5,6,9,.55)_100%)]" />
    <header className="absolute left-4 right-4 top-4 z-10 flex flex-wrap items-start justify-between gap-3">
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/10 bg-[#17191d]/90 px-3 py-3 shadow-2xl backdrop-blur-xl">
        <Link to="/avatar-prototype" aria-label="Voltar ao estúdio de modelos" className="rounded-xl p-2 text-white/65 hover:bg-white/10 hover:text-white"><ArrowLeft className="h-5 w-5" /></Link>
        <div><h1 className="text-sm font-semibold tracking-wide">Bancada de componentes 3D</h1><p className="mt-0.5 text-xs text-white/45">Trocas skinned no rig MPFB hm08</p></div>
      </div>
      <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-2xl border border-white/10 bg-[#17191d]/90 p-2 shadow-2xl backdrop-blur-xl">
        <button onClick={() => setView("front")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10"><Camera className="mr-1 inline h-4 w-4" />Frente</button>
        <button onClick={() => setView("profile")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10">Perfil</button>
        <button onClick={() => setView("back")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10">Costas</button>
        <button onClick={() => setView("face")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10">Rosto</button>
      </div>
    </header>

    <aside className="absolute bottom-4 left-4 top-[92px] z-10 flex w-[min(92vw,390px)] flex-col gap-3 overflow-hidden rounded-2xl border border-white/10 bg-[#17191d]/92 p-4 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center gap-2"><Shirt className="h-4 w-4 text-sky-200" /><h2 className="text-sm font-semibold">Peças independentes</h2></div>
      <p className="text-xs leading-relaxed text-white/45">Cada escolha troca uma malha 3D própria ligada ao mesmo esqueleto. O catálogo lista somente peças marcadas compatíveis com este protótipo.</p>
      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {items.map((category) => <section key={category.id} className="rounded-xl border border-white/[.08] bg-white/[.025] p-3">
          <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-xs font-semibold text-white/80">{category.label}</h3><span className="text-[10px] text-white/35">{category.selected?.source}</span></div>
          <div className="grid grid-cols-2 gap-2">
            {category.items.map((item) => <button key={item.id} aria-pressed={selection[category.id] === item.id} onClick={() => choosePart(category.id, item)} className={`rounded-xl border px-3 py-2 text-left text-xs transition ${selection[category.id] === item.id ? "border-sky-300/70 bg-sky-300/10 text-white" : "border-white/10 bg-white/[.025] text-white/60 hover:bg-white/[.07]"}`}>
              <span className="block font-medium">{item.label}</span><span className="mt-1 block truncate text-[9px] text-white/35">{item.license} · {item.profile.split(".").slice(0, 2).join(".")}</span>
            </button>)}
          </div>
        </section>)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setClipName(clips.find((clip) => /idle/i.test(clip.name))?.name || clips[0]?.name || "")} className="rounded-xl border border-white/10 bg-white/[.05] px-3 py-2.5 text-xs text-white/75 hover:bg-white/10"><UserRound className="mr-1.5 inline h-4 w-4" />Repouso</button>
        <button onClick={() => setClipName(clips.find((clip) => /walk/i.test(clip.name))?.name || clips.at(-1)?.name || "")} className="rounded-xl border border-white/10 bg-white/[.05] px-3 py-2.5 text-xs text-white/75 hover:bg-white/10"><Activity className="mr-1.5 inline h-4 w-4" />Caminhada</button>
      </div>
    </aside>

    <section className="absolute bottom-4 right-4 z-10 w-[min(92vw,360px)] rounded-2xl border border-white/10 bg-[#17191d]/90 p-4 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center gap-2"><Rotate3D className="h-4 w-4 text-sky-200" /><h2 className="text-xs font-semibold">Pipeline de teste</h2></div>
      <p className="mt-2 text-xs text-white/55">{MODULAR_PROTOTYPE_COMPATIBILITY.profileId}</p>
      <p className="mt-1 text-[10px] leading-relaxed text-white/40">Modelo de engenharia: MakeHuman/MPFB tem aparência estilizada e serve para validar compatibilidade, não representa a qualidade final de Einar.</p>
      {metrics && <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[["Skinned meshes", metrics.skinnedMeshes], ["Draw calls", drawCalls], ["FPS", fps], ["Triângulos", metrics.triangles.toLocaleString("pt-BR")], ["Materiais", metrics.materials], ["Clips", metrics.clips]].map(([label, value]) => <div key={label} className="rounded-lg bg-white/[.04] px-2 py-2"><div className="text-[9px] text-white/35">{label}</div><div className="mt-1 text-xs font-medium text-white/75">{value}</div></div>)}
      </div>}
      {metrics && <p className="mt-2 text-[10px] text-white/35">Altura de apresentação: 1,78 m · GLB 35,4 MB · {metrics.vertices.toLocaleString("pt-BR")} vértices</p>}
      {loading && <p className="mt-3 text-xs text-white/55">Carregando modelo e texturas…</p>}
      {loadError && <p role="alert" className="mt-3 rounded-lg bg-red-950/50 p-2 text-xs text-red-200">{loadError}</p>}
    </section>
  </main>;
}
