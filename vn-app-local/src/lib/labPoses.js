import * as THREE from "three";
// Poses procedurais: aponta cada osso para uma direção no espaço do personagem,
// o que independe dos eixos locais (funciona no rig Ara e no GLB).
// Nomes: Ara (padrão Mixamo, "LeftUpLeg") e GLB do mapa ("thigh.L").
const BONES = { thigh: ["UpLeg", "thigh"], calf: ["Leg", "calf"], foot: ["Foot", "foot"], upper: ["Arm", "upperArm"], fore: ["ForeArm", "lowerArm"], hand: ["Hand", "hand"] };
const clean = (name) => name.replace(/[._]/g, "").toLowerCase();

export function createPoser(model) {
  const rig = [["Left", "L"], ["Right", "R"]].map(([mixamo, side]) => {
    const found = {};
    model.traverse((o) => { if (o.isBone) for (const [k, [m, g]] of Object.entries(BONES)) if (!found[k] && [clean(mixamo + m), clean(g + side)].includes(clean(o.name))) found[k] = o; });
    return found;
  });
  const saved = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), want = new THREE.Vector3(), delta = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion();
  const aim = (bone, child, dir, heading, t) => {
    if (!bone || !child) return;
    bone.updateWorldMatrix(true, true);
    child.getWorldPosition(b).sub(bone.getWorldPosition(a)).normalize();
    want.set(...dir).normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading);
    delta.setFromUnitVectors(b, want).multiply(bone.getWorldQuaternion(world));
    bone.parent.getWorldQuaternion(parent).invert();
    if (!saved.has(bone)) saved.set(bone, bone.quaternion.clone());
    bone.quaternion.slerp(parent.multiply(delta), t);
  };
  return {
    complete: rig.every((r) => Object.keys(BONES).every((k) => r[k])),
    hipHeight(rootY) { return rig[0].thigh ? rig[0].thigh.getWorldPosition(a).y - rootY : .9; },
    // Chamar antes do mixer, para a pose não se acumular entre quadros.
    restore() { for (const [bone, q] of saved) bone.quaternion.copy(q); saved.clear(); },
    apply(posture, pose, t, heading, time) {
      if (!t || posture === "lie") return;
      const wave = Math.sin(time * 5);
      rig.forEach((r, side) => {
        if (posture === "sit") { aim(r.thigh, r.calf, [0, -.05, 1], heading, t); aim(r.calf, r.foot, [0, -1, .05], heading, t); }
        let upper = [0, -1, .15], fore = [0, -.35, 1];
        if (pose === "type") { upper = [0, -.85, .45]; fore = [0, .04 * Math.sin(time * 14 + side * 3), 1]; }
        if (pose === "read") { upper = [0, -.9, .35]; fore = [0, .45, 1]; }
        if (pose === "eat" && side === 1) fore = [0, .35 + .55 * wave, .6];
        if (pose === "cook" || pose === "wash") { upper = [0, -.6, .7]; fore = [0, pose === "wash" ? .9 : .1 * wave, .6]; }
        if (pose === "exercise") { upper = [0, -.2 + .9 * wave, .5]; fore = [0, .3 + .7 * wave, .5]; }
        if (pose === "watch" && posture === "stand") return;
        if (pose) { aim(r.upper, r.fore, upper, heading, t); aim(r.fore, r.hand, fore, heading, t); }
      });
    },
  };
}
