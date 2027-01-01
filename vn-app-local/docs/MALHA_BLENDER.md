# Malha nova (experimental): Blender Studio Human Base Meshes

Opt-in: "Malha nova (experimental)" na aba Rosto do estúdio (`ara.mesh: "blender"`). Desmarcar volta à malha do Ara.

## Candidatas avaliadas (geometria renderizada em material neutro, mesma câmera)
| Candidata | Licença | Avaliação |
|---|---|---|
| Blender Studio Human Base Meshes 1.4.1 | CC0 1.0 | **Escolhida.** Melhor rosto e corpo; masculino e feminino com a mesma topologia. Sem morphs nem texturas. |
| Meta MHR 1.2.2, LOD 1 | Apache-2.0 | Segunda. Rig e shapes próprios, corretivos de pose; rosto mais liso, sem olhos nem texturas. |
| Microsoft Rocketbox | MIT | Texturizada e com rig, porém baixo polígono e personagens prontos. |
| MakeHuman (atual) | CC0 | Base de comparação. |

## Arquitetura
- `tools/avatar/export_blender_human.py` gera `public/models/blender-human/{male,female}.bin` (2,1 MB cada).
- `src/lib/blenderHuman.js`: o Ara gera esqueleto, clipes e cabelo; a malha nova é levada ao repouso desse
  esqueleto e presa aos mesmos ossos. A malha do Ara e as roupas dele são removidas, sem sobreposição.
- Estúdio: nível 1 (85 mil triângulos). Mapa e NPCs: gaiola (21 mil).
- Receita: as mesmas seed, controles faciais, formatos por região, peso, musculatura, busto, ascendência, cores e roupa.
  Nada é apagado; `mesh` só acrescenta a escolha. Idade abaixo de 0,42 continua no Ara (a anatomia é adulta).
- Roupa: a própria superfície, afastada e alisada. Há sempre roupa no tronco e no quadril.

Os controles faciais são deformadores locais escritos para esta malha: os mesmos IDs, **não** os mesmos morphs.
Rosto e proporções de um personagem mudam ao trocar de malha.

## s&box Human
Estudo feito pela documentação pública (os arquivos ficam na instalação do jogo e não foram obtidos):
- https://sbox.game/dev/doc/assets/ready-to-use-assets/citizen-characters
- https://sbox.game/dev/doc/assets/clothing/guidelines-quality-bar

Referências masculina e feminina próprias; membros deformados só por ossos de torção; auxiliares de cotovelo e
joelho; LODs; roupas modeladas sobre o corpo. Topologia, contagem de polígonos, pesos, morphs e materiais do
Human **não** foram examinados. Nenhum asset da Facepunch é usado.

## Desempenho
Montagem do corpo em Node (máquina de desenvolvimento): 81 ms (gaiola), 131 ms (nível 1), fora a geração do Ara.
Desenhos por personagem nas capturas: 5 (antes, 20 a 21). Triângulos no estúdio: cerca de 90 mil (antes, 54 mil).
**FPS na Intel HD 520 não foi medido.** Capturas com renderização por software.

## Limitações
- Rosto de frente ainda com ar de manequim: pele por cor de vértice, sem textura; olhos e sobrancelhas pintados.
- Sem piscar, expressões e fala; sem barba, brincos, chapéus, bolsas e veículos.
- Roupa colada ao corpo, sem paletó, gravata, saia, vestido nem salto.
- Cabelo reaproveitado do Ara, ajustado por caixa do crânio; linha serrilhada.
- Envelhecimento não altera a pele.
- Carregar o Ara por baixo continua necessário (esqueleto, clipes, cabelo).
