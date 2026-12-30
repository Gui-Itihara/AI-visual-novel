// Substitui base44.integrations.Core.InvokeLLM chamando um servidor Ollama
// rodando na sua máquina (https://ollama.com). Sem chave de API, sem custo,
// sem limite de uso — o único custo é o hardware local processando.
//
// Pré-requisitos:
//   1. Instalar o Ollama (ollama.com) e deixá-lo rodando (ele já sobe um
//      servidor em http://localhost:11434 automaticamente).
//   2. Baixar um modelo, ex:  ollama pull llama3.1
//   3. Se dercorrer erro de CORS no console do navegador, rode o Ollama com
//      variável de ambiente OLLAMA_ORIGINS=* (veja o README).
//
// Pode trocar o modelo/URL via .env.local (VITE_OLLAMA_URL, VITE_OLLAMA_MODEL).

const OLLAMA_URL = import.meta.env.VITE_OLLAMA_URL || "http://localhost:11434";
const OLLAMA_MODEL = import.meta.env.VITE_OLLAMA_MODEL || "llama3.2:3b";

// Mantém o modelo carregado na memória por mais tempo entre mensagens
// (o padrão do Ollama é 5 minutos) — evita o delay de recarregar o modelo
// a cada nova pergunta numa conversa.
const KEEP_ALIVE = "30m";

/**
 * Chama o Ollama em modo streaming: vai entregando pedaços do texto
 * conforme o modelo gera, em vez de esperar a resposta inteira pronta.
 * @param {string} prompt
 * @param {(chunkText: string, fullTextSoFar: string) => void} onChunk
 * @returns {Promise<string>} texto completo, já sem espaços nas pontas
 */
export async function invokeLLMStream(prompt, onChunk, { signal, options } = {}) {
  let res;
  try {
    res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        options,
        model: OLLAMA_MODEL,
        prompt,
        stream: true,
        keep_alive: KEEP_ALIVE,
      }),
    });
  } catch (err) {
    throw new Error(
      `Não consegui falar com o Ollama em ${OLLAMA_URL}. Ele está rodando? (${err.message})`
    );
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(`Ollama respondeu ${res.status}: ${text || "erro desconhecido"}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    // A última linha pode estar incompleta — guarda pra próxima leitura.
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue; // linha corrompida/parcial, ignora
      }
      if (obj.error) throw new Error(obj.error);
      if (obj.done && obj.eval_duration) {
        // Para comparar desempenho: aparece no console do navegador (F12).
        const s = (ns) => ((ns || 0) / 1e9).toFixed(1);
        console.info(`[ollama] total ${s(obj.total_duration)}s · prompt ${s(obj.prompt_eval_duration)}s · ${(obj.eval_count / (obj.eval_duration / 1e9)).toFixed(1)} tokens/s`);
      }
      if (obj.response) {
        full += obj.response;
        onChunk?.(obj.response, full);
      }
    }
  }

  return full.trim();
}

/** Sem prompt, o Ollama só carrega o modelo na memória. */
export function warmUpModel() {
  fetch(`${OLLAMA_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: OLLAMA_MODEL, keep_alive: KEEP_ALIVE }),
  }).catch(() => {}); // o erro de verdade aparece ao enviar a mensagem
}

/** Versão sem streaming (espera a resposta inteira antes de retornar). */
export async function invokeLLM(prompt, settings) {
  return invokeLLMStream(prompt, undefined, settings);
}
