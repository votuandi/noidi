"""Dữ liệu đóng gói và brief bài học."""

import json
import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import yaml
from jsonschema import Draft7Validator

DATA_DIR = Path(__file__).parent / "data"


@cache
def load_json_schema(name: str) -> dict:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


@cache
def load_yaml_data(name: str) -> dict:
    return yaml.safe_load((DATA_DIR / name).read_text(encoding="utf-8"))


@dataclass(frozen=True)
class Speaker:
    id: str
    name: str
    accent: str
    role: str | None = None


@dataclass(frozen=True)
class Brief:
    slug: str
    topic: str
    title: str
    situation: str
    cefr: str
    speakers: tuple[Speaker, ...]
    focus: tuple[str, ...]
    wpm: int | None = None
    notes: str | None = None

    @property
    def form(self) -> str:
        return "monologue" if len(self.speakers) == 1 else "dialogue"


class BriefError(Exception):
    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__("\n".join(errors))


def load_brief(lesson_dir: Path) -> Brief:
    errors = []
    slug_schema = load_json_schema("brief.schema.json")["properties"]["topic"]
    if not re.fullmatch(slug_schema["pattern"], lesson_dir.name) or len(lesson_dir.name) > 80:
        errors.append("Tên thư mục: slug không hợp lệ (chữ thường, số và dấu gạch nối, tối đa 80 ký tự).")
    try:
        data = yaml.safe_load((lesson_dir / "brief.yaml").read_text(encoding="utf-8"))
    except (OSError, UnicodeError, yaml.YAMLError) as error:
        raise BriefError(errors + [f"Không đọc được brief.yaml: {error}"]) from error
    schema_errors = list(Draft7Validator(load_json_schema("brief.schema.json")).iter_errors(data))
    errors.extend(f"{'/'.join(map(str, e.absolute_path)) or '/'}: {e.message}" for e in schema_errors)
    if isinstance(data, dict):
        speakers = data.get("speakers")
        if isinstance(speakers, list):
            ids = [s["id"] for s in speakers if isinstance(s, dict) and isinstance(s.get("id"), str)]
            if len(ids) != len(set(ids)):
                errors.append("speakers: mã người nói bị trùng.")
        focus = data.get("focus")
        catalog = load_yaml_data("focus.yaml")
        if isinstance(focus, list):
            for point in focus:
                if not isinstance(point, str) or point not in catalog:
                    errors.append(f"focus: {point!r} không hợp lệ. Danh mục: {', '.join(catalog)}")
    if errors:
        raise BriefError(errors)
    return Brief(slug=lesson_dir.name, topic=data["topic"], title=data["title"],
                 situation=data["situation"], cefr=data["cefr"],
                 speakers=tuple(Speaker(**s) for s in data["speakers"]),
                 focus=tuple(data["focus"]), wpm=data.get("wpm"), notes=data.get("notes"))
