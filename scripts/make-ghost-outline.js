const fs = require('fs');
const { PNG } = require('pngjs');

const input = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-cutout.png';
const output = '/Users/yoonhwan/workspace/Check-in/assets/images/ghost-button-outline.png';

function inside(x, y, w, h) {
  return x >= 0 && y >= 0 && x < w && y < h;
}

fs.createReadStream(input)
  .pipe(new PNG())
  .on('parsed', function () {
    const w = this.width;
    const h = this.height;
    const body = new Uint8Array(w * h);
    const dark = new Uint8Array(w * h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const i = idx * 4;
        const r = this.data[i];
        const g = this.data[i + 1];
        const b = this.data[i + 2];
        const a = this.data[i + 3];
        if (a === 0) continue;
        if (r > 220 && g > 220 && b > 220) body[idx] = 1;
        if (r < 60 && g < 60 && b < 60) dark[idx] = 1;
      }
    }

    const outline = new Uint8Array(w * h);
    const outerR = 4;
    const innerR = 1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let nearBody = false;
        let fullyInside = true;

        for (let dy = -outerR; dy <= outerR && !nearBody; dy++) {
          for (let dx = -outerR; dx <= outerR; dx++) {
            if (dx * dx + dy * dy > outerR * outerR) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (!inside(nx, ny, w, h)) continue;
            if (body[ny * w + nx]) {
              nearBody = true;
              break;
            }
          }
        }

        for (let dy = -innerR; dy <= innerR && fullyInside; dy++) {
          for (let dx = -innerR; dx <= innerR; dx++) {
            if (dx * dx + dy * dy > innerR * innerR) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (!inside(nx, ny, w, h) || !body[ny * w + nx]) {
              fullyInside = false;
              break;
            }
          }
        }

        const idx = y * w + x;
        if (nearBody && !fullyInside) outline[idx] = 1;
      }
    }

    const out = new PNG({ width: w, height: h });

    for (let i = 0; i < outline.length; i++) {
      const p = i * 4;
      if (outline[i]) {
        out.data[p] = 255;
        out.data[p + 1] = 255;
        out.data[p + 2] = 255;
        out.data[p + 3] = 255;
      }
      if (dark[i]) {
        out.data[p] = 17;
        out.data[p + 1] = 17;
        out.data[p + 2] = 17;
        out.data[p + 3] = 255;
      }
    }

    out.pack().pipe(fs.createWriteStream(output));
    console.log(JSON.stringify({ output }));
  });
