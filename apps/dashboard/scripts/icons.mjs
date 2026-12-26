// Draws the Second Brain OS mark (cyan ring + glowing core on near-black) as PNGs. No dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
mkdirSync(out, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

function png(size, { maskable = false, rounded = true } = {}) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const c = size / 2;
  const scale = maskable ? 0.62 : 0.8; // maskable: keep the mark inside the 80% safe zone
  const ringR = (size / 2) * scale * 0.78;
  const ringW = Math.max(1.5, size * 0.035);
  const coreR = (size / 2) * scale * 0.3;
  const corner = rounded && !maskable ? size * 0.22 : 0;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      const d = Math.hypot(px - c, py - c);
      // background #03050b with a faint blue radial wash
      let r = 3, g = 5, b = 11;
      const wash = Math.max(0, 1 - d / (size * 0.55));
      r += 10 * wash; g += 22 * wash; b += 52 * wash;
      // outer ticks ring (subtle)
      const ring = Math.max(0, 1 - Math.abs(d - ringR) / ringW);
      // core glow
      const glow = Math.exp(-((d / coreR) ** 2) * 1.4);
      const core = Math.max(0, Math.min(1, coreR * 0.55 - d + 0.5));
      r = r + (79 - r) * ring + 61 * glow * 0.9 + (220 - r) * core;
      g = g + (227 - g) * ring + 123 * glow * 0.9 + (250 - g) * core;
      b = b + (255 - b) * ring + 255 * glow * 0.9 + (255 - b) * core;
      // rounded-corner alpha for the non-maskable icon
      let a = 255;
      if (corner) {
        const dx = Math.max(corner - px, px - (size - corner), 0);
        const dy = Math.max(corner - py, py - (size - corner), 0);
        const dd = Math.hypot(dx, dy);
        a = Math.round(255 * Math.max(0, Math.min(1, corner - dd + 0.5)));
      }
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = Math.min(255, r); raw[i + 1] = Math.min(255, g); raw[i + 2] = Math.min(255, b); raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

writeFileSync(join(out, 'icon-192.png'), png(192));
writeFileSync(join(out, 'icon-512.png'), png(512));
writeFileSync(join(out, 'maskable-512.png'), png(512, { maskable: true }));
writeFileSync(join(out, 'apple-touch-icon.png'), png(180, { rounded: false }));
writeFileSync(join(out, 'favicon-32.png'), png(32));
console.log('icons written');
