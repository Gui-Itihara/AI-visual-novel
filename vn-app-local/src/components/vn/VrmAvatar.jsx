import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { getVrm } from "@/lib/vrmStore";
import { getVoiceMetrics } from "@/lib/speech";

// Emoção do app -> expressão padrão do VRM.
const EXPRESSIONS = {
  feliz: "happy",
  triste: "sad",
  bravo: "angry",
  surpreso: "surprised",
  envergonhado: "relaxed",
};
const VOWELS = ["aa", "ih", "ou", "ee", "oh"];
const FRAME = 1 / 30; // 30 fps poupa GPU integrada

export default function VrmAvatar({ vrmId, emotion = "neutro", talkMode = "off", thinking = false, onError }) {
  const mountRef = useRef(null);
  // O laço de animação lê sempre os valores atuais sem recarregar o modelo.
  const state = useRef({});
  state.current = { emotion, talkMode, thinking, onError };

  useEffect(() => {
    const mount = mountRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch (err) {
      state.current.onError?.(err);
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.1;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environmentIntensity=.85;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
    const light = new THREE.DirectionalLight(0xffead6, 2.5);
    light.position.set(-2, 3, 4);
    const fill=new THREE.DirectionalLight(0xcbdcff,1.25);fill.position.set(3,1.5,2);
    const rim=new THREE.DirectionalLight(0xffd9b0,2);rim.position.set(-1,3,-3);
    scene.add(light,fill,rim,new THREE.HemisphereLight(0xfff4e8,0x777b87,1.05));
    const pmrem=new THREE.PMREMGenerator(renderer);
    const environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;
    scene.environment=environment;
    const lookTarget = new THREE.Object3D();

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = mount;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);

    let vrm = null;
    let disposed = false;
    const fail = (err) => { if (!disposed) state.current.onError?.(err); };

    (async () => {
      const file = await getVrm(vrmId);
      if (!file) throw new Error("Arquivo VRM não encontrado neste navegador.");
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.parseAsync(await file.arrayBuffer(), "");
      const loaded = gltf.userData.vrm;
      if (!loaded) throw new Error("Esse arquivo não é um VRM válido.");
      if (disposed) { VRMUtils.deepDispose(loaded.scene); return; }
      VRMUtils.rotateVRM0(loaded);
      loaded.scene.traverse((o) => {
        o.frustumCulled = false;
        if(o.isMesh){const materials=Array.isArray(o.material)?o.material:[o.material];for(const material of materials)if(material?.isMeshStandardMaterial){material.envMapIntensity=.8;material.needsUpdate=true;}}
      });
      scene.add(loaded.scene);
      loaded.scene.updateMatrixWorld(true);
      // Enquadra da cintura para cima, a partir da altura da cabeça.
      const bounds=new THREE.Box3().setFromObject(loaded.scene);
      const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
      const height=size.y||1.7;
      const verticalDistance=height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.12;
      const horizontalDistance=size.x/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*Math.max(camera.aspect,.55))*1.12;
      const distance=Math.max(verticalDistance,horizontalDistance,3.5);
      camera.position.set(center.x,center.y+height*.015,bounds.max.z+distance);
      camera.lookAt(center.x,center.y+height*.015,center.z);
      lookTarget.position.copy(camera.position);
      if (loaded.lookAt) loaded.lookAt.target = lookTarget;
      vrm = loaded;
    })().catch(fail);

    const current = {}; // pesos suavizados das expressões
    const ease = (name, target, dt, speed = 12) => {
      current[name] = THREE.MathUtils.damp(current[name] || 0, target, speed, dt);
      vrm.expressionManager?.setValue(name, current[name]);
    };

    const clock = new THREE.Clock();
    let raf;
    let acc = 0;
    let t = 0;
    let nextBlink = 2;
    let nextShape = 0;
    let shape = { name: "aa", open: 0 };

    const animate = () => {
      raf = requestAnimationFrame(animate);
      acc += clock.getDelta();
      if (acc < FRAME || !vrm) return;
      const dt = Math.min(acc, 0.1);
      acc = 0;
      t += dt;
      const { emotion: emo, talkMode: mode, thinking: pondering } = state.current;

      // Braços abaixados (o modelo vem em pose T), respiração e cabeça.
      const sign = vrm.meta?.metaVersion === "0" ? -1 : 1;
      const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n);
      const breath = Math.sin(t * 1.6);
      const armZ = 1.25 + breath * 0.015;
      if (bone("leftUpperArm")) bone("leftUpperArm").rotation.z = -armZ * sign;
      if (bone("rightUpperArm")) bone("rightUpperArm").rotation.z = armZ * sign;
      if (bone("spine")) bone("spine").rotation.x = breath * 0.012 * sign;
      const head = bone("head");
      const shy = emo === "envergonhado" || emo === "triste";
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, (shy ? 0.16 : 0) * sign, 4, dt);
      head.rotation.y = Math.sin(t * 0.55) * 0.07 + (mode !== "off" ? Math.sin(t * 2.3) * 0.03 : 0);
      head.rotation.z = THREE.MathUtils.damp(head.rotation.z, pondering ? 0.1 : Math.sin(t * 0.37) * 0.025, 4, dt);

      // Boca
      let mouth = { name: "aa", open: 0 };
      if (mode === "audio") {
        const { level, bright, viseme } = getVoiceMetrics();
        if (viseme) {
          const name = viseme.wid > 0.4 ? "ih" : viseme.wid < -0.4 ? "ou" : "aa";
          mouth = { name, open: viseme.open };
        } else {
          mouth = { name: bright > 0.55 ? "ee" : bright < 0.3 ? "oh" : "aa", open: level };
        }
      } else if (mode === "synthetic") {
        if (t > nextShape) {
          nextShape = t + 0.09 + Math.random() * 0.08;
          shape = { name: VOWELS[Math.floor(Math.random() * VOWELS.length)], open: Math.random() * 0.8 };
        }
        mouth = shape;
      }
      for (const v of VOWELS) ease(v, v === mouth.name ? mouth.open : 0, dt, 22);

      // Expressão e piscada
      for (const [key, name] of Object.entries(EXPRESSIONS)) ease(name, key === emo ? 0.75 : 0, dt, 6);
      if (t > nextBlink + 0.16) nextBlink = t + 2 + Math.random() * 3;
      const blink = t > nextBlink ? Math.sin(((t - nextBlink) / 0.16) * Math.PI) : 0;
      // Olhos já fechados pelo sorriso não precisam piscar.
      vrm.expressionManager?.setValue("blink", emo === "feliz" ? 0 : Math.max(0, blink));

      vrm.update(dt);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      environment.dispose();pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [vrmId]);

  return (
    <div
      ref={mountRef}
      className="absolute bottom-[16%] left-1/2 -translate-x-1/2 pointer-events-none select-none"
      style={{ width: "min(55vh, 410px)", height: "min(78vh, 650px)" }}
    />
  );
}
