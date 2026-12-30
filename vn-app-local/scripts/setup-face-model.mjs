// Baixa o modelo oficial do Face Landmarker (~3,6 MB, Apache 2.0) uma única vez.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const URL_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const SHA256 = "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff";
const target = new URL("../public/mediapipe/face_landmarker.task", import.meta.url);
const hash = (data) => createHash("sha256").update(data).digest("hex");

const current = await readFile(target).catch(() => null);
if (current && hash(current) === SHA256) {
  console.log("Modelo facial já instalado.");
} else {
  const response = await fetch(URL_MODEL);
  if (!response.ok) throw new Error(`Download falhou: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== SHA256) throw new Error(`Arquivo inesperado (sha256 ${hash(data)}). Nada foi gravado.`);
  await mkdir(new URL("./", target), { recursive: true });
  await writeFile(target, data);
  console.log("Modelo facial instalado em public/mediapipe/.");
}
