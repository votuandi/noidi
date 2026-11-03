"""Kiểm tra lesson.json bằng schema dùng chung ở packages/lesson-schema."""

import json
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from jsonschema import Draft7Validator

# schema.py -> noidi_pipeline -> src -> pipeline -> gốc repo (project cài dạng editable bằng uv).
SCHEMA_PATH = Path(__file__).resolve().parents[3] / "packages" / "lesson-schema" / "lesson.schema.json"


@dataclass(frozen=True)
class LessonError:
    path: str  # JSON Pointer, gốc là ""
    message: str


@cache
def load_schema() -> dict:
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


def validate_lesson(data: object) -> list[LessonError]:
    validator = Draft7Validator(load_schema())
    errors = sorted(validator.iter_errors(data), key=lambda e: [str(p) for p in e.absolute_path])
    return [LessonError("".join(f"/{p}" for p in e.absolute_path), e.message) for e in errors]
