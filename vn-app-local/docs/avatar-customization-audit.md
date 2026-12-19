# Auditoria de personalização de avatares

## Modelos examinados

| Modelo | Recursos confirmados | Não confirmado / indisponível | Tamanho |
| --- | --- | --- | ---: |
| `map-avatar-rigged.glb` (Produção, base do mapa) | 38 ossos; materiais separados para cabelo, pele, malha, jeans e calçados; textura facial própria. Recoloração dos materiais reconhecidos é suportada. | Sem clipes, morph targets, penteados/roupas alternativos ou malhas de corpo substituíveis. A face é textura, não morphs de formato. | 4.788.248 bytes |
| `einar-baked-experimental.glb` (Einar, CC BY) | 800 juntas no skin; morphs faciais/de olhar e morph de aumento dos olhos; materiais separados; malhas para chapéu e bolsa que podem ser ocultadas. Recoloração de cabelo/barba (material compartilhado), pele, olhos, parte superior, calças e botas. | Sem clipes. Os morphs de cabeça são expressões/olhar, não escultura estrutural do nariz/rosto. Há uma roupa ajustada, sem peças alternativas. Cabelo e barba não são separados no material de groom. | 246.701.688 bytes |
| VRM anexado a um NPC | A tela inspeciona o arquivo real e oferece recoloração somente para materiais identificados por nomes semânticos. | Morphs e peças de roupas específicas do VRM não são presumidos nem interpretados pelo editor. | Depende do arquivo |

## Regras adotadas

- NPCs mantêm o modelo escolhido no cadastro; a personalização não os converte para Einar.
- A prévia Einar só é baixada quando o jogador seleciona Einar no editor ou o perfil salvo exige o modelo no mapa. O mapa adia o carregamento enquanto está em primeira pessoa.
- A escala disponível é uniforme e não representa proporções corporais.
- Cores e perfis são persistidos por ID estável do NPC. O jogador usa o perfil independente `player`.
- Opções incompatíveis com o modelo atual são ignoradas com segurança.
