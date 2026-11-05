import json
from copy import deepcopy
from datetime import datetime, timezone

import pytest

from lesson_fakes import FakeGenerator
from test_lesson_checks import fixture
from noidi_pipeline.lesson.generator import GenerationError, LLM_KEYS
from noidi_pipeline.lesson.workflow import generate_script, render_markdown, write_json_atomic
from noidi_pipeline.paths import REPO_ROOT


def payload(script):
    return {key: deepcopy(script[key]) for key in LLM_KEYS}


def test_clean(tmp_path):
    brief, script = fixture(tmp_path)
    fake = FakeGenerator([payload(script)])
    result = generate_script(brief, fake, now=lambda: datetime(2026, 11, 5, tzinfo=timezone.utc))
    assert len(fake.calls) == 1
    assert result.revisions == 0
    assert not result.report.issues
    assert result.script["generator"]["createdAt"] == "2026-11-05T00:00:00Z"
    assert result.usage == {"input_tokens": 10, "output_tokens": 20}
    for system, user in fake.calls:
        assert str(tmp_path) not in system + user
        assert str(REPO_ROOT) not in system + user
    text = render_markdown(result.script, brief, result.report, "nháp")
    for heading in ("# Kịch bản", "## Lời thoại", "## Từ vựng mục tiêu", "## Ý chính", "## Báo cáo kiểm tra", "Đạt kiểm tra.", "trọng tâm: final-s"):
        assert heading in text


def test_revision(tmp_path):
    brief, script = fixture(tmp_path)
    bad = payload(script)
    bad["lines"][0]["text"] += " " + " ".join(["work"] * 20) + "."
    fake = FakeGenerator([bad, payload(script)])
    result = generate_script(brief, fake)
    assert len(fake.calls) == 2
    assert result.revisions == 1
    assert "[sentence-length]" in fake.calls[1][1]
    assert fake.calls[0][0] == fake.calls[1][0]
    assert result.report.score == (0, 0)
    assert result.usage == {"input_tokens": 20, "output_tokens": 40}


def test_best_and_tie(tmp_path):
    brief, script = fixture(tmp_path)
    first = payload(script)
    first["lines"][0]["text"] += " " + " ".join(["work"] * 20) + "."
    worse = deepcopy(first)
    worse["focus"][0]["point"] = "final-ed"
    fake = FakeGenerator([first, worse, deepcopy(first)])
    result = generate_script(brief, fake)
    assert len(fake.calls) == 3
    assert result.revisions == 2
    assert result.script["generator"]["revisions"] == 2
    assert result.report.score == (0, 1)
    assert "final-ed" not in fake.calls[2][1]


def test_failures(tmp_path):
    brief, script = fixture(tmp_path)
    with pytest.raises(GenerationError):
        generate_script(brief, FakeGenerator([GenerationError("Lỗi lần đầu")]))
    data = payload(script)
    data["focus"][0]["point"] = "final-ed"
    result = generate_script(brief, FakeGenerator([data, GenerationError("Lỗi lần sửa")]))
    assert result.script["focus"] == data["focus"]
    assert result.revision_errors == ["Lỗi lần sửa"]


def test_atomic(tmp_path, monkeypatch):
    target = tmp_path / "script.json"
    write_json_atomic(target, {"title": "Tiếng Việt"})
    assert json.loads(target.read_text(encoding="utf-8")) == {"title": "Tiếng Việt"}
    assert target.read_bytes().endswith(b"\n")
    assert list(tmp_path.iterdir()) == [target]
    import os
    def fail(*args):
        raise OSError("Không ghi được")
    monkeypatch.setattr(os, "replace", fail)
    with pytest.raises(OSError):
        write_json_atomic(target, {"new": "value"})
    assert json.loads(target.read_text(encoding="utf-8")) == {"title": "Tiếng Việt"}
    assert list(tmp_path.iterdir()) == [target]


def test_schema_errors_render(tmp_path):
    brief, script = fixture(tmp_path)
    fake = FakeGenerator([{"lines": None, "focus": [None], "vocab": 4, "keyPoints": None}])
    result = generate_script(brief, fake, max_revisions=0)
    assert result.report.errors
    assert "[schema]" in render_markdown(result.script, brief, result.report, "nháp")
