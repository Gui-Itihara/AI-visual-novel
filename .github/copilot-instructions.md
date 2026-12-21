# Instrucoes para agentes

## Visao geral

- Este repositorio contem uma visual novel local baseada em React 18, Vite 6 e JavaScript.
- A aplicacao principal fica em `vn-app-local/`.
- O frontend e uma SPA em React; `vn-app-local/src/` usa o alias `@` para `src/`.
- Dados de personagens e conversas ficam no navegador, em `localStorage`, pelo adaptador em `vn-app-local/src/lib/localdb.js`.
- Integracoes locais opcionais sao Ollama, Flask/TTS e MuseTalk.
- Prefira manter estes recursos privados e locais: personagens criados pelo usuario, modelos grandes, videos-base, arquivos VRM/GLB e arquivos `.env.local`.

## Estrutura

- `src/App.jsx`: rotas React Router.
- `src/pages/`: telas principais e prototipos experimentais.
- `src/components/vn/`: componentes especificos da visual novel e dos avatares.
- `src/components/ui/`: componentes visuais reutilizaveis.
- `src/lib/`: integracoes e utilitarios; APIs locais, armazenamento, voz, emocao, visemes e modelos 3D.
- `src/data/`: dados estaticos do catalogo modular.
- `public/`: recursos publicos e avatares, acessados por caminhos `/...`.
- `voice-server/server.py`: servidor Flask de voz, recorte de fundo e MuseTalk.
- `voice-server/LOCAL-TTS.md` e `LOCAL-VIDEO.md`: instalacao das integracoes de voz e video.
- `tools/avatar/` e `docs/`: pesquisa, prototipos e auditorias de avatar; nao trate como codigo de producao sem pedir.

## Comandos

Execute comandos npm a partir de `vn-app-local/`:

- Instalar/atualizar dependencias: `npm install`
- Desenvolvimento: `npm run dev`
- Validacao de producao: `npm run build`

O servidor Flask usa Python 3.10 quando documentado:

- Ambiente local: `py -3.10 -m venv voice-server/.venv`
- Servidor de voz/TTS: `.\voice-server\start-local.ps1`
- Instalar dependencias Python: `voice-server\.venv\Scripts\python.exe -m pip install -r voice-server/requirements.txt`
- Dependencias opcionais: `voice-server\.venv\Scripts\python.exe -m pip install -r voice-server/requirements-local.txt`
- Remover fundo: instalar `voice-server/requirements-bg.txt`

Nao tente iniciar Ollama, MuseTalk ou download de modelos pesados sem necessidade. Use a documentacao local antes de alterar essas integracoes.

## Convencoes de implementacao

- Preserve JavaScript com modulos ES e JSX; use caminhos com alias `@/` para imports internos.
- Reutilize `Character` e `Message` de `src/lib/localdb.js` em vez de acessar `localStorage` diretamente nas paginas.
- Preserve o contrato legado do adaptador local: metodos `list`, `get`, `create`, `update`, `delete` e `filter`.
- Mantenha o fluxo de resposta Ollama em streaming e trate falhas com mensagens compreensiveis em portugues.
- Ao persistir novos campos de personagem ou mensagem, atualize o uso em `Editor.jsx`, `Novel.jsx` e o adaptador em `localdb.js`, conforme o fluxo exigir.
- Mantenha compatibilidade com navegadores sem GPU ou Web Audio; recursos 3D, falantes e recorte de fundo devem continuar opcionais.
- Use lazy loading e Suspense para paginas/componentes 3D pesados, seguindo `src/App.jsx`.
- Evite enviar texto, imagens ou audio para APIs externas sem uma configuracao explicitamente opt-in.
- Use `VITE_OLLAMA_URL`, `VITE_OLLAMA_MODEL` e `VITE_VOICE_URL` para configurar endpoints; nunca coloque credenciais nesses arquivos.
- Preserve a resposta em portugues das funcionalidades principais e a terminologia existente da interface.

## APIs locais e dados

- Ollama usa `http://localhost:11434/api/generate` por padrao; a URL e o modelo podem ser sobrescritos por `.env.local`.
- O servidor de voz usa `http://localhost:5055` por padrao.
- Preserve os endpoints `/speak`, `/speak-sync`, `/voices`, `/remove-bg` e `/talking-video` a menos que uma mudanca coordenada atualize o cliente.
- Respeite os limites ja aplicados no servidor, como texto limitado a 2000 caracteres.
- O TTS Kokoro gera WAV localmente. Edge TTS e uma alternativa online; nao confunda os dois mecanismos.
- MuseTalk e experimental, pesado e separado do TTS; exige configuracao externa e nao deve ser executado por padrao.
- Nao versione pesos, caches, ambientes Python, builds gerados ou dados privados do navegador.

## Avatar e visual 3D

- A interface 2D usa `avatar_face` para pontos calibrados, emocao e sincronizacao da boca.
- Personagens sem calibracao devem continuar no modo antigo de animacao.
- Preserve fallbacks para quando um avatar VRM falhar ou nao existir.
- Ao alterar avatares, visemes ou movimentos, considere `AnimatedCharacter.jsx`, `FaceCalibrator.jsx`, `FaceMesh3D.jsx`, `VrmAvatar.jsx` e os utilitarios em `src/lib/`.
- Mudancas em `src/lib/avatar*`, `faceRig.js`, `emotion.js` e `visemes.js` exigem validacao visual, quando possivel.

## Alteracoes e verificacao

- Faca mudancas cirurgicas e mantenha arquitetura e nomes ja usados no codigo.
- Atualize a documentacao diretamente relacionada, especialmente README ou guias em `voice-server/` quando comandos, portas ou requisitos mudarem.
- Depois de editar o frontend ou o servidor, execute a menor validacao relevante.
- Para mudancas no frontend, execute `npm run build` em `vn-app-local/`.
- Para mudancas no Flask, valide sintaxe com `py -m py_compile voice-server/server.py` ou use o ambiente correto do projeto.
- O projeto nao possui uma suite automatizada configurada no `package.json`; nao invente um script de teste.
- Use testes ou verificacoes manuais especificas da funcionalidade: rotas, armazenamento local, streaming, voz, recorte e fallback 3D.
- Antes de concluir, revise o diff e confirme que modelos, `.env.local`, `node_modules`, `dist`, arquivos `.venv` e dados locais nao foram adicionados.
