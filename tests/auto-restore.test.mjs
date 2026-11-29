import test from "node:test";
import assert from "node:assert/strict";
import {
  aitjcizeSpectra6Palette,
  applyImageDataAdjustments,
  getProcessingPreset,
  suggestLayeredProcessingOptions,
  suggestProcessingOptions,
} from "../dist/index.mjs";

function raster(pixel) {
  const width = 160;
  const height = 160;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([...pixel(x, y), 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

function sign(accent) {
  return raster((x, y) => {
    if (y >= 18 && y < 28 && x >= 35 && x < 74) return accent;
    if (y >= 94 && y < 101 && x >= 55 && x < 105 && x % 6 < 2) return [55, 55, 55];
    return [255, 255, 255];
  });
}

for (const [strategy, suggest] of [
  ["legacy", suggestProcessingOptions],
  ["layered", suggestLayeredProcessingOptions],
]) {
  test(`${strategy} retains red and blue signage accents on white`, () => {
    for (const accent of [[180, 28, 41], [52, 80, 177]]) {
      const source = sign(accent);
      const { ditherOptions, scores } = suggest(source, aitjcizeSpectra6Palette);
      assert.notEqual(ditherOptions.processingPreset, "restore");
      assert.equal(scores.restore, 0);
      applyImageDataAdjustments(source, { ...ditherOptions, palette: aitjcizeSpectra6Palette });
      const offset = (20 * source.width + 40) * 4;
      const [r, g, b] = source.data.subarray(offset, offset + 3);
      assert.ok(accent[0] > accent[2] ? r > Math.max(g, b) + 30 : b > Math.max(r, g) + 30);
    }
  });

  test(`${strategy} uses balanced processing for a low-contrast photograph`, () => {
    const scan = raster((x, y) => {
      const gray = 145 + Math.round(24 * Math.sin(x / 7) * Math.cos(y / 8));
      const grain = (x * 41 + y * 37) % 21;
      return [gray + grain, gray + grain, gray + (x + y) % 20];
    });
    const { imageKind, ditherOptions, scores } = suggest(scan, aitjcizeSpectra6Palette);
    assert.equal(imageKind, "lowContrastPhoto");
    assert.equal(ditherOptions.processingPreset, "balanced");
    assert.equal(scores.restore, 0);
    assert.notEqual(ditherOptions.dynamicRangeCompression?.mode, "auto");
  });
}

test("saved configurations can still request Restore explicitly", () => {
  assert.equal(getProcessingPreset("restore").name, "restore");
});
