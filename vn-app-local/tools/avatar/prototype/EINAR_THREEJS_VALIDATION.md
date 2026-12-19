# Prova de exportação GLB — Einar / Three.js

Data: 18 de dezembro de 2026. Blender 5.3.1; Three.js 0.187.0, usando o `GLTFLoader` que já faz parte do projeto. Asset-fonte: **Einar Rig, versão 1**, Blender Studio. Crédito/licença CC BY exigidos: “Einar Rig (CC-BY) Blender Foundation | studio.blender.org” ([página e licença do asset](https://studio.blender.org/characters/einar/v1/)). O arquivo original permaneceu intacto.

## Conclusão

**Einar é viável com adaptações substanciais como referência e base de pesquisa; a exportação direta não é viável para preservar a qualidade do render Blender no protótipo.**

O GLB foi gerado numa cópia da cena, importado com sucesso pelo `GLTFLoader` da versão Three.js instalada e renderizado de novo no Blender para comparar a geometria exportada. O exportador padrão não serializou os materiais: falhou com `AssertionError` ao montar o JSON glTF e reportou UDIM incompatível. O modo alternativo que concluiu exporta somente cores de viewport: nenhum mapa/textura, nenhum cabelo/barba em geometria e nenhuma animação. No close-up, a diferença é visível sem depender de pós-processamento: a pele perde poros/rugas, os olhos ficam opacos, e barba e groom desaparecem. A rota `/avatar-prototype` **não foi carregada nesta sessão**: o serviço de browser devolveu `The browser access host is unavailable` e o inventário não listou browsers. Assim, não há captura de tela nem medição real de `renderer.info` do navegador; o parser Three.js local confirma carregamento do arquivo, mas não substitui essa verificação visual pendente.

![Render de rosto do Einar-fonte no Blender, preservando o shading original](renders/candidate-einar-face.png)

![Rosto do GLB modo viewport, importado e renderizado no Blender; a pele e o groom perderam detalhe](renders/einar-gltf-face.png)

## Inspeção do fonte e cópia de trabalho

- O ZIP oficial já estava baixado no workspace (cerca de 580 MB); `einar_release_v1.blend` tem 91.323.760 bytes. Criei `einar_working.blend` no diretório temporário `.scratch-analysis/einar-export/` e repliquei a pasta `textures/` ao lado para manter os caminhos relativos. Não salvei alterações no original.
- Na cena: 375 objetos — 261 meshes, 63 objetos de curvas (46 `CURVE` + 17 `CURVES`), 5 armatures, 18 lattices, 20 empties, 6 luzes e 2 câmeras. Os meshes-fonte somam 485.999 vértices e 257.368 polígonos antes da avaliação dos modifiers.
- Armatures incluem `RIG-einar` (799 ossos) e `META-einar` (273), além de rigs de props. A cópia contém 1.053 drivers em objetos e 34 actions. A cabeça `GEO-einar_head` tem 65 blocos de shape keys contando `Basis`; olhos, pálpebras e outras partes trazem mais. A cena contém 95 materiais.
- Há 64 datablocks de imagem; com a pasta de texturas ao lado da cópia, 59 carregaram com tamanho válido. Cinco referências sem arquivo são mapas de props externos ao pacote de Einar (pipe wrench/tool props), não mapas de rosto. A pasta de texturas incluída tem 20 TIFFs e ocupa cerca de 225 MB. Os materiais da pele usam grupos de nodes, imagens UDIM e recursos de displacement/atributos procedurais.
- Abrir em Blender 5.3.1 provoca mensagens `Attribute is not part of this geometry`; os scripts Python adicionais `cloudrig.py` do blend são recusados pelo modo de execução segura. Drivers que consultam `scene`/`depsgraph.scene` falham nesse contexto. Isso não impede um render Blender, mas torna a cena mais frágil e sua rig dependente do ambiente do projeto.

### Recursos que não são glTF padrão

- Geometry Nodes, atributos de geometria, Surface Deform, Corrective Smooth, Lattice e parte do comportamento dos modifiers precisam ser avaliados/congelados; glTF não transporta a definição dos nodes nem drivers Blender.
- Os grupos de shading específicos, dados de superfície/procedurais e displacement em nodes não têm representação equivalente direta em `MeshStandardMaterial`/glTF PBR.
- Imagens UDIM não são exportadas pelo exporter glTF incluído no Blender. O log diz `UDIM packed images are not supported for export` e `Image data is empty`.
- O exporter também alerta sobre conflito de blend/shadow mode no material `plastic`, nodes de imagem múltiplos por textura (apenas o primeiro sampler seria usado), vertex color desconectado e uma malha inválida no cornea do olho.
- A geometria de cabelo/barba está em 10 objetos `CURVES` selecionados no passe. Eles não viraram primitivas de malha no GLB, embora alguns nomes de nós apareçam na cena exportada. Testei Converter `GEO-einar_beard` em mesh apenas no processo de cópia: o resultado foi um mesh com 3.834.922 vértices e zero faces, portanto não é groom de triângulos utilizável. Seria necessário criar/exportar groom como cards ou malhas de fios e fazer rigging/atrelamento deliberado.

## Exportações e leitura pelo Three.js

As duas variantes estão somente em `.scratch-analysis/einar-export/`, fora de `public/`, e não foram adicionadas ao mapa nem à rota como asset incorporado.

| Variante | Arquivo | Resultado |
|---|---|---|
| Export padrão `EXPORT` | não gerou GLB | Falhou com `AssertionError` ao serializar material depois dos avisos UDIM, nodes e blend/shadow mode. |
| `PLACEHOLDER` | `einar_experimental.glb`, 21.418.876 bytes (20,4 MiB) | Exportou geometria e skin, mas sem material, imagem ou textura no JSON glTF. |
| `VIEWPORT` | `einar_viewport.glb`, 21.511.272 bytes (20,5 MiB) | Variante visual mais útil para teste: 38 materiais de cor simples; 0 texturas e 0 imagens. Os albedos, normal, roughness, displacement e SSS não foram preservados. |

Métricas obtidas lendo o JSON/binário GLB e depois atravessando a cena carregada pelo `GLTFLoader`:

| Métrica | GLB modo viewport |
|---|---:|
| Meshes no glTF / primitivas | 78 / 168 |
| Meshes vistos na árvore Three.js | 168 |
| Vértices em atributos POSITION | 152.439 |
| Triângulos | 238.926 |
| Materiais glTF / materiais instanciados pelo loader | 38 / 41 |
| Imagens/texturas | 0 / 0 |
| Skins / joints | 1 / 800 |
| Meshes skinned após carregar | 28 |
| Morph targets somados nas primitivas | 241 |
| Animações no GLB | 0 |
| Nós glTF | 889 |
| Binário embutido | 21.013.920 bytes |

O `GLTFLoader` instalado no projeto abriu ambas as variantes sem erro e reportou os números de cena acima. O exportador avisou que reduziria influências por vértice a quatro joints (os quatro maiores, renormalizados). Isso é compatível com a restrição prática do glTF/Three.js, mas pode mudar pesos em regiões de transição. Um cornea é marcado pelo exporter como mesh inválido, logo olhos precisam de revisão visual/normal.

![GLB modo viewport — frente de corpo inteiro no Blender](renders/einar-gltf-body-front.png)

![GLB modo viewport — perfil no Blender](renders/einar-gltf-profile.png)

![GLB modo viewport — costas no Blender](renders/einar-gltf-back.png)

### Animação e rig

A variante GLB estática preserva um skin e 800 joints, mas tem zero clips. Fiz um passe separado com exportação de animações habilitada. O exporter repetiu avisos de canais para `pose.bones["IK-CTR-RibCage"]` e `pose.bones["IK-CTR-Spine"]` que não encontra no armature exportado. O processo não chegou a produzir um GLB de animação utilizável; interrompi esse passe depois de vários minutos de progresso sem conclusão. Logo, o rig pode ser lido no estado de repouso, mas não se confirmou deformação em movimento no Three.js. As shape keys, por outro lado, foram serializadas como morph targets, sem clipes para conduzi-las.

## Inspeção visual e custo

- Comparado ao render Blender do fonte, o GLB deixa o gorro, face básica, roupas e braço protético. Perde o groom (cabelo, sobrancelhas, bigode/barba em curva), microdisplacement e mapas de pele. Os olhos perdem mapas/reflexos e a cor/modelagem fica muito mais lisa e escura/plástica. Isso é perda real de conteúdo no pacote, não diferença de iluminação.
- O frame de corpo inteiro mostra Einar em pose de repouso próxima de T-pose, com o braço protético estendido. O asset é esse protagonista vestido e protético; não equivale a um corpo humano genérico para população do mapa.
- Tamanho estático de cerca de 20,5 MiB, sem qualquer textura. `168` primitivas significam aproximadamente 168 draws por passe de cor se cada primitiva renderizar como draw individual, antes de shadow passes e sobrecarga da cena. É uma estimativa estrutural; não foi observada no renderer do navegador.
- O binário traz cerca de 21,0 MB de atributos incluindo morphs. Isso sugere pelo menos essa ordem de grandeza de buffers geométricos na GPU por cópia única carregada, mais cópias de CPU, buffers temporários, skeleton e overhead. O consumo real não foi medido. Instâncias que compartilham geometria podem compartilhar os buffers, mas multiplicam os draws; personagens únicos multiplicam a memória geométrica.
- Não foi possível obter FPS, `renderer.info.render.calls`, VRAM, tempo de carregamento ou uma animação visível no protótipo. Não trato a leitura do GLB no Node como medição de browser.

## Browser e rota `/avatar-prototype`

Iniciei Vite localmente em `http://127.0.0.1:5173/`. O protótipo existente não foi alterado e permite carregar arquivo local pelo seletor. Porém, o serviço de Computer Use retornou `The browser access host is unavailable`; `getState()` listou `browsers: []`. O segundo caminho de browser também não estava conectado. Não consegui carregar o arquivo no canvas nem capturar os ângulos/counters na rota. Por esse motivo, os PNGs anexos são renders do **GLB importado de volta no Blender**, não capturas do Three.js.

## O que seria necessário para preservar a qualidade

1. Na cópia, resolver e consolidar UDIMs por material/UV e fazer bake de albedo, roughness, normal e microdetail para texturas não-UDIM. Bake de displacement de pele/roupa para normal/displacement; revisar color space, transparência e olhos no Principled/glTF PBR.
2. Recriar o groom exportável em geometry cards ou fios com seção/UV e material glTF adequado, mantendo vínculo com cabeça/ossos. Uma conversão direta das curves não serve.
3. Remover controllers não necessários e retargetar/deixar apenas os ossos deformadores. Resolver as ações faciais/IK não encontradas, validar skin weights e corrigir cornea; exportar clips compatíveis ou animar os 241 morph targets.
4. Só então exportar uma nova cópia e repetir face/body/front/profile/back no navegador; medir renderer draw calls, tempo, FPS e memória no hardware alvo. Fazer LODs e atlas de material somente após confirmar a qualidade do master.

## Integridade e escopo

Não alterei `map-avatar-rigged.glb`, seu fonte, avatar de produção, mapa, navegação, movimentação, câmera, `/avatar-prototype` nem outras rotas. Não coloquei os GLBs experimentais em `public/` nem em local de distribuição. A cópia e os GLBs experimentais ficam no diretório local temporário `.scratch-analysis/einar-export/`; os renders e este relatório ficam no protótipo de pesquisa. O crédito CC BY deve acompanhar qualquer uso futuro: **Einar Rig (CC-BY) Blender Foundation | studio.blender.org**. A licença e a versão/fonte devem ser verificadas novamente antes de publicação ou redistribuição.
