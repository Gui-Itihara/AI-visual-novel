// (na pasta já coberta pelo npm test)
import test from "node:test";
import assert from "node:assert/strict";
import { ARA3D_DEFAULTS, normalizeCustomization } from "../avatarCustomization.js";
import { acceptModelAnswer, applyChanges, interpretDescription, undoChange } from "../characterIntelligence.js";

const get = (r) => Object.fromEntries(r.changes.map((c) => [c.field, c.value]));
const start = () => normalizeCustomization({ modelId: "ara3d-male", ara: ARA3D_DEFAULTS["ara3d-male"] });
const say = (draft, text, baseModifiers = null) => applyChanges(draft, interpretDescription(text, { modelId: draft.modelId, params: draft.ara.params }), { prompt: text, baseModifiers, seed: () => 7 });

test("criação pela descrição do exemplo", () => {
  const r = interpretDescription("Crie uma mulher adulta, alta, de porte atlético, cabelos castanhos longos e ondulados, olhos escuros, rosto oval e roupas sociais discretas.");
  const c = get(r);
  assert.deepEqual([r.create, r.gender, c.height, c.muscle, c.hair, c.hairColor, c.eyes, c.top, c.jacket], [true, "ara3d-female", .75, .68, "long01", "#4a2f1f", "darkbrown", "silk_blouse", "suit_jacket"]);
  assert.ok(c["mod:head/head-oval"] > 0);
  assert.ok(r.unsupported.some((u) => u.includes("ondulado")));
});

test("edições são incrementais e preservam o resto", () => {
  const base = { "nose/nose-hump": .4 };
  let d = say(start(), "Crie uma mulher alta com cabelos longos");
  assert.equal(d.ara.pendingModifiers, undefined, "o rosto novo já nasce na receita");
  d.ara.params.modifiers = { ...base };
  const before = structuredClone(d.ara);
  d = say(d, "Deixe o cabelo mais curto.", base);
  assert.equal(d.ara.faceSeed, 7);
  assert.deepEqual({ ...d.ara.params, hair: before.params.hair }, before.params);
  assert.equal(d.ara.params.hair, "bob02");
  d = say(d, "Aumente um pouco a musculatura.", base);
  assert.ok(d.ara.params.muscle > before.params.muscle && d.ara.params.muscle < before.params.muscle + .1);
  d = say(d, "Mude os olhos para castanhos.", base);
  assert.equal(d.ara.params.eyes, "brown");
  d = say(d, "Deixe o rosto mais fino.", base);
  assert.ok(d.ara.params.modifiers["head/head-scale-horiz"] < 0);
  assert.equal(d.ara.params.modifiers["nose/nose-hump"], .4, "feições da semente continuam");
  d = say(d, "Troque a roupa por uma roupa casual.", base);
  assert.equal(d.ara.params.bottom, "baggy_jeans");
  assert.equal(d.ara.params.height, before.params.height);
  assert.equal(undoChange(d).ara.params.bottom, before.params.bottom);
  assert.equal(normalizeCustomization(JSON.parse(JSON.stringify(d))).history.length, d.history.length);
});

test("preservar o rosto e modificar só o corpo", () => {
  const r = interpretDescription("Mantenha o rosto exatamente igual e modifique apenas o corpo: mais musculoso, olhos azuis e rosto mais fino", { params: { muscle: .4 } });
  assert.deepEqual(r.changes.map((c) => c.field), ["muscle"]);
});

test("resposta do modelo é filtrada", () => {
  const text = "um penteado diferente e estiloso";
  const r = acceptModelAnswer('{"campos":{"hair":"mohawk","eyes":"green","top":"armadura","age":0.1}}', text, interpretDescription(text));
  assert.deepEqual(get(r), { hair: "mohawk" });
  assert.deepEqual(acceptModelAnswer("sem json", text, interpretDescription(text)).changes, []);
  assert.equal(get(interpretDescription("homem de 12 anos", { create: true })).age >= .34, true);
});

test("personagens antigos continuam válidos", () => {
  const old = normalizeCustomization({ version: 1, modelId: "ara3d-female", ara: { faceSeed: 5, params: { hair: "bob02" } } });
  assert.deepEqual([old.ara.faceSeed, old.ara.params.hair, old.history.length], [5, "bob02", 0]);
});
