import React, { useEffect, useRef } from "react";
import { getVoiceMetrics } from "@/lib/speech";
import { createFaceAnimator } from "@/lib/digitalHuman/animator";
import { createFrameGate, visualPaused } from "@/lib/digitalHuman/scheduler";

// Retrato 2.5D: a foto/ilustração é projetada numa malha densa e cada região do
// rosto é deformada por canais independentes. Espaço "p": x em [0,1], y em [0,H/W].
// A projeção em profundidade segue a mesma ideia do LiveAvatar (que continua
// sendo o fallback).
const GRID = 96;

const VERT = `
attribute vec2 aUV;
uniform float uAspect, uD, uMw, uSeam, uCenterX, uChinY, uBreath;
uniform vec2 uFit, uMouthL, uMouthR, uNose;
uniform vec4 uEye0, uEye1;     // centro.xy, meia largura, meia altura
uniform vec4 uBrowP0, uBrowP1; // ponta interna.xy, externa.xy
uniform vec4 uBrow;   // inner, outer, down, knit
uniform vec4 uLid;    // wide, squint, blink, cheek
uniform vec4 uMouthA; // smileL, smileR, frown, press
uniform vec4 uMouthB; // part, pucker, nose, blush
uniform vec4 uHead;   // yaw, pitch, roll, lean
uniform float uStretch;
varying vec2 vUV, vP0, vP;

float g(vec2 q) { return exp(-dot(q, q)); }

vec2 eyes(vec2 p0, vec4 e, vec4 brow, float side) {
  vec2 disp = vec2(0.0);
  vec2 E = e.xy;
  float eh = max(e.w, 0.04 * uD);
  float ew = 1.25 * e.z;

  // o piscar é feito por pixel no fragment shader
  disp.y -= max(uLid.x, 0.0) * (1.0 - uLid.z) * 0.85 * eh * g((p0 - (E + vec2(0.0, -1.8 * eh))) / vec2(ew, 1.3 * eh));
  disp.y -= uLid.y * 0.75 * eh * g((p0 - (E + vec2(0.0, 1.5 * eh))) / vec2(ew, 1.1 * eh));

  // sobrancelha: segue a linha detectada entre as duas pontas
  float t = clamp((p0.x - brow.z) / (brow.x - brow.z), 0.0, 1.0); // 1 = interna
  float len = max(abs(brow.x - brow.z), 0.1 * uD);
  float wb = exp(-pow((p0.y - mix(brow.w, brow.y, t)) / (0.14 * uD), 2.0))
           * exp(-pow((p0.x - 0.5 * (brow.x + brow.z)) / (0.68 * len), 4.0));
  float inner = smoothstep(0.2, 1.0, t);
  float outer = 1.0 - smoothstep(0.0, 0.8, t);
  disp.y -= (uBrow.x * inner * 0.13 + uBrow.y * (0.04 + outer * 0.08) - uBrow.z * (0.05 + inner * 0.07)) * uD * wb;
  disp.x -= side * uBrow.w * 0.055 * uD * inner * wb;
  return disp;
}

void main() {
  vec2 p0 = vec2(aUV.x, aUV.y * uAspect);
  vec2 p = p0;
  vec2 M = 0.5 * (uMouthL + uMouthR);
  float dx = p0.x - M.x;

  p += eyes(p0, uEye0, uBrowP0, -1.0) + eyes(p0, uEye1, uBrowP1, 1.0);

  // bochechas empurram a pele sob os olhos
  p.y -= uLid.w * 0.065 * uD * (g((p0 - (uEye0.xy + vec2(-0.08 * uD, 0.62 * uD))) / vec2(0.34 * uD, 0.3 * uD))
                              + g((p0 - (uEye1.xy + vec2(0.08 * uD, 0.62 * uD))) / vec2(0.34 * uD, 0.3 * uD)));
  p.y -= uMouthB.z * 0.07 * uD * g((p0 - uNose) / vec2(0.26 * uD, 0.2 * uD));

  float wL = g((p0 - uMouthL) / (0.4 * uMw));
  float wR = g((p0 - uMouthR) / (0.4 * uMw));
  p.y -= (uMouthA.x * wL + uMouthA.y * wR) * 0.2 * uMw;
  p.x += (uMouthA.y * wR - uMouthA.x * wL) * 0.11 * uMw;
  p.y += uMouthA.z * 0.17 * uMw * (wL + wR);
  p.y -= uMouthA.z * 0.07 * uMw * g((p0 - M - vec2(0.0, 0.6 * uMw)) / vec2(0.5 * uMw, 0.35 * uMw));

  p.x += (wR - wL) * uStretch * 0.14 * uMw;
  p.y += (wR + wL) * uStretch * 0.05 * uMw;

  float lips = g((p0 - M) / vec2(0.62 * uMw, 0.22 * uMw));
  p.y += (uSeam - p0.y) * uMouthA.w * 0.42 * lips;
  p.x -= dx * uMouthB.y * 0.25 * g((p0 - M) / vec2(0.7 * uMw, 0.4 * uMw));

  // queixo desce quando os lábios se separam
  float G = uMouthB.x * 0.3 * uMw;
  float jaw = exp(-pow(dx / (0.75 * uMw + 0.22 * uD), 2.0));
  float up = smoothstep(uSeam - 0.04 * uMw, uSeam + 0.04 * uMw, p0.y);
  float down = 1.0 - smoothstep(uSeam + 0.10 * uMw, uChinY + 0.35 * uD, p0.y);
  p.y += G * up * down * jaw;

  vP = p; vP0 = p0; vUV = aUV;

  // ombros respiram e quase não acompanham a cabeça
  float body = smoothstep(uChinY + 0.25 * uD, uChinY + 1.8 * uD, p0.y);
  p.y -= uBreath * 0.02 * uD * body;

  vec2 mid = 0.5 * (uEye0.xy + uEye1.xy);
  vec2 C = vec2(uCenterX, 0.5 * (mid.y + M.y)); // eixo segue a orientação da foto
  vec2 q = (p0 - C) / vec2(1.65 * uD, 2.2 * uD);
  float z = sqrt(max(0.0, 1.0 - dot(q, q))) * 0.72 * uD
          + 0.22 * uD * g((p0 - C) / vec2(0.72 * uD, 0.92 * uD))
          + 0.3 * uD * g((p0 - uNose) / vec2(0.16 * uD, 0.3 * uD));
  float cy = cos(uHead.x), sy = sin(uHead.x), cp = cos(uHead.y), sp = sin(uHead.y);
  vec3 v = vec3(p - C, z);
  v = vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);
  v = vec3(v.x, cp * v.y - sp * v.z, sp * v.y + cp * v.z);
  vec2 turned = v.xy + C;
  vec2 pivot = vec2(uCenterX, uChinY + 0.6 * uD);
  vec2 r = turned - pivot;
  float c = cos(uHead.z), s = sin(uHead.z);
  turned = pivot + vec2(c * r.x - s * r.y, s * r.x + c * r.y);
  p = mix(turned, p, body * 0.85);
  p = C + (p - C) * (1.0 + uHead.w * 0.035);

  vec2 clip = (vec2(p.x, p.y / uAspect) - 0.5) * 2.0 * uFit;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform float uAspect, uD, uMw, uSeam;
uniform vec2 uMouthL, uMouthR, uNose, uGaze;
uniform vec4 uEye0, uEye1, uIris0, uIris1; // íris: centro.xy, raio
uniform vec4 uBrow, uLid, uMouthA, uMouthB;
varying vec2 vUV, vP0, vP;

float g(vec2 q) { return exp(-dot(q, q)); }
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
// Só a íris se move, e apenas dentro da abertura do olho.
float iris(vec4 i, vec4 e) {
  float disc = 1.0 - smoothstep(0.9, 1.5, length(vP0 - i.xy) / i.z);
  float open = 1.0 - smoothstep(0.75, 1.15, length((vP0 - e.xy) / vec2(e.z, max(e.w, 0.04 * uD) * 1.15)));
  return disc * open;
}

// Pálpebra por pixel: a pele acima do olho estica até a linha da pálpebra, que
// desce em curva. Nítido mesmo com olhos pequenos na imagem.
vec3 lid(vec2 uv, vec4 e, inout float line) {
  float x = (uv.x - e.x) / (e.z * 1.18);
  if (abs(x) >= 1.0) return vec3(uv, 0.0);
  float closed = clamp(uLid.z + max(-uLid.x, 0.0) * 0.45, 0.0, 1.0);
  if (closed < 0.01) return vec3(uv, 0.0);
  float arc = sqrt(1.0 - x * x);
  float h = max(e.w, 0.03 * uD);
  float top = e.y - 1.15 * h * arc;
  float bottom = e.y + 1.05 * h * arc;
  float edge = mix(top, bottom, closed);
  float from = top - 2.4 * h;
  float y = uv.y * uAspect;
  if (y <= from || y >= edge) return vec3(uv, 0.0);
  float src = from + (y - from) * (top - from) / (edge - from);
  line = max(line, (1.0 - smoothstep(0.0, 0.3 * h, edge - y)) * smoothstep(0.35, 0.9, closed) * arc);
  return vec3(uv.x, src / uAspect, 1.0);
}

void main() {
  vec2 shift = uGaze * vec2(0.3 * uEye0.z, 0.4 * uEye0.w) * max(iris(uIris0, uEye0), iris(uIris1, uEye1));
  float lash = 0.0;
  vec3 l0 = lid(vUV, uEye0, lash);
  vec3 l1 = lid(vUV, uEye1, lash);
  vec2 at = l0.z > 0.5 ? l0.xy : (l1.z > 0.5 ? l1.xy : vUV - vec2(shift.x, shift.y / uAspect));
  vec4 tex = texture2D(uTex, at);
  vec3 rgb = tex.rgb * (1.0 - 0.45 * lash);
  float a = tex.a;

  if (uMouthB.w > 0.01) {
    vec2 bl = vec2(0.27, 0.15) * uD;
    float b = g((vP0 - (uEye0.xy + vec2(0.0, 0.64 * uD))) / bl) + g((vP0 - (uEye1.xy + vec2(0.0, 0.64 * uD))) / bl);
    rgb = mix(rgb, vec3(0.9, 0.3, 0.38) * a, clamp(b * uMouthB.w * 0.3, 0.0, 0.4));
  }

  // sulcos sutis: é o que separa uma expressão de uma imagem esticada
  vec2 M = 0.5 * (uMouthL + uMouthR);
  float thin = 0.028 * uD;
  float fold = g(vec2(seg(vP0, uNose + vec2(-0.25 * uD, 0.02 * uD), uMouthL + vec2(-0.13 * uMw, -0.04 * uMw)) / thin, 0.0))
             + g(vec2(seg(vP0, uNose + vec2(0.25 * uD, 0.02 * uD), uMouthR + vec2(0.13 * uMw, -0.04 * uMw)) / thin, 0.0));
  float shade = fold * (uLid.w * 0.55 + (uMouthA.x + uMouthA.y) * 0.2 + uMouthB.z * 0.4) * 0.11;
  vec2 mid = 0.5 * (uEye0.xy + uEye1.xy);
  float by = mid.y - 0.34 * uD;
  float knit = g(vec2(seg(vP0, vec2(mid.x - 0.06 * uD, by - 0.07 * uD), vec2(mid.x - 0.045 * uD, by + 0.07 * uD)) / (0.6 * thin), 0.0))
             + g(vec2(seg(vP0, vec2(mid.x + 0.06 * uD, by - 0.07 * uD), vec2(mid.x + 0.045 * uD, by + 0.07 * uD)) / (0.6 * thin), 0.0));
  shade += knit * uBrow.w * 0.12;
  float lines = g(vec2((vP0.y - (by - 0.27 * uD)) / (0.6 * thin), 0.0)) + g(vec2((vP0.y - (by - 0.4 * uD)) / (0.6 * thin), 0.0));
  shade += lines * g(vec2((vP0.x - mid.x) / (0.42 * uD), 0.0)) * max(0.0, uBrow.x + uBrow.y) * 0.035;
  rgb *= 1.0 - clamp(shade, 0.0, 0.2);

  float G = uMouthB.x * 0.3 * uMw;
  float ax = 0.42 * uMw * (1.0 - 0.3 * uMouthB.y);
  vec2 d = vP - vec2(M.x, uSeam + 0.5 * G);
  float q = pow(d.x / ax, 2.0);
  if (q < 1.0 && G > 0.04 * uMw) {
    float edge = abs(d.y) - 0.5 * G * sqrt(1.0 - q);
    float mask = (1.0 - smoothstep(-0.02 * uMw, 0.02 * uMw, edge)) * smoothstep(0.04 * uMw, 0.1 * uMw, G);
    float teeth = 1.0 - smoothstep(-0.3 * G, -0.05 * G, d.y);
    vec3 inside = mix(vec3(0.14, 0.035, 0.045), vec3(0.72, 0.66, 0.62), teeth * 0.6 * (1.0 - q));
    rgb = mix(rgb, inside * a, mask);
  }
  gl_FragColor = vec4(rgb, a);
}
`;

