# Einar como base para identidades e componentes — prova exploratória

**Resultado: viabilidade parcial.** O arquivo Blender original é uma base útil para experimentar deformações locais da cabeça e ocultar alguns elementos. Ele não é, sem reconstrução, uma base pronta para gerar vários humanos independentes nem um guarda-roupa modular.

## Fonte examinada e preservação

- Fonte: `.scratch-analysis/mpfb/einar_release/einar_release_v1.blend` (91.323.760 bytes), com texturas originais em `.scratch-analysis/mpfb/einar_release/textures/`.
- O arquivo original não foi salvo nem alterado. O experimento foi salvo separadamente em `.scratch-analysis/einar-export/einar_identity_poc.blend`, uma área ignorada pelo Git.
- O GLB experimental existente de 246.701.688 bytes não foi usado como base de edição. O `.blend` original preserva melhor os grooms em curvas, os nós, os materiais, a estrutura de cena e os dados necessários à edição. O GLB é uma conversão de runtime já simplificada e cara.
- Atribuição mantida: **Einar Rig (CC-BY) Blender Foundation | studio.blender.org**; ver [`EINAR_ATTRIBUTION.txt`](../../../public/models/experimental/EINAR_ATTRIBUTION.txt). As imagens de referência fornecidas na conversa foram usadas como objetivo conceitual; não encontrei cópias delas entre os arquivos do projeto.

## O que os dados do Einar suportam

| Área | Achado | Implicação |
|---|---|---|
| Cena e meshes | 375 objetos, incluindo 261 meshes, 46 objetos `CURVE`, 17 `CURVES`, cinco armatures e 18 lattices. A cena fonte contém aproximadamente 486 mil vértices e 257 mil polígonos nos meshes, antes de avaliar subdivisão e geometry nodes. | A cena é um asset de produção Blender complexo, não um único mesh pronto para exportar. |
| Rig | `RIG-einar`: 799 ossos (165 marcados como deform); `META-einar`: 273. A cena inclui drivers, ações, lattices e dependências de avaliação Blender. | Há esqueleto humano utilizável no Blender, mas a hierarquia e dependências precisam ser reduzidas/retargetadas para um pipeline de jogo. |
| Rosto | `GEO-einar_head` tem 4.596 vértices, 4.522 polígonos e 66 shape-key blocks incluindo Basis. Os nomes e dados são sobretudo pálpebras, boca, sobrancelhas, olhar, cabeça/pescoço e expressão. | Não há um catálogo de morphs de identidade pronto. Os morphs existentes são principalmente expressivos/corretivos, não variações de mandíbula, nariz ou proporção facial. |
| Corpo/roupa | Jaqueta e calças são meshes separados, com shape keys principalmente de correção de pose. O sweater também é mesh separado, mas não constitui sozinho uma roupa completa. Várias peças do traje e botas são objetos distintos. | Separação de objeto não equivale a alternativa vestível: ocultar a jaqueta revela cobertura incompleta/partes ausentes. Uma roupa nova precisa ser modelada, ajustada ao corpo e skinada. |
| Cabelo/barba | Cabelo, barba, bigode e sobrancelhas são objetos de curvas independentes; o cabelo e a barba principais têm dezenas de milhares de curvas. | É possível desligar cada groom na cena Blender. Isso não fornece penteados intercambiáveis prontos: novos estilos exigem groom/escultura próprios, encaixe e exportação como geometria compatível. |
| Materiais | Aproximadamente 95 materiais e 64 imagens na cena; algumas imagens externas não estão presentes. Deslocamento, Geometry Nodes, drivers e shaders Blender contribuem para o acabamento. | Os detalhes de pele dependem de recursos que não são portáveis diretamente em glTF. Um bake preserva parte da aparência, com perda de shader e custo elevado de textura/geometria. |

Os números da cena e do GLB são provenientes da inspeção documentada em [`EINAR_BAKED_PIPELINE.md`](EINAR_BAKED_PIPELINE.md). Não são uma medição de draw calls ou memória do navegador.

## Prova de deformação de identidade

O script [`create_identity_poc.py`](pipeline/einar/create_identity_poc.py) abre a fonte sem salvá-la, adiciona à cópia duas shape keys geométricas reais na cabeça e renderiza estados comparáveis:

- `POC_Identity_BroadJaw`: amplia a mandíbula e as maçãs do rosto e altera de forma leve nariz/queixo.
- `POC_Identity_LongFace`: estreita a região inferior e altera o comprimento do queixo/centro do rosto.

