// Regression test for "the knight shrinks when attacking":
// every sheet must draw the character at the same size and on the same baseline.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { CONFIG, SHEETS, SHEET_FRAMES, LAYERS, ARENA_LAYERS, layersFor } from '../../src/logic.js';

const { width: FW, height: FH, baseline } = CONFIG.frame;
const load = n => PNG.sync.read(readFileSync(new URL(`../../assets/${n}.png`, import.meta.url)));

function measure(png, i) {
  let head = 0, bottomDark = -1;
  for (let y = 0; y < FH; y++) for (let x = i * FW; x < (i + 1) * FW; x++) {
    const o = (y * png.width + x) * 4, [r, g, b, a] = png.data.subarray(o, o + 4);
    if (a < 200) continue;
    if (r > 200 && g > 185 && b > 185) head++;          // pale head + antennae
    if (r + g + b < 200) bottomDark = Math.max(bottomDark, y); // dark legs/outline
  }
  return { head, bottomDark };
}

const sheets = Object.fromEntries(SHEETS.map(n => [n, load(n)]));
const ref = measure(sheets.idle, 0);

describe.each(SHEETS)('sheet %s', n => {
  const png = sheets[n];
  it('has its frames of the configured size with transparency', () => {
    expect(png.width).toBe(FW * SHEET_FRAMES[n]);
    expect(png.height).toBe(FH);
    expect(png.data[3]).toBe(0); // top-left pixel is transparent (green screen removed)
  });
  it('has no green-screen pixels left', () => {
    let green = 0;
    for (let o = 0; o < png.data.length; o += 4) {
      const [r, g, b, a] = png.data.subarray(o, o + 4);
      if (a > 128 && g > 180 && r < 100 && b < 100) green++;
    }
    expect(green).toBe(0);
  });
  it('draws the character at the same scale as idle (frame 0, ±8% size)', () => {
    const m = measure(png, 0);
    const ratio = Math.sqrt(m.head / ref.head);
    expect(ratio).toBeGreaterThan(0.92);
    expect(ratio).toBeLessThan(1.08);
  });
  it('puts the feet on the shared baseline (lowest point over the frames)', () => {
    const low = Math.max(...Array.from({ length: SHEET_FRAMES[n] }, (_, i) => measure(png, i).bottomDark));
    expect(Math.abs(low - baseline)).toBeLessThanOrEqual(6);
  });
});

// Width/height from a WebP header (VP8, VP8L or VP8X).
function webpSize(buf) {
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
  return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
}
const webp = p => webpSize(readFileSync(new URL(`../../${p}`, import.meta.url)));

describe('parallax art files', () => {
  it.each(LAYERS.map(l => [l.key, l]))('%s file has the size the layer is drawn at', (_, l) => {
    expect(webp(l.file)).toEqual([l.width, l.height]);
  });
  const arenas = Object.keys(ARENA_LAYERS).flatMap(id => layersFor(id).filter(l => l.tex !== l.key).map(l => [`${id} ${l.key}`, l]));
  it.each(arenas)('%s arena file has the size the layer is drawn at', (_, l) => {
    expect(webp(l.file)).toEqual([l.width, l.height]);
  });
});
