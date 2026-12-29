import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Character } from "@/lib/localdb";
import { applyCustomization, normalizeCustomization } from "@/lib/avatarCustomization";
import { createCachedAvatarInstance } from "@/lib/avatarModelCache";
import { updateNpcClips } from "@/lib/npcClips";
import { createNavigation, AGENT_RADIUS } from "@/lib/npcSimulation/navigation";
import { setPath, stepAgent, turnToward } from "@/lib/npcSimulation/steering";
import { attachNpcSimulation, createNpcState, decideNpcActivity, updateNpcNeeds } from "@/lib/npcSimulation/manager";
import { loadSimulation } from "@/lib/npcSimulation/persistence";
import { urgentNeed } from "@/lib/npcSimulation/brain";
import { cancelInteraction, requestInteraction, tickInteraction } from "@/lib/npcSimulation/interactionFlow";
import { createPoser } from "@/lib/labPoses";
import { cruiseSpeed, shouldAbandon } from "@/lib/npcSimulation/behavior";
import { actionAcknowledgement, interpretPlayerIntent, mayRunAutonomy } from "@/lib/npcSimulation/playerIntent";
import { ACTIVITY_LABELS, affordancesFor } from "@/lib/npcSimulation/affordances";
import { NEED_KEYS } from "@/lib/npcSimulation/needs";
import { LAB_LAYOUT, LAB_TILE, LAB_OBJECTS, labChairs, labNavigationOptions, LAB_WALLS, LAB_TREES, LAB_RAMP, LAB_SPAWN, labDestinations, labHeightAt, LAB_DECOR, LAB_DOORS } from "@/lib/labWorld";

import { PROPS, doorFrame, labSurfaces } from "@/lib/labKit";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import LabSocialPanel from "@/components/LabSocialPanel";
import { cancelIntent, openIntent, tickAction } from "@/lib/npcSimulation/socialBrain";

const NEEDS = { hunger: "Fome (saciedade)", energy: "Energia", hygiene: "Higiene", social: "Socialização", fun: "Diversão", comfort: "Conforto" };
const TRAITS = { curiosity: "Curiosidade", activity: "Atividade", sociability: "Sociabilidade", organization: "Organização" };
const PHASES = { approach: "indo até o objeto", align: "alinhando", enter: "assumindo a postura", active: "em uso", exit: "levantando / encerrando" };
const LAYERS = { path: "Caminho e waypoints", blocked: "Células bloqueadas", free: "Áreas transitáveis", points: "Pontos de interação", radius: "Raio do corpo", labels: "Nomes dos objetos", shadows: "Sombras" };

// Cria o estado temporário: cópia do salvo; nada daqui é gravado.
function createPerson(character) {
  const person = { character, pos: { ...LAB_SPAWN }, path: [], activity: "idle", wait: 1, heading: 0, moveSpeed: 0, pathSeed: 7, random: Math.random, nextThink: 4 };
  attachNpcSimulation(person, structuredClone(createNpcState(character, loadSimulation())));
  person.visits = {}; person.target = { ...LAB_SPAWN };
  return person;
}

async function loadBody(person) {
  const { character } = person;
  const look = normalizeCustomization(character.avatar_customization, "production");
  let gltf, ara = null;
  if (look.modelId.startsWith("ara3d-")) {
    ara = await createCachedAvatarInstance(look.modelId, look, character.name);
    gltf = { scene: ara.scene, animations: ara.animations };
  } else {
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    const { MeshoptDecoder } = await import("three/addons/libs/meshopt_decoder.module.js");
    gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/models/map-avatar-rigged.glb");
    applyCustomization(gltf.scene, look, "production");
  }
  const model = gltf.scene;
  model.traverse((o) => { o.frustumCulled = false; }); model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const scale = 1.78 / (bounds.getSize(new THREE.Vector3()).y || 1.78) * look.scale;
  const root = new THREE.Group(); root.add(model);
  root.scale.set(scale * look.body.width, scale * look.body.height, scale * look.body.depth);
  const mixer = new THREE.AnimationMixer(model);
  const action = (re) => { const clip = gltf.animations.find((c) => re.test(c.name)); return clip ? mixer.clipAction(clip) : null; };
  Object.assign(person, { mixer, idleAction: action(/idle|rest|stand/i), walkAction: action(/walk/i), runAction: action(/run/i) });
  person.currentAction = person.idleAction; person.idleAction?.play();
  const lift = -bounds.min.y * scale * look.body.height;
  root.position.y = lift; root.updateMatrixWorld(true);
  const poser = createPoser(model);
  if (!poser.complete) console.warn("Rig incompleto: poses de sentar/usar indisponíveis.");
  return { root, ara, lift, poser, hip: poser.hipHeight(lift) };
}

