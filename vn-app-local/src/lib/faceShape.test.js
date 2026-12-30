import test from "node:test";
import assert from "node:assert/strict";
import { CONTROL, composeModifiers, normalizeShape, setRegionShape } from "./faceShape.js";
import { applyChanges, interpretDescription, mergeFace } from "./characterIntelligence.js";
import { ara3dInput, normalizeCustomization } from "./avatarCustomization.js";

const fields = (r) => Object.fromEntries(r.changes.map((c) => [c.field, c.value]));
const saved = (modifiers = { "nose/nose-hump": .2 }) => normalizeCustomization({ modelId: "ara3d-male", ara: { faceSeed: 42, params: { modifiers } } });
const reload = (value) => normalizeCustomization(JSON.parse(JSON.stringify(value)));

test("o pedido de exemplo vira morphs reais de rosto e anatomia", () => {
  const text = "crie um homem de rosto mais quadrado, mandíbula marcada, nariz largo, olhos levemente estreitos e corpo atlético";
  const result = interpretDescription(text);
  const f = fields(result);
  assert.ok(f["mod:head/head-square"] > 0);
  assert.ok(f["mod:chin/chin-bones"] > 0);
  assert.ok(f["mod:nose/nose-scale-horiz"] > 0);
  assert.ok(f["mod:eyes/eye-height2"] < 0 && f["mod:eyes/eye-height2"] > -.4, "levemente é menor que o padrão");
  assert.ok(f.muscle > .6 && f["mod:torso/torso-vshape"] > 0);
  assert.equal(f.height, undefined);
  const next = applyChanges(saved(), result, { seed: () => 7 });
  const merged = mergeFace(next.ara, next.ara.pendingModifiers, {});
  assert.equal(merged.params.modifiers["eyes/eye-height2"], merged.params.modifiers["eyes/eye-height2:decr|incr"]);
});

test("adjetivo de um traço não vira altura, musculatura nem largura do rosto", () => {
  const f = fields(interpretDescription("maçãs do rosto altas e mandíbula forte, rosto com queixo fino", { params: {} }));
  assert.equal(f.height, undefined);
  assert.equal(f.muscle, undefined);
  assert.equal(f["mod:head/head-scale-horiz"], undefined);
  assert.ok(f["mod:cheek/cheek-bones"] && f["mod:chin/chin-bones"] && f["mod:chin/chin-width"]);
});

test("cada traço pega só o próprio adjetivo", () => {
  const f = fields(interpretDescription("nariz fino com lábios carnudos", { params: {} }));
  assert.equal(JSON.stringify(f["mod:nose/nose-scale-horiz"]).includes("-"), true);
  assert.ok(JSON.stringify(f["mod:mouth/mouth-upperlip-volume"]).includes("0.") && !JSON.stringify(f["mod:mouth/mouth-upperlip-volume"]).includes("-"));
});

test("cintura fina é informada como não suportada em vez de fingir", () => {
  const result = interpretDescription("cintura fina", { params: {} });
  assert.equal(result.changes.length, 0);
  assert.match(result.unsupported.join(), /cintura/);
});

test("receita antiga, sem formato base, gera exatamente a mesma entrada", () => {
  const draft = saved();
  assert.equal(draft.ara.shape, undefined);
  assert.deepEqual(ara3dInput(draft).params.modifiers, { "nose/nose-hump": .2 });
});

test("formato por região persiste, mistura só a região e é reversível", () => {
  const draft = saved({ "nose/nose-hump": .2, "chin/chin-width": .4 });
  draft.ara.shape = setRegionShape(null, "nose", "broad", .5);
  const input = ara3dInput(reload(draft)).params.modifiers;
  assert.equal(input["nose/nose-scale-horiz"], .275);
  assert.equal(input["chin/chin-width"], .4);
  assert.deepEqual(ara3dInput(reload(draft)), ara3dInput(draft));
  draft.ara.shape = setRegionShape(draft.ara.shape, "nose", "");
  assert.deepEqual(ara3dInput(draft).params.modifiers, draft.ara.params.modifiers);
});

test("ajuste explícito parte do valor visível e prevalece sobre o formato", () => {
  const draft = saved({});
  draft.ara.shape = setRegionShape(null, "all", "broad");
  const ara = mergeFace(draft.ara, { "nose/nose-scale-horiz": { delta: -.3 } });
  assert.equal(ara3dInput({ ...draft, ara }).params.modifiers["nose/nose-scale-horiz"], .25);
  assert.ok(ara.shape.pinned.includes("nose/nose-scale-horiz"));
  assert.ok(ara3dInput({ ...draft, ara }).params.modifiers["mouth/mouth-scale-horiz"] > 0);
});

test("formato inválido é descartado e controles bilaterais mudam os dois lados", () => {
  assert.equal(normalizeShape({ regions: { nose: { preset: "x", amount: 1 }, torso: { preset: "soft", amount: 1 } } }), null);
  assert.equal(CONTROL["eyes/eye-scale"].keys.length, 2);
  const out = composeModifiers({}, setRegionShape(null, "eyes", "heart"));
  assert.equal(out["eyes/eye-scale"], out["eyes/eye-scale:decr|incr"]);
});
