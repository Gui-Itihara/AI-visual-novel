# Etapa B — prova de personagem modular e rig

Data: 18 de dezembro de 2026. Esta prova é isolada: não altera o mapa, o avatar de produção, o Einar original nem NPCs. O protótipo modular é uma verificação de pipeline, não um novo avatar realista aprovado para o jogo.

## Resultado

Foi exportado um único personagem MakeHuman hm08 com rig MPFB `game_engine` e 53 ossos. O rig foi criado antes da importação das peças. As duas opções de camisa, calça, calçado, cabelo e barba são geometrias 3D distintas, cada uma ligada à mesma armature e aos mesmos grupos de skinning. As peças possuem nomes e metadados de compatibilidade; o catálogo web só declara opções para este perfil. Na bancada, selecionar uma opção oculta a outra malha da categoria.

## Critérios de sucesso alinhados às referências do usuário

As imagens de referência definem o destino visual como: (1) pessoas com identidade de rosto e corpo realmente diferente; (2) vestimentas em malhas independentes que recebem alinhamento e skin weights; (3) cabelos e barbas como geometrias substituíveis; (4) editor 3D com categorias e composição visual. Para escalar a criação a dez NPCs, a unidade de dados deve ser um perfil de personagem que referencia uma base/variante corporal e itens de catálogo, em vez de duplicar uma cena completa por personagem.

| Critério | Estado desta prova |
|---|---|
| Rosto e corpo distintos entre personagens | **Não demonstrado.** Há apenas uma base/identidade hm08; morph streams existentes não foram selecionados como presets faciais e não provam rostos individualizados. |
| Roupa independente e substituível | **Parcialmente demonstrado estruturalmente.** Existem duas malhas por categoria e troca por visibilidade; ajuste e ocultação do corpo não estão aprovados em todas as peças/poses. |
| Cabelo e barba independentes | **Parcialmente demonstrado estruturalmente.** Há duas geometrias de cada categoria ligadas ao rig; qualidade e encaixe precisam de inspeção visual no Three.js. |
| Editor de composição 3D | **Implementado como bancada isolada, mas não validado visualmente no navegador nesta execução.** |
| Dez NPCs montados a partir da biblioteca | **Não demonstrado.** A prova só declara compatibilidade com o perfil hm08 do MPFB e não contém dez identidades ou presets completos. |

Para alcançar a referência, cada futura base deve declarar identidade de rig, escala/pose de bind, nomes de ossos, morph targets disponíveis, regiões ocultáveis e sockets de acessórios. Cada roupa deve declarar perfis de corpo suportados, esqueleto, skin weights e grupos de ocultação; cabelo/barba devem declarar perfil de cabeça, ponto de encaixe/rig e compatibilidade facial. Um item fora desses perfis precisa ser filtrado do catálogo. O catálogo de hoje implementa apenas o vínculo por `profileId` para uma base; não se deve interpretar isso como suporte cruzado entre corpos diferentes.

O arquivo [human-modular-prototype.glb](/models/avatar-prototype/human-modular-prototype.glb) tem 35.437.148 bytes (33,8 MiB). A inspeção estrutural do GLB encontrou 50.265 vértices, 78.088 triângulos, 17 primitivas skinned, 17 materiais, 18 texturas, 13 imagens embutidas e 53 joints. Há 108 streams de morph targets, referentes majoritariamente às formas corporais da base, repetidas entre primitivas; não são um conjunto de sliders faciais completos. O arquivo contém `PrototypeIdle` e `PrototypeWalk`.

O loader GLTF do Three.js leu a cena, o rig e os dois clips. Um teste com `AnimationMixer` confirmou mudança no osso da coxa durante o clip walk. Isso valida a estrutura e a reprodução do clip no runtime Three.js por Node, mas não substitui teste visual do navegador/WebGL nem demonstra qualidade de animação para produção. O modelo original tem proporção de apresentação escalada para 1,78 m na bancada.

### Ajuste e limitações da prova

