// Malha nova (opt-in, `ara.mesh: "blender"`): corpos CC0 "Human Base Meshes" da Blender Studio,
// levados à pose de repouso do esqueleto que o Ara gerou e presos aos mesmos ossos.
// Animações, twist, auxiliares e IK continuam os mesmos; muda a geometria visível.
// Ver docs/MALHA_BLENDER.md.
import * as THREE from "three";

export const BLENDER_MESH = "blender";
/** Idade do Ara (0..1; 0,5 = 25 anos). A anatomia da malha é adulta: abaixo disto fica o Ara. */
export const MIN_AGE = 0.42;
export const usesBlenderMesh = (value) =>
  value?.ara?.mesh === BLENDER_MESH && Number(value.ara.params?.age ?? 0.5) >= MIN_AGE;

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const clamp = THREE.MathUtils.clamp;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function decode(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size;
  const types = { positions: Float32Array, skinIndex: Uint8Array, skinWeight: Uint8Array, eyel: Float32Array, eyer: Float32Array };
  const data = { ...header };
  for (const [key, [at, length]] of Object.entries(header.blocks)) {
    data[key] = new (types[key] || Uint32Array)(buffer, base + at, length);
  }
  return data;
}

// ---- Rosto: deformadores locais, ancorados em pontos medidos na própria malha ----

export function faceAnchors(data) {
  const p = data.positions, head = data.bones.indexOf("Head");
  const centre = (block) => {
    const box = new THREE.Box3();
    for (let i = 0; i < block.length; i += 3) box.expandByPoint(V(block[i], block[i + 1], block[i + 2]));
    return box.getCenter(V());
  };
  const eye = centre(data.eyel); // lado esquerdo do personagem, x > 0
  let nose = V(0, 0, -9), chin = V(0, 9, 0), mouthZ = -9, ear = 0, top = 0;
  for (let i = 0; i < p.length / 3; i++) {
    if (data.skinIndex[i * 4] !== head) continue;
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    if (Math.abs(x) < .006 && y < eye.y - .012 && y > eye.y - .065 && z > nose.z) nose = V(0, y, z);
    if (Math.abs(y - (eye.y - .01)) < .03) ear = Math.max(ear, Math.abs(x));
    top = Math.max(top, y);
  }
  for (let i = 0; i < p.length / 3; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    if (Math.abs(x) > .006) continue;
    if (y < nose.y - .022 && y > nose.y - .045) mouthZ = Math.max(mouthZ, z);
    if (y < nose.y - .04 && y > eye.y - .15 && z > nose.z - .045 && y < chin.y) chin = V(0, y, z);
  }
  return { eye, nose, mouth: V(0, nose.y - .033, mouthZ), chin, ear, top };
}

