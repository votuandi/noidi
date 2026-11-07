import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

import pytest
from typer.testing import CliRunner

from noidi_pipeline.lesson import cli
from noidi_pipeline.lesson.approval import approve
from noidi_pipeline.lesson.tts_fake import FakeTts

runner = CliRunner()
FIXTURES = Path(__file__).parent / "fixtures/lesson"


@pytest.fixture
def lesson(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_TTS_FAKE", "1")
    monkeypatch.setattr(cli, "ENV_LOCAL_PATH", tmp_path / "absent.env")
    folder = tmp_path / "b1-dialogue"
    folder.mkdir()
    shutil.copyfile(FIXTURES / "brief-b1-dialogue.yaml", folder / "brief.yaml")
    script = json.loads((FIXTURES / "script-b1-dialogue.json").read_text(encoding="utf-8"))
    script = approve(script, "test", "fixture", datetime.now(timezone.utc))
    (folder / "script.json").write_text(json.dumps(script), encoding="utf-8")
    return folder


def invoke(folder, command, *args):
    return runner.invoke(cli.app, [command, folder.name, "--root", str(folder.parent), *args])


def history(folder):
    return [json.loads(line) for line in (folder / ".pipeline/runs.jsonl").read_text(encoding="utf-8").splitlines()]


def test_draft_gate(lesson):
    script = json.loads((lesson / "script.json").read_text(encoding="utf-8"))
    script["status"] = "draft"
    (lesson / "script.json").write_text(json.dumps(script), encoding="utf-8")
    result = invoke(lesson, "audio", "--provider", "fake")
    assert result.exit_code == 3, result.output
    assert not (lesson / ".pipeline/runs.jsonl").exists()
    result = invoke(lesson, "voice-preview", "--provider", "fake", "--speaker", "A", "--voice", "en-IN-NeerjaNeural", "--json")
    assert not json.loads(result.stdout)["ok"]


def test_audio_and_approval(lesson, monkeypatch):
    result = invoke(lesson, "audio", "--provider", "fake")
    assert result.exit_code == 0, result.output
    assert {p.name for p in (lesson / "audio").iterdir()} == {"audio.wav", "audio.m4a", "transcript.json"}
    assert history(lesson)[0]["kind"] == "audio" and history(lesson)[0]["result"] == "ok"
    before = {p.name: p.read_bytes() for p in (lesson / "audio").iterdir()}
    result = invoke(lesson, "audio", "--provider", "fake")
    assert result.exit_code == 2 and "--force" in result.output
    assert history(lesson)[-1]["result"] == "failed"
    assert before == {p.name: p.read_bytes() for p in (lesson / "audio").iterdir()}
    result = invoke(lesson, "audio", "--provider", "fake", "--voice", "A=en-US-AvaNeural", "--force")
    assert result.exit_code == 2 and "không thuộc vùng" in result.output
    assert history(lesson)[-1]["result"] == "failed"
    result = invoke(lesson, "audio-approve", "--by", "test", "--json")
    assert not json.loads(result.stdout)["ok"]
    result = invoke(lesson, "audio-approve", "--by", "test", "--accept-warnings", "đã nghe", "--json")
    assert json.loads(result.stdout) == {"ok": True, "state": "approved"}
    script = json.loads((lesson / "script.json").read_text(encoding="utf-8"))
    script["lines"][0]["text"] += " Changed."
    (lesson / "script.json").write_text(json.dumps(script), encoding="utf-8")
    result = invoke(lesson, "audio-approve", "--by", "test", "--json")
    assert "Kịch bản đã đổi" in json.loads(result.stdout)["error"]


def test_fake_disabled(lesson, monkeypatch):
    monkeypatch.setenv("NOIDI_TTS_FAKE", "")
    result = invoke(lesson, "audio", "--provider", "fake")
    assert result.exit_code == 2 and "không hợp lệ" in result.output
    assert history(lesson)[0]["result"] == "failed"


def test_preview_cached(lesson, monkeypatch):
    tts = FakeTts()
    monkeypatch.setattr(cli, "make_tts", lambda _: tts)
    args = ("--speaker", "A", "--voice", "en-IN-PrabhatNeural", "--provider", "fake", "--json")
    first = invoke(lesson, "voice-preview", *args)
    second = invoke(lesson, "voice-preview", *args)
    assert first.exit_code == second.exit_code == 0
    assert json.loads(first.stdout) == json.loads(second.stdout)
    assert len(tts.calls) == 1


def test_failure_recorded_and_unlocks(lesson, monkeypatch):
    tts = FakeTts(fail_on=3)
    monkeypatch.setattr(cli, "make_tts", lambda _: tts)
    result = invoke(lesson, "audio", "--provider", "fake")
    assert result.exit_code == 2
    assert history(lesson)[-1]["retryable"] is True
    assert not (lesson / ".pipeline/lock.json").exists()


def test_voices_payload(lesson):
    result = runner.invoke(cli.app, ["voices", "--json", "--root", str(lesson.parent)])
    payload = json.loads(result.stdout)
    assert payload["ok"] and payload["defaults"]["turnPauseMs"] == 400
    assert any(p["name"] == "fake" for p in payload["providers"])
