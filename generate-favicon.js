/* 生成站点图标：多尺寸 favicon.ico（BMP DIB）与 64x64 favicon.png */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const OUT_DIR = __dirname;
const SIZES = [16, 32, 48];

const STOPS = [
  { t: 0.0, c: [255, 46, 147] },
  { t: 0.35, c: [123, 47, 247] },
  { t: 0.7, c: [0, 201, 255] },
  { t: 1.0, c: [36, 240, 142] }
];

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

function gradient(u, v) {
  const t = clamp(u * 0.55 + v * 0.45, 0, 1);
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i].t) {
      const a = STOPS[i - 1], b = STOPS[i];
      const k = (t - a.t) / (b.t - a.t);
      return [0, 1, 2].map((j) => Math.round(a.c[j] + (b.c[j] - a.c[j]) * k));
    }
  }
  return STOPS[STOPS.length - 1].c;
}

function insideRoundedRect(u, v) {
  const r = 0.22, m = 0.03;
  const qx = Math.abs(u - 0.5) - (0.5 - m - r);
  const qy = Math.abs(v - 0.5) - (0.5 - m - r);
  const dist = Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2) + Math.min(Math.max(qx, qy), 0) - r;
  return dist <= 0;
}

function insideH(u, v) {
  const left = u >= 0.27 && u <= 0.39 && v >= 0.24 && v <= 0.76;
  const right = u >= 0.61 && u <= 0.73 && v >= 0.24 && v <= 0.76;
  const bar = u >= 0.34 && u <= 0.66 && v >= 0.45 && v <= 0.56;
  return left || right || bar;
}

// 4x4 超采样，返回 RGBA 像素数组
function renderRGBA(size) {
  const out = new Uint8Array(size * size * 4);
  const sub = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cov = 0, hCov = 0, r = 0, g = 0, b = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const u = (x + (sx + 0.5) / sub) / size;
          const v = (y + (sy + 0.5) / sub) / size;
          if (!insideRoundedRect(u, v)) continue;
          cov++;
          const c = gradient(u, v);
          if (insideH(u, v)) { hCov++; r += 255; g += 255; b += 255; }
          else { r += c[0]; g += c[1]; b += c[2]; }
        }
      }
      const i = (y * size + x) * 4;
      if (cov === 0) { out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0; continue; }
      out[i] = Math.round(r / cov);
      out[i + 1] = Math.round(g / cov);
      out[i + 2] = Math.round(b / cov);
      out[i + 3] = Math.round((cov / (sub * sub)) * 255);
    }
  }
  return out;
}

function buildDib(size, rgba) {
  const rowBytes = size * 4;
  const maskRowBytes = Math.ceil(size / 32) * 4;
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(0, 16);
  header.writeUInt32LE(rowBytes + maskRowBytes * size, 20);

  const xor = Buffer.alloc(rowBytes * size);
  const andMask = Buffer.alloc(maskRowBytes * size);

  for (let y = 0; y < size; y++) {
    const srcRow = (size - 1 - y) * size * 4; // 自下而上
    const dstRow = y * rowBytes;
    for (let x = 0; x < size; x++) {
      const s = srcRow + x * 4;
      const d = dstRow + x * 4;
      xor[d] = rgba[s + 2];     // B
      xor[d + 1] = rgba[s + 1]; // G
      xor[d + 2] = rgba[s];     // R
      xor[d + 3] = rgba[s + 3]; // A
      if (rgba[s + 3] < 128) {
        andMask[y * maskRowBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return Buffer.concat([header, xor, andMask]);
}

function buildIco(dibs) {
  const count = dibs.length;
  const dir = Buffer.alloc(6 + count * 16);
  dir.writeUInt16LE(0, 0);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(count, 4);
  let offset = dir.length;
  dibs.forEach((item, i) => {
    const o = 6 + i * 16;
    dir[o] = item.size === 256 ? 0 : item.size;
    dir[o + 1] = item.size === 256 ? 0 : item.size;
    dir[o + 2] = 0;
    dir[o + 3] = 0;
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(item.data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += item.data.length;
  });
  return Buffer.concat([dir, ...dibs.map((d) => d.data)]);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function buildPng(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * size * 4, size * 4)
      .copy(raw, y * (size * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

const dibs = SIZES.map((size) => ({ size, data: buildDib(size, renderRGBA(size)) }));
fs.writeFileSync(path.join(OUT_DIR, "favicon.ico"), buildIco(dibs));
fs.writeFileSync(path.join(OUT_DIR, "favicon.png"), buildPng(64, renderRGBA(64)));
console.log("Generated favicon.ico (" + SIZES.join("/") + ") and favicon.png (64x64)");
