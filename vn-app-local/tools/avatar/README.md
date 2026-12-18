# Mapa: personagem 3D rigado

`create_map_avatar.py` gera a personagem feminina padrão usada no mapa quando
um personagem não tem um modelo próprio. O arquivo editável do Blender e o
GLB exportado ficam em `public/models/`; as imagens para revisar frente e
costas ficam em `tools/avatar/renders/`.

Para regenerar no Windows com Blender 5.3:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --python tools\avatar\create_map_avatar.py
```

A personagem usa um retrato frontal que já existia no projeto para a textura
da face. A nuca, o cabelo traseiro, o corpo e as roupas foram modelados no
Blender, com armature de 38 ossos, pesos para deformação e materiais com trama
de malha e denim. O retrato só mostra a frente do rosto; os traços vistos de
perfil e por trás são uma aproximação modelada, não informação recuperada da
imagem. O modelo é uma base estilizada para o jogo e continua editável no
`.blend`; ele ainda não tem o detalhe de um personagem AAA.
