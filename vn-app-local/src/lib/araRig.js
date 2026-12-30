// Camada de compatibilidade sobre o rig do Ara (nomes no padrão Mixamo).
// Vive só na instância em memória: a receita salva do personagem não muda.
//
// As técnicas seguem o Human do s&box (ossos de twist, auxiliares de cotovelo/joelho,
// IK de dois ossos, alvo de pé calculado pelo jogo), reimplementadas para three.js.
// Nenhum código C# nem asset do s&box é distribuído aqui. Ver docs/SBOX.md.
import * as THREE from "three";

const SIDES = ["Left", "Right"];
const REQUIRED = ["Hips", "Spine", "Spine2", ...SIDES.flatMap((s) =>
  [`${s}Shoulder`, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, `${s}UpLeg`, `${s}Leg`, `${s}Foot`])];

// Fração do twist por segmento (mesmas proporções das restrições do Human do s&box).
// from: osso cujo twist é medido; amount < 0 desfaz o twist perto da raiz do membro.
const TWISTS = SIDES.flatMap((s) => [
  { name: `${s}ArmTwist`, bone: `${s}Arm`, end: `${s}ForeArm`, from: `${s}Arm`, amount: -0.5, ramp: (t) => 1 - smooth(0, 0.7, t) },
  { name: `${s}ForeArmTwist`, bone: `${s}ForeArm`, end: `${s}Hand`, from: `${s}Hand`, amount: 0.65, ramp: (t) => smooth(0.2, 1, t) },
  { name: `${s}ThighTwist`, bone: `${s}UpLeg`, end: `${s}Leg`, from: `${s}UpLeg`, amount: -0.65, ramp: (t) => 1 - smooth(0, 0.7, t) },
  { name: `${s}CalfTwist`, bone: `${s}Leg`, end: `${s}Foot`, from: `${s}Foot`, amount: 0.6, ramp: (t) => smooth(0.2, 1, t) },
]);
// Auxiliares de articulação: giram metade da flexão e empurram de leve a ponta para fora.
const JOINTS = SIDES.flatMap((s) => [
  { name: `${s}ElbowHelper`, upper: `${s}Arm`, lower: `${s}ForeArm`, end: `${s}Hand`, push: 0.012 },
  { name: `${s}KneeHelper`, upper: `${s}UpLeg`, lower: `${s}Leg`, end: `${s}Foot`, push: 0.01 },
]);

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const IDENTITY = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1);

/** Parte do quaternion que é rotação em torno de `axis` (decomposição swing-twist). */
export function twistAround(q, axis, out = new THREE.Quaternion()) {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  out.set(axis.x * d, axis.y * d, axis.z * d, q.w);
  return out.lengthSq() < 1e-10 ? out.identity() : out.normalize();
}

/** Posição e orientação de um nó no espaço de `space`, sem depender de escala do mundo. */
function inSpace(node, space) {
  const matrix = new THREE.Matrix4(), local = new THREE.Matrix4(), quaternion = new THREE.Quaternion();
  for (let n = node; n && n !== space; n = n.parent) {
    matrix.premultiply(local.compose(n.position, n.quaternion, n.scale));
    quaternion.premultiply(n.quaternion);
  }
  return { position: new THREE.Vector3().setFromMatrixPosition(matrix), quaternion };
}

/** Gira `bone` por uma rotação expressa no espaço do modelo. */
function rotateInSpace(bone, rotation, space) {
  const parent = inSpace(bone.parent, space).quaternion;
  bone.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent)).normalize();
}

/**
 * IK analítico de dois ossos. `target` está no espaço do modelo; `foldHint` é para onde
 * a ponta dobra quando o membro está reto (joelho: para trás; cotovelo: para a frente).
 * Devolve a distância que faltou.
 */
export function solveTwoBone(root, mid, end, target, space, foldHint) {
  let a = inSpace(root, space).position, b = inSpace(mid, space).position, c = inSpace(end, space).position;
  const upper = a.distanceTo(b), lower = b.distanceTo(c), wanted = a.distanceTo(target);
  const reach = THREE.MathUtils.clamp(wanted, Math.abs(upper - lower) + 1e-4, (upper + lower) * 0.999);
  const toA = a.clone().sub(b).normalize(), toC = c.clone().sub(b).normalize();
  const axis = new THREE.Vector3().crossVectors(toA, toC);
  if (axis.lengthSq() < 1e-6) axis.crossVectors(toA, foldHint);
  axis.normalize();
  const current = toA.angleTo(toC);
  const desired = Math.acos(THREE.MathUtils.clamp((upper * upper + lower * lower - reach * reach) / (2 * upper * lower), -1, 1));
  rotateInSpace(mid, new THREE.Quaternion().setFromAxisAngle(axis, desired - current), space);
  c = inSpace(end, space).position;
  rotateInSpace(root, new THREE.Quaternion().setFromUnitVectors(c.sub(a).normalize(), target.clone().sub(a).normalize()), space);
  return Math.max(0, wanted - reach);
}

