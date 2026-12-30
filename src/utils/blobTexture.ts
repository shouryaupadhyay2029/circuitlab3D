/**
 * Generates the exact 1024 x 680 RGB Gaussian-blurred corner-blob metaball field texture
 * matching the Abyssal hero brief (Section 6a):
 *  - R channel = Top-Left organic ink blob (behind logo, reaching x ≈ 411, y ≈ 235 in 1440x968 frame)
 *  - G channel = Bottom-Left organic ink blob (behind spiral inductor coil)
 *  - B channel = Bottom-Right organic ink blob (behind ultrasonic sensor-bot)
 * Each channel is binary-masked and separable-Gaussian-blurred (sigma = 10px at 1024w)
 * so the 0.5 level reproduces the razor-crisp organic silhouette AND fuses like liquid metaballs
 * when cursor trail strokes approach!
 */

const W = 1024;
const H = 680;
const SIGMA = 10;

function buildGaussianKernel(sigma: number): Float32Array {
  const radius = Math.ceil(sigma * 3);
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = v;
    sum += v;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  return kernel;
}

function blurChannel(src: Float32Array, w: number, h: number, kernel: Float32Array): Float32Array {
  const radius = (kernel.length - 1) >> 1;
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  // Horizontal pass (CLAMP_TO_EDGE)
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        acc += src[row + sx] * kernel[k + radius];
      }
      tmp[row + x] = acc;
    }
  }

  // Vertical pass (CLAMP_TO_EDGE)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        acc += tmp[sy * w + x] * kernel[k + radius];
      }
      dst[y * w + x] = acc;
    }
  }
  return dst;
}

function rasterizeShape(drawFn: (ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number) => void): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#FFFFFF';

  const sx = (frameX: number) => (frameX / 1440) * W;
  const sy = (frameY: number) => (frameY / 968) * H;
  drawFn(ctx, sx, sy);

  const img = ctx.getImageData(0, 0, W, H).data;
  const mask = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    mask[i] = img[i * 4] / 255;
  }
  return mask;
}

export function createCornerBlobFieldData(): { data: Uint8Array; width: number; height: number } {
  const kernel = buildGaussianKernel(SIGMA);

  // R: Top-Left Blob (reaches x ≈ 411 at top, curves gracefully down-left to y ≈ 235 at left edge)
  const maskTL = rasterizeShape((ctx, sx, sy) => {
    ctx.beginPath();
    ctx.moveTo(sx(-40), sy(-40));
    ctx.lineTo(sx(435), sy(-40));
    ctx.bezierCurveTo(sx(420), sy(78), sx(318), sy(126), sx(216), sy(142));
    ctx.bezierCurveTo(sx(128), sy(156), sx(118), sy(236), sx(-40), sy(238));
    ctx.closePath();
    ctx.fill();
  });

  // G: Bottom-Left Blob (organic rolling crest behind coiled inductor in lower-left)
  const maskBL = rasterizeShape((ctx, sx, sy) => {
    ctx.beginPath();
    ctx.moveTo(sx(-40), sy(742));
    ctx.bezierCurveTo(sx(95), sy(724), sx(202), sy(712), sx(284), sy(768));
    ctx.bezierCurveTo(sx(356), sy(818), sx(356), sy(915), sx(412), sy(1010));
    ctx.lineTo(sx(-40), sy(1010));
    ctx.closePath();
    ctx.fill();
  });

  // B: Bottom-Right Blob (sweeps up smoothly behind ultrasonic sensor-bot on lower-right)
  const maskBR = rasterizeShape((ctx, sx, sy) => {
    ctx.beginPath();
    ctx.moveTo(sx(964), sy(1010));
    ctx.bezierCurveTo(sx(968), sy(888), sx(1024), sy(772), sx(1124), sy(726));
    ctx.bezierCurveTo(sx(1224), sy(680), sx(1334), sy(705), sx(1490), sy(678));
    ctx.lineTo(sx(1490), sy(1010));
    ctx.closePath();
    ctx.fill();
  });

  const blurR = blurChannel(maskTL, W, H, kernel);
  const blurG = blurChannel(maskBL, W, H, kernel);
  const blurB = blurChannel(maskBR, W, H, kernel);

  const rgba = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = Math.round(Math.max(0, Math.min(1, blurR[i])) * 255);
    rgba[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, blurG[i])) * 255);
    rgba[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, blurB[i])) * 255);
    rgba[i * 4 + 3] = 255;
  }

  return { data: rgba, width: W, height: H };
}
