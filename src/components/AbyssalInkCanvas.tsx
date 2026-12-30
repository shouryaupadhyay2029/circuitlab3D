import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { createCornerBlobFieldData } from '../utils/blobTexture';

export interface HeroLayoutMetrics {
  vw: number;
  vh: number;
  dpr: number;
  s: number;
  ox: number;
  oy: number;
  n: number;
  isPortrait: boolean;
  sT: number;
  titleRect: { left: number; top: number; height: number; l1Height: number };
  tagRect: { left: number; top: number; width: number; fontSize: number };
}

export interface AbyssalInkHandle {
  updateLayout: (metrics: HeroLayoutMetrics) => void;
  startIntro: () => void;
  addPointerSample: (clientX: number, clientY: number, isStart: boolean) => void;
  setPointerActive: (active: boolean) => void;
  resetStroke: () => void;
  setReducedMotion: (reduced: boolean) => void;
}

interface TrailPoint {
  x: number; // frame px
  y: number; // frame px
  w: number; // weight
  born: number; // seconds
}

const MAX_POINTS = 1400;
const BRUSH_R = 76; // lush metaball radius in frame px (matches reference images 2–4)
const STEP_DIST = 14; // tight smooth stepping along stroke
const GROW_DUR = 0.28;
const HOLD_END = 4.0;
const SHRINK_DUR = 0.65;
const TOTAL_LIFE = HOLD_END + SHRINK_DUR;

function expoProgress(t: number, tau: number, D: number): number {
  if (t <= 0) return 0;
  if (t >= D) return 1;
  return (1 - Math.exp(-t / tau)) / (1 - Math.exp(-D / tau));
}

// ==================== WEBGL2 SHADERS ====================

const TRAIL_VS = `#version 300 es
layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec3 aPoint; // xy = frame px, z = animated weight

uniform vec2 uFrameOrigin;
uniform float uScale;
uniform vec2 uViewport;
uniform float uBrushR;

out vec2 vDist;
out float vWeight;

void main() {
  float quadR = uBrushR * 2.5;
  vec2 framePos = aPoint.xy + aQuad * quadR;
  vec2 cssPos = uFrameOrigin + framePos * uScale;
  vec2 ndc = (cssPos / uViewport) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vDist = aQuad * 2.5;
  vWeight = aPoint.z;
}
`;

const TRAIL_FS = `#version 300 es
precision highp float;
in vec2 vDist;
in float vWeight;
uniform float uPackScale;
out vec4 outColor;

void main() {
  float d2 = dot(vDist, vDist);
  float val = vWeight * exp(-d2) * uPackScale;
  outColor = vec4(val, 0.0, 0.0, 0.0);
}
`;

const FINAL_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FINAL_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uBlobTex;
uniform sampler2D uTrailTex;
uniform sampler2D uRevealTex;

uniform vec2 uViewport;
uniform float uDpr;
uniform vec2 uFrameOrigin;
uniform float uScale;
uniform float uTopScale;
uniform int uPortrait;
uniform vec2 uBlobOff1;
uniform vec2 uBlobOff2;
uniform vec3 uCursorBlob;   // xy = smoothed cursor pos in frame px, z = animated head weight
uniform float uBrushR;
uniform float uUnpackScale;

const vec3 SAND = vec3(0.9098, 0.8980, 0.8510); // #E8E5D9
const vec3 INK  = vec3(0.0431, 0.1333, 0.2196); // #0B2238

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  float n = hash21(p);
  return vec2(n, hash21(p + n * 19.19));
}

