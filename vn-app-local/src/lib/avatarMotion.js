const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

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
