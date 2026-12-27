import test from "node:test";
import assert from "node:assert/strict";
import { applyNeedEffects, createNeeds, evolveNeeds } from "./needs.js";
import { createPersonality } from "./personality.js";
import { updateRelationship, getRelationship } from "./relationships.js";
import { scoreActions } from "./utility.js";
import { createNpcState, decideNpcActivity } from "./manager.js";
import { applyValidatedTurn, buildNarrativeContext, loadSocialWorld, makeAutonomousInitiative, normalizeWorldState, relationshipStage, saveSocialWorld, transitionSharedEvent, validateRawProposalJson, validateSemanticProposal } from "./narrativeState.js";

test("needs decay gradually, stay bounded, and respond to activities", () => {
  const needs = createNeeds(42);
  const afterHour = evolveNeeds(needs, 1);
  assert.ok(afterHour.hunger < needs.hunger);
  assert.ok(afterHour.hunger > needs.hunger - 6);
  assert.equal(applyNeedEffects(afterHour, { hunger: 200 }).hunger, 100);
});

test("personality is stable per ID and distinct across characters", () => {
  assert.deepEqual(createPersonality("a"), createPersonality("a"));
  assert.notDeepEqual(createPersonality("a"), createPersonality("b"));
});

test("relationships are pair-keyed and evolve gradually", () => {
  let relations = updateRelationship({}, "a", "b", { affinity: 1, familiarity: 2 });
  relations = updateRelationship(relations, "b", "a", { affinity: 1 });
  assert.equal(getRelationship(relations, "a", "b").affinity, 2);
  assert.equal(getRelationship(relations, "a", "b").familiarity, 2);
});

test("utility favors activities that answer urgent needs", () => {
  const person = { personality: createPersonality("hungry"), needs: { hunger: 5, energy: 80, social: 60, fun: 60, comfort: 60 }, pos: { x: 0, z: 0 }, random: () => 0.5 };
  const options = scoreActions(person, [{ x: 1, z: 1, kind: "place", buildingId: "cafe", buildingKind: "cafe" }, { x: 2, z: 2, kind: "place", buildingId: "bookshop", buildingKind: "bookshop" }], [], 12, 0);
  assert.equal(options[0].action.id, "eat");
});

test("decision rejects unreachable destinations and starts a routed interaction", () => {
  const character = { id: "npc-1" };
  const state = createNpcState(character, {});
  const person = { character, pos: { x: 0, z: 0 }, needs: { hunger: 0, energy: 70, social: 70, fun: 30, hygiene: 70, comfort: 50 }, personality: createPersonality(character.id), simulation: state, random: () => 0.2 };
  const destinations = [{ x: 5, z: 0, kind: "place", buildingId: "cafe", buildingKind: "cafe" }, { x: 1, z: 0, kind: "place", buildingId: "bookshop", buildingKind: "bookshop" }];
  const route = (_from, to) => to.x < 2 ? [{ x: to.x, z: to.z }] : [];
  const selected = decideNpcActivity(person, destinations, [person], 12, route);
  assert.equal(selected.destination.buildingId, "bookshop");
  assert.equal(person.activity, "walk");
  assert.equal(person.path.length, 1);
  assert.equal(person.interaction.action, "read");
});

test("personal disclosure builds a durable shared memory and moderate trust", () => {
  const now = 1_900_000_000_000;
  const proposal = { memories: [{ type: "personal_information", summary: "O jogador está preocupado com a faculdade.", importance: 72, certainty: .94, source: "player" }], emotions: [{ emotion: "affection", intensity: 9, certainty: .8, reason: "recebeu uma confidência" }] };
  const result = validateSemanticProposal(proposal, "Eu estou preocupado com a faculdade.", "Obrigado por confiar em mim.", now);
  let world = normalizeWorldState({});
  world.characters.npc = { personality: { kindness: 70, organization: 50 } };
  const applied = applyValidatedTurn(world, "npc", "turn-trust", result, now);
  const later = buildNarrativeContext(applied.world, "npc", "Lia", now + 60_000);
  assert.ok(later.relation.trust > 0 && later.relation.trust < 4);
  assert.match(later.memories, /faculdade/);
});

test("promise becomes a pending event, can be fulfilled, and transition is idempotent", () => {
  const now = 1_900_000_000_000;
  const proposal = { events: [{ type: "promise", description: "O jogador prometeu ajudar Lia no dia seguinte.", confidence: .96 }] };
  const promise = validateSemanticProposal(proposal, "Prometo que amanha vou te ajudar.", "Vou lembrar disso.", now);
  let world = applyValidatedTurn(normalizeWorldState({}), "npc", "turn-promise", promise, now).world;
  const event = world.characters.npc.sharedEvents[0];
  assert.equal(event.status, "pending");
  const fulfil = validateSemanticProposal({ eventTransitions: [{ eventId: event.id, status: "completed", certainty: .94 }] }, "Ja cumpri a promessa e te ajudei.", "Voce cumpriu o que disse.", now + 1, world.characters.npc.sharedEvents);
  assert.equal(fulfil.transitions.length, 1);
  world = applyValidatedTurn(world, "npc", "turn-fulfilled", fulfil, now + 1).world;
  const completed = world.characters.npc.sharedEvents.find((item) => item.id === event.id);
  assert.equal(completed.status, "completed");
  assert.ok(world.relationships["npc::player"].trust > 0);
  const repeated = transitionSharedEvent(world, "npc", event.id, `turn-fulfilled:${event.id}:completed`, "completed", now + 2);
  assert.equal(repeated.applied, false);
});

