// Navegação: grade fina (0,5 m) já "inflada" pelo raio do personagem, A* com
// custo por superfície/folga e suavização. Não depende de three.js.
const WALKABLE = new Set(["g", "s", "r"]);
export const AGENT_RADIUS = .3;

export function createNavigation({ layout, tile = 2, res = .5, radius = AGENT_RADIUS, circles = [], boxes = [], solids = [] }) {
  const width = layout[0].length * tile, depth = layout.length * tile;
  const cols = Math.round(width / res), rows = Math.round(depth / res), size = cols * rows;
  const free = new Uint8Array(size), penalty = new Float32Array(size), component = new Int32Array(size);
  const centerX = (i) => (i % cols + .5) * res, centerZ = (i) => (Math.floor(i / cols) + .5) * res;
  const tileAt = (x, z) => layout[Math.floor(z / tile)]?.[Math.floor(x / tile)];

  for (let i = 0; i < size; i++) {
    const x = centerX(i), z = centerZ(i);
    free[i] = [[-radius, -radius], [radius, -radius], [-radius, radius], [radius, radius]].every(([dx, dz]) => WALKABLE.has(tileAt(x + dx, z + dz))) ? 1 : 0;
  }
  const stamp = (x0, x1, z0, z1, hit) => {
    for (let r = Math.max(0, Math.floor(z0 / res)); r <= Math.min(rows - 1, Math.floor(z1 / res)); r++)
      for (let c = Math.max(0, Math.floor(x0 / res)); c <= Math.min(cols - 1, Math.floor(x1 / res)); c++)
        if (free[r * cols + c] && hit((c + .5) * res, (r + .5) * res)) free[r * cols + c] = 0;
  };
  for (const o of circles) { const reach = o.r + radius; stamp(o.x - reach, o.x + reach, o.z - reach, o.z + reach, (x, z) => Math.hypot(x - o.x, z - o.z) < reach); }
  for (const o of boxes) { const w = o.w / 2 + radius, d = o.d / 2 + radius; stamp(o.x - w, o.x + w, o.z - d, o.z + d, (x, z) => Math.abs(x - o.x) < w && Math.abs(z - o.z) < d); }
  for (const s of solids) stamp(s.x0, s.x1, s.z0, s.z1, (x, z) => s.test(x, z, radius));

  // Folga: afasta rotas das paredes (passagens estreitas continuam válidas) e prefere calçada à rua.
  for (let i = 0; i < size; i++) {
    if (!free[i]) continue;
    const c = i % cols, r = Math.floor(i / cols);
    let near = 3;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const x = c + dc, z = r + dr;
      if (x < 0 || z < 0 || x >= cols || z >= rows || !free[z * cols + x]) near = Math.min(near, Math.max(Math.abs(dr), Math.abs(dc)));
    }
    const surface = tileAt(centerX(i), centerZ(i));
    penalty[i] = (near === 1 ? 1.2 : near === 2 ? .35 : 0) + (surface === "r" ? .5 : surface === "g" ? .08 : 0);
  }

  // Áreas conectadas: responde "dá para chegar?" sem rodar o A*.
  let label = 0;
  const queue = new Int32Array(size);
  for (let i = 0; i < size; i++) {
    if (!free[i] || component[i]) continue;
    component[i] = ++label; queue[0] = i;
    for (let head = 0, tail = 1; head < tail; head++) {
      const at = queue[head], c = at % cols;
      for (const n of [c > 0 ? at - 1 : -1, c < cols - 1 ? at + 1 : -1, at - cols, at + cols]) {
        if (n >= 0 && n < size && free[n] && !component[n]) { component[n] = label; queue[tail++] = n; }
      }
    }
  }

  const index = (x, z) => (x < 0 || z < 0 || x >= width || z >= depth ? -1 : Math.floor(z / res) * cols + Math.floor(x / res));
  const isFree = (x, z) => { const i = index(x, z); return i >= 0 && free[i] === 1; };
  function nearestFree(point, max = 4, area = 0) {
    if (isFree(point.x, point.z) && (!area || component[index(point.x, point.z)] === area)) return { x: point.x, z: point.z };
    const c = Math.floor(point.x / res), r = Math.floor(point.z / res);
    for (let ring = 1; ring <= Math.ceil(max / res); ring++) {
      let best = null, bestDistance = Infinity;
      for (let dr = -ring; dr <= ring; dr++) for (let dc = -ring; dc <= ring; dc++) {
        if (Math.abs(dr) !== ring && Math.abs(dc) !== ring) { dc = ring - 1; continue; } // só a borda do anel
        const x = c + dc, z = r + dr, i = z * cols + x;
        if (x < 0 || z < 0 || x >= cols || z >= rows || !free[i] || (area && component[i] !== area)) continue;
        const d = Math.hypot(centerX(i) - point.x, centerZ(i) - point.z);
        if (d < bestDistance) { bestDistance = d; best = { x: centerX(i), z: centerZ(i) }; }
      }
      if (best) return best;
    }
    return null;
  }
  const areaOf = (point) => { const p = nearestFree(point); return p ? component[index(p.x, p.z)] : 0; };
  const canReach = (a, b) => { const from = areaOf(a); return from > 0 && from === areaOf(b); };
  // Maior penalidade no segmento, ou Infinity se ele cruza algo sólido.
  function segmentCost(a, b) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (res / 2)));
    let worst = 0;
    for (let s = 0; s <= steps; s++) {
      const i = index(a.x + (b.x - a.x) * s / steps, a.z + (b.z - a.z) * s / steps);
      if (i < 0 || !free[i]) return Infinity;
      if (penalty[i] > worst) worst = penalty[i];
    }
    return worst;
  }
  const lineClear = (a, b) => segmentCost(a, b) !== Infinity;

  const g = new Float32Array(size), came = new Int32Array(size), seen = new Int32Array(size), closed = new Int32Array(size);
  let run = 0;
  function search(start, goal, seed, avoid) {
    run++;
    const heap = [], gc = goal % cols, gr = Math.floor(goal / cols);
    const push = (f, i) => {
      let k = heap.length; heap.push(null);
      while (k > 0) { const up = (k - 1) >> 1; if (heap[up][0] <= f) break; heap[k] = heap[up]; k = up; }
      heap[k] = [f, i];
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let k = 0;
        for (;;) {
          let child = k * 2 + 1;
          if (child >= heap.length) break;
          if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
          if (heap[child][0] >= last[0]) break;
          heap[k] = heap[child]; k = child;
        }
        heap[k] = last;
      }
      return top[1];
    };
    // Ruído suave por região: moradores diferentes preferem caminhos diferentes.
    const taste = (c, r) => { let h = Math.imul(seed ^ Math.imul(c >> 4, 374761393) ^ Math.imul(r >> 4, 668265263), 1274126177) >>> 0; return seed ? h / 4294967296 * .3 : 0; };
    g[start] = 0; seen[start] = run; came[start] = -1; push(0, start);
    while (heap.length) {
      const at = pop();
      if (at === goal) return true;
      if (closed[at] === run) continue;
      closed[at] = run;
      const c = at % cols, r = Math.floor(at / cols);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const x = c + dc, z = r + dr, n = z * cols + x;
        if (x < 0 || z < 0 || x >= cols || z >= rows || !free[n] || closed[n] === run) continue;
        if (dr && dc && (!free[r * cols + x] || !free[z * cols + c])) continue; // não corta quinas
        let cost = g[at] + (dr && dc ? Math.SQRT2 : 1) * (1 + penalty[n] + taste(x, z));
        if (avoid.length && avoid.some((o) => Math.hypot(centerX(n) - o.x, centerZ(n) - o.z) < o.r)) cost += 6;
        if (seen[n] === run && cost >= g[n]) continue;
        seen[n] = run; g[n] = cost; came[n] = at;
        const ax = Math.abs(x - gc), az = Math.abs(z - gr);
        push(cost + (Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az)) * 1.15, n);
      }
    }
    return false;
  }

  function smooth(points) {
    const pulled = [points[0]];
    for (let at = 0; at < points.length - 1;) {
      let next = at + 1, worst = penalty[index(points[next].x, points[next].z)];
      for (let j = at + 2; j < points.length; j++) {
        worst = Math.max(worst, penalty[index(points[j - 1].x, points[j - 1].z)], penalty[index(points[j].x, points[j].z)]);
        if (segmentCost(points[at], points[j]) <= worst + .01) next = j;
        else if (j - next > 12) break;
      }
      pulled.push(points[next]); at = next;
    }
    // Arredonda as quinas com uma curva de Bézier, só quando ela continua livre.
    const curved = [pulled[0]];
    for (let i = 1; i < pulled.length - 1; i++) {
      const a = pulled[i - 1], b = pulled[i], c = pulled[i + 1];
      const toward = (p) => { const d = Math.hypot(p.x - b.x, p.z - b.z), t = Math.min(1.4, d / 2) / (d || 1); return { x: b.x + (p.x - b.x) * t, z: b.z + (p.z - b.z) * t }; };
      const before = toward(a), after = toward(c);
      const arc = [0, .25, .5, .75, 1].map((t) => ({ x: (1 - t) ** 2 * before.x + 2 * (1 - t) * t * b.x + t ** 2 * after.x, z: (1 - t) ** 2 * before.z + 2 * (1 - t) * t * b.z + t ** 2 * after.z }));
      const clear = [curved.at(-1), ...arc, c].every((p, k, list) => !k || lineClear(list[k - 1], p));
      curved.push(...(clear ? arc : [b]));
    }
    if (pulled.length > 1) curved.push(pulled.at(-1));
    return curved;
  }

  // Devolve os pontos a percorrer (sem o ponto atual) ou [] se não houver caminho.
  // `reach`: até onde procurar um ponto alcançável quando o destino não é pisável.
  function findPath(from, to, { seed = 0, avoid = [], reach = 2.5 } = {}) {
    const start = nearestFree(from), area = start ? component[index(start.x, start.z)] : 0;
    const goal = start && nearestFree(to, reach, area);
    if (!goal) return [];
    if (lineClear(start, goal) && Math.hypot(goal.x - start.x, goal.z - start.z) < 2) return [goal];
    const s = index(start.x, start.z), t = index(goal.x, goal.z);
    if (s !== t && !search(s, t, seed, avoid)) return [];
    const cells = [];
    for (let i = t; i !== s && i >= 0; i = came[i]) cells.push({ x: centerX(i), z: centerZ(i) });
    const route = smooth([start, ...cells.reverse().slice(0, -1), goal]);
    return start.x === from.x && start.z === from.z ? route.slice(1) : route;
  }
  return { isFree, nearestFree, canReach, lineClear, findPath, width, depth };
}
