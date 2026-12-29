import test from "node:test";
import assert from "node:assert/strict";
import { appraiseMessage, moodExpression, reactionForReply, reactionFromEmotions } from "./appraisal.js";
import { CHANNELS, EXPRESSIONS, expressionChannels } from "./expressions.js";
import { createDirector } from "./director.js";

test("expressões usam apenas canais conhecidos", () => {
  for (const [name, preset] of Object.entries(EXPRESSIONS)) {
    for (const channel of Object.keys(preset)) assert.ok(CHANNELS.includes(channel), `${name}.${channel}`);
  }
});

test("interpreta reencontro, tristeza, elogio e hostilidade", () => {
  assert.equal(appraiseMessage("Estou muito feliz em te ver novamente!").expression, "reconhecimento");
  assert.equal(appraiseMessage("Estou muito triste hoje.").cue, "distress");
  assert.equal(appraiseMessage("Você é muito linda", { persona: "tímida" }).expression, "constrangimento");
  assert.equal(appraiseMessage("eu te odeio", { persona: "séria" }).expression, "irritacao");
});

test("negação não é lida como palavra solta", () => {
  assert.notEqual(appraiseMessage("Não estou triste").cue, "distress");
  assert.equal(appraiseMessage("Não estou feliz").cue, "distress");
  assert.notEqual(appraiseMessage("Eu nunca te odeio").cue, "hostility");
  assert.equal(appraiseMessage("Não sei, mas estou muito triste").cue, "distress");
});

test("contexto muda a reação", () => {
  const friend = appraiseMessage("estou mal", { relation: { affinity: 60 } });
  const stranger = appraiseMessage("estou mal");
  assert.ok(friend.intensity > stranger.intensity);
  const previous = appraiseMessage("Estou muito triste hoje");
  assert.equal(appraiseMessage("pois é", { previous }).cue, "distress");
  const hurt = appraiseMessage("que bom te ver", { mood: { anger: { intensity: 50 } } });
  assert.equal(hurt.expression, "curiosidade");
});

test("tag da resposta combina com a fala do jogador", () => {
  const sad = appraiseMessage("Estou muito triste hoje");
  assert.equal(reactionForReply("triste", sad).expression, "preocupacao");
  assert.equal(reactionForReply("feliz", sad).expression, "empatia");
  assert.equal(reactionFromEmotions([{ emotion: "anger", intensity: 30 }]).expression, "irritacao");
  assert.equal(moodExpression({ sadness: { intensity: 5 } }).expression, "neutro");
});

test("percorre os estados de uma conversa e volta ao repouso", () => {
  const director = createDirector({ random: () => .5 });
  director.setTyping(true, 0);
  assert.equal(director.sample(10).state, "recebendo");
  const appraisal = appraiseMessage("Estou muito feliz em te ver!");
  director.userMessage(appraisal, "Estou muito feliz em te ver!", 100);
  assert.equal(director.sample(200).state, "lendo");
  assert.equal(director.sample(2500).state, "pensando");
  director.reply(reactionForReply("feliz", appraisal), 3000);
  const reacting = director.sample(3600);
  assert.equal(reacting.state, "reagindo");
  assert.ok(reacting.channels.smileL > .6);
  director.replyComplete(reactionForReply("feliz", appraisal), "Que bom!", 3700);
  assert.equal(director.sample(5300).state, "respondendo");
  assert.equal(director.sample(7700).state, "retornando");
  const rest = director.sample(11000);
  assert.equal(rest.state, "repouso");
  assert.equal(rest.channels.smileL, 0);
});

test("análise tardia não contradiz a reação e erro não trava o rosto", () => {
  const director = createDirector({ random: () => .5 });
  const appraisal = appraiseMessage("Estou muito triste");
  director.userMessage(appraisal, "x", 0);
  director.replyComplete(reactionForReply("triste", appraisal), "Sinto muito.", 100);
  director.refine(reactionFromEmotions([{ emotion: "happiness", intensity: 30 }]), 200);
  assert.equal(director.sample(300).expression, "preocupacao");
  director.fail(400);
  assert.equal(director.sample(5000).state, "repouso");
});

test("intensidade é limitada", () => {
  assert.equal(expressionChannels("alegria", 5).smileL, EXPRESSIONS.alegria.smileL);
});
