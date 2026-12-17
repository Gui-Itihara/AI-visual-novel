# AI Visual Novel — versão local

Aplicação de visual novel com criação de personagens, chat com modelos locais, síntese de voz e avatares animados.

Esta versão funciona sem Base44. O frontend utiliza React e Vite, o chat pode utilizar Ollama e a síntese de voz utiliza Kokoro por padrão.

## Funcionalidades

- Criação e edição de personagens.
- Conversas com personalidade configurável.
- Integração com modelos locais pelo Ollama.
- Síntese de voz local com Kokoro.
- Edge TTS como alternativa online.
- Animação facial sincronizada com a fala.
- Recurso experimental de vídeo falante com MuseTalk.
- Armazenamento local de personagens e conversas no navegador.

## Tecnologias

- React e Vite.
- Ollama para geração de respostas.
- Flask para o servidor local de voz.
- Kokoro ONNX para síntese de voz.
- MuseTalk para geração experimental de vídeo falante.
- Three.js para recursos de visualização 3D.

## Requisitos

- Node.js e npm.
- Python 3.10 para o servidor de voz.
- Ollama para utilizar o chat local.
- Windows é o ambiente documentado para os scripts de inicialização.

## 1. Configurar o chat

Instale o Ollama: https://ollama.com

Baixe um modelo. Por exemplo:

```powershell
ollama pull llama3.1
```

Para computadores com menos recursos, pode-se utilizar um modelo menor:

```powershell
ollama pull llama3.2:3b
```

O endereço padrão do Ollama é `http://localhost:11434`.

Se houver erro de CORS no navegador, configure as origens permitidas antes de iniciar o Ollama:

```powershell
$env:OLLAMA_ORIGINS="*"; ollama serve
```

## 2. Configurar o servidor de voz

O servidor Flask fica em `voice-server/` e utiliza Kokoro como mecanismo padrão.

Abra um terminal na pasta `vn-app-local` e crie o ambiente Python:

```powershell
py -3.10 -m venv voice-server/.venv
voice-server\.venv\Scripts\python.exe -m pip install --upgrade pip
voice-server\.venv\Scripts\python.exe -m pip install -r voice-server/requirements.txt
voice-server\.venv\Scripts\python.exe -m pip install -r voice-server/requirements-local.txt
```

Baixe os modelos e configure a inicialização seguindo as instruções de [LOCAL-TTS.md](voice-server/LOCAL-TTS.md).

Depois, inicie o servidor:

```powershell
.\voice-server\start-local.ps1
```

O servidor utiliza normalmente `http://localhost:5055`.

Kokoro realiza a síntese localmente depois que os modelos são instalados. Edge TTS é uma alternativa que depende de internet e envia o texto ao serviço online da Microsoft.

## 3. Vídeo falante com MuseTalk

O projeto possui uma integração experimental com MuseTalk para gerar vídeos com sincronização labial a partir do áudio e de vídeos de origem.

Esse recurso exige uma instalação separada do MuseTalk, seus modelos e o FFmpeg. O processamento é pesado e uma GPU é recomendada. Em CPU, pode ser extremamente lento.

Consulte [LOCAL-VIDEO.md](voice-server/LOCAL-VIDEO.md) para instalação e configuração.

Os vídeos de origem e os modelos pesados devem permanecer localmente, fora do repositório.

## 4. Executar o frontend

Em outro terminal, também na pasta `vn-app-local`:

```powershell
npm install
npm run dev
```

O Vite normalmente disponibiliza a aplicação em `http://localhost:5173`.

As configurações do frontend podem ser definidas em `.env.local`. Consulte `.env.local.example` para conhecer as variáveis disponíveis.

## 5. Utilização

1. Abra a aplicação no navegador.
2. Crie um personagem.
3. Configure nome, personalidade, imagem, voz e demais opções disponíveis.
4. Salve o personagem e inicie uma conversa.
5. O chat utiliza o modelo configurado no Ollama.
6. Quando habilitada, a síntese de voz utiliza o servidor local.

## Avatares e animação

O projeto possui animação facial 2D com movimentação da boca, expressões, piscadas e movimentos de cabeça.

- Com voz ativada, a boca acompanha a fala.
- Sem voz ativada, a boca também pode se movimentar enquanto o texto da resposta chega.
- Personagens antigos, que ainda não possuem pontos faciais calibrados, continuam utilizando o balanço simples até que o rosto seja calibrado no editor.

### Limitações da animação 2D

O avatar é um fantoche 2D: a imagem original é deformada para simular movimentos. Isso não é geração de vídeo por IA.

O giro da cabeça utiliza paralaxe e funciona melhor em ângulos pequenos, aproximadamente 15–18 graus. As orelhas e o contorno do cabelo não acompanham perfeitamente o movimento.

A animação funciona melhor com imagens de rosto de frente e boca fechada. Como o fundo pode se movimentar junto com a imagem, recomenda-se utilizar a opção "Remover fundo" ou enviar um PNG com transparência.

### Visualização 3D experimental

Existe uma página experimental de visualização 3D disponível pela rota `/test-3d`. Ela utiliza Three.js e serve para testar a reconstrução visual do rosto. Não representa necessariamente a experiência final da aplicação.

## Armazenamento e privacidade

Os personagens e históricos são armazenados localmente no navegador, utilizando `localStorage`. Esses dados não são sincronizados automaticamente entre dispositivos.

Kokoro e Ollama podem processar conteúdo localmente. Edge TTS utiliza um serviço online. O uso do MuseTalk também é local quando configurado conforme a documentação.

## Limitações

- O chat depende da disponibilidade e do desempenho do modelo configurado no Ollama.
- A qualidade e a velocidade da geração dependem do hardware.
- Os modelos de voz e vídeo precisam ser baixados separadamente.
- A geração de vídeo com MuseTalk é experimental e exige bastante processamento.
- A aplicação não possui sincronização automática dos dados entre dispositivos.
- A geração de imagens por IA não está incluída no fluxo local documentado.

## Estrutura principal

```text
vn-app-local/
├── src/                 # Frontend React
├── public/              # Recursos públicos
├── voice-server/        # Servidor Flask, Kokoro e integração MuseTalk
│   ├── models/          # Modelos locais de voz
│   ├── LOCAL-TTS.md     # Configuração do Kokoro
│   └── LOCAL-VIDEO.md   # Configuração do MuseTalk
└── local-models/
    └── MuseTalk/        # Código e modelos locais do MuseTalk
```

## Documentação adicional

- [Síntese de voz local — Kokoro](voice-server/LOCAL-TTS.md)
- [Vídeo falante — MuseTalk](voice-server/LOCAL-VIDEO.md)
