import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

function makeFaceGeometry(data) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setIndex(data.indices);
  geometry.computeVertexNormals();
  return {
    geometry,
    base: new Float32Array(data.positions),
    mouthDelta: new Float32Array(data.mouthOpenDelta),
    neutralFrames: data.framesUsed,
    openFrames: data.openExpressionFramesUsed,
  };
}

function makeTorsoGeometry() {
  const rings = [
    [-2.08, 0.78, 0.29, 1.00], [-1.96, 0.95, 0.34, 0.985], [-1.76, 1.16, 0.40, 0.95],
    [-1.57, 1.08, 0.39, 0.91], [-1.40, 0.78, 0.33, 0.86], [-1.28, 0.48, 0.28, 0.82],
    [-1.20, 0.31, 0.25, 0.79], [-1.00, 0.28, 0.23, 0.75], [-0.78, 0.27, 0.23, 0.72],
    [-0.58, 0.27, 0.23, 0.70],
  ];
  const segments = 64, positions = [], uvs = [], indices = [];
  for (const [y, rx, rz, imageY] of rings) {
    for (let i = 0; i <= segments; i++) {
      const a = i / segments * Math.PI * 2;
      const x = Math.cos(a) * rx;
      positions.push(x, y, -0.32 + Math.sin(a) * rz);
      // Project the source portrait's neck, necklace, and shoulders onto the
      // continuous bust surface so this area is not a plastic placeholder.
      uvs.push(0.5 + x / 2.35, 1 - imageY);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < segments; i++) {
    const a = r * (segments + 1) + i, b = a + segments + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function makeHairGeometry() {
  const cols = 64, rows = 38, positions = [], uv = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const imageX = 0.08 + u * 0.84;
      const x = (imageX - 0.5) * 2.35;
      const temple = Math.min(1, Math.abs((imageX - 0.5) / 0.42));
      const hairlineY = 0.285 + 0.075 * Math.pow(temple, 1.4);
      const imageY = 0.035 + v * (hairlineY - 0.035);
      // Curved crown follows the source hairline without a flat, clamped edge.
      const y = 0.77 + (0.283 - imageY) * 2.2;
      const dome = Math.max(0, 1 - (x / 0.88) ** 2 - ((y - 0.32) / 0.98) ** 2);
      const z = 0.035 + 0.46 * Math.sqrt(dome);
      positions.push(x, y, z);
      uv.push(imageX, 1 - imageY);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export default function FaceMesh3D({ src, yaw = 0, pitch = 0, mouth = 0 }) {
  const hostRef = useRef(null);
  const modelRef = useRef(null);
  const [status, setStatus] = useState("Preparando modelo 3D...");

  useEffect(() => {
    let alive = true, renderer, raf = 0, observer;
    const host = hostRef.current;
    (async () => {
      const response = await fetch("/models/video-face-mesh.json");
      if (!response.ok) throw new Error("Nao foi possivel carregar a malha dos videos.");
      const faceData = makeFaceGeometry(await response.json());
      if (!alive) { faceData.geometry.dispose(); return; }

      const scene = new THREE.Scene();
      scene.background = new THREE.Color("#171622");
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
      camera.position.set(0, 0.1, 7);
      camera.lookAt(0, -0.15, 0);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
      host.appendChild(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x57464b, 2));
      const key = new THREE.DirectionalLight(0xffe5d2, 2.4);
      key.position.set(-2, 3, 5);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xb6c8ff, 0.8);
      fill.position.set(3, 1, -2);
      scene.add(fill);

      const rig = new THREE.Group();
      scene.add(rig);
      const head = new THREE.Group();
      rig.add(head);
      const skin = new THREE.MeshStandardMaterial({ color: 0xe8c2b2, roughness: 0.83 });
      const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 32), skin);
      skull.scale.set(0.70, 0.98, 0.47);
      skull.position.set(0, 0.02, -0.22);
      head.add(skull);
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x927148, roughness: 0.94, side: THREE.DoubleSide });
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      hairCap.scale.set(0.78, 1.10, 0.44);
      hairCap.position.set(0, 0.10, -0.43);
      hairCap.visible = false;
      head.add(hairCap);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), skin);
        ear.scale.set(0.105, 0.19, 0.075);
        ear.position.set(side * 0.70, -0.05, 0.015);
        head.add(ear);
      }
      const hairSurfaceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, transparent: true, alphaTest: 0.08 });
      const hairSurface = new THREE.Mesh(makeHairGeometry(), hairSurfaceMat);
      head.add(hairSurface);
      const faceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide, transparent: true, alphaTest: 0.04, depthWrite: false });
      head.add(new THREE.Mesh(faceData.geometry, faceMat));

      const cavityMat = new THREE.MeshStandardMaterial({ color: 0x42171d, roughness: 0.7 });
      const cavity = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), cavityMat);
      cavity.visible = false;
      cavity.scale.set(0.16, 0.004, 0.012);
      cavity.position.set(-0.025, -0.417, 0.525);
      head.add(cavity);
      const lipMat = new THREE.MeshStandardMaterial({ color: 0xb96f70, roughness: 0.72 });
      const upperLip = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), lipMat);
      upperLip.visible = false;
      upperLip.scale.set(0.16, 0.008, 0.009);
      upperLip.position.set(-0.025, -0.39, 0.525);
      upperLip.rotation.z = Math.PI;
      head.add(upperLip);
      const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), lipMat);
      lowerLip.visible = false;
      lowerLip.scale.set(0.16, 0.008, 0.009);
      lowerLip.position.set(-0.025, -0.44, 0.525);
      head.add(lowerLip);

      const bustMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, transparent: true, alphaTest: 0.04, depthWrite: false });
      const bust = new THREE.Mesh(makeTorsoGeometry(), bustMat);
      rig.add(bust);

      new THREE.TextureLoader().load(src, (texture) => {
        if (!alive) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace;
        faceMat.map = texture;
        hairSurfaceMat.map = texture;
        bustMat.map = texture;
        faceMat.needsUpdate = true;
        hairSurfaceMat.needsUpdate = true;
        bustMat.needsUpdate = true;
        setStatus(`Malha dos videos: ${faceData.neutralFrames} quadros neutros + ${faceData.openFrames} de fala`);
      }, undefined, () => { if (alive) setStatus("Falha ao carregar a textura do rosto."); });

      modelRef.current = { rig: head, faceData, cavity, upperLip, lowerLip };
      const resize = () => {
        if (!alive) return;
        const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      observer = new ResizeObserver(resize);
      observer.observe(host);
      resize();
      const draw = () => { if (alive) { renderer.render(scene, camera); raf = requestAnimationFrame(draw); } };
      draw();
    })().catch((error) => { console.error("FaceMesh3D:", error); if (alive) setStatus(`Falha ao gerar modelo: ${error.message}`); });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
      modelRef.current?.faceData.geometry.dispose();
      modelRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    model.rig.rotation.y = yaw;
    model.rig.rotation.x = pitch;
    const open = Math.max(0, Math.min(1, mouth));
    const vertices = model.faceData.geometry.attributes.position.array;
    for (let i = 0; i < vertices.length; i++) vertices[i] = model.faceData.base[i] + model.faceData.mouthDelta[i] * open;
    model.faceData.geometry.attributes.position.needsUpdate = true;
    model.faceData.geometry.computeVertexNormals();
    model.cavity.scale.y = 0.004 + open * 0.042;
    model.cavity.visible = open > 0.08;
    model.upperLip.position.y = -0.39 + open * 0.012;
    model.upperLip.scale.y = 0.008 + open * 0.006;
    model.upperLip.visible = open > 0.12;
    model.lowerLip.position.y = -0.44 - open * 0.04;
    model.lowerLip.scale.y = 0.008 + open * 0.008;
    model.lowerLip.visible = open > 0.12;
  }, [yaw, pitch, mouth]);

  return <div className="relative h-full w-full" ref={hostRef}>
    <span className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-black/55 px-3 py-1 text-[11px] text-white/70">{status}</span>
  </div>;
}