// ---- Ossos auxiliares ----

function buildHelpers(model, bones) {
  const meshes = [];
  model.traverse((object) => { if (object.isSkinnedMesh) meshes.push(object); });
  if (!meshes.length) return null;
  const source = meshes[0].skeleton;
  if (meshes.some((mesh) => mesh.skeleton !== source)) return null;
  const indexOf = (name) => source.bones.indexOf(bones[name]);
  const jointAt = (name) => new THREE.Vector3().setFromMatrixPosition(source.boneInverses[indexOf(name)].clone().invert());

  const allBones = [...source.bones], inverses = source.boneInverses.map((m) => m.clone()), helpers = [];
  const addHelper = (spec, parentName) => {
    const bone = new THREE.Bone();
    bone.name = `AraHelper${spec.name}`;
    bones[parentName].add(bone);
    const helper = { ...spec, object: bone, index: allBones.length };
    allBones.push(bone);
    inverses.push(source.boneInverses[indexOf(parentName)].clone());
    helpers.push(helper);
    return helper;
  };
  // Dois ossos por segmento (twist0/twist1 no Human): com um só, a pele entre vizinhos
  // com muito ângulo de diferença afunda no meio do membro.
  const segments = TWISTS.filter((t) => indexOf(t.bone) >= 0 && indexOf(t.end) >= 0).map((t) => {
    const start = jointAt(t.bone), segment = jointAt(t.end).sub(start);
    const steps = [0.5, 1].map((fraction, i) => addHelper({ ...t, name: `${t.name}${i}`, amount: t.amount * fraction }, t.bone));
    return { steps, ramp: t.ramp, boneIndex: indexOf(t.bone), start, segment, lengthSq: segment.lengthSq() };
  });
  const twists = segments.flatMap((segment) => segment.steps);
  const joints = JOINTS.filter((j) => indexOf(j.upper) >= 0 && indexOf(j.lower) >= 0).map((j) => ({
    ...addHelper(j, j.lower), upperIndex: indexOf(j.upper), lowerIndex: indexOf(j.lower),
    center: jointAt(j.lower), radius: jointAt(j.lower).distanceTo(jointAt(j.upper)) * 0.45,
  }));

  const originals = [];
  const point = new THREE.Vector3(), offset = new THREE.Vector3();
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    if (originals.some((o) => o.geometry === geometry)) continue;
    const { position, skinIndex, skinWeight } = geometry.attributes;
    const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4);
    for (let v = 0; v < position.count; v++) {
      const influence = new Map();
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(v, k);
        if (w > 0) influence.set(skinIndex.getComponent(v, k), (influence.get(skinIndex.getComponent(v, k)) || 0) + w);
      }
      point.fromBufferAttribute(position, v).applyMatrix4(mesh.bindMatrix);
      // Articulação: parte do peso compartilhado passa para o osso de meia rotação.
      for (const joint of joints) {
        const shared = Math.min(influence.get(joint.upperIndex) || 0, influence.get(joint.lowerIndex) || 0);
        if (!shared) continue;
        const moved = shared * (1 - smooth(joint.radius * 0.5, joint.radius, point.distanceTo(joint.center)));
        influence.set(joint.upperIndex, influence.get(joint.upperIndex) - moved);
        influence.set(joint.lowerIndex, influence.get(joint.lowerIndex) - moved);
        influence.set(joint.index, moved * 2);
      }
      // Twist: o peso do osso principal é repartido ao longo do segmento.
      for (const twist of segments) {
        const w = influence.get(twist.boneIndex);
        if (!w) continue;
        const t = THREE.MathUtils.clamp(offset.copy(point).sub(twist.start).dot(twist.segment) / twist.lengthSq, 0, 1);
        // A rampa percorre osso principal → meio twist → twist inteiro, sempre entre vizinhos.
        const r = twist.ramp(t) * 2;
        influence.set(twist.boneIndex, w * Math.max(0, 1 - r));
        influence.set(twist.steps[0].index, w * (r <= 1 ? r : 2 - r));
        influence.set(twist.steps[1].index, w * Math.max(0, r - 1));
      }
      const top = [...influence].filter(([, w]) => w > 1e-5).sort((x, y) => y[1] - x[1]).slice(0, 4);
      const total = top.reduce((sum, [, w]) => sum + w, 0) || 1;
      top.forEach(([index, w], k) => { indices[v * 4 + k] = index; weights[v * 4 + k] = w / total; });
    }
    originals.push({ geometry, skinIndex, skinWeight,
      newIndex: new THREE.BufferAttribute(indices, 4), newWeight: new THREE.BufferAttribute(weights, 4) });
  }

  const extended = new THREE.Skeleton(allBones, inverses);
  let active = false;
  const setActive = (on) => {
    if (on === active) return;
    active = on;
    for (const o of originals) {
      // Libera os buffers antigos da GPU antes de trocar os atributos.
      o.geometry.dispose();
      o.geometry.setAttribute("skinIndex", on ? o.newIndex : o.skinIndex);
      o.geometry.setAttribute("skinWeight", on ? o.newWeight : o.skinWeight);
    }
    // Matrizes dos ossos novos precisam existir antes de qualquer medição do modelo.
    model.updateMatrixWorld(true);
    for (const mesh of meshes) {
      mesh.bind(on ? extended : source, mesh.bindMatrix);
      mesh.boundingBox = null;
      mesh.boundingSphere = null;
    }
  };
  return {
    twists, joints, setActive, get active() { return active; },
    dispose() { setActive(false); extended.dispose(); for (const h of helpers) h.object.removeFromParent(); },
  };
}

