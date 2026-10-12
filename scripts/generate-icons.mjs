import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const value of buffer) crc = crcTable[(crc ^ value) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function draw(size, inset) {
  const pixels = Buffer.alloc(size * size * 4);
  const ink = [24, 24, 27];
  const blue = [0, 136, 255];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      pixels[offset] = 255;
      pixels[offset + 1] = 255;
      pixels[offset + 2] = 255;
      pixels[offset + 3] = 255;
    }
  }
  const left = Math.round(size * (0.28 + inset));
  const right = Math.round(size * (0.72 - inset));
  const top = Math.round(size * (0.18 + inset));
  const bottom = Math.round(size * (0.78 - inset));
  fillRound(pixels, size, left, top, right, bottom, Math.round(size * 0.06), ink);
  const line = (yRatio, widthRatio) => {
    const y = Math.round(top + (bottom - top) * yRatio);
    const x0 = left + Math.round(size * 0.06);
    const x1 = x0 + Math.round((right - left) * widthRatio);
    for (let yOffset = 0; yOffset < Math.max(2, Math.round(size * 0.025)); yOffset += 1) {
      for (let x = x0; x < x1; x += 1) set(pixels, size, x, y + yOffset, [255, 255, 255]);
    }
  };
  line(0.22, 0.62);
  line(0.4, 0.4);
  line(0.58, 0.62);
  const radius = Math.round(size * 0.045);
  fillCircle(pixels, size, right - radius, top + radius * 1.4, radius, blue);
  return pixels;
}

function set(pixels, size, x, y, rgb) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const offset = (y * size + x) * 4;
  pixels[offset] = rgb[0];
  pixels[offset + 1] = rgb[1];
  pixels[offset + 2] = rgb[2];
  pixels[offset + 3] = 255;
}

function fillRound(pixels, size, left, top, right, bottom, radius, rgb) {
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const dx = x < left + radius ? left + radius - x : x > right - radius ? x - (right - radius) : 0;
      const dy = y < top + radius ? top + radius - y : y > bottom - radius ? y - (bottom - radius) : 0;
      if (dx * dx + dy * dy <= radius * radius) set(pixels, size, x, y, rgb);
    }
  }
}

function fillCircle(pixels, size, cx, cy, radius, rgb) {
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) set(pixels, size, x, y, rgb);
    }
  }
}

writeFileSync("public/icon-192.png", png(192, draw(192, 0)));
writeFileSync("public/icon-512.png", png(512, draw(512, 0)));
writeFileSync("public/apple-touch-icon.png", png(180, draw(180, 0)));
writeFileSync("public/icon-maskable-512.png", png(512, draw(512, 0.1)));
console.log("icons written");
