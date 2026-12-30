import React, { useEffect, useRef } from "react";
import { EMOTION_PRESETS, normalizeFace } from "@/lib/faceRig";
import { getVoiceMetrics } from "@/lib/speech";
import { buildVisemeTimeline, estimateWords, sampleVisemes } from "@/lib/visemes";
import { createBlinker, createGaze } from "@/lib/avatarMotion";

const DEMO_TEXT = "Olá! Tudo bem? Eu estou muito feliz em te conhecer. Vamos conversar um pouco?";

// Avatar "vivo" a partir de UMA imagem: a imagem vira uma malha de triângulos
// e um vertex shader a deforma (abre a mandíbula, fecha as pálpebras, move
// sobrancelhas e cantos da boca, balança a cabeça). Um fragment shader pinta
// o interior da boca e o rubor das bochechas. Tudo é guiado por 4 pontos
// marcados pelo usuário (olhos e cantos da boca), então serve para foto ou
// desenho/anime.
//
// Espaço "p": x em [0,1] (largura da imagem), y em [0, H/W] — isotrópico.

const GRID = 96; // resolução suficiente para a deformação facial com menos carga na GPU

const VERT = `
attribute vec2 aUV;
uniform float uAspect;
uniform vec2 uFit;
uniform vec2 uEyeL;
uniform vec2 uEyeR;
uniform vec2 uMouthL;
uniform vec2 uMouthR;
uniform float uD;
uniform float uMw;
uniform float uEyeScale;
uniform float uOpen;
uniform float uWidthMod;
uniform float uSmile;
uniform float uBlink;
uniform float uEyeOpen;
uniform float uBrow;
uniform float uTilt;
uniform float uYaw;
uniform float uPitch;
uniform vec2 uHeadC;
uniform vec2 uHeadR;
uniform vec2 uNose;
uniform float uTheta;
uniform vec2 uT;
uniform float uScale;
uniform vec2 uPivot;
varying vec2 vUV;
varying vec2 vP;

float g2(vec2 q) { return exp(-dot(q, q)); }

// Profundidade aproximada do rosto (elipsoide + nariz), só para dar
// paralaxe quando a cabeça gira. Não é um modelo 3D de verdade.
float headDepth(vec2 p) {
  vec2 q = (p - uHeadC) / uHeadR;
  float z = sqrt(max(0.0, 1.0 - dot(q, q))) * 0.72 * uD;
  z += 0.22 * uD * g2((p - uHeadC) / vec2(0.72 * uD, 0.92 * uD));
  z += 0.30 * uD * g2((p - uNose) / vec2(0.16 * uD, 0.30 * uD));
  // Continuação do volume pelo pescoço e pelos ombros. Pixels transparentes
  // não aparecem, mas a malha abaixo deles acompanha a mesma rotação 3D.
  vec2 neck = p - (uMouthL + uMouthR) * 0.5 - vec2(0.0, 2.25 * uD);
  z += 0.28 * uD * g2(neck / vec2(0.72 * uD, 1.75 * uD));
  vec2 shoulders = p - (uMouthL + uMouthR) * 0.5 - vec2(0.0, 3.35 * uD);
  z += 0.18 * uD * g2(shoulders / vec2(2.8 * uD, 1.05 * uD));
  return z;
}

vec2 eyeWarp(vec2 p0, vec2 E, vec2 mid) {
  vec2 disp = vec2(0.0);
  // tamanho típico do olho, proporcional à distância entre os olhos
  float eh = 0.085 * uD * uEyeScale; // meia-altura
  float ew = 0.27 * uD * uEyeScale;  // meia-largura
  vec2 q = p0 - E;

  // piscar: puxa a pele acima da linha dos cílios para baixo
  float wx = g2(vec2(q.x / (1.25 * ew), 0.0));
  float yl = E.y + 0.9 * eh;
  float wy = smoothstep(E.y - 3.2 * eh, E.y - 1.2 * eh, p0.y)
           * (1.0 - smoothstep(yl, yl + 1.6 * eh, p0.y));
  float bb = clamp(uBlink + max(-uEyeOpen, 0.0) * 0.5, 0.0, 1.0);
  disp.y += (yl - p0.y) * bb * 0.93 * wx * wy;

  // olho mais aberto: levanta só a pele da pálpebra (não estica a íris)
  float wl = g2((p0 - (E + vec2(0.0, -2.4 * eh))) / vec2(1.4 * ew, 1.3 * eh));
  disp.y -= max(uEyeOpen, 0.0) * 1.1 * eh * wl;

  // sobrancelha (a ponta interna pode subir/descer diferente da externa)
  vec2 B = E + vec2(0.0, -0.32 * uD);
  float wb = g2((p0 - B) / vec2(0.45 * uD, 0.17 * uD));
  float side = E.x < mid.x ? -1.0 : 1.0;
  float t = clamp(-(p0.x - E.x) * side / (0.45 * uD), -1.0, 1.0);
  disp.y -= (uBrow + uTilt * t) * 0.17 * uD * wb;
  return disp;
}

void main() {
  vec2 p0 = vec2(aUV.x, aUV.y * uAspect);
  vec2 p = p0;
  vec2 M = 0.5 * (uMouthL + uMouthR);
  vec2 mid = 0.5 * (uEyeL + uEyeR);

  // mandíbula: tudo abaixo da linha dos lábios desce; acima fica parado
  float G = uOpen * 0.54 * uMw;
  float dx = p0.x - M.x;
  float jx = dx / (0.75 * uMw + 0.22 * uD);
  float wxj = exp(-jx * jx);
  float up = smoothstep(M.y - 0.10 * uMw, M.y + 0.10 * uMw, p0.y);
  float L = 0.9 * uMw + 0.55 * uD;
  float down = 1.0 - smoothstep(M.y + 0.10 * uMw, M.y + L, p0.y);
  p.y += G * up * down * wxj;
  float lipx = dx / (0.55 * uMw);
  float lipy = (p0.y - (M.y - 0.18 * uMw)) / (0.22 * uMw);
  p.y -= G * 0.14 * exp(-(lipx * lipx + lipy * lipy));

  // largura da boca (vogais fechadas "o/u" x abertas "e/i")
  float ax2 = dx / (0.9 * uMw);
  float ay2 = (p0.y - M.y) / (0.5 * uMw + 0.15 * uD);
  p.x += dx * uWidthMod * exp(-(ax2 * ax2 + ay2 * ay2));

  // sorriso / boca triste: move os cantos
  float wL = g2((p0 - uMouthL) / (0.4 * uMw));
  float wR = g2((p0 - uMouthR) / (0.4 * uMw));
  p.y -= uSmile * 0.20 * uMw * (wL + wR);
  p.x += uSmile * 0.10 * uMw * (wR - wL);

  // olhos e sobrancelhas
  p += eyeWarp(p0, uEyeL, mid) + eyeWarp(p0, uEyeR, mid);

  vP = p;
  vUV = aUV;

  // Malha facial com profundidade: o centro (nariz) projeta para frente e
  // as bordas recuam. Yaw/pitch agora rotacionam a superfície em 3D.
  float z = headDepth(p0);
  vec3 facePos = vec3(p.x - uHeadC.x, p.y - uHeadC.y, z);
  float cy = cos(uYaw), sy = sin(uYaw);
  facePos = vec3(cy * facePos.x + sy * facePos.z, facePos.y,
                 -sy * facePos.x + cy * facePos.z);
  float cp = cos(uPitch), sp = sin(uPitch);
  facePos = vec3(facePos.x, cp * facePos.y - sp * facePos.z,
                 sp * facePos.y + cp * facePos.z);
  p = facePos.xy + uHeadC;

  // giro e balanço em torno do pescoço, preservando a profundidade 3D
  vec2 r = p - uPivot;
  float c = cos(uTheta);
  float s = sin(uTheta);
  r = vec2(c * r.x - s * r.y, s * r.x + c * r.y) * uScale;
  vec2 ph = uPivot + r + uT;
  vec2 pn = vec2(ph.x, ph.y / uAspect);
  // No WebGL, w menor aproxima o ponto da câmera; a face projeta para frente.
  float perspective = max(0.75, 1.0 - facePos.z * 0.12);
  vec2 clip = (pn - 0.5) * 2.0 * uFit;
  gl_Position = vec4(clip.x, -clip.y, clamp(-facePos.z * 0.08, -0.1, 0.1), perspective);
}
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUV;
varying vec2 vP;
uniform sampler2D uTex;
uniform vec2 uEyeL;
uniform vec2 uEyeR;
uniform vec2 uMouthL;
uniform vec2 uMouthR;
uniform float uD;
uniform float uMw;
uniform float uOpen;
uniform float uWidthMod;
uniform float uBlush;

float g2(vec2 q) { return exp(-dot(q, q)); }

void main() {
  vec4 tex = texture2D(uTex, vUV);
  vec3 rgb = tex.rgb;
  float a = tex.a;

  // rubor nas bochechas
  if (uBlush > 0.01) {
    vec2 bl = vec2(0.26 * uD, 0.14 * uD);
    float b = g2((vP - (uEyeL + vec2(0.0, 0.62 * uD))) / bl)
            + g2((vP - (uEyeR + vec2(0.0, 0.62 * uD))) / bl);
    rgb = mix(rgb, vec3(0.95, 0.35, 0.42) * a, clamp(b * uBlush * 0.32, 0.0, 0.5));
  }

  // interior da boca: gradiente escuro, dentes em cima, língua embaixo
  vec2 M = 0.5 * (uMouthL + uMouthR);
  float G = uOpen * 0.54 * uMw;
  float rnd = clamp(-uWidthMod / 0.2, 0.0, 1.0); // 1 = boca arredondada (o/u)
  float ax = 0.5 * uMw * (1.0 + uWidthMod) * (0.82 + 0.18 * uOpen);
  float ay = 0.5 * G;
  vec2 d = vP - vec2(M.x, M.y + ay);
  float q = (d.x / ax) * (d.x / ax);
  // formato: losango de cantos finos (a/e/i), elipse (o/u)
  // Evita cantos em losango; lábios reais mantêm um contorno arredondado.
  float profile = pow(max(0.0, 1.0 - q), mix(0.68, 0.52, rnd));
  float edge = abs(d.y) - ay * profile;
  float soft = 0.022 * uMw + 0.00005;
  float inside = 1.0 - smoothstep(0.9, 1.0, q);
  float mask = (1.0 - smoothstep(-soft, soft, edge)) * inside
             * smoothstep(0.04 * uMw, 0.12 * uMw, G);
  if (mask > 0.001) {
    float t = clamp(0.5 + 0.5 * d.y / (ay * max(profile, 0.15) + 0.0001), 0.0, 1.0); // 0 topo → 1 fundo
    float ex = clamp(abs(d.x) / ax, 0.0, 1.0);
    vec3 col = mix(vec3(0.07, 0.012, 0.02), vec3(0.28, 0.06, 0.08), smoothstep(0.2, 1.0, t));
    // língua
    float tongue = smoothstep(0.50, 0.80, t) * (1.0 - smoothstep(0.5, 0.95, ex));
    col = mix(col, vec3(0.48, 0.16, 0.19) * (0.88 + 0.12 * t), tongue * 0.72);
    // sombra perto dos lábios (dá profundidade)
    col *= mix(0.6, 1.0, smoothstep(0.0, 0.30, min(t, 1.0 - t)));
    // dentes de cima (somem quando a boca está arredondada ou quase fechada)
    float teethVis = smoothstep(0.16, 0.42, uOpen) * (1.0 - 0.9 * rnd);
    float teeth = (1.0 - smoothstep(0.20, 0.38, t)) * teethVis * (1.0 - smoothstep(0.7, 1.0, ex));
    col = mix(col, vec3(0.90, 0.87, 0.82) * (0.78 + 0.22 * (1.0 - ex)), teeth * 0.78);
    rgb = mix(rgb, col * a, mask);
  }

  gl_FragColor = vec4(rgb, a);
}
`;

