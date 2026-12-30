# Camada inspirada no s&box

## O que existe
- `src/lib/araRig.js`: 16 ossos de twist e 4 auxiliares de cotovelo/joelho, IK de dois ossos
  (pés e mãos), ajuste do quadril ao piso e postura parada.
- `src/lib/araRigScheduler.js`: no mapa, nada fora da tela; além de 14 m só os auxiliares.
- Tudo vive na instância em memória. A receita salva do personagem não muda.
- Esqueletos sem os nomes do Ara (VRM, GLB de produção) ficam intocados.

Ordem por quadro: `rig.restore()` → `mixer.update()` → `rig.update()`.

## Origem
Técnicas e proporções de twist observadas no Human do s&box
(https://github.com/Facepunch/sbox-public, `human_animconstraintlist.vmdl_prefab`) e na
documentação oficial (https://github.com/Facepunch/sbox-docs, CC BY 4.0).
A implementação em three.js é própria: nenhum código C#, modelo, textura ou animação do
s&box é distribuído aqui. Os empurrões de cotovelo/joelho e as rampas de peso são
aproximações nossas.

## Licenças
O código-fonte da engine é MIT (Copyright (c) 2025 Facepunch Studios Ltd). Binários e
componentes de terceiros têm termos próprios. Não encontramos licença clara para
redistribuir o conteúdo de `game/addons`, então nada dele foi incluído. Se algum trecho do
código MIT for copiado no futuro, inclua o aviso de copyright e o texto da licença.
A licença do Character Kit não foi verificada.

## Falta
IK de mãos no mapa (não há alvos de interação), piso com altura (o mapa é plano), morphs,
roupas, cabelos e animações novas.
