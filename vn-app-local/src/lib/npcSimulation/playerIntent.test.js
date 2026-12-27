import test from "node:test";
import assert from "node:assert/strict";
import { actionAcknowledgement, commandPriority, interpretPlayerIntent, mayRunAutonomy } from "./playerIntent.js";

test("player follow and stop requests are contextual and distinguish questions", () => {
  assert.deepEqual(interpretPlayerIntent("Me siga."), { type: "follow" });
  assert.deepEqual(interpretPlayerIntent("Você poderia me seguir?"), { type: "follow" });
  assert.deepEqual(interpretPlayerIntent("Pare de me seguir"), { type: "stop_follow" });
  assert.equal(interpretPlayerIntent("Por que você não me segue?"), null);
  assert.deepEqual(interpretPlayerIntent("Não quero que você me siga"), { type: "stop_follow" });
});

test("wait, destination, sit, and routine intents map to available action vocabulary", () => {
  assert.deepEqual(interpretPlayerIntent("Me espere aqui"), { type: "wait" });
  assert.deepEqual(interpretPlayerIntent("Vamos até aquela cafeteria"), { type: "go_to", destination: "cafe" });
  assert.deepEqual(interpretPlayerIntent("Sente aqui comigo"), { type: "sit_together" });
  assert.deepEqual(interpretPlayerIntent("Pode voltar para sua rotina"), { type: "resume_routine" });
});

test("explicit commands outrank conversation and autonomy; failure never promises completion", () => {
  const follow = interpretPlayerIntent("Me siga");
  assert.equal(commandPriority(follow), 3);
  assert.equal(mayRunAutonomy({ command: follow, playerConversationActive: true }), false);
  assert.equal(mayRunAutonomy({ playerConversationActive: true }), false);
  assert.equal(mayRunAutonomy({}), true);
  assert.match(actionAcknowledgement(follow, { ok: false, message: "Não há rota." }, "Ara"), /Não há rota/);
});