const UNIFORMS = ["uAspect", "uFit", "uEye0", "uEye1", "uIris0", "uIris1", "uBrowP0", "uBrowP1", "uMouthL", "uMouthR", "uSeam",
  "uNose", "uCenterX", "uChinY", "uD", "uMw", "uStretch", "uBreath", "uBrow", "uLid", "uMouthA", "uMouthB", "uHead", "uGaze", "uTex"];

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Link: ${gl.getProgramInfoLog(program)}`);
  return program;
}

function createMesh() {
  const vertices = new Float32Array((GRID + 1) ** 2 * 2);
  const indices = new Uint16Array(GRID * GRID * 6);
  let k = 0;
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) { vertices[k++] = i / GRID; vertices[k++] = j / GRID; }
  k = 0;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1;
      indices.set([a, b, c, b, d, c], k);
      k += 6;
    }
  }
  return { vertices, indices };
}

export default function DigitalHumanAvatar({ src, rig, director, talkMode = "off", label = "", onUnsupported }) {
  const canvasRef = useRef(null);
  const live = useRef({});
  live.current = { rig, director, talkMode, onUnsupported };

  useEffect(() => {
    const canvas = canvasRef.current;
    let disposed = false;
    let raf = 0;
    const fail = (error) => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      if (error) console.warn("DigitalHumanAvatar:", error);
      live.current.onUnsupported?.();
    };
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: "low-power" });
    if (!gl) { fail(new Error("WebGL indisponível")); return undefined; }
    const onLost = (event) => { event.preventDefault(); fail(new Error("Contexto WebGL perdido")); };
    canvas.addEventListener("webglcontextlost", onLost);

    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onerror = () => fail(new Error("Falha ao carregar o retrato"));
    image.onload = () => { if (!disposed) { try { start(); } catch (error) { fail(error); } } };
    image.src = src;

    function start() {
      const aspect = image.naturalHeight / image.naturalWidth;
      const program = createProgram(gl);
      gl.useProgram(program);
      const loc = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
      const mesh = createMesh();
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      const attribute = gl.getAttribLocation(program, "aUV");
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);

      let source = image;
      const max = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      const size = Math.max(image.naturalWidth, image.naturalHeight);
      if (size > max) {
        source = document.createElement("canvas");
        source.width = Math.round(image.naturalWidth * max / size);
        source.height = Math.round(image.naturalHeight * max / size);
        source.getContext("2d").drawImage(image, 0, 0, source.width, source.height);
      }
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? .25 : 1;
      const animator = createFaceAnimator({ calm });
      const gate = createFrameGate();
      const paused = visualPaused();
      let previous = 0;
      let lastFrame = null;

      const frame = (now) => {
        if (disposed) return;
        try {
          raf = requestAnimationFrame(frame);
          if (now - previous < gate.interval(lastFrame)) return;
          previous = now;
          const current = live.current;
          const face = current.rig;
          const f = animator.update(current.director, now, current.talkMode === "audio" ? getVoiceMetrics().level : 0);
          lastFrame = f;
          if (canvas.dataset.state !== f.state) canvas.dataset.state = f.state;
          if (canvas.dataset.expression !== f.expression) canvas.dataset.expression = f.expression;
          const c = f.channels;
          const point = (q) => [q.x, q.y * aspect];
          const eye = (e) => [e.x, e.y * aspect, e.hw, e.hh * aspect];
          const [e0, e1] = face.eyes;
          const mL = point(face.mouth.left), mR = point(face.mouth.right);
          const d = Math.max(.03, Math.hypot(e1.x - e0.x, (e1.y - e0.y) * aspect));
          const mw = Math.max(.02, Math.hypot(mR[0] - mL[0], mR[1] - mL[1]));
          const k = face.intensity / .8;
          const hm = face.headMotion;
          const smile = 1 - Math.min(.6, face.rest.smile); // foto já sorrindo: soma menos
          const jaw = 1 - Math.min(.8, face.rest.jaw * 2);

          const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
          const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
          if (width < 2 || height < 2) return;
          if (!gate.shouldDraw(f, now, `${width}x${height}`)) return;
          if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
          gl.viewport(0, 0, width, height);
          const imageRatio = 1 / aspect, canvasRatio = width / height;
          const fit = imageRatio > canvasRatio ? [1, canvasRatio / imageRatio] : [imageRatio / canvasRatio, 1];

          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniform1f(loc.uAspect, aspect);
          gl.uniform2f(loc.uFit, fit[0] * .95, fit[1] * .95);
          gl.uniform4fv(loc.uEye0, eye(e0));
          gl.uniform4fv(loc.uEye1, eye(e1));
          gl.uniform4f(loc.uIris0, e0.irisX, e0.irisY * aspect, e0.irisR, 0);
          gl.uniform4f(loc.uIris1, e1.irisX, e1.irisY * aspect, e1.irisR, 0);
          [loc.uBrowP0, loc.uBrowP1].forEach((uniform, i) => {
            const { inner, outer } = face.brows[i];
            gl.uniform4f(uniform, inner.x, inner.y * aspect, outer.x, outer.y * aspect);
          });
          gl.uniform2fv(loc.uMouthL, mL);
          gl.uniform2fv(loc.uMouthR, mR);
          gl.uniform1f(loc.uSeam, face.mouth.seam * aspect);
          gl.uniform2fv(loc.uNose, point(face.nose));
          gl.uniform1f(loc.uCenterX, ((e0.x + e1.x) / 2 + face.nose.x) / 2);
          gl.uniform1f(loc.uChinY, face.chin.y * aspect);
          gl.uniform1f(loc.uD, d);
          gl.uniform1f(loc.uMw, mw);
          gl.uniform1f(loc.uStretch, c.stretch * k);
          gl.uniform1f(loc.uBreath, f.breath);
          gl.uniform4f(loc.uBrow, c.browInner * k * 1.35, c.browOuter * k * 1.35, c.browDown * k * 1.5, c.browKnit * k * 1.35);
          gl.uniform4f(loc.uLid, c.lidWide * k, c.squint * k, f.blink, c.cheek * k);
          gl.uniform4f(loc.uMouthA, c.smileL * k * smile, c.smileR * k * smile, c.frown * k * 1.3, c.lipPress * k);
          gl.uniform4f(loc.uMouthB, Math.min(1, c.lipsPart * k * jaw), c.pucker * k, c.noseWrinkle * k, c.blush * k);
          gl.uniform4f(loc.uHead, f.head.yaw * hm, f.head.pitch * hm, f.head.roll * hm, f.head.lean * hm);
          gl.uniform2f(loc.uGaze, c.gazeX, c.gazeY);
          gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
          if (paused) cancelAnimationFrame(raf);
        } catch (error) {
          fail(error);
        }
      };
      raf = requestAnimationFrame(frame);
    }

    // O contexto não é descartado manualmente: o StrictMode remonta o efeito no
    // mesmo canvas e precisa dele válido.
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [src]);

  return <canvas key={src} ref={canvasRef} role="img" aria-label={label} data-testid="digital-human" className="block h-full w-full" />;
}
