// Vida espontânea: piscadas e pequenos gestos em momentos irregulares. Nada de
// ondas periódicas; entre um gesto e outro o personagem fica parado.
const between = (random, lo, hi) => lo + random() * (hi - lo);
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** update(ms) devolve 0 (aberto) a 1 (fechado), igual para os dois olhos. */
export function createNaturalBlinker(random = Math.random) {
  let nextAt = null;
  let blink = null;
  let followUp = false;
  const interval = () => {
    const r = random();
    if (r < .12) return between(random, 6000, 9500);   // olhar fixo mais demorado
    if (r < .3) return between(random, 1100, 2100);
    return between(random, 2200, 5600);
  };
  return {
    get active() { return blink !== null; },
    get last() { return blink; },
    update(now) {
      if (nextAt === null) nextAt = now + between(random, 700, 2600);
      if (!blink && now >= nextAt) {
        const long = !followUp && random() < .09;
        blink = {
          at: now,
          close: between(random, 75, 110),
          hold: long ? between(random, 180, 360) : between(random, 25, 65),
          open: between(random, 140, 230) * (long ? 1.3 : 1),
          depth: long ? 1 : between(random, .88, 1),
          long,
          double: !followUp && !long && random() < .13,
        };
      }
      if (!blink) return 0;
      const t = now - blink.at;
      const { close, hold, open, depth } = blink;
      if (t < close) return depth * smooth(t / close);
      if (t < close + hold) return depth;
      if (t < close + hold + open) return depth * (1 - smooth((t - close - hold) / open));
      followUp = blink.double;
      nextAt = now + (blink.double ? between(random, 110, 240) : interval());
      blink = null;
      return 0;
    },
  };
}

const GESTURES = [
  // [peso, duração mín., máx., canais]
  [3, 700, 1900, (r) => ({ gazeX: between(r, -.45, .45), gazeY: between(r, -.15, .2) })],
  [2, 2500, 6000, (r) => ({ headYaw: between(r, -.04, .04), headPitch: between(r, -.015, .025), headRoll: between(r, -.03, .03) })],
  [1, 1600, 3200, (r) => ({ smileL: between(r, .08, .18), smileR: between(r, .08, .18), cheek: .06 })],
  [1, 900, 1800, (r) => ({ browInner: between(r, .08, .2), browOuter: between(r, .05, .15) })],
  [1, 1400, 2600, (r) => ({ lipPress: between(r, .15, .3), headRoll: between(r, -.02, .02) })],
];

/** Um gesto por vez, separado por pausas longas e de tamanho variável. */
export function createIdleGestures(random = Math.random) {
  let current = null;
  let nextAt = null;
  let lastKind = -1;
  return {
    update(now) {
      if (nextAt === null) nextAt = now + between(random, 1500, 4000);
      if (current && now >= current.until) {
        current = null;
        nextAt = now + between(random, 2200, 8500);
      }
      if (!current && now >= nextAt) {
        const options = GESTURES.map((g, i) => [i, i === lastKind ? 0 : g[0]]);
        let pick = random() * options.reduce((s, [, w]) => s + w, 0);
        lastKind = options.find(([, w]) => (pick -= w) < 0)?.[0] ?? 0;
        const [, lo, hi, make] = GESTURES[lastKind];
        current = { until: now + between(random, lo, hi), channels: make(random) };
      }
      return current?.channels || {};
    },
    reset(now) { current = null; nextAt = now + between(random, 2500, 6000); },
  };
}
