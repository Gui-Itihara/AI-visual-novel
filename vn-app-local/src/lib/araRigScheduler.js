// Decide quanto trabalho de rig cada personagem do mapa merece neste quadro.
import * as THREE from "three";

export const FULL_DETAIL_DISTANCE = 14; // metros; além disso só os ossos auxiliares

const flatGround = () => ({ height: 0 }); // o mapa atual é plano em y = 0

export function createRigScheduler(camera) {
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1.3);
  return {
    level(pos) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      sphere.center.set(pos.x, 1, pos.z);
      if (!frustum.intersectsSphere(sphere)) return "none";
      return camera.position.distanceTo(sphere.center) > FULL_DETAIL_DISTANCE ? "helpers" : "full";
    },
    update(rig, dt, pos, { speed = 0, grounded = true, posture = true } = {}) {
      const level = this.level(pos);
      if (level === "full") rig.update(dt, { speed, posture, ground: grounded ? flatGround : null });
      else if (level === "helpers") rig.sync();
      return level;
    },
  };
}
