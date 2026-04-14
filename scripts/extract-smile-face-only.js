const fs = require('fs');
const { PNG } = require('pngjs');

const input = '/Users/yoonhwan/스크린샷/스크린샷 2026-04-13 오후 1.15.49.png';
const output = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-smile-face-only.png';
const targetBox = { w: 209, h: 215 };

function inside(x, y, w, h) {
  return x >= 0 && y >= 0 && x < w && y < h;
}
function isWhiteish(r, g, b) {
  return r > 235 && g > 235 && b > 235;
}
function isDarkish(r, g, b) {
  return r < 120 && g < 120 && b < 120;
}

fs.createReadStream(input)
  .pipe(new PNG())
  .on('parsed', function () {
    const w = this.width;
    const h = this.height;
    const d = this.data;

    // 1) Remove page background and outer black frame connected to edges.
    const visitedBg = new Uint8Array(w * h);
    const q = [];

    function tryPushBg(x, y) {
      if (!inside(x, y, w, h)) return;
      const idx = y * w + x;
      if (visitedBg[idx]) return;
      const i = idx * 4;
      if (d[i + 3] === 0) return;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (!(isWhiteish(r, g, b) || isDarkish(r, g, b))) return;
      visitedBg[idx] = 1;
      q.push(idx);
    }

    for (let x = 0; x < w; x++) { tryPushBg(x, 0); tryPushBg(x, h - 1); }
    for (let y = 0; y < h; y++) { tryPushBg(0, y); tryPushBg(w - 1, y); }

    while (q.length) {
      const idx = q.shift();
      const x = idx % w;
      const y = Math.floor(idx / w);
      const i = idx * 4;
      d[i + 3] = 0;
      tryPushBg(x + 1, y); tryPushBg(x - 1, y); tryPushBg(x, y + 1); tryPushBg(x, y - 1);
    }

    // 2) Find all dark connected components still inside the ghost.
    const darkMask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const i = idx * 4;
        if (d[i + 3] === 0) continue;
        if (isDarkish(d[i], d[i + 1], d[i + 2])) darkMask[idx] = 1;
      }
    }

    const visitedDark = new Uint8Array(w * h);
    const comps = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (!darkMask[idx] || visitedDark[idx]) continue;
        const stack = [idx];
        const pixels = [];
        visitedDark[idx] = 1;
        while (stack.length) {
          const cur = stack.pop();
          pixels.push(cur);
          const cx = cur % w;
          const cy = Math.floor(cur / w);
          const neighbors = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
          for (const [nx, ny] of neighbors) {
            if (!inside(nx, ny, w, h)) continue;
            const nidx = ny * w + nx;
            if (!darkMask[nidx] || visitedDark[nidx]) continue;
            visitedDark[nidx] = 1;
            stack.push(nidx);
          }
        }
        comps.push(pixels);
      }
    }

    comps.sort((a, b) => b.length - a.length);

    const keepDark = new Uint8Array(w * h);
    for (let ci = 1; ci < comps.length; ci++) {
      for (const idx of comps[ci]) keepDark[idx] = 1;
    }

    for (let idx = 0; idx < w * h; idx++) {
      const i = idx * 4;
      if (d[i + 3] === 0) continue;
      if (keepDark[idx]) {
        d[i] = 17; d[i + 1] = 17; d[i + 2] = 17; d[i + 3] = 255;
      } else {
        d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = 255;
      }
    }

    // 3) Crop foreground tightly.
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

    // 4) Normalize size to match yellow ghost visual size.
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
    console.log(JSON.stringify({ output, darkComponents: comps.map(c => c.length).slice(0, 5), cropW, cropH, drawW, drawH }));
  });
