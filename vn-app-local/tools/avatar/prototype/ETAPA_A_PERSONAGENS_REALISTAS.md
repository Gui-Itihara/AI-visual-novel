# Etapa A — pesquisa e prova visual de um segundo personagem-base

Data da inspeção: 18 de dezembro de 2026. Ferramentas: Blender 5.3.1, Three.js 0.187.0 no aplicativo. A prova é isolada e não altera o GLB de produção, o Einar nem o sistema de movimentação.

## Resultado da prova

Foi obtido um scan HSRD-100, identificação do asset `HSR0042-Body-002`, LOD2. Ele é de uma pessoa diferente do Einar e difere em rosto, tom de pele, formato corporal e aparência geral. A captura mostra cabelo crespo curto coberto parcialmente por gorro, jaqueta, jeans e tênis. É uma segunda referência visual de qualidade fotográfica, não uma base pronta para criação de personagens.

| Aspecto | Resultado medido |
|---|---:|
| Entrada | OBJ RealityCapture + textura diffuse PNG; o pacote não trouxe MTL |
| Malha OBJ | 5.007 posições, 10.010 faces, UV presente |
| Textura fonte | PNG RGB de 4.096 × 4.096 px (16.217.191 bytes); um campo genérico do metadado do produto declara 16.384 px, mas a imagem LOD2 efetiva e a especificação do dataset são 4K |
| GLB produzido | `public/models/avatar-prototype/hsrd100-hsr0042-poc.glb`, 16.716.988 bytes |
| Pose/rig/animação | Captura estática, sem armature, pesos, morph targets ou clips |
| Separação | Corpo, cabelo, gorro, roupa, mãos e calçados não são peças de catálogo independentes |
| Colisão física | Não aplicável; a malha é uma superfície de scan de roupas vestidas |
| Uso no Three.js | O arquivo é selecionável no estúdio pela opção “Scan HSRD-100” e carregado com GLTFLoader |

O render Blender está em [hsrd100-hsr0042-body-front.png](renders/hsrd100-hsr0042-body-front.png). A cena editável e isolada está em `tools/avatar/prototype/hsrd100-hsr0042-poc.blend`; a imagem fonte foi empacotada nela. O GLB inclui a imagem de diffuse e serve como protótipo visual estático.

### Licença e atribuição

O conjunto HSRD-100 está publicado sob CC BY 4.0 no repositório de dados consultado. O fornecedor também pede que as capturas não sejam usadas para vigilância, identificação biométrica ou diagnóstico médico. A atribuição indicada pelo fornecedor é: **“HSRD-100 by Digital Reality Lab (www.digitalrealitylab.com), licensed under CC BY 4.0”**. Como o OBJ foi importado, recebeu um material PBR e foi exportado para GLB, o uso derivado deve acrescentar “modified”. A nota de atribuição acompanha o GLB em `public/models/avatar-prototype/HSRD100_ATTRIBUTION.txt`.

O conjunto completo contém 100 capturas (10 pessoas × 10 poses); cada LOD2 é anunciado com textura 4K. Esta prova usa apenas um pacote LOD2. Os metadados individuais deste pacote indicam dimensões e características físicas, e a própria captura contém dados biométricos. Limitar o uso a prototipagem de personagem, manter crédito e licença e evitar inferências de identidade.

## Comparação dos modelos-base e componentes

