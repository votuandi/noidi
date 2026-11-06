from copy import deepcopy

import pytest

from noidi_pipeline.lesson.briefs import validate_brief_input, write_brief
from noidi_pipeline.lesson.brief import load_brief


def valid_input():
    return dict(topic="daily-update", title="Daily update", situation="Two coworkers share their daily updates.",
                cefr="B1", form="dialogue", speakers=[dict(name="Priya", accent="en-IN"), dict(name="Alex", accent="en-US")],
                focus=["final-s"])


def test_roundtrip(tmp_path):
    brief, errors = validate_brief_input(valid_input(), slug="daily-update", content_root=tmp_path, update=False)
    assert not errors
    write_brief(tmp_path / "daily-update", brief)
    loaded = load_brief(tmp_path / "daily-update")
    assert [s.id for s in loaded.speakers] == ["A", "B"]
    assert "form" not in brief
    assert validate_brief_input(valid_input(), slug="daily-update", content_root=tmp_path, update=False)[1]["slug"] == "Đã có bài với slug này."
    assert validate_brief_input(valid_input(), slug="missing", content_root=tmp_path, update=True)[1]


@pytest.mark.parametrize("key,value,error_key", [
    ("title", "", "title"), ("title", "a" * 121, "title"), ("topic", "../x", "topic"),
    ("situation", "short", "situation"), ("cefr", "C1", "cefr"), ("form", "other", "form"),
    ("form", "monologue", "speakers"), ("speakers", [dict(name="A", accent="en-US")], "speakers"),
    ("speakers", [dict(name="", accent="x", role="a" * 61)] * 2, "speakers.0.name"),
    ("focus", ["unknown"], "focus"), ("wpm", 201, "wpm"), ("notes", "a" * 1001, "notes"),
])
def test_errors(tmp_path, key, value, error_key):
    data = deepcopy(valid_input())
    data[key] = value
    assert error_key in validate_brief_input(data, slug="valid", content_root=tmp_path, update=False)[1]


def test_reserved_slug(tmp_path):
    assert validate_brief_input(valid_input(), slug="new", content_root=tmp_path, update=False)[1]["slug"] == "Slug “new” dành cho trang tạo bài; chọn slug khác."
