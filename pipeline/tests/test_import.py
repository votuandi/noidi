"""Kiểm thử luồng nhập bài từ audio thu thật (E01-US06)."""

from datetime import datetime, timezone
import json
import math
from pathlib import Path
import struct
import wave

import pytest
from typer.testing import CliRunner

from noidi_pipeline.lesson.asr import resolve_asr_provider
from noidi_pipeline.lesson.audio import AudioError, audio_state
from noidi_pipeline.lesson.brief import load_brief
from noidi_pipeline.lesson.cli import app
from noidi_pipeline.lesson.consent import check_consent, save_consent
from noidi_pipeline.lesson.package import PackageError, build_lesson
from noidi_pipeline.lesson.transcript_edit import apply_transcript_edits
from noidi_pipeline.schema import validate_lesson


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


def test_resolve_asr_provider_fail_closed(monkeypatch):
    monkeypatch.delenv("NOIDI_ASR_FAKE", raising=False)
    with pytest.raises(AudioError, match="NOIDI_ASR_FAKE=1"):
        resolve_asr_provider("fake")

    monkeypatch.setenv("NOIDI_ASR_FAKE", "0")
    with pytest.raises(AudioError, match="NOIDI_ASR_FAKE=1"):
        resolve_asr_provider("fake")

    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    assert resolve_asr_provider("fake") == "fake"
    assert resolve_asr_provider(None) == "whisperx"