// ---- Rig ----

/**
 * Cria a camada sobre um modelo recém-gerado (ainda na pose de repouso).
 * Devolve null para qualquer esqueleto incompatível, que fica intocado.
 *
 * Por quadro: rig.restore() → mixer.update() → rig.update().
 */
export function createAraRig(model, { helpers: wantHelpers = true } = {}) {
  const bones = {};
  model?.traverse((object) => { if (object.isBone && !bones[object.name]) bones[object.name] = object; });
  if (!REQUIRED.every((name) => bones[name])) return null;
  const space = bones.Hips.parent;
  const rest = Object.fromEntries(Object.entries(bones).map(([name, bone]) => [name, bone.quaternion.clone()]));
  const restAnkle = Math.min(...SIDES.map((s) => inSpace(bones[`${s}Foot`], space).position.y));
  const helpers = buildHelpers(model, bones);
  helpers?.setActive(wantHelpers);

  const animated = [...new Set([...REQUIRED, "Neck"])].map((name) => bones[name]).filter(Boolean);
  const saved = animated.map((bone) => ({ bone, quaternion: new THREE.Quaternion(), position: new THREE.Vector3() }));
  let dirty = false, time = 0, idle = 0, feetWeight = 0, pelvis = 0;
  const hand = { Left: { weight: 0, target: new THREE.Vector3() }, Right: { weight: 0, target: new THREE.Vector3() } };

  const restore = () => {
    if (!dirty) return;
    for (const s of saved) { s.bone.quaternion.copy(s.quaternion); s.bone.position.copy(s.position); }
    dirty = false;
  };

  const updateHelpers = () => {
    if (!helpers?.active) return;
    const delta = new THREE.Quaternion(), twist = new THREE.Quaternion(), axis = new THREE.Vector3();
    for (const t of helpers.twists) {
      const bone = bones[t.bone];
      if (t.from === t.bone) {
        // Twist do próprio osso: medido no seu eixo e parcialmente desfeito.
        axis.copy(bones[t.end].position).normalize();
        delta.copy(rest[t.from]).invert().multiply(bone.quaternion);
        twistAround(delta, axis, twist).invert();
        t.object.quaternion.slerpQuaternions(IDENTITY, twist, -t.amount);
      } else {
        // Twist do osso seguinte (mão, pé): antecipado ao longo deste segmento.
        const next = bones[t.from];
        axis.copy(next.position).normalize();
        delta.copy(next.quaternion).multiply(twist.copy(rest[t.from]).invert());
        twistAround(delta, axis, twist);
        t.object.quaternion.slerpQuaternions(IDENTITY, twist, t.amount);
      }
    }
    for (const j of helpers.joints) {
      const lower = bones[j.lower], inverse = lower.quaternion.clone().invert();
      const half = rest[j.lower].clone().slerp(lower.quaternion, 0.5);
      j.object.quaternion.copy(inverse).multiply(half);
      const toParent = lower.position.clone().negate().normalize();
      const toChild = bones[j.end].position.clone().normalize();
      const bend = toParent.clone().applyQuaternion(inverse).add(toChild).length();
      const restBend = toParent.clone().applyQuaternion(rest[j.lower].clone().invert()).add(toChild).length();
      const outward = toParent.applyQuaternion(inverse).add(toChild).negate();
      if (outward.lengthSq() > 1e-8) outward.normalize();
      j.object.position.copy(outward).multiplyScalar(Math.max(0, bend - restBend) * j.push);
    }
  };

  /**
   * ground: (pontoNoMundo) => { height, normal? }, ou null para desligar o IK dos pés.
   * hands: { left, right } alvos no mundo (Vector3) ou null.
   * speed: velocidade em m/s. posture: respiração e troca de apoio quando parado.
   */
  const update = (dt, { ground = null, hands = {}, speed = 0, posture = true } = {}) => {
    restore();
    for (const s of saved) { s.quaternion.copy(s.bone.quaternion); s.position.copy(s.bone.position); }
    dirty = true;
    const step = Math.min(dt, 0.05);
    time += step;
    idle = THREE.MathUtils.damp(idle, posture && speed < 0.1 ? 1 : 0, 4, step);
    feetWeight = THREE.MathUtils.damp(feetWeight, ground ? 1 : 0, 8, step);
    model.updateWorldMatrix(true, false);
    space.updateWorldMatrix(false, false);
    const toSpace = space.matrixWorld.clone().invert();

    // 1. Onde a animação colocou os pés, antes de qualquer ajuste.
    const feet = SIDES.map((s) => {
      const state = inSpace(bones[`${s}Foot`], space);
      let lift = 0, normal = UP;
      if (ground) {
        const world = state.position.clone().applyMatrix4(space.matrixWorld);
        const hit = ground(world);
        lift = THREE.MathUtils.clamp(new THREE.Vector3(world.x, hit.height, world.z).applyMatrix4(toSpace).y, -0.35, 0.35);
        if (hit.normal) normal = hit.normal.clone().transformDirection(toSpace);
      }
      return { side: s, ...state, lift, normal };
    });

    // 2. Postura: peso muda de perna, coluna compensa, peito e ombros respiram.
    const k = posture ? idle : 0;
    if (k > 0.001) {
      const sway = Math.sin(time * 0.55) * k;
      const breath = (Math.sin(time * 1.7) * 0.5 + 0.5) * k;
      // Sem os pés travados, mover o quadril faria os pés escorregarem.
      if (ground) {
        bones.Hips.position.x += sway * 0.012;
        rotateInSpace(bones.Hips, new THREE.Quaternion().setFromAxisAngle(Z, -sway * 0.022), space);
        rotateInSpace(bones.Spine, new THREE.Quaternion().setFromAxisAngle(Z, sway * 0.018), space);
      }
      rotateInSpace(bones.Spine2, new THREE.Quaternion().setFromAxisAngle(X, -breath * 0.014), space);
      for (const [s, sign] of [["Left", 1], ["Right", -1]]) {
        rotateInSpace(bones[`${s}Shoulder`], new THREE.Quaternion().setFromAxisAngle(Z, sign * breath * 0.018), space);
      }
    }

    // 3. Pés no terreno: o quadril desce até o pé mais baixo alcançar.
    if (feetWeight > 0.001 && ground) {
      pelvis = THREE.MathUtils.damp(pelvis, Math.min(...feet.map((f) => f.lift)), 12, step);
      bones.Hips.position.y += pelvis * feetWeight;
      for (const f of feet) {
        const [up, leg, foot] = ["UpLeg", "Leg", "Foot"].map((part) => bones[`${f.side}${part}`]);
        const target = f.position.clone();
        // Um pé nunca entra no chão, mesmo quando a animação o coloca abaixo dele.
        target.y = Math.max(target.y + f.lift, restAnkle + f.lift);
        target.lerpVectors(inSpace(foot, space).position, target, feetWeight);
        solveTwoBone(up, leg, foot, target, space, BACK);
        // O pé mantém a orientação da animação, inclinado conforme o piso.
        const tilt = new THREE.Quaternion().setFromUnitVectors(UP, f.normal);
        const angle = 2 * Math.acos(Math.min(1, Math.abs(tilt.w)));
        if (angle > 0.5) tilt.slerp(IDENTITY, 1 - 0.5 / angle);
        const wanted = tilt.multiply(f.quaternion);
        const parent = inSpace(leg, space).quaternion;
        foot.quaternion.slerp(parent.invert().multiply(wanted), feetWeight);
      }
    }

    // 4. Mãos.
    for (const s of SIDES) {
      const state = hand[s], goal = hands[s.toLowerCase()];
      if (goal) state.target.copy(goal);
      state.weight = THREE.MathUtils.damp(state.weight, goal ? 1 : 0, 6, step);
      if (state.weight < 0.001) continue;
      const [arm, fore, end] = ["Arm", "ForeArm", "Hand"].map((part) => bones[`${s}${part}`]);
      const from = inSpace(end, space).position;
      const to = state.target.clone().applyMatrix4(toSpace);
      solveTwoBone(arm, fore, end, from.lerp(to, state.weight), space, Z);
    }

    updateHelpers();
  };

  return {
    bones, space,
    get helpersActive() { return Boolean(helpers?.active); },
    get helperCount() { return helpers ? helpers.twists.length + helpers.joints.length : 0; },
    setHelpers(on) { helpers?.setActive(on); updateHelpers(); },
    restore,
    update,
    /** Só os ossos auxiliares, para personagens distantes. */
    sync: updateHelpers,
    dispose() { restore(); helpers?.dispose(); },
  };
}
