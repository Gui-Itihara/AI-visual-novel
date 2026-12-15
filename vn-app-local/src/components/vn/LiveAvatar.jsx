import React, { useEffect, useRef } from "react";
import { EMOTION_PRESETS, normalizeFace } from "@/lib/faceRig";
import { getVoiceMetrics } from "@/lib/speech";

// Avatar "vivo" a partir de UMA imagem: a imagem vira uma malha de triângulos
// e um vertex shader a deforma (abre a mandíbula, fecha as pálpebras, move
// sobrancelhas e cantos da boca, balança a cabeça). Um fragment shader pinta
// o interior da boca e o rubor das bochechas. Tudo é guiado por 4 pontos
// marcados pelo usuário (olhos e cantos da boca), então serve para foto ou
// desenho/anime.
//
// Espaço "p": x em [0,1] (largura da imagem), y em [0, H/W] — isotrópico.

const GRID = 40;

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
uniform float uOpen;
uniform float uWidthMod;
uniform float uSmile;
uniform float uBlink;
uniform float uEyeOpen;
uniform float uBrow;
uniform float uTilt;
uniform float uTheta;
uniform vec2 uT;
uniform float uScale;
uniform vec2 uPivot;
varying vec2 vUV;
varying vec2 vP;

float g2(vec2 q) { return exp(-dot(q, q)); }

