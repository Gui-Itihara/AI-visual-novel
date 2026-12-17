import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { ArrowLeft } from "lucide-react";
import { Character } from "@/lib/localdb";
import { LAYOUT, CELL, ROOM_NAMES, isWall, findCell } from "@/lib/mapLayout";

const EYE = 1.55;
const SPEED = 3.2; // m/s
const TURN = 2.2; // rad/s
const RADIUS = 0.35;
const REACH = 2.6;
const SAVE_KEY = "vn_map_pos";

function canvasTexture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nameTag(name) {
  const tex = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = "rgba(10,8,20,0.8)";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff";
    g.font = "600 30px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(name, w / 2, h / 2, w - 16);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  sprite.scale.set(0.8, 0.2, 1);
  return sprite;
}

// Usado quando o personagem não tem imagem ou ela não carrega.
const silhouette = (name) =>
  canvasTexture(256, 512, (g) => {
    g.fillStyle = "#6366f1";
    g.beginPath();
    g.arc(128, 120, 72, 0, Math.PI * 2);
    g.fill();
    g.fillRect(48, 205, 160, 307);
    g.fillStyle = "#fff";
    g.font = "700 72px sans-serif";
    g.textAlign = "center";
    g.fillText((name || "?")[0].toUpperCase(), 128, 145);
  });

const loadSaved = () => {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY));
    if (s && !isWall(s.x, s.z) && Number.isFinite(s.yaw)) return s;
  } catch { /* sem posição salva */ }
  return { ...findCell("P"), yaw: 0 };
};

