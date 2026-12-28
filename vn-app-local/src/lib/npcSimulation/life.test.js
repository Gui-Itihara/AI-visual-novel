import test from "node:test";
import assert from "node:assert/strict";
import { createPersonality } from "./personality.js";
import { appendMemory } from "./memory.js";
import { buildNarrativeContext, normalizeWorldState, transitionSharedEvent } from "./narrativeState.js";
import { mergeSimulationSnapshot } from "./persistence.js";
import { availableForSocial, endSocial, priorityLevel, startSocial } from "./brain.js";
import { catchUpWorld, pickPartner, resolveEncounter } from "./social.js";
import { scoreActions } from "./utility.js";
import { getRelationship, relationshipKey } from "./relationships.js";

const npc = (id, extra = {}) => ({ character: { id, name: id.toUpperCase(), ...extra }, personality: createPersonality(id), needs: { hunger: 80, energy: 80, social: 40, fun: 60, hygiene: 80, comfort: 70 }, pos: { x: 0, z: 0 }, random: () => .5, activity: "idle" });

test("map snapshot never erases conversation memories or emotions", () => {
  const now = Date.now();
  const world = normalizeWorldState({ characters: { a: { memories: [{ id: "m", summary: "Gosta de chá", at: now }], sharedEvents: [{ id: "e" }], emotions: { affection: { intensity: 40 } }, emotionsUpdatedAt: now } } });
  const next = mergeSimulationSnapshot(world, [npc("a")], now);
  assert.equal(next.characters.a.memories.length, 1);
  assert.equal(next.characters.a.sharedEvents.length, 1);
  assert.equal(next.characters.a.emotions.affection.intensity, 40);
});

test("world memories cannot push out player memories", () => {
  let state = { memories: [{ id: "p", summary: "do jogador", importance: 50, at: 1 }] };
  for (let i = 0; i < 200; i++) state = appendMemory(state, { id: `w${i}`, source: "world", summary: "x", importance: 30, at: i + 2 });
  assert.ok(state.memories.some((m) => m.id === "p"));
  assert.equal(state.memories.filter((m) => m.source === "world").length, 20);
});

test("encounters persist relations, spread gossip and reach the dialogue prompt", () => {
  let world = normalizeWorldState({});
  world = resolveEncounter(world, npc("a"), npc("b"), { kind: "conflict", now: 1000 }).world;
  assert.ok(getRelationship(world.relationships, "a", "b").tension > 0);
  world = resolveEncounter(world, npc("a"), npc("c"), { kind: "gossip", now: Date.now() }).world;
  assert.ok(world.characters.c.memories.some((m) => m.heardFrom === "a" && m.summary.includes("Discuti com B")));
  assert.match(buildNarrativeContext(world, "a", "A").prompt, /Relações com outros moradores:\n- /);
});

test("secrets are never gossiped", () => {
  const world = normalizeWorldState({ characters: { a: { memories: [{ id: "s", type: "secret", shareable: true, summary: "segredo do jogador", at: 1 }] } } });
  const next = resolveEncounter(world, npc("a"), npc("b"), { kind: "gossip" }).world;
  assert.ok(!next.characters.b.memories.some((m) => m.summary.includes("segredo")));
});

test("romance needs both characters marked as adults", () => {
  const world = normalizeWorldState({ relationships: { [relationshipKey("a", "b")]: { affinity: 90, familiarity: 90, compatibility: 90 } } });
  const minorPair = new Set(), adultPair = new Set();
  for (let i = 0; i < 100; i++) {
    let s = i; const rng = () => ((s = (s * 37 + 11) % 101) / 101);
    minorPair.add(resolveEncounter(world, npc("a", { adult: true }), npc("b"), { rng }).kind);
    s = i; adultPair.add(resolveEncounter(world, npc("a", { adult: true }), npc("b", { adult: true }), { rng }).kind);
  }
  assert.ok(!minorPair.has("romance"));
  assert.ok(adultPair.has("romance"));
});

test("orders and conversations block social interruptions; activities resume", () => {
  const a = npc("a"), b = npc("b");
  assert.equal(priorityLevel({ ...a, command: { type: "wait" } }), 1);
  assert.ok(!availableForSocial({ ...a, playerConversationActive: true }));
  assert.ok(!availableForSocial({ ...a, activity: "walk" }));
  b.activity = "interacting"; b.interaction = { action: "read", remaining: 20 };
  startSocial(a, b, 5, "chat"); endSocial(b);
  assert.equal(b.activity, "interacting");
  assert.equal(b.interaction.action, "read");
});

test("resentment keeps NPCs from approaching and from sharing places", () => {
  const a = npc("a"), b = npc("b");
  assert.equal(pickPartner(a, [b], { [relationshipKey("a", "b")]: { resentment: 80, affinity: 0, familiarity: 50 } }), null);
  b.pos = { x: 5, z: 0 };
  const dest = [{ x: 5, z: 0, kind: "park", slotId: "s" }];
  const neutral = scoreActions(a, dest, [b], 12)[0].score;
  a.relationWith = () => ({ resentment: 60, tension: 40 });
  assert.ok(scoreActions(a, dest, [b], 12)[0].score < neutral);
});

test("sleeping at home wins at night when tired", () => {
  const a = npc("a"); a.needs.energy = 15;
  assert.equal(scoreActions(a, [{ x: 1, z: 1, kind: "home", buildingId: "h" }, { x: 1, z: 1, kind: "park", slotId: "p" }], [], 1)[0].action.id, "sleep");
});

test("life goes on while the map is closed, only after real absence", () => {
  const now = Date.now(), people = [npc("a"), npc("b")];
  const fresh = normalizeWorldState({ characters: { a: { lastSimulated: now - 1000 } } });
  assert.equal(catchUpWorld(fresh, people, now).encounters, 0);
  const old = normalizeWorldState({ characters: { a: { lastSimulated: now - 3_600_000 } } });
  const result = catchUpWorld(old, people, now);
  assert.ok(result.encounters > 0);
  assert.ok(result.world.characters.a.memories.length > 0);
});

test("a broken promise is remembered", () => {
  const world = normalizeWorldState({ characters: { a: { sharedEvents: [{ id: "e", type: "promise", description: "voltar amanhã", status: "scheduled" }] } } });
  const next = transitionSharedEvent(world, "a", "e", "t", "expired").world;
  assert.match(next.characters.a.memories[0].summary, /não cumpriu/);
});