void main() {
  vec2 cssPos = vec2(vUv.x * uViewport.x, (1.0 - vUv.y) * uViewport.y);
  vec2 framePos = (cssPos - uFrameOrigin) / uScale;

  // 1. Static organic corner blobs (CLAMP_TO_EDGE seamlessly fills ultrawide edges)
  vec2 tlFramePos = (uPortrait == 1) ? (cssPos / uTopScale) : framePos;
  vec2 uvTL = tlFramePos / vec2(1440.0, 968.0);
  vec2 uvBL = (framePos - uBlobOff1) / vec2(1440.0, 968.0);
  vec2 uvBR = (framePos - uBlobOff2) / vec2(1440.0, 968.0);

  float r = texture(uBlobTex, uvTL).r;
  float g = texture(uBlobTex, uvBL).g;
  float b = texture(uBlobTex, uvBR).b;

  // 2. Persistent additive liquid metaball stroke trail
  float trail = texture(uTrailTex, vUv).r * uUnpackScale;

  // 3. Live cursor head metaball (always keeps a lush starry navy portal right beneath the moving cursor!)
  float head = 0.0;
  if (uCursorBlob.z > 0.001) {
    vec2 dp = (framePos - uCursorBlob.xy) / (uBrushR * 1.15);
    head = uCursorBlob.z * exp(-dot(dp, dp));
  }

  // Sum all metaball fields BEFORE the 0.5 iso-threshold -> true liquid merging!
  float f = r + g + b + trail + head;
  float aa = max(fwidth(f) * 0.75, 0.0012);
  float a = smoothstep(0.5 - aa, 0.5 + aa, f);

  if (a <= 0.0005) {
    outColor = vec4(0.0);
    return;
  }

  vec3 col = INK;

  // Crisp procedural sand starfield inside the navy ink (22-frame-px cell grid)
  vec2 cell = floor(framePos / 22.0);
  float h = hash21(cell);
  if (h > 0.78) {
    vec2 rnd = hash22(cell + 7.13);
    vec2 starFramePos = (cell + 0.2 + rnd * 0.6) * 22.0;
    vec2 starCssPos = uFrameOrigin + starFramePos * uScale;
    float distPx = length((cssPos - starCssPos) * uDpr);
    float radiusPx = mix(0.6, 1.55, fract(h * 17.3)) * uScale * uDpr + 0.35 * uDpr;
    float starMask = 1.0 - smoothstep(radiusPx - 0.9 * uDpr, radiusPx + 0.9 * uDpr, distPx);
    float brightness = mix(0.45, 1.0, fract(h * 31.7));
    col = mix(col, SAND, starMask * brightness);
  }

  // Hidden reveal copy texture (white text rendered in sand inside the navy ink!)
  float revealAlpha = texture(uRevealTex, vec2(vUv.x, 1.0 - vUv.y)).a;
  col = mix(col, SAND, revealAlpha);

  outColor = vec4(col * a, a);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile error');
  }
  return sh;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || 'Program link error');
  }
  return prog;
}

