const fs = require('fs');
const { PNG } = require('pngjs');

const input = '/Users/yoonhwan/스크린샷/유령 베타.png';
const output = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-beta-cutout.png';
const targetBox = { w: 209, h: 215 };

function inside(x, y, w, h) {
  return x >= 0 && y >= 0 && x < w && y < h;
}
function isWhiteish(r, g, b) {
  return r > 238 && g > 238 && b > 238;
}
function isGreenish(r, g, b) {
  return g > 120 && g - r > 25 && g - b > 15;
}
function isDark(r, g, b) {
  return r < 80 && g < 80 && b < 80;
}

fs.createReadStream(input)
  .pipe(new PNG())
  .on('parsed', function () {
    const w = this.width;
    const h = this.height;
    const d = this.data;

    const visitedBg = new Uint8Array(w * h);
    const q = [];

    function tryPushWhiteBg(x, y) {
      if (!inside(x, y, w, h)) return;
      const idx = y * w + x;
      if (visitedBg[idx]) return;
      const i = idx * 4;
      if (d[i + 3] === 0) return;
      if (!isWhiteish(d[i], d[i + 1], d[i + 2])) return;
      visitedBg[idx] = 1;
      q.push(idx);
    }

    for (let x = 0; x < w; x++) { tryPushWhiteBg(x, 0); tryPushWhiteBg(x, h - 1); }
    for (let y = 0; y < h; y++) { tryPushWhiteBg(0, y); tryPushWhiteBg(w - 1, y); }

    while (q.length) {
      const idx = q.shift();
      const x = idx % w;
      const y = Math.floor(idx / w);
      const i = idx * 4;
      d[i + 3] = 0;
      tryPushWhiteBg(x + 1, y); tryPushWhiteBg(x - 1, y); tryPushWhiteBg(x, y + 1); tryPushWhiteBg(x, y - 1);
    }

    const greenMask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const i = idx * 4;
        if (d[i + 3] === 0) continue;
        if (isGreenish(d[i], d[i + 1], d[i + 2])) greenMask[idx] = 1;
      }
    }

    const visitedGreen = new Uint8Array(w * h);
    let largestGreen = [];
    for (let i = 0; i < w * h; i++) {
      if (!greenMask[i] || visitedGreen[i]) continue;
      const stack = [i];
      const pixels = [];
      visitedGreen[i] = 1;
      while (stack.length) {
        const cur = stack.pop();
        pixels.push(cur);
        const x = cur % w;
        const y = Math.floor(cur / w);
        const neighbors = [[x+1,y],[x-1,y],[x,y+1],[x,y-1]];
        for (const [nx, ny] of neighbors) {
          if (!inside(nx, ny, w, h)) continue;
          const nidx = ny * w + nx;
          if (!greenMask[nidx] || visitedGreen[nidx]) continue;
          visitedGreen[nidx] = 1;
          stack.push(nidx);
        }
      }
      if (pixels.length > largestGreen.length) largestGreen = pixels;
    }

    for (const idx of largestGreen) {
      d[idx * 4 + 3] = 0;
    }

    // Normalize remaining colors: body pure white, facial details pure black.
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (d[p + 3] === 0) continue;
      const r = d[p], g = d[p + 1], b = d[p + 2];
      if (isDark(r, g, b)) {
        d[p] = 17; d[p + 1] = 17; d[p + 2] = 17; d[p + 3] = 255;
      } else {
        d[p] = 255; d[p + 1] = 255; d[p + 2] = 255; d[p + 3] = 255;
      }
    }

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        if (d[p + 3] > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const crop = new PNG({ width: cropW, height: cropH });
    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        const si = ((minY + y) * w + (minX + x)) * 4;
        const di = (y * cropW + x) * 4;
        crop.data[di] = d[si];
        crop.data[di + 1] = d[si + 1];
        crop.data[di + 2] = d[si + 2];
        crop.data[di + 3] = d[si + 3];
      }
    }

    const outSize = 256;
    const out = new PNG({ width: outSize, height: outSize });
    const scale = Math.min(targetBox.w / cropW, targetBox.h / cropH);
    const drawW = Math.round(cropW * scale);
    const drawH = Math.round(cropH * scale);
    const offsetX = Math.round((outSize - drawW) / 2);
    const offsetY = Math.round((outSize - drawH) / 2);

    for (let y = 0; y < drawH; y++) {
      for (let x = 0; x < drawW; x++) {
        const srcX = Math.min(cropW - 1, Math.floor(x / scale));
        const srcY = Math.min(cropH - 1, Math.floor(y / scale));
        const si = (srcY * cropW + srcX) * 4;
        const di = ((offsetY + y) * outSize + (offsetX + x)) * 4;
        out.data[di] = crop.data[si];
        out.data[di + 1] = crop.data[si + 1];
        out.data[di + 2] = crop.data[si + 2];
        out.data[di + 3] = crop.data[si + 3];
      }
    }

    out.pack().pipe(fs.createWriteStream(output));
    console.log(JSON.stringify({ output, cropW, cropH, drawW, drawH, greenRemoved: largestGreen.length }));
  });
