# Visual Novel AI — versão local (sem Base44)

Esta é a mesma aplicação (criador de personagens + chat estilo visual novel),
mas sem nenhuma dependência do Base44:

| Antes (Base44)              | Agora (local)                                   |
|------------------------------|--------------------------------------------------|
| Auth (login/registro)        | Removido — o app abre direto                     |
| `base44.entities.*` (dados)  | `localStorage` do navegador                      |
| `InvokeLLM` (chat)           | **Ollama** rodando na sua máquina                 |
| `GenerateSpeech` (voz)       | **edge-tts** via servidor local (`voice-server/`) |
| `GenerateImage` (avatar/cena)| Upload manual de imagem + presets de cenário     |
| `UploadFile`                 | Conversão pra base64, guardado no `localStorage` |

Tudo funciona 100% offline depois de instalado, sem chave de API, sem custo,
sem limite de uso.

## 1. Instalar o Ollama (motor do chat)

Baixe em **https://ollama.com** e instale (Windows/Mac/Linux). Depois de
instalado, ele já fica rodando em segundo plano em `http://localhost:11434`.

Baixe um modelo (a primeira vez demora, baixa alguns GB):

```bash
ollama pull llama3.1
```

Se seu computador for mais fraco, use um modelo menor, ex:

```bash
ollama pull llama3.2:3b
```

(e ajuste `VITE_OLLAMA_MODEL` no `.env.local` para `llama3.2:3b`)

### Se aparecer erro de CORS no console do navegador

O Ollama por padrão só aceita pedidos de algumas origens. Se o chat der erro
de rede, rode o Ollama com:

```bash
# Linux/Mac
OLLAMA_ORIGINS=* ollama serve

# Windows (PowerShell)
$env:OLLAMA_ORIGINS="*"; ollama serve
```

## 2. Subir o servidor de voz (edge-tts)

Precisa de Python 3.9+. Em outro terminal:

```bash
cd voice-server
pip install -r requirements.txt
python server.py
```

Ele sobe em `http://localhost:5055` (mude com a variável `VOICE_PORT`).
Sem ele o chat funciona, mas as respostas não são faladas.
Para ver outras vozes em português: `edge-tts --list-voices` e edite
`VOICE_MAP` em `voice-server/server.py`.

## 3. Instalar e rodar o app

```bash
npm install
npm run dev
```

Abra o endereço que o Vite mostrar (normalmente `http://localhost:5173`).

## 4. Usar

1. Clique em **"Novo personagem"**.
2. Preencha nome e personalidade, envie uma foto (opcional), escolha uma
   voz e um cenário.
3. Salve — você entra direto na cena e pode conversar.
4. O personagem responde via Ollama e fala em voz alta (se "Falar as
   respostas em voz alta" estiver ligado).

## Avatar animado

No editor, depois de enviar a imagem, arraste os **4 pontos** (centro de cada
olho e cada canto da boca). A pré-visualização ao lado deixa testar as
emoções e a fala antes de salvar.

- **Boca**: abre conforme o volume da voz (sincronia em tempo real).
- **Olhos/sobrancelhas**: piscam sozinhos e mudam com a emoção.
- **Emoção**: o modelo começa cada resposta com uma tag (`[feliz]`,
  `[triste]`, `[bravo]`, `[surpreso]`, `[envergonhado]`, `[neutro]`), que é
  escondida do texto e move o rosto. Se o modelo esquecer a tag, o app
  tenta adivinhar pelo texto.
- Sem voz ligada, a boca mexe enquanto o texto chega.
- Personagens antigos (sem os pontos) continuam com o balanço simples até
  você calibrar o rosto no editor.

É um fantoche 2D (a imagem é deformada), não vídeo gerado por IA. Funciona
melhor com imagem de frente e boca fechada; o fundo da imagem se mexe junto,
então PNG com fundo transparente fica bem melhor.

## Limitações da versão local (comparado ao original)

- **Voz depende do servidor local e de internet**: o edge-tts usa o
  serviço de voz do Edge (não oficial), então precisa estar online.
- **Sem geração de imagem por IA**: você precisa enviar uma foto/arte já
  pronta, ou usar um dos cenários pré-definidos.
- **Dados ficam só no seu navegador**: limpar o cache/localStorage apaga os
  personagens e o histórico de conversas. Não sincroniza entre dispositivos.
- **Qualidade do chat depende do modelo e do seu hardware**: modelos
  menores (3B) respondem rápido mas são menos coerentes; modelos maiores
  (8B+) são melhores mas mais lentos sem GPU.

## Trocar de modelo de IA depois

Edite (ou crie) `.env.local` na raiz do projeto:

```
VITE_OLLAMA_MODEL=mistral
```

e reinicie `npm run dev`.