/** Aplica os controles faciais (mesmos IDs do Ara) a um ponto da cabeça. */
export function faceShaper(anchors, modifiers = {}) {
  const { eye, nose, mouth, chin, ear } = anchors;
  const m = (...ids) => clamp(ids.reduce((sum, id) => sum + (Number(modifiers[id]) || 0), 0), -1, 1);
  const ops = [];
  // scale: fator em torno da âncora; move: deslocamento. Bilaterais são espelhados.
  const op = (at, radius, { scale, move }, both = false) => {
    for (const side of both ? [1, -1] : [1]) {
      ops.push({ at: V(at[0] * side, at[1], at[2]), r: radius, s: scale || [0, 0, 0], d: move ? [move[0] * side, move[1], move[2]] : [0, 0, 0] });
    }
  };
  const ez = eye.z + .012, face = [0, eye.y - .04, eye.z - .02], headMid = [0, eye.y - .01, eye.z - .07];
  const eyeAt = [eye.x, eye.y, ez], browAt = [eye.x, eye.y + .024, ez + .004];
  const jaw = [.052, mouth.y - .012, eye.z - .035], cheekBone = [.052, eye.y - .032, eye.z - .002], cheek = [.043, mouth.y + .012, eye.z - .012];

  op(headMid, .17, { scale: [m("head/head-scale-horiz") * .07, m("head/head-scale-vert") * .07, 0] });
  op(face, .13, { scale: [m("head/head-round") * .07 + m("head/head-square") * .03 - m("head/head-oval") * .03, -m("head/head-round") * .05 + m("head/head-oval") * .04 + m("head/head-rectangular") * .06, 0] });
  op([.06, mouth.y - .01, eye.z - .04], .06, { move: [(m("head/head-square", "head/head-rectangular") * .007 - m("head/head-triangular", "head/head-invertedtriangular") * .002 - m("head/head-diamond", "head/head-invertedtriangular") * .005), 0, 0] }, true);
  op(cheekBone, .045, { move: [(m("head/head-diamond") + m("head/head-invertedtriangular") * .5) * .006, 0, 0] }, true);
  op([.055, eye.y + .045, eye.z - .02], .065, { move: [(m("head/head-invertedtriangular") - m("head/head-triangular") - m("head/head-diamond")) * .005, 0, 0] }, true);
  op([0, eye.y + .06, eye.z], .08, { scale: [m("forehead/forehead-temple") * .06, m("forehead/forehead-scale-vert") * .14, 0] });

  op(jaw, .05, { move: [m("chin/chin-bones") * .008, -m("chin/chin-bones") * .002, 0] }, true);
  op([0, chin.y, chin.z - .012], .052, { scale: [m("chin/chin-width") * .28, m("chin/chin-height") * .18, 0], move: [0, -m("chin/chin-height") * .008, m("chin/chin-prominent") * .01] });

  op(cheekBone, .038, { move: [m("cheek/cheek-bones") * .0065, 0, m("cheek/cheek-bones") * .0025] }, true);
  op(cheek, .04, { move: [m("cheek/cheek-volume") * .006, 0, m("cheek/cheek-volume") * .004] }, true);

  op([eye.x, eye.y + .0065, ez + .002], .012, { move: [0, -.0036, 0] }, true); // pálpebra em repouso
  const eyeScale = m("eyes/eye-scale") * .07;
  op(eyeAt, .027, { scale: [eyeScale, eyeScale, 0], move: [m("eyes/eye-trans") * .0045, m("eyes/eye-height2") * .002, 0] }, true);
  op([eye.x + .016, eye.y, ez - .004], .014, { move: [0, m("eyes/eye-corner2") * .0028, 0] }, true);
  op([eye.x, eye.y + .008, ez + .004], .016, { move: [0, m("eyes/eye-height1") * .002, 0] }, true);
  op(browAt, .03, { move: [0, m("eyebrows/eyebrows-trans:down|up") * .005, 0] }, true);
  op([eye.x + .022, eye.y + .022, ez], .022, { move: [0, m("eyebrows/eyebrows-angle") * .004, 0] }, true);

  const noseAt = [0, nose.y + .006, nose.z - .014];
  op(noseAt, .032, { scale: [m("nose/nose-scale-horiz") * .28, m("nose/nose-scale-vert") * .16, m("nose/nose-scale-depth") * .25] });
  op([0, nose.y + .026, nose.z - .012], .018, { move: [0, 0, m("nose/nose-hump") * .005] });
  op([0, nose.y, nose.z], .015, { move: [0, m("nose/nose-point") * .004, 0] });
  op([0, nose.y + .016, nose.z - .004], .02, { move: [0, 0, m("nose/nose-curve") * .004] });

  op([0, mouth.y, mouth.z - .008], .037, { scale: [m("mouth/mouth-scale-horiz") * .2, 0, 0] });
  for (const [sign, id] of [[1, "upper"], [-1, "lower"]]) {
    const v = m(`mouth/mouth-${id}lip-volume`);
    op([0, mouth.y + sign * .006, mouth.z], .017, { scale: [0, v * .12 - .08, 0], move: [0, sign * v * .001, v * .0018] });
  }
  op([0, mouth.y + .007, mouth.z], .01, { move: [0, m("mouth/mouth-cupidsbow") * .002, 0] });
  op([ear, eye.y - .012, eye.z - .085], .04, { scale: Array(3).fill(m("ears/ear-scale") * .22) }, true);

  return (point) => {
    let x = point.x, y = point.y, z = point.z;
    for (const { at, r, s, d } of ops) {
      const dx = point.x - at.x, dy = point.y - at.y, dz = point.z - at.z;
      const q = (dx * dx + dy * dy + dz * dz) / (r * r);
      if (q > 4) continue;
      const w = Math.exp(-q * 1.6) * (1 - smooth(2.5, 4, q));
      x += (dx * s[0] + d[0]) * w; y += (dy * s[1] + d[1]) * w; z += (dz * s[2] + d[2]) * w;
    }
    return point.set(x, y, z);
  };
}

