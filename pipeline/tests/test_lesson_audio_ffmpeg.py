import json
import os
import shutil
import subprocess
import sys
from array import array
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path

import pytest

from noidi_pipeline.lesson.ffmpeg import encode_m4a, measure, normalize, require_ffmpeg, write_wav
from noidi_pipeline.lesson.tts_fake import FakeTts
from noidi_pipeline.lesson.audio import speech_wpm
from noidi_pipeline.lesson.audio_workflow import generate_audio

pytestmark = pytest.mark.skipif(
    shutil.which("ffmpeg") is None and os.environ.get("NOIDI_REQUIRE_FFMPEG") != "1", reason="Cần ffmpeg trên PATH")


def probe(path):
    result = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                            capture_output=True, text=True, encoding="utf-8", errors="replace", check=False)
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


def test_normalize_encode(tmp_path):
    require_ffmpeg()
    clip = FakeTts().synthesize("This is a predictable signal for testing audio loudness. " * 5, "en-US-AvaNeural", 0)
    raw, wav, m4a = [tmp_path / name for name in ("raw.wav", "audio.wav", "audio.m4a")]
    write_wav(raw, clip.pcm, clip.sample_rate)
    normalize(raw, wav, clip.sample_rate)
    lufs, peak = measure(wav)
    assert abs(lufs + 16) <= 1
    assert peak < -1
    encode_m4a(wav, m4a)
    stream = probe(m4a)["streams"][0]
    assert stream["codec_name"] == "aac"
    assert stream["channels"] == 1


def test_24_lines_no_accumulated_drift(tmp_path):
    script = json.loads((Path(__file__).parent / "fixtures/lesson/script-b1-dialogue.json").read_text(encoding="utf-8"))
    original = script["lines"]
    script["lines"] = [dict(deepcopy(original[i % len(original)]), id=f"s{i + 1}") for i in range(24)]
    voices = {s["id"]: "en-US-AvaNeural" for s in script["speakers"]}
    transcript = generate_audio(tmp_path, script, FakeTts(), provider="fake", voices=voices,
        rate_pct=0, turn_pause_ms=600, run_id="drift", now=lambda: datetime.now(timezone.utc))
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", "-i", str(tmp_path / "audio/audio.m4a"),
        "-f", "s16le", "-ac", "1", "-ar", "24000", "-"], capture_output=True, check=False)
    assert result.returncode == 0
    samples = array("h")
    samples.frombytes(result.stdout)
    if sys.byteorder != "little":
        samples.byteswap()
    onsets, silent = [], 8
    for i in range(0, len(samples), 120):
        active = max(abs(x) for x in samples[i:i + 120]) > 1000
        if active:
            if silent >= 8:
                onsets.append(i / 24)
            silent = 0
        else:
            silent += 1
    words = [w for line in transcript["lines"] for w in line["words"]]
    assert len(onsets) == len(words)
    assert all(abs(onset - word["s"]) < 100 for onset, word in zip(onsets, words))
    assert abs(onsets[-1] - words[-1]["s"]) < 100
    # Bắt cả lệch hằng số (quên bù cắt lặng/độ trễ AAC), không chỉ lệch cộng dồn.
    assert max(abs(onset - word["s"]) for onset, word in zip(onsets, words)) < 30
    pauses = transcript["durationMs"] - transcript["speechMs"]
    assert transcript["wpm"] == speech_wpm(len(words), transcript["durationMs"], pauses)
    assert abs(float(probe(tmp_path / "audio/audio.wav")["format"]["duration"]) * 1000 - transcript["durationMs"]) <= 50
    for before, after in zip(transcript["lines"], transcript["lines"][1:]):
        expected = 600 if before["speaker"] != after["speaker"] else 250
        assert abs(after["startMs"] - before["endMs"] - expected) <= 1
    assert {p.name for p in (tmp_path / "audio").iterdir()} == {"audio.wav", "audio.m4a", "transcript.json"}
