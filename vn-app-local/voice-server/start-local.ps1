$ErrorActionPreference = "Stop"

$projectRoot = Split-Path $PSScriptRoot -Parent
$privateConfig = Join-Path $PSScriptRoot "start-local.private.ps1"

# Carrega configurações pessoais, se existirem.
if (Test-Path $privateConfig) {
    . $privateConfig
}

$env:TTS_ENGINE = if ($env:TTS_ENGINE) { $env:TTS_ENGINE } else { "kokoro" }

$env:MUSETALK_DIR = Join-Path $projectRoot "local-models\MuseTalk"
$env:MUSETALK_PYTHON = Join-Path $env:MUSETALK_DIR ".venv\Scripts\python.exe"

# Localiza FFmpeg pelo PATH, salvo se FFMPEG_DIR já estiver configurado.
if (-not $env:FFMPEG_DIR) {
    $ffmpegCommand = Get-Command ffmpeg.exe -ErrorAction SilentlyContinue

    if ($ffmpegCommand) {
        $env:FFMPEG_DIR = Split-Path $ffmpegCommand.Source -Parent
    }
}

if (-not $env:FFMPEG_DIR -or -not (Test-Path (Join-Path $env:FFMPEG_DIR "ffmpeg.exe"))) {
    Write-Warning "FFmpeg não encontrado. O servidor de voz continuará, mas o recurso de vídeo não funcionará até que o FFmpeg seja configurado."
}

if (-not (Test-Path $env:MUSETALK_PYTHON)) {
    Write-Warning "MuseTalk Python não encontrado. Consulte LOCAL-VIDEO.md."
}

if (-not (Test-Path (Join-Path $PSScriptRoot "models\kokoro-v1.0.onnx"))) {
    Write-Warning "Modelo Kokoro não encontrado. Consulte LOCAL-TTS.md."
}

if (-not $env:TALKING_VIDEO_SOURCES) {
    $videoDir = Join-Path $PSScriptRoot "videos"

    if (Test-Path $videoDir) {
        $videos = Get-ChildItem $videoDir -File |
            Where-Object { $_.Extension -match '^\.(mp4|mkv|mov|avi)$' }

        $env:TALKING_VIDEO_SOURCES = ($videos.FullName -join ";")
    }
}

if (-not $env:TALKING_VIDEO_SOURCES) {
    Write-Warning "Nenhum vídeo configurado. Coloque vídeos em voice-server/videos ou configure TALKING_VIDEO_SOURCES."
}

$voicePython = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"

if (-not (Test-Path $voicePython)) {
    throw "Ambiente Python do servidor não encontrado. Consulte LOCAL-TTS.md."
}

Set-Location $projectRoot
& $voicePython (Join-Path $PSScriptRoot "server.py")

