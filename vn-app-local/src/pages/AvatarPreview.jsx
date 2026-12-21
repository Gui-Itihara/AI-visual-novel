import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ArrowLeft, Rotate3D, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Character } from "@/lib/localdb";
import { getVrm } from "@/lib/vrmStore";
import { createAvatarModel } from "@/lib/avatarModel3d";
import { applyCustomization, generateAra3DAvatar, normalizeCustomization } from "@/lib/avatarCustomization";

export default function AvatarPreview() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const [characters, setCharacters] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [view, setView] = useState("head");
  const [status, setStatus] = useState("Carregando personagens…");

  useEffect(() => {
    let active = true;
    Character.list().then((items) => {
      if (!active) return;
      setCharacters(items);
      setSelectedId(items[0]?.id || "");
      setStatus(items.length ? "Arraste para girar · roda do mouse para aproximar" : "Crie um personagem para visualizar o modelo.");
    }).catch(() => setStatus("Não foi possível carregar os personagens salvos."));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#b9bdc3");
    scene.fog = new THREE.Fog("#b9bdc3", 12, 30);
    const camera = new THREE.PerspectiveCamera(34, 1, .05, 60);
    camera.position.set(0, 1.79, -1.65);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xe8efff, 0x544c48, 2.0));
    const key = new THREE.DirectionalLight(0xffeadb, 3.2);
    key.position.set(-3, 6, -4);key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);key.shadow.camera.near = .5;key.shadow.camera.far = 15;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xc8d8ff, 1.7);fill.position.set(4, 3, 3);scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd6bf, 2.0);rim.position.set(0, 4, 5);scene.add(rim);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: "#bfc1c4", roughness: .96 }));
    floor.rotation.x = -Math.PI / 2;floor.receiveShadow = true;floor.position.y = -.012;scene.add(floor);
    const grid = new THREE.GridHelper(20, 40, 0x858a91, 0xa4a8ae);grid.position.y = -.008;scene.add(grid);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.64, 0);controls.enableDamping = true;controls.dampingFactor = .07;
    controls.minDistance = .55;controls.maxDistance = 8;controls.minPolarAngle = .12;controls.maxPolarAngle = Math.PI * .49;
    controlsRef.current = controls;cameraRef.current = camera;sceneRef.current = scene;

    const resize = () => {
      const w = Math.max(1, mount.clientWidth), h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;camera.updateProjectionMatrix();renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);observer.observe(mount);resize();
    let raf = 0;
    const render = () => { controls.update();renderer.render(scene, camera);raf = requestAnimationFrame(render); };
    render();
    return () => {
      cancelAnimationFrame(raf);observer.disconnect();controls.dispose();renderer.dispose();
      scene.traverse((object) => { object.geometry?.dispose();if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose());else object.material?.dispose(); });
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      controlsRef.current = null;cameraRef.current = null;sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const character = characters.find((item) => item.id === selectedId);
    if (!scene || !character) return undefined;
    let cancelled = false, texture = null, model = null, vrm = null, vrmUtils = null, araAvatar = null;
    const install = (loadedTexture) => {
      if (cancelled) { loadedTexture?.dispose();return; }
      texture = loadedTexture || null;
      model = createAvatarModel(character.name, texture, character.avatar_face);
      model.position.set(0, 0, 0);model.rotation.y = 0;
      model.traverse((object) => { if (object.isMesh) { object.castShadow = true;object.receiveShadow = true; } });
      scene.add(model);
      setStatus(`${character.name} · corpo parado para inspeção de todos os ângulos`);
    };
    const loadPortrait = () => {
      if (character.avatar_url) new THREE.TextureLoader().load(character.avatar_url, install, undefined, () => install(null));
      else install(null);
    };
    const mapVrmId = character.map_vrm_id || character.vrm_id;
    const appearance = normalizeCustomization(character.avatar_customization, mapVrmId ? "vrm" : "production");
    const modelPath = "/models/map-avatar-rigged.glb";
    if (appearance.modelId === "ara3d-male" || appearance.modelId === "ara3d-female") {
      generateAra3DAvatar(appearance, character.name).then((generated) => {
        araAvatar = generated;
        const asset = generated.scene;
        if (cancelled) { generated.dispose();return; }
        asset.traverse((object) => { if (object.isMesh) { object.castShadow = true;object.receiveShadow = true; } });
        const bounds = new THREE.Box3().setFromObject(asset),height = bounds.getSize(new THREE.Vector3()).y || 1.78,scale = 1.78 / height * appearance.scale;
        model = new THREE.Group();model.add(asset);model.scale.set(scale * appearance.body.width, scale * appearance.body.height, scale * appearance.body.depth);
        model.position.y = -bounds.min.y * scale * appearance.body.height;model.rotation.y = Math.PI;
        scene.add(model);setStatus(`${character.name} · Ara 3D · arraste para examinar frente, perfil e costas`);
      }).catch(() => { if (!cancelled) loadPortrait(); });
      return () => { cancelled = true;if (model) { scene.remove(model);if (araAvatar) araAvatar.dispose(); }texture?.dispose(); };
    }
    const modelFile = mapVrmId ? getVrm(mapVrmId) : fetch(modelPath).then((response) => response.ok ? response.blob() : null);
    if (modelFile) {
      modelFile.then(async (file) => {
        if (!file) throw new Error("Modelo 3D do mapa nao encontrado.");
        const [{ GLTFLoader }, { MeshoptDecoder }, vrmApi] = await Promise.all([
          import("three/examples/jsm/loaders/GLTFLoader.js"),
          import("three/examples/jsm/libs/meshopt_decoder.module.js"),
          file.name?.toLowerCase().endsWith(".vrm") ? import("@pixiv/three-vrm") : Promise.resolve(null),
        ]);
        vrmUtils = vrmApi?.VRMUtils;
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        if (vrmApi) loader.register((parser) => new vrmApi.VRMLoaderPlugin(parser));
        const gltf = await loader.parseAsync(await file.arrayBuffer(), "");
        const loaded = gltf.userData.vrm;
        const asset = loaded?.scene || gltf.scene;
        if (!asset) throw new Error("Modelo 3D invalido.");
        if (cancelled) { if (loaded) vrmUtils?.deepDispose(asset); return; }
        if (loaded) vrmApi.VRMUtils.rotateVRM0(loaded);
        applyCustomization(asset, appearance, loaded ? "vrm" : appearance.modelId);
        asset.traverse((object) => { if (object.isMesh) { object.castShadow = true;object.receiveShadow = true; } });
        asset.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(asset);
        const height = bounds.getSize(new THREE.Vector3()).y || 1.78;
        const scale = 1.78 / height * appearance.scale;
        model = new THREE.Group();model.add(asset);model.scale.set(scale * appearance.body.width, scale * appearance.body.height, scale * appearance.body.depth);
        model.position.y = -bounds.min.y * scale * appearance.body.height;model.rotation.y = Math.PI;
        vrm = loaded || null;scene.add(model);
        setStatus(`${character.name} - modelo rigado; arraste para examinar frente, perfil e costas`);
      }).catch(() => { if (!cancelled) loadPortrait(); });
    }
    return () => {
      cancelled = true;
      if (model) {
        scene.remove(model);
        if (araAvatar) araAvatar.dispose();
        else if (vrm) vrmUtils?.deepDispose(vrm.scene);
        else model.traverse((object) => { object.geometry?.dispose();if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose());else object.material?.dispose(); });
      }
      texture?.dispose();
    };
  }, [characters, selectedId]);

  const frame = (nextView) => {
    const controls = controlsRef.current,camera = cameraRef.current;
    if (!controls || !camera) return;
    setView(nextView);
    const full=nextView==="full",targetY=full ? .92 : 1.64,distance=full ? 3.75 : 1.65;
    controls.target.set(0,targetY,0);
    if(nextView==="side")camera.position.set(distance,targetY+.12,0);
    else if(nextView==="back")camera.position.set(0,targetY+.12,distance);
    else camera.position.set(0,targetY+.12,-distance);
    controls.update();
  };

  return <main className="fixed inset-0 overflow-hidden bg-[#b9bdc3] text-slate-900">
    <div ref={mountRef} className="absolute inset-0" />
    <header className="absolute left-4 right-4 top-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 rounded-2xl border border-white/50 bg-white/85 px-4 py-3 shadow-lg backdrop-blur">
        <Link to="/mapa" aria-label="Voltar ao mapa" className="rounded-xl p-2 hover:bg-black/5"><ArrowLeft className="h-5 w-5"/></Link>
        <div><h1 className="text-sm font-semibold">Estúdio de inspeção 3D</h1><p className="text-xs text-slate-600">Modelo parado · câmera livre · sem a movimentação do mapa</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/50 bg-white/85 p-2 shadow-lg backdrop-blur">
        <label className="flex items-center gap-2 px-2 text-xs font-medium"><UserRound className="h-4 w-4"/><span className="sr-only">Personagem</span>
          <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="max-w-52 rounded-lg bg-transparent px-2 py-2 text-sm outline-none">
            {characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select>
        </label>
        <button onClick={() => frame("head")} className={`rounded-xl px-3 py-2 text-sm ${view === "head" ? "bg-slate-900 text-white" : "hover:bg-black/5"}`}>Frente</button>
        <button onClick={() => frame("side")} className={`rounded-xl px-3 py-2 text-sm ${view === "side" ? "bg-slate-900 text-white" : "hover:bg-black/5"}`}>Perfil</button>
        <button onClick={() => frame("back")} className={`rounded-xl px-3 py-2 text-sm ${view === "back" ? "bg-slate-900 text-white" : "hover:bg-black/5"}`}>Trás</button>
        <button onClick={() => frame("full")} className={`rounded-xl px-3 py-2 text-sm ${view === "full" ? "bg-slate-900 text-white" : "hover:bg-black/5"}`}>Corpo</button>
      </div>
    </header>
    <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-xl bg-slate-950/75 px-3 py-2 text-xs text-white shadow-lg"><Rotate3D className="h-4 w-4"/>{status}</div>
  </main>;
}