As peças têm malhas e skinning independentes, mas não são um sistema universal de roupas. O modifier de ocultação do corpo nesta configuração cobre grupos das calças harem e dos calçados; as duas partes superiores e outras calças não têm máscara equivalente comprovada. O render de referência mostra pose walk, padrão de calça que distrai e ajuste imperfeito na cintura. Portanto, a substituição foi provada estruturalmente, porém o acabamento e a ausência de interpenetração precisam ser corrigidos peça a peça antes de considerar essas roupas prontas. O mecanismo futuro deve exigir um perfil de corpo/esqueleto e máscaras de ocultação por item, além de revisão visual em várias poses.

O rig limita a quatro influências ósseas por vértice no GLB exportado; o exportador também emitiu avisos de truncamento de influências. Apareceram avisos sobre nós Blender com múltiplas imagens, dos quais o glTF preservou somente o primeiro sampler em alguns casos. É necessária auditoria de materiais/imagens no navegador. O protótipo representa roupas, cabelo e barba por itens CC0 baixados do ecossistema MakeHuman, mas a forma e materiais são modestos e claramente inferiores ao Einar. Não satisfaz o requisito de novo personagem com realismo comparável.

## HSRD-100: navegador e viabilidade de rigging

O scan de 16.716.988 bytes continua no endereço `/avatar-prototype?model=hsrd100`, isolado dos modelos do jogo. A página está preparada para carregar a cena com Three.js/GLTFLoader. **Não foi possível validar visualmente essa página nesta execução:** o serviço de acesso a navegador/computador reportou que o host do navegador não está disponível e não havia navegador conectado. Assim, não afirmo que orientação, textura, escala, WebGL, carregamento, desempenho ou comparação visual com o Blender foram aprovados. O GLB já tinha um render de inspeção produzido no Blender, mas isso não atende ao teste no navegador solicitado.

O HSRD-100 é fotogrametria de uma pessoa vestida em pose capturada, com roupa e acessórios incorporados à superfície. Não é uma malha anatômica completa com corpo nu sob a roupa nem um conjunto de peças independentes. É possível retopologizar e projetar detalhes da captura em UVs/mapas de cor e normal, mas rigging convincente requer nova topologia em articulações, retopo facial/corporal, pesos, poses de correção e animações testadas. Áreas ocultas (corpo sob roupas, costas/partes cobertas e junções) exigiriam reconstrução. Troca de roupa exigiria criar peças e reconstruir o corpo; separar as faces atuais não produz vestimentas intercambiáveis. Esse custo e a provável perda/limitação de detalhe fazem do HSRD uma referência estática ou fonte de estudo, não o candidato recomendado para personagem jogável.

## Fontes, compatibilidade e licenças

