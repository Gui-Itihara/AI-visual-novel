import * as THREE from "three";

export const HEIGHT = 1.75;
// [azimute em graus, altura do alvo, distancia]
export const VIEWS = { frontal: [0, 1.6, 1.3], "tres-quartos": [40, 1.6, 1.3], perfil: [90, 1.6, 1.3], corpo: [0, 0.9, 4.6] };

export function cameraFor(view) {
  const [degrees, y, distance] = VIEWS[view];
  const a = THREE.MathUtils.degToRad(degrees);
  return { target: new THREE.Vector3(0, y, 0), position: new THREE.Vector3(Math.sin(a) * distance, y, Math.cos(a) * distance) };
}

/** Envolve o modelo num grupo com os pes em y=0, centrado e com HEIGHT de altura. */
export function fitToHeight(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const scale = HEIGHT / (box.max.y - box.min.y);
  const centre = box.getCenter(new THREE.Vector3());
  const group = new THREE.Group();
  group.add(model);
  group.scale.setScalar(scale);
  group.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
  return group;
}

export function modelStats(model) {
  let triangles = 0;
  const morphs = new Set(), bones = new Set();
  model.traverse((o) => {
    if (o.isBone) bones.add(o.name);
    if (!o.isMesh) return;
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    Object.keys(o.morphTargetDictionary || {}).forEach((n) => morphs.add(n));
  });
  return { triangles: Math.round(triangles), bones: bones.size, boneNames: [...bones], morphs: [...morphs] };
}
