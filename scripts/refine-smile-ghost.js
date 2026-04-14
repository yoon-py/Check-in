const fs = require('fs');
const { PNG } = require('pngjs');

const input = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-smile-outline.png';
const output = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-smile-clean.png';
const targetBox = { w: 209, h: 215 };

function inside(x, y, w, h) {
  return x >= 0 && y >= 0 && x < w && y < h;
}

fs.createReadStream(input)
  .pipe(new PNG())
  .on('parsed', function () {
    const w = this.width;
    const h = this.height;
    const d = this.data;

    const dark = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] === 0) continue;
        if (d[i] < 70 && d[i + 1] < 70 && d[i + 2] < 70) dark[y * w + x] = 1;
      }
    }

    const visited = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (!dark[idx] || visited[idx]) continue;

        const stack = [idx];
        const pixels = [];
        let touchesTransparency = false;
        visited[idx] = 1;

        while (stack.length) {
          const cur = stack.pop();
          pixels.push(cur);
          const cx = cur % w;
          const cy = Math.floor(cur / w);

          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              const ny = cy + dy;
              if (!inside(nx, ny, w, h)) {
                touchesTransparency = true;
                continue;
              }
              const nidx = ny * w + nx;
              const ni = nidx * 4;
              if (d[ni + 3] === 0) {
                touchesTransparency = true;
              }
              if (dark[nidx] && !visited[nidx]) {
                visited[nidx] = 1;
                stack.push(nidx);
              }
            }
          }
        }

        if (touchesTransparency) {
          for (const p of pixels) {
            d[p * 4 + 3] = 0;
          }
        }
      }
    }

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] > 0) {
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
    console.log(JSON.stringify({ output, cropW, cropH, drawW, drawH }));
  });
