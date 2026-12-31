// Luz de retrato do estúdio: reflexo ambiente gerado uma vez (RoomEnvironment do
// three, MIT) mais três direcionais. O mapa mantém a própria iluminação.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export function setupStudioLights(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose(); pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.32;
  scene.add(new THREE.HemisphereLight(0xf1eeff, 0x3a3038, 0.45));
  const add = (color, intensity, x, y, z) => { const light = new THREE.DirectionalLight(color, intensity); light.position.set(x, y, z); scene.add(light); };
  add(0xfff0e0, 1.9, -2, 3.2, 3.5);  // principal
  add(0xe4e8ff, 0.5, 3, 1.8, 2.5);   // preenchimento
  add(0xbcc8ff, 1.3, 2.5, 3, -3.5);  // contorno
  return () => { scene.environment = null; environment.dispose(); };
}
