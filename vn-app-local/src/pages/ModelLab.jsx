// Laboratório local (só em desenvolvimento): compara o Ara com um GLB escolhido do disco.
// O arquivo fica na memória do navegador; nada é copiado para o projeto nem para o build.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ARA3D_DEFAULTS, generateAra3DAvatar, normalizeCustomization } from "@/lib/avatarCustomization";
import { newAraRecipe } from "@/lib/araFoundation";
import { finishAraLook } from "@/lib/araLook";
import { setupStudioLights } from "@/lib/araStudio";

const SLOTS = [["ara-male", "Ara masculino"], ["glb-male", "Arquivo masculino"], ["ara-female", "Ara feminino"], ["glb-female", "Arquivo feminino"]];
const VIEWS = [["front", "Frente"], ["quarter", "Três quartos"], ["side", "Perfil"], ["body", "Corpo"], ["bodyside", "Corpo de perfil"]];
const HEIGHT = 1.72; // todos na mesma altura aparente, pés no chão

function frame(camera, model, view) {
  let head = null;
  model.traverse((o) => { if (!head && o.isBone && /head$/i.test(o.name)) head = o.getWorldPosition(new THREE.Vector3()); });
  const full = view.startsWith("body");
  const angle = view.endsWith("side") ? Math.PI / 2 : view === "quarter" ? Math.PI / 4 : 0;
  const target = new THREE.Vector3(head && !full ? head.x : 0, full ? HEIGHT * .5 : HEIGHT * .915, head && !full ? head.z : 0);
  const distance = full ? HEIGHT * 1.9 : HEIGHT * .62;
  camera.fov = full ? 31 : 24;
  camera.position.set(target.x + Math.sin(angle) * distance, target.y, target.z + Math.cos(angle) * distance);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  return target;
}

function measure(model) {
  const textures = new Set();
  const s = { malhas: 0, triangulos: 0, ossos: 0, morphs: 0, ossosNomes: [] };
  model.traverse((o) => {
    if (o.isBone) { s.ossos++; s.ossosNomes.push(o.name); }
    if (!o.isMesh) return;
    o.frustumCulled = false;
    s.malhas++;
    s.triangulos += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    s.morphs += Object.keys(o.morphTargetDictionary || {}).length;
    for (const m of [o.material].flat()) for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
  });
  // estimativa: RGBA8 com mipmaps
  const bytes = [...textures].reduce((sum, t) => sum + (t.image?.width || 0) * (t.image?.height || 0) * 4 * 4 / 3, 0);
  return { ...s, texturas: textures.size, texturasMB: Math.round(bytes / 1048576) };
}

// centraliza, apoia no chão e iguala a altura
function place(model, turn) {
  const holder = new THREE.Group();
  holder.add(model);
  holder.rotation.y = turn;
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder, true);
  const scale = HEIGHT / (box.max.y - box.min.y);
  const centre = box.getCenter(new THREE.Vector3());
  holder.scale.setScalar(scale);
  holder.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
  holder.updateMatrixWorld(true);
  return { holder, originalHeight: box.max.y - box.min.y };
}

