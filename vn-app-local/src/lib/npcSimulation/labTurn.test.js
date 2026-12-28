import test from "node:test";
import assert from "node:assert/strict";
import { backgroundAnalysis, withDeadline } from "./labTurn.js";
import { decide, expressedInterest, interpretMessage, turnEffects } from "./socialBrain.js";

const never = () => new Promise(() => {});

test("geração pendurada termina por tempo ou cancelamento", async () => {
  await assert.rejects(withDeadline(never, { idleMs: 20 }), { reason: "timeout" });
  const controller = new AbortController();
  const pending = withDeadline(never, { controller });
  controller.abort("cancelled");
  await assert.rejects(pending, { reason: "cancelled" });
});

test("análise lenta, inválida ou substituída aplica o turno uma única vez", async () => {
  for (const task of [never, async () => { throw new Error("JSON inválido"); }]) {
    const applied = [];
    await backgroundAnalysis(task, (r) => applied.push(r), 20).settled;
    assert.deepEqual(applied, [null]);
  }
  const applied = [];
  const job = backgroundAnalysis(never, (r) => applied.push(r));
  job.flush(); job.flush();
  assert.deepEqual(applied, [null]);
  await job.settled;
  assert.equal(applied.length, 1);
});

test("JSON com tipos errados não lança exceção", () => {
  const msg = interpretMessage("Hoje está quente.");
  for (const analysis of [null, "x", { events: {}, emotions: "feliz", memories: [null] }, { preferences: 3, eventTransitions: {} }])
    assert.doesNotThrow(() => turnEffects({ text: "Hoje está quente.", reply: "Sim.", msg, decision: { outcome: "none" }, analysis }));
});

test("convite para comer considera fome, personalidade, relação e a vontade dita", () => {
  assert.equal(interpretMessage("Você gostaria de comer algo?").action, null);
  const msg = interpretMessage("Vamos comer alguma coisa juntos?");
  assert.deepEqual([msg.kind, msg.action], ["invitation", "eat"]);
  const base = { needs: { energy: 70, hunger: 75 }, personality: { sociability: 50 } };
  assert.equal(decide(msg, base).outcome, "accept");
  assert.notEqual(decide(msg, { ...base, personality: { sociability: 5 } }).outcome, "accept");
  assert.notEqual(decide(msg, { ...base, relation: { resentment: 60 } }).outcome, "accept");
  assert.notEqual(decide(msg, { ...base, needs: { hunger: 95 } }).outcome, "accept");
  assert.equal(expressedInterest("Acho que poderia me lembrar de comer?"), "eat");
  assert.equal(expressedInterest("Não estou com fome."), null);
});
