import json
from datetime import datetime, timezone
from pathlib import Path

import pytest
from typer.testing import CliRunner

from noidi_pipeline.lesson import cli
from noidi_pipeline.lesson.approval import approve, content_hash
from noidi_pipeline.lesson.annotations import annotate_gate_or_exit
from test_lesson_annotations import edits

runner = CliRunner()


@pytest.fixture
def lesson(tmp_path, monkeypatch):
    monkeypatch.setenv("NOIDI_LLM_FAKE", "1")
    monkeypatch.setattr(cli, "ENV_LOCAL_PATH", tmp_path / "absent.env")
    folder = tmp_path / "annotation-test"
    (folder / "audio").mkdir(parents=True)
    script = json.loads((Path(__file__).parent / "fixtures/lesson/script-b1-dialogue.json").read_text())
    script["vocab"] = [dict(term=t, lineId="s1") for t in ["one", "two", "three", "four", "five", "six"]]
    script = approve(script, "test", None, datetime.now(timezone.utc))
    (folder / "script.json").write_text(json.dumps(script))
    words = "one two three four five six".split()
    transcript = dict(scriptSha256=content_hash(script), lines=[dict(id="s1", speaker="A", text=" ".join(words),
        words=[dict(t=t, s=i*100, e=i*100+90) for i, t in enumerate(words)])])
    transcript = approve(transcript, "test", None, datetime.now(timezone.utc))
    (folder / "audio/transcript.json").write_text(json.dumps(transcript))
    (folder / "audio/audio.m4a").touch()
    return folder


def invoke(folder, command, *args, data=None):
    return runner.invoke(cli.app, [command, folder.name, "--root", str(folder.parent), *args],
                         input=json.dumps(data) if data else None)


def read(folder):
    return json.loads((folder / "annotations.json").read_text())


def test_gate(lesson):
    path = lesson / "audio/transcript.json"
    transcript = json.loads(path.read_text())
    transcript["status"] = "draft"
    path.write_text(json.dumps(transcript))
    result = invoke(lesson, "annotate", "--provider", "fake")
    assert result.exit_code == 3, result.output
    assert not (lesson / ".pipeline/lock.json").exists()


def test_manual_regeneration_and_approval(lesson):
    assert invoke(lesson, "annotate", "--provider", "fake").exit_code == 0
    change = edits(read(lesson))
    change["segments"][0]["vi"] = "Sửa tay"
    assert invoke(lesson, "annotate-save", "--json", data=change).exit_code == 0
    assert invoke(lesson, "annotate", "--provider", "fake").exit_code == 0
    assert read(lesson)["segments"][0]["vi"] == "Sửa tay"
    assert invoke(lesson, "annotate", "--provider", "fake", "--overwrite-manual").exit_code == 0
    assert read(lesson)["segments"][0]["vi"] == "Bản dịch s1"
    result = invoke(lesson, "annotate-approve", "--by", "test", "--json")
    assert result.exit_code == 0, result.output
    assert annotate_gate_or_exit(lesson)["status"] == "approved"
    history = [json.loads(l) for l in (lesson / ".pipeline/runs.jsonl").read_text().splitlines()]
    assert all(r["kind"] == "annotate" and r["result"] == "ok" for r in history)


def test_locked(lesson):
    folder = lesson / ".pipeline"
    folder.mkdir()
    (folder / "lock.json").write_text(json.dumps(dict(runId="busy", heartbeatAt=datetime.now(timezone.utc).isoformat())))
    for command in ["annotate-save", "annotate-approve"]:
        args = ["--by", "test"] if command.endswith("approve") else []
        result = invoke(lesson, command, "--json", *args)
        assert result.exit_code == 2
        assert "đang chạy" in result.output
