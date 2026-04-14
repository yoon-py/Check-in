const fs = require('fs');
const { PNG } = require('pngjs');

const input = '/Users/yoonhwan/스크린샷/유령 .png';
const output = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-angry-cutout.png';
const outSize = 256;
const targetBox = { w: 209, h: 215 };

function inside(x, y, w, h) {
  return x >= 0 && y >= 0 && x < w && y < h;
}

function isRedish(r, g, b) {
  return r > 180 && r - g > 55 && r - b > 45;
}

function isPinkish(r, g, b) {
  return r > 200 && g > 120 && b > 120 && r - g > 30;
}

fs.createReadStream(input)
  .pipe(new PNG())
  .on('parsed', function () {
    const w = this.width;
    const h = this.height;
    const d = this.data;
    const keep = new Uint8Array(w * h);
    const visited = new Uint8Array(w * h);
    const queue = [];

    function canTraverse(x, y) {
      if (!inside(x, y, w, h)) return false;
      const idx = y * w + x;
      const i = idx * 4;
      if (visited[idx] || d[i + 3] === 0) return false;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      return !isRedish(r, g, b) && !isPinkish(r, g, b);
    }

    function push(x, y) {
      if (!canTraverse(x, y)) return;
      const idx = y * w + x;
      visited[idx] = 1;
      queue.push(idx);
    }

    push(Math.floor(w / 2), Math.floor(h / 2));

    while (queue.length) {
      const idx = queue.shift();
      keep[idx] = 1;
      const x = idx % w;
      const y = Math.floor(idx / w);
      push(x + 1, y);
      push(x - 1, y);
      push(x, y + 1);
      push(x, y - 1);
    }

    for (let idx = 0; idx < w * h; idx++) {
      if (!keep[idx]) d[idx * 4 + 3] = 0;
    }

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] === 0) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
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

    for (let idx = 0; idx < outSize * outSize; idx++) {
      const i = idx * 4;
      if (out.data[i + 3] === 0) continue;
      const r = out.data[i];
      const g = out.data[i + 1];
      const b = out.data[i + 2];
      if (isRedish(r, g, b) || isPinkish(r, g, b)) {
        out.data[i] = 0;
        out.data[i + 1] = 0;
        out.data[i + 2] = 0;
        out.data[i + 3] = 0;
      }
    }

    out.pack().pipe(fs.createWriteStream(output));
    console.log(JSON.stringify({ output, cropW, cropH, drawW, drawH }));
  });