// ---- Ajuste ao esqueleto ----

const child = (name) => {
  const s = name.startsWith("Left") ? "Left" : name.startsWith("Right") ? "Right" : "";
  const bare = name.slice(s.length);
  const next = { Hips: "Spine", Spine: "Spine1", Spine1: "Spine2", Spine2: "Neck", Neck: "Head", Shoulder: "Arm", Arm: "ForeArm", ForeArm: "Hand", Hand: "HandMiddle1", UpLeg: "Leg", Leg: "Foot", Foot: "ToeBase" }[bare];
  if (next) return s && bare !== "Hips" ? s + next : next;
  const finger = /^Hand(\w+?)([12])$/.exec(bare);
  return finger ? `${s}Hand${finger[1]}${+finger[2] + 1}` : null;
};

/** Quanto cada osso engrossa conforme peso e musculatura (0,5 = neutro). */
export function girth(name, params) {
  const w = (params.weight ?? .5) - .5, mu = (params.muscle ?? .5) - .5;
  if (/Hand|Foot|Toe|Head/.test(name)) return 1 + w * .06;
  if (/Neck/.test(name)) return 1.07 + w * .2 + mu * .22;
  if (/Shoulder|Spine2/.test(name)) return 1 + w * .28 + mu * .2;
  if (/Spine|Hips/.test(name)) return 1 + w * .55;
  if (/ForeArm|Leg$/.test(name) && !/UpLeg/.test(name)) return 1 + w * .25 + mu * .22;
  return 1 + w * .38 + mu * .3; // braço e coxa
}

/**
 * Uma matriz por osso que leva o repouso da malha ao repouso do esqueleto:
 * translada a junta, alinha o segmento, estica no eixo e engrossa em volta dele.
 */
export function boneMatrices(data, target, params) {
  const src = Object.fromEntries(Object.entries(data.joints).map(([k, v]) => [k, V(...v)]));
  const height = (joints) => joints.Head.y - (joints.LeftFoot.y + joints.RightFoot.y) / 2;
  const overall = height(target) / height(src);
  const eye = faceAnchors(data).eye, eyes = target.LeftEye.clone().add(target.RightEye).multiplyScalar(.5);
  const size = overall * 1.07;
  // Os globos do Ara ficam à frente do centro dos olhos da malha nova: recua para não pender o pescoço.
  eyes.z -= .016 * size;
  const headMatrix = new THREE.Matrix4().makeTranslation(eyes.x, eyes.y, eyes.z).scale(V(size, size, size))
    .multiply(new THREE.Matrix4().makeTranslation(0, -eye.y, -eye.z));
  target = { ...target, Head: src.Head.clone().applyMatrix4(headMatrix) };
  // A coluna do Ara divide o tronco em outras alturas: usar as juntas dele esticava o peito em 1,6×.
  for (const name of ["Spine", "Spine1", "Spine2"]) {
    const t = (src[name].y - src.Hips.y) / (src.Neck.y - src.Hips.y);
    target[name] = target.Hips.clone().lerp(target.Neck, t);
  }
  return data.bones.map((name) => {
    const a = src[name], b = target[name];
    if (!a || !b) return new THREE.Matrix4();
    let next = child(name);
    if (!next || !src[next] || !target[next]) next = null;
    const radial = girth(name, params) * overall * ((params.gender ?? 1) > .5 && /Arm/.test(name) ? .88 : (params.gender ?? 1) > .5 && /Shoulder/.test(name) ? .93 : 1);
    if (name === "Head") return headMatrix;
    // pontas (dedo, pé) herdam a direção do segmento anterior
    let from = next ? src[next].clone().sub(a) : null, to = next ? target[next].clone().sub(b) : null;
    if (!from) {
      const prev = name.endsWith("ToeBase") ? name.replace("ToeBase", "Foot") : name.replace(/3$/, "2");
      from = src[prev] && prev !== name ? a.clone().sub(src[prev]) : V(0, 1, 0);
      to = target[prev] && prev !== name ? b.clone().sub(target[prev]) : V(0, 1, 0);
    }
    const along = next ? clamp(to.length() / from.length(), .6, 1.6) : overall;
    const dir = from.clone().normalize();
    const align = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
    const basis = new THREE.Matrix4().makeRotationFromQuaternion(align);
    const stretch = basis.clone().multiply(new THREE.Matrix4().makeScale(radial, along, radial)).multiply(basis.clone().invert());
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(dir, to.clone().normalize()));
    return new THREE.Matrix4().makeTranslation(b.x, b.y, b.z).multiply(turn).multiply(stretch)
      .multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z));
  });
}

