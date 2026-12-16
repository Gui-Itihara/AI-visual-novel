const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Nondeterministic by default; injectable RNG keeps motion reproducible in checks.
export function wobble(t, seed = 0) {
  return clamp(
    0.58 * Math.sin(t * 0.73 + seed * 1.91) + 0.34 * Math.sin(t * 1.37 + seed * 0.47),
    -1,
    1,
  );
}

export function createBlinker(random = Math.random) {
  let nextAt = 0;
  let startAt = -1;
  let duration = 0.29;
  let doublePending = false;
  let initialized = false;

  return {
    update(now) {
      if (!initialized) {
        nextAt = now + 1400 + random() * 1200;
        initialized = true;
      }
      if (startAt < 0 && now >= nextAt) {
        startAt = now;
        duration = 0.29 + random() * 0.08;
        doublePending = random() < 0.12;
      }
      if (startAt < 0) return 0;
      const elapsed = now - startAt;
      const closeMs = duration * 0.29;
      if (elapsed >= duration * 1000) {
        startAt = -1;
        nextAt = now + (doublePending ? 180 : (3.0 + random() * 1.0) * 1000);
        doublePending = false;
        return 0;
      }
      if (elapsed < closeMs * 1000) return clamp(elapsed / (closeMs * 1000), 0, 1);
      return clamp(1 - (elapsed - closeMs * 1000) / ((duration - closeMs) * 1000), 0, 1);
    },
  };
}

export function createGaze(random = Math.random) {
  let nextAt = 2500 + random() * 1000;
  let until = 0;
  let yaw = 0;
  let pitch = 0;
  return {
    update(now) {
      if (now >= nextAt) {
        yaw = (random() - 0.5) * 0.30;
        pitch = (random() - 0.5) * 0.10;
        until = now + 700 + random() * 650;
        nextAt = until + 2500 + random() * 4000;
      }
      return now < until ? { yaw, pitch } : { yaw: 0, pitch: 0 };
    },
  };
}

// A short accent follows speech onset and clear energy peaks. A steady level
// cannot retrigger it; the refractory window also ignores analyzer jitter.
export function createBeats() {
  let previous = 0;
  let smoothLevel = 0;
  let lastTrigger = -Infinity;
  let envelope = 0;
  return {
    update(now, dt, level) {
      const input = clamp(Number.isFinite(level) ? level : 0, 0, 1);
      const alpha = 1 - Math.exp(-Math.max(0, dt) * 14);
      smoothLevel += (input - smoothLevel) * alpha;
      const onset = smoothLevel > 0.16 && previous < 0.10;
      const peak = smoothLevel - previous > 0.13 && smoothLevel > 0.30;
      if ((onset || peak) && now - lastTrigger > 240) {
        envelope = Math.max(envelope, onset ? 0.92 : clamp(smoothLevel * 1.15, 0.25, 0.88));
        lastTrigger = now;
      }
      envelope *= Math.exp(-Math.max(0, dt) * 8);
      previous = smoothLevel;
      return envelope;
    },
  };
}
