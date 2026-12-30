import test from "node:test";
import assert from "node:assert/strict";
import { applyChanges, interpretDescription } from "./characterIntelligence.js";
import { ARA3D_DEFAULTS, normalizeCustomization } from "./avatarCustomization.js";

const fields = (result) => Object.fromEntries(result.changes.map((c) => [c.field, c.value]));
const saved = () => normalizeCustomization({ modelId: "ara3d-male", characterId: "a", ara: { ...ARA3D_DEFAULTS["ara3d-male"], faceSeed: 123, params: { modifiers: { "chin/chin-width": 0.4 } } } });

test("tronco: a IA ajusta ombros e peitoral preservando rosto e seed", () => {
  const draft = saved();
  const result = interpretDescription("deixe os ombros mais largos e aumente o peitoral", { params: draft.ara.params });
  const changes = fields(result);
  assert.ok(changes["mod:armslegs/upperarm-shoulder-muscle"].delta > 0);
  assert.ok(changes["mod:torso/torso-muscle-pectoral"].delta > 0);
  const next = applyChanges(draft, result, { baseModifiers: draft.ara.params.modifiers });
  assert.equal(next.ara.faceSeed, 123);
  assert.equal(next.ara.params.modifiers["chin/chin-width"], 0.4);
  assert.ok(next.ara.params.modifiers["armslegs/upperarm-shoulder-muscle"] > 0);
  assert.deepEqual(normalizeCustomization(JSON.parse(JSON.stringify(next))).ara.params, next.ara.params);
});

test("tronco conta como corpo: pedir para manter o corpo bloqueia o ajuste", () => {
  const result = interpretDescription("mantenha o corpo, olhos azuis e ombros largos", { params: saved().ara.params });
  assert.deepEqual(Object.keys(fields(result)), ["eyes"]);
});

test("tronco estreito diminui", () => {
  const changes = fields(interpretDescription("tronco mais estreito", { params: saved().ara.params }));
  assert.ok(changes["mod:torso/torso-scale-horiz"].delta < 0);
});
