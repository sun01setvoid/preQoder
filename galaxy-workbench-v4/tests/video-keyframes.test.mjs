import assert from "node:assert/strict";
import { test } from "node:test";
import { createKeyframePicker } from "../video-keyframes.mjs";

const width = 96;
const height = 54;

function picture(base, overlay = false) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const insideText = overlay && x >= 47 && x < 71 && y >= 25 && y < 33 && (x + y % 2) % 4 === 0;
      rgba.fill(insideText ? 253 : base, index, index + 3);
      rgba[index + 3] = 255;
    }
  }
  return rgba;
}

test("finds a localized text change even when it exists for one decoded frame", () => {
  const picker = createKeyframePicker(width, height, 10);
  const base = picture(36);
  for (const time of [0, 1, 2, 3.09]) picker.observe(time, base);
  picker.observe(3.125, picture(36, true));
  picker.observe(3.159, base);
  picker.observe(7, base);
  assert.ok(picker.finish().includes(3.125));
});

test("detects a full-frame scene cut and skips an entirely static run", () => {
  const picker = createKeyframePicker(width, height, 5);
  const left = picture(20);
  const right = picture(164);
  picker.observe(0, left);
  picker.observe(0.25, left);
  assert.deepEqual(picker.finish(), []);
  picker.observe(0.75, right);
  picker.observe(1, right);
  assert.deepEqual(picker.finish(), [0.75]);
});

test("limits event OCR work while retaining changes from the end of a busy video", () => {
  const picker = createKeyframePicker(width, height, 90);
  const base = picture(16);
  const overlay = picture(16, true);
  for (let index = 0; index < 90; index++) {
    picker.observe(index + .1, base);
    picker.observe(index + .15, overlay);
  }
  const times = picker.finish();
  assert.ok(times.length > 18 && times.length <= 42);
  assert.equal(new Set(times).size, times.length);
  assert.ok(times.some(time => time < 5));
  assert.ok(times.some(time => time > 85));
});
