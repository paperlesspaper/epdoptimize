import test from "node:test";
import assert from "node:assert/strict";
import {
  aitjcizeSpectra6Palette,
  applyImageDataAdjustments,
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
      const { ditherOptions } = suggest(source, aitjcizeSpectra6Palette);
      applyImageDataAdjustments(source, { ...ditherOptions, palette: aitjcizeSpectra6Palette });
      const offset = (20 * source.width + 40) * 4;
      const [r, g, b] = source.data.subarray(offset, offset + 3);
      assert.ok(accent[0] > accent[2] ? r > Math.max(g, b) + 30 : b > Math.max(r, g) + 30);
    }
  });

  test(`${strategy} retains monochrome restoration for a faded gray source`, () => {
    const scan = raster((x, y) => {
      const gray = 185 + Math.round(18 * Math.sin(x / 4) * Math.cos(y / 8));
      return [gray, gray, gray];
    });
    const { ditherOptions } = suggest(scan, aitjcizeSpectra6Palette);
    assert.equal(ditherOptions.processingPreset, "restore");
    assert.equal(ditherOptions.toneMapping.saturation, -1);
  });

  test(`${strategy} respects a grayscale target even with a colored logo`, () => {
    for (const palette of [["#000", "#fff"], ["#000", "#555", "#aaa", "#fff"]]) {
      const { ditherOptions } = suggest(sign([180, 28, 41]), palette);
      assert.equal(ditherOptions.toneMapping.saturation, -1);
    }
  });
}
