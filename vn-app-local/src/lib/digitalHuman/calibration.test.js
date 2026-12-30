import test from "node:test";
import assert from "node:assert/strict";
import { loadRig, rigFromLandmarks, rigFromManual, saveRig } from "./calibration.js";
import { createFaceAnimator } from "./animator.js";
import { toBlendshapes } from "./blendshapes.js";
import { createDirector } from "./director.js";
import { appraiseMessage } from "./appraisal.js";

function face(noseX = .5) {
  const p = Array.from({ length: 478 }, () => ({ x: .5, y: .5 }));
  const set = (i, x, y) => { p[i] = { x, y }; };
  set(33, .33, .4); set(133, .43, .4); set(159, .38, .385); set(145, .38, .415); set(468, .38, .4); set(469, .4, .4);
  set(362, .57, .4); set(263, .67, .4); set(386, .62, .388); set(374, .62, .412); set(473, .62, .4); set(474, .64, .4);
  set(61, .42, .62); set(291, .58, .62); set(13, .5, .618); set(14, .5, .622); set(1, noseX, .52); set(152, .5, .76);
  return p;
}

test("landmarks viram um rig simétrico", () => {
  const rig = rigFromLandmarks(face(), { mouthSmileLeft: .4, mouthSmileRight: .6 });
  assert.equal(rig.eyes[0].hh, rig.eyes[1].hh);
  assert.ok(Math.abs(rig.mouth.seam - .62) < 1e-9);
  assert.equal(rig.rest.smile, .5);
});

test("rejeita rosto de perfil ou incompleto", () => {
  assert.equal(rigFromLandmarks(face(.62)), null);
  assert.equal(rigFromLandmarks([]), null);
});

test("calibração manual e cache por imagem", () => {
  const rig = rigFromManual({ eyeL: { x: .4, y: .4 }, eyeR: { x: .6, y: .4 }, mouthL: { x: .43, y: .6 }, mouthR: { x: .57, y: .6 } });
  const data = {};
  const storage = { getItem: (k) => data[k], setItem: (k, v) => { data[k] = v; } };
  saveRig("a", "img1", rig, storage);
  assert.equal(loadRig("a", "img1", storage).source, "manual");
  assert.equal(loadRig("a", "img2", storage), null);
});

test("animador suaviza e alimenta morph targets", () => {
  const director = createDirector({ random: () => .5 });
  director.userMessage(appraiseMessage("socorro, ouvi um barulho"), "socorro", 0);
  director.reply(appraiseMessage("socorro, ouvi um barulho"), 10);
  const animator = createFaceAnimator({ blinker: { update: () => 0 } });
  animator.update(director, 600);
  let previous = 0, frame;
  for (let now = 633; now < 1600; now += 33) {
    frame = animator.update(director, now);
    assert.ok(Math.abs(frame.channels.lidWide - previous) < .35, "sem saltos");
    previous = frame.channels.lidWide;
  }
  const shapes = toBlendshapes(frame);
  assert.ok(shapes.eyeWideLeft > .3 && shapes.mouthStretchLeft > .2);
  assert.ok(Object.values(shapes).every((v) => v >= 0 && v <= 1));
});

test("temperamento altera a expressão", () => {
  const smile = (persona) => {
    const d = createDirector({ random: () => .5 });
    d.setPersona(persona);
    const a = appraiseMessage("consegui!");
    d.userMessage(a, "consegui!", 0);
    d.reply(a, 10);
    return d.sample(900).channels.smileL;
  };
  assert.ok(smile("fria e séria") < smile("gentil"));
});
