# Fundação 2 do avatar Ara

## Malha
Uma só: a malha base do MakeHuman, com os morphs, o esqueleto e os pesos distribuídos pelo
`ara3d-data` (CC0 1.0). Nenhuma segunda malha é sobreposta. Esta fundação **não** troca a
geometria, o rig nem o skinning; corrige como o app combina os morphs e monta a aparência.

## O que estava errado
- Cada ID simples de controle bilateral já move os dois lados; o app somava também o gêmeo
  (`:decr|incr`, `:in|out` etc.). Medido nas bochechas: deslocamento 2,00×.
- O rosto sorteado pela biblioteca não distingue limites por sexo.
- `hairTint` branco ignorava a cor do cabelo, e o paletó sem cor saía rosa.

## Receitas
- Sem `ara.foundation`: comportamento anterior de morphs e semente (não reescrito no disco).
- `foundation: 2`: um morph por controle e, sem `params.modifiers`, rosto de `seedFace`.
- "Corrigir o rosto" (`upgradeRecipe`) junta os pares, guarda a original em `previous`
  e pode ser desfeito. Voltar descarta o que foi editado depois da conversão.

A nova iluminação do estúdio e a correção do interpretador valem para todos os personagens;
um prompt novo aplicado a um personagem antigo pode, portanto, ter outro resultado.

## s&box
Referência de qualidade apenas. A documentação de exportação standalone
(https://sbox.game/dev/doc/exporting/) exige substituir os modelos e roupas Human fora do
s&box. Nenhum arquivo da Facepunch foi copiado. O Character Kit não foi importado.

## Fontes e créditos
- `ara3d` 0.30.0, MIT: https://github.com/olatunde85/3d-gen
- `ara3d-data`, CC0 1.0: MakeHuman e pacotes da comunidade (ver LICENSE.txt do pacote).
- Animações: mocap.cs.cmu.edu (NSF EIA-0196217); não revender os dados.
- `RoomEnvironment`, do three.js, MIT.

## Limitações conhecidas
Linha do cabelo serrilhada; barba por fazer com borda dura; cabelo cacheado listrado; falhas
na gola feminina; pele com pouco detalhe. FPS na Intel HD 520 não medido. Capturas feitas com
renderização por software. Nível de detalhe `high` não testado.
