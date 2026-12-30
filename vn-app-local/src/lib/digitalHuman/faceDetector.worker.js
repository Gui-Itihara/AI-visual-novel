// Detecção de uma única imagem, fora da thread da interface. CPU de propósito:
// não disputa a GPU integrada com o desenho do personagem.
import { FaceLandmarker } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";

self.onmessage = async ({ data: { bitmap, model } }) => {
  let landmarker;
  try {
    landmarker = await FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate: "CPU" },
      runningMode: "IMAGE", numFaces: 1, outputFaceBlendshapes: true,
    });
    const result = landmarker.detect(bitmap);
    self.postMessage({
      landmarks: result.faceLandmarks?.[0]?.map(({ x, y }) => ({ x, y })) || null,
      blendshapes: Object.fromEntries((result.faceBlendshapes?.[0]?.categories || []).map((c) => [c.categoryName, c.score])),
    });
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  } finally {
    landmarker?.close();
    bitmap.close();
  }
};
