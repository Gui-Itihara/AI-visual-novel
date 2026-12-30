import test from "node:test";
import assert from "node:assert/strict";
import { appraiseMessage, reactionForReply } from "./appraisal.js";
import { createNaturalBlinker } from "./idle.js";
import { createDirector } from "./director.js";
import { eventFor } from "./reactions.js";
import { createFrameGate } from "./scheduler.js";
import { loadRig, saveRig } from "./calibration.js";
import { createFaceAnimator } from "./animator.js";

function seeded(seed = 7) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

/** Roda uma mensagem e devolve o pico de cada canal nos primeiros 4 s. */
function react(text, { persona = "", relation, seed = 3, tag } = {}) {
  const director = createDirector({ random: seeded(seed) });
  director.setPersona(persona);
  const appraisal = appraiseMessage(text, { persona, relation });
  director.userMessage(appraisal, text, 0);
  if (tag) director.reply(reactionForReply(tag, appraisal), 100);
  const peak = {};
  for (let t = 0; t <= 4000; t += 50) {
    for (const [k, v] of Object.entries(director.sample(t).channels)) if (Math.abs(v) > Math.abs(peak[k] || 0)) peak[k] = v;
  }
  return { peak, director, appraisal };
}

test("piscadas têm intervalos, durações e padrões variados", () => {
  const blinker = createNaturalBlinker(seeded(11));
  const blinks = [];
  let previous = null;
  for (let t = 0; t < 600000; t += 10) {
    blinker.update(t);
    if (blinker.last && blinker.last !== previous) { previous = blinker.last; blinks.push(blinker.last); }
  }
  const gaps = blinks.slice(1).map((b, i) => b.at - blinks[i].at);
  assert.ok(new Set(gaps.map((g) => Math.round(g / 200))).size > 15, "intervalos variados");
  assert.ok(gaps.some((g) => g < 700), "há piscada dupla");
  assert.ok(gaps.some((g) => g > 6000), "há pausa longa");
  assert.ok(blinks.some((b) => b.long) && blinks.filter((b) => b.long).length < blinks.length / 4);
  assert.ok(Math.max(...gaps) < 12000);
});

test("repouso fica imóvel a maior parte do tempo e não repete em ciclo", () => {
  const director = createDirector({ random: seeded(5) });
  const yaw = [];
  for (let t = 0; t < 180000; t += 100) yaw.push(director.sample(t).channels.headYaw);
  assert.ok(yaw.filter((v) => Math.abs(v) < .005).length > yaw.length * .5);
  const changes = [];
  for (let i = 1; i < yaw.length; i++) if (yaw[i] !== yaw[i - 1]) changes.push(i);
  assert.ok(new Set(changes.slice(1).map((c, i) => c - changes[i])).size > 5, "sem período fixo");
});

test("pensamento longo não alterna a cabeça de um lado para o outro", () => {
  const director = createDirector({ random: seeded(9) });
  director.userMessage(appraiseMessage("Você é muito bonita"), "x", 0);
  const yaws = new Set();
  for (let t = 0; t < 60000; t += 100) {
    const s = director.sample(t);
    if (s.state === "pensando") yaws.add(s.channels.headYaw.toFixed(3));
  }
  assert.equal(yaws.size, 1);
});

test("elogio gera sorriso, rubor e desvio de olhar antes de o modelo responder", () => {
  const { peak, director, appraisal } = react("Você é muito bonita.", { persona: "tímida" });
  assert.equal(eventFor(appraisal), "compliment_shy");
  assert.ok(peak.smileL > .25 && peak.blush > .6 && Math.abs(peak.gazeX) > .45);
  assert.ok(director.events.some((e) => e.name === "compliment_shy"));
});

test("carinho, tristeza e irritação são distintos", () => {
  const love = react("Estava com saudades de você.", { relation: { affinity: 50 } });
  const sad = react("Hoje estou muito triste.");
  const angry = react("Você me deixou muito bravo.");
  assert.equal(eventFor(love.appraisal), "affection_received");
  assert.equal(eventFor(sad.appraisal), "sadness_detected");
  assert.equal(eventFor(angry.appraisal), "anger_detected");
  assert.ok(love.peak.smileL > .5 && sad.peak.smileL < .3);
  assert.ok(sad.peak.browInner > .5);
  assert.ok(angry.peak.lean < -.2 && angry.peak.lipPress > .2);
});

test("outras formas de elogiar e a negação", () => {
  for (const text of ["que linda", "adoro o seu sorriso", "você ficou muito gata", "você é uma pessoa incrível"]) {
    assert.equal(appraiseMessage(text).cue, "compliment", text);
  }
  assert.notEqual(appraiseMessage("você não é bonita").cue, "compliment");
});

test("personalidade muda a reação ao mesmo elogio", () => {
  const shy = react("Você é muito bonita", { persona: "tímida" }).peak;
  const lively = react("Você é muito bonita", { persona: "alegre", relation: { affinity: 40 } }).peak;
  assert.ok(shy.blush > lively.blush);
  assert.ok(lively.smileL > shy.smileL);
});

test("a tag do modelo não corta a reação inicial", () => {
  const { director } = react("Você é muito bonita", { persona: "tímida", tag: "feliz" });
  const names = director.events.map((e) => e.name);
  assert.ok(names.indexOf("compliment_shy") >= 0);
});

test("transição entre emoções é gradual e o repouso não sobrescreve a reação", () => {
  const director = createDirector({ random: seeded(4) });
  const animator = createFaceAnimator({ blinker: { update: () => 0 }, random: seeded(4) });
  director.userMessage(appraiseMessage("Estou muito feliz em te ver"), "x", 0);
  let previous = null;
  for (let t = 0; t < 7000; t += 33) {
    if (t === 2013) director.userMessage(appraiseMessage("Hoje estou muito triste"), "x", t);
    const { channels, state } = animator.update(director, t);
    if (previous) assert.ok(Math.abs(channels.smileL - previous.smileL) < .2, `salto em ${t}`);
    if (t > 3300 && t < 4000) { assert.equal(state, "reagindo"); assert.ok(channels.browInner > .4); }
    previous = channels;
  }
});

test("renderização desacelera parada e durante a geração", () => {
  const gate = createFrameGate();
  const frame = { state: "repouso", blinking: false, channels: { a: 0 }, blink: 0, head: { yaw: 0, pitch: 0, roll: 0 } };
  assert.ok(gate.shouldDraw(frame, 0));
  assert.ok(!gate.shouldDraw(frame, 50));
  assert.ok(gate.shouldDraw(frame, 200));
  assert.ok(gate.shouldDraw({ ...frame, blink: .5 }, 230));
  assert.ok(gate.interval({ ...frame, state: "pensando" }) > gate.interval({ ...frame, state: "reagindo" }));
});

test("retrato recusado pelo detector fica registrado", () => {
  const data = {};
  const storage = { getItem: (k) => data[k], setItem: (k, v) => { data[k] = v; } };
  saveRig("a", "img", null, storage);
  assert.deepEqual(loadRig("a", "img", storage), { rejected: true });
  assert.equal(loadRig("a", "outra", storage), null);
});
