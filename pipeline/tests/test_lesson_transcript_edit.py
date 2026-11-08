import json
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
import pytest
from typer.testing import CliRunner
from noidi_pipeline.lesson import cli
from noidi_pipeline.lesson.approval import approve
from noidi_pipeline.lesson.transcript_edit import apply_transcript_edits


@pytest.fixture
def transcript():
    script = json.loads((Path(__file__).parent / "fixtures/lesson/script-b1-dialogue.json").read_text(encoding="utf-8"))
    text = script["lines"][0]["text"]
    words = [{"t": t, "s": i * 100, "e": i * 100 + 90} for i, t in enumerate(text.split())]
    return approve({"createdAt": "2026-11-08T00:00:00Z", "characters": len(text), "lines": [
        {"id": "s1", "text": text, "startMs": 0, "endMs": len(words)*100, "words": words}]}, "test", None, datetime.now(timezone.utc))


def data(transcript):
    line = transcript["lines"][0]
    return {"createdAt": transcript["createdAt"], "segments": [{"id": line["id"], "text": line["text"], "words": deepcopy(line["words"])}]}


def test_save_cli(transcript, tmp_path, monkeypatch):
    monkeypatch.setattr(cli, "ENV_LOCAL_PATH", tmp_path / "absent.env")
    folder = tmp_path / "edit-test" / "audio"
    folder.mkdir(parents=True)
    path = folder / "transcript.json"
    path.write_text(json.dumps(transcript), encoding="utf-8")
    value = data(transcript)
    value["segments"][0]["words"][0]["e"] += 1
    result = CliRunner().invoke(cli.app, ["transcript-save", "edit-test", "--root", str(tmp_path), "--json"], input=json.dumps(value))
    assert result.exit_code == 0, result.output
    assert json.loads(result.stdout) == {"ok": True}
    saved = json.loads(path.read_text())
    assert saved["status"] == "draft" and "approval" not in saved
    assert saved["lines"][0]["words"][0]["e"] == 91
    assert transcript["lines"][0]["words"][0]["e"] == 90


@pytest.mark.parametrize("case,message", [("stale", "Audio đã được tạo lại"), ("order", "đầu phải trước cuối"),
    ("overlap", "chồng lên từ trước"), ("bounds", "nằm ngoài"), ("align", "phải chứa đủ"), ("id", "không hợp lệ"), ("count", "không hợp lệ")])
def test_invalid(transcript, case, message):
    value = data(transcript)
    edit = value["segments"][0]
    if case == "stale": value["createdAt"] = "other"
    if case == "order": edit["words"][0]["e"] = 0
    if case == "overlap": edit["words"][1]["s"] = 80
    if case == "bounds": edit["words"][-1]["e"] = 100000
    if case == "align": edit["text"] += " really"
    if case == "id": edit["id"] = "s999"
    if case == "count": edit["words"].pop()
    with pytest.raises(ValueError, match=message): apply_transcript_edits(transcript, value)


def test_rejects_added_non_ascii_word(transcript):
    value = data(transcript)
    value["segments"][0]["text"] += " café"
    with pytest.raises(ValueError, match="phải chứa đủ"): apply_transcript_edits(transcript, value)


def test_locked(transcript, tmp_path, monkeypatch):
    from noidi_pipeline.lesson.runs import RunLocked
    monkeypatch.setattr(cli, "ENV_LOCAL_PATH", tmp_path / "absent.env")
    (tmp_path / "edit-test").mkdir()
    def locked(_): raise RunLocked("Đang có lượt chạy pipeline; đợi xong rồi lưu.")
    monkeypatch.setattr(cli, "ensure_unlocked", locked)
    result = CliRunner().invoke(cli.app, ["transcript-save", "edit-test", "--root", str(tmp_path), "--json"], input=json.dumps(data(transcript)))
    assert result.exit_code == 2
    assert not json.loads(result.stdout)["ok"]
