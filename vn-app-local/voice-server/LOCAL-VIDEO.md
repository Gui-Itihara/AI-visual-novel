# Vídeo falante (MuseTalk)

O aplicativo utiliza o endpoint POST /talking-video do servidor local de voz.
O MuseTalk sincroniza o áudio gerado com um vídeo de origem autorizado e retorna um arquivo MP4.

Todo o processamento de áudio e vídeo é realizado localmente. Este recurso não envia os arquivos para serviços de nuvem.

O desempenho depende bastante do hardware. GPU é recomendada; em CPU, o processamento pode levar vários minutos ou mais.

Projeto oficial: https://github.com/TMElyralab/MuseTalk

## Instalação

Utilize Python 3.10 em um ambiente virtual separado do servidor Flask.
Siga as instruções oficiais de instalação:
https://github.com/TMElyralab/MuseTalk#installation

A estrutura esperada é:

    local-models/MuseTalk/

## Configuração

O script start-local.ps1 configura MUSETALK_DIR e MUSETALK_PYTHON automaticamente.

Configure FFmpeg e deixe ffmpeg.exe disponível no PATH. Alternativamente, defina FFMPEG_DIR com o caminho da pasta que contém ffmpeg.exe.

Configure TALKING_VIDEO_SOURCES com os caminhos absolutos dos vídeos, separados por ponto e vírgula.

Você também pode criar start-local.private.ps1, que é ignorado pelo Git, para manter seus caminhos pessoais fora do repositório.

Outra opção é colocar vídeos em voice-server/videos. Essa pasta deve permanecer local e não ser enviada ao GitHub.

## Inicialização

Execute, a partir da pasta vn-app-local:

    .\voice-server\start-local.ps1

Os modelos pesados do MuseTalk devem ser baixados separadamente e mantidos na pasta local-models/MuseTalk/models/.

Consulte também LOCAL-TTS.md para configurar a síntese de voz.
