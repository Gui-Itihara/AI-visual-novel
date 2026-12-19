# Investigação de identidade derivada do Einar

**Conclusão desta prova: a técnica funciona como edição geométrica no Blender, mas ainda não produz uma nova identidade realista.** A deformação regional muda o contorno da face, porém a malha facial/expressiva e seus objetos de olhos, groom e materiais exigem escultura e corretivos mais controlados do que os testes automatizados aqui conseguiram oferecer.

## Base e preservação

- O original `.scratch-analysis/mpfb/einar_release/einar_release_v1.blend` (91.323.760 bytes) e a pasta `textures/` estavam disponíveis. O `.blend` original não foi gravado nem modificado.
- O teste final foi salvo em `.scratch-analysis/einar-export/einar_identity_sculpt_poc_v4.blend` (91.412.097 bytes), fora da área pública e ignorada pelo Git.
- O GLB de 246,7 MB não foi usado para escultura. O `.blend` mantém as curvas de groom, materiais/nós Blender, modificadores, shape keys e rig editável; o GLB é uma conversão de runtime com limitações já registradas em [`EINAR_BAKED_PIPELINE.md`](EINAR_BAKED_PIPELINE.md).
- A atribuição existente foi preservada: **Einar Rig (CC-BY) Blender Foundation | studio.blender.org**, em [`EINAR_ATTRIBUTION.txt`](../../../public/models/experimental/EINAR_ATTRIBUTION.txt).
- As referências visuais desta conversa estavam acessíveis como contexto, mas não encontrei arquivos de retrato de uma pessoa-alvo no projeto. Elas mostram uma meta de personagem/corpo e editor, não vistas de referência suficientes para reconstruir uma identidade facial específica.

## Técnica ensaiada

O script [`create_identity_sculpt_poc.py`](pipeline/einar/create_identity_sculpt_poc.py) cria uma shape key estrutural adicional sobre `GEO-einar_head`, com deformação espacial suave por região: testa, sobrancelha, maçãs do rosto, laterais da mandíbula e ponte/ponta do nariz. O script [`refine_identity_sculpt_poc.py`](pipeline/einar/refine_identity_sculpt_poc.py) refina a tentativa após inspeção visual, preservando uma região em torno dos lábios. A cena de comparação foi isolada para rosto, olhos, sobrancelhas e luzes, mantendo câmera e iluminação iguais.

A cabeça tem 4.596 vértices e os dados originais já incluem 65 shape keys além de Basis. Elas são sobretudo de expressão/olhar/correção, não morphs de identidade. O teste acrescenta outra chave real e não altera UVs nem imagens. O mesh conserva seu modificador Armature e dados de rig da fonte, mas não foi validado em poses animadas nesta investigação.

## Comparação renderizada

Renders em Blender 5.3.1/Cycles, 700 × 700 px, três amostras. O enquadramento, a câmera, a cena facial isolada e a iluminação são equivalentes. São imagens do Blender, não do Three.js.

| Einar, chave neutra | Deformação derivada refinada |
|---|---|
| ![Einar, referência isolada](renders/einar-sculpt-poc-v3-source.png) | ![Tentativa de identidade derivada](renders/einar-sculpt-poc-v4-derived.png) |

O nariz, as maçãs do rosto e a linha da mandíbula mudam, mas o personagem ainda é imediatamente reconhecível como Einar. Na variante, a junção da boca abre e vira uma falha visível; as alterações também deslocam marcas/linhas de pele. O topo da cabeça sem o gorro fica excessivamente claro, e o cabelo/barba foram ocultados para expor a forma facial. **A qualidade visual do original não foi preservada nesta variante, e ela não passa o critério de nova identidade.**

## Textura, escultura e reprojeção

O experimento só altera coordenadas da malha por uma shape key; mantém o UV e as texturas fonte. Isso deixa claro que, para mudanças faciais relevantes, mover vértices não basta: detalhes de pele e marcas acompanham as mesmas coordenadas UV e ficam esticados/deslocados. Não houve retopologia, pintura, transferência de detalhes, reprojeção multivista ou bake de mapas nesta prova. O bake existente transfere aparência para glTF, mas não resolve uma identidade nova e já tem perda de olhos/shader e custo alto.

Para avançar com qualidade, o próximo passo técnico teria de ser escultura manual/semiautomática com landmarks e corretivos de pálpebras/lábios, seguida de reprojeção/bake de albedo e normal, retoque de textura e avaliação em mais ângulos. Uma única vista de referência não é suficiente para reconstruir a parte oculta do rosto/couro cabeludo; seria necessário um conjunto multiângulo ou trabalho artístico explícito.

## Corpo, rig e componentes

- **Corpo:** não foi criada variante corporal. A anatomia sob o traje não está exposta por inteiro, e alterar ossos/proporções sem remodelar as roupas tende a criar folgas e atravessamentos.
- **Rig:** a shape key é compatível estruturalmente com o mesh que já possui grupos de vértices e modificador Armature. Isso não prova boa deformação em animação; nenhum ciclo/pose foi renderizado com a variante.
- **Roupas:** nenhuma peça foi adaptada. Os meshes separados do Einar incluem itens do mesmo figurino; a prova anterior mostrou que ocultar a jaqueta deixa o sweater sem cobertura completa. Separação de objeto não significa peça vestível.
- **Cabelo/barba:** foram ocultados nesta comparação; não foram reconstruídos estilos alternativos. As curvas originais continuam sendo grooms específicos de Einar, não assets encaixáveis para novos formatos de crânio.
- **Exportação/runtime:** a variante não foi exportada para GLB nem testada no navegador. O bake anterior não transporta automaticamente esta chave e sua pipeline tem perdas e custo elevados.

## Desempenho observado

O `.blend` original tem ~91,3 MB; a cópia final, ~91,4 MB. A cabeça editada tem 4.596 vértices de controle antes de subdivisão/modificadores. Cada render facial isolado levou cerca de 2–3 minutos nesta máquina, com pico observado de aproximadamente 3–5 GB de RAM. O tempo e a memória são da cena Blender, não de runtime; não medi triângulos finais, draw calls ou FPS para esta variante.

## Decisão

O Einar continua sendo aproveitável como referência de materiais, rig e fluxo artístico, e como mesh para explorar deformações localizadas. **A hipótese não foi descartada**, mas esta prova ainda não sustenta usá-lo como gerador direto de pessoas distintas. Para obter uma nova pessoa preservando a qualidade, é necessário trabalho de escultura facial real e reconstrução de textura; proporções corporais, roupa, cabelo e barba exigem assets próprios ajustados à forma nova. Não integrar esta variante ao editor ou aos personagens do jogo.

## Arquivos

- [`create_identity_sculpt_poc.py`](pipeline/einar/create_identity_sculpt_poc.py): primeira escultura regional automatizada.
- [`refine_identity_sculpt_poc.py`](pipeline/einar/refine_identity_sculpt_poc.py): correção iterativa do seam da boca; a deformação residual ainda falha visualmente.
- [`render_identity_sculpt_baseline.py`](pipeline/einar/render_identity_sculpt_baseline.py): render neutro para comparação equivalente.
- `.scratch-analysis/einar-export/einar_identity_sculpt_poc_v4.blend`: cópia de trabalho final, não destinada à produção.
- `renders/einar-sculpt-poc-v3-source.png` e `renders/einar-sculpt-poc-v4-derived.png`: comparação final.