| Base ou ferramenta | O que oferece / evidência | Licença, custo e adequação |
|---|---|---|
| [MakeHuman/MPFB](https://github.com/makehumancommunity/mpfb2) + packs usados | Geração de corpo com rig; neste protótipo, peças MHCLO distintas foram importadas e ligadas ao rig compartilhado. Pipeline Blender/glTF controlável. | Código MPFB sob GPL-3.0-or-later; assets usados nesta prova declarados CC0: [Bodyparts05](https://static.makehumancommunity.org/assets/assetpacks/bodyparts05.html) (barbas), [Pants01](https://static.makehumancommunity.org/assets/assetpacks/pants01.html), [Shirts01](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html) e [catálogo de assets](https://static.makehumancommunity.org/assets/assetpacks/index.html) para itens de sistema. Custo zero e redistribuição conforme cada item; a qualidade visual não atende à meta de realismo do Einar. |
| [Blender Studio Einar](https://studio.blender.org/characters/einar/v1/) | Personagem realista com rig e componentes detalhados; já existe no projeto, cerca de 247 MB no asset experimental conforme inventário anterior. Não é base neutra: identidade, roupa, barba/cabelo e rig próprios; exportação e modularidade precisam de trabalho. | CC BY; manter atribuição existente. Boa referência visual, mas não prova a biblioteca modular nem deve ser duplicado por NPC. |
| [Blender Studio Human Base Meshes](https://www.blender.org/download/demo-files/) | Bases de escultura que podem ser retrabalhadas; não são personagem PBR final com rig/roupas/cabelos. A UV não coincide automaticamente com texturas MakeHuman. | O bundle estudado está sob CC0; ainda é necessário produzir retopo, UVs, materiais, rig e assets. Não é substituto pronto. |
| [HSRD-100](https://www.digitalrealitylab.com/blog/hsrd-100/) | Capturas fotogramétricas distintas, úteis como referência de aparência; a captura testada é estática e vestida. | CC BY 4.0 segundo a fonte do dataset; manter atribuição e observar restrições de uso publicadas pelo fornecedor. O modelo não é uma base modular/rigada. |
| [Character Creator 5](https://www.reallusion.com/character-creator/get-cc-section.html) | Ferramenta paga voltada a personagens rigados, roupas e exportação FBX; precisaria prova CC5 → Blender → GLB e verificação de materiais e rig. | A loja consultada lista US$ 299 como preço normal e preço promocional temporário; pode mudar. O [EULA atual](https://www.reallusion.com/Content/EULA/AP/EULA_CNAP.htm) permite personagens originais em jogos, mas exclui explicitamente seu uso em sistemas de geração de personagens; a política também distingue licença Standard de Extended para componentes e múltiplos personagens em aplicações interativas. A licença exata do editor pretendido deve ser confirmada com Reallusion antes de adotar essa rota. |
| [MetaHuman](https://www.unrealengine.com/eula/mhc) | Alta qualidade de humanos e rig dentro do ecossistema Epic; conversão para Blender/Three.js de groom, rig facial e materiais demandaria prova própria. Não foi exportado/testado aqui. | Sujeito ao EULA de conteúdo Epic e limites de distribuição/derivados. A adequação ao editor e à distribuição web do projeto não está comprovada; obter confirmação jurídica/licença específica antes de integrar. |
| Scan/digital double contratado | Caminho mais previsível para obter uma aparência nova de alta fidelidade e uma estrutura de produção definida. | Contrato deve conceder explicitamente redistribuição embutida no app, derivados otimizados, edição/customização pelo usuário, uso comercial, rig corporal/facial, mapas PBR e direitos dos groom/roupas. Custo depende do fornecedor e escopo; nenhum preço foi cotado. |

Links e condições acima são referências do fornecedor, não uma aprovação jurídica. Em especial, os termos de distribuição de Character Creator, MetaHuman e scans precisam ser avaliados para a publicação concreta do jogo.

## Artefatos e como repetir

- `/avatar-modular-prototype` abre a bancada WebGL com rotação orbital, zoom, vistas frente/perfil/costas/rosto, duas opções por categoria, animações idle/walk e métricas de runtime quando carregado no navegador.
- `/avatar-prototype?model=hsrd100` abre a página isolada do scan para a inspeção visual pendente no navegador.
- `tools/avatar/prototype/create_modular_prototype.py` recria o blend e GLB no Blender 5.3.1 com MPFB e assets MakeHuman instalados.
- `tools/avatar/prototype/human-modular-prototype.blend` é a cena-fonte; `renders/modular-human-default.png` é evidência de enquadramento/ajuste no Blender, não captura do Three.js.
- `src/data/avatarModularPrototypeCatalog.js` define opções e perfil compatível; `src/pages/AvatarModularPrototype.jsx` contém a bancada isolada.

O critério integral de sucesso **ainda não foi atingido**: há prova de troca de componentes skinned e animação em rig compartilhado, mas o personagem-base não é realista como Einar, o ajuste das roupas não está aprovado, e navegador/WebGL não pôde ser executado nesta sessão. Nenhum candidato alternativo de qualidade compatível com distribuição e licenciamento foi validado de ponta a ponta. O próximo passo de menor risco é validar a bancada e o HSRD no navegador disponível e, em paralelo, obter uma base/digital double realista cujo contrato permita GLB embutido, componentes e personalização.
