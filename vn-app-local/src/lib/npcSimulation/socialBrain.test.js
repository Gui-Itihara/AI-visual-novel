import test from "node:test";
import assert from "node:assert/strict";
import { createNavigation } from "./navigation.js";
import { stepAgent } from "./steering.js";
import { requestInteraction, tickInteraction } from "./interactionFlow.js";
import { labNavigationOptions, labDestinations, LAB_SPAWN } from "../labWorld.js";
import { applyValidatedTurn, createEmptyWorldState, relevantMemories } from "./narrativeState.js";
import { decide, interpretMessage, setConversation, startAction, tickAction, turnEffects } from "./socialBrain.js";

const nav = createNavigation(labNavigationOptions()), destinations = labDestinations(nav);
const make = () => ({ person: { character: { id: "a" }, pos: { ...LAB_SPAWN }, heading: 0, path: [], activity: "idle", needs: { energy: 80, hunger: 80 }, visits: {} }, env: { nav, destinations, ctx: { nav, reservations: new Map() } } });
function run(person, env, until) {
  for (let n = 0; n < 60000 && !until(); n++) {
    if (!person.interaction?.phase || person.interaction.phase === "approach") stepAgent(person, 1 / 30, { nav });
    if (person.activity === "walk" && !person.path.length && !person.interaction) person.activity = "idle";
    tickInteraction(person, 1 / 30, 1, env.ctx); tickAction(person, env);
  }
  assert.ok(until());
}
const ctx = (extra = {}) => ({ needs: { energy: 80, hunger: 80 }, personality: { sociability: 60, curiosity: 60 }, relation: {}, ...extra });
const walk = interpretMessage("Vamos dar uma volta?");

test("interpreta os tipos de mensagem sem transformar tudo em ordem", () => {
  const cases = [["Você gosta de música?", "question"], ["Você gosta de comida?", "question"], ["Hoje está muito quente.", "comment"], ["Estou cansado.", "comment"], ["Podíamos ir à praça.", "suggestion"], ["Pode me acompanhar?", "request"], ["Espere aqui.", "order"], ["Quer assistir televisão comigo?", "invitation"], ["Fiquei chateado com você.", "emotional"], ["Amanhã podemos sair juntos.", "plan"], ["Você deveria experimentar ler um livro.", "suggestion"], ["Vamos dar uma volta?", "invitation"]];
  for (const [text, kind] of cases) assert.equal(interpretMessage(text).kind, kind, text);
  for (const text of ["Você gosta de comida?", "Estou cansado.", "Hoje está muito quente.", "Você gosta de ler?"]) assert.equal(interpretMessage(text).action, null, text);
});

test("necessidades, personalidade e relação mudam a decisão", () => {
  assert.equal(decide(walk, ctx()).outcome, "accept");
  const tired = decide(walk, ctx({ needs: { energy: 10 } }));
  assert.deepEqual([tired.outcome, tired.alternative, tired.reason], ["alternative", "rest", "está cansado"]);
  assert.notEqual(decide(walk, ctx({ personality: { sociability: 5, curiosity: 30 } })).outcome, "accept");
  assert.notEqual(decide(walk, ctx({ relation: { resentment: 70 } })).outcome, "accept");
  assert.equal(decide(interpretMessage("Você parece cansado."), ctx()).action, null);
  assert.equal(decide(interpretMessage("Você parece cansado."), ctx({ needs: { energy: 20 } })).action, "rest");
});

test("passeio aceito é percorrido e concluído", () => {
  const { person, env } = make();
  assert.equal(startAction(person, "walk", env).status, "accepted");
  run(person, env, () => person.socialRun.status === "started");
  run(person, env, () => person.socialRun.status === "completed");
  assert.notDeepEqual(person.pos, LAB_SPAWN);
});

test("ação sem objeto ou ocupada é informada como impossível", () => {
  const { person, env } = make();
  assert.equal(startAction(person, "swim", env).status, "impossible");
  env.ctx.reservations.set("sofa", "outro");
  assert.equal(startAction(person, "watch_tv", env).status, "impossible");
});

test("retoma a atividade interrompida pela conversa", () => {
  const { person, env } = make();
  requestInteraction(person, destinations.find((d) => d.actions?.includes("read")), "read", env.ctx);
  setConversation(person, env, true);
  assert.equal(person.interaction, null);
  tickAction(person, env);
  assert.equal(person.interaction, null);
  setConversation(person, env, false);
  tickAction(person, env);
  assert.equal(person.interaction.action, "read");
});

test("sequência de conversa: elogio, promessa, plano e lembrança, sem gravar nada", () => {
  let writes = 0;
  globalThis.localStorage = { getItem: () => null, setItem: () => writes++ };
  let world = createEmptyWorldState();
  const say = (text, now) => {
    const msg = interpretMessage(text), decision = decide(msg, ctx());
    const effects = turnEffects({ text, msg, decision, now, existingEvents: world.characters.a?.sharedEvents });
    world = applyValidatedTurn(world, "a", `t${now}`, effects, now).world;
  };
  say("Hoje está muito quente.", 1000);
  assert.equal(world.characters.a.memories.length, 0);
  say("Gostei muito de passar o dia com você.", 2000);
  const affinity = world.relationships[Object.keys(world.relationships)[0]].affinity;
  assert.ok(affinity > 0 && affinity <= 2);
  say("Podíamos ir à praça.", 3000);
  assert.equal(world.characters.a.sharedEvents.length, 0);
  say("Prometo que vou te ajudar com a mudança.", 4000);
  say("Amanhã vamos visitar a praça.", 5000);
  assert.deepEqual(world.characters.a.sharedEvents.map((e) => e.type), ["promise", "meeting"]);
  assert.ok(relevantMemories(world.characters.a, 5, 6000).some((m) => /praça/.test(m.summary)));
  assert.equal(writes, 0);
  delete globalThis.localStorage;
});