As chaves são novas e estruturais, não nomes diferentes para expressões existentes. Elas demonstram que o Blender pode criar controles sobre a malha existente. **Não demonstram dois novos personagens finalizados**: as mudanças foram máscaras gaussianas por coordenada, não escultura anatômica; elas deformam a projeção das texturas e ficam aquém da diferença de identidade mostrada na referência. Para rostos convincentes é necessária escultura/retopologia localizada, validação de UVs e criação de um conjunto coerente de shape keys corretivas. O corpo ainda não recebeu morphs estruturais.

### Renders Blender

São renders da cena Blender, não capturas de Three.js/WebGL.

| Einar original | Mandíbula larga (POC) | Rosto alongado (POC) |
|---|---|---|
| ![Rosto original](renders/candidate-einar-face.png) | ![POC mandíbula larga](renders/einar-poc-face-broad.png) | ![POC rosto alongado](renders/einar-poc-face-long.png) |

Os renders POC expõem uma aparência muito clara no topo da cabeça e uma faixa de groom/couro cabeludo pouco natural quando o gorro é ocultado. Além disso, a deformação do rosto estica detalhes da textura. Portanto, a manutenção da qualidade visual da fonte não foi atingida nas variantes.

## Teste de roupa e groom

O render de `einar-poc-01-broad-sweater-mustache.png` é um teste de ocultação de objetos, não uma roupa alternativa bem-sucedida. A malha do sweater não cobre de forma completa o torso/ombros sem as peças do casaco; aparecem lacunas e partes do equipamento. Isso confirma que a jaqueta não pode ser substituída por esse sweater como está.

O render `einar-poc-02-longface-hair-clean.png` oculta gorro e barba/bigode para avaliar os grooms que restam. O estilo do cabelo não se converte automaticamente numa coleção de penteados; a cabeça descoberta apresenta acabamento de couro cabeludo/groom inadequado. As curvas originais podem inspirar ou fornecer material de edição no Blender, mas cada novo penteado/barba ainda requer trabalho de groom e conversão/simplificação para jogo.

Não foi feita transferência de pesos, retopologia ou reconstrução de roupa nesta prova. Logo, não há demonstração de troca animada de roupa, cabelo ou barba em runtime.

## Exportação e Three.js

O GLB baked anterior é estruturalmente analisado pelo `GLTFLoader` instalado e contém 77 meshes/primitivas, cerca de 1.581.810 triângulos, 89 imagens/texturas, um skin com 800 joints e zero animações. Esse resultado prévio **não inclui as duas chaves POC** e não valida a nova variante em Three.js.

Não exportei esta cópia de identidade como se estivesse pronta: a exportação padrão do Einar tem problemas conhecidos com materiais, UDIM, Geometry Nodes, atributos e shaders Blender; o bake anterior perde detalhes de olhos/groom e custa 246,7 MB. Nenhuma renderização WebGL/browser foi realizada para esta prova. As imagens acima vêm do Cycles no Blender 5.3.1. Portanto, compatibilidade visual da variante POC em Three.js continua não validada.

## Conclusão prática

O Einar é uma boa **referência de qualidade e fonte de estudo** para:

1. esculpir variações derivadas mantendo a mesma topologia de cabeça;
2. criar um novo conjunto de morphs estruturais em cópia de trabalho;
3. reutilizar/estudar o rig, os materiais e os grooms no Blender;
4. desenvolver roupas novas sobre a base, com retopologia, skin weights e corretivos próprios.

Mas ele não é uma base genérica que produza dez identidades realistas apenas ajustando sliders. O rosto atual não contém morphs estruturais de identidade, roupa alternativa utilizável não está pronta, grooms alternativos também não existem, e a exportação/runtime requer otimização substancial. Duas identidades realmente distintas exigem escultura manual (ou bases faciais independentes) e remodelagem/validação da textura; roupas, cabelos e barbas substituíveis exigem novos assets preparados para o rig. O personagem original e o mapa de produção permaneceram intocados.

## Arquivos desta prova

- Script de render/prova: [`create_identity_poc.py`](pipeline/einar/create_identity_poc.py).
- Arquivo de trabalho Blender (local, ignorado pelo Git): `.scratch-analysis/einar-export/einar_identity_poc.blend`.
- Renders: `renders/einar-poc-00-original.png`, `renders/einar-poc-01-broad-sweater-mustache.png`, `renders/einar-poc-02-longface-hair-clean.png`, `renders/einar-poc-face-broad.png`, `renders/einar-poc-face-long.png`.
- Nenhum arquivo de produção do jogo foi alterado nesta investigação.
