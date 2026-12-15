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

**Opcional — botão "Remover fundo"** (recorta a pessoa da imagem). Instale no
mesmo ambiente do servidor e reinicie-o:

```bash
pip install -r requirements-bg.txt
```

Na primeira vez o modelo (~180 MB) é baixado automaticamente. Depois leva
poucos segundos por imagem, só na CPU. Para trocar o modelo, defina
`BG_MODEL` (ex.: `u2net_human_seg` é mais rápido, `isnet-anime` é melhor
para desenhos).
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

- **Remover fundo**: botão ao lado de "Enviar imagem". Dá para desfazer
  ("Restaurar original") enquanto o editor estiver aberto. As marcações do
  rosto continuam valendo depois do recorte.
- **Tamanho dos olhos**: foto ≈ 1. Para desenho com olhos grandes, aumente.
- **Intensidade das expressões**: se o rosto deformar demais, diminua.
- **Boca**: cada som tem a sua forma (a abre, i/e espalham, o/u arredondam,
  m/b/p fecham os lábios). O servidor de voz manda o tempo de cada palavra e o
  app converte o texto em formas da boca, sincronizadas com o áudio. Com um
  `server.py` antigo (sem `/speak-sync`) cai para seguir só volume e timbre.
- **Cabeça**: gira e inclina em pseudo-3D (paralaxe), olha de lado de vez em
  quando, desvia o rosto quando envergonhada. O controle "Movimento da
  cabeça" ajusta (ou zera) isso, e "Testar giro" mostra o limite.
- **Olhos/sobrancelhas**: piscam sozinhos e mudam com a emoção.
- **Emoção**: o modelo começa cada resposta com uma tag (`[feliz]`,
  `[triste]`, `[bravo]`, `[surpreso]`, `[envergonhado]`, `[neutro]`), que é
  escondida do texto e move o rosto. Se o modelo esquecer a tag, o app
  tenta adivinhar pelo texto.
- Sem voz ligada, a boca mexe enquanto o texto chega.
- Personagens antigos (sem os pontos) continuam com o balanço simples até
  você calibrar o rosto no editor.

É um fantoche 2D (a imagem é deformada), não vídeo gerado por IA. O giro da
cabeça é só paralaxe: vai bem até uns 15–18°, e as orelhas e o contorno do
cabelo não acompanham. Funciona
melhor com imagem de frente e boca fechada; o fundo da imagem se mexe junto,
então use "Remover fundo" (ou um PNG transparente).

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