def test_import_with_script(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    root = tmp_path / "lessons"
    root.mkdir()
    wav = _make_sine_wav(tmp_path / "recording.wav", duration_s=3.0)
    pdf = _make_pdf(tmp_path / "consent.pdf")
    script_src = Path(__file__).parent / "fixtures/lesson/script-b1-tests.json"

    runner = CliRunner()
    result = runner.invoke(
        app,
        [
            "import",
            str(wav),
            "--script",
            str(script_src),
            "--slug",
            "recorded-with-script",
            "--consent",
            str(pdf),
            "--speaker",
            "Lan Nguyen",
            "--provider",
            "fake",
            "--root",
            str(root),
        ],
    )
    assert result.exit_code == 0, result.output
    assert "Từ độ tin cậy thấp" in result.output

    folder = root / "recorded-with-script"
    assert (folder / "audio/audio.m4a").is_file()
    assert (folder / "audio/transcript.json").is_file()
    assert (folder / "script.json").is_file()
    assert (folder / "brief.yaml").is_file()

    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    assert transcript["source"] == "original-recorded"
    assert isinstance(transcript["scriptSha256"], str)
    assert transcript["lowConfidenceThreshold"] == 0.7
    assert transcript["lowConfidenceCount"] >= 2

    ok, record, err = check_consent(folder)
    assert ok and err is None and record["speakerName"] == "Lan Nguyen"

    # CLI consent-check passes
    chk = runner.invoke(app, ["consent-check", "recorded-with-script", "--root", str(root), "--json"])
    assert chk.exit_code == 0, chk.output
    assert json.loads(chk.output)["ok"] is True


def test_import_free_speech(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    root = tmp_path / "lessons"
    root.mkdir()
    wav = _make_sine_wav(tmp_path / "Daily Standup!.wav", duration_s=2.5)
    pdf = _make_pdf(tmp_path / "consent.pdf")

    runner = CliRunner()
    result = runner.invoke(
        app,
        [
            "import",
            str(wav),
            "--consent",
            str(pdf),
            "--speaker",
            "Minh Tran",
            "--provider",
            "fake",
            "--root",
            str(root),
        ],
    )
    assert result.exit_code == 0, result.output
    folder = root / "daily-standup"
    assert folder.is_dir()
    assert not (folder / "script.json").exists()
    assert (folder / "brief.yaml").is_file()

    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    assert transcript["source"] == "original-recorded"
    assert transcript["scriptSha256"] is None
    assert transcript["lowConfidenceCount"] >= 2
    assert audio_state(folder, None) == "draft"

    # Duyệt audio không cần script.json
    approve_res = runner.invoke(
        app,
        [
            "audio-approve",
            "daily-standup",
            "--by",
            "Admin",
            "--accept-warnings",
            "Bản thu ngắn mẫu",
            "--root",
            str(root),
            "--json",
        ],
    )
    assert approve_res.exit_code == 0, approve_res.output
    assert audio_state(folder, None) == "approved"


def test_transcript_edit_recorded_add_remove_words_and_speaker(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    root = tmp_path / "lessons"
    root.mkdir()
    wav = _make_sine_wav(tmp_path / "free.wav", duration_s=2.5)
    runner = CliRunner()
    res = runner.invoke(app, ["import", str(wav), "--slug", "edit-rec", "--provider", "fake", "--root", str(root)])
    assert res.exit_code == 0, res.output
    folder = root / "edit-rec"

    # Duyệt trước rồi sửa để kiểm hạ về draft
    res_app = runner.invoke(
        app,
        ["audio-approve", "edit-rec", "--by", "Admin", "--accept-warnings", "OK", "--root", str(root)],
    )
    assert res_app.exit_code == 0, res_app.output

    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    assert transcript["status"] == "approved"
    old_low = transcript["lowConfidenceCount"]
    line0 = transcript["lines"][0]
    s0, e0 = line0["startMs"], line0["endMs"]
    mid = (s0 + e0) // 2

    # Thêm/bớt từ (còn 2 từ) + đổi speaker thành B
    edited = apply_transcript_edits(
        transcript,
        {
            "createdAt": transcript["createdAt"],
            "segments": [
                {
                    "id": line0["id"],
                    "speaker": "B",
                    "text": "Good morning!",
                    "words": [
                        {"t": "Good", "s": s0, "e": mid},
                        {"t": "morning", "s": mid, "e": e0},
                    ],
                }
            ],
        },
    )
    assert edited["status"] == "draft"
    assert "approval" not in edited
    assert edited["lines"][0]["speaker"] == "B"
    assert len(edited["lines"][0]["words"]) == 2
    assert edited["lowConfidenceCount"] <= old_low
    # Từ đã sửa không còn trường c (đã được kiểm tra tay)
    assert "c" not in edited["lines"][0]["words"][0]

    # Từ chối timestamp chồng chéo / ngược
    with pytest.raises(ValueError, match="đầu phải trước cuối"):
        apply_transcript_edits(
            transcript,
            {
                "createdAt": transcript["createdAt"],
                "segments": [
                    {
                        "id": line0["id"],
                        "text": "Good morning!",
                        "words": [
                            {"t": "Good", "s": mid, "e": mid},
                            {"t": "morning", "s": mid, "e": e0},
                        ],
                    }
                ],
            },
        )


def test_full_chain_and_consent_gate(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_ASR_FAKE", "1")
    monkeypatch.setenv("NOIDI_LLM_FAKE", "1")
    from noidi_pipeline.lesson.approval import approve as approve_script
    from noidi_pipeline.lesson.briefs import write_brief

    root = tmp_path / "lessons"
    root.mkdir()
    wav = _make_sine_wav(tmp_path / "chain.wav", duration_s=36.0)
    pdf = _make_pdf(tmp_path / "consent.pdf")
    raw_script = json.loads((Path(__file__).parent / "fixtures/lesson/script-b1-tests.json").read_text(encoding="utf-8"))
    slug = raw_script["id"]
    folder = root / slug
    folder.mkdir()

    # Chuẩn bị brief.yaml và script.json đã duyệt khớp nhau
    write_brief(
        folder,
        {
            "topic": raw_script.get("topic", "workplace"),
            "title": raw_script.get("title", "Recorded Standup"),
            "situation": "Hội thoại thu âm giọng thật theo kịch bản đã duyệt.",
            "cefr": raw_script["cefr"],
            "speakers": raw_script["speakers"],
            "focus": [f["point"] if isinstance(f, dict) else f for f in raw_script.get("focus", ["final-s", "linking-cv"])],
        },
    )
    approved_script = approve_script(raw_script, "Admin", "fixture", datetime.now(timezone.utc))
    (folder / "script.json").write_text(json.dumps(approved_script, ensure_ascii=False), encoding="utf-8")

    runner = CliRunner()
    # 1. Import audio thu thật gắn với kịch bản đã duyệt (chưa kèm consent)
    res = runner.invoke(
        app,
        [
            "import",
            str(wav),
            "--script",
            str(folder / "script.json"),
            "--slug",
            slug,
            "--provider",
            "fake",
            "--root",
            str(root),
        ],
    )
    assert res.exit_code == 0, res.output

    # 2. Approve audio
    res = runner.invoke(
        app,
        ["audio-approve", slug, "--by", "Admin", "--accept-warnings", "test audio", "--root", str(root)],
    )
    assert res.exit_code == 0, res.output

    # 3. Annotate (fake) + Approve
    res = runner.invoke(app, ["annotate", slug, "--provider", "fake", "--root", str(root)])
    assert res.exit_code == 0, res.output
    res = runner.invoke(app, ["annotate-approve", slug, "--by", "Admin", "--root", str(root)])
    assert res.exit_code == 0, res.output

    # 4. Tests (fake)
    res = runner.invoke(app, ["tests", slug, "--provider", "fake", "--root", str(root)])
    assert res.exit_code == 0, res.output

    # 5. Đóng gói khi THIẾU file đồng ý -> phải bị chặn
    brief = load_brief(folder)
    script = json.loads((folder / "script.json").read_text(encoding="utf-8"))
    transcript = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
    annotations = json.loads((folder / "annotations.json").read_text(encoding="utf-8"))
    tests = json.loads((folder / "tests.json").read_text(encoding="utf-8"))

    with pytest.raises(PackageError, match="đồng ý"):
        build_lesson(folder, brief, script, transcript, annotations, tests, [])

    # 6. Lưu file đồng ý nhưng giả mạo sửa 1 byte -> sai sha256 -> vẫn bị chặn
    save_consent(folder, pdf, "Lan Nguyen", datetime.now(timezone.utc))
    consent_file = folder / "consent/consent.pdf"
    consent_file.write_bytes(consent_file.read_bytes() + b"tampered")
    with pytest.raises(PackageError, match="sha256"):
        build_lesson(folder, brief, script, transcript, annotations, tests, [])

    # 7. Lưu lại file đồng ý hợp lệ -> đóng gói thành công & đạt JSON Schema
    save_consent(folder, pdf, "Lan Nguyen", datetime.now(timezone.utc))
    pack = runner.invoke(app, ["package", slug, "--root", str(root), "--json", "--no-write"])
    assert pack.exit_code == 0, pack.output
    lesson = json.loads(pack.output)["lesson"]
    assert lesson["source"] == "original-recorded"
    assert lesson["license"] == "consent"
    assert validate_lesson(lesson) == []
