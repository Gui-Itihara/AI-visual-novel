import test from "node:test";
import assert from "node:assert/strict";
import { createNavigation } from "./navigation.js";
import { stepAgent } from "./steering.js";
import { tickInteraction } from "./interactionFlow.js";
import { labNavigationOptions, labDestinations, LAB_SPAWN } from "../labWorld.js";
import { concludeTurn, decide, interpretMessage, openIntent, replyStance, setConversation, startAction, tickAction } from "./socialBrain.js";

const nav = createNavigation(labNavigationOptions()), destinations = labDestinations(nav);
const make = () => ({ person: { character: { id: "a" }, pos: { ...LAB_SPAWN }, heading: 0, path: [], activity: "idle", needs: { energy: 73, hunger: 70 }, personality: { sociability: 55, curiosity: 60 }, visits: {} }, env: { nav, destinations, ctx: { nav, reservations: new Map() } } });
function run(person, env, until) {
  for (let n = 0; n < 90000 && !until(); n++) {
    if (!person.interaction?.phase || person.interaction.phase === "approach") stepAgent(person, 1 / 30, { nav });
    if (person.activity === "walk" && !person.path.length && !person.interaction) person.activity = "idle";
    tickInteraction(person, 1 / 30, 1, env.ctx); tickAction(person, env);
  }
  assert.ok(until());
}
const active = (p) => p.interaction?.phase === "active";
function turn({ person, env }, text, reply, topic = null) {
  const msg = interpretMessage(text, { topic });
  const decision = decide(msg, { needs: person.needs, personality: person.personality, interest: topic });
  const execution = decision.action ? startAction(person, decision.action, env) : null;
  return { msg, ...concludeTurn(person, env, { decision, execution, reply }) };
}

test("cenário do sono: a decisão sobrevive ao fim da conversa e ela dorme na cama", () => {
  const w = make(); setConversation(w.person, w.env, true);
  const first = turn(w, "Você está com sono?", "Sinto um pouco de fadiga... acho que preciso encontrar um lugar tranquilo para me deitar um pouco.");
  assert.equal(first.execution, null);
  const second = turn(w, "Boa, é melhor você descansar mesmo. Se deite e durma", "Obrigada, descansar um pouco é exatamente o que eu preciso!", "rest");
  assert.deepEqual([second.msg.kind, second.execution.type], ["order", "sleep"]);
  setConversation(w.person, w.env, false);
  run(w.person, w.env, () => active(w.person));
  assert.equal(w.person.interaction.spec.posture, "lie");
  run(w.person, w.env, () => !openIntent(w.person) && !w.person.interaction);
  assert.equal(w.person.socialRun.status, "completed");
  assert.equal(w.person.command, null);
  assert.equal(w.env.ctx.reservations.size, 0);
});

test("concordância, possibilidade e recusa são diferentes", () => {
  assert.deepEqual(replyStance("Sim, acho que vou descansar."), { stance: "accepted", action: "rest" });
  assert.equal(replyStance("Talvez eu devesse dormir.").stance, "possibility");
  assert.equal(replyStance("Agora não vou dormir.").stance, "declined");
  assert.equal(replyStance("Que legal!").stance, "none");
  assert.equal(interpretMessage("Vamos dormir?").kind, "invitation");
  assert.equal(interpretMessage("Você deveria descansar.").kind, "suggestion");
  assert.equal(interpretMessage("Talvez você devesse dormir.").kind !== "order", true);
  const w = make();
  assert.equal(turn(w, "Você está com sono?", "Um pouco. Vou dormir agora.").execution.type, "sleep");
});

for (const [text, type] of [["Vamos comer juntos?", "eat"], ["Quer assistir televisão comigo?", "watch_tv"], ["Se deite e descanse.", "rest"], ["Leia um livro.", "read"]]) test(`aceita e conclui: ${type}`, () => {
  const w = make();
  assert.equal(turn(w, text, "Claro, vamos lá.").execution.type, type);
  run(w.person, w.env, () => active(w.person));
  if (type === "rest") assert.equal(w.person.interaction.spec.posture, "lie");
  run(w.person, w.env, () => !openIntent(w.person) && !w.person.interaction);
  assert.equal(w.person.socialRun.status, "completed");
});

test("recusa mantém a atividade; nova ordem no caminho substitui a anterior", () => {
  const w = make();
  startAction(w.person, "read", w.env);
  const first = w.person.socialRun;
  w.person.needs.energy = 10;
  assert.equal(turn(w, "Vamos treinar?", "Melhor não, estou cansada.").execution, null);
  assert.equal(w.person.socialRun, first);
  w.person.needs.energy = 73;
  turn(w, "Coma alguma coisa.", "Certo.");
  assert.equal(first.status, "cancelled");
  run(w.person, w.env, () => w.person.socialRun.status === "completed");
});

test("cama indisponível, caminho perdido e urgência", () => {
  const w = make();
  const bed = destinations.find((d) => d.actions?.includes("sleep"));
  w.env.ctx.reservations.set(bed.use.key || bed.slotId, "outro");
  assert.equal(startAction(w.person, "sleep", w.env).type, "rest");
  for (const d of destinations.filter((d) => d.actions?.includes("rest"))) w.env.ctx.reservations.set(d.use.key || d.slotId, "outro");
  assert.equal(startAction(w.person, "sleep", w.env).status, "impossible");

  const x = make(); startAction(x.person, "sleep", x.env);
  // Perdeu a rota no meio do caminho: a intenção é retomada.
  x.person.interaction = null; x.person.path = []; x.person.command = null; x.env.ctx.reservations.clear();
  tickAction(x.person, x.env);
  assert.equal(x.person.interaction.action, "sleep");
  x.person.needs.hunger = 3; tickAction(x.person, x.env);
  assert.equal(x.person.socialRun.status, "suspended");
  x.person.needs.hunger = 60; run(x.person, x.env, () => x.person.socialRun.status === "completed");
});