const UNIFORMS = [
  "uAspect", "uFit", "uEyeL", "uEyeR", "uMouthL", "uMouthR", "uD", "uMw", "uEyeScale",
  "uOpen", "uWidthMod", "uSmile", "uBlink", "uEyeOpen", "uBrow", "uTilt",
  "uTheta", "uT", "uScale", "uPivot", "uBlush", "uTex", "uYaw", "uPitch", "uHeadC", "uHeadR", "uNose",
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

function compile(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader: ${log}`);
  }
  return sh;
}

function makeProgram(gl) {
  const program = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Link: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

function rigGeometry(face, aspect) {
  const f = normalizeFace(face);
  const P = (q) => [q.x, q.y * aspect];
  const eL = P(f.eyeL);
  const eR = P(f.eyeR);
  const mL = P(f.mouthL);
  const mR = P(f.mouthR);
  const d = Math.max(0.03, Math.hypot(eR[0] - eL[0], eR[1] - eL[1]));
  const mw = Math.max(0.02, Math.hypot(mR[0] - mL[0], mR[1] - mL[1]));
  const mouthY = (mL[1] + mR[1]) / 2;
  const pivot = [(eL[0] + eR[0]) / 2, mouthY + 1.3 * d];
  const midX = (eL[0] + eR[0]) / 2;
  const midY = (eL[1] + eR[1]) / 2;
  const headC = [midX, (midY + mouthY) / 2 - 0.05 * d];
  const headR = [1.65 * d, 2.20 * d];
  const nose = [midX, midY + 0.45 * (mouthY - midY)];
  return {
    eL, eR, mL, mR, d, mw, pivot, headC, headR, nose,
    eyeScale: f.eyeScale, intensity: f.intensity, headMotion: f.headMotion,
  };
}

/**
 * @param {object} props
 * @param {string} props.src URL/dataURL da imagem
 * @param {object} props.face {eyeL, eyeR, mouthL, mouthR} normalizados 0..1
 * @param {string} props.emotion neutro|feliz|triste|bravo|surpreso|envergonhado
 * @param {"off"|"audio"|"synthetic"} props.talkMode audio = segue a voz real; synthetic = mexe a boca sem áudio
 * @param {boolean} props.thinking pose de "escutando/pensando"
 * @param {number|null} props.manualOpen força a abertura da boca (0..1), usado nos testes
 * @param {number|null} props.manualBlink força o fechamento dos olhos (0..1), usado nos testes
 * @param {number|null} props.manualWidth/manualYaw/manualPitch idem, para largura da boca (-1..1) e giro/inclinação da cabeça (rad)
 * @param {string} props.talkText texto usado no modo synthetic (a boca "fala" esse texto sem áudio)
 * @param {() => void} props.onUnsupported chamado se WebGL/imagem falhar
 */
export default function LiveAvatar({
  src,
  face,
  emotion = "neutro",
  talkMode = "off",
  thinking = false,
  idle = 1, // 0 desliga o balanço contínuo de repouso
  manualOpen = null,
  manualBlink = null,
  manualWidth = null,
  manualYaw = null,
  manualPitch = null,
  talkText = "",
  className = "",
  style,
  onUnsupported,
}) {
  const canvasRef = useRef(null);
  const live = useRef({});
  const unsupportedRef = useRef(onUnsupported);
  live.current = { idle, face, emotion, talkMode, thinking, manualOpen, manualBlink, manualWidth, manualYaw, manualPitch, talkText };
  unsupportedRef.current = onUnsupported;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !src) return undefined;

    const fail = () => unsupportedRef.current?.();
    let gl = null;
    try {
      gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
    } catch {
      gl = null;
    }
    if (!gl) {
      fail();
      return undefined;
    }

    let disposed = false;
    let raf = 0;
    let program = null;
    let vbo = null;
    let ibo = null;
    let tex = null;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = fail;
    img.onload = () => {
      if (disposed) return;
      try {
        start(img);
      } catch (err) {
        console.error("LiveAvatar:", err);
        fail();
      }
    };
    img.src = src;

    function start(image) {
      const iw = image.naturalWidth;
      const ih = image.naturalHeight;
      const aspect = ih / iw; // H/W

      program = makeProgram(gl);
      gl.useProgram(program);
      const loc = {};
      UNIFORMS.forEach((n) => { loc[n] = gl.getUniformLocation(program, n); });

      // malha (GRID x GRID quadrados)
      const verts = new Float32Array((GRID + 1) * (GRID + 1) * 2);
      let k = 0;
      for (let j = 0; j <= GRID; j++) {
        for (let i = 0; i <= GRID; i++) {
          verts[k++] = i / GRID;
          verts[k++] = j / GRID;
        }
      }
      const idx = new Uint16Array(GRID * GRID * 6);
      k = 0;
      for (let j = 0; j < GRID; j++) {
        for (let i = 0; i < GRID; i++) {
          const a = j * (GRID + 1) + i;
          const b = a + 1;
          const c = a + (GRID + 1);
          const d = c + 1;
          idx[k++] = a; idx[k++] = b; idx[k++] = c;
          idx[k++] = b; idx[k++] = d; idx[k++] = c;
        }
      }
      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const aUV = gl.getAttribLocation(program, "aUV");
      gl.enableVertexAttribArray(aUV);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);

      // textura (reduz se passar do limite da GPU)
      let source = image;
      const maxTex = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      if (Math.max(iw, ih) > maxTex) {
        const s = maxTex / Math.max(iw, ih);
        const c = document.createElement("canvas");
        c.width = Math.round(iw * s);
        c.height = Math.round(ih * s);
        c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
        source = c;
      }
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(loc.uTex, 0);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      // estado animado (suavizado)
      const st = {
        open: 0, widthMod: 0, smile: 0, brow: 0, tilt: 0, eye: 0, blush: 0,
        headTilt: 0, headY: 0, talkMix: 0, yaw: 0, pitch: 0,
      };
      const synth = { text: null, timeline: null, t0: 0 };
      const blinker = createBlinker();
      const gaze = createGaze();
      const widMod = (w) => (w > 0 ? 0.16 * w : 0.28 * w);
      let geo = null;
      let geoFace = undefined;
      const t0 = performance.now();
      let last = t0;

      const frame = (now) => {
        if (disposed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const t = (now - t0) / 1000;
        const cur = live.current;

        if (geoFace !== cur.face || !geo) {
          geo = rigGeometry(cur.face, aspect);
          geoFace = cur.face;
        }
        const preset = EMOTION_PRESETS[cur.emotion] || EMOTION_PRESETS.neutro;

        // --- fala ---
        let targetOpen = 0;
        let targetWidth = 0;
        let talkLevel = 0;
        if (cur.manualOpen != null) {
          targetOpen = cur.manualOpen;
          talkLevel = cur.manualOpen;
          if (cur.manualWidth != null) targetWidth = widMod(cur.manualWidth);
        } else if (cur.talkMode === "audio") {
          const m = getVoiceMetrics();
          talkLevel = m.level;
          if (m.viseme) {
            // A forma acompanha o fonema; o volume só dá uma variação sutil.
            targetOpen = clamp(m.viseme.open * (0.88 + 0.12 * m.level), 0, 1);
            targetWidth = widMod(m.viseme.wid);
          } else {
            // sem os tempos das palavras: segue volume e timbre (menos preciso)
            targetOpen = clamp(m.level * 0.75, 0, 1);
            targetWidth = clamp((m.bright - 0.45) * 0.5, -0.2, 0.15);
          }
        } else if (cur.talkMode === "synthetic") {
          const text = cur.talkText || DEMO_TEXT;
          if (synth.text !== text) {
            synth.text = text;
            synth.timeline = buildVisemeTimeline(estimateWords(text));
            synth.t0 = now;
          }
          const span = synth.timeline.duration + 0.9;
          const v = sampleVisemes(synth.timeline, ((now - synth.t0) / 1000) % span);
          targetOpen = v.open * 0.9;
          targetWidth = widMod(v.wid);
          talkLevel = v.open > 0.05 ? 0.7 : 0;
        }
        st.open = damp(st.open, targetOpen, targetOpen > st.open ? 26 : 20, dt);
        st.widthMod = damp(st.widthMod, targetWidth, 18, dt);
        st.talkMix = damp(st.talkMix, talkLevel > 0.05 ? 1 : 0, 6, dt);

        // --- emoção (+ pose de pensando) ---
        const k = geo.intensity; // intensidade das expressões (controle do editor)
        let tBrow = preset.brow * k;
        let tTilt = preset.tilt * k;
        let tHeadTilt = preset.headTilt * k;
        let tHeadY = preset.headY * k;
        if (cur.thinking) {
          tBrow += 0.35;
          tTilt += 0.25;
          tHeadTilt += 0.05;
          tHeadY -= 0.03;
        }
        tBrow += talkLevel * 0.18;
        tHeadY += talkLevel * 0.035;
        st.brow = damp(st.brow, tBrow, 6, dt);
        st.tilt = damp(st.tilt, tTilt, 6, dt);
        st.eye = damp(st.eye, preset.eye * k, 6, dt);
        st.smile = damp(st.smile, preset.smile * k, 6, dt);
        st.blush = damp(st.blush, preset.blush * k, 3, dt);
        st.headTilt = damp(st.headTilt, tHeadTilt, 4, dt);
        st.headY = damp(st.headY, tHeadY, 4, dt);

        // --- piscar (aleatório, às vezes duplo) ---
        let blink = blinker.update(now);

        if (cur.manualBlink != null) blink = cur.manualBlink;

        // --- cabeça: respiração, balanço, aceno e giro ---
        const hm = geo.headMotion; // controle "Movimento da cabeça" do editor
        // de vez em quando olha de lado, como uma pessoa de verdade
        const glance = gaze.update(now);
        const tYaw = preset.headYaw * k + glance.yaw + (cur.thinking ? 0.12 : 0);
        const tPitch = preset.headPitch * k + glance.pitch + (cur.thinking ? -0.06 : 0) + talkLevel * 0.03;
        st.yaw = damp(st.yaw, tYaw, 2.5, dt);
        st.pitch = damp(st.pitch, tPitch, 3, dt);
        const sway = cur.idle;
        let yaw = (st.yaw + sway * (0.045 * Math.sin(t * 0.31) + 0.025 * Math.sin(t * 0.77 + 1.0))
          + st.talkMix * 0.02 * Math.sin(t * 1.3)) * hm;
        let pitch = (st.pitch + sway * 0.02 * Math.sin(t * 0.43 + 0.5)) * hm;
        if (cur.manualYaw != null) yaw = cur.manualYaw;
        if (cur.manualPitch != null) pitch = cur.manualPitch;
        yaw = clamp(yaw, -0.32, 0.32);
        pitch = clamp(pitch, -0.22, 0.22);

        const theta = (st.headTilt + sway * (0.012 * Math.sin(t * 0.7) + 0.006 * Math.sin(t * 1.9 + 1.3))
          + st.talkMix * 0.012 * Math.sin(t * 2.3)) * (0.4 + 0.6 * hm);
        const tx = sway * geo.d * 0.02 * Math.sin(t * 0.5 + 0.4) * hm;
        const ty = geo.d * (st.headY + 0.012 * Math.sin(t * 1.5)) * (0.4 + 0.6 * hm);
        const scale = 1 + 0.004 * Math.sin(t * 1.6);

        // --- tamanho do canvas / enquadramento (contain) ---
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const cw = Math.round(canvas.clientWidth * dpr);
        const ch = Math.round(canvas.clientHeight * dpr);
        if (cw < 2 || ch < 2) return;
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        gl.viewport(0, 0, cw, ch);
        const imgAR = 1 / aspect;
        const canAR = cw / ch;
        const fit = imgAR > canAR ? [1, canAR / imgAR] : [imgAR / canAR, 1];

        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1f(loc.uAspect, aspect);
        gl.uniform2f(loc.uFit, fit[0] * 0.94, fit[1] * 0.94);
        gl.uniform2f(loc.uEyeL, geo.eL[0], geo.eL[1]);
        gl.uniform2f(loc.uEyeR, geo.eR[0], geo.eR[1]);
        gl.uniform2f(loc.uMouthL, geo.mL[0], geo.mL[1]);
        gl.uniform2f(loc.uMouthR, geo.mR[0], geo.mR[1]);
        gl.uniform1f(loc.uD, geo.d);
        gl.uniform1f(loc.uMw, geo.mw);
        gl.uniform1f(loc.uEyeScale, geo.eyeScale);
        gl.uniform1f(loc.uOpen, clamp(st.open, 0, 1));
        gl.uniform1f(loc.uWidthMod, st.widthMod);
        gl.uniform1f(loc.uSmile, st.smile);
        gl.uniform1f(loc.uBlink, blink);
        gl.uniform1f(loc.uEyeOpen, st.eye);
        gl.uniform1f(loc.uBrow, st.brow);
        gl.uniform1f(loc.uTilt, st.tilt);
        gl.uniform1f(loc.uTheta, theta);
        gl.uniform2f(loc.uT, tx, ty);
        gl.uniform1f(loc.uScale, scale);
        gl.uniform2f(loc.uPivot, geo.pivot[0], geo.pivot[1]);
        gl.uniform1f(loc.uBlush, st.blush);
        gl.uniform1f(loc.uYaw, yaw);
        gl.uniform1f(loc.uPitch, pitch);
        gl.uniform2f(loc.uHeadC, geo.headC[0], geo.headC[1]);
        gl.uniform2f(loc.uHeadR, geo.headR[0], geo.headR[1]);
        gl.uniform2f(loc.uNose, geo.nose[0], geo.nose[1]);
        gl.drawElements(gl.TRIANGLES, GRID * GRID * 6, gl.UNSIGNED_SHORT, 0);
      };
      raf = requestAnimationFrame(frame);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      try {
        if (tex) gl.deleteTexture(tex);
        if (vbo) gl.deleteBuffer(vbo);
        if (ibo) gl.deleteBuffer(ibo);
        if (program) gl.deleteProgram(program);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
        /* contexto já descartado */
      }
    };
  }, [src]);

  // key={src}: cada imagem ganha um <canvas> novo (um contexto WebGL não
  // pode ser reaproveitado depois de descartado).
  return <canvas key={src} ref={canvasRef} className={`block h-full w-full ${className}`} style={style} />;
}