function blend(matrices, data, i, point) {
  const out = V(), part = V();
  let total = 0;
  for (let k = 0; k < 4; k++) {
    const w = data.skinWeight[i * 4 + k] / 255;
    if (!w) continue;
    out.addScaledVector(part.copy(point).applyMatrix4(matrices[data.skinIndex[i * 4 + k]]), w);
    total += w;
  }
  return out.divideScalar(total || 1);
}

// ---- Roupa: a própria superfície, afastada e alisada (sempre há roupa) ----

export function outfitOf(params, colors = {}) {
  const pick = (id, slot, fallback) => params.garmentStyles?.[id]?.color || colors[slot] || fallback;
  const full = params.outfit && params.outfit !== "none" ? params.outfit : "";
  const topId = full || params.jacket && params.jacket !== "none" && params.jacket || params.top || "";
  const bottomId = full || params.bottom || "";
  const sleeve = /tank|sport|bikini|dress/i.test(topId) ? 0 : /tee|t_shirt|tshirt|polo|casual|blouse_short/i.test(topId) ? .42 : 1;
  const leg = /short|sport|skirt|swim|dress/i.test(bottomId) ? .45 : 1;
  return {
    sleeve, leg,
    top: pick(topId, "jacket", /suit/.test(topId) ? "#2b3244" : "#30333a"),
    bottom: pick(bottomId, "trousers", /jean|casual/.test(bottomId) ? "#3d5a80" : "#262b3a"),
    shoes: pick(params.shoes, "shoes", /sneak|sport|casual/.test(params.shoes || full) ? "#77787d" : "#1c1b20"),
  };
}

