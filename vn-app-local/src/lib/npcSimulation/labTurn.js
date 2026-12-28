// Controle das gerações do laboratório: toda espera tem fim.
export function withDeadline(task, { controller = new AbortController(), idleMs = 0, totalMs = 0 } = {}) {
  let idle, total, onAbort;
  const touch = () => { clearTimeout(idle); if (idleMs) idle = setTimeout(() => controller.abort("timeout"), idleMs); };
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(Object.assign(new Error("geração interrompida"), { reason: controller.signal.reason }));
    controller.signal.addEventListener("abort", onAbort);
  });
  if (totalMs) total = setTimeout(() => controller.abort("timeout"), totalMs);
  touch();
  return Promise.race([aborted, Promise.resolve().then(() => task(controller.signal, touch))])
    .finally(() => { clearTimeout(idle); clearTimeout(total); controller.signal.removeEventListener("abort", onAbort); });
}

// Análise em segundo plano: aplica os efeitos do turno exatamente uma vez.
// flush() aplica só as regras locais e libera o modelo para a próxima fala.
export function backgroundAnalysis(task, apply, totalMs = 60000) {
  const controller = new AbortController();
  let done = false;
  const finish = (result) => {
    if (done) return;
    done = true;
    try { apply(result); } catch (error) { console.warn("Falha ao aplicar efeitos da conversa", error); }
  };
  const settled = withDeadline(task, { controller, totalMs }).then(finish, () => finish(null));
  return { settled, flush() { finish(null); controller.abort("superseded"); } };
}