export default function Laboratorio() {
  const mount = useRef(null);
  const api = useRef(null);
  const [character, setCharacter] = useState(undefined);
  const [run, setRun] = useState(0);
  const [view, setView] = useState(null);
  const [error, setError] = useState("");
  const [ui, setUi] = useState({ autonomy: true, paused: false, speed: 1, follow: false, running: false, path: false, shadows: true });
  const uiRef = useRef(ui); uiRef.current = ui;
  const [order, setOrder] = useState("");
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(true);

  useEffect(() => { Character.list().then((list) => setCharacter(list[0] || null)).catch(() => setError("Não foi possível ler o personagem.")); }, []);

  useEffect(() => {
    if (!character) return undefined;
    const host = mount.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" }); }
    catch { setError("Este navegador não conseguiu abrir o 3D (WebGL)."); return undefined; }
    renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; host.appendChild(renderer.domElement);
    let dead = false, frame = 0, body = null;
    const scene = new THREE.Scene(); scene.background = new THREE.Color("#bcd3d8");
    const camera = new THREE.PerspectiveCamera(50, 1, .1, 200); camera.position.set(22, 30, 52);
    const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(22, 0, 16); controls.maxPolarAngle = 1.45;
    const hemi = new THREE.HemisphereLight("#eaf4ff", "#5b6656", 1.6), sun = new THREE.DirectionalLight("#ffe3bd", 1.8);
    sun.position.set(12, 30, 30); sun.target.position.set(22, 0, 17); scene.add(hemi, sun, sun.target);
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 90 });
    const names = new THREE.Group(); scene.add(names);
    // Reflexo de ambiente: sem ele os materiais PBR dos móveis ficam quase pretos.
    const pmrem = new THREE.PMREMGenerator(renderer), environment = pmrem.fromScene(new RoomEnvironment(), .04);
    scene.environment = environment.texture; scene.environmentIntensity = .55; pmrem.dispose(); hemi.intensity = .9;

    const materials = new Map();
    const mat = (color) => materials.get(color) || materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .85 })).get(color);
    const box = (x, y, z, w, h, d, color, parent = scene) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)); m.position.set(x, y, z); parent.add(m); return m; };
    const label = (text, x, y, z, width = 1.8) => {
      const c = document.createElement("canvas"); c.width = 320; c.height = 64; const g = c.getContext("2d");
      g.fillStyle = "#123c3a"; g.fillRect(0, 0, 320, 64); g.fillStyle = "#fff"; g.font = "600 28px sans-serif"; g.textAlign = "center"; g.fillText(text, 160, 42, 300);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); s.position.set(x, y, z); s.scale.set(width, width / 5, 1); names.add(s);
    };
    const floor = { g: "#6f9461", s: "#cfc9bb", r: "#484b50" };
    const floors = LAB_LAYOUT.flatMap((row, r) => [...row].map((t, c) => box((c + .5) * LAB_TILE, -.1, (r + .5) * LAB_TILE, LAB_TILE, .2, LAB_TILE, floor[t])));
    floors.forEach((m) => { m.receiveShadow = true; });
    const walls = LAB_WALLS.map((w) => { const m = box(w.x, w.h / 2, w.z, w.w, w.h, w.d, w.color); m.castShadow = true; m.receiveShadow = true; return m; });
    const houseFloor = new THREE.Mesh(new THREE.PlaneGeometry(19, 13).rotateX(-Math.PI / 2), mat("#8a6a4c"));
    houseFloor.position.set(10, .004, 7); houseFloor.receiveShadow = true; scene.add(houseFloor);
    labSurfaces().then((s) => { if (dead) return; walls.forEach((w) => { w.material = s.wall; }); houseFloor.material = s.floor; }).catch(() => {});

    // Caixa provisória até o modelo do jogo carregar (e se ele falhar).
    const failed = [];
    const place = (model, x, z, yaw = 0, fallback = null) => {
      if (!model) return;
      PROPS[model]().then((prop) => {
        if (dead) return;
        const holder = new THREE.Group(); holder.add(prop);
        if (model !== "kitchen") { holder.position.set(x, labHeightAt(x, z), z); holder.rotation.y = yaw; }
        scene.add(holder); fallback?.removeFromParent();
      }).catch((e) => { console.warn(`Peça ${model} não carregou`, e); failed.push(model); });
    };
    LAB_OBJECTS.forEach((o) => {
      place(o.model, o.x, o.z, 0, box(o.x, o.h / 2, o.z, o.w, o.h, o.d, o.color));
      label(o.name, o.x, o.h + .7, o.z, 1.6);
    });
    // Cadeiras usadas: a frente do modelo (+z) acompanha a direção de quem senta.
    labChairs().forEach((c) => place(c.model, c.x, c.z, c.yaw));
    LAB_DECOR.forEach((p) => place(p.model, p.x, p.z, p.yaw));
    LAB_DOORS.forEach((d) => doorFrame(d.width).then((frame) => { if (dead) return; frame.position.set(d.x, 0, d.z); frame.rotation.y = d.yaw; scene.add(frame); }).catch(() => {}));
    const book = box(0, -5, 0, .34, .24, .03, "#2f5d8a");
    LAB_TREES.forEach((t) => { box(t.x, 1, t.z, .35, 2, .35, "#6b4a32"); const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), mat("#47704a")); top.position.set(t.x, 2.6, t.z); scene.add(top); });
    const { x0, x1, z0, z1, height } = LAB_RAMP, zc = (z0 + z1) / 2, depth = z1 - z0;
    box((x0 + x1) / 2, height - .06, zc, x1 - x0 - 6, .12, depth, "#b98d5f");
    for (const [x, sign] of [[x0 + 1.5, 1], [x1 - 1.5, -1]]) box(x, height / 2 - .06, zc, Math.hypot(3, height), .12, depth, "#d0a472").rotation.z = sign * Math.atan2(height, 3);
    [["Residência", 10, 14], ["Trabalho e lazer", 33, 5], ["Convivência", 33, 12], ["Mobilidade", 11, 24], ["Observação", 28, 26]].forEach(([t, x, z]) => label(t, x, 3.2, z, 4));

    const nav = createNavigation(labNavigationOptions());
    const destinations = labDestinations(nav);
    const person = createPerson(character);
    let hour = 9, message = "";
    const ctx = { nav, reservations: new Map() };

    // Camadas de diagnóstico
    const layers = Object.fromEntries(Object.keys(LAYERS).map((k) => { const g = new THREE.Group(); scene.add(g); return [k, g]; }));
    const cells = { free: [], blocked: [] };
    for (let z = .25; z < nav.depth; z += .5) for (let x = .25; x < nav.width; x += .5) cells[nav.isFree(x, z) ? "free" : "blocked"].push([x, z]);
    const plane = new THREE.PlaneGeometry(.4, .4).rotateX(-Math.PI / 2), matrix = new THREE.Matrix4();
    for (const [key, color] of [["free", "#27d17f"], ["blocked", "#ff4d5e"]]) {
      const mesh = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .45 }), cells[key].length);
      cells[key].forEach(([x, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, labHeightAt(x, z) + .03, z)));
      layers[key].add(mesh);
    }
    destinations.forEach((d) => box(d.x, .08, d.z, .3, .08, .3, "#ffd23f", layers.points));
    const lineMat = new THREE.LineBasicMaterial({ color: "#7b2cff" }), dotMat = new THREE.PointsMaterial({ color: "#7b2cff", size: .3 });
    const pathGeo = new THREE.BufferGeometry();
    layers.path.add(new THREE.Line(pathGeo, lineMat), new THREE.Points(pathGeo, dotMat));
    const goal = box(0, 0, 0, .25, 1.2, .25, "#ff7a00", layers.path);
    const ring = new THREE.Mesh(new THREE.RingGeometry(AGENT_RADIUS - .04, AGENT_RADIUS + .04, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000" }));
    layers.radius.add(ring);

    // Toda ordem espera o personagem se levantar antes de começar.
    const after = (fn) => { message = ""; cancelInteraction(person, ctx, fn); };
    const stop = (command = null) => after(() => { person.command = command; person.target = { ...person.pos }; });
    const go = (to, command) => after(() => {
      const path = nav.findPath(person.pos, to);
      if (!path.length) { message = "Não há caminho até esse ponto."; person.command = null; return; }
      person.command = command; person.target = { x: to.x, z: to.z }; person.activity = "walk"; setPath(person, path);
    });
    const perform = (destination, id) => {
      const result = requestInteraction(person, destination, id, ctx);
      message = result.message || "";
      if (result.ok) person.command = { type: "go_to" };
      return result.ok;
    };
    api.current = {
      stop: () => { cancelIntent(person, "interrompida pelo painel"); stop(); },
      wait: () => { cancelIntent(person, "o jogador mandou esperar"); stop({ type: "wait" }); },
      follow: () => { cancelIntent(person, "o jogador mandou seguir"); stop({ type: "follow" }); },
      perform: (d, id) => { cancelIntent(person, "outra atividade solicitada"); return perform(d, id); },
      need: (k, v) => { person.needs = { ...person.needs, [k]: v }; person.simulation.needs = person.needs; },
      trait: (k, v) => { person.personality = { ...person.personality, [k]: v }; },
      hour: (v) => { hour = v; },
      order: (text) => {
        const intent = interpretPlayerIntent(text);
        if (!intent) return "Não reconheci uma ordem nessa frase.";
        cancelIntent(person, "nova ordem");
        let ok = true;
        const find = (kind) => destinations.find((d) => d.buildingKind === kind && (kind !== "home" || d.actions.includes("sleep")));
        if (intent.type === "follow") api.current.follow();
        else if (intent.type === "wait") api.current.wait();
        else if (["stop_follow", "resume_routine", "stand"].includes(intent.type)) stop();
        else if (intent.type === "go_home") ok = perform(find("home"), "sleep");
        else {
          const d = intent.type === "sit_together" ? find("park") : find(intent.destination);
          ok = Boolean(d) && perform(d, affordancesFor(d)[0].id);
        }
        return actionAcknowledgement(intent, { ok }, character.name);
      },
    };

    const env = { nav, ctx, destinations, hour: () => hour, playerPos: () => controls.target };
    api.current.social = { person, env, approach: () => { const to = nav.nearestFree(controls.target); if (to && !person.interaction && !person.command) go(to, { type: "go_to" }); } };

    // Clique curto no chão define o destino; arrastar gira a câmera.
    const ray = new THREE.Raycaster(); let down = null;
    const onDown = (e) => { down = [e.clientX, e.clientY]; };
    const onUp = (e) => {
      if (!down || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
      const hit = ray.intersectObjects(floors)[0];
      if (hit) cancelIntent(person, "destino escolhido no chão"), go(nav.nearestFree(hit.point) || hit.point, { type: "go_to" });
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    const resize = () => { const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();

    loadBody(person).then((loaded) => {
      if (dead) { loaded.ara?.release(); return; }
      body = loaded; body.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); scene.add(body.root);
    }).catch((e) => setError(`Falha ao carregar o avatar: ${e.message}`));

    const simulate = (dt) => {
      const gameHours = dt * 24 / 900;
      hour = (hour + gameHours) % 24;
      updateNpcNeeds(person, gameHours);
      const { autonomy, running } = uiRef.current;
      person.nextThink -= dt; person.wait -= dt;
      if (autonomy && person.nextThink <= 0) { person.nextThink = 5; if (person.interaction?.phase === "active" && shouldAbandon(person, hour)) stop(); }
      const reserved = openIntent(person) && person.socialRun.status !== "suspended";
      if (autonomy && !reserved && !person.interaction && person.activity === "idle" && person.wait <= 0 && mayRunAutonomy({ command: person.command, urgentNeed: urgentNeed(person), playerConversationActive: person.playerConversationActive })) {
        const free = destinations.filter((d) => !ctx.reservations.has(d.use.key || d.slotId));
        // A Utility AI escolhe; a execução passa pelo mesmo fluxo do painel.
        if (decideNpcActivity(person, free, [person], hour, (a, b) => nav.findPath(a, b))) {
          const { action, place } = person.interaction;
          person.interaction = null; person.activity = "idle"; setPath(person, []);
          const result = requestInteraction(person, destinations.find((d) => d.buildingId === place), action, ctx);
          message = result.message || "";
        } else person.wait = 4;
      }
      // "Seguir" acompanha o ponto para onde a câmera olha.
      if (person.command?.type === "follow" && (person.followIn = (person.followIn || 0) - dt) <= 0) {
        person.followIn = 1;
        const to = nav.nearestFree(controls.target);
        if (to && Math.hypot(to.x - person.pos.x, to.z - person.pos.z) > 2) go(to, person.command);
      }
      if (!person.interaction?.phase || person.interaction.phase === "approach") {
        let result = stepAgent(person, dt, { nav, cruise: running ? 2.8 : cruiseSpeed(person, hour) });
        if (result === "repath") { setPath(person, nav.findPath(person.pos, person.target), { recovering: true }); if (!person.path.length) result = "failed"; }
        if (result === "failed") { stop(); message = "Destino inacessível."; }
        if (!person.interaction && person.activity === "walk" && !person.path.length) { person.activity = "idle"; person.wait = 3; if (person.command?.type === "go_to") person.command = null; }
      }
      const failure = tickInteraction(person, dt, gameHours * 60, ctx);
      const social = tickAction(person, env);
      if (social) (person.socialEvents ||= []).push(social);
      // Em conversa e parado, o NPC olha para o jogador.
      if (person.playerConversationActive && !person.interaction && person.activity === "idle") turnToward(person, Math.atan2(controls.target.x - person.pos.x, controls.target.z - person.pos.z), dt, 4);
      if (failure) { message = failure.message; person.command = null; }
      else if (!person.interaction && !person.pending && person.command?.type === "go_to" && person.activity === "idle") person.command = null;
    };

    let last = performance.now(), report = 0;
    const loop = (now) => {
      frame = requestAnimationFrame(loop);
      const real = Math.min(.05, (now - last) / 1000); last = now;
      const { paused, speed, follow } = uiRef.current;
      // Passos curtos mantêm o pathfinding estável em velocidade alta.
      if (!paused) for (let i = 0; i < Math.ceil(speed); i++) simulate(real * speed / Math.ceil(speed));
      const i = person.interaction, spec = i?.spec, blend = i?.blend || 0;
      const walking = !blend && person.moveSpeed > .1, y = labHeightAt(person.pos.x, person.pos.z);
      body?.poser.restore();
      updateNpcClips(person, walking);
      const animDt = paused ? 0 : real * speed;
      person.mixer?.update(animDt); body?.ara?.update(animDt);
      book.position.y = -5;
      if (body) {
        const lie = spec?.posture === "lie" ? blend : 0;
        const drop = spec?.posture === "sit" ? (spec.height + .09 - body.hip - body.lift) * blend : 0;
        body.root.position.set(person.pos.x, body.lift + y + drop + lie * spec?.height || body.lift + y + drop, person.pos.z);
        body.root.rotation.set(-Math.PI / 2 * lie, person.heading, 0, "YXZ");
        if (spec) body.poser.apply(spec.posture, spec.pose, blend, person.heading, now / 1000);
        if (spec?.pose === "read" && blend > .9) { book.position.set(person.pos.x + Math.sin(person.heading) * .42, body.lift + 1.2, person.pos.z + Math.cos(person.heading) * .42); book.rotation.set(-.5, person.heading, 0, "YXZ"); }
      }
      for (const k of Object.keys(layers)) layers[k].visible = Boolean(uiRef.current[k]);
      names.visible = Boolean(uiRef.current.labels); sun.castShadow = Boolean(uiRef.current.shadows);
      ring.position.set(person.pos.x, y + .05, person.pos.z);
      hemi.intensity = hour > 6 && hour < 19 ? 1.6 : .6; sun.intensity = hour > 6 && hour < 19 ? 1.8 : .15;
      scene.background.set(hour > 6 && hour < 19 ? "#bcd3d8" : "#18243a");
      if (follow) { const move = new THREE.Vector3(person.pos.x, 1, person.pos.z).sub(controls.target); controls.target.add(move); camera.position.add(move); }
      controls.update();
      if (now - report > 300) {
        report = now;
        pathGeo.dispose(); pathGeo.setFromPoints([person.pos, ...person.path].map((p) => new THREE.Vector3(p.x, labHeightAt(p.x, p.z) + .15, p.z)));
        goal.position.set(person.target.x, .6, person.target.z);
        const [priority] = NEED_KEYS.map((k) => [k, person.needs[k]]).sort((a, b) => a[1] - b[1]);
        const i = person.interaction;
        setView({
          hour, needs: { ...person.needs }, personality: { ...person.personality }, destinations,
          info: {
            Atividade: i?.phase === "active" ? ACTIVITY_LABELS[i.action] : person.activity === "walk" ? "caminhando" : i ? PHASES[i.phase] : "parado",
            Aviso: message || "nenhum",
            Destino: `${person.target.x.toFixed(1)}, ${person.target.z.toFixed(1)}`,
            Navegação: (person.path.length ? `${person.path.length} waypoints` : "sem rota"),
            Prioridade: NEEDS[priority[0]],
            Motivo: person.command ? `ordem do jogador (${person.command.type})` : person.decision ? `${ACTIVITY_LABELS[person.decision.chosen]}: ${person.decision.reason}, nota ${person.decision.score.toFixed(2)}` : "nenhuma decisão ainda",
            Objeto: i ? `${PHASES[i.phase]}: ${ACTIVITY_LABELS[i.action]}, faltam ${Math.ceil(i.remaining)} min` : "nenhum",
          },
        });
      }
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      dead = true; cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); body?.ara?.release();
      if (body) scene.remove(body.root);
      scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
      environment.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [character, run]);

  const toggle = (key, text) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={Boolean(ui[key])} onChange={(e) => setUi((u) => ({ ...u, [key]: e.target.checked }))} />{text}</label>;
  const slider = (key, text, value, set, max = 100, step = 1) => <label key={key} className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-2">{text}<input type="range" className="min-w-0" min="0" max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} /><span className="text-right tabular-nums">{Math.round(value)}</span></label>;
  const button = "rounded border border-teal-200/30 px-2 py-1 hover:bg-teal-200/10";
  const section = (title, children, initial = false) => <details open={initial} className="border-t border-white/10 py-2"><summary className="cursor-pointer font-semibold">{title}</summary><div className="mt-2 space-y-1.5">{children}</div></details>;

  return (
    <main className="fixed inset-0 bg-[#0d2423] text-white">
      <div ref={mount} className="absolute inset-0" />
      <header className="absolute left-3 top-3 flex gap-2 text-sm">
        <Link to="/" className="rounded bg-[#123c3a] px-3 py-2">Voltar</Link>
        <button className="rounded bg-[#123c3a] px-3 py-2" onClick={() => setOpen((o) => !o)}>{open ? "Ocultar painel" : "Mostrar painel"}</button>
      </header>
      {view && character && <LabSocialPanel key={`${character.id}:${run}`} character={character} lab={api} />}
      {(error || character === null) && <p className="absolute bottom-3 left-3 rounded bg-rose-900 p-3 text-sm">{error || "Crie um personagem no editor para usar o laboratório."}</p>}
      {open && view && (
        <aside className="absolute inset-x-0 bottom-0 max-h-[45%] overflow-y-auto bg-[#0d2423]/95 p-3 text-xs sm:inset-y-0 sm:left-auto sm:w-80 sm:max-h-none">
          <h1 className="mb-2 text-base font-semibold">Laboratório: {character.name}</h1>
          <dl className="mb-2 grid grid-cols-[6rem_1fr] gap-x-2 gap-y-1">{Object.entries(view.info).map(([k, v]) => <React.Fragment key={k}><dt className="text-teal-200">{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
          {section("Personagem", <>
            {toggle("autonomy", "Autonomia")}{toggle("running", "Correr")}{toggle("follow", "Câmera acompanha")}
            <p>Clique no chão para definir o destino.</p>
            <select className="w-full rounded bg-[#123c3a] p-1" value="" onChange={(e) => { const [i, id] = e.target.value.split("|"); api.current.perform(view.destinations[i], id); }}>
              <option value="">Solicitar atividade…</option>
              {view.destinations.flatMap((d, i) => affordancesFor(d).map((a) => <option key={`${i}|${a.id}`} value={`${i}|${a.id}`}>{d.name}: {ACTIVITY_LABELS[a.id]}</option>))}
            </select>
            <div className="flex gap-2"><button className={button} onClick={() => api.current.stop()}>Interromper</button><button className={button} onClick={() => api.current.wait()}>Esperar</button><button className={button} onClick={() => api.current.follow()}>Seguir câmera</button></div>
            <div className="flex gap-2"><input className="min-w-0 flex-1 rounded bg-[#123c3a] p-1" placeholder="Ordem: me espere" value={order} onChange={(e) => setOrder(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") setReply(api.current.order(order)); }} /><button className={button} onClick={() => setReply(api.current.order(order))}>Enviar</button></div>
            {reply && <p>{reply}</p>}
          </>, true)}
          {section("Necessidades (100 = satisfeita)", Object.entries(NEEDS).map(([k, t]) => slider(k, t, view.needs[k], (v) => api.current.need(k, v))))}
          {section("Personalidade", Object.entries(TRAITS).map(([k, t]) => slider(k, t, view.personality[k], (v) => api.current.trait(k, v))))}
          {section("Simulação", <>
            {slider("hour", "Hora", view.hour, (v) => api.current.hour(v), 23.9, .1)}
            {toggle("paused", "Pausar relógio")}
            <div className="flex gap-2">{[.5, 1, 2, 4, 8].map((s) => <button key={s} className={`${button} ${ui.speed === s ? "bg-teal-200/25" : ""}`} onClick={() => setUi((u) => ({ ...u, speed: s }))}>{s}×</button>)}</div>
            <button className={button} onClick={() => { setView(null); setReply(""); setRun((n) => n + 1); }}>Reiniciar simulação</button>
          </>)}
          {section("Visualizações", Object.entries(LAYERS).map(([k, t]) => toggle(k, t)))}
        </aside>
      )}
    </main>
  );
}
