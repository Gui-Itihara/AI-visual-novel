import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { Activity, ArrowLeft, Camera, FileUp, Focus, Info, Play, Rotate3D, Square, UserRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

const formatBytes = (value) => value < 1024 * 1024
  ? `${(value / 1024).toFixed(0)} KB`
  : `${(value / (1024 * 1024)).toFixed(1)} MB`;

function inspectModel(model, clips, sourceFile) {
  const geometryIds = new Set();
  const materialIds = new Set();
  const textureIds = new Set();
  let vertices = 0;
  let triangles = 0;
  let textureBytes = 0;
  let morphTargets = 0;
  model.traverse((object) => {
    if (!object.isMesh) return;
    if (object.geometry) {
      triangles += (object.geometry.index?.count || object.geometry.attributes.position?.count || 0) / 3;
    }
    if (object.geometry && !geometryIds.has(object.geometry)) {
      geometryIds.add(object.geometry);
      vertices += object.geometry.attributes.position?.count || 0;
      morphTargets += Object.keys(object.morphTargetDictionary || {}).length;
    }
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material || materialIds.has(material)) continue;
      materialIds.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture && !textureIds.has(value)) {
          textureIds.add(value);
          const image = value.image || value.source?.data;
          const width = image?.width || value.mipmaps?.[0]?.width || 0;
          const height = image?.height || value.mipmaps?.[0]?.height || 0;
          textureBytes += width * height * 4 * (4 / 3);
        }
      }
    }
  });
  const bounds = new THREE.Box3().setFromObject(model);
  return {
    filename: sourceFile.name,
    fileBytes: sourceFile.size,
    vertices,
    triangles: Math.round(triangles),
    textureBytes,
    meshes: geometryIds.size,
    materials: materialIds.size,
    textures: textureIds.size,
    clips: clips.length,
    morphTargets,
    height: bounds.getSize(new THREE.Vector3()).y,
  };
}

function disposeModel(model, vrm) {
  if (vrm) {
    VRMUtils.deepDispose(vrm.scene);
    return;
  }
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  model?.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
}

function Stat({ label, value }) {
  return <div className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5">
    <div className="text-[10px] uppercase tracking-[.16em] text-white/40">{label}</div>
    <div className="mt-1 text-sm font-medium text-white/85">{value}</div>
  </div>;
}

