// Knight and boss art files: sizes from the WebP headers. The pixel checks on the knight
// sheets (same scale, same baseline, no green) decode the images, so they run in the
// browser: tests/e2e/game.spec.js "knight sheets ...".
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CONFIG, SHEETS, SHEET_FRAMES, LAYERS, ARENA_LAYERS, layersFor } from '../../src/logic.js';

const { width: FW, height: FH } = CONFIG.frame;

// Width/height from a WebP header (VP8, VP8L or VP8X).
function webpSize(buf) {
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
  return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
}
const webp = p => webpSize(readFileSync(new URL(`../../${p}`, import.meta.url)));

describe('knight sheet files', () => {
  it.each(SHEETS)('%s.webp has its frames of the configured size', n => {
    expect(webp(`assets/${n}.webp`)).toEqual([FW * SHEET_FRAMES[n], FH]);
  });
});

describe('parallax art files', () => {
  it.each(LAYERS.map(l => [l.key, l]))('%s file has the size the layer is drawn at', (_, l) => {
    expect(webp(l.file)).toEqual([l.width, l.height]);
  });
  const arenas = Object.keys(ARENA_LAYERS).flatMap(id => layersFor(id).filter(l => l.tex !== l.key).map(l => [`${id} ${l.key}`, l]));
  it.each(arenas)('%s arena file has the size the layer is drawn at', (_, l) => {
    expect(webp(l.file)).toEqual([l.width, l.height]);
  });
});
