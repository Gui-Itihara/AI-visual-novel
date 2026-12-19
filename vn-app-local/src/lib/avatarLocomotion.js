import * as THREE from "three";

const BONE_ALIASES = {
  spine: ["spine", "DEF-Spine", "FK-Spine"],
  leftLeg: ["thigh.L", "DEF-Thigh.L"],
  rightLeg: ["thigh.R", "DEF-Thigh.R"],
  leftKnee: ["calf.L", "DEF-Knee.L"],
  rightKnee: ["calf.R", "DEF-Knee.R"],
  leftArm: ["upperArm.L", "DEF-UpperArm.L"],
  rightArm: ["upperArm.R", "DEF-UpperArm.R"],
  leftElbow: ["lowerArm.L", "DEF-Forearm.L"],
  rightElbow: ["lowerArm.R", "DEF-Forearm.R"],
};

function findBone(root, aliases) {
  for (const name of aliases) {
    const bone = root.getObjectByName(name);
    if (bone?.isBone) return bone;
  }
  return null;
}

/** Small, reversible X-axis gait on known deform bones; unsupported bones are skipped. */
export function createAvatarLocomotion(root, { mechanicalRightArm = false } = {}) {
  const bones = Object.fromEntries(Object.entries(BONE_ALIASES).map(([key, aliases]) => {
    const bone = findBone(root, aliases);
    return [key, bone ? { bone, rest: bone.rotation.clone() } : null];
  }));
  const available = Object.values(bones).some(Boolean);
  let phase = 0;
  let gait = 0;

  return {
    available,
    update(speed, dt, running = false) {
      const targetGait = speed > 0.08 ? (running ? 1 : Math.min(0.72, speed / 3.2 * 0.72)) : 0;
      gait = THREE.MathUtils.damp(gait, targetGait, targetGait > gait ? 8 : 5, dt);
      phase += dt * (2.1 + gait * 7.5);
      const legSwing = Math.sin(phase) * gait * (running ? 0.43 : 0.29);
      const kneeBend = Math.max(0, Math.sin(phase + 0.55)) * gait * (running ? 0.24 : 0.12);
      const armSwing = Math.sin(phase + Math.PI) * gait * 0.18;
      const set = (key, x = 0, z = 0) => {
        const entry = bones[key];
        if (!entry) return;
        entry.bone.rotation.set(entry.rest.x + x, entry.rest.y, entry.rest.z + z);
      };
      set("leftLeg", legSwing);
      set("rightLeg", -legSwing);
      set("leftKnee", kneeBend);
      set("rightKnee", Math.max(0, Math.sin(phase + Math.PI + 0.55)) * gait * (running ? 0.24 : 0.12));
      set("leftArm", armSwing);
      if (!mechanicalRightArm) set("rightArm", -armSwing);
      set("leftElbow", -gait * 0.08);
      if (!mechanicalRightArm) set("rightElbow", -gait * 0.08);
      set("spine", Math.sin(phase * 2) * gait * 0.018, Math.sin(phase) * gait * 0.012);
      if (bones.spine && gait < 0.01) {
        bones.spine.bone.rotation.x = bones.spine.rest.x + Math.sin(phase * 0.7) * 0.012;
      }
    },
  };
}
