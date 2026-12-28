// Movimento: segue a rota com giro limitado, aceleração, desvio de pessoas e
// recuperação com número fixo de tentativas.
export const MAX_RECOVERIES = 3;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function setPath(agent, path, { recovering = false } = {}) {
  agent.path = path;
  agent.progress = { best: Infinity, time: 0 };
  if (!recovering) agent.recoveries = 0;
}
export function turnToward(agent, heading, dt, rate = 3.5) {
  const diff = wrap(heading - (agent.heading || 0));
  agent.heading = wrap((agent.heading || 0) + clamp(diff, -rate * dt, rate * dt));
}
function remaining(agent) {
  let total = 0, previous = agent.pos;
  for (const point of agent.path) { total += distance(previous, point); previous = point; }
  return total;
}
function lookahead(agent, nav, reach) {
  let previous = agent.pos, left = reach;
  for (const point of agent.path) {
    const length = distance(previous, point);
    if (length >= left) {
      const t = left / length, target = { x: previous.x + (point.x - previous.x) * t, z: previous.z + (point.z - previous.z) * t };
      return nav.lineClear(agent.pos, target) ? target : agent.path[0];
    }
    left -= length; previous = point;
  }
  return nav.lineClear(agent.pos, previous) ? previous : agent.path[0];
}

// Resultado: "idle" | "moving" | "arrived" | "repath" | "failed".
export function stepAgent(agent, dt, { nav, neighbors = [], cruise = 1.2 }) {
  agent.moveSpeed = agent.moveSpeed || 0;
  agent.passing = Math.max(0, (agent.passing || 0) - dt);
  if (!nav.isFree(agent.pos.x, agent.pos.z)) {
    const out = nav.nearestFree(agent.pos);
    if (out) { agent.pos.x = out.x; agent.pos.z = out.z; }
  }
  const path = agent.path || [];
  while (path.length > 1 && (distance(agent.pos, path[0]) < .4 || (distance(agent.pos, path[1]) < distance(path[0], path[1]) && nav.lineClear(agent.pos, path[1])))) path.shift();
  const had = path.length > 0;
  if (had && path.length === 1 && distance(agent.pos, path[0]) < .2) path.shift();

  if (!path.length) {
    // Para aos poucos em vez de travar no lugar.
    agent.moveSpeed = Math.max(0, agent.moveSpeed - 3.2 * dt);
    const x = agent.pos.x + Math.sin(agent.heading || 0) * agent.moveSpeed * dt, z = agent.pos.z + Math.cos(agent.heading || 0) * agent.moveSpeed * dt;
    if (agent.moveSpeed && nav.isFree(x, z)) { agent.pos.x = x; agent.pos.z = z; } else agent.moveSpeed = 0;
    return had ? "arrived" : "idle";
  }

  const target = lookahead(agent, nav, .9);
  let desired = Math.atan2(target.x - agent.pos.x, target.z - agent.pos.z), slow = 1;
  if (!agent.passing) for (const other of neighbors) {
    const d = distance(agent.pos, other);
    if (d > 1.8 || d < .01) continue;
    const bearing = wrap(Math.atan2(other.x - agent.pos.x, other.z - agent.pos.z) - desired);
    if (Math.abs(bearing) > 1.2) continue;
    // Frente a frente, os dois desviam para o mesmo lado relativo e se cruzam.
    desired += (bearing > .05 ? -1 : 1) * (1.8 - d) * .7;
    slow = Math.min(slow, clamp((d - .45) / 1.1, .25, 1));
  }
  const diff = wrap(desired - (agent.heading || 0));
  turnToward(agent, desired, dt, agent.moveSpeed < .4 ? 5 : 3.8);

  const left = remaining(agent);
  const facing = Math.abs(diff) > 1.3 ? 0 : Math.cos(diff) ** 2;
  const wanted = Math.min(cruise * facing * slow, Math.sqrt(2 * 1.4 * left) + .15);
  agent.moveSpeed += clamp(wanted - agent.moveSpeed, -3.2 * dt, 1.7 * dt);

  const step = agent.moveSpeed * dt;
  let moved = false;
  if (step > 0) for (const bend of [0, .3, -.3, .65, -.65]) {
    const heading = agent.heading + bend;
    const x = agent.pos.x + Math.sin(heading) * step, z = agent.pos.z + Math.cos(heading) * step;
    if (!nav.isFree(x, z)) continue;
    if (!agent.passing && neighbors.some((o) => { const next = Math.hypot(x - o.x, z - o.z); return next < .55 && next < distance(agent.pos, o); })) continue;
    agent.pos.x = x; agent.pos.z = z; agent.heading = wrap(agent.heading + bend * .35); moved = true;
    break;
  }
  if (!moved && step > 0) agent.moveSpeed *= .5;

  agent.progress = agent.progress || { best: Infinity, time: 0 };
  if (left < agent.progress.best - .3) { agent.progress.best = left; agent.progress.time = 0; }
  else agent.progress.time += dt;
  if (agent.progress.time < 2.5) return "moving";
  agent.recoveries = (agent.recoveries || 0) + 1;
  agent.progress = { best: Infinity, time: 0 };
  if (agent.recoveries > MAX_RECOVERIES) { agent.path = []; agent.moveSpeed = 0; return "failed"; }
  if (agent.recoveries >= 2) {
    agent.passing = 3;
    const center = nav.nearestFree({ x: (Math.floor(agent.pos.x * 2) + .5) / 2, z: (Math.floor(agent.pos.z * 2) + .5) / 2 });
    if (center) { agent.pos.x = center.x; agent.pos.z = center.z; }
  }
  return "repath";
}
