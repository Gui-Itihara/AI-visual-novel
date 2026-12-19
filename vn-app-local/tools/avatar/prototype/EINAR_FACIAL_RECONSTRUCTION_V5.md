# Reconstrução facial Einar — v5

## Resultado

**A prova corrige a abertura acidental da boca e mantém o rig facial estruturalmente compatível, mas não chega a uma identidade reconhecivelmente diferente.** A face ainda parece Einar, porque as mudanças anatômicas seguras são moderadas e a pele, as rugas, cicatrizes e sobrancelhas continuam sendo as mesmas imagens e grooms. Esta variante não deve ser usada no jogo.

## Entrada e preservação

- Entrada pedida: `.scratch-analysis/einar-export/einar_identity_sculpt_poc_v4.blend` (91.412.097 bytes). A cópia v4 e a fonte Blender Studio original foram lidas; nenhuma delas foi gravada.
- Nova cópia: `.scratch-analysis/einar-export/einar_facial_reconstruction_v5.blend` (91.478.244 bytes), criada a partir da v4.
- A cópia v5 adiciona `POC_FacialReconstruction_v5` à malha facial. A cabeça mantém 4.596 vértices de controle, 125 grupos de vértices e o modificador `RIG-Armature` apontando para `RIG-einar`, além dos modificadores corretivos e de superfície originais.
- Atribuição mantida: **Einar Rig (CC-BY) Blender Foundation | studio.blender.org**; texto local em [`EINAR_ATTRIBUTION.txt`](../../../public/models/experimental/EINAR_ATTRIBUTION.txt).

## Auditoria facial e correção da boca

A inspeção de projeção da câmera mostrou que as coordenadas estimadas na v4 estavam erradas: a faixa que havia sido chamada de nariz alcançava os lábios. A cabeça tem os lábios e o seam oral em `GEO-einar_head`; não encontrei um mesh de boca independente na inspeção dos objetos faciais. Olhos e córneas são meshes separados: cada olho tem 802 vértices e cinco shape keys; cada córnea tem 690 vértices e uma shape key. A cabeça possui 68 shape keys além de Basis na entrada v4, sobretudo para expressão/olhar/correção.

Na v5, a nova deformação usa as coordenadas locais recalibradas pela vista da câmera: testa (~z 1,69), sobrancelhas/olhos (~1,62–1,67), nariz (~1,59–1,62), boca (~1,535–1,58) e mandíbula inferior (~1,48–1,53). Uma máscara suave deixa a região oral fora da escultura de nariz, bochecha e queixo. A boca fica fechada na pose neutra renderizada.

## Renders comparativos

Blender 5.3.1/Cycles; renders pareados com materiais e iluminação da cena original. Frente larga e vistas laterais: 500 × 500 px, três amostras. Nenhuma imagem é captura do Three.js.

| Vista | Einar neutro | Einar derivado v5 |
|---|---|---|
| Frente | ![Frente original](renders/einar-reconstruction-v5-source-front-wide.png) | ![Frente v5](renders/einar-reconstruction-v5-derived-front-wide.png) |
| Três quartos | ![Três quartos original](renders/einar-reconstruction-v5-source-threequarter.png) | ![Três quartos v5](renders/einar-reconstruction-v5-derived-threequarter.png) |
| Perfil | ![Perfil original](renders/einar-reconstruction-v5-source-profile.png) | ![Perfil v5](renders/einar-reconstruction-v5-derived-profile.png) |

A nova chave alarga levemente a testa/temples e as maçãs do rosto, altera a ponte/ponta do nariz e afina a mandíbula inferior. A vista frontal mostra olhos alinhados e seam oral fechado; três quartos e perfil não expõem uma abertura nova. Porém, as diferenças continuam pequenas e as mesmas marcas de pele tornam evidente que é o mesmo indivíduo. A projeção UV e as imagens não foram alteradas: detalhes de pele permanecem reconhecíveis, mas acompanham a geometria e deslocam-se levemente. Nenhum mapa foi reprojetado ou retocado.

## Controles de expressão e rig

O rosto usa drivers ligados aos controles de `RIG-einar`, não apenas valores livres de shape key. A auditoria encontrou:

- sorriso `C_LipsSmile.L/R` dirigido por `ACT-Mouth_Corner.L/R`;
- abertura `A_JawOpen` e corretivos combinados dirigidos por `MSTR-Jaw`.

Com a identidade v5 ativa, renderizei o sorriso via cantos da boca e a abertura via rotação X de `MSTR-Jaw`. Os valores avaliados foram sorriso ~0,35 de cada lado e jaw open ~0,258. A abertura intencional da mandíbula permanece articulada sem reproduzir a falha de pose neutra; o sorriso mantém a superfície oral, mas a alteração visual é sutil.

| Sorriso | Mandíbula aberta |
|---|---|
| ![Sorriso v5](renders/einar-reconstruction-v5-derived-smile-check.png) | ![Mandíbula aberta v5](renders/einar-reconstruction-v5-derived-jaw-check.png) |

O rig facial continua ligado e os testes dos controles de sorriso/mandíbula renderizaram. **Não validei** fechamento de pálpebras, olhar, toda a biblioteca de expressões nem interseções em todas as poses. A geometria de olhos/córneas não foi esculpida e a distância entre os olhos não foi alterada. Portanto, compatibilidade facial completa não está provada.

## Limites e próxima etapa

- A v5 é uma shape key regional procedimental calibrada por coordenadas, não escultura profissional feita com landmarks de um rosto-alvo. Ela prova que a topologia e o rig aceitam a chave, não que o Einar possa gerar personagens diversos com sliders.
- Não foram reconstruídos crânio, orelhas, órbitas, lábios ou corpo em profundidade. O rosto continua preso às proporções e à idade visual da fonte.
- As referências fornecidas são uma imagem frontal de corpo inteiro e exemplos de editor/cabelos; não há vistas faciais de alta resolução e vários ângulos de uma segunda pessoa. Para reconstrução fiel, faltam frente neutra, perfil esquerdo e direito, vistas 3/4 de ambos os lados, close-ups de olhos/nariz/boca/orelhas e referências de expressão, com iluminação e distância focal consistentes.
- Para perseguir identidade realista, a etapa seguinte exige escultura artística sobre a malha ou uma cabeça-alvo multivista, corretivos de pálpebra/lábio, ajuste de meshes oculares, e reprojeção/bake mais retoque de albedo e normal. Automatizar isso sem referências faciais densas não é adequado.
- O corpo vestido, roupas, cabelo e barba não foram alterados. A variante não foi exportada para GLB, não foi validada em Three.js e não foi integrada ao app. Não executei build porque nenhum código da aplicação mudou.

## Arquivos e validação

- Nova cópia Blender: `.scratch-analysis/einar-export/einar_facial_reconstruction_v5.blend`.
- Escultura e geração inicial: [`create_facial_reconstruction_v5.py`](pipeline/einar/create_facial_reconstruction_v5.py).
- Controles faciais de rig: [`render_facial_v5_rig_expression_checks.py`](pipeline/einar/render_facial_v5_rig_expression_checks.py).
- Auditoria de meshes/shape keys/driver: [`audit_face_topology.py`](pipeline/einar/audit_face_topology.py).
- Renders comparativos e de expressão: `renders/einar-reconstruction-v5-*.png`.
- Blender 5.3.1 concluiu a criação da cópia e os renders indicados. Os avisos de drivers de cena/Geometry Nodes em modo headless permanecem na fonte, mas os renders faciais foram produzidos. Nenhum teste de navegador foi feito.
