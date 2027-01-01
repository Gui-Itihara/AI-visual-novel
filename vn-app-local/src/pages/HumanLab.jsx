// Bancada isolada: Ara atual x Human do s&box (GLB local, fora do git).
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { setupStudioLights } from "@/lib/araStudio";
import { ARA3D_DEFAULTS, generateAra3DAvatar, normalizeCustomization } from "@/lib/avatarCustomization";
import { playerRecipe } from "@/lib/araFoundation";
import { finishAraLook } from "@/lib/araLook";
import { HEIGHT, VIEWS, fitToHeight, cameraFor, modelStats } from "@/lib/humanLab";

const MODELS = { "ara-male": "Ara masculino", "human-male": "Human masculino", "ara-female": "Ara feminino", "human-female": "Human feminino" };

async function load(id) {
  const [kind, sex] = id.split("-");
  if (kind === "ara") {
    const modelId = `ara3d-${sex}`;
    const recipe = playerRecipe(normalizeCustomization({ modelId }), modelId, ARA3D_DEFAULTS[modelId]);
    const ara = await generateAra3DAvatar(recipe, "Bancada");
    return { scene: finishAraLook(ara.scene), animations: ara.animations, dispose: () => ara.dispose() };
  }
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/local-human/${sex}.glb`);
  const dispose = () => gltf.scene.traverse((o) => {
    o.geometry?.dispose();
    o.skeleton?.dispose();
    [o.material].flat().filter(Boolean).forEach((m) => { Object.values(m).forEach((v) => v?.isTexture && v.dispose()); m.dispose(); });
  });
  return { scene: gltf.scene, animations: gltf.animations, dispose };
}

export default function HumanLab() {
  const host = useRef(null), three = useRef(null), current = useRef(null);
  const [id, setId] = useState("human-male");
  const [view, setView] = useState("frontal");
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState("");
  const [bone, setBone] = useState("");
  const [angle, setAngle] = useState(0);
  const [skeleton, setSkeleton] = useState(false);

  useEffect(() => {
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    host.current.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#161524");
    const disposeLights = setupStudioLights(renderer, scene);
    const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 50);
    const controls = new OrbitControls(camera, renderer.domElement);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host.current;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host.current);
    const clock = new THREE.Clock();
    let frame, frames = 0, since = performance.now();
    const tick = () => {
      current.current?.mixer?.update(clock.getDelta());
      controls.update(); renderer.render(scene, camera);
      if (++frames === 60) {
        const now = performance.now();
        setStatus(`${Math.round(60000 / (now - since))} fps, ${renderer.info.render.calls} draw calls, ${renderer.info.memory.textures} texturas`);
        frames = 0; since = now;
      }
      frame = requestAnimationFrame(tick);
    };
    renderer.domElement.style.cssText = "width:100%;height:100%;touch-action:none";
    three.current = { renderer, scene, camera, controls };
    tick();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); disposeLights(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  useEffect(() => {
    let live = true, mounted = null;
    const start = performance.now();
    setInfo(null); setBone(""); setAngle(0);
    load(id).then((model) => {
      if (!live) return model.dispose();
      const group = fitToHeight(model.scene);
      three.current.scene.add(group);
      const helper = new THREE.SkeletonHelper(model.scene);
      helper.visible = false;
      three.current.scene.add(helper);
      mounted = current.current = { ...model, group, helper, mixer: new THREE.AnimationMixer(model.scene), rest: new Map() };
      setInfo({ ...modelStats(model.scene), ms: Math.round(performance.now() - start), clips: model.animations.map((c) => c.name) });
    }).catch((error) => live && setInfo({ error: error.message }));
    return () => {
      live = false;
      if (!mounted) return;
      mounted.mixer.stopAllAction();
      three.current?.scene.remove(mounted.group, mounted.helper);
      mounted.helper.dispose(); mounted.dispose(); current.current = null;
    };
  }, [id]);

  useEffect(() => {
    const { camera, controls } = three.current;
    const { position, target } = cameraFor(view);
    camera.position.copy(position); controls.target.copy(target); controls.update();
  }, [view]);

  useEffect(() => { if (current.current) current.current.helper.visible = skeleton; }, [skeleton, info]);

  const rotate = (name, degrees) => {
    const model = current.current, node = model?.scene.getObjectByName(name);
    setBone(name); setAngle(degrees);
    model?.rest.forEach((q, n) => n.quaternion.copy(q));
    if (!node) return;
    if (!model.rest.has(node)) model.rest.set(node, node.quaternion.clone());
    node.rotateX(THREE.MathUtils.degToRad(degrees));
  };
  const play = (name) => {
    const { mixer, animations } = current.current;
    mixer.stopAllAction();
    const clip = animations.find((c) => c.name === name);
    if (clip) mixer.clipAction(clip).play();
  };
  const morph = (name, value) => current.current.scene.traverse((o) => {
    const i = o.morphTargetDictionary?.[name];
    if (i !== undefined) o.morphTargetInfluences[i] = value;
  });
  const capture = () => {
    const link = document.createElement("a");
    link.href = three.current.renderer.domElement.toDataURL("image/png");
    link.download = `three-${id}-${view}.png`;
    link.click();
  };
  const button = (active) => `rounded px-3 py-1 border ${active ? "bg-violet-300 text-black" : "border-white/20"}`;

  return (
    <main className="fixed inset-0 flex flex-col md:flex-row bg-[#0f0e1a] text-white text-sm">
      <div ref={host} className="min-h-0 min-w-0 flex-1" />
      <aside className="max-h-[45vh] overflow-y-auto p-4 space-y-3 md:max-h-none md:w-80">
        <h1 className="text-lg">Bancada Human</h1>
        <div className="flex flex-wrap gap-2">{Object.entries(MODELS).map(([key, label]) => <button key={key} className={button(key === id)} onClick={() => setId(key)}>{label}</button>)}</div>
        <div className="flex flex-wrap gap-2">{Object.keys(VIEWS).map((key) => <button key={key} className={button(key === view)} onClick={() => setView(key)}>{key}</button>)}</div>
        <button className={button(false)} onClick={capture}>Salvar captura</button>
        {!info && <p>Carregando…</p>}
        {info?.error && <p role="alert">Não carregou: {info.error}. Para os Human, rode antes tools/human/export_human.py.</p>}
        {info && !info.error && <>
          <p>{info.triangles} triângulos, {info.bones} ossos, {info.morphs.length} morphs, carga {info.ms} ms. Altura exibida: {HEIGHT} m.</p>
          <p>{status}</p>
          <label className="block"><input type="checkbox" checked={skeleton} onChange={(e) => setSkeleton(e.target.checked)} /> Mostrar esqueleto</label>
          <label className="block">Girar osso
            <select className="w-full bg-black" value={bone} onChange={(e) => rotate(e.target.value, angle)}>
              <option value="">nenhum</option>{info.boneNames.map((n) => <option key={n}>{n}</option>)}
            </select>
            <input className="w-full" type="range" min="-60" max="60" value={angle} onChange={(e) => rotate(bone, +e.target.value)} />
          </label>
          {info.clips.length > 0 && <label className="block">Animação
            <select className="w-full bg-black" onChange={(e) => play(e.target.value)}><option value="">repouso</option>{info.clips.map((n) => <option key={n}>{n}</option>)}</select>
          </label>}
          {info.morphs.map((n) => <label key={`${id}-${n}`} className="block">{n}<input className="w-full" type="range" min="0" max="1" step="0.05" defaultValue="0" onChange={(e) => morph(n, +e.target.value)} /></label>)}
        </>}
      </aside>
    </main>
  );
}