test("conflict creates emotional consequences and a later apology resolves it", () => {
  const now = 1_900_000_000_000;
  let world = normalizeWorldState({ characters: { npc: { personality: { kindness: 60, organization: 55 } } } });
  const conflict = validateSemanticProposal({}, "Eu odeio voce, nunca mais fale comigo.", "Isso me machuca.", now);
  world = applyValidatedTurn(world, "npc", "turn-conflict", conflict, now).world;
  const before = world.characters.npc.sharedEvents.find((item) => item.type === "unresolved_conflict");
  assert.equal(before.status, "pending");
  assert.ok(world.characters.npc.emotions.anger.intensity > 0);
  assert.ok(world.relationships["npc::player"].resentment > 0);
  const apology = validateSemanticProposal({}, "Me desculpa. Sinto muito pelo que fiz.", "Obrigado por tentar reparar isso.", now + 10, world.characters.npc.sharedEvents);
  world = applyValidatedTurn(world, "npc", "turn-apology", apology, now + 10).world;
  assert.equal(world.characters.npc.sharedEvents.find((item) => item.id === before.id).status, "completed");
  assert.ok(world.relationships["npc::player"].tension < 1.5);
});

test("a declared preference is remembered and included in later narrative context", () => {
  const now = 1_900_000_000_000;
  const proposal = { preferences: [{ topic: "lazer", value: "trilhas ao ar livre", source: "player", certainty: .95 }] };
  const result = validateSemanticProposal(proposal, "Eu adoro trilhas ao ar livre.", "Podemos falar disso depois.", now);
  const world = applyValidatedTurn(normalizeWorldState({}), "npc", "turn-preference", result, now).world;
  assert.equal(world.characters.npc.playerPreferences.lazer.value, "trilhas ao ar livre");
  assert.match(buildNarrativeContext(world, "npc", "Lia", now).memories, /trilhas ao ar livre/);
});

test("versioned shared state preserves relationship, emotion, memory, and event continuity", () => {
  const now = 1_900_000_000_000;
  const result = validateSemanticProposal({ memories: [{ type: "personal_information", summary: "O jogador está preocupado com a faculdade.", importance: 76, certainty: .9, source: "player" }] }, "Eu estou preocupado com a faculdade.", "Vamos conversar sobre isso.", now);
  const original = applyValidatedTurn(normalizeWorldState({}), "npc", "turn-continuity", result, now).world;
  original.relationships["npc::player"] = { affinity: 40, familiarity: 25, trust: 30, respect: 25, romanticInterest: 0, resentment: 0, compatibility: 50, tension: 0 };
  const restored = normalizeWorldState(JSON.parse(JSON.stringify(original)));
  assert.equal(relationshipStage(restored.relationships["npc::player"]), "Amigos");
  assert.match(buildNarrativeContext(restored, "npc", "Lia", now).memories, /faculdade/);
  const initiative = makeAutonomousInitiative(restored, "npc", now + 5_000);
  assert.ok(initiative.created);
  assert.ok(initiative.world.characters.npc.sharedEvents.some((event) => event.source === "npc"));
});

test("the same conflict has distinct consequences for different personalities", () => {
  const now = 1_900_000_000_000;
  const raw = validateSemanticProposal({}, "Eu odeio voce.", "Fiquei magoada.", now);
  const base = normalizeWorldState({ characters: { gentle: { personality: { kindness: 95, organization: 90 } }, guarded: { personality: { kindness: 15, organization: 10 } } } });
  const gentle = applyValidatedTurn(base, "gentle", "same-turn-a", raw, now).world;
  const guarded = applyValidatedTurn(base, "guarded", "same-turn-b", raw, now).world;
  assert.notEqual(gentle.relationships["gentle::player"].resentment, guarded.relationships["guarded::player"].resentment);
  assert.notEqual(gentle.characters.gentle.emotions.anger.intensity, guarded.characters.guarded.emotions.anger.intensity);
});

test("hypothetical plans do not become promises and model JSON is checked before use", () => {
  const result = validateSemanticProposal({ events: [{ type: "promise", description: "O jogador vai abandonar a faculdade.", confidence: .98 }] }, "Estou pensando em abandonar a faculdade.", "Vamos conversar com calma.", 1_900_000_000_000);
  assert.equal(result.events.length, 0);
  assert.throws(() => validateRawProposalJson("Não consegui gerar JSON válido."));
  assert.deepEqual(validateRawProposalJson("```json\n{\"memories\":[]}\n```"), { memories: [] });
});

test("legacy map relationship data migrates into the shared versioned store", () => {
  const original = globalThis.localStorage;
  const values = new Map([["vn_map_relationships", JSON.stringify({ npc: 32 })]]);
  globalThis.localStorage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  try {
    const migrated = loadSocialWorld();
    assert.equal(migrated.relationships["npc::player"].affinity, 32);
    saveSocialWorld(migrated);
    assert.equal(loadSocialWorld().relationships["npc::player"].affinity, 32);
  } finally {
    if (original === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = original;
  }
});