vec2 eyeWarp(vec2 p0, vec2 E, vec2 mid) {
  vec2 disp = vec2(0.0);
  float re = 0.30 * uD;
  vec2 q = p0 - E;

  // piscar: puxa o que está acima da pálpebra inferior para baixo
  float wx = g2(vec2(q.x / (1.15 * re), 0.0));
  float yl = E.y + 0.35 * re;
  float wy = smoothstep(E.y - 1.2 * re, E.y - 0.5 * re, p0.y)
           * (1.0 - smoothstep(yl, yl + 0.35 * re, p0.y));
  float bb = clamp(uBlink + max(-uEyeOpen, 0.0) * 0.5, 0.0, 1.0);
  disp.y += (yl - p0.y) * bb * 0.93 * wx * wy;

  // arregalar
  float we = g2(q / vec2(1.2 * re, 1.2 * re));
  disp.y += q.y * max(uEyeOpen, 0.0) * 0.22 * we;

  // sobrancelha (a ponta interna pode subir/descer diferente da externa)
  vec2 B = E + vec2(0.0, -0.40 * uD);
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
  float G = uOpen * 0.62 * uMw;
  float dx = p0.x - M.x;
  float jx = dx / (0.75 * uMw + 0.22 * uD);
  float wxj = exp(-jx * jx);
  float up = smoothstep(M.y - 0.10 * uMw, M.y + 0.10 * uMw, p0.y);
  float L = 0.9 * uMw + 0.55 * uD;
  float down = 1.0 - smoothstep(M.y + 0.10 * uMw, M.y + L, p0.y);
  p.y += G * up * down * wxj;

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

  // movimento da cabeça (gira em torno do pescoço)
  vec2 r = p - uPivot;
  float c = cos(uTheta);
  float s = sin(uTheta);
  r = vec2(c * r.x - s * r.y, s * r.x + c * r.y) * uScale;
  vec2 ph = uPivot + r + uT;
  vec2 pn = vec2(ph.x, ph.y / uAspect);
  gl_Position = vec4((pn.x - 0.5) * 2.0 * uFit.x, -(pn.y - 0.5) * 2.0 * uFit.y, 0.0, 1.0);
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

  // interior da boca (losango entre os lábios, com dentes e língua)
  vec2 M = 0.5 * (uMouthL + uMouthR);
  float G = uOpen * 0.62 * uMw;
  float ax = 0.5 * uMw * (1.0 + uWidthMod) * (0.82 + 0.18 * uOpen);
  float ay = 0.5 * G;
  vec2 d = vP - vec2(M.x, M.y + ay);
  float q = (d.x / ax) * (d.x / ax);
  float edge = abs(d.y) - ay * (1.0 - q);
  float soft = 0.025 * uMw + 0.00005;
  float inside = 1.0 - smoothstep(0.9, 1.0, q);
  float mask = (1.0 - smoothstep(-soft, soft, edge)) * inside
             * smoothstep(0.04 * uMw, 0.12 * uMw, G);
  if (mask > 0.001) {
    float t = clamp((d.y + ay) / (2.0 * ay + 0.0001), 0.0, 1.0);
    vec3 col = vec3(0.13, 0.03, 0.05);
    col = mix(col, vec3(0.62, 0.22, 0.26), smoothstep(0.55, 0.85, t) * 0.9);
    col = mix(col, vec3(0.93, 0.90, 0.86), (1.0 - smoothstep(0.12, 0.30, t)) * 0.9);
    rgb = mix(rgb, col * a, mask);
  }

  gl_FragColor = vec4(rgb, a);
}
`;

const UNIFORMS = [
  "uAspect", "uFit", "uEyeL", "uEyeR", "uMouthL", "uMouthR", "uD", "uMw",
  "uOpen", "uWidthMod", "uSmile", "uBlink", "uEyeOpen", "uBrow", "uTilt",
  "uTheta", "uT", "uScale", "uPivot", "uBlush", "uTex",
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
  return { eL, eR, mL, mR, d, mw, pivot };
}

/**
 * @param {object} props
 * @param {string} props.src URL/dataURL da imagem
 * @param {object} props.face {eyeL, eyeR, mouthL, mouthR} normalizados 0..1
 * @param {string} props.emotion neutro|feliz|triste|bravo|surpreso|envergonhado
 * @param {"off"|"audio"|"synthetic"} props.talkMode audio = segue a voz real; synthetic = mexe a boca sem áudio
 * @param {boolean} props.thinking pose de "escutando/pensando"
 * @param {number|null} props.manualOpen força a abertura da boca (0..1), usado nos testes
 * @param {() => void} props.onUnsupported chamado se WebGL/imagem falhar
 */
export default function LiveAvatar({
  src,
  face,
  emotion = "neutro",
  talkMode = "off",
  thinking = false,
  manualOpen = null,
  className = "",
  style,
  onUnsupported,
}) {
  const canvasRef = useRef(null);
  const live = useRef({});
  const unsupportedRef = useRef(onUnsupported);
  live.current = { face, emotion, talkMode, thinking, manualOpen };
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
        headTilt: 0, headY: 0, talkMix: 0,
      };
      let geo = null;
      let geoFace = undefined;
      const t0 = performance.now();
      let last = t0;
      let nextBlink = t0 + 1800 + Math.random() * 1500;
      let blinkStart = -1;
      let pendingDouble = false;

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
        } else if (cur.talkMode === "audio") {
          const m = getVoiceMetrics();
          targetOpen = m.level;
          targetWidth = clamp((m.bright - 0.45) * 0.5, -0.2, 0.15);
          talkLevel = m.level;
        } else if (cur.talkMode === "synthetic") {
          const syll = Math.abs(Math.sin(t * Math.PI * 2.7));
          targetOpen = clamp(0.12 + 0.6 * syll * (0.65 + 0.35 * Math.sin(t * 1.7)) + 0.1 * Math.sin(t * 11), 0, 1);
          targetWidth = 0.08 * Math.sin(t * 3.1);
          talkLevel = targetOpen;
        }
        st.open = damp(st.open, targetOpen, targetOpen > st.open ? 28 : 16, dt);
        st.widthMod = damp(st.widthMod, targetWidth, 14, dt);
        st.talkMix = damp(st.talkMix, talkLevel > 0.05 ? 1 : 0, 6, dt);

        // --- emoção (+ pose de pensando) ---
        let tBrow = preset.brow;
        let tTilt = preset.tilt;
        let tHeadTilt = preset.headTilt;
        let tHeadY = preset.headY;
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
        st.eye = damp(st.eye, preset.eye, 6, dt);
        st.smile = damp(st.smile, preset.smile, 6, dt);
        st.blush = damp(st.blush, preset.blush, 3, dt);
        st.headTilt = damp(st.headTilt, tHeadTilt, 4, dt);
        st.headY = damp(st.headY, tHeadY, 4, dt);

        // --- piscar (aleatório, às vezes duplo) ---
        if (blinkStart < 0 && now > nextBlink) {
          blinkStart = now;
          pendingDouble = Math.random() < 0.18;
        }
        let blink = 0;
        if (blinkStart >= 0) {
          const e = (now - blinkStart) / 1000;
          const dur = 0.2;
          if (e < dur) {
            blink = e < 0.07 ? e / 0.07 : 1 - (e - 0.07) / (dur - 0.07);
          } else {
            blinkStart = -1;
            nextBlink = now + (pendingDouble ? 200 : 2200 + Math.random() * 3800);
            pendingDouble = false;
          }
        }

        // --- cabeça: respiração, balanço e aceno ao falar ---
        const theta = st.headTilt + 0.012 * Math.sin(t * 0.7) + 0.006 * Math.sin(t * 1.9 + 1.3)
          + st.talkMix * 0.012 * Math.sin(t * 2.3);
        const tx = geo.d * 0.02 * Math.sin(t * 0.5 + 0.4);
        const ty = geo.d * (st.headY + 0.012 * Math.sin(t * 1.5));
        const scale = 1 + 0.004 * Math.sin(t * 1.6);

        // --- tamanho do canvas / enquadramento (contain) ---
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