export default function AvatarPrototype() {
  const location = useLocation();
  const mountRef = useRef(null);
  const pickerRef = useRef(null);
  const sceneRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const modelRef = useRef(null);
  const vrmRef = useRef(null);
  const mixerRef = useRef(null);
  const actionRef = useRef(null);
  const modelInfoRef = useRef(null);
  const fpsRef = useRef({ frames: 0, since: 0 });
  const [info, setInfo] = useState(null);
  const [clips, setClips] = useState([]);
  const [selectedClip, setSelectedClip] = useState("");
  const [playing, setPlaying] = useState(false);
  const [fps, setFps] = useState(0);
  const [drawCalls, setDrawCalls] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let disposed = false;
    let raf = 0;
    let resizeObserver;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#111316");
    const camera = new THREE.PerspectiveCamera(34, 1, 0.03, 100);
    camera.position.set(0, 1.65, 3.7);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    mount.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    scene.environmentIntensity = 0.82;

    scene.add(new THREE.HemisphereLight(0xe9edff, 0x423c39, 1.25));
    const key = new THREE.DirectionalLight(0xffe4d1, 3.1);
    key.position.set(-3.5, 6.5, 4.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 3.0;
    key.shadow.camera.bottom = -0.5;
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 14;
    key.shadow.normalBias = 0.025;
    key.shadow.bias = -0.00015;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xcbdcff, 1.45);
    fill.position.set(4.5, 3.2, 2.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffcfae, 2.2);
    rim.position.set(0.5, 4.2, -4.0);
    scene.add(rim);
    const frontSoft = new THREE.DirectionalLight(0xfff3e8, 0.65);
    frontSoft.position.set(0, 2.4, 5.0);
    scene.add(frontSoft);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: "#292b2e", roughness: 0.92, metalness: 0.02 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.012;
    ground.receiveShadow = true;
    scene.add(ground);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 64),
      new THREE.MeshStandardMaterial({ color: "#383a3e", roughness: 0.72, metalness: 0.12 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.006;
    disc.receiveShadow = true;
    scene.add(disc);
    const grid = new THREE.GridHelper(12, 48, 0x44474b, 0x303236);
    grid.position.y = -0.004;
    scene.add(grid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.58, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 0.34;
    controls.maxDistance = 8;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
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
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      controls.update();
      mixerRef.current?.update(dt);
      vrmRef.current?.update(dt);
      renderer.info.reset();
      renderer.render(scene, camera);
      fpsRef.current.frames += 1;
      if (!fpsRef.current.since) fpsRef.current.since = now;
      if (now - fpsRef.current.since >= 1000) {
        setFps(Math.round(fpsRef.current.frames * 1000 / (now - fpsRef.current.since)));
        setDrawCalls(renderer.info.render.calls);
        fpsRef.current.frames = 0;
        fpsRef.current.since = now;
      }
    };
    const clock = new THREE.Clock();
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      controls.dispose();
      if (modelRef.current) {
        scene.remove(modelRef.current);
        disposeModel(modelRef.current, vrmRef.current);
      }
      mixerRef.current?.stopAllAction();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      controlsRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
      if (modelInfoRef.current?.objectUrl) URL.revokeObjectURL(modelInfoRef.current.objectUrl);
    };
  }, []);

  const loadFile = useCallback(async (file) => {
    const scene = sceneRef.current;
    if (!scene || !file) return;
    if (!/\.(glb|vrm)$/i.test(file.name)) {
      setError("Escolha um arquivo GLB ou VRM. GLTF separado pode depender de texturas fora do arquivo.");
      return;
    }
    setError("");
    const objectUrl = URL.createObjectURL(file);
    try {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(objectUrl);
      const vrm = gltf.userData.vrm || null;
      const model = vrm?.scene || gltf.scene;
      if (!model) throw new Error("O arquivo não contém uma cena 3D carregável.");
      if (vrm?.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
      model.updateMatrixWorld(true);
      const originalBounds = new THREE.Box3().setFromObject(model);
      const originalHeight = originalBounds.getSize(new THREE.Vector3()).y || 1.7;
      const scale = 1.78 / originalHeight;
      const root = new THREE.Group();
      root.name = "AvatarPrototypeRoot";
      if (/hsrd100/i.test(file.name)) root.rotation.y = Math.PI;
      root.add(model);
      root.scale.setScalar(scale);
      root.position.y = -originalBounds.min.y * scale;
      root.updateMatrixWorld(true);
      root.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (material?.isMeshStandardMaterial || material?.isMeshPhysicalMaterial) {
            material.envMapIntensity = Math.min(material.envMapIntensity ?? 1, 0.9);
          }
        });
      });

      const oldRoot = modelRef.current;
      const oldInfo = modelInfoRef.current;
      if (oldRoot) {
        scene.remove(oldRoot);
        mixerRef.current?.stopAllAction();
        disposeModel(oldRoot, vrmRef.current);
      }
      if (oldInfo?.objectUrl) URL.revokeObjectURL(oldInfo.objectUrl);
      scene.add(root);
      modelRef.current = root;
      vrmRef.current = vrm;
      mixerRef.current = gltf.animations.length ? new THREE.AnimationMixer(model) : null;
      actionRef.current = null;
      modelInfoRef.current = { ...inspectModel(model, gltf.animations, file), objectUrl };
      setInfo(modelInfoRef.current);
      setClips(gltf.animations);
      setPlaying(false);
      const firstClip = gltf.animations.find((clip) => /idle|rest|stand/i.test(clip.name)) || gltf.animations[0];
      setSelectedClip(firstClip?.name || "");

      const bounds = new THREE.Box3().setFromObject(root);
      const center = bounds.getCenter(new THREE.Vector3());
      const height = bounds.getSize(new THREE.Vector3()).y;
      const controls = controlsRef.current;
      const camera = cameraRef.current;
      if (controls && camera) {
        controls.target.set(center.x, center.y + height * 0.39, center.z);
        camera.position.set(center.x, center.y + height * 0.43, center.z + height * 2.2);
        controls.update();
      }
    } catch (cause) {
      URL.revokeObjectURL(objectUrl);
      setError(cause?.message || "Não foi possível carregar esse modelo.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bundledModel = new URLSearchParams(location.search).get("model") === "hsrd100" ? "hsrd100-hsr0042-poc.glb" : "human-prototype.glb";
    fetch(`/models/avatar-prototype/${bundledModel}`)
      .then((response) => {
        if (!response.ok) throw new Error("O modelo local ainda não foi gerado.");
        return response.blob();
      })
      .then((blob) => {
        if (!cancelled) loadFile(new File([blob], bundledModel, { type: "model/gltf-binary" }));
      })
      .catch((cause) => {
        if (!cancelled) setError(cause?.message || "Não foi possível carregar o protótipo local.");
      });
    return () => { cancelled = true; };
  }, [loadFile, location.search]);

  useEffect(() => {
    if (!selectedClip || !mixerRef.current) return;
    const clip = clips.find((candidate) => candidate.name === selectedClip);
    if (!clip) return;
    mixerRef.current.stopAllAction();
    const action = mixerRef.current.clipAction(clip);
    action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    actionRef.current = action;
    setPlaying(true);
    return () => action.stop();
  }, [selectedClip, clips]);

  const frame = useCallback((mode) => {
    const model = modelRef.current;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!model || !controls || !camera) return;
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const height = Math.max(size.y, 0.5);
    const face = mode === "face";
    const targetY = center.y + (face ? height * 0.39 : height * 0.01);
    const distance = face ? height * 0.42 : height * 2.15;
    const direction = mode === "side" ? new THREE.Vector3(1, 0, 0) : mode === "back" ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 0, 1);
    controls.target.set(center.x, targetY, center.z);
    camera.position.set(center.x + direction.x * distance, targetY + height * (face ? 0.015 : 0.08), center.z + direction.z * distance);
    controls.update();
  }, []);

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) loadFile(file);
  };

  const togglePlayback = () => {
    const action = actionRef.current;
    if (!action) return;
    action.paused = playing;
    setPlaying(!playing);
  };

  return <main className="fixed inset-0 overflow-hidden bg-[#101114] text-white">
    <div ref={mountRef} className="absolute inset-0" />
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_52%_42%,transparent_30%,rgba(7,8,10,.46)_100%)]" />

    <header className="absolute left-4 right-4 top-4 z-10 flex flex-wrap items-start justify-between gap-3">
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/10 bg-[#17191d]/90 px-3 py-3 shadow-2xl backdrop-blur-xl">
        <Link to="/avatar-preview" aria-label="Voltar à pré-visualização de avatares" className="rounded-xl p-2 text-white/65 hover:bg-white/10 hover:text-white"><ArrowLeft className="h-5 w-5" /></Link>
        <div className="pr-2">
          <h1 className="text-sm font-semibold tracking-wide">Estúdio de protótipo humano</h1>
          <p className="mt-0.5 text-xs text-white/45">Cena local de inspeção · Three.js</p>
        </div>
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-[#17191d]/90 p-2 shadow-2xl backdrop-blur-xl">
        <Link to="/avatar-prototype" className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white">Base CC0</Link>
        <Link to="/avatar-prototype?model=hsrd100" className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white">Scan HSRD-100</Link>
        <Link to="/avatar-modular-prototype" className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white">Teste modular</Link>
        <button onClick={() => frame("full")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white"><Focus className="mr-1.5 inline h-4 w-4" />Corpo inteiro</button>
        <button onClick={() => frame("face")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white"><Camera className="mr-1.5 inline h-4 w-4" />Rosto</button>
        <button onClick={() => frame("side")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white">Perfil</button>
        <button onClick={() => frame("back")} className="rounded-xl px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white">Costas</button>
      </div>
    </header>

    {!info && <section
      onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={onDrop}
      className={`absolute left-1/2 top-1/2 z-10 w-[min(92vw,490px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-7 text-center shadow-2xl backdrop-blur-2xl transition ${dragging ? "border-sky-300/80 bg-sky-950/75" : "border-white/15 bg-[#17191d]/90"}`}
    >
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white/[.08] text-white/75"><UserRound className="h-7 w-7" /></div>
      <h2 className="mt-5 text-lg font-semibold">Carregue o personagem de referência</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-white/55">A pasta atual não contém um modelo humano com geometria, materiais e licença adequados para este protótipo. Nenhum avatar de produção será usado como substituto.</p>
      <button onClick={() => pickerRef.current?.click()} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-white/90"><FileUp className="h-4 w-4" />Selecionar GLB ou VRM</button>
      <input ref={pickerRef} type="file" accept=".glb,.vrm,model/gltf-binary,application/octet-stream" className="hidden" onChange={(event) => { loadFile(event.target.files?.[0]); event.target.value = ""; }} />
      <div className="mt-4 text-xs leading-relaxed text-white/35">Arraste o arquivo para esta área ou selecione-o. O modelo é carregado localmente, sem upload ou cópia para o projeto. Para distribuição posterior, use um asset cuja licença permita redistribuir o arquivo 3D.</div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-300/20 bg-red-950/40 px-3 py-2 text-left text-xs text-red-200">{error}</p>}
    </section>}

    {info && <>
      <section className="absolute bottom-4 left-4 z-10 w-[min(92vw,360px)] rounded-2xl border border-white/10 bg-[#17191d]/90 p-4 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="truncate text-sm font-semibold">{info.filename}</h2><p className="mt-1 text-xs text-white/45">Escala de apresentação: 1,78 m</p></div>
          <button onClick={() => pickerRef.current?.click()} className="shrink-0 rounded-lg border border-white/10 px-2.5 py-2 text-xs text-white/70 hover:bg-white/10">Trocar</button>
          <input ref={pickerRef} type="file" accept=".glb,.vrm,model/gltf-binary,application/octet-stream" className="hidden" onChange={(event) => { loadFile(event.target.files?.[0]); event.target.value = ""; }} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Arquivo" value={formatBytes(info.fileBytes)} />
          <Stat label="Vértices" value={info.vertices.toLocaleString("pt-BR")} />
          <Stat label="Triângulos" value={info.triangles.toLocaleString("pt-BR")} />
          <Stat label="Materiais" value={info.materials} />
          <Stat label="Texturas / memória" value={`${info.textures} · ~${formatBytes(info.textureBytes)}`} />
          <Stat label="Morphs faciais" value={info.morphTargets} />
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-white/40"><span>FPS · draw calls</span><span className="font-mono text-white/75">{fps} · {drawCalls}</span></div>
        {error && <p role="alert" className="mt-3 text-xs text-red-200">{error}</p>}
      </section>

      <section className="absolute bottom-4 right-4 z-10 flex max-w-[min(92vw,430px)] flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#17191d]/90 p-2 shadow-2xl backdrop-blur-xl">
        <label className="flex items-center gap-2 rounded-xl px-2 text-xs text-white/65"><Activity className="h-4 w-4" />
          <select value={selectedClip} onChange={(event) => setSelectedClip(event.target.value)} disabled={!clips.length} className="max-w-44 rounded-lg bg-transparent py-2 text-xs text-white outline-none disabled:opacity-40">
            {!clips.length && <option value="" className="bg-slate-900">Sem clipes no arquivo</option>}
            {clips.map((clip) => <option key={clip.uuid} value={clip.name} className="bg-slate-900">{clip.name || "Animação sem nome"}</option>)}
          </select>
        </label>
        <button onClick={togglePlayback} disabled={!actionRef.current} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-40">{playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{playing ? "Pausar" : "Reproduzir"}</button>
        <div className="hidden items-center gap-1.5 px-2 text-[11px] text-white/40 sm:flex"><Rotate3D className="h-3.5 w-3.5" />Arraste para girar · roda para aproximar</div>
      </section>

      {info.morphTargets === 0 && <div className="absolute right-4 top-24 z-10 flex max-w-72 items-start gap-2 rounded-xl border border-amber-200/10 bg-[#28251f]/90 px-3 py-2 text-[11px] leading-relaxed text-amber-100/65 shadow-lg backdrop-blur"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Este arquivo não declara morph targets de rosto. A cena preserva os materiais originais e não simula SSS.</div>}
    </>}
  </main>;
}
