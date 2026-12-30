// Acabamento dos materiais do Ara no estúdio e no mapa. Só ajusta propriedades dos
// materiais que o gerador criou: sem materiais, texturas ou passes novos.
// Cabelo, sobrancelhas e cílios ficam como vêm: suavizar as bordas por alphaToCoverage
// criou riscos claros no cabelo nos testes.
const FINISH = {
  Skin: { roughness: 0.62 },
  Eyes: { roughness: 0.05 },
};

export function finishAraLook(root) {
  root?.traverse((object) => {
    for (const material of [object.material].flat()) {
      const finish = material && FINISH[material.name];
      if (!finish) continue;
      Object.assign(material, finish);
      // Mantém a nitidez da pele e da íris vistas de lado.
      if (material.map) { material.map.anisotropy = 4; material.map.needsUpdate = true; }
      material.needsUpdate = true;
    }
  });
  return root;
}
