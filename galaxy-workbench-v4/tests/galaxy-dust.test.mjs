import assert from "node:assert/strict";
import { test } from "node:test";
import * as density from "../galaxy-density.mjs";

test("dust-only textures preserve every alpha byte and include the adjacent filtered rows", () => {
  assert.equal(typeof density.buildGalaxyDust, "function");
  const dimensions = [28, 32, 24];
  const samples = new Uint8Array(8 * 7 * 4);
  for (let i = 0; i < samples.length; i += 4) {
    samples[i] = 55 + i % 180;
    samples[i + 1] = 30 + i % 120;
    samples[i + 2] = 45 + i % 82;
    samples[i + 3] = 255;
  }
  for (const reference of [null, { width: 8, height: 7, data: samples }]) {
    const volume = density.buildGalaxyDensity({ dimensions, reference });
    const dust = density.buildGalaxyDust({ dimensions, reference });
    const expected = volume.data.filter((_, i) => (i & 3) === 3);
    assert.deepEqual(dust.data, expected);
    assert.equal(dust.data.length, dimensions.reduce((a, b) => a * b));
    let first = Infinity, last = -Infinity;
    const [nx, ny] = dimensions;
    for (let i = 0; i < dust.data.length; i++) {
      if (!dust.data[i]) continue;
      const y = Math.floor(i / nx) % ny;
      first = Math.min(first, y);
      last = Math.max(last, y);
    }
    const center = y => ((y + .5) / ny * 2 - 1) * density.galaxyBounds[1];
    assert.ok(dust.range[0] <= center(first - 1));
    assert.ok(dust.range[1] >= center(last + 1));
    assert.ok(dust.range[1] - dust.range[0] < 12, "Conservative bounds still exclude empty layers");
  }

  const dark = { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) };
  const empty = density.buildGalaxyDust({ dimensions, reference: dark });
  assert.ok(empty.data.every(value => value === 0));
  assert.ok(empty.range[0] > empty.range[1]);
});
