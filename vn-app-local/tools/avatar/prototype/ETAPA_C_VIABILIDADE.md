# Etapa C — decisão de viabilidade da prova com os assets atuais

Data: 18 de dezembro de 2026. Nenhum modelo de produção, mapa, movimentação ou arquivo original foi alterado nesta avaliação. O inventário abaixo usa os arquivos e código presentes no workspace.

## Resultado objetivo

**Não há material suficiente no repositório para produzir três personagens que atendam simultaneamente ao requisito de realismo, diferenças faciais/corporais, roupa modular e animação.** Não gerei três variantes de cores nem apresentei a base MakeHuman como equivalente ao Einar. Expandir agora o editor com esses assets criaria uma demonstração enganosa da qualidade e da compatibilidade solicitadas.

### Inventário e lacunas

| Recurso | Presente | Limite para esta etapa |
|---|---|---|
| Einar | GLB experimental de 246.701.688 bytes, rig e morphs de expressões/olhar, um figurino | Um só indivíduo/figurino. Morphs não alteram nariz, mandíbula ou identidade facial; groom de cabelo/barba não é modular. Custo de download alto. |
| HSRD-100 | GLB de 16.716.988 bytes, pessoa visualmente diferente | Scan estático vestido, sem rig/clip; roupa/acessórios incorporados. Para animar e trocar roupa seria necessário reconstruir corpo, retopo, UV, pesos e assets. |
| Avatar de produção | GLB de 4.788.248 bytes, 38 ossos e materiais separados | Uma identidade/textura facial; sem morphs faciais, roupa alternativa ou cabelo/barba independentes. |
| Base modular MPFB | GLB de 35.437.148 bytes, rig de 53 ossos, clips idle/walk e peças modulares | Aparência claramente inferior ao Einar. Uma única identidade e corpo. Há 18 shape keys com nomes técnicos no corpo-base, mas as malhas de roupas/cabelo/barba não têm shape keys; deformar o corpo sem refazer/ajustar essas peças causa incompatibilidade potencial. |

O catálogo atual tem duas malhas de parte superior, duas calças, dois calçados, dois cabelos e duas barbas. **Não há duas jaquetas, terceira opção de cabelo/barba, opção barbeado, nem três bases distintas.** A troca por visibilidade implementada na bancada não substitui nem valida ajuste de roupa. `AvatarCustomization.jsx` continua carregando Produção, Einar ou VRM e não usa o catálogo modular.

## Compatibilidade e animação

A cena Blender confirma skinning/armature nos componentes MPFB do protótipo. O export contém clips `PrototypeIdle` e `PrototypeWalk`; o teste anterior com GLTFLoader e `AnimationMixer` no Three.js confirmou alteração de osso na caminhada. Isto é evidência estrutural e funcional dos clips no runtime Three, mas não é aprovação visual de deformação/encaixe em navegador.

O corpo MPFB tem 18 shape keys identificadas por códigos internos (`$md-...`). Os componentes importados não têm shape keys correspondentes. Assim, o pacote não prova que a mesma roupa sirva a corpos alterados. Para uma biblioteca de produção, cada item precisa declarar esqueleto, versão de rig, escala/pose de bind, perfis de corpo suportados, skinning, regiões corporais ocultadas, encaixe de cabeça e licença. O seletor precisa filtrar pelo perfil de personagem e pela licença do item.

## Teste no navegador

O servidor Vite iniciou na porta 5173 e o Chrome headless abriu a rota da bancada em CDP, mas o serviço Computer Use desta sessão não tem host de navegador (`The browser access host is unavailable`) e a chamada de automação nativa retorna erro de pipe. A leitura do target do Chrome confirma apenas que a URL abriu; não obtive estado visual, canvas/WebGL, captura ou console. **A validação visual obrigatória desta etapa não foi realizada.** Draw calls, FPS e tempo de carregamento reais também não foram medidos nesta sessão. A página modular já expõe métricas quando puder ser aberta num navegador funcional.

## Caminho sustentável para atingir a referência

É necessário obter uma base e direitos que cubram explicitamente:

1. Exportação de personagem rigado em GLB/Three.js e redistribuição dentro do jogo.
2. Uso da base/componentes em customizador interativo de runtime (não apenas imagens ou um personagem fixo).
3. Morph targets estruturais faciais e corporais com identificadores documentados.
4. Três presets físicos perceptivelmente diferentes, com roupas confeccionadas/testadas em cada corpo (ou variações de roupa/máscaras ajustadas aos morphs).
5. Componentes separados de roupa, cabelo, barba e calçado, pesados no rig e licença de redistribuição por item.
6. Arquivos fonte, PBR maps, atribuições, níveis de detalhe e versão do esqueleto.

Character Creator 5 é tecnicamente próximo do exemplo de interface e seu fluxo exporta ativos para outros DCCs, mas os termos são relevantes: a licença da base Character Creator restringe uso em sistema de geração de personagens; a política de conteúdo orienta contato para licença Enterprise quando se constrói um criador dentro da aplicação. Standard/Extended não devem ser presumidas como autorização para o customizador de runtime. Consulte [EULA Reallusion](https://www.reallusion.com/Content/EULA/AP/EULA_CNAP.htm) e [política/licenças de conteúdo](https://www.reallusion.com/license/content.html). A autorização específica precisa preceder integração/distribuição.

MetaHuman oferece ótima aparência no seu pipeline, mas os termos que regem a tecnologia e os personagens gerados têm restrições de adaptação/distribuição e o fluxo glTF externo não foi comprovado. A licença da nuvem MetaHuman para UE 5.5 e anteriores é diferente da licença UE para 5.6+; não é seguro presumir autorização de modificação/uso no editor web. Veja [MetaHuman EULA](https://www.unrealengine.com/eula/mhc) e [EULA Unreal](https://www.unrealengine.com/eula/unreal?lang=en-US). Não recomendo escolher sem validação oficial para uso em Three.js.

Blender Studio tem bases de escultura CC-BY úteis como ponto de partida, mas a própria documentação diz que a topologia da base de realismo não precisa estar otimizada para rigging; não vem como personagem PBR final, com três identidades, rig facial e biblioteca de roupas. [Use of Base Meshes](https://studio.blender.org/training/realistic-human-research/use-of-base-meshes/)

Para manter o padrão visual e o customizador, a opção mais previsível é encomendar um pacote game-ready com direitos escritos para uso em jogo e geração em runtime, ou obter licença Enterprise explícita de fornecedor que ofereça essa permissão. O aceite do pacote deve incluir três identidades demonstrativas e pelo menos uma peça compatível de cada categoria pedida; então validar em Blender e Three.js antes de integrar. MPFB permanece útil como bancada de engenharia, não como base final de realismo.

## Arquivos e estado

Esta avaliação não adiciona modelos ou opções falsas à UI e não altera código de produção. O protótipo técnico e os artefatos da Etapa B permanecem em `tools/avatar/prototype/`, `public/models/avatar-prototype/` e na rota `/avatar-modular-prototype`. A tela atual continua em `/personalizar`.

Para continuar a execução da Etapa C sem comprometer a meta visual, falta decidir/fornecer uma rota de ativos com licença de customizador interativo: licença Enterprise do fornecedor, pacote encomendado com os direitos acima, ou aceitar uma base aberta de qualidade inferior para apenas um protótipo de mecânica.