/** Para cada vértice: 0 pele, 1 parte de cima, 2 parte de baixo, 3 calçado. */
export function garmentRegions(data, outfit) {
  const src = data.joints, p = data.positions, n = p.length / 3, out = new Uint8Array(n);
  const project = (i, a, b) => {
    const ax = src[a], bx = src[b];
    const d = [bx[0] - ax[0], bx[1] - ax[1], bx[2] - ax[2]];
    return ((p[i * 3] - ax[0]) * d[0] + (p[i * 3 + 1] - ax[1]) * d[1] + (p[i * 3 + 2] - ax[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
  };
  const neckY = src.Neck[1], waistY = src.Spine[1] + .02;
  for (let i = 0; i < n; i++) {
    const name = data.bones[data.skinIndex[i * 4]], side = name.startsWith("Left") ? "Left" : "Right";
    const bare = name.replace(/^(Left|Right)/, ""), y = p[i * 3 + 1];
    if (/Foot|ToeBase/.test(bare)) out[i] = 3;
    else if (bare === "Leg") out[i] = project(i, `${side}Leg`, `${side}Foot`) > .93 ? 3 : outfit.leg > .5 ? 2 : 0;
    else if (bare === "UpLeg") out[i] = project(i, `${side}UpLeg`, `${side}Leg`) < outfit.leg * 2 ? 2 : 0;
    else if (bare === "Hips") out[i] = y > waistY ? 1 : 2;
    else if (/^Spine|Shoulder|^Neck/.test(bare)) {
      // gola redonda: na base do pescoço, mais baixa na frente
      const front = smooth(src.Neck[2] - .01, src.Neck[2] + .06, p[i * 3 + 2]);
      out[i] = y < neckY + .01 - .03 * front ? 1 : 0;
    }
    else if (bare === "Arm") out[i] = project(i, `${side}Arm`, `${side}ForeArm`) < Math.max(.08, outfit.sleeve * 2) ? 1 : 0;
    else if (bare === "ForeArm") out[i] = outfit.sleeve === 1 && project(i, `${side}ForeArm`, `${side}Hand`) < .94 ? 1 : 0;
  }
  return out;
}

function neighbours(index, count) {
  const list = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    list[a].add(b).add(c); list[b].add(a).add(c); list[c].add(a).add(b);
  }
  return list.map((set) => [...set]);
}

/** Alisa sob o tecido (forte no peito, no quadril e nos pés), regulariza as bordas e afasta pela normal. */
function dress(data, positions, index, regions) {
  const n = positions.length / 3, near = neighbours(index, n), p = data.positions;
  const chest = data.joints.Spine2[1], hip = data.joints.LeftUpLeg[1];
  // número de passadas cai aos poucos com a distância, para não marcar um degrau no tecido
  const strength = Uint8Array.from(regions, (region, i) => {
    const y = p[i * 3 + 1];
    const near2 = Math.max(Math.exp(-(((y - hip) / .11) ** 4)), p[i * 3 + 2] > 0 ? Math.exp(-(((y - chest) / .1) ** 4)) : 0);
    return region === 3 ? 16 : Math.round(3 + 13 * near2);
  });
  const edge = Array.from(regions, (region, i) => region > 0 && near[i].some((j) => !regions[j]));
  let current = positions.slice();
  for (let pass = 0; pass < 16; pass++) {
    const next = current.slice();
    for (let i = 0; i < n; i++) {
      if (!regions[i] || pass >= strength[i] && !edge[i]) continue;
      // borda (gola, punho, barra): média só com a própria borda, para tirar o serrilhado
      const group = edge[i] ? near[i].filter((j) => edge[j]) : near[i];
      if (group.length < 2) continue;
      for (let a = 0; a < 3; a++) {
        let sum = 0;
        for (const j of group) sum += current[j * 3 + a];
        next[i * 3 + a] = edge[i] ? (current[i * 3 + a] + sum / group.length) / 2 : sum / group.length;
      }
    }
    current = next;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(current, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal.array, lift = [0, .005, .005, .006];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) current[i * 3 + a] += normal[i * 3 + a] * lift[regions[i]];
  geometry.dispose();
  return current;
}

// ---- Cores ----

export function skinColor(params) {
  const mix = [["caucasian", "#d6a68b"], ["asian", "#c3966c"], ["african", "#6b422f"]];
  const share = (k) => (params[k] || 0) ** 3;
  const total = mix.reduce((s, [k]) => s + share(k), 0);
  const out = new THREE.Color(0, 0, 0), c = new THREE.Color();
  for (const [key, hex] of mix) {
    c.set(hex).multiplyScalar(total ? share(key) / total : key === "caucasian" ? 1 : 0);
    out.add(c);
  }
  if (params.skinTint && params.skinTint.toLowerCase() !== "#ffffff") out.multiply(c.set(params.skinTint).lerp(new THREE.Color(1, 1, 1), .25));
  return out;
}

const EYES = { brown: "#6b3f22", darkbrown: "#3a2114", green: "#5f7a46", blue: "#4a78a8", grey: "#7d8a92", gray: "#7d8a92", hazel: "#8a6a35" };

function paint(data, anchors, regions, params, outfit) {
  const covered = params.hair && params.hair !== "none";
  const p = data.positions, n = p.length / 3, out = new Float32Array(n * 3);
  const skin = skinColor(params), hair = new THREE.Color(params.hairColor || "#38251b");
  const lips = skin.clone().lerp(new THREE.Color("#9a4048"), .55), blush = skin.clone().lerp(new THREE.Color("#b5564e"), .35);
  const cloth = [null, outfit.top, outfit.bottom, outfit.shoes].map((hex) => hex && new THREE.Color(hex));
  const { eye, mouth } = anchors, color = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], ax = Math.abs(x);
    if (regions[i]) color.copy(cloth[regions[i]]);
    else {
      color.copy(skin);
      // couro cabeludo sob o cabelo: evita falhas claras entre as mechas
      const scalp = y > eye.y + .066 + Math.max(0, ax - .045) * -.25 || z < eye.z - .075 && y > eye.y + .03 || z < eye.z - .115 && y > eye.y - .04;
      if (covered && scalp && !(ax > anchors.ear * .9 && y < eye.y + .022)) color.copy(hair);
      const grain = Math.sin(i * 12.9898) * 43758.5453;
      color.multiplyScalar(1 + (grain - Math.floor(grain) - .5) * .05);
      if (z > eye.z - .03 && y < eye.y && y > anchors.chin.y - .01) {
        color.lerp(blush, Math.exp(-(((ax - .045) / .022) ** 2 + ((y - eye.y + .045) / .02) ** 2)) * .55);
        // lábios: elipse que afina nos cantos
        const u = x / .0245, half = .0085 * Math.max(0, 1 - u * u) ** .7;
        if (z > mouth.z - .022 && half) color.lerp(lips, 1 - smooth(half * .7, half * 1.15, Math.abs(y - mouth.y)));
      }
      // sobrancelhas: arco fino acima de cada olho
      const t = (ax - eye.x) / .027;
      if (z > eye.z - .005 && Math.abs(t) < 1) {
        const arch = eye.y + .0215 + .004 * (1 - (t - .25) ** 2), width = .0033 * (1 - .45 * Math.max(0, t));
        color.lerp(hair, (1 - smooth(width * .6, width * 1.3, Math.abs(y - arch))) * (1 - smooth(.8, 1, Math.abs(t))) * .85);
        // linha dos cílios na borda da pálpebra superior
        const lid = eye.y + .0042 * Math.max(0, 1 - ((ax - eye.x) / .016) ** 2);
        if (z > eye.z + .004 && Math.abs(ax - eye.x) < .017) color.lerp(hair, (1 - smooth(.001, .0028, Math.abs(y - lid))) * .6);
      }
    }
    color.toArray(out, i * 3);
  }
  return out;
}

function eyeTexture(params) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d"), iris = new THREE.Color(EYES[params.eyes] || EYES.brown);
  const disc = (r, style) => { g.fillStyle = style; g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = "#cbc0ba"; g.fillRect(0, 0, 256, 256);
  const fill = g.createRadialGradient(128, 128, 22, 128, 128, 70);
  fill.addColorStop(0, `#${iris.clone().offsetHSL(0, 0, .1).getHexString()}`);
  fill.addColorStop(1, `#${iris.clone().multiplyScalar(.45).getHexString()}`);
  disc(70, fill); disc(28, "#0a0706");
  g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.arc(148, 108, 8, 0, Math.PI * 2); g.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// ---- Montagem ----

const cache = new Map();
export function loadBlenderData(modelId) {
  const sex = modelId === "ara3d-female" ? "female" : "male";
  if (!cache.has(sex)) {
    const url = `${import.meta.env?.BASE_URL || "/"}models/blender-human/${sex}.bin`;
    cache.set(sex, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Malha nova não encontrada: ${url}`);
      return r.arrayBuffer();
    }).then(decode).catch((error) => { cache.delete(sex); throw error; }));
  }
  return cache.get(sex);
}

/** Pose das juntas e geometria, sem DOM: usado também nos testes. */
export function buildBody(data, { params, joints, colors = {}, lod = 1 }) {
  const anchors = faceAnchors(data), shape = faceShaper(anchors, params.modifiers);
  const matrices = boneMatrices(data, joints, params);
  const head = data.bones.indexOf("Head"), point = V();
  const p = data.positions, n = p.length / 3, shaped = new Float32Array(p);
  const female = (params.gender ?? 1) < .5, chestY = data.joints.Spine2[1] + .02, belly = data.joints.Spine[1] + .04;
  for (let i = 0; i < n; i++) {
    point.fromArray(p, i * 3);
    if (data.skinIndex[i * 4] === head || point.y > anchors.chin.y - .02) shape(point);
    else {
      const fat = Math.max(0, (params.weight ?? .5) - .5);
      if (fat && point.z > 0) point.z += fat * .09 * Math.exp(-((point.y - belly) ** 2 / .012 + point.x ** 2 / .03));
      if (female && point.z > 0) point.z += ((params.breastSize ?? .5) - .5) * .06 * Math.exp(-((point.y - chestY) ** 2 / .003 + (Math.abs(point.x) - .08) ** 2 / .003));
    }
    point.toArray(shaped, i * 3);
  }
  const outfit = outfitOf(params, colors), regions = garmentRegions(data, outfit);
  const colorsOut = paint({ ...data, positions: shaped }, anchors, regions, params, outfit);
  const fitted = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) blend(matrices, data, i, point.fromArray(shaped, i * 3)).toArray(fitted, i * 3);

  const full = lod ? data.index1 : data.index0;
  const used = lod ? n : data.cageVertices;
  const dressed = dress(data, fitted.subarray(0, used * 3), full, regions.subarray(0, used));
  // pele e tecido em dois grupos: rugosidades diferentes, dois desenhos por personagem
  const skinTris = [], clothTris = [], source = Array.from({ length: used }, (_, i) => i), copies = new Map();
  const colorList = Array.from(colorsOut.subarray(0, used * 3));
  for (let t = 0; t < full.length; t += 3) {
    const tri = [full[t], full[t + 1], full[t + 2]];
    if (tri.every((i) => regions[i])) { clothTris.push(...tri); continue; }
    const bare = tri.find((i) => !regions[i]);
    skinTris.push(...tri.map((i) => {
      if (!regions[i]) return i;
      if (!copies.has(i)) {
        copies.set(i, source.push(i) - 1);
        colorList.push(...colorsOut.subarray(bare * 3, bare * 3 + 3));
      }
      return copies.get(i);
    }));
  }
  const positions = new Float32Array(source.length * 3);
  source.forEach((i, at) => positions.set(dressed.subarray(i * 3, i * 3 + 3), at * 3));
  const eyes = ["l", "r"].map((side) => {
    const block = data[`eye${side}`], out = new Float32Array(block.length), uv = new Float32Array(block.length / 3 * 2);
    const box = new THREE.Box3();
    for (let i = 0; i < block.length; i += 3) box.expandByPoint(point.fromArray(block, i));
    const centre = box.getCenter(V()), radius = box.getSize(V()).x / 2;
    const moved = shape(centre.clone().setZ(centre.z + radius)).setZ(centre.z); // acompanha o deslocamento
    for (let i = 0; i < block.length; i += 3) {
      point.fromArray(block, i);
      uv[i / 3 * 2] = .5 + (point.x - centre.x) / (2 * radius);
      uv[i / 3 * 2 + 1] = .5 + (point.y - centre.y) / (2 * radius);
      point.sub(centre).add(moved).setZ(point.z - .0011).applyMatrix4(matrices[head]).toArray(out, i);
    }
    return { positions: out, uv, index: data[`eye${side}Index`] };
  });
  return { positions, source, colors: new Float32Array(colorList), skinTris, clothTris, eyes, matrices, anchors, shaped, regions };
}

const headBox = (positions, isHead) => {
  const box = new THREE.Box3(), v = V();
  for (let i = 0; i < positions.length / 3; i++) if (isHead(i)) box.expandByPoint(v.fromArray(positions, i * 3));
  return box;
};

/**
 * Troca a geometria visível de uma instância do Ara (gerada sem roupa) pela malha nova.
 * O cabelo do Ara é reaproveitado, reajustado ao crânio novo.
 */
export function swapToBlender(scene, data, { params, colors, lod = 1 }) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  const named = (mesh, name) => [mesh.material].flat().some((m) => m.name === name);
  const skin = meshes.find((m) => named(m, "Skin"));
  const skeleton = skin.skeleton;
  const boneName = (bone) => bone.name.replace(/^mixamorig:?/, "");
  const order = data.bones.map((name) => skeleton.bones.findIndex((b) => boneName(b) === name));
  if (order.some((i) => i < 0)) throw new Error("Esqueleto sem os ossos esperados pela malha nova");
  const joints = {};
  for (const bone of skeleton.bones) joints[boneName(bone)] = bone.getWorldPosition(V());

  const body = buildBody(data, { params, joints, colors, lod });
  const toBind = skin.matrixWorld.clone().invert();
  const owned = [];
  const attach = (geometry, material) => {
    geometry.applyMatrix4(toBind);
    geometry.computeVertexNormals();
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.position.copy(skin.position); mesh.quaternion.copy(skin.quaternion); mesh.scale.copy(skin.scale);
    skin.parent.add(mesh);
    mesh.bind(skeleton, skin.bindMatrix);
    mesh.frustumCulled = false; mesh.castShadow = skin.castShadow; mesh.receiveShadow = skin.receiveShadow;
    owned.push(geometry, ...[material].flat());
    return mesh;
  };
  const skinned = (geometry, indices, weights) => {
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
    return geometry;
  };

  const index = [...body.skinTris, ...body.clothTris];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(body.positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(body.colors, 3));
  geometry.setIndex(index);
  geometry.addGroup(0, body.skinTris.length, 0);
  geometry.addGroup(body.skinTris.length, body.clothTris.length, 1);
  skinned(geometry, body.source.flatMap((i) => [0, 1, 2, 3].map((k) => order[data.skinIndex[i * 4 + k]])), body.source.flatMap((i) => [0, 1, 2, 3].map((k) => data.skinWeight[i * 4 + k] / 255)));
  attach(geometry, [
    new THREE.MeshStandardMaterial({ name: "BlenderSkin", vertexColors: true, roughness: .55 }),
    new THREE.MeshStandardMaterial({ name: "BlenderCloth", vertexColors: true, roughness: .88 }),
  ]);

  const headBone = order[data.bones.indexOf("Head")];
  const eyeMap = eyeTexture(params);
  owned.push(eyeMap);
  for (const eye of body.eyes) {
    const g = new THREE.BufferGeometry(), count = eye.positions.length / 3;
    g.setAttribute("position", new THREE.BufferAttribute(eye.positions, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(eye.uv, 2));
    g.setIndex(new THREE.BufferAttribute(eye.index.slice(), 1));
    skinned(g, Array.from({ length: count * 4 }, (_, i) => i % 4 ? 0 : headBone), Array.from({ length: count * 4 }, (_, i) => i % 4 ? 0 : 1));
    attach(g, new THREE.MeshStandardMaterial({ name: "BlenderEyes", map: eyeMap, roughness: .12 }));
  }

  // Cabelo: mesma transformação que leva o crânio antigo (couro cabeludo para cima) ao novo.
  const oldPos = skin.geometry.attributes.position, oldWorld = new Float32Array(oldPos.count * 3), v = V();
  for (let i = 0; i < oldPos.count; i++) v.fromBufferAttribute(oldPos, i).applyMatrix4(skin.matrixWorld).toArray(oldWorld, i * 3);
  const brow = joints.LeftEye.y;
  const before = headBox(oldWorld, (i) => oldWorld[i * 3 + 1] > brow);
  const after = headBox(body.positions, (i) => body.positions[i * 3 + 1] > brow && data.bones[data.skinIndex[body.source[i] * 4]] === "Head");
  const a = before.getSize(V()), b = after.getSize(V()), from = before.getCenter(V()), to = after.getCenter(V());
  const fit = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
    .scale(V(b.x / a.x, b.y / a.y, b.z / a.z).multiplyScalar(1.035))
    .multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
  for (const mesh of meshes) {
    if (named(mesh, "Hair")) {
      const hair = mesh.geometry.clone();
      hair.applyMatrix4(mesh.matrixWorld).applyMatrix4(fit).applyMatrix4(mesh.matrixWorld.clone().invert());
      mesh.geometry = hair; owned.push(hair);
    } else mesh.removeFromParent();
  }
  return () => owned.forEach((item) => item.dispose());
}
