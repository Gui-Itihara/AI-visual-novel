import test from "node:test";
import assert from "node:assert/strict";
import { newAraRecipe, playerRecipe, revertRecipe, seedFace, upgradeRecipe } from "./araFoundation.js";
import { composeModifiers, setRegionShape } from "./faceShape.js";
import { ARA3D_DEFAULTS, ara3dInput, normalizeCustomization } from "./avatarCustomization.js";
import { interpretDescription, mergeFace } from "./characterIntelligence.js";

const twin = "eyes/eye-scale:decr|incr";
const legacy = () => normalizeCustomization({ modelId: "ara3d-male", ara: { faceSeed: 42, params: { modifiers: { "eyes/eye-scale": .4, [twin]: .4, "mouth/mouth-trans:down|up": .2 } } } });

test("receita antiga gera exatamente a mesma entrada", () => {
  const input = ara3dInput(legacy());
  assert.deepEqual(input.params.modifiers, legacy().ara.params.modifiers);
  assert.equal(ara3dInput({ modelId: "ara3d-female", ara: { faceSeed: 5, params: {} } }).params.modifiers, undefined);
});

test("conversão remove só o dobro, sobrevive à recarga e pode ser desfeita", () => {
  const draft = legacy();
  const next = normalizeCustomization(JSON.parse(JSON.stringify({ ...draft, ara: upgradeRecipe(draft.ara) })));
  assert.deepEqual(next.ara.params.modifiers, { "eyes/eye-scale": .4, "mouth/mouth-trans:down|up": .2 });
  assert.equal(next.ara.faceSeed, 42);
  assert.deepEqual(revertRecipe(next.ara), draft.ara);
  assert.equal(upgradeRecipe(next.ara), next.ara);
});

test("gêmeo sozinho passa para o ID simples, e sem feições não há conversão", () => {
  assert.deepEqual(upgradeRecipe({ params: {} }, { [twin]: .3 }).params.modifiers, { "eyes/eye-scale": .3 });
  const bare = { faceSeed: 1, params: {} };
  assert.equal(upgradeRecipe(bare), bare);
});

test("rosto por semente é estável, limitado e diferente por sexo", () => {
  assert.deepEqual(seedFace(9, "ara3d-female"), seedFace(9, "ara3d-female"));
  assert.notDeepEqual(seedFace(9, "ara3d-female"), seedFace(10, "ara3d-female"));
  for (let seed = 0; seed < 500; seed++) {
    const face = seedFace(seed, "ara3d-female");
    assert.ok(Object.values(face).every((v) => Math.abs(v) <= .5));
    assert.ok(face["chin/chin-prominent"] < .1 && face["chin/chin-width"] < 0);
    assert.ok(!Object.keys(face).some((id) => /:(decr\|incr|in\|out)$/.test(id)));
  }
});

test("personagem novo usa a fundação 2, com um morph por controle", () => {
  const ara = newAraRecipe("ara3d-female", ARA3D_DEFAULTS["ara3d-female"], 123);
  const draft = normalizeCustomization({ modelId: "ara3d-female", ara });
  assert.equal(draft.ara.foundation, 2);
  assert.equal(draft.ara.params.hairTint, draft.ara.params.hairColor);
  assert.deepEqual(ara3dInput(draft).params.modifiers, seedFace(123, "ara3d-female"));
  const edited = mergeFace(draft.ara, { "eyes/eye-scale": .5 });
  assert.equal(edited.params.modifiers["eyes/eye-scale"], .5);
  assert.equal(edited.params.modifiers[twin], undefined);
  assert.equal(composeModifiers(edited.params.modifiers, setRegionShape(null, "eyes", "heart"), 2)[twin], undefined);
});

test("descrição da pessoa define ascendência e cor de cabelo sem citar pele ou cabelo", () => {
  const read = (text) => Object.fromEntries(interpretDescription(text).changes.map((c) => [c.field, c.value]));
  assert.ok(read("Crie uma mulher negra, alta").african > .8);
  assert.ok(read("Crie um homem asiático").asian > .8);
  assert.equal(read("Crie uma mulher ruiva").hairColor, "#8a3b1c");
  assert.equal(read("Crie um homem jovem, loiro").hairColor, "#c9a35f");
  assert.equal(read("Crie um homem de olhos negros e cabelo negro").african, undefined);
  assert.equal(read("Crie uma mulher negra de olhos verdes").eyes, "green");
});

test("mapa: sem receita nasce na fundação 2, com receita não muda", () => {
  const defaults = ARA3D_DEFAULTS["ara3d-female"];
  const fresh = playerRecipe({ modelId: "production", ara: null }, "ara3d-female", defaults);
  assert.deepEqual([fresh.modelId, fresh.ara.foundation, fresh.ara.params.carry], ["ara3d-female", 2, "none"]);
  const saved = legacy();
  assert.equal(playerRecipe(saved, "ara3d-male", ARA3D_DEFAULTS["ara3d-male"]).ara, saved.ara);
});
