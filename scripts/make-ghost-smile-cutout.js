const fs = require('fs');
const { PNG } = require('pngjs');

const input = '/Users/yoonhwan/스크린샷/스크린샷 2026-04-13 오후 1.15.49.png';
const output = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-smile-outline.png';

function inside(x, y, w, h) {
  return x >= 0 && y >= 0 && x < w && y < h;
}

function isBgPixel(r, g, b) {
  const whiteish = r > 235 && g > 235 && b > 235;
  const darkBorder = r < 60 && g < 60 && b < 60;
  return whiteish || darkBorder;
}

fs.createReadStream(input)
  .pipe(new PNG())
  .on('parsed', function () {
    const w = this.width;
    const h = this.height;
    const data = this.data;
    const visited = new Uint8Array(w * h);
    const queue = [];

    function tryPush(x, y) {
      if (!inside(x, y, w, h)) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      const i = idx * 4;
      if (data[i + 3] === 0) return;
      if (!isBgPixel(data[i], data[i + 1], data[i + 2])) return;
      visited[idx] = 1;
      queue.push(idx);
    }

    for (let x = 0; x < w; x++) {
      tryPush(x, 0);
      tryPush(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      tryPush(0, y);
      tryPush(w - 1, y);
    }

    while (queue.length) {
      const idx = queue.shift();
      const x = idx % w;
      const y = Math.floor(idx / w);
      const i = idx * 4;
      data[i + 3] = 0;
      tryPush(x + 1, y);
      tryPush(x - 1, y);
      tryPush(x, y + 1);
      tryPush(x, y - 1);
    }

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3] > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    const pad = 6;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad);
    maxY = Math.min(h - 1, maxY + pad);

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const crop = new PNG({ width: cropW, height: cropH });
    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        const si = ((minY + y) * w + (minX + x)) * 4;
        const di = (y * cropW + x) * 4;
        crop.data[di] = data[si];
        crop.data[di + 1] = data[si + 1];
        crop.data[di + 2] = data[si + 2];
        crop.data[di + 3] = data[si + 3];
      }
    }

    const outSize = 256;
    const out = new PNG({ width: outSize, height: outSize });
    const scale = Math.min((outSize * 0.95) / cropW, (outSize * 0.95) / cropH);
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
    console.log(JSON.stringify({ output, cropW, cropH }));
  });
