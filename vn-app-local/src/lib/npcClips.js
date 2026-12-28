import * as THREE from "three";
// Transição Idle/Walk/Run compartilhada pelo mapa e pelo laboratório.
export function updateNpcClips(p, walking) {
  if (!p.mixer) return;
  const next = walking ? (p.moveSpeed > 2.1 && p.runAction) || p.walkAction : p.idleAction;
  if (next && next !== p.currentAction) { next.reset().play(); p.currentAction?.crossFadeTo(next, .25, false); p.currentAction = next; }
  // A passada acompanha a velocidade para os pés não deslizarem.
  if (walking && next && next !== p.idleAction) next.timeScale = THREE.MathUtils.clamp(p.moveSpeed / (next === p.runAction ? 2.8 : 1.2), .6, 1.7);
}