export default function ModelLab() {
  const host = useRef(null);
  const stage = useRef(null);
  const files = useRef({});
  const [slot, setSlot] = useState("ara-male");
  const [view, setView] = useState("front");
  const [moving, setMoving] = useState(false);
  const [turn, setTurn] = useState(0);
  const [version, setVersion] = useState(0);
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState("");
  const [fps, setFps] = useState(0);
  const live = useRef({ moving: false });
  live.current.moving = moving;

  useEffect(() => {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .95;
    host.current.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#161524");
    const disposeLights = setupStudioLights(renderer, scene);
    const camera = new THREE.PerspectiveCamera(24, 1, .02, 30);
    const controls = new OrbitControls(camera, renderer.domElement);
    const size = () => {
      const { clientWidth: w, clientHeight: h } = host.current;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(size);
    observer.observe(host.current);
    const clock = new THREE.Clock();
    let frames = 0, since = performance.now(), id;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const delta = clock.getDelta();
      stage.current.tick?.(delta, clock.elapsedTime, live.current.moving);
      controls.update();
      renderer.render(scene, camera);
      frames++;
      if (performance.now() - since > 1000) { setFps(Math.round(frames * 1000 / (performance.now() - since))); frames = 0; since = performance.now(); }
    };
    stage.current = { renderer, scene, camera, controls };
    loop();
    return () => { cancelAnimationFrame(id); observer.disconnect(); controls.dispose(); disposeLights(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  useEffect(() => {
    let cancelled = false, release = () => {};
    const { scene } = stage.current;
    setInfo(null);
    (async () => {
      const [kind, sex] = slot.split("-");
      const started = performance.now();
      let model, clips, dispose;
      if (kind === "ara") {
        setStatus("Gerando o Ara…");
        const modelId = `ara3d-${sex}`;
        const recipe = normalizeCustomization({ modelId, ara: newAraRecipe(modelId, ARA3D_DEFAULTS[modelId], ARA3D_DEFAULTS[modelId].faceSeed) });
        const generated = await generateAra3DAvatar(recipe, "lab");
        model = finishAraLook(generated.scene);
        clips = [generated.clip("idle")].filter(Boolean);
        dispose = () => generated.dispose();
      } else {
        const file = files.current[slot];
        if (!file) { setStatus("Escolha um arquivo .glb neste espaço."); return; }
        setStatus(`Abrindo ${file.name}…`);
        const gltf = await new GLTFLoader().parseAsync(await file.arrayBuffer(), "");
        model = gltf.scene;
        clips = gltf.animations;
        dispose = () => model.traverse((o) => {
          o.geometry?.dispose();
          for (const m of [o.material].flat().filter(Boolean)) { Object.values(m).forEach((v) => v?.isTexture && v.dispose()); m.dispose(); }
        });
      }
      const loadMs = Math.round(performance.now() - started);
      if (cancelled) { dispose(); return; }
      const stats = measure(model);
      const { holder, originalHeight } = place(model, turn);
      scene.add(holder);
      const mixer = new THREE.AnimationMixer(model);
      // sem animação própria: balança braços e cabeça em torno do repouso, só para ver o skinning
      const joints = [];
      model.traverse((o) => { if (o.isBone && /(upperarm|arm_upper|(left|right)arm$|\b[lr] upperarm|head$)/i.test(o.name) && !/twist|fore/i.test(o.name)) joints.push([o, o.quaternion.clone()]); });
      // eixo da frente do mundo, levado ao espaço do pai: sobe e desce os braços em qualquer rig
      const axis = new THREE.Vector3(), parent = new THREE.Quaternion(), delta = new THREE.Quaternion();
      let playing = false;
      const clip = clips.find((c) => c.duration > .5); // clipes de um quadro só não mexem nada
      stage.current.tick = (dt, time, on) => {
        if (on !== playing) {
          playing = on;
          if (on && clip) mixer.clipAction(clip).reset().play();
          else { mixer.stopAllAction(); joints.forEach(([bone, rest]) => bone.quaternion.copy(rest)); }
        }
        if (!on) return;
        if (clip) mixer.update(dt);
        else joints.forEach(([bone, rest]) => {
          axis.set(0, 0, 1).applyQuaternion(bone.parent.getWorldQuaternion(parent).invert());
          bone.quaternion.copy(rest).premultiply(delta.setFromAxisAngle(axis, Math.sin(time * 2) * .35));
        });
      };
      release = () => { stage.current.tick = null; mixer.stopAllAction(); scene.remove(holder); dispose(); };
      stage.current.model = holder;
      setInfo({ ...stats, loadMs, alturaOriginal: +originalHeight.toFixed(3), animacoes: clips.map((c) => c.name) });
      setStatus("");
    })().catch((error) => setStatus(`Falhou: ${error.message}`));
    return () => { cancelled = true; release(); stage.current.model = null; };
  }, [slot, turn, version]);

  useEffect(() => {
    const { camera, controls, model } = stage.current;
    if (!model) return;
    controls.target.copy(frame(camera, model, view));
    controls.update();
  }, [view, info]);

  const capture = () => {
    const { renderer, scene, camera, model } = stage.current;
    if (!model) return;
    const sheet = document.createElement("canvas");
    const source = renderer.domElement;
    sheet.width = source.width * VIEWS.length;
    sheet.height = source.height;
    VIEWS.forEach(([id], i) => {
      frame(camera, model, id);
      renderer.render(scene, camera);
      sheet.getContext("2d").drawImage(source, i * source.width, 0);
    });
    frame(camera, model, view);
    const link = document.createElement("a");
    link.download = `${slot}.png`;
    link.href = sheet.toDataURL("image/png");
    link.click();
  };

  const button = (active) => `rounded-lg px-3 py-1.5 text-xs ${active ? "bg-fuchsia-200 text-slate-950" : "bg-white/10 text-white/80"}`;
  return <div className="grid h-screen grid-rows-[auto_1fr] bg-[#090811] text-white lg:grid-cols-[1fr_300px] lg:grid-rows-1">
    <div className="relative min-h-[55vh]">
      <div ref={host} className="absolute inset-0" />
      <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">{VIEWS.map(([id, label]) => <button key={id} type="button" className={button(view === id)} onClick={() => setView(id)}>{label}</button>)}</div>
    </div>
    <aside className="space-y-4 overflow-y-auto border-l border-white/10 p-4 text-sm">
      <h1 className="text-base">Laboratório de modelos</h1>
      <div className="grid gap-2">{SLOTS.map(([id, label]) => <button key={id} type="button" className={button(slot === id)} onClick={() => setSlot(id)}>{label}</button>)}</div>
      {slot.startsWith("glb") && <input type="file" accept=".glb" aria-label="Arquivo GLB" className="w-full text-xs" onChange={(e) => { files.current[slot] = e.target.files[0]; setVersion((v) => v + 1); }} />}
      <label className="flex gap-2"><input type="checkbox" checked={moving} onChange={(e) => setMoving(e.target.checked)} /> Testar movimento</label>
      <div className="flex gap-2">
        <button type="button" className={button(false)} onClick={() => setTurn((t) => t + Math.PI / 2)}>Girar 90°</button>
        <button type="button" className={button(false)} onClick={capture}>Salvar capturas</button>
      </div>
      {status && <p className="text-xs text-white/60">{status}</p>}
      {info && <>
        <dl className="grid grid-cols-2 gap-1 text-xs text-white/70">
          {[["FPS", fps], ["Carga (ms)", info.loadMs], ["Triângulos", Math.round(info.triangulos)], ["Malhas", info.malhas], ["Ossos", info.ossos], ["Morphs", info.morphs], ["Texturas", info.texturas], ["Texturas (MB, est.)", info.texturasMB], ["Altura original", info.alturaOriginal], ["Animações", info.animacoes.length]].map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <details className="text-xs text-white/60"><summary>Ossos</summary><p className="break-words">{info.ossosNomes.join(", ")}</p></details>
      </>}
    </aside>
  </div>;
}