// Há parede entre os dois pontos?
const blocked = (a, b) => {
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    if (isWall(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return true;
  }
  return false;
};

export default function Mapa() {
  const navigate = useNavigate();
  const mountRef = useRef(null);
  const miniRef = useRef(null);
  const nearRef = useRef(null);
  const [characters, setCharacters] = useState(null);
  const [near, setNear] = useState(null);
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Character.list().then(setCharacters);
  }, []);

  const talk = () => {
    if (nearRef.current) navigate(`/novel?id=${nearRef.current.id}&from=mapa`);
  };

  useEffect(() => {
    if (!characters) return undefined;
    const mount = mountRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
    } catch {
      setError("Este navegador não conseguiu abrir o 3D (WebGL).");
      return undefined;
    }
    renderer.setPixelRatio(1);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1a1530");
    scene.fog = new THREE.Fog("#1a1530", 8, 28);
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 60);
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(3, 8, 5);
    scene.add(sun);

    const cols = LAYOUT[0].length;
    const rows = LAYOUT.length;
    const width = cols * CELL;
    const depth = rows * CELL;

    const floorTex = canvasTexture(64, 64, (g) => {
      g.fillStyle = "#4b4468";
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = "#3a3455";
      g.fillRect(0, 0, 32, 32);
      g.fillRect(32, 32, 32, 32);
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(cols, rows);
    const flat = (material, y, rx) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
      mesh.rotation.x = rx;
      mesh.position.set(width / 2, y, depth / 2);
      scene.add(mesh);
    };
    flat(new THREE.MeshLambertMaterial({ map: floorTex }), 0, -Math.PI / 2);
    flat(new THREE.MeshLambertMaterial({ color: "#2a2444" }), 3, Math.PI / 2);

    const wallTex = canvasTexture(128, 192, (g) => {
      g.fillStyle = "#b9aed6";
      g.fillRect(0, 0, 128, 192);
      g.fillStyle = "#5b3f6e";
      g.fillRect(0, 122, 128, 70);
      g.fillStyle = "#e8c468";
      g.fillRect(0, 118, 128, 6);
      g.fillStyle = "rgba(0,0,0,0.15)";
      g.fillRect(0, 0, 3, 192);
    });
    const walls = [];
    LAYOUT.forEach((line, row) =>
      [...line].forEach((ch, col) => ch === "#" && walls.push([col, row])),
    );
    // Todas as paredes numa única chamada de desenho: leve para GPU integrada.
    const wallMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(CELL, 3, CELL),
      new THREE.MeshLambertMaterial({ map: wallTex }),
      walls.length,
    );
    const matrix = new THREE.Matrix4();
    walls.forEach(([col, row], i) =>
      wallMesh.setMatrixAt(i, matrix.makeTranslation((col + 0.5) * CELL, 1.5, (row + 0.5) * CELL)),
    );
    scene.add(wallMesh);

    let disposed = false;
    const loader = new THREE.TextureLoader();
    const people = characters
      .map((c, i) => ({ character: c, pos: findCell(String(i + 1)) }))
      .filter((p) => p.pos);

    for (const { character, pos } of people) {
      const material = new THREE.SpriteMaterial({ alphaTest: 0.1 });
      const body = new THREE.Sprite(material);
      body.center.set(0.5, 0);
      body.position.set(pos.x, 0, pos.z);
      body.visible = false;
      const show = (tex) => {
        if (disposed) { tex.dispose(); return; }
        const aspect = tex.image.width / tex.image.height || 0.6;
        const height = 1.85;
        body.scale.set(Math.min(height * aspect, 1.7), Math.min(height, 1.7 / aspect), 1);
        material.map = tex;
        material.needsUpdate = true;
        body.visible = true;
      };
      const fallback = () => show(silhouette(character.name));
      if (character.avatar_url) {
        loader.load(
          character.avatar_url,
          (tex) => { tex.colorSpace = THREE.SRGBColorSpace; show(tex); },
          undefined,
          fallback,
        );
      } else {
        fallback();
      }
      const tag = nameTag(character.name);
      tag.position.set(pos.x, 2.08, pos.z);
      scene.add(body, tag);
    }

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = mount;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const player = loadSaved();
    const keys = new Set();
    let dragX = null;

    const free = (x, z) =>
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([dx, dz]) => !isWall(x + dx * RADIUS, z + dz * RADIUS)) &&
      people.every((p) => Math.hypot(x - p.pos.x, z - p.pos.z) > 1.3);

    const onKeyDown = (e) => {
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code === "KeyE" && !e.repeat) talk();
      keys.add(e.code);
    };
    const onKeyUp = (e) => keys.delete(e.code);
    const onBlur = () => { keys.clear(); dragX = null; };
    const onDown = (e) => { dragX = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); };
    const onMove = (e) => {
      if (dragX === null) return;
      player.yaw -= (e.clientX - dragX) * 0.005;
      dragX = e.clientX;
    };
    const onUp = () => { dragX = null; };
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    const el = renderer.domElement;
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);

    const mini = miniRef.current.getContext("2d");
    const drawMini = () => {
      const s = 8;
      mini.clearRect(0, 0, cols * s, rows * s);
      LAYOUT.forEach((line, row) =>
        [...line].forEach((ch, col) => {
          mini.fillStyle = ch === "#" ? "#8b83ad" : "rgba(10,8,20,0.7)";
          mini.fillRect(col * s, row * s, s, s);
        }),
      );
      const dot = (x, z, color) => {
        mini.fillStyle = color;
        mini.beginPath();
        mini.arc((x / CELL) * s, (z / CELL) * s, 3, 0, Math.PI * 2);
        mini.fill();
      };
      people.forEach((p) => dot(p.pos.x, p.pos.z, "#f0abfc"));
      dot(player.x, player.z, "#fff");
      mini.strokeStyle = "#fff";
      mini.beginPath();
      mini.moveTo((player.x / CELL) * s, (player.z / CELL) * s);
      mini.lineTo((player.x / CELL) * s - Math.sin(player.yaw) * 9, (player.z / CELL) * s - Math.cos(player.yaw) * 9);
      mini.stroke();
    };

    const axis = (a, b, c, d) => (keys.has(a) || keys.has(b) ? 1 : 0) - (keys.has(c) || keys.has(d) ? 1 : 0);
    const clock = new THREE.Clock();
    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      player.yaw += axis("ArrowLeft", "ArrowLeft", "ArrowRight", "ArrowRight") * TURN * dt;
      const forward = axis("KeyW", "ArrowUp", "KeyS", "ArrowDown");
      const side = axis("KeyD", "KeyD", "KeyA", "KeyA");
      const len = Math.hypot(forward, side) || 1;
      const step = (SPEED * dt) / len;
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      const dx = (-sin * forward + cos * side) * step;
      const dz = (-cos * forward - sin * side) * step;
      // Um eixo de cada vez, para deslizar ao longo das paredes.
      if (free(player.x + dx, player.z)) player.x += dx;
      if (free(player.x, player.z + dz)) player.z += dz;

      camera.position.set(player.x, EYE, player.z);
      camera.rotation.set(0, player.yaw, 0);

      // Personagem mais próximo que está à frente e visível.
      let best = null;
      let bestDist = REACH;
      for (const p of people) {
        const vx = p.pos.x - player.x;
        const vz = p.pos.z - player.z;
        const d = Math.hypot(vx, vz);
        const facing = (-Math.sin(player.yaw) * vx - Math.cos(player.yaw) * vz) / d;
        if (d < bestDist && facing > 0.6 && !blocked(player, p.pos)) {
          best = p.character;
          bestDist = d;
        }
      }
      if (best?.id !== nearRef.current?.id) {
        nearRef.current = best;
        setNear(best);
      }
      const col = Math.floor(player.x / CELL);
      const row = Math.floor(player.z / CELL);
      const found = ROOM_NAMES.find(([c0, c1, r0, r1]) => col >= c0 && col <= c1 && row >= r0 && row <= r1);
      if (found) setRoom(found[4]);

      drawMini();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      try {
        sessionStorage.setItem(SAVE_KEY, JSON.stringify(player));
      } catch { /* armazenamento bloqueado */ }
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      nearRef.current = null;
    };
  }, [characters]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#1a1530] text-white select-none">
      <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <Link to="/" className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-sm text-white/70 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Galeria
      </Link>
      <div className="pointer-events-none absolute right-5 top-5 flex flex-col items-end gap-2">
        <canvas ref={miniRef} width={LAYOUT[0].length * 8} height={LAYOUT.length * 8} className="rounded-lg" />
        <span className="rounded-full bg-black/50 px-3 py-1 text-xs text-white/70">{room}</span>
      </div>
      <p className="pointer-events-none absolute bottom-5 left-5 rounded-2xl bg-black/50 px-4 py-2 text-xs text-white/60">
        W A S D para andar · arraste o mouse ou use ← → para olhar · E para conversar
      </p>
      {near && (
        <button onClick={talk} className="absolute bottom-20 left-1/2 -translate-x-1/2 rounded-full bg-white px-6 py-3 text-sm font-medium text-slate-900">
          E · Conversar com {near.name}
        </button>
      )}
      {(error || characters?.length === 0) && (
        <p className="absolute left-1/2 top-20 -translate-x-1/2 rounded-2xl bg-black/70 px-5 py-3 text-sm">
          {error || <>Nenhum personagem no mapa. <Link to="/editor" className="underline">Criar o primeiro</Link></>}
        </p>
      )}
    </div>
  );
}
