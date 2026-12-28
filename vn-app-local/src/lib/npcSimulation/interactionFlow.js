// Fases de uma interação: approach → align → enter → active → exit.
// Usa o mesmo person.interaction de beginInteraction/completeActivity.
import { affordancesFor } from "./affordances.js";
import { completeActivity } from "./brain.js";
import { setPath, turnToward } from "./steering.js";

export const FAILURES = { incompatible: "Objeto incompatível com essa atividade.", occupied: "Objeto ocupado.", unreachable: "Objeto inacessível.", invalid: "Ponto de interação inválido." };
const TRANSITION = 1.2;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const fail = (reason) => ({ ok: false, reason, message: FAILURES[reason] });

function release(person, { reservations }) {
  const key = person.interaction?.objectId;
  if (reservations.get(key) === person.character.id) reservations.delete(key);
  person.interaction = null; person.activity = "idle"; person.wait = 2; setPath(person, []);
}

// Encerra o que estiver em curso; "next" só roda depois que o personagem estiver em pé.
export function cancelInteraction(person, ctx, next = null) {
  const i = person.interaction;
  if (i && (i.phase === "enter" || i.phase === "active" || i.phase === "exit")) { i.phase = "exit"; person.pending = next; return; }
  release(person, ctx); person.pending = null; next?.();
}

export function requestInteraction(person, destination, actionId, ctx) {
  const action = destination && affordancesFor(destination).find((a) => a.id === actionId);
  if (!action) return fail("incompatible");
  const spec = destination.use;
  if (!spec || !ctx.nav.isFree(spec.approach.x, spec.approach.z)) return fail("invalid");
  const key = spec.key || destination.slotId;
  if (ctx.reservations.has(key) && ctx.reservations.get(key) !== person.character.id) return fail("occupied");
  if (dist(person.pos, spec.approach) > spec.reach && !ctx.nav.findPath(person.pos, spec.approach).length) return fail("unreachable");
  const start = () => {
    ctx.reservations.set(key, person.character.id);
    person.interaction = { action: actionId, effects: action.needs, duration: action.duration, remaining: action.duration, objectId: key, place: destination.buildingId, spec, phase: "approach", blend: 0, completed: false };
    person.activity = "walk"; person.target = { ...spec.approach };
    setPath(person, ctx.nav.findPath(person.pos, spec.approach));
  };
  cancelInteraction(person, ctx, start);
  return { ok: true };
}

export function tickInteraction(person, dt, gameMinutes, ctx) {
  const i = person.interaction;
  if (!i?.phase) return null;
  const { spec } = i;
  if (i.phase === "approach") {
    if (person.path.length) return null;
    if (dist(person.pos, spec.approach) > spec.reach) { release(person, ctx); return fail("unreachable"); }
    i.phase = "align"; person.activity = "interacting"; person.moveSpeed = 0;
  } else if (i.phase === "align") {
    const gap = dist(person.pos, spec.approach);
    person.pos = lerp(person.pos, spec.approach, Math.min(1, dt / (gap || 1)));
    turnToward(person, spec.yaw, dt, 4);
    const diff = Math.atan2(Math.sin(spec.yaw - person.heading), Math.cos(spec.yaw - person.heading));
    if (gap < .05 && Math.abs(diff) < .03) { person.heading = spec.yaw; i.phase = "enter"; }
  } else if (i.phase === "enter") {
    i.blend = Math.min(1, i.blend + dt / TRANSITION);
    person.pos = lerp(spec.approach, spec.anchor, i.blend);
    if (i.blend === 1) i.phase = "active";
  } else if (i.phase === "active") {
    i.remaining = Math.max(0, i.remaining - gameMinutes);
    if (!i.remaining) { i.completed = true; i.phase = "exit"; }
  } else {
    i.blend = Math.max(0, i.blend - dt / TRANSITION);
    person.pos = lerp(spec.approach, spec.anchor, i.blend);
    if (!i.blend) {
      const key = i.objectId, next = person.pending;
      if (i.completed) completeActivity(person);
      ctx.reservations.delete(key); person.interaction = null; person.activity = "idle"; person.wait = 2; person.pending = null;
      next?.();
    }
  }
  return null;
}
