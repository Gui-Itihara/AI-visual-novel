# Síntese de voz local (Kokoro)

O servidor utiliza Kokoro como mecanismo padrão de síntese de voz.
O processamento acontece no próprio computador. O download inicial das dependências e dos modelos exige internet, mas a síntese local não envia o texto para serviços externos.

## Requisitos

- Windows
- Python 3.10
- Ambiente virtual separado do MuseTalk
- Arquivos do modelo Kokoro baixados na pasta voice-server/models/

O Python 3.10 é recomendado porque o misaki-fork utilizado pelo fonetizador pode apresentar incompatibilidade com versões mais recentes do Python.

## Instalação

Abra o PowerShell na pasta vn-app-local do projeto.

Crie o ambiente virtual:

    py -3.10 -m venv voice-server/.venv

Instale as dependências:

    voice-server\.venv\Scripts\python.exe -m pip install --upgrade pip
    voice-server\.venv\Scripts\python.exe -m pip install -r voice-server/requirements.txt
    voice-server\.venv\Scripts\python.exe -m pip install -r voice-server/requirements-local.txt

Crie a pasta dos modelos:

    New-Item -ItemType Directory -Force voice-server/models | Out-Null

Baixe os arquivos oficiais do Kokoro:

    Invoke-WebRequest "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx" -OutFile "voice-server/models/kokoro-v1.0.onnx"
    Invoke-WebRequest "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin" -OutFile "voice-server/models/voices-v1.0.bin"

O arquivo kokoro-v1.0.onnx é um modelo pesado e não deve ser enviado ao GitHub. O arquivo voices-v1.0.bin é necessário para as vozes.

## Inicialização

Com o ambiente e os modelos instalados, execute:

    .\voice-server\start-local.ps1

O script configura o mecanismo Kokoro por padrão e inicia o servidor Flask.

Se o fonetizador informar que não encontrou o eSpeak NG, instale o binário do eSpeak NG para Windows e reinicie o servidor.

Deixe a janela do servidor aberta enquanto utiliza a aplicação.

## Vozes

A voz padrão é pf_dora, em português brasileiro.

Os identificadores dora, alex e santa também estão disponíveis para chamadas diretas ao servidor.

## Alternativa: Edge TTS

Também é possível utilizar Edge TTS. Esse mecanismo é gratuito, mas depende de conexão com a internet e envia o texto ao serviço online da Microsoft.

Para utilizá-lo, encerre o servidor e execute no PowerShell:

    $env:TTS_ENGINE = "edge"
    .\voice-server\start-local.ps1

Para voltar ao Kokoro, encerre o servidor e remova a variável:

    Remove-Item Env:TTS_ENGINE -ErrorAction SilentlyContinue
    .\voice-server\start-local.ps1

## Limitações

A síntese de voz e a geração de vídeo falante são recursos separados.
O Kokoro gera o áudio; a animação atual da boca utiliza a análise do áudio no navegador.
O recurso MuseTalk é documentado separadamente em LOCAL-VIDEO.md.


