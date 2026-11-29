"""Transcribe bounded local media from stdin and emit timed segments as UTF-8 JSON."""

import io
import json
import math
import os
from pathlib import Path
import sys

MAX_MEDIA_BYTES = 32 * 1024 * 1024
MAX_MEDIA_SECONDS = 600
SAMPLE_RATE = 16_000
PCM_SAMPLE_BYTES = 2
MAX_SAMPLES = MAX_MEDIA_SECONDS * SAMPLE_RATE
MAX_SEGMENTS = 1_000
REQUIRED_MODEL_FILES = ("config.json", "model.bin", "tokenizer.json", "vocabulary.txt")

INVALID_MEDIA = 10
DURATION_LIMIT = 11
UNAVAILABLE = 12
FAILED = 13


class MediaDurationLimit(ValueError):
    pass


def reject_external_media(_url, _flags, _options):
    raise OSError("External media references are disabled.")


def resample_audio(container, av):
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    for frame in container.decode(audio=0):
        yield from resampler.resample(frame)
    yield from resampler.resample(None)


def decode_audio(media, av, np):
    pcm = io.BytesIO()
    options = {
        "format_whitelist": "aac,flac,matroska,mov,mp3,ogg,wav,webm",
        "protocol_whitelist": "pipe",
    }
    with av.open(io.BytesIO(media), container_options=options, io_open=reject_external_media) as container:
        if container.duration is not None and container.duration > MAX_MEDIA_SECONDS * av.time_base:
            raise MediaDurationLimit
        if not container.streams.audio:
            return np.empty(0, dtype=np.float32)

        origin = container.start_time / av.time_base if container.start_time is not None else None
        decoded_samples = 0
        for frame in resample_audio(container, av):
            decoded_samples += frame.samples
            if decoded_samples > MAX_SAMPLES:
                raise MediaDurationLimit

            # Keep the timestamps on the media timeline, including leading silence and gaps.
            timestamp = frame.time
            if origin is None and timestamp is not None:
                origin = timestamp
            position = pcm.tell()
            if timestamp is not None:
                position = round((timestamp - origin) * SAMPLE_RATE) * PCM_SAMPLE_BYTES
            frame_end = position + frame.samples * PCM_SAMPLE_BYTES
            if frame_end > MAX_SAMPLES * PCM_SAMPLE_BYTES:
                raise MediaDurationLimit
            if frame_end <= pcm.tell():
                continue

            gap = position - pcm.tell()
            if gap > 0:
                pcm.write(bytes(gap))
            pcm.write(frame.to_ndarray().tobytes()[max(0, -gap):])

    samples = np.frombuffer(pcm.getbuffer(), dtype=np.int16).astype(np.float32)
    samples *= 1.0 / 32768
    return samples


def transcribe(model, samples):
    duration = len(samples) / SAMPLE_RATE
    segments, _info = model.transcribe(
        samples,
        beam_size=3,
        temperature=0.0,
        condition_on_previous_text=False,
        vad_filter=False,  # Whisper's built-in no-speech detection is sufficient here.
    )
    result = []
    for segment in segments:
        start, end = float(segment.start), float(segment.end)
        text = segment.text.strip()
        if not text or not math.isfinite(start) or not math.isfinite(end):
            continue
        start, end = max(0, start), min(duration, end)
        if end > start:
            result.append({"start": start, "end": end, "text": text})
        if len(result) > MAX_SEGMENTS:
            raise ValueError("Too many transcript segments")
    return result


def main():
    if len(sys.argv) != 2:
        return UNAVAILABLE
    model_path = Path(sys.argv[1])
    if not model_path.is_absolute() or not all((model_path / name).is_file() for name in REQUIRED_MODEL_FILES):
        return UNAVAILABLE

    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    try:
        import av
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError:
        return UNAVAILABLE

    av.logging.set_level(av.logging.PANIC)
    media = sys.stdin.buffer.read(MAX_MEDIA_BYTES + 1)
    if not media or len(media) > MAX_MEDIA_BYTES:
        return INVALID_MEDIA

    try:
        samples = decode_audio(media, av, np)
    except MediaDurationLimit:
        return DURATION_LIMIT
    except (av.FFmpegError, OSError, ValueError):
        return INVALID_MEDIA
    del media
    if not np.any(samples):
        print("[]")
        return 0

    try:
        model = WhisperModel(
            str(model_path),
            device="cpu",
            compute_type="int8",
            cpu_threads=min(4, os.cpu_count() or 1),
            num_workers=1,
            local_files_only=True,
        )
    except (OSError, RuntimeError, ValueError):
        return UNAVAILABLE
    try:
        result = transcribe(model, samples)
        print(json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
    except (OSError, RuntimeError, ValueError):
        return FAILED
    return 0


if __name__ == "__main__":
    sys.exit(main())
