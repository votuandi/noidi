import json

import anthropic
from jsonschema import Draft7Validator

from noidi_pipeline.env import load_env_local
from noidi_pipeline.paths import REPO_ROOT, resolve_content_root
from noidi_pipeline.lesson.brief import load_json_schema, load_yaml_data


def test_data():
    brief = load_json_schema("brief.schema.json")
    script = load_json_schema("script.schema.json")
    for schema in (brief, script):
        Draft7Validator.check_schema(schema)
    Draft7Validator(brief).validate(load_yaml_data("brief.template.yaml"))
    assert "$ref" not in json.dumps(script)
    assert "definitions" not in json.dumps(script)
    keys = ("lines", "vocab", "keyPoints", "focus")
    assert anthropic.transform_schema({"type": "object", "properties": {k: script["properties"][k] for k in keys}, "required": list(keys)})
    assert set(load_yaml_data("focus.yaml")) == {"final-s", "final-ed", "final-consonants", "linking-cv", "weak-forms", "th-sounds", "word-stress", "v-w"}


def test_paths(monkeypatch, tmp_path):
    monkeypatch.delenv("NOIDI_CONTENT_DIR", raising=False)
    assert resolve_content_root() == REPO_ROOT / "content/lessons"
    monkeypatch.setenv("NOIDI_CONTENT_DIR", "custom")
    assert resolve_content_root() == REPO_ROOT / "custom"
    assert resolve_content_root(tmp_path) == tmp_path
    assert resolve_content_root(type(tmp_path)("relative")) == REPO_ROOT / "relative"
    monkeypatch.setenv("NOIDI_CONTENT_DIR", "")
    assert resolve_content_root() == REPO_ROOT / "content/lessons"


def test_env(monkeypatch, tmp_path):
    monkeypatch.setenv("LESSON_EXISTING", "original")
    for key in ("LESSON_SINGLE", "LESSON_DOUBLE", "LESSON_PLAIN"):
        monkeypatch.delenv(key, raising=False)
    path = tmp_path / "example.env"
    path.write_text('# comment\n\nLESSON_EXISTING=new\nLESSON_SINGLE=\'one\'\nLESSON_DOUBLE="two"\nLESSON_PLAIN=three=x\n', encoding="utf-8")
    load_env_local(path)
    import os
    assert os.environ["LESSON_EXISTING"] == "original"
    assert os.environ["LESSON_SINGLE"] == "one"
    assert os.environ["LESSON_DOUBLE"] == "two"
    assert os.environ["LESSON_PLAIN"] == "three=x"
    load_env_local(tmp_path / "absent")


def test_env_accepts_bom_and_export(monkeypatch, tmp_path):
    from noidi_pipeline.env import load_env_local

    path = tmp_path / ".env.local"
    path.write_bytes("﻿FIRST_KEY=one\nexport SECOND_KEY='two'\n".encode("utf-8"))
    monkeypatch.delenv("FIRST_KEY", raising=False)
    monkeypatch.delenv("SECOND_KEY", raising=False)
    load_env_local(path)
    import os

    assert os.environ["FIRST_KEY"] == "one"
    assert os.environ["SECOND_KEY"] == "two"
