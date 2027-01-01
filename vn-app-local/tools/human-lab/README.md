# Laboratório de modelos (`/lab-modelos`)

Compara o Ara com um modelo externo, com a mesma câmera, luz e altura aparente. Só existe em `npm run dev`.

## Antes de usar com os modelos Human do s&box
Os termos da Facepunch (https://facepunch.com/legal/tos, versão de 02/12/2026) licenciam os serviços, assets
inclusos, para uso pessoal, e proíbem modificar ou converter sem permissão da Facepunch ou amparo legal
(seção 3.1). Não encontrei neles autorização para usar o Human fora do s&box, mesmo sem publicar.
Peça permissão em legal@facepunch.com antes. Isto não é orientação jurídica.

Nunca coloque os arquivos da Facepunch nem os GLB gerados deles neste repositório, que é público.

## Converter um FBX que você tem direito de usar
Com o Blender instalado, a partir desta pasta:

    blender -b -P convert_fbx.py -- C:\caminho\modelo.fbx C:\fora-do-repositorio\modelo.glb --textures C:\caminho\materiais --render C:\fora-do-repositorio\renders

Confira `modelo.report.json` (ossos, pesos, morphs, texturas ausentes). Depois abra
`http://localhost:5173/lab-modelos`, escolha "Arquivo masculino/feminino" e selecione o GLB.

## Limites
- Shaders do Source 2 (pele, olhos, cabelo) não têm equivalente: só cor, normal e rugosidade são ligadas.
- Normais em convenção DirectX podem aparecer invertidas; confira o relevo.
- `.vmdl` não é interpretado: restrições, ossos auxiliares procedurais e morphs definidos só nele não vêm no GLB.
- Não há retargeting para as animações do Ara; ele depende de ver o esqueleto real.
- Testado apenas com Microsoft Rocketbox (MIT), nunca com o Human.
