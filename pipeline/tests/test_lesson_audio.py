import json
from datetime import datetime, timezone

import pytest
import typer

from noidi_pipeline.lesson import audio
from noidi_pipeline.lesson.approval import content_hash
from noidi_pipeline.lesson.brief import load_yaml_data
from noidi_pipeline.lesson.tts import Boundary, Clip


@pytest.mark.parametrize("text,tokens", [
    ("I'm ready, aren’t you?", ["I'm", "ready", "aren't", "you"]),
    ("sign-up", ["sign-up"]), ("sign-up", ["sign", "up"]),
    ("3 PRs & 2 bugs", ["3", "PRs", "&", "2", "bugs"]),
])
def test_align(text, tokens):
    result = audio.align_words("s1", text, [Boundary(t, i * 100, i * 100 + 80) for i, t in enumerate(tokens)])
    assert len(result) == len([t for t in tokens if t != "&"])
    assert all(word in text for word, _, _ in result)


@pytest.mark.parametrize("tokens,message", [(["I'm"], "bỏ sót"), (["foreign"], "không khớp"), ([], "không trả")])
def test_align_errors(tokens, message):
    with pytest.raises(audio.AudioError, match=message):
        audio.align_words("s1", "I'm ready", [Boundary(t, 0, 100) for t in tokens])


def test_assemble_samples():
    lines = [{"id": f"s{i + 1}", "speaker": speaker, "text": "Hi"} for i, speaker in enumerate("AAB")]
    clips = [Clip(b"\0\0" * 24000, 24000, [Boundary("Hi", 2400, 7200)]) for _ in lines]
    pcm, result, pauses = audio.assemble(lines, clips, [[("Hi", 2400, 7200)]] * 3,
        turn_pause_ms=400, sentence_pause_ms=250, trim_lead_ms=50, trim_tail_ms=150)
    assert pauses == (250 + 400) * 24
    assert len(pcm) // 2 == (400 * 3 + 250 + 400) * 24
    assert [(r["startMs"], r["endMs"], r["words"][0]["s"], r["words"][0]["e"]) for r in result] == [
        (0, 400, 50, 250), (650, 1050, 700, 900), (1450, 1850, 1500, 1700)]
    with pytest.raises(audio.AudioError, match="tần số"):
        audio.assemble(lines[:2], [clips[0], Clip(clips[0].pcm, 22050, clips[0].words)], [[("Hi", 2400, 7200)]] * 2,
            turn_pause_ms=400, sentence_pause_ms=250, trim_lead_ms=50, trim_tail_ms=150)


def test_wpm_warnings():
    thresholds = load_yaml_data("thresholds.yaml")
    assert audio.speech_wpm(140, 64000, 4000) == 140
    args = dict(cefr="B1", duration_ms=64000, wpm=140, lufs=-16, true_peak=-2, thresholds=thresholds)
    assert audio.audio_warnings(**args) == []
    assert {w["code"] for w in audio.audio_warnings(**dict(args, duration_ms=1000, wpm=500, lufs=-10, true_peak=0))} == {"wpm", "duration", "lufs", "peak"}


def test_hash_shared_with_typescript():
    assert content_hash({"provider": "fake", "lufs": -16.1, "voices": {"A": "en-IN-NeerjaNeural"}, "status": "draft"}) == "b7284c55316e8243442f7b4d2d7975c0bf37184ed62b800c21e0291d49fce910"


def write_transcript(folder, script, **extra):
    (folder / "audio").mkdir(exist_ok=True)
    (folder / "audio/audio.m4a").write_bytes(b"audio")
    transcript = dict(lines=[], scriptSha256=content_hash(script), status="draft", warnings=[], **extra)
    (folder / "audio/transcript.json").write_text(json.dumps(transcript), encoding="utf-8")
    return transcript


