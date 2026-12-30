import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createFaceAnimator } from "@/lib/digitalHuman/animator";
import { toBlendshapes } from "@/lib/digitalHuman/blendshapes";
import { getVoiceMetrics } from "@/lib/speech";
import { createFrameGate, visualPaused } from "@/lib/digitalHuman/scheduler";

// Cabeça 3D (GLB com morph targets de nomes ARKit). Mesma entrada do 2.5D:
// diretor + animador. Olhos separados e ossos são usados quando existirem.
export default function Human3DAvatar({ url, director, talkMode = "off", label = "", onUnsupported }) {
  const hostRef = useRef(null);
  const live = useRef({});
  live.current = { director, talkMode, onUnsupported };

  useEffect(() => {
    const host = hostRef.current;
    let renderer, raf = 0, disposed = false;
    const scene = new THREE.Scene();
    const fail = (error) => { console.warn("Human3DAvatar:", error); if (!disposed) live.current.onUnsupported?.(); };
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch (error) { fail(error); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    host.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3a2c30, 1.5));
    const key = new THREE.DirectionalLight(0xffe8d8, 2);
    key.position.set(-1.5, 2, 3);
    scene.add(key);
    const camera = new THREE.PerspectiveCamera(22, 1, .1, 100);

    new GLTFLoader().load(url, ({ scene: model }) => {
      if (disposed) return;
      const meshes = [], eyes = [];
      model.traverse((node) => {
        if (node.isMesh && node.morphTargetDictionary) meshes.push(node);
        if (/^(eye[_ ]?(left|right)|(left|right)eye)$/i.test(node.name)) eyes.push(node);
      });
      if (!meshes.some((m) => "eyeBlinkLeft" in m.morphTargetDictionary)) return fail(new Error("Modelo sem morph targets ARKit"));
      // Enquadra e gira em torno do centro da cabeça.
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
      const head = new THREE.Group();
      model.position.sub(center);
      head.add(model);
      scene.add(head);
      const animator = createFaceAnimator();
      const bone = model.getObjectByName("Head");
      const gate = createFrameGate();
      let previous = 0;
      let lastFrame = null;
      const frame = (now) => {
        raf = requestAnimationFrame(frame);
        if (now - previous < gate.interval(lastFrame)) return;
        previous = now;
        const current = live.current;
        const f = animator.update(current.director, now, current.talkMode === "audio" ? getVoiceMetrics().level : 0);
        lastFrame = f;
        host.dataset.state = f.state;
        host.dataset.expression = f.expression;
        const width = host.clientWidth, height = host.clientHeight;
        if (!width || !height || !gate.shouldDraw(f, now, `${width}x${height}`)) return;
        const weights = toBlendshapes(f);
        for (const mesh of meshes) {
          for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) mesh.morphTargetInfluences[index] = weights[name] || 0;
        }
        const target = bone || head;
        target.rotation.set(f.head.pitch * 1.4, f.head.yaw * 1.4, -f.head.roll * 1.4);
        for (const eye of eyes) eye.rotation.set(f.channels.gazeY * .18, f.channels.gazeX * .25, 0);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        const fit = Math.max(size.y, size.x / camera.aspect) * 1.1;
        camera.position.set(0, 0, fit / (2 * Math.tan(THREE.MathUtils.degToRad(11))) + size.z / 2 - f.head.lean * .02 * size.y);
        // Cortes proporcionais: modelos usam escalas muito diferentes (m, cm...).
        camera.near = camera.position.z / 100;
        camera.far = camera.position.z * 4;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        if (visualPaused()) cancelAnimationFrame(raf);
      };
      raf = requestAnimationFrame(frame);
    }, undefined, fail);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      scene.traverse((node) => { node.geometry?.dispose(); node.material?.dispose?.(); });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [url]);

  return <div ref={hostRef} role="img" aria-label={label} data-testid="human-3d" className="h-full w-full" />;
}
