import assert from "node:assert/strict";
import test from "node:test";
import { parseTranscriptionOutput, transcribeLinkMedia } from "./link-transcribe.mjs";

function encode(segments) {
  return Buffer.from(JSON.stringify(segments), "utf8");
}

test("accepts UTF-8 transcript segments with timestamps in seconds", () => {
  const transcript = [
    { start: 0, end: 1.25, text: "  这一段测试转录。 " },
    { start: 1.25, end: 2.5, text: "English speech." },
  ];
  assert.deepEqual(parseTranscriptionOutput(encode(transcript)), [
    { start: 0, end: 1.25, text: "这一段测试转录。" },
    { start: 1.25, end: 2.5, text: "English speech." },
  ]);
});

test("represents silence as an empty transcript", () => {
  assert.deepEqual(parseTranscriptionOutput(encode([])), []);
});

test("rejects malformed, out-of-range, or unordered worker output", () => {
  const invalid = [
    Buffer.from("{}", "utf8"),
    Buffer.from([0xff]),
    encode([{ start: 0, end: null, text: "missing time" }]),
    encode([{ start: 1, end: 1, text: "zero duration" }]),
    encode([{ start: -1, end: 2, text: "negative start" }]),
    encode([{ start: 1, end: 601, text: "beyond the audio cap" }]),
    encode([{ start: 0, end: 1, text: " " }]),
    encode([
      { start: 3, end: 4, text: "later" },
      { start: 2, end: 3, text: "earlier" },
    ]),
  ];
  for (const payload of invalid) {
    assert.throws(() => parseTranscriptionOutput(payload), { code: "TRANSCRIPTION_INVALID_OUTPUT" });
  }
});

test("checks incoming media and caller cancellation before starting the worker", async () => {
  await assert.rejects(transcribeLinkMedia("https://example.com/audio"), { code: "TRANSCRIPTION_INVALID_MEDIA" });
  await assert.rejects(transcribeLinkMedia(Buffer.alloc(32 * 1024 * 1024 + 1)), { code: "TRANSCRIPTION_MEDIA_LIMIT" });
  await assert.rejects(transcribeLinkMedia(Buffer.from("media"), { signal: AbortSignal.abort() }), {
    name: "AbortError",
  });
});