| Fonte | Qualidade e diversidade | Rig, morphs e modularidade | Licença/redistribuição | Adequação |
|---|---|---|---|---|
| **Einar Rig v1 — Blender Studio** | Benchmark de acabamento e personagem estilizado realista, com pele, groom e detalhes artísticos. É um protagonista específico, não um gerador de pessoas distintas. | Rig Blender complexo e shape keys na cena. A conversão glTF já avaliada perdeu materiais/groom e não comprovou animação no Three.js. Roupa e groom não viraram peças glTF intercambiáveis confiáveis. GLB experimental existente ~247 MB. | CC BY, crédito Blender Studio obrigatório. Não modificar o arquivo-fonte. | Continua referência visual. Requer pipeline de conversão e redução antes de servir como modelo de jogo. |
| **HSRD-100, `HSR0042-Body-002` LOD2** | Scan fotogramétrico de pessoa real com albedo fotográfico; diferença clara de rosto e proporções em relação ao Einar e à base MakeHuman. | Não rigado; sem morphs; uma malha vestida em pose estática. Cabelo/gorro/roupas integrados ao scan. OBJ/UV e material diffuse exportados a GLB com sucesso; nenhum item pode ser trocado ou deformado com segurança. | CC BY 4.0 conforme repositório do conjunto; crédito do Digital Reality Lab e indicação de modificação. Conferir termos anexos ao pacote/versão distribuída. | Melhor prova obtida para validar um segundo visual realista no viewer. Bom para catálogo de referência, captura estática ou estudo de retopo; inadequado como personagem locomotor no mapa sem trabalho especializado. |
| **MakeHuman / MPFB2 + assets da comunidade** | Base paramétrica permite ampla variação anatômica e construção procedural. A versão local renderizada é limpa, mas a face/pele/cabelo não alcança o nível fotográfico do Einar ou do scan. | Topologia e sistema de targets de corpo; rigs de jogo disponíveis; roupas, cabelos, barba e acessórios em assets MHCLO podem ser adicionados como objetos. Compatibilidade depende do asset/rig; há muitos assets estilizados e não devem ser apresentados como realistas sem inspeção. | Código do MPFB2: GPL-3.0-or-later. Assets oficiais do MakeHuman que acompanham os dados são tipicamente CC0; cada asset de comunidade declara sua licença, incluindo CC0 e CC BY. | Melhor ponto de partida técnico para modularidade e variações, sujeito a um trabalho de arte, textura, grooming e validação visual que não está pronto. Não cumpre sozinho a meta visual. |
| **Blender Studio Human Base Meshes / Project Heist** | Base anatômica esculpida útil para estudo de forma; não é um humano finalizado com pele e groom. | Malha de escultura; rig, roupas e recursos finais dependem de produção própria. | CC0 nos arquivos consultados. | Base de escultura/retopologia, não personagem-base final de qualidade fotográfica. |
| **Digital Reality Lab — scans comercializados individualmente** | Portfólio de scans PBR de alta resolução, incluindo cabeças e corpos. Diferentes capturas não compartilham necessariamente anatomia, escala ou textura. | Formatos variam (OBJ/ZTL e opções rig-ready anunciadas). Só comprar/solicitar pacote após validar malha, UV, mapas, rig e exportação do item específico. | O fornecedor anuncia licenças comerciais para produtos pagos; direito de empacotar o asset no jogo precisa ser confirmado por escrito. Não presumir que um sample comercial tenha a mesma licença CC BY do HSRD-100. | Fonte potencial de novos rostos/corpos, condicionada à licença de distribuição no aplicativo e à inspeção técnica de cada pacote. |
| **Character Creator 5 — Reallusion** | Pipeline comercial para produzir variações de humanos realistas, com materiais e catálogo de conteúdo. A qualidade depende dos personagens, cabelo e roupas escolhidos. | Geração de personagens, morphs, rig e export FBX para Blender; texturas/shaders exigem conversão e validação para glTF. Não foi instalado nem testado nesta prova. | Ferramenta e conteúdo pagos. O EULA atual permite publicar personagens originais em jogos, mas exclui o uso da base CC em sistemas de geração de personagens; a política de conteúdo diferencia licenças Standard e Extended para conteúdo interativo/múltiplas saídas. É necessário confirmar por escrito a licença que cobre o editor pretendido antes de comprar ou distribuir. | Opção comercial tecnicamente promissora, condicionada à autorização/licença apropriada para a biblioteca/editor. Não é compatibilidade Three.js comprovada ainda. ([EULA atual](https://www.reallusion.com/Content/EULA/AP/EULA_CNAP.htm), [política de licenças de conteúdo](https://www.reallusion.com/license/content.html)) |
| **MetaHuman — Epic Games** | Alta qualidade facial e expressividade dentro do pipeline Epic. | Rig e groom com foco em Unreal; conversão para Blender/Three.js requer reconstrução e otimização. Não foi testado aqui. | Uso sujeito ao contrato e termos Epic vigentes para o conteúdo e a distribuição específicos. | Alternativa condicional se a equipe aceitar conversão e confirmar a licença; não é módulo glTF plug-and-play. |
| **Scan rigado do Sketchfab (Mike Alger)** | Ficha pública anuncia scan masculino com ~27,8k vértices, ~54,7k triângulos e diffuse simples. | Ficha anuncia rig e 50 blendshapes; arquivo não foi obtido nem validado nesta etapa, então deformação/exportação não foram confirmadas. | CC BY na ficha; confirmar os metadados do arquivo baixado. | Candidato de pesquisa, mas diffuse único e ausência de prova do pacote impedem tratá-lo como segundo protótipo pronto. |

## O que esta prova valida

- Um scan fotogramétrico licenciado pode fornecer aparência humana distinta de Einar, com textura embutida e peso moderado para um protótipo estático.
- Blender importou o OBJ/UV, aplicou textura diffuse e exportou um GLB de 16,7 MB. A cena de autoria preserva o arquivo de imagem empacotado.
- A rota `/avatar-prototype?model=hsrd100` seleciona este GLB no estúdio de inspeção Three.js existente. O carregamento do GLB usa o `GLTFLoader` do app.
- O processo não altera arquivos-fonte do Einar nem o GLB de produção.

O navegador automatizado desta sessão não estava disponível (inventário sem browsers e erro “The browser access host is unavailable”). Portanto não foi possível validar uma imagem renderizada no runtime Three.js nem medir FPS/VRAM no browser. A prova de aparência é o render local Blender; o arquivo foi preparado para carregamento na rota do viewer, mas o resultado visual no navegador permanece uma validação pendente.

## Compatibilidade modular e plano recomendado

Não se deve combinar a malha escaneada com cabeça, corpo ou roupas de outro humano por simples encaixe: a topologia, as proporções, o UV e a captura de tecido são específicos. Para locomoção, o scan precisaria ser retopologizado, receber UVs e mapas bakeados, ser rigado com pesos revisados, ter olhos/cabelo/roupas reconstruídos como componentes e passar por testes de deformação. Ajustar um scan inteiro com morph targets criados sem base anatômica degrada o rosto e cria costuras.

Para uma biblioteca modular utilizável, o caminho é produzir ou adquirir personagens-base game-ready com um esqueleto canônico compartilhado e topologia compatível. Cada roupa deve ser skinada ao mesmo esqueleto e declarar corpos/formas suportados; variantes de corpo exigem roupas ajustadas por forma, ocultação de regiões corporais sob a roupa ou correção de colisão. Cabelo e barba devem ter geometria própria, pontos/rig de cabeça compatíveis e materiais exportáveis. É mais sustentável gerar dois ou mais personagens completos no mesmo pipeline de criação (por exemplo, CC5 sob licença adequada ou um pipeline de scans com retopo/rig profissional) do que vestir o scan estático do HSRD como se fosse uma base modular.

### Recomendação de próxima etapa

1. Tratar esta prova HSRD como benchmark visual estático e manter o MakeHuman/MPFB como sandbox de rig e troca de componentes, sem misturar topologias.
2. Escolher um pipeline para dois personagens game-ready de aparência distinta (ferramenta comercial com distribuição de jogo permitida ou encomenda de scan/digital double com cláusula explícita para redistribuição no app).
3. Exigir no pacote: malha retopologizada, mapas PBR coerentes, cabelo/groom exportável, corpo e roupas separados, esqueleto comum, pesos, clips básicos, shape keys faciais e autorização de inclusão do GLB/derivados dentro do jogo.
4. Só então ligar o catálogo visual à tela `/personalizar`; roupas, penteados, barba e formas devem corresponder a componentes reais e testados para cada corpo.
