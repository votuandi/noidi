"""Kiểm thử luồng nhập video bài học (E01-US07)."""

from datetime import datetime, timezone
import json
import math
from pathlib import Path
import struct
import subprocess
import wave

import pytest
from typer.testing import CliRunner

from noidi_pipeline.lesson.approval import approve as approve_script
from noidi_pipeline.lesson.brief import load_brief
from noidi_pipeline.lesson.briefs import write_brief
from noidi_pipeline.lesson.cli import app
from noidi_pipeline.lesson.consent import save_consent
from noidi_pipeline.lesson.ffmpeg import probe_video_meta
from noidi_pipeline.lesson.package import PackageError, build_lesson
from noidi_pipeline.schema import validate_lesson


def _make_1080p_video(path: Path, duration_s: float = 2.0, fps: int = 24) -> Path:
    result = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-nostdin",
            "-y",
            "-f", "lavfi",
            "-i", f"color=c=blue:s=1920x1080:r={fps}:d={duration_s}",
            "-f", "lavfi",
            "-i", f"sine=frequency=440:sample_rate=24000:duration={duration_s}",
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "64k",
            "-shortest",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    return path


def _make_sine_wav(path: Path, duration_s: float = 2.0, sample_rate: int = 24000, freq: float = 440.0) -> Path:
    one_sec = bytearray()
    for i in range(sample_rate):
        val = int(12000 * math.sin(2.0 * math.pi * freq * i / sample_rate))
        one_sec.extend(struct.pack("<h", val))
    n_samples = int(duration_s * sample_rate)
    full_chunks, rem = divmod(n_samples, sample_rate)
    frames = bytes(one_sec) * full_chunks + bytes(one_sec[: rem * 2])
    with wave.open(str(path), "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(sample_rate)
        stream.writeframes(frames)
    return path


def _make_pdf(path: Path) -> Path:
    path.write_bytes(b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n")
    return path


def test_import_video_only_extracts_audio_and_transcodes_720p(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    root = tmp_path / "lessons"
    root.mkdir()
    src_video = _make_1080p_video(tmp_path / "Speaker Intro.mp4", duration_s=2.0)

    runner = CliRunner()
    res = runner.invoke(
        app,
        [
            "import",
            "--video",
            str(src_video),
            "--provider",
            "fake",
            "--root",
            str(root),
        ],
    )
    assert res.exit_code == 0, res.output
    assert "Video: H264" in res.output
    assert "Độ lệch A/V:" in res.output

    folder = root / "speaker-intro"
    m4a = folder / "audio/audio.m4a"
    mp4 = folder / "audio/video.mp4"
    assert m4a.is_file()
    assert mp4.is_file()
    assert not (folder / "audio/extracted.wav").exists()

    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    video = transcript["video"]
    assert video["file"] == "video.mp4"
    assert video["codec"] == "h264"
    assert video["width"] == 1280
    assert video["height"] == 720
    assert video["durationMs"] > 0
    assert video["avOffsetMs"] <= 40

    probed = probe_video_meta(mp4)
    assert probed["codec"] == "h264"
    assert probed["height"] <= 720
    assert probed["width"] <= 1280
    assert probed["avOffsetMs"] <= 40


def test_import_audio_and_video_together(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    root = tmp_path / "lessons"
    root.mkdir()
    wav = _make_sine_wav(tmp_path / "clean.wav", duration_s=2.0)
    src_video = _make_1080p_video(tmp_path / "clip.mp4", duration_s=2.0)

    runner = CliRunner()
    res = runner.invoke(
        app,
        [
            "import",
            str(wav),
            "--video",
            str(src_video),
            "--slug",
            "audio-plus-video",
            "--provider",
            "fake",
            "--root",
            str(root),
        ],
    )
    assert res.exit_code == 0, res.output
    folder = root / "audio-plus-video"
    assert (folder / "audio/audio.m4a").is_file()
    assert (folder / "audio/video.mp4").is_file()
    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    assert transcript["video"]["file"] == "video.mp4"
    assert transcript["video"]["codec"] == "h264"
    assert transcript["video"]["height"] <= 720


def test_import_requires_audio_or_video(tmp_path):
    root = tmp_path / "lessons"
    root.mkdir()
    runner = CliRunner()
    res = runner.invoke(app, ["import", "--slug", "empty", "--root", str(root)])
    assert res.exit_code == 2


def test_package_sets_media_video_and_rejects_missing_file(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    monkeypatch.setenv("NOIDI_LLM_FAKE", "1")

    root = tmp_path / "lessons"
    root.mkdir()
    src_video = _make_1080p_video(tmp_path / "standup.mp4", duration_s=36.0, fps=2)
    pdf = _make_pdf(tmp_path / "consent.pdf")
    raw_script = json.loads((Path(__file__).parent / "fixtures/lesson/script-b1-tests.json").read_text(encoding="utf-8"))
    slug = raw_script["id"]
    folder = root / slug
    folder.mkdir()

    write_brief(
        folder,
        {
            "topic": raw_script.get("topic", "workplace"),
            "title": raw_script.get("title", "Video Standup"),
            "situation": "Hội thoại quay video giọng thật.",
            "cefr": raw_script["cefr"],
            "speakers": raw_script["speakers"],
            "focus": [f["point"] if isinstance(f, dict) else f for f in raw_script.get("focus", ["final-s", "linking-cv"])],
        },
    )
    approved_script = approve_script(raw_script, "Admin", "fixture", datetime.now(timezone.utc))
    (folder / "script.json").write_text(json.dumps(approved_script, ensure_ascii=False), encoding="utf-8")

    runner = CliRunner()
    assert runner.invoke(
        app,
        ["import", "--video", str(src_video), "--script", str(folder / "script.json"), "--slug", slug, "--provider", "fake", "--root", str(root)],
    ).exit_code == 0
    assert runner.invoke(
        app,
        ["audio-approve", slug, "--by", "Admin", "--accept-warnings", "short test video", "--root", str(root)],
    ).exit_code == 0
    assert runner.invoke(app, ["annotate", slug, "--provider", "fake", "--root", str(root)]).exit_code == 0
    assert runner.invoke(app, ["annotate-approve", slug, "--by", "Admin", "--root", str(root)]).exit_code == 0
    assert runner.invoke(app, ["tests", slug, "--provider", "fake", "--root", str(root)]).exit_code == 0
    save_consent(folder, pdf, "Lan Nguyen", datetime.now(timezone.utc))

    brief = load_brief(folder)
    script = json.loads((folder / "script.json").read_text(encoding="utf-8"))
    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    annotations = json.loads((folder / "annotations.json").read_text(encoding="utf-8"))
    tests = json.loads((folder / "tests.json").read_text(encoding="utf-8"))

    lesson = build_lesson(folder, brief, script, transcript, annotations, tests, [])
    assert lesson["media"] == {"audio": "audio.m4a", "video": "video.mp4"}
    assert validate_lesson(lesson) == []

    # Xóa file video -> phải báo PackageError
    (folder / "audio/video.mp4").unlink()
    with pytest.raises(PackageError, match="video.mp4"):
        build_lesson(folder, brief, script, transcript, annotations, tests, [])
