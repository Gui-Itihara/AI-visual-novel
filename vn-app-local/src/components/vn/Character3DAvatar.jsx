import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { applyCustomization, generateAra3DAvatar, normalizeCustomization } from "@/lib/avatarCustomization";
import { getVrm } from "@/lib/vrmStore";

function dispose(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root?.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : object.material ? [object.material] : [])) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  geometries.forEach((item) => item.dispose());textures.forEach((item) => item.dispose());materials.forEach((item) => item.dispose());
}

export default function Character3DAvatar({ character, onError }) {
  const mountRef = useRef(null);
  const stateRef = useRef({ onError });
  stateRef.current = { onError };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let renderer, environment, pmrem, model = null, vrm = null, araAvatar = null, mixer = null, raf = 0, disposed = false;
    const scene = new THREE.Scene();
    scene.background = null;
    const camera = new THREE.PerspectiveCamera(31, 1, 0.05, 50);
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);
    pmrem = new THREE.PMREMGenerator(renderer);
    environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    scene.environmentIntensity = 0.82;
    scene.add(new THREE.HemisphereLight(0xfff1e7, 0x514a52, 1.3));
    const key = new THREE.DirectionalLight(0xffead8, 3.0);key.position.set(-3, 5, 4);scene.add(key);
    const fill = new THREE.DirectionalLight(0xcbdcff, 1.3);fill.position.set(3, 2, 3);scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd7c0, 1.8);rim.position.set(-1, 4, -3);scene.add(rim);

    const resize = () => {
      const width = Math.max(1, mount.clientWidth), height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height, false);camera.aspect = width / height;camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);observer.observe(mount);resize();
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      mixer?.update(dt);vrm?.update(dt);araAvatar?.update(dt);renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    (async () => {
      const appearance = normalizeCustomization(character.avatar_customization, "production");
      const modelId = appearance.modelId;
      let source, animations = [];
      const fileId = character.map_vrm_id || character.vrm_id;
      if (fileId) {
        source = await getVrm(fileId);
        if (!source) throw new Error("O modelo VRM deste personagem não está disponível.");
        source = await source.arrayBuffer();
      } else if (modelId === "ara3d-male" || modelId === "ara3d-female") {
        araAvatar = await generateAra3DAvatar(appearance, character.name);
        source = araAvatar.scene;
        animations = araAvatar.animations;
      } else {
        const path = "/models/map-avatar-rigged.glb";
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Falha ao carregar a base 3D (HTTP ${response.status}).`);
        source = await response.arrayBuffer();
      }
      if (disposed) { araAvatar?.dispose();return; }
      let gltf = { animations };
      if (!araAvatar) {
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        if (fileId) loader.register((parser) => new VRMLoaderPlugin(parser));
        gltf = await loader.parseAsync(source, "");
        vrm = gltf.userData.vrm || null;
      }
      model = araAvatar?.scene || vrm?.scene || gltf.scene;
      if (!model) throw new Error("O arquivo não contém um modelo 3D.");
      if (disposed) { if (vrm) VRMUtils.deepDispose(model);else dispose(model);return; }
      if (vrm?.meta?.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
      if (!araAvatar) applyCustomization(model, appearance, vrm ? "vrm" : modelId);
      model.traverse((object) => { if (object.isMesh) { object.castShadow = true;object.receiveShadow = true; } });
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const normalScale = 1.78 / (size.y || 1.78);
      const root = new THREE.Group();root.name = `conversation-avatar-${character.id}`;
      model.scale.setScalar(normalScale);model.position.y = -bounds.min.y * normalScale;root.add(model);root.rotation.y = Math.PI;
      root.scale.set(appearance.scale * appearance.body.width, appearance.scale * appearance.body.height, appearance.scale * appearance.body.depth);
      root.position.y = -bounds.min.y * normalScale * appearance.scale * appearance.body.height;
      root.updateMatrixWorld(true);scene.add(root);
      const rootBounds = new THREE.Box3().setFromObject(root);
      const rootSize = rootBounds.getSize(new THREE.Vector3());
      const center = rootBounds.getCenter(new THREE.Vector3());
      const verticalDistance = rootSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.12;
      const horizontalDistance = rootSize.x / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(camera.aspect, 0.55)) * 1.12;
      const distance = Math.max(verticalDistance, horizontalDistance, 3.2);
      camera.position.set(center.x, center.y, rootBounds.max.z + distance);camera.lookAt(center.x, center.y, center.z);
      if (gltf.animations.length) {
        mixer = new THREE.AnimationMixer(model);
        const idle = araAvatar?.clip("idle") || gltf.animations.find((clip) => /idle|rest|stand/i.test(clip.name)) || gltf.animations[0];
        mixer.clipAction(idle).play();
      }
    })().catch((error) => { araAvatar?.dispose();if (!disposed) stateRef.current.onError?.(error); });

    return () => {
      disposed = true;cancelAnimationFrame(raf);observer.disconnect();mixer?.stopAllAction();
      if (araAvatar) araAvatar.dispose();else if (vrm) VRMUtils.deepDispose(vrm.scene);else dispose(model);
      environment?.dispose();pmrem?.dispose();renderer.dispose();renderer.forceContextLoss();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [character.id, character.name, character.map_vrm_id, character.vrm_id, JSON.stringify(character.avatar_customization)]);

  return <div ref={mountRef} className="pointer-events-none absolute bottom-[16%] left-1/2 h-[min(78vh,650px)] w-[min(55vh,410px)] -translate-x-1/2 select-none" />;
}