def test_audio_states_and_approval(tmp_path, monkeypatch):
    script = {"lines": []}
    now = datetime.now(timezone.utc)
    assert audio.audio_state(tmp_path, script) == "missing"
    with pytest.raises(audio.AudioError, match="Chưa có audio"):
        audio.approve_audio(tmp_path, script, "reviewer", None, now)
    write_transcript(tmp_path, script)
    assert audio.audio_state(tmp_path, script) == "draft"
    monkeypatch.setattr(audio, "gate_or_exit", lambda _: script)
    with pytest.raises(typer.Exit) as error:
        audio.audio_gate_or_exit(tmp_path)
    assert error.value.exit_code == 3
    with pytest.raises(audio.AudioError, match="để trống"):
        audio.approve_audio(tmp_path, script, " ", None, now)
    approved = audio.approve_audio(tmp_path, script, "reviewer", None, now)
    assert audio.audio_state(tmp_path, script) == "approved"
    assert audio.approve_audio(tmp_path, script, "other", None, now) == approved
    assert audio.audio_gate_or_exit(tmp_path) == approved
    approved["lines"].append({"text": "changed"})
    (tmp_path / "audio/transcript.json").write_text(json.dumps(approved), encoding="utf-8")
    assert audio.audio_state(tmp_path, script) == "modified"
    script["changed"] = True
    assert audio.audio_state(tmp_path, script) == "stale"
    with pytest.raises(audio.AudioError, match="Kịch bản đã đổi"):
        audio.approve_audio(tmp_path, script, "reviewer", None, now)
    with pytest.raises(typer.Exit) as error:
        audio.audio_gate_or_exit(tmp_path)
    assert error.value.exit_code == 3
    (tmp_path / "audio/transcript.json").write_text("{", encoding="utf-8")
    assert audio.audio_state(tmp_path, script) == "invalid"
    with pytest.raises(audio.AudioError, match="Không đọc được"):
        audio.approve_audio(tmp_path, script, "reviewer", None, now)
    write_transcript(tmp_path, script)
    (tmp_path / "audio/audio.m4a").unlink()
    assert audio.audio_state(tmp_path, script) == "invalid"


def test_approve_warnings(tmp_path):
    script = {"lines": []}
    transcript = write_transcript(tmp_path, script)
    transcript["warnings"] = [{"code": "wpm", "message": "slow"}]
    (tmp_path / "audio/transcript.json").write_text(json.dumps(transcript), encoding="utf-8")
    with pytest.raises(audio.AudioError, match="Còn 1 cảnh báo"):
        audio.approve_audio(tmp_path, script, "reviewer", None, datetime.now(timezone.utc))
    result = audio.approve_audio(tmp_path, script, "reviewer", "Nghe ổn", datetime.now(timezone.utc))
    assert result["approval"]["acceptedWarnings"] == "Nghe ổn"


def test_generation_failure_preserves_old(tmp_path, monkeypatch):
    from noidi_pipeline.lesson import audio_workflow
    from noidi_pipeline.lesson.tts import TtsError
    from noidi_pipeline.lesson.tts_fake import FakeTts

    monkeypatch.setattr(audio_workflow, "require_ffmpeg", lambda: None)
    script = {"cefr": "B1", "lines": [{"id": f"s{i}", "speaker": "A", "text": "Hello there."} for i in range(3)]}
    write_transcript(tmp_path, script)
    before = {p.name: p.read_bytes() for p in (tmp_path / "audio").iterdir()}
    with pytest.raises(TtsError, match="Lỗi giả lập"):
        audio_workflow.generate_audio(tmp_path, script, FakeTts(fail_on=3), provider="fake",
            voices={"A": "en-US-AvaNeural"}, rate_pct=0, turn_pause_ms=400, run_id="failed", now=lambda: datetime.now(timezone.utc))
    assert before == {p.name: p.read_bytes() for p in (tmp_path / "audio").iterdir()}
    assert not list((tmp_path / ".pipeline").glob("tmp-audio-*"))
