// Uma detecção por vez; o worker é encerrado em seguida para liberar memória.
const MODEL_URL = `${import.meta.env.BASE_URL}mediapipe/face_landmarker.task`;
const TIMEOUT_MS = 30000;
let queue = Promise.resolve();
const inFlight = new Map(); // o mesmo retrato nunca é detectado duas vezes em paralelo

async function run(src) {
  const response = await fetch(MODEL_URL);
  const model = response.ok ? await response.arrayBuffer() : null;
  // O Vite devolve o index.html para arquivo ausente; o .task contém um zip ("PK").
  if (!model || !new TextDecoder().decode(model.slice(0, 8)).includes("PK")) throw new Error("Modelo facial ausente. Rode: npm run setup:face");

  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#777"; // recortes transparentes confundem o detector
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const bitmap = await createImageBitmap(canvas);

  const worker = new Worker(new URL("./faceDetector.worker.js", import.meta.url), { type: "module" });
  try {
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("A detecção demorou demais.")), TIMEOUT_MS);
      worker.onmessage = ({ data }) => { clearTimeout(timer); data.error ? reject(new Error(data.error)) : resolve(data); };
      worker.onerror = (event) => { clearTimeout(timer); reject(new Error(event.message || "Falha no detector.")); };
      worker.postMessage({ bitmap, model }, [bitmap, model]);
    });
    return { ...result, width: canvas.width, height: canvas.height };
  } finally {
    worker.terminate();
  }
}

export function detectFace(src) {
  if (inFlight.has(src)) return inFlight.get(src);
  const job = queue.then(() => run(src)).finally(() => inFlight.delete(src));
  queue = job.catch(() => {});
  inFlight.set(src, job);
  return job;
}