export const AbyssalInkCanvas = forwardRef<AbyssalInkHandle, { onWebGLUnavailable?: () => void }>(
  function AbyssalInkCanvas({ onWebGLUnavailable }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const glStateRef = useRef<{
      gl: WebGL2RenderingContext;
      trailProg: WebGLProgram;
      finalProg: WebGLProgram;
      trailVao: WebGLVertexArrayObject;
      finalVao: WebGLVertexArrayObject;
      instanceBuf: WebGLBuffer;
      instanceData: Float32Array;
      blobTex: WebGLTexture;
      revealTex: WebGLTexture;
      revealCanvas: HTMLCanvasElement;
      trailFbo: WebGLFramebuffer;
      trailTex: WebGLTexture;
      useFloatFbo: boolean;
      trailW: number;
      trailH: number;
      metrics: HeroLayoutMetrics | null;
      points: TrailPoint[];
      lastStrokePos: { x: number; y: number } | null;
      // Live smooth-following cursor head metaball
      cursorTarget: { x: number; y: number };
      cursorSmooth: { x: number; y: number };
      cursorActive: boolean;
      cursorWeight: number;
      lastFrameSec: number;
      introStartSec: number | null;
      reducedMotion: boolean;
      rafId: number | null;
    } | null>(null);

    const drawRevealLayer = (metrics: HeroLayoutMetrics) => {
      const st = glStateRef.current;
      if (!st) return;
      const { gl, revealCanvas, revealTex } = st;
      const w = Math.max(1, Math.floor(metrics.vw * metrics.dpr));
      const h = Math.max(1, Math.floor(metrics.vh * metrics.dpr));
      if (revealCanvas.width !== w || revealCanvas.height !== h) {
        revealCanvas.width = w;
        revealCanvas.height = h;
      }

      const ctx = revealCanvas.getContext('2d')!;
      ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
      ctx.clearRect(0, 0, metrics.vw, metrics.vh);
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'top';

      const headLines = ['Underneath: Real AVR', 'silicon at 16 MHz.'];
      let headSize = metrics.titleRect.l1Height * 0.56;
      ctx.font = `500 ${headSize}px "Rubik", sans-serif`;

      if (metrics.isPortrait) {
        const maxLineW = Math.max(...headLines.map((l) => ctx.measureText(l).width));
        const avail = Math.max(180, metrics.vw - 44);
        const factor = Math.min(1.25, avail / Math.max(1, maxLineW));
        headSize *= factor;
        ctx.font = `500 ${headSize}px "Rubik", sans-serif`;
      }

      const headLineH = headSize * 1.12;
      const totalHeadH = headLineH * headLines.length;
      const headLeft = metrics.titleRect.left + metrics.titleRect.l1Height * 0.02;
      const headCenterY = metrics.titleRect.top + metrics.titleRect.height * 0.34;
      const headStartY = headCenterY - totalHeadH * 0.5;

      headLines.forEach((line, idx) => {
        ctx.fillText(line, headLeft, headStartY + idx * headLineH);
      });

      const bodySize = metrics.tagRect.fontSize * 1.04;
      const bodyLineH = bodySize * 1.5;
      ctx.font = `500 ${bodySize}px "Rubik", sans-serif`;

      const rawBodyLines = [
        'Every wire you snap solves live nodal voltage',
        'across 400 breadboard ties and ATmega328P pins.',
        'Flash real compiled machine code in your browser,',
        'and probe live PWM signals without any install.',
      ];

      let finalBodyLines: string[] = rawBodyLines;
      if (metrics.isPortrait) {
        const words = rawBodyLines.join(' ').split(' ');
        const maxW = Math.max(180, metrics.tagRect.width);
        finalBodyLines = [];
        let cur = '';
        for (const word of words) {
          const test = cur ? `${cur} ${word}` : word;
          if (ctx.measureText(test).width > maxW && cur) {
            finalBodyLines.push(cur);
            cur = word;
          } else {
            cur = test;
          }
        }
        if (cur) finalBodyLines.push(cur);
      }

      finalBodyLines.forEach((line, idx) => {
        ctx.fillText(line, metrics.tagRect.left, metrics.tagRect.top + idx * bodyLineH);
      });

      gl.bindTexture(gl.TEXTURE_2D, revealTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, revealCanvas);
    };

    const scheduleRender = () => {
      const st = glStateRef.current;
      if (!st) return;
      if (st.rafId === null) {
        st.lastFrameSec = performance.now() / 1000;
        st.rafId = requestAnimationFrame(renderFrame);
      }
    };

    const renderFrame = (nowMs: number) => {
      const st = glStateRef.current;
      if (!st) return;
      st.rafId = null;

      if (!st.metrics) return;
      const now = nowMs / 1000;
      const dt = Math.min(0.05, Math.max(0.001, now - st.lastFrameSec));
      st.lastFrameSec = now;

      const { gl, metrics } = st;

      // 1. Smoothly animate live cursor head metaball (follows mouse smoothly like liquid ink!)
      const targetWeight = st.cursorActive ? 1.28 : 0.0;
      const weightLerp = Math.min(1, dt * (st.cursorActive ? 11 : 6));
      st.cursorWeight += (targetWeight - st.cursorWeight) * weightLerp;

      const posLerp = Math.min(1, dt * 16);
      st.cursorSmooth.x += (st.cursorTarget.x - st.cursorSmooth.x) * posLerp;
      st.cursorSmooth.y += (st.cursorTarget.y - st.cursorSmooth.y) * posLerp;

      // 2. Prune expired points & pack active instanced trail data
      let liveCount = 0;
      const nextPoints: TrailPoint[] = [];
      for (let i = 0; i < st.points.length; i++) {
        const p = st.points[i];
        const age = now - p.born;
        if (age >= TOTAL_LIFE) continue;

        let lifeScale = 1.0;
        if (age < GROW_DUR) {
          const k = Math.max(0, age / GROW_DUR);
          lifeScale = 1 - Math.pow(1 - k, 3);
        } else if (age > HOLD_END) {
          const k = Math.min(1, (age - HOLD_END) / SHRINK_DUR);
          lifeScale = 1 - k * k * (3 - 2 * k);
        }

        const effW = p.w * lifeScale;
        if (effW > 0.001) {
          st.instanceData[liveCount * 3] = p.x;
          st.instanceData[liveCount * 3 + 1] = p.y;
          st.instanceData[liveCount * 3 + 2] = effW;
          liveCount++;
        }
        nextPoints.push(p);
      }
      st.points = nextPoints;

      // 3. Corner blob intro ride-along offsets
      let blOffX = 0;
      let blOffY = 0;
      let brOffX = 0;
      let brOffY = 0;
      let introActive = false;

      if (!st.reducedMotion && st.introStartSec !== null) {
        const elapsed = now - st.introStartSec - 0.15;
        if (elapsed < 3.65) {
          introActive = true;
          const pBL = expoProgress(elapsed, 1.3, 3.6);
          const pBR = expoProgress(elapsed, 0.4, 1.3);
          blOffX = 13 * (1 - pBL);
          blOffY = -43 * (1 - pBL);
          brOffX = 0;
          brOffY = -19 * (1 - pBR);
        }
      }

      // 4. Pass 1: Render quarter-resolution additive metaball trail field
      gl.bindFramebuffer(gl.FRAMEBUFFER, st.trailFbo);
      gl.viewport(0, 0, st.trailW, st.trailH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      if (liveCount > 0) {
        gl.useProgram(st.trailProg);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);

        gl.uniform2f(gl.getUniformLocation(st.trailProg, 'uFrameOrigin'), metrics.ox, metrics.oy);
        gl.uniform1f(gl.getUniformLocation(st.trailProg, 'uScale'), metrics.s);
        gl.uniform2f(gl.getUniformLocation(st.trailProg, 'uViewport'), metrics.vw, metrics.vh);
        gl.uniform1f(gl.getUniformLocation(st.trailProg, 'uBrushR'), BRUSH_R);
        gl.uniform1f(gl.getUniformLocation(st.trailProg, 'uPackScale'), st.useFloatFbo ? 1.0 : 0.25);

        gl.bindVertexArray(st.trailVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, st.instanceBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.instanceData.subarray(0, liveCount * 3));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, liveCount);
      }

      // 5. Pass 2: Full-screen metaball iso-threshold + starfield + hidden reveal text
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(st.finalProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, st.blobTex);
      gl.uniform1i(gl.getUniformLocation(st.finalProg, 'uBlobTex'), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, st.trailTex);
      gl.uniform1i(gl.getUniformLocation(st.finalProg, 'uTrailTex'), 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, st.revealTex);
      gl.uniform1i(gl.getUniformLocation(st.finalProg, 'uRevealTex'), 2);

      gl.uniform2f(gl.getUniformLocation(st.finalProg, 'uViewport'), metrics.vw, metrics.vh);
      gl.uniform1f(gl.getUniformLocation(st.finalProg, 'uDpr'), metrics.dpr);
      gl.uniform2f(gl.getUniformLocation(st.finalProg, 'uFrameOrigin'), metrics.ox, metrics.oy);
      gl.uniform1f(gl.getUniformLocation(st.finalProg, 'uScale'), metrics.s);
      gl.uniform1f(gl.getUniformLocation(st.finalProg, 'uTopScale'), metrics.sT);
      gl.uniform1i(gl.getUniformLocation(st.finalProg, 'uPortrait'), metrics.isPortrait ? 1 : 0);
      gl.uniform2f(gl.getUniformLocation(st.finalProg, 'uBlobOff1'), blOffX, blOffY);
      gl.uniform2f(gl.getUniformLocation(st.finalProg, 'uBlobOff2'), brOffX, brOffY);
      gl.uniform3f(
        gl.getUniformLocation(st.finalProg, 'uCursorBlob'),
        st.cursorSmooth.x,
        st.cursorSmooth.y,
        st.cursorWeight,
      );
      gl.uniform1f(gl.getUniformLocation(st.finalProg, 'uBrushR'), BRUSH_R);
      gl.uniform1f(gl.getUniformLocation(st.finalProg, 'uUnpackScale'), st.useFloatFbo ? 1.0 : 4.0);

      gl.bindVertexArray(st.finalVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const headMoving =
        Math.abs(targetWeight - st.cursorWeight) > 0.004 ||
        Math.hypot(st.cursorTarget.x - st.cursorSmooth.x, st.cursorTarget.y - st.cursorSmooth.y) > 0.4;

      if (st.points.length > 0 || introActive || headMoving) {
        st.rafId = requestAnimationFrame(renderFrame);
      }
    };

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const gl = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        powerPreference: 'default',
      });

      if (!gl) {
        onWebGLUnavailable?.();
        return;
      }

      const extFloat = gl.getExtension('EXT_color_buffer_float');
      const useFloatFbo = Boolean(extFloat);
      gl.getExtension('OES_texture_float_linear');

      const trailProg = createProgram(gl, TRAIL_VS, TRAIL_FS);
      const finalProg = createProgram(gl, FINAL_VS, FINAL_FS);

      const quadVerts = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      const quadBuf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

      const instanceData = new Float32Array(MAX_POINTS * 3);
      const instanceBuf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      gl.bufferData(gl.ARRAY_BUFFER, instanceData.byteLength, gl.DYNAMIC_DRAW);

      const trailVao = gl.createVertexArray()!;
      gl.bindVertexArray(trailVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(1, 1);

      const finalVao = gl.createVertexArray()!;
      gl.bindVertexArray(finalVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const blobField = createCornerBlobFieldData();
      const blobTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, blobTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        blobField.width,
        blobField.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        blobField.data,
      );

      const revealCanvas = document.createElement('canvas');
      const revealTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, revealTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const trailTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, trailTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const trailFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, trailFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, trailTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      glStateRef.current = {
        gl,
        trailProg,
        finalProg,
        trailVao,
        finalVao,
        instanceBuf,
        instanceData,
        blobTex,
        revealTex,
        revealCanvas,
        trailFbo,
        trailTex,
        useFloatFbo,
        trailW: 1,
        trailH: 1,
        metrics: null,
        points: [],
        lastStrokePos: null,
        cursorTarget: { x: 720, y: 484 },
        cursorSmooth: { x: 720, y: 484 },
        cursorActive: false,
        cursorWeight: 0,
        lastFrameSec: performance.now() / 1000,
        introStartSec: null,
        reducedMotion: false,
        rafId: null,
      };

      return () => {
        const st = glStateRef.current;
        if (st && st.rafId !== null) cancelAnimationFrame(st.rafId);
        gl.deleteTexture(blobTex);
        gl.deleteTexture(revealTex);
        gl.deleteTexture(trailTex);
        gl.deleteFramebuffer(trailFbo);
        gl.deleteBuffer(quadBuf);
        gl.deleteBuffer(instanceBuf);
        gl.deleteVertexArray(trailVao);
        gl.deleteVertexArray(finalVao);
        gl.deleteProgram(trailProg);
        gl.deleteProgram(finalProg);
        glStateRef.current = null;
      };
    }, [onWebGLUnavailable]);

    useImperativeHandle(ref, () => ({
      updateLayout(metrics: HeroLayoutMetrics) {
        const st = glStateRef.current;
        const canvas = canvasRef.current;
        if (!st || !canvas) return;

        st.metrics = metrics;
        const gl = st.gl;
        const cw = Math.max(1, Math.floor(metrics.vw * metrics.dpr));
        const ch = Math.max(1, Math.floor(metrics.vh * metrics.dpr));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }

        const tw = Math.max(1, Math.floor(cw / 4));
        const th = Math.max(1, Math.floor(ch / 4));
        if (st.trailW !== tw || st.trailH !== th) {
          st.trailW = tw;
          st.trailH = th;
          gl.bindTexture(gl.TEXTURE_2D, st.trailTex);
          if (st.useFloatFbo) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.HALF_FLOAT, null);
          } else {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          }
        }

        drawRevealLayer(metrics);
        scheduleRender();
      },

      startIntro() {
        const st = glStateRef.current;
        if (!st) return;
        st.introStartSec = performance.now() / 1000;
        scheduleRender();
      },

      addPointerSample(clientX: number, clientY: number, isStart: boolean) {
        const st = glStateRef.current;
        if (!st || !st.metrics) return;

        const fx = (clientX - st.metrics.ox) / st.metrics.s;
        const fy = (clientY - st.metrics.oy) / st.metrics.s;
        const now = performance.now() / 1000;

        // Immediately bloom live cursor head above 0.5 threshold on first move (zero lag!)
        if (!st.cursorActive) {
          st.cursorSmooth.x = fx;
          st.cursorSmooth.y = fy;
          st.cursorWeight = Math.max(st.cursorWeight, 0.78);
        }
        st.cursorTarget.x = fx;
        st.cursorTarget.y = fy;
        st.cursorActive = true;

        if (isStart || !st.lastStrokePos) {
          st.points.push({ x: fx, y: fy, w: 1.05, born: now });
          st.lastStrokePos = { x: fx, y: fy };
        } else {
          const dx = fx - st.lastStrokePos.x;
          const dy = fy - st.lastStrokePos.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= STEP_DIST) {
            const steps = Math.floor(dist / STEP_DIST);
            const ux = dx / dist;
            const uy = dy / dist;
            for (let i = 1; i <= steps; i++) {
              const px = st.lastStrokePos.x + ux * STEP_DIST * i;
              const py = st.lastStrokePos.y + uy * STEP_DIST * i;
              st.points.push({ x: px, y: py, w: 0.44, born: now });
            }
            st.lastStrokePos = {
              x: st.lastStrokePos.x + ux * STEP_DIST * steps,
              y: st.lastStrokePos.y + uy * STEP_DIST * steps,
            };
          }
        }

        if (st.points.length > MAX_POINTS) {
          st.points.splice(0, st.points.length - MAX_POINTS);
        }

        if (st.rafId === null) {
          st.lastFrameSec = performance.now() / 1000;
          renderFrame(performance.now());
        } else {
          scheduleRender();
        }
      },

      setPointerActive(active: boolean) {
        const st = glStateRef.current;
        if (!st) return;
        st.cursorActive = active;
        scheduleRender();
      },

      resetStroke() {
        if (glStateRef.current) {
          glStateRef.current.lastStrokePos = null;
        }
      },

      setReducedMotion(reduced: boolean) {
        if (glStateRef.current) {
          stReducedMotionSafe(glStateRef.current, reduced);
          scheduleRender();
        }
      },
    }));

    return (
      <canvas
        ref={canvasRef}
        id="ink"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
        style={{ zIndex: 2 }}
      />
    );
  },
);

function stReducedMotionSafe(st: { reducedMotion: boolean }, reduced: boolean) {
  // Respect reduced-motion for auto load intro, while keeping interactive cursor ink working!
  st.reducedMotion = reduced;
}
